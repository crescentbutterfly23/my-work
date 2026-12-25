/* Link page (link in bio): one public page per client at /l/<handle>, styled from their brand kit.
   links/<clientId> = { handle, published, name, bio, photo, layout, theme, buttons[], contact{}, socials{}, feature{} }.
   Clicks are counted here (lclicks table, one row per client, link and day): no third-party trackers, no cookies. */
import { cleanOrder, orderPage, orderSend } from './order.js';
import { couponCheck } from './rewards.js';

const HANDLE = /^[a-z0-9][a-z0-9-]{1,29}$/;
const LAYOUTS = ['stack', 'cards', 'grid'], THEMES = ['brand', 'light', 'dark'];
const SOCIAL = { instagram: 'https://instagram.com/', facebook: 'https://facebook.com/', tiktok: 'https://tiktok.com/@' };
const PAY = /(^|\.)(paypal\.(com|me)|stripe\.com|buy\.stripe\.com|venmo\.com|cash\.app|zellepay\.com|square\.link|squareup\.com)$/i; // US payment services: not usable from Cuba
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const okUrl = (u) => { u = s(u, 500); if (/^(mailto:|tel:)/i.test(u)) return u; try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch (e) { return ''; } };
const media = (u) => /^\/calendar\/m\/[\w.-]+$/.test(String(u || '')) ? String(u) : '';

export const linkHandleOk = (h) => HANDLE.test(String(h || ''));

/* what anyone may save: the same rules for the studio and the client */
export function cleanLinks(body, id) {
  const b = body || {}, f = b.feature || {}, c = b.contact || {}, so = b.socials || {};
  return {
    clientId: id, handle: s(b.handle, 30).toLowerCase(), published: b.published === true,
    name: s(b.name, 80), bio: s(b.bio, 300), photo: media(b.photo),
    layout: LAYOUTS.includes(b.layout) ? b.layout : 'stack', theme: THEMES.includes(b.theme) ? b.theme : 'brand',
    buttons: (Array.isArray(b.buttons) ? b.buttons : []).slice(0, 30).map((x) => ({ id: s(x && x.id, 20).replace(/[^\w-]/g, ''), label: s(x && x.label, 60), url: okUrl(x && x.url), on: !(x && x.on === false) })).filter((x) => x.id && x.label && x.url),
    custom: /^\/(work\/[\w-]{1,80}\/?|links\?l=1)$/.test(String(b.custom || '')) ? String(b.custom) : '', // fully custom: a page made in the web builder, or the studio's own /links, set by the studio
    style: (() => { const t = b.style || {}, hx = (v) => /^#[0-9a-f]{6}$/i.test(v || '') ? v.toLowerCase() : '';
      return { bg: hx(t.bg), ink: hx(t.ink), btn: hx(t.btn), btnInk: hx(t.btnInk), head: s(t.head, 60).replace(/[^\w \-]/g, ''), body: s(t.body, 60).replace(/[^\w \-]/g, ''),
        shape: ['pill', 'rounded', 'square'].includes(t.shape) ? t.shape : 'pill', bgImage: media(t.bgImage), align: t.align === 'left' ? 'left' : 'center' }; })(),
    contact: { whatsapp: c.whatsapp === true, email: c.email === true, phone: c.phone === true },
    socials: Object.fromEntries(Object.keys(SOCIAL).map((k) => [k, s(so[k], 60).replace(/^@/, '').replace(/[^\w.-]/g, '')])),
    feature: { products: f.products === true, events: f.events === true, posts: f.posts === true, circle: f.circle === true,
      catalogs: (Array.isArray(f.catalogs) ? f.catalogs : []).slice(0, 6).map((x) => ({ id: s(x && x.id, 40).replace(/[^\w-]/g, ''), name: s(x && x.name, 80), pdf: media(x && x.pdf) })).filter((x) => x.id && x.pdf) },
    order: cleanOrder(b.order), // the order page, /l/<handle>/order (worker/order.js)
    updated: new Date().toISOString(),
  };
}

/* ---------- colours, from the brand kit (same idea as cbPalette in calendar/templates.js) ---------- */
const rgb = (h) => { const m = h.replace('#', ''), n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export function palette(brand, theme) {
  const cs = ((brand && brand.colors) || []).map((c) => c && c.hex).filter((h) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h || ''));
  if (!cs.length) cs.push('#2b1b26', '#e2505f', '#fdf6f2');
  const byL = cs.slice().sort((a, b) => lum(a) - lum(b)), dark = lum(byL[0]) < 0.2 ? byL[0] : '#1d1a1b', light = lum(byL[byL.length - 1]) > 0.6 ? byL[byL.length - 1] : '#ffffff';
  const accent = cs.find((h) => h !== dark && h !== light && lum(h) > 0.04 && lum(h) < 0.7) || cs[0];
  const bg = theme === 'light' ? light : theme === 'dark' ? dark : accent;
  const ink = [dark, light, '#000000', '#ffffff'].sort((a, b) => contrast(b, bg) - contrast(a, bg))[0];
  const btn = [theme === 'brand' ? ink : accent, dark, light].find((h) => h !== bg && contrast(h, bg) >= 3) || ink;
  const btnInk = [dark, light, '#000000', '#ffffff'].sort((a, b) => contrast(b, btn) - contrast(a, btn))[0];
  return { bg, ink, btn, btnInk };
}
export function fonts(brand) {
  const f = ((brand && brand.fonts) || []).filter((x) => x && x.name).map((x) => ({ ...x, name: String(x.name).replace(/[^\w \-]/g, '').slice(0, 60) })).filter((x) => x.name);
  const head = (f.find((x) => /head|title|display/i.test(x.use || '')) || f[0] || {}).name || '';
  const body = (f.find((x) => /body|text|copy/i.test(x.use || '')) || f[1] || f[0] || {}).name || '';
  return { head, body };
}

/* ---------- icons (simple line drawings) ---------- */
const I = {
  whatsapp: '<path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 1c-1.3-.5-2.5-1.7-3-3l1-1-1-2z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/>',
  facebook: '<path d="M14 21v-8h3l.5-3.5H14V7.5c0-1 .4-1.7 1.8-1.7H18V2.7A24 24 0 0 0 15.3 2.5C12.6 2.5 11 4.1 11 7v2.5H8V13h3v8"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.5 3 2.5 5 5.5 5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  doc: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || I.link}</svg>`;

const isStudio = (c) => /crescent\s*butterfly/i.test((c && c.client) || '');
const cubaOf = (c, r) => !!(c && c.cuba) || ((r && r.items) || []).includes('cuba');
async function rows(env, col, cid) { return ((await env.DB.prepare('SELECT path, data FROM docs WHERE col=? AND client_id=? AND deleted=0').bind(col, cid).all()).results || []).map((r) => { try { return { id: r.path.split('/')[1], ...JSON.parse(r.data) }; } catch (e) { return null; } }).filter(Boolean); }

/* everything the page shows, with the id each click is counted under */
async function model(env, origin, cid, L, H) {
  const [cl, br, co, rs] = await Promise.all(['clients/', 'brand/', 'company/', 'restrict/'].map((p) => H.getDoc(env, p + cid)));
  const c = (cl && cl.data) || {}, b = (br && br.data) || {}, k = (co && co.data) || {}, r = (rs && rs.data) || {};
  const cuba = cubaOf(c, r), noPrice = cuba || (r.items || []).includes('noPrices');
  const pub = async (u) => { if (!u) return ''; try { return await H.publicUrl(env, origin, u); } catch (e) { return ''; } };
  const wa = String(k.whatsapp || '').replace(/[^\d]/g, ''), tel = String(k.phone || '').replace(/[^\d+]/g, '');
  const contact = [];
  if (L.contact.whatsapp && wa) contact.push({ id: 'c-whatsapp', icon: 'whatsapp', label: 'WhatsApp', url: 'https://wa.me/' + wa });
  if (L.contact.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k.email || '')) contact.push({ id: 'c-email', icon: 'email', label: 'Email', url: 'mailto:' + k.email });
  if (L.contact.phone && tel) contact.push({ id: 'c-phone', icon: 'phone', label: 'Call', url: 'tel:' + tel });
  const handles = c.handles || {}, socials = Object.keys(SOCIAL).map((n) => { const h = L.socials[n] || String(handles[n] || '').replace(/^@/, '').replace(/[^\w.-]/g, ''); return h ? { id: 's-' + n, icon: n, label: n[0].toUpperCase() + n.slice(1), url: SOCIAL[n] + h } : null; }).filter(Boolean);
  const buttons = L.buttons.filter((x) => x.on).filter((x) => { if (!cuba) return true; try { return !PAY.test(new URL(x.url).hostname); } catch (e) { return true; } }).map((x) => ({ id: 'b-' + x.id, icon: 'link', label: x.label, url: x.url }));
  if (L.feature.circle && isStudio(c)) buttons.push({ id: 'circle', icon: 'link', label: 'Join the Butterfly Circle', url: origin + '/circle' });
  if (L.order && L.order.on && L.order.link) buttons.unshift({ id: 'order', icon: 'link', label: L.order.title || (L.order.lang === 'en' ? 'Place your order' : 'Haz tu pedido'), url: origin + '/l/' + L.handle + (L.order.lang === 'en' ? '/order' : '/pedido') });
  const ask = (name) => wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent((L.lang === 'es' ? 'Hola, me interesa: ' : 'Hi, I’m interested in: ') + name) : '';
  let products = [], events = [], posts = [], catalogs = [];
  if (L.feature.products) products = await Promise.all((await rows(env, 'products', cid)).filter((d) => d.status !== 'archived' && d.status !== 'draft' && d.name).sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || ''))).slice(0, 6)
    .map(async (d) => ({ id: 'p-' + d.id, label: d.name, sub: noPrice ? '' : s(d.price, 40), photo: await pub(d.photos && d.photos[0] && d.photos[0].url), url: okUrl(d.link) || ask(d.name) })));
  if (L.feature.events) { const today = new Date().toISOString().slice(0, 10);
    events = await Promise.all((await rows(env, 'events', cid)).filter((d) => d.status !== 'archived' && d.status !== 'draft' && d.title && d.date && (d.dateEnd || d.date) >= today).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))).slice(0, 3)
      .map(async (d) => ({ id: 'e-' + d.id, label: d.title, sub: [new Date(d.date + 'T12:00:00Z').toLocaleDateString(L.lang === 'es' ? 'es' : 'en', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) + (d.start ? ' · ' + d.start : ''), d.place].filter(Boolean).join(' · '), photo: await pub(d.photos && d.photos[0] && d.photos[0].url), url: okUrl(d.link) || okUrl(d.online) || ask(d.title) }))); }
  if (L.feature.posts) { const ig = socials.find((x) => x.icon === 'instagram');
    posts = await Promise.all((await rows(env, 'posts', cid)).filter((d) => d.status === 'Published' && (d.media || []).some((m) => m && m.kind !== 'video' && media(m.url))).sort((a, b) => String(b.date || b.at || '').localeCompare(String(a.date || a.at || ''))).slice(0, 6)
      .map(async (d) => ({ id: 'post-' + d.id, label: s(d.title || d.caption, 80) || 'Post', photo: await pub(d.media.find((m) => m.kind !== 'video' && media(m.url)).url), url: ig ? ig.url : '' }))); }
  catalogs = await Promise.all(L.feature.catalogs.map(async (x) => ({ id: 'k-' + x.id, icon: 'doc', label: x.name || 'Catalog', url: await pub(x.pdf) })));
  catalogs = catalogs.filter((x) => x.url);
  return { c, b, cuba, bgImage: await pub(L.style && L.style.bgImage), name: L.name || b.name || c.client || '', bio: L.bio, photo: await pub(L.photo || b.logo || c.avatar), contact, socials, buttons, products, events, posts, catalogs };
}
const ids = (M) => new Set(['view', ...[M.contact, M.socials, M.buttons, M.products, M.events, M.posts, M.catalogs].flat().map((x) => x.id)]);

function page(M, L, opt) {
  const S = L.style || {}, P0 = palette(M.b, L.theme), F0 = fonts(M.b), es = L.lang === 'es';
  const P = { bg: S.bg || P0.bg, ink: S.ink || P0.ink, btn: S.btn || P0.btn, btnInk: S.btnInk || P0.btnInk }, F = { head: S.head || F0.head, body: S.body || F0.body };
  const R = S.shape === 'square' ? '6px' : S.shape === 'rounded' ? '16px' : '999px';
  const gf = [...new Set([F.head, F.body].filter((n) => n && !/^(Georgia|Helvetica|Arial|Inter)$/i.test(n)))];
  const a = (x, cls, inner) => x.url ? `<a class="${cls}" href="${esc(x.url)}" data-b="${esc(x.id)}"${/^https?:/.test(x.url) ? ' target="_blank" rel="noopener"' : ''}>${inner}</a>` : `<div class="${cls}">${inner}</div>`;
  const tile = (x) => a(x, 'tile', `${x.photo ? `<img src="${esc(x.photo)}" alt="" loading="lazy">` : ''}<span class="tt"><b>${esc(x.label)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>`);
  const sec = (t, list) => list.length ? `<section><h2>${esc(t)}</h2><div class="tiles">${list.map(tile).join('')}</div></section>` : '';
  const body = `
<main class="${esc(L.layout)}">
  ${M.photo ? `<img class="av" src="${esc(M.photo)}" alt="">` : ''}
  <h1>${esc(M.name)}</h1>${M.bio ? `<p class="bio">${esc(M.bio)}</p>` : ''}
  ${M.socials.length ? `<nav class="soc" aria-label="Social">${M.socials.map((x) => a({ ...x }, 'ic', icon(x.icon) + `<span class="sr">${esc(x.label)}</span>`)).join('')}</nav>` : ''}
  ${M.contact.length ? `<div class="row">${M.contact.map((x) => a(x, 'chip', icon(x.icon) + esc(x.label))).join('')}</div>` : ''}
  <div class="btns">${[...M.buttons, ...M.catalogs].map((x) => a(x, 'btn', (x.icon === 'doc' ? icon('doc') : '') + `<span>${esc(x.label)}</span>`)).join('')}</div>
  ${sec(es ? 'Próximos eventos' : 'Coming up', M.events)}
  ${sec(es ? 'Productos y servicios' : 'Products & services', M.products)}
  ${M.posts.length ? `<section><h2>${es ? 'Lo último' : 'Latest posts'}</h2><div class="grid3">${M.posts.map((x) => a(x, 'pt', `<img src="${esc(x.photo)}" alt="${esc(x.label)}" loading="lazy">`)).join('')}</div></section>` : ''}
</main>`;
  const hf = F.head ? `'${F.head}',` : '', bf = F.body ? `'${F.body}',` : '';
  return `<!DOCTYPE html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(M.name)}</title><meta name="description" content="${esc(M.bio || M.name)}"><meta property="og:title" content="${esc(M.name)}"><meta property="og:description" content="${esc(M.bio)}">${M.photo ? `<meta property="og:image" content="${esc(M.photo)}">` : ''}
<meta name="theme-color" content="${P.bg}">${opt.preview ? '<meta name="robots" content="noindex">' : ''}<link rel="icon" href="${M.photo ? esc(M.photo) : 'data:,'}">
${gf.length ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${gf.map((n) => 'family=' + encodeURIComponent(n).replace(/%20/g, '+') + ':wght@400;600;700').join('&')}&display=swap">` : ''}
<style>
*{box-sizing:border-box}html{background:${P.bg}}body{margin:0;min-height:100vh;background:${P.bg};color:${P.ink};font:16px/1.45 ${bf}system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:520px;margin:0 auto;padding:calc(36px + env(safe-area-inset-top)) 18px calc(40px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px}
.av{width:96px;height:96px;border-radius:50%;object-fit:cover;background:${P.btn}22;border:3px solid ${P.btn}}
h1{font:700 clamp(22px,6vw,28px)/1.15 ${hf}system-ui,sans-serif;margin:4px 0 0;letter-spacing:-.01em}.bio{margin:0;max-width:40ch;opacity:.85;white-space:pre-line}
a{color:inherit}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.soc{display:flex;gap:6px}.ic{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;text-decoration:none}.ic:hover{background:${P.ink}14}
.row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.chip{display:inline-flex;gap:7px;align-items:center;padding:9px 15px;border-radius:999px;border:1.5px solid ${P.ink}40;text-decoration:none;font-weight:600;font-size:15px}
.btns{width:100%;display:flex;flex-direction:column;gap:10px;margin-top:4px}
.btn{display:flex;gap:10px;align-items:center;justify-content:center;min-height:54px;padding:12px 18px;border-radius:999px;background:${P.btn};color:${P.btnInk};text-decoration:none;font-weight:600;transition:transform .15s}
.btn:active{transform:scale(.98)}.btn span{flex:0 1 auto}
.cards .btn{border-radius:16px;background:${P.ink}12;color:${P.ink};border:1.5px solid ${P.ink}26;justify-content:flex-start;text-align:left}
.grid .btns{display:grid;grid-template-columns:1fr 1fr}.grid .btn{border-radius:18px;min-height:84px;flex-direction:column;gap:6px;font-size:15px}
section{width:100%;margin-top:14px;text-align:left}h2{font:700 13px/1 ${hf}system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;opacity:.75;margin:0 0 10px}
.tiles{display:flex;flex-direction:column;gap:10px}.grid .tiles{display:grid;grid-template-columns:1fr 1fr}
.tile{display:flex;gap:12px;align-items:center;padding:10px;border-radius:16px;background:${P.ink}10;text-decoration:none}.tile img{width:64px;height:64px;border-radius:12px;object-fit:cover;flex:none}
.grid .tile{flex-direction:column;align-items:stretch}.grid .tile img{width:100%;height:auto;aspect-ratio:1}
.tt{display:flex;flex-direction:column;min-width:0}.tt small{opacity:.75;font-size:14px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.pt img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px}
.btn,.chip{border-radius:${R}}${S.align === 'left' ? 'main{align-items:flex-start;text-align:left}.btn{justify-content:flex-start}' : ''}
${M.bgImage ? `body{background:${P.bg} url("${esc(M.bgImage)}") center/cover fixed}body::before{content:"";position:fixed;inset:0;background:${P.bg};opacity:.55;z-index:-1}` : ''}
:focus-visible{outline:3px solid ${P.ink};outline-offset:3px}
@media(prefers-reduced-motion:reduce){.btn{transition:none}}
</style></head><body>${body}
${opt.preview ? '' : `<script>(function(){var h=${JSON.stringify(L.handle)},u='/l/'+h+'/c';function b(x){try{navigator.sendBeacon(u,x)}catch(e){}}b('view');document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[data-b]');if(a)b(a.getAttribute('data-b'))})})();</script>`}
</body></html>`;
}

async function byHandle(env, handle) {
  const r = await env.DB.prepare("SELECT path, data FROM docs WHERE col='links' AND deleted=0 AND json_extract(data, '$.handle')=?").bind(handle).first();
  if (!r) return null; try { return { cid: r.path.split('/')[1], L: JSON.parse(r.data) }; } catch (e) { return null; }
}
const missing = () => new Response('<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found</title><body style="font:16px system-ui;text-align:center;padding:60px 20px">This page isn’t here.</body>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });

/* GET /l/<handle> (the page), POST /l/<handle>/c (a click or a view), GET and POST /l/<handle>/order or /pedido (the order page) */
export async function linkRoute(req, env, url, ctx, H) {
  const m = url.pathname.match(/^\/l\/([a-z0-9-]{2,30})(\/c|\/order|\/pedido)?\/?$/); if (!m) return missing();
  await H.init(env);
  if (m[2] && m[2] !== '/c') return order(req, env, url, ctx, m[1], H);
  if (m[2]) { // count it: one row per client, link and day
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    const o = req.headers.get('origin'); if (o && o !== url.origin) return new Response(null, { status: 403 });
    const bid = (await req.text()).slice(0, 60); if (!/^[\w-]{1,60}$/.test(bid)) return new Response(null, { status: 400 });
    const f = await byHandle(env, m[1]); if (!f || !(bid === 'o-view' ? f.L.order && f.L.order.on : f.L.published)) return new Response(null, { status: 404 });
    if (bid !== 'view' && !/^(c|s|b|p|e|k|post)-[\w-]+$|^(circle|order|o-view)$/.test(bid)) return new Response(null, { status: 400 });
    if (bid.startsWith('b-') && !(f.L.buttons || []).some((x) => 'b-' + x.id === bid)) return new Response(null, { status: 400 });
    const day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare('INSERT INTO lclicks (client_id, bid, day, n) VALUES (?,?,?,1) ON CONFLICT(client_id, bid, day) DO UPDATE SET n = n + 1').bind(f.cid, bid, day).run();
    return new Response(null, { status: 204 });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
  const cache = caches.default, key = new Request(url.origin + '/l/' + m[1]);
  const hit = await cache.match(key); if (hit) return hit;
  const f = await byHandle(env, m[1]); if (!f || !f.L.published) return missing();
  const L = { ...cleanLinks(f.L, f.cid), lang: f.L.lang };
  if (L.custom) { const day = new Date().toISOString().slice(0, 10); // a web builder page stands in for this one; the visit is still counted
    const p = env.DB.prepare("INSERT INTO lclicks (client_id, bid, day, n) VALUES (?,'view',?,1) ON CONFLICT(client_id, bid, day) DO UPDATE SET n = n + 1").bind(f.cid, day).run(); if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p;
    return Response.redirect(url.origin + L.custom, 302); }
  const res = new Response(page(await model(env, url.origin, f.cid, L, H), L, {}), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-robots-tag': 'all', 'referrer-policy': 'strict-origin-when-cross-origin' } });
  if (ctx && ctx.waitUntil) ctx.waitUntil(cache.put(key, res.clone())); return res;
}

/* the order page has its own on/off: it can be public while the link page isn't */
async function order(req, env, url, ctx, handle, H) {
  const post = req.method === 'POST'; if (!post && req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
  if (post) { const o = req.headers.get('origin'); if (o && o !== url.origin) return new Response(null, { status: 403 }); }
  const code = post ? null : url.searchParams.get('code');
  if (code != null) { const f = await byHandle(env, handle); return f && f.L.order && f.L.order.on ? couponCheck(req, env, f.cid, code, cleanOrder(f.L.order).lang) : missing(); }
  const cache = post ? null : caches.default, key = post ? null : new Request(url.origin + '/l/' + handle + '/order'), hit = post ? null : await cache.match(key); if (hit) return hit;
  const f = await byHandle(env, handle); if (!f || !f.L.order || !f.L.order.on) return post ? new Response(null, { status: 404 }) : missing();
  const L = { ...cleanLinks(f.L, f.cid), lang: f.L.lang }; if (post) return orderSend(req, env, f.cid, L, H);
  const res = new Response(await orderPage(env, url.origin, f.cid, L, H, false), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-robots-tag': 'all', 'referrer-policy': 'strict-origin-when-cross-origin' } });
  if (ctx && ctx.waitUntil) ctx.waitUntil(cache.put(key, res.clone())); return res;
}

/* the editor's live preview: the same page, from what's on screen, nothing saved */
export async function linkPreview(env, origin, cid, body, lang, H) {
  const L = { ...cleanLinks(body, cid), lang };
  if (body && body.view === 'order') return new Response(await orderPage(env, origin, cid, L, H, true), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  return new Response(page(await model(env, origin, cid, L, H), L, { preview: true }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

/* the owner's numbers: views and clicks per link over the last 90 days */
export async function linkStats(env, cid) {
  const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare('SELECT bid, day, n FROM lclicks WHERE client_id=? AND day>=? AND substr(bid,1,2)<>\'q-\' ORDER BY day').bind(cid, since).all();
  return { since, rows: results || [] };
}

/* is someone else already using this handle? */
export async function handleTaken(env, handle, cid) { const f = await byHandle(env, handle); return !!f && f.cid !== cid; }
