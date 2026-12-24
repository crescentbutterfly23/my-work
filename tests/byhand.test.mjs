import test from 'node:test'; import assert from 'node:assert/strict'; import { byHand, link } from '../js/cb-byhand.js';
const now = Date.parse('2026-12-24T13:00:00Z'), at = (d) => new Date(now + d * 864e5).toISOString(), C = { id: 'a', client: 'Ana', autopost: true };
const post = (id, o = {}) => ({ id, clientId: 'a', status: 'Approved', dueAt: at(1), platforms: ['instagram', 'linkedin'], ...o });
const run = (posts, o = {}) => byHand({ posts, clients: [C], connected: ['a'], now, ...o }).map((x) => x.id + ':' + x.left.join('+'));
test('only the networks that will not post by themselves, soonest first', () => { assert.deepEqual(run([post('2', { dueAt: at(2) }), post('1')]), ['1:linkedin', '2:linkedin']); assert.deepEqual(run([post('1')], { connected: [] }), ['1:instagram+linkedin']); });
test('leaves out what is posted, not approved, too old or far off', () => assert.deepEqual(run([post('1', { published: { linkedin: { at: at(0) } } }), post('2', { status: 'For review' }), post('3', { dueAt: at(-4) }), post('4', { dueAt: at(30) })]), []));
test('a network the studio posts to by itself is not listed', () => assert.deepEqual(run([post('0', { status: 'Published', published: { linkedin: { mode: 'direct' } } }), post('1')]), []));
test('a late one stays on the list and links to its page', () => { const [x] = byHand({ posts: [post('1', { dueAt: at(-1) })], clients: [C], connected: ['a'], now }); assert.equal(x.late, true); assert.equal(link(x), '/calendar/post-it.html?post=1&p=linkedin'); });
