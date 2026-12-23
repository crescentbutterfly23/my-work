// QR codes that can be redirected (worker/qr.js) on a local database, with made-up clients
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { qrUrl } from '../worker/qr.js';
const ROOT = path.resolve(import.meta.dirname, '..'); let mf, base;
before(async () => { let w = ROOT; while (!(await fs.stat(path.join(w, 'node_modules/wrangler')).catch(() => 0))) { if (w === path.dirname(w)) throw new Error('npm install first'); w = path.dirname(w); }
  const { build } = await import(pathToFileURL(path.join(w, 'node_modules/esbuild/lib/main.js'))), { Miniflare, convertV4MiniflareOptions } = createRequire(path.join(w, 'node_modules/wrangler/package.json'))('miniflare');
  const src = `import * as Q from ${JSON.stringify(path.join(ROOT, 'worker/qr.js'))}; import { linkStats } from ${JSON.stringify(path.join(ROOT, 'worker/links.js'))};
const json = (d, s = 200) => Response.json(d, { status: s }), H = { json, err: (s, m) => json({ error: m }, s), logAct: async () => {}, init: (env) => env.DB.prepare('CREATE TABLE IF NOT EXISTS lclicks (client_id TEXT NOT NULL, bid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (client_id, bid, day))').run() };
export default { async fetch(req, env, ctx) { const u = new URL(req.url), cid = u.searchParams.get('c'); try { if (u.pathname.startsWith('/q/')) return await Q.qrScan(req, env, u, null, H);
  if (u.pathname === '/stats') { await env.DB.prepare("INSERT OR REPLACE INTO lclicks VALUES (?,'view','2099-01-01',5)").bind(cid).run(); return json(await linkStats(env, cid)); } if (u.pathname === '/erase') { await Q.qrErase(env, cid); return json({ left: (await env.DB.prepare('SELECT COUNT(*) AS n FROM lclicks WHERE client_id=?').bind(cid).first()).n }); }
  return await Q.qrRoute(req, env, { email: 'a@b.test', testing: u.searchParams.has('t') }, cid, H); } catch (e) { return json({ error: e.stack }, 500); } } };`;
  const o = await build({ stdin: { contents: src, resolveDir: ROOT }, bundle: true, format: 'esm', write: false }), opts = { modules: true, script: o.outputFiles[0].text, compatibilityDate: '2026-10-01', d1Databases: ['DB'] };
  mf = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(opts) : opts); base = await mf.ready; });
after(async () => { if (mf) await mf.dispose(); });
const call = async (q, body) => { const r = await fetch(new URL(q, base), body ? { method: 'POST', body: JSON.stringify(body) } : {}), j = await r.json(); assert.notEqual(r.status, 500, j.error); return { status: r.status, ...j }; };
const scan = (code, ua = 'Mozilla/5.0 (iPhone)', method = 'GET') => fetch(new URL('/q/' + code, base), { method, redirect: 'manual', headers: { 'user-agent': ua } });

test('only real web addresses', () => { for (const [v, o] of [['shop.test/menu', 'https://shop.test/menu'], ['http://a.test', 'http://a.test/'], ['javascript:alert(1)', ''], ['data:text/html,x', ''], ['localhost', ''], ['https://u:p@a.test', ''], ['', '']]) assert.equal(qrUrl(v), o, v); });
test('a scan is counted and sent on; changing the address keeps the same code', async () => { const { code } = await call('/?c=one', { name: 'Menu', url: 'shop.test/menu' }); assert.match(code, /^[a-z2-9]{7}$/);
  let r = await scan(code); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://shop.test/menu'); assert.equal(r.headers.get('cache-control'), 'no-store'); await scan(code.toUpperCase()); await scan(code, 'WhatsApp/2.1'); await scan(code, undefined, 'HEAD');
  assert.equal((await call('/?c=one', { code, name: 'Menu', url: 'https://shop.test/new' })).code, code); r = await scan(code); assert.equal(r.headers.get('location'), 'https://shop.test/new'); const l = await call('/?c=one'); assert.equal(l.codes[0].total, 3); assert.equal(l.scans.reduce((a, x) => a + x.n, 0), 3);
  await call('/?c=one', { code, name: 'Menu', url: 'https://shop.test/new', live: false }); r = await scan(code); assert.equal(r.status, 200); assert.match(await r.text(), /paused/); assert.equal((await call('/?c=one')).codes[0].total, 3); assert.equal((await scan('zzzzzzz')).status, 404); assert.equal((await scan('javascript:x')).status, 404);
  assert.deepEqual((await call('/stats?c=one')).rows.map((x) => x.bid), ['view']); });
test('another client can’t see, change or delete it; testing is look only', async () => { const { code } = await call('/?c=one', { name: 'Card', url: 'a.test' }); assert.equal((await call('/?c=two')).codes.length, 0); assert.equal((await call('/?c=two', { code, name: 'x', url: 'evil.test' })).status, 404); assert.equal((await call('/?c=two', { act: 'delete', code })).status, 404); assert.equal((await call('/?c=one&t=1', { name: 'x', url: 'a.test' })).status, 403); assert.equal((await scan(code)).status, 302);
  assert.equal((await call('/?c=one', { name: '', url: 'a.test' })).status, 400); assert.equal((await call('/?c=one', { name: 'x', url: 'nope' })).status, 400); assert.equal((await call('/?c=one', { name: 'x', url: new URL('/q/' + code, base).href })).status, 400);
  await call('/?c=one', { act: 'delete', code }); assert.equal((await scan(code)).status, 404); });
test('deleting a client’s data removes their codes and counts', async () => { const { code } = await call('/?c=three', { name: 'x', url: 'a.test' }); await scan(code); assert.equal((await call('/erase?c=three')).left, 0); assert.equal((await scan(code)).status, 404); });
