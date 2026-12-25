// Portfolio companies are brands to design with, never clients (js/cb-portfolio.js).
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs';
import '../js/cb-portfolio.js';
const P = globalThis.cbPortfolio, docs = [{ path: 'settings/portfolio', data: { list: [{ id: 'pf-ghosts', name: 'House <Ghosts>', project: 'house-ghosts' }, { id: 'pf-ghosts', name: 'Twice' }, { id: 'c-real', name: 'Not a portfolio id' }, { id: 'pf-noname' }] } }];
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('only well-formed portfolio entries are read, once each', () => { assert.deepEqual(P.list(docs).map((x) => x.id), ['pf-ghosts']); assert.deepEqual(P.list([]), []); });
test('clients come first and are left as they were', () => { const c = { 'c-z': { client: 'Zed' }, 'c-a': { client: 'Ana' } }; P.add(c, docs);
  assert.deepEqual(P.ids(c), ['c-a', 'c-z', 'pf-ghosts']); assert.deepEqual(c['c-a'], { client: 'Ana' }); assert.equal(c['pf-ghosts'].portfolio, true);
  const h = P.options(c, 'pf-ghosts'); assert.match(h, /<optgroup label="Portfolio"><option value="pf-ghosts" selected>House &lt;Ghosts&gt;/); assert.ok(h.indexOf('c-z') < h.indexOf('optgroup')); });
test('without portfolio brands a picker is the plain client list', () => assert.equal(P.options({ a: { client: 'A' } }, 'a'), '<option value="a" selected>A</option>'));
test('pages about clients never load the portfolio', () => { for (const f of ['desk/clients.html', 'desk/index.html', 'desk/invoices.html', 'desk/messages.html', 'desk/tasks.html', 'desk/forms.html', 'desk/brands.html', 'calendar/index.html', 'calendar/home.html', 'calendar/messages.html', 'calendar/make.html', 'calendar/post-it.html']) if (existsSync(new URL('../' + f, import.meta.url))) assert.ok(!/cb-?portfolio/i.test(read(f)), f); });
test('every project with a brand system has its pictures', () => { const s = JSON.parse(read('data/systems.json')), miss = []; for (const [id, p] of Object.entries(s)) { const all = [...(p.logos || []), ...(p.patterns || []), ...(p.mockups || []), ...((p.photo || {}).styles || [])].map((x) => x.src).concat((p.mood || {}).images || [], (p.before || []).map((u) => u.src || u)); for (const u of all) if (u && !/^https?:/.test(u) && !existsSync(new URL('../' + u, import.meta.url))) miss.push(u);
    assert.ok(Math.abs(p.colors.reduce((n, c) => n + c.pct, 0) - 100) < 1, id + ' colors add up to 100'); } assert.deepEqual(miss, []); });
test('a portfolio brand only goes to the Workshop once the server lists it', async () => { const was = globalThis.fetch; globalThis.fetch = async () => ({ ok: true, json: async () => ({ brands: [{ id: 'pf-known' }] }) });
  try { assert.equal(await P.inWorkshop('pf-known'), true); assert.equal(await P.inWorkshop('pf-new'), false); assert.equal(await P.inWorkshop('c-any'), true); } finally { globalThis.fetch = was; } });
