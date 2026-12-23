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
