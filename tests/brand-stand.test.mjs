// Brand stands: every color is its own flat, solid piece, the pieces fit without touching, and nothing falls out.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import Manifold from '../js/vendor/stand/manifold.js';
import { buildStand, threeMF, stl, zip, workshopNodes } from '../js/cb-stand.mjs';
import { tracePixels } from '../js/cb-stand-art.mjs';
const M = await Manifold(); M.setup();
const ring = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']].map(([type, a, b]) => ({ type, x: a, y: b }));
// a stand-in font: every letter is a box with a hole, like an O (the hardest case: its middle is loose)
const font = { getPath: (s) => { const commands = [...s].flatMap((c, i) => c === ' ' ? [] : [...ring(i * 800, -700, 600, 700), ...ring(i * 800 + 180, -520, 240, 340).slice(0, 4).reverse().map((q, j) => ({ ...q, type: j ? 'L' : 'M' })), { type: 'Z' }]); return { commands, getBoundingBox: () => ({ y1: -700, y2: 0 }) }; } };
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const logo = { regions: [{ hex: '#f15b6b', polys: [box(0, 0, 90, 80), box(20, 20, 10, 10)] }, { hex: '#f9c4d6', polys: [box(20, 20, 10, 10)] }] };
const qr = Array.from({ length: 25 }, (_, r) => Array.from({ length: 25 }, (_, c) => (r * 7 + c * 3 + r * c) % 5 < 2));
const C = { dark: { hex: '#14110f', name: 'Ink' }, sheet: { hex: '#f3ebe3', name: 'Paper' }, card: { hex: '#f9c4d6', name: 'Blush' }, accent: { hex: '#f15b6b', name: 'Coral' } };
const spec = { width: 200, depth: 136, bed: 220, fit: 'normal', corners: 'sharp', shadow: true, tilt: true, dots: true, logoMode: 'cut', colors: C, logo, fonts: { head: font, label: font }, name: 'AB\nCDE', sub: 'FGH', initials: 'AB', coins: 3, coinArt: 'logo', nfc: false, tiles: [{ title: 'ABC', qr }, { title: 'DE' }] };
const solid = (m) => new M.Manifold({ numProp: 3, vertProperties: m.v, triVerts: m.f });
const closed = (m) => { const e = new Map(); for (let i = 0; i < m.f.length; i += 3) for (let j = 0; j < 3; j++) { const a = m.f[i + j], b = m.f[i + (j + 1) % 3]; e.set(a + '>' + b, (e.get(a + '>' + b) || 0) + 1); } return [...e].every(([k, n]) => { const [a, b] = k.split('>'); return n === 1 && e.get(b + '>' + a) === 1; }); };
const looks = [['the studio’s look', spec], ['rounded, logo on a card, tap stickers', { ...spec, corners: 'round', shadow: false, tilt: false, dots: false, logoMode: 'card', nfc: true }], ['small', { ...spec, width: 150, depth: 104 }], ['words only', { ...spec, logo: null, coinArt: 'initials' }]];
for (const [name, s] of looks) test('one color at a time: ' + name, () => {
  const b = buildStand(M, s), all = [];
  for (const g of b.groups) { const ps = g.pieces.map((p) => solid(p.mesh));
    g.pieces.forEach((p, i) => { const at = g.name + ', ' + p.name; assert.ok(closed(p.whole || p.mesh), at + ' is solid'); assert.ok(p.volume > 1, at);
      const z = p.slices.map((x) => x.z0), low = Math.min(...z); assert.ok(p.slices.some((x) => x.z0 === low && x.shapes.length), at + ' has a flat underside');
      if (!/^Logo/.test(p.name)) assert.equal(p.count, 1, at + ' comes out in one piece');
      for (let j = 0; j < i; j++) assert.ok(ps[i].intersect(ps[j]).volume() < 0.01, at + ' doesn’t run into ' + g.pieces[j].name); });
    all.push(M.Manifold.union(ps).rotate(g.place.flat ? [0, 0, 0] : g.place.side ? [90, 0, 90] : [90, 0, 0]).translate([g.place.pos[0], -g.place.pos[2], g.place.pos[1]])); }
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) assert.ok(all[i].intersect(all[j]).volume() < 0.01, b.groups[i].name + ' fits ' + b.groups[j].name);
});
test('the QR code is the only piece that changes color', () => { const sw = buildStand(M, spec).groups.flatMap((g) => g.pieces.filter((p) => p.swap)); assert.equal(sw.length, 1); assert.equal(sw[0].swap.color.name, 'Ink'); });
test('multicolor: the same stand with no gaps, in one 3MF', () => {
  const b = buildStand(M, spec, { multi: true }), f = Buffer.from(threeMF(b, 'A & B')).toString('utf8'); assert.match(f, /unit="millimeter"/); assert.match(f, /A &amp; B/);
  assert.equal((f.match(/<base /g) || []).length, 4); assert.equal((f.match(/<item /g) || []).length, b.groups.length);
});
test('the 3D modeling tool gets real shapes it accepts', () => {
  const n = workshopNodes(buildStand(M, spec, { multi: true })), ids = new Set(), go = (x) => { assert.ok(!ids.has(x.id)); ids.add(x.id); if (x.type === 'shape') { assert.ok(x.outline.points.length >= 3 && x.effect.depth >= 0.001 && x.effect.depth <= 100); assert.match(x.material.color, /^#[0-9a-f]{6}$/); } (x.children || []).forEach(go); }; go(n); assert.deepEqual(n.scale, [0.001, 0.001, 0.001]); });
test('a wide stand warns about a small printer', () => assert.ok(buildStand(M, { ...spec, width: 250, depth: 170, bed: 180 }).warnings.some((w) => /print bed/.test(w))));
test('STL and zip files are well formed', () => { const p = buildStand(M, spec).groups[0].pieces[0], s = stl(p.mesh); assert.equal(s.length, 84 + 50 * p.mesh.f.length / 3); const z = zip([{ name: 'a.txt', bytes: 'hi' }]); assert.equal(Buffer.from(z.slice(0, 4)).toString('latin1'), 'PK\x03\x04'); });
test('a picture logo is traced into its colors, without the background', () => {
  const w = 60, h = 40, data = new Uint8ClampedArray(w * h * 4).fill(255), put = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([...c, 255], (y * w + x) * 4); };
  put(8, 8, 28, 32, [20, 20, 20]); put(34, 8, 54, 32, [200, 40, 40]); const t = tracePixels({ data, width: w, height: h }); assert.equal(t.regions.length, 2); assert.ok(t.regions.every((r) => r.polys.length === 1));
});
const page = readFileSync(new URL('../desk/stand.html', import.meta.url), 'utf8'); test('the page saves into the brand’s own library', () => assert.match(page, /'x-workshop-brand': brand/));
test('a logo made for dark backgrounds still shows on a light card, whole, when its fine print is dropped', () => {
  const light = { regions: [{ hex: '#f15b6b', polys: [box(0, 0, 100, 40)] }, { hex: '#ffffff', polys: [box(10, 55, 80, 20), box(20, 110, 60, 0.3)] }] };
  const b = buildStand(M, { ...spec, logoMode: 'card', logo: light, colors: { ...C, card: { hex: '#fdfaf5', name: 'White' } } }), panel = b.groups.find((g) => g.name === 'Back panel'), card = panel.pieces.filter((p) => /^Logo card/.test(p.name)), top = card.find((p) => !/lower/.test(p.name));
  const pts = top.slices.at(-1).shapes.flatMap((s) => (s.outer || s.points || s).flat(3)), m = solid(top.mesh); assert.ok(pts.length);
  const ink = solid(panel.pieces.find((p) => p.name === 'Backing').mesh), box3 = m.boundingBox(), over = ink.boundingBox(); assert.ok(over.max[1] > box3.max[1], 'the backing frames the card');
  assert.ok(ink.trimByPlane([0, 0, 1], box3.min[2] + 0.5).volume() > 100, 'the white words became raised ink');
  const red = card.find((p) => /lower/.test(p.name)); assert.ok(red, 'the red block is a lower layer'); assert.ok(m.genus() >= 2, 'both show through holes in the card, none is cut by its edge');
});
const link = readFileSync(new URL('../js/cb-stand-link.js', import.meta.url), 'utf8'), worker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
test('the maker is in the Workshop’s 3D menus, for the studio only', () => { assert.match(worker, /me\.designer \? '<script src="\/js\/cb-stand-link\.js/); assert.match(link, /create-model3d/); assert.match(link, /m3d-addmenu/); assert.match(link, /\/desk\/stand\.html/); });
for (const [name, s] of looks) test('it stands up by itself: ' + name, () => {
  const b = buildStand(M, s), br = b.groups.filter((g) => g.place.side), n = s.tiles.length; assert.equal(br.length, 2 + n, 'two braces behind the panel, one behind each sign');
  assert.ok(b.balance.tips >= 30, 'tips at ' + b.balance.tips); assert.ok(br.every((g) => g.pieces[0].size[1] > 30), 'braces are tall enough');
  const up = (g) => M.Manifold.union(g.pieces.map((p) => solid(p.mesh))).rotate(g.place.side ? [90, 0, 90] : g.place.flat ? [0, 0, 0] : [90, 0, 0]).translate([g.place.pos[0], -g.place.pos[2], g.place.pos[1]]);
  const panel = up(b.groups.find((g) => g.id === 'panel')), base = up(b.groups.find((g) => g.id === 'base'));
  for (const g of br) { const u = up(g), on = g.pieces[0].name === 'Back panel' ? panel : up(b.groups.find((x) => x.name === g.pieces[0].name)); assert.ok(u.translate([0, -0.6, 0]).intersect(on).volume() > 5, g.name + ' holds ' + g.pieces[0].name + ' from behind'); assert.ok(u.translate([0, 0.6, 0]).intersect(base).volume() > 1 && u.translate([0.6, 0, 0]).intersect(base).volume() > 1, g.name + ' is held by the base'); }
});
