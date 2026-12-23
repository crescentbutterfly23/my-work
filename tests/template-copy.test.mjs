// Opening a design in the Workshop editor works on a copy: its loaded pictures have to come along, or picture layers show empty
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../desk/templates.html', import.meta.url), 'utf8').match(/^const clone = (.+);$/m);
const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, enumerable: false, configurable: true });

test('a copied design keeps the pictures of its layers, and still saves without them', () => {
  assert.ok(src, 'the copy function is on the page'); const clone = Function('return ' + src[1])();
  const pic = { w: 1 }, inside = { w: 2 }, sample = { w: 3 }, bg = { w: 4 };
  const t = { id: 't', bgImg: bg, boxes: [hide({ id: 'a', type: 'image' }, 'img', pic), hide({ id: 'b', type: 'shape' }, 'maskImg', inside), hide({ id: 'c', type: 'photo' }, 'sampleImg', sample), { id: 'd', type: 'text' }] };
  const c = clone(t);
  assert.equal(c.bgImg, bg); assert.equal(c.boxes[0].img, pic); assert.equal(c.boxes[1].maskImg, inside); assert.equal(c.boxes[2].sampleImg, sample);
  assert.deepEqual(JSON.parse(JSON.stringify(c.boxes)), [{ id: 'a', type: 'image' }, { id: 'b', type: 'shape' }, { id: 'c', type: 'photo' }, { id: 'd', type: 'text' }]);
  c.boxes[0].id = 'z'; assert.equal(t.boxes[0].id, 'a'); // still a separate copy
});
