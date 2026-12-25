// The order page (worker/order.js): prices, colours, what shows, and orders landing on the board.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import { linkRoute, linkPreview, cleanLinks, linkStats, contrast } from '../worker/links.js';
import { parsePrice, look, addRow, cleanOrder, waNumber } from '../worker/order.js';

const O = 'https://studio.example', KEY = 'abcdefgh12345678';
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
function world(order = {}, extra = {}) {
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE docs (path TEXT PRIMARY KEY, col TEXT, client_id TEXT, data TEXT, updated INTEGER, deleted INTEGER DEFAULT 0); CREATE TABLE auth (k TEXT PRIMARY KEY, v TEXT, exp INTEGER, n INTEGER DEFAULT 0); CREATE TABLE lclicks (client_id TEXT, bid TEXT, day TEXT, n INTEGER, PRIMARY KEY(client_id, bid, day))');
  const prepare = (sql) => { let a = []; const s = { bind: (...x) => { a = x; return s; }, first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) }; return s; };
  const put = (p, d, c = 'tea') => db.prepare('INSERT OR REPLACE INTO docs VALUES (?,?,?,?,?,0)').run(p, p.split('/')[0], c, JSON.stringify(d), 5), get = (p) => { const r = db.prepare('SELECT data FROM docs WHERE path=? AND deleted=0').get(p); return r ? JSON.parse(r.data) : null; };
  const env = { DB: { prepare, batch: (l) => Promise.all(l.map((x) => x.run())) } }, H = { init: async () => {}, getDoc: async (e, p) => { const d = get(p); return d ? { data: d } : null; }, publicUrl: async (e, o, u) => o + u, notify() {} };
  put('clients/tea', { client: 'Té <Shop>', ...extra.client }); put('brand/tea', { name: 'Té <Shop>', colors: [{ hex: '#0B1A8C' }, { hex: '#F4EC1E' }, { hex: '#F8F4E8' }], fonts: [{ name: 'Rubik', use: 'Titulares (Black Italic)' }] });
  put('products/a', { clientId: 'tea', name: 'Té verde', category: 'Tés', price: '$2.50', status: 'active' }); put('products/b', { clientId: 'tea', name: 'Té "negro" </script>', category: 'Tés', price: '$3', status: 'active' }); put('products/c', { clientId: 'tea', name: 'Taza', category: 'Cosas', price: '', status: 'active' }); put('products/d', { clientId: 'tea', name: 'Secreto', status: 'draft' }); put('products/z', { clientId: 'other', name: 'Ajeno', status: 'active' }, 'other');
  put('links/tea', { ...cleanLinks({ handle: 'tea-shop', published: false, order: { on: true, whatsapp: '+53 5 123 4567', ...order } }, 'tea'), lang: 'es' }); if (extra.docs) for (const [p, d] of Object.entries(extra.docs)) put(p, d);
  const go = (path, o = {}) => { const u = new URL(O + path); return linkRoute(new Request(u, { method: o.method || 'GET', body: o.body, headers: { 'cf-connecting-ip': o.ip || '1.1.1.1', ...(o.origin ? { origin: o.origin } : {}) } }), env, u, null, H); };
  const send = (body, o = {}) => go('/l/tea-shop/order', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify({ key: KEY, items: [['a', 2], ['b', 1]], ...body }), ...o });
  return { db, env, H, put, get, go, send, wait: () => db.exec("UPDATE auth SET v='0'"), board: () => get('hboards/tea--orders') };
}
test('prices: clear ones add up, unclear ones never do', () => {
  for (const [t, n] of [['$5.50', 5.5], ['1.200 CUP', 1200], ['5,50 €', 5.5], ['1,200.50', 1200.5], ['350', 350], ['USD 12', 12], ['US$8', 8], ['1.234.567', 1234567]]) assert.equal(parsePrice(t)?.n, n, t);
  for (const t of ['', 'desde $5', '10-12', '$5 c/u', 'gratis', '2 x 5', '1.23.4', '12.3456', '-5', 'de 5']) assert.equal(parsePrice(t), null, t);
});
test('colours stay readable for every kit and background', () => {
  const kits = [['#05081F', '#0B1A8C', '#F4EC1E', '#F8F4E8'], ['#0D0D0C', '#585C41', '#492B17', '#B8762A', '#F5F0EA'], ['#181716', '#F4F0E8', '#A98245', '#461419'], ['#14110F', '#BA132F', '#F15B6B', '#F9C4D6', '#F3EBE3'], ['#F4F0EE', '#0B1D34', '#D4AF37', '#1A1A1A'], ['#888888'], ['#ff0000'], ['#fff'], []];
  for (const k of kits) for (const th of ['light', 'brand', 'dark']) { const T = look({ colors: k.map((hex) => ({ hex })) }, th); for (const [a, b, n] of [['ink', 'bg', 4.5], ['actInk', 'act', 4.5], ['navInk', 'nav', 4.5], ['popInk', 'pop', 4.5], ['title', 'bg', 4.5], ['soft', 'bg', 4.5], ['soft', 'sheet', 4.5], ['ink', 'sheet', 4.5], ['act', 'bg', 3]]) assert.ok(contrast(T[a], T[b]) >= n, `${k} ${th}: ${a} on ${b} is ${contrast(T[a], T[b]).toFixed(2)}`); }
});
test('the page: only this client’s active products, safely written', async () => {
  const w = world(), r = await w.go('/l/tea-shop/pedido'), h = await r.text(); assert.equal(r.status, 200); assert.match(h, /Haz tu pedido/); assert.match(h, /Té verde/); assert.doesNotMatch(h, /Secreto|Ajeno/);
  assert.equal((h.match(/<\/script>/g) || []).length, 2, 'a product name can’t break out of the page'); assert.match(h, /Té &lt;Shop&gt;/); assert.match(h, /wa":"5351234567"/);
  assert.equal((await w.go('/l/tea-shop')).status, 404, 'the link page keeps its own switch');
  assert.equal((await world({ on: false }).go('/l/tea-shop/order')).status, 404);
  const p = await (await linkPreview(w.env, O, 'tea', { ...w.get('links/tea'), view: 'order' }, 'es', w.H)).text(); assert.match(p, /noindex/); assert.doesNotMatch(p, /5351234567/, 'the preview can’t send');
});
test('show only, hidden products, no prices, section order', async () => {
  const s = await (await world({ take: false }).go('/l/tea-shop/order')).text(); assert.match(s, /Nuestros productos/); assert.doesNotMatch(s, /id="send"/);
  const n = await (await world({ whatsapp: '' }).go('/l/tea-shop/order')).text(); assert.doesNotMatch(n, /id="send"/, 'no number, no orders');
  const nw = world({ whatsapp: '' }), pv = await (await linkPreview(nw.env, O, 'tea', { ...nw.get('links/tea'), view: 'order' }, 'es', nw.H)).text(); assert.match(pv, /id="send"/, 'the preview shows the buttons before there is a number'); assert.match(pv, /"take":true/);
  assert.match(await (await world({ whatsapp: '' }, { docs: { 'company/tea': { whatsapp: '+34 600 000 000' } } }).go('/l/tea-shop/order')).text(), /wa":"34600000000"/);
  const h = await (await world({ hide: ['a'], cats: ['Tés', 'Cosas'] }).go('/l/tea-shop/order')).text(); assert.doesNotMatch(h, /Té verde/); assert.ok(h.indexOf('>Tés<') < h.indexOf('>Cosas<'));
  for (const x of [world({ prices: false }), world({}, { client: { cuba: true } }), world({}, { docs: { 'restrict/tea': { items: ['noPrices'] } } })]) assert.doesNotMatch(await (await x.go('/l/tea-shop/order')).text(), /2\.50/);
});
test('an order makes the board, a second adds to it, a repeat changes its own row', async () => {
  const w = world(); assert.equal((await w.send({ name: 'Ana', note: 'Tarde' })).status, 204); let b = w.board(); assert.equal(b.rows.length, 1);
  assert.deepEqual([b.rows[0].name, b.rows[0].cells.amount, b.rows[0].cells.status, b.rows[0].cells.customer], ['Pedido ABCDE · Ana', 8, 'new', 'Ana']); assert.match(b.rows[0].cells.items, /^2 × Té verde, 1 × Té "negro" .* · Nota: Tarde$/);
  b.rows[0].cells.status = 'making'; w.put('hboards/tea--orders', b); w.wait(); assert.equal((await w.send({ items: [['a', 3], ['c', 1]] })).status, 204); b = w.board(); assert.equal(b.rows.length, 1); assert.equal(b.rows[0].cells.status, 'making'); assert.equal(b.rows[0].cells.amount, '', 'no total when something has no price');
  w.wait(); await w.send({ key: 'zzzzzzzz12345678' }); assert.equal(w.board().rows.length, 2); assert.equal((await linkStats(w.env, 'tea')).rows.find((r) => r.bid === 'o-send').n, 3);
});
test('orders at the same moment all arrive', async () => { const w = world(); const r = await Promise.all([...'abcd'].map((x, i) => w.send({ key: x.repeat(16) }, { ip: '2.2.2.' + i }))); assert.deepEqual(r.map((x) => x.status), [204, 204, 204, 204]); assert.equal(w.board().rows.length, 4); });
test('bad orders are refused', async () => {
  const w = world(); for (const [b, s] of [['nope', 400], [{ key: 'x' }, 400], [{ items: [] }, 400], [{ items: [['d', 1], ['z', 1], ['a', 0], ['a', -2]] }, 400], ['x'.repeat(20001), 413]]) assert.equal((await w.send(b)).status, s);
  assert.equal((await w.send({}, { origin: 'https://evil.example' })).status, 403); assert.equal((await world({ on: false }).send({})).status, 404); assert.equal((await world({ take: false }).send({})).status, 404); assert.equal(w.board(), null);
  assert.equal((await w.send({})).status, 204); assert.equal((await w.send({})).status, 429, 'not twice in a second');
});
test('a board the client changed still takes orders', () => {
  const b = addRow({ columns: [{ id: 'cx', name: 'Etapa', type: 'status', labels: [{ id: 'q', name: 'Pendiente' }] }], groups: [{ id: 'g9', name: 'Mío' }], rows: [] }, { key: KEY, ref: 'ABCDE', items: [{ name: 'Té', q: 1 }], total: 5, name: '', note: '' }, 'es');
  assert.deepEqual(b.rows[0], { id: 'o-' + KEY, group: 'g9', name: 'Pedido ABCDE', cells: { items: '1 × Té', cx: 'q' } }); assert.ok(addRow({}, { key: KEY, ref: 'A', items: [], total: null, name: '', note: '' }, 'en').rows.length);
});
test('settings are cleaned', () => { const o = cleanOrder({ on: 'yes', whatsapp: '<b>+1 (305) 555-0100', theme: 'x', hide: ['a', 'a', '../b'], lang: 'fr' }); assert.deepEqual([o.on, o.whatsapp, o.theme, o.hide, o.lang, o.take], [false, '+1 (305) 555-0100', 'light', ['a', 'b'], 'es', true]); assert.equal(waNumber('123'), ''); assert.equal(waNumber('0053 5 123 4567'), '5351234567'); });
test('a link page can hand over to a web builder page or the studio’s own /links, nothing else', () => {
  for (const u of ['/work/spring', '/links?l=1']) assert.equal(cleanLinks({ handle: 'tea-shop', custom: u }, 'tea').custom, u);
  for (const u of ['//evil.example', '/links?l=1&x=//evil', 'https://evil.example', '/linksx', '/calendar/']) assert.equal(cleanLinks({ handle: 'tea-shop', custom: u }, 'tea').custom, '');
});
