// The Workshop's "back soon" page and planned maintenance (worker/downtime.js), with a real SQLite database.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import { downAnswer, pauseRoute, planned, unreachable, upRoute } from '../worker/downtime.js'; import { watch } from '../worker/watch.js';
let db, env, up; const MIN = 60000;
const stmt = (sql, a = []) => ({ bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, run: async () => db.prepare(sql).run(...a) });
beforeEach(() => { db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE nas_state (k TEXT PRIMARY KEY, v TEXT)'); up = false;
  env = { SERVER: {}, SERVER_KEY: 'k', WORKSHOP_KEY: 'w', WORKSHOP: { fetch: async () => { if (!up) throw new Error('no route'); return new Response('{}'); } }, DB: { prepare: (s) => stmt(s), batch: async (L) => { for (const x of L) await x.run(); } } }; });
const ask = (path, o = {}) => { const { designer, ...init } = o, u = new URL('https://site.test' + path); return downAnswer(new Request(u, init), env, u, { designer }); };
const post = (b) => pauseRoute(new Request('https://site.test/workshop/_pause', { method: 'POST', body: JSON.stringify(b) }), env), start = (minutes) => post({ minutes });

test('not planned: says it can’t be reached, and only the studio is told what to check', async () => {
  const r = await ask('/workshop/'); assert.equal(r.status, 503); assert.equal(r.headers.get('cache-control'), 'no-store');
  const h = await r.text(); assert.match(h, /<p data-t="un">/); assert.match(h, /until=0,/); assert.doesNotMatch(h, /TerraMaster/);
  assert.match(await (await ask('/workshop/', { designer: true })).text(), /TerraMaster/); });
test('planned: says it’s being updated and when it should be back', async () => {
  await start(30); const h = await (await ask('/workshop/')).text(); assert.match(h, /<p data-t="planned">The Workshop is being updated/);
  assert.ok(Math.abs(+h.match(/until=(\d+),/)[1] - Date.now() - 30 * MIN) < 5000); });
test('Spanish browsers get Spanish', async () => assert.match(await (await ask('/workshop/', { headers: { 'accept-language': 'es-PR,es;q=0.9' } })).text(), /<html lang="es">[\s\S]*Volvemos pronto/));
test('the app’s own calls get a plain JSON answer, never a page', async () => { await start(30);
  for (const [p, o] of [['/workshop/api/library'], ['/workshop/assets/index-abc.js'], ['/workshop/api/files/f1', { method: 'PUT', body: '{}' }]]) {
    const r = await ask(p, o), j = await r.json(); assert.equal(r.status, 503); assert.equal(j.maintenance, true); assert.ok(j.error); }
  assert.match((await ask('/workshop/index.html')).headers.get('content-type'), /html/); });
test('only a missing Workshop counts: its own errors pass through', () => {
  for (const [s, t, w] of [[502, 'text/html', true], [530, 'text/html', true], [521, 'text/plain', true], [502, 'application/json', false], [500, 'text/plain', false], [404, 'text/html', false], [200, 'text/html', false]])
    assert.equal(unreachable(new Response('', { status: s, headers: { 'content-type': t } })), w, s + ' ' + t); });
test('starts, changes and ends; other lengths are refused', async () => {
  assert.equal((await start(7)).status, 400); let j = await (await start(15)).json(); assert.equal(j.on, true); const from = j.from;
  j = await (await start(60)).json(); assert.equal(j.from, from); j = await (await post({ end: true })).json(); assert.equal(j.on, false); });
test('ends by itself once the Workshop has been away and is back, not before it goes', async () => {
  await start(30); up = true; assert.deepEqual(await (await upRoute(env)).json(), { up: true }); assert.ok(await planned(env), 'still up: it hasn’t gone yet');
  up = false; assert.deepEqual(await (await upRoute(env)).json(), { up: false }); assert.ok(await planned(env)); up = true; await upRoute(env); assert.equal(await planned(env), null); });
test('runs out 15 minutes over its time', async () => { await start(15); assert.ok(await planned(env, Date.now() + 29 * MIN)); assert.equal(await planned(env, Date.now() + 31 * MIN), null); });
test('watchdog: quiet while planned, tells when it isn’t, and ends the plan when it’s back', async () => {
  const told = [], H = { nas: async () => new Response('{}'), alert: async (t) => { told.push(t); }, pause: async () => {} }, look = () => watch(env, H);
  db.prepare("INSERT INTO nas_state VALUES ('workshop', ?)").run(JSON.stringify({ ok: true, fails: 0, down: false, lastOk: 1 }));
  await start(30); for (let i = 0; i < 4; i++) await look(); assert.deepEqual(told, []); up = true; await look(); assert.equal(await planned(env), null, 'back: the plan is over'); assert.deepEqual(told, []);
  up = false; await look(); await look(); assert.deepEqual(told, ['The Workshop is down']); });
