import test from 'node:test'; import assert from 'node:assert/strict';
import { waiting, find, connect } from '../js/cb-dm-link.js';
const now = Date.now(), iso = (h) => new Date(now + h * 36e5).toISOString();
const D = { on: true, words: ['MERRY'], dm: 'Here you go', link: 'https://x.test', replies: ['Sent'] };
const cap = 'Your Christmas photo dump, already designed. Two free sets.';
const P = (o = {}) => ({ id: 'p1', clientId: 'c1', fmt: 'reel', manual: true, caption: cap, dueAt: iso(-1), dmauto: D, ...o });
const M = (o = {}) => ({ id: '99', caption: cap + ' #x', media_type: 'VIDEO', timestamp: iso(-.5), ...o });
test('only hand-made posts with replies ready, and only once', () => {
  assert.equal(waiting([P()], []).length, 1); assert.equal(waiting([P()], [{ postId: 'p1' }]).length, 0);
  assert.equal(waiting([P({ manual: false })], []).length, 0); assert.equal(waiting([P({ dmauto: { ...D, on: false } })], []).length, 0);
  assert.equal(waiting([P({ published: { instagram: { mode: 'direct', id: '5', at: iso(-1) } } })], []).length, 0);
  assert.equal(waiting([P({ manual: false, published: { instagram: { mode: 'manual', at: iso(-1) } } })], []).length, 1);
  assert.equal(waiting([P({ dueAt: iso(-24 * 9) })], []).length, 0); });
test('matches the caption, never a post that is taken, old or another kind', () => {
  assert.equal(find(P(), [M()], new Set()).id, '99'); assert.equal(find(P(), [M()], new Set(['99'])), null);
  assert.equal(find(P(), [M({ media_type: 'CAROUSEL_ALBUM' })], new Set()), null); assert.equal(find(P(), [M({ timestamp: iso(-60) })], new Set()), null);
  assert.equal(find(P(), [M({ caption: 'Something else entirely, my friends' })], new Set()), null); });
test('a changed caption still works right after saying it is posted, if there is no doubt', () => {
  const p = P({ published: { instagram: { mode: 'manual', at: iso(0) } } }), a = M({ caption: 'new words' });
  assert.equal(find(p, [a], new Set()).id, '99'); assert.equal(find(p, [a, { ...a, id: '98' }], new Set()), null); });
test('writes one record for the right post', async () => { const put = [];
  const get = async (u, o = {}) => { if (o.method === 'PUT') { put.push([u, JSON.parse(o.body)]); return { ok: true }; } return { json: async () => ({ stats: { media: [M()] } }) }; };
  assert.deepEqual(await connect({ posts: [P()], replies: [], get }), ['p1']); assert.equal(put.length, 1);
  assert.match(put[0][0], /dmauto\/99$/); assert.deepEqual([put[0][1].postId, put[0][1].mediaId, put[0][1].dm, put[0][1].on], ['p1', '99', 'Here you go', true]); });
