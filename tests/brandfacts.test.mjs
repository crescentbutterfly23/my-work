// The brand onboarding form and the facts sheet made from it (js/cb-brandfacts.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import B from '../js/cb-brandfacts.js';
import { DatabaseSync } from 'node:sqlite';
import { cleanForm, formRoute, formsApi } from '../worker/forms.js';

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
test('a question she adds to the form is in the sheet too', () => {
  const f = { fields: [...form.fields, { id: 'l1abc', type: 'long', label: 'Allergens?' }] }; assert.match(B.sheet(f, [r('2026-12-30T10:00:00Z', { l1abc: 'Nuts' })]), /Allergens\?\*\*\n  > Nuts/); });

test('dropped files are sorted by what they are', () => {
  const s = (name, type = '') => B.sortFile({ name, type });
  assert.deepEqual(['Logo final.png', 'mark.svg', 'IMG_2044.HEIC', 'Menú otoño.pdf', 'lista de precios.xlsx', 'Brand guidelines.pdf', 'Brand-Bold.otf', 'tour.mov', 'notes.docx', 'menu board.jpg'].map((n) => s(n)), ['logos', 'logos', 'photos', 'menus', 'menus', 'brand', 'fonts', 'videos', 'other', 'menus']);
  assert.equal(s('Contrato con logo.pdf'), 'other', 'papers that may be private never go to the library'); assert.equal(s('photo', 'image/jpeg'), 'photos'); assert.equal(s(''), 'other');
  for (const g of B.GROUPS) assert.equal(B.groupOf({ text: B.tag(g[0]) }), g[0]); assert.equal(B.groupOf({ text: 'A note' }), ''); });

// a small studio with the real form code behind it
function studio(docs = {}) {
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, client_id TEXT, data TEXT, updated INTEGER, deleted INTEGER DEFAULT 0); CREATE TABLE auth (k TEXT PRIMARY KEY, v TEXT, exp INTEGER, n INTEGER DEFAULT 0)'); let clock = Date.now(); const writes = [];
  const prep = (sql) => { let a = []; const s = { bind: (...x) => { a = x; return s; }, first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) }; return s; };
  const env = { DB: { prepare: prep, batch: (l) => Promise.all(l.map((x) => x.run())) } };
  const putDoc = async (e, p, d) => { const t = ++clock; db.prepare('INSERT OR REPLACE INTO docs VALUES (?,?,?,?,?,0)').run(p, p.split('/')[0], d.clientId || null, JSON.stringify(d), t); return t; }, row = (p) => { const r = db.prepare('SELECT data, client_id, deleted FROM docs WHERE path=?').get(p); return r && !r.deleted ? { data: JSON.parse(r.data), client_id: r.client_id } : null; };
  const H = { init: async () => {}, siteOrigins: [], notify: () => {}, mailReady: () => false, gmailSend: async () => {}, getDoc: async (e, p) => row(p), putDoc, delDoc: async () => {}, publicUrl: async (e, o, u) => o + u, putOnServer: async () => true, inScope: () => true, mine: (me, c) => me.clientId === c, areaOk: () => true };
  const as = (me) => async (p, method = 'GET', body) => { const u = new URL('https://studio.example/calendar/api/' + p);
    if (p.startsWith('forms')) { const r = await formsApi(new Request(u, { method, body: body && JSON.stringify(body) }), env, u, me, u.pathname.slice('/calendar/api/forms'.length), H), j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; }
    if (method === 'PUT') { writes.push(p); await putDoc(env, p.slice(5), body); return {}; }
    return { docs: db.prepare('SELECT path, data FROM docs WHERE deleted=0').all().map((r) => ({ path: r.path, data: JSON.parse(r.data) })) }; };
  const send = async (id, answers, ip = '1.1.1.1') => formRoute(new Request('https://studio.example/f/' + id, { method: 'POST', body: JSON.stringify({ answers, ms: 9000 }), headers: { 'cf-connecting-ip': ip } }), env, new URL('https://studio.example/f/' + id), null, H);
  const ready = (async () => { for (const [p, d] of Object.entries(docs)) await putDoc(env, p, d); })();
  return { ready, desk: as({ designer: true, owner: true }), client: (c) => as({ clientId: c }), send, get: (p) => (row(p) || {}).data, put: (p, d) => putDoc(env, p, d), writes };
}
test('a new client’s onboarding starts open, once, and only they can see it', async () => {
  const s = studio({ 'clients/tea': { client: 'Demo Tea' }, 'clients/books': { client: 'Demo Books' } }); await s.ready;
  const a = await B.start(s.desk, s.desk, 'tea', 'Demo Tea'), b = await B.start(s.desk, s.desk, 'tea', 'Demo Tea'); assert.equal(a.id, b.id);
  const f = await B.find(s.client('tea'), 'tea'); assert.equal(f.id, a.id); assert.equal(f.open, true); assert.equal(await B.find(s.client('books'), 'books'), null);
  assert.equal((await s.send(a.id, { bf_ok: true })).status, 422, 'the name is needed'); assert.equal((await s.send(a.id, { bf_name: 'Demo Tea', bf_ok: true }, '2.2.2.2')).status, 200, 'the rest can wait'); });
test('the studio files answers and files by itself, once, and never over what is there', async () => {
  const file = (name, g, url) => ({ clientId: 'tea', kind: 'file', name, type: '', url, text: B.tag(g), at: '2026-12-30T10:00:00Z' });
  const s = studio({ 'clients/tea': { client: 'Demo Tea', audience: 'Already set' }, 'cinfo/tea': { notes: 'keep me' }, 'brand/tea': { tagline: 'x', files: [{ name: 'Old', url: '/old', cat: 'Photos' }] },
    'inbox/1': file('Logo.png', 'logos', '/1'), 'inbox/2': file('Menu.pdf', 'menus', '/2'), 'inbox/3': file('Contract.pdf', 'other', '/3'), 'inbox/4': { ...file('Post idea.png', 'logos', '/4'), text: 'for Friday' } }); await s.ready;
  const f = await B.start(s.desk, s.desk, 'tea', 'Demo Tea'); assert.equal((await s.send(f.id, { bf_name: 'Demo Tea', bf_goal: 'More orders', bf_who: 'Neighbors', bf_ok: true })).status, 200);
  assert.deepEqual(await B.sync(s.desk, s.desk), ['tea']);
  assert.equal(s.get('clients/tea').goals, 'More orders'); assert.equal(s.get('clients/tea').audience, 'Already set'); const i = s.get('cinfo/tea'); assert.equal(i.notes, 'keep me'); assert.match(i.facts, /More orders/); assert.match(i.facts, /ask, don’t guess[\s\S]*How and when did the business start/);
  const b = s.get('brand/tea'); assert.equal(b.tagline, 'x'); assert.deepEqual(b.files.map((x) => [x.name, x.url, x.cat]), [['Old', '/old', 'Photos'], ['Logo', '/1', 'Logos'], ['Menu.pdf', '/2', 'Menus and price lists']]); assert.deepEqual(b.assetCats, ['Menus and price lists']);
  const n = s.writes.length; assert.deepEqual(await B.sync(s.desk, s.desk), []); assert.equal(s.writes.length, n, 'nothing new, nothing written');
  await s.put('brand/tea', { files: [] }); await s.put('inbox/5', file('Team.jpg', 'photos', '/5')); await B.sync(s.desk, s.desk); assert.deepEqual(s.get('brand/tea').files.map((x) => x.url), ['/5'], 'a file she removed stays removed'); });
