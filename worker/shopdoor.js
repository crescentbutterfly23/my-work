/* Connects the print shop to the site: /calendar/api/print-shop for signed-in people and /print-shop for everybody once it's published.
   Who somebody is comes from the site's own sign-in (its /me answer), never from what the request says about itself. Every other address passes straight through. */
import { printShop, publicShop } from './printshop.js';

const API = '/calendar/api/print-shop', no = (o, s) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const getDoc = async (env, path) => { const r = await env.DB.prepare('SELECT data FROM docs WHERE path=?1 AND deleted=0').bind(path).first(); return r ? { data: JSON.parse(r.data) } : null; };
/* The same person asking the site something else: their sign-in goes along, the rest of the request doesn't. */
const as = (req, path, o = {}) => { const h = new Headers(req.headers); for (const k of ['content-length', 'content-type', 'content-encoding', 'transfer-encoding', 'range', 'if-none-match', 'if-modified-since']) h.delete(k); h.set('accept', 'application/json'); if (o.body) h.set('content-type', 'application/json'); return new Request(new URL(path, req.url), { headers: h, redirect: 'manual', ...o }); };

/* null: not a shop address, so the site answers as always. */
export async function shopDoor(req, env, ctx, app) {
  const url = new URL(req.url), path = url.pathname.replace(/(.)\/$/, '$1');
  if (path === '/print-shop') return publicShop(req, env, { getDoc });
  if (path !== API) return null;
  if (req.method === 'POST' && req.headers.get('origin') !== url.origin) return no({ error: 'Not allowed' }, 403); // another site can't order in a client's name
  const r = await app.fetch(as(req, '/calendar/api/me'), env, ctx); if (!r.ok) return r.status < 400 ? no({ error: 'Sign in first' }, 401) : r;
  const m = await r.json().catch(() => null), text = (v) => (typeof v === 'string' ? v : '');
  const me = m && { designer: m.designer === true, clientId: /^[\w-]{1,80}$/.test(text(m.clientId)) ? m.clientId : '', email: text(m.email), name: text(m.name) };
  /* The order's message goes in the way any message from the client does, so the studio is told as usual. */
  const send = async (id, msg) => { const x = await app.fetch(as(req, '/calendar/api/docs/msgs/' + id, { method: 'PUT', body: JSON.stringify(msg) }), env, ctx); if (!x.ok) console.warn('print shop: message route answered', x.status); };
  return printShop(req, env, me, { getDoc, send });
}
