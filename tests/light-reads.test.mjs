// Pages ask the server only for the kinds of documents they use: the whole database is too heavy and gets refused.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import vm from 'node:vm';
const root = new URL('../', import.meta.url), files = ['desk', 'calendar', 'js'].flatMap((d) => readdirSync(new URL(d + '/', root)).filter((f) => /\.(html|js)$/.test(f)).map((f) => d + '/' + f));
test('no page downloads every document', () => { const bad = files.filter((f) => /docs\?since=0["'`]/.test(readFileSync(new URL(f, root), 'utf8'))); assert.deepEqual(bad, ['desk/templates.html']); }); // only its restore of an old export, which compares everything
test('a refused read is asked again, a save never is', async () => { let n = 0; const window = { fetch: async () => ({ status: n++ < 1 ? 503 : 200 }) };
  vm.runInNewContext(readFileSync(new URL('js/cb-retry.js', root), 'utf8'), { window, setTimeout, Promise });
  assert.equal((await window.fetch('/calendar/api/docs?since=0&col=tmpl')).status, 200); assert.equal(n, 2);
  n = 0; assert.equal((await window.fetch('/calendar/api/docs/msgs/x', { method: 'PUT' })).status, 503); assert.equal(n, 1); });
