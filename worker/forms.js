/* Form Builder: forms made in desk/forms.html, answered at /f/<id> or inside a website (js/cb-form.js).
   forms/<id>          = the form: questions, look, words, allowed websites
   fresp/<form>--<id>  = one response, with each question's words as they were when it was answered
   The "Start a project" brief is the form "start". Until it's edited, START below is used; its responses are saved as
   briefs/ like always, so old and new briefs show in the same places.
   Forms and responses are only read through formsApi (never the general /api/docs feed).
   Spam guards, the same as the brief had: a hidden field, size limits, one response a minute and 10 a day per connection and form.
   Plus: only allowed websites, and a daily ceiling per form so nobody can fill the free database. */
import rules from '../js/cb-form.js';
import { palette, fonts } from './links.js';
import { widgetCopy } from './widget-copy.js';
import { rewardsApi, rewardsPublic } from './rewards.js';

const ID = /^[a-z0-9][a-z0-9-]{1,59}$/;
const BODY_MAX = 60000, PER_DAY = 10, GAP = 60000, FORM_DAY = 200, FILES_DAY = 12, FILES_ALL = 100, DAY = 864e5, TOO_FAST = 1200;
const LOOKS = ['page', 'steps'], THEMES = ['light', 'brand', 'dark'], OPS = ['is', 'not', 'filled', 'empty', 'min', 'max'];
const BRIEF_KEYS = ['name', 'email', 'services', 'stage', 'timeline', 'budget', 'message'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const block = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const EMAIL = /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/;
const isNum = (v) => v !== '' && v != null && isFinite(+v);

/* the brief from start.html, word for word */
export const START = {
  name: 'Start a project', title: 'Start a project', intro: '', clientId: '', lang: 'en', look: 'steps', theme: 'light', open: true, button: 'Send it flying', sites: [], emailTo: '',
  doneTitle: 'Sent.', doneText: 'Thanks, {name}. Your brief just landed in my inbox. I answer every inquiry personally, usually within two days.', doneUrl: '',
  fields: [
    { id: 'services', type: 'multi', label: 'What are we making?', help: 'Pick everything that applies. Not sure is a perfectly good answer.', required: true, pills: true, options: ['Brand identity', 'Packaging', 'Social media design', 'Website', 'Custom web tool', 'Rewards and coupons', 'Brand setup', 'Monthly plan', 'Business Hub', 'Not sure yet'] },
    { id: 'stage', type: 'choice', label: 'Where is your brand today?', help: 'So I know whether we’re building, growing or refreshing.', required: true, pills: true, options: ['Brand new, starting from zero', 'Has a logo, needs a real system', 'Established, wants a refresh', 'Just this one project'] },
    { id: 'timeline', type: 'choice', label: 'When do you need it?', help: 'Honest timelines make better work.', required: true, pills: true, options: ['As soon as possible', 'Within a month', 'One to three months', 'Flexible, quality first'] },
    { id: 'budget', type: 'choice', label: 'What’s the budget neighborhood?', help: 'A range is enough. It shapes what I recommend, never the care it gets.', required: true, pills: true, options: ['Under $500', '$500 to $1,500', '$1,500 to $5,000', 'Let’s talk about it'] },
    { id: 'message', type: 'long', label: 'Tell me the story.', help: 'What are you building, who is it for, and what should people feel when they see it?', placeholder: 'Write as much or as little as you like…', max: 3000 },
    { id: 'contact', type: 'heading', label: 'Where do I reply?', help: 'I answer every inquiry personally, usually within two days.' },
    { id: 'name', type: 'short', label: 'Your name', required: true, max: 120, join: true },
    { id: 'email', type: 'email', label: 'Email', required: true, max: 160, join: true },
    { id: 'consent', type: 'consent', label: 'You can email me about this project. My details are used only to reply, as the [privacy policy](/privacy.html#website) explains.', required: true, join: true },
  ],
};

/* ---------- saving a form: only what a form can hold gets through ---------- */
const host = (v) => { let s = line(v, 200).toLowerCase(); if (!s) return ''; if (!/^https?:\/\//.test(s)) s = 'https://' + s; try { const h = new URL(s).host; return /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/.test(h) ? h.replace(/^www\./, '') : ''; } catch (e) { return ''; } };
export function cleanForm(b, id) {
  b = b && typeof b === 'object' ? b : {}; const seen = new Set();
  const fields = (Array.isArray(b.fields) ? b.fields : []).slice(0, 60).map((f) => {
    if (!f || !rules.TYPES.includes(f.type)) return null; const fid = line(f.id, 30).replace(/[^\w-]/g, ''); if (!fid || seen.has(fid) || /^(__proto__|constructor|prototype)$/.test(fid)) return null; seen.add(fid);
    const o = { id: fid, type: f.type, label: line(f.label, f.type === 'consent' ? 500 : 240) || 'Question' };
    if (block(f.help, 600)) o.help = block(f.help, 600); if (f.join === true) o.join = true;
    if (f.type === 'heading') return o; if (f.required === true) o.required = true;
    if (line(f.placeholder, 160) && ['short', 'long', 'email', 'phone'].includes(f.type)) o.placeholder = line(f.placeholder, 160);
    if (rules.LIMIT[f.type] && +f.max > 0) o.max = Math.min(Math.round(+f.max) || 1, rules.LIMIT[f.type]);
    if (['choice', 'multi', 'dropdown'].includes(f.type)) { o.options = [...new Set((Array.isArray(f.options) ? f.options : []).map((x) => line(x, 140)).filter(Boolean))].slice(0, 60); if (!o.options.length) o.options = ['Option 1']; if (f.pills === true) o.pills = true; }
    if (f.type === 'rating') { o.scale = Math.max(2, Math.min(10, Math.round(+f.scale) || 5)); if (line(f.low, 60)) o.low = line(f.low, 60); if (line(f.high, 60)) o.high = line(f.high, 60); }
    if (f.type === 'file') { o.files = Math.max(1, Math.min(5, Math.round(+f.files) || 1)); o.mb = Math.max(1, Math.min(25, Math.round(+f.mb) || 10)); }
    o.jumps = f.jumps; return o;
  }).filter(Boolean);
  const at = Object.fromEntries(fields.map((f, i) => [f.id, i]));
  fields.forEach((f, i) => { const J = (Array.isArray(f.jumps) ? f.jumps : []).slice(0, 12).map((j) => j && OPS.includes(j.op) && (j.to === 'end' || at[j.to] > i) ? { op: j.op, to: String(j.to), ...(['is', 'not', 'min', 'max'].includes(j.op) ? { v: line(j.v, 140) } : {}) } : null).filter((j) => j && (!('v' in j) || j.v !== '')); if (J.length) f.jumps = J; else delete f.jumps; }); // forward only
  if (id === 'start') for (const k of ['name', 'email']) { const f = fields.find((x) => x.id === k); if (f) { f.required = true; f.type = k === 'email' ? 'email' : 'short'; } }
  const go = line(b.doneUrl, 400); let doneUrl = ''; if (/^\/(?![/\\])/.test(go)) doneUrl = go; else try { const u = new URL(go); if (u.protocol === 'https:') doneUrl = u.href; } catch (e) {}
  const mail = line(b.emailTo, 160).toLowerCase();
  return { name: line(b.name, 100) || 'Form', title: line(b.title, 160), intro: block(b.intro, 1200), clientId: id === 'start' ? '' : line(b.clientId, 60).replace(/[^\w-]/g, ''), lang: b.lang === 'es' ? 'es' : 'en', look: LOOKS.includes(b.look) ? b.look : 'page', theme: THEMES.includes(b.theme) ? b.theme : 'light',
    open: b.open === true, closedText: block(b.closedText, 400), button: line(b.button, 40), doneTitle: line(b.doneTitle, 120), doneText: block(b.doneText, 800), doneUrl, sites: [...new Set((Array.isArray(b.sites) ? b.sites : []).map(host).filter(Boolean))].slice(0, 20), emailTo: EMAIL.test(mail) ? mail : '', fields };
}
async function getForm(env, id, H) { if (!ID.test(id)) return null; const d = await H.getDoc(env, 'forms/' + id); return d ? { ...d.data, id } : id === 'start' ? { ...START, id } : null; }

/* the look: colours and fonts from the client's brand kit (the studio's own when it's for no client) */
async function themeOf(env, origin, cid, mode, H, logo) {
  if (!cid) { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all(); const s = results.find((r) => { try { return /crescent\s*butterfly/i.test(JSON.parse(r.data).client || ''); } catch (e) { return false; } }); cid = s ? s.path.split('/')[1] : ''; }
  const bd = cid ? await H.getDoc(env, 'brand/' + cid) : null, b = (bd && bd.data) || {}, g = b.guide || {}, list = (g.colors && g.colors.length ? g.colors : b.colors) || [], type = g.type && g.type.length ? g.type : b.fonts;
  const P = palette({ colors: list }, mode), F = fonts({ fonts: type || [] }), names = [...new Set([F.head, F.body].filter((n) => n && !/^(Georgia|Helvetica|Arial)$/i.test(n)))];
  const out = { ...P, head: F.head, body: F.body, fontsUrl: names.length ? 'https://fonts.googleapis.com/css2?' + names.map((n) => 'family=' + encodeURIComponent(n).replace(/%20/g, '+') + ':wght@400;600;700').join('&') + '&display=swap' : '' };
  if (logo) { const c = cid ? await H.getDoc(env, 'clients/' + cid) : null, l = (g.logos || [])[0] || (b.logo ? { url: b.logo } : null); out.name = (c && c.data.client) || ''; out.logo = ''; if (l && l.url) try { out.logo = await H.publicUrl(env, origin, l.url); } catch (e) {} }
  return out;
}
const publicDef = (f, theme) => ({ id: f.id, title: f.title || '', intro: f.intro || '', lang: f.lang, look: f.look, button: f.button || '', doneTitle: f.doneTitle || '', doneText: f.doneText || '', doneUrl: f.doneUrl || '', fields: f.fields, ...(theme ? { theme } : {}) });

/* ---------- which websites may show and send a form ---------- */
async function sitesOf(env, f, H) { const L = [...(f.sites || [])]; if (f.clientId) { const c = await H.getDoc(env, 'webconn/' + f.clientId), h = c && host(c.data.site); if (h) L.push(h); } return [...new Set(L)]; } // their own site from the web builder is allowed by itself
async function originOk(env, url, f, origin, H) {
  if (!origin || origin === url.origin || origin === env.PUBLIC_ORIGIN) return true; if (!f.clientId && H.siteOrigins.includes(origin)) return true;
  let u; try { u = new URL(origin); } catch (e) { return false; } return u.protocol === 'https:' && (await sitesOf(env, f, H)).includes(u.host.replace(/^www\./, ''));
}
/* one row per key in the sign-in table (never sent to a browser). One statement, so two requests at once can't both slip through. */
export async function take(env, key, max, gap) { const t = Date.now();
  const r = await env.DB.prepare(`INSERT INTO auth (k, v, exp, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN exp < ?4 THEN 1 ELSE n + 1 END, exp = CASE WHEN exp < ?4 THEN ?3 ELSE exp END, v = ?2
    WHERE exp < ?4 OR (n < ?5 AND CAST(v AS INTEGER) <= ?6)`).bind(key, String(t), t + DAY, t, max, t - gap).run();
  return !!(r.meta && r.meta.changes); }
export const connection = async (req, env) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode((req.headers.get('cf-connecting-ip') || '') + '|' + (env.MEDIA_SECRET || 'form')))).slice(0, 24);

/* ---------- public: /f/<id> (page), .json (for websites), POST (send), /file (upload) ---------- */
export async function formRoute(req, env, url, ctx, H) {
  if (/^\/f\/(card|coupon)\//.test(url.pathname)) return rewardsPublic(req, env, url, H); // reward cards and coupons (rewards.js)
  if (/^\/f\/widget(\/|$)/.test(url.pathname)) return widgetCopy(req, env, url, take); // the iPhone widget with its token filled in (widget-copy.js)
  const m = url.pathname.match(/^\/f\/([a-z0-9][a-z0-9-]{1,59})(\.json|\/file)?\/?$/), origin = req.headers.get('origin') || '';
  const cors = { 'access-control-allow-origin': origin || '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const read = req.method === 'GET' || req.method === 'HEAD'; if (!read && (req.method !== 'POST' || (m && m[2] === '.json'))) return out({ error: 'Not allowed' }, 405);
  if (m) await H.init(env); const f = m ? await getForm(env, m[1], H) : null;
  if (read && !(m && m[2])) return page(env, url, f, H);
  if (!f) return out({ error: rules.say('en', 'none') }, 404);
  const es = f.lang === 'es', tx = (a, b) => es ? a : b;
  if (!(await originOk(env, url, f, origin, H))) return out({ error: tx('Este formulario todavía no está permitido en este sitio web.', 'This form isn’t allowed on this website yet.') }, 403);
  if (!f.open) return out({ error: f.closedText || rules.say(f.lang, 'none') }, 403);
  if (read) return m[2] === '.json' ? out(publicDef(f, await themeOf(env, url.origin, f.clientId, f.theme, H))) : out({ error: 'Not allowed' }, 405);
  return m[2] === '/file' ? upload(req, env, url, f, H, out, tx) : send(req, env, url, ctx, f, H, out, tx);
}
export async function readBody(req, max) { // stops reading as soon as it's too big, whatever the size header says
  if (+req.headers.get('content-length') > max) return null; if (!req.body) return new Uint8Array(0);
  const r = req.body.getReader(), parts = []; let n = 0; for (;;) { const { value, done } = await r.read(); if (done) break; n += value.byteLength; if (n > max) { r.cancel().catch(() => {}); return null; } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.byteLength; } return all; }

async function send(req, env, url, ctx, f, H, out, tx) {
  const raw = await readBody(req, BODY_MAX); if (!raw) return out({ error: tx('Es demasiado largo para enviarlo.', 'That’s too long to send.') }, 413);
  let b; try { b = JSON.parse(new TextDecoder().decode(raw)); } catch (e) {} if (!b || typeof b !== 'object' || !b.answers || typeof b.answers !== 'object') return out({ error: 'Bad form' }, 400);
  if (b._gotcha || (+b.ms > 0 && +b.ms < TOO_FAST)) return out({ ok: true }); // a bot: pretend it worked
  const A = {}; for (const q of f.fields) A[q.id] = rules.norm(q, Object.hasOwn(b.answers, q.id) ? b.answers[q.id] : undefined);
  const see = new Set(rules.visible(f.fields, A)), bad = {}, answers = [], used = [];
  for (const q of f.fields) { if (!see.has(q.id) || q.type === 'heading') continue; const v = A[q.id], e = rules.check(q, v, f.lang); if (e) { bad[q.id] = e; continue; } if (rules.blank(q, v)) continue;
    const a = { id: q.id, q: q.label, t: q.type };
    if (q.type === 'file') { a.files = []; for (const x of v) { if (x.failed) { a.files.push({ name: x.name || 'File', failed: true }); continue; }
        const row = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(x.key) ? await env.DB.prepare('SELECT v FROM auth WHERE k=? AND exp > ?').bind('ffile:' + x.key, Date.now()).first() : null, d = row ? JSON.parse(row.v) : null;
        if (!d || d.form !== f.id || d.q !== q.id || used.includes(x.key)) { bad[q.id] = tx('Vuelve a añadir el archivo.', 'Please add the file again.'); break; } used.push(x.key); a.files.push({ name: d.name, url: '/calendar/m/' + x.key, type: d.type, size: d.size }); } }
    else a.a = v; answers.push(a); }
  if (Object.keys(bad).length) return out({ error: rules.say(f.lang, 'fix'), fields: bad }, 422);
  if (!answers.length) return out({ error: tx('Responde al menos una pregunta.', 'Answer at least one question first.') }, 400);
  if (!(await take(env, `fsend:${f.id}:${await connection(req, env)}`, PER_DAY, GAP))) return out({ error: tx('Ya lo recibimos, gracias. Si quieres enviar otra respuesta, espera un minuto.', 'Already received, thank you. To send another response, wait a minute.') }, 429);
  if (!(await take(env, 'fday:' + f.id, FORM_DAY, 0))) return out({ error: tx('Este formulario recibió demasiadas respuestas hoy. Inténtalo mañana.', 'This form got too many responses today. Please try again tomorrow.') }, 429);
  const at = new Date().toISOString(), page = line(b.page, 300).replace(/[?#].*$/, '');
  if (f.id === 'start') { const got = (k) => { const a = answers.find((x) => x.id === k); return a ? show(a) : ''; }, d = { at, seen: false, via: 'form' };
    for (const k of BRIEF_KEYS) d[k] = got(k).slice(0, 4000) || (k === 'name' || k === 'email' ? '' : '—'); if (!d.name || !EMAIL.test(d.email)) return out({ error: 'Name and email needed' }, 400);
    const extra = answers.filter((a) => !BRIEF_KEYS.includes(a.id) && a.t !== 'consent').map((a) => ({ q: a.q, a: show(a), ...(a.files ? { files: a.files } : {}) })); if (extra.length) d.extra = extra;
    await H.putDoc(env, 'briefs/b' + Date.now().toString(36) + rnd(3), d); }
  else await H.putDoc(env, `fresp/${f.id}--${Date.now().toString(36)}${rnd(4)}`, { clientId: f.clientId || '', form: f.id, formName: f.name, at, page, lang: f.lang, answers, seen: false });
  if (used.length) await env.DB.batch(used.map((k) => env.DB.prepare('DELETE FROM auth WHERE k=?').bind('ffile:' + k)));
  if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM auth WHERE exp < ? AND (k LIKE 'fsend:%' OR k LIKE 'fday:%' OR k LIKE 'ffile:%' OR k LIKE 'fup:%' OR k LIKE 'osend:%' OR k LIKE 'oday:%')").bind(Date.now()).run();
  H.notify(env); if (f.emailTo && H.mailReady(env)) { const p = tell(env, url, f, answers, H).catch((e) => console.log('form email failed', e.message)); if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p; }
  return out({ ok: true });
}
const show = (a) => a.files ? a.files.map((x) => x.failed ? x.name + ' (didn’t upload)' : x.name).join(', ') : a.t === 'consent' ? (a.a ? 'Yes' : 'No') : Array.isArray(a.a) ? a.a.join(', ') : String(a.a ?? '');
async function tell(env, url, f, answers, H) { const es = f.lang === 'es', origin = env.PUBLIC_ORIGIN || url.origin, link = f.clientId ? origin + '/calendar/documents.html#f=forms&o=' + encodeURIComponent(f.id) : origin + '/desk/forms.html#' + f.id + '/responses', open = es ? 'Ver las respuestas' : 'See the responses', sub = (es ? 'Nueva respuesta: ' : 'New response: ') + f.name;
  await H.gmailSend(env, f.emailTo, sub, sub + '\n\n' + answers.map((a) => a.q + ': ' + show(a)).join('\n') + `\n\n${open}: ${link}`, `<div style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#161616;max-width:560px"><p><b>${esc(sub)}</b></p><table style="border-collapse:collapse">${answers.map((a) => `<tr><td style="padding:6px 14px 6px 0;color:#666;vertical-align:top">${esc(a.q)}</td><td style="padding:6px 0;white-space:pre-wrap">${esc(show(a))}</td></tr>`).join('')}</table><p><a href="${esc(link)}">${open}</a></p></div>`); }

/* a file goes straight to the studio server, never the free database. The key it gets back works once, for this question only. */
async function upload(req, env, url, f, H, out, tx) {
  const q = f.fields.find((x) => x.id === url.searchParams.get('q') && x.type === 'file'); if (!q) return out({ error: 'Not a file question' }, 400);
  const name = line(url.searchParams.get('name'), 160) || 'file', ext = (name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase(), type = Object.hasOwn(rules.FILE_TYPES, ext) ? rules.FILE_TYPES[ext] : '';
  if (!type) return out({ error: rules.say(f.lang, 'type', { f: name }) }, 415);
  if (!(await take(env, `fup:${f.id}:${await connection(req, env)}`, FILES_DAY, 0)) || !(await take(env, 'fup:all', FILES_ALL, 0))) return out({ error: tx('Se subieron demasiados archivos hoy. Inténtalo mañana.', 'Too many files were uploaded today. Please try again tomorrow.') }, 429);
  const buf = await readBody(req, q.mb * 1048576); if (!buf) return out({ error: rules.say(f.lang, 'big', { f: name, n: q.mb }) }, 413); if (!buf.byteLength) return out({ error: tx('Ese archivo está vacío.', 'That file is empty.') }, 400);
  const c = f.clientId ? await H.getDoc(env, 'clients/' + f.clientId) : null, dir = (String((c && c.data.client) || f.clientId || 'Studio').normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '').replace(/\s+/g, ' ').slice(0, 60) || 'Client') + '/Forms';
  const key = rnd(16) + '.' + ext; if (!(await H.putOnServer(env, key, type, buf, dir))) return out({ offline: true, error: rules.say(f.lang, 'fileOff', { f: name }) }, 503);
  await env.DB.prepare('INSERT INTO auth (k, v, exp, n) VALUES (?, ?, ?, 0)').bind('ffile:' + key, JSON.stringify({ form: f.id, q: q.id, name, type, size: buf.byteLength }), Date.now() + DAY).run();
  return out({ key, name });
}

async function page(env, url, f, H) {
  const hd = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'referrer-policy': 'strict-origin-when-cross-origin' };
  const T = f ? await themeOf(env, url.origin, f.clientId, f.theme, H, true) : { bg: '#ffffff', ink: '#161616', btn: '#161616', btnInk: '#ffffff', head: '', body: '', fontsUrl: '', logo: '', name: '' }, es = !!f && f.lang === 'es', live = !!f && f.open, embed = url.searchParams.has('embed');
  const { logo, name, ...theme } = T, sites = f ? await sitesOf(env, f, H) : [];
  hd['content-security-policy'] = "frame-ancestors 'self'" + sites.map((h) => ` https://${h} https://www.${h}`).join('');
  const ff = (n) => n ? `'${n}',` : '', J = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  return new Response(`<!DOCTYPE html><html lang="${es ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(f ? f.title || f.name : 'Form')}</title><meta name="theme-color" content="${T.bg}"><link rel="icon" href="${logo ? esc(logo) : 'data:,'}">
${T.fontsUrl ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${esc(T.fontsUrl)}">` : ''}<style>*{box-sizing:border-box}html{background:${T.bg}}body{margin:0;min-height:100vh;min-height:100dvh;background:${T.bg};color:${T.ink};font:17px/1.5 ${ff(T.body)}system-ui,-apple-system,'Segoe UI',sans-serif}
main{max-width:660px;margin:0 auto;padding:${embed ? '8px 4px 24px' : 'calc(40px + env(safe-area-inset-top)) 20px calc(64px + env(safe-area-inset-bottom))'}}.lg{display:block;max-width:180px;max-height:72px;margin:0 0 30px;object-fit:contain}h1{font:700 clamp(28px,6vw,42px)/1.12 ${ff(T.head)}system-ui,sans-serif;margin:0 0 12px;overflow-wrap:anywhere}.in{margin:0 0 34px;white-space:pre-line;opacity:.86;max-width:60ch}.st h1{font-size:18px;margin-bottom:26px}h1+#form{margin-top:30px}</style></head>
<body><main class="${f && f.look === 'steps' ? 'st' : ''}">${!embed && logo ? `<img class="lg" src="${esc(logo)}" alt="${esc(name)}">` : ''}${live ? `${f.title ? `<h1>${esc(f.title)}</h1>` : ''}${f.intro ? `<p class="in">${esc(f.intro)}</p>` : ''}<div id="form"></div><noscript><p>${es ? 'Activa JavaScript para responder este formulario.' : 'Turn on JavaScript to answer this form.'}</p></noscript><script src="/js/cb-form.js?v=1"></script><script>cbForm.mount(document.getElementById("form"),${J(publicDef(f, theme))})</script>`
    : `<h1>${esc(f ? f.title || f.name : 'Not found')}</h1><p class="in">${esc((f && f.closedText) || rules.say(f ? f.lang : 'en', 'none'))}</p>`}</main></body></html>`, { status: f ? 200 : 404, headers: hd });
}

/* ---------- signed in: /calendar/api/forms… The studio makes and edits; a client (with the Documents area) reads their own. ---------- */
const err = (s, m) => new Response(JSON.stringify({ error: m }), { status: s, headers: { 'content-type': 'application/json' } });
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const parse = (r) => { try { return { id: r.path.split('/')[1], ...JSON.parse(r.data) }; } catch (e) { return null; } };
/* an old or new brief, in the shape of a form response */
const fromBrief = (b) => ({ id: b.id, at: b.at, seen: !!b.seen, answers: [...['services', 'stage', 'timeline', 'budget', 'message', 'name', 'email'].filter((k) => b[k] && b[k] !== '—').map((k) => ({ id: k, q: { ...Object.fromEntries(START.fields.map((f) => [f.id, f.label])) }[k], t: k === 'email' ? 'email' : 'short', a: b[k] })), ...(b.extra || []).map((x, i) => ({ id: 'extra' + i, q: x.q, t: x.files ? 'file' : 'short', ...(x.files ? { files: x.files } : { a: x.a }) }))] });
async function responses(env, id, before, n) {
  if (id === 'start') { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='briefs' AND deleted=0").all(); const all = results.map(parse).filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at))), i = before ? all.findIndex((x) => x.id === before) + 1 : 0; return all.slice(i, i + n).map(fromBrief); }
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE path > ? AND path < ? AND col='fresp' AND deleted=0 ORDER BY path DESC LIMIT ?").bind(`fresp/${id}--`, before ? 'fresp/' + before : `fresp/${id}-.`, n).all();
  return results.map(parse).filter(Boolean);
}
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s().-]+$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; // a leading = + - @ would run as a formula in Excel
export function toCsv(form, rows, origin) { // columns: today's questions in order, then questions that were removed since
  const cols = new Map(); for (const f of form.fields) if (f.type !== 'heading') cols.set(f.id, f.label); for (const r of rows) for (const a of r.answers || []) if (!cols.has(a.id)) cols.set(a.id, a.q);
  const val = (a) => !a ? '' : a.files ? a.files.map((x) => x.failed ? x.name + ' (didn’t upload)' : origin + x.url).join(' ') : show(a);
  return '\ufeff' + [['Date', ...cols.values()], ...rows.map((r) => [r.at, ...[...cols.keys()].map((k) => val((r.answers || []).find((a) => a.id === k)))])].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'; }

export async function formsApi(req, env, url, me, rest, H) {
  if (/^\/?rewards\/?$/.test(rest)) return rewardsApi(req, env, url, me, H);
  const [id = '', act = '', sub = ''] = rest.split('/').filter(Boolean), M = req.method, reads = (cid) => me.designer ? H.inScope(me, cid) : !!cid && H.mine(me, cid) && H.areaOk(me, 'briefs'), edits = (f) => me.designer && (f.id === 'start' ? !!me.owner : H.inScope(me, f.clientId));
  if (!me.designer && !me.clientId) return err(403, 'Not linked to a client'); if (!me.designer && M !== 'GET') return err(403, 'Only the studio can change forms');
  if (id === 'theme') { const cid = String(url.searchParams.get('client') || ''); if (!me.designer || (cid && !reads(cid))) return err(403, 'Not your client'); return json(await themeOf(env, url.origin, cid, THEMES.includes(url.searchParams.get('theme')) ? url.searchParams.get('theme') : 'light', H)); }
  if (id === 'new') { // Today: responses nobody at the studio has opened yet (briefs have their own panel there)
    if (!me.designer) return err(403, 'Studio only'); const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='fresp' AND deleted=0 AND updated > ? AND json_extract(data, '$.seen') = 0 ORDER BY updated DESC LIMIT 60").bind(Date.now() - 45 * DAY).all();
    return json({ responses: results.map(parse).filter((r) => r && reads(r.clientId)).slice(0, 20) }); }
  if (!id) {
    if (M === 'GET') { const only = url.searchParams.get('client'), rows = (await env.DB.prepare("SELECT path, data, updated FROM docs WHERE col='forms' AND deleted=0").all()).results.map((r) => ({ updated: r.updated, ...parse(r) }));
      if (me.designer && !me.scope && !rows.some((f) => f.id === 'start')) rows.push({ ...START, id: 'start', builtIn: true });
      const N = Object.fromEntries((await env.DB.prepare("SELECT json_extract(data,'$.form') f, COUNT(*) n, SUM(CASE WHEN json_extract(data,'$.seen') THEN 0 ELSE 1 END) fresh, MAX(json_extract(data,'$.at')) last FROM docs WHERE col='fresp' AND deleted=0 GROUP BY f").all()).results.map((r) => [r.f, r]));
      if (me.designer && !me.scope) { const b = await env.DB.prepare("SELECT COUNT(*) n, SUM(CASE WHEN json_extract(data,'$.seen') THEN 0 ELSE 1 END) fresh, MAX(json_extract(data,'$.at')) last FROM docs WHERE col='briefs' AND deleted=0").first(); N.start = b; }
      return json({ forms: rows.filter((f) => (f.id === 'start' ? me.designer && !me.scope : reads(f.clientId)) && (!only || f.clientId === only)).map((f) => ({ id: f.id, name: f.name, clientId: f.clientId || '', open: !!f.open, look: f.look, lang: f.lang, questions: f.fields.filter((x) => x.type !== 'heading').length, updated: f.updated || 0, n: (N[f.id] || {}).n || 0, ...(me.designer ? { fresh: (N[f.id] || {}).fresh || 0 } : {}), last: (N[f.id] || {}).last || '' })) }); }
    if (M !== 'POST') return err(405, 'Not allowed');
    const b = await req.json().catch(() => ({})), f = cleanForm({ ...b, open: false }, ''); if (!H.inScope(me, f.clientId)) return err(403, 'That client isn’t assigned to you'); if (f.clientId && !(await H.getDoc(env, 'clients/' + f.clientId))) return err(404, 'No such client');
    const nid = ((line(b.name, 100).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'form') + '-' + rnd(3)); return json({ id: nid, ...f, updated: await H.putDoc(env, 'forms/' + nid, f) }); }
  const f = await getForm(env, id, H); if (!f) return err(404, 'Form not found'); if (id === 'start' ? !me.designer || me.scope : !reads(f.clientId)) return err(403, 'Not your form');
  if (!act) {
    if (M === 'GET') { if (!me.designer) return json(publicDef(f)); const r = await env.DB.prepare("SELECT updated FROM docs WHERE path=? AND deleted=0").bind('forms/' + id).first(); return json({ ...f, updated: r ? r.updated : 0, theme_: await themeOf(env, url.origin, f.clientId, f.theme, H), auto: (await sitesOf(env, { ...f, sites: [] }, H)) }); }
    if (!edits(f)) return err(403, 'Only the studio owner can change this form');
    if (M === 'PUT') { const b = await req.json().catch(() => null); if (!b) return err(400, 'Bad form'); const next = cleanForm(b, id), r = await env.DB.prepare("SELECT updated FROM docs WHERE path=? AND deleted=0").bind('forms/' + id).first();
      if (r && b.base != null && +b.base !== r.updated) return err(409, 'Someone else saved this form while you had it open. Open it again to get their changes.');
      if (id !== 'start' && !H.inScope(me, next.clientId)) return err(403, 'That client isn’t assigned to you'); if (next.clientId && next.clientId !== f.clientId && !(await H.getDoc(env, 'clients/' + next.clientId))) return err(404, 'No such client');
      if (next.clientId !== (f.clientId || '') && (await responses(env, id, '', 1)).length) return err(409, 'This form already has responses, so it stays with this client. Copy it to use it for someone else.');
      if (id === 'start' && !(next.fields.some((x) => x.id === 'name') && next.fields.some((x) => x.id === 'email'))) return err(400, 'The project brief needs its Name and Email questions');
      if (next.open && !next.fields.some((x) => x.type !== 'heading')) return err(400, 'Add a question before opening the form'); return json({ ...next, id, updated: await H.putDoc(env, 'forms/' + id, next) }); }
    if (M === 'DELETE') { if (id !== 'start') { const all = (await env.DB.prepare("SELECT path FROM docs WHERE path > ? AND path < ? AND col='fresp' AND deleted=0").bind(`fresp/${id}--`, `fresp/${id}-.`).all()).results; if (all.length && +url.searchParams.get('responses') !== all.length) return json({ error: 'This form has responses', n: all.length }, 409); for (const r of all) await H.delDoc(env, r.path); }
      if (await H.getDoc(env, 'forms/' + id)) await H.delDoc(env, 'forms/' + id); return json({ ok: true }); } // "start" goes back to its original questions; its briefs stay
    return err(405, 'Not allowed'); }
  if (act === 'responses' && M === 'GET') { const n = 100, list = await responses(env, id, String(url.searchParams.get('before') || '').replace(/[^\w-]/g, ''), n); return json({ form: { id, name: f.name, lang: f.lang }, responses: list.map((r) => ({ id: r.id, at: r.at, page: r.page || '', answers: r.answers, ...(me.designer ? { seen: !!r.seen } : {}) })), more: list.length === n }); }
  if (act === 'csv' && M === 'GET') { const rows = []; for (let before = ''; rows.length < 10000;) { const p = await responses(env, id, before, 500); rows.push(...p); if (p.length < 500) break; before = p[p.length - 1].id; }
    return new Response(toCsv(f, rows, env.PUBLIC_ORIGIN || url.origin), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${id}-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } }); }
  if (!me.designer) return err(403, 'Only the studio can change forms');
  const rid = sub.replace(/[^\w-]/g, ''), own = id === 'start' ? 'briefs/' + rid : rid.startsWith(id + '--') ? 'fresp/' + rid : '';
  if (act === 'responses' && M === 'DELETE' && own) { if (!edits(f)) return err(403, 'Only the studio owner can delete these'); if (!(await H.getDoc(env, own))) return err(404, 'Already gone'); await H.delDoc(env, own); return json({ ok: true }); }
  if (act === 'seen' && M === 'POST') { const b = await req.json().catch(() => ({})); let n = 0; for (const x of (Array.isArray(b.ids) ? b.ids : []).slice(0, 100)) { const r = String(x).replace(/[^\w-]/g, ''), p = id === 'start' ? 'briefs/' + r : r.startsWith(id + '--') ? 'fresp/' + r : ''; const d = p && await H.getDoc(env, p); if (d && !d.data.seen) { await H.putDoc(env, p, { ...d.data, seen: true }); n++; } } return json({ ok: true, n }); }
  return err(404, 'Not found');
}
