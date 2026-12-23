/* The email that carries a sign-in code: the code first and biggest, then one piece of good news and, for the
   person in charge at a client without Business Hub, an invitation to add it. The words come from
   data/signin-news.json, the same file as the sign-in page.
   This only changes how the email looks. The code, who gets it and how long it lasts are decided before it gets here,
   and if anything goes wrong the original email is sent untouched. */
import { palette, lum, contrast } from './links.js';

const SITE = 'https://my-work.crescentbutterfly23.workers.dev';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const lc = (s) => String(s || '').trim().toLowerCase();
const STUDIO = { colors: [{ hex: '#ba132f' }, { hex: '#14110f' }, { hex: '#f4eae2' }, { hex: '#f29bb0' }] };

/* the code, when this is a sign-in code email from the studio (the Circle has its own); otherwise null */
export function readCode(subject, text) {
  const all = `${subject}\n${text}`, codes = [...new Set(String(all).match(/(?<![\d#$€£.,-])\d{6}(?![\d.,-]*\d)/g) || [])];
  if (codes.length !== 1 || /butterfly circle/i.test(all) || !/\bcode\b|código/i.test(all) || !/sign(ing)?[ -]?in|log ?in|entrar|acceso|iniciar sesión/i.test(all)) return null;
  const min = /(\d{1,2})\s*min/i.exec(text);
  return { code: codes[0], minutes: min ? +min[1] : 0, es: /código/i.test(all) };
}

/* which news and which invitation: nobody is offered what they already have */
export function pick(news, client, to, day, today) {
  const items = ((news && news.items) || []).filter((x) => x && x.en && x.es && !(x.until && today > x.until));
  const good = items.filter((x) => x.tag !== 'next'), hub = items.filter((x) => x.plan === 'hub');
  const boss = client && lc(client.admin || (client.logins || [])[0]) === lc(to), trial = client && client.hub && client.hubTrial >= today ? client.hubTrial : '';
  const item = good.length ? good[day % good.length] : null;
  if (!boss) return { item, offer: null };
  if (trial) { const when = (l) => new Date(trial + 'T12:00:00Z').toLocaleDateString(l, { day: 'numeric', month: 'long', timeZone: 'UTC' });
    return { item, offer: { tag: 'next', en: { title: 'Keep Business Hub', text: `Your trial runs until ${when('en-US')}. Tell your designer in Messages to keep your documents, boards, sales and financials going.` }, es: { title: 'Quédate con Business Hub', text: `Tu prueba termina el ${when('es')}. Escríbele a tu diseñadora en Mensajes para seguir con tus documentos, tableros, ventas y finanzas.` } } }; }
  const has = client.hub && !client.hubTrial;
  return { item, offer: has || !hub.length ? null : hub[day % hub.length] };
}

const FONT = "Helvetica,Arial,sans-serif";
export function codeEmail({ code, minutes, es, name, logo, brand, photo, item, offer }) {
  const L = es ? 'es' : 'en', cs = brand.colors.map((c) => c && c.hex).filter((h) => /^#[0-9a-f]{6}$/i.test(h || ''));
  const tint = (h) => { const n = parseInt(h.slice(1), 16), q = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...q) - Math.min(...q); };
  // the panel is the brand's first real colour that white reads well on (Velum's navy), and the label a bright one beside it (its gold)
  const P = palette(brand, 'brand'), bg = cs.find((h) => tint(h) >= 24 && contrast('#ffffff', h) >= 4.5) || P.bg, on = contrast('#ffffff', bg) >= 4.5 ? '#ffffff' : P.ink;
  const pop = cs.find((h) => tint(h) >= 70 && contrast(h, bg) >= 3) || on, popOn = lum(pop) > .18 ? '#14110f' : '#ffffff';
  const TAG = { new: ['New', 'Nuevo'], tip: ['Good to know', 'Para saber'], next: ['Your next step up', 'Tu próximo paso'] };
  const title = (x) => esc((x.number != null ? x.number + ' ' : '') + x[L].title), tag = (x) => (TAG[x.tag] || TAG.new)[es ? 1 : 0];
  const hero = offer || item, more = offer ? item : null, ink = contrast(bg, '#ffffff') >= 4.5 ? bg : '#14110f';
  // an email can't copy anything itself, so the button opens copy-code.html; what follows the # never reaches a server
  const copy = `${SITE}/copy-code#${code}.${L}.${ink.slice(1).toLowerCase()}`;
  const row = (inner, style) => `<tr><td style="${style}">${inner}</td></tr>`;
  const html = `<!DOCTYPE html><html lang="${L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${es ? 'Tu código' : 'Your code'}</title></head>
<body style="margin:0;padding:0;background:#f3f0ec"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f0ec"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:${FONT};color:#14110f">
${row(logo ? `<img src="${esc(logo)}" alt="${esc(name)}" height="64" style="display:inline-block;height:64px;width:auto;max-width:240px;border:0">` : `<b style="font-size:20px">${esc(name)}</b>`, 'padding:32px 32px 0;text-align:center')}
${row(es ? 'Tu código para entrar' : 'Your sign-in code', 'padding:20px 32px 0;text-align:center;font-size:17px;line-height:1.4')}
${row(code, `padding:6px 20px 4px;text-align:center;font-size:46px;line-height:1.2;font-weight:700;letter-spacing:8px;text-indent:8px;color:${ink};-webkit-user-select:all;user-select:all`)}
${row(`<a href="${copy}" style="display:inline-block;background:${ink};color:#ffffff;font-size:16px;font-weight:700;line-height:1;padding:16px 28px;border-radius:99px;text-decoration:none">${es ? 'Copiar código' : 'Copy code'}</a>`, 'padding:10px 32px 12px;text-align:center')}
${row((minutes ? (es ? `Funciona durante ${minutes} minutos. ` : `It works for ${minutes} minutes. `) : '') + (es ? 'Si no lo pediste, ignora este correo.' : 'If you didn’t ask for it, ignore this email.'), 'padding:4px 32px 32px;text-align:center;font-size:14px;line-height:1.5;color:#5f5953')}
${hero && photo ? row(`<img src="${esc(photo)}" alt="" width="520" style="display:block;width:100%;height:auto;border:0">`, `padding:0;background:${bg}`) : ''}
${hero ? row(`<span style="display:inline-block;background:${pop};color:${popOn};font-size:13px;font-weight:700;line-height:1;padding:7px 12px;border-radius:99px">${tag(hero)}</span>
<div style="font-size:26px;line-height:1.2;font-weight:700;padding:16px 0 8px">${title(hero)}</div><div style="font-size:16px;line-height:1.55">${esc(hero[L].text)}</div>
${offer ? `<div style="padding-top:22px"><a href="${SITE}/calendar/messages.html" style="display:inline-block;background:${on};color:${bg};font-size:16px;font-weight:700;line-height:1;padding:15px 22px;border-radius:99px;text-decoration:none">${es ? 'Preguntar por Business Hub' : 'Ask about Business Hub'}</a></div>` : ''}`, `padding:28px 32px 32px;background:${bg};color:${on}`) : ''}
${more ? row(`<div style="font-size:13px;font-weight:700;color:#5f5953">${tag(more)}</div><div style="font-size:18px;line-height:1.3;font-weight:700;padding:4px 0">${title(more)}</div><div style="font-size:15px;line-height:1.55;color:#3d3833">${esc(more[L].text)}</div>`, 'padding:26px 32px 30px') : ''}
</table><div style="max-width:520px;padding:18px 20px 0;font:13px/1.5 ${FONT};color:#5f5953;text-align:center">${es ? 'Crescent Butterfly Studio. Recibes este correo porque alguien pidió un código con tu dirección.' : 'Crescent Butterfly Studio. You got this email because someone asked for a code with your address.'}</div>
</td></tr></table></body></html>`;
  const lines = [hero, more].filter(Boolean).map((x) => `${tag(x)}: ${(x.number != null ? x.number + ' ' : '') + x[L].title}\n${x[L].text}${x === offer ? `\n${SITE}/calendar/messages.html` : ''}`);
  return { html, extra: lines.join('\n\n') };
}

/* called with every email just before it goes out; gives back the same text and html unless it is a sign-in code */
export async function dressCode(env, to, subject, text, html) {
  const same = { text, html };
  try {
    const k = typeof to === 'string' && readCode(subject, text); if (!k) return same;
    const [cl, nw] = await Promise.all([env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all(), env.ASSETS.fetch(new Request(SITE + '/data/signin-news.json'))]);
    const mine = (cl.results || []).map((r) => { try { return { id: r.path.split('/')[1], ...JSON.parse(r.data) }; } catch (e) { return null; } }).filter((c) => c && (c.logins || []).some((e) => lc(e) === lc(to)));
    const said = lc(`${subject} ${text} ${html || ''}`), c = mine.find((x) => x.client && said.includes(lc(x.client))) || mine[0] || null;
    let b = null; if (c) { const r = await env.DB.prepare('SELECT data FROM docs WHERE path=? AND deleted=0').bind('brand/' + c.id).first(); try { b = JSON.parse(r.data); } catch (e) { /* no brand kit yet */ } }
    const news = nw.ok ? await nw.json() : {}, slug = lc(c && c.client).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
    const shot = ((news.photos || {})[slug] || {}).email, img = /<img[^>]+src="(https:\/\/[^"]+)"/i.exec(html || '');
    const out = codeEmail({ ...k, name: (c && c.client) || 'Crescent Butterfly', logo: img ? img[1].replace(/&amp;/g, '&') : '', brand: b && (b.colors || []).some((x) => x && /^#[0-9a-f]{6}$/i.test(x.hex || '')) ? b : STUDIO,
      photo: shot ? `${SITE}/${shot}` : '', ...pick(news, c, to, Math.floor(Date.now() / 864e5), new Date().toISOString().slice(0, 10)) });
    return { text: out.extra ? `${text}\n\n${out.extra}` : text, html: out.html };
  } catch (e) { console.log('code email kept plain', e.message); return same; }
}
