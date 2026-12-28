/* The print shop: things the studio prints often, at a set price, so a client can order without waiting for a quote.
   The studio keeps the list in settings/printshop (desk/printshop.html). A client's order becomes a ticket with the price on it and its job status at Received.
   Prices always come from the studio's list, never from the browser. Nothing is paid here.
   Two switches: `open` is for clients who are signed in (on unless the studio turns it off); `public` puts the list on the public site, and starts hidden.
   NOT CONNECTED YET: the site has to call printShop() for /calendar/api/print-shop with the signed-in person, and publicShop() for /print-shop. */
import { readBody } from './forms.js';

const line = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const ref = (v) => (/^[a-z0-9]{1,24}$/.test(String(v)) ? String(v) : '');
const money = (v) => { const n = v === '' || v == null ? NaN : +v; return n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : null; };
/* What the client gets: only products that are on, and only choices with a price. */
export function shopFront(s) {
  s = s && typeof s === 'object' ? s : {}; const seen = new Set();
  return { open: s.open !== false, public: s.public === true, currency: /^[A-Z]{3}$/.test(s.currency) ? s.currency : 'USD', items: (Array.isArray(s.items) ? s.items : []).slice(0, 200).map((i) => i && typeof i === 'object' && i.on !== false && ref(i.id) && !seen.has(i.id) && line(i.name, 80) ? (seen.add(i.id), {
    id: i.id, name: line(i.name, 80), about: line(i.about, 240), art: ref(i.art), photo: /^(https:\/\/|\/)[^\s"'<>]+$/.test(i.photo || '') && !/^\/\//.test(i.photo) ? i.photo : '',
    opts: (Array.isArray(i.opts) ? i.opts : []).slice(0, 40).map((o) => o && { id: ref(o.id), label: line(o.label, 80), pieces: Math.min(1e6, Math.max(1, Math.floor(+o.pieces) || 1)), price: money(o.price) }).filter((o) => o && o.id && o.price) }) : null).filter((i) => i && i.opts.length) }; }
/* [[item, choice, how many], …] -> the lines of the order. null when something isn't sold any more, so nobody orders at an old price without knowing. */
export function shopLines(front, picks) {
  if (!Array.isArray(picks) || !picks.length || picks.length > 40) return null; const L = [];
  for (const p of picks) { const i = Array.isArray(p) && front.items.find((x) => x.id === p[0]), o = i && i.opts.find((x) => x.id === p[1]), n = Array.isArray(p) ? p[2] : 0; if (!o || !Number.isInteger(n) || n < 1 || n > 99) return null; L.push({ desc: i.name + (o.label ? ', ' + o.label : ''), qty: n, price: o.price }); }
  return L; }
const total = (L) => Math.round(L.reduce((n, i) => n + i.qty * i.price, 0) * 100) / 100;

/* me = { designer, clientId, email, name } from the sign-in, never from the request. */
export async function printShop(req, env, me, H) {
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (!me || (!me.designer && !me.clientId)) return out({ error: 'Sign in first' }, 401);
  const row = await H.getDoc(env, 'settings/printshop'), front = shopFront(row && row.data);
  if (req.method === 'GET') return out(front.open || me.designer ? front : { open: false, items: [] });
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  if (me.designer) return out({ error: 'Only a client can order' }, 403); if (!front.open) return out({ error: 'The print shop is closed right now.' }, 403);
  const raw = await readBody(req, 20000); if (!raw) return out({ error: 'That’s too long to send.' }, 413);
  let b; try { b = JSON.parse(new TextDecoder().decode(raw)); } catch (e) {} if (!b || typeof b !== 'object' || !/^[a-z0-9]{16}$/.test(b.key)) return out({ error: 'Bad order' }, 400);
  const L = shopLines(front, b.items); if (!L) return out({ error: 'Something in your cart changed. Check it and try again.', changed: true }, 409);
  const sum = total(L); if (b.total !== sum) return out({ error: 'A price changed. Check your cart and try again.', changed: true }, 409);
  const cid = me.clientId, tp = 'order-' + b.key, path = 'mtopics/' + cid + '-' + tp, es = b.lang === 'es', at = new Date().toISOString(), now = Date.now();
  const q = { id: 'Q' + b.key.slice(0, 7).toUpperCase(), at, items: L, currency: front.currency, shop: true }, cash = new Intl.NumberFormat(es ? 'es' : 'en-US', { style: 'currency', currency: front.currency }).format(sum), note = String(b.note || '').trim().slice(0, 1000);
  const words = (es ? `Acepto la cotización ${q.id} por ${cash}.` : `I accept quote ${q.id} for ${cash}.`) + '\n\n' + L.map((i) => `${i.qty} × ${i.desc}`).join('\n') + (note ? '\n\n' + note : '');
  const t = { clientId: cid, name: line((es ? 'Pedido: ' : 'Order: ') + L.map((i) => i.desc).join(' + '), 60), by: 'client', at, kind: 'request', members: [], status: 'open', quote: q, job: { step: 'received', at: { received: at } } };
  const m = { clientId: cid, from: 'client', text: words, files: [], at, channel: 'web', topic: tp, by: me.email || undefined, byName: me.name || undefined };
  /* The number is worked out inside the same statement, so two orders at once can't share it. A repeat of the same order adds nothing. */
  const r = await env.DB.prepare("INSERT INTO docs (path, col, client_id, data, updated, deleted) SELECT ?1, 'mtopics', ?2, json_set(?3, '$.no', COALESCE((SELECT MAX(CAST(json_extract(data, '$.no') AS INTEGER)) FROM docs WHERE col='mtopics'), 0) + 1), ?4, 0 WHERE true ON CONFLICT(path) DO NOTHING").bind(path, cid, JSON.stringify(t), now).run();
  await env.DB.prepare("INSERT INTO docs (path, col, client_id, data, updated, deleted) VALUES (?1, 'msgs', ?2, ?3, ?4, 0) ON CONFLICT(path) DO NOTHING").bind('msgs/m' + b.key, cid, JSON.stringify(m), now).run();
  if (r.meta && r.meta.changes && H.notify) await H.notify(env, { clientId: cid, topic: tp, text: words });
  const made = await H.getDoc(env, path); return out({ ok: true, topic: tp, no: made && made.data.no });
}

/* The public page. Until the studio presses Publish there is nothing here at all, not even a sign that a shop exists. Ordering is behind the sign-in. */
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export async function publicShop(req, env, H) {
  const row = await H.getDoc(env, 'settings/printshop'), f = shopFront(row && row.data); if (!f.public || !f.items.length || !['GET', 'HEAD'].includes(req.method)) return null; // null: the site answers with its usual "not found"
  const es = /^\s*es\b/i.test(req.headers.get('accept-language') || ''), cash = (n, d = 2) => new Intl.NumberFormat(es ? 'es' : 'en-US', { style: 'currency', currency: f.currency, maximumFractionDigits: d }).format(n);
  const html = `<!doctype html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${es ? 'Tienda de impresión' : 'Print shop'}</title><link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@400;600;700&display=swap" rel="stylesheet"><style>body{margin:0;background:#f3eae0;color:#1a1614;font:16px/1.5 Inter,system-ui,sans-serif}main{max-width:1080px;margin:0 auto;padding:48px 20px 72px}h1{font:400 clamp(34px,7vw,60px)/1 "Archivo Black",sans-serif;margin:0 0 12px}.l{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:20px;margin:32px 0}section{background:#fff;border:3px solid #1a1614;padding:18px}h2{margin:0 0 6px;font-size:20px;overflow-wrap:anywhere}img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;margin-bottom:12px}ul{list-style:none;margin:10px 0 0;padding:0}li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid #e2dacf}a{display:inline-block;background:#ba132f;color:#fff;font-weight:700;text-decoration:none;padding:14px 22px}a:focus-visible{outline:3px solid #1a1614;outline-offset:3px}</style></head><body><main><h1>${es ? 'Tienda de impresión' : 'Print shop'}</h1><p>${es ? 'Lo que más imprimimos, con precio fijo.' : 'What we print most, at a set price.'}</p><div class="l">${f.items.map((i) => `<section>${i.photo ? `<img src="${esc(i.photo)}" alt="">` : ''}<h2>${esc(i.name)}</h2>${i.about ? `<p>${esc(i.about)}</p>` : ''}<ul>${i.opts.map((o) => `<li><span>${esc(o.label || i.name)}</span><b>${esc(cash(o.price))}</b></li>`).join('')}</ul></section>`).join('')}</div><a href="/calendar/print-shop.html">${es ? 'Entrar para pedir' : 'Sign in to order'}</a></main></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
