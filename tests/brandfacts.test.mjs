// The brand onboarding form and the facts sheet made from it (js/cb-brandfacts.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import B from '../js/cb-brandfacts.js';
import { cleanForm } from '../worker/forms.js';

const form = { fields: B.fields(false) }, r = (at, o) => ({ at, answers: Object.entries(o).map(([id, a]) => (Array.isArray(a) && a[0]?.name ? { id, files: a } : { id, a })) });

test('the server keeps every question as written, in both languages', () => {
  for (const es of [false, true]) { const f = B.fields(es), c = cleanForm({ name: 'x', clientId: 'a', lang: es ? 'es' : 'en', ...B.words(es), fields: f });
    assert.deepEqual(c.fields.map((x) => [x.id, x.type, x.label, x.help || '', !!x.required, x.options || []]), f.map((x) => [x.id, x.type, x.label, x.help || '', !!x.required, x.options || []]));
    assert.equal(c.intro, B.words(es).intro); assert.equal(c.doneText, B.words(es).doneText); } });
test('no two questions share an id', () => { const ids = form.fields.map((f) => f.id); assert.equal(new Set(ids).size, ids.length); });
test('only an onboarding form counts as one', () => { assert.ok(B.isBrand(form)); assert.ok(!B.isBrand({ fields: [{ id: 'name' }] })); assert.ok(!B.isBrand(null)); });
test('what was not answered is listed, never filled in', () => {
  const F = B.facts(form, [r('2026-12-30T10:00:00Z', { bf_name: 'Té', bf_what: 'We sell tea', bf_start: '  ' })]);
  assert.deepEqual(F.known.map((k) => k.id), ['bf_name', 'bf_what']); assert.ok(F.missing.some((m) => m.id === 'bf_start')); assert.equal(F.total, F.known.length + F.missing.length);
  const s = B.sheet(form, [r('2026-12-30T10:00:00Z', { bf_name: 'Té' })]), gap = s.split('ask, don’t guess')[1]; assert.match(gap, /How and when did the business start/); assert.ok(!gap.includes('written exactly how you want it')); });
test('the newest answer wins, and an empty one does not erase the last', () => {
  const F = B.facts(form, [r('2026-12-01T10:00:00Z', { bf_name: 'Old', bf_goal: 'More orders' }), r('2026-12-30T10:00:00Z', { bf_name: 'New', bf_goal: '' })]), a = (id) => F.known.find((k) => k.id === id).a;
  assert.equal(a('bf_name'), 'New'); assert.equal(a('bf_goal'), 'More orders'); });
test('a file that didn’t upload is still missing', () => { assert.ok(B.facts(form, [r('2026-12-30T10:00:00Z', { bf_files: [{ name: 'logo.pdf', failed: true }] })]).missing.some((m) => m.id === 'bf_files')); });
test('a question she adds to the form is in the sheet too', () => {
  const f = { fields: [...form.fields, { id: 'l1abc', type: 'long', label: 'Allergens?' }] }; assert.match(B.sheet(f, [r('2026-12-30T10:00:00Z', { l1abc: 'Nuts' })]), /Allergens\?\*\*\n  > Nuts/); });
