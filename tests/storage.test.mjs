// Runs worker/storage.js on a local database and the real studio-store on this computer, with made-up data only.
//   npm run test:storage
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { compare } from '../nas/studio-store/copy-compare.mjs';
import { STUDIO_PDFS } from '../worker/studio-pdfs.js';

const ROOT = path.resolve(import.meta.dirname, '..'), KEY = 'k'.repeat(40), SP = 18231, WP = 18232, W = `http://127.0.0.1:${WP}`;
let tmp, storeProc, workerProc, n = 0;
const run = (args, env) => { const p = spawn(process.execPath, args, { cwd: tmp, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true }); p.log = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { p.log += d; }); return p; };
const until = async (fn, p) => { for (let i = 0; i < 240; i++) { try { if (await fn()) return; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); } throw new Error('did not start: ' + p.log.slice(-1500)); };
const stop = async (p) => { if (!p) return; try { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); else process.kill(-p.pid, 'SIGTERM'); } catch (e) {} await new Promise((r) => setTimeout(r, 400)); };
const startStore = async () => { await fs.mkdir(path.join(tmp, 'nas'), { recursive: true }); storeProc = run([path.join(ROOT, 'nas/studio-store/server.mjs')], { SERVER_KEY: KEY, PORT: String(SP), DATA_DIR: path.join(tmp, 'nas') }); await until(async () => (await store('/health')).ok, storeProc); };
const store = (p, i = {}) => fetch(`http://127.0.0.1:${SP}${p}`, { ...i, headers: { 'x-server-key': KEY, ...(i.headers || {}) } });
const post = async (p, body) => { const r = await fetch(W + p, { method: 'POST', body: JSON.stringify(body) }), t = await r.text(); let d; try { d = JSON.parse(t); } catch (e) { throw new Error(p + ' ' + r.status + ': ' + t.slice(0, 400)); } assert.notEqual(r.status, 500, t); return Array.isArray(d) ? d : { status: r.status, ...d }; };
const seed = (ops) => post('/sql', ops), sql = async (q, ...b) => (await seed([[q, ...b]]))[0];
const api = async (p, body) => { for (;;) { const r = await api1(p, body); if (!r.more) return r; } };
const api1 = async (p, body) => (body ? post('/api/storage/' + p, body) : (async () => { const r = await fetch(W + '/api/storage/' + p); return { status: r.status, ...(await r.json()) }; })());
const doc = (p, d, cid = null) => ['INSERT OR REPLACE INTO docs (path,col,client_id,data,updated,deleted) VALUES (?,?,?,?,?,0)', p, p.split('/')[0], cid, JSON.stringify(d), Date.now()];
const OLD = Date.now() - 90 * 864e5, name = (ext) => crypto.createHash('md5').update('file' + ++n).digest('hex') + ext, md5 = (t) => crypto.createHash('md5').update(t).digest('hex');
// a file on Cloudflare and the server (or, with only, just the server)
async function file(text, { ext = '.jpg', type = 'image/jpeg', only = false, at = OLD } = {}) { const k = name(ext), b = Buffer.from(text);
  assert.equal((await store(`/media/${k}?dir=One/Posts`, { method: 'PUT', body: b, headers: { 'content-type': type } })).status, 200);
  await seed([only ? ['INSERT INTO nas_only (key,type,size,at) VALUES (?,?,?,?)', k, type, b.length, at] : ['INSERT INTO media (key,part,type,size,data) VALUES (?,0,?,?,unhex(?))', k, type, b.length, b.toString('hex')], ['INSERT OR REPLACE INTO nas_media (key,at) VALUES (?,?)', k, at]]); return k; }
const inCloud = async (k) => (await sql('SELECT 1 x FROM media WHERE key=? UNION SELECT 1 FROM nas_only WHERE key=?', k, k)).length > 0, onServer = async (k) => { const r = await store('/media/' + k); await r.arrayBuffer(); return r.status === 200; };
const there = async (k, m) => { assert.ok(await inCloud(k), m + ': gone from the app'); assert.ok(await onServer(k), m + ': gone from the server'); };
const trashed = async (k) => (await (await store('/trash')).json()).files.some((f) => f.key === k);
const gone = async (k, m) => { assert.ok(!(await inCloud(k)), m + ': still in the app'); assert.ok(!(await onServer(k)), m + ': still on the server'); };
const url = (k) => '/calendar/m/' + k, b64 = (s) => Buffer.from(s).toString('base64url');
const confirmErase = (cid) => post('/confirm', { cid }), step = (cid) => post('/step', { cid });
const finish = async (cid) => { for (let i = 0; i < 30; i++) { const f = await step(cid); if (f.error || f.done || f.waiting) return f; } throw new Error('never finished'); };

before(async () => { tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'storage-test-'));
  let w = ROOT; while (!(await fs.stat(path.join(w, 'node_modules/wrangler')).catch(() => 0))) { if (w === path.dirname(w)) throw new Error('npm install first'); w = path.dirname(w); }
  await fs.writeFile(path.join(tmp, 'entry.js'), `import * as S from ${JSON.stringify(path.join(ROOT, 'worker/storage.js'))};
let drive = [];
globalThis.fetch = async (u, i = {}) => { const x = new URL(String(u)); // a pretend Google Drive; nothing leaves this computer
  if (i.method === 'DELETE') { const id = x.pathname.split('/').pop(), had = drive.some((f) => f.id === id); drive = drive.filter((f) => f.id !== id); return new Response(null, { status: had ? 204 : 404 }); }
  const f = (x.searchParams.get('q') || '').split("'")[1]; return Response.json({ files: drive.filter((d) => d.folder === f) }); };
const json = (d, s = 200) => Response.json(d, { status: s });
const getDoc = async (env, p) => { const r = await env.DB.prepare('SELECT data, client_id FROM docs WHERE path=? AND deleted=0').bind(p).first(); return r && { data: JSON.parse(r.data), client_id: r.client_id }; };
const putDoc = (env, p, d) => env.DB.prepare('INSERT INTO docs (path,col,client_id,data,updated,deleted) VALUES (?1,?2,?3,?4,?5,0) ON CONFLICT(path) DO UPDATE SET data=?4, updated=?5, deleted=0').bind(p, p.split('/')[0], p.startsWith('clients/') ? p.slice(8) : null, JSON.stringify(d), Date.now()).run();
const delDoc = (env, p) => env.DB.prepare("UPDATE docs SET deleted=1, data='{}', updated=? WHERE path=?").bind(Date.now(), p).run();
const H = { nas: (env, p, i = {}) => env.SERVER.fetch('http://studio-store' + p, { ...i, headers: { ...(i.headers || {}), 'x-server-key': env.SERVER_KEY } }), getDoc, putDoc, delDoc, json, err: (s, m) => json({ error: m }, s), dbSize: async () => 450e6, dbLimit: () => 500e6,
  getConn: async () => ({ info: { folders: { 'One/Uploads': 'f1', 'Two/Uploads': 'f2' } }, secret: {} }), driveToken: async () => 't' };
export default { async fetch(req, env) { const p = new URL(req.url).pathname, b = req.method === 'POST' && !p.startsWith('/api/') ? await req.json() : null;
  try { if (p === '/sql') { const out = []; for (const [q, ...a] of b) out.push((await env.DB.prepare(q).bind(...a).all()).results); return json(out); }
    if (p === '/drive') { if (b) drive = b; return json(drive); }
    if (p === '/confirm') { const files = await S.eraseCollect(env, b.cid), L = await S.eraseRecords(env, b.cid); for (const x of [...L, 'brand/' + b.cid]) await delDoc(env, x); const c = await getDoc(env, 'clients/' + b.cid); await putDoc(env, 'clients/' + b.cid, { client: c.data.client, erased: { files: { done: false } } }); return json({ files, records: L.length }); }
    if (p === '/step') return json(await S.eraseStep(env, H, b.cid)); if (p === '/continue') return json(await S.eraseContinue(env, H));
    if (p.startsWith('/api/storage/')) return S.storageRoute(req, env, { owner: req.headers.get('x-not-owner') !== '1' }, p, H); return json({ ok: true }); } catch (e) { return json({ error: e.stack }, 500); } } };`);
  // the store is reached through a service binding, as in production
  await fs.writeFile(path.join(tmp, 'mf.mjs'), `import { createRequire } from 'node:module'; import { build } from ${JSON.stringify(pathToFileURL(path.join(w, 'node_modules/esbuild/lib/main.js')).href)};
const { Miniflare, convertV4MiniflareOptions } = createRequire(${JSON.stringify(path.join(w, 'node_modules/wrangler/package.json'))})('miniflare');
const o = await build({ entryPoints: ['entry.js'], bundle: true, format: 'esm', write: false });
const opts = { modules: true, script: o.outputFiles[0].text, compatibilityDate: '2026-10-01', host: '127.0.0.1', port: ${WP}, d1Databases: ['DB'], bindings: { SERVER_KEY: '${KEY}', GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 'g' },
  serviceBindings: { SERVER: async (r) => { const u = new URL(r.url); return fetch('http://127.0.0.1:${SP}' + u.pathname + u.search, { method: r.method, headers: { 'x-server-key': r.headers.get('x-server-key') }, body: r.method === 'POST' ? await r.text() : undefined }); } } };
new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(opts) : opts);`);
  await startStore(); workerProc = run([path.join(tmp, 'mf.mjs')], {}); await until(async () => (await fetch(W + '/')).status === 200, workerProc);
  await seed(['docs (path TEXT PRIMARY KEY, col TEXT NOT NULL, client_id TEXT, data TEXT NOT NULL, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)', 'media (key TEXT NOT NULL, part INTEGER NOT NULL, type TEXT, size INTEGER, data BLOB NOT NULL, PRIMARY KEY (key, part))', 'nas_media (key TEXT PRIMARY KEY, at INTEGER NOT NULL)', 'nas_only (key TEXT PRIMARY KEY, type TEXT, size INTEGER, at INTEGER NOT NULL)', 'nas_move (key TEXT PRIMARY KEY, at INTEGER NOT NULL)', 'nas_state (k TEXT PRIMARY KEY, v TEXT NOT NULL)', 'circle_posts (id TEXT PRIMARY KEY, title TEXT, body TEXT)', 't1 (a TEXT)', 't2 (a TEXT)', 't3 (a TEXT)', 't4 (a TEXT)', 't5 (a TEXT)', 't6 (a TEXT)'].map((t) => ['CREATE TABLE ' + t])); await api('report'); });
after(async () => { await stop(workerProc); await stop(storeProc); if (tmp) await fs.rm(tmp, { recursive: true, force: true }); });

test('erase: a file goes only when nothing else uses it', async () => {
  const K = {}; for (const k of ['own', 'hub', 'tmpl', 'brand', 'signed', 'escaped', 'circle', 'priv', 'stranger', 'dup']) K[k] = await file('bytes of ' + k, { only: k === 'hub' });
  K.twin = await file('bytes of dup'); // same content as dup, but a template uses this one
  await seed([doc('clients/one', { client: 'One' }, 'one'), doc('clients/two', { client: 'Two' }, 'two'),
    doc('posts/p1', { clientId: 'one', media: ['own', 'tmpl', 'brand', 'signed', 'escaped', 'circle', 'priv', 'dup'].map((k) => ({ url: url(K[k]) })) }, 'one'),
    doc('hfiles/one--docs', { clientId: 'one', items: [{ url: url(K.hub) }] }), doc('hfiles/one2--docs', { clientId: 'one2', items: [{ url: url(K.stranger) }] }),
    doc('tmpl/t1', { layers: [{ src: url(K.tmpl) }, { src: url(K.twin) }] }), doc('brand/two', { files: [{ url: url(K.brand) }] }, 'two'),
    doc('pubpages/x', { html: `<img src="/p/${b64('m/' + K.signed)}.${'a'.repeat(40)}.jpg">` }), doc('sites/s', { html: 'x?u=%2fcalendar%2fm%2f' + K.escaped }), doc('dfiles/d1', { clientId: 'one', url: url(K.priv) }),
    ["INSERT INTO circle_posts (id, body) VALUES ('c1', ?)", 'see ' + url(K.circle)],
    ['INSERT INTO drive_files (id,key,client_id,at) VALUES (?,?,?,0)', 'd-own', K.own, 'one'], ['INSERT INTO drive_files (id,key,client_id,at) VALUES (?,?,?,0)', 'd-tmpl', K.tmpl, 'one']]);
  await post('/drive', [['d-own', 'x'], ['d-tmpl', 'y'], ['d-hub', md5('bytes of hub')], ['d-brand', md5('bytes of brand')], ['d-unknown', md5('?')]].map(([id, m]) => ({ id, folder: 'f1', md5Checksum: m })).concat({ id: 'd-two', folder: 'f2', md5Checksum: md5('bytes of hub') }));
  assert.match((await step('one')).error, /hasn’t been erased/); await there(K.own, 'before confirming');
  assert.equal((await confirmErase('one')).records, 2); const f = await finish('one'); assert.ok(f.done, JSON.stringify(f));
  for (const k of ['own', 'hub', 'dup']) await gone(K[k], k); for (const k of ['tmpl', 'brand', 'signed', 'escaped', 'circle', 'priv', 'stranger', 'twin']) await there(K[k], k);
  assert.equal(f.removed, 3); assert.deepEqual(f.kept.map((x) => x.key).sort(), ['tmpl', 'brand', 'signed', 'escaped', 'circle', 'priv'].map((k) => K[k]).sort()); assert.match(f.kept.find((x) => x.key === K.brand).why, /a brand kit · Two/);
  assert.deepEqual((await (await fetch(W + '/drive')).json()).map((x) => x.id).sort(), ['d-brand', 'd-tmpl', 'd-two', 'd-unknown']); assert.equal(f.drive.removed, 2); assert.equal(f.drive.left, 3); });

test('erase: a server that is off only makes it wait, and it carries on later', async () => {
  const k = await file('waiting file'); await seed([doc('clients/three', { client: 'Three' }, 'three'), doc('posts/g', { clientId: 'three', media: [{ url: url(k) }] }, 'three')]);
  await stop(storeProc); await confirmErase('three'); const f = await finish('three'); assert.equal(f.waiting, 'server-off'); assert.ok(!f.done); assert.ok(await inCloud(k));
  await startStore(); await there(k, 'after waiting'); assert.ok((await post('/continue', {})).done); await gone(k, 'after carrying on'); });

test('storage page: only old, unused files can be deleted', async () => {
  const used = await file('used one'), unused = await file('unused one'), fresh = await file('fresh one', { at: Date.now() }), a = await file('same same'), b = await file('same same'), c = await file('else else'), pdf = [...STUDIO_PDFS.values()][0];
  await seed([doc('clients/four', { client: 'Four' }, 'four'), doc('posts/d1', { clientId: 'four', status: 'Approved', media: [{ url: url(used) }, { url: url(a) }] }, 'four'), ['INSERT INTO nas_only (key,type,size,at) VALUES (?,?,?,?)', pdf, 'application/pdf', 5, OLD]]);
  const r = await api('report'), U = r.unused.map((x) => x.key); assert.equal(r.status, 200, JSON.stringify(r)); assert.ok(U.includes(unused) && U.includes(b)); for (const k of [used, fresh, a, pdf]) assert.ok(!U.includes(k), k);
  assert.equal(r.clients.find((x) => x.id === 'four').kinds.photos, 17); assert.ok(r.db.used / r.db.limit >= r.warnAt);
  const s = (await api('sums', { keys: [a, b, c] })).sums; assert.equal(s[a], s[b]); assert.ok(s[c] && s[a] !== s[c]);
  assert.equal((await fetch(W + '/api/storage/report', { headers: { 'x-not-owner': '1' } })).status, 403);
  assert.equal((await api('delete', { keys: [unused] })).status, 400); await there(unused, 'without confirming');
  const d = [...(await api('delete', { keys: [used, unused, fresh], confirm: true })).files, ...(await api('delete', { keys: [pdf, b, a], confirm: true })).files]; assert.deepEqual(d.filter((x) => x.gone).map((x) => x.key).sort(), [unused, b].sort());
  await gone(unused, 'unused'); await gone(b, 'copy'); for (const k of [used, fresh, a]) await there(k, k); });

test('rules: Cloudflare’s copy goes only when the server’s copy is identical', async () => {
  const o = { ext: '.mp4', type: 'video/mp4' }, good = await file('a video', o), bad = await file('b video', o); await store(`/media/${bad}?dir=One/Posts`, { method: 'PUT', body: 'damaged', headers: { 'content-type': 'video/mp4' } });
  assert.ok((await api('move', { keys: [good], confirm: true })).files[0].kept); await api('rules', { cloud: 'recent', recentDays: 30 });
  const r = await api('move', { keys: [good, bad], confirm: true }); assert.ok(r.files[0].gone, JSON.stringify(r)); assert.match(r.files[1].kept, /match/);
  const left = async (k) => (await sql('SELECT COUNT(*) n FROM media WHERE key=?', k))[0].n; assert.equal(await left(bad), 1); assert.equal(await left(good), 0); assert.equal(await (await store('/media/' + good)).text(), 'a video'); });

test('rules: the newest 3 versions of a page always stay', async () => {
  await seed([1, 2, 3, 4, 5].map((i) => doc('wver/s-' + i, { siteId: 's', at: new Date(OLD - i * 864e5 * 10).toISOString() }))); assert.deepEqual((await api('report')).versions.map((v) => v.id).sort(), ['s-4', 's-5']);
  assert.equal((await api('versions', { ids: ['s-1', 's-4'], confirm: true })).removed, 1); });

test('copy-compare: reports every kind of difference, copies only what is missing', async () => {
  const f = path.join(tmp, 'c.sqlite'), to = path.join(tmp, 'studio'), db = new DatabaseSync(f); db.exec('CREATE TABLE docs (path TEXT, col TEXT, client_id TEXT, data TEXT, updated INT, deleted INT); CREATE TABLE media (key TEXT, part INT, type TEXT, size INT, data BLOB); CREATE TABLE nas_only (key TEXT, type TEXT, size INT, at INT)');
  const D = (p, d, u = 5, x = 0) => db.prepare('INSERT INTO docs VALUES (?,?,?,?,?,?)').run(p, p.split('/')[0], null, JSON.stringify(d), u, x), M = (k, part, size, b) => db.prepare('INSERT INTO media VALUES (?,?,?,?,?)').run(k, part, 'image/jpeg', size, Buffer.from(b)), put = async (p, b) => { await fs.mkdir(path.dirname(path.join(to, p)), { recursive: true }); await fs.writeFile(path.join(to, p), b); };
  D('posts/ok', { a: 1, b: 2 }); D('posts/missing', { a: 1 }); D('posts/diff', { a: 1 }); D('posts/newer', { a: 1 }); D('posts/del', {}, 9, 1); D('settings/_vapid', { priv: 'x' }); M('okfile.jpg', 0, 6, 'abc'); M('okfile.jpg', 1, 6, 'def'); M('missing.jpg', 0, 3, 'new'); M('changed.jpg', 0, 3, 'one'); M('short.jpg', 0, 9, 'one'); db.prepare('INSERT INTO nas_only VALUES (?,?,?,?)').run('lost.mp4', 'video/mp4', 4, 1); db.close();
  for (const [k, d, u] of [['ok', { b: 2, a: 1 }, 5], ['diff', { a: 2 }, 5], ['newer', { a: 3 }, 8], ['del', {}, 1], ['extra', {}, 1]]) await put(`docs/posts/${k}.json`, JSON.stringify({ data: d, updated: u }));
  for (const [k, b] of [['okfile.jpg', 'abcdef'], ['changed.jpg', 'two']]) { await put('media/A/Posts/' + k, b); await put(`media/.index/${k}.json`, JSON.stringify({ dir: 'A/Posts' })); }
  const snap = async () => { const o = {}; for (const e of await fs.readdir(to, { recursive: true, withFileTypes: true })) if (e.isFile()) o[path.join(e.parentPath, e.name)] = await fs.readFile(path.join(e.parentPath, e.name), 'utf8'); return o; }, was = await snap();
  const r = await compare(f, to), got = Object.fromEntries(r.problems.map((p) => [p.name, p.what])); assert.deepEqual(await snap(), was, 'comparing changed something');
  assert.deepEqual(got, { 'posts/missing': 'missing on the server', 'posts/diff': 'different', 'posts/newer': 'newer on the server', 'posts/del': 'deleted on Cloudflare, still on the server', 'posts/extra': 'only on the server', 'missing.jpg': 'missing on the server', 'changed.jpg': 'different', 'short.jpg': 'incomplete on Cloudflare', 'lost.mp4': 'only copy is missing on the server' }); assert.equal(r.files.same, 1); assert.equal(r.records.same, 1);
  const c = await compare(f, to, { copy: true }), now = await snap(); assert.equal(c.records.copied, 1); assert.equal(c.files.copied, 1); for (const k of Object.keys(was)) assert.equal(now[k], was[k], 'replaced ' + k); assert.ok(!c.problems.some((p) => /^missing/.test(p.what))); });

test('big videos: pieces play as one file, by range, for the owner only', async () => {
  const P = ['a', 'b', 'c'].map((c, i) => c.repeat([300000, 300000, 1234][i])), all = Buffer.from(P.join('')), K = [];
  for (const t of P) K.push(await file(t, { ext: '.part1', type: 'application/octet-stream', only: true }));
  const J = W + '/api/storage/joined/' + K.map((k) => k.slice(0, 32)).join('-') + '.mp4';
  const get = async (range, u = J) => { const r = await fetch(u, { headers: range ? { range } : {} }); return { s: r.status, h: r.headers, b: Buffer.from(await r.arrayBuffer()) }; };
  const full = await get(); assert.equal(full.s, 200); assert.equal(full.h.get('content-type'), 'video/mp4'); assert.ok(full.b.equals(all));
  for (const [q, a, b] of [['bytes=0-1', 0, 1], ['bytes=299990-300010', 299990, 300010], ['bytes=299999-600000', 299999, 600000], ['bytes=600000-', 600000, 601233], ['bytes=-10', 601224, 601233], ['bytes=300000-599999', 300000, 599999]]) {
    const r = await get(q); assert.equal(r.s, 206, q); assert.equal(r.h.get('content-range'), `bytes ${a}-${b}/601234`); assert.ok(r.b.equals(all.subarray(a, b + 1)), q); }
  assert.equal((await get('bytes=700000-')).s, 416);
  assert.equal((await get(null, W + '/api/storage/joined/' + 'f'.repeat(32) + '.mp4')).s, 404);
  assert.equal((await get(null, W + '/api/storage/joined/x.mp4')).s, 404);
  assert.equal((await fetch(J, { headers: { 'x-not-owner': '1' } })).status, 403);
  // every piece counts as used once the video is in a library
  await seed([doc('brand/bv', { files: [{ url: J.replace(W, '/calendar') }] }, 'bv')]);
  const rep = await api('report'); assert.ok(!(rep.unused || []).some((f) => K.includes(f.key)));
});

test('storage page: a file reached only through an odd kind of link is never deleted', async () => {
  const wrap = { plain: (k) => url(k), signed: (k) => `/p/${b64('m/' + k)}.${'a'.repeat(40)}.jpg`, upper: (k) => `x?u=/p%2F${b64('m/' + k)}.${'a'.repeat(40)}`, lower: (k) => `x?u=/p%2f${b64('m/' + k)}.${'a'.repeat(40)}`, slash: (k) => `/p\\u002f${b64('m/' + k)}.${'a'.repeat(40)}`, run: (k) => 'abc' + k.slice(0, 32) + 'def' };
  for (const [w, f] of Object.entries(wrap)) { const k = await file('odd link ' + w), free = await file('free ' + w); await seed([doc('sites/odd-' + w, { html: f(k) })]);
    const r = await api('delete', { keys: [k, free], confirm: true }); assert.ok(!r.files[0].gone, w); await there(k, w); assert.ok(r.files[1].gone, w + ' free'); await gone(free, w); }
});

test('trash: a deleted file waits on the server and comes back; erased clients’ files never go there', async () => {
  const k = await file('bring me back'); assert.ok((await api('delete', { keys: [k], confirm: true })).files[0].gone); await gone(k, 'deleted'); assert.ok(await trashed(k));
  const T = await api('trash'); assert.ok(T.files.some((f) => f.key === k && f.dir === 'One/Posts')); assert.equal(await (await fetch(W + '/api/storage/trash/' + k)).text(), 'bring me back');
  assert.equal((await fetch(W + '/api/storage/trash', { headers: { 'x-not-owner': '1' } })).status, 403);
  assert.equal((await api('restore', { keys: [k] })).status, 400); assert.ok((await api('restore', { keys: [k], confirm: true })).files[0].gone); await there(k, 'restored'); assert.equal(await (await store('/media/' + k)).text(), 'bring me back'); assert.ok(!(await trashed(k)));
  assert.equal((await sql('SELECT COUNT(*) n FROM media WHERE key=?', k))[0].n, 0, 'back on the server only');
  await store('/media/' + k, { method: 'DELETE' }); assert.ok((await api('forever', { keys: [k], confirm: true })).files[0].gone); assert.ok(!(await trashed(k)));
  const e = await file('erase me'), left = await file('left behind'); await store('/media/' + left, { method: 'DELETE' }); await sql('DELETE FROM media WHERE key=?', left);
  await seed([doc('clients/five', { client: 'One' }, 'five'), doc('posts/e5', { clientId: 'five', media: [{ url: url(e) }] }, 'five')]); await sql("DELETE FROM docs WHERE path='clients/one'");
  await confirmErase('five'); assert.ok((await finish('five')).done); await gone(e, 'erased'); assert.ok(!(await trashed(e))); assert.ok(!(await trashed(left)), 'their old trash goes too'); });

test('trash: deleted work comes back, never over something newer, never for an erased client', async () => {
  const put = (docs) => store('/docs/batch', { method: 'POST', body: JSON.stringify({ docs }) }), D = (p, data, updated, deleted = 0, client_id = 'six') => ({ path: p, col: p.split('/')[0], client_id, data, updated, deleted }), list = async () => (await (await store('/trash')).json()).docs.map((d) => d.path);
  await put([D('posts/w1', { title: 'Hello' }, 10), D('posts/w2', { title: 'Two' }, 10), D('msgs/w3', { text: 'private' }, 10), D('posts/z1', { clientId: 'gone' }, 10, 0, null)]);
  await seed([doc('clients/six', { client: 'Six' }, 'six'), doc('posts/w2', { title: 'Newer' }, 'six')]); await sql("INSERT INTO docs (path,col,client_id,data,updated,deleted) VALUES ('posts/w1','posts',null,'{}',20,1)");
  await store('/forget', { method: 'POST', body: JSON.stringify({ cid: 'gone' }) });
  await put(['posts/w1', 'posts/w2', 'msgs/w3', 'posts/z1'].map((p) => D(p, {}, 20, 1))); assert.deepEqual((await list()).sort(), ['posts/w1', 'posts/w2']);
  assert.ok((await api('trash')).docs.some((d) => d.path === 'posts/w1' && d.name === 'Hello' && d.client === 'Six'));
  const r = await api('restore', { docs: ['posts/w1', 'posts/w2'], confirm: true }); assert.ok(r.files[0].gone, JSON.stringify(r)); assert.match(r.files[1].kept, /in its place/);
  const [x] = await sql("SELECT data, client_id, deleted FROM docs WHERE path='posts/w1'"); assert.deepEqual([JSON.parse(x.data).title, x.client_id, x.deleted], ['Hello', 'six', 0]); assert.ok(!(await list()).includes('posts/w1'));
  assert.equal(JSON.parse((await sql("SELECT data FROM docs WHERE path='posts/w2'"))[0].data).title, 'Newer');
  await store('/forget', { method: 'POST', body: JSON.stringify({ cid: 'six' }) }); assert.deepEqual(await list(), []); });

test('duplicates: a newer spare copy can go, but one always stays', async () => {
  const at = Date.now() - 5 * 864e5, u = await file('twin twin', { at }), a = await file('twin twin', { at }), b = await file('twin twin', { at }), today = await file('twin twin', { at: Date.now() }), p = await file('pair', { at }), q = await file('pair', { at });
  await seed([doc('tmpl/tw', { s: url(u) })]); await api('sums', { keys: [u, a, b] }); await api('sums', { keys: [today, p, q] });
  const d = async (keys, copies) => (await api('delete', { keys, confirm: true, copies })).files.map((f) => !!f.gone);
  assert.deepEqual(await d([a]), [false]); assert.deepEqual(await d([a, u, today], true), [true, false, false]); assert.deepEqual(await d([p, q], true), [false, false]); assert.deepEqual(await d([p], true), [true]); assert.deepEqual(await d([q], true), [false]); await there(q, 'the last copy'); await there(u, 'in use'); });

test('rules: only what is needed online stays on Cloudflare', async () => {
  await api('rules', { cloud: 'needed' }); const at = Date.now() - 3 * 864e5, K = {}; for (const n of ['tmpl', 'posted', 'approved', 'site', 'logo', 'both', 'free']) K[n] = await file('need ' + n, { at });
  await seed([doc('tmpl/n', { a: url(K.tmpl), b: url(K.both) }), doc('posts/n1', { status: 'Published', m: url(K.posted) }), doc('posts/n2', { status: 'Approved', m: url(K.approved) }), doc('sites/n', { a: url(K.site), b: url(K.both) }), doc('brand/n', { a: url(K.logo) })]);
  const m = new Set((await api('report')).move.map((f) => f.key)); for (const [n, w] of Object.entries({ tmpl: 1, posted: 1, free: 1, approved: 0, site: 0, logo: 0, both: 0 })) { assert.equal(m.has(K[n]), !!w, n); assert.equal(!!(await api('move', { keys: [K[n]], confirm: true })).files[0].gone, !!w, 'move ' + n); } });

test('storage page: records are read once, in steps, and again after a change', async () => {
  const a = await file('step a'), b = await file('step b'), pad = 'x'.repeat(9e5); await seed([1, 2, 3, 4].map((i) => doc('tmpl/big' + i, { pad, u: i === 4 ? url(a) : '' })));
  let n = 0, r; while ((r = await api1('report')).more) { assert.ok(r.read > 0); if (++n > 20) break; } assert.ok(n >= 2, 'in steps'); let U = r.unused.map((x) => x.key); assert.ok(!U.includes(a) && U.includes(b));
  assert.ok(!(await api1('report')).more); await seed([['UPDATE docs SET data=?, updated=updated+1 WHERE path=?', JSON.stringify({ u: url(b) }), 'tmpl/big4']]); U = (await api('report')).unused.map((x) => x.key); assert.ok(U.includes(a) && !U.includes(b), 'after a change');
  await sql("UPDATE docs SET deleted=1 WHERE path='tmpl/big4'"); assert.ok((await api('report')).unused.some((x) => x.key === b), 'after deleting'); });
