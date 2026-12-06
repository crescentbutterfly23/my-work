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
//   GET  /docs/<col>/<id>
//   PUT  /media/<key>?dir=<Client>/<Kind>   body = the file, content-type header = its type
//   GET  /media/<key>            HEAD works too

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const VERSION = '1.1.0';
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
const docFile = (col, id) => path.join(ROOT, 'docs', col, id + '.json');

async function putDocs(list) {
  let saved = 0, skipped = 0;
  for (const d of list) {
    const [col, id, extra] = String(d.path || '').split('/'); if (!safe(col || '') || !safe(id || '') || extra !== undefined) { skipped++; continue; }
    const file = docFile(col, id);
    const cur = await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => null);
    if (cur && cur.updated > d.updated) { skipped++; continue; } // already have a newer copy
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
    if (req.method === 'GET' && parts[0] === 'docs' && parts.length === 3) {
      const [, col, id] = parts; if (!safe(col) || !safe(id)) return send(res, 400, { error: 'Bad path' });
      const d = await fs.readFile(docFile(col, id), 'utf8').catch(() => null);
      return d ? send(res, 200, d) : send(res, 404, { error: 'Not found' });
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
          for (let d = old.dir; d && d !== '.'; d = path.dirname(d)) { if (await fs.rmdir(path.join(ROOT, 'media', d)).then(() => false, () => true)) break; } }
        await fs.rm(path.join(ROOT, 'media', key), { force: true }); await fs.rm(path.join(ROOT, 'media', key + '.meta.json'), { force: true });
        return send(res, 200, { ok: true, size: buf.length, dir });
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const meta = await fs.readFile(idx, 'utf8').then(JSON.parse).catch(() => null);
        if (!meta) return send(res, 404, { error: 'Not found' });
        res.writeHead(200, { 'content-type': meta.type, 'content-length': String(meta.size), 'cache-control': 'no-store' });
        if (req.method === 'HEAD') return res.end();
        return res.end(await fs.readFile(path.join(ROOT, 'media', meta.dir, key)));
      }
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
});
server.listen(PORT, () => console.log(`studio-store ${VERSION} on :${PORT}, data in ${ROOT}`));
