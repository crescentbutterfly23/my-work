// The watchdog (worker/watch.js): retries, the Workshop, and its alerts, with a real SQLite database.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { watch } from '../worker/watch.js';
let db, env, H, told, asks, server, shop, waits;
const stmt = (sql, a = []) => ({ bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, run: async () => db.prepare(sql).run(...a) });
const put = (k, v) => db.prepare('INSERT OR REPLACE INTO nas_state VALUES (?,?)').run(k, JSON.stringify(v)), get = (k) => { const r = db.prepare('SELECT v FROM nas_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; };
const next = (L) => { const x = L.length > 1 ? L.shift() : L[0]; if (!x) throw new Error('handshake timeout'); return new Response('{}', { status: x === true ? 200 : x }); };
const missed = (at = Date.now()) => { put('health', { ok: false, error: 'handshake timeout', checked: at, lastOk: at - 9e5, fails: 1, down: false, freeBytes: 5 }); put('watch', { fails: 1, down: false, hist: [[1, 1], [2, 0]] }); };
const good = () => { put('health', { ok: true, checked: Date.now(), lastOk: Date.now(), fails: 0, down: false }); put('watch', { fails: 0, down: false, hist: [[1, 1], [2, 1]] }); };
beforeEach(() => { db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE nas_state (k TEXT PRIMARY KEY, v TEXT)'); told = []; asks = []; waits = 0; server = [true]; shop = [true];
  env = { SERVER: {}, SERVER_KEY: 'k', WORKSHOP_KEY: 'w', WORKSHOP: { fetch: async (u, i) => { asks.push([u, i.headers['x-server-key']]); return next(shop); } }, DB: { prepare: (s) => stmt(s), batch: async (L) => { for (const x of L) await x.run(); } } };
  H = { nas: async () => next(server), alert: async (t) => { told.push(t); }, pause: async () => { waits++; } }; });

test('a hiccup is taken back: no "down", and the week’s record stays clean', async () => { missed(); server = [false, true]; const r = await watch(env, H); assert.equal(r.healed, true);
  const h = get('health'); assert.equal(h.ok, true); assert.equal(h.fails, 0); assert.ok(!('error' in h)); assert.equal(h.freeBytes, 5); assert.deepEqual(get('watch'), { fails: 0, down: false, hist: [[1, 1], [2, 1]] }); assert.deepEqual(told, []); });
test('a server that is really off stays missed, and the Workshop isn’t blamed', async () => { missed(); server = [false]; put('workshop', { ok: true, fails: 0, down: false, lastOk: 1 });
  for (let i = 0; i < 3; i++) await watch(env, H); assert.equal(get('health').fails, 1); assert.equal(get('watch').hist[1][1], 0); assert.equal(asks.length, 0); assert.equal(get('workshop').down, false); assert.deepEqual(told, []); });
test('an outage already told is left to the usual check', async () => { put('health', { ok: false, checked: Date.now(), fails: 2, down: true }); put('watch', { fails: 2, down: true, hist: [[2, 0]] }); assert.equal((await watch(env, H)).healed, false); assert.equal(get('watch').down, true); });
test('waits for this round’s result when the usual check is slower', async () => { missed(Date.now() - 9e5); H.pause = async () => { if (++waits === 2) missed(); }; assert.equal((await watch(env, H)).healed, true); assert.equal(waits, 2); });
test('an old miss is never rewritten', async () => { missed(Date.now() - 9e5); assert.equal((await watch(env, H)).healed, false); assert.equal(get('health').fails, 1); });
test('the Workshop: told once when it stops, once when it’s back', async () => { good(); await watch(env, H); assert.equal(get('health').workshop.ok, true); assert.deepEqual(asks[0], ['http://workshop/health', 'w']);
  shop = [false]; await watch(env, H); assert.deepEqual(told, [], 'one miss is quiet'); assert.equal(asks.length, 4, 'tried three times'); await watch(env, H); await watch(env, H); assert.deepEqual(told, ['The Workshop is down']); assert.equal(get('health').workshop.down, true); assert.equal(get('health').ok, true);
  shop = [true]; await watch(env, H); await watch(env, H); assert.deepEqual(told, ['The Workshop is down', 'The Workshop is back']); assert.ok(get('workshop').lastOutage.to); });
test('a short Workshop restart is quiet', async () => { good(); await watch(env, H); shop = [502, 502, true]; await watch(env, H); assert.equal(get('workshop').fails, 0); assert.deepEqual(told, []); });
test('a Workshop never seen working gives no alert', async () => { good(); shop = [403]; for (let i = 0; i < 4; i++) await watch(env, H); assert.deepEqual(told, []); });
test('nothing set up: nothing asked, nothing written', async () => { assert.equal(await watch({ DB: env.DB }, H), null); assert.equal(db.prepare('SELECT COUNT(*) n FROM nas_state').get().n, 0); });

test('live timing: the watchdog looks 10 minutes after the check, and still takes a miss back', async () => { missed(Date.now() - 10 * 6e4); const r = await watch(env, H); assert.equal(r.healed, true); assert.equal(waits, 0);
  assert.equal(get('health').ok, true); assert.equal(get('watch').fails, 0); assert.equal(get('watch').hist[1][1], 0, 'it was away at that moment: the record keeps it'); });
test('the usual check rewrites the health record: the Workshop’s part stays', async () => { good(); await watch(env, H); good(); assert.equal(get('health').workshop.ok, true);
  db.prepare("INSERT INTO nas_state VALUES ('health','{\"ok\":true}') ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(); assert.equal(get('health').workshop.ok, true);
  shop = [false]; await watch(env, H); await watch(env, H); good(); assert.equal(get('health').workshop.down, true); assert.equal(get('health').ok, true); });
