// The photo check for products (calendar/photo-check.js): what counts as a white edge, and cleaning it.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../calendar/photo-check.js';
const { look, clean, verdict } = globalThis.cbPhotoLook, W = 200, H = 300;
// a box in the middle of a clear picture: rim pixels of one colour around a filling of another
const pic = (fill, rim, rw, bg = [0, 0, 0, 0]) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = Math.min(x - 40, 159 - x, y - 40, 259 - y); d.set(e < 0 ? bg : e < rw ? [...rim, 255] : [...fill, 255], (y * W + x) * 4); } return d; };
const solid = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }, at = (d, x, y) => [...d.slice((y * W + x) * 4, (y * W + x) * 4 + 4)];

test('a white rim is found and taken off, the product is left alone', () => {
  const d = pic([20, 60, 160], [250, 250, 250], 2), was = look(d, W, H); assert.ok(was.cut && was.white > .9, String(was.white));
  clean(d, W, H); assert.equal(look(d, W, H).white, 0); assert.ok(Math.abs(solid(d) - 116 * 216) < 20, 'only the rim went (a few corner pixels may stay)'); assert.deepEqual(at(d, 100, 150), [20, 60, 160, 255]); assert.equal(at(d, 40, 150)[3], 0); });
test('loose specks beside the product go too', () => { const d = pic([20, 60, 160], [250, 250, 250], 2); d.set([250, 250, 250, 255], (150 * W + 20) * 4); clean(d, W, H); assert.equal(at(d, 20, 150)[3], 0); assert.equal(at(d, 100, 150)[3], 255); });
test('a white bottle is not a white edge', () => { const d = pic([246, 246, 246], [250, 250, 250], 2); assert.equal(look(d, W, H).white, 0); assert.equal(clean(d, W, H), 0); });
test('a clean cut-out has nothing to clean', () => { const d = pic([20, 60, 160], [20, 60, 160], 2); assert.equal(look(d, W, H).white, 0); assert.equal(clean(d, W, H), 0); });
test('a photo with its background still there says so', () => { assert.equal(look(pic([20, 60, 160], [20, 60, 160], 2, [255, 255, 255, 255]), W, H).cut, false); });
test('what is said about each photo', () => {
  assert.equal(verdict(2000, 3000, { cut: true, white: 0 }).k, 'ok'); assert.equal(verdict(2000, 3000, { cut: false, white: 0 }).k, 'bg'); assert.equal(verdict(2000, 3000, { cut: true, white: .5 }).k, 'white');
  assert.deepEqual(verdict(350, 720, { cut: true, white: 0 }), { k: 'small', t: 'Small: sharp up to 4 × 9 cm', small: '' }); });
