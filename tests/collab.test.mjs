// Instagram collab invites (worker/collab.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { collabNames, withCollab } from '../worker/collab.js';

test('usernames are cleaned, not repeated, and at most three', () => {
  assert.deepEqual(collabNames({ collab: '@Studio.One, studio.one  two' }), ['studio.one', 'two']);
  assert.deepEqual(collabNames({ collab: ['a', 'b', 'c', 'd'] }), ['a', 'b', 'c']);
  assert.deepEqual(collabNames({ collab: ['not a name', 'a/b', ''] }), []);
  assert.deepEqual(collabNames({}), []); });
test('stories and trial Reels invite nobody', () => {
  assert.deepEqual(collabNames({ fmt: 'story', collab: ['a'] }), []);
  assert.deepEqual(collabNames({ trial: { graduation: 'MANUAL' }, collab: ['a'] }), []); });
test('the invite goes with the post, and an old error is cleared', async () => {
  const p = { collab: ['a'], collabErr: 'old' }, calls = [];
  assert.equal(await withCollab(p, async (x) => { calls.push(x); return 1; }), 1);
  assert.deepEqual(calls, [{ collaborators: ['a'] }]); assert.equal(p.collabErr, undefined); });
test('a refused invite does not stop the post', async () => {
  const p = { collab: ['a'] };
  assert.equal(await withCollab(p, async (x) => { if (x.collaborators) throw new Error('No such user'); return 2; }), 2);
  assert.equal(p.collabErr, 'No such user'); });
test('any other problem is still reported', async () => {
  const p = { collab: ['a'] };
  await assert.rejects(withCollab(p, async () => { throw new Error('Bad picture'); }), /Bad picture/); assert.equal(p.collabErr, undefined); });
