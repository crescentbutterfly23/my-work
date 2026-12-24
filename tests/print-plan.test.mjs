// Cut lines (js/cb-cutline.js) and client plans (desk/plan.js), with made-up numbers
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const load = (f) => { const c = { window: {}, Intl, Math, Date }; vm.runInNewContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), c); return c.window; };
const { cbCut } = load('js/cb-cutline.js'), { cbPlan } = load('desk/plan.js'), J = (x) => JSON.parse(JSON.stringify(x));

test('outlines stay on the trimmed size', () => { const box = (c) => { const n = cbCut.outline(c, 144, 100).flatMap((p) => p.slice(1)), x = n.filter((_, i) => !(i % 2)), y = n.filter((_, i) => i % 2); return J([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]); };
  assert.deepEqual(box({ shape: 'oval' }), [0, 0, 144, 100]); assert.deepEqual(box({ shape: 'round', r: 9999, inset: 5 }), [5, 5, 139, 95]); assert.deepEqual(box({ shape: 'own', pts: [[0, 0], [1, .5], [0, 1]] }), [0, 0, 144, 100]); assert.equal(cbCut.outline(null, 9, 9).length, 0); });
test('the PDF is well formed, in the spot colour, one page per sticker, placed like the print file', () => { const s = cbCut.pdf({ shape: 'oval' }, 144, 144, 39, 9, 3);
  assert.match(s, /\/Separation \/CutContour \/DeviceCMYK/); assert.match(s, /\/Count 3/); assert.match(s, /MediaBox \[0 0 222 222\]/); assert.match(s, /TrimBox \[39 39 183 183\]/); assert.match(s, /BleedBox \[30 30 192 192\]/);
  const x = +/startxref\n(\d+)/.exec(s)[1]; assert.equal(s.slice(x, x + 4), 'xref'); [...s.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(s.slice(+m[1]).startsWith(`${i + 1} 0 obj`))); const L = /Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/.exec(s); assert.equal(+L[1], L[2].length); });
test('a month bills the setup once, the plan once, and extras until they are on an invoice', () => { const p = { name: 'Basic', start: '2026-11-10', setup: 300, monthly: '$1,150.50', extras: [{ id: 'xa', day: '2026-11-20', label: 'Menu', amount: 80 }, { id: 'xb', day: '2027-01-02', label: 'Later', amount: 9 }] };
  assert.deepEqual(J(cbPlan.due(p, [], '2026-10')), []); assert.deepEqual(J(cbPlan.due(p, [], '2026-12')).map((x) => [x.from, x.price]), [['setup', 300], ['plan:2026-12', 1150.5], ['xa', 80]]);
  const inv = [{ number: '1', status: 'sent', items: [{ from: 'setup' }, { from: 'plan:2026-12' }] }, { number: '2', status: 'void', items: [{ from: 'xa' }] }]; assert.deepEqual(J(cbPlan.due(p, inv, '2026-12')).map((x) => x.from), ['xa']);
  assert.deepEqual(J(cbPlan.due({ ...p, setupPaid: true, end: '2026-11-30' }, [], '2026-12')).map((x) => x.from), ['xa']); assert.deepEqual(J(cbPlan.due(null, [], '2026-12')), []); });
test('amounts as people type them', () => { for (const [v, n] of [['$300', 300], ['1,250.50', 1250.5], ['12,5', 12.5], ['', 0], ['free', 0], [150, 150]]) assert.equal(cbPlan.amount(v), n, String(v)); });
test('boxes: the flat size adds up, every side keeps its size, lines stay on the page', () => { const near = (a, b) => assert.ok(Math.abs(a - b) < .01, `${a} ≠ ${b}`);
  for (const [l, w, h] of [[216, 72, 288], [100, 100, 100], [60, 200, 40], [500, 20, 700]]) for (const kind of ['tuck', 'sleeve', 'tray']) { const b = cbCut.flat({ kind, l, w, h }), n = b.line.flatMap((p) => p.slice(1)), x = n.filter((_, i) => !(i % 2)), y = n.filter((_, i) => i % 2);
    near(Math.min(...x), 0); near(Math.min(...y), 0); near(Math.max(...x), b.w); near(Math.max(...y), b.h);
    const front = b.sides.find((s) => s.name === 'Front'); near(front.w, l); near(front.h, h);
    for (const f of b.folds) assert.ok(f.every((v, i) => v >= -.01 && v <= (i % 2 ? b.h : b.w) + .01), kind);
    assert.equal(b.line[0][0], 'M'); assert.equal(b.line.at(-1)[0], 'Z'); }
  const s = cbCut.flat({ kind: 'sleeve', l: 200, w: 50, h: 100 }); near(s.w, 40 + 500); near(s.h, 100); });
test('a box PDF has its folds on their own layer and its index points at the right places', () => { const c = { shape: 'box', box: { kind: 'tuck', l: 216, w: 72, h: 288 } }, b = cbCut.flat(c.box), s = cbCut.pdf(c, b.w, b.h, 9, 9, 2);
  assert.match(s, /\/Separation \/Crease/); assert.match(s, /\/Separation \/CutContour/); assert.match(s, /\/OC \/Fold BDC/); assert.equal(s.match(/\/Type \/Page /g).length, 2);
  const at = [...s.matchAll(/^(\d{10}) 00000 n/gm)].map((m) => +m[1]); at.forEach((a, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, a))); assert.match(s, /\/Kids \[10 0 R 11 0 R\]/); assert.ok(!/Crease/.test(cbCut.pdf({ shape: 'oval' }, 90, 90, 9, 9, 1))); });
