// Mockup Builder: copies of one smart object share their design, separate smart objects don't
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const page = fs.readFileSync(new URL('../desk/mockups.html', import.meta.url), 'utf8');
const src = page.match(/^const linked = .+$/m), fill = page.match(/^async function fillAll.+$/m);

test('filling a smart object fills its linked copies only', async () => {
  assert.ok(src && fill); const so = (id, n) => ({ n, placedLayer: id ? { id } : {} }), a = so('lid', 'top'), b = so('lid', 'real'), c = so('side', 'side'), d = so('', 'x'), e = so('', 'y'), done = [];
  const tree = [a, { n: 'group', children: [b, c] }, d, e], walk = (L, f) => L.forEach((l) => { f(l); if (l.children) walk(l.children, f); });
  const { linked, fillAll } = Function('E', 'walk', 'putIn', `${src[0]}\n${fill[0]}\nreturn { linked, fillAll };`)({ psd: { children: tree } }, walk, async (l, url) => done.push(l.n + ':' + url));
  assert.deepEqual(linked(a).map((l) => l.n), ['top', 'real']); assert.deepEqual(linked(b).map((l) => l.n), ['real', 'top']); assert.deepEqual(linked(c).map((l) => l.n), ['side']);
  assert.deepEqual(linked(d).map((l) => l.n), ['x']); // no id: never treated as copies of each other
  await fillAll(a, 'art'); assert.deepEqual(done, ['top:art', 'real:art']);
});
