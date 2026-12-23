// Business Hub automations (worker/money.js): board rows into Sales, and overdue studio invoices, on a local database with made-up data
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const ROOT = path.resolve(import.meta.dirname, '..'); let mf, base;
const MAIN = { email: 'main@one.test', clientId: 'one', hub: true }, NOSALES = { email: 'mate@one.test', clientId: 'one', hub: true, areas: ['boards'] };
before(async () => { let w = ROOT; while (!(await fs.stat(path.join(w, 'node_modules/wrangler')).catch(() => 0))) { if (w === path.dirname(w)) throw new Error('npm install first'); w = path.dirname(w); }
  const { build } = await import(pathToFileURL(path.join(w, 'node_modules/esbuild/lib/main.js'))), { Miniflare, convertV4MiniflareOptions } = createRequire(path.join(w, 'node_modules/wrangler/package.json'))('miniflare');
  const src = `import * as M from ${JSON.stringify(path.join(ROOT, 'worker/money.js'))};
const json = (d, s = 200) => Response.json(d, { status: s }), err = (s, m) => json({ error: m }, s); let MAIL = [], FAIL = false;
const getDoc = async (env, p) => { const r = await env.DB.prepare('SELECT data FROM docs WHERE path=? AND deleted=0').bind(p).first(); return r && { data: JSON.parse(r.data) }; };
const putDoc = (env, p, d) => env.DB.prepare('INSERT OR REPLACE INTO docs (path,col,client_id,data,updated,deleted) VALUES (?,?,?,?,1,0)').bind(p, p.split('/')[0], d.clientId || p.split('/')[1], JSON.stringify(d)).run();
const adminOf = (d) => d.admin, H = { json, err, getDoc, putDoc, logAct: async () => {}, isMain: (m) => !m.designer && !Array.isArray(m.areas), inScope: () => true, teamOf: () => ({ areas: [] }), adminOf, hubOn: (d) => !!d.hub, send: async (env, to, subject, lines, link) => { if (FAIL) throw new Error('no mail'); MAIL.push({ to, subject, lines, link }); } };
export default { async fetch(req, env) { const u = new URL(req.url), a = u.pathname.slice(1), b = req.method === 'POST' ? await req.clone().json() : {}, me = JSON.parse(req.headers.get('x-me')); try {
  if (a === 'init') { await env.DB.prepare('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, client_id TEXT, data TEXT, updated INTEGER, deleted INTEGER)').run(); return json({}); }
  if (a === 'doc') { await putDoc(env, b.p, b.d); return json({}); }
  if (a === 'board') return json({ n: await M.boardSales(env, H, me, 'one', b.bid || 'orders', b.old, b.B, b.day || '2026-12-22') });
  if (a === 'run') { MAIL = []; FAIL = !!b.fail; const n = await M.invoiceReminders({ ...env, PUBLIC_ORIGIN: 'https://app.test' }, H, b.day); return json({ n, mail: MAIL }); }
  if (a === 'erase') { await M.moneyErase(env, 'one'); return json({}); }
  return await M.moneyRoute(req, env, u, me, a, H); } catch (e) { return json({ error: e.stack }, 500); } } };`;
  const o = await build({ stdin: { contents: src, resolveDir: ROOT }, bundle: true, format: 'esm', write: false }), opts = { modules: true, script: o.outputFiles[0].text, compatibilityDate: '2026-10-01', d1Databases: ['DB'] };
  mf = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(opts) : opts); base = await mf.ready; await call('init', {}); for (const id of ['one', 'two', 'nohub']) await doc('clients/' + id, { hub: id !== 'nohub', admin: `main@${id}.test`, logins: [`main@${id}.test`] }); });
after(async () => { if (mf) await mf.dispose(); });
const call = async (p, body, me = MAIN) => { const r = await fetch(new URL(p, base), { method: body ? 'POST' : 'GET', headers: { 'x-me': JSON.stringify(me) }, ...(body ? { body: JSON.stringify(body) } : {}) }), j = await r.json(); assert.notEqual(r.status, 500, j.error); return { status: r.status, ...j }; };
const doc = (p, d) => call('doc', { p, d });
const RULE = { id: 'a2', when: 'status', col: 'status', value: 'paid', amt: 'amount', act: 'sale', on: true };
const B = (rows, autos = [RULE]) => ({ name: 'Orders', columns: [{ id: 'status', type: 'status' }, { id: 'amount', type: 'number' }], rows: rows.map(([id, status, amount, name = 'Order ' + id]) => ({ id, name, cells: { status, amount } })), autos });
const step = (old, next, o = {}) => call('board', { old: old && B(...[].concat([old])), B: B(next), ...o }).then((r) => r.n);
const sales = async (m = '2026-12') => (await call('sales?month=' + m)).list.map((x) => [x.label, x.cents, x.day]);

test('an order becomes a sale once, when it’s marked paid', async () => {
  assert.equal(await step([['r1', 'new', 40]], [['r1', 'paid', 40]]), 1); assert.deepEqual(await sales(), [['Order r1', 4000, '2026-12-22']]);
  assert.equal(await step([['r1', 'paid', 40]], [['r1', 'paid', 40]]), 0); // saved again
  assert.equal(await step([['r1', 'paid', 40]], [['r1', 'shipped', 40]]), 0); assert.equal(await step([['r1', 'shipped', 40]], [['r1', 'paid', 40]], { day: '2026-12-29' }), 0); // moved on and back: still one sale, same day
  assert.equal(await step([['r1', 'paid', 40]], []), 0); assert.deepEqual(await sales(), [['Order r1', 4000, '2026-12-22']]); // the row is cleaned up, the sale stays
  const f = await call('finance?month=2026-12'); assert.equal(f.months[11].sales, 4000); });
test('the amount can come later, or be corrected', async () => {
  assert.equal(await step([['r2', 'new', '']], [['r2', 'paid', '']]), 0); assert.equal(await step([['r2', 'paid', '']], [['r2', 'paid', 12.5]]), 1);
  assert.equal(await step([['r2', 'paid', 12.5]], [['r2', 'shipped', 15.1]]), 1); assert.deepEqual((await sales()).find((x) => x[0] === 'Order r2').slice(0, 2), ['Order r2', 1510]);
  assert.equal(await step([['r3', 'new', 5]], [['r3', 'new', 6]]), 0); }); // never paid: nothing to correct
test('only what the rule says, and nothing from before it was on', async () => { const n = (await sales()).length;
  assert.equal(await step(null, [['r4', 'paid', 9]]), 0); assert.equal(await step([['r5', 'paid', 9]], [['r5', 'paid', 9], ['r6', 'new', 9]]), 0);
  for (const a of [{ ...RULE, on: false }, { ...RULE, act: 'email' }, { ...RULE, amt: 'gone' }, { ...RULE, amt: 'status' }, { ...RULE, value: '' }]) assert.equal((await call('board', { old: B([['r7', 'new', 9]]), B: B([['r7', 'paid', 9]], [a]) })).n, 0, JSON.stringify(a));
  assert.equal((await call('board', { old: B([['r8', 'new', 9]]), B: B([['r8', 'paid', 9]], [RULE, { ...RULE, id: 'a3' }]) })).n, 1); // two rules alike count once
  assert.equal((await call('board', { bid: 'other', old: B([['r8', 'new', 7]]), B: B([['r8', 'paid', 7]]) })).n, 1); assert.equal((await sales()).length, n + 2); }); // same row id on another board is another sale
test('a big board fits in one go', async () => { const rows = (st) => [...Array(1500)].map((_, i) => ['x' + i, st, 1, 'N'.repeat(200)]); assert.equal(await step(rows('new'), rows('paid'), { day: '2026-07-01' }), 1500); assert.equal((await call('sales?month=2026-07')).months[11].cents, 150000); });
test('only someone with Sales can turn the rule on', async () => { const { saleRuleOk, saleRulesChanged } = await import(pathToFileURL(path.join(ROOT, 'worker/money.js')));
  assert.equal(saleRuleOk(MAIN), true); assert.equal(saleRuleOk({ ...NOSALES, areas: ['sales'] }), true); for (const m of [NOSALES, { ...MAIN, testing: true }, { ...MAIN, designer: true }]) assert.equal(saleRuleOk(m), false);
  const off = B([], [{ ...RULE, on: false }]), on = B([]); assert.equal(saleRulesChanged(null, off), false); assert.equal(saleRulesChanged(null, on), true); assert.equal(saleRulesChanged(off, on), true); assert.equal(saleRulesChanged(on, on), false); assert.equal(saleRulesChanged(on, off), false); assert.equal(saleRulesChanged(on, B([], [{ ...RULE, value: 'new' }])), true); });

const inv = (id, cid, o) => doc('invoices/' + id, { clientId: cid, number: id, currency: 'USD', items: [{ qty: 1, price: 250 }], status: 'sent', issued: '2026-11-01', due: '2026-12-01', ...o });
const run = (day, o = {}) => call('run', { day, ...o });
test('nobody is emailed until the main person turns it on', async () => { await inv('L1', 'one'); await inv('L2', 'two'); assert.equal((await run('2026-12-02')).n, 0);
  for (const m of [NOSALES, { ...MAIN, testing: true }, { ...MAIN, designer: true }]) assert.equal((await call('remind?client=one', { on: true }, m)).status, 403); assert.equal((await call('finance?month=2026-12')).remind, false);
  assert.equal((await call('remind', { on: true })).remind, true); assert.equal((await call('finance?month=2026-12')).remind, true); await call('goals', { goals: { sales: 5 } }); assert.equal((await call('finance?month=2026-12')).remind, true); }); // saving something else keeps it
test('reminders: the day after, weekly, four in all, and only overdue ones', async () => {
  await inv('P1', 'one', { status: 'paid', paidAt: '2026-12-01' }); await inv('D1', 'one', { status: 'draft' }); await inv('V1', 'one', { status: 'void' }); await inv('Z1', 'one', { items: [] }); await inv('N1', 'one', { due: '' });
  assert.equal((await run('2026-12-01')).n, 0); // due today isn't late
  assert.equal((await run('2026-12-02', { fail: true })).n, 0); const a = await run('2026-12-02'); assert.equal(a.n, 1); assert.equal(a.mail[0].to, 'main@one.test'); // a failed email is tried again
  assert.match(a.mail[0].subject, /L1/); assert.match(a.mail[0].lines[0], /250/); assert.equal(a.mail[0].link.url, 'https://app.test/calendar/documents.html#f=invoices');
  assert.equal((await run('2026-12-02')).n, 0); assert.equal((await run('2026-12-08')).n, 0); for (const d of ['2026-12-09', '2026-12-16', '2026-12-23']) assert.equal((await run(d)).n, 1, d); assert.equal((await run('2026-12-30')).n, 0); assert.equal((await run('2027-02-01')).n, 0); });
test('two late invoices go in one email, in the client’s language', async () => { await inv('L3', 'one', { due: '2027-02-01', currency: 'EUR' }); await inv('L4', 'one', { due: '2027-02-01' }); const es = await run('2027-02-02'); assert.equal(es.mail.length, 1); assert.equal(es.mail[0].subject, 'Tienes 2 facturas vencidas');
  await doc('contracts/one', { lang: 'en' }); const en = await run('2027-02-09'); assert.equal(en.mail[0].subject, 'You have 2 invoices past due'); assert.match(en.mail[0].lines.join(' '), /€250\.00, was due February 1, 2027/); });
test('off, no Business Hub, or erased means no email', async () => { await call('remind', { on: false }); assert.equal((await run('2027-02-16')).n, 0); await call('remind', { on: true }); await doc('clients/one', { hub: false, admin: 'main@one.test' }); assert.equal((await run('2027-02-16')).n, 0);
  await doc('clients/one', { hub: true, admin: 'main@one.test' }); await call('erase', {}); assert.equal((await run('2027-02-16')).n, 0); assert.equal((await call('finance?month=2026-12')).remind, false); });
