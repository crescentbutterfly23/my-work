// New Instagram comments and refused automatic replies reach the studio once (worker/comment-alerts.js). Made-up data.
import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import { commentTick, newComments, sendWaiting } from '../worker/comment-alerts.js';
const now = Date.parse('2026-12-25T03:00:00Z'), ago = (h) => new Date(now - h * 36e5).toISOString();
const c = (id, o = {}) => ({ id, text: 'MERRY', username: 'fan', timestamp: ago(1), ...o }), media = (...L) => [{ id: 'm', username: 'shop', caption: 'Free kits', permalink: 'https://ig.test/p/1', comments: { data: L } }];
function setup() {
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, data TEXT, deleted INTEGER); CREATE TABLE nas_state (k TEXT PRIMARY KEY, v TEXT); CREATE TABLE connections (client_id TEXT, platform TEXT)');
  const stmt = (q, a = []) => ({ bind: (...x) => stmt(q, x), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => db.prepare(q).run(...a) });
  const put = (p, d) => db.prepare('INSERT OR REPLACE INTO docs VALUES (?,?,?,0)').run(p, p.split('/')[0], JSON.stringify(d));
  put('clients/a', { client: 'Ana' }); db.exec("INSERT INTO connections VALUES ('a','meta')");
  const H = { data: [], GRAPH: 'g', metaTarget: async () => ({ igId: '1', token: 't' }), graph: async () => { if (H.bad) throw new Error('no'); return { data: H.data }; } };
  return { env: { DB: { prepare: (q) => stmt(q) } }, H, put };
}
test('skips old ones, seen ones and the account’s own', () => {
  assert.deepEqual(newComments(media(c('1'), c('2', { username: 'shop' }), c('3', { timestamp: ago(30) }), c('4')), ['4'], now).fresh.map((x) => x.id), ['1']);
  assert.deepEqual(newComments([{ id: 'x' }], [], now), { fresh: [], ids: [] }); });
test('one alert per comment', async () => {
  const { env, H } = setup(), sent = [], alert = async (s, l) => void sent.push([s, l.join(' ')]); H.data = media(c('1'));
  await commentTick(env, H, alert, now); await commentTick(env, H, alert, now); assert.equal(sent.length, 1); assert.equal(sent[0][0], 'New comment for Ana'); assert.match(sent[0][1], /^@fan: “MERRY” on “Free kits” https/);
  H.data = media(c('2'), c('3'), c('1')); await commentTick(env, H, alert, now); assert.equal(sent[1][0], '2 new comments for Ana'); });
test('a refused message is told once, tried again every two hours, and not once it is sent', async () => {
  const { env, H, put } = setup(), sent = [], saved = [], alert = async (s, l) => void sent.push(l.join(' ')); H.bad = true; H.putDoc = async (e, p, d) => { saved.push([p, d]); };
  const r = { on: true, clientId: 'a', words: ['MERRY'], dm: 'Hi {name}! Here you go', link: 'https://x.test/kit', postId: 'p1', sent: 0 }, h = 36e5;
  put('dmauto/9', { ...r, done: ['1'] }); await commentTick(env, H, alert, now); await commentTick(env, H, alert, now + h); assert.equal(sent.length, 1); assert.equal(saved.length, 0);
  assert.match(sent[0], /^Ana: somebody commented MERRY.*Reconnect.*Hi! Here you go https:\/\/x\.test\/kit .*post=p1$/);
  await commentTick(env, H, alert, now + 3 * h); assert.deepEqual([saved.length, saved[0][0], saved[0][1].done, saved[0][1].id], [1, 'dmauto/9', [], undefined]);
  put('dmauto/9', { ...r, done: [] }); await commentTick(env, H, alert, now + 3.2 * h); put('dmauto/9', { ...r, done: ['1'] }); await commentTick(env, H, alert, now + 3.4 * h); assert.equal(sent.length, 1, 'the same comment refused again: quiet');
  await commentTick(env, H, alert, now + 8 * 24 * h); assert.equal(saved.length, 1, 'too late for Instagram');
  put('dmauto/9', { ...r, done: ['1', '2'] }); await commentTick(env, H, alert, now + 4 * h); assert.equal(sent.length, 2);
  put('dmauto/9', { ...r, done: ['1', '2'], sent: 2 }); await commentTick(env, H, alert, now + 9 * h); put('dmauto/9', { ...r, done: ['1', '2', '3'], sent: 2 }); await commentTick(env, H, alert, now + 9 * h); assert.equal(sent.length, 3); });
test('without a way to send, it waits for the other job', async () => {
  const { env, H } = setup(), sent = []; H.data = media(c('1')); await commentTick(env, H, null, now); await commentTick(env, H, null, now);
  const S = { alert: async (s) => void sent.push(s) }; assert.equal(await sendWaiting(env, S), 1); assert.equal(await sendWaiting(env, S), 0); assert.deepEqual(sent, ['New comment for Ana']); });
test('both jobs in the same minute: nothing is sent twice', async () => {
  const { env, H } = setup(), sent = [], S = { alert: async (s) => void sent.push(s) }; H.data = media(c('1')); await commentTick(env, H, null, now);
  const g = H.graph; H.graph = async (...a) => { await sendWaiting(env, S); return g(...a); }; // sent while the other job is halfway
  await commentTick(env, H, null, now + 9e5); await sendWaiting(env, S); assert.deepEqual(sent, ['New comment for Ana']); });
