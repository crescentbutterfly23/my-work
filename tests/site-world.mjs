// The whole site running on this computer: the real Worker code, a throwaway database, made-up people and a pretend mail server.
// Nothing here talks to the live site or sends a real email. Used by security.test.mjs.
import { registerHooks } from 'node:module'; import { DatabaseSync } from 'node:sqlite'; import fs from 'node:fs/promises'; import path from 'node:path';

export const O = 'https://studio.example', ROOT = path.resolve(import.meta.dirname, '..');
globalThis.caches ||= { default: { match: async () => null, put: async () => {} } };
globalThis.__mails = [];
// Cloudflare's page editor, just enough for what the site does with it: add something at the start or end of <head>
globalThis.HTMLRewriter ||= class { constructor() { this.h = []; } on(sel, o) { this.h.push([sel, o]); return this; } transform(r) { const h = this.h; return new Response(new ReadableStream({ async start(c) { let t = await r.text(); for (const [sel, o] of h) if (sel === 'head') o.element({ prepend: (x) => { t = t.replace(/<head[^>]*>/i, (m) => m + x); }, append: (x) => { t = t.replace(/<\/head>/i, (m) => x + m); } }); c.enqueue(new TextEncoder().encode(t)); c.close(); } }), { status: r.status, headers: r.headers }); } };
// the two things only Cloudflare has: a mail connection (here it only writes down what would be sent) and its browser
const MAIL = `export function connect() { let out, wait = [], data = false, text = ''; const dec = new TextDecoder(), enc = new TextEncoder(), q = [], say = (s) => { const v = enc.encode(s + '\\r\\n'); wait.length ? wait.shift()({ value: v, done: false }) : q.push(v); }; say('220 hi');
  const mail = { to: '', raw: '' }; return { close: async () => {}, readable: { getReader: () => ({ read: () => q.length ? Promise.resolve({ value: q.shift(), done: false }) : new Promise((r) => wait.push(r)) }) },
    writable: { getWriter: () => ({ write: async (u) => { const s = dec.decode(u); if (data) { mail.raw += s; if (s.endsWith('\\r\\n.\\r\\n')) { data = false; mail.text = [...mail.raw.matchAll(/base64\\r\\n\\r\\n([\\w+/=\\r\\n]+)/g)].map((m) => Buffer.from(m[1], 'base64').toString()).join('\\n'); globalThis.__mails.push(mail); say('250 ok'); } return; }
      if (s.startsWith('AUTH')) return say('235 ok'); if (s.startsWith('RCPT')) mail.to = s.match(/<([^>]*)>/)[1]; if (s.startsWith('DATA')) { data = true; return say('354 go'); } if (!s.startsWith('QUIT')) say('250 ok'); } }) } }; }`;
const FAKE = { 'cloudflare:sockets': MAIL, '@cloudflare/puppeteer': 'export default {}' };
registerHooks({ resolve: (s, c, next) => FAKE[s] ? { url: 'data:text/javascript,' + encodeURIComponent(FAKE[s]), shortCircuit: true } : next(s, c) });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
async function asset(req) { const p = decodeURIComponent(new URL(req.url).pathname); for (const f of [p, p + '.html', p + 'index.html', p + '/index.html']) { const full = path.join(ROOT, f); if (!full.startsWith(ROOT)) break; try { if ((await fs.stat(full)).isFile()) return new Response(await fs.readFile(full), { headers: { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream' } }); } catch (e) {} } return new Response('Not found', { status: 404 }); }

let copy = 0;
/* a fresh site each time (its own copy of the code, so nothing is remembered from the one before) */
export async function site(origin = O) {
  const load = async () => (await import(`../worker/index.js?copy=${++copy}`)).default, db = new DatabaseSync(':memory:');
  const tick = () => new Promise((r) => setImmediate(r)); // the real database is a network call away, so requests at the same moment overlap
  const prepare = (sql) => { let a = []; const q = () => (/\?\d/.test(sql) ? [Object.fromEntries(a.map((v, i) => [String(i + 1), v]))] : a), now = () => { const p = db.prepare(sql); return /^\s*SELECT|RETURNING/i.test(sql) ? { results: p.all(...q()), meta: { changes: 1 } } : { results: [], meta: { changes: Number(p.run(...q()).changes) } }; };
    const s = { bind: (...x) => { a = x; return s; }, now, first: async () => { await tick(); return db.prepare(sql).get(...q()) ?? null; }, all: async () => { await tick(); return now(); }, run: async () => { await tick(); return now(); } }; return s; };
  const env = { DB: { prepare, batch: async (l) => { await tick(); return l.map((x) => x.now()); } }, ASSETS: { fetch: asset }, DESIGNERS: 'owner@studio.test', GMAIL_USER: 'mailer@studio.test', GMAIL_APP_PASSWORD: 'pretend', MEDIA_SECRET: 'only-for-tests', PUBLIC_ORIGIN: origin };
  const ctx = { waitUntil: (p) => { Promise.resolve(p).catch(() => {}); } }, app = await load();
  const { missing } = await import('../worker/missing.js'), { shopDoor } = await import('../worker/shopdoor.js'), door = await import('../worker/site.js');
  const wrap = door.safe || ((req, res) => res);
  const fetchIt = async (req) => wrap(req, await missing(req, (await shopDoor(req, env, ctx, app)) || (await app.fetch(req, env, ctx)), env));
  const ask = (p, o = {}) => fetchIt(new Request(new URL(p, origin), { redirect: 'manual', method: o.method || (o.body !== undefined ? 'POST' : 'GET'), body: o.body === undefined ? undefined : typeof o.body === 'string' ? o.body : JSON.stringify(o.body), headers: { 'cf-connecting-ip': o.ip || '1.1.1.1', ...(o.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.cookie ? { cookie: o.cookie } : {}), ...o.headers } }));
  await ask('/signin'); // makes the tables
  const put = (p, d, c = d.clientId || null) => db.prepare('INSERT OR REPLACE INTO docs (path, col, client_id, data, updated, deleted) VALUES (?,?,?,?,?,0)').run(p, p.split('/')[0], c, JSON.stringify(d), Date.now());
  const get = (p) => { const r = db.prepare('SELECT data FROM docs WHERE path=? AND deleted=0').get(p); return r ? JSON.parse(r.data) : null; }, all = (col) => db.prepare('SELECT data FROM docs WHERE col=? AND deleted=0').all(col).map((r) => JSON.parse(r.data));
  put('clients/c-studio', { client: 'Crescent Butterfly', logins: [] }, 'c-studio'); put('clients/c-tea', { client: 'Tea House', logins: ['ana@tea.test', 'leo@tea.test'], people: { 'leo@tea.test': { name: 'Leo', areas: ['posts'] } } }, 'c-tea'); put('clients/c-tea-two', { client: 'Other Shop', logins: ['rival@other.test'] }, 'c-tea-two');
  put('settings/team', { members: [{ email: 'dee@studio.test', name: 'Dee' }, { email: 'sam@studio.test', name: 'Sam', scoped: true, clients: ['c-tea'] }] });
  const codeFor = (email) => { const m = globalThis.__mails.filter((x) => x.to === email).pop(); return m ? (m.text.match(/\b\d{6}\b/) || [])[0] : null; };
  const signIn = async (email) => { const s = await ask('/auth/send', { body: { email }, ip: 'home-' + email }); if (!s.ok) throw new Error('no code for ' + email + ': ' + s.status); const r = await ask('/auth/verify', { body: { email, code: codeFor(email) }, ip: 'home-' + email }); return (r.headers.get('set-cookie') || '').split(';')[0]; };
  const docs = async (cookie, q = '') => (await (await ask('/calendar/api/docs?since=0' + q, { cookie })).json()).docs;
  const save = (cookie, p, body, o = {}) => ask('/calendar/api/docs/' + p, { method: 'PUT', cookie, body, ...o });
  return { ask, db, env, put, get, all, codeFor, signIn, docs, save, origin, fetch: fetchIt, mails: globalThis.__mails, again: async () => { const a = await load(); return (p, o) => a.fetch(new Request(new URL(p, origin), { method: 'POST', body: JSON.stringify(o.body), headers: { 'cf-connecting-ip': o.ip || '1.1.1.1' } }), env, ctx); } };
}
