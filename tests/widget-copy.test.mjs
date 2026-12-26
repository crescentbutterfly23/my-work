import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { widgetCopy, seal, unseal } from '../worker/widget-copy.js';
const zip = readFileSync(new URL('../widgets/Studio-Desk.scripting', import.meta.url)), T = 'test_token-1234567890abcdef', O = 'https://x.test';
const mk = () => { const n = {}; return { env: { MEDIA_SECRET: 's', ASSETS: { fetch: async () => new Response(zip) } }, take: async (_e, k, max) => (n[k] = (n[k] || 0) + 1) <= max }; };
const ask = (s, path, o = {}) => widgetCopy(new Request(O + path, o), s.env, new URL(O + path), s.take);
const post = (s, token, origin = O) => ask(s, '/f/widget', { method: 'POST', headers: { origin }, body: JSON.stringify({ token }) });
test('the copy opens as a zip with the token in both files, and the shared file stays blank', async () => { const s = mk(), { url } = await (await post(s, T)).json(); assert.ok(!url.includes(T));
  const r = await ask(s, new URL(url).pathname), d = mkdtempSync(join(tmpdir(), 'wc-')), f = join(d, 'a.zip'); assert.equal(r.headers.get('cache-control'), 'no-store'); writeFileSync(f, Buffer.from(await r.arrayBuffer())); execFileSync('unzip', ['-tq', f]);
  for (const x of ['index.tsx', 'widget.tsx']) { const got = execFileSync('unzip', ['-p', f, x]).toString(), was = readFileSync(new URL('../widgets/scripting/' + x, import.meta.url), 'utf8'); assert.equal(got, was.replace('const TOKEN = ""', `const TOKEN = "${T}"`)); assert.ok(was.includes('const TOKEN = ""')); }
  assert.equal(JSON.parse(execFileSync('unzip', ['-p', f, 'script.json']).toString()).name, 'Studio Desk'); assert.ok(!zip.includes(T)); });
test('the link ends: after two downloads, after two minutes, and when changed', async () => { const s = mk(), p = new URL((await (await post(s, T)).json()).url).pathname; assert.equal((await ask(s, p, { method: 'HEAD' })).status, 200);
  assert.deepEqual([(await ask(s, p)).status, (await ask(s, p)).status, (await ask(s, p)).status], [200, 200, 410]);
  const c = await seal(s.env, T, 1000); assert.equal(await unseal(s.env, c, 1000 + 119000), T); assert.equal(await unseal(s.env, c, 1000 + 120000), null); assert.equal(await unseal({ MEDIA_SECRET: 'other' }, c, 1000), null); assert.equal(await unseal(s.env, 'A' + c.slice(1) + 'A', 1000), null); });
test('only the studio page can ask, with a real-looking token', async () => { const s = mk(); assert.equal((await post(s, T, 'https://evil.test')).status, 403); assert.equal((await post(s, 'x"; bad')).status, 400); assert.equal((await ask(s, '/f/widget')).status, 405); assert.equal((await ask(s, '/f/widget/nope')).status, 404); });
