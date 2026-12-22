// copy-compare: checks that the studio server has everything Cloudflare has, and can copy what's missing.
// It never deletes anything and never writes to Cloudflare. Without --copy it only reads.
//
//   node copy-compare.mjs --from cloudflare.sqlite --to /Volumes/studio --report ~/Desktop/studio-check [--copy]
//
//   --from    a SQLite file made from the Cloudflare database (see INSTALL.md)
//   --to      the "studio" shared folder, the one with docs/ and media/ in it
//   --report  where to write <name>.md and <name>.json. Not inside a git repository: it lists record names.
//   --copy    also copy records and files that are missing on the server, then compare again.
//             Different or newer copies on the server are only reported, never replaced.
// Exit code: 0 everything matches, 1 differences, 2 couldn't run. Needs Node 22.13 or newer.
import fs from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { DatabaseSync } from 'node:sqlite';

const NEVER = new Set(['settings/_vapid']); // the push-notification key stays on Cloudflare only
const safe = (s) => /^[\w.-]{1,200}$/.test(s) && !s.startsWith('.');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const readJson = async (f) => { let t; try { t = await fs.readFile(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } try { return JSON.parse(t); } catch (e) { return { broken: true }; } };
async function fileSha(f) { const h = crypto.createHash('sha256'); let size = 0; try { for await (const c of createReadStream(f)) { h.update(c); size += c.length; } } catch (e) { if (e.code === 'ENOENT') return null; throw e; } return { sha256: h.digest('hex'), size }; }
async function writeNew(file, data) { await fs.mkdir(path.dirname(file), { recursive: true }); const tmp = file + '.' + crypto.randomBytes(6).toString('hex') + '.tmp';
  try { await fs.writeFile(tmp, data); await fs.link(tmp, file).catch(async (e) => { if (e.code === 'EEXIST') throw e; if (existsSync(file)) throw e; await fs.copyFile(tmp, file, fs.constants.COPYFILE_EXCL); }); } finally { await fs.rm(tmp, { force: true }); } } // refuses to replace a file

export async function compare(from, to, { copy = false } = {}) {
  const db = new DatabaseSync(from, { readOnly: true }), R = { records: { total: 0, same: 0, copied: 0, byCollection: {} }, files: { total: 0, same: 0, copied: 0, bytes: 0, onServerOnly: 0 }, problems: [], notes: [] };
  const bad = (kind, what, name, extra) => R.problems.push({ kind, what, name, ...(extra || {}) });
  try {
    const seen = new Set();
    for (const d of db.prepare('SELECT path, col, client_id, data, updated, deleted FROM docs ORDER BY path').iterate()) {
      if (NEVER.has(d.path)) continue; const [col, id, more] = d.path.split('/'), C = R.records.byCollection[col] = R.records.byCollection[col] || { cloudflare: 0, same: 0 };
      seen.add(d.path); if (!d.deleted) { R.records.total++; C.cloudflare++; }
      if (more !== undefined || !safe(col || '') || !safe(id || '')) { if (!d.deleted) bad('record', 'name the server can’t store', d.path); continue; }
      const f = path.join(to, 'docs', col, id + '.json'); let s = await readJson(f);
      if (d.deleted) { if (s && !s.deleted) bad('record', s.updated > d.updated ? 'newer on the server' : 'deleted on Cloudflare, still on the server', d.path); continue; }
      let data; try { data = JSON.parse(d.data); } catch (e) { bad('record', 'damaged on Cloudflare', d.path); continue; }
      if (!s && copy) { await writeNew(f, JSON.stringify({ path: d.path, col, client_id: d.client_id ?? null, updated: d.updated, deleted: 0, data })); s = await readJson(f); R.records.copied++; }
      if (!s) bad('record', 'missing on the server', d.path); else if (s.broken) bad('record', 'damaged on the server', d.path);
      else if (!s.deleted && isDeepStrictEqual(s.data, data)) { R.records.same++; C.same++; }
      else bad('record', s.updated > d.updated ? 'newer on the server' : s.updated < d.updated ? 'older on the server' : 'different', d.path);
    }
    for (const col of await fs.readdir(path.join(to, 'docs')).catch(() => [])) for (const n of await fs.readdir(path.join(to, 'docs', col)).catch(() => [])) { if (!n.endsWith('.json')) continue; const p = col + '/' + n.slice(0, -5); if (seen.has(p)) continue; const s = await readJson(path.join(to, 'docs', col, n)); if (s && !s.deleted) bad('record', 'only on the server', p); }

    const has = (t) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t), idxOf = (k) => path.join(to, 'media', '.index', k + '.json'), parts = db.prepare('SELECT data FROM media WHERE key=? ORDER BY part'), files = new Set();
    for (const m of db.prepare('SELECT key, type, size FROM media WHERE part=0 ORDER BY key').iterate()) { files.add(m.key); R.files.total++; R.files.bytes += m.size || 0;
      if (!safe(m.key)) { bad('file', 'name the server can’t store', m.key); continue; }
      const buf = Buffer.concat(parts.all(m.key).map((p) => Buffer.from(p.data))); if (buf.length !== m.size) { bad('file', 'incomplete on Cloudflare', m.key, { size: m.size, found: buf.length }); continue; }
      let i = await readJson(idxOf(m.key));
      if (!i && copy) { const dir = 'Unsorted', at = path.join(to, 'media', dir, m.key); if (existsSync(at)) { bad('file', 'on the server without its index', m.key); continue; } // the app's own copy sorts it into its folder later
        await writeNew(at, buf); await writeNew(idxOf(m.key), JSON.stringify({ dir, type: m.type || 'application/octet-stream', size: buf.length, at: new Date().toISOString() })); i = await readJson(idxOf(m.key)); R.files.copied++; }
      if (!i) { bad('file', 'missing on the server', m.key, { size: m.size }); continue; } if (i.broken || typeof i.dir !== 'string' || i.dir.split('/').includes('..')) { bad('file', 'index damaged on the server', m.key); continue; }
      const s = await fileSha(path.join(to, 'media', i.dir, m.key)); if (!s) bad('file', 'missing on the server', m.key, { size: m.size }); else if (s.sha256 !== sha(buf)) bad('file', 'different', m.key, { cloudflare: buf.length, server: s.size }); else R.files.same++;
    }
    if (has('nas_only')) for (const m of db.prepare('SELECT key, size FROM nas_only ORDER BY key').all()) { if (files.has(m.key)) continue; files.add(m.key); R.files.onServerOnly++; // the server has the only copy, so there is nothing to compare it with but its size
      const i = safe(m.key) ? await readJson(idxOf(m.key)) : null, st = i && typeof i.dir === 'string' && !i.dir.split('/').includes('..') ? await fs.stat(path.join(to, 'media', i.dir, m.key)).catch(() => null) : null;
      if (!st) bad('file', 'only copy is missing on the server', m.key, { size: m.size }); else if (m.size && st.size !== m.size) bad('file', 'only copy has the wrong size', m.key, { cloudflare: m.size, server: st.size }); }
    const extra = (await fs.readdir(path.join(to, 'media', '.index')).catch(() => [])).filter((n) => n.endsWith('.json') && !files.has(n.slice(0, -5))).length;
    if (extra) R.notes.push(`${extra} file(s) are on the server but no longer on Cloudflare's list. They may be left over from deleted uploads. Nothing was done to them.`);
  } finally { db.close(); }
  R.ok = !R.problems.length; return R; }

export function toText(R, { copy } = {}) { const groups = {}; for (const p of R.problems) (groups[`${p.kind}: ${p.what}`] = groups[`${p.kind}: ${p.what}`] || []).push(p.name);
  return [`# Cloudflare and studio server compared`, '', new Date().toISOString(), '', R.ok ? '**Everything on Cloudflare is on the server, and it matches.**' : `**${R.problems.length} thing(s) don’t match. Don’t remove anything from Cloudflare yet.**`, '', `- Records: ${R.records.same} of ${R.records.total} match${copy ? `, ${R.records.copied} copied now` : ''}`, `- Files: ${R.files.same} of ${R.files.total} match by checksum (${(R.files.bytes / 1e6).toFixed(1)} MB)${copy ? `, ${R.files.copied} copied now` : ''}`, `- Files kept only on the server: ${R.files.onServerOnly} (checked by size)`, ...R.notes.map((n) => '- ' + n), '', '| Collection | Cloudflare | Match |', '| --- | ---: | ---: |', ...Object.entries(R.records.byCollection).map(([c, n]) => `| ${c} | ${n.cloudflare} | ${n.same} |`), '',
    ...Object.entries(groups).flatMap(([g, L]) => [`## ${g} (${L.length})`, '', ...L.slice(0, 200).map((n) => '- ' + n), ...(L.length > 200 ? [`- and ${L.length - 200} more, in the .json file`] : []), ''])].join('\n'); }

if (process.argv[1] && import.meta.url === new URL('file://' + path.resolve(process.argv[1])).href) {
  const stop = (m) => { console.error(m); process.exit(2); };
  let a; try { a = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' }, report: { type: 'string' }, copy: { type: 'boolean', default: false } } }).values; } catch (e) { stop(e.message); }
  if (!a.from || !a.to || !a.report) stop('Use: node copy-compare.mjs --from cloudflare.sqlite --to <studio folder> --report <name> [--copy]');
  if (!existsSync(a.from)) stop('Can’t find ' + a.from); if (!existsSync(path.join(a.to, 'docs')) && !existsSync(path.join(a.to, 'media'))) stop(`${a.to} has no docs or media folder. Is the studio folder connected?`);
  for (let d = path.dirname(path.resolve(a.report)); ; d = path.dirname(d)) { if (existsSync(path.join(d, '.git'))) stop('The report lists record names, so it can’t be saved inside a git repository. Pick another folder.'); if (d === path.dirname(d)) break; }
  try { const R = await compare(a.from, a.to, a), t = toText(R, a); await fs.writeFile(a.report + '.md', t); await fs.writeFile(a.report + '.json', JSON.stringify(R, null, 1)); console.log(t.split('\n').slice(4, 10).join('\n') + `\nReport: ${a.report}.md`); process.exitCode = R.ok ? 0 : 1; } catch (e) { stop('Stopped: ' + e.message); }
}
