import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const box = {}; vm.runInNewContext(fs.readFileSync(new URL('../js/cb-feel.js', import.meta.url), 'utf8'), box); const F = box.cbFeel;
test('US phone numbers format as they are typed', () => {
  assert.equal(F.phone('6045550'), '(604) 555-0'); assert.equal(F.phone('305'), '305'); assert.equal(F.phone('305.555.0148'), '(305) 555-0148'); assert.equal(F.phone('13055550148'), '1 (305) 555-0148'); assert.equal(F.phone('+1 305 555 0148'), '+1 (305) 555-0148'); });
test('international numbers and extensions are left as typed', () => { for (const v of ['+53 5 123 4567', '+34 612 345 678', '305 555 0148 ext 4', '5351234567890', '']) { assert.equal(F.phone(v), v); assert.equal(F.phoneDone(v), v); } });
test('one digit too many for the US drops the brackets', () => { assert.equal(F.phone('(604) 555-01489'), '60455501489'); assert.equal(F.phone('(305) 555-0148 x4'), '(305) 555-0148 x4'); });
test('a short number is given back without brackets', () => { assert.equal(F.phoneDone('(512) 345-67'), '51234567'); assert.equal(F.phoneDone('(305) 555-0148'), '(305) 555-0148'); });
test('formatting twice changes nothing', () => { for (const v of ['6045550', '13055550148', '+13055550148']) assert.equal(F.phone(F.phone(v)), F.phone(v)); });
test('emails: the reason is plain, good ones pass', () => {
  assert.equal(F.email('ana@studio.com'), null); assert.equal(F.email(' ana.b+x@mail.co.uk '), null); assert.equal(F.email(''), null); assert.equal(F.email('ana').k, 'at'); assert.equal(F.email('ana@studio').k, 'dot'); assert.equal(F.email('a@@b.com').k, 'ats'); assert.equal(F.email('a@b.').k, 'end'); assert.equal(F.email('ana@gmail.con').fix, 'ana@gmail.com'); });
test('time left reads naturally', () => { assert.equal(F.left(1), '1 second left'); assert.equal(F.left(43), 'About 45 seconds left'); assert.equal(F.left(180), 'About 3 minutes left'); assert.equal(F.left(1, true), 'Queda 1 segundo'); });
test('recent searches: newest first, no repeats or half-typed copies, five at most', () => {
  let l = []; for (const q of ['a', 'chr', 'christmas', 'Christmas', 'paper', 'icons', 'logo', 'foil', 'tape']) l = F.remember(l, q); assert.deepEqual([...l], ['tape', 'foil', 'logo', 'icons', 'paper']); assert.deepEqual([...F.remember(['paper'], 'PAPER')], ['PAPER']); });
