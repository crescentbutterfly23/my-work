// The backup check (worker/nas-check.js) against the real studio-store server and a real SQLite database.
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { nasCheck, nextCursor } from '../worker/nas-check.js';

const KEY = 'k'.repeat(40), PORT = 18241, BASE = 'http://127.0.0.1:' + PORT, HOUR = 3600000; let dir, proc, db, env, mails;
const nas = (e, p, i = {}) => fetch(BASE + p, { ...i, headers: { ...(i.headers || {}), 'x-server-key': KEY } });
const H = { nas, alert: async (s, l) => { mails.push([s, ...l].join(' ')); } };
const stmt = (sql, a = []) => ({ bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) });
const now = Date.now(), old = now - 48 * HOUR;
const doc = (p, d, updated = old, deleted = 0) => db.prepare('INSERT INTO docs VALUES (?,?,?,?,?,?)').run(p, p.split('/')[0], null, JSON.stringify(d), updated, deleted);
const sendDoc = (p, d, updated = old, deleted = 0) => nas(env, '/docs/batch', { method: 'POST', body: JSON.stringify({ docs: [{ path: p, col: p.split('/')[0], data: d, updated, deleted }] }) }).then((r) => r.body.cancel());
const file = async (key, body, where = 'both') => { if (where !== 'server') { db.prepare('INSERT INTO media VALUES (?,0,?,?,?)').run(key, 'image/png', body.length, Buffer.from(body)); } else db.prepare('INSERT INTO nas_only VALUES (?,?,?,?)').run(key, 'image/png', body.length, old);
  db.prepare('INSERT INTO nas_media VALUES (?,?)').run(key, old); await (await nas(env, '/media/' + key + '?dir=Demo/Posts', { method: 'PUT', body })).body.cancel(); };
const onServer = async (p) => { const r = await nas(env, '/docs/' + p); return r.ok ? r.json() : (await r.body.cancel(), null); };
const full = async (t = now) => { for (let i = 0; i < 60; i++) { const r = await nasCheck(env, H, t); if (r && !r.phase) return r; } throw new Error('never finished'); };

before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nascheck-')); proc = spawn(process.execPath, [path.resolve(import.meta.dirname, '../nas/studio-store/server.mjs')], { env: { ...process.env, SERVER_KEY: KEY, PORT: String(PORT), DATA_DIR: dir }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { if ((await nas(null, '/health')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 50)); } throw new Error('server did not start'); });
after(async () => { proc.kill(); await fs.rm(dir, { recursive: true, force: true }); });
beforeEach(async () => { for (const f of await fs.readdir(dir)) await fs.rm(path.join(dir, f), { recursive: true, force: true }); mails = []; db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, client_id TEXT, data TEXT, updated INTEGER, deleted INTEGER); CREATE TABLE media (key TEXT, part INTEGER, type TEXT, size INTEGER, data BLOB, PRIMARY KEY (key, part)); CREATE TABLE nas_media (key TEXT PRIMARY KEY, at INTEGER); CREATE TABLE nas_only (key TEXT PRIMARY KEY, type TEXT, size INTEGER, at INTEGER); CREATE TABLE nas_state (k TEXT PRIMARY KEY, v TEXT); CREATE TABLE media_sum (key TEXT PRIMARY KEY, sha TEXT)');
  env = { SERVER: {}, SERVER_KEY: KEY, DB: { prepare: (s) => stmt(s), batch: async (L) => { for (const x of L) await x.run(); } } }; });

test('a record dated ahead does not move the bookmark past what is saved next', () => {
  assert.equal(nextCursor(now + 4 * HOUR, now), now - 60000); assert.equal(nextCursor(old, now), old); });

test('records the server is missing, has old or has different are sent again', async () => {
  doc('posts/ok', { a: 1 }); await sendDoc('posts/ok', { a: 1 }); doc('posts/missing', { a: 2 }); doc('posts/old', { a: 3 }); await sendDoc('posts/old', { a: 0 }, old - HOUR);
  doc('posts/edited', { a: 4 }); await sendDoc('posts/edited', { a: 99 }); doc('posts/gone', {}, old, 1); await sendDoc('posts/gone', { a: 5 }, old - HOUR);
  const r = await full(); assert.deepEqual(r.fixed.sort(), ['posts/edited', 'posts/gone', 'posts/missing', 'posts/old']); assert.equal(r.docs, 5);
  assert.equal((await onServer('posts/missing')).data.a, 2); assert.equal((await onServer('posts/old')).data.a, 3); assert.equal((await onServer('posts/edited')).data.a, 4); assert.equal((await onServer('posts/gone')).deleted, 1);
  assert.deepEqual((await full()).fixed, []); });

test('leaves alone what was just saved, what is newer on the server, and the push key', async () => {
  doc('posts/new', { a: 1 }, now - 60000); doc('posts/ahead', { a: 1 }); await sendDoc('posts/ahead', { a: 2 }, old + HOUR); doc('settings/_vapid', { secret: 1 });
  assert.deepEqual((await full()).fixed, []); assert.equal(await onServer('posts/new'), null); assert.equal((await onServer('posts/ahead')).data.a, 2); assert.equal(await onServer('settings/_vapid'), null); });

test('goes through everything, more than one step long', async () => { for (let i = 0; i < 40; i++) doc('posts/p' + String(i).padStart(2, '0'), { i }); for (let i = 0; i < 45; i++) await file('f' + i + '.png', 'x' + i);
  const r = await full(); assert.equal(r.docs, 40); assert.equal(r.fixed.length, 40); assert.equal(r.files, 45); assert.equal(db.prepare('SELECT COUNT(*) n FROM media_sum').get().n, 45); });

test('a missing or damaged file is queued to be sent again when Cloudflare still has it', async () => {
  for (const k of ['good', 'missing', 'damaged']) await file(k + '.png', 'body-' + k); await full();
  await (await nas(env, '/media/missing.png', { method: 'DELETE' })).body.cancel(); await fs.writeFile(path.join(dir, 'media/Demo/Posts/damaged.png'), 'BODY-damaged'); // same size, other bytes
  const r = await full(); assert.deepEqual(r.fixed.sort(), ['damaged.png', 'missing.png']); assert.deepEqual(r.lost, []);
  assert.deepEqual(db.prepare('SELECT key FROM nas_media').all().map((x) => x.key), ['good.png']); assert.equal(db.prepare('SELECT COUNT(*) n FROM media').get().n, 3); assert.equal(mails.length, 0); });

test('a file kept only on the server is listed as lost, and alerted once', async () => {
  await file('only.png', 'just here', 'server'); await file('fine.png', 'fine', 'server'); await full(); await fs.rm(path.join(dir, 'media/Demo/Posts/only.png'));
  assert.deepEqual((await full()).lost, ['only.png']); assert.deepEqual((await full()).lost, ['only.png']); assert.equal(mails.length, 1); assert.equal(db.prepare('SELECT COUNT(*) n FROM nas_only').get().n, 2); });

test('with the server off nothing changes', async () => { doc('posts/a', { a: 1 }); const off = { ...H, nas: async () => { throw new Error('off'); } };
  assert.equal(await nasCheck(env, off, now), null); assert.equal(db.prepare('SELECT COUNT(*) n FROM nas_state').get().n, 0); });
