// The posting check: what won't go out in the next seven days (js/cb-posting-check.js) and the morning message (worker/posting-check.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { postingCheck } from '../js/cb-posting-check.js';
import { morningCheck } from '../worker/posting-check.js';

const now = Date.parse('2026-12-24T13:05:00Z'), at = (d) => new Date(now + d * 864e5).toISOString(), media = [{ url: 'a.png' }]; // 8:05 in New York
const post = (id, o = {}) => ({ id, clientId: 'a', status: 'Approved', dueAt: at(2), platforms: ['instagram'], media, ...o });
const A = { id: 'a', client: 'Ana', autopost: true }, run = (posts, o = {}) => postingCheck({ posts, clients: [A], connected: ['a'], now, ...o })[0]?.items.map((i) => i.t) || [];

test('nothing to say when every post is ready', () => { assert.deepEqual(run([post('1')]), []); });
test('only the next seven days count, and not what is posted, an idea or posted by hand', () => {
  assert.deepEqual(run([post('1', { dueAt: at(8) }), post('2', { dueAt: at(-1) }), post('3', { status: 'Published' }), post('4', { status: 'Idea', media: [] }), post('5', { manual: true })], { connected: [] }), []); });
test('names what is wrong', () => {
  assert.deepEqual(run([post('1')], { connected: [] }), ['Instagram isn’t connected, so 1 post won’t go out']);
  assert.deepEqual(run([post('1'), post('2')], { clients: [{ ...A, autopost: false }] }), ['Automatic posting is off for 2 posts']);
  assert.deepEqual(run([post('1', { media: [], status: 'Draft' })]), ['1 post without a picture or video', '1 post not approved yet']);
  assert.deepEqual(run([], { replies: [{ clientId: 'a', on: true, lastErr: 'Object with ID 1 does not exist' }, { clientId: 'a', on: true, lastErr: '' }] }), ['1 automatic reply for a post that’s gone']);
  assert.deepEqual(run([], { replies: [{ clientId: 'a', on: true, lastErr: 'Instagram didn’t allow the DM.' }] }), ['Instagram refused 1 automatic reply. Reconnect Instagram']); });
test('another network is reported after it refuses a post, until one goes out there', () => {
  const bad = post('old', { dueAt: at(-9), autoErrors: { threads: { at: at(-9), msg: 'Connect this account (Accounts) or pick a Buffer channel for it' } } }), next = post('1', { platforms: ['instagram', 'threads'] });
  assert.deepEqual(run([bad, next]), ['Threads isn’t connected (1 post)']);
  assert.deepEqual(run([bad, next, post('2', { status: 'Published', dueAt: at(-3), published: { threads: { at: at(-3) } } })]), []); });

test('one morning message, only at 8, and only when something is new', async () => {
  const db = new DatabaseSync(':memory:'), sent = []; db.exec('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, client_id TEXT, data TEXT, updated INTEGER, deleted INTEGER); CREATE TABLE nas_state (k TEXT PRIMARY KEY, v TEXT); CREATE TABLE connections (client_id TEXT PRIMARY KEY)');
  const stmt = (q, a = []) => ({ bind: (...x) => stmt(q, x), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => db.prepare(q).run(...a) });
  const env = { DB: { prepare: (q) => stmt(q) } }, H = { alert: async (s, l) => { sent.push(l.join(' ')); } }, put = (p, d) => db.prepare('INSERT OR REPLACE INTO docs VALUES (?,?,?,?,0,0)').run(p, p.split('/')[0], null, JSON.stringify(d));
  put('clients/a', A); put('posts/1', post('1'));
  await morningCheck(env, H, now - 3600e3); assert.equal(sent.length, 0);
  await morningCheck(env, H, now); await morningCheck(env, H, now + 900e3); assert.equal(sent.length, 1); assert.match(sent[0], /^Ana: Instagram isn’t connected/);
  await morningCheck(env, H, now + 864e5); assert.equal(sent.length, 1, 'same list the next day: quiet');
  put('posts/2', post('2', { dueAt: at(3) })); await morningCheck(env, H, now + 2 * 864e5 - 60e3); assert.equal(sent.length, 2); });
