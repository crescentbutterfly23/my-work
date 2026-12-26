// studio-store: the studio's copy of its data on the TerraMaster NAS.
// Runs in Docker next to cloudflared. Only the studio Worker reaches it, through the
// Cloudflare Tunnel (Workers VPC). Every request must also carry SERVER_KEY.
// No packages needed: plain Node 22. Saved as .mjs so Node reads it as a module.
//
// Files on disk (the "studio" shared folder, mounted at /data):
//   /data/docs/<collection>/<id>.json   one document, with its updated time
//   /data/media/<Client>/<Kind>/<key>   one uploaded file, sorted by client and kind (Posts, Brand...)
//   /data/media/.index/<key>.json       where it is, its type and size
//
// Endpoints:
//   GET  /health                 disk free, last write, version
//   POST /docs/batch             { docs: [{ path, col, client_id, data, updated, deleted }] }
//   GET  /docs/<col>?since=<ms>    every document in one collection changed since then (1.4)
//   GET  /docs/<col>/<id>
//   PUT  /media/<key>?dir=<Client>/<Kind>   body = the file, content-type header = its type
//   GET  /media/<key>            HEAD works too
//   GET  /media/<key>/sum        { size, sha256, md5 } of the file as it is on the disk (1.6)
//   DELETE /media/<key>          moves one file to the trash (1.7); ?forever=1 removes it for good. Answers its md5. Also 200 when it isn't here (1.6)
//   Trash (1.7): /data/trash/files/<key> and /data/trash/docs/<collection>/<id>.json. Nothing in it is ever emptied on its own.
//   GET  /trash                  what's in it
//   GET  /trash/files/<key>      the file, to look at; GET /trash/docs/<col>/<id> the record
//   POST /trash/files/<key>/restore   puts the file back where it was
//   DELETE /trash/files/<key>, /trash/docs/<col>/<id>   removes one for good
//   POST /forget                 { cid, name }: "Delete my data". That client's records never go to the trash, and the ones in it go
//   Mockup Builder (1.2): the studio's mockup PSDs live only here, in /data/mockups/library/<id>.psd
//   PUT  /mockups/<id>/part/<n>  one piece (up to 60 MB), header x-sha256 = the piece's fingerprint
//   POST /mockups/<id>/done      { parts, size }: joins the pieces, answers the whole file's sha256
//   GET  /mockups/<id>/file      the PSD (streamed)
//   DELETE /mockups/<id>
//   PUT/GET /mockups/<id>/license  the mockup's license file (PDF, text or image, up to 60 MB), saved next to the PSD (1.3)

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';

const VERSION = '1.7.0';
const ROOT = process.env.DATA_DIR || '/data';
const KEY = process.env.SERVER_KEY || '';
const PORT = +(process.env.PORT || 8080);
const MAX_BODY = 60 * 1024 * 1024;

if (KEY.length < 32) { console.error('SERVER_KEY is missing or shorter than 32 characters. Refusing to start.'); process.exit(1); }

let lastWrite = null;
const keyBuf = Buffer.from(KEY);
const authed = (req) => { const k = Buffer.from(String(req.headers['x-server-key'] || '')); return k.length === keyBuf.length && crypto.timingSafeEqual(k, keyBuf); };
const safe = (s) => /^[\w.-]{1,200}$/.test(s) && !s.startsWith('.') ? s : null; // no slashes, no "..", no hidden files
// a folder like "Mister Damián/Posts": up to 3 parts; letters (any language), numbers, spaces, . _ -
const safeDir = (d) => { const p = String(d).split('/').map((x) => x.trim()); return p.length <= 3 && p.every((x) => /^[\p{L}\p{N} ._-]{1,80}$/u.test(x) && !x.startsWith('.')) ? p.join('/') : null; };
const send = (res, status, body, type = 'application/json') => { const b = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body); res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(b); };

async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw Object.assign(new Error('Too large'), { status: 413 }); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function writeAtomic(file, data) { // never leaves a half-written file behind
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.' + crypto.randomBytes(6).toString('hex') + '.tmp';
  await fs.writeFile(tmp, data); await fs.rename(tmp, file); lastWrite = new Date().toISOString();
}
const sums = async (file) => { const a = crypto.createHash('sha256'), b = crypto.createHash('md5'); let size = 0; for await (const c of createReadStream(file)) { a.update(c); b.update(c); size += c.length; } return { size, sha256: a.digest('hex'), md5: b.digest('hex') }; };
async function dropEmpty(dir) { // a folder left empty goes, and the ones above it
  for (let d = dir; d && d !== '.'; d = path.dirname(d)) if (await fs.rmdir(path.join(ROOT, 'media', d)).then(() => false, () => true)) break; }
const docFile = (col, id) => path.join(ROOT, 'docs', col, id + '.json');

// Deleted work that can come back from the trash. Everything else (messages, sign-ins, notes) just goes.
const KEEP = new Set(['posts', 'tmpl', 'sites', 'pubpages', 'catalog', 'strategy', 'brand', 'products', 'vproj', 'mockups', 'hfiles', 'hboards', 'links', 'forms', 'contracts', 'invoices']);
const trashFile = (key) => path.join(ROOT, 'trash', 'files', key), trashDoc = (col, id) => path.join(ROOT, 'trash', 'docs', col, id + '.json'), FORGET = path.join(ROOT, 'trash', 'forget.json');
const readJson = (f) => fs.readFile(f, 'utf8').then(JSON.parse).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
const theirs = (d, cid) => { const id = String(d.path).split('/')[1] || '', x = d.data && typeof d.data === 'object' ? d.data : {}; return d.client_id === cid || x.clientId === cid || x.cid === cid || id === cid || id.startsWith(cid + '--'); };
async function trashDocs() { const out = [], top = path.join(ROOT, 'trash', 'docs');
  for (const col of await fs.readdir(top).catch(() => [])) for (const n of await fs.readdir(path.join(top, col)).catch(() => [])) if (n.endsWith('.json')) { const d = await readJson(path.join(top, col, n)).catch(() => null); if (d) out.push(d); }
  return out; }
async function trashFiles() { const out = []; for (const n of await fs.readdir(path.join(ROOT, 'trash', 'files')).catch(() => [])) if (n.endsWith('.meta.json')) { const m = await readJson(path.join(ROOT, 'trash', 'files', n)).catch(() => null); if (m) out.push(m); } return out; }

async function putDocs(list) {
  let saved = 0, skipped = 0; const forgotten = list.some((d) => d.deleted) ? (await readJson(FORGET)) || [] : [];
  for (const d of list) {
    const [col, id, extra] = String(d.path || '').split('/'); if (!safe(col || '') || !safe(id || '') || extra !== undefined) { skipped++; continue; }
    const file = docFile(col, id);
    const cur = await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => null);
    if (cur && cur.updated > d.updated) { skipped++; continue; } // already have a newer copy
    if (d.deleted && cur && !cur.deleted && cur.data && KEEP.has(col) && !forgotten.some((c) => theirs(cur, c))) await writeAtomic(trashDoc(col, id), JSON.stringify({ ...cur, trashed: Date.now() }));
    else if (!d.deleted && KEEP.has(col)) await fs.rm(trashDoc(col, id), { force: true }); // it's back
    await writeAtomic(file, JSON.stringify({ path: d.path, col, client_id: d.client_id ?? null, updated: +d.updated || 0, deleted: d.deleted ? 1 : 0, data: d.deleted ? null : d.data }));
    saved++;
  }
  return { saved, skipped };
}

const server = http.createServer(async (req, res) => {
  try {
    if (!authed(req)) return send(res, 401, { error: 'Not allowed' });
    const url = new URL(req.url, 'http://studio-store'); const parts = url.pathname.split('/').filter(Boolean);

    if (req.method === 'GET' && url.pathname === '/health') {
      const st = await fs.statfs(ROOT);
      return send(res, 200, { ok: true, version: VERSION, freeBytes: st.bavail * st.bsize, totalBytes: st.blocks * st.bsize, lastWrite });
    }
    if (req.method === 'POST' && url.pathname === '/docs/batch') {
      const body = JSON.parse((await readBody(req)).toString('utf8'));
      if (!Array.isArray(body.docs)) return send(res, 400, { error: 'docs must be a list' });
      return send(res, 200, await putDocs(body.docs));
    }
    if (req.method === 'GET' && parts[0] === 'docs' && parts.length === 2) { // one collection, changed since ?since= (Server B reads, 1.4)
      const col = safe(parts[1]); if (!col) return send(res, 400, { error: 'Bad path' });
      const since = +(url.searchParams.get('since') || 0), dir = path.join(ROOT, 'docs', col);
      const names = (await fs.readdir(dir).catch(() => [])).filter((n) => n.endsWith('.json'));
      const docs = [];
      for (let i = 0; i < names.length; i += 64) { // a few at a time: fast on the NAS disks without opening thousands of files at once
        for (const d of await Promise.all(names.slice(i, i + 64).map((n) => fs.readFile(path.join(dir, n), 'utf8').then(JSON.parse).catch(() => null)))) if (d && d.updated > since) docs.push(d);
      }
      return send(res, 200, { docs });
    }
    if (req.method === 'GET' && parts[0] === 'docs' && parts.length === 3) {
      const [, col, id] = parts; if (!safe(col) || !safe(id)) return send(res, 400, { error: 'Bad path' });
      const d = await fs.readFile(docFile(col, id), 'utf8').catch(() => null);
      return d ? send(res, 200, d) : send(res, 404, { error: 'Not found' });
    }
    if (req.method === 'GET' && url.pathname === '/media-dir') { // the files in one folder, e.g. ?dir=Mister Damián/Brand (1.5)
      const dir = safeDir(url.searchParams.get('dir') || ''); if (!dir) return send(res, 400, { error: 'Bad folder' });
      const names = (await fs.readdir(path.join(ROOT, 'media', dir), { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile() && safe(e.name)).map((e) => e.name);
      const files = [];
      for (const key of names) { const m = await fs.readFile(path.join(ROOT, 'media', '.index', key + '.json'), 'utf8').then(JSON.parse).catch(() => null); if (m && m.dir === dir) files.push({ key, type: m.type, size: m.size, at: m.at }); }
      return send(res, 200, { dir, files });
    }
    if (req.method === 'GET' && parts[0] === 'media' && parts[2] === 'sum' && parts.length === 3) { // (1.6)
      const key = safe(parts[1]); if (!key) return send(res, 400, { error: 'Bad key' });
      const meta = await fs.readFile(path.join(ROOT, 'media', '.index', key + '.json'), 'utf8').then(JSON.parse).catch(() => null);
      const s = meta && await sums(path.join(ROOT, 'media', meta.dir, key)).catch(() => null);
      return s ? send(res, 200, s) : send(res, 404, { error: 'Not found', code: 'no-file' });
    }
    if (parts[0] === 'media' && parts.length === 2) {
      const key = safe(parts[1]); if (!key) return send(res, 400, { error: 'Bad key' });
      const idx = path.join(ROOT, 'media', '.index', key + '.json');
      if (req.method === 'PUT') {
        const dir = safeDir(url.searchParams.get('dir') || 'Unsorted'); if (!dir) return send(res, 400, { error: 'Bad folder' });
        const buf = await readBody(req), old = await fs.readFile(idx, 'utf8').then(JSON.parse).catch(() => null);
        await writeAtomic(path.join(ROOT, 'media', dir, key), buf);
        await writeAtomic(idx, JSON.stringify({ dir, type: req.headers['content-type'] || 'application/octet-stream', size: buf.length, at: new Date().toISOString() }));
        // moved to a new folder, or left over from version 1.0 (all in one folder): remove the old copy
        if (old && old.dir !== dir) { await fs.rm(path.join(ROOT, 'media', old.dir, key), { force: true }); // and its folders, if now empty
          await dropEmpty(old.dir); }
        await fs.rm(path.join(ROOT, 'media', key), { force: true }); await fs.rm(path.join(ROOT, 'media', key + '.meta.json'), { force: true });
        return send(res, 200, { ok: true, size: buf.length, dir });
      }
      if (req.method === 'DELETE') { // one file only, by its exact name (1.6)
        const meta = await fs.readFile(idx, 'utf8').then(JSON.parse).catch((e) => { if (e.code === 'ENOENT') return null; throw e; }); if (!meta) return send(res, 200, { ok: true, existed: false });
        if (!safeDir(meta.dir)) return send(res, 409, { error: 'Bad folder' });
        const file = path.join(ROOT, 'media', meta.dir, key), s = await sums(file).catch((e) => { if (e.code === 'ENOENT') return {}; throw e; });
        if (url.searchParams.get('forever') !== '1' && s.sha256) { await writeAtomic(trashFile(key) + '.meta.json', JSON.stringify({ key, dir: meta.dir, type: meta.type, size: s.size, at: meta.at, sha256: s.sha256, trashed: Date.now() })); await fs.rename(file, trashFile(key)); }
        else { await fs.rm(file, { force: true }); await fs.rm(trashFile(key), { force: true }); await fs.rm(trashFile(key) + '.meta.json', { force: true }); }
        await fs.rm(idx, { force: true }); await dropEmpty(meta.dir); lastWrite = new Date().toISOString();
        return send(res, 200, { ok: true, existed: true, ...s });
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const meta = await fs.readFile(idx, 'utf8').then(JSON.parse).catch(() => null);
        if (!meta) return send(res, 404, { error: 'Not found' });
        res.writeHead(200, { 'content-type': meta.type, 'content-length': String(meta.size), 'cache-control': 'no-store' });
        if (req.method === 'HEAD') return res.end();
        return res.end(await fs.readFile(path.join(ROOT, 'media', meta.dir, key)));
      }
    }
    if (parts[0] === 'trash') { // (1.7)
      if (req.method === 'GET' && parts.length === 1) { const label = (d) => { const x = d.data || {}; return String(x.title || x.name || x.client || x.caption || x.text || '').slice(0, 120); };
        return send(res, 200, { files: await trashFiles(), docs: (await trashDocs()).map((d) => ({ path: d.path, col: d.col, client_id: d.client_id, name: label(d), size: JSON.stringify(d.data).length, trashed: d.trashed })) }); }
      if (parts[1] === 'files' && safe(parts[2] || '') && !parts[2].endsWith('.meta.json')) { const key = parts[2], f = trashFile(key), meta = await readJson(f + '.meta.json');
        if (req.method === 'DELETE' && parts.length === 3) { await fs.rm(f, { force: true }); await fs.rm(f + '.meta.json', { force: true }); return send(res, 200, { ok: true }); }
        if (!meta || !safeDir(meta.dir)) return send(res, 404, { error: 'Not found', code: 'no-file' });
        if (req.method === 'GET' && parts.length === 3) { const b = await fs.readFile(f); res.writeHead(200, { 'content-type': meta.type, 'content-length': String(b.length), 'cache-control': 'no-store' }); return res.end(b); }
        if (req.method === 'POST' && parts[3] === 'restore' && parts.length === 4) { const to = path.join(ROOT, 'media', meta.dir, key);
          await fs.mkdir(path.dirname(to), { recursive: true }); await fs.rename(f, to); await writeAtomic(path.join(ROOT, 'media', '.index', key + '.json'), JSON.stringify({ dir: meta.dir, type: meta.type, size: meta.size, at: meta.at })); await fs.rm(f + '.meta.json', { force: true });
          return send(res, 200, { ok: true, type: meta.type, size: meta.size, at: meta.at }); } }
      if (parts[1] === 'docs' && parts.length === 4 && safe(parts[2]) && safe(parts[3])) { const f = trashDoc(parts[2], parts[3]);
        if (req.method === 'DELETE') { await fs.rm(f, { force: true }); return send(res, 200, { ok: true }); }
        if (req.method === 'GET') { const d = await readJson(f); return d ? send(res, 200, d) : send(res, 404, { error: 'Not found' }); } }
      return send(res, 404, { error: 'Not found' });
    }
    if (req.method === 'POST' && url.pathname === '/forget') { const b = JSON.parse((await readBody(req)).toString('utf8')), cid = String(b.cid || ''); if (!safe(cid)) return send(res, 400, { error: 'Bad client' });
      await writeAtomic(FORGET, JSON.stringify([...new Set([...((await readJson(FORGET)) || []), cid])])); let n = 0;
      for (const d of await trashDocs()) if (theirs(d, cid)) { await fs.rm(trashDoc(...d.path.split('/')), { force: true }); n++; }
      const name = safeDir(b.name || ''); if (name) for (const m of await trashFiles()) if (m.dir === name || m.dir.startsWith(name + '/')) { await fs.rm(trashFile(m.key), { force: true }); await fs.rm(trashFile(m.key) + '.meta.json', { force: true }); n++; }
      return send(res, 200, { ok: true, removed: n }); }
    if (parts[0] === 'mockups' && /^[a-f0-9]{16}$/.test(parts[1] || '')) {
      const id = parts[1], dir = path.join(ROOT, 'mockups'), pdir = path.join(dir, '.parts', id), file = path.join(dir, 'library', id + '.psd');
      if (req.method === 'PUT' && parts[2] === 'part' && /^\d{1,3}$/.test(parts[3] || '') && parts.length === 4) {
        const sha = String(req.headers['x-sha256'] || ''); if (!/^[a-f0-9]{64}$/.test(sha)) return send(res, 400, { error: 'Missing fingerprint' });
        const buf = await readBody(req); if (crypto.createHash('sha256').update(buf).digest('hex') !== sha) return send(res, 422, { error: 'The piece arrived damaged. Sending it again.' });
        await writeAtomic(path.join(pdir, parts[3]), buf); return send(res, 200, { ok: true, size: buf.length });
      }
      if (req.method === 'POST' && parts[2] === 'done' && parts.length === 3) {
        const b = JSON.parse((await readBody(req)).toString('utf8')), n = +b.parts;
        for (let i = 0; i < n; i++) if (!(await fs.stat(path.join(pdir, String(i))).catch(() => null))) return send(res, 409, { error: `Piece ${i + 1} of ${n} is missing` });
        await fs.mkdir(path.dirname(file), { recursive: true });
        const tmp = file + '.' + crypto.randomBytes(6).toString('hex') + '.tmp', hash = crypto.createHash('sha256'), out = createWriteStream(tmp);
        for (let i = 0; i < n; i++) { const piece = await fs.readFile(path.join(pdir, String(i))); hash.update(piece); if (!out.write(piece)) await new Promise((r) => out.once('drain', r)); }
        await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
        const st = await fs.stat(tmp); if (b.size && st.size !== +b.size) { await fs.rm(tmp, { force: true }); return send(res, 422, { error: 'The joined file is the wrong size' }); }
        await fs.rename(tmp, file); await fs.rm(pdir, { recursive: true, force: true }); lastWrite = new Date().toISOString();
        return send(res, 200, { ok: true, size: st.size, sha256: hash.digest('hex') });
      }
      if (req.method === 'GET' && parts[2] === 'file' && parts.length === 3) {
        const st = await fs.stat(file).catch(() => null); if (!st) return send(res, 404, { error: 'Not found' });
        res.writeHead(200, { 'content-type': 'image/vnd.adobe.photoshop', 'content-length': String(st.size), 'cache-control': 'no-store' });
        await pipeline(createReadStream(file), res).catch(() => {}); return; // a closed tab ends the stream, nothing more
      }
      const lic = path.join(dir, 'library', id + '.license'), licMeta = lic + '.json';
      if (req.method === 'PUT' && parts[2] === 'license' && parts.length === 3) {
        const buf = await readBody(req); await writeAtomic(lic, buf);
        await writeAtomic(licMeta, JSON.stringify({ type: String(req.headers['content-type'] || 'application/octet-stream').slice(0, 100), name: decodeURIComponent(String(req.headers['x-name'] || 'license')).slice(0, 200), size: buf.length }));
        return send(res, 200, { ok: true, size: buf.length });
      }
      if (req.method === 'GET' && parts[2] === 'license' && parts.length === 3) {
        const meta = await fs.readFile(licMeta, 'utf8').then(JSON.parse).catch(() => null); if (!meta) return send(res, 404, { error: 'Not found' });
        res.writeHead(200, { 'content-type': meta.type, 'content-length': String(meta.size), 'cache-control': 'no-store' });
        await pipeline(createReadStream(lic), res).catch(() => {}); return;
      }
      if (req.method === 'DELETE' && parts.length === 2) {
        await fs.rm(lic, { force: true }); await fs.rm(licMeta, { force: true });
        await fs.rm(file, { force: true }); await fs.rm(pdir, { recursive: true, force: true }); return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
});
server.listen(PORT, () => console.log(`studio-store ${VERSION} on :${PORT}, data in ${ROOT}`));
