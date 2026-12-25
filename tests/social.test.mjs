/* Social tools: node --test tests/social.test.mjs   (made-up data only) */
import test from 'node:test'; import assert from 'node:assert/strict';
import * as S from '../js/cb-social.js';
const now = Date.parse('2026-12-20T12:00:00'), ago = (d) => new Date(now - d * 864e5).toISOString();
const media = (id, d, reach, x = {}) => ({ id, timestamp: ago(d), caption: 'Post ' + id, media_type: 'IMAGE', media_url: 'https://x/' + id, reach, like_count: 1, comments_count: 0, saved: 0, shares: 0, ...x });

test('hashtags at the end come apart from the words; ones inside a sentence stay', () => {
  assert.deepEqual(S.split('Hola a todos\n\n#uno #dós_2'), { text: 'Hola a todos', tags: '#uno #dós_2' });
  assert.deepEqual(S.split('I love #design today'), { text: 'I love #design today', tags: '' }); assert.deepEqual(S.split('#a #b'), { text: '', tags: '#a #b' }); assert.deepEqual(S.split(''), { text: '', tags: '' }); });
test('dropping saved words in never repeats a hashtag and keeps them last', () => {
  assert.equal(S.drop('Hi\n\n#a', { kind: 'tags', text: '#A #b' }), 'Hi\n\n#a #b'); assert.equal(S.drop('Hi\n\n#a', { kind: 'cta', text: 'Save this' }), 'Hi\n\nSave this\n\n#a'); assert.equal(S.drop('', { kind: 'caption', text: 'New\n\n#c' }), 'New\n\n#c'); });
test('suggestions come from posts, skip stories and anything saved', () => {
  const L = S.suggest([{ title: 'A', date: '2', caption: 'Words here\n\nComment YES below\n\n#a #b' }, { title: 'S', fmt: 'story', caption: 'notes' }], [{ text: '#a #b' }]);
  assert.deepEqual(L.map((x) => x.kind), ['caption', 'cta']); });
test('rows join the calendar and keep posts Instagram no longer lists', () => {
  const R = S.rows({ media: [media('1', 1, 10)] }, [{ title: 'Mine', published: { instagram: { id: '1' } } }], { 9: { at: now - 90 * 864e5, caption: 'Old', kind: 'photo', reach: 500 }, 1: { at: 1, reach: 2 } });
  assert.deepEqual(R.map((r) => [r.id, r.title, r.reach]), [['1', 'Mine', 10], ['9', 'Old', 500]]); assert.equal(S.keep(R)['1'].img, undefined); });
test('best posts: only older ones above the usual, and nothing when there is too little to go on', () => {
  const R = S.rows({ media: [media('a', 20, 100), media('b', 21, 10), media('c', 22, 10), media('d', 23, 12), media('e', 5, 900), media('f', 1, 9000)] }, []);
  const B = S.best(R, { now, days: 14, posts: [{ refreshOf: 'a' }] }); assert.equal(B.usual, 12); assert.deepEqual(B.list.map((r) => [r.id, r.again]), [['a', true]]);
  assert.equal(S.best(R.slice(0, 3), { now }).enough, false); });
test('a new version is a plain draft: no date, nothing published, media copied', () => {
  const src = { title: 'T', caption: 'C', platforms: ['tiktok'], media: [{ id: 'm', url: '/u', pub: 'x', design: 'd' }], published: { instagram: { id: '1' } }, status: 'Published', dueAt: 'z' }, p = S.fresh({ id: '1', title: 'T', caption: 'ig', post: src }, 'c-x');
  assert.deepEqual([p.status, p.date, p.dueAt, p.published, p.media, p.caption, p.refreshOf], ['Draft', '', undefined, {}, [{ id: 'm', url: '/u' }], 'C', '1']); });
test('the month counts posts once, stories apart, and leaves missing numbers empty', () => {
  const R = S.rows({ media: [media('1', 2, 10), media('2', 3, 30), media('3', 40, 99)] }, []);
  const M = S.month(R, [{ fmt: 'post', published: { instagram: { id: '1', at: ago(2) }, facebook: { at: ago(2) } } }, { fmt: 'story', published: { instagram: { id: 's', at: ago(2) } } }, { fmt: 'post', published: { tiktok: { at: ago(4) } } }], '2026-12', now);
  assert.deepEqual([M.posts, M.stories, M.plat, M.reach], [3, 1, { instagram: 2, facebook: 1, tiktok: 1 }, 40]); assert.deepEqual(M.top.map((r) => r.id), ['2', '1']); assert.deepEqual(M.learned, []); assert.equal(M.whole, false);
  const none = S.month([], [], '2026-11', now); assert.deepEqual([none.posts, none.reach, none.did, none.whole], [0, null, null, true]); });
test('story plans become drafts, update the same ones, and never touch posted or approved stories', () => {
  const p = S.planFrom('offer', '2026-12-30'); const a = S.toPosts(p, 'c-x', []); assert.equal(a.out.length, 4); assert.ok(a.out.every((x) => x.post.status === 'Draft' && x.post.fmt === 'story' && !Object.keys(x.post.published).length));
  p.frames.forEach((f, i) => { f.postId = a.out[i].post.id; }); const posts = a.out.map((x) => ({ ...x.post, media: [{ url: '/a' }] })); posts[0].published = { instagram: { id: '1' } }; posts[1].status = 'Approved'; p.frames[2].text = 'Changed';
  const b = S.toPosts(p, 'c-x', posts); assert.equal(b.kept.length, 2); assert.deepEqual([b.out[0].post.id, b.out[0].post.title, b.out[0].post.media.length], [posts[2].id, 'Changed', 1]); });
test('frames say what they still need', () => { assert.deepEqual(S.gaps({ ...S.frame(), type: 'link', text: 'x', url: 'nope' }), ['the link']); assert.deepEqual(S.gaps(S.frame('1', 'x')), []); });
test('text color is always readable on the brand color', () => { assert.equal(S.onto('#0B1A8C', ['#0B1A8C', '#F4EC1E']), '#F4EC1E'); assert.ok(S.contrast('#F9C4D6', S.onto('#F9C4D6', ['#F9C4D6', '#F15B6B'])) >= 4.5); });
