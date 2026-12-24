import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const load = () => { const w = {}; for (const f of ['prices', 'products']) new Function('window', 'document', readFileSync(new URL('../calendar/' + f + '.js', import.meta.url), 'utf8'))(w, {}); return w; };
const W = load(), { readPaste, dress, mentions } = W.cbPricesRead;
const L = [{ id: 'a', name: 'Cloro en Gel 1L', price: '$25', sku: 'CG-1' }, { id: 'b', name: 'Jabón de Miel', price: '1.200 CUP' }, { id: 'c', name: 'Jabón de Miel Grande', price: '' }, { id: 'd', name: 'Detergente Azul', price: '' }, { id: 'e', name: 'Detergente Rojo', price: '' }];
const got = (t) => { const r = readPaste(t, L); return [Object.fromEntries(r.got), r.missed]; };
test('reads a spreadsheet: names, codes, accents, extra columns', () => {
  assert.deepEqual(got('Producto\tPrecio\ncloro en gel 1l\t30\nJABON DE MIEL\tCuidado\t1.300 CUP\nJabón de Miel Grande\t500 ml\t$9.50'), [{ a: '$30', b: '1.300 CUP', c: '$9.50' }, ['Producto\tPrecio']]);
  assert.deepEqual(got('CG-1\t$31'), [{ a: '$31' }, []]);
});
test('reads plain lines, and says which it could not place', () => {
  assert.deepEqual(got('Cloro en Gel 1L $28\nJabón de Miel - 1500 CUP\nDetergente 40\nCloro en Gel 1L'), [{ a: '$28', b: '1500 CUP' }, ['Detergente 40', 'Cloro en Gel 1L']]);
  assert.deepEqual(got('Jabón de Miel, desde $4,50'), [{ b: 'desde $4,50' }, []]);
});
test('a bare number takes the currency it had', () => { assert.equal(dress('30', '$25'), '$30'); assert.equal(dress('30', 'from $25'), 'from $30'); assert.equal(dress('€30', '$25'), '€30'); assert.equal(dress('30', ''), '30'); });
test('a mention needs the product and its old price', () => { const c = { name: 'Jabón de Miel', was: '$5' }; assert.ok(mentions('Hoy: jabon de miel a $5', c)); assert.ok(!mentions('Hoy: jabón de miel', c)); assert.ok(!mentions('Algo a $5', c)); assert.ok(!mentions('jabón de miel', { ...c, was: '' })); });
test('a changed price remembers what the catalogs still say, and forgets it when put back', () => { const n = W.cbPriceNote, one = n({ price: '$1' }, { price: '$2' }); assert.equal(one.priceWas, '$1');
  const two = n(one, { ...one, price: '$3' }); assert.equal(two.priceWas, '$1'); assert.ok(!('priceWas' in n(two, { ...two, price: '$1' }))); assert.ok(!('priceWas' in n({ price: '$1' }, { price: '$1', name: 'x' }))); assert.ok(!('priceWas' in n(null, { price: '$1' }))); assert.equal(n({}, { price: '$1' }).priceWas, ''); });
