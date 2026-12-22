// Checks for the Form Builder (worker/forms.js + js/cb-form.js): validation, permissions, spam limits, jumps, uploads, CSV.
// Run: node scripts/test-forms.mjs   (Node 24 or newer; uses a throwaway database in memory, nothing real is touched)
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import rules from '../js/cb-form.js';
import { START, cleanForm, formRoute, formsApi, toCsv } from '../worker/forms.js';

const ORIGIN = 'https://studio.example';
function world(over = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, client_id TEXT, data TEXT, updated INTEGER, deleted INTEGER DEFAULT 0); CREATE TABLE auth (k TEXT PRIMARY KEY, v TEXT, exp INTEGER, n INTEGER DEFAULT 0)');
  // D1 numbers its placeholders ?1 ?2; node:sqlite takes them in order the same way
  const prep = (sql) => { let a = []; const s = { bind: (...x) => { a = x; return s; }, first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) }; return s; };
  const env = { DB: { prepare: prep, batch: (l) => Promise.all(l.map((x) => x.run())) } }, log = { mail: [], notes: 0, files: [] }; let clock = Date.now();
  const H = {
    init: async () => {}, siteOrigins: ['https://pages.example'], notify: () => { log.notes++; }, mailReady: () => true,
    gmailSend: async (e, to, sub, text, html) => { log.mail.push({ to, sub, text, html }); },
    getDoc: async (e, p) => { const r = db.prepare('SELECT data, client_id, deleted FROM docs WHERE path=?').get(p); return r && !r.deleted ? { data: JSON.parse(r.data), client_id: r.client_id } : null; },
    putDoc: async (e, p, d) => { const t = ++clock; db.prepare('INSERT OR REPLACE INTO docs VALUES (?,?,?,?,?,0)').run(p, p.split('/')[0], d.clientId || null, JSON.stringify(d), t); return t; },
    delDoc: async (e, p) => { db.prepare('UPDATE docs SET deleted=1, updated=? WHERE path=?').run(++clock, p); },
    publicUrl: async (e, o, u) => o + u,
    putOnServer: async (e, key, type, buf, dir) => { if (over.offline) return false; log.files.push({ key, type, size: buf.byteLength, dir }); return true; },
    inScope: (me, cid) => !me.scope || me.scope.includes(cid), mine: (me, cid) => me.clientId === cid, areaOk: (me, a) => !(me.off || []).includes(a),
  };
  const w = {
    db, env, H, log,
    pub: async (path, { method = 'GET', body, origin, ip = '1.1.1.1' } = {}) => { const u = new URL(ORIGIN + path); return formRoute(new Request(u, { method, body: body == null ? undefined : body instanceof Uint8Array || typeof body === 'string' ? body : JSON.stringify(body), headers: { 'cf-connecting-ip': ip, ...(origin ? { origin } : {}) } }), env, u, null, H); },
    api: async (me, path, method = 'GET', body) => { const u = new URL(ORIGIN + '/calendar/api/forms' + (path ? '/' + path : '')); return formsApi(new Request(u, { method, body: body == null ? undefined : JSON.stringify(body) }), env, u, me, u.pathname.slice('/calendar/api/forms'.length), H); },
    count: (col) => db.prepare('SELECT COUNT(*) n FROM docs WHERE col=? AND deleted=0').get(col).n,
    wait: () => db.exec("UPDATE auth SET v='0' WHERE k LIKE 'fsend:%'"), // as if the minute had passed
    docs: (col) => db.prepare('SELECT path, data FROM docs WHERE col=? AND deleted=0').all(col).map((r) => ({ path: r.path, ...JSON.parse(r.data) })),
  };
  for (const [id, client] of [['tea', 'Té Shop'], ['books', 'Book Shop']]) db.prepare("INSERT INTO docs VALUES (?,'clients',?,?,1,0)").run('clients/' + id, id, JSON.stringify({ client }));
  return w;
}
const owner = { designer: true, owner: true }, scoped = { designer: true, scope: ['tea'] }, tea = { clientId: 'tea' }, books = { clientId: 'books' }, noDocs = { clientId: 'tea', off: ['briefs'] };
const F = (o) => ({ name: 'Test', title: 'Test', clientId: 'tea', open: true, look: 'page', fields: [{ id: 'who', type: 'short', label: 'Your name', required: true, max: 20 }, { id: 'mail', type: 'email', label: 'Email' }], ...o });
async function make(w, o) {
  const c = await (await w.api(owner, '', 'POST', F(o))).json(), r = await w.api(owner, c.id, 'PUT', { ...F(o), base: c.updated });
  assert.equal(r.status, 200, await r.clone().text()); return c.id;
}
const send = (w, id, answers, o = {}) => w.pub('/f/' + id, { method: 'POST', ...o, body: { answers, ms: 9000, ...o.body } });

const tests = {
  'every type: good and bad answers': () => {
    const ok = (f, v) => rules.check(f, rules.norm(f, v), 'en') === '', T = (type, x) => ({ id: 'a', type, required: true, ...x });
    const cases = [
      [T('short', { max: 5 }), ['abc'], ['', '   ', 'abcdef', {}, null]], [T('long'), ['x'.repeat(5000)], ['x'.repeat(5001)]],
      [T('email'), ['a@b.co'], ['a@b', 'a b@c.co', 'a@b.co,c@d.co']], [T('phone'), ['+1 (305) 555-0100'], ['12', 'call me now 1234567']],
      [T('choice', { options: ['A', 'B'] }), ['A'], ['C', ['A']]], [T('dropdown', { options: ['A'] }), ['A'], ['C']],
      [T('multi', { options: ['A', 'B'] }), [['A'], ['A', 'B']], [[], ['A', 'C'], 'A']], [T('rating', { scale: 5 }), [1, '5'], [0, 6, 2.5, 'x']],
      [T('date'), ['2028-02-29'], ['2027-02-29', '2027-13-01', 'soon']], [T('consent'), [true], [false, 'true', 1]],
      [T('file', { files: 1 }), [[{ key: 'k', name: 'n' }]], [[], [{}, {}], 'x']],
    ];
    for (const [f, good, bad] of cases) {
      for (const v of good) assert.ok(ok(f, v), `${f.type} should accept ${JSON.stringify(v).slice(0, 40)}`);
      for (const v of bad) assert.ok(!ok(f, v), `${f.type} should refuse ${String(JSON.stringify(v)).slice(0, 40)}`);
    }
    assert.equal(rules.check({ type: 'email' }, '', 'en'), ''); assert.match(rules.check(T('short'), '', 'es'), /Responde/);
    assert.deepEqual(Object.keys(rules.T.en).sort(), Object.keys(rules.T.es).sort(), 'every phrase exists in Spanish');
  },
  'jumps: skip, end, first match wins, forward only': () => {
    const f = cleanForm({ fields: [
      { id: 'a', type: 'choice', label: 'A', options: ['x', 'y', 'z'], jumps: [{ op: 'is', v: 'x', to: 'c' }, { op: 'is', v: 'z', to: 'end' }] },
      { id: 'b', type: 'short', label: 'B', jumps: [{ op: 'filled', to: 'a' }] },
      { id: 'c', type: 'rating', label: 'C', jumps: [{ op: 'max', v: '2', to: 'end' }] }, { id: 'd', type: 'long', label: 'D' }] }).fields;
    assert.deepEqual(rules.visible(f, { a: 'x' }), ['a', 'c', 'd']); assert.deepEqual(rules.visible(f, { a: 'y' }), ['a', 'b', 'c', 'd']);
    assert.deepEqual(rules.visible(f, { a: 'z' }), ['a']); assert.deepEqual(rules.visible(f, { a: 'x', c: 1 }), ['a', 'c']);
    assert.equal(f[1].jumps, undefined, 'a jump backwards is dropped');
  },
  'cleaning a form': () => {
    const f = cleanForm({ name: 'x', doneUrl: 'javascript:alert(1)', emailTo: 'a@b.co, c@d.co', sites: ['HTTPS://WWW.Shop.example/page', 'shop.example', 'nonsense', 'x.com;script'],
      fields: [{ id: 'a', type: 'short', label: 'A' }, { id: 'a', type: 'short', label: 'dup' }, { id: '__proto__', type: 'short' }, { id: 'z', type: 'payment' }, { id: 'c', type: 'choice', options: ['A', 'A', ''] }] });
    assert.equal(f.doneUrl, ''); assert.equal(f.emailTo, ''); assert.deepEqual(f.sites, ['shop.example']);
    assert.deepEqual(f.fields.map((x) => x.id), ['a', 'c']); assert.deepEqual(f.fields[1].options, ['A']);
    for (const u of ['//evil.example', '/\\evil.example', 'http://plain.example']) assert.equal(cleanForm({ doneUrl: u }).doneUrl, '', u);
    assert.equal(cleanForm({ doneUrl: 'https://ok.example/a' }).doneUrl, 'https://ok.example/a');
  },
  'a good response is saved with the question words, and people are told': async () => {
    const w = world(), id = await make(w, { emailTo: 'team@shop.example', fields: [{ id: 'who', type: 'short', label: 'Your <b>name</b>' }] }), r = await send(w, id, { who: 'Ana <i>', sneaky: 'x' });
    assert.equal(r.status, 200, await r.clone().text());
    const [d] = w.docs('fresp'); assert.equal(d.clientId, 'tea'); assert.deepEqual(d.answers, [{ id: 'who', q: 'Your <b>name</b>', t: 'short', a: 'Ana <i>' }]);
    assert.equal(w.log.notes, 1); assert.equal(w.log.mail[0].to, 'team@shop.example'); assert.ok(!/<i>|<b>name/.test(w.log.mail[0].html), 'answers are escaped in the email');
  },
  'bad responses are refused by the server': async () => {
    const w = world(), id = await make(w), r = await send(w, id, { mail: 'nope' }); assert.equal(r.status, 422); assert.deepEqual(Object.keys((await r.json()).fields), ['who', 'mail']);
    assert.equal((await w.pub('/f/' + id, { method: 'POST', body: 'not json' })).status, 400); assert.equal((await w.pub('/f/' + id, { method: 'POST', body: 'x'.repeat(60001) })).status, 413);
    assert.equal((await send(w, 'nothere', { a: 1 })).status, 404); assert.equal(w.count('fresp'), 0);
  },
  'a skipped question is not asked for, and its answer is dropped': async () => {
    const w = world(), id = await make(w, { fields: [{ id: 'a', type: 'choice', label: 'A', options: ['yes', 'no'], required: true, jumps: [{ op: 'is', v: 'no', to: 'end' }] }, { id: 'b', type: 'short', label: 'B', required: true }] });
    assert.equal((await send(w, id, { a: 'yes' })).status, 422); assert.equal((await send(w, id, { a: 'no', b: 'hidden' })).status, 200);
    assert.deepEqual(w.docs('fresp')[0].answers.map((x) => x.id), ['a']);
  },
  'a closed form takes nothing and shows its message': async () => {
    const w = world(), id = await make(w, { open: false, closedText: 'Back in May' });
    assert.equal((await send(w, id, { who: 'Ana' })).status, 403); assert.equal((await w.pub(`/f/${id}.json`)).status, 403);
    const h = await (await w.pub('/f/' + id)).text(); assert.ok(h.includes('Back in May') && !h.includes('cbForm.mount'));
  },
  'spam: hidden field and instant sends look sent but save nothing': async () => {
    const w = world(), id = await make(w);
    for (const body of [{ _gotcha: 'x' }, { ms: 200 }]) assert.equal((await send(w, id, { who: 'A' }, { body })).status, 200);
    assert.equal(w.count('fresp'), 0); assert.equal(w.log.notes, 0);
  },
  'spam: one a minute, 10 a day per connection, 200 a day per form': async () => {
    const w = world(), id = await make(w), go = async (ip) => (await send(w, id, { who: 'A' }, { ip })).status;
    assert.equal(await go(), 200); assert.equal(await go(), 429); assert.equal(await go('2.2.2.2'), 200);
    for (let i = 0; i < 9; i++) { w.wait(); assert.equal(await go(), 200); }
    w.wait(); assert.equal(await go(), 429, 'the 11th is refused'); assert.equal(w.count('fresp'), 11);
    w.db.exec("UPDATE auth SET exp=1 WHERE k LIKE 'fsend:%'"); assert.equal(await go(), 200, 'allowed again the next day');
    w.db.exec("UPDATE auth SET n=200 WHERE k LIKE 'fday:%'"); assert.equal(await go('3.3.3.3'), 429);
    assert.ok(!w.db.prepare('SELECT k FROM auth').all().some((r) => r.k.includes('1.1.1.1')), 'the address itself is never stored');
  },
  'spam: many at once still count one by one': async () => {
    const w = world(), id = await make(w), R = await Promise.all(Array.from({ length: 8 }, () => send(w, id, { who: 'A' })));
    assert.equal(R.filter((r) => r.status === 200).length, 1); assert.equal(w.count('fresp'), 1);
  },
  'only allowed websites may load or send': async () => {
    const w = world(), id = await make(w, { sites: ['shop.example'] });
    for (const [origin, s] of [['https://shop.example', 200], ['https://www.shop.example', 200], ['http://shop.example', 403], ['https://evil.example', 403], ['https://shop.example.evil.com', 403], ['null', 403], ['https://pages.example', 403], [ORIGIN, 200]]) assert.equal((await w.pub(`/f/${id}.json`, { origin })).status, s, origin);
    assert.equal((await send(w, id, { who: 'A' }, { origin: 'https://evil.example' })).status, 403); assert.equal(w.count('fresp'), 0);
    await w.H.putDoc(w.env, 'webconn/tea', { site: 'https://own-site.example/' }); assert.equal((await w.pub(`/f/${id}.json`, { origin: 'https://own-site.example' })).status, 200, 'their own site');
    const csp = (await w.pub(`/f/${id}?embed`)).headers.get('content-security-policy'); assert.ok(csp.includes('https://shop.example') && !csp.includes('*'));
    const pub = await (await w.pub(`/f/${id}.json`)).json(); for (const k of ['emailTo', 'sites', 'clientId', 'name']) assert.ok(!(k in pub), k + ' stays private');
  },
  'the page cannot be broken out of': async () => {
    const w = world(), id = await make(w, { title: '</script><script>alert(1)</script>', intro: '<img src=x onerror=1>' }), h = await (await w.pub('/f/' + id)).text();
    assert.ok(!h.includes('<script>alert(1)')); assert.ok(!h.includes('<img src=x'));
  },
  'uploads: straight to the studio server, once, for one question': async () => {
    const w = world(), id = await make(w, { fields: [{ id: 'who', type: 'short', label: 'N' }, { id: 'doc', type: 'file', label: 'File', mb: 1, required: true }] });
    const up = (name, body, ip) => w.pub(`/f/${id}/file?q=doc&name=${encodeURIComponent(name)}`, { method: 'POST', body, ip }), B = new Uint8Array(10).fill(1);
    for (const n of ['a.html', 'a.svg', 'a.js', 'noext']) assert.equal((await up(n, B)).status, 415, n);
    assert.equal((await up('a.pdf', new Uint8Array(1048577))).status, 413); assert.equal((await up('a.pdf', new Uint8Array(0))).status, 400);
    assert.equal((await w.pub(`/f/${id}/file?q=who&name=a.pdf`, { method: 'POST', body: B })).status, 400);
    const { key } = await (await up('menu.pdf', B)).json(); assert.deepEqual(w.log.files, [{ key, type: 'application/pdf', size: 10, dir: 'Té Shop/Forms' }]);
    assert.equal((await send(w, id, { doc: [{ key: 'a'.repeat(32) + '.pdf', name: 'x' }] })).status, 422, 'a made-up key');
    assert.equal((await send(w, id, { doc: [{ key, name: 'renamed.exe' }] })).status, 200);
    assert.deepEqual(w.docs('fresp')[0].answers[0].files, [{ name: 'menu.pdf', url: '/calendar/m/' + key, type: 'application/pdf', size: 10 }]);
    w.wait(); assert.equal((await send(w, id, { doc: [{ key, name: 'x' }] })).status, 422, 'the key works once');
    let last; for (let i = 0; i < 14; i++) last = await up('b.png', B, '9.9.9.9'); assert.equal(last.status, 429); assert.equal(w.log.files.length, 13);
    w.db.exec("UPDATE auth SET n=100 WHERE k='fup:all'"); assert.equal((await up('b.png', B, '8.8.8.8')).status, 429);
  },
  'uploads: the studio server is off': async () => {
    const w = world({ offline: true }), id = await make(w, { fields: [{ id: 'doc', type: 'file', label: 'File', required: true }] }), r = await w.pub(`/f/${id}/file?q=doc&name=a.pdf`, { method: 'POST', body: new Uint8Array(3) });
    assert.equal(r.status, 503); assert.equal((await r.json()).offline, true); assert.equal((await send(w, id, { doc: [{ name: 'a.pdf', failed: true }] })).status, 200);
    assert.deepEqual(w.docs('fresp')[0].answers[0].files, [{ name: 'a.pdf', failed: true }]);
  },
  'the project brief: same questions, saved as a brief, old briefs readable': async () => {
    const w = world(), A = { services: ['Brand identity', 'Print design'], stage: 'Just this one project', timeline: 'Within a month', budget: 'Under $500', message: '', name: 'Ana', email: 'ana@x.example', consent: true };
    assert.deepEqual(cleanForm(START, 'start').fields, START.fields, 'saving it changes nothing'); assert.deepEqual(rules.screens(START.fields).map((g) => g.length), [1, 1, 1, 1, 1, 4]);
    assert.equal((await send(w, 'start', { ...A, consent: false }, { origin: 'https://pages.example' })).status, 422);
    const r = await send(w, 'start', A, { origin: 'https://pages.example' }); assert.equal(r.status, 200, await r.clone().text());
    const [b] = w.docs('briefs'); assert.equal(b.services, 'Brand identity, Print design'); assert.equal(b.message, '—'); assert.equal(b.name, 'Ana'); assert.equal(b.seen, false); assert.equal(w.count('fresp'), 0);
    await w.H.putDoc(w.env, 'briefs/old1', { at: '2025-01-01T00:00:00Z', name: 'Old', email: 'old@x.example', services: 'Print', message: 'Hi', seen: true });
    const L = (await (await w.api(owner, 'start/responses')).json()).responses; assert.equal(L.length, 2); assert.equal(L[1].answers.find((a) => a.id === 'name').a, 'Old');
    const s = await (await w.api(owner, 'start')).json(); assert.equal((await w.api(owner, 'start', 'PUT', { ...s, fields: s.fields.filter((f) => f.id !== 'email') })).status, 400);
    assert.equal((await w.api(owner, 'start', 'PUT', { ...s, fields: [...s.fields, { id: 'city', type: 'short', label: 'City' }] })).status, 200);
    assert.equal((await send(w, 'start', { ...A, city: 'Miami' }, { ip: '4.4.4.4' })).status, 200); assert.deepEqual(w.docs('briefs').find((x) => x.extra).extra, [{ q: 'City', a: 'Miami' }]);
    assert.equal((await w.api({ designer: true }, 'start', 'PUT', s)).status, 403); assert.equal((await w.api(scoped, 'start/responses')).status, 403); assert.equal((await w.api(tea, 'start/responses')).status, 403);
    await w.api(owner, 'start', 'DELETE'); assert.equal((await (await w.api(owner, 'start')).json()).fields.length, START.fields.length); assert.equal(w.count('briefs'), 3);
  },
  'permissions: who sees and changes what': async () => {
    const w = world(), a = await make(w), b = await make(w, { clientId: 'books' }), st = await make(w, { clientId: '' });
    for (const [i, id] of [a, b, st].entries()) assert.equal((await send(w, id, { who: 'A' }, { ip: '5.5.5.' + i })).status, 200);
    const S = async (me, p, m, body) => (await w.api(me, p, m, body)).status, ids = async (me) => (await (await w.api(me, '')).json()).forms.map((f) => f.id).sort();
    assert.deepEqual(await ids(owner), [a, b, st, 'start'].sort()); assert.deepEqual(await ids(tea), [a]); assert.deepEqual(await ids(scoped), [a]); assert.deepEqual(await ids(noDocs), []);
    for (const p of ['', '/responses', '/csv']) {
      assert.equal(await S(tea, a + p), 200); assert.equal(await S(tea, b + p), 403); assert.equal(await S(tea, st + p), 403); assert.equal(await S(books, a + p), 403);
      assert.equal(await S(scoped, b + p), 403); assert.equal(await S({}, a + p), 403); assert.equal(await S(noDocs, a + p), 403);
    }
    for (const [p, m] of [['', 'POST'], [a, 'PUT'], [a, 'DELETE'], [a + '/seen', 'POST'], [`${a}/responses/x`, 'DELETE']]) assert.equal(await S(tea, p, m, {}), 403, m + ' as a client');
    assert.equal(await S(tea, 'new'), 403); assert.equal(await S(tea, 'theme'), 403); assert.equal(await S(scoped, 'theme?client=books'), 403);
    assert.equal(await S(scoped, '', 'POST', F({ clientId: 'books' })), 403); assert.equal(await S(scoped, b, 'PUT', F()), 403); assert.ok(!('emailTo' in await (await w.api(tea, a)).json()));
    const theirs = () => w.docs('fresp').find((r) => r.form === b), rb = theirs().path.split('/')[1];
    assert.equal(await S(scoped, `${a}/responses/${rb}`, 'DELETE'), 404, 'another form’s response through this one'); await w.api(scoped, a + '/seen', 'POST', { ids: [rb] }); assert.equal(theirs().seen, false);
    assert.equal((await (await w.api(scoped, 'new')).json()).responses.length, 1); assert.ok(!('seen' in (await (await w.api(tea, a + '/responses')).json()).responses[0]));
  },
  'saving: conflicts, client changes, deleting': async () => {
    const w = world(), id = await make(w), cur = await (await w.api(owner, id)).json();
    assert.equal((await w.api(owner, id, 'PUT', { ...cur, base: cur.updated - 1 })).status, 409); assert.equal((await w.api(owner, id, 'PUT', { ...cur, base: cur.updated, fields: [] })).status, 400);
    await send(w, id, { who: 'A' }); assert.equal((await w.api(owner, id, 'PUT', { ...cur, clientId: 'books' })).status, 409, 'responses never move to another client');
    const r = await w.api(owner, id, 'DELETE'); assert.equal(r.status, 409); assert.equal((await r.json()).n, 1);
    assert.equal((await w.api(owner, id + '?responses=1', 'DELETE')).status, 200); assert.equal(w.count('fresp'), 0); assert.equal((await w.pub('/f/' + id)).status, 404);
  },
  'responses page through in order': async () => {
    const w = world(), id = await make(w); for (let i = 0; i < 130; i++) await w.H.putDoc(w.env, `fresp/${id}--${(Date.now() + i).toString(36)}aa`, { clientId: 'tea', form: id, at: String(i), answers: [] });
    const p = await (await w.api(owner, id + '/responses')).json(); assert.equal(p.responses.length, 100); assert.ok(p.more);
    const q = await (await w.api(owner, `${id}/responses?before=${p.responses[99].id}`)).json(); assert.equal(q.responses.length, 30); assert.equal(new Set([...p.responses, ...q.responses].map((r) => r.id)).size, 130);
    assert.equal((await (await w.api(owner, id + '/csv')).text()).trim().split('\r\n').length, 131);
  },
  'CSV: quotes, formulas, removed questions': () => {
    const c = toCsv({ fields: [{ id: 'h', type: 'heading', label: 'H' }, { id: 'a', type: 'short', label: 'Say "hi", ok' }, { id: 'p', type: 'phone', label: 'Phone' }] },
      [{ at: 'T', answers: [{ id: 'a', q: '', t: 'short', a: '=HYPERLINK("x")' }, { id: 'p', q: '', t: 'phone', a: '+1 305 555 0100' }, { id: 'old', q: 'Old one', t: 'multi', a: ['x', 'y'] }] }], ORIGIN);
    assert.equal(c, '\ufeffDate,"Say ""hi"", ok",Phone,Old one\r\nT,"\'=HYPERLINK(""x"")",+1 305 555 0100,"x, y"\r\n');
  },
};
let bad = 0;
for (const [name, fn] of Object.entries(tests)) try { await fn(); console.log('ok    ' + name); } catch (e) { bad++; console.log('FAIL  ' + name + '\n      ' + String(e.stack).split('\n').slice(0, 14).join('\n      ')); }
console.log(bad ? `\n${bad} of ${Object.keys(tests).length} failed` : `\nAll ${Object.keys(tests).length} checks passed`); process.exit(bad ? 1 : 0);
