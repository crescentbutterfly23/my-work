// Storage tools: who uses each uploaded file, the Storage page's report and rules, and removing an erased client's files.
// The one rule everything here follows: a file is only ever deleted when nothing in the database points to it any more.
// That is looked up again right before each deletion, and if the lookup can't finish, nothing is deleted.
// index.js passes its own helpers in as H (nas, getDoc, putDoc, delDoc, getConn, driveToken, dbSize, limits).
import { STUDIO_PDFS } from './studio-pdfs.js';
import { REWARD_FILES } from './reward-look.js';

const DAY = 864e5, now = () => Date.now();
const PINNED = new Set([...STUDIO_PDFS.values(), ...REWARD_FILES]); // files the site's own code opens by name: never unused, never deleted
const HEX = /^[0-9a-f]{32}/;
export const LIMITS = { r2: 10e9, kv: 1e9, warnAt: 0.8 }; // free plan; the database limit comes from index.js
export const RULES = { cloud: 'all', recentDays: 30, videosToServer: false, videoMB: 4, unusedDays: 30, versionDays: 90 };
export const cleanRules = (b) => { b = b && typeof b === 'object' ? b : {}; const n = (v, d, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v) || d));
  return { cloud: ['recent', 'needed'].includes(b.cloud) ? b.cloud : 'all', recentDays: n(b.recentDays, 30, 7, 3650), videosToServer: b.videosToServer === true, videoMB: n(b.videoMB, 4, 1, 50), unusedDays: n(b.unusedDays, 30, 7, 3650), versionDays: n(b.versionDays, 90, 7, 3650) }; };

let made = false;
async function tables(env) { if (made) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS erase_files (cid TEXT NOT NULL, key TEXT NOT NULL, state TEXT NOT NULL, why TEXT, md5 TEXT, at INTEGER NOT NULL, PRIMARY KEY (cid, key))"),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS drive_files (id TEXT PRIMARY KEY, key TEXT NOT NULL, client_id TEXT, at INTEGER NOT NULL)'), // which Drive copy belongs to which upload
    env.DB.prepare('CREATE TABLE IF NOT EXISTS doc_files (path TEXT PRIMARY KEY, updated INTEGER NOT NULL, len INTEGER NOT NULL, col TEXT NOT NULL, info TEXT NOT NULL)'), // what the Storage page read in each record last time
    env.DB.prepare('CREATE TABLE IF NOT EXISTS media_sum (key TEXT PRIMARY KEY, sha TEXT NOT NULL)'),
  ]); made = true; }
export async function driveNote(env, id, key, cid) { if (!id || !key) return; await tables(env); await env.DB.prepare('INSERT OR REPLACE INTO drive_files (id, key, client_id, at) VALUES (?,?,?,?)').bind(id, key, cid || null, now()).run(); }

/* ---------- which files does a text point to ---------- */
// Upload names are 32 hex characters plus an ending. Any 32 hex characters count, wherever they are, so an odd way of
// writing a link makes a file look used rather than unused. Signed public links (/p/<base64>.<signature>) are opened up too.
const runsIn = (text) => { let t = String(text || '');
  for (const m of t.matchAll(/\/p(?:\/|%2f|\\+u002f)([\w-]{8,400})\.[0-9a-f]{40}/gi)) { try { t += '\n' + atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); } catch (e) {} }
  return new Set((t.replace(/%2f|\\u002f/gi, '/').match(/[0-9a-f]{32,}/g) || [])); };
export function hexesIn(text, runs) { const out = new Set();
  for (const s of runs || runsIn(text)) { for (let i = 0; i + 32 <= s.length && i < 4096; i++) out.add(s.slice(i, i + 32)); }
  return out; }
const stem = (key) => (HEX.test(key) ? key.slice(0, 32) : null);
const driveIds = (text) => [...String(text || '').matchAll(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?[^"\s]*id=)([\w-]{20,80})/g)].map((m) => m[1]);

/* every live record, and every other table's text, handed to fn one at a time. Throws if any part can't be read. */
// only: names to look for. The database then skips records that hold none of them and no signed link (those have to be opened up here)
async function eachText(env, fn, only, tablesOnly) {
  const pick = only ? ` AND (${only.map((_, i) => `instr(data, ?${i + 2}) > 0`).concat("data LIKE '%/p/%'", "data LIKE '%/p\\%2f%' ESCAPE '\\'", "data LIKE '%/p\\\\%u002f%' ESCAPE '\\'").join(' OR ')})` : '';
  if (!tablesOnly) for (let last = ''; ;) { const { results } = await env.DB.prepare(`SELECT path, col, client_id, data FROM docs WHERE deleted=0 AND path > ?1${pick} ORDER BY path LIMIT 500`).bind(last, ...(only || [])).all();
    for (const r of results) fn(r); if (results.length < 500) break; last = results[results.length - 1].path; }
  const SKIP = /^(docs|doc_files|media|media_sum|erase_files|drive_files|nas_\w+|sqlite_.*|_cf_.*|d1_.*)$/, cols = {}; // file bookkeeping, not uses
  for (const r of (await env.DB.prepare("SELECT m.name t, p.name c, p.type ty FROM sqlite_master m, pragma_table_info(m.name) p WHERE m.type='table' AND m.name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\'").all()).results)
    if (!SKIP.test(r.t) && !/BLOB|INT|REAL/i.test(r.ty || '')) (cols[r.t] = cols[r.t] || []).push(r.c);
  const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const sel = Object.entries(cols).map(([t, cs]) => `SELECT '${t.replace(/'/g, "''")}' t, ${cs.map((c) => `coalesce(${q(c)},'')`).join("||' '||")} x FROM ${q(t)}`);
  for (let i = 0; i < sel.length; i += 5) for (const r of (await env.DB.prepare(sel.slice(i, i + 5).join(' UNION ALL ')).all()).results) fn({ path: r.t + '/', col: r.t, client_id: null, data: r.x, table: true });
}

const ID_PRE = /^(strategy|hfiles|hboards|cplan)$/;
/* whose record is it: the client it's filed under, or the client its id or contents name. null = the studio */
export function ownerOf(r, clients) { if (r.table) return null; const id = String(r.path).slice(r.path.indexOf('/') + 1); if (r.col === 'clients') return id; let d = {}; try { d = JSON.parse(r.data) || {}; } catch (e) {}
  for (const x of [r.client_id, d.clientId, d.cid]) if (x) return String(x);
  if (clients.has(id)) return id; const p = id.split('--')[0]; return ID_PRE.test(r.col) && p ? p : null; }

const flags = (r) => { let draft = /^(tmpl|vproj|wver|mjobs)$/.test(r.col), posted = false; if (r.col === 'posts') { try { const st = JSON.parse(r.data).status || 'Idea'; draft = /^(Idea|Write|Design|Draft)$/.test(st); posted = /^(Posted|Published)$/.test(st); } catch (e) {} } return { draft, posted }; };
/* files = keys to look for. Answers Map key -> [{ path, col, owner }] for the ones something still uses */
async function usesOf(env, keys, clients, few) {
  const by = new Map(), odd = [], out = new Map();
  for (const k of keys) { const s = stem(k); if (s) by.set(s, (by.get(s) || []).concat(k)); else odd.push([k, k.replace(/^drive:/, '')]); }
  const only = few ? [...by.keys(), ...odd.map((o) => o[1])] : null;
  const stats = { docs: 0, docBytes: 0 }, versions = [];
  await eachText(env, (r) => { if (!r.table) { stats.docs++; stats.docBytes += r.data.length; if (r.col === 'wver') versions.push(r); }
    const hit = new Set(); for (const h of hexesIn(r.data)) for (const k of by.get(h) || []) hit.add(k); for (const [k, n] of odd) if (r.data.includes(n)) hit.add(k);
    if (!hit.size) return; const owner = ownerOf(r, clients), { draft, posted } = flags(r);
    for (const k of hit) { if (!out.has(k)) out.set(k, []); out.get(k).push({ path: r.table ? '' : r.path, col: r.col, owner, draft, posted }); } }, only);
  return { uses: out, stats, versions };
}
// Who uses which file, for the Storage page. Reading every record at once is more than the free plan allows, so each one is read
// once, a few at a time, and again only after it changes. Answers { more } until all are read. Only suggestions come from this:
// deleting and moving look the file up again in the records themselves.
const STEP = 7e5;
async function usesRead(env, keys, clients) { await tables(env);
  const { results: stale } = await env.DB.prepare('SELECT d.path, LENGTH(d.data) len FROM docs d LEFT JOIN doc_files c ON c.path=d.path AND c.updated=d.updated AND c.len=LENGTH(d.data) WHERE d.deleted=0 AND c.path IS NULL ORDER BY d.path').all();
  if (stale.length) { const take = []; let n = 0; for (const s of stale) { if (take.length && (n + s.len > STEP || take.length >= 150)) break; take.push(s.path); n += s.len; }
    const { results } = await env.DB.prepare('SELECT path, col, client_id, data, updated, LENGTH(data) len FROM docs WHERE deleted=0 AND path IN (SELECT value FROM json_each(?))').bind(JSON.stringify(take)).all();
    const rows = results.map((r) => { const f = flags(r); return [r.path, r.updated, r.len, r.col, JSON.stringify({ o: ownerOf(r, clients), d: f.draft, p: f.posted, r: [...runsIn(r.data)] })]; });
    await env.DB.prepare("INSERT OR REPLACE INTO doc_files (path, updated, len, col, info) SELECT value->>0, value->>1, value->>2, value->>3, value->>4 FROM json_each(?)").bind(JSON.stringify(rows)).run();
    if (stale.length > take.length) return { more: stale.length - take.length, read: take.length }; }
  await env.DB.prepare('DELETE FROM doc_files WHERE path NOT IN (SELECT path FROM docs WHERE deleted=0)').run();
  const by = new Map(), odd = [], out = new Map(), stats = { docs: 0, docBytes: 0 }, put = (k, u) => { if (!out.has(k)) out.set(k, []); out.get(k).push(u); };
  for (const k of keys) { const s = stem(k); if (s) by.set(s, (by.get(s) || []).concat(k)); else odd.push([k, k.replace(/^drive:/, '')]); }
  const seen = (runs, u) => { const hit = new Set(); for (const h of hexesIn('', runs)) for (const k of by.get(h) || []) hit.add(k); for (const k of hit) put(k, u); };
  for (const r of (await env.DB.prepare('SELECT path, len, col, info FROM doc_files').all()).results) { const i = JSON.parse(r.info); stats.docs++; stats.docBytes += r.len; seen(i.r, { path: r.path, col: r.col, owner: i.o, draft: i.d, posted: i.p }); }
  if (odd.length) for (const r of (await env.DB.prepare('SELECT d.path, d.col, k.value name FROM docs d, json_each(?) k WHERE d.deleted=0 AND instr(d.data, k.value) > 0').bind(JSON.stringify(odd.map((o) => o[1]))).all()).results) for (const [k, n] of odd) if (n === r.name) put(k, { path: r.path, col: r.col, owner: null, draft: false, posted: false });
  await eachText(env, (r) => { seen(runsIn(r.data), { path: '', col: r.col, owner: null, draft: false, posted: false }); for (const [k, n] of odd) if (r.data.includes(n)) put(k, { path: '', col: r.col, owner: null }); }, null, true);
  return { uses: out, stats, versions: (await env.DB.prepare("SELECT path, col, data FROM docs WHERE col='wver' AND deleted=0").all()).results }; }
async function clientNames(env) { const m = new Map(); for (const r of (await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all()).results) { let n = ''; try { n = JSON.parse(r.data).client; } catch (e) {} m.set(r.path.slice(8), n || r.path.slice(8)); } return m; }

/* one last look at a single file, straight from the database, just before it goes */
async function stillUsed(env, key) { if (PINNED.has(key)) return true; const n = stem(key) || key.replace(/^drive:/, ''); return !!(await env.DB.prepare('SELECT 1 x FROM docs WHERE deleted=0 AND instr(data, ?) > 0 LIMIT 1').bind(n).first()); }

const digest = async (alg, buf) => [...new Uint8Array(await crypto.subtle.digest(alg, buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function cloudBytes(env, key) { const parts = []; for (let i = 0; ; i++) { const r = await env.DB.prepare('SELECT size, data FROM media WHERE key=? AND part=?').bind(key, i).first(); if (!r) break; parts.push({ size: r.size, d: new Uint8Array(r.data) }); }
  if (!parts.length) return null; const n = parts.reduce((a, p) => a + p.d.length, 0); if (n !== parts[0].size) return null; // a part is missing: treat it as unreadable
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p.d, o); o += p.d.length; } return out; }
const hasServer = (env) => !!(env.SERVER && env.SERVER_KEY);
async function serverSum(env, H, key) { if (!hasServer(env)) return { off: true }; let r; try { r = await H.nas(env, '/media/' + encodeURIComponent(key) + '/sum'); } catch (e) { return { off: true }; }
  if (r.ok) return r.json(); const j = await r.json().catch(() => ({})); return r.status === 404 && j.code === 'no-file' ? { none: true } : { old: r.status === 404, off: r.status !== 404 }; }

/* delete one file everywhere the app keeps it: the studio server first, then Cloudflare. Answers { gone } or { wait, why } */
async function removeFile(env, H, key, forever) { // to the server's trash, unless forever (Delete my data)
  if (await stillUsed(env, key)) return { used: true };
  let md5 = ''; const row = await env.DB.prepare('SELECT size FROM media WHERE key=? AND part=0').bind(key).first();
  if (hasServer(env)) { let r; try { r = await H.nas(env, '/media/' + encodeURIComponent(key) + (forever ? '?forever=1' : ''), { method: 'DELETE' }); } catch (e) { return { wait: true, why: 'server-off' }; }
    if (!r.ok) return { wait: true, why: r.status === 404 ? 'server-old' : 'server-off' }; // 1.6 answers 200 even when it has no such file; a 404 is a version without deleting
    md5 = (await r.json().catch(() => ({}))).md5 || ''; }
  else if (await env.DB.prepare('SELECT 1 x FROM nas_media WHERE key=?1 UNION SELECT 1 FROM nas_only WHERE key=?1').bind(key).first()) return { wait: true, why: 'server-off' };
  if (!md5 && row) { const b = await cloudBytes(env, key); if (b) md5 = await digest('MD5', b); }
  await env.DB.batch(['media', 'nas_media', 'nas_only', 'nas_move', 'media_sum'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE key=?`).bind(key)));
  return { gone: true, md5 };
}

/* ---------- Delete my data: the files ----------
   1. eraseCollect runs before the client's records go: it writes down every file those records point to.
   2. eraseStep runs after, a few files at a time (from the page, then every 15 minutes until done). A file goes only if no
      record left anywhere uses it. The rest are kept and listed on the client's record. */
export async function eraseCollect(env, cid, more = []) { await tables(env); const clients = await clientNames(env), keys = new Set();
  const known = (await env.DB.prepare('SELECT key FROM media WHERE part=0 UNION SELECT key FROM nas_only UNION SELECT key FROM nas_media').all()).results.map((r) => r.key), by = new Map(), odd = [];
  for (const k of known) { const s = stem(k); if (s) by.set(s, (by.get(s) || []).concat(k)); else odd.push(k); }
  await eachText(env, (r) => { if (ownerOf(r, clients) !== cid) return; for (const h of hexesIn(r.data)) for (const k of by.get(h) || []) keys.add(k); for (const k of odd) if (r.data.includes(k)) keys.add(k); for (const d of driveIds(r.data)) keys.add('drive:' + d); });
  for (const h of hexesIn(more.join('\n'))) for (const k of by.get(h) || []) keys.add(k); // files kept outside the records: receipts
  for (const r of (await env.DB.prepare('SELECT id, key FROM drive_files WHERE client_id=?').bind(cid).all()).results) keys.add(r.key); // uploaded for them, even if nothing uses it now or only the Drive copy is left
  await env.DB.prepare("INSERT INTO erase_files (cid, key, state, at) SELECT ?1, value, 'todo', ?2 FROM json_each(?3) WHERE true ON CONFLICT(cid, key) DO UPDATE SET state='todo', at=excluded.at").bind(cid, now(), JSON.stringify([...keys])).run();
  return keys.size; }

const WHAT = { tmpl: 'a template', posts: 'a post', brand: 'a brand kit', products: 'a product', catalog: 'a catalog', strategy: 'a document', dfiles: 'the studio’s private files', cinfo: 'private client notes', vproj: 'a video project', sites: 'a website', pubpages: 'a published page', wver: 'a saved website version', invoices: 'an invoice', contracts: 'an agreement', msgs: 'a message', mjobs: 'a mockup' };
const whereOf = (L, names, cid) => [...new Set(L.map((u) => (WHAT[u.col] || u.col) + (u.owner === cid ? ' (studio record of this client)' : u.owner ? ' · ' + (names.get(u.owner) || u.owner) : ' · Studio')))].slice(0, 4).join(', ');

// The records that go when the studio confirms. Business Hub folders and boards aren't filed by client_id, so they're found by their address.
export const eraseRecords = async (env, cid) => (await env.DB.prepare("SELECT path FROM docs WHERE deleted=0 AND ((client_id=?1 AND col != 'clients') OR (col IN ('hfiles','hboards') AND substr(path, instr(path,'/')+1, length(?1)+2) = ?1 || '--')) ORDER BY path").bind(cid).all()).results.map((r) => r.path);

// 3 files a time: the free plan allows 50 database queries per run
export async function eraseStep(env, H, cid, max = 3) { await tables(env);
  const c = await H.getDoc(env, 'clients/' + cid); if (!c || !c.data.erased) return { error: 'This client’s data hasn’t been erased' }; // never before the records are gone
  const names = await clientNames(env), { results: todo } = await env.DB.prepare("SELECT key FROM erase_files WHERE cid=? AND state IN ('todo','wait') ORDER BY state, at LIMIT ?").bind(cid, max).all();
  if (todo.length) { const { uses } = await usesOf(env, todo.map((t) => t.key), names);
    const set = (key, state, why, md5) => env.DB.prepare('UPDATE erase_files SET state=?, why=?, md5=?, at=? WHERE cid=? AND key=?').bind(state, why || '', md5 || '', now(), cid, key).run();
    for (const { key } of todo) { const u = uses.get(key);
      if (PINNED.has(key)) { await set(key, 'kept', 'the studio’s website'); continue; }
      if (u) { await set(key, 'kept', whereOf(u, names, cid), await keptMd5(env, H, key)); continue; }
      if (key.startsWith('drive:')) { const r = await driveDelete(env, H, key.slice(6)); await set(key, r === true ? 'gone' : r === 'wait' ? 'wait' : 'left', r === true ? '' : r === 'wait' ? 'drive-off' : 'in Google Drive'); continue; }
      const r = await removeFile(env, H, key, true); await set(key, r.gone ? 'gone' : r.used ? 'kept' : 'wait', r.used ? 'a record saved just now' : r.why, r.used ? await keptMd5(env, H, key) : r.md5); } }
  // the server's trash: nothing of theirs goes in from now on, and what's there goes
  let trash = !hasServer(env) || (c.data.erased.files || {}).trash === true; if (!trash) { const nm = String(c.data.client || '').replace(/[\/\\]/g, '-'), twin = [...names].some(([id, x]) => id !== cid && String(x) === String(c.data.client)); try { const r = await H.nas(env, '/forget', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cid, name: twin ? '' : nm }) }); trash = r.ok || r.status === 404; } catch (e) {} } // 404: a version without a trash
  const n = {}; for (const r of (await env.DB.prepare('SELECT state, COUNT(*) n FROM erase_files WHERE cid=? GROUP BY state').bind(cid).all()).results) n[r.state] = r.n;
  let drive = (c.data.erased.files || {}).drive || null; if (!n.todo && !n.wait && (!drive || drive.waiting)) drive = await eraseDrive(env, H, cid, c.data.client || cid, names, drive);
  const kept = (await env.DB.prepare("SELECT key, why FROM erase_files WHERE cid=? AND state='kept' LIMIT 200").bind(cid).all()).results, why = (await env.DB.prepare("SELECT why FROM erase_files WHERE cid=? AND state='wait' LIMIT 1").bind(cid).first() || {}).why || '';
  if (drive && n.left && !drive.links) drive = { ...drive, left: (drive.left || 0) + n.left, links: n.left };
  const files = { removed: n.gone || 0, left: (n.todo || 0) + (n.wait || 0), trash, waiting: !n.todo && n.wait ? why : !n.todo && !trash ? 'server-off' : '', kept, keptCount: n.kept || 0, drive, done: !n.todo && !n.wait && trash && !(drive && drive.waiting), at: new Date().toISOString() };
  const cur = await H.getDoc(env, 'clients/' + cid); await H.putDoc(env, 'clients/' + cid, { ...cur.data, erased: { ...cur.data.erased, files } });
  if (files.done) await env.DB.prepare("DELETE FROM erase_files WHERE cid=? AND state='gone'").bind(cid).run();
  return files; }

/* the cron carries on with whatever is unfinished: files the page didn't get to, or a server that was off */
export async function eraseContinue(env, H) { await tables(env); const { results } = await env.DB.prepare("SELECT path FROM docs WHERE col='clients' AND deleted=0 AND json_extract(data,'$.erased.files.done')=0 ORDER BY updated LIMIT 1").all();
  if (!results[0]) return { idle: true }; return eraseStep(env, H, results[0].path.slice(8), 1); } // one file: other jobs share this run's 50 queries

// a kept file's md5, so its Drive copy can be recognised and kept as well
async function keptMd5(env, H, key) { if (key.startsWith('drive:') || !env.GOOGLE_CLIENT_ID) return ''; const s = await serverSum(env, H, key); if (s.md5) return s.md5; const b = await cloudBytes(env, key); return b ? digest('MD5', b) : ''; }
async function driveOn(env, H) { if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null; const c = await H.getConn(env, '_studio', 'gdrive'); return c ? { c, tok: await H.driveToken(env, c) } : null; }
async function driveDelete(env, H, id, d) { try { d = d || await driveOn(env, H); if (!d) return 'left'; const r = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id), { method: 'DELETE', headers: { authorization: 'Bearer ' + d.tok } });
  return r.ok ? true : r.status === 404 || r.status === 403 ? 'left' : 'wait'; } catch (e) { return 'wait'; } }
/* The Drive copies. One goes only when it's known to be the copy of a file just removed: written down at upload time, or the
   same content (md5) as a removed file. Same content as a kept file, or no match: it stays and is counted for a check by hand. */
async function eraseDrive(env, H, cid, name, names, before) { let d; try { d = await driveOn(env, H); } catch (e) { return { waiting: true }; } if (!d) return { off: true };
  const cname = String(name).replace(/[\/\\]/g, '-'), folders = Object.entries(d.c.info.folders || {}).filter(([k]) => k.startsWith(cname + '/')).map(([, id]) => id); if (!folders.length) return { removed: 0, left: 0 };
  const twin = [...names].some(([id, n]) => id !== cid && String(n).replace(/[\/\\]/g, '-') === cname); // two clients with one name share a Drive folder
  const gone = new Set(), goneMd5 = new Set(), keptMd5 = new Set(); let blind = twin;
  for (const r of (await env.DB.prepare('SELECT key, state, md5 FROM erase_files WHERE cid=?').bind(cid).all()).results) { if (r.key.startsWith('drive:')) continue;
    if (r.state === 'gone') { gone.add(r.key); if (r.md5) goneMd5.add(r.md5); }
    else if (r.state === 'kept') { if (r.md5) keptMd5.add(r.md5); else blind = true; } } // can't compare with a kept file: match by record only
  const noted = new Map((await env.DB.prepare('SELECT id, key FROM drive_files WHERE client_id=?').bind(cid).all()).results.map((r) => [r.id, r.key])), done = [], out = { removed: (before && before.removed) || 0, left: 0, folder: 'https://drive.google.com/drive/folders/' + folders[0] };
  try { for (const f of folders) for (let page = ''; ;) {
      const r = await fetch('https://www.googleapis.com/drive/v3/files?pageSize=1000&fields=nextPageToken,files(id,md5Checksum,mimeType)&q=' + encodeURIComponent(`'${f}' in parents and trashed=false`) + (page ? '&pageToken=' + page : ''), { headers: { authorization: 'Bearer ' + d.tok } }); if (!r.ok) return { ...out, waiting: true };
      const j = await r.json(); for (const x of j.files || []) { const m = x.md5Checksum || '', k = noted.get(x.id), ok = k ? gone.has(k) && !keptMd5.has(m) : !blind && !!m && goneMd5.has(m) && !keptMd5.has(m);
        if (ok && done.length >= 15) return { ...out, waiting: true, more: true }; // the rest next time
        const res = ok ? await driveDelete(env, H, x.id, d) : 'left'; if (res === true) { out.removed++; done.push(x.id); } else if (res === 'wait') return { ...out, waiting: true }; else out.left++; }
      page = j.nextPageToken || ''; if (!page) break; } } catch (e) { return { ...out, waiting: true }; }
  finally { if (done.length) await env.DB.prepare('DELETE FROM drive_files WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(done)).run(); }
  return out; }

/* ---------- the Storage page ---------- */
const kindOf = (t, u) => (u.length && u.every((x) => x.draft) ? 'drafts' : /^image\//.test(t) ? 'photos' : /^video\//.test(t) ? 'videos' : /pdf|text|word|sheet|presentation|zip|postscript|document/.test(t) ? 'documents' : 'other');
async function filesOf(env) { const F = new Map();
  for (const r of (await env.DB.prepare('SELECT m.key, m.type, m.size, n.at FROM media m LEFT JOIN nas_media n ON n.key=m.key WHERE m.part=0').all()).results) F.set(r.key, { key: r.key, type: r.type || '', size: r.size || 0, cloud: true, server: r.at != null, at: r.at || 0 });
  for (const r of (await env.DB.prepare('SELECT key, type, size, at FROM nas_only').all()).results) { const f = F.get(r.key); if (f) f.server = true; else F.set(r.key, { key: r.key, type: r.type || '', size: r.size || 0, cloud: false, server: true, at: r.at || 0 }); }
  return F; }
// Work only the studio opens: it can wait for the server. Posts still to go out, pages, products, orders, messages and the like stay online too.
// Small brand files stay as well: logos are on order pages, reward cards and emails.
const INHOUSE = /^(tmpl|vproj|wver|mjobs|mockups|strategy|dfiles|cinfo|cplan|brand)$/;
const inHouse = (f, u) => !PINNED.has(f.key) && u.every((x) => x.posted || (INHOUSE.test(x.col) && !(x.col === 'brand' && f.size < 5e5)));
const offloads = (f, R, u = []) => f.cloud && f.server && f.at > 0 && ((R.cloud === 'needed' && f.at < now() - DAY && inHouse(f, u)) ||(R.cloud === 'recent' && f.at < now() - R.recentDays * DAY) || (R.videosToServer && /^video\//.test(f.type) && f.size >= R.videoMB * 1e6));
const unusedNow = (f, u, R) => !u && !PINNED.has(f.key) && f.at > 0 && f.at < now() - R.unusedDays * DAY; // no upload date known: not listed
const oldVersions = (V, R) => { const by = {}; for (const r of V) { let d; try { d = JSON.parse(r.data); } catch (e) { continue; } if (d.siteId && d.at) (by[d.siteId] = by[d.siteId] || []).push({ id: r.path.slice(5), name: d.name || '', at: d.at, size: r.data.length }); }
  return Object.values(by).flatMap((L) => L.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(3)).filter((v) => Date.parse(v.at) < now() - R.versionDays * DAY); }; // the newest 3 of each page always stay

const checkOf = (row, F) => { const l = row && JSON.parse(row.v).last; return l ? { at: l.at, docs: l.docs, files: l.files, fixed: l.fixed.length, lost: l.lost.filter((k) => F.has(k)) } : null; }; // the last full backup check (nas-check.js)
async function report(env, H) { const [F, names, rd, h, ck] = [await filesOf(env), await clientNames(env), await H.getDoc(env, 'settings/storage'), await env.DB.prepare("SELECT v FROM nas_state WHERE k='health'").first(), await env.DB.prepare("SELECT v FROM nas_state WHERE k='check'").first()], w = await env.DB.prepare("SELECT v FROM nas_state WHERE k='workshop'").first();
  const R = cleanRules(rd && rd.data), read = await usesRead(env, F.keys(), names); if (read.more) return read;
  const { uses, stats, versions } = read, rows = {}, unused = [], move = [], same = {};
  const brief = (f) => { const u = uses.get(f.key) || []; return { key: f.key, type: f.type, size: f.size, at: f.at, cloud: f.cloud, server: f.server, where: u.length ? whereOf(u, names) : PINNED.has(f.key) ? 'the studio’s website' : '', canDelete: unusedNow(f, uses.get(f.key), R) }; };
  for (const f of F.values()) { const u = uses.get(f.key) || [], own = [...new Set(u.map((x) => x.owner || ''))], id = !u.length ? '_unused' : own.length > 1 ? '_shared' : own[0] || '_studio';
    const r = rows[id] = rows[id] || { id, name: { _unused: 'Not used anywhere', _shared: 'Shared by more than one', _studio: 'Studio' }[id] || names.get(id) || id, files: 0, server: 0, cloud: 0, kinds: {} }, k = kindOf(f.type, u);
    r.files++; if (f.cloud) r.cloud += f.size; if (f.server) { r.server += f.size; r.kinds[k] = (r.kinds[k] || 0) + f.size; }
    if (unusedNow(f, uses.get(f.key), R)) unused.push(brief(f)); if (offloads(f, R, u)) move.push(brief(f)); if (f.size) (same[f.size + '|' + f.type] = same[f.size + '|' + f.type] || []).push(f); }
  const health = h ? JSON.parse(h.v) : null, big = (a, b) => b.size - a.size, dup = Object.values(same).filter((L) => L.length > 1).sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
  return { rules: R, warnAt: LIMITS.warnAt, db: { used: await H.dbSize(env), limit: H.dbLimit(), docs: stats.docs, docBytes: stats.docBytes }, r2: { used: 0, limit: LIMITS.r2 }, kv: { used: 0, limit: LIMITS.kv },
    server: health && { ok: !!health.ok, free: health.freeBytes, total: health.totalBytes, version: health.version || '', canDelete: verOk(health.version), trash: verOk(health.version, 7) }, workshop: w && JSON.parse(w.v), check: checkOf(ck, F), clients: Object.values(rows).sort((a, b) => b.server + b.cloud - a.server - a.cloud),
    unused: unused.sort(big).slice(0, 300), unusedCount: unused.length, move: move.sort(big).slice(0, 300), moveCount: move.length, moveBytes: move.reduce((a, f) => a + f.size, 0), same: dup.slice(0, 60).map((L) => L.slice(0, 10).map(brief)), versions: oldVersions(versions, R).slice(0, 300) }; }
export const verOk = (v, min = 6) => { const [a, b] = String(v || '0').split('.').map(Number); return a > 1 || (a === 1 && b >= min); };

/* A big video is kept on the studio server in pieces (each upload can only carry so much). This plays them as one file:
   /api/storage/joined/<piece>-<piece>-….mp4, each piece named by its 32 hex characters, so every piece counts as used.
   Only the pieces a player asks for are fetched, one at a time, and nothing is copied to Cloudflare. */
const VID = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
export function rangeOf(h, total) { const m = /^bytes=(\d*)-(\d*)$/.exec(String(h || '').trim()); if (!m || (!m[1] && !m[2])) return null;
  const a = m[1] ? +m[1] : Math.max(0, total - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], total - 1) : total - 1; return a > b || a >= total ? { bad: true } : { a, b }; }
async function joined(req, env, name, H) {
  const m = /^([0-9a-f]{32}(?:-[0-9a-f]{32}){0,79})\.(mp4|m4v|mov|webm)$/.exec(name); if (!m) return H.err(404, 'Not found');
  const ids = m[1].split('-'), rows = (await env.DB.batch(ids.map((k) => env.DB.prepare('SELECT key, size FROM nas_only WHERE key >= ?1 AND key < ?2 LIMIT 1').bind(k, k + '~')))).map((r) => r.results[0]);
  if (rows.some((r) => !r || !r.size)) return H.err(404, 'Part of this video is missing');
  const total = rows.reduce((n, r) => n + r.size, 0), r = rangeOf(req.headers.get('range'), total), head = { 'content-type': VID[m[2]], 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' };
  if (r && r.bad) return new Response(null, { status: 416, headers: { ...head, 'content-range': 'bytes */' + total } });
  const from = r ? r.a : 0, to = r ? r.b : total - 1; if (r) head['content-range'] = `bytes ${from}-${to}/${total}`; head['content-length'] = String(to - from + 1);
  const want = []; let at = 0; for (const p of rows) { const lo = Math.max(from, at) - at, hi = Math.min(to, at + p.size - 1) - at; if (lo <= hi) want.push({ key: p.key, lo, hi }); at += p.size; }
  const open = async (p) => { const x = await H.nas(env, '/media/' + encodeURIComponent(p.key)); if (!x.ok || !x.body) throw new Error('server ' + x.status); return x.body.getReader(); };
  let i = 0, rd, pos = 0; try { rd = await open(want[0]); } catch (e) { return H.err(503, 'The TerraMaster can’t be reached right now. Try again when it’s back on.'); }
  const body = new ReadableStream({ async pull(c) { for (;;) { const p = want[i], { done, value } = await rd.read();
    if (done) { if (pos <= p.hi) throw new Error('A piece arrived short'); }
    else { const s = pos, e = pos + value.length; pos = e; const cut = e > p.lo && s <= p.hi ? value.subarray(Math.max(0, p.lo - s), Math.min(value.length, p.hi + 1 - s)) : null; if (cut) c.enqueue(cut); if (pos <= p.hi) { if (cut) return; continue; } await rd.cancel().catch(() => {}); }
    if (++i >= want.length) return c.close(); rd = await open(want[i]); pos = 0; if (!done) return; } }, cancel() { return rd.cancel().catch(() => {}); } });
  return new Response(body, { status: r ? 206 : 200, headers: head }); }

export async function storageRoute(req, env, me, path, H) {
  if (!me.owner) return H.err(403, 'Only the studio owner can do this'); await tables(env);
  if (path === '/api/storage/report' && req.method === 'GET') return H.json(await report(env, H));
  if (path === '/api/storage/trash' && req.method === 'GET') { let r; try { r = await H.nas(env, '/trash'); } catch (e) { return H.json({ off: true, files: [], docs: [] }); } if (!r.ok) return H.json({ old: r.status === 404, off: r.status !== 404, files: [], docs: [] });
    const t = await r.json(), names = await clientNames(env), late = (a, b) => b.trashed - a.trashed; return H.json({ files: t.files.sort(late).slice(0, 300), docs: t.docs.sort(late).slice(0, 300).map((d) => ({ ...d, what: WHAT[d.col] || d.col, client: d.client_id ? names.get(d.client_id) || '' : 'Studio' })), count: t.files.length + t.docs.length, bytes: t.files.reduce((a, f) => a + f.size, 0) }); }
  if (path.startsWith('/api/storage/trash/') && req.method === 'GET') { const k = path.slice(19); if (!/^[\w.-]{6,200}$/.test(k)) return H.err(404, 'Not found'); const r = await H.nas(env, '/trash/files/' + encodeURIComponent(k)).catch(() => null); if (!r || !r.ok) return H.err(404, 'Not found');
    return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox' } }); }
  if (path.startsWith('/api/storage/joined/') && req.method === 'GET') return joined(req, env, path.slice(20), H);
  if (req.method !== 'POST') return H.err(405, 'Not allowed'); const b = await req.json().catch(() => ({})), rd = await H.getDoc(env, 'settings/storage'), R = cleanRules(rd && rd.data);
  if (path === '/api/storage/rules') { const r = cleanRules(b); await H.putDoc(env, 'settings/storage', r); return H.json({ rules: r }); } // saving a rule only changes what the page suggests
  const keys = [...new Set((Array.isArray(b.keys) ? b.keys : []).map(String).filter((k) => /^[\w.-]{6,200}$/.test(k)))].slice(0, 3); // a few per request: 50 database queries is the free plan's limit
  if (path === '/api/storage/sums') { const out = {}; // fingerprints, to tell real duplicates from files that only have the same size
    for (const k of keys) { const c = await env.DB.prepare('SELECT sha FROM media_sum WHERE key=?').bind(k).first(); if (c) { out[k] = c.sha; continue; }
      const d = await cloudBytes(env, k), s = d ? { sha256: await digest('SHA-256', d) } : await serverSum(env, H, k); if (s.sha256) { out[k] = s.sha256; await env.DB.prepare('INSERT OR REPLACE INTO media_sum (key, sha) VALUES (?,?)').bind(k, s.sha256).run(); } }
    return H.json({ sums: out }); }
  if (b.confirm !== true) return H.err(400, 'Confirm first');
  if (path === '/api/storage/delete') { const F = await filesOf(env), { uses } = await usesOf(env, keys, await clientNames(env), true), out = []; // checked again here, whatever the page says
    const twinOf = async (k, f) => { // an unused copy can go after a day when the same file stays: one that's used, or one not picked here
      if (!f || f.at <= 0 || f.at > now() - DAY || uses.get(k) || PINNED.has(k)) return false; const s = await env.DB.prepare('SELECT sha FROM media_sum WHERE key=?').bind(k).first(); if (!s) return false;
      return (await env.DB.prepare('SELECT key FROM media_sum WHERE sha=?1 AND key != ?2').bind(s.sha, k).all()).results.some((t) => F.has(t.key) && !keys.includes(t.key)); };
    for (const k of keys) { const f = F.get(k); if (!f || !(unusedNow(f, uses.get(k), R) || (b.copies === true && await twinOf(k, f)))) { out.push({ key: k, kept: 'in use or too new' }); continue; } const r = await removeFile(env, H, k); out.push(r.gone ? { key: k, gone: true } : { key: k, kept: r.used ? 'in use' : r.why }); }
    return H.json({ files: out }); }
  if (path === '/api/storage/move') { const F = await filesOf(env), { uses } = await usesOf(env, keys, await clientNames(env), true), out = []; // Cloudflare's copy goes only once the server's copy has the same fingerprint
    for (const k of keys) { const f = F.get(k); if (!f || !offloads(f, R, uses.get(k) || [])) { out.push({ key: k, kept: 'not in your rules' }); continue; }
      const s = await serverSum(env, H, k), d = s.sha256 ? await cloudBytes(env, k) : null; if (!d || (await digest('SHA-256', d)) !== s.sha256) { out.push({ key: k, kept: s.old ? 'server-old' : s.off ? 'server-off' : 'the server’s copy doesn’t match' }); continue; }
      await env.DB.batch([env.DB.prepare('INSERT OR REPLACE INTO nas_only (key, type, size, at) VALUES (?,?,?,?)').bind(k, f.type, f.size, f.at), env.DB.prepare('DELETE FROM media WHERE key=?').bind(k)]); out.push({ key: k, gone: true }); }
    return H.json({ files: out }); }
  if (path === '/api/storage/restore' || path === '/api/storage/forever') { const out = [], back = path.endsWith('restore'), docs = (Array.isArray(b.docs) ? b.docs : []).map(String).filter((p) => /^[\w-]{1,40}\/[\w.-]{1,200}$/.test(p)).slice(0, 3);
    const ask = async (p, i) => { try { const r = await H.nas(env, '/trash/' + p, i); return { ok: r.ok, none: r.status === 404, d: await r.json().catch(() => ({})) }; } catch (e) { return { off: true, d: {} }; } }, why = (r) => r.none ? 'not in the trash any more' : 'server-off';
    for (const k of keys) { const r = await ask('files/' + encodeURIComponent(k) + (back ? '/restore' : ''), { method: back ? 'POST' : 'DELETE' });
      if (r.ok && back) await env.DB.prepare('INSERT OR REPLACE INTO nas_only (key, type, size, at) VALUES (?,?,?,?)').bind(k, r.d.type || '', r.d.size || 0, Date.parse(r.d.at) || now()).run(); out.push(r.ok ? { key: k, gone: true } : { key: k, kept: why(r) }); }
    for (const p of docs) { const at = 'docs/' + p.split('/').map(encodeURIComponent).join('/'); if (!back) { const r = await ask(at, { method: 'DELETE' }); out.push(r.ok ? { key: p, gone: true } : { key: p, kept: why(r) }); continue; }
      const r = await ask(at); if (!r.ok || r.d.path !== p) { out.push({ key: p, kept: why(r) }); continue; } // only over a deleted record: one made again since then is never replaced
      const w = await env.DB.prepare('INSERT INTO docs (path,col,client_id,data,updated,deleted) VALUES (?1,?2,?3,?4,?5,0) ON CONFLICT(path) DO UPDATE SET data=?4, client_id=?3, updated=?5, deleted=0 WHERE docs.deleted=1 RETURNING path').bind(p, p.split('/')[0], r.d.client_id ?? null, typeof r.d.data === 'string' ? r.d.data : JSON.stringify(r.d.data), now()).all();
      if (w.results.length) { await ask(at, { method: 'DELETE' }); out.push({ key: p, gone: true }); } else out.push({ key: p, kept: 'there’s already one in its place' }); }
    return H.json({ files: out }); }
  if (path === '/api/storage/versions') { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='wver' AND deleted=0").all(), ok = new Set(oldVersions(results, R).map((v) => v.id)); let n = 0;
    for (const id of (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 10)) if (ok.has(id)) { await H.delDoc(env, 'wver/' + id); n++; } return H.json({ removed: n }); }
  return H.err(404, 'Not found'); }
