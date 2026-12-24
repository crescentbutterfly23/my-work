/* Order page: a client's products at /l/<handle>/order (or /pedido), where people pick quantities and send the order by WhatsApp.
   Settings live with the link page: links/<clientId>.order. Products, colours, fonts and the "hide prices" rule come from what's already saved.
   Sending opens WhatsApp on the customer's phone with the order written out. The same moment, a row goes on the client's Orders board.
   Nothing is paid here. */
import { contrast, lum, fonts } from './links.js';
import { take, connection, readBody } from './forms.js';
import { anyCoupon, findCoupon, useCoupon, takeOff, says } from './rewards.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
export const waNumber = (v) => { const d = String(v || '').replace(/\D/g, '').replace(/^00/, ''); return d.length >= 8 && d.length <= 15 ? d : ''; };

export function cleanOrder(b) { b = b && typeof b === 'object' ? b : {};
  return { on: b.on === true, take: b.take !== false, whatsapp: line(b.whatsapp, 30).replace(/[^\d+ ()-]/g, ''), lang: b.lang === 'en' ? 'en' : 'es', title: line(b.title, 80), intro: line(b.intro, 240), note: line(b.note, 240),
    prices: b.prices !== false, link: b.link === true, theme: ['light', 'brand', 'dark'].includes(b.theme) ? b.theme : 'light',
    cats: [...new Set((Array.isArray(b.cats) ? b.cats : []).map((x) => line(x, 60)).filter(Boolean))].slice(0, 80), // sections, in the order picked
    hide: [...new Set((Array.isArray(b.hide) ? b.hide : []).map((x) => line(x, 60).replace(/[^\w-]/g, '')).filter(Boolean))].slice(0, 500) }; }

/* "$5.50", "1.200 CUP", "5,50 €" -> a number and how to write it. Anything unclear ("from $5", "10-12") gives null, so no wrong total is ever shown. */
export function parsePrice(t) {
  const m = String(t || '').trim().match(/^([^\d\s]{0,5})\s*(\d+(?:[.,]\d+)*)\s*([^\d]{0,5})$/); if (!m) return null;
  const cur = (x) => /^(?:[A-Z]{0,3}[$€£]|[$€£]?\s?[A-Z]{2,4}|)$/i.test(x) && !/^(?:de|por|c)$/i.test(x); if (!cur(m[1]) || !cur(m[3])) return null;
  let raw = m[2], dec = ''; const last = raw.match(/([.,])(\d+)$/);
  if (last && last[2].length <= 2) { dec = last[1]; raw = raw.slice(0, last.index); } else if (last && last[2].length !== 3) return null;
  if (!/^\d+$|^\d{1,3}(?:[.,]\d{3})+$/.test(raw)) return null;
  const n = +(raw.replace(/\D/g, '') + (dec ? '.' + last[2] : '')); return isFinite(n) ? { n, pre: m[1], suf: m[3], dec } : null; }

/* the parts of the brand kit this page uses */
const RGB = (h) => { const m = h.slice(1), f = m.length === 3 ? m.replace(/./g, '$&$&') : m; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const sat = (h) => { const c = RGB(h); return (Math.max(...c) - Math.min(...c)) / 255; };
const mix = (a, b, t) => { const x = RGB(a), y = RGB(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export function look(brand, theme) {
  let cs = ((brand && brand.colors) || []).map((c) => c && c.hex).filter((h) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h || '')); if (!cs.length) cs = ['#2b1b26', '#e2505f', '#fdf6f2'];
  const byL = cs.slice().sort((a, b) => lum(a) - lum(b)), top = (L, least) => { const s = L.slice().sort((a, b) => sat(b) - sat(a))[0]; return s && sat(s) >= least ? s : ''; };
  const dark = lum(byL[0]) < 0.2 ? byL[0] : '#1d1a1b', light = lum(byL[byL.length - 1]) > 0.6 ? byL[byL.length - 1] : '#ffffff';
  const on = (bg) => [dark, light, '#000000', '#ffffff'].sort((a, b) => contrast(b, bg) - contrast(a, bg))[0];
  const band = top(cs.filter((h) => lum(h) < 0.2), 0.12) || dark, pop = top(cs.filter((h) => lum(h) >= 0.2 && h !== band), 0.25) || light;
  const bg = theme === 'dark' ? dark : theme === 'brand' ? band : light, ink = on(bg), lite = lum(bg) > 0.4, sheet = lite ? mix(bg, '#ffffff', 0.5) : mix(bg, ink, 0.07);
  const act = lite ? band : contrast(pop, bg) >= 3 ? pop : light; // buttons on the page
  return { bg, ink, act, actInk: on(act), nav: lite ? band : mix(bg, ink, 0.12), navInk: lite ? on(band) : ink, pop, popInk: on(pop), title: lite && contrast(band, bg) >= 4.5 ? band : ink, tile: lite ? mix(bg, '#ffffff', 0.7) : light, line: mix(bg, ink, 0.18), soft: [0.3, 0.2, 0.1, 0].map((t) => mix(ink, bg, t)).find((h) => contrast(h, bg) >= 4.6 && contrast(h, sheet) >= 4.6) || ink, sheet, lite };
}
/* the headline style the brand kit asks for, e.g. "Titulares (Black Italic)" */
export function headStyle(brand) { const f = ((brand && brand.fonts) || []).filter((x) => x && x.name), h = f.find((x) => /head|title|titular|display/i.test(x.use || '')) || f[0] || {}, u = h.use || '';
  return { it: /ital|cursiv/i.test(u), w: /black|heavy|900/i.test(u) ? 900 : /light|300/i.test(u) ? 300 : /regular|medium|400/i.test(u) ? 400 : 700 }; }

const WORDS = {
  es: { coupon: 'Cupón', apply: 'Aplicar', noCoupon: 'Ese cupón no existe o ya terminó.', slow: 'Espera un momento e inténtalo otra vez.', after: 'Con el cupón', title: 'Haz tu pedido', look: 'Nuestros productos', add: 'Añadir', less: 'Quitar uno', more: 'Añadir uno', find: 'Buscar un producto', none: 'No hay ningún producto con ese nombre.', cats: 'Secciones', other: 'Otros', items: ['producto', 'productos'], see: 'Ver pedido', yours: 'Tu pedido', name: 'Tu nombre', nameHint: 'opcional', note: 'Nota', noteHint: 'dirección, horario, una pregunta', send: 'Enviar por WhatsApp', copy: 'Copiar el pedido', copied: 'Pedido copiado', close: 'Cerrar', total: 'Total', part: 'Total de lo que tiene precio', ask: 'Te confirmamos el precio por WhatsApp.', opened: 'WhatsApp se abrió con tu pedido. Toca enviar allí para que nos llegue.', again: 'Empezar otro pedido', empty: 'Aún no has elegido nada.', privacy: 'Tu nombre y tu pedido los recibe {b} para poder atenderte.', preview: 'Esto es una vista previa: aquí no se envía nada.', hello: 'Hola, {b}. Quiero hacer este pedido:', n: 'Nombre', nt: 'Nota', ref: 'Pedido', nojs: 'Activa JavaScript para armar tu pedido.' },
  en: { coupon: 'Coupon', apply: 'Apply', noCoupon: 'That coupon doesn’t exist or has ended.', slow: 'Wait a moment and try again.', after: 'With the coupon', title: 'Place your order', look: 'Our products', add: 'Add', less: 'Take one off', more: 'Add one', find: 'Find a product', none: 'No product has that name.', cats: 'Sections', other: 'Other', items: ['item', 'items'], see: 'See order', yours: 'Your order', name: 'Your name', nameHint: 'optional', note: 'Note', noteHint: 'address, times, a question', send: 'Send by WhatsApp', copy: 'Copy the order', copied: 'Order copied', close: 'Close', total: 'Total', part: 'Total of the priced items', ask: 'We’ll confirm the price on WhatsApp.', opened: 'WhatsApp opened with your order. Tap send there so it reaches us.', again: 'Start another order', empty: 'You haven’t picked anything yet.', privacy: '{b} gets your name and order so they can help you.', preview: 'This is a preview: nothing is sent from here.', hello: 'Hi {b}, I’d like to place this order:', n: 'Name', nt: 'Note', ref: 'Order', nojs: 'Turn on JavaScript to put your order together.' },
};

async function records(env, cid) { return ((await env.DB.prepare("SELECT path, data FROM docs WHERE col='products' AND client_id=? AND deleted=0").bind(cid).all()).results || []).map((r) => { try { return { ...JSON.parse(r.data), id: r.path.split('/')[1] }; } catch (e) { return null; } }).filter((d) => d && d.name && d.status !== 'archived' && d.status !== 'draft'); }
/* what's on the page; both the page and the order that comes back use this, so nobody can order something that isn't shown */
async function stock(env, cid, L, H) {
  const O = cleanOrder(L.order), [cl, br, co, rs] = await Promise.all(['clients/', 'brand/', 'company/', 'restrict/'].map((p) => H.getDoc(env, p + cid)));
  const c = (cl && cl.data) || {}, b = (br && br.data) || {}, k = (co && co.data) || {}, items = ((rs && rs.data) || {}).items || [], noPrice = !O.prices || !!c.cuba || items.includes('cuba') || items.includes('noPrices');
  const hide = new Set(O.hide), W = WORDS[O.lang], list = (await records(env, cid)).filter((d) => !hide.has(d.id)).slice(0, 300).map((d) => ({ id: d.id, name: line(d.name, 120), cat: line(d.category, 60), opt: String(d.options || '').trim().slice(0, 300), desc: String(d.description || '').trim().slice(0, 900), price: noPrice ? '' : line(d.price, 40), photo: (d.photos || [])[0] }));
  const at = (x) => { const i = O.cats.indexOf(x); return i < 0 ? 999 : i; }, cats = [...new Set(list.map((p) => p.cat))].sort((x, y) => (x ? 0 : 1) - (y ? 0 : 1) || at(x) - at(y) || x.localeCompare(y, O.lang));
  list.sort((x, y) => cats.indexOf(x.cat) - cats.indexOf(y.cat) || x.name.localeCompare(y.name, O.lang, { numeric: true }));
  return { O, W, c, b, list, cats, name: line(L.name || b.name || c.client, 80), logo: L.photo || b.logo || c.avatar || '', wa: waNumber(O.whatsapp || k.whatsapp) };
}

const svg = (d, n = 20) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PLUS = '<path d="M12 5v14M5 12h14"/>', MINUS = '<path d="M5 12h14"/>', X = '<path d="M6 6l12 12M18 6L6 18"/>', CHAT = '<path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z"/>';
const J = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');

export async function orderPage(env, origin, cid, L, H, preview) {
  const S = await stock(env, cid, L, H), { O, W, b, list, cats } = S, T = look(b, O.theme), F = fonts(b), hs = headStyle(b), taking = O.take && (!!S.wa || !!preview) && list.length > 0; // the preview shows the buttons before there is a number; the real page never has one that goes nowhere
  const cp = taking && (await anyCoupon(env, cid).catch(() => false)); // the box only shows while there is a coupon to use
  const pub = async (u) => { if (!u) return ''; try { return await H.publicUrl(env, origin, u); } catch (e) { return ''; } };
  const [logo, ...pics] = await Promise.all([pub(S.logo), ...list.map((p) => pub(p.photo && p.photo.url))]); list.forEach((p, i) => { p.src = pics[i]; p.cut = !!p.photo && (/\.png$/i.test(p.photo.url || '') || (!!p.photo.noBg && p.photo.noBg === p.photo.url)); });
  const G = cats.map((c, i) => ({ id: 's' + (i + 1), name: c || (cats.length > 1 ? W.other : W.look), items: list.filter((p) => p.cat === c) })), title = O.title || (taking ? W.title : W.look);
  const short = (p) => p.opt && p.opt.length <= 24 && !/\n/.test(p.opt) && !p.name.toLowerCase().includes(p.opt.toLowerCase()) ? p.opt : '';
  const step = (p) => taking ? `<div class="q" data-q="${esc(p.id)}"><button type="button" class="dn" data-d="-1" aria-label="${esc(W.less + ': ' + p.name)}" hidden>${svg(MINUS)}</button><output aria-live="polite" hidden>0</output><button type="button" class="up" data-d="1" aria-label="${esc(W.more + ': ' + p.name)}">${svg(PLUS)}<span>${W.add}</span></button></div>` : '';
  const card = (p, eager) => `<li class="p" data-id="${esc(p.id)}"><button type="button" class="ph${p.cut ? ' cut' : ''}" data-open="${esc(p.id)}" aria-label="${esc(p.name)}">${p.src ? `<img src="${esc(p.src)}" alt="" ${eager ? '' : 'loading="lazy" '}decoding="async">` : `<span class="ini" aria-hidden="true">${esc(p.name[0])}</span>`}</button><div class="tx"><h3>${esc(p.name)}</h3>${short(p) ? `<p class="op">${esc(short(p))}</p>` : ''}${p.price ? `<p class="pr">${esc(p.price)}</p>` : ''}</div>${step(p)}</li>`;
  let n = 0; const fam = (x, spec) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(x).replace(/%20/g, '+')}${spec}&amp;display=swap">`, web = (x) => x && !/^(Georgia|Helvetica|Arial)$/i.test(x);
  const links = [web(F.body) && fam(F.body, ':wght@400;600'), web(F.head) && fam(F.head, ''), web(F.head) && (hs.it || hs.w !== 400) && fam(F.head, hs.it ? `:ital,wght@1,${hs.w}` : ':wght@' + hs.w)].filter(Boolean).join('');
  const hf = (F.head ? `'${F.head}',` : '') + 'system-ui,sans-serif', bf = (F.body ? `'${F.body}',` : '') + "system-ui,-apple-system,'Segoe UI',sans-serif", desc = O.intro || `${title} · ${S.name}`;
  const cfg = { h: L.handle, wa: preview ? '' : S.wa, take: taking, preview: !!preview, biz: S.name, w: W, ...(cp ? { cp: 1 } : {}), p: list.map((p) => { const a = parsePrice(p.price); return { id: p.id, n: p.name, o: p.opt, d: p.desc, pr: p.price, ...(a ? { a } : {}), src: p.src, cut: p.cut }; }) };
  return `<!DOCTYPE html><html lang="${O.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)} · ${esc(S.name)}</title><meta name="description" content="${esc(desc)}"><meta property="og:title" content="${esc(title)} · ${esc(S.name)}"><meta property="og:description" content="${esc(desc)}">${logo ? `<meta property="og:image" content="${esc(logo)}">` : ''}
<meta name="theme-color" content="${T.bg}">${preview ? '<meta name="robots" content="noindex">' : ''}<link rel="icon" href="${logo ? esc(logo) : 'data:,'}">${links ? '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' + links : ''}
<style>
*{box-sizing:border-box}[hidden]{display:none!important}html{background:${T.bg};scroll-behavior:smooth;scroll-padding-top:42px;-webkit-text-size-adjust:100%}
body{margin:0;background:${T.bg};color:${T.ink};font:16px/1.5 ${bf};-webkit-font-smoothing:antialiased;padding-bottom:calc(${taking ? 104 : 32}px + env(safe-area-inset-bottom))}
button,input,textarea{font:inherit;color:inherit}button{cursor:pointer;touch-action:manipulation}:focus-visible{outline:3px solid ${T.act};outline-offset:3px}
.w{max-width:1240px;margin:0 auto;padding:0 clamp(16px,4vw,44px)}h1,h2,h3{font-synthesis-weight:none}
h1,h2,.sh h2{font-family:${hf};font-weight:${hs.w};font-style:${hs.it ? 'italic' : 'normal'};text-wrap:balance}
.hd{padding-top:calc(22px + env(safe-area-inset-top));padding-bottom:clamp(20px,4vw,40px)}.lg{display:block;max-width:150px;max-height:76px;object-fit:contain;object-position:left;margin-bottom:clamp(18px,4vw,34px)}${T.lite ? '' : `.lg{background:${T.tile};padding:10px 14px;border-radius:12px}`}
h1{font-size:clamp(38px,11vw,84px);line-height:1;letter-spacing:-.02em;color:${T.title};margin:0;overflow-wrap:anywhere}.in{margin:14px 0 0;max-width:52ch;font-size:clamp(16px,2.2vw,19px)}
nav{position:sticky;top:0;z-index:5;background:${T.nav};color:${T.navInk}}nav .w{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}nav .w::-webkit-scrollbar{display:none}
@media (hover:hover) and (min-width:900px){nav .w{flex-wrap:wrap;gap:0}nav .w a{padding:0 11px}}nav a{flex:none;color:inherit;text-decoration:none;font-weight:600;font-size:15px;min-height:52px;display:flex;align-items:center;padding:0 14px;border-bottom:4px solid transparent;border-top:4px solid transparent}nav a[aria-current=true]{border-bottom-color:${T.lite ? T.pop : T.act}}nav a:focus-visible{outline-color:${T.navInk};outline-offset:-5px}
.fi{margin-top:22px;position:relative;max-width:420px}.fi input{width:100%;min-height:48px;padding:10px 16px;border:1.5px solid ${T.line};border-radius:10px;background:${T.sheet};font-size:16px}.fi input::placeholder,.sh ::placeholder{color:${T.soft};opacity:1}
section{padding-top:clamp(30px,5vw,52px)}h2{font-size:clamp(25px,5vw,38px);line-height:1.08;letter-spacing:-.01em;margin:0 0 18px}
.g{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(158px,100%),1fr));gap:26px 14px}@media(min-width:700px){.g{grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:36px 22px}}
.p{display:flex;flex-direction:column;min-width:0}.ph{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:4/5;padding:0;border:0;border-radius:12px;background:${T.tile};overflow:hidden;color:${T.lite ? T.act : '#222'}}.ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}.ph.cut img{object-fit:contain;padding:9% 8%}@media(hover:hover){.ph img{transition:transform .25s}.ph:hover img{transform:scale(1.035)}}
.ini{font:${hs.w} 64px/1 ${hf};opacity:.35}.tx{flex:1;padding:12px 0 10px}h3{font:600 16px/1.3 ${bf};margin:0;overflow-wrap:anywhere}.op{margin:2px 0 0;font-size:14px;color:${T.soft}}.pr{margin:4px 0 0;font-weight:600}
.q{display:flex;align-items:center;justify-content:space-between;min-height:46px;border-radius:10px;border:2px solid ${T.act};overflow:hidden}.q button{border:0;background:none;color:${T.lite ? T.act : T.ink};min-height:44px;min-width:46px;display:flex;gap:7px;align-items:center;justify-content:center;font-weight:600}.q .up{flex:1}.q button:focus-visible{outline-offset:-4px}.q.on{background:${T.act};color:${T.actInk}}.q.on button{color:inherit}.q.on button:focus-visible{outline-color:${T.actInk}}.q.on .up{flex:none}.q.on .up span{display:none}.q output{font-weight:700;font-variant-numeric:tabular-nums;min-width:2ch;text-align:center}
.no{padding:30px 0;color:${T.soft}}footer{margin-top:52px;font-size:14px;color:${T.soft}}
.bar{position:fixed;z-index:6;inset:auto 0 0;padding:12px clamp(16px,4vw,44px) calc(12px + env(safe-area-inset-bottom));pointer-events:none}.bar button{pointer-events:auto;display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;max-width:520px;margin:0 auto;min-height:60px;padding:0 22px;border:0;border-radius:14px;background:${T.pop};color:${T.popInk};font-weight:700;font-size:17px;box-shadow:0 10px 30px #0005}.bar button:focus-visible{outline-color:${T.ink}}
.sh{border:0;padding:0;background:${T.sheet};color:${T.ink};width:100%;max-width:none;max-height:92dvh;margin:auto 0 0;border-radius:18px 18px 0 0;overscroll-behavior:contain}.sh::backdrop{background:#0009;overflow:hidden;overscroll-behavior:contain}.sh .bx{padding:22px clamp(18px,5vw,28px) calc(22px + env(safe-area-inset-bottom))}
@media(min-width:700px){.sh{margin:auto;width:min(560px,calc(100vw - 48px));border-radius:18px}.sh.wide{width:min(820px,calc(100vw - 48px))}.sh.wide .bx{display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:center}}
.xx{position:absolute;right:12px;top:12px;width:44px;height:44px;border:0;border-radius:50%;background:${T.sheet};display:grid;place-items:center;z-index:1}.sh h2{margin:0 44px 14px 0;font-size:28px}
.sh .ph{max-height:46dvh}.sh .ds{margin:10px 0 0;white-space:pre-line}.sh .q{margin-top:18px}.sh .pr{font-size:20px}
.li{list-style:none;margin:0;padding:0}.li li{display:grid;grid-template-columns:52px minmax(0,1fr) 136px;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid ${T.line}}.li .ph{width:52px;aspect-ratio:1;border-radius:8px}.li .ph.cut img{padding:4px}.li .ini{font-size:24px}.li b{display:block;font-size:15px;line-height:1.3;font-weight:600;overflow-wrap:anywhere}.li small{font-size:14px;color:${T.soft}}.li .q{margin:0}
.tot{display:flex;justify-content:space-between;gap:16px;font-weight:700;font-size:18px;padding:14px 0 0;margin:0}.ask{margin:12px 0 0;color:${T.soft}}.sh label{display:block;font-weight:600;margin:16px 0 5px}.sh label span{font-weight:400;color:${T.soft}}.sh input,.sh textarea{width:100%;padding:11px 14px;border:1.5px solid ${T.line};border-radius:10px;background:${T.bg};font-size:16px}.sh textarea{min-height:76px;resize:vertical;display:block}
.cp{display:flex;gap:8px}.cp input{flex:1;min-width:0;text-transform:uppercase}.cp button{min-height:48px;padding:0 18px;border:2px solid ${T.act};border-radius:10px;background:none;font-weight:600}.go{display:flex;align-items:center;justify-content:center;gap:10px;min-height:56px;margin-top:20px;border-radius:12px;background:${T.act};color:${T.actInk};font-weight:700;font-size:17px;text-decoration:none}.go[aria-disabled=true]{opacity:.45}.tl{display:inline-flex;align-items:center;min-height:44px;margin-right:22px;border:0;background:none;padding:0;text-decoration:underline;text-underline-offset:4px}.pv{font-size:14px;color:${T.soft};margin:12px 0 0}.ok{margin:14px 0 0;padding:12px 14px;border-radius:10px;background:${T.pop};color:${T.popInk}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important}}
</style></head><body>
<header class="hd w">${logo ? `<img class="lg" src="${esc(logo)}" alt="${esc(S.name)}">` : `<p style="font-weight:700;margin:0 0 18px">${esc(S.name)}</p>`}<h1>${esc(title)}</h1>${O.intro ? `<p class="in">${esc(O.intro)}</p>` : ''}</header>
${G.length > 1 ? `<nav aria-label="${W.cats}"><div class="w">${G.map((g) => `<a href="#${g.id}">${esc(g.name)}</a>`).join('')}</div></nav>` : ''}
<main class="w">${list.length > 12 ? `<div class="fi"><input type="search" id="find" placeholder="${W.find}" aria-label="${W.find}" autocomplete="off" enterkeyhint="search"></div>` : ''}
${G.map((g) => `<section id="${g.id}" tabindex="-1" aria-labelledby="${g.id}h"><h2 id="${g.id}h">${esc(g.name)}</h2><ul class="g">${g.items.map((p) => card(p, n++ < 4)).join('')}</ul></section>`).join('')}
<p class="no" id="none" role="status" hidden>${W.none}</p>${taking ? `<noscript><p class="no">${W.nojs}</p></noscript>` : ''}</main>
<footer class="w">${esc(S.name)}</footer>
${taking ? `<div class="bar" id="bar" hidden><button type="button" id="see"><span id="cnt"></span><span id="sum"></span></button></div>` : ''}
<dialog class="sh wide" id="one" closedby="any" aria-labelledby="oneT"></dialog>
${taking ? `<dialog class="sh" id="ord" closedby="any" aria-labelledby="ordT"><button type="button" class="xx" data-x aria-label="${W.close}">${svg(X)}</button><div class="bx"><h2 id="ordT">${W.yours}</h2><ul class="li" id="li"></ul><p class="tot" id="tot" hidden><span></span><span></span></p><p class="ask" id="ask" hidden>${W.ask}</p>${O.note ? `<p class="ask">${esc(O.note)}</p>` : ''}
<label for="nm">${W.name} <span>(${W.nameHint})</span></label><input id="nm" maxlength="80" autocomplete="name"><label for="nt">${W.note} <span>(${W.noteHint})</span></label><textarea id="nt" maxlength="400"></textarea>
${cp ? `<label for="cp">${W.coupon} <span>(${W.nameHint})</span></label><div class="cp"><input id="cp" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="button" id="cpb">${W.apply}</button></div><p class="ask" id="cps" role="status" hidden></p>` : ''}<a class="go" id="send" target="_blank" rel="noopener">${svg(CHAT)}${W.send}</a><p class="ok" id="ok" role="status" hidden></p><div><button type="button" class="tl" id="copy">${W.copy}</button><button type="button" class="tl" id="again" hidden>${W.again}</button></div><p class="pv">${esc(W.privacy.replace('{b}', S.name))}</p></div></dialog>` : ''}
<script>window.cbOrder=${J(cfg)}</script><script src="/js/cb-order.js?v=2"></script></body></html>`;
}

/* ---------- an order comes in ---------- */
const uidOk = (v) => /^[a-z0-9]{16}$/.test(v || '');
const LAB = { es: ['Nuevo', 'En proceso', 'Enviado', 'Pagado', 'Atrasado'], en: ['New', 'In progress', 'Shipped', 'Paid', 'Late'] }, KEY = ['new', 'making', 'shipped', 'paid', 'late'], COL = ['#3b6fd8', '#d98a00', '#8a4fd0', '#1f9d55', '#d33c3c'];
const newBoard = (lang) => { const es = lang === 'es', t = (a, b) => es ? a : b; return { name: t('Pedidos', 'Orders'), template: 'orders', fromOrder: true, // same as the Orders template in calendar/boards.html
  columns: [{ id: 'status', name: t('Estado', 'Status'), type: 'status', labels: KEY.map((id, i) => ({ id, name: LAB[es ? 'es' : 'en'][i], color: COL[i] })) }, { id: 'owner', name: t('Asignado a', 'Assigned to'), type: 'person' }, { id: 'customer', name: t('Cliente', 'Customer'), type: 'text' }, { id: 'amount', name: t('Monto', 'Amount'), type: 'number' }, { id: 'due', name: t('Fecha de pago', 'Payment due'), type: 'date' }],
  groups: [{ id: 'open', name: t('Abiertos', 'Open'), color: '#3b6fd8' }, { id: 'done', name: t('Completados', 'Done'), color: '#1f9d55' }], rows: [],
  autos: [{ id: 'a1', when: 'overdue', col: 'due', done: 'paid', act: 'email', to: 'owner', on: true }, { id: 'a2', when: 'status', col: 'status', value: 'paid', amt: 'amount', act: 'sale', to: '', on: false }] }; };

/* puts the order on the board; an order sent twice from the same phone changes its row instead of adding another */
export function addRow(board, o, lang) {
  const b = JSON.parse(JSON.stringify(board)); for (const k of ['columns', 'groups', 'rows']) if (!Array.isArray(b[k])) b[k] = []; const es = lang === 'es', rid = 'o-' + o.key;
  const col = (id, type) => b.columns.find((c) => c.id === id && c.type === type), sc = col('status', 'status') || b.columns.find((c) => c.type === 'status');
  if (!col('items', 'text')) b.columns.splice(Math.max(1, b.columns.indexOf(sc) + 1), 0, { id: 'items', name: es ? 'Productos' : 'Items', type: 'text' });
  if (!b.groups.length) b.groups.push({ id: 'open', name: es ? 'Abiertos' : 'Open', color: '#3b6fd8' });
  const old = b.rows.find((r) => r.id === rid), cells = { items: o.items.map((x) => `${x.q} × ${x.name}`).join(', ') + (o.coupon ? ' · ' + o.coupon : '') + (o.note ? ` · ${es ? 'Nota' : 'Note'}: ${o.note}` : '') };
  if (col('customer', 'text')) cells.customer = o.name; if (col('amount', 'number')) cells.amount = o.total == null ? '' : o.total;
  const name = `${es ? 'Pedido' : 'Order'} ${o.ref}${o.name ? ' · ' + o.name : ''}`;
  if (old) { old.name = name; old.cells = { ...old.cells, ...cells }; return b; }
  if (sc && (sc.labels || []).length) cells[sc.id] = (sc.labels.find((l) => l.id === 'new') || sc.labels[0]).id;
  b.rows.push({ id: rid, group: (b.groups.find((g) => g.id === 'open') || b.groups[0]).id, name, cells }); return b; }

async function toBoard(env, cid, o, lang, H) {
  for (let i = 0; i < 5; i++) { // two orders at once: whoever comes second reads the board again
    const { results } = await env.DB.prepare("SELECT path, data, updated FROM docs WHERE col='hboards' AND deleted=0 AND substr(path, 1, ?1) = ?2").bind(cid.length + 10, 'hboards/' + cid + '--').all();
    const L = (results || []).map((r) => { try { return { ...r, d: JSON.parse(r.data) }; } catch (e) { return null; } }).filter(Boolean), at = L.find((r) => r.path.endsWith('--orders')) || L.find((r) => r.d.template === 'orders');
    if (!at) { const path = 'hboards/' + cid + '--orders', t = Date.now(), r = await env.DB.prepare("INSERT INTO docs (path, col, client_id, data, updated, deleted) VALUES (?1, 'hboards', NULL, ?2, ?3, 0) ON CONFLICT(path) DO UPDATE SET data=?2, updated=?3, deleted=0 WHERE deleted=1").bind(path, JSON.stringify(addRow(newBoard(lang), o, lang)), t).run(); if (r.meta && r.meta.changes) return true; continue; }
    if ((at.d.rows || []).length >= 2000) return false;
    const r = await env.DB.prepare('UPDATE docs SET data=?1, updated=?2 WHERE path=?3 AND updated=?4 AND data=?5').bind(JSON.stringify(addRow(at.d, o, lang)), Math.max(Date.now(), at.updated + 1), at.path, at.updated, at.data).run(); if (r.meta && r.meta.changes) return true; }
  return false; }

export async function orderSend(req, env, cid, L, H) {
  const no = (s) => new Response(null, { status: s }), raw = await readBody(req, 20000); if (!raw) return no(413);
  let b; try { b = JSON.parse(new TextDecoder().decode(raw)); } catch (e) {} if (!b || typeof b !== 'object' || !uidOk(b.key) || !Array.isArray(b.items)) return no(400);
  const S = await stock(env, cid, L, H); if (!S.O.on || !S.O.take || !S.wa) return no(404);
  const by = new Map(S.list.map((p) => [p.id, p])), seen = new Set(), items = [];
  for (const x of b.items.slice(0, 300)) { const p = Array.isArray(x) && by.get(String(x[0])), q = Array.isArray(x) ? Math.floor(+x[1]) : 0; if (!p || seen.has(p.id) || !(q >= 1 && q <= 999)) continue; seen.add(p.id); items.push({ name: p.name, q, a: parsePrice(p.price) }); }
  if (!items.length) return no(400);
  // a shared connection is normal (whole neighbourhoods can have one address), so the limit is generous; the WhatsApp message goes either way
  if (!(await take(env, `osend:${cid}:${await connection(req, env)}`, 60, 1500)) || !(await take(env, 'oday:' + cid, 400, 0))) return no(429);
  const one = items[0].a, same = one && items.every((x) => x.a && x.a.pre === one.pre && x.a.suf === one.suf), total = same ? Math.round(items.reduce((s, x) => s + x.a.n * x.q, 0) * 100) / 100 : null;
  const cp = b.code ? await findCoupon(env, cid, b.code).catch(() => null) : null, on = cp && (await useCoupon(env, cp, b.key).catch(() => false)) ? cp : null, off = on ? takeOff(on.c, total, one) : null, cut = on ? `${S.O.lang === 'es' ? 'Cupón' : 'Coupon'} ${on.row.code}: ${says(on.c, S.O.lang)}` : '';
  if (!(await toBoard(env, cid, { key: b.key, ref: b.key.slice(0, 5).toUpperCase(), items, total: off ?? total, coupon: cut, name: line(b.name, 80), note: line(b.note, 400) }, S.O.lang, H))) return no(503);
  await env.DB.prepare("INSERT INTO lclicks (client_id, bid, day, n) VALUES (?,'o-send',?,1) ON CONFLICT(client_id, bid, day) DO UPDATE SET n = n + 1").bind(cid, new Date().toISOString().slice(0, 10)).run();
  if (typeof H.notify === 'function') H.notify(env); return no(204); }
