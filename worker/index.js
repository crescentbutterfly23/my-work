import { STUDIO_PDFS, studioPdf } from './studio-pdfs.js';
import { dressCode } from './code-email.js';
import { cbCheckFile } from '../js/cb-filetype.mjs';
import { nasCheck, nextCursor } from './nas-check.js';
import { downAnswer, pauseRoute, planned, unreachable, upRoute } from './downtime.js';
import { workshopPerson } from './workshop-person.js';
import puppeteer from '@cloudflare/puppeteer';
import { connect } from 'cloudflare:sockets';
import { circleRoute, circleAdmin, studioMail, mailReady, useMailer } from './circle.js';
import { linkRoute, linkPreview, linkStats, cleanLinks, linkHandleOk, handleTaken } from './links.js';
import { formRoute, formsApi } from './forms.js';
import { moneyRoute, moneyExport, moneyFiles, moneyErase, saleRuleOk, saleRulesChanged, boardSales, invoiceReminders } from './money.js';
import { wpRoute } from './wordpress.js';
import { qrScan, qrRoute, qrExport, qrErase } from './qr.js';
import { academyRoute, academyTick, academyErase } from './academy.js';
import { samePage, inScript, cleanSaved, cleanCatalog, cleanWords } from './clean.js';
import { storageRoute, eraseRecords, eraseCollect, eraseStep, eraseContinue, driveNote } from './storage.js';
// Crescent Butterfly — my-work site on Cloudflare.
// The public site is plain static files (served without this Worker).
// This Worker only runs for /calendar/: it serves the calendar app, keeps data and uploads in D1, checks every
// request's Cloudflare Access login, proxies Buffer with a server-side key,
// and (when AUTO_POST is "on") posts approved posts to Buffer when they're due.

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const err = (s, m) => json({ error: m }, s);
const now = () => Date.now();
const BAR_V = '20270101a'; // bump when desk/bar.js changes so every page loads the same navigation

const lc = s => String(s || '').trim().toLowerCase();

/* ---------- database ---------- */
let ready = false;
async function init(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, col TEXT NOT NULL, client_id TEXT, data TEXT NOT NULL, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS docs_sync ON docs (updated)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS docs_col ON docs (col, client_id)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS media (key TEXT NOT NULL, part INTEGER NOT NULL, type TEXT, size INTEGER, data BLOB NOT NULL, PRIMARY KEY (key, part))`),
    // Social account connections. secret = encrypted access keys, never sent to any browser.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS connections (client_id TEXT NOT NULL, platform TEXT NOT NULL, info TEXT NOT NULL, secret TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (client_id, platform))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS auth (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0)`), // sign-in codes and the session key; never sent to a browser
    // Copy on the studio's own server (TerraMaster NAS): which uploads it already has, and the sync bookmark.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS nas_media (key TEXT PRIMARY KEY, at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS nas_only (key TEXT PRIMARY KEY, type TEXT, size INTEGER, at INTEGER NOT NULL)`), // big files kept only on the studio server
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS nas_state (k TEXT PRIMARY KEY, v TEXT NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS nas_move (key TEXT PRIMARY KEY, at INTEGER NOT NULL)`), // files of "TerraMaster only" clients still waiting to leave the cloud
    // Client activity log: who on a client's team (or the studio) viewed, downloaded or changed what. Shown to the client's main person.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS activity (client_id TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, act TEXT NOT NULL, what TEXT)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS activity_client ON activity (client_id, at)`),
    // Link page clicks: one row per client, link and day (no visitor data kept)
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS lclicks (client_id TEXT NOT NULL, bid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (client_id, bid, day))`),
  ]);
  ready = true;
}
const clientOf = (col, id, d) => col === 'strategy' ? (d.shared ? String(d.clientId || id.split('--')[0]) || null : null) : col === 'clients' || col === 'insights' || col === 'brand' || col === 'company' || col === 'restrict' || col === 'links' ? id : col === 'contracts' ? (d.status === 'sent' || d.status === 'signed' ? id : null) : col === 'invoices' ? (d.status && d.status !== 'draft' ? String(d.clientId || '') || null : null) : col === 'vproj' ? (d.template ? String(d.clientId || '') : null) : col === 'posts' || col === 'pnotes' || col === 'products' || col === 'events' || col === 'inbox' || col === 'tmpl' || col === 'msgs' || col === 'mread' || col === 'chats' || col === 'mtopics' || col === 'feedback' || col === 'mreact' || col === 'autos' || col === 'sreview' || col === 'dpins' || col === 'catalog' || col === 'forms' || col === 'fresp' ? String(d.clientId || '') : HUB_COLS.has(col) ? id.split('--')[0] : null;
const HUB_COLS = new Set(['hfiles', 'hboards']); // Business Hub docs are named <client>--<folder or board>, so the name says whose they are
async function getDoc(env, path) { const s = await serverRead(env, path); if (s !== undefined) return s; const r = await env.DB.prepare('SELECT data, client_id, deleted FROM docs WHERE path=?').bind(path).first(); return r && !r.deleted ? { data: JSON.parse(r.data), client_id: r.client_id } : null; }
async function putDoc(env, path, data) {
  const [col, id] = path.split('/'); const t = now();
  await serverWrite(env, { path, col, client_id: clientOf(col, id, data), data, updated: t, deleted: 0 }); // Server B: the studio server first, when this collection is switched on
  await env.DB.prepare('INSERT INTO docs (path,col,client_id,data,updated,deleted) VALUES (?,?,?,?,?,0) ON CONFLICT(path) DO UPDATE SET col=excluded.col, client_id=excluded.client_id, data=excluded.data, updated=excluded.updated, deleted=0')
    .bind(path, col, clientOf(col, id, data), JSON.stringify(data), t).run();
  return t;
}
async function delDoc(env, path) { const t0 = now(); await serverWrite(env, { path, col: path.split('/')[0], client_id: null, data: null, updated: t0, deleted: 1 }); await env.DB.prepare("UPDATE docs SET deleted=1, data='{}', updated=? WHERE path=?").bind(t0, path).run(); }

/* ---------- who is asking (Cloudflare Access) ---------- */
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
let certs = null, certsAt = 0;
async function accessEmail(req, env) {
  const ses = await sessionEmail(req, env); if (ses) return ses;
  if (!env.ACCESS_TEAM) return env.DEV_EMAIL ? lc(env.DEV_EMAIL) : null; // local dev only
  // Access adds this header on the protected path (calendar/*). Elsewhere on the
  // site (the desk) we read the same signed token from Access's cookie.
  const cookie = (req.headers.get('cookie') || '').match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  const tok = req.headers.get('cf-access-jwt-assertion') || (cookie && cookie[1]); if (!tok) return null;
  const [h, p, s] = tok.split('.'); if (!s) return null;
  const hdr = JSON.parse(new TextDecoder().decode(b64u(h))), pl = JSON.parse(new TextDecoder().decode(b64u(p)));
  const team = env.ACCESS_TEAM.includes('.') ? env.ACCESS_TEAM : env.ACCESS_TEAM + '.cloudflareaccess.com';
  if (!certs || now() - certsAt > 36e5) { certs = (await (await fetch(`https://${team}/cdn-cgi/access/certs`)).json()).keys || []; certsAt = now(); }
  const jwk = certs.find(k => k.kid === hdr.kid); if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), new TextEncoder().encode(h + '.' + p));
  // Signed by this team's own keys and issued by this team. ACCESS_AUD, if set,
  // additionally pins the token to one Access application.
  const aud = [].concat(pl.aud || []);
  if (!ok || pl.iss !== 'https://' + team || (env.ACCESS_AUD && !aud.includes(env.ACCESS_AUD)) || !pl.exp || pl.exp * 1000 < now()) return null;
  return lc(pl.email);
}
/* ---------- the studio's own email sign-in: a 6-digit code sent from the studio's Gmail, then a 30-day session cookie ---------- */
const SES = 'cb_s', SES_DAYS = 30, te = new TextEncoder();
const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sesKey(env) { await init(env); let r = await env.DB.prepare("SELECT v FROM auth WHERE k='key'").first();
  if (!r) { const v = hexOf(crypto.getRandomValues(new Uint8Array(32))); await env.DB.prepare("INSERT OR IGNORE INTO auth (k, v, exp) VALUES ('key', ?, 0)").bind(v).run(); r = await env.DB.prepare("SELECT v FROM auth WHERE k='key'").first(); }
  return crypto.subtle.importKey('raw', te.encode(r.v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); }
const mac = async (env, t) => hexOf(await crypto.subtle.sign('HMAC', await sesKey(env), te.encode(t)));
async function sessionEmail(req, env) { const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + SES + '=([^;]+)')); if (!m) return null;
  let ck = ''; try { ck = decodeURIComponent(m[1]); } catch (e) { return null; } const [body, sig] = ck.split('~'); if (!body || !sig) return null; const [email, exp, ver] = body.split('|'); if (!email || +exp < now()) return null;
  if (sig !== await mac(env, body)) return null; const r = await env.DB.prepare("SELECT v FROM auth WHERE k=?").bind('ver:' + email).first(); if (r && r.v !== ver) return null; // signed out everywhere
  return lc(email); }
async function sessionCookie(env, email) { const r = await env.DB.prepare("SELECT v FROM auth WHERE k=?").bind('ver:' + email).first(), ver = r ? r.v : '1', body = `${email}|${now() + SES_DAYS * 864e5}|${ver}`;
  return `${SES}=${encodeURIComponent(body + '~' + await mac(env, body))}; Path=/; Max-Age=${SES_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`; }
async function canSignIn(env, email) { if (await designerOf(env, email)) return true; const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col='clients' AND deleted=0").all();
  return results.some((r) => { try { return (JSON.parse(r.data).logins || []).map(lc).includes(email); } catch (e) { return false; } }); }
/* "no more than max in this much time": counted in the database in one step, so many requests at the same moment can't slip past it. True while still allowed. */
async function under(env, key, max, ms) { await init(env); const t = now();
  const r = await env.DB.prepare("INSERT INTO auth (k, v, exp, n) VALUES (?1, '', ?2, 1) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN exp < ?3 THEN 1 ELSE n + 1 END, exp = CASE WHEN exp < ?3 THEN ?2 ELSE exp END WHERE exp < ?3 OR n < ?4").bind(key, t + ms, t, max).run();
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM auth WHERE exp > 0 AND exp < ? AND (k LIKE 'sent:%' OR k LIKE 'signet:%' OR k LIKE 'pass:%')").bind(t).run(); // old counters
  return !!(r.meta && r.meta.changes); }
/* which internet connection a request comes from, kept only as a scrambled code */
async function netOf(req) { const ip = req.headers.get('cf-connecting-ip') || 'none', net = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
  return hexOf(await crypto.subtle.digest('SHA-256', te.encode('net|' + net))).slice(0, 24); }
/* Gmail over SMTP (port 465, TLS) with an app password: GMAIL_APP_PASSWORD secret, sender GMAIL_USER or the studio owner */
async function gmailSend(env, to, subject, text, html) {
  ({ text: text, html: html } = await dressCode(env, to, subject, text, html)); // sign-in codes get the branded look and news
  const user = lc(env.GMAIL_USER || owners(env)[0] || ''), pass = String(env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, ''); if (!user || !pass) throw new Error('Sign-in emails aren’t set up yet');
  const sock = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on' }), w = sock.writable.getWriter(), rd = sock.readable.getReader(), dec = new TextDecoder(); let buf = '';
  const reply = async () => { for (;;) { const lines = buf.split('\r\n'); for (let i = 0; i < lines.length - 1; i++) if (/^\d{3} /.test(lines[i])) { const out = lines.slice(0, i + 1).join('\n'); buf = lines.slice(i + 1).join('\r\n'); return out; }
      const { value, done } = await rd.read(); if (done) throw new Error('Gmail closed the connection'); buf += dec.decode(value); } };
  const cmd = async (c, ok) => { if (c != null) await w.write(te.encode(c + '\r\n')); const r = await reply(); if (!String(ok).split(',').includes(r.slice(0, 3))) throw new Error('Gmail said: ' + r.slice(0, 160)); return r; };
  const b64 = (x) => btoa(String.fromCharCode(...te.encode(x))), hdr = (x) => '=?UTF-8?B?' + b64(x) + '?=', bd = 'b' + hexOf(crypto.getRandomValues(new Uint8Array(8)));
  const name = (await teamDoc(env)).ownerName || 'Crescent Butterfly';
  try { await cmd(null, 220); await cmd('EHLO crescentbutterfly.studio', 250); await cmd('AUTH PLAIN ' + b64('\0' + user + '\0' + pass), 235); await cmd(`MAIL FROM:<${user}>`, 250); await cmd(`RCPT TO:<${to}>`, '250,251'); await cmd('DATA', 354);
    const wrap = (x) => b64(x).replace(/.{1,76}/g, '$&\r\n');
    const msg = [`From: ${hdr('Crescent Butterfly · ' + name)} <${user}>`, `To: <${to}>`, `Subject: ${hdr(subject)}`, `Date: ${new Date().toUTCString()}`, `Message-ID: <${hexOf(crypto.getRandomValues(new Uint8Array(12)))}@crescentbutterfly.studio>`, 'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${bd}"`, '',
      `--${bd}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(text), `--${bd}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(html), `--${bd}--`, ''].join('\r\n');
    await cmd(msg + '\r\n.', 250); await w.write(te.encode('QUIT\r\n')); } finally { try { await sock.close(); } catch (e) {} } }
useMailer(gmailSend); // Circle, @mention and server alert emails go out through the same Gmail as the sign-in codes
/* how an email looks: a client's brand (logo, colours, language) or the studio's own */
const slugOf = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
async function mailLook(env, origin, cid) { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col IN ('clients','brand') AND deleted=0").all(); const D = {}; for (const r of results) { try { D[r.path] = JSON.parse(r.data); } catch (e) {} }
  const ids = Object.keys(D).filter((p) => p.startsWith('clients/')).map((p) => p.slice(8)), studio = ids.find((i) => /crescent\s*butterfly/i.test(D['clients/' + i].client || '')), id = cid && D['clients/' + cid] ? cid : studio;
  const c = (id && D['clients/' + id]) || {}, b = (id && D['brand/' + id]) || {}, g = b.guide || {}, cols = (g.colors || b.colors || []).map((x) => x && x.hex).filter((h) => /^#[0-9a-f]{6}$/i.test(h || ''));
  const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const C = (a, z) => (Math.max(lum(a), lum(z)) + .05) / (Math.min(lum(a), lum(z)) + .05), sat = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); };
  const paper = cols.filter((h) => lum(h) > .7).sort((a, z) => lum(z) - lum(a))[0] || '#f4ece2', ink = cols.filter((h) => C(h, paper) >= 7).sort((a, z) => lum(a) - lum(z))[0] || '#14100f';
  const accent = cols.filter((h) => C(h, '#ffffff') >= 4.5 && h !== ink).sort((a, z) => sat(z) - sat(a))[0] || ink;
  const logos = g.logos || [], lg = logos.find((l) => l.bg && lum(/^#[0-9a-f]{6}$/i.test(l.bg) ? l.bg : '#ffffff') > .6) || logos[0] || (b.logo ? { url: b.logo } : null);
  let logo = ''; try { logo = lg && lg.url && !/\.svg(\?|$)/i.test(lg.url) ? await publicUrl(env, origin, lg.url) : ''; } catch (e) {}
  return { id, name: c.client || 'Crescent Butterfly', slug: cid && id !== studio ? slugOf(c.client || id) : '', es: g.lang === 'es', paper, ink, accent, logo }; }
const e2 = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function mailShell(L, inner, foot) { return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:${L.paper}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${L.paper}"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;font-family:Arial,Helvetica,sans-serif;color:#1d1a18"><tr><td style="padding:34px 32px 10px;text-align:center">${L.logo ? `<img src="${e2(L.logo)}" alt="${e2(L.name)}" style="max-width:200px;max-height:80px">` : `<div style="font:700 22px Georgia,serif;color:${L.ink}">${e2(L.name)}</div>`}</td></tr>
<tr><td style="padding:10px 32px 30px">${inner}</td></tr></table><p style="font:12px Arial,sans-serif;color:${L.ink};opacity:.6;margin:16px 0 0">${foot}</p></td></tr></table></body></html>`; }
async function sendInvite(env, origin, to, cid, team) {
  const L = await mailLook(env, origin, cid), es = team ? !!team.es : L.es, link = origin + (L.slug ? '/signin/' + L.slug : '/signin'), who = team ? (team.clients && team.clients.length ? (es ? 'para trabajar en ' : 'to work on ') + team.clients.join(', ') : (es ? 'al equipo del estudio' : 'to the studio team')) : '';
  const T = es ? { sub: team ? 'Te damos acceso al Studio de Crescent Butterfly' : `Tu panel de ${L.name} con Crescent Butterfly`, h: team ? 'Bienvenida al Studio' : 'Tu panel está listo', p: team ? `Te invitamos ${who}. Aquí tienes los pasos para entrar.` : 'Ahí ves tus publicaciones, tu guía de marca, mensajes, productos y documentos. Entrar es fácil, sin contraseñas:', b: 'Entrar', s: [['Abre tu enlace', 'Toca el botón de arriba (guárdalo en favoritos para la próxima vez).'], ['Escribe tu correo', `Usa este correo: <b>${e2(to)}</b>`], ['Escribe el código', 'Te llega un correo con un código de 6 dígitos. Escríbelo y listo. Si no lo ves, revisa spam.']], f: 'Te quedas conectada 30 días en ese dispositivo.' }
    : { sub: team ? 'Your access to the Crescent Butterfly Studio' : `Your ${L.name} dashboard with Crescent Butterfly`, h: team ? 'Welcome to the Studio' : 'Your dashboard is ready', p: team ? `You’ve been invited ${who}. Here’s how to sign in.` : 'It has your posts, brand guide, messages, products and documents. Signing in is easy, no passwords:', b: 'Sign in', s: [['Open your link', 'Tap the button above (bookmark it for next time).'], ['Type your email', `Use this email: <b>${e2(to)}</b>`], ['Type the code', 'You’ll get an email with a 6-digit code. Type it in and you’re in. Can’t see it? Check spam.']], f: 'You stay signed in for 30 days on that device.' };
  const steps = T.s.map(([a, b], i) => `<tr><td valign="top" style="padding:0 12px 14px 0;width:30px"><div style="width:28px;height:28px;border-radius:50%;background:${L.accent};color:#fff;font:700 14px/28px Arial,sans-serif;text-align:center">${i + 1}</div></td><td style="padding:0 0 14px;font-size:15px;line-height:1.45"><b style="color:${L.ink}">${a}</b><br><span style="color:#5d5550">${b}</span></td></tr>`).join('');
  const inner = `<h1 style="font:700 26px/1.2 Georgia,serif;color:${L.ink};margin:0 0 10px;text-align:center">${T.h}</h1><p style="font-size:16px;line-height:1.55;color:#5d5550;margin:0 0 22px;text-align:center">${T.p}</p>
<p style="text-align:center;margin:0 0 26px"><a href="${e2(link)}" style="display:inline-block;background:${L.accent};color:#ffffff;text-decoration:none;font:700 17px Arial,sans-serif;padding:15px 38px;border-radius:999px">${T.b}</a></p><table role="presentation" cellpadding="0" cellspacing="0" width="100%">${steps}</table>
<p style="font-size:13px;color:#8a817b;margin:8px 0 0;word-break:break-all">${es ? 'Tu enlace' : 'Your link'}: <a href="${e2(link)}" style="color:${L.accent}">${e2(link)}</a></p>`;
  const text = `${T.h}\n\n${T.p}\n\n${link}\n\n` + T.s.map(([a, b], i) => `${i + 1}. ${a}: ${b.replace(/<[^>]+>/g, '')}`).join('\n') + `\n\n${T.f}`;
  await gmailSend(env, to, T.sub, text, mailShell(L, inner, `${T.f} · ${e2(L.name)} · Crescent Butterfly`)); }

/* each sign-in code request also lands in the Studio inbox, in a thread under the studio's own client (only the owner sees it) */
async function signinNote(env, email, who, code) { try {
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all(); const st = results.find((r) => { try { return /crescent\s*butterfly/i.test(JSON.parse(r.data).client || ''); } catch (e) { return false; } }); if (!st) return;
  const cid = st.path.split('/')[1], at = new Date().toISOString(), id = cid + '-s' + hex(crypto.getRandomValues(new Uint8Array(8)));
  const text = code ? `🔑 Sign-in code ${code}\nFor ${email}${who ? ' (' + who + ')' : ''}\nIt works for 30 minutes. If their email is slow, you can pass it on.` : `🔑 Someone asked for a sign-in code with ${email}\nThis email isn’t on any client or team list, so no code was sent.`;
  await putDoc(env, 'chats/' + id, { clientId: cid, started: at, form: 'Sign-in code', name: who || email, email, msgs: [{ from: 'visitor', text, at }], unread: true, closed: false });
} catch (e) { console.log('signin note failed', e.message); } }
async function authRoute(req, env, url) { await init(env);
  const out = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  const o = req.headers.get('origin'); if (o && o !== url.origin) return out({ error: 'Not allowed' }, 403);
  let b = {}; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch (e) { return out({ error: 'Bad request' }, 400); }
  const email = lc(b.email); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out({ error: 'Check the email address.' }, 400);
  const K = 'otp:' + email, es = b.lang === 'es';
  const noAccess = () => out({ error: es ? 'Este correo no tiene acceso. Revisa que esté bien escrito o pide a Crescent Butterfly que te agregue.' : 'This email doesn’t have access. Check it for typos, or ask Crescent Butterfly to add you.' }, 403);
  if (url.pathname === '/auth/send') {
    // Unknown emails are told so. To keep anyone from trying lists of emails, a connection that sent 20 unknown ones waits an hour, whatever it types next.
    const many = () => out({ error: es ? 'Demasiados intentos. Espera una hora e inténtalo de nuevo.' : 'Too many tries. Wait an hour and try again.' }, 429), net = 'signet:' + await netOf(req), known = await canSignIn(env, email);
    const nr = await env.DB.prepare("SELECT exp, n FROM auth WHERE k=?").bind(net).first(); if (nr && nr.exp > now() && nr.n >= 20) return many();
    if (!known && !(await under(env, net, 20, 36e5))) return many();
    if (!(await under(env, 'sent:' + email, 5, 36e5))) return known ? out({ error: es ? 'Pediste demasiados códigos. Espera una hora e inténtalo de nuevo.' : 'Too many codes asked for. Wait an hour and try again.' }, 429) : noAccess();
    if (!known) { // the studio owner hears about it (at most 40 a day, so nobody can flood the inbox)
      if (await under(env, 'signet:notes', 40, 864e5)) { await env.DB.prepare("INSERT OR REPLACE INTO auth (k, v, exp, n) VALUES ('alert:signin', ?, ?, 0)").bind(JSON.stringify({ email: email.slice(0, 160), who: '', at: new Date().toISOString() }), now() + 30 * 6e4).run(); await signinNote(env, email.slice(0, 160), '', ''); notify(env, owners(env)); }
      return noAccess(); }
    { const dz = await designerOf(env, email); let who = dz ? 'designer' + (dz.name ? ' ' + dz.name : '') : '';
      if (!dz) { const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col='clients' AND deleted=0").all(); for (const r of results) { try { const d = JSON.parse(r.data); if ((d.logins || []).map(lc).includes(email)) { who = d.client || 'a client'; break; } } catch (e) {} } }
      if (!owners(env).includes(email)) { // tell the studio owner someone asked for a code (never the code itself)
        await env.DB.prepare("INSERT OR REPLACE INTO auth (k, v, exp, n) VALUES ('alert:signin', ?, ?, 0)").bind(JSON.stringify({ email, who, at: new Date().toISOString() }), now() + 30 * 6e4).run(); } }
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
    await env.DB.prepare("INSERT OR REPLACE INTO auth (k, v, exp, n) VALUES (?, ?, ?, 0)").bind(K, await mac(env, 'otp|' + email + '|' + code), now() + 30 * 6e4).run();
    if (!owners(env).includes(email)) { const al = await env.DB.prepare("SELECT v FROM auth WHERE k='alert:signin'").first(); if (al) { const v = JSON.parse(al.v); if (v.email === email) await env.DB.prepare("UPDATE auth SET v=? WHERE k='alert:signin'").bind(JSON.stringify({ ...v, code })).run(); await signinNote(env, email, v.who, code); } notify(env, owners(env)); } // the owner can pass the code on if they can't see their email
    const sub = es ? `Tu código para entrar: ${code}` : `Your sign-in code: ${code}`;
    const txt = es ? `Tu código para entrar a Crescent Butterfly es ${code}\n\nVence en 30 minutos. Si no lo pediste, ignora este correo.` : `Your Crescent Butterfly sign-in code is ${code}\n\nIt expires in 30 minutes. If you didn’t ask for it, you can ignore this email.`;
    let ccid = ''; if (!(await designerOf(env, email))) { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all(); for (const r of results) { try { if ((JSON.parse(r.data).logins || []).map(lc).includes(email)) { ccid = r.path.split('/')[1]; break; } } catch (e) {} } }
    const L = await mailLook(env, url.origin, ccid);
    const html = mailShell(L, `<p style="text-align:center;font-size:16px;color:#5d5550;margin:0 0 8px">${es ? 'Tu código para entrar' : 'Your sign-in code'}</p><p style="text-align:center;font:700 40px/1.2 'Courier New',monospace;letter-spacing:10px;color:${L.ink};margin:0 0 18px;background:${L.paper};border-radius:14px;padding:16px 0">${code}</p><p style="text-align:center;font-size:14px;line-height:1.5;color:#8a817b;margin:0">${es ? 'Escríbelo en la página donde lo pediste. Vence en 30 minutos.<br>Si no lo pediste, ignora este correo.' : 'Type it on the page where you asked for it. It expires in 30 minutes.<br>If you didn’t ask for it, you can ignore this email.'}</p>`, e2(L.name) + ' · Crescent Butterfly');
    try { await gmailSend(env, email, sub, txt, html); } catch (e) { console.log('sign-in email failed', e.message); return out({ error: es ? 'No pudimos enviar el código. Inténtalo de nuevo en un momento.' : 'We couldn’t send the code. Try again in a moment.' }, 502); }
    return out({ ok: true }); }
  if (url.pathname === '/auth/verify') {
    const code = String(b.code || '').replace(/\D/g, ''), row = await env.DB.prepare("SELECT v, exp FROM auth WHERE k=?").bind(K).first(), expired = () => out({ error: es ? 'El código venció. Pide uno nuevo.' : 'That code has expired. Ask for a new one.' }, 400);
    if (!row || row.exp < now()) return expired();
    const turn = await env.DB.prepare("UPDATE auth SET n=n+1 WHERE k=? AND v=? AND n<5").bind(K, row.v).run(); // the try is counted before the code is checked, so guesses sent all at once count too
    if (!turn.meta.changes) return out({ error: es ? 'Demasiados intentos. Pide un código nuevo.' : 'Too many tries. Ask for a new code.' }, 429);
    if (code.length !== 6 || row.v !== await mac(env, 'otp|' + email + '|' + code)) return out({ error: es ? 'Ese código no es correcto.' : 'That code isn’t right.' }, 400);
    if (!(await env.DB.prepare("DELETE FROM auth WHERE k=? AND v=?").bind(K, row.v).run()).meta.changes) return expired(); // a code works once
    if (!(await canSignIn(env, email))) return noAccess(); // taken off the list after the code was sent
    await env.DB.prepare("DELETE FROM auth WHERE k < 'otq' AND k > 'otp' AND exp < ?").bind(now()).run();
    return out({ ok: true }, 200, { 'set-cookie': await sessionCookie(env, email) }); }
  return out({ error: 'Not found' }, 404); }

/* ---------- the studio team: owners come from the DESIGNERS setting; other designers are added in the Studio (settings/team) ---------- */
const owners = (env) => String(env.DESIGNERS || '').split(',').map(lc).filter(Boolean);
async function teamDoc(env) { try { await init(env); const r = await env.DB.prepare("SELECT data FROM docs WHERE path='settings/team' AND deleted=0").first(); return r ? JSON.parse(r.data) : {}; } catch (e) { return {}; } }
async function team(env) { try { const t = await teamDoc(env); return (t.members || []).filter(m => m && m.email && m.active !== false).map(m => ({ ...m, email: lc(m.email) })); } catch (e) { return []; } }
async function designerOf(env, email) { if (!email) return null; if (owners(env).includes(email)) return { owner: true, name: (await teamDoc(env)).ownerName || '' }; const m = (await team(env)).find(x => x.email === email); return m ? { owner: false, name: m.name || '', clients: m.scoped ? (m.clients || []).map(String) : null } : null; }
/* ---------- TEST AS CLIENT (owner only, temporary — remove this block and its two uses to take it out) ----------
   A signed cookie, at most one hour, makes the owner act as one client on the client dashboard pages only
   (never on /desk/ Studio pages). Everything sent is still recorded with the owner's email. */
const TEST_COOKIE = 'cb_test_as';
async function testAs(req, env) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(TEST_COOKIE + '=([\\w-]+)\\.(\\d+)\\.([a-f0-9]+)')); if (!m || !env.MEDIA_SECRET) return null;
  const [, cid, exp, sig] = m; if (+exp < Date.now() || sig !== await sign(env, 'testas:' + cid + ':' + exp)) return null;
  let ref = ''; try { ref = new URL(req.headers.get('referer') || '').pathname; } catch (e) {}
  const page = new URL(req.url).pathname; const onHub = (p) => p.startsWith('/calendar/') && !p.startsWith('/calendar/api/');
  if (!(onHub(page) || (page.startsWith('/calendar/api/') && onHub(ref)))) return null;
  return (await getDoc(env, 'clients/' + cid)) ? cid : null;
}
async function testAsSet(env, me, body) {
  const cid = String((body && body.clientId) || '').replace(/[^\w-]/g, '');
  if (!cid) return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': `${TEST_COOKIE}=; Path=/calendar; Max-Age=0; HttpOnly; Secure; SameSite=Strict` } });
  if (!(await getDoc(env, 'clients/' + cid))) return err(404, 'No such client');
  const exp = Date.now() + 3600e3, v = `${cid}.${exp}.${await sign(env, 'testas:' + cid + ':' + exp)}`;
  return new Response(JSON.stringify({ ok: true, until: exp }), { headers: { 'content-type': 'application/json', 'set-cookie': `${TEST_COOKIE}=${v}; Path=/calendar; Max-Age=3600; HttpOnly; Secure; SameSite=Strict` } });
}
const WIDGET_AS = new WeakMap(); // internal requests made by the /w widget feed, signed in as the studio owner
const WHO = new WeakMap(); // one sign-in lookup per request, however many times a route asks
function whoami(req, env) {
  if (WIDGET_AS.has(req)) return Promise.resolve(WIDGET_AS.get(req));
  if (!WHO.has(req)) { const p = whoami1(req, env); WHO.set(req, p); p.catch(() => WHO.delete(req)); }
  return WHO.get(req);
}
/* Studio key: lets Claude (scripts/studio.mjs) upload files and save draft posts, insights and plans
   straight into the Studio, so client content never goes through the public GitHub repo.
   Set it once with: wrangler secret put STUDIO_API_KEY. No key set = this door stays shut. */
const API_COLS = new Set(['posts', 'pnotes', 'insights', 'strategy', 'cplan', 'htag', 'vproj', 'tmpl']); // tmpl: editable Workshop layers for a post's slides
async function apiKeyOk(req, env) {
  const k = req.headers.get('x-studio-key') || '', want = env.STUDIO_API_KEY || '';
  if (!k || want.length < 32) return false;
  const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([h(k), h(want)]); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0;
}
async function whoami1(req, env) {
  if (await apiKeyOk(req, env)) return { email: owners(env)[0] || 'studio', designer: true, owner: true, name: 'Claude (Studio key)', clientId: null, api: true };
  const email = await accessEmail(req, env); if (!email) return null;
  const dz = await designerOf(env, email);
  let rows = null; // the clients table, read once
  const clientRows = async () => rows || (rows = (await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all()).results);
  // a company can own several brands: brand clients point at it with "parent"; the company login reaches all of them
  const withBrands = async (m) => { const results = await clientRows();
    m.brands = results.filter((r) => { try { return JSON.parse(r.data).parent === m.clientId; } catch (e) { return false; } }).map((r) => r.path.split('/')[1]); m.ids = [m.clientId, ...m.brands]; return m; };
  if (dz && dz.owner) { const t = await testAs(req, env); if (t) { const tr = (await clientRows()).find((x) => x.path === 'clients/' + t); let hub = false, hubTrial = null, workshop = false; try { const td = JSON.parse(tr.data); hub = hubOn(td); hubTrial = hub && td.hubTrial || null; workshop = !!td.workshop; } catch (e) {} return withBrands({ email, designer: false, testing: true, clientId: t, by: email, hub, hubTrial, workshop }); } }
  if (dz && dz.clients) { const results = await clientRows(); const sc = new Set(dz.clients);
    for (const r of results) { try { if (sc.has(JSON.parse(r.data).parent)) sc.add(r.path.split('/')[1]); } catch (e) {} } // a company's brands come with it
    return { email, designer: true, owner: false, name: dz.name, clientId: null, scope: [...sc] }; }
  if (dz) return { email, designer: true, owner: dz.owner, name: dz.name, clientId: null };
  const results = await clientRows();
  for (const r of results) { let d; try { d = JSON.parse(r.data); } catch (e) { continue; } /* one damaged client row shouldn't lock every client out */ if ((d.logins || []).map(lc).includes(email)) { const pr = d.parent && results.find((x) => x.path === 'clients/' + d.parent); let hd = d; if (pr) { try { hd = JSON.parse(pr.data); } catch (e) {} } const hub = hubOn(hd), hubTrial = hub && hd.hubTrial || null;
    return withBrands({ email, designer: false, ...teamOf(d, email), clientId: pr ? d.parent : r.path.split('/')[1], hub, hubTrial, workshop: !!hd.workshop }); } }
  return { email, designer: false, clientId: null };
}

/* ---------- permissions ---------- */
/* client teams: each sign-in email can be the main person (sees everything) or a teammate who only opens some areas */
const AREAS = { posts: ['posts', 'pnotes', 'insights', 'autos', 'sreview', 'vproj', 'dpins', 'htag', 'cplan', 'strategy', 'inbox', 'dmauto', 'tmpl'], brand: ['brand', 'links'], products: ['products'], events: ['events'], catalog: ['catalog'], files: ['hfiles'], boards: ['hboards'], sales: [], finance: [] /* Business Hub sales and financials: their own table (worker/money.js) */, documents: ['contracts', 'invoices', 'briefs', 'company'], messages: ['msgs', 'mread', 'chats', 'mtopics', 'mreact'] };
const AREA_OF = Object.fromEntries(Object.entries(AREAS).flatMap(([a, cols]) => cols.map((c) => [c, a])));
// each client has one admin: the studio's main contact (d.admin, else the first sign-in). Everyone else is a team member, even with every area.
const adminOf = (d) => String(d.admin || (d.logins || [])[0] || '').toLowerCase();
const teamOf = (d, email) => { const p = (d.people || {})[email], lang = p && (p.lang === 'es' || p.lang === 'en') ? { lang: p.lang } : {};
  if (p && Array.isArray(p.areas)) return { areas: p.areas.filter((a) => AREAS[a]), name: p.name || '', ...lang };
  if (adminOf(d) && String(email).toLowerCase() !== adminOf(d)) return { areas: Object.keys(AREAS).filter((a) => a !== 'finance'), name: (p && p.name) || '', ...lang }; // Financials: only the main person, and whoever they pick
  return { name: (p && p.name) || '', ...lang }; };
const OWNER_COLS = new Set(['contracts', 'invoices']); // billing and contracts stay with the client's main person, whatever areas a teammate has
const areaOk = (me, col) => me.designer || !Array.isArray(me.areas) || (!OWNER_COLS.has(col) && (!AREA_OF[col] || me.areas.includes(AREA_OF[col])));
const isMain = (me) => !me.designer && !!me.clientId && !Array.isArray(me.areas); // the client's main person (owner of the account)
/* Business Hub files (add-on): one doc per folder, hfiles/<client>--<folder>. Each folder belongs to an area: 'owner' (Contracts, Invoices: main person only),
   'files' (their own folders) or another area such as brand or catalog. A teammate opens a folder only if they have its area. */
const HUB_AREAS = new Set(['owner', 'files', ...Object.keys(AREAS)]);
const folderOk = (me, d) => me.designer || !Array.isArray(me.areas) || (!!d && d.area !== 'owner' && me.areas.includes(HUB_AREAS.has(d.area) ? d.area : 'files'));
/* activity log: one row per thing someone did; repeats of the same thing by the same person within a while are folded into one */
const ACT_COL = { posts: 'a post', pnotes: 'a post note', brand: 'the brand guide', products: 'a product', events: 'an event', catalog: 'a catalog', contracts: 'the service agreement', invoices: 'an invoice', company: 'business details', restrict: 'content limits', autos: 'automations', msgs: 'messages', mtopics: 'a request', inbox: 'files sent', strategy: 'the strategy', clients: 'the account', insights: 'insights', tmpl: 'a template', sreview: 'a review', vproj: 'a video', hfiles: 'files', hboards: 'a board', links: 'the link page' };
async function logAct(env, cid, who, act, what, gapMin = 15) {
  if (!cid || !who) return; try { await init(env); const t = now(), w = String(what || '').slice(0, 120);
    const last = await env.DB.prepare('SELECT at FROM activity WHERE client_id=? AND who=? AND act=? AND what=? ORDER BY at DESC LIMIT 1').bind(cid, who, act, w).first();
    if (last && t - last.at < gapMin * 60000) return;
    await env.DB.prepare('INSERT INTO activity (client_id, at, who, act, what) VALUES (?,?,?,?,?)').bind(cid, t, who, act, w).run();
    if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM activity WHERE at < ?').bind(t - 400 * 864e5).run(); // keep about a year
  } catch (e) { console.log('activity log failed', e.message); } }
const COLS = ['htag', 'dmauto', 'dpins', 'strategy', 'cplan', 'restrict', 'clients', 'cinfo', 'brand', 'inbox', 'tmpl', 'msgs', 'mread', 'posts', 'pnotes', 'insights', 'settings', 'products', 'sites', 'wblocks', 'briefs', 'events', 'contracts', 'invoices', 'beta', 'company', 'chats', 'mtopics', 'feedback', 'tnotes', 'mreact', 'vproj', 'pushsubs', 'autos', 'pubpages', 'webconn', 'wlogic', 'webds', 'wver', 'sreview', 'pproj', 'dfiles', 'catalog', 'hfiles', 'hboards', 'links', 'tcols']; // links = the public link page (/l/<handle>) // products = a client's products & services; sites / wblocks = web builder pages and blocks (designer only) // brand = colors/fonts/logo/templates a client may read // cinfo = private client notes & brand assets (designer only)
const BRAND_COLS = new Set(['restrict', 'clients', 'brand', 'posts', 'pnotes', 'insights', 'tmpl', 'vproj', 'autos', 'sreview', 'products', 'events', 'links']); // what each brand keeps on its own; messages, invoices, documents stay with the company
const mine = (me, cid) => !!cid && (cid === me.clientId || (me.brands || []).includes(cid));
/* designers assigned to some clients only (Team page): which client a doc belongs to */
const ID_COLS = new Set(['clients', 'cinfo', 'brand', 'company', 'insights', 'restrict', 'webconn', 'wlogic', 'webds', 'links']);
const docClient = (path, d) => { const [col, id] = String(path).split('/'); if (ID_COLS.has(col)) return id; d = d || {}; return String(d.clientId || d.cid || (col === 'strategy' ? id.split('--')[0] : '') || '') || null; };
const inScope = (me, cid) => !me.scope || (!!cid && me.scope.includes(String(cid)));
const scopedSees = (me, r) => { if (r.path === 'settings/brushes' || r.path === 'settings/patterns' || r.path === 'settings/team') return true; let d = null; try { d = JSON.parse(r.data); } catch (e) {} return inScope(me, docClient(r.path, d)); };
// the Receipts folder while the client keeps Financials to themselves: not shown to the studio, also not while it tests as the client
const receiptsHidden = (me, row) => row.col === 'hfiles' && (!!me.designer || !!me.testing) && (() => { try { return !!((typeof row.data === 'string' ? JSON.parse(row.data) : row.data) || {}).noStudio; } catch (e) { return true; } })();
// only the studio owner, signed in: the widget key and the notes that hold people's sign-in codes (anyone else reading those could sign in as someone they aren't)
const PRIVATE_DOCS = new Set(['settings/widget', 'settings/_vapid']);
const codeNote = (row) => row.col === 'chats' && (() => { try { return ((typeof row.data === 'string' ? JSON.parse(row.data) : row.data) || {}).form === 'Sign-in code'; } catch (e) { return true; } })();
const ownerOnly = (me, row) => (!me.owner || !!me.api) && (PRIVATE_DOCS.has(row.path) || codeNote(row));
const visible = (me, row) => receiptsHidden(me, row) || ownerOnly(me, row) ? false : (me.designer && me.scope) ? scopedSees(me, row) : me.designer || (me.clientId && areaOk(me, row.col) && (row.client_id === me.clientId || (HUB_COLS.has(row.col) && String(row.path).startsWith(row.col + '/' + me.clientId + '--')) || ((me.brands || []).includes(row.client_id) && BRAND_COLS.has(row.col))) && row.col !== 'settings' && row.col !== 'dfiles' && row.col !== 'tcols' && (row.col !== 'hfiles' || (() => { try { return folderOk(me, typeof row.data === 'string' ? JSON.parse(row.data) : row.data); } catch (e) { return false; } })())); // dfiles = the studio's private files kept in a client's folder
// group chats (mtopics): members = the client's people in it (none listed = everyone on the team who has Messages); studio:false = the client's team only, the studio doesn't see it
const chatOut = (me, t) => !!t && (me.designer ? t.studio === false : Array.isArray(t.members) && t.members.length > 0 && !t.members.map(lc).includes(lc(me.email || '')));
const CLIENT_STATUS = ['Approved', 'Changes requested', 'For review'];
// Posts a client sees: from For review onward, plus posts they made themselves. Idea / Write / Design / Draft stay with the studio.
const CLIENT_SEES = ['For review', 'Changes requested', 'Approved', 'Scheduled', 'Published'];
const clientSeesPost = (d) => !!d && (d.by === 'client' || CLIENT_SEES.includes(d.status));

async function write(env, me, path, body, req) {
  const [col, id] = path.split('/');
  if (me.scope) { if (col === 'settings' || !inScope(me, docClient(path, body))) return err(403, 'That client isn’t assigned to you'); const old = await getDoc(env, path); if (old && !inScope(me, docClient(path, old.data))) return err(403, 'That client isn’t assigned to you'); }
  if (!COLS.includes(col) || !id || path.split('/').length !== 2) return err(400, 'Bad path');
  if (!areaOk(me, col)) return err(403, 'Your account doesn’t include this part of the dashboard. Ask the main person on your team.');
  if (PRIVATE_DOCS.has(path) && !me.owner) return err(403, 'Only the studio owner can change this');
  if (col === 'dfiles' && !me.designer) return err(403, 'Only the studio can keep files here');
  if (col === 'links') { // the link page: same rules for the studio and the client; the handle is the address, so it must be free
    if (!me.designer && !mine(me, id)) return err(403, 'Not yours');
    const lang = body && (body.lang === 'es' || body.lang === 'en') ? body.lang : undefined;
    body = { ...cleanLinks(body, id), ...(lang ? { lang } : {}), by: me.designer ? 'studio' : me.email };
    if (!me.designer) { const cur = await getDoc(env, path); body.custom = (cur && cur.data.custom) || ''; } // only the studio switches a page to a web builder design
    if (!linkHandleOk(body.handle)) return err(400, 'Pick an address: 2 to 30 lowercase letters, numbers or dashes');
    if (await handleTaken(env, body.handle, id)) return err(409, 'That address is taken. Try another.');
    return json({ updated: await putDoc(env, path, body) });
  }
  if (col === 'mtopics' && body && !body.no) { // every ticket gets a number (#0001…), kept when it's edited
    const cur0 = await getDoc(env, path); if (cur0 && cur0.data.no) body.no = cur0.data.no;
    else { const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col='mtopics'").all(); body.no = 1 + Math.max(0, ...results.map((r) => { try { return +JSON.parse(r.data).no || 0; } catch (e) { return 0; } })); }
  }
  if (me.designer) {
    if (path === 'settings/team' && !me.owner) return err(403, 'Only the studio owner can change the team');
    if (path === 'settings/cres' && me.scope) return err(403, 'Only the studio can teach Cres');
    if (col === 'mtopics' || col === 'msgs' || col === 'tnotes') { const tk = col === 'mtopics' ? path : body && body.topic && body.clientId ? 'mtopics/' + body.clientId + '-' + String(body.topic).replace(/[^\w-]/g, '') : '', t = tk ? await getDoc(env, tk) : null; if (t && t.data.studio === false) return err(403, 'That chat is just for the client’s team'); }
    if (col === 'mtopics' && body && !('assignee' in body)) body.assignee = owners(env)[0] || ''; // new tickets go to the owner for now
    if (col === 'msgs' && body && body.topic && body.clientId) { const tk = 'mtopics/' + body.clientId + '-' + String(body.topic).replace(/[^\w-]/g, ''), t = await getDoc(env, tk); if (t && (t.data.archived || t.data.archivedClient)) await putDoc(env, tk, { ...t.data, archived: false, archivedClient: false }); } // a new message brings an archived request back
    if (col === 'tcols') return json({ updated: await putDoc(env, path, cleanTcols(body, id, me)) });
    return json({ updated: await putDoc(env, path, body) });
  }
  if (!me.clientId) return err(403, 'Not linked to a client');
  body = col === 'catalog' ? cleanCatalog(body) : cleanSaved(body); // the Studio opens what clients save: nothing in it may run (clean.js)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return err(400, 'Nothing to save');
  if (col === 'posts') { // clients may only approve / request changes / comment — or make their own posts from templates
    const cur = await getDoc(env, path);
    // "Posted manually": a client may mark (or unmark) a platform as posted by hand on an approved post, e.g. a Story with stickers
    const manual = (d) => { if (!cur || !body || typeof body.published !== 'object' || !['Approved', 'Scheduled', 'Published'].includes(cur.data.status)) return null;
      const was = cur.data.published || {}, pub = { ...was }; let changed = false;
      for (const k of cur.data.platforms || []) { const n = body.published[k];
        if (n && n.mode === 'manual' && !was[k]) { pub[k] = { at: new Date().toISOString(), mode: 'manual', by: me.email }; changed = true; }
        else if (!n && was[k] && was[k].mode === 'manual') { delete pub[k]; changed = true; } }
      if (!changed) return null; const all = (cur.data.platforms || []).length && (cur.data.platforms || []).every((k) => pub[k]);
      return { ...d, published: pub, status: all ? 'Published' : d.status === 'Published' ? 'Approved' : d.status }; };
    const own = (!cur && body && body.by === 'client') || (cur && mine(me, cur.client_id) && cur.data.by === 'client' && !Object.keys(cur.data.published || {}).length);
    if (own && cur && mine(me, cur.client_id)) { const m = manual(cur.data); if (m) return json({ updated: await putDoc(env, path, m) }); }
    if (own) {
      const pc = cur ? cur.client_id : mine(me, body.clientId) ? body.clientId : me.clientId; // which brand the post belongs to
      const c = await getDoc(env, 'clients/' + pc);
      const self = !(c && c.data.selfPost === false); // the designer can switch this off per client
      const next = { ...body, id, clientId: pc, by: 'client', madeBy: me.email, published: cur ? cur.data.published || {} : {}, feedback: Array.isArray(body.feedback) ? body.feedback.slice(-200) : [] };
      if (!['Draft', 'For review', 'Approved', 'Changes requested'].includes(next.status)) next.status = 'Draft';
      if (next.status === 'Approved' && !self) next.status = 'For review';
      const studioLive = new Set(((cur && cur.data.media) || []).map((m) => m && m.live && m.live.html).filter(Boolean)); // live slides are pages the server draws: only ones already on the post stay
      if (Array.isArray(next.media)) next.media = next.media.map((m) => { if (!m || !m.live || studioLive.has(m.live.html)) return m; const { live, ...rest } = m; return rest; });
      return json({ updated: await putDoc(env, path, next) });
    }
    if (!cur || !mine(me, cur.client_id)) return err(403, 'Not your post');
    { const m = manual(cur.data); if (m) return json({ updated: await putDoc(env, path, m) }); }
    const next = { ...cur.data };
    if (CLIENT_STATUS.includes(body.status)) next.status = body.status;
    if (Array.isArray(body.feedback)) next.feedback = body.feedback.slice(-200).map(f => ({ ...f, byId: f.byId || me.email }));
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'sreview') { // website approval: the client comments, suggests text/photo/section changes, then requests changes or approves. Your page never changes from here.
    const cur = await getDoc(env, path);
    if (!cur || !mine(me, cur.client_id)) return err(403, 'Not yours');
    if (cur.data.status !== 'sent') return err(403, 'This review is closed. Ask your designer to send it again.');
    const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, n);
    const e = v => s(v, 60).replace(/[^\w:-]/g, '');
    const comments = (Array.isArray(body.comments) ? body.comments : []).slice(0, 200).map(c => ({ e: e(c.e), label: s(c.label, 120), text: s(c.text, 2000).trim(), at: s(c.at, 40) })).filter(c => c.text);
    const edits = (Array.isArray(body.edits) ? body.edits : []).slice(0, 300).map(x => x.kind === 'text' ? { kind: 'text', e: e(x.e), to: cleanWords(s(x.to, 8000)), fromText: s(x.fromText, 400), toText: s(x.toText, 400) }
      : x.kind === 'img' ? { kind: 'img', e: e(x.e), from: s(x.from, 600), to: /^(https?:|\/)/i.test(String(x.to || '')) ? s(x.to, 600) : '' }
      : x.kind === 'order' ? { kind: 'order', ids: (Array.isArray(x.ids) ? x.ids : []).slice(0, 100).map(e), names: (Array.isArray(x.names) ? x.names : []).slice(0, 100).map(n => s(n, 60)) } : null)
      .filter(x => x && (x.kind === 'order' ? x.ids.length : x.e && (x.kind !== 'img' || x.to)));
    const status = body.status === 'changes' || body.status === 'approved' ? body.status : 'sent';
    const next = { ...cur.data, comments, edits, note: s(body.note, 2000).trim(), by: me.email || '' };
    if (status !== 'sent') { next.status = status; next.submittedAt = new Date().toISOString(); notify(env, owners(env));
      const pg = s(cur.data.page, 80) || 'website', n = comments.length + edits.length; // a note in their messages, so it shows up with the rest
      await putDoc(env, 'msgs/m' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { clientId: me.clientId, from: 'client', channel: 'web', at: next.submittedAt, form: 'review', review: id, page: pg,
        text: status === 'approved' ? `Aprobé la página “${pg}”. / I approved the “${pg}” page.` : `Pedí ${n} cambio${n === 1 ? '' : 's'} en la página “${pg}”. / I requested ${n} change${n === 1 ? '' : 's'} on the “${pg}” page.` }); }
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'restrict') { // content limits a client sets for their own posts (no filming, no politics…); the planner follows them
    if (!mine(me, id)) return err(403, 'Not yours');
    const items = (Array.isArray(body.items) ? body.items : []).map((x) => String(x).slice(0, 40)).slice(0, 30);
    return json({ updated: await putDoc(env, path, { clientId: id, items, notes: String(body.notes || '').slice(0, 2000), updated: new Date().toISOString(), by: 'client' }) });
  }
  if (col === 'hfiles') { // Business Hub files: only clients with the add-on, only their own folders, only folders their role opens
    if (!me.hub) return err(403, 'Files are part of the Business Hub add-on. Ask your designer about it.');
    if (!id.startsWith(me.clientId + '--')) return err(403, 'Not yours');
    const cur = await getDoc(env, path); if (cur && !folderOk(me, cur.data)) return err(403, 'Only the main person on your team can change this folder');
    if (cur && body.first) return err(409, 'This folder already exists. Reload the page to see it.'); // a first-visit starter folder never replaces a real one
    const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
    const area = HUB_AREAS.has(body.area) ? body.area : 'files';
    if (!folderOk(me, { area }) || (cur && cur.data.area !== area && !isMain(me))) return err(403, 'Only the main person on your team can change who opens a folder');
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 3000).map((x) => ({ id: s(x.id, 40).replace(/[^\w-]/g, ''), name: s(x.name, 200) || 'Untitled', url: /^\/calendar\/(m\/[\w.-]+|[\w-]+\.html(\?[\w=&%.-]*)?(#[\w-]*)?)$/.test(String(x.url || '')) ? String(x.url) : '', type: s(x.type, 100), size: Math.max(0, +x.size || 0), at: s(x.at, 40), by: s(x.by, 160) })).filter((x) => x.id && x.url);
    const d = { clientId: me.clientId, name: s(body.name, 80) || 'Folder', parent: s(body.parent, 60).replace(/[^\w-]/g, ''), area, items, ...(cur && cur.data.noStudio ? { noStudio: true } : {}), ...(cur && cur.data.starter ? { starter: cur.data.starter } : body.starter && !cur ? { starter: s(body.starter, 20) } : {}), updated: new Date().toISOString(), by: me.email };
    return json({ updated: await putDoc(env, path, d) });
  }
  if (col === 'tcols') return err(403, 'The task board is for the studio only'); // studio task board columns: clients never write them
  if (col === 'hboards') { // Business Hub boards: groups of rows with typed columns, plus "when X, do Y" automations. Only clients with the add-on, only their own boards.
    if (!me.hub) return err(403, 'Boards are part of the Business Hub add-on. Ask your designer about it.');
    if (!id.startsWith(me.clientId + '--')) return err(403, 'Not yours');
    const cur = await getDoc(env, path), d = cleanBoard(body, me);
    if (cur && body.first) return err(409, 'This board already exists. Reload the page to see it.'); // same for the starter boards
    if (saleRulesChanged(cur && cur.data, d) && !saleRuleOk(me)) return err(403, 'Your account doesn’t include Sales, so you can’t turn on a rule that adds to it. Ask the main person on your team.');
    const r = json({ updated: await putDoc(env, path, { ...d, ...(cur && cur.data.fired ? { fired: cur.data.fired } : {}) }) });
    if (!me.testing) { const nyDay = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); // sales first and on its own: a mail problem must never lose a sale
      const p = Promise.all([boardSales(env, MONEY_H, me, me.clientId, id.slice(me.clientId.length + 2), cur ? cur.data : null, d, nyDay).catch((e) => console.log('board sale failed', e.message)), boardStatusRules(env, me.clientId, path, cur ? cur.data : null, d).catch((e) => console.log('board automation failed', e.message))]); if (env.__ctx) env.__ctx.waitUntil(p); else await p; }
    return r;
  }
  if (col === 'company') { // the client's own business contact details, used on their website and materials
    if (id !== me.clientId) return err(403, 'Not yours');
    const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n).trim();
    const d = { clientId: id, phone: s(body.phone, 40), email: s(body.email, 160), whatsapp: s(body.whatsapp, 40), address: s(body.address, 300), hours: s(body.hours, 300), updated: new Date().toISOString(), by: 'client' };
    if (!d.phone || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return err(400, 'Company phone and email are needed');
    return json({ updated: await putDoc(env, path, d) });
  }
  if (col === 'chats') { // website chats: the client can reply and mark read, never change what visitors wrote
    const cur = await getDoc(env, path);
    if (!cur || cur.client_id !== me.clientId) return err(403, 'Not yours');
    const old = cur.data.msgs || [], nw = Array.isArray(body.msgs) ? body.msgs : [];
    if (nw.length < old.length || nw.length > old.length + 5) return err(400, 'Bad reply');
    const add = nw.slice(old.length).map(m => ({ from: 'team', text: String(m.text || '').slice(0, 2000).trim(), at: new Date().toISOString(), by: me.email || '' })).filter(m => m.text);
    return json({ updated: await putDoc(env, path, { ...cur.data, msgs: [...old, ...add], unread: false, closed: !!body.closed }) });
  }
  if (col === 'autos') { // the client switches their own automations on or off
    if (!mine(me, id)) return err(403, 'Not yours');
    return json({ updated: await putDoc(env, path, { clientId: id, eventPosts: body.eventPosts === true, reminders: body.reminders === true, monthly: body.monthly === true, updated: new Date().toISOString(), by: me.email }) });
  }
  if (col === 'mreact') { // a reaction on a message: one per person per message, in their own thread
    const [mid, who] = id.split('--'); if (who !== 'client' || !mid) return err(403, 'Not yours');
    const msg = await getDoc(env, 'msgs/' + mid); if (!msg || msg.client_id !== me.clientId) return err(403, 'Not your message');
    const kind = ['eye', 'heart', 'like', 'dislike', 'haha', 'wow', 'question'].includes(body.kind) ? body.kind : '';
    return json({ updated: await putDoc(env, path, { clientId: me.clientId, msg: mid, who: 'client', name: '', kind, at: new Date().toISOString() }) });
  }
  if (col === 'feedback') { // feedback and bug reports about the tool, sent from the hub
    if (await getDoc(env, path)) return err(403, 'Already sent');
    const s = (v, n) => String(v == null ? '' : v).slice(0, n).trim(), text = s(body.text, 4000); if (!text) return err(400, 'Write what happened');
    notify(env, owners(env));
    return json({ updated: await putDoc(env, path, { clientId: me.clientId, by: me.email, at: new Date().toISOString(), status: 'new', type: ['bug', 'idea', 'other'].includes(body.type) ? body.type : 'other', text, page: s(body.page, 300), device: s(body.device, 200),
      files: (Array.isArray(body.files) ? body.files : []).slice(0, 5).map(f => ({ name: s(f.name, 200), url: s(f.url, 300), type: s(f.type, 100) })) }) });
  }
  if (col === 'mtopics') { // conversation topics inside a client's messages; a client can start one, not rename yours
    const cur = await getDoc(env, path);
    if (!id.startsWith(me.clientId + '-') || (cur && cur.client_id !== me.clientId)) return err(403, 'Not yours'); // one client's id can be the start of another's
    // group chats: who can be in one = the main person and teammates whose areas include Messages
    const cl = (await getDoc(env, 'clients/' + me.clientId)) || { data: {} }, P = cl.data.people || {}, team = (cl.data.logins || []).map(lc).filter((e) => !(P[e] && Array.isArray(P[e].areas)) || P[e].areas.includes('messages'));
    const memb = (v) => { if (!Array.isArray(v)) return undefined; const m = [...new Set(v.map((e) => lc(String(e))).filter((e) => team.includes(e)))]; if (m.length && !m.includes(lc(me.email || ''))) m.push(lc(me.email || '')); return m; };
    const nm = (v) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
    if (cur) {
      if (chatOut(me, cur.data)) return err(403, 'You aren’t in that chat');
      const n = { ...cur.data };
      if (body && typeof body.archivedClient === 'boolean') n.archivedClient = body.archivedClient; // a client can archive a request on their side
      if (body && typeof body.mute === 'boolean') { const mu = new Set((n.muted || []).map(lc)); body.mute ? mu.add(lc(me.email || '')) : mu.delete(lc(me.email || '')); n.muted = [...mu]; } // mute is per person
      if (cur.data.by === 'client' || cur.data.studio === false) { // a chat the client's team started: its members can rename it and change who's in it; the studio's requests keep their name
        if (body && nm(body.name)) n.name = nm(body.name);
        if (body && 'members' in body) { const m = memb(body.members); if (m) n.members = m; }
        if (body && typeof body.studio === 'boolean') n.studio = body.studio;
      }
      return json({ updated: await putDoc(env, path, n) });
    }
    const name = nm(body.name); if (!name) return err(400, 'Name the topic');
    const kind = ['request', 'strategy', 'website', 'team', 'chat'].includes(body.kind) ? body.kind : 'request', m = memb(body.members);
    return json({ updated: await putDoc(env, path, { clientId: me.clientId, name, by: 'client', byEmail: lc(me.email || ''), at: new Date().toISOString(), status: 'open', assignee: owners(env)[0] || '', no: body.no, kind, ...(m && m.length ? { members: m } : {}), ...(body.studio === false ? { studio: false } : {}) }) });
  }
  if (col === 'strategy') { // a client can remove a shared mockup from their own Documents; the studio's copy stays
    const cur = await getDoc(env, path);
    if (cur && cur.data.kind === 'mockup' && cur.data.shared && mine(me, cur.client_id) && body && typeof body.hiddenClient === 'boolean') {
      const updated = await putDoc(env, path, { ...cur.data, hiddenClient: body.hiddenClient });
      if (body.hiddenClient && cur.data.image) { // the picture is deleted once nothing uses it: not the studio's current one, not another copy the client still has
        const img = cur.data.image, j = cur.data.mockupJob ? await getDoc(env, 'mjobs/' + cur.data.mockupJob) : null;
        // look everywhere, not only Documents: the same picture may be in a post, a message, a catalog or a template
        const { results } = await env.DB.prepare("SELECT path, col, data FROM docs WHERE deleted=0 AND instr(data, ?) > 0").bind(img).all();
        const used = (j && j.data.docImage === img) || results.some((r) => { if (r.path === path || r.col === 'mjobs') return false; if (r.col !== 'strategy') return true; /* mjobs only lists where it was shared (checked above) */ try { const d = JSON.parse(r.data); return d.image === img && !(d.kind === 'mockup' && d.shareOf && d.hiddenClient); } catch (e) { return true; } });
        const k = String(img).match(/^\/calendar\/m\/([\w.-]+)$/);
        if (!used && k) { await env.DB.prepare('DELETE FROM media WHERE key=?').bind(k[1]).run(); await env.DB.prepare('DELETE FROM nas_media WHERE key=?').bind(k[1]).run();
          if (j) await putDoc(env, 'mjobs/' + cur.data.mockupJob, { ...j.data, sharedImages: (j.data.sharedImages || []).filter((u) => u !== img) }); }
      }
      return json({ updated });
    }
    return err(403, 'Only the studio can change documents');
  }
  if (col === 'msgs') { // message board: a client can send in their own thread, never edit
    if (await getDoc(env, path)) return err(403, 'Already sent');
    const next = { clientId: me.clientId, from: 'client', by: me.email, byName: String(me.name || '').slice(0, 80), at: new Date().toISOString(), channel: 'web', text: String(body.text || '').slice(0, 4000),
      files: (Array.isArray(body.files) ? body.files : []).slice(0, 10).map(f => ({ name: String(f.name || '').slice(0, 200), url: String(f.url || '').slice(0, 300), type: String(f.type || '').slice(0, 100) })) };
    const tp = String(body.topic || '').replace(/[^\w-]/g, '').slice(0, 40); if (tp) next.topic = tp;
    const rp = String(body.reply || '').replace(/[^\w-]/g, '').slice(0, 40); if (rp) next.reply = rp;
    if (!next.text.trim() && !next.files.length) return err(400, 'Empty message');
    const topicDoc = async () => { const t = tp ? await getDoc(env, 'mtopics/' + me.clientId + '-' + tp) : null; return t && t.client_id === me.clientId ? t : null; }; // only their own topics
    { const t0 = await topicDoc(); if (t0 && chatOut(me, t0.data)) return err(403, 'You aren’t in that chat'); if (!t0 || t0.data.studio !== false) notify(env, [(t0 && t0.data.assignee) || owners(env)[0]]); } // a team-only chat doesn't ping the studio
    if (tp) { const t = await topicDoc(); if (t && (t.data.status === 'done' || t.data.archived || t.data.archivedClient)) await putDoc(env, 'mtopics/' + me.clientId + '-' + tp, { ...t.data, status: t.data.status === 'done' ? 'open' : t.data.status, archived: false, archivedClient: false, ...(t.data.status === 'done' ? { reopenedAt: next.at } : {}) }); } // writing in a closed ticket opens it again
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'mread') { // "read up to" marker, one per client and side
    if (id !== me.clientId + '-client' && !id.startsWith(me.clientId + '-client-')) return err(403, 'Not yours');
    return json({ updated: await putDoc(env, path, { clientId: me.clientId, at: new Date().toISOString() }) });
  }
  if (col === 'inbox') { // files & wording a client sends the studio — they can add, not change
    if (await getDoc(env, path)) return err(403, 'Already sent');
    const next = { kind: body.kind === 'note' ? 'note' : 'file', clientId: me.clientId, by: me.email, at: new Date().toISOString(), name: String(body.name || '').slice(0, 200), text: String(body.text || '').slice(0, 5000), url: String(body.url || '').slice(0, 300), drive: String(body.drive || '').slice(0, 300), type: String(body.type || '').slice(0, 100), size: Number(body.size) || 0 };
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'catalog') { // a client's own print catalogs (Business → Catalogs)
    const cur = await getDoc(env, path); if (cur && !mine(me, cur.client_id)) return err(403, 'Not your catalog');
    const bc = cur ? cur.client_id : mine(me, body.clientId) ? body.clientId : me.clientId; if (JSON.stringify(body).length > 4e6) return err(413, 'This catalog is too big to save');
    return json({ updated: await putDoc(env, path, { ...body, id, clientId: bc, editedBy: me.email }) }); }
  if (col === 'products') { // a client keeps their own products & services list; the designer's private notes stay untouched
    const cur = await getDoc(env, path);
    if (cur && !mine(me, cur.client_id)) return err(403, 'Not your product');
    const bc = cur ? cur.client_id : mine(me, body.clientId) ? body.clientId : me.clientId;
    const s = (v, n) => String(v == null ? '' : v).slice(0, n);
    const next = { ...(cur ? cur.data : {}), clientEdit: { at: new Date().toISOString(), added: !cur }, clientId: bc, kind: body.kind === 'service' ? 'service' : 'product', name: s(body.name, 140), category: s(body.category, 80), price: s(body.price, 60), ribbon: s(body.ribbon, 40),
      description: s(body.description, 3000), options: s(body.options, 2000), link: /^https:\/\//.test(body.link || '') ? s(body.link, 300) : '', sku: s(body.sku, 60),
      status: body.status === 'archived' ? 'archived' : 'active', photos: (Array.isArray(body.photos) ? body.photos : []).slice(0, 200).map(f => ({ url: s(f.url, 300), name: s(f.name, 200) })),
      updated: new Date().toISOString(), by: me.email };
    if (!next.name.trim()) return err(400, 'Name needed');
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'events') { // a client keeps their own events list; the designer's private notes stay untouched
    const cur = await getDoc(env, path);
    if (cur && !mine(me, cur.client_id)) return err(403, 'Not your event');
    const bc = cur ? cur.client_id : mine(me, body.clientId) ? body.clientId : me.clientId;
    const s = (v, n) => String(v == null ? '' : v).slice(0, n), dt = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '', tm = (v) => /^\d{2}:\d{2}$/.test(v || '') ? v : '', url = (v) => /^https:\/\//.test(v || '') ? s(v, 300) : '';
    const next = { ...(cur ? cur.data : {}), clientEdit: { at: new Date().toISOString(), added: !cur }, clientId: bc, title: s(body.title, 140), type: s(body.type, 40), price: s(body.price, 60), date: dt(body.date), dateEnd: dt(body.dateEnd), start: tm(body.start), end: tm(body.end),
      place: s(body.place, 200), link: url(body.link), online: url(body.online), description: s(body.description, 3000), status: body.status === 'archived' ? 'archived' : 'active',
      photos: (Array.isArray(body.photos) ? body.photos : []).slice(0, 200).map(f => ({ url: s(f.url, 300), name: s(f.name, 200) })), updated: new Date().toISOString(), by: me.email };
    if (!next.title.trim()) return err(400, 'Name needed');
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'contracts') { // a client can only sign the agreement the studio sent them; the server records who, when and what
    if (id !== me.clientId) return err(403, 'Not yours');
    const cur = await getDoc(env, path);
    if (!cur || cur.data.status !== 'sent') return err(400, 'Nothing to sign');
    const name = String((body.sign && body.sign.name) || '').trim().slice(0, 140);
    if (!(body.sign && body.sign.agree === true) || name.length < 3) return err(400, 'Type your full name and tick that you agree');
    const ip = req ? (req.headers.get('cf-connecting-ip') || '') : '';
    const text = cur.data.text || '', digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
    const next = { ...cur.data, status: 'signed', signed: { name, email: me.email, at: new Date().toISOString(), textSha256: digest, ip: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.MEDIA_SECRET || 'c'))))).slice(0, 24) } };
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'dpins') { // comments a client pins on a document (strategy deck, content plan…): their own, with replies
    const cur = await getDoc(env, path); if ((cur && !mine(me, cur.client_id)) || !mine(me, body.clientId)) return err(403, 'Not yours');
    const clean = { clientId: body.clientId, doc: String(body.doc || '').slice(0, 120), x: +body.x || 0, y: +body.y || 0, text: String(body.text || '').slice(0, 2000), by: String(body.by || '').slice(0, 80), at: String(body.at || new Date().toISOString()),
      replies: (Array.isArray(body.replies) ? body.replies : []).slice(0, 100).map((r) => ({ text: String(r.text || '').slice(0, 2000), by: String(r.by || '').slice(0, 80), at: String(r.at || ''), studio: !!(r.studio && cur && (cur.data.replies || []).some((q) => q.at === r.at && q.studio)) })), done: !!body.done };
    return json({ updated: await putDoc(env, path, clean) });
  }
  if (col === 'pnotes') {
    const cur = await getDoc(env, path);
    if ((cur && !mine(me, cur.client_id)) || !mine(me, body.clientId)) return err(403, 'Not your client');
    return json({ updated: await putDoc(env, path, body) });
  }
  return err(403, 'Clients can’t change this');
}

/* ---------- media ---------- */
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sign(env, s) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.MEDIA_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(s))).slice(0, 40); }
const b64e = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// A public, non-expiring, unguessable link Buffer can fetch (only for /m/ uploads and /media/ seed files).
async function publicUrl(env, origin, url) {
  if (!env.MEDIA_SECRET) throw new Error('MEDIA_SECRET is not set');
  const u = new URL(url, origin + '/calendar/'); if (u.origin !== origin) return u.href;
  const p = u.pathname.replace(/^\/calendar\//, ''); if (!/^(m\/[\w.-]+|media\/[\w.-]+)$/.test(p)) return u.href;
  const ext = (p.match(/\.\w+$/) || [''])[0];
  return `${origin}/p/${b64e(p)}.${await sign(env, p)}${ext}`;
}
/* Sign-in welcome pages, outside the sign-in itself: /signin is the studio's (designers), /signin/<client> is each client's,
   dressed in their own brand. The button goes to the dashboard, where Cloudflare emails a one-time code. */
async function signinPage(req, env, url, slug) {
  await init(env); const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col IN ('clients','brand') AND deleted=0").all();
  const D = {}; for (const r of results) D[r.path] = JSON.parse(r.data);
  const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
  const clients = Object.entries(D).filter(([p]) => p.startsWith('clients/')).map(([p, d]) => ({ id: p.slice(8), ...d }));
  const studio = clients.find((c) => /crescent\s*butterfly/i.test(c.client || ''));
  const c = slug ? clients.find((x) => key(x.client) === key(slug) || x.id === slug) : studio;
  if (slug && !c) return new Response('Not found', { status: 404 });
  const b = (c && D['brand/' + c.id]) || {}, g = b.guide || {}, cols = (g.colors || b.colors || []).map((x) => x.hex).filter((h) => /^#[0-9a-f]{6}$/i.test(h || ''));
  const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const C = (a, z) => (Math.max(lum(a), lum(z)) + .05) / (Math.min(lum(a), lum(z)) + .05), sat = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); };
  const paper = cols.filter((h) => lum(h) > .7).sort((a, z) => lum(z) - lum(a))[0] || '#ffffff', ink = cols.filter((h) => C(h, paper) >= 7).sort((a, z) => lum(a) - lum(z))[0] || '#161616';
  const accent = cols.filter((h) => C(h, '#ffffff') >= 4.5 && h !== ink).sort((a, z) => sat(z) - sat(a))[0] || ink;
  const logos = g.logos || [], lg = logos.find((l) => l.bg && lum(/^#[0-9a-f]{6}$/i.test(l.bg) ? l.bg : '#ffffff') > .6) || logos[0] || (b.logo ? { url: b.logo } : null);
  const logo = lg && lg.url ? await publicUrl(env, url.origin, lg.url).catch(() => '') : '';
  const head = ((g.type || [])[0] || {}).name || 'Inter', body = ((g.type || [])[1] || (g.type || [])[0] || {}).name || 'Inter';
  const name = (c && c.client) || 'Crescent Butterfly', ck = ((req.headers.get('cookie') || '').match(/(?:^|;\s*)cb_lang=(es|en)/) || [])[1], es = ck ? ck === 'es' : g.lang === 'es', team = !slug; // a client's own choice from Settings (remembered in this browser) beats the brand guide
  const T = team ? { h: 'Studio sign-in', p: 'Enter your email and we’ll send you a one-time code. No passwords.', b: 'Send me a code', go: '/desk/' }
    : es ? { h: 'Bienvenido', p: 'Tu panel con Crescent Butterfly: publicaciones, marca, mensajes y documentos. Escribe tu correo y te enviaremos un código para entrar. Sin contraseñas.', b: 'Enviarme un código', go: '/calendar/home.html' }
    : { h: 'Welcome back', p: 'Your dashboard with Crescent Butterfly: posts, brand guide, messages and documents. Enter your email and we’ll send you a one-time code. No passwords.', b: 'Send me a code', go: '/calendar/home.html' };
  const e = (s) => String(s).replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
  const toQ = url.searchParams.get('to') || '', dest = samePage(toQ, url.origin, T.go), signedIn = !!(await sessionEmail(req, env));
  const L = es && !team ? { em: 'Tu correo', cd: 'Código de 6 dígitos', again: 'Usar otro correo o pedir otro código', sending: 'Enviando el código…', sent: 'Te enviamos un código a %. Revisa también la carpeta de spam.', go: 'Entrar', bad: 'Revisa el correo.', six: 'Escribe los 6 dígitos.', checking: 'Comprobando…', ok: 'Listo, entrando…' }
    : { em: 'Your email', cd: '6-digit code', again: 'Use another email or get a new code', sending: 'Sending your code…', sent: 'We sent a code to %. Check your spam folder too.', go: 'Sign in', bad: 'Check the email address.', six: 'Type all 6 digits.', checking: 'Checking…', ok: 'Done, signing you in…' };
  const fam = (f) => encodeURIComponent(f).replace(/%20/g, '+');
  const html = `<!DOCTYPE html><html lang="${es && !team ? 'es' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="${paper}"><meta name="robots" content="noindex"><title>${e(name)} · ${e(T.b)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${fam(head)}&display=swap"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${fam(body)}:wght@400;600&display=swap">
<style>*{box-sizing:border-box}html,body{margin:0;min-height:100%}body{min-height:100vh;display:grid;place-items:center;background:${paper};color:${ink};font-family:'${e(body)}',system-ui,sans-serif;padding:24px}
main{width:min(460px,100%);display:grid;gap:22px;justify-items:center;text-align:center}.lg{max-width:260px;max-height:120px;object-fit:contain}
h1{margin:8px 0 0;font-family:'${e(head)}',Georgia,serif;font-weight:400;font-size:clamp(34px,8vw,48px);line-height:1.05}p{margin:0;font-size:17px;line-height:1.55;opacity:.82}
.fm{display:grid;gap:12px;width:100%}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.fm input{width:100%;min-height:52px;padding:0 18px;border-radius:14px;border:1.5px solid ${ink}33;background:#fff;color:#161616;font:inherit;font-size:17px;text-align:center}.fm input:focus{outline:3px solid ${accent};outline-offset:1px}#cd{font-size:26px;letter-spacing:10px;font-variant-numeric:tabular-nums}
.ms{font-size:15px;min-height:1.4em}.lk{background:none;border:0;color:inherit;text-decoration:underline;font:inherit;font-size:14px;cursor:pointer;opacity:.75}button.go{display:inline-flex;justify-content:center;align-items:center;min-height:52px;border-radius:999px;background:${accent};color:#fff;font-weight:600;font-size:17px;width:100%;border:0;cursor:pointer;font-family:inherit}button.go:disabled{opacity:.6}
a.go{display:inline-flex;justify-content:center;align-items:center;min-height:52px;padding:0 34px;border-radius:999px;background:${accent};color:#fff;font-weight:600;font-size:17px;text-decoration:none;width:100%}a.go:focus-visible{outline:3px solid ${ink};outline-offset:3px}
small{font-size:13px;opacity:.6}</style></head><body><main>${logo ? `<img class="lg" src="${e(logo)}" alt="${e(name)}">` : `<b style="font-family:'${e(head)}';font-size:28px">${e(name)}</b>`}
<h1>${e(T.h)}</h1><p>${e(T.p)}</p>${signedIn ? `<a class="go" href="${e(dest)}">${es && !team ? 'Ir a mi panel' : 'Continue'}</a>` : `<link rel=stylesheet href="/js/signin-news.css?v=1"><script src="/js/signin-news.js?v=1" defer></script><form id="f" class="fm" novalidate><label for="em" class="sr">${L.em}</label><input id="em" type="email" autocomplete="email" inputmode="email" required placeholder="${L.em}" autocapitalize="off" spellcheck="false">
<div id="cw" hidden><label for="cd" class="sr">${L.cd}</label><input id="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="${L.cd}"></div>
<button class="go" id="bt" type="submit">${e(T.b)}</button><p id="ms" role="status" aria-live="polite" class="ms"></p><button type="button" id="again" class="lk" hidden>${L.again}</button></form>
<script>(function(){var f=document.getElementById('f'),em=document.getElementById('em'),cd=document.getElementById('cd'),cw=document.getElementById('cw'),bt=document.getElementById('bt'),ms=document.getElementById('ms'),ag=document.getElementById('again'),step=1,L=${inScript(L)};
function post(u,b){return fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.assign({lang:'${es && !team ? 'es' : 'en'}'},b))}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j;});});}
function send(){ms.textContent=L.sending;bt.disabled=true;return post('/auth/send',{email:em.value.trim()}).then(function(){step=2;cw.hidden=false;em.readOnly=true;bt.textContent=L.go;ms.textContent=L.sent.replace('%',em.value);ag.hidden=false;cd.focus();}).catch(function(x){ms.textContent=x.message;}).then(function(){bt.disabled=false;});}
f.onsubmit=function(ev){ev.preventDefault();if(step===1){if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(em.value.trim())){ms.textContent=L.bad;em.focus();return;}send();return;}
if(cd.value.replace(/\\D/g,'').length!==6){ms.textContent=L.six;cd.focus();return;}bt.disabled=true;ms.textContent=L.checking;post('/auth/verify',{email:em.value.trim(),code:cd.value}).then(function(){ms.textContent=L.ok;location.replace(${inScript(dest)});}).catch(function(x){ms.textContent=x.message;bt.disabled=false;cd.select();});};
cd.oninput=function(){if(cd.value.replace(/\\D/g,'').length===6)f.requestSubmit();};
ag.onclick=function(){step=1;em.readOnly=false;cw.hidden=true;cd.value='';ag.hidden=true;bt.textContent=${inScript(T.b)};ms.textContent='';em.focus();};})();</script>`}<small>${team ? 'Crescent Butterfly Studio' : (es ? 'Con ' : 'With ') + 'Crescent Butterfly'}</small></main></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
async function servePub(req, env, rest) {
  const m = rest.match(/^([\w-]+)\.([0-9a-f]{40})(\.\w+)?$/); if (!m) return err(404, 'Not found');
  const p = new TextDecoder().decode(b64u(m[1]));
  if (await sign(env, p) !== m[2]) return err(404, 'Not found');
  return p.startsWith('m/') ? serveMedia(env, p.slice(2)) : env.ASSETS.fetch(new Request(new URL('/calendar/' + p, req.url)));
}
// Uploads live in the database itself (no separate storage service needed),
// split into parts because one database row holds at most 2 MB.
const DRIVE_SUB = (k) => k === 'made' ? 'Made with templates' : k === 'product' ? 'Products' : k === 'event' ? 'Events' : 'Uploads';
const PART = 1900000, MAX_UPLOAD = 50 * 1024 * 1024;
async function putMedia(env, key, type, buf) {
  const bytes = new Uint8Array(buf), stmts = [];
  for (let i = 0, n = 0; i < bytes.length || n === 0; i += PART, n++) stmts.push(env.DB.prepare('INSERT INTO media (key, part, type, size, data) VALUES (?,?,?,?,?)').bind(key, n, type, bytes.length, bytes.slice(i, i + PART)));
  // Cloudflare caps what one call to the database may carry at 32 MiB (after its own encoding, which is about 3x the bytes),
  // so parts go in small batches. Ten parts at once made big files fail with "Serialized RPC arguments ... limited to 32MiB".
  for (let i = 0; i < stmts.length; i += MEDIA_BATCH) await env.DB.batch(stmts.slice(i, i + MEDIA_BATCH));
}
const MEDIA_BATCH = 2;
// read a file's parts a few at a time, for the same 32 MiB limit on what comes back
async function mediaParts(env, key) { const out = [];
  for (let from = 0; ; from += MEDIA_BATCH) { const { results } = await env.DB.prepare('SELECT part, type, data FROM media WHERE key=? AND part>=? AND part<? ORDER BY part').bind(key, from, from + MEDIA_BATCH).all();
    out.push(...results); if (results.length < MEDIA_BATCH) return out; } }
/* Big files (BIG_FILE and up) skip Cloudflare: they go straight to the studio server and are served from there.
   If the server is offline at upload time, the file is kept here and moved over (and removed here) by the next sync. */
const BIG_FILE = 8 * 1024 * 1024;
async function serveFromServer(env, key) {
  const row = await env.DB.prepare('SELECT type, size FROM nas_only WHERE key=?').bind(key).first(); if (!row || !env.SERVER || !env.SERVER_KEY) return err(404, 'Not found');
  let r; try { r = await nas(env, '/media/' + encodeURIComponent(key)); } catch (e) { r = null; }
  if (!r || !r.ok) return err(503, 'This file is on the studio server, which is offline right now. Try again when it’s back.');
  const h = { 'content-type': row.type || 'application/octet-stream', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' }; if (r.headers.get('content-length')) h['content-length'] = r.headers.get('content-length');
  if (row.type === 'application/pdf') h['content-disposition'] = 'inline'; else h['content-security-policy'] = "default-src 'none'; img-src data: blob: 'self'; style-src 'unsafe-inline'; font-src data:; sandbox";
  return new Response(r.body, { headers: h });
}
async function putOnServer(env, key, type, buf, dir) { if (!env.SERVER || !env.SERVER_KEY) return false;
  try { const r = await nas(env, '/media/' + encodeURIComponent(key) + (dir ? '?dir=' + encodeURIComponent(dir) : ''), { method: 'PUT', headers: { 'content-type': type || 'application/octet-stream' }, body: buf }); if (!r.ok) return false; } catch (e) { return false; }
  await env.DB.batch([env.DB.prepare('INSERT OR REPLACE INTO nas_only (key, type, size, at) VALUES (?,?,?,?)').bind(key, type, buf.byteLength, now()), env.DB.prepare('INSERT OR REPLACE INTO nas_media (key, at) VALUES (?, ?)').bind(key, now())]);
  return true; }
async function serveMedia(env, key) {
  const results = await mediaParts(env, key);
  if (!results.length) return serveFromServer(env, key);
  const parts = results.map(r => new Uint8Array(r.data)), size = parts.reduce((a, b) => a + b.length, 0), out = new Uint8Array(size);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  // a PDF opens in the browser's own viewer, which a sandboxed page can't use; PDFs here are made by the studio
  if (results[0].type === 'application/pdf') return new Response(out, { headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline', 'cache-control': 'private, max-age=86400', 'content-length': String(size), 'x-content-type-options': 'nosniff' } });
  // uploads never run scripts, even an SVG opened on its own
  return new Response(out, { headers: { 'content-type': results[0].type || 'application/octet-stream', 'cache-control': 'private, max-age=86400', 'content-length': String(size), 'content-security-policy': "default-src 'none'; img-src data: blob: 'self'; style-src 'unsafe-inline'; font-src data:; sandbox", 'x-content-type-options': 'nosniff' } });
}

/* ---------- Buffer ---------- */
async function gql(env, query, variables) {
  if (!env.BUFFER_TOKEN) throw new Error('BUFFER_TOKEN is not set on the server');
  const r = await fetch('https://api.buffer.com', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.BUFFER_TOKEN }, body: JSON.stringify({ query, variables }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.errors) throw new Error((d.errors && d.errors.map(e => e.message).join('; ')) || ('Buffer returned ' + r.status));
  return d.data;
}
async function bufferInput(env, origin, a) {
  const input = { channelId: String(a.channelId), schedulingType: 'automatic', text: a.text || '' };
  if (a.saveToDraft) { input.saveToDraft = true; input.mode = 'addToQueue'; } else { input.mode = a.mode || 'shareNow'; if (a.dueAt) input.dueAt = a.dueAt; }
  let assets = a.assets;
  if (assets && !Array.isArray(assets)) assets = [...(assets.images || []).map(x => ({ kind: 'image', url: x.url })), ...(assets.videos || []).map(x => ({ kind: 'video', url: x.url }))];
  if (Array.isArray(assets) && assets.length) {
    input.assets = [];
    for (const x of assets) {
      const kind = x.image ? 'image' : x.video ? 'video' : lc(x.kind || x.type) === 'video' ? 'video' : 'image';
      const url = await publicUrl(env, origin, (x.image || x.video || x).url);
      input.assets.push(kind === 'video' ? { video: { url } } : { image: { url } });
    }
  }
  if (a.metadata && Object.keys(a.metadata).length) input.metadata = a.metadata;
  return input;
}
const CREATE = `mutation CreatePost($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id status dueAt } } ... on MutationError { message } } }`;
async function createPost(env, origin, args) {
  const d = await gql(env, CREATE, { input: await bufferInput(env, origin, args) });
  const r = d.createPost || {}; if (!r.post) throw new Error(r.message || 'Buffer didn’t accept the post');
  return r;
}
async function bufferTool(env, origin, tool, args) {
  if (tool === 'get_account') return (await gql(env, 'query { account { organizations { id name } } }')).account;
  if (tool === 'list_channels') return gql(env, `query { channels(input: { organizationId: ${JSON.stringify(String(args.organizationId))} }) { id name displayName service avatar } }`);
  if (tool === 'create_post') return createPost(env, origin, args);
  throw new Error('Buffer stats aren’t connected in the Cloudflare version yet.');
}


/* ---------- direct posting: Instagram & Facebook (Meta) ----------
   Each client connects through Facebook's own sign-in page. We never see their
   password; Meta gives the server Page keys, which are stored encrypted and are
   never sent to any browser — the designer's included. */
const GRAPH = 'https://graph.facebook.com/v26.0';
const META_SCOPES = 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,instagram_manage_insights,instagram_manage_comments,instagram_manage_messages,pages_manage_metadata,business_management';
async function aesKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('connections:' + (env.TOKEN_KEY || env.MEDIA_SECRET || '')));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), new TextEncoder().encode(JSON.stringify(obj))));
  return b64e(String.fromCharCode(...iv)) + '.' + btoa(Array.from(ct, c => String.fromCharCode(c)).join(''));
}
async function unseal(env, s) {
  const [a, b] = s.split('.');
  const iv = b64u(a), ct = Uint8Array.from(atob(b), c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aesKey(env), ct)));
}
async function getConn(env, clientId, platform) {
  const r = await env.DB.prepare('SELECT info, secret FROM connections WHERE client_id=? AND platform=?').bind(clientId, platform).first();
  return r ? { info: JSON.parse(r.info), secret: await unseal(env, r.secret) } : null;
}
async function putConn(env, clientId, platform, info, secret) {
  await env.DB.prepare('INSERT INTO connections (client_id, platform, info, secret, updated) VALUES (?,?,?,?,?) ON CONFLICT(client_id, platform) DO UPDATE SET info=excluded.info, secret=excluded.secret, updated=excluded.updated')
    .bind(clientId, platform, JSON.stringify(info), await seal(env, secret), now()).run();
}
const IGRAPH = 'https://graph.instagram.com/v26.0';
const IG_SCOPES = 'instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights,instagram_business_manage_comments,instagram_business_manage_messages';
async function graph(path, params = {}, method = 'GET', base = GRAPH) {
  const u = new URL(base + path); let body;
  if (method === 'GET') Object.entries(params).forEach(([k, v]) => v != null && u.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v)));
  else { body = new URLSearchParams(); Object.entries(params).forEach(([k, v]) => v != null && body.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v))); }
  const r = await fetch(u, { method, body });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error((d.error && (d.error.error_user_msg || d.error.message)) || ('Meta returned ' + r.status));
  return d;
}
const canUseClient = (me, clientId) => me.designer || (me.clientId && mine(me, clientId));
async function signState(env, obj) { const s = b64e(JSON.stringify(obj)); return s + '.' + await sign(env, 'state:' + s); }
async function readState(env, st) { const [s, sig] = String(st || '').split('.'); if (!s || sig !== await sign(env, 'state:' + s)) return null; const o = JSON.parse(new TextDecoder().decode(b64u(s))); return o.exp > now() ? o : null; }

async function metaStart(env, me, url) {
  const clientId = url.searchParams.get('client') || '';
  // ?json=1: hand the sign-in address to the page, which opens it from script.
  // On iPhone/iPad a tapped facebook.com link jumps into the Facebook app (which can't finish
  // a website sign-in); opening it from script keeps it in the browser.
  const go = (u) => url.searchParams.get('json') ? json({ url: u }) : Response.redirect(u, 302);
  if (url.searchParams.get('via') === 'ig' && env.META_IG_CONFIG_ID && env.META_APP_ID && env.META_APP_SECRET) { // Meta's Unified Login: Instagram or Facebook sign-in, no Page needed
    if (!canUseClient(me, clientId)) return err(403, 'Not your client');
    const state = await signState(env, { c: clientId, e: me.email, uni: 1, exp: now() + 15 * 60e3 });
    const q = new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/connect/ig/callback', response_type: 'code', config_id: env.META_IG_CONFIG_ID, state });
    return go('https://www.facebook.com/v26.0/dialog/oauth?' + q);
  }
  if (url.searchParams.get('via') === 'ig') { // Instagram only: no Facebook account or Page needed
    if (!env.INSTAGRAM_APP_ID || !env.INSTAGRAM_APP_SECRET) return err(503, 'Instagram sign-in isn’t set up yet (INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET).');
    if (!canUseClient(me, clientId)) return err(403, 'Not your client');
    const state = await signState(env, { c: clientId, e: me.email, ig: 1, exp: now() + 15 * 60e3 });
    const q = new URLSearchParams({ client_id: env.INSTAGRAM_APP_ID, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/connect/ig/callback', response_type: 'code', scope: IG_SCOPES, state });
    return go('https://www.instagram.com/oauth/authorize?' + q);
  }
  if (!env.META_APP_ID || !env.META_APP_SECRET) return err(503, 'Instagram & Facebook posting isn’t set up yet (META_APP_ID / META_APP_SECRET).');
  if (!canUseClient(me, clientId)) return err(403, 'Not your client');
  const state = await signState(env, { c: clientId, e: me.email, exp: now() + 15 * 60e3 });
  const q = new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/connect/meta/callback', state, response_type: 'code' });
  if (env.META_CONFIG_ID) q.set('config_id', env.META_CONFIG_ID); else q.set('scope', META_SCOPES);
  return go('https://www.facebook.com/v26.0/dialog/oauth?' + q);
}
async function metaCallback(env, me, url) {
  const st = await readState(env, url.searchParams.get('state'));
  const back = (msg) => Response.redirect(env.PUBLIC_ORIGIN + '/calendar/settings.html?accounts=' + encodeURIComponent(msg || '') + (st ? '&client=' + encodeURIComponent(st.c) : ''), 302);
  if (!st || st.e !== me.email || !canUseClient(me, st.c)) return new Response('This connection link expired or belongs to someone else. Go back to the calendar and try again.', { status: 400 });
  if (url.searchParams.get('error')) return back('cancelled');
  try { return await (st.uni ? uniFinish : st.ig ? igFinish : metaFinish)(env, me, url, st, back); } catch (e) { return back('error:' + String(e.message || e).slice(0, 200)); }
}
async function metaFinish(env, me, url, st, back) {
  const short = await graph('/oauth/access_token', { client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/connect/meta/callback', code: url.searchParams.get('code') });
  const long = await graph('/oauth/access_token', { grant_type: 'fb_exchange_token', client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, fb_exchange_token: short.access_token });
  // Page keys made from a long-lived sign-in don't expire.
  const res = await graph('/me/accounts', { fields: 'id,name,access_token,picture{url},instagram_business_account{id,username,profile_picture_url,followers_count,media_count}', limit: 50, access_token: long.access_token });
  const pages = (res.data || []).map(p => ({ id: p.id, name: p.name, token: p.access_token, pic: p.picture && p.picture.data && p.picture.data.url, ig: p.instagram_business_account || null }));
  if (!pages.length) return back('no-pages');
  const pick = pages.find(p => p.ig) || pages[0];
  const info = { connected: true, at: new Date().toISOString(), by: me.email, pageId: pick.id, pages: pages.map(p => ({ id: p.id, name: p.name, pic: p.pic || '', ig: p.ig ? { id: p.ig.id, username: p.ig.username, pic: p.ig.profile_picture_url || '', followers: p.ig.followers_count, posts: p.ig.media_count } : null })) };
  await putConn(env, st.c, 'meta', info, { pages: pages.map(p => ({ id: p.id, token: p.token })) });
  return back('connected');
}
async function uniFinish(env, me, url, st, back) {
  const tok = await graph('/oauth/access_token', { client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/connect/ig/callback', code: url.searchParams.get('code') });
  const accs = await graph('/me/assigned_instagram_accounts', { fields: 'id,username,profile_picture_url,followers_count,media_count', access_token: tok.access_token });
  const a = (accs.data || [])[0]; if (!a) return back('no-instagram');
  const igId = String(a.id);
  const info = { connected: true, via: 'uni', at: new Date().toISOString(), by: me.email, pageId: 'ig', pages: [{ id: 'ig', name: '@' + (a.username || ''), pic: a.profile_picture_url || '', ig: { id: igId, username: a.username, pic: a.profile_picture_url || '', followers: a.followers_count, posts: a.media_count } }] };
  await putConn(env, st.c, 'meta', info, { uni: { token: tok.access_token, exp: tok.expires_in ? now() + tok.expires_in * 1000 : 0, at: now() } });
  return back('connected');
}
async function igFinish(env, me, url, st, back) {
  const r = await fetch('https://api.instagram.com/oauth/access_token', { method: 'POST', body: new URLSearchParams({ client_id: env.INSTAGRAM_APP_ID, client_secret: env.INSTAGRAM_APP_SECRET, grant_type: 'authorization_code', redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/connect/ig/callback', code: (url.searchParams.get('code') || '').replace(/#_$/, '') }) });
  const short = await r.json().catch(() => ({})); if (!short.access_token) throw new Error(short.error_message || 'Instagram didn’t give a key');
  const long = await graph('/access_token', { grant_type: 'ig_exchange_token', client_secret: env.INSTAGRAM_APP_SECRET, access_token: short.access_token }, 'GET', 'https://graph.instagram.com');
  const acc = await graph('/me', { fields: 'user_id,username,profile_picture_url,followers_count,media_count', access_token: long.access_token }, 'GET', IGRAPH);
  const igId = String(acc.user_id || acc.id);
  const info = { connected: true, via: 'ig', at: new Date().toISOString(), by: me.email, pageId: 'ig', pages: [{ id: 'ig', name: '@' + acc.username, pic: acc.profile_picture_url || '', ig: { id: igId, username: acc.username, pic: acc.profile_picture_url || '', followers: acc.followers_count, posts: acc.media_count } }] };
  await putConn(env, st.c, 'meta', info, { ig: { token: long.access_token, exp: now() + (long.expires_in || 5184000) * 1000, at: now() } });
  return back('connected');
}
async function igRefresh(env) { // Instagram keys last 60 days; renew them each week
  const { results } = await env.DB.prepare("SELECT client_id FROM connections WHERE platform='meta'").all();
  for (const { client_id } of results || []) { try {
    const c = await getConn(env, client_id, 'meta'); if (!c || c.info.via !== 'ig' || !c.secret.ig) continue;
    if (now() - (c.secret.ig.at || 0) < 7 * 864e5) continue;
    const t = await graph('/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: c.secret.ig.token }, 'GET', 'https://graph.instagram.com');
    c.secret.ig = { token: t.access_token, exp: now() + (t.expires_in || 5184000) * 1000, at: now() }; await putConn(env, client_id, 'meta', c.info, c.secret);
  } catch (e) { console.log('ig refresh failed', client_id, e.message); } }
}
function metaSummary(info) {
  if (!info) return { connected: false };
  const p = (info.pages || []).find(x => x.id === info.pageId) || (info.pages || [])[0] || {};
  return { connected: true, via: info.via || 'fb', at: info.at, by: info.by, pageId: info.pageId, page: { id: p.id, name: p.name, pic: p.pic }, ig: p.ig || null, pages: (info.pages || []).map(x => ({ id: x.id, name: x.name, ig: x.ig ? x.ig.username : null })) };
}
async function metaTarget(env, clientId) {
  const c = await getConn(env, clientId, 'meta'); if (!c) return null;
  if (c.info.via === 'uni') { const ig = c.info.pages[0].ig; return c.secret.uni ? { pageId: null, igId: ig.id, token: c.secret.uni.token, base: GRAPH } : null; }
  if (c.info.via === 'ig') { const ig = c.info.pages[0].ig; return c.secret.ig ? { pageId: null, igId: ig.id, token: c.secret.ig.token, base: IGRAPH } : null; }
  const page = (c.info.pages || []).find(x => x.id === c.info.pageId), key = (c.secret.pages || []).find(x => x.id === c.info.pageId);
  return page && key ? { pageId: page.id, igId: page.ig && page.ig.id, token: key.token } : null;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function igReady(id, token, base) { // Instagram processes every upload (photos, videos and the carousel itself) before it can be published
  for (let i = 0; i < 20; i++) { if (i) await sleep(i < 4 ? 1500 : 4000); const s = await graph('/' + id, { fields: 'status_code,status', access_token: token }, 'GET', base); if (s.status_code === 'FINISHED') return; if (s.status_code === 'ERROR') throw new Error('Instagram couldn’t process a photo or video: ' + (s.status || '')); }
  throw new Error('Instagram is still processing the video — it will be retried.');
}
async function postInstagram(env, origin, t, p) {
  if (!t.igId) throw new Error('No Instagram professional account is connected.');
  const media = await Promise.all((p.media || []).map(async m => ({ kind: m.kind, url: await publicUrl(env, origin, m.url) })));
  if (!media.length) throw new Error('Instagram needs a photo or video.');
  const B = t.base || GRAPH, tok = t.token, cap = p.caption || '', one = media.length === 1, story = p.fmt === 'story';
  const item = (m, extra) => m.kind === 'video' ? { media_type: story ? 'STORIES' : one && !extra ? 'REELS' : 'VIDEO', video_url: m.url } : { image_url: m.url, ...(story ? { media_type: 'STORIES' } : {}) };
  let id;
  // trial reels (p.trial): each video goes out on its own as a Reel shown only to non-followers first
  if (p.trial && !story && media.every((m) => m.kind === 'video')) {
    const grad = p.trial.graduation === 'SS_PERFORMANCE' ? 'SS_PERFORMANCE' : 'MANUAL', ids = [];
    for (const m of media.slice(0, 10)) {
      const c = await graph('/' + t.igId + '/media', { media_type: 'REELS', video_url: m.url, caption: cap, trial_params: { graduation_strategy: grad }, access_token: tok }, 'POST', B);
      await igReady(c.id, tok, B);
      let r; for (let i = 0; ; i++) { try { r = await graph('/' + t.igId + '/media_publish', { creation_id: c.id, access_token: tok }, 'POST', B); break; } catch (e) { if (i < 4 && /not ready|9007|2207027/i.test(String(e.message || e))) { await sleep(3000); continue; } throw e; } }
      ids.push(String(r.id));
    }
    return ids.join(',');
  }
  if (one || story) {
    const c = await graph('/' + t.igId + '/media', { ...item(media[0]), ...(story ? {} : { caption: cap }), ...(media[0].kind === 'video' && !story ? { share_to_feed: true } : {}), ...(media[0].kind === 'video' && !story && p.audio && p.audio.id && B === GRAPH ? { audio_configuration: { audio_id: String(p.audio.id), audio_volume: Math.min(100, Math.max(1, Math.round(p.audio.audioVol || 80))), video_volume: Math.min(100, Math.max(1, Math.round(p.audio.videoVol || 40))) } } : {}), access_token: tok }, 'POST', B);
    await igReady(c.id, tok, B); id = c.id;
  } else {
    const kids = [];
    for (const m of media.slice(0, 10)) { const c = await graph('/' + t.igId + '/media', { ...item(m, true), is_carousel_item: true, access_token: tok }, 'POST', B); kids.push(c.id); }
    for (const k of kids) await igReady(k, tok, B); // every slide must be ready before the carousel is made
    const c = await graph('/' + t.igId + '/media', { media_type: 'CAROUSEL', children: kids.join(','), caption: cap, access_token: tok }, 'POST', B); id = c.id;
    await igReady(id, tok, B);
  }
  let r; for (let i = 0; ; i++) { try { r = await graph('/' + t.igId + '/media_publish', { creation_id: id, access_token: tok }, 'POST', B); break; } catch (e) { if (i < 4 && /not ready|9007|2207027/i.test(String(e.message || e))) { await sleep(3000); continue; } throw e; } } // "not ready" right after processing: wait and try again
  return String(r.id);
}
async function postFacebook(env, origin, t, p) {
  if (!t.pageId) throw new Error('No Facebook Page is connected — this account is connected through Instagram only.');
  const tok = t.token, cap = p.caption || '', media = await Promise.all((p.media || []).map(async m => ({ kind: m.kind, url: await publicUrl(env, origin, m.url) })));
  if (p.fmt === 'story') throw new Error('Facebook stories can’t be posted automatically yet — post this one in the Facebook app.');
  if (!media.length) return String((await graph('/' + t.pageId + '/feed', { message: cap, access_token: tok }, 'POST')).id);
  if (media.length === 1 && media[0].kind === 'video') return String((await graph('/' + t.pageId + '/videos', { file_url: media[0].url, description: cap, access_token: tok }, 'POST')).id);
  if (media.length === 1) return String((await graph('/' + t.pageId + '/photos', { url: media[0].url, message: cap, access_token: tok }, 'POST')).post_id || '');
  const ids = [];
  for (const m of media.filter(m => m.kind !== 'video').slice(0, 10)) ids.push((await graph('/' + t.pageId + '/photos', { url: m.url, published: false, access_token: tok }, 'POST')).id);
  const body = { message: cap, access_token: tok }; ids.forEach((id, i) => body[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }));
  return String((await graph('/' + t.pageId + '/feed', body, 'POST')).id);
}
async function postDirect(env, origin, clientId, platform, p) {
  if (!['instagram', 'facebook'].includes(platform)) return null;
  const t = await metaTarget(env, clientId); if (!t) return null;
  return platform === 'instagram' ? postInstagram(env, origin, t, p) : postFacebook(env, origin, t, p);
}
async function metaStats(env, clientId) {
  const t = await metaTarget(env, clientId); if (!t || !t.igId) return null;
  const acc = await graph('/' + t.igId, { fields: 'username,name,biography,profile_picture_url,followers_count,follows_count,media_count', access_token: t.token }, 'GET', t.base || GRAPH);
  let media = { data: [] }, mediaErr = '';
  // every live post, newest first (paged by Instagram, capped at 300 so the free plan stays light)
  try { let after = '';
    for (let i = 0; i < 6; i++) { const pg = await graph('/' + t.igId + '/media', { fields: 'id,caption,media_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url', limit: 50, after: after || null, access_token: t.token }, 'GET', t.base || GRAPH);
      media.data.push(...(pg.data || [])); after = pg.paging && pg.paging.next && pg.paging.cursors && pg.paging.cursors.after; if (!after) break; }
  } catch (e) { mediaErr = String(e.message || e); }
  if (!media.data.length && !mediaErr && acc.media_count) { // some business tokens only return posts when asked through the account itself
    try { const r = await graph('/' + t.igId, { fields: 'media.limit(100){id,caption,media_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url}', access_token: t.token }, 'GET', t.base || GRAPH);
      media.data = (r.media && r.media.data) || []; } catch (e) { mediaErr = String(e.message || e); }
    if (!media.data.length && !mediaErr) mediaErr = `Instagram says this account has ${acc.media_count} posts but didn’t send them. Reconnect Instagram from Settings and make sure you approve access to posts.`; }
  // reach, saves, shares and views per post need the instagram_manage_insights permission; skipped quietly without it
  let insOk = true; const ins = media.data.slice(0, 30);
  for (let i = 0; i < ins.length && insOk; i += 6) await Promise.all(ins.slice(i, i + 6).map(async (m) => { if (!insOk) return;
    try { const r = await graph('/' + m.id + '/insights', { metric: 'reach,saved,shares,views', access_token: t.token }, 'GET', t.base || GRAPH); for (const x of r.data || []) m[x.name] = (x.values && x.values[0] && x.values[0].value) || x.total_value && x.total_value.value || 0; }
    catch (e) { if (/permission|scope|#10|#200/i.test(String(e.message))) insOk = false; } }));
  // account totals for the last 28 days (same permission)
  let totals = null;
  try { const until = Math.floor(Date.now() / 1000), since = until - 28 * 86400;
    const r = await graph('/' + t.igId + '/insights', { metric: 'reach,views,profile_views,accounts_engaged,total_interactions,follows_and_unfollows', period: 'day', metric_type: 'total_value', since, until, access_token: t.token }, 'GET', t.base || GRAPH);
    totals = {}; for (const x of r.data || []) totals[x.name] = (x.total_value && x.total_value.value) || 0; } catch (e) {}
  // stories: Instagram only lists the last 24 hours, so earlier ones are kept from previous fetches
  let stories = []; try { const prev = await getDoc(env, 'igstats/' + clientId); stories = (prev && prev.data && prev.data.stories) || []; } catch (e) {}
  try { const r = await graph('/' + t.igId + '/stories', { fields: 'id,media_type,media_url,thumbnail_url,permalink,timestamp', access_token: t.token }, 'GET', t.base || GRAPH);
    for (const x of r.data || []) { try { const q = await graph('/' + x.id + '/insights', { metric: 'reach,views,replies,shares,total_interactions,navigation', access_token: t.token }, 'GET', t.base || GRAPH); for (const m of q.data || []) x[m.name] = (m.values && m.values[0] && m.values[0].value) ?? (m.total_value && m.total_value.value) ?? 0; } catch (e) {}
      const i = stories.findIndex((y) => y.id === x.id); if (i >= 0) stories[i] = { ...stories[i], ...x }; else stories.unshift(x); }
    stories = stories.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, 60); } catch (e) {}
  const out = { account: acc, media: media.data, mediaErr, insights: insOk && ins.length > 0, totals, stories };
  // keep a copy in the database (designer-only 'igstats' doc) so Claude can read the numbers straight from the app
  await putDoc(env, 'igstats/' + clientId, { clientId, updated: new Date().toISOString(), ...out }).catch(() => {});
  return out;
}
/* Stay on the free plan: once a day, video copies on posts published 60+ days ago are moved to the
   studio's Google Drive and taken out of the database. Only when Drive is connected (nothing is ever
   deleted without a copy), only videos, and never a file another newer post still uses. */
async function mediaCleanup(env, force) {
  const h = new Date().getUTCHours(), m = new Date().getUTCMinutes(); if (!force && (h !== 9 || m < 10 || m >= 15)) return { skipped: true };
  const conn = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? await getConn(env, '_studio', 'gdrive').catch(() => null) : null;
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='posts' AND deleted=0").all();
  const posts = results.map(r => ({ path: r.path, p: JSON.parse(r.data) })), cut = Date.now() - 60 * 864e5, keyOf = (u) => (String(u || '').match(/^\/calendar\/m\/([\w.-]+)$/) || [])[1];
  const pubAt = (p) => { const t = Object.values(p.published || {}).map(v => v && Date.parse(v.at)).filter(Boolean); if (t.length) return Math.max(...t); return p.status === 'Published' && p.date ? Date.parse(p.date) : 0; };
  const keep = new Set(); for (const { p } of posts) { const a = pubAt(p); if (!a || a > cut) for (const x of p.media || []) { const k = keyOf(x.url); if (k) keep.add(k); } }
  const out = { moved: 0, bytes: 0, waiting: 0, waitingBytes: 0 };
  for (const { path, p } of posts) { const a = pubAt(p); if (!a || a > cut) continue;
    const vids = (p.media || []).filter(x => x && (x.kind === 'video' || /^video\//.test(x.type || '')) && keyOf(x.url) && !keep.has(keyOf(x.url))); if (!vids.length) continue;
    for (const v of vids) { const k = keyOf(v.url), row = await env.DB.prepare('SELECT type, size FROM media WHERE key=? AND part=0').bind(k).first(); if (!row) continue;
      if (await env.DB.prepare("SELECT 1 FROM docs WHERE deleted=0 AND col != 'posts' AND instr(data, ?) > 0 LIMIT 1").bind('/calendar/m/' + k).first()) continue; // still in a video project, template, message…
      if (!conn) { out.waiting++; out.waitingBytes += row.size || 0; continue; }
      const parts = await mediaParts(env, k); const buf = new Uint8Array(row.size); let o = 0; for (const r of parts) { const d = new Uint8Array(r.data); buf.set(d, o); o += d.length; }
      try { if (!(await driveBackup(env, p.clientId, 'Published videos', (p.title || 'video').replace(/[^\w -]+/g, '').slice(0, 60) + '-' + k, row.type || 'video/mp4', buf.buffer, k))) throw new Error('Drive is not connected'); } catch (e) { console.log('cleanup: drive copy failed, keeping', k, e.message); continue; }
      await env.DB.prepare('DELETE FROM media WHERE key=?').bind(k).run(); out.moved++; out.bytes += row.size || 0;
      p.media = (p.media || []).filter(x => x !== v); p.archivedMedia = [...(p.archivedMedia || []), { name: v.name || k, kind: 'video', size: row.size, at: new Date().toISOString(), where: 'Google Drive · Published videos' }]; }
    if (vids.some(v => !p.media.includes(v))) await putDoc(env, path, p); }
  if (out.moved) console.log('cleanup: moved', out.moved, 'videos,', Math.round(out.bytes / 1e6), 'MB');
  return out;
}
/* ---------- copy on the studio's server (TerraMaster NAS) ----------
   D1 stays the main copy. Every 15 minutes the cron sends the NAS whatever changed since last time,
   through the private tunnel link (Workers VPC binding SERVER). If the NAS is off, nothing breaks:
   the bookmark doesn't move and it catches up next time. Needs the SERVER binding and SERVER_KEY secret. */
const nasState = async (env, k) => { const r = await env.DB.prepare('SELECT v FROM nas_state WHERE k=?').bind(k).first(); return r ? JSON.parse(r.v) : null; };
const setNasState = (env, k, v) => env.DB.prepare('INSERT INTO nas_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, JSON.stringify(v)).run();
const nas = (env, path, init = {}) => env.SERVER.fetch('http://studio-store' + path, { ...init, headers: { ...(init.headers || {}), 'x-server-key': env.SERVER_KEY } });
/* ---------- Server B: chosen collections live on the studio server first, D1 keeps the backup copy ----------
   Off by default: settings/server = { cols: ['posts', ...] }, set by the owner from the TerraMaster line in the Studio.
   Writes go to the server first (3 s limit), then always to D1. If the server doesn't answer, D1 has the change and the
   15-minute copy above sends it later (the docs bookmark is the queue); until that catches up ("behind"), reads for those
   collections stay on D1 so nobody sees an older copy. Reads come from the server while it's caught up, else from D1. */
let srvCfg = null, srvCfgAt = 0;
async function serverCols(env) {
  if (!env.SERVER || !env.SERVER_KEY) return null;
  if (!srvCfg || Date.now() - srvCfgAt > 30000) {
    const [r, behind, health] = await Promise.all([env.DB.prepare("SELECT data FROM docs WHERE path='settings/server' AND deleted=0").first(), nasState(env, 'serverb_behind'), nasState(env, 'health')]);
    const c = r ? JSON.parse(r.data) : {};
    srvCfg = { cols: new Set(Array.isArray(c.cols) ? c.cols.filter((x) => COLS.includes(x) && !SERVER_NEVER.includes(x)) : []), behind: !!behind, lists: String((health || {}).version || '') >= '1.4.0' }; srvCfgAt = Date.now();
  }
  return srvCfg.cols.size ? srvCfg : null;
}
const SERVER_NEVER = ['settings', 'pushsubs', 'webconn']; // keys and sign-in links stay on Cloudflare only
const srvFetch = (env, path, init = {}, ms = 3000) => nas(env, path, { ...init, signal: AbortSignal.timeout(ms) });
async function serverWrite(env, doc) {
  const s = await serverCols(env); if (!s || !s.cols.has(doc.col)) return null;
  try { const r = await srvFetch(env, '/docs/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ docs: [doc] }) }); if (!r.ok) throw new Error('server ' + r.status); return true; }
  catch (e) { console.log('server write failed, kept in D1 for the next copy:', doc.path, e.message); if (!s.behind) { s.behind = true; await setNasState(env, 'serverb_behind', now()).catch(() => {}); } return false; }
}
async function serverRead(env, path) { // undefined = ask D1
  const s = await serverCols(env); if (!s || s.behind || !s.cols.has(path.split('/')[0])) return undefined;
  try { const r = await srvFetch(env, '/docs/' + path, {}, 2000); if (!r.ok) return undefined; const d = await r.json(); return d.deleted ? null : { data: d.data, client_id: d.client_id }; } catch (e) { return undefined; }
}
async function serverList(env, cols, since) { // the docs list for /api/docs, or null = ask D1
  const s = cols.length ? await serverCols(env) : null; if (!s || s.behind || !s.lists || !cols.every((c) => s.cols.has(c))) return null;
  try { const lists = await Promise.all(cols.map((c) => srvFetch(env, '/docs/' + c + '?since=' + since, {}, 4000).then((r) => { if (!r.ok) throw new Error('server ' + r.status); return r.json(); })));
    return lists.flatMap((l) => l.docs || []).filter((d) => since || !d.deleted); } catch (e) { console.log('server list failed, reading D1:', e.message); return null; }
}
async function nasSync(env) {
  if (!env.SERVER || !env.SERVER_KEY) return { skipped: 'not set up' };
  await init(env); const out = { docs: 0, media: 0 };
  try { // 1. is it up?
    const r = await nas(env, '/health'); const h = r.ok ? await r.json() : { ok: false, status: r.status };
    const prev = (await nasState(env, 'health')) || {};
    await setNasState(env, 'health', { ...h, ok: !!h.ok, checked: now(), lastOk: h.ok ? now() : prev.lastOk || null, freeBytes: h.freeBytes ?? prev.freeBytes, totalBytes: h.totalBytes ?? prev.totalBytes }); if (!h.ok) return { down: true, status: r.status };
  } catch (e) { const prev = (await nasState(env, 'health')) || {}; await setNasState(env, 'health', { ok: false, error: e.message, checked: now(), lastOk: prev.lastOk || null, freeBytes: prev.freeBytes, totalBytes: prev.totalBytes }); return { down: true }; }
  // 2. documents changed since the bookmark (never the push-notification key)
  const since = (await nasState(env, 'docs_cursor')) || 0, began = now();
  const { results } = await env.DB.prepare("SELECT path, col, client_id, data, updated, deleted FROM docs WHERE updated > ? AND path != 'settings/_vapid' ORDER BY updated LIMIT 200").bind(since).all();
  if (results.length) {
    const r = await nas(env, '/docs/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ docs: results.map(d => ({ ...d, data: d.deleted ? null : JSON.parse(d.data) })) }) });
    if (!r.ok) throw new Error('NAS docs ' + r.status);
    await setNasState(env, 'docs_cursor', nextCursor(results[results.length - 1].updated, began)); out.docs = results.length;
  }
  if (results.length < 200) await env.DB.prepare("DELETE FROM nas_state WHERE k='serverb_behind' AND CAST(v AS INTEGER) < ?").bind(began).run(); // caught up: Server B reads come from the server again
  // 3. uploads it doesn't have yet: up to 20 files / 60 MB per run (Workers have a memory and subrequest limit)
  // studio-store 1.1+ sorts them into "<Client>/<Kind>" folders; the first time it sees one, send everything again so the old flat copies move.
  const sorted = String(((await nasState(env, 'health')) || {}).version || '') >= '1.1.0';
  if (sorted && (await nasState(env, 'layout')) !== 2) { await env.DB.prepare('DELETE FROM nas_media').run(); await setNasState(env, 'layout', 2); }
  const KIND = { posts: 'Posts', brand: 'Brand', products: 'Products', events: 'Events', strategy: 'Strategy', contracts: 'Contracts', invoices: 'Invoices', tmpl: 'Templates', msgs: 'Messages', chats: 'Messages', catalog: 'Catalogs', clients: 'Profile', company: 'Profile', pubpages: 'Website', wver: 'Website', vproj: 'Videos', feedback: 'Feedback', inbox: 'Inbox' };
  const names = {}; if (sorted) for (const c of (await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all()).results) { try { names[c.path.split('/')[1]] = JSON.parse(c.data).client; } catch (e) {} }
  const clean = (s) => String(s || '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '').replace(/\s+/g, ' ').slice(0, 60);
  const dirOf = async (key) => { // which client and what kind of thing uses this upload
    const r = await env.DB.prepare("SELECT col, client_id FROM docs WHERE deleted=0 AND instr(data, ?) > 0 ORDER BY (client_id IS NULL), updated DESC LIMIT 1").bind(key).first();
    if (!r) return 'Unsorted'; const who = r.client_id ? clean(names[r.client_id]) || clean(r.client_id) || 'Client' : 'Studio';
    return who + '/' + (KIND[r.col] || clean(r.col.charAt(0).toUpperCase() + r.col.slice(1)) || 'Other'); };
  const { results: todo } = await env.DB.prepare('SELECT m.key, m.type, m.size FROM media m LEFT JOIN nas_media n ON n.key = m.key WHERE m.part = 0 AND n.key IS NULL LIMIT 20').all();
  let bytes = 0;
  for (const m of todo) {
    if (bytes && bytes + (m.size || 0) > 60e6) break; bytes += m.size || 0;
    const parts = await mediaParts(env, m.key);
    const buf = new Uint8Array(m.size || 0); let o = 0; for (const p of parts) { const d = new Uint8Array(p.data); buf.set(d, o); o += d.length; }
    const r = await nas(env, '/media/' + encodeURIComponent(m.key) + (sorted ? '?dir=' + encodeURIComponent(await dirOf(m.key)) : ''), { method: 'PUT', headers: { 'content-type': m.type || 'application/octet-stream' }, body: buf });
    if (!r.ok) throw new Error('NAS media ' + r.status);
    await env.DB.prepare('INSERT OR REPLACE INTO nas_media (key, at) VALUES (?, ?)').bind(m.key, now()).run(); out.media++;
    if ((m.size || 0) >= BIG_FILE) { await env.DB.prepare('INSERT OR REPLACE INTO nas_only (key, type, size, at) VALUES (?,?,?,?)').bind(m.key, m.type, m.size, now()).run(); await env.DB.prepare('DELETE FROM media WHERE key=?').bind(m.key).run(); out.moved = (out.moved || 0) + 1; } // big: the server's copy is now the only one
  }
  // 4. "TerraMaster only" clients: queue their files still in the cloud, then drop the cloud copy of every queued file the server now has
  for (const c of (await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0 AND instr(data, '\"nasOnly\":true') > 0").all()).results) {
    const cid = c.path.split('/')[1], keys = new Set();
    for (const d of (await env.DB.prepare("SELECT data FROM docs WHERE deleted=0 AND (client_id=? OR path LIKE ?) AND instr(data, 'm/') > 0").bind(cid, '%' + cid + '%').all()).results) for (const k of d.data.matchAll(/\/m\/([0-9a-f]{32}\.?\w*)/g)) keys.add(k[1]);
    for (const k of keys) await env.DB.prepare('INSERT OR IGNORE INTO nas_move (key, at) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM media WHERE key=? AND part=0)').bind(k, now(), k).run();
  }
  const { results: ready } = await env.DB.prepare('SELECT v.key, m.type, m.size FROM nas_move v JOIN nas_media n ON n.key = v.key LEFT JOIN media m ON m.key = v.key AND m.part = 0 LIMIT 50').all();
  for (const m of ready) {
    if (m.type != null) await env.DB.batch([env.DB.prepare('INSERT OR REPLACE INTO nas_only (key, type, size, at) VALUES (?,?,?,?)').bind(m.key, m.type, m.size, now()), env.DB.prepare('DELETE FROM media WHERE key=?').bind(m.key)]);
    await env.DB.prepare('DELETE FROM nas_move WHERE key=?').bind(m.key).run(); out.moved = (out.moved || 0) + 1;
  }
  await setNasState(env, 'last_sync', { at: now(), ...out });
  return out;
}
async function igSnapshots(env) { // once a day, refresh the saved Instagram numbers for every connected client
  const h = new Date().getUTCHours(), m = new Date().getUTCMinutes(); if (h !== 9 || m >= 5) return;
  const { results } = await env.DB.prepare("SELECT client_id FROM connections WHERE platform='meta'").all();
  for (const r of results) await metaStats(env, r.client_id).catch(() => {});
  await liveDaily(env).catch((e) => console.log('live slides failed', e && e.message));
}

/* ---------- Live slides ----------
   A media item with live.html (a full 1080×1350 page with {{followers}} in it) is redrawn with the account's
   real numbers: once a day while the post waits, and again right before it goes out (or its post-by-hand reminder).
   If the numbers can't be read or the browser is off, the last image stays, so the post never goes out broken. */
async function liveNumbers(env, clientId, fresh) {
  if (fresh) { try { const t = await metaTarget(env, clientId);
    if (t && t.igId) { const a = await graph('/' + t.igId, { fields: 'followers_count', access_token: t.token }, 'GET', t.base || GRAPH); if (a.followers_count != null) return { followers: a.followers_count }; } } catch (e) {} }
  const s = await getDoc(env, 'igstats/' + clientId), a = s && s.data && s.data.account;
  return a && a.followers_count != null ? { followers: a.followers_count } : null;
}
async function refreshLive(env, p, fresh) {
  const live = (p.media || []).filter((m) => m && m.live && m.live.html); if (!live.length || !env.BROWSER) return false;
  const n = await liveNumbers(env, p.clientId, fresh); if (!n) return false;
  let changed = false, browser;
  try {
    for (const m of live) {
      if (m.live.last && Object.keys(n).every((k) => m.live.last[k] === n[k])) continue;
      browser = browser || await puppeteer.launch(env.BROWSER); const pg = await browser.newPage();
      await pg.setViewport({ width: m.live.w || 1080, height: m.live.h || 1350 });
      const html = m.live.html.replace(/\{\{(\w+)\}\}/g, (all, k) => n[k] != null ? Number(n[k]).toLocaleString('en-US') : all);
      await pg.setContent(html, { waitUntil: 'networkidle0', timeout: 30000 }); await pg.evaluate(() => document.fonts.ready);
      const shot = await pg.screenshot({ type: 'jpeg', quality: 90 }); await pg.close();
      const k = hex(crypto.getRandomValues(new Uint8Array(16))) + '.jpg'; await putMedia(env, k, 'image/jpeg', shot);
      m.url = '/calendar/m/' + k; m.type = 'image/jpeg'; m.kind = 'image'; m.live.last = n; m.live.at = new Date().toISOString(); changed = true;
    }
  } catch (e) { console.log('live slide failed', e && e.message); }
  finally { try { browser && await browser.close(); } catch (e) {} }
  return changed;
}
async function liveDaily(env) {
  const t = new Date().toISOString(), to = new Date(Date.now() + 90 * 864e5).toISOString();
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='posts' AND deleted=0 AND json_extract(data,'$.status') != 'Published' AND json_extract(data,'$.dueAt') > ? AND json_extract(data,'$.dueAt') < ? AND instr(data, '\"live\"') > 0 LIMIT 10").bind(t, to).all();
  for (const r of results) { const p = JSON.parse(r.data); if (await refreshLive(env, p, false)) await putDoc(env, r.path, p); }
}

/* ---------- Google Drive backup (the studio's own Drive) ----------
   Scope drive.file: the app can only see files and folders it created itself. */
async function driveStart(env, me) {
  if (!me.designer) return err(403, 'Designer only');
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return err(503, 'Google Drive isn’t set up yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).');
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/drive/callback', response_type: 'code', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
    scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email', state: await signState(env, { e: me.email, exp: now() + 15 * 60e3 }) });
  return Response.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q, 302);
}
async function driveCallback(env, me, url) {
  const st = await readState(env, url.searchParams.get('state'));
  const back = m => Response.redirect(env.PUBLIC_ORIGIN + '/desk/clients.html?drive=' + encodeURIComponent(m), 302);
  if (!st || st.e !== me.email || !me.designer) return new Response('This link expired. Go back to Clients and try again.', { status: 400 });
  if (url.searchParams.get('error')) return back('cancelled');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: env.PUBLIC_ORIGIN + '/calendar/api/drive/callback', grant_type: 'authorization_code' }) });
  const t = await r.json(); if (!t.refresh_token) return back('error:' + (t.error_description || t.error || 'no refresh key'));
  let email = ''; try { email = (await (await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { authorization: 'Bearer ' + t.access_token } })).json()).email || ''; } catch (e) {}
  await putConn(env, '_studio', 'gdrive', { at: new Date().toISOString(), email, folders: {} }, { refresh: t.refresh_token });
  return back('connected');
}
async function driveToken(env, c) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: c.secret.refresh, grant_type: 'refresh_token' }) });
  const t = await r.json(); if (!t.access_token) throw new Error(t.error_description || 'Google Drive refused the key'); return t.access_token;
}
async function driveFolder(tok, name, parent) {
  const H = { authorization: 'Bearer ' + tok };
  const q = `name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false and '${parent || 'root'}' in parents`;
  const f = await (await fetch('https://www.googleapis.com/drive/v3/files?fields=files(id)&q=' + encodeURIComponent(q), { headers: H })).json();
  if (f.files && f.files[0]) return f.files[0].id;
  const c = await (await fetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent || 'root'] }) })).json();
  if (!c.id) throw new Error('Couldn’t make Drive folder ' + name); return c.id;
}
async function driveFolderFor(env, c, tok, clientId, sub) {
  const cl = await getDoc(env, 'clients/' + clientId), cname = ((cl && cl.data.client) || clientId).replace(/[\/\\]/g, '-');
  const k = cname + '/' + sub; let folder = (c.info.folders || {})[k];
  if (!folder) { const root = await driveFolder(tok, 'Crescent Butterfly'), all = await driveFolder(tok, 'Clients', root), one = await driveFolder(tok, cname, all); folder = await driveFolder(tok, sub, one); c.info.folders = { ...(c.info.folders || {}), [k]: folder }; await putConn(env, '_studio', 'gdrive', c.info, c.secret); }
  return folder;
}
async function driveSession(env, clientId, sub, name, type, size, origin) {
  const c = env.GOOGLE_CLIENT_ID && await getConn(env, '_studio', 'gdrive'); if (!c) throw new Error('drive-off');
  const tok = await driveToken(env, c), folder = await driveFolderFor(env, c, tok, clientId, sub);
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', 'x-upload-content-type': type, ...(size ? { 'x-upload-content-length': String(size) } : {}), origin }, body: JSON.stringify({ name: new Date().toISOString().slice(0, 10) + ' ' + name, parents: [folder] }) });
  const loc = r.headers.get('location'); if (!loc) throw new Error('Google Drive didn’t accept the upload (' + r.status + ')'); return { upload: loc };
}
const MONEY_H = { json, err, getDoc, putDoc, logAct, isMain, inScope, teamOf, adminOf }; // what worker/money.js needs from here
const STORE_H = { nas: (...a) => nas(...a), getDoc, putDoc, delDoc, getConn, driveToken, json, err, dbSize: (env) => dbSize(env), dbLimit: () => DB_LIMIT }; // what worker/storage.js needs from here
async function driveBackup(env, clientId, sub, name, type, buf, key) { // key = the upload it's a copy of, noted so "Delete my data" can remove the copy too
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return;
  const c = await getConn(env, '_studio', 'gdrive'); if (!c) return;
  const tok = await driveToken(env, c), folder = await driveFolderFor(env, c, tok, clientId, sub);
  const init = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', 'x-upload-content-type': type }, body: JSON.stringify({ name: new Date().toISOString().slice(0, 10) + ' ' + name, parents: [folder] }) });
  const loc = init.headers.get('location'); if (!loc) throw new Error('Drive upload didn’t start (' + init.status + ')');
  const up = await fetch(loc, { method: 'PUT', headers: { 'content-type': type }, body: buf }); if (!up.ok) throw new Error('Drive upload failed (' + up.status + ')');
  if (key) { try { await driveNote(env, (await up.json()).id, key, clientId); } catch (e) { console.log('drive copy not noted', e.message); } }
  return true;
}

/* ---------- auto-posting (cron) ---------- */
function metaFor(p, svc) {
  const vid = (p.media || []).some(m => m.kind === 'video'), one = (p.media || []).length === 1, st = p.fmt === 'story';
  if (svc === 'instagram') return { instagram: st ? { type: 'story' } : { type: vid && one ? 'reel' : 'post', shouldShareToFeed: true } };
  if (svc === 'facebook') return { facebook: { type: st ? 'story' : vid && one ? 'reel' : 'post' } };
  if (svc === 'youtube' && p.title) return { youtube: { title: p.title } };
  if (svc === 'pinterest' && p.title) return { pinterest: { title: p.title } };
  return null;
}
/* Stories with a link, question, poll or other sticker: Instagram only lets its own app add those,
   so when one is due the person who posts gets a message with the image and the sticker text ready. */
const STK_NAME = { link: 'link', question: 'question', poll: 'poll', countdown: 'countdown', tag: 'mention' };
const hasSticker = p => !!(p && p.stk && p.stk.type && p.stk.type !== 'none');
// A Story whose own text asks for a sticker or a reshare (even with no sticker picked) can't go out through the API either
const handText = p => [p.caption, p.graphicText, p.script, p.plan && p.plan.brief].filter(Boolean).join(' ');
const needsSticker = p => hasSticker(p) || !!(p && p.fmt === 'story' && /sticker|reshare|\[poll|\[question/i.test(handText(p)));
// A sound to add from the app's music library (e.g. "Try 'Chan Chan'…"); "…or none" means it's optional, so the post can still go out by itself
const musicText = p => (p && (p.music || (p.plan && p.plan.music))) || '';
const needsAudio = p => { const m = musicText(p).trim(); return !!m && !/\bor none\b|\bno (music|audio|sound)\b|already (in|on) the (video|clip)/i.test(m); };
const needsHand = p => needsSticker(p) || needsAudio(p);
const stkGuess = p => { if (hasSticker(p)) return STK_NAME[p.stk.type] || 'sticker'; const t = [p.caption, p.graphicText, p.plan && p.plan.brief].filter(Boolean).join(' '), m = t.match(/\b(poll|question|countdown|link)\b(?= sticker| box|:)|\[(poll|question|countdown|link)\b/i) || t.match(/\b(poll|countdown)\b/i); return m ? (m[1] || m[2]).toLowerCase() : 'sticker'; };
/* ---------- Business Hub trial: on while hub is ticked and hubTrial (YYYY-MM-DD, last day) hasn't passed ---------- */
const isoDay = (d = new Date()) => d.toISOString().slice(0, 10);
/* ---------- Cres's saved answers: matched by keywords before any AI is used ----------
   k: keywords or short phrases (any language; accents ignored). who: client | studio | all. hub: only with the Business Hub.
   The studio adds its own in Studio → Cres (settings/cres.answers); those are checked first. */
const CRES_BASE = [
  { id: 'hi', who: 'all', k: ['hola', 'hi', 'hello', 'hey', 'buenas', 'buenos dias', 'good morning'], en: 'Hi! Ask me where something is, or use Find a file. If you need something made, tell me and I can send it to your designer as a request.', es: '¡Hola! Pregúntame dónde está algo o usa Buscar archivo. Si necesitas que te hagan algo, dímelo y se lo envío a tu diseñadora como solicitud.' },
  { id: 'request', who: 'client', k: ['request', 'solicitud', 'pedido', 'ask designer', 'designer', 'disenadora'], en: 'To ask your designer for something new, tell me what you need (for example "I need a flyer for Saturday") and I’ll send it as a request. You can also start one in Messages.', es: 'Para pedirle algo nuevo a tu diseñadora, dime qué necesitas (por ejemplo «necesito un flyer para el sábado») y lo envío como solicitud. También puedes crearla en Mensajes.', link: '/calendar/messages.html' },
  { id: 'approve', who: 'client', k: ['approve', 'approval', 'review post', 'aprobar', 'aprobacion', 'revisar', 'pending posts', 'publicaciones pendientes'], en: 'Posts waiting for you are on your Calendar. Open one, check it, then tap Approve, or Ask for changes and write what to change.', es: 'Las publicaciones que esperan por ti están en tu Calendario. Abre una, revísala y toca Aprobar, o Pedir cambios y escribe qué cambiar.', link: '/calendar/' },
  { id: 'calendar', who: 'client', k: ['calendar', 'calendario', 'schedule', 'when post', 'cuando publica', 'next post', 'proxima publicacion'], en: 'Your Calendar shows every post and when it goes out.', es: 'Tu Calendario muestra cada publicación y cuándo sale.', link: '/calendar/' },
  { id: 'brand', who: 'client', k: ['brand', 'brand kit', 'logo', 'colors', 'colours', 'fonts', 'marca', 'colores', 'tipografia', 'logotipo'], en: 'Your logos, colours and fonts are in Brand.', es: 'Tus logos, colores y tipografías están en Marca.', link: '/calendar/brand.html' },
  { id: 'files', who: 'client', k: ['files', 'upload', 'photos', 'videos', 'archivos', 'subir', 'fotos'], en: 'Upload photos, videos and other files in Files. The studio sees them straight away.', es: 'Sube fotos, videos y otros archivos en Archivos. El estudio los ve al momento.', link: '/calendar/files.html' },
  { id: 'docs', who: 'client', k: ['invoice', 'invoices', 'agreement', 'contract', 'documents', 'pay', 'payment', 'factura', 'facturas', 'contrato', 'acuerdo', 'documentos', 'pagar', 'pago'], en: 'Your agreement, invoices and other documents are in Documents.', es: 'Tu acuerdo, facturas y otros documentos están en Documentos.', link: '/calendar/documents.html' },
  { id: 'msgs', who: 'client', k: ['message', 'messages', 'talk', 'contact studio', 'chat', 'mensaje', 'mensajes', 'hablar', 'contactar'], en: 'Write to the studio or your team in Messages.', es: 'Escríbele al estudio o a tu equipo en Mensajes.', link: '/calendar/messages.html' },
  { id: 'team', who: 'client', k: ['teammate', 'add someone', 'add person', 'employee', 'invite', 'team', 'equipo', 'invitar', 'empleado', 'agregar persona'], en: 'Add people from your team in Settings → Team. They get an email with a sign-in code.', es: 'Agrega personas de tu equipo en Ajustes → Equipo. Reciben un correo con un código para entrar.', link: '/calendar/settings.html' },
  { id: 'products', who: 'client', k: ['product', 'products', 'service', 'services', 'menu', 'prices', 'producto', 'productos', 'servicio', 'servicios', 'precios'], en: 'Keep your products and services up to date in Products.', es: 'Mantén tus productos y servicios al día en Productos.', link: '/calendar/products.html' },
  { id: 'events', who: 'client', k: ['event', 'events', 'evento', 'eventos'], en: 'Add your upcoming events in Events.', es: 'Agrega tus próximos eventos en Eventos.', link: '/calendar/events.html' },
  { id: 'links', who: 'client', k: ['link in bio', 'link page', 'linktree', 'bio link', 'enlace en la bio', 'pagina de enlaces'], en: 'Your link-in-bio page is in Link page. Publish it, then copy its address into your Instagram bio.', es: 'Tu página de enlaces está en Página de enlaces. Publícala y copia su dirección en tu bio de Instagram.', link: '/calendar/links.html' },
  { id: 'insta', who: 'client', k: ['connect instagram', 'instagram', 'facebook', 'conectar instagram'], en: 'Connect Instagram and Facebook in Settings. It lets the studio post for you and show your results.', es: 'Conecta Instagram y Facebook en Ajustes. Así el estudio publica por ti y ves tus resultados.', link: '/calendar/settings.html' },
  { id: 'lang', who: 'client', k: ['language', 'spanish', 'english', 'idioma', 'espanol', 'ingles'], en: 'Change the language in Settings.', es: 'Cambia el idioma en Ajustes.', link: '/calendar/settings.html' },
  { id: 'sheets', who: 'client', hub: true, k: ['spreadsheet', 'excel', 'sheet', 'hoja de calculo', 'tabla'], en: 'Your spreadsheets are in Files → Spreadsheets.', es: 'Tus hojas de cálculo están en Archivos → Hojas de cálculo.', link: '/calendar/sheets.html' },
  { id: 'sales', who: 'client', hub: true, k: ['sales', 'sale', 'import sales', 'square', 'shopify', 'stripe', 'ventas', 'venta', 'importar ventas'], en: 'Log or import your sales in Tools → Sales.', es: 'Registra o importa tus ventas en Herramientas → Ventas.', link: '/calendar/sales.html' },
  { id: 'finance', who: 'client', hub: true, k: ['financials', 'finances', 'expense', 'expenses', 'income', 'receipt', 'receipts', 'accountant', 'finanzas', 'gasto', 'gastos', 'ingresos', 'recibo', 'recibos', 'contador'], en: 'Your income, expenses and receipts are in Tools → Financials.', es: 'Tus ingresos, gastos y recibos están en Herramientas → Finanzas.', link: '/calendar/finance.html' },
  { id: 'boards', who: 'client', hub: true, k: ['board', 'boards', 'tasks', 'automation', 'tablero', 'tareas', 'automatizacion'], en: 'Your boards, tasks and automations are in Files → Boards.', es: 'Tus tableros, tareas y automatizaciones están en Archivos → Tableros.', link: '/calendar/boards.html' },
  { id: 'drive', who: 'client', hub: true, k: ['drive', 'folder', 'folders', 'carpeta', 'carpetas'], en: 'Your folders are in Files → Drive.', es: 'Tus carpetas están en Archivos → Drive.', link: '/calendar/drive.html' },
  { id: 's-clients', who: 'studio', k: ['client', 'clients', 'add client', 'new client', 'trial', 'business hub', 'cliente', 'clientes'], en: 'Clients: open one to see and edit their details, team, agreement, Business Hub and trial.', link: '/desk/clients.html' },
  { id: 's-invoice', who: 'studio', k: ['invoice', 'invoices', 'agreement', 'contract', 'quote', 'factura', 'contrato'], en: 'Invoices, agreements and quotes are in Tools → Documents.', link: '/desk/invoices.html' },
  { id: 's-team', who: 'studio', k: ['designer', 'designers', 'team', 'remove designer', 'add designer'], en: 'Add or remove designers in Tools → Team. Removing someone saves straight away.', link: '/desk/team.html' },
  { id: 's-msgs', who: 'studio', k: ['messages', 'message', 'inbox', 'chats'], en: 'All client chats are in Messages.', link: '/desk/messages.html' },
  { id: 's-brand', who: 'studio', k: ['brand kit', 'brand kits', 'brand guide'], en: 'Brand kits are in Brand kits.', link: '/desk/brands.html' },
  { id: 's-tpl', who: 'studio', k: ['template', 'templates', 'workshop'], en: 'Make and edit templates in the Workshop.', link: '/desk/templates.html' },
  { id: 's-storage', who: 'studio', k: ['storage', 'space', 'nas', 'server', 'terramaster'], en: 'Storage use and the studio server status are in Storage.', link: '/desk/storage.html' },
  { id: 's-mockups', who: 'studio', k: ['mockup', 'mockups', 'psd'], en: 'Mockups are in Tools → Mockups.', link: '/mockups/' },
  { id: 's-cres', who: 'studio', k: ['cres answers', 'teach cres', 'saved answers'], en: 'Teach Cres in Tools → Cres: approve the AI answers you like and add your own.', link: '/desk/cres.html' },
];
// Cres's voice (see the character sheet): curious, patient, snack-motivated, a little sleepy, quietly ambitious.
// Saved answers get a short line in his voice in front, so even the no-AI replies sound like him; never emoji.
const CRES_OPEN = {
  en: ['Ooh, I know this one!', 'Easy leaf.', 'Inching you over there now.', 'Good question, I perked right up.', 'On it, one small step at a time.', 'Right this way!', 'Let me wiggle you to the right spot.'],
  es: ['¡Uy, esta me la sé!', 'Pan comido. Bueno, hoja comida.', 'Te llevo para allá, pasito a pasito.', 'Buena pregunta, me despertaste.', 'En eso estoy, poquito a poco.', 'Lo encontré, sin pausa para merendar.', 'Déjame llevarte al lugar correcto.'] };
const cresClean = (s) => String(s || '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}‍️]/gu, '').replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').trim(); // no emoji, ever
// the one exception: a green heart, only when the person says thanks or hello
const cresHeart = (q, text) => /\b(thanks?|thank you|thx|ty|tysm|appreciate it|hello|hi|hiya|hey|good (morning|afternoon|evening)|gracias|mil gracias|hola|buen(os|as) (dias|tardes|noches)|buenas)\b/.test(cresNorm(q)) ? text + ' 💚' : text;
const cresSay = (text, es, mine) => { text = cresClean(text); if (mine) return text; const L = CRES_OPEN[es ? 'es' : 'en']; return L[Math.floor(Math.random() * L.length)] + ' ' + text; };
const CRES_VOICE = `Your personality (from your character sheet): you are a small green caterpillar who is curious (you love looking around and thinking about what's on the page), patient (small steps, steady progress), snack-motivated (you never turn down a leaf), a little sleepy (you nap between bursts of effort) and quietly ambitious (everything you do is on your way to becoming a butterfly).
How you talk: warm, playful and encouraging, like a friendly studio buddy, never stiff or corporate. Speak in the first person as Cres. Use plain everyday words and short sentences. A light caterpillar touch now and then is welcome (inching along, a leaf, a nap, wings one day), at most one per answer, and never when the person is stressed, upset or dealing with money or a problem: then be calm, kind and straight to the point. Cheer people on and celebrate their small wins. Never use emoji of any kind, not even a caterpillar, bug or butterfly: words only (a green heart is added for you when someone says thanks or hello). Don't start with "Certainly", "Of course" or "As an AI", and never call yourself an AI or a bot: you're Cres.`;
const cresNorm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
function cresMatch(q, who, hub, custom) {
  const t = cresNorm(q), words = t.split(' ').filter(Boolean); if (!words.length || words.length > 25) return null;
  // asking Cres to write or rewrite something goes to the AI
  if (/^(please |por favor )?(re ?write|reword|write|improve|translate|make|create|give me|caption|escribe|reescribe|redacta|mejora|traduce|crea|dame|hazme)\b/.test(t)) return null;
  const set = new Set(words); let best = null, top = 0;
  const all = [...(Array.isArray(custom) ? custom.map((c) => ({ ...c, mine: 1 })) : []), ...CRES_BASE];
  for (const x of all) {
    if (x.who && x.who !== 'all' && x.who !== who) continue; if (x.hub && !hub) continue;
    const ks = (Array.isArray(x.k) ? x.k : String(x.k || '').split(',')).map(cresNorm).filter(Boolean);
    let s = 0; for (const k of ks) { if (k.includes(' ')) { if (t.includes(k)) s += 2; } else if (set.has(k) || (k.length >= 5 && words.some((w) => w.startsWith(k)))) s += 1; }
    if (!s) continue; s += x.mine ? 0.5 : 0; if (s > top) { top = s; best = x; } }
  return best && (top >= 1.5 || words.length <= 6) ? best : null; // 1.5: one keyword of the studio's own answers is enough
}
// Find files by name in what this person can see: a client's own records; a designer's client (or every client in their scope).
const CRES_PAGES = { brand: '/calendar/brand.html', hfiles: '/calendar/drive.html', posts: '/calendar/', inbox: '/calendar/files.html', catalog: '/calendar/documents.html', contracts: '/calendar/documents.html', invoices: '/calendar/documents.html', strategy: '/calendar/documents.html', company: '/calendar/documents.html', clients: '/calendar/documents.html', products: '/calendar/products.html' };
// Related words, so people don't need a file's exact name: "contract" also finds agreements, "photos" finds images, and so on.
// Each group is one idea in English and Spanish; the collection names (contracts, invoices…) are in it so a whole section matches too.
const CRES_RELATED = [
  ['contract', 'contracts', 'agreement', 'agreements', 'terms', 'signed', 'signature', 'proposal', 'quote', 'estimate', 'contrato', 'contratos', 'acuerdo', 'firmado', 'propuesta', 'cotizacion', 'presupuesto'],
  ['invoice', 'invoices', 'bill', 'bills', 'receipt', 'receipts', 'payment', 'paid', 'factura', 'facturas', 'recibo', 'pago'],
  ['logo', 'logos', 'mark', 'icon', 'wordmark', 'monogram', 'emblem', 'brand', 'marca', 'logotipo', 'isotipo'],
  ['brand', 'brand kit', 'guide', 'guidelines', 'colors', 'colours', 'palette', 'fonts', 'typography', 'style', 'marca', 'guia', 'colores', 'tipografia'],
  ['photo', 'photos', 'picture', 'pictures', 'image', 'images', 'pic', 'pics', 'shot', 'shots', 'headshot', 'product photo', 'foto', 'fotos', 'imagen', 'imagenes'],
  ['video', 'videos', 'reel', 'reels', 'clip', 'clips', 'footage', 'mp4', 'mov', 'grabacion'],
  ['strategy', 'plan', 'plans', 'roadmap', 'goals', 'report', 'insights', 'audit', 'estrategia', 'metas', 'informe', 'reporte'],
  ['catalog', 'catalogue', 'menu', 'brochure', 'flyer', 'lookbook', 'price list', 'catalogo', 'folleto', 'volante', 'precios'],
  ['post', 'posts', 'caption', 'captions', 'story', 'stories', 'carousel', 'publicacion', 'publicaciones', 'historia'],
  ['product', 'products', 'item', 'items', 'sku', 'producto', 'productos', 'articulo'],
  ['document', 'documents', 'doc', 'docs', 'pdf', 'paper', 'papers', 'form', 'documento', 'documentos', 'formulario'],
  ['spreadsheet', 'sheet', 'sheets', 'excel', 'csv', 'table', 'hoja', 'tabla'],
  ['template', 'templates', 'mockup', 'mockups', 'design', 'designs', 'plantilla', 'plantillas', 'diseno'],
];
const cresStem = (w) => w.length > 4 ? w.replace(/(es|s)$/, '') : w;
function cresTerms(q) {
  const words = cresNorm(q).split(' ').filter((w) => w.length > 1 && !/^(my|the|a|an|our|some|any|for|of|file|files|archivo|archivos|mi|mis|el|la|los|las|de|del|un|una|nuestro|nuestra)$/.test(w));
  return words.map((w) => { const s = cresStem(w), set = new Set([w, s]);
    for (const g of CRES_RELATED) if (g.some((x) => x === w || cresStem(x) === s)) g.forEach((x) => set.add(x));
    return [...set]; });
}
async function cresFind(env, me, cid, q) {
  const terms = cresTerms(q); if (!terms.length) return [];
  const flat = [...new Set(terms.flat())].filter((t) => t.length > 2).slice(0, 24), cols = Object.keys(CRES_PAGES);
  // a whole section matches when the idea names it (contract → contracts), so its files count even if no name says "contract"
  const colHit = (col) => terms.some((g) => g.some((t) => cresStem(t) === cresStem(col)));
  const likes = flat.map(() => 'lower(data) LIKE ?').join(' OR '), lv = flat.map((t) => '%' + t + '%'), sec = cols.filter(colHit);
  const where = `deleted=0 AND col IN (${cols.map(() => '?').join(',')}) AND (${likes}${sec.length ? ` OR col IN (${sec.map(() => '?').join(',')})` : ''})`;
  const rows = cid ? (await env.DB.prepare(`SELECT path, col, client_id, data FROM docs WHERE ${where} AND (client_id=? OR path LIKE ?) LIMIT 400`).bind(...cols, ...lv, ...sec, cid, '%' + cid + '%').all()).results
    : me.designer ? (await env.DB.prepare(`SELECT path, col, client_id, data FROM docs WHERE ${where} LIMIT 400`).bind(...cols, ...lv, ...sec).all()).results.filter((r) => inScope(me, r.client_id)) : [];
  const hits = new Map();
  for (const r of rows) { let d; try { d = JSON.parse(r.data); } catch (e) { continue; } const owner = r.client_id || cid;
    if (!me.designer && owner !== me.clientId) continue; if (!visible(me, r) || (!me.designer && r.col === 'posts' && !clientSeesPost(d))) continue; // only what this person may open
    const page = CRES_PAGES[r.col] + (me.designer && owner ? (CRES_PAGES[r.col].includes('?') ? '&' : '?') + 'client=' + encodeURIComponent(owner) : '');
    const inSec = colHit(r.col);
    const walk = (o, depth, ctx) => { if (!o || typeof o !== 'object' || depth > 6 || hits.size >= 120) return; if (Array.isArray(o)) { o.forEach((x) => walk(x, depth + 1, ctx)); return; }
      const name = typeof o.name === 'string' ? o.name : typeof o.title === 'string' ? o.title : '', url = typeof o.url === 'string' ? o.url : '';
      // what a file is "about": its name, plus its type, tags, notes and the folder or record it sits in
      const about = cresNorm([name, o.type, o.kind, o.category, o.folder, o.label, o.note, o.description, Array.isArray(o.tags) ? o.tags.join(' ') : o.tags, ctx].filter((x) => typeof x === 'string').join(' '));
      if (name && url && !url.startsWith('data:')) {
        const n = cresNorm(name), aw = new Set(about.split(' ').map(cresStem));
        let score = 0, all = true;
        for (const g of terms) { const exact = g[0], inName = n.includes(exact) || n.includes(cresStem(exact));
          const rel = g.some((t) => (t.includes(' ') ? about.includes(t) : aw.has(cresStem(t))));
          if (inName) score += 3; else if (rel) score += 2; else if (inSec) score += 1; else all = false; }
        if (score && (all || terms.length === 1 || score >= 2 * terms.length - 1)) { const prev = hits.get(url);
          if (!prev || prev.score < score) hits.set(url, { score, name: name.slice(0, 120), url, page, where: r.col, client: owner || '' }); } }
      const nctx = [ctx, name].filter(Boolean).join(' ').slice(-200);
      for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v, depth + 1, nctx); };
    walk(d, 0, r.col); }
  return [...hits.values()].sort((a, b) => b.score - a.score).slice(0, 8).map(({ score, ...x }) => x);
}
const cresLearnTable = (env) => env.DB.prepare('CREATE TABLE IF NOT EXISTS cres_learn (id TEXT PRIMARY KEY, at INTEGER, who TEXT, cid TEXT, q TEXT, a TEXT, lang TEXT)').run();
/* The Workshop: runs on the TerraMaster (nas/workshop/INSTALL.md), reached through the tunnel (VPC service WORKSHOP).
   The designer works in the studio library; a client with the Workshop add-on (clients/<id>.workshop) only in their own.
   The app's own files never change under their hashed names, so they're cached at Cloudflare and only files come from the NAS. */
// ── The Workshop, kept connected to the rest of the studio ──
// Every library is a brand: a client's id, or the studio's own client record. These send things straight to it.
const wsLib = (id) => String(id).toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64);
async function wsOwnBrand(env) { // the studio's own client record (same name as the studio)
  const r = await env.DB.prepare("SELECT path FROM docs WHERE col='clients' AND deleted=0 AND lower(json_extract(data,'$.client'))='crescent butterfly' LIMIT 1").first().catch(() => null);
  return r ? r.path.split('/')[1] : '';
}
// A site file's bytes, from Cloudflare or the TerraMaster (big files and "TerraMaster only" clients live there)
async function wsBytes(env, u) { const r = await serveMedia(env, String(u).split('/').pop()); return r && r.ok ? r.arrayBuffer() : null; }
async function wsCall(env, brand, p, init = {}) {
  if (!env.WORKSHOP || !env.WORKSHOP_KEY) return null;
  const h = new Headers(init.headers || {}); h.set('x-server-key', env.WORKSHOP_KEY); h.set('x-workshop-library', brand ? wsLib(brand) : 'studio');
  const r = await env.WORKSHOP.fetch('http://workshop/workshop/api/' + p, { ...init, headers: h });
  return r.ok ? r.json().catch(() => ({})) : null;
}
// A file uploaded anywhere on the site: into that brand's Workshop (pictures, video, audio, PDFs go to Assets; fonts to Fonts)
async function wsPushUpload(env, brand, name, type, buf) {
  if (!brand) brand = await wsOwnBrand(env);
  const font = /^font\/|woff|ttf|otf/i.test(type) || /\.(woff2?|ttf|otf)$/i.test(name);
  if (!font && !/^(image|video|audio)\/|application\/pdf/.test(type)) return;
  return wsCall(env, brand, font ? 'fonts/add' : 'assets', { method: 'POST', headers: { 'x-file-name': encodeURIComponent(name) }, body: buf });
}
// The desk brand kit → the Workshop's: colours, fonts (headline first) and the logo. Run when that brand's Workshop opens.
async function wsSyncBrand(env, brand) {
  const bd = await getDoc(env, 'brand/' + brand); if (!bd) return;
  const b = bd.data || {}, rgba = (x) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(x || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return { r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255, a: 1 }; };
  const colors = (b.colors || []).map((c, i) => ({ id: 'desk-c' + i, name: String(c.name || c.hex || 'Colour'), color: rgba(c.hex) })).filter((c) => c.color);
  const fonts = (b.fonts || []).map((f, i) => ({ id: 'desk-f' + i, role: String(f.use || (i ? 'Body' : 'Headline')).slice(0, 60), family: String(f.name || f.family || f).trim(), style: 'Regular' })).filter((f) => f.family);
  let logos = [];
  const lf = (b.files || []).find((f) => f.logo) || (b.logo && { url: b.logo, name: 'Logo' });
  if (lf && /^\/calendar\/m\//.test(lf.url || '')) { try { const buf = await wsBytes(env, lf.url);
    if (buf) { const a = await wsCall(env, brand, 'assets', { method: 'POST', headers: { 'x-file-name': encodeURIComponent(lf.name || 'Logo') }, body: buf }); if (a && a.id) logos = [a.id]; } } catch (e) {} }
  // the brand kit's files (photos, logos, client uploads) not yet sent: sent once, remembered in wssync/<brand>
  try { const sd = await getDoc(env, 'wssync2/' + brand), done = new Set((sd && sd.data.urls) || []), add = [];
    for (const f of (b.files || []).filter((f) => /^\/calendar\/m\//.test(f.url || '') && !done.has(f.url)).slice(0, 20)) {
      const buf = await wsBytes(env, f.url); if (!buf) continue; // on the TerraMaster while it's offline: tried again next time
      if (await wsPushUpload(env, brand, f.name || 'Brand file', f.type || 'image/jpeg', buf)) add.push(f.url); }
    if (add.length) await putDoc(env, 'wssync2/' + brand, { urls: [...done, ...add] });
  } catch (e) { console.log('workshop file sync failed', e.message); }
  // what the Workshop added itself (not from the desk) stays
  const cur = ((await wsCall(env, brand, 'library')) || {}).brand || { colors: [], fonts: [], logos: [] }, own = (l) => (l || []).filter((x) => !String(x.id).startsWith('desk-'));
  await wsCall(env, brand, 'brand', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ colors: [...colors, ...own(cur.colors)], fonts: [...fonts, ...own(cur.fonts)], logos: [...new Set([...logos, ...(cur.logos || [])])] }) });
}

const WS_ICONS = '<link rel="icon" href="/assets/workshop/favicon.ico?v=2" sizes="32x32"><link rel="icon" href="/assets/workshop/icon.svg?v=2" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/workshop/icon-180.png?v=2">'; // raise v when the icons change: browsers hold on to old ones
async function workshopRoute(req, env, url, ctx) {
  if (url.pathname === '/workshop') return Response.redirect(url.origin + '/workshop/' + url.search, 301);
  const page = (t, s) => new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Workshop</title>${WS_ICONS}<link rel="stylesheet" href="/desk/studio.css"></head><body style="display:grid;place-items:center;min-height:100vh;padding:24px;text-align:center"><p style="max-width:420px">${t}</p></body></html>`, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  await init(env);
  const me = await whoami(req, env);
  if (!me) return req.method === 'GET' && !url.pathname.startsWith('/workshop/api/') ? Response.redirect(url.origin + '/signin?to=' + encodeURIComponent(url.pathname + url.search), 302) : new Response('', { status: 401 });
  if (!me.designer && !(me.clientId && me.workshop)) return page('The Workshop is an add-on. Ask your designer about adding it to your plan.', 403);
  if (!env.WORKSHOP || !env.WORKSHOP_KEY) return page('The Workshop isn’t connected yet.', 503);
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.get('origin') !== url.origin) return new Response('', { status: 403 }); // only the Workshop's own page may change files
  if (url.pathname === '/workshop/_up') return upRoute(env);
  if (url.pathname === '/workshop/_pause') return me.designer && !me.scope ? pauseRoute(req, env) : new Response('', { status: 403 });
  const down = () => downAnswer(req, env, url, { designer: me.designer && !me.scope, icons: WS_ICONS }); // the "back soon" page (downtime.js)
  const libOf = (id) => String(id).toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64);
  // The designer can open any of their brands' libraries (a dropdown at the top of the hub); the choice is kept in a cookie.
  // A client only ever opens their own.
  let brands = null;
  const myBrands = async () => brands || (brands = (await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all()).results
    .map((r) => { let d = {}; try { d = JSON.parse(r.data); } catch (e) {} return { id: r.path.split('/')[1], name: String(d.client || d.name || r.path.split('/')[1]) }; })
    .filter((b) => !me.scope || me.scope.includes(b.id)).sort((a, b) => a.name.localeCompare(b.name)));
  if (me.designer && url.pathname === '/workshop/_brand') { const id = url.searchParams.get('id') || '', ok = !id || (await myBrands()).some((b) => b.id === id);
    const file = (url.searchParams.get('file') || '').replace(/[^\w-]/g, ''); // straight into a file (the Web builder's "Edit in Workshop")
    return new Response(null, { status: 302, headers: { location: '/workshop/' + (file ? '#/file/' + file : ''), 'set-cookie': `ws_brand=${ok ? encodeURIComponent(id) : ''}; Path=/workshop; HttpOnly; Secure; SameSite=Lax; Max-Age=${ok && id ? 31536000 : 0}` } }); }
  // x-workshop-brand: the desk's one-time import sends each brand's work straight to that brand's library
  let open = me.designer && req.headers.has('x-workshop-brand') ? String(req.headers.get('x-workshop-brand')) : me.designer ? decodeURIComponent((req.headers.get('cookie') || '').match(/(?:^|;\s*)ws_brand=([^;]*)/)?.[1] || '') : me.clientId;
  if (me.designer && open && !(await myBrands()).some((b) => b.id === open)) open = '';
  // The studio has its own client record (same name as the studio): that brand's library is the studio's Workshop,
  // so the dropdown lists it once, and it's what opens when no other brand is picked.
  const own = me.designer ? (await myBrands()).find((b) => b.name.trim().toLowerCase() === 'crescent butterfly') : null;
  if (own && !open) open = own.id;
  if (me.designer && url.pathname === '/workshop/_brands') return new Response(JSON.stringify({ current: open || '', brands: own ? await myBrands() : [{ id: '', name: 'Crescent Butterfly' }, ...(await myBrands())] }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  const lib = open ? libOf(open) : 'studio';
  if (open && ctx && req.method === 'GET' && url.pathname === '/workshop/') ctx.waitUntil(wsSyncBrand(env, open).catch((e) => console.log('workshop brand sync failed', e.message))); // the desk's brand kit, fresh each time it opens
  const asset = req.method === 'GET' && /^\/workshop\/assets\/[\w.-]+$/.test(url.pathname);
  const cache = caches.default, ck = new Request(url.origin + url.pathname);
  if (asset) { const hit = await cache.match(ck); if (hit) return hit; }
  const h = new Headers();
  const home = req.method === 'GET' && url.pathname === '/workshop/'; // never a 304 for the page itself: a browser's old copy would keep the old icon
  for (const k of ['content-type', 'content-length', 'accept', 'accept-encoding', 'range', 'if-none-match']) { const v = req.headers.get(k); if (v && !(home && k === 'if-none-match')) h.set(k, v); }
  h.set('x-server-key', env.WORKSHOP_KEY); h.set('x-workshop-library', lib);
  // the brand shown at the top of the Workshop: the studio, or the client who has it open
  let brandName = 'Crescent Butterfly';
  if (open) { try { const c = await getDoc(env, 'clients/' + open); brandName = String((c && (c.data.client || c.data.name)) || open); } catch (e) {} }
  h.set('x-workshop-name', encodeURIComponent(brandName.slice(0, 80)));
  for (const [k, v] of Object.entries(await workshopPerson(me, req, brandName))) h.set(k, v); // printers belong to a person, and printing needs them near it
  if (me.designer) h.set('x-workshop-skin', 'studio'); // the designer keeps the studio's look in every brand
  else if (open) { try { // a client's Workshop takes their brand's accent, picked the way their portal picks it (calendar/hub.js cbHubAccent)
    const bd = await getDoc(env, 'brand/' + open), cs = ((bd && bd.data.colors) || []).map((c) => String(c.hex || '')).filter((x) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(x)).map((x) => x.length === 4 ? '#' + x.slice(1).replace(/./g, '$&$&') : x);
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), lum = (x) => rgb(x).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    const con = (x) => 1.05 / (lum(x) + .05), sat = (x) => Math.max(...rgb(x)) - Math.min(...rgb(x));
    const acc = cs.filter((x) => con(x) >= 3).sort((a, b) => sat(b) - sat(a))[0] || [...cs].sort((a, b) => lum(a) - lum(b)).find((x) => con(x) >= 4.5);
    if (acc) h.set('x-workshop-accent', acc);
  } catch (e) {} }
  let r;
  try { r = await env.WORKSHOP.fetch('http://workshop' + url.pathname + url.search, { method: req.method, headers: h, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body, redirect: 'manual' }); }
  catch (e) { return down(); }
  if (unreachable(r)) { await r.body?.cancel(); return down(); }
  const out = new Response(r.body, r); out.headers.set('x-content-type-options', 'nosniff');
  if (asset && r.status === 200) ctx.waitUntil(cache.put(ck, out.clone()));
  if (home && r.status === 200 && /^text\/html/i.test(out.headers.get('content-type') || '')) { // the Workshop's own icon (assets/workshop/), whatever the app on the NAS ships with
    out.headers.delete('etag'); out.headers.delete('last-modified');
    return new HTMLRewriter().on('link[rel~="icon"], link[rel="apple-touch-icon"]', { element(e) { e.remove(); } })
      .on('head', { element(e) { e.append(WS_ICONS + '<script src="/js/cb-phone-save.js?v=1" defer></script><script src="/js/cb-tour-open.js?v=2"></script>' + (me.designer ? '<script src="/js/cb-stand-link.js?v=1" defer></script>' : ''), { html: true }); } }).transform(out); } // phone downloads through the share menu, drawers that open in the 3D tour (no defer: it has to be there before the Workshop's own script), and the studio's Brand stand maker in the 3D menus
  return out;
}

function hubOn(d) { return !!(d && d.hub) && !(d.hubTrial && /^\d{4}-\d{2}-\d{2}$/.test(d.hubTrial) && d.hubTrial < isoDay()); }
async function trialReminders(env) { // 3 days before the end and on the day it ends: a message in their Messages, a push to them and to the studio
  await init(env); const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0 AND json_extract(data,'$.hub')=1 AND json_extract(data,'$.hubTrial') IS NOT NULL").all();
  const today = isoDay();
  for (const r of results) { let c; try { c = JSON.parse(r.data); } catch (e) { continue; } if (!/^\d{4}-\d{2}-\d{2}$/.test(c.hubTrial || '')) continue;
    const left = Math.round((Date.parse(c.hubTrial) - Date.parse(today)) / 864e5) + 1, sent = c.hubTrialSent || {}; // left = days of trial left, today included
    const k = left <= 0 ? 'ended' : left <= 3 ? 'soon' : null; if (!k || sent[k] === c.hubTrial) continue;
    const text = k === 'soon' ? `Your Business Hub trial ends in ${left} day${left === 1 ? '' : 's'} (last day ${c.hubTrial}). Want to keep Files, Spreadsheets and Boards? Reply here and we'll add it to your agreement.`
      : `Your Business Hub trial has ended, so Files, Spreadsheets and Boards are hidden for now. Everything you made is kept. Reply here any time to turn it back on.`;
    const id = 'm' + Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3)));
    await putDoc(env, 'msgs/' + id, { clientId: r.path.split('/')[1], from: 'designer', byName: 'Studio (automatic)', by: 'auto', channel: 'web', at: new Date().toISOString(), text });
    notify(env, [...owners(env), ...(c.logins || [])]);
    await putDoc(env, r.path, { ...c, hubTrialSent: { ...sent, [k]: c.hubTrial } }); }
}
async function stickerReminders(env) {
  if (!env.PUBLIC_ORIGIN) return; await init(env);
  const t = new Date(), from = new Date(t - 12 * 36e5).toISOString();
  // Every platform a due post still has to be posted on by hand gets one reminder: stickers/songs (any platform),
  // auto-posting off for this client, or an automatic attempt that failed (account not connected, API error).
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='posts' AND deleted=0 AND json_extract(data,'$.status') = 'Approved' AND json_extract(data,'$.dueAt') <= ? AND json_extract(data,'$.dueAt') >= ? LIMIT 60").bind(t.toISOString(), from).all();
  const NAME = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', threads: 'Threads', pinterest: 'Pinterest', youtube: 'YouTube', x: 'X', twitter: 'X', bluesky: 'Bluesky' };
  const auto = env.AUTO_POST === 'on', cache = {};
  for (const r of results) {
    const p = JSON.parse(r.data), pub = p.published || {}, errs = p.autoErrors || {}, man = p.manual || {};
    const c = cache[p.clientId] = cache[p.clientId] || await getDoc(env, 'clients/' + p.clientId); if (!c) continue;
    const autoOn = auto && !!c.data.autopost, told = man.platforms || (man.notifiedAt ? ['instagram'] : []);
    const hand = (k) => !autoOn || errs[k] || needsAudio(p) || (k === 'instagram' && needsSticker(p));
    // with auto-posting on, wait 10 min after the due time so the automatic attempt has run first
    if (autoOn && !needsHand(p) && Date.parse(p.dueAt) > t - 10 * 6e4) continue;
    const ks = (p.platforms || []).filter((k) => !pub[k] && !told.includes(k) && hand(k)); if (!ks.length) continue;
    const relive = !told.length && !Object.keys(pub).length && await refreshLive(env, p, true); // today's numbers on live slides, saved with the reminder below
    const link = env.PUBLIC_ORIGIN + '/calendar/post-it.html?post=' + encodeURIComponent(p.id) + '&p=' + ks.join(','), self = c.data.selfPost !== false;
    const kind = p.fmt === 'story' ? 'Story' : p.fmt === 'reel' || (p.media || []).some((m) => m && m.kind === 'video') ? 'Reel' : 'post';
    const stk = ks.includes('instagram') && needsSticker(p), song = needsAudio(p), where = ks.map((k) => NAME[k] || k).join(', ');
    const add = [stk && `the ${stkGuess(p)} sticker (Instagram)`, song && `the song from the app's music library (${musicText(p).trim().slice(0, 160)})`].filter(Boolean).join(' and ');
    const why = add ? `It needs ${add}, which can only be added in the app.` : ks.some((k) => errs[k]) ? `It couldn't go out automatically (${ks.filter((k) => errs[k]).map((k) => `${NAME[k] || k}: ${String(errs[k].msg || '').slice(0, 120)}`).join('; ')}).` : `Automatic posting is off, so it's posted by hand.`;
    const text = `Time to post your ${kind} "${p.title || kind}" on ${where}. ${why} Open this to download the media and copy the caption${ks.includes('instagram') ? ' (or tap Share to Instagram)' : ''}, post it, then tap "I posted it" for each platform: ${link}`;
    if (self) { const id = 'm' + Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3)));
      await putDoc(env, 'msgs/' + id, { clientId: p.clientId, from: 'designer', byName: 'Studio (automatic)', by: 'auto', channel: 'web', at: t.toISOString(), text }); }
    notify(env, [...owners(env), ...(self ? (c.data.logins || []) : [])]);
    const fresh = await getDoc(env, r.path); const q = fresh ? fresh.data : p; // don't undo what auto-posting just saved
    if (relive) q.media = p.media;
    q.manual = { ...(q.manual || {}), notifiedAt: t.toISOString(), by: self ? 'client' : 'designer', platforms: [...new Set([...told, ...ks])] }; await putDoc(env, r.path, q);
  }
}

// missed posts: an approved post whose time passed without going out moves to the next best time,
// when the client has "move it automatically" on (best times come from their content plan)
async function autoReschedule(env) {
  await init(env);
  const now = Date.now(), cut = new Date(now - 2 * 36e5).toISOString(), from = new Date(now - 30 * 864e5).toISOString();
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='posts' AND deleted=0 AND json_extract(data,'$.status') IN ('Approved','Scheduled') AND json_extract(data,'$.dueAt') < ? AND json_extract(data,'$.dueAt') > ? LIMIT 20").bind(cut, from).all();
  const pad = (n) => String(n).padStart(2, '0'), cache = {};
  for (const r of results) {
    const p = JSON.parse(r.data), ks = p.platforms || [];
    if (ks.length && ks.every((k) => (p.published || {})[k])) continue;
    if (p.manual && p.manual.notifiedAt) continue; // waiting on someone to post it by hand: don't move it out from under the reminder
    const c = cache[p.clientId] = cache[p.clientId] || await getDoc(env, 'clients/' + p.clientId);
    if (!c || !c.data.autoResched) continue;
    const off = Date.parse(p.dueAt) - Date.parse((p.date || '').slice(0, 16) + ':00Z'); // client's time zone offset, from the post itself
    if (!isFinite(off)) continue;
    const story = p.fmt === 'story', own = (p.date || '').slice(11, 16) || '10:00', best = (c.data.bestTimes || []).length ? c.data.bestTimes.slice(0, 3) : [own];
    const { results: other } = await env.DB.prepare("SELECT json_extract(data,'$.date') d, json_extract(data,'$.fmt') f FROM docs WHERE col='posts' AND deleted=0 AND client_id=? AND json_extract(data,'$.status')!='Idea' AND json_extract(data,'$.date') >= ?").bind(p.clientId, new Date(now - off).toISOString().slice(0, 10)).all();
    const taken = new Set(other.filter((o) => (o.f === 'story') === story && o.d).map((o) => o.d.slice(0, 10)));
    let pick = null;
    for (let i = 0; i < 21 && !pick; i++) { const d = new Date(now - off + i * 864e5), k = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; if (taken.has(k)) continue;
      for (const t of best) { const loc = k + 'T' + t, due = Date.parse(loc + ':00Z') + off; if (due > now + 30 * 6e4) { pick = { loc, due }; break; } } }
    if (!pick) continue;
    p.rescheduled = { from: p.date, at: new Date().toISOString(), by: 'auto' }; p.date = pick.loc; p.dueAt = new Date(pick.due).toISOString();
    if (p.autoErrors) p.autoErrors = {};
    await putDoc(env, r.path, p);
  }
}
async function autopost(env) {
  if (env.AUTO_POST !== 'on' || !env.PUBLIC_ORIGIN) return;
  await init(env);
  const t = new Date(), from = new Date(t - 6 * 36e5).toISOString();
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='posts' AND deleted=0 AND json_extract(data,'$.status')='Approved' AND json_extract(data,'$.dueAt') <= ? AND json_extract(data,'$.dueAt') >= ? LIMIT 10").bind(t.toISOString(), from).all();
  const settings = await getDoc(env, 'settings/main'), chans = ((settings && settings.data.buffer) || {}).channels || [];
  for (const r of results) {
    const p = JSON.parse(r.data), c = await getDoc(env, 'clients/' + p.clientId);
    if (!c || !c.data.autopost) continue;
    // Story/IG-only posts can still go out without Buffer; Buffer is only needed for channels without a direct connection.
    const map = (c.data.buffer && c.data.buffer.map) || {};
    p.published = p.published || {}; p.autoErrors = p.autoErrors || {};
    if (!Object.keys(p.published).length && await refreshLive(env, p, true)) await putDoc(env, r.path, p); // today's numbers on live slides
    let ok = 0, bad = 0;
    for (const k of p.platforms || []) {
      if (p.published[k] || p.autoErrors[k]) continue;
      if ((k === 'instagram' && needsSticker(p)) || needsAudio(p)) continue; // posted by hand in the app: stickers and library songs can't be added by the API (see stickerReminders)
      try { // straight to Instagram / Facebook when this client has connected them
        const direct = await postDirect(env, env.PUBLIC_ORIGIN, p.clientId, k, p);
        if (direct) { p.published[k] = { at: new Date().toISOString(), mode: 'direct', id: direct }; ok++;
          if (k === 'instagram' && p.dmauto && p.dmauto.on) { for (const mid of String(direct).split(',')) { try { await putDoc(env, 'dmauto/' + mid, { ...p.dmauto, clientId: p.clientId, mediaId: mid, postId: r.path.split('/')[1] }); } catch (e) {} } } // a trial-reels post publishes one Reel per version // comment-to-DM set up before it went live
          continue; }
      } catch (e) { p.autoErrors[k] = { at: new Date().toISOString(), msg: String(e.message || e).slice(0, 300) }; bad++; continue; }
      const ch = map[k]; if (!ch) { p.autoErrors[k] = { at: t.toISOString(), msg: 'Connect this account (Accounts) or pick a Buffer channel for it' }; bad++; continue; }
      const svc = (chans.find(x => x.id === ch) || {}).service || k;
      try {
        const res = await createPost(env, env.PUBLIC_ORIGIN, { channelId: ch, mode: 'shareNow', text: p.caption || '', assets: (p.media || []).map(m => ({ kind: m.kind, url: m.url })), metadata: metaFor(p, svc) });
        p.published[k] = { at: new Date().toISOString(), mode: 'auto', id: String(res.post.id) }; ok++;
      } catch (e) { p.autoErrors[k] = { at: new Date().toISOString(), msg: String(e.message || e).slice(0, 300) }; bad++; }
    }
    if (ok && !bad) p.status = 'Published';
    if (ok || bad) await putDoc(env, r.path, p);
  }
}

/* ---------- the studio header ---------- */
// Tools that stay public on the site but get the studio header when you're signed in.
const TOOL_PAGES = ['/mockups', '/mockups/', '/mockups/index.html',
  '/assets/projects/typography-tool', '/assets/projects/typography-tool.html',
  '/assets/projects/mold-box-studio', '/assets/projects/mold-box-studio.html',
  '/assets/projects/Velum/velum-brand-kit-web', '/assets/projects/Velum/velum-brand-kit-web.html',
  '/assets/projects/Velum/analopez-brand-kit-web', '/assets/projects/Velum/analopez-brand-kit-web.html'];
const isDesigner = async (env, email) => !!(await designerOf(env, email));
async function withBar(req, env, res, email) {
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  if (email === undefined) email = await accessEmail(req, env).catch(() => null);
  if (!(await isDesigner(env, email))) return res;
  const u = new URL(req.url); // a client's own pages look exactly as the client sees them: no studio sidebar
  if (/^\/calendar\/(home|brand|files|settings|products|events|documents|messages|make|links)(\.html)?$/.test(u.pathname) || (/^\/calendar\/(index\.html)?$/.test(u.pathname) && u.searchParams.has('client'))) return res;
  const out = new HTMLRewriter().on('head', { element(e) { e.prepend('<script>document.documentElement.classList.add("cb-studio")</script>', { html: true }); e.append(`<script src="/desk/bar.js?v=${BAR_V}" defer></script>`, { html: true }); } }).transform(res);
  const h = new Headers(out.headers); h.set('cache-control', 'no-cache'); // Studio pages always check for the latest version
  return new Response(out.body, { status: out.status, headers: h });
}

/* ---------- Mockup Builder: the studio's uploaded mockup PSDs ----------
   The PSD itself only lives on the NAS (studio-store 1.2+). Nothing big is kept in Cloudflare:
   the browser sends it in pieces of up to 48 MB, each piece passes straight through this Worker
   to the NAS, and the NAS joins them and checks every piece's fingerprint.
   D1 keeps only the record (name, original link, license, small preview), path mockups/<id>. */
async function mockupsApi(req, env, url, email) {
  if (!env.SERVER || !env.SERVER_KEY) return err(503, 'The studio server isn’t connected yet');
  const parts = url.pathname.split('/').filter(Boolean).slice(3); // after desk/api/mockups
  const id = parts[0] || '', okId = /^[a-f0-9]{16}$/.test(id);
  const health = async () => { const h = (await nasState(env, 'health')) || {}; return { ok: !!h.ok, checked: h.checked || null, lastOk: h.lastOk || null }; };
  const pass = async (r) => new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store', ...(r.headers.get('content-length') ? { 'content-length': r.headers.get('content-length') } : {}) } });
  const live = async () => { try { const r = await nas(env, '/health'); return r.ok; } catch (e) { return false; } };
  const clean = (b) => ({ name: String(b.name || '').slice(0, 120), original: /^https?:\/\//.test(b.original || '') ? String(b.original).slice(0, 600) : '',
    license: String(b.license || '').slice(0, 300), category: String(b.category || '').slice(0, 80), tags: Array.isArray(b.tags) ? b.tags.map(String).slice(0, 20) : [] });

  if (!parts.length && req.method === 'GET') { // the Uploaded list
    const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col='mockups' AND deleted=0 ORDER BY updated DESC").all();
    return json({ server: await health(), mockups: results.map((r) => JSON.parse(r.data)) });
  }
  if (!parts.length && req.method === 'POST') { // start an upload
    const b = await req.json().catch(() => ({})), m = clean(b);
    if (b.own) { m.own = true; m.maker = String(b.maker || '').slice(0, 80); if (!m.license) m.license = 'Made by Crescent Butterfly: owned by the studio'; } // made by the studio's own designers: no outside download page
    if (!m.name) return err(400, 'Give the mockup a name'); if (!m.original && !m.own) return err(400, 'Add the link to the original download page');
    const nid = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (b.linkOnly) { // a new mockup added to the library by its link; the PSD can be uploaded later
      const d = { id: nid, ...m, size: 0, parts: 0, status: 'linked', by: email, at: new Date().toISOString() }; await putDoc(env, 'mockups/' + nid, d); return json(d); }
    const size = Number(b.size) || 0, count = Number(b.parts) || 0;
    if (!size || count < 1 || count > 200) return err(400, 'Missing file size');
    if (!(await live())) return err(503, 'The studio server is offline. Try again when it’s back.');
    const d = { id: nid, ...m, file: String(b.file || '').slice(0, 200), size, parts: count, status: 'uploading', by: email, at: new Date().toISOString() };
    await putDoc(env, 'mockups/' + nid, d); return json(d);
  }
  if (id === 'brands' && !parts[1] && req.method === 'GET') { // clients and their brand assets, for placing into mockups
    const dz = await designerOf(env, email), only = dz && dz.scoped && Array.isArray(dz.clients) ? new Set(dz.clients) : null;
    const { results } = await env.DB.prepare("SELECT path, col, data FROM docs WHERE deleted=0 AND (col='clients' OR col='brand')").all();
    const out = {}; for (const r of results) { const cid = r.path.split('/')[1]; if (only && !only.has(cid)) continue; let d; try { d = JSON.parse(r.data); } catch (e) { continue; }
      out[cid] = out[cid] || { id: cid }; if (r.col === 'clients') out[cid].name = d.client || cid;
      else out[cid].brand = { logo: d.logo || '', files: (d.files || []).map((f) => ({ url: f.url, name: f.name, type: f.type, cat: f.cat })), guide: { logos: ((d.guide || {}).logos || []).map((l) => ({ url: l.url, name: l.name })), photo: { samples: (((d.guide || {}).photo || {}).samples || []) } }, hidden: d.hidden || [] }; }
    return json({ clients: Object.values(out).filter((c) => c.name).sort((a, b) => a.name.localeCompare(b.name)) });
  }
  if (id === 'brands' && /^[\w-]{1,80}$/.test(parts[1] || '') && req.method === 'GET') { // one brand in full: its brand kit and its Workshop templates and drafts
    const cid = parts[1], dz = await designerOf(env, email); if (dz && dz.scoped && Array.isArray(dz.clients) && !dz.clients.includes(cid)) return err(403, 'That client isn’t assigned to you');
    const b = await getDoc(env, 'brand/' + cid), cl = await getDoc(env, 'clients/' + cid);
    const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='tmpl' AND deleted=0 AND client_id=?").bind(cid).all();
    const tmpls = []; for (const r of results) { try { const t = JSON.parse(r.data); tmpls.push({ ...t, id: t.id || r.path.split('/')[1] }); } catch (e) {} }
    return json({ id: cid, name: cl ? cl.data.client : cid, avatar: cl ? cl.data.avatar || '' : '', brand: b ? b.data : {}, tmpls });
  }
  if (id === 'jobs') { // saved mockup versions: a small recipe pointing at the master PSD, path mjobs/<id>
    const jid = parts[1] || '';
    if (!jid && req.method === 'GET') { const mk = url.searchParams.get('mockup');
      const { results } = await env.DB.prepare("SELECT data FROM docs WHERE col='mjobs' AND deleted=0 ORDER BY updated DESC LIMIT 500").all();
      return json({ jobs: results.map((r) => JSON.parse(r.data)).filter((j) => !mk || j.mockupId === mk) }); }
    if (!jid && req.method === 'POST') { const b = await req.json().catch(() => ({}));
      if (!/^[a-f0-9]{16}$/.test(b.mockupId || '')) return err(400, 'Which mockup?'); const mk = await getDoc(env, 'mockups/' + b.mockupId); if (!mk) return err(404, 'Mockup not found');
      const recipe = JSON.stringify(b.recipe || {}); if (recipe.length > 60000) return err(413, 'Too many changes to save');
      const nid = /^[a-f0-9]{16}$/.test(b.id || '') ? b.id : [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
      const old = await getDoc(env, 'mjobs/' + nid);
      const pgId = /^[a-f0-9]{16}$/.test(b.page || '') && b.page !== b.mockupId ? b.page : '', pgDoc = pgId ? (mk.data.pages || []).find((p) => p.id === pgId) : mk.data;
      if (!pgDoc) return err(404, 'Page not found');
      const j = { ...(old ? { docImage: old.data.docImage, sharedImages: old.data.sharedImages, shares: old.data.shares } : {}), id: nid, mockupId: b.mockupId, page: pgId, mockupSha: pgDoc.sha256 || '', clientId: String(b.clientId || '').slice(0, 80), name: String(b.name || mk.data.name).slice(0, 120), recipe: JSON.parse(recipe),
        thumb: typeof b.thumb === 'string' && /^data:image\/jpeg;base64,/.test(b.thumb) && b.thumb.length < 300000 ? b.thumb : (old && old.data.thumb) || '', by: email, at: (old && old.data.at) || new Date().toISOString(), updated: new Date().toISOString(),
        versions: ((old && old.data.versions) || []).concat(old ? [{ at: old.data.updated, by: old.data.by, recipe: old.data.recipe, mockupSha: old.data.mockupSha || '' }] : []).slice(-50) };
      while (j.versions.length > 1 && JSON.stringify(j).length > 800000) j.versions.shift(); /* keep every version that fits: the oldest go first, only past ~800 KB */
      await putDoc(env, 'mjobs/' + nid, j); return json(j); }
    if (/^[a-f0-9]{16}$/.test(jid) && req.method === 'GET') { const j = await getDoc(env, 'mjobs/' + jid); return j ? json(j.data) : err(404, 'Not found'); }
    const dropMedia = async (u) => { const k = String(u || '').match(/^\/calendar\/m\/([\w.-]+)$/); if (!k) return; await env.DB.prepare('DELETE FROM media WHERE key=?').bind(k[1]).run(); await env.DB.prepare('DELETE FROM nas_media WHERE key=?').bind(k[1]).run(); };
    if (/^[a-f0-9]{16}$/.test(jid) && parts[2] === 'lock' && req.method === 'POST') { // "being edited by": one designer at a time, refreshed every minute while open
      const k = 'lock:' + jid, cur = await nasState(env, k), b = await req.json().catch(() => ({}));
      if (b.release) { if (cur && cur.by === email) await env.DB.prepare('DELETE FROM nas_state WHERE k=?').bind(k).run(); return json({ ok: true }); }
      if (cur && cur.by !== email && now() - cur.at < 150000 && !b.take) return json({ lockedBy: cur.by, name: cur.name || '', at: cur.at });
      const dz = await designerOf(env, email); await setNasState(env, k, { by: email, name: (dz && dz.name) || '', at: now() }); return json({ ok: true });
    }
    if (/^[a-f0-9]{16}$/.test(jid) && parts[2] === 'image' && req.method === 'POST') { // the finished picture in the client's Documents: replaced on every save, the old one deleted unless the client was sent it
      const j = await getDoc(env, 'mjobs/' + jid); if (!j) return err(404, 'Not found'); const b = await req.json().catch(() => ({}));
      if (!/^\/calendar\/m\/[\w.-]+$/.test(b.url || '')) return err(400, 'Bad picture');
      const old = j.data.docImage, kept = j.data.sharedImages || [];
      if (old && old !== b.url && !kept.includes(old)) await dropMedia(old);
      await putDoc(env, 'mjobs/' + jid, { ...j.data, docImage: b.url }); return json({ ok: true, removed: old && old !== b.url && !kept.includes(old) ? 1 : 0 });
    }
    if (/^[a-f0-9]{16}$/.test(jid) && parts[2] === 'shared' && req.method === 'POST') { // remember which pictures the client has, so cleanup never deletes theirs
      const j = await getDoc(env, 'mjobs/' + jid); if (!j) return err(404, 'Not found'); const b = await req.json().catch(() => ({}));
      if (!/^\/calendar\/m\/[\w.-]+$/.test(b.url || '')) return err(400, 'Bad picture');
      const shares = [...(j.data.shares || []), { v: (j.data.shares || []).length + 1, at: new Date().toISOString(), by: email, url: b.url, doc: String(b.doc || '').slice(0, 120), msg: String(b.msg || '').slice(0, 60) }];
      const nd = { ...j.data, sharedImages: [...new Set([...(j.data.sharedImages || []), b.url])], shares }; await putDoc(env, 'mjobs/' + jid, nd); return json(nd);
    }
    if (/^[a-f0-9]{16}$/.test(jid) && !parts[2] && req.method === 'DELETE') { // a saved mockup deleted: its studio picture and studio document go; the client's copies stay
      const j = await getDoc(env, 'mjobs/' + jid); if (j) { if (j.data.docImage && !(j.data.sharedImages || []).includes(j.data.docImage)) await dropMedia(j.data.docImage); await delDoc(env, 'strategy/' + j.data.clientId + '--mk' + jid); }
      await delDoc(env, 'mjobs/' + jid); return json({ ok: true }); }
    return err(404, 'Not found');
  }
  if (!okId) return err(404, 'Not found');
  const doc = await getDoc(env, 'mockups/' + id); if (!doc) return err(404, 'Mockup not found'); const d = doc.data;

  /* Pages: a mockup can hold several PSDs. Page 1 is the record itself (stored on the NAS under the mockup's id);
     each extra page is in d.pages with its own NAS id. ?page=<id> picks one for part / done / file / details. */
  const hex = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const pid = url.searchParams.get('page') || '', pg = !pid || pid === id ? d : (d.pages || []).find((p) => p.id === pid);
  if (!pg) return err(404, 'Page not found');
  const savePg = async (np) => { const nd = pg === d ? { ...d, ...np } : { ...d, pages: (d.pages || []).map((p) => (p.id === pid ? { ...p, ...np } : p)) }; await putDoc(env, 'mockups/' + id, nd); return nd; };
  if (parts[1] === 'pages' && !parts[2] && req.method === 'POST') { // add another PSD to this mockup
    const b = await req.json().catch(() => ({})), size = Number(b.size) || 0, count = Number(b.parts) || 0;
    if (!size || count < 1 || count > 200) return err(400, 'Missing file size'); if ((d.pages || []).length >= 30) return err(400, 'Up to 31 pages per mockup');
    if (!(await live())) return err(503, 'The studio server is offline. Try again when it’s back.');
    const p = { id: hex(), file: String(b.file || '').slice(0, 200), name: String(b.name || b.file || '').replace(/\.(psd|psb)$/i, '').slice(0, 120), size, parts: count, status: 'uploading', at: new Date().toISOString() };
    await putDoc(env, 'mockups/' + id, { ...d, pages: [...(d.pages || []), p] }); return json(p);
  }
  if (parts[1] === 'pages' && /^[a-f0-9]{16}$/.test(parts[2] || '') && req.method === 'DELETE') {
    const p = (d.pages || []).find((x) => x.id === parts[2]); if (!p) return err(404, 'Page not found');
    try { await nas(env, `/mockups/${p.id}`, { method: 'DELETE' }); } catch (e) { return err(503, 'The studio server is offline'); }
    await putDoc(env, 'mockups/' + id, { ...d, pages: d.pages.filter((x) => x.id !== p.id) }); return json({ ok: true });
  }
  if (pg !== d) { // part / done / file / details for an extra page
    if (parts[1] === 'part' && req.method === 'PUT') { const n = Number(parts[2]); if (!Number.isInteger(n) || n < 0 || n >= pg.parts) return err(400, 'Bad piece');
      const sha = String(req.headers.get('x-sha256') || ''); if (!/^[a-f0-9]{64}$/.test(sha)) return err(400, 'Missing piece fingerprint');
      try { return pass(await nas(env, `/mockups/${pg.id}/part/${n}`, { method: 'PUT', body: req.body, headers: { 'x-sha256': sha, 'content-type': 'application/octet-stream', ...(req.headers.get('content-length') ? { 'content-length': req.headers.get('content-length') } : {}) } })); } catch (e) { return err(503, 'The studio server is offline'); } }
    if (parts[1] === 'done' && req.method === 'POST') { let r; try { r = await nas(env, `/mockups/${pg.id}/done`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parts: pg.parts, size: pg.size }) }); } catch (e) { return err(503, 'The studio server is offline'); }
      const out = await r.json().catch(() => ({})); if (!r.ok) return err(r.status, out.error || 'The server couldn’t put the file together'); return json(await savePg({ status: 'ready', sha256: out.sha256 })); }
    if (parts[1] === 'file' && req.method === 'GET') { try { const r = await nas(env, `/mockups/${pg.id}/file`); if (!r.ok) return err(r.status === 404 ? 404 : 503, r.status === 404 ? 'The file isn’t on the server' : 'The studio server is offline'); return pass(r); } catch (e) { return err(503, 'The studio server is offline'); } }
    if (!parts[1] && req.method === 'POST') { const b = await req.json().catch(() => ({})), np = {};
      if (typeof b.pageName === 'string') np.name = b.pageName.slice(0, 120);
      if (typeof b.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.thumb) && b.thumb.length < 300000) np.thumb = b.thumb;
      if (b.check && typeof b.check === 'object') np.check = { result: ['match', 'differs', 'no-preview'].includes(b.check.result) ? b.check.result : 'no-preview', diff: Number(b.check.diff) || 0, at: new Date().toISOString() };
      if (b.info && typeof b.info === 'object') np.info = { width: +b.info.width || 0, height: +b.info.height || 0, mode: String(b.info.mode || '').slice(0, 20), bits: +b.info.bits || 8, layers: +b.info.layers || 0, smart: +b.info.smart || 0 };
      return json(await savePg(np)); }
    return err(404, 'Not found');
  }
  if (parts[1] === 'start' && req.method === 'POST') { // upload the PSD for a mockup that's already in the library
    const b = await req.json().catch(() => ({})), size = Number(b.size) || 0, count = Number(b.parts) || 0;
    if (!size || count < 1 || count > 200) return err(400, 'Missing file size');
    if (d.status === 'ready') return err(409, 'This mockup already has its PSD on the server');
    if (!(await live())) return err(503, 'The studio server is offline. Try again when it’s back.');
    const nd = { ...d, file: String(b.file || '').slice(0, 200), size, parts: count, status: 'uploading' }; await putDoc(env, 'mockups/' + id, nd); return json(nd);
  }
  if (parts[1] === 'part' && req.method === 'PUT') { // one piece, passed straight on to the NAS
    const n = Number(parts[2]); if (!Number.isInteger(n) || n < 0 || n >= d.parts) return err(400, 'Bad piece');
    const sha = String(req.headers.get('x-sha256') || ''); if (!/^[a-f0-9]{64}$/.test(sha)) return err(400, 'Missing piece fingerprint');
    try { return pass(await nas(env, `/mockups/${id}/part/${n}`, { method: 'PUT', body: req.body, headers: { 'x-sha256': sha, 'content-type': 'application/octet-stream', ...(req.headers.get('content-length') ? { 'content-length': req.headers.get('content-length') } : {}) } })); }
    catch (e) { return err(503, 'The studio server is offline'); }
  }
  if (parts[1] === 'done' && req.method === 'POST') { // join the pieces on the NAS
    let r; try { r = await nas(env, `/mockups/${id}/done`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parts: d.parts, size: d.size }) }); } catch (e) { return err(503, 'The studio server is offline'); }
    const out = await r.json().catch(() => ({})); if (!r.ok) return err(r.status, out.error || 'The server couldn’t put the file together');
    const nd = { ...d, status: 'ready', sha256: out.sha256, done: new Date().toISOString() }; await putDoc(env, 'mockups/' + id, nd); return json(nd);
  }
  if (parts[1] === 'license' && req.method === 'PUT') { // optional license file, kept on the NAS next to the PSD
    const n = Number(req.headers.get('content-length') || 0); if (n > 60e6) return err(413, 'License files up to 60 MB');
    let r; try { r = await nas(env, `/mockups/${id}/license`, { method: 'PUT', body: req.body, headers: { 'content-type': req.headers.get('content-type') || 'application/octet-stream', 'x-name': req.headers.get('x-name') || 'license', ...(n ? { 'content-length': String(n) } : {}) } }); }
    catch (e) { return err(503, 'The studio server is offline'); }
    if (!r.ok) return err(r.status === 404 ? 503 : r.status, r.status === 404 ? 'Update studio-store on the NAS to 1.3' : 'The server couldn’t save the license');
    let name = 'license'; try { name = decodeURIComponent(req.headers.get('x-name') || 'license'); } catch (e) {}
    const nd = { ...d, licenseFile: { name: name.slice(0, 200), type: (req.headers.get('content-type') || '').slice(0, 100), at: new Date().toISOString() } }; await putDoc(env, 'mockups/' + id, nd); return json(nd);
  }
  if (parts[1] === 'license' && req.method === 'GET') {
    try { const r = await nas(env, `/mockups/${id}/license`); if (!r.ok) return err(r.status === 404 ? 404 : 503, r.status === 404 ? 'No license file' : 'The studio server is offline'); return pass(r); }
    catch (e) { return err(503, 'The studio server is offline'); }
  }
  if (parts[1] === 'file' && req.method === 'GET') { // open the PSD: streamed from the NAS, never stored here
    try { const r = await nas(env, `/mockups/${id}/file`); if (!r.ok) return err(r.status === 404 ? 404 : 503, r.status === 404 ? 'The file isn’t on the server' : 'The studio server is offline'); return pass(r); }
    catch (e) { return err(503, 'The studio server is offline'); }
  }
  if (!parts[1] && req.method === 'POST') { // edit details, or save the preview and the upload check
    const b = await req.json().catch(() => ({})), m = clean({ ...d, ...b }); if (!m.name || (!m.original && !d.own)) return err(400, 'Name and original link are required');
    const nd = { ...d, ...m }; if (typeof b.pageName === 'string') nd.pageName = b.pageName.slice(0, 120); if (b.licenseFile === null) delete nd.licenseFile;
    if (typeof b.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(b.thumb) && b.thumb.length < 300000) nd.thumb = b.thumb;
    if (b.check && typeof b.check === 'object') nd.check = { result: ['match', 'differs', 'no-preview'].includes(b.check.result) ? b.check.result : 'no-preview', diff: Number(b.check.diff) || 0, at: new Date().toISOString() };
    if (b.info && typeof b.info === 'object') nd.info = { width: +b.info.width || 0, height: +b.info.height || 0, mode: String(b.info.mode || '').slice(0, 20), bits: +b.info.bits || 8, layers: +b.info.layers || 0, smart: +b.info.smart || 0 };
    await putDoc(env, 'mockups/' + id, nd); return json(nd);
  }
  if (!parts[1] && req.method === 'DELETE') {
    const dz = await designerOf(env, email); if (!dz || (!dz.owner && d.by !== email)) return err(403, 'Only the person who uploaded it, or the studio owner, can delete it');
    for (const p of d.pages || []) { try { await nas(env, `/mockups/${p.id}`, { method: 'DELETE' }); } catch (e) { return err(503, 'The studio server is offline. It can be deleted when it’s back.'); } }
    if (d.status !== 'linked' || d.licenseFile) try { const r = await nas(env, `/mockups/${id}`, { method: 'DELETE' }); if (!r.ok && r.status !== 404) return err(503, 'The server couldn’t delete the file'); } catch (e) { return err(503, 'The studio server is offline. It can be deleted when it’s back.'); }
    await delDoc(env, 'mockups/' + id); return json({ ok: true });
  }
  return err(404, 'Not found');
}

/* ---------- the studio desk (desk/, admin.html, project-edit.html) ---------- */
const DESK_PAGES = ['/desk', '/admin', '/admin.html', '/project-edit', '/project-edit.html'];
async function desk(req, env, url) {
  const email = await accessEmail(req, env);
  const dz = await designerOf(env, email);
  if (!email && !url.pathname.startsWith('/desk/api/')) return Response.redirect(url.origin + '/signin?to=' + encodeURIComponent(url.pathname + url.search), 302);
  if (!email || !dz) return new Response('The studio desk is only for the design team. Sign in with your studio email.', { status: email ? 403 : 401 });
  if (url.pathname === '/desk/api/me') return json({ email, owner: dz.owner, name: dz.name || '', github: !!env.GITHUB_TOKEN && dz.owner });
  if (url.pathname.startsWith('/desk/api/github') && !dz.owner) return err(403, 'Only the studio owner can publish the public site');
  if (url.pathname === '/desk/api/github' && req.method === 'POST') {
    if (!env.GITHUB_TOKEN) return err(503, 'GITHUB_TOKEN is not set on the server');
    const { method = 'GET', url: target, body } = await req.json();
    const repo = 'https://api.github.com/repos/' + (env.GITHUB_REPO || 'crescentbutterfly23/my-work');
    const t = new URL(target);
    // Only this repo, only its metadata and file contents.
    if (t.origin !== 'https://api.github.com' || !(t.href === repo || t.href.startsWith(repo + '/contents/') || t.href.startsWith(repo + '?')) || t.pathname.includes('..')) return err(400, 'Not allowed');
    if (!['GET', 'PUT'].includes(method)) return err(400, 'Not allowed');
    const r = await fetch(t.href, { method, headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'crescent-butterfly-desk' }, body: body ? JSON.stringify(body) : undefined });
    return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  if (url.pathname === '/desk/api/circle' || url.pathname.startsWith('/desk/api/circle/')) { await init(env); return circleAdmin(req, env, url, dz, CIRCLE_H); } // Butterfly Circle admin (owner only)
  if (url.pathname === '/desk/api/mockups' || url.pathname.startsWith('/desk/api/mockups/')) { await init(env); return mockupsApi(req, env, url, email); }
  if (url.pathname.startsWith('/desk/api/')) return err(404, 'Not found');
  if (url.pathname === '/desk') return Response.redirect(url.origin + '/desk/', 301);
  return withBar(req, env, await env.ASSETS.fetch(req), email); // the studio dashboard (desk/), admin.html, project-edit.html
}

/* ---------- routes ---------- */
/* ---------- Web Push to the design team (works on iPad/iPhone when the Studio is added to the Home Screen) ----------
   Pushes carry no content: the Studio's service worker asks /calendar/api/unread what's new and shows that.
   The signing key is made on first use and kept sealed in the database, never in code. */
const b64uBytes = (u8) => b64e(String.fromCharCode(...new Uint8Array(u8)));
async function vapid(env) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE path='settings/_vapid' AND deleted=0").first();
  if (row) { const d = JSON.parse(row.data); const jwk = await unseal(env, d.sealed); return { pub: d.pub, key: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) }; }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64uBytes(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  await putDoc(env, 'settings/_vapid', { pub, sealed: await seal(env, jwk), at: new Date().toISOString() });
  return { pub, key: kp.privateKey };
}
async function pushTo(env, emails) {
  try {
    emails = [...new Set(emails.filter(Boolean).map(lc))]; if (!emails.length) return;
    const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='pushsubs' AND deleted=0").all();
    const subs = results.map(r => ({ path: r.path, ...JSON.parse(r.data) })).filter(s => emails.includes(s.email) && s.sub && /^https:\/\//.test(s.sub.endpoint || ''));
    if (!subs.length) return []; const v = await vapid(env), res = [];
    for (const s of subs) {
      const aud = new URL(s.sub.endpoint).origin, head = b64e(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), body = b64e(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:' + (owners(env)[0] || 'studio@example.com') }));
      const sig = b64uBytes(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, new TextEncoder().encode(head + '.' + body)));
      const r = await fetch(s.sub.endpoint, { method: 'POST', headers: { authorization: `vapid t=${head}.${body}.${sig}, k=${v.pub}`, ttl: '86400', urgency: 'high', 'content-length': '0' } }).catch(() => null);
      res.push({ host: new URL(s.sub.endpoint).host, status: r ? r.status : 'network error', body: r && !r.ok ? (await r.text()).slice(0, 200) : '' });
      if (r && (r.status === 404 || r.status === 410)) await delDoc(env, s.path); // that device unsubscribed
    }
    return res;
  } catch (e) { console.log('push failed', e.message); }
}
const notify = (env, emails) => { const p = pushTo(env, emails); if (env.__ctx) env.__ctx.waitUntil(p); return p; };

/* ---------- storage guard: the free plan's database holds 500 MB. Uploads stop at 450 MB so posts,
   messages and settings always have room to save; past that, photos and videos must go elsewhere. */
const DB_LIMIT = 500e6, UPLOAD_STOP = 450e6;
const dbSize = async (env) => { const p = await env.DB.prepare('SELECT 1').run(); return (p.meta && p.meta.size_after) || 0; };
/* ---------- project briefs from the public site (replaces Formspree) ----------
   Saved in the Studio, shown on Today. Spam guards: a hidden field bots fill in, size limits,
   and at most one brief a minute (and 10 a day) from the same connection. */
const CIRCLE_H = { getDoc, putDoc, nas, notifyOwners: (env) => notify(env, owners(env)) };
const BRIEF_ORIGINS = ['https://my-work.crescentbutterfly23.workers.dev', 'https://crescentbutterfly23.github.io'];
const FORM_H = { init, getDoc, putDoc, delDoc, publicUrl, gmailSend, mailReady, putOnServer, inScope, mine, areaOk, siteOrigins: BRIEF_ORIGINS, notify: (env) => notify(env, owners(env)) }; // worker/forms.js
async function brief(req, env) { // start.html now sends through the form "start" (worker/forms.js); this stays for copies of the old page
  const origin = req.headers.get('origin') || '', cors = { 'access-control-allow-origin': BRIEF_ORIGINS.includes(origin) ? origin : BRIEF_ORIGINS[0], 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return out({ error: 'Send the form' }, 405);
  if (origin && !BRIEF_ORIGINS.includes(origin)) return out({ error: 'Not allowed' }, 403);
  let b; try { const t = await req.text(); if (t.length > 20000) return out({ error: 'Too long' }, 413); b = JSON.parse(t); } catch (e) { return out({ error: 'Bad form' }, 400); }
  if (b._gotcha) return out({ ok: true }); // a bot filled the hidden field: pretend it worked
  const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n).trim();
  const d = { name: s(b.name, 120), email: s(b.email, 160), services: s(b.services, 400), stage: s(b.stage, 120), timeline: s(b.timeline, 120), budget: s(b.budget, 120), message: s(b.message, 4000), at: new Date().toISOString(), seen: false };
  if (!d.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return out({ error: 'Name and email needed' }, 400);
  await init(env);
  const ip = req.headers.get('cf-connecting-ip') || '', h = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.MEDIA_SECRET || 'brief'))))).slice(0, 24);
  const recent = await env.DB.prepare("SELECT data FROM docs WHERE col='briefs' AND updated > ?").bind(now() - 86400000).all();
  const mine = recent.results.map(r => JSON.parse(r.data)).filter(x => x.ip === h);
  if (mine.length >= 10 || mine.some(x => Date.parse(x.at) > Date.now() - 60000)) return out({ error: 'Already received, thank you' }, 429);
  d.ip = h; notify(env, owners(env));
  await putDoc(env, 'briefs/b' + Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3))), d);
  return out({ ok: true });
}

/* ---------- private portfolio projects ----------
   Kept only in the Studio database (docs 'pproj/<id>'), never on GitHub. The public project page
   asks for the passcode and sends it here; images come back as signed links that expire with the key. */
async function privateProject(req, env, id) {
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  if (req.method !== 'POST') return out({ error: 'Send the passcode' }, 405);
  await init(env); const tries = 'pass:' + id.slice(0, 80) + ':' + await netOf(req); // counted in the database, so every copy of the site Cloudflare runs shares the count
  if (!(await under(env, tries, 8, 10 * 60e3))) return out({ error: 'Too many tries. Wait a few minutes.' }, 429);
  let b = {}; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch (e) {}
  const d = await getDoc(env, 'pproj/' + id);
  const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(b.code || '')))));
  if (!d || !d.data.passcodeHash || hash !== d.data.passcodeHash) return out({ error: 'That passcode isn’t right.' }, 403);
  await env.DB.prepare('DELETE FROM auth WHERE k=?').bind(tries).run();
  const signM = async (u) => { const m = String(u || '').match(/^\/calendar\/m\/([\w.-]+)$/); if (!m) return u; const pth = 'm/' + m[1]; return '/p/' + b64e(pth) + '.' + await sign(env, pth) + (m[1].match(/\.\w+$/) || [''])[0]; };
  const walk = async (v) => { if (typeof v === 'string') return signM(v); if (Array.isArray(v)) return Promise.all(v.map(walk)); if (v && typeof v === 'object') { const o = {}; for (const [kk, vv] of Object.entries(v)) if (kk !== 'passcodeHash') o[kk] = await walk(vv); return o; } return v; };
  return out({ project: await walk(d.data) });
}

/* ---------- Logic connectors (web builder recipes): the page asks, this Worker calls the service with the stored keys and returns the answer ---------- */
const hookTries = new Map();
async function runHook(c, vars) {
  const fill = (t, enc) => String(t || '').replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (m, k) => { const v = vars[k] == null ? '' : String(vars[k]); return enc ? encodeURIComponent(v) : v; });
  let u; try { u = new URL(fill(c.url, true)); } catch (e) { throw new Error('That web address isn’t complete. It should start with https://'); }
  if (u.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/.test(u.hostname) || /\.(local|internal)$/.test(u.hostname)) throw new Error('Connectors can only call public https:// addresses');
  const headers = { accept: 'application/json, text/plain, */*', 'user-agent': 'CrescentButterflyStudio/1.0' };
  for (const h of c.headers || []) if (h.k && /^[\w-]+$/.test(h.k)) headers[h.k.toLowerCase()] = h.secret ? h.v : fill(h.v);
  let body; if (c.method && c.method !== 'GET' && (c.body || []).length) { const o = {}; for (const x of c.body) if (x.k) o[x.k] = fill(x.v);
    if (c.bodyAs === 'form') { body = new URLSearchParams(o).toString(); headers['content-type'] = 'application/x-www-form-urlencoded'; } else { body = JSON.stringify(o); headers['content-type'] = headers['content-type'] || 'application/json'; } }
  const r = await fetch(u.href, { method: c.method || 'GET', headers, body, redirect: 'follow' });
  const txt = (await r.text()).slice(0, 400000); let data; try { data = JSON.parse(txt); } catch (e) { data = { text: txt.slice(0, 20000) }; }
  return { status: r.status, ok: r.ok, data };
}
async function siteHook(req, env, ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
  const out = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  let b; try { const t = await req.text(); if (t.length > 20000) return out({ error: 'Too long' }, 413); b = JSON.parse(t); } catch (e) { return out({ error: 'Bad request' }, 400); }
  const client = String(b.client || ''), id = String(b.conn || ''); if (!/^[\w-]{1,60}$/.test(client) || !/^[\w-]{1,40}$/.test(id)) return out({ error: 'Bad connector' }, 400);
  const ip = req.headers.get('cf-connecting-ip') || '', k = ip + '|' + client + '|' + id, nowT = Date.now(), recent = (hookTries.get(k) || []).filter((t) => nowT - t < 60000);
  if (recent.length >= 30) return out({ error: 'Too many requests. Wait a minute.' }, 429); recent.push(nowT); hookTries.set(k, recent); if (hookTries.size > 5000) hookTries.clear();
  const vars = {}; for (const [kk, v] of Object.entries(b.vars && typeof b.vars === 'object' ? b.vars : {}).slice(0, 40)) vars[String(kk).slice(0, 60)] = String(v == null ? '' : v).slice(0, 2000);
  await init(env); const doc = await getDoc(env, 'wlogic/' + client), c = doc && doc.data.conns && doc.data.conns[id]; if (!c) return out({ error: 'This connector isn’t set up' }, 404);
  const cacheable = (c.method || 'GET') === 'GET', key = cacheable ? new Request('https://hook.cache/' + client + '/' + id + '?' + new URLSearchParams(vars).toString()) : null;
  if (key) { const hit = await caches.default.match(key); if (hit) return hit; }
  let res; try { res = await runHook(c, vars); } catch (e) { return out({ error: e.message }, 400); }
  const resp = new Response(JSON.stringify(res), { headers: { 'content-type': 'application/json', 'cache-control': cacheable && res.ok ? 'public, max-age=60' : 'no-store', ...cors } });
  if (key && res.ok && ctx && ctx.waitUntil) ctx.waitUntil(caches.default.put(key, resp.clone())); return resp;
}

/* ---------- live lists on client sites (js/cb-site.js, option E): public fields only, photos as signed public links, cached 5 minutes ---------- */
async function siteFeed(req, env, url, ctx) {
  const cors = { 'access-control-allow-origin': '*' }, client = url.searchParams.get('client') || '', kind = url.searchParams.get('kind') || 'products';
  if (!/^[\w-]{1,60}$/.test(client) || !/^(products|services|events)$/.test(kind)) return new Response('{"error":"Bad list"}', { status: 400, headers: { 'content-type': 'application/json', ...cors } });
  const cache = caches.default, key = new Request(url.origin + '/feed?client=' + client + '&kind=' + kind);
  const hit = await cache.match(key); if (hit) return hit;
  await init(env);
  const col = kind === 'events' ? 'events' : 'products';
  const rows = (await env.DB.prepare("SELECT data FROM docs WHERE col=? AND deleted=0").bind(col).all()).results || [];
  const today = new Date().toISOString().slice(0, 10);
  let items = rows.map((r) => JSON.parse(r.data)).filter((d) => (d.clientId || d.client) === client && d.status !== 'archived' && d.status !== 'draft');
  if (kind === 'products') items = items.filter((d) => d.kind !== 'service'); if (kind === 'services') items = items.filter((d) => d.kind === 'service');
  if (kind === 'events') items = items.filter((d) => !(d.end || d.date || d.start) || String(d.end || d.date || d.start).slice(0, 10) >= today).sort((a, b) => String(a.date || a.start || '').localeCompare(String(b.date || b.start || '')));
  const out = [];
  for (const d of items.slice(0, 60)) { const ph = d.photos && d.photos[0] && d.photos[0].url; let photo = '';
    if (ph) { try { photo = await publicUrl(env, url.origin, ph); } catch (e) { photo = ''; } }
    out.push({ name: d.name || d.title || '', category: d.category || d.type || '', price: d.price || '', description: String(d.description || '').slice(0, 600), link: d.link || '', photo, date: d.date || d.start || '', end: d.end || '', place: d.place || '' }); }
  const res = new Response(JSON.stringify({ items: out }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300', ...cors } });
  if (ctx && ctx.waitUntil) ctx.waitUntil(cache.put(key, res.clone())); return res;
}

/* ---------- web builder forms (js/cb-site.js): each sent form becomes a thread in the client's inbox, like the support chat,
   plus an email to the business through the studio's Gmail. Spam: hidden field, too-fast check, per-visitor daily limit. */
async function siteForm(req, env) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
  const out = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  let b; try { const t = await req.text(); if (t.length > 12000) return out({ error: 'That’s too long to send' }, 413); b = JSON.parse(t); } catch (e) { return out({ error: 'Bad form' }, 400); }
  const client = String(b.client || ''); if (!/^[\w-]{1,60}$/.test(client)) return out({ error: 'This form isn’t connected' }, 400);
  if (b._gotcha || (+b.ms > 0 && +b.ms < 2500)) return out({ ok: true }); // a bot: pretend it worked
  const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n).trim();
  const F = Object.entries(b.fields && typeof b.fields === 'object' ? b.fields : {}).slice(0, 25).map(([k, v]) => [s(k, 60), s(v, 3000)]).filter(([k, v]) => k && v);
  if (!F.length) return out({ error: 'Fill in the form first' }, 400);
  const pick = (re) => (F.find(([k]) => re.test(k)) || [])[1] || '';
  const email = pick(/e-?mail|correo/i), name = pick(/name|nombre/i);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out({ error: 'Check the email address' }, 400);
  await init(env);
  const biz = await getDoc(env, 'clients/' + client); if (!biz) return out({ error: 'This form isn’t connected' }, 404);
  const ip = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode((req.headers.get('cf-connecting-ip') || '') + '|' + (env.MEDIA_SECRET || 'form'))))).slice(0, 24), day = Date.now() - 86400000;
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col='chats' AND updated > ?").bind(day).all();
  if (r.results.map(x => JSON.parse(x.data)).filter(x => x.ip === ip && x.form && Date.parse(x.started) > day).length >= 8) return out({ error: 'Please try again tomorrow' }, 429);
  const form = s(b.form, 80) || 'Website form', now = new Date().toISOString();
  const text = '📝 ' + form + '\n' + F.map(([k, v]) => k + ': ' + v).join('\n');
  const id = client + '-f' + hex(crypto.getRandomValues(new Uint8Array(10)));
  await putDoc(env, 'chats/' + id, { clientId: client, started: now, ip, form, page: s(b.page, 300), msgs: [{ from: 'visitor', text, at: now }], unread: true, closed: false, ...(name ? { name } : {}), ...(email ? { email } : {}) });
  notify(env, owners(env));
  const to = biz.data && (biz.data.formEmail || biz.data.email);
  if (mailReady(env) && to) { const e2 = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const txt = form + ' from your website\n\n' + F.map(([k, v]) => k + ': ' + v).join('\n') + '\n\nIt’s also in your Studio inbox.' + (email ? ' Their email: ' + email : '');
    const p = gmailSend(env, to, form + (name ? ' from ' + name : ''), txt, `<div style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#14110f;max-width:560px"><p><b>${e2(form)}</b> from your website${b.page ? ' (' + e2(s(b.page, 300)) + ')' : ''}</p><table style="border-collapse:collapse">${F.map(([k, v]) => `<tr><td style="padding:6px 14px 6px 0;color:#6b625d;vertical-align:top">${e2(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${e2(v)}</td></tr>`).join('')}</table><p style="color:#6b625d;font-size:13px">It’s also in your Studio inbox.${email ? ' Their email: ' + e2(email) : ''}</p></div>`).catch((e) => console.log('form email failed', e.message));
    if (env.__ctx) env.__ctx.waitUntil(p); }
  return out({ ok: true });
}

/* ---------- website support chat (js/cb-chat.js on client sites, any domain) ----------
   A visitor's browser keeps a random token; the thread id is derived from it, so only that
   browser can read its thread. Replies come from the client hub or the Studio. */
async function chat(req, env, url) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  let b = {}; if (req.method === 'POST') { try { const t = await req.text(); if (t.length > 8000) return out({ error: 'Too long' }, 413); b = JSON.parse(t); } catch (e) { return out({ error: 'Bad message' }, 400); } }
  const client = String(b.client || url.searchParams.get('client') || ''), token = String(b.token || url.searchParams.get('token') || '');
  if (!/^[\w-]{1,60}$/.test(client) || !/^[A-Za-z0-9]{24,64}$/.test(token)) return out({ error: 'Bad chat' }, 400);
  await init(env);
  const biz = await getDoc(env, 'clients/' + client); if (!biz) return out({ error: 'Chat is not available' }, 404);
  const id = client + '-' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token + '|' + (env.MEDIA_SECRET || 'chat'))))).slice(0, 24), path = 'chats/' + id;
  const cur = await getDoc(env, path), msgs = cur ? cur.data.msgs || [] : [];
  const view = () => msgs.map(m => ({ from: m.from === 'team' ? 'team' : 'you', text: m.text, at: m.at }));
  if (req.method === 'GET') return out({ msgs: view() });
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  if (b._gotcha) return out({ msgs: view() }); // a bot filled the hidden field
  const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n).trim();
  const text = s(b.text, 2000); if (!text) return out({ error: 'Write a message' }, 400);
  const name = s(b.name, 100), email = s(b.email, 160);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out({ error: 'Check the email' }, 400);
  const day = Date.now() - 86400000, mineToday = msgs.filter(m => m.from !== 'team' && Date.parse(m.at) > day);
  if (mineToday.length >= 40 || mineToday.some(m => Date.parse(m.at) > Date.now() - 2000)) return out({ error: 'One moment, please' }, 429);
  const ip = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode((req.headers.get('cf-connecting-ip') || '') + '|' + (env.MEDIA_SECRET || 'chat'))))).slice(0, 24);
  if (!cur) { const r = await env.DB.prepare("SELECT data FROM docs WHERE col='chats' AND updated > ?").bind(day).all();
    if (r.results.map(x => JSON.parse(x.data)).filter(x => x.ip === ip && Date.parse(x.started) > day).length >= 5) return out({ error: 'Please try again tomorrow' }, 429); }
  msgs.push({ from: 'visitor', text, at: new Date().toISOString() });
  const d = { ...(cur ? cur.data : { clientId: client, started: new Date().toISOString(), ip, page: s(b.page, 300) }), msgs, unread: true, closed: false };
  if (name) d.name = name; if (email) d.email = email;
  await putDoc(env, path, d); notify(env, owners(env));
  return out({ msgs: view() });
}

/* ---------- client automations: once a day (after 8 am New York time) ----------
   eventPosts — draft posts for upcoming events, written only from what the client entered for the event
   reminders  — a message when posts have waited 2+ days for the client's OK (at most every 3 days)
   monthly    — on the 1st, a short report with counts from the calendar (no invented numbers) */
/* ---------- "Comment WORD and we'll DM you" ----------
   dmauto/<mediaId> = { clientId, mediaId, on, words: ["GUIDE"], dm: "text with the link", link, replies: ["Sent! Check your DMs"], done: [commentIds], sent, lastErr, lastAt }
   Every 5 minutes (and right away when Instagram's webhook pings us) we read the post's newest comments, and for each new one that has a keyword:
   send the commenter a private reply (Instagram's comment-to-DM, allowed once per comment within 7 days) and answer the comment publicly. */
const dmMatch = (text, words) => { const t = ' ' + String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' '; return (words || []).some((w) => { const k = String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return k && t.includes(' ' + k + ' '); }); };
async function commentDms(env, onlyMedia) {
  await init(env);
  const rows = (await env.DB.prepare("SELECT path, data FROM docs WHERE col='dmauto' AND deleted=0").all()).results || [];
  for (const r of rows) { const A = JSON.parse(r.data), mid = r.path.split('/')[1]; if (!A.on || (onlyMedia && onlyMedia !== mid)) continue;
    try {
      const t = await metaTarget(env, A.clientId); if (!t || !t.igId) { A.lastErr = 'Instagram isn’t connected for this client'; await putDoc(env, r.path, A); continue; }
      const B = t.base || GRAPH, me = String(t.igId), done = new Set(A.done || []); let sent = 0, errs = '';
      const res = await graph('/' + mid + '/comments', { fields: 'id,text,timestamp,from{id,username},username', limit: 50, access_token: t.token }, 'GET', B);
      for (const c of res.data || []) {
        if (done.has(c.id)) continue; done.add(c.id);
        const who = (c.from && c.from.id) || ''; if (who === me || (c.username && A.self && c.username === A.self)) continue; // skip the account's own comments
        if (Date.now() - new Date(c.timestamp).getTime() > 7 * 864e5) continue; // Instagram only allows the DM within 7 days
        if (!dmMatch(c.text, A.words)) continue;
        const text = String(A.dm || '').replace(/\{name\}/g, c.username ? '@' + c.username : '').trim() + (A.link && !String(A.dm || '').includes(A.link) ? '\n' + A.link : '');
        try { await graph('/' + (t.pageId || 'me') + '/messages', { recipient: JSON.stringify({ comment_id: c.id }), message: JSON.stringify({ text }), access_token: t.token }, 'POST', B); sent++; }
        catch (e) { errs = String(e.message || e); continue; }
        const rp = (A.replies || []).filter(Boolean); if (rp.length) { try { await graph('/' + c.id + '/replies', { message: rp[(A.sent + sent) % rp.length].replace(/\{name\}/g, c.username ? '@' + c.username : ''), access_token: t.token }, 'POST', B); } catch (e) {} }
      }
      A.done = [...done].slice(-3000); A.sent = (A.sent || 0) + sent; A.lastAt = new Date().toISOString();
      A.lastErr = errs ? (/permission|scope|#10|#200|#3\b/i.test(errs) ? 'Instagram didn’t allow the DM. Reconnect Instagram in Settings and allow messages.' : errs) : ''; await putDoc(env, r.path, A);
    } catch (e) { A.lastErr = String(e.message || e); try { await putDoc(env, r.path, A); } catch (e2) {} }
  }
}
/* Server C: after every 15-minute TerraMaster check. Down for 2 checks in a row (~30 min) → push + email to the studio, and the
   app shows a banner. Back up → another alert. Keeps 7 days of checks for an uptime %. Written into the health record, so /api/nas
   (and the sidebar) get it with no extra request. */
async function teamAlert(env, subject, lines) { // the studio's own team only: a push, and an email
  const team = String(env.DESIGNERS || '').split(',').map(lc).filter(Boolean), origin = env.PUBLIC_ORIGIN || 'https://my-work.crescentbutterfly23.workers.dev';
  try { await pushTo(env, team); } catch (e) {} for (const e of team) { try { await studioMail(env, e, subject, lines, ['Open the Studio', origin + '/desk/']); } catch (x) {} } }
async function nasWatch(env) {
  await init(env);
  const row = await env.DB.prepare("SELECT v FROM nas_state WHERE k='health'").first(); if (!row) return;
  const h = JSON.parse(row.v), wr = await env.DB.prepare("SELECT v FROM nas_state WHERE k='watch'").first(), w = wr ? JSON.parse(wr.v) : { fails: 0, down: false, hist: [] };
  const t = h.checked || Date.now(); if (w.lastT === t) return; w.lastT = t; // one entry per check
  w.fails = h.ok ? 0 : (w.fails || 0) + 1;
  w.hist = (w.hist || []).concat([[Math.round(t / 1000), h.ok ? 1 : 0]]).filter((x) => x[0] * 1000 > Date.now() - 7 * 864e5).slice(-800);
  const alert = (subject, lines) => teamAlert(env, subject, lines);
  if (!w.down && w.fails >= 2 && !(await planned(env))) { w.down = true; w.downSince = h.lastOk || t; w.alerted = Date.now();
    await alert('The studio server (TerraMaster) is down', ['The TerraMaster hasn’t answered the last two checks (about 30 minutes).', 'The app keeps working from Cloudflare’s copy, and changes wait until the server is back. Files kept only on the server won’t open until then.', 'Check that it’s on and connected to the internet.']); }
  else if (w.down && h.ok) { const mins = Math.round((Date.now() - (w.downSince || t)) / 60000); w.down = false; w.lastOutage = { from: w.downSince, to: t }; delete w.downSince;
    await alert('The studio server (TerraMaster) is back', [`It’s answering again after about ${mins < 90 ? mins + ' minutes' : Math.round(mins / 60) + ' hours'}.`, 'Changes saved while it was down are syncing now.']); }
  const up = w.hist.length ? Math.round(w.hist.filter((x) => x[1]).length / w.hist.length * 1000) / 10 : null;
  const full = h.totalBytes ? 1 - (h.freeBytes || 0) / h.totalBytes : 0;
  if (full >= 0.9 && !w.fullWarned) { w.fullWarned = Date.now(); await alert('The studio server is almost full', [`The TerraMaster is ${Math.round(full * 100)}% full. Free some space or add a drive soon.`]); } else if (full < 0.85) delete w.fullWarned;
  // up, but nothing copied for a day: the backup isn't running
  const ls = await env.DB.prepare("SELECT v FROM nas_state WHERE k='last_sync'").first(), lastCopy = ls ? JSON.parse(ls.v).at || 0 : 0, stale = !!(h.ok && lastCopy && Date.now() - lastCopy > 864e5);
  if (stale && !w.copyWarned) { w.copyWarned = Date.now(); await alert('The studio server’s backup copy has stopped', ['The TerraMaster is on, but no backup copy has finished for more than a day.', 'Your data is safe on Cloudflare. Ask Claude to look at the copy.']); } else if (h.ok && !stale) delete w.copyWarned;
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO nas_state (k, v) VALUES ('watch', ?)").bind(JSON.stringify(w)),
    env.DB.prepare("UPDATE nas_state SET v=? WHERE k='health'").bind(JSON.stringify({ ...h, down: !!w.down, downSince: w.downSince || null, fails: w.fails, copyStale: stale, uptime7: up, checks7: w.hist.length, lastOutage: w.lastOutage || null })),
  ]);
}
/* ---------- Business Hub boards (hboards/<client>--<board>) ---------- */
const BCOL_TYPES = new Set(['status', 'person', 'date', 'text', 'number']), BAUTO = new Set(['status', 'date', 'weekly', 'overdue']);
function cleanBoard(b, me) {
  const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n), k = (v) => s(v, 30).replace(/[^\w-]/g, '');
  const color = (c) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#9aa0a6';
  const columns = (Array.isArray(b.columns) ? b.columns : []).slice(0, 30).map((c) => ({ id: k(c.id), name: s(c.name, 60) || 'Column', type: BCOL_TYPES.has(c.type) ? c.type : 'text', ...(c.type === 'status' ? { labels: (Array.isArray(c.labels) ? c.labels : []).slice(0, 20).map((l) => ({ id: k(l.id), name: s(l.name, 40), color: color(l.color) })).filter((l) => l.id) } : {}) })).filter((c) => c.id);
  const C = Object.fromEntries(columns.map((c) => [c.id, c]));
  const groups = (Array.isArray(b.groups) ? b.groups : []).slice(0, 30).map((g) => ({ id: k(g.id), name: s(g.name, 60) || 'Group', color: color(g.color) })).filter((g) => g.id);
  const cell = (c, v) => c.type === 'number' ? (v === '' || v == null || !isFinite(+v) ? '' : +v) : c.type === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '') : c.type === 'status' ? ((c.labels || []).some((l) => l.id === v) ? v : '') : c.type === 'person' ? s(v, 160).toLowerCase() : s(v, 2000);
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 2000).map((r) => ({ id: k(r.id), group: k(r.group), name: s(r.name, 200) || 'Item', cells: Object.fromEntries(Object.entries(r.cells || {}).filter(([c]) => C[c]).map(([c, v]) => [c, cell(C[c], v)])) })).filter((r) => r.id);
  const autos = (Array.isArray(b.autos) ? b.autos : []).slice(0, 20).map((a) => ({ id: k(a.id), when: BAUTO.has(a.when) ? a.when : 'status', col: k(a.col), value: k(a.value), done: k(a.done), act: a.act === 'message' ? 'message' : a.act === 'sale' ? 'sale' : 'email', ...(a.act === 'sale' ? { amt: k(a.amt) } : {}), to: s(a.to, 160).toLowerCase(), on: a.on !== false })).filter((a) => a.id);
  return { clientId: me.clientId, name: s(b.name, 80) || 'Board', area: 'boards', template: k(b.template), columns, groups, rows, autos, updated: new Date().toISOString(), by: me.email };
}
/* who a rule reaches: a team member's email (only people on the client's account), 'owner' = the main person, 'row' = the person in the row's person column */
async function boardTeam(env, cid) { const c = await getDoc(env, 'clients/' + cid); const d = (c && c.data) || {}, P = d.people || {}, logins = (d.logins || []).map(lc);
  return { name: d.client || '', logins, owner: logins.find((e) => !(P[e] && Array.isArray(P[e].areas))) || logins[0] || '', lang: ((await getDoc(env, 'contracts/' + cid)) || { data: {} }).data.lang || 'es' }; }
const boardTo = (T, a, row, B) => { let to = a.to; if (to === 'owner') to = T.owner; else if (to === 'row') { const pc = B.columns.find((c) => c.type === 'person'); to = pc && row ? row.cells[pc.id] : ''; } return T.logins.includes(to) ? to : ''; };
async function boardSay(env, T, cid, a, to, subject, lines) {
  if (a.act === 'message') { const id = 'm' + Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3)));
    return putDoc(env, 'msgs/' + id, { clientId: cid, from: 'client', byName: T.lang === 'es' ? 'Automatización' : 'Automation', by: 'auto', channel: 'web', at: new Date().toISOString(), text: subject + '\n' + lines.join('\n') }); }
  if (!to || !String(env.GMAIL_APP_PASSWORD || '').trim()) return;
  return gmailSend(env, to, subject, lines.join('\n') + '\n\n' + (T.name || ''), `<div style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#14110f;max-width:560px"><p><b>${e2(subject)}</b></p>${lines.map((l) => `<p style="margin:4px 0">${e2(l)}</p>`).join('')}</div>`);
}
const bLabel = (B, colId, v) => { const c = B.columns.find((x) => x.id === colId); return c && c.type === 'status' ? ((c.labels || []).find((l) => l.id === v) || {}).name || '' : String(v == null ? '' : v); };
async function boardStatusRules(env, cid, path, old, B) { // runs when a board is saved: "when status changes to X"
  const rules = B.autos.filter((a) => a.on && a.when === 'status' && a.act !== 'sale' && a.col && a.value); if (!rules.length) return; // "add it to Sales" is boardSales in money.js
  const O = Object.fromEntries(((old && old.rows) || []).map((r) => [r.id, r])); let T = null, sent = 0;
  for (const a of rules) for (const r of B.rows) { if (sent >= 10) return; if (r.cells[a.col] !== a.value || (O[r.id] && O[r.id].cells[a.col] === a.value) || !O[r.id] && !old) continue;
    T = T || await boardTeam(env, cid); const es = T.lang === 'es', st = bLabel(B, a.col, a.value);
    await boardSay(env, T, cid, a, boardTo(T, a, r, B), es ? `${B.name}: “${r.name}” pasó a ${st}` : `${B.name}: “${r.name}” is now ${st}`, [es ? `En el tablero ${B.name}.` : `On the ${B.name} board.`]); sent++; }
}
async function boardRules(env) { // daily, from the cron: date reached, overdue, and the Monday summary
  await init(env); const ny = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })), today = ny.toISOString().slice(0, 10), monday = ny.getDay() === 1;
  if (ny.getHours() < 8) return; const rows = (await env.DB.prepare("SELECT path, data FROM docs WHERE col='hboards' AND deleted=0").all()).results;
  const hubOk = {};
  for (const r of rows) { let B; try { B = JSON.parse(r.data); } catch (e) { continue; } const cid = B.clientId, rules = (B.autos || []).filter((a) => a.on && a.when !== 'status' && a.act !== 'sale'); if (!cid || !rules.length) continue;
    if (!(cid in hubOk)) { const c = await getDoc(env, 'clients/' + cid); hubOk[cid] = !!(c && hubOn(c.data)); } if (!hubOk[cid]) continue;
    const fired = B.fired || {}, T = await boardTeam(env, cid), es = T.lang === 'es'; let changed = false, n = 0;
    for (const a of rules) { if (n >= 20) break; const key = a.id + ':' + today; if (fired[key]) continue;
      if (a.when === 'weekly') { if (!monday) continue; const end = new Date(Date.parse(today + 'T12:00') + 6 * 864e5).toISOString().slice(0, 10), dc = a.col || (B.columns.find((c) => c.type === 'date') || {}).id;
        const wk = B.rows.filter((x) => dc && x.cells[dc] >= today && x.cells[dc] <= end), sc = B.columns.find((c) => c.type === 'status');
        await boardSay(env, T, cid, a, boardTo(T, a, null, B), es ? `${B.name}: esta semana (${wk.length})` : `${B.name}: this week (${wk.length})`, wk.length ? wk.map((x) => `${x.cells[dc]} · ${x.name}${sc && x.cells[sc.id] ? ' · ' + bLabel(B, sc.id, x.cells[sc.id]) : ''}`) : [es ? 'Nada con fecha esta semana.' : 'Nothing dated this week.']); fired[key] = 1; changed = true; n++; continue; }
      for (const x of B.rows) { const dv = x.cells[a.col]; if (!dv) continue; const sc = a.done && B.columns.find((c) => c.type === 'status');
        if (a.when === 'date' && dv !== today) continue;
        if (a.when === 'overdue' && (dv >= today || (sc && x.cells[sc.id] === a.done))) continue;
        const k2 = a.id + ':' + x.id + ':' + (a.when === 'overdue' ? today.slice(0, 8) + (+today.slice(8) < 15 ? 'a' : 'b') : dv); if (fired[k2]) continue; // overdue: at most twice a month per row
        const to = a.when === 'overdue' && !a.to ? T.owner : boardTo(T, a, x, B);
        await boardSay(env, T, cid, a, to, a.when === 'overdue' ? (es ? `Vencido: ${x.name} (${B.name})` : `Overdue: ${x.name} (${B.name})`) : (es ? `Hoy: ${x.name} (${B.name})` : `Today: ${x.name} (${B.name})`), [es ? `Fecha: ${dv}` : `Date: ${dv}`]); fired[k2] = 1; changed = true; if (++n >= 20) break; } }
    if (changed) { const keep = Object.fromEntries(Object.entries(fired).filter(([k]) => (k.match(/\d{4}-\d{2}/) || [''])[0] >= today.slice(0, 4) - 1 + today.slice(4, 7))); await putDoc(env, r.path, { ...B, fired: keep }); } }
}
async function lateInvoices(env) { // from the cron, 8 am to 8 pm: overdue studio invoices, only to clients who turned it on in Financials
  if (!String(env.GMAIL_APP_PASSWORD || '').trim()) return; await init(env); const ny = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); if (ny.getHours() < 8 || ny.getHours() >= 20) return;
  return invoiceReminders(env, { getDoc, adminOf, hubOn, send: (env, to, subject, lines, link) => gmailSend(env, to, subject, lines.join('\n\n') + (link ? `\n\n${link.text}: ${link.url}` : ''), `<div style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#14110f;max-width:560px"><p><b>${e2(subject)}</b></p>${lines.map((l) => `<p>${e2(l)}</p>`).join('')}${link ? `<p><a href="${e2(link.url)}">${e2(link.text)}</a></p>` : ''}</div>`) }, ny.toISOString().slice(0, 10)); }
/* ---------- Studio task board (desk/tasks.html): request steps live on mtopics (step, stepAt); follow-ups in settings/taskflow ---------- */
function cleanTcols(b, cid, me) { b = b || {}; const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n), k = (v) => s(v, 30).replace(/[^\w-]/g, '');
  const T = new Set(['text', 'number', 'date', 'status', 'check']), color = (c) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#9aa0a6';
  const columns = (Array.isArray(b.columns) ? b.columns : []).slice(0, 20).map((c) => ({ id: k(c.id), name: s(c.name, 60) || 'Column', type: T.has(c.type) ? c.type : 'text', ...(c.type === 'status' ? { labels: (Array.isArray(c.labels) ? c.labels : []).slice(0, 20).map((l) => ({ id: k(l.id), name: s(l.name, 40), color: color(l.color) })).filter((l) => l.id && l.name) } : {}) })).filter((c) => c.id);
  const C = Object.fromEntries(columns.map((c) => [c.id, c])), cell = (c, v) => c.type === 'number' ? (v === '' || v == null || !isFinite(+v) ? undefined : +v) : c.type === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : undefined) : c.type === 'status' ? ((c.labels || []).some((l) => l.id === v) ? v : undefined) : c.type === 'check' ? (v === true ? true : undefined) : (s(v, 500) || undefined);
  const cells = {}; for (const [tp, row] of Object.entries(b.cells && typeof b.cells === 'object' ? b.cells : {}).slice(0, 2000)) { const t = k(tp.slice(0, 80)) && String(tp).replace(/[^\w-]/g, '').slice(0, 80); if (!t || !row || typeof row !== 'object') continue; const o = {}; for (const [c, v] of Object.entries(row)) { if (!C[c]) continue; const x = cell(C[c], v); if (x !== undefined) o[c] = x; } if (Object.keys(o).length) cells[t] = o; }
  return { clientId: cid, columns, cells, updated: new Date().toISOString(), by: (me && me.email) || '' }; }
async function taskFollowups(env) { // from the cron: "after N days in step X, remind the client (in their Messages) or the assignee (by email)"
  await init(env); const ny = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); if (ny.getHours() < 8 || ny.getHours() >= 20) return;
  const F = ((await getDoc(env, 'settings/taskflow')) || { data: {} }).data, rules = (Array.isArray(F.autos) ? F.autos : []).filter((a) => a && a.on !== false && a.id && a.step && +a.days > 0); if (!rules.length) return;
  const rows = (await env.DB.prepare("SELECT path, data FROM docs WHERE col='mtopics' AND deleted=0").all()).results, now = Date.now(); let n = 0;
  for (const r of rows) { if (n >= 20) break; let t; try { t = JSON.parse(r.data); } catch (e) { continue; }
    if (!t || !t.step || !t.stepAt || t.archived || t.studio === false || !t.clientId) continue; const fu = t.fu || {}; let changed = false;
    for (const a of rules) { if (a.step !== t.step || now - Date.parse(t.stepAt) < +a.days * 864e5) continue; const key = a.id + ':' + t.stepAt; if (fu[key]) continue;
      const tp = r.path.slice(('mtopics/' + t.clientId + '-').length), no = t.no ? '#' + String(t.no).padStart(4, '0') + ' ' : '', name = String(t.name || 'your request').slice(0, 120);
      if (a.to === 'client') { const text = String(a.text || '').trim().slice(0, 1000) || `Just checking in on ${name}. Let me know when you have a moment.`;
        await putDoc(env, 'msgs/m' + now.toString(36) + hex(crypto.getRandomValues(new Uint8Array(3))), { clientId: t.clientId, from: 'designer', by: 'auto', channel: 'web', topic: tp, at: new Date().toISOString(), text }); }
      else { const to = lc(t.assignee || owners(env)[0] || ''); if (!to || !String(env.GMAIL_APP_PASSWORD || '').trim()) { fu[key] = 1; changed = true; continue; }
        const days = Math.floor((now - Date.parse(t.stepAt)) / 864e5), subj = `Task board: ${no}${name} is still ${String(a.stepName || t.step)} (${days} day${days === 1 ? '' : 's'})`, note = String(a.text || '').trim().slice(0, 1000);
        await gmailSend(env, to, subj, (note ? note + '\n\n' : '') + 'Open the task board: /desk/tasks.html', `<div style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#14110f;max-width:560px"><p><b>${e2(subj)}</b></p>${note ? `<p>${e2(note)}</p>` : ''}<p>Open the task board in the Studio to move it along.</p></div>`); }
      fu[key] = 1; changed = true; n++; }
    if (changed) await putDoc(env, r.path, { ...t, fu }); }
}
async function automations(env, force) {
  await init(env);
  const ny = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })), today = ny.toISOString().slice(0, 10);
  const run = (await getDoc(env, 'settings/_autorun')) || { data: {} }, last = run.data;
  if (!force && (ny.getHours() < 8 || last.day === today)) return { skipped: true };
  const all = async (c) => (await env.DB.prepare('SELECT path, data, updated FROM docs WHERE col=? AND deleted=0').bind(c).all()).results.map(r => ({ id: r.path.split('/')[1], _u: r.updated, ...JSON.parse(r.data) }));
  const [autos, clients, events, posts, msgs, contracts, topics] = await Promise.all(['autos', 'clients', 'events', 'posts', 'msgs', 'contracts', 'mtopics'].map(all));
  const lang = (cid) => ((contracts.find(k => k.id === cid) || {}).lang) || 'es', done = [];
  const say = async (cid, text, extra = {}) => { const id = 'm' + Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3)));
    await putDoc(env, 'msgs/' + id, { clientId: cid, from: 'designer', byName: 'Studio (automatic)', by: 'auto', channel: 'web', at: new Date().toISOString(), text, ...extra }); };
  const day = (iso, L, o) => new Date(iso + 'T12:00').toLocaleDateString(L === 'es' ? 'es' : 'en-US', o || { weekday: 'long', day: 'numeric', month: 'long' });
  for (const a of autos) {
    const cid = a.id, c = clients.find(x => x.id === cid); if (!c) continue; const L = lang(cid);
    const plats = Object.keys(c.profiles || {}).filter(k => ['instagram', 'facebook', 'tiktok', 'linkedin', 'threads', 'x', 'pinterest', 'youtube'].includes(k)); const P = plats.length ? plats : ['instagram'];
    if (a.eventPosts) for (const ev of events.filter(e => e.clientId === cid && e.status !== 'archived' && e.date && e.date >= today)) {
      const days = (Date.parse(ev.date + 'T12:00') - Date.parse(today + 'T12:00')) / 864e5; if (days > 21) continue;
      const when = [day(ev.date, L), ev.start ? (L === 'es' ? 'a las ' : 'at ') + ev.start : ''].filter(Boolean).join(' '), where = ev.online ? (L === 'es' ? 'En línea' : 'Online') : ev.place || '';
      const facts = [ev.title, when, where, ev.price, ev.link].filter(Boolean);
      const desc = (ev.description || '').split(/\n/)[0].slice(0, 300);
      const media = (ev.photos || []).slice(0, 1).map(f => ({ url: f.url, kind: 'image', type: 'image/jpeg' }));
      const mk = async (suffix, dateIso, time, title, caption, fmt) => { const pid = 'ev-' + ev.id + '-' + suffix; if (posts.some(p => p.id === pid) || dateIso < today) return;
        await putDoc(env, 'posts/' + pid, { id: pid, clientId: cid, title, status: 'Draft', date: dateIso + 'T' + time, pillar: L === 'es' ? 'Eventos' : 'Events', caption, platforms: fmt === 'story' ? (P.filter(k => k === 'instagram' || k === 'facebook').length ? P.filter(k => k === 'instagram' || k === 'facebook') : ['instagram']) : P, media, feedback: [], published: {}, auto: 'event', eventId: ev.id, ...(fmt ? { fmt } : {}) }); done.push(pid); };
      const minus = (n) => new Date(Date.parse(ev.date + 'T12:00') - n * 864e5).toISOString().slice(0, 10);
      const tomorrow = new Date(Date.parse(today + 'T12:00') + 864e5).toISOString().slice(0, 10);
      await mk('a', days > 7 ? minus(7) : days >= 2 ? (ny.getHours() < 10 ? today : tomorrow) : today, days >= 2 || ny.getHours() < 10 ? '10:00' : String(Math.min(ny.getHours() + 1, 20)).padStart(2, '0') + ':00', (L === 'es' ? 'Anuncio: ' : 'Announcement: ') + ev.title, [facts[0], facts.slice(1, 3).join(' · '), desc, [ev.price, ev.link].filter(Boolean).join(' · ')].filter(Boolean).join('\n\n'));
      if (days >= 1) await mk('r', minus(1), '10:00', (L === 'es' ? 'Recordatorio: ' : 'Reminder: ') + ev.title, [(L === 'es' ? 'Mañana: ' : 'Tomorrow: ') + ev.title, facts.slice(1, 3).join(' · '), ev.link].filter(Boolean).join('\n\n'));
      await mk('d', ev.date, '09:00', (L === 'es' ? 'Hoy: ' : 'Today: ') + ev.title, [(L === 'es' ? 'Hoy: ' : 'Today: ') + ev.title, [ev.start, where].filter(Boolean).join(' · ')].filter(Boolean).join('\n'), 'story');
    }
    if (a.reminders) {
      const waiting = posts.filter(p => p.clientId === cid && p.status === 'For review' && (p._u || 0) < Date.now() - 2 * 864e5);
      const lastR = msgs.filter(m => m.clientId === cid && m.auto === 'reminder').map(m => m.at).sort().pop() || '';
      if (waiting.length && (!lastR || Date.parse(lastR) < Date.now() - 3 * 864e5)) { await say(cid, L === 'es' ? `Tienes ${waiting.length} publicación${waiting.length > 1 ? 'es' : ''} esperando tu aprobación en el calendario.` : `You have ${waiting.length} post${waiting.length > 1 ? 's' : ''} waiting for your OK in the calendar.`, { auto: 'reminder' }); done.push('reminder:' + cid); }
    }
    if (a.monthly && ny.getDate() === 1 && !msgs.some(m => m.clientId === cid && m.auto === 'monthly' && m.at.slice(0, 7) === new Date().toISOString().slice(0, 7))) {
      const pm = new Date(ny.getFullYear(), ny.getMonth() - 1, 1), key = pm.toISOString().slice(0, 7), name = pm.toLocaleDateString(L === 'es' ? 'es' : 'en-US', { month: 'long', year: 'numeric' });
      const mine = posts.filter(p => p.clientId === cid && String(p.date || '').slice(0, 7) === key), pub = mine.filter(p => p.status === 'Published');
      const by = {}; for (const p of pub) for (const k of p.platforms || []) by[k] = (by[k] || 0) + 1;
      const tk = topics.filter(t => t.clientId === cid && t.status === 'done' && String(t.doneAt || '').slice(0, 7) === key).length;
      const lines = L === 'es' ? [`Resumen de ${name}:`, `• Publicaciones publicadas: ${pub.length}${Object.keys(by).length ? ' (' + Object.entries(by).map(([k, n]) => k + ' ' + n).join(', ') + ')' : ''}`, `• Publicaciones planificadas en el mes: ${mine.length}`, `• Solicitudes completadas: ${tk}`, 'Las estadísticas de alcance llegarán aquí cuando conectemos Instagram y Facebook.']
        : [`Your ${name} summary:`, `• Posts published: ${pub.length}${Object.keys(by).length ? ' (' + Object.entries(by).map(([k, n]) => k + ' ' + n).join(', ') + ')' : ''}`, `• Posts planned for the month: ${mine.length}`, `• Requests completed: ${tk}`, 'Reach and engagement numbers will show here once Instagram and Facebook are connected.'];
      await say(cid, lines.join('\n'), { auto: 'monthly' }); done.push('monthly:' + cid);
    }
  }
  await putDoc(env, 'settings/_autorun', { day: today, at: new Date().toISOString(), done });
  if (done.length) notify(env, owners(env));
  return { done };
}

/* ---------- beta applications from studio.html (public, no sign-in) ---------- */
async function betaApply(req, env) {
  const origin = req.headers.get('origin') || '', cors = { 'access-control-allow-origin': BRIEF_ORIGINS.includes(origin) ? origin : BRIEF_ORIGINS[0], 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return out({ error: 'Send the form' }, 405);
  if (origin && !BRIEF_ORIGINS.includes(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return out({ error: 'Not allowed' }, 403);
  let b; try { const t = await req.text(); if (t.length > 12000) return out({ error: 'Too long' }, 413); b = JSON.parse(t); } catch (e) { return out({ error: 'Bad form' }, 400); }
  if (b._gotcha) return out({ ok: true });
  const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n).trim();
  const d = { name: s(b.name, 120), email: s(b.email, 160), business: s(b.business, 140), industry: s(b.industry, 120), link: s(b.link, 200), goal: s(b.goal, 3000), needs: (Array.isArray(b.needs) ? b.needs : []).slice(0, 8).map(x => s(x, 40)), program: ['circle', 'glowup', 'studio'].includes(b.program) ? b.program : 'studio', at: new Date().toISOString(), status: 'new' };
  if (!d.name || !d.business || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return out({ error: 'Name, email and business are needed' }, 400);
  await init(env);
  const ip = req.headers.get('cf-connecting-ip') || '', h = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.MEDIA_SECRET || 'beta'))))).slice(0, 24);
  const recent = await env.DB.prepare("SELECT data FROM docs WHERE col='beta' AND updated > ?").bind(now() - 86400000).all();
  const mine = recent.results.map(r => JSON.parse(r.data)).filter(x => x.ip === h);
  if (mine.length >= 5 || mine.some(x => Date.parse(x.at) > Date.now() - 60000)) return out({ error: 'Already received, thank you' }, 429);
  d.ip = h; await putDoc(env, 'beta/a' + Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3))), d); notify(env, owners(env));
  try { await signupEmail(env, d); } catch (e) { console.log('signup email failed', e.message); }
  return out({ ok: true });
}
/* a short "we got it" email to people who sign up (Butterfly Circle founding list, Glow Up Plan, Studio). Sent from the studio's Gmail (GMAIL_APP_PASSWORD). */
async function signupEmail(env, d) {
  if (!mailReady(env) || !d.email) return;
  const es = /^es/i.test(d.lang || ''), linky = (x) => /[:/\\@]|www\.|[^\s.]\.[a-z\u00c0-\u024f]{2}/i.test(x); // anyone can type any email here, so a link in the name or business never goes out in our email
  const w0 = (d.name || '').split(/\s+/)[0], first = !w0 || linky(w0) ? (es ? '' : 'there') : w0; if (linky(d.business || '')) d = { ...d, business: es ? 'tu negocio' : 'your business' };
  const T = { circle: es ? ['Estás en la lista de Butterfly Circle', `Hola ${first}, gracias por unirte a la lista de fundadores de Butterfly Circle. Te escribiremos cuando abramos los primeros lugares.`] : ['You’re on the Butterfly Circle list', `Hi ${first}, thanks for joining the Butterfly Circle founding list. We’ll write to you when the first seats open.`],
    glowup: es ? ['Recibimos tu solicitud del Glow Up Plan', `Hola ${first}, gracias por pedir el Glow Up Plan para ${d.business}. Te escribiremos pronto con tu mini estrategia.`] : ['We got your Glow Up Plan request', `Hi ${first}, thanks for requesting the Glow Up Plan for ${d.business}. We’ll be in touch soon with your mini strategy.`] };
  const [subject, line] = T[d.program] || (es ? ['Recibimos tu mensaje', `Hola ${first}, gracias por escribirnos. Te responderemos pronto.`] : ['We got your message', `Hi ${first}, thanks for reaching out. We’ll reply soon.`]);
  const esc2 = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = `<div style="font:16px/1.5 Helvetica,Arial,sans-serif;color:#14110f;max-width:520px"><p>${esc2(line)}</p><p style="margin-top:24px">Natalie<br>Crescent Butterfly</p></div>`;
  await gmailSend(env, d.email, subject, line + '\n\nNatalie\nCrescent Butterfly', html);
}

/* ---------- iPhone widgets: one small JSON feed, read with a private token ---------- */
async function widgetToken(env, rotate) {
  const cur = await getDoc(env, 'settings/widget');
  if (cur && cur.data.token && !rotate) return cur.data.token;
  const token = hex(crypto.getRandomValues(new Uint8Array(24)));
  await putDoc(env, 'settings/widget', { token, at: new Date().toISOString() }); return token;
}
async function widgetFeed(req, env, url, worker) {
  const hdr = { 'access-control-allow-origin': '*' };
  const t = url.searchParams.get('t') || '', cur = await getDoc(env, 'settings/widget');
  if (!t || !cur || !cur.data.token || t.length !== cur.data.token.length) return new Response(JSON.stringify({ error: 'Bad widget token' }), { status: 401, headers: { 'content-type': 'application/json', ...hdr } });
  let diff = 0; for (let i = 0; i < t.length; i++) diff |= t.charCodeAt(i) ^ cur.data.token.charCodeAt(i);
  if (diff) return new Response(JSON.stringify({ error: 'Bad widget token' }), { status: 401, headers: { 'content-type': 'application/json', ...hdr } });
  const owner = owners(env)[0] || '';
  const all = async (col) => (await env.DB.prepare('SELECT path, data FROM docs WHERE col=? AND deleted=0').bind(col).all()).results.map((r) => ({ id: r.path.split('/')[1], ...JSON.parse(r.data) }));
  const [posts, clients] = await Promise.all([all('posts'), all('clients')]);
  const nm = Object.fromEntries(clients.map((c) => [c.id, c.client || c.name || c.id]));
  const tz = url.searchParams.get('tz') || 'America/New_York', day = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: tz }), today = day(Date.now()), now = Date.now();
  const when = (p) => Date.parse(p.dueAt || p.date || '') || 0;
  const row = (p) => ({ id: p.id, title: p.title || 'Untitled', client: nm[p.clientId] || '', at: p.dueAt || p.date || '', status: p.status || 'Idea', platforms: p.platforms || [], thumb: ((p.media || [])[0] || {}).url || '' });
  const live = posts.filter((p) => ['Approved', 'Scheduled'].includes(p.status) && when(p) > now).sort((a, b) => when(a) - when(b));
  const review = posts.filter((p) => p.status === 'For review').sort((a, b) => when(a) - when(b));
  const changes = posts.filter((p) => p.status === 'Changes requested').sort((a, b) => when(a) - when(b));
  const todays = posts.filter((p) => p.status !== 'Idea' && when(p) && day(when(p)) === today).sort((a, b) => when(a) - when(b));
  // unread client messages: ask the studio's own /api/unread as the owner
  let unread = { total: 0, items: [] };
  try { const r = new Request(url.origin + '/calendar/api/unread', { headers: req.headers }); WIDGET_AS.set(r, { email: owner, designer: true, owner: true, clientId: null });
    const res = await worker.fetch(r, env, env.__ctx); if (res.ok) { const u = await res.json(); unread = { total: u.total || 0, items: (u.items || []).slice(0, 4).map((x) => ({ client: x.client, topic: x.topic, text: x.text, at: x.at, kind: x.kind })) }; } } catch (e) {}
  // the next 7 days: posts per day (drafts and ready ones apart)
  const week = []; for (let i = 0; i < 7; i++) { const d = new Date(now + i * 864e5), key = day(d), ps = posts.filter((p) => p.status !== 'Idea' && when(p) && day(when(p)) === key);
    week.push({ date: key, label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: tz }), total: ps.length, ready: ps.filter((p) => ['Approved', 'Scheduled', 'Published'].includes(p.status)).length,
      review: ps.filter((p) => ['For review', 'Changes requested'].includes(p.status)).length, draft: ps.filter((p) => p.status === 'Draft').length }); }
  // pipeline: everything due in the next 30 days by status, plus what went out in the last 30
  const soon = posts.filter((p) => when(p) > now && when(p) < now + 30 * 864e5), byS = (st) => soon.filter((p) => st.includes(p.status || 'Idea')).length;
  const pipeline = { idea: byS(['Idea']), draft: byS(['Draft']), review: byS(['For review']), changes: byS(['Changes requested']), ready: byS(['Approved', 'Scheduled']),
    published: posts.filter((p) => p.status === 'Published' && when(p) <= now && when(p) > now - 30 * 864e5).length };
  // growth: each connected Instagram's numbers and its last 12 posts' engagement
  let growth = []; try { const gs = await all('igstats');
    growth = gs.map((g) => { const m = (g.media || []).filter((x) => x.timestamp).sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))).slice(-12), t = g.totals || {};
      return { id: g.clientId || g.id, client: nm[g.clientId || g.id] || (g.account || {}).username || '', handle: (g.account || {}).username || '', followers: (g.account || {}).followers_count || 0, posts: (g.account || {}).media_count || 0,
        reach: t.reach || 0, views: t.views || 0, interactions: t.total_interactions || 0, engaged: t.accounts_engaged || 0, profile: t.profile_views || 0, updated: g.updated || '',
        recent: m.map((x) => ({ at: x.timestamp, eng: (x.like_count || 0) + (x.comments_count || 0) + (x.saved || 0) + (x.shares || 0), reach: x.reach || 0 })) }; })
      .sort((a, b) => b.followers - a.followers); } catch (e) {}
  const body = { updated: new Date().toISOString(), studio: 'Crescent Butterfly', link: url.origin + '/desk/', week, pipeline, growth,
    next: live.slice(0, 6).map(row),
    review: { waiting: review.length, changes: changes.length, items: [...changes, ...review].slice(0, 6).map(row) },
    unread,
    today: { date: today, posts: todays.map(row), going: todays.filter((p) => ['Approved', 'Scheduled', 'Published'].includes(p.status)).length, toFix: changes.length, toReview: review.length, unread: unread.total } };
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...hdr } });
}


/* ---------- live catalog editing (like Figma): one Durable Object per catalog keeps the current version, sends each change to
   everyone editing it, and saves to D1 a couple of seconds after the last change. The catalog is kept as small pieces
   (doc settings, page order, each page, each element) so two people editing different things never overwrite each other. ---------- */
export function catDenorm(m) { const g = (k) => m.get ? m.get(k) : m[k], keys = [...(m.keys ? m.keys() : Object.keys(m))];
  const d = { ...(g('d') || {}) }; if (g('picks')) d.picks = g('picks'); if (g('rows')) d.rows = g('rows');
  const pids = [...(g('po') || [])]; for (const k of keys) if (k.startsWith('p:') && !pids.includes(k.slice(2))) pids.push(k.slice(2));
  d.pages = pids.filter((pid) => g('p:' + pid)).map((pid) => { const eo = [...(g('eo:' + pid) || [])], pre = 'e:' + pid + ':'; for (const k of keys) if (k.startsWith(pre) && !eo.includes(k.slice(pre.length))) eo.push(k.slice(pre.length));
    return { ...g('p:' + pid), id: pid, els: eo.map((eid) => g(pre + eid)).filter(Boolean) }; });
  return d; }
export function catNorm(d) { const o = {}, { pages = [], picks, rows, ...rest } = d || {}; o.d = rest; o.picks = picks || []; o.rows = rows || []; o.po = pages.map((p) => p.id);
  for (const p of pages) { const { els = [], ...pm } = p; o['p:' + p.id] = pm; o['eo:' + p.id] = els.map((e) => e.id); for (const e of els) o['e:' + p.id + ':' + e.id] = e; }
  return o; }
const PEER_COLORS = ['#e0457b', '#2f6bff', '#16a34a', '#f59e0b', '#8b5cf6', '#0891b2', '#dc2626', '#65a30d'];
export class CatalogRoom {
  constructor(state, env) { this.state = state; this.env = env; this.m = null; this.sql = state.storage.sql; this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)'); }
  async load(id) { if (this.m) return; this.id = id; this.m = new Map(); const rows = this.sql.exec('SELECT k, v FROM kv').toArray();
    if (rows.length) { for (const r of rows) this.m.set(r.k, JSON.parse(r.v)); return; }
    await init(this.env); const doc = await getDoc(this.env, 'catalog/' + id); if (!doc) return; const o = catNorm(doc.data);
    for (const [k, v] of Object.entries(o)) { this.m.set(k, v); this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }
    this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', '_id', JSON.stringify(id)); this.m.delete('_id'); }
  peers(except) { return this.state.getWebSockets().filter((w) => w !== except).map((w) => w.deserializeAttachment()).filter(Boolean); }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch (e) {} }
  bcast(o, except) { const t = JSON.stringify(o); for (const w of this.state.getWebSockets()) if (w !== except) try { w.send(t); } catch (e) {} }
  async fetch(req) { const u = new URL(req.url), id = u.searchParams.get('id'); await this.load(id);
    if (!this.m.size) return new Response('This catalog isn’t saved yet', { status: 404 });
    const user = JSON.parse(req.headers.get('x-cb-user') || '{}'), used = this.peers().map((p) => p.color), me = { studio: !!user.studio, uid: crypto.randomUUID().slice(0, 8), email: user.email, name: user.name || user.email, color: PEER_COLORS.find((c) => !used.includes(c)) || PEER_COLORS[used.length % PEER_COLORS.length], doc: id };
    const [c, s] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(s); s.serializeAttachment(me);
    this.send(s, { t: 'init', m: Object.fromEntries([...this.m].filter(([k]) => k !== '_id')), you: me, peers: this.peers(s) }); this.bcast({ t: 'join', p: me }, s);
    return new Response(null, { status: 101, webSocket: c }); }
  async webSocketMessage(ws, msg) { const a = ws.deserializeAttachment() || {}; if (!this.m) { const r = this.sql.exec("SELECT v FROM kv WHERE k='_id'").toArray(); await this.load(r.length ? JSON.parse(r[0].v) : a.doc); }
    let d; try { d = JSON.parse(msg); } catch (e) { return; }
    if (d.t === 'ops' && Array.isArray(d.ops)) { const ok = [];
      for (const op of d.ops.slice(0, 2000)) { if (!Array.isArray(op)) continue; const k = op[0]; let v = op[1]; if (typeof k !== 'string' || k === '_id' || k.length > 120) continue;
        if (!a.studio) { if (/["'<>`]/.test(k)) continue; if (v !== null) v = cleanCatalog(v, k); } // what a client changes may hold nothing that runs (clean.js)
        if (k === 'd' && v) v.clientId =(this.m.get('d') || {}).clientId; // nobody can move a catalog to another client
        if (v === null) { this.m.delete(k); this.sql.exec('DELETE FROM kv WHERE k=?', k); } else { this.m.set(k, v); this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v)); } ok.push([k, v]); }
      this.bcast({ t: 'ops', ops: ok, by: a.uid }, ws); this.dirty = true; if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(Date.now() + 2500); return; }
    if (d.t === 'cur') { this.bcast({ t: 'cur', by: a.uid, p: d.p, x: d.x, y: d.y, sel: Array.isArray(d.sel) ? d.sel.slice(0, 50) : [] }, ws); return; }
    if (d.t === 'save') { await this.alarm(); return; } }
  async webSocketClose(ws) { const a = ws.deserializeAttachment() || {}; this.bcast({ t: 'leave', by: a.uid }, ws); if (this.state.getWebSockets().length <= 1) await this.alarm(); }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() { if (!this.m) { const r = this.sql.exec("SELECT v FROM kv WHERE k='_id'").toArray(); if (!r.length) return; await this.load(JSON.parse(r[0].v)); }
    const r = this.sql.exec("SELECT v FROM kv WHERE k='_id'").toArray(), id = r.length ? JSON.parse(r[0].v) : this.id; if (!id || !this.m.size) return;
    await init(this.env); const cur = await getDoc(this.env, 'catalog/' + id); if (!cur) return; // deleted meanwhile: don't bring it back
    const data = catDenorm(this.m); data.id = id; data.clientId = cur.data.clientId; data.updated = new Date().toISOString(); await putDoc(this.env, 'catalog/' + id, data);
    this.bcast({ t: 'saved', at: data.updated }); }
}

const ACADEMY_H = { getDoc, putDoc, delDoc, metaTarget, graph, mine, inScope, GRAPH }; // what worker/academy.js uses from here
const APP = {
  async fetch(req, env, ctx) {
    env.__ctx = ctx;
    const url = new URL(req.url);
    // Another website can't use a signed-in person's browser to change things here. Requests without an origin (scripts, the Studio key) aren't a browser's and pass.
    if (/^\/(calendar|desk)\/api\//.test(url.pathname) && ((req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') || req.headers.get('upgrade')) && !req.headers.get('x-studio-key')) { const o = req.headers.get('origin'); let home = ''; try { home = new URL(env.PUBLIC_ORIGIN).origin; } catch (e) {}
      if (o && o !== url.origin && o !== home) return err(403, 'Not allowed from another website'); }
    if (url.pathname === '/calendar') return Response.redirect(url.origin + '/calendar/' + url.search, 301);
    // Signed, unguessable image links Buffer fetches when posting. Outside /calendar
    // on purpose, so the one sign-in application on calendar/ never blocks them.
    if (url.pathname.startsWith('/p/')) return servePub(req, env, url.pathname.slice(3));
    if (url.pathname === '/w') { await init(env); return widgetFeed(req, env, url, APP); } // Home/Lock Screen widgets (Scripting app), token in ?t=
    if (url.pathname.startsWith('/l/')) return linkRoute(req, env, url, ctx, { init, getDoc, publicUrl }); // link pages (link in bio), no sign-in
    if (url.pathname.startsWith('/q/')) return qrScan(req, env, url, ctx, { init }); // printed QR codes: count the scan, send the person on
    if (url.pathname.startsWith('/f/')) return formRoute(req, env, url, ctx, FORM_H); // Form Builder forms, no sign-in
    if (url.pathname === '/chat') return chat(req, env, url); // website support chat, no sign-in
    if (url.pathname === '/form') return siteForm(req, env); // web builder forms, no sign-in
    if (url.pathname === '/feed') return siteFeed(req, env, url, ctx); // live lists on client sites, no sign-in
    if (url.pathname === '/hook') return siteHook(req, env, ctx); // Logic connectors on client sites, no sign-in
    if (url.pathname === '/brief') return brief(req, env);
    if (url.pathname === '/beta') return betaApply(req, env);
    // Butterfly Circle members area: its own email sign-in, never Cloudflare Access, never the Studio's data
    if (url.pathname === '/circle' || url.pathname.startsWith('/circle/')) { await init(env); return circleRoute(req, env, url, CIRCLE_H); }
    if (url.pathname === '/igwh') { // Instagram webhook (comments): outside /calendar so sign-in never blocks Meta
      if (req.method === 'GET') { const q = url.searchParams; return q.get('hub.mode') === 'subscribe' && env.IG_VERIFY_TOKEN && q.get('hub.verify_token') === env.IG_VERIFY_TOKEN ? new Response(q.get('hub.challenge') || '') : new Response('no', { status: 403 }); }
      if (req.method !== 'POST') return new Response('', { status: 405 });
      const raw = await req.text(), sig = req.headers.get('x-hub-signature-256') || '', key = env.INSTAGRAM_APP_SECRET || env.META_APP_SECRET;
      if (key) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const h = 'sha256=' + [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw)))].map((b) => b.toString(16).padStart(2, '0')).join(''); if (h !== sig) return new Response('bad signature', { status: 401 }); }
      let ids = new Set(); try { for (const e of (JSON.parse(raw).entry || [])) for (const ch of (e.changes || [])) { const m = ch.value && ch.value.media && ch.value.media.id; if (ch.field === 'comments' && m) ids.add(String(m)); } } catch (e) {}
      ctx.waitUntil(Promise.all([...ids].map((m) => commentDms(env, m).catch(() => {})))); return new Response('ok');
    }
    if (url.pathname === '/auth/send' || url.pathname === '/auth/verify') return authRoute(req, env, url);
    if (url.pathname === '/signout') { // sign out, then land on the right branded sign-in page
      await init(env); let to = '/signin'; try { const me = await whoami(req, env); const cid = me && (me.clientId || null);
        if (me && !me.designer && cid) { const c = await getDoc(env, 'clients/' + cid); const k = String((c && c.data.client) || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ''); if (k) to = '/signin/' + k; } } catch (e) {}
      return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Signing out</title><style>body{font:16px Inter,system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#555}</style></head><body><p>Signing out…</p><iframe src="/cdn-cgi/access/logout" hidden title="sign out" onload="setTimeout(function(){location.replace('${to}')},300)"></iframe><script>setTimeout(function(){location.replace('${to}')},4000)</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': `${SES}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } }); }
    { const sm = url.pathname.match(/^\/signin(?:\/([\w-]+))?\/?$/); if (sm) return signinPage(req, env, url, sm[1] || ''); }
    { const pv = url.pathname.match(/^\/work\/private\/([\w-]+)\.json$/); if (pv) return privateProject(req, env, pv[1]); } // private portfolio projects: only with the passcode
    const wp = url.pathname.match(/^\/work\/([\w-]+)\/?$/); // portfolio pages made in the web builder
    if (wp || url.pathname === '/work/pages.json') { await init(env);
      if (!wp) { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='pubpages' AND deleted=0").all(); return new Response(JSON.stringify(results.map(r => { const d = JSON.parse(r.data); return { id: r.path.split('/')[1], url: '/work/' + r.path.split('/')[1], title: d.title || '' }; })), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' } }); }
      const d = await getDoc(env, 'pubpages/' + wp[1]); if (!d || !d.data.html) return env.ASSETS.fetch(req);
      return new Response(d.data.html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-content-type-options': 'nosniff' } }); } // public beta application (studio.html) // public project-brief form (start.html), no sign-in
    if (url.pathname === '/workshop' || url.pathname.startsWith('/workshop/')) return workshopRoute(req, env, url, ctx);
    if (DESK_PAGES.includes(url.pathname) || url.pathname.startsWith('/desk/')) return desk(req, env, url);
    if (TOOL_PAGES.includes(url.pathname)) return withBar(req, env, await env.ASSETS.fetch(req));
    if (!url.pathname.startsWith('/calendar/')) {
      const r = await env.ASSETS.fetch(req); // the public site
      // PDFs too big for Cloudflare (over 25 MB) are on the TerraMaster, for the studio only (studio-pdfs.js).
      if (r.status === 404 && STUDIO_PDFS.has(url.pathname)) { await init(env); return studioPdf(req, url, await whoami(req, env), (path, i) => nas(env, path, i)); }
      if (url.pathname.startsWith('/data/') && r.ok) { const h = new Headers(r.headers); h.set('access-control-allow-origin', '*'); return new Response(r.body, { status: r.status, headers: h }); } // public data, readable by the builder's live preview
      return r;
    }
    const path = url.pathname.slice('/calendar'.length); // "/", "/api/…", "/m/…"
    await init(env);
    const me = await whoami(req, env);
    if (!me) { if (req.method === 'GET' && !path.startsWith('/api/') && !path.startsWith('/m/')) { const to = path === '/signin' ? (url.searchParams.get('to') || '') : url.pathname + url.search; return Response.redirect(url.origin + '/signin' + (to ? '?to=' + encodeURIComponent(to) : ''), 302); } return new Response('Sign in to use the calendar.', { status: 401 }); }
    if (me.api) { // the Studio key only reads data, uploads files and saves the content collections; never deletes, never settings
      const dm0 = path.match(/^\/api\/docs\/(\w+)\/[\w.-]+$/);
      const ok = (path === '/api/me' && req.method === 'GET') || (path === '/api/docs' && req.method === 'GET') || (path === '/api/upload' && req.method === 'POST') || (path.startsWith('/m/') && req.method === 'GET') || (dm0 && req.method === 'PUT' && API_COLS.has(dm0[1]));
      if (!ok) return new Response(JSON.stringify({ error: 'The Studio key can’t do this' }), { status: 403, headers: { 'content-type': 'application/json' } });
    }
    if (path === '/signin') { // after signing in through the calendar, go back where you were headed
      const to = url.searchParams.get('to') || (me.designer ? '/calendar/' : '/calendar/home.html'); // clients land on their dashboard
      return Response.redirect(url.origin + samePage(to, url.origin, '/calendar/'), 302);
    }
    if (!me.designer && !me.clientId && path !== '/api/me' && (path.startsWith('/api/') || path.startsWith('/m/'))) return err(403, 'This email doesn’t have access'); // still signed in, but no longer on any list
    if (!path.startsWith('/api/') && !path.startsWith('/m/')) {
      if (!me.designer && !me.clientId) return new Response(`You're signed in as ${me.email}, but this calendar hasn't been shared with that address yet. Ask your designer to add it.`, { status: 403 });
      return me.designer ? withBar(req, env, await env.ASSETS.fetch(req)) : env.ASSETS.fetch(req);
    }
    try {
      if (path === '/api/mention' && req.method === 'POST') { /* @mentions in a ticket: email each mentioned person once, only people who belong to that ticket */
        if (me.api) return err(403, 'Not with the Studio key');
        let b = {}; try { b = await req.json(); } catch (e) {}
        const mid = String(b.id || ''); if (!/^[\w-]{1,60}$/.test(mid)) return err(400, 'Which message?');
        const d = await getDoc(env, 'msgs/' + mid); if (!d) return err(404, 'Message not found');
        const m = d.data, cid = String(m.clientId || '');
        if (!me.designer && me.clientId !== cid) return err(403, 'Not your ticket');
        if (lc(m.by) !== lc(me.email)) return err(403, 'Only the sender can notify');
        if (m.mailed) return json({ sent: 0, already: true });
        if (!mailReady(env)) return json({ sent: 0, off: 'Email isn’t set up yet (GMAIL_APP_PASSWORD)' });
        const team = new Set(String(env.DESIGNERS || '').split(',').map(lc).filter(Boolean)); const ts = await getDoc(env, 'settings/team'); for (const x of ((ts && ts.data.members) || [])) if (x && x.email) team.add(lc(x.email));
        const cl = await getDoc(env, 'clients/' + cid), people = new Set(Object.keys((cl && cl.data.people) || {}).map(lc));
        const to = [...new Set((Array.isArray(m.to) ? m.to : []).map(lc))].filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e !== lc(me.email) && (team.has(e) || people.has(e))).slice(0, 10);
        const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
        const origin = env.PUBLIC_ORIGIN || url.origin, who = esc(String(m.byName || me.name || 'Someone').slice(0, 60)), cname = esc(String((cl && cl.data.client) || 'a client').slice(0, 80));
        const tp = m.topic ? await getDoc(env, 'mtopics/' + cid + '-' + m.topic) : null, tname = tp && tp.data.name ? ' · ' + esc(String(tp.data.name).slice(0, 80)) : '';
        let sent = 0; for (const e of to) { const studio = team.has(e), link = studio ? origin + '/desk/messages.html' : origin + '/calendar/messages.html' + (m.topic ? '#' + encodeURIComponent(m.topic) : '');
          if (await studioMail(env, e, `${String(m.byName || 'Someone').replace(/[\r\n]/g, ' ').slice(0, 60)} mentioned you in your inbox`, [`Hi,`, `<b>${who}</b> mentioned you in a message on <b>${cname}</b>${tname}.`, `There’s new activity in your inbox. Open it to read the message and reply.`], ['Open my inbox', link]).catch(() => false)) sent++; }
        await putDoc(env, 'msgs/' + mid, { ...m, mailed: new Date().toISOString() });
        return json({ sent }); }
      { const lv = path.match(/^\/api\/live\/catalog\/([\w-]{1,40})$/); if (lv) { // join a catalog's live room
        if (!env.ROOMS) return err(501, 'Live editing isn’t switched on');
        const doc = await getDoc(env, 'catalog/' + lv[1]); if (!doc) return err(404, 'Save the catalog first');
        if (me.designer ? !inScope(me, doc.data.clientId) : !mine(me, doc.client_id)) return err(403, 'Not your catalog');
        if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return err(426, 'Live editing needs a WebSocket');
        const r2 = new Request(url.origin + '/room?id=' + lv[1], { headers: { upgrade: 'websocket', 'x-cb-user': JSON.stringify({ studio: !!me.designer, email: me.email, name: me.name || (me.designer ? '' : me.email) }) } });
        return env.ROOMS.get(env.ROOMS.idFromName('catalog:' + lv[1])).fetch(r2); } }
      if (path === '/api/forms' || path.startsWith('/api/forms/')) return await formsApi(req, env, url, me, path.slice(10), FORM_H); // checks who may see which form itself
      if (url.pathname.endsWith('/api/site/wp')) return wpRoute(req, env, url, me, MONEY_H);
      if (path.startsWith('/api/money/')) return await moneyRoute(req, env, url, me, path.slice(11), MONEY_H); // Business Hub sales and financials: checks who may open them itself
      if (path.startsWith('/api/academy/')) return await academyRoute(req, env, url, me, ACADEMY_H); // Video Academy + Script Lab: checks roles and assigned clients itself
      if (me.scope && path.startsWith('/api/')) { // designers assigned to some clients: only the tools for those clients
        const OK = ['/api/me', '/api/docs', '/api/upload', '/api/captions', '/api/figma', '/api/push/key', '/api/push/sub', '/api/brand/pdf', '/api/strategy/pdf', '/api/drive/session', '/api/drive/original', '/api/storage', '/api/unread', '/api/activity', '/api/export', '/api/links/stats', '/api/links/preview', '/api/qr'];
        if (!OK.includes(path) && !path.startsWith('/api/docs/') && !path.startsWith('/api/site/')) return err(403, 'Only the studio owner can use this');
        let b = {}; if (req.method !== 'GET' && /json/.test(req.headers.get('content-type') || '')) b = await req.clone().json().catch(() => ({}));
        const ask = [url.searchParams.get('client'), url.searchParams.get('cid'), b.cid, b.client, b.clientId].filter((x) => x && typeof x === 'string');
        if (ask.some((c) => !inScope(me, c))) return err(403, 'That client isn’t assigned to you');
        if (path.startsWith('/api/site/') && !ask.length && req.method !== 'GET') return err(403, 'Which client?');
        if (path === '/api/unread') return json({}); }
      if (path.startsWith('/m/') && (req.method === 'GET' || req.method === 'HEAD')) return serveMedia(env, path.slice(3)); // HEAD: js/cb-missing.js asks why a file didn't load
      if (path.startsWith('/api/site/')) { // client websites in the web builder (designers only)
        if (!me.designer) return err(403, 'Designer only');
        const b = req.method === 'POST' || req.method === 'PUT' ? await req.json().catch(() => ({})) : {};
        if (path === '/api/site/fetch') { // copy a page from a live website
          let u; try { u = new URL(String(b.url || '')); } catch (e) { return err(400, 'That address doesn’t look right'); }
          if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)) return err(400, 'Only public websites');
          const r = await fetch(u.href, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; CrescentButterflyStudio/1.0)', accept: 'text/html' }, redirect: 'follow' }).catch(() => null);
          if (!r || !r.ok) return err(502, 'Couldn’t open that page' + (r ? ' (' + r.status + ')' : ''));
          if (b.css) { if (!/css|text\/plain/i.test(r.headers.get('content-type') || '')) return err(400, 'Not a stylesheet'); return json({ css: (await r.text()).slice(0, 2e6) }); }
          if (!/html/i.test(r.headers.get('content-type') || '')) return err(400, 'That address isn’t a web page');
          const html = (await r.text()).slice(0, 3e6);
          const wix = /static\.wixstatic\.com|wix-bolt|_wixCssImports|X-Wix/i.test(html) || /wix/i.test(r.headers.get('x-wix-request-id') ? 'wix' : ''), sq = /squarespace/i.test(html), wp = /wp-content|wp-includes/i.test(html), shop = /cdn\.shopify\.com/i.test(html);
          return json({ html, base: r.url, platform: wix ? 'wix' : sq ? 'squarespace' : shop ? 'shopify' : wp ? 'wordpress' : '' });
        }
        if (path === '/api/site/hooks') { // Logic connectors for one client: secrets are kept here and never sent back
          const cid = String(b.cid || url.searchParams.get('cid') || '').replace(/[^\w-]/g, ''); if (!cid) return err(400, 'Whose site?');
          const pth = 'wlogic/' + cid, cur = ((await getDoc(env, pth)) || { data: { conns: {} } }).data; cur.conns = cur.conns || {};
          const mask = (c) => ({ ...c, headers: (c.headers || []).map((h) => h.secret ? { k: h.k, v: '', secret: true, has: !!h.v } : h) });
          if (req.method === 'GET') return json({ conns: Object.fromEntries(Object.entries(cur.conns).map(([k, c]) => [k, mask(c)])) });
          const id = String(b.id || '').replace(/[^\w-]/g, '').slice(0, 40);
          const merged = (c) => { const old = cur.conns[id] || {}; return { ...c, headers: (c.headers || []).slice(0, 12).map((h) => { const o = (old.headers || []).find((x) => x.k === h.k && x.secret); return { k: String(h.k || '').slice(0, 80), v: h.secret && !h.v && o ? o.v : String(h.v || '').slice(0, 2000), secret: !!h.secret }; }) }; };
          if (req.method === 'PUT') { if (!id) return err(400, 'Which connector?'); if (b.conn === null) delete cur.conns[id]; else { const c = b.conn || {}; cur.conns[id] = merged({ name: String(c.name || 'Connector').slice(0, 60), method: /^(GET|POST|PUT|PATCH|DELETE)$/.test(c.method) ? c.method : 'GET', url: String(c.url || '').slice(0, 2000), headers: c.headers, body: (c.body || []).slice(0, 30).map((x) => ({ k: String(x.k || '').slice(0, 80), v: String(x.v || '').slice(0, 2000) })), bodyAs: c.bodyAs === 'form' ? 'form' : 'json', sample: c.sample && JSON.stringify(c.sample).length < 40000 ? c.sample : undefined }); }
            await putDoc(env, pth, cur); return json({ ok: true, conns: Object.fromEntries(Object.entries(cur.conns).map(([k, c]) => [k, mask(c)])) }); }
          if (req.method === 'POST') { const c = b.conn ? merged(b.conn) : cur.conns[id]; if (!c) return err(404, 'Save the connector first'); try { return json(await runHook(c, b.vars || {})); } catch (e) { return err(400, e.message); } }
          return err(405, 'Not allowed');
        }
        if (path === '/api/site/versions') { // saved versions of one builder page
          const sid = String(url.searchParams.get('site') || '').replace(/[^\w-]/g, ''); if (!sid) return err(400, 'Which page?');
          const one = url.searchParams.get('v');
          if (one) { const d = await getDoc(env, 'wver/' + one.replace(/[^\w-]/g, '')); return d && d.data.siteId === sid ? json(d.data) : err(404, 'Not found'); }
          const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='wver' AND deleted=0 AND path LIKE ?").bind('wver/' + sid + '-%').all();
          return json({ versions: results.map(r => { const d = JSON.parse(r.data); return { id: r.path.slice(5), name: d.name, at: d.at, by: d.by, auto: !!d.auto, size: r.data.length }; }).sort((a, c) => String(c.at).localeCompare(String(a.at))) });
        }
        const cid = String(b.cid || url.searchParams.get('cid') || '').replace(/[^\w-]/g, ''); if (!cid || !(await getDoc(env, 'clients/' + cid))) return err(404, 'No such client');
        const cpath = 'webconn/' + cid, cdoc = await getDoc(env, 'clients/' + cid); let conn = ((await getDoc(env, cpath)) || { data: {} }).data;
        const studioSite = /crescent\s*butterfly/i.test((cdoc && cdoc.data.client) || ''); // your own website is this repository
        if (studioSite && !conn.repo) conn = { repo: env.GITHUB_REPO || 'crescentbutterfly23/my-work', branch: 'main', dir: '', site: env.PUBLIC_ORIGIN || new URL(req.url).origin, studio: true };
        if (studioSite && ((b.op && b.op !== 'list' && b.op !== 'get') || req.method === 'PUT') && !owners(env).includes(me.email)) return err(403, 'Only the studio owner can change the Crescent Butterfly website');
        if (path === '/api/site/conn' && req.method === 'GET') return json({ ...conn, tokenSealed: undefined, hasToken: !!conn.tokenSealed, studioToken: !!env.GITHUB_TOKEN, canPublish: !studioSite || owners(env).includes(me.email) });
        if (path === '/api/site/conn' && req.method === 'PUT') {
          const repo = String(b.repo || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '');
          if (b.remove) { await delDoc(env, cpath); return json({ ok: true }); }
          if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) return err(400, 'Use owner/repository, e.g. client-name/website');
          const next = { clientId: cid, provider: 'github', repo, branch: String(b.branch || 'main').replace(/[^\w./-]/g, '').slice(0, 100) || 'main', dir: String(b.dir || '').replace(/^\/+|\/+$/g, '').replace(/\.\./g, '').slice(0, 200), site: String(b.site || '').trim().slice(0, 300), updated: new Date().toISOString(), by: me.email, tokenSealed: conn.tokenSealed || '' };
          if (b.token) next.tokenSealed = await seal(env, { t: String(b.token).trim() }); if (b.clearToken) next.tokenSealed = '';
          await putDoc(env, cpath, next); return json({ ok: true });
        }
        if (path === '/api/site/gh') { // read and save page files in the client's GitHub repository
          if (!conn.repo) return err(400, 'Connect their GitHub repository first');
          const tok = conn.tokenSealed ? (await unseal(env, conn.tokenSealed)).t : env.GITHUB_TOKEN; if (!tok) return err(400, 'Add a GitHub access token for this repository');
          const gh = (u, o = {}) => fetch('https://api.github.com/repos/' + conn.repo + u, { ...o, headers: { authorization: 'Bearer ' + tok, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'crescent-butterfly-studio', ...(o.body ? { 'content-type': 'application/json' } : {}) } });
          const file = String(b.path || '').replace(/^\/+/, ''); const dataFile = studioSite && file === 'data/projects.json' && (b.op === 'get' || b.op === 'put');
          if (file && !dataFile && (file.includes('..') || !/\.html?$/i.test(file) || (conn.dir && !file.startsWith(conn.dir + '/')))) return err(400, 'Only .html files in the connected folder');
          if (b.op === 'list') { const r = await gh('/git/trees/' + encodeURIComponent(conn.branch) + '?recursive=1'); const j = await r.json(); if (!r.ok) return err(r.status, j.message || 'GitHub said no');
            return json({ files: (j.tree || []).filter(t => t.type === 'blob' && /\.html?$/i.test(t.path) && (!conn.dir || t.path.startsWith(conn.dir + '/')) && !(conn.studio && (t.path.includes('/') || /^(admin|project-edit)\.html$/.test(t.path)))).map(t => t.path).slice(0, 500), repo: conn.repo, branch: conn.branch }); }
          if (b.op === 'putmany') { // several pages in one commit (Git Data API)
            const files = (Array.isArray(b.files) ? b.files : []).slice(0, 200).map(f => ({ path: String(f.path || '').replace(/^\/+/, ''), html: String(f.html || '') }));
            if (!files.length) return err(400, 'Nothing to publish');
            for (const f of files) if (f.path.includes('..') || !/\.html?$/i.test(f.path) || (conn.dir && !f.path.startsWith(conn.dir + '/')) || (conn.studio && /^(admin|project-edit)\.html$|^(desk|calendar|worker)\//.test(f.path)) || !f.html || f.html.length > 3e6) return err(400, 'Can’t publish ' + f.path);
            const origin = new URL(req.url).origin; // uploads in the Studio are private: give the live site signed public links
            for (const f of files) { const keys = [...new Set(f.html.match(/(?:https?:\/\/[^"'\s)]*)?\/calendar\/(?:m|media)\/[\w.-]+/g) || [])]; for (const k of keys) f.html = f.html.split(k).join(await publicUrl(env, origin, k)); }
            const ref = await gh('/git/ref/heads/' + encodeURIComponent(conn.branch)); const rj = await ref.json(); if (!ref.ok) return err(ref.status, rj.message || 'Branch not found');
            const head = rj.object.sha, cm = await (await gh('/git/commits/' + head)).json();
            const tr = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: cm.tree.sha, tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', content: f.html })) }) }); const tj = await tr.json(); if (!tr.ok) return err(tr.status, tj.message || 'GitHub said no');
            const nc = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: String(b.message || `Update ${files.length} page${files.length > 1 ? 's' : ''} from the Crescent Butterfly web builder`).slice(0, 200), tree: tj.sha, parents: [head] }) }); const nj = await nc.json(); if (!nc.ok) return err(nc.status, nj.message || 'GitHub said no');
            const up = await gh('/git/refs/heads/' + encodeURIComponent(conn.branch), { method: 'PATCH', body: JSON.stringify({ sha: nj.sha }) }); if (!up.ok) return err(up.status, up.status === 422 ? 'The site changed on GitHub while you were publishing. Try again.' : 'GitHub said no');
            return json({ ok: true, commit: nj.html_url, files: files.length }); }
          if (b.op === 'get') { const r = await gh('/contents/' + file.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(conn.branch)); const j = await r.json(); if (!r.ok) return err(r.status, j.message || 'GitHub said no');
            const bytes = Uint8Array.from(atob(j.content.replace(/\n/g, '')), c => c.charCodeAt(0)); return json({ html: new TextDecoder().decode(bytes), sha: j.sha, path: file, base: conn.site ? new URL(file.replace(conn.dir ? conn.dir + '/' : '', '').replace(/(^|\/)index\.html?$/i, '$1'), conn.site.replace(/\/?$/, '/')).href : '' }); }
          if (b.op === 'put') { const html = String(b.html || ''); if (!html || html.length > 3e6) return err(400, 'Nothing to save');
            const bytes = new TextEncoder().encode(html); let bin = ''; for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
            const r = await gh('/contents/' + file.split('/').map(encodeURIComponent).join('/'), { method: 'PUT', body: JSON.stringify({ message: String(b.message || 'Update ' + file + ' from the Crescent Butterfly web builder').slice(0, 200), content: btoa(bin), branch: conn.branch, ...(b.sha ? { sha: b.sha } : {}) }) });
            const j = await r.json(); if (!r.ok) return err(r.status, r.status === 409 ? 'This file changed on GitHub since you opened it. Open it again to get the latest, then redo your edits.' : j.message || 'GitHub said no');
            return json({ ok: true, sha: j.content && j.content.sha, commit: j.commit && j.commit.html_url }); }
          return err(400, 'Unknown action');
        }
        return err(404, 'Not found');
      }
      if (path === '/api/portfolio/publish' && req.method === 'POST') { // web builder → public portfolio page
        if (!me.designer) return err(403, 'Designer only');
        const b = await req.json().catch(() => ({})), id = String(b.projectId || '').replace(/[^\w-]/g, '').slice(0, 80); if (!id) return err(400, 'Pick a project');
        if (b.off) { await delDoc(env, 'pubpages/' + id); return json({ ok: true }); }
        let html = String(b.html || ''); if (!html || html.length > 3e6) return err(400, 'No page to publish');
        const origin = new URL(req.url).origin, keys = [...new Set(html.match(/(?:https?:\/\/[^"'\s)]*)?\/calendar\/(?:m|media)\/[\w.-]+/g) || [])];
        for (const k of keys) html = html.split(k).join(await publicUrl(env, origin, k)); // private uploads → signed public links
        await putDoc(env, 'pubpages/' + id, { projectId: id, title: String(b.title || '').slice(0, 140), html, siteId: String(b.siteId || '').slice(0, 60), at: new Date().toISOString(), by: me.email });
        return json({ ok: true, url: '/work/' + id });
      }
      if (path === '/api/automations/run' && req.method === 'POST') { const dz = await designerOf(env, me.email); if (!dz || !dz.owner) return err(403, 'Owner only'); return json(await automations(env, true)); }
      if (path === '/api/catalog/pdf' && req.method === 'POST') { // print catalog → a real PDF file (links kept), made in Cloudflare's browser
        if (!env.BROWSER) return err(503, 'The PDF maker isn’t switched on yet');
        const b = await req.json().catch(() => ({})); let html = String(b.html || ''); const W = Math.max(36, Math.min(5000, +b.w || 612)), H = Math.max(36, Math.min(5000, +b.h || 792));
        if (!html.startsWith('<!DOCTYPE html>') || html.length > 40e6) return err(400, 'Nothing to make');
        html = html.replace('<head>', `<head><base href="${url.origin}/">`);
        let browser; try {
          browser = await puppeteer.launch(env.BROWSER); const pg = await browser.newPage();
          const ck = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + SES + '=([^;]+)')); if (ck) await pg.setCookie({ name: SES, value: ck[1], domain: url.hostname, path: '/', secure: true, httpOnly: true }); // so private photos load
          await pg.setViewport({ width: Math.round(W * 4 / 3), height: Math.round(H * 4 / 3) });
          await pg.setContent(html, { waitUntil: 'networkidle0', timeout: 50000 }); await pg.evaluate(() => document.fonts.ready);
          const pdf = await pg.pdf({ width: W + 'pt', height: H + 'pt', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
          const name = String(b.name || 'Catalog').replace(/[^\w .()-]+/g, '').slice(0, 80) || 'Catalog';
          return new Response(pdf, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}.pdf"`, 'cache-control': 'no-store' } });
        } catch (e) { return err(503, /429|limit/i.test(e.message) ? 'Today’s PDF time is used up' : 'The PDF maker didn’t answer'); }
        finally { try { browser && await browser.close(); } catch (e) {} } }
      if (path === '/api/brand/pdf' && req.method === 'POST') { // brand guide presentation → real PDF, made in Cloudflare's browser
        if (!env.BROWSER) return err(503, 'The PDF maker isn’t switched on yet');
        const b = await req.json().catch(() => ({})), html = String(b.html || '');
        if (!html.startsWith('<!DOCTYPE html>') || html.length > 40e6) return err(400, 'Nothing to make');
        let browser; try {
          browser = await puppeteer.launch(env.BROWSER); const pg = await browser.newPage();
          await pg.setViewport({ width: 1920, height: 1080 });
          await pg.setContent(html, { waitUntil: 'networkidle0', timeout: 45000 }); await pg.evaluate(() => document.fonts.ready);
          const pdf = await pg.pdf({ width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
          const name = String(b.name || 'Brand').replace(/[^\w .-]+/g, '').slice(0, 60) || 'Brand';
          return new Response(pdf, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name} brand guide.pdf"`, 'cache-control': 'no-store' } });
        } catch (e) { return err(503, /429|limit/i.test(e.message) ? 'Today’s PDF time is used up' : 'The PDF maker didn’t answer'); }
        finally { try { browser && await browser.close(); } catch (e) {} } }
      if (path === '/api/strategy/pdf' && req.method === 'POST') { // a strategy deck saved as a page → a dated PDF in the app
        if (!me.designer) return err(403, 'Designer only');
        if (!env.BROWSER) return err(503, 'The PDF maker isn’t switched on yet');
        const b = await req.json().catch(() => ({})), id = String(b.id || '').replace(/[^\w-]/g, ''), cur = id && await getDoc(env, 'strategy/' + id);
        if (!cur) return err(404, 'No such strategy');
        if (cur.data.url && /\.pdf$/i.test(cur.data.url)) return json({ ok: true, url: cur.data.url, preview: cur.data.preview || '' });
        const html = String(cur.data.html || ''); if (!/^<!DOCTYPE html>/i.test(html)) return err(400, 'This strategy has no page to turn into a PDF');
        let browser; try {
          browser = await puppeteer.launch(env.BROWSER); const pg = await browser.newPage();
          await pg.setViewport({ width: 1920, height: 1080 });
          await pg.setContent(html, { waitUntil: 'networkidle0', timeout: 45000 }); await pg.evaluate(() => document.fonts.ready);
          const pdf = await pg.pdf({ width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
          const key = hex(crypto.getRandomValues(new Uint8Array(16))) + '.pdf'; await putMedia(env, key, 'application/pdf', pdf);
          let preview = ''; try { await pg.setViewport({ width: 1920, height: 1080 }); const shot = await pg.screenshot({ type: 'jpeg', quality: 70, clip: { x: 0, y: 0, width: 1920, height: 1080 } }); const pk = hex(crypto.getRandomValues(new Uint8Array(16))) + '.jpg'; await putMedia(env, pk, 'image/jpeg', shot); preview = '/calendar/m/' + pk; } catch (e) {}
          const next = { ...cur.data, url: '/calendar/m/' + key, preview, type: 'application/pdf', size: pdf.byteLength, pdfAt: new Date().toISOString() };
          await putDoc(env, 'strategy/' + id, next);
          return json({ ok: true, url: next.url, preview: next.preview });
        } catch (e) { return err(503, /429|limit/i.test(e.message) ? 'Today’s PDF time is used up' : 'The PDF maker didn’t answer'); }
        finally { try { browser && await browser.close(); } catch (e) {} } }
      if (path === '/api/push/key' && req.method === 'GET') { if (!me.designer) return err(403, 'Designer only'); return json({ key: (await vapid(env)).pub }); }
      if (path === '/api/push/sub' && req.method === 'POST') { if (!me.designer) return err(403, 'Designer only');
        const b = await req.json().catch(() => ({})), sub = b.sub || {}; if (!/^https:\/\//.test(sub.endpoint || '')) return err(400, 'Bad subscription');
        const id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint)))).slice(0, 24);
        if (b.off) { await delDoc(env, 'pushsubs/' + id); return json({ ok: true }); }
        await putDoc(env, 'pushsubs/' + id, { email: me.email, sub: { endpoint: sub.endpoint, keys: sub.keys || {} }, device: String(b.device || '').slice(0, 120), at: new Date().toISOString() });
        if (b.test) notify(env, [me.email]); return json({ ok: true }); }
      if (path === '/api/unread' && req.method === 'GET') { // Studio notifications: client messages you haven't read, on tickets that are yours
        if (!me.designer) return err(403, 'Designer only');
        const since = new Date(Date.now() - 45 * 864e5).toISOString(), own = owners(env).includes(me.email);
        const q = async (c) => (await env.DB.prepare('SELECT path, data FROM docs WHERE col=? AND deleted=0 AND updated > ?').bind(c, Date.now() - 45 * 864e5).all()).results.map(r => ({ id: r.path.split('/')[1], ...JSON.parse(r.data) }));
        const [ms, reads, tps, cl, br, fb, ch] = await Promise.all(['msgs', 'mread', 'mtopics', 'clients', 'briefs', 'feedback', 'chats'].map(q));
        const rd = {}; for (const r of reads) rd[r.id] = r.at; const tp = {}; for (const t of tps) tp[t.id] = t; const nm = {}; for (const c of (await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all()).results) nm[c.path.split('/')[1]] = JSON.parse(c.data).client;
        const items = [];
        for (const m of ms) { if (m.from !== 'client' || m.at < since) continue; const t = m.topic ? tp[m.clientId + '-' + m.topic] : null, who = t ? t.assignee || owners(env)[0] : owners(env)[0]; if (t && t.studio === false) continue; // the client's team-only chats
          if (who !== me.email && !(own && !t)) continue; if (m.at <= (rd[m.clientId + '-designer' + (m.topic ? '-' + m.topic : '')] || '')) continue;
          items.push({ id: m.id, kind: 'msg', at: m.at, client: nm[m.clientId] || '', topic: t ? t.name : 'General', text: (m.text || (m.files || []).map(f => f.name).join(', ')).slice(0, 140), link: '/desk/messages.html#' + encodeURIComponent(JSON.stringify({ k: 'thread', cid: m.clientId, tp: m.topic || '' })) }); }
        const ba = await q('beta');
        if (own) { for (const a of ba) if (a.status === 'new') items.push({ id: a.id, kind: 'beta', at: a.at, client: a.name + (a.business ? ' · ' + a.business : ''), topic: a.program === 'circle' ? 'Butterfly Circle founding list' : a.program === 'glowup' ? 'Glow Up Plan request' : 'Beta application', text: (a.goal || (a.needs || []).join(', ')).slice(0, 140), link: '/desk/messages.html#' + encodeURIComponent(JSON.stringify({ k: 'beta', id: a.id })) });
          for (const b of br) if (!b.seen && !b.archived) items.push({ id: b.id, kind: 'brief', at: b.at, client: b.name, topic: 'New request', text: (b.services || b.message || '').slice(0, 140), link: '/desk/messages.html#' + encodeURIComponent(JSON.stringify({ k: 'brief', id: b.id })) });
          for (const r of await q('fresp')) if (!r.seen) items.push({ id: r.id, kind: 'form', at: r.at, client: nm[r.clientId] || 'Studio', topic: 'Form: ' + r.formName, text: (r.answers || []).filter((a) => a.a && a.t !== 'consent').map((a) => String(a.a)).join(' · ').slice(0, 140), link: '/desk/forms.html#' + r.form + '/responses' });
          for (const f of fb) if (!f.status || f.status === 'new') items.push({ id: f.id, kind: 'feedback', at: f.at, client: nm[f.clientId] || '', topic: f.type === 'bug' ? 'Bug report' : 'Feedback', text: (f.text || '').slice(0, 140), link: '/desk/messages.html#' + encodeURIComponent(JSON.stringify({ k: 'feedback' })) });
          for (const c of ch) if (c.unread) { const l = (c.msgs || []).slice(-1)[0] || {}; items.push({ id: c.id + '@' + l.at, kind: 'chat', at: l.at, client: nm[c.clientId] || '', topic: 'Website chat', text: (l.text || '').slice(0, 140), link: '/desk/messages.html#' + encodeURIComponent(JSON.stringify({ k: 'web', cid: c.clientId })) }); } }
        items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
        return json({ total: items.length, items: items.slice(0, 20) });
      }
      if (path === '/api/widget/token') { const dz = await designerOf(env, me.email); if (!dz || !dz.owner) return err(403, 'Owner only');
        const t = await widgetToken(env, req.method === 'POST'); return json({ token: t, url: url.origin + '/w?t=' + t }); }
      if (path === '/api/test-as' && req.method === 'GET') { // owner only: the clients to switch between while testing
        const dz = await designerOf(env, me.email); if (!dz || !dz.owner) return err(403, 'Owner only');
        const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all();
        return json({ clients: results.map((r) => ({ id: r.path.split('/')[1], name: JSON.parse(r.data).client || r.path.split('/')[1] })).sort((a, b) => String(a.name).localeCompare(b.name)) }); }
      if (path === '/api/test-as' && req.method === 'POST') { // owner only: start or stop testing as a client
        const dz = await designerOf(env, me.email); if (!dz || !dz.owner) return err(403, 'Only the studio owner can test as a client');
        return testAsSet(env, me, await req.json().catch(() => ({})));
      }
      if (path === '/api/me') { // aud: which Access application this sign-in came through (for pinning ACCESS_AUD)
        const tok = req.headers.get('cf-access-jwt-assertion') || ''; let aud = null;
        try { aud = JSON.parse(new TextDecoder().decode(b64u(tok.split('.')[1]))).aud; } catch (e) {}
        let lang = me.lang; // a client's own language choice; otherwise the language of their brand guide. Designers (and owner previews) keep English.
        if (!lang && !me.designer && !me.testing && me.clientId) { try { const bd = await getDoc(env, 'brand/' + me.clientId); lang = bd && bd.data && bd.data.guide && bd.data.guide.lang === 'es' ? 'es' : 'en'; } catch (e) { lang = 'en'; } }
        return json({ ...me, aud, ...(lang ? { lang } : {}) });
      }
      if (path === '/api/lang' && req.method === 'POST') { // a client picks English or Español for their own dashboard
        const b = await req.json().catch(() => ({})), lang = b.lang === 'es' ? 'es' : 'en';
        if (me.designer || me.testing || !me.clientId) return json({ ok: true, local: true }); // studio side: the browser remembers it
        const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all();
        const r = results.find((x) => { try { return (JSON.parse(x.data).logins || []).map(lc).includes(me.email); } catch (e) { return false; } }); if (!r) return err(404, 'Client not found');
        const d = JSON.parse(r.data); d.people = { ...(d.people || {}) }; d.people[me.email] = { ...(d.people[me.email] || {}), lang }; await putDoc(env, r.path, d);
        return json({ ok: true, lang });
      }
      if (path === '/api/docs' && req.method === 'GET') {
        const since = Number(url.searchParams.get('since') || 0);
        // col=a,b only sends those collections (pages that need a few, not the whole database); a first load skips removed docs, which only matter to a page that already has them
        const cols = String(url.searchParams.get('col') || '').split(',').filter((c) => COLS.includes(c));
        const results = (await serverList(env, cols, since)) || (await env.DB.prepare('SELECT path, col, client_id, data, updated, deleted FROM docs WHERE updated > ?' + (since ? '' : ' AND deleted = 0') + (cols.length ? ' AND col IN (' + cols.map(() => '?').join(',') + ')' : '')).bind(since, ...cols).all()).results; /* Server B: from the studio server when these collections are switched on and it's up */
        let tops = null; if (results.some((r) => ['msgs', 'mtopics', 'mreact', 'tnotes'].includes(r.col))) { tops = {}; for (const r of (await env.DB.prepare("SELECT path, data FROM docs WHERE col='mtopics' AND deleted=0").all()).results) { try { tops[r.path] = JSON.parse(r.data); } catch (e) {} } } // group chats a person isn't in go out as removed
        const outOfChat = (r, d) => { if (!tops || !d) return false; if (r.col === 'mtopics') return chatOut(me, d); const tp = r.col === 'mreact' ? null : d.topic; return !!tp && chatOut(me, tops['mtopics/' + d.clientId + '-' + tp]); };
        return json({ now: now(), docs: results.filter(r => visible(me, r) && r.path !== 'settings/_vapid' && r.col !== 'pushsubs' && r.col !== 'webconn' && r.col !== 'wlogic' && r.col !== 'wver' && r.col !== 'forms' && r.col !== 'fresp').map(r => { let d = r.deleted ? null : typeof r.data === 'string' ? JSON.parse(r.data) : r.data; if (d && !me.designer && r.col === 'posts' && !clientSeesPost(d)) d = null; // sent as removed, so it also disappears if moved back to Draft
        if (d && outOfChat(r, d)) d = null;
        if (d && !me.designer && (r.col === 'products' || r.col === 'events')) { const { notes, ...rest } = d; d = rest; } if (d && !me.designer && r.col === 'chats') { const { ip, ...rest } = d; d = rest; } if (d && !me.designer && r.col === 'mtopics') { const { step, stepAt, stepName, stepNo, stepOf, fu, ...rest } = d; d = rest; } if (d && !me.designer && r.col === 'contracts' && d.signed) d = { ...d, signed: { ...d.signed, ip: undefined } }; return { path: r.path, data: d, updated: r.updated }; }) });
      }
      const dm = path.match(/^\/api\/docs\/(\w+\/[\w.-]+)$/);
      if (dm && dm[1].startsWith('hfiles/') && (me.designer || me.testing) && req.method !== 'GET') { const h = await getDoc(env, dm[1]); if (h && h.data.noStudio) return err(403, 'This folder is private to the client'); }
      if (dm && req.method === 'PUT') { const body = await req.json(), r = await write(env, me, dm[1], body, req), col = dm[1].split('/')[0];
        if (r.ok && ACT_COL[col] && !me.testing) { const cid = me.designer ? docClient(dm[1], body) : (mine(me, docClient(dm[1], body)) ? docClient(dm[1], body) : me.clientId); const p = logAct(env, cid, me.designer ? 'studio' : me.email, 'changed', ACT_COL[col]); if (ctx) ctx.waitUntil(p); else await p; }
        return r; }
      if (dm && req.method === 'DELETE' && !me.designer && dm[1].startsWith('hboards/')) { // Business Hub: a client removes one of their own boards
        if (!me.hub || !dm[1].startsWith('hboards/' + me.clientId + '--') || !areaOk(me, 'hboards')) return err(403, 'Not yours');
        await delDoc(env, dm[1]); if (!me.testing) await logAct(env, me.clientId, me.email, 'removed', 'a board', 0); return json({ ok: true }); }
      if (dm && req.method === 'DELETE' && !me.designer && dm[1].startsWith('hfiles/')) { const old = await getDoc(env, dm[1]); // Business Hub: a client removes one of their own folders once it's empty
        if (!me.hub || !dm[1].startsWith('hfiles/' + me.clientId + '--')) return err(403, 'Not yours'); if (!old) return json({ ok: true });
        if (!folderOk(me, old.data) || old.data.starter) return err(403, old.data.starter ? 'This folder is where the studio’s files arrive, so it stays' : 'Only the main person on your team can remove this folder');
        if ((old.data.items || []).length) return err(409, 'Move or delete the files in it first'); await delDoc(env, dm[1]); if (!me.testing) await logAct(env, me.clientId, me.email, 'removed', 'a folder', 0); return json({ ok: true }); }
      if (dm && req.method === 'DELETE') { if (!me.designer) return err(403, 'Only the designer can delete'); const old = await getDoc(env, dm[1]); if (me.scope) { if (dm[1].startsWith('settings/') || (old && !inScope(me, docClient(dm[1], old.data)))) return err(403, 'That client isn’t assigned to you'); } if ((dm[1] === 'settings/team' || PRIVATE_DOCS.has(dm[1])) && !me.owner) return err(403, 'Only the studio owner can change this'); await delDoc(env, dm[1]);
        if (old && ACT_COL[dm[1].split('/')[0]]) await logAct(env, docClient(dm[1], old.data), 'studio', 'removed', ACT_COL[dm[1].split('/')[0]], 0); return json({ ok: true }); }
      if (path === '/api/qr') { // QR codes that can be pointed somewhere new after printing (same people as the link page)
        const cid = String(url.searchParams.get('client') || (me.designer ? '' : me.clientId) || '');
        if (!cid || (me.designer ? !inScope(me, cid) : !(mine(me, cid) && areaOk(me, 'links')))) return err(403, 'Not yours');
        return await qrRoute(req, env, me, cid, { init, json, err, logAct }); }
      if (path === '/api/links/stats' || path === '/api/links/preview') { // link page: the owner's click counts, and a preview of unsaved changes (nothing is saved)
        const cid = String(url.searchParams.get('client') || (me.designer ? '' : me.clientId) || '');
        if (!cid || (me.designer ? !inScope(me, cid) : !(mine(me, cid) && areaOk(me, 'links')))) return err(403, 'Not yours');
        if (path === '/api/links/stats' && req.method === 'GET') return json(await linkStats(env, cid));
        if (path === '/api/links/preview' && req.method === 'POST') { const b = await req.json().catch(() => ({})); return linkPreview(env, url.origin, cid, b, b.lang === 'es' ? 'es' : 'en', { init, getDoc, publicUrl }); }
        return err(405, 'No'); }
      /* ---------- client hub: activity log, export my data, delete my data ---------- */
      if (path === '/api/activity' && req.method === 'POST') { // the hub tells us what a client person opened or downloaded
        if (me.designer || me.testing || !me.clientId) return json({ ok: true, skipped: true }); // studio previews aren't the client's activity
        const b = await req.json().catch(() => ({})), act = b.act === 'downloaded' ? 'downloaded' : 'viewed', what = String(b.what || '').replace(/[\r\n<>]/g, ' ').trim().slice(0, 120); if (!what) return err(400, 'What?');
        await logAct(env, me.clientId, me.email, act, what, act === 'viewed' ? 60 : 5); return json({ ok: true }); }
      if (path === '/api/activity' && req.method === 'GET') { // the client's main person (or their studio) reads the log
        const cid = me.designer ? String(url.searchParams.get('client') || '') : me.clientId; if (!cid) return err(400, 'No client');
        if (me.designer ? !inScope(me, cid) : !isMain(me)) return err(403, 'Only the main person on your team can see the activity log'); await init(env);
        const c = await getDoc(env, 'clients/' + cid), P = (c && c.data.people) || {};
        const { results } = await env.DB.prepare('SELECT at, who, act, what FROM activity WHERE client_id=? ORDER BY at DESC LIMIT 300').bind(cid).all();
        return json({ items: results.map((r) => ({ at: r.at, who: r.who === 'studio' ? 'Your designer' : ((P[r.who] || {}).name || r.who), email: r.who === 'studio' ? '' : r.who, act: r.act, what: r.what })) }); }
      if (path === '/api/export' && req.method === 'GET') { // export my data: everything this client has here, as one JSON file (no studio-private notes, no access keys)
        const cid = me.designer ? String(url.searchParams.get('client') || '') : me.clientId; if (!cid) return err(400, 'No client');
        if (me.designer ? !inScope(me, cid) : !isMain(me)) return err(403, 'Only the main person on your team can export the account');
        const { results } = await env.DB.prepare("SELECT path, col, client_id, data, updated FROM docs WHERE deleted=0 AND (client_id=?1 OR path='clients/' || ?1 OR (col IN ('hfiles','hboards') AND substr(path, instr(path,'/')+1, length(?1)+2) = ?1 || '--'))").bind(cid).all(); // Hub folders and boards saved before they had an owner count too
        const NEVER = new Set(['cinfo', 'dfiles', 'settings', 'pushsubs', 'webconn', 'wlogic', 'wver', 'feedback']), out = {}, files = new Set();
        for (const r of results) { if (NEVER.has(r.col) || receiptsHidden(me, r) || codeNote(r)) continue; let d; try { d = JSON.parse(r.data); } catch (e) { continue; }
          if (r.col === 'posts' && !clientSeesPost(d)) continue; if ((r.col === 'products' || r.col === 'events') && d) delete d.notes; if (r.col === 'contracts' && d.signed) d = { ...d, signed: { ...d.signed, ip: undefined } };
          if (r.col === 'clients') { const { cuba, scope, ...rest } = d; d = rest; } // studio-side flags stay with the studio
          for (const m of String(r.data).matchAll(/\/calendar\/m\/([A-Za-z0-9][\w.-]{5,120})/g)) files.add(url.origin + '/calendar/m/' + m[1]);
          (out[r.col] = out[r.col] || []).push({ id: r.path.split('/')[1], updated: new Date(r.updated).toISOString(), data: d }); }
        const sales = await moneyExport(env, cid, me); if (sales) for (const e of sales.entries) if (e.receipt) files.add(url.origin + e.receipt);
        const conn = await env.DB.prepare('SELECT platform, info FROM connections WHERE client_id=?').bind(cid).all(); // what is connected, never the keys
        const act = await (async () => { await init(env); return (await env.DB.prepare('SELECT at, who, act, what FROM activity WHERE client_id=? ORDER BY at DESC').bind(cid).all()).results.map((r) => ({ ...r, at: new Date(r.at).toISOString() })); })();
        await logAct(env, cid, me.designer ? 'studio' : me.email, 'downloaded', 'an export of all account data', 0);
        return new Response(JSON.stringify({ exported: new Date().toISOString(), client: cid, note: 'Everything your account holds in the studio app. Files are listed as links; open them while signed in to save them.', data: out, ...(sales ? { salesAndFinancials: sales } : {}), qrCodes: await qrExport(env, cid), connections: conn.results.map((r) => ({ platform: r.platform, ...metaSummary(JSON.parse(r.info)) })), files: [...files], activity: act }, null, 1),
          { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="account-export-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } }); }
      if (path === '/api/erase' && req.method === 'POST') { // delete my data: the client's main person asks, nothing is removed until the studio owner confirms
        const b = await req.json().catch(() => ({})), act = String(b.act || ''), cid = me.designer ? String(b.cid || '') : me.clientId; if (!cid) return err(400, 'No client');
        const c = await getDoc(env, 'clients/' + cid); if (!c) return err(404, 'Client not found'); const d = { ...c.data };
        if (!me.designer) { if (!isMain(me) || me.testing) return err(403, 'Only the main person on your team can ask for this');
          if (act === 'request') { d.erase = { at: new Date().toISOString(), by: me.email, status: 'asked' }; await putDoc(env, 'clients/' + cid, d); await logAct(env, cid, me.email, 'asked', 'to delete all account data', 0);
            notify(env, owners(env)); try { await gmailSend(env, owners(env)[0], `${d.client || 'A client'} asked to delete their data`, `${me.email} asked to delete all of ${d.client || cid}'s data from the studio app.\n\nNothing has been removed yet. Confirm or decline it on their profile in the Studio: ${url.origin}/desk/clients.html#${cid}`); } catch (e) {}
            return json({ ok: true, erase: d.erase }); }
          if (act === 'cancel') { delete d.erase; await putDoc(env, 'clients/' + cid, d); await logAct(env, cid, me.email, 'cancelled', 'the request to delete account data', 0); return json({ ok: true }); }
          return err(400, 'Unknown'); }
        if (!me.owner) return err(403, 'Only the studio owner can confirm a deletion');
        if (act === 'decline') { delete d.erase; await putDoc(env, 'clients/' + cid, d); return json({ ok: true }); }
        if (act === 'files') return json({ ok: true, files: await eraseStep(env, STORE_H, cid) }); // their uploaded files, a few at a time (worker/storage.js); only works once the records are gone
        if (act !== 'confirm' || !d.erase || d.erase.status !== 'asked') return err(400, 'There’s no deletion request to confirm');
        if (await academyErase(env, ACADEMY_H, cid)) return json({ ok: true, more: true, removed: d.erase.docs || 0 }); // their Video Academy data first, in a request of its own
        const nFiles = await eraseCollect(env, cid, await moneyFiles(env, cid)); // note which files their records point to, before the records go
        // everything filed under this client goes; the client record stays as a short note (who, when) so the studio knows it was done, with no sign-ins left
        const paths = await eraseRecords(env, cid), docsGone = (d.erase.docs || 0) + Math.min(paths.length, 15);
        for (const p of paths.slice(0, 15)) await delDoc(env, p); // 15 per request (the free plan allows 50 database queries); the page asks again until there are none left
        if (paths.length > 15) { await putDoc(env, 'clients/' + cid, { ...d, erase: { ...d.erase, docs: docsGone } }); return json({ ok: true, more: true, removed: docsGone }); }
        for (const p of ['cinfo/' + cid, 'brand/' + cid, 'company/' + cid, 'insights/' + cid, 'restrict/' + cid, 'webconn/' + cid, 'wlogic/' + cid, 'webds/' + cid]) if (await getDoc(env, p)) await delDoc(env, p);
        await env.DB.prepare('DELETE FROM connections WHERE client_id=?').bind(cid).run(); await moneyErase(env, cid); await init(env); await qrErase(env, cid); await env.DB.prepare('DELETE FROM activity WHERE client_id=?').bind(cid).run();
        await putDoc(env, 'clients/' + cid, { client: d.client || cid, logins: [], people: {}, erased: { at: new Date().toISOString(), asked: d.erase.at, by: me.email, docs: docsGone, files: { left: nFiles, done: false } }, archived: true });
        return json({ ok: true, removed: docsGone, files: nFiles }); }
      if (path.startsWith('/api/team/') && req.method === 'POST') { // client teams: the client asks, the studio approves
        const b = await req.json().catch(() => ({})), to = lc(b.email || ''), areas = Array.isArray(b.areas) ? b.areas.filter((a) => AREAS[a]) : null, nm = String(b.name || '').trim().slice(0, 80), act = path.slice(10);
        const cid = me.designer ? String(b.cid || '') : me.clientId; if (!cid) return err(400, 'No client');
        if (me.designer && !inScope(me, cid)) return err(403, 'That client isn’t assigned to you'); if (!me.designer && Array.isArray(me.areas)) return err(403, 'Only the main person on your team can ask for this');
        const c = await getDoc(env, 'clients/' + cid); if (!c) return err(404, 'Client not found'); const d = { ...c.data, people: { ...(c.data.people || {}) }, teamReq: [...(c.data.teamReq || [])], logins: [...(c.data.logins || [])] };
        const okMail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to);
        if (act === 'request') { if (me.designer) return err(400, 'Add them directly'); if (!okMail) return err(400, 'Check the email address'); if (d.logins.map(lc).includes(to)) return err(400, 'This person is already on your team');
          d.teamReq = d.teamReq.filter((r) => r.email !== to).concat({ email: to, name: nm, areas, by: me.email, at: new Date().toISOString() }); await putDoc(env, 'clients/' + cid, d);
          notify(env, owners(env)); try { await gmailSend(env, owners(env)[0] || 'crescentbutterfly23@gmail.com', `${d.client || 'A client'} wants to add ${nm || to} to their team`, `${me.email} asked to add ${nm ? nm + ' (' + to + ')' : to} to ${d.client || cid}'s team.\n\nApprove or decline it on their profile in the Studio: ${url.origin}/desk/clients.html#${cid}`); } catch (e) {}
          return json({ ok: true }); }
        if (act === 'cancel') { d.teamReq = d.teamReq.filter((r) => r.email !== to); await putDoc(env, 'clients/' + cid, d); return json({ ok: true }); }
        if (!me.designer) return err(403, 'Only the studio can change the team');
        if (act === 'admin') { if (!d.logins.map(lc).includes(to)) return err(400, 'They need to be on the team first'); d.admin = to; if (d.people[to]) { const { areas: _a, ...rest } = d.people[to]; d.people[to] = rest; } await putDoc(env, 'clients/' + cid, d); return json({ ok: true }); }
        if (act === 'approve' || act === 'set') { if (!okMail) return err(400, 'Check the email address'); const rq = d.teamReq.find((r) => r.email === to), A = act === 'approve' && rq ? rq.areas : areas, N = nm || (rq && rq.name) || (d.people[to] || {}).name || '';
          d.people[to] = { name: N, ...(Array.isArray(A) ? { areas: A } : {}), ...((d.people[to] || {}).lang ? { lang: d.people[to].lang } : {}) }; const isNew = !d.logins.map(lc).includes(to); if (isNew) d.logins.push(to); d.teamReq = d.teamReq.filter((r) => r.email !== to); await putDoc(env, 'clients/' + cid, d);
          let sent = false; if (isNew && b.invite !== false) { try { await sendInvite(env, url.origin, to, cid, null); sent = true; } catch (e) {} } return json({ ok: true, sent }); }
        if (act === 'decline') { d.teamReq = d.teamReq.filter((r) => r.email !== to); await putDoc(env, 'clients/' + cid, d); return json({ ok: true }); }
        if (act === 'remove') { d.logins = d.logins.filter((x) => lc(x) !== to); delete d.people[to]; await putDoc(env, 'clients/' + cid, d); return json({ ok: true }); }
        return err(404, 'Unknown'); }
      if (path === '/api/nas' && req.method === 'GET') { // the studio's TerraMaster: up or down, space left, copy progress
        if (!me.designer) return err(403, 'Designer only'); if (!env.SERVER) return json({ setup: false }); await init(env);
        const [health, sync, left] = await Promise.all([nasState(env, 'health'), nasState(env, 'last_sync'), env.DB.prepare('SELECT COUNT(*) n FROM media m LEFT JOIN nas_media n ON n.key = m.key WHERE m.part = 0 AND n.key IS NULL').first()]);
        const sv = await env.DB.prepare("SELECT data FROM docs WHERE path='settings/server' AND deleted=0").first(), behind = await nasState(env, 'serverb_behind');
        return json({ setup: true, health, sync, mediaLeft: left ? left.n : 0, every: 15 * 60000, serverCols: sv ? JSON.parse(sv.data).cols || [] : [], behind: !!behind, canPick: COLS.filter((c) => !SERVER_NEVER.includes(c)), owner: !!me.owner }); }
      if (path === '/api/nas/cols' && req.method === 'POST') { // Server B: which collections are saved on the studio server first (owner only, off by default)
        if (!me.owner) return err(403, 'Only the studio owner can change this'); const b = await req.json().catch(() => ({}));
        const cols = (Array.isArray(b.cols) ? b.cols : []).filter((c) => COLS.includes(c) && !SERVER_NEVER.includes(c));
        await putDoc(env, 'settings/server', { cols }); srvCfg = null; return json({ ok: true, cols }); }
      if (path === '/api/pushtest' && me.owner) return json({ results: await pushTo(env, owners(env)) });
      if (path === '/api/alerts') { if (!me.owner) return json({}); const a = await env.DB.prepare("SELECT v, exp FROM auth WHERE k='alert:signin'").first();
        if (!a || a.exp < now()) return json({}); await env.DB.prepare("DELETE FROM auth WHERE k='alert:signin'").run(); return json({ signin: JSON.parse(a.v) }); }
      if (path === '/api/invite' && req.method === 'POST') { if (!me.designer) return err(403, 'Designer only'); // email someone their sign-in link and the steps, from the studio's Gmail
        const b = await req.json().catch(() => ({})), to = lc(b.email), cid = String(b.cid || ''); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return err(400, 'Check the email address');
        let tm = null;
        if (cid) { if (!inScope(me, cid)) return err(403, 'That client isn’t assigned to you'); const c = await getDoc(env, 'clients/' + cid); if (!c) return err(404, 'Client not found'); if (!(c.data.logins || []).map(lc).includes(to)) { if (!b.add) return err(400, 'Add this email to the client’s sign-in emails first, then send the invite'); await putDoc(env, 'clients/' + cid, { ...c.data, logins: [...(c.data.logins || []), to] }); } }
        else { if (!me.owner) return err(403, 'Only the studio owner can invite designers'); const m = (await team(env)).find((x) => x.email === to); if (!m) return err(400, 'Save this person on the Team page first, then send the invite');
          const names = []; for (const id of (m.scoped ? m.clients || [] : [])) { const c = await getDoc(env, 'clients/' + id); if (c) names.push(c.data.client || id); } tm = { clients: names, es: b.lang === 'es' }; }
        try { await sendInvite(env, url.origin, to, cid, tm); return json({ ok: true }); } catch (e) { return err(502, 'Couldn’t send the invite: ' + e.message); } }
      if (path === '/api/mailtest' && req.method === 'POST') { if (!me.owner) return err(403, 'Owner only'); // checks the Gmail sign-in sender, says exactly what Gmail answered
        try { await gmailSend(env, me.email, 'Studio sign-in email test', 'Sign-in emails work.', '<p>Sign-in emails work.</p>'); return json({ ok: true, from: lc(env.GMAIL_USER || owners(env)[0] || ''), passLen: String(env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').length }); }
        catch (e) { return json({ ok: false, error: e.message, from: lc(env.GMAIL_USER || owners(env)[0] || ''), passLen: String(env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').length }); } }
      if (path === '/api/storage/missing' && req.method === 'GET') { // Missing files check: every file link saved in a document, and whether the file is still here (or on the studio server)
        if (!me.designer) return err(403, 'Designer only'); await init(env);
        const [docsR, mediaR, onlyR] = await Promise.all([env.DB.prepare("SELECT path, col, client_id, data FROM docs WHERE deleted=0 AND instr(data, 'm/') > 0").all(), env.DB.prepare('SELECT key FROM media WHERE part=0').all(), env.DB.prepare('SELECT key FROM nas_only').all()]);
        const have = new Set(mediaR.results.map((r) => r.key)), only = new Set(onlyR.results.map((r) => r.key)), names = {}, missing = []; let refs = 0, onServer = 0;
        const { results: cl } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all(); for (const r of cl) { try { names[r.path.slice(8)] = JSON.parse(r.data).client || r.path.slice(8); } catch (e) {} }
        for (const r of docsR.results) { if (r.col === 'pushsubs' || r.col === 'webconn') continue; const cid = r.client_id || ''; if (me.scope && cid && !inScope(me, cid)) continue;
          const seen = new Set(); for (const m of String(r.data).matchAll(/(?:\/calendar\/|["'(])m\/([A-Za-z0-9][\w.-]{5,120})/g)) { const k = m[1]; if (seen.has(k)) continue; seen.add(k); refs++;
            if (have.has(k)) continue; if (only.has(k)) { onServer++; continue; } if (missing.length < 500) missing.push({ key: k, path: r.path, col: r.col, clientId: cid, client: names[cid] || '' }); } }
        return json({ docs: docsR.results.length, refs, files: have.size, onServer, missing, more: missing.length >= 500 }); }
      if (path.startsWith('/api/storage/')) return storageRoute(req, env, me, path, STORE_H); // the Storage page: report, rules, clean-up (worker/storage.js, owner only)
      if (path === '/api/storage' && req.method === 'GET') { // how full the free-plan database is (500 MB per database)
        if (!me.designer) return err(403, 'Designer only');
        const { results } = await env.DB.prepare("SELECT CASE WHEN type LIKE 'video/%' THEN 'videos' WHEN type LIKE 'image/%' THEN 'images' ELSE 'other' END k, COUNT(*) n, SUM(size) b FROM media WHERE part=0 GROUP BY k").all();
        const media = {}; for (const r of results) media[r.k] = { count: r.n, bytes: r.b || 0 };
        return json({ used: await dbSize(env), limit: DB_LIMIT, stopAt: UPLOAD_STOP, media, cleanup: url.searchParams.get('cleanup') && me.designer ? await (async () => { const dz = await designerOf(env, me.email); return dz && dz.owner ? mediaCleanup(env, true) : { error: 'Owner only' }; })() : undefined });
      }
      if (path === '/api/drive' && req.method === 'GET') { if (!me.designer) return err(403, 'Designer only'); const c = await getConn(env, '_studio', 'gdrive').catch(() => null); return json({ available: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), connected: !!c, at: c && c.info.at, email: c && c.info.email }); }
      if (path === '/api/drive' && req.method === 'DELETE') { if (!me.designer) return err(403, 'Designer only'); await env.DB.prepare("DELETE FROM connections WHERE client_id='_studio' AND platform='gdrive'").run(); return json({ ok: true }); }
      if (path === '/api/drive/start') return driveStart(env, me);
      if (path === '/api/drive/session' && req.method === 'POST') { // big files (footage) go from the browser straight into the studio's Drive
        const cid = me.designer ? url.searchParams.get('client') : (mine(me, url.searchParams.get('client')) ? url.searchParams.get('client') : me.clientId); if (!cid) return err(403, 'Not linked to a client');
        const b = await req.json(); try { return json(await driveSession(env, cid, 'Uploads', String(b.name || 'file'), String(b.type || 'application/octet-stream'), Number(b.size) || 0, req.headers.get('origin') || env.PUBLIC_ORIGIN)); } catch (e) { return err(503, String(e.message || e)); }
      }
      if (path === '/api/drive/callback') return driveCallback(env, me, url);
      if (path === '/api/drive/original' && req.method === 'POST') { // full-size original of a photo that was stored smaller: straight to Drive, not kept here
        if (!me.designer && !me.clientId) return err(403, 'Not linked to a client');
        const forClient = me.designer ? url.searchParams.get('client') : (mine(me, url.searchParams.get('client')) ? url.searchParams.get('client') : me.clientId); if (!forClient) return json({ ok: false });
        const buf = await req.arrayBuffer(); if (buf.byteLength > MAX_UPLOAD) return err(413, 'Too big');
        const p = driveBackup(env, forClient, DRIVE_SUB(url.searchParams.get('kind')), decodeURIComponent(url.searchParams.get('name') || 'photo'), req.headers.get('content-type') || 'application/octet-stream', buf).catch(() => {});
        if (ctx) ctx.waitUntil(p); else await p;
        return json({ ok: true });
      }
      if (path === '/api/figma' && req.method === 'GET') { // Figma frames → images in the studio's media (needs FIGMA_TOKEN)
        if (!me.designer) return err(403, 'Designer only');
        if (!env.FIGMA_TOKEN) return err(503, 'Figma isn’t connected yet: add FIGMA_TOKEN in Cloudflare (see the Trello card).');
        const m = String(url.searchParams.get('url') || '').match(/figma\.com\/(?:design|file|proto)\/([\w-]+)/); if (!m) return err(400, 'That isn’t a Figma file link.');
        const key = m[1], nid = (new URL(url.searchParams.get('url')).searchParams.get('node-id') || '').replace(/-/g, ':');
        const F = async (p) => { const r = await fetch('https://api.figma.com/v1' + p, { headers: { 'X-Figma-Token': env.FIGMA_TOKEN } }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.err || d.message || 'Figma said no (' + r.status + ')'); return d; };
        try {
          const FR = ['FRAME', 'COMPONENT', 'INSTANCE', 'COMPONENT_SET'];
          let nodes = [];
          if (nid) { const d = await F(`/files/${key}/nodes?ids=${encodeURIComponent(nid)}&depth=2`), n = (d.nodes[nid] || {}).document; if (!n) throw new Error('That frame wasn’t found.'); nodes = FR.includes(n.type) ? [n] : (n.children || []).filter((c) => FR.includes(c.type)); }
          else { const d = await F(`/files/${key}?depth=2`); nodes = ((d.document.children || [])[0] || {}).children?.filter((c) => FR.includes(c.type)) || []; }
          nodes = nodes.slice(0, 20); if (!nodes.length) return json({ frames: [] });
          if (url.searchParams.get('as') === 'layers') { // one frame as a layer tree with its auto layout settings; parts that can't be layers come as small SVGs
            const n0 = nodes[0], d = await F(`/files/${key}/nodes?ids=${encodeURIComponent(n0.id)}`), root = (d.nodes[n0.id] || {}).document; if (!root) throw new Error('That frame wasn’t found.');
            const KEEP = ['id', 'name', 'type', 'absoluteBoundingBox', 'layoutMode', 'itemSpacing', 'counterAxisSpacing', 'primaryAxisAlignItems', 'counterAxisAlignItems', 'primaryAxisSizingMode', 'counterAxisSizingMode', 'layoutSizingHorizontal', 'layoutSizingVertical', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'layoutWrap', 'clipsContent', 'layoutAlign', 'layoutGrow', 'layoutPositioning', 'characters', 'style', 'fills', 'strokes', 'cornerRadius', 'opacity', 'textAutoResize'];
            const hasText = (x) => x.type === 'TEXT' || (x.children || []).some(hasText), al = (x) => x.layoutMode && x.layoutMode !== 'NONE', arts = [];
            const trim = (n, top) => { if (n.visible === false) return null; const o = {}; for (const k of KEEP) if (n[k] !== undefined) o[k] = n[k];
              if (n.type === 'TEXT') return o;
              if ((n.children || []).length && (top || al(n) || hasText(n))) { o.children = n.children.map((c) => trim(c)).filter(Boolean); return o; }
              const fl = (n.fills || []).filter((f) => f.visible !== false);
              if (n.type === 'RECTANGLE' && !(n.strokes || []).some((s2) => s2.visible !== false) && fl.length === 1 && fl[0].type === 'SOLID') return o;
              if (arts.length >= 120) return null; arts.push(n.id); o.art = 1; return o; };
            const tree = trim(root, true), find = (x, id) => x.id === id ? x : (x.children || []).reduce((a, c) => a || find(c, id), null);
            for (let i = 0; i < arts.length; i += 50) { const ids = arts.slice(i, i + 50), iv = await F(`/images/${key}?ids=${encodeURIComponent(ids.join(','))}&format=svg&svg_outline_text=false`);
              await Promise.all(ids.map(async (id) => { const src = iv.images[id]; if (!src) return; const r = await fetch(src); if (!r.ok) return; const t = await r.text(); const x = find(tree, id); if (x && t.length < 3e6) x.svg = t; })); }
            return json({ frame: tree }); }
          if (url.searchParams.get('as') === 'svg') { const iv = await F(`/images/${key}?ids=${encodeURIComponent(nodes.map((n) => n.id).join(','))}&format=svg&svg_outline_text=false&svg_include_id=true`), out = [];
            for (const n of nodes) { const src = iv.images[n.id]; if (!src) continue; const r = await fetch(src); if (!r.ok) continue; const t = await r.text(); if (t.length > 8e6) continue; out.push({ name: n.name, svg: t }); }
            return json({ frames: out }); }
          const im = await F(`/images/${key}?ids=${encodeURIComponent(nodes.map((n) => n.id).join(','))}&format=png&scale=2`), out = [];
          for (const n of nodes) { const src = im.images[n.id]; if (!src) continue; const r = await fetch(src); if (!r.ok) continue; const buf = await r.arrayBuffer(); if (buf.byteLength > MAX_UPLOAD) continue;
            const k = hex(crypto.getRandomValues(new Uint8Array(16))) + '.png'; await putMedia(env, k, 'image/png', buf); out.push({ name: n.name, url: '/calendar/m/' + k }); }
          return json({ frames: out });
        } catch (e) { return err(502, e.message); } }
      // Captions: speech to text with Workers AI (Whisper). The browser sends 16 kHz mono WAV as base64 text, so this
      // Worker only passes it on (almost no CPU, stays on the free plan). Free allowance: about 200 minutes of audio a day.
      if (path === '/api/captions' && req.method === 'POST') {
        if (!me.designer && !me.clientId) return err(403, 'Not linked to a client');
        if (!env.AI) return err(501, 'Automatic captions are not switched on yet.');
        const b64 = await req.text(); if (b64.length < 100) return err(400, 'No sound found to caption. Add a clip with audio first.'); if (b64.length > 14e6) return err(413, 'That video is too long to caption in one go (about 5 minutes is the limit). Split it and try again.');
        try { const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b64, task: 'transcribe', vad_filter: true });
          const words = []; for (const sg of r.segments || []) for (const w of sg.words || []) words.push({ w: String(w.word).trim(), s: +w.start, e: +w.end });
          return json({ text: r.text || '', lang: (r.transcription_info || {}).language || '', words, segments: (r.segments || []).map((sg) => ({ s: +sg.start, e: +sg.end, text: String(sg.text).trim() })) });
        } catch (e) { return err(502, /neuron|limit|quota|429/i.test(e.message) ? 'Today’s free captioning allowance is used up. Try again tomorrow, or type the captions.' : 'Captioning failed: ' + e.message); } }
      // Cres, the caterpillar assistant: a chat on Workers AI (Gemma 4, about 25 neurons a chat on the free daily allowance).
      // It only gets what the signed-in person can already see: for a client, their own brand; never other clients.
      if (path === '/api/cres' && req.method === 'POST') {
        if (!me.designer && !me.clientId) return err(403, 'Not linked to a client');
        const b = await req.json().catch(() => null); if (!b || !Array.isArray(b.messages)) return err(400, 'Nothing to answer');
        const msgs = b.messages.slice(-12).filter((m) => m && (m.role === 'user' || m.role === 'assistant')).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 4000) }));
        if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return err(400, 'Nothing to answer');
        // saved answers first: no AI used
        const q = msgs[msgs.length - 1].content, cfg = ((await getDoc(env, 'settings/cres').catch(() => null)) || {}).data || {};
        // Spanish when the client's dashboard is (their own choice, else their brand guide's language), or when they write in Spanish
        let dashEs = me.lang === 'es';
        if (!me.lang && !me.designer && me.clientId) { try { const bd = await getDoc(env, 'brand/' + me.clientId); dashEs = !!(bd && bd.data && bd.data.guide && bd.data.guide.lang === 'es'); } catch (e) {} }
        const es = dashEs || /[ñ¿¡áéíóú]|\b(como|donde|quiero|puedo|mis|factura|hola)\b/i.test(q);
        // finding files: "find …", "busca …", or the Find a file button
        const fq = b.find ? String(b.find) : (cresNorm(q).match(/^(?:please |por favor )?(?:find|search(?: for)?|look for|where is (?:the|my) file|busca(?:r)?|encuentra|donde esta (?:el|la|mi) archivo)\s+(.+)$/) || [])[1];
        if (fq) { let cid0 = me.clientId || null; if (me.designer && b.client && inScope(me, String(b.client))) cid0 = String(b.client);
          const found = await cresFind(env, me, cid0, fq);
          return json({ text: found.length ? (es ? `¡Mira lo que encontré! ${found.length === 1 ? 'Uno' : found.length}:` : `Look what I dug up! ${found.length === 1 ? 'One' : found.length}:`) : (es ? 'Busqué por todas las hojas y no encontré nada con ese nombre. ¿Probamos con otra palabra?' : "I searched under every leaf and couldn't find anything by that name. Want to try another word?"), found, from: 'find' }); }
        // asking the studio for something new: offer to send it as a request in Messages (clients only)
        if (!me.designer && me.clientId && /\b(new request|make a request|send a request|i need (a|an|new|some)|can you (make|design|create|do)|could you (make|design|create)|nuevo pedido|nueva solicitud|hacer un pedido|necesito (un|una|unos|unas|nuevo|nueva)|pueden (hacer|disenar|crear)|podrian (hacer|disenar|crear))\b/.test(cresNorm(q)))
          return json({ text: es ? '¡Ooh, algo nuevo! ¿Se lo envío a tu diseñadora como una solicitud? Revisa el título y los detalles y toca Enviar.' : "Ooh, something new! Shall I send this to your designer as a request? Check the title and details, then tap Send.", action: 'request', cid: me.clientId, from: 'saved' });
        const hit = cresMatch(q, me.designer ? 'studio' : 'client', !!me.hub, cfg.answers);
        if (hit) return json({ text: cresHeart(q, cresSay((es && hit.es) || hit.a || hit.en, es, hit.mine)), link: hit.link || null, from: 'saved' });
        if (cfg.ai === false || !env.AI) return json({ text: es ? 'Hmm, esa todavía no me la sé. Pregúntale al estudio en Mensajes y te responden allí, ¡y yo aprendo algo nuevo!' : "Hmm, I haven't learned that one yet. Ask the studio in Messages and they'll answer you there, and I'll learn something new too!", link: me.designer ? '/desk/messages.html' : '/calendar/messages.html', from: 'none' });
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS cres_use (day TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, who))').run();
        const day = isoDay(), who = String(me.email || '').toLowerCase();
        const used = await env.DB.prepare('SELECT COALESCE(SUM(n),0) t, COALESCE(SUM(CASE WHEN who=?2 THEN n END),0) mine FROM cres_use WHERE day=?1').bind(day, who).first();
        if (used.mine >= 60 || used.t >= 400) return err(429, es ? 'Cres habló tanto hoy que se quedó dormido en una hoja. Vuelve mañana y estará listo.' : 'Cres has chatted so much today that he fell asleep on a leaf. Come back tomorrow and he’ll be ready.');
        // which client this is about: a client's own; a designer's from the page they're on (and only if in their scope)
        let cid = me.clientId || null; if (me.designer && b.client && inScope(me, String(b.client))) cid = String(b.client);
        let about = '';
        if (cid) { const c = await getDoc(env, 'clients/' + cid).catch(() => null), br = await getDoc(env, 'brand/' + cid).catch(() => null);
          const keep = (o, d = 0) => { if (d > 4 || o == null) return undefined; if (typeof o === 'string') return /^(data:|https?:|\/)/.test(o) || o.length > 600 ? undefined : o; if (typeof o !== 'object') return o; const out = Array.isArray(o) ? [] : {}; for (const [k, v] of Object.entries(o)) { if (/logo|img|image|photo|url|file|font|color|hex|token|key|secret|email|phone|login|people|sent/i.test(k)) continue; const x = keep(v, d + 1); if (x !== undefined && !(typeof x === 'object' && !Object.keys(x).length)) out[k] = x; } return out; };
          const name = (c && c.data && c.data.client) || cid;
          about = `\nThis chat is about the client "${name}". What the studio knows about their brand (JSON, may be partial): ${JSON.stringify(keep(br && br.data) || {}).slice(0, 3500)}`; }
        const lang = es ? 'Spanish' : null;
        const sys = `You are Cres, the friendly caterpillar assistant of Crescent Butterfly, a small design and social media studio. You help ${me.designer ? 'the studio designers' : 'a client of the studio, inside their dashboard'}.
You help with: phrasing and rewriting text (captions, bios, replies, emails, product descriptions), marketing ideas and advice, and explaining where things are in the dashboard.
${CRES_VOICE}
Rules: be warm and brief (short paragraphs or a short list). Offer 2-3 options when rewriting. Never invent facts, prices, numbers or results; say when you don't know and suggest asking the studio in Messages. You cannot see files, posts or numbers unless they are pasted into the chat, and you cannot change anything in the app. Don't promise anything on the studio's behalf. ${lang ? 'Answer in Spanish unless the person writes in another language.' : 'Answer in the language the person writes in.'}
${me.designer ? 'Studio areas: Today, Clients, Messages, Brand kits, Asset library, Content calendar, Workshop (templates), Page Builder, Web builder, Documents, Team, Butterfly Circle, Typography, Mold Box, Mockups, Storage.' : 'Dashboard areas: Home, Calendar (posts to review and approve), Brand, Files, Documents, Messages (chats with the studio and their team), Products, Events, Link page, Settings' + (me.hub ? ', and the Business Hub: Files drive, Spreadsheets, Boards and automations.' : '.')}
The person is on the page: ${String(b.page || '').slice(0, 120)}.${about}`;
        try {
          // Gemma 4 thinks before it answers, and the thinking counts against max_tokens. At 700 the thinking could use
          // up the whole budget and leave an empty answer ("a leaf distracted him"), so give room; replies stay short via the prompt.
          const ask = (n) => env.AI.run('@cf/google/gemma-4-26b-a4b-it', { messages: [{ role: 'system', content: sys }, ...msgs], max_tokens: n, temperature: 0.75 });
          const said = (r) => cresClean((r && (r.response ?? (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || '');
          let r = await ask(2500);
          if (!said(r)) r = await ask(4000);
          // never any emoji in his answers (caterpillar or otherwise), whatever the model writes
          const text = said(r);
          if (!text) return err(502, es ? 'Cres perdió el hilo, se distrajo con una hoja. Inténtalo otra vez.' : 'Cres lost his train of thought (a leaf distracted him). Try again.');
          await env.DB.prepare('INSERT INTO cres_use (day, who, n) VALUES (?1, ?2, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1').bind(day, who).run();
          // keep short, stand-alone questions (not rewrites of pasted text) for the studio to turn into saved answers
          if (q.length <= 240 && msgs.length <= 2) { await cresLearnTable(env);
            await env.DB.prepare('INSERT INTO cres_learn (id, at, who, cid, q, a, lang) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(hex(crypto.getRandomValues(new Uint8Array(8))), Date.now(), me.designer ? 'studio' : 'client', cid || '', q, text.slice(0, 4000), es ? 'es' : 'en').run(); }
          return json({ text: cresHeart(q, text), from: 'ai' });
        } catch (e) { return err(502, /neuron|limit|quota|429/i.test(e.message) ? (es ? 'Cres usó todo su tiempo de pensar de hoy y se fue a dormir la siesta. Vuelve mañana.' : 'Cres used up today’s thinking time and curled up for a nap. Come back tomorrow.') : (es ? 'Cres se enredó un poquito y no pudo responder. Inténtalo otra vez en un momento.' : 'Cres got a little tangled up and couldn’t answer. Try again in a moment.')); } }
      // Studio → Cres: the AI's answers waiting to become saved answers (studio-wide designers only)
      if (path === '/api/cres/learn' && req.method === 'GET') {
        if (!me.designer || me.scope) return err(403, 'Only the studio can review Cres');
        await cresLearnTable(env); const { results } = await env.DB.prepare('SELECT id, at, who, cid, q, a, lang FROM cres_learn ORDER BY at DESC LIMIT 200').all();
        return json({ learned: results, base: CRES_BASE, ai: !!env.AI }); }
      const cl = path.match(/^\/api\/cres\/learn\/(\w+)$/);
      if (cl && req.method === 'DELETE') { if (!me.designer || me.scope) return err(403, 'Only the studio can review Cres');
        await cresLearnTable(env); await env.DB.prepare('DELETE FROM cres_learn WHERE id=?').bind(cl[1]).run(); return json({ ok: true }); }
      // Bring a brand's files back from the TerraMaster: every file the server keeps in "<Client>/Brand" (and "<Client>/Cinfo")
      // that the brand record no longer lists is added back to it. Studio only. Needs studio-store 1.5+.
      if (path === '/api/brand/restore-nas' && req.method === 'POST') {
        if (!me.designer || me.scope) return err(403, 'Only the studio can do this');
        const cid = url.searchParams.get('client') || ''; const cd = await getDoc(env, 'clients/' + cid); if (!cd) return err(404, 'No such client');
        const nm = String(cd.data.client || '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '').replace(/\s+/g, ' ').slice(0, 60);
        const bd = await getDoc(env, 'brand/' + cid), b = bd ? bd.data : { colors: [], fonts: [] }, have = new Set((b.files || []).map((f) => f.url)), add = [];
        for (const kind of ['Brand', 'Cinfo']) {
          let r; try { r = await nas(env, '/media-dir?dir=' + encodeURIComponent(nm + '/' + kind)); } catch (e) { return err(503, 'The TerraMaster isn’t reachable right now'); }
          if (r.status === 404) return err(501, 'The TerraMaster needs the studio-store update (1.5) first');
          if (!r.ok) return err(502, 'The TerraMaster said ' + r.status);
          for (const f of ((await r.json()).files || [])) { const u = '/calendar/m/' + f.key; if (have.has(u)) continue; have.add(u);
            const pdf = /\.pdf$/i.test(f.key), vid = /\.(mp4|mov|m4v|webm)$/i.test(f.key); // brand manuals and clips: from the Brand folder only, never the private client info
            if (!(kind === 'Brand' && (pdf || vid)) && !/^image\/|^font\/|\.(otf|ttf|woff2?|svg)$/i.test((f.type || '') + ' ' + f.key)) continue;
            add.push({ name: 'Brand file ' + f.key.slice(0, 6) + (pdf ? '.pdf' : ''), url: u, type: f.type || (pdf ? 'application/pdf' : vid ? 'video/mp4' : ''), cat: pdf ? 'Design files' : vid ? 'Videos' : 'Restored', at: f.at || new Date().toISOString() }); }
        }
        if (add.length) { b.files = (b.files || []).concat(add); await putDoc(env, 'brand/' + cid, b); }
        return json({ ok: true, added: add.length });
      }
      if (path === '/api/upload' && req.method === 'POST') {
        if (!me.designer && !me.clientId) return err(403, 'Not linked to a client');
        if (+req.headers.get('content-length') > MAX_UPLOAD) return err(413, 'That file is over 50 MB. Export a smaller version and try again.');
        const buf = await req.arrayBuffer(), real = cbCheckFile({ bytes: new Uint8Array(buf), name: url.searchParams.get('name') || '', type: req.headers.get('content-type') || '' }); // what the file really is, not what it's called (js/cb-filetype.mjs)
        if (!real.ok) return err(415, real.error);
        const type = real.type, ext = real.ext || ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'image/svg+xml': '.svg', 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/ogg': '.ogg', 'audio/webm': '.webm', 'application/pdf': '.pdf', 'image/heic': '.heic', 'application/zip': '.zip', 'text/plain': '.txt', 'text/csv': '.csv', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx', 'application/postscript': '.ai', 'font/woff2': '.woff2', 'font/woff': '.woff' })[type] || '';
        const key = hex(crypto.getRandomValues(new Uint8Array(16))) + ext;
        if (buf.byteLength > MAX_UPLOAD) return err(413, 'That file is over 50 MB. Export a smaller version and try again.');
        const hubF = url.searchParams.get('kind') === 'files'; // Business Hub files: always on the studio server under the client's folder, never Drive or brand assets
        if (hubF && !me.designer && !me.hub) return err(403, 'Files are part of the Business Hub add-on.');
        if (!me.designer && !hubF && buf.byteLength > 25 * 1024 * 1024) return err(413, 'That file is over 25 MB. Try a smaller photo or video.');
        const forC = me.designer ? url.searchParams.get('client') : (mine(me, url.searchParams.get('client')) ? url.searchParams.get('client') : me.clientId);
        let onServer = false;
        // "Keep files on the TerraMaster only" (a switch per client): everything for that client goes to the studio server
        const nasOnlyC = forC ? !!(((await getDoc(env, 'clients/' + forC)) || {}).data || {}).nasOnly : false;
        if (buf.byteLength >= BIG_FILE || hubF || nasOnlyC || real.original || url.searchParams.get('server')) { /* design originals (.ai, .eps, .indd, .psd) always go to the studio server, whatever their size */ let who = 'Studio'; if (forC) { const c = await getDoc(env, 'clients/' + forC); who = String((c && c.data.client) || forC).normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '').replace(/\s+/g, ' ').slice(0, 60) || 'Client'; }
          const sub = hubF ? ['Files', ...String(url.searchParams.get('folder') || '').normalize('NFC').split('/').map((x) => x.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 60)).filter(Boolean).slice(0, 8)].join('/') : DRIVE_SUB(url.searchParams.get('kind'));
          onServer = await putOnServer(env, key, type, buf, who + '/' + sub); }
        const used = onServer ? 0 : await dbSize(env);
        if (!onServer && used + buf.byteLength * 1.05 > UPLOAD_STOP) return err(507, me.designer ? `Storage is nearly full (${Math.round(used / 1e6)} of ${DB_LIMIT / 1e6} MB). Uploads are paused at ${UPLOAD_STOP / 1e6} MB so posts and messages can still save. Free up space by deleting media from posts that are already published.` : 'Storage is full right now. Your designer has been told; please send the file in Messages later or share a link.');
        if (!onServer) await putMedia(env, key, type, buf);
        if (!onServer && (nasOnlyC || real.original)) await env.DB.prepare('INSERT OR REPLACE INTO nas_move (key, at) VALUES (?, ?)').bind(key, now()).run(); // server offline: moved over (and removed here) at the next sync
        // Client uploads and template-made graphics are also backed up to the studio's Google Drive.
        const forClient = me.designer ? url.searchParams.get('client') : (mine(me, url.searchParams.get('client')) ? url.searchParams.get('client') : me.clientId);
        // Photos and videos added in the Page Builder, and anything the client uploads themselves, also go into that client's brand assets.
        const kindQ = url.searchParams.get('kind') || '';
        if (forClient && !hubF && /^(image|video)\//.test(type) && kindQ !== 'font' && (kindQ === 'site' || !me.designer)) {
          try { const bd = await getDoc(env, 'brand/' + forClient), b = bd ? bd.data : { colors: [], fonts: [] }, u = '/calendar/m/' + key;
            if (!(b.files || []).some((f) => f.url === u)) { b.files = (b.files || []).concat({ name: decodeURIComponent(url.searchParams.get('name') || '').replace(/\.[a-z0-9]+$/i, '').slice(0, 80) || (kindQ === 'site' ? 'Website photo' : 'From client'), url: u, type, cat: kindQ === 'site' ? 'Website' : 'From client', from: kindQ === 'site' ? 'builder' : 'client', at: new Date().toISOString() }); await putDoc(env, 'brand/' + forClient, b); }
          } catch (e) { console.log('brand asset add failed', e.message); } }
        if (forClient && ctx && !hubF && !url.searchParams.get('nodrive')) ctx.waitUntil(driveBackup(env, forClient, DRIVE_SUB(url.searchParams.get('kind')), decodeURIComponent(url.searchParams.get('name') || key), type, buf, key).catch(e => console.log('drive backup failed', e.message)));
        // …and into that brand's Workshop (the studio's own, when it's for no client)
        if (ctx && !hubF) ctx.waitUntil(wsPushUpload(env, forClient || '', decodeURIComponent(url.searchParams.get('name') || key), type, buf).catch((e) => console.log('workshop push failed', e.message)));
        return json({ id: key, url: '/calendar/m/' + key, contentType: type, onServer });
      }
      { const pm = path.match(/^\/api\/posts\/([\w-]+)\/posted$/); if (pm && req.method === 'POST') { // a Story with a sticker, posted by hand in Instagram
        const cur = await getDoc(env, 'posts/' + pm[1]); if (!cur || !canUseClient(me, cur.client_id || cur.data.clientId)) return err(403, 'Not your post');
        const p = cur.data, k = url.searchParams.get('platform') || 'instagram'; if (!(p.platforms || ['instagram']).includes(k)) return err(400, 'This post is not planned for ' + k);
        p.published = { ...(p.published || {}), [k]: { at: new Date().toISOString(), mode: 'manual', by: me.email } };
        if ((p.platforms || [k]).every((x) => p.published[x])) p.status = 'Published'; p.manual = { ...(p.manual || {}), postedAt: new Date().toISOString() };
        await putDoc(env, 'posts/' + pm[1], p); return json({ ok: true }); } }
      if (path === '/api/connect/meta/start') { if (!me.designer && Array.isArray(me.areas)) return err(403, 'Only the main person on your team can connect accounts'); return metaStart(env, me, url); }
      if (path === '/api/connect/meta/callback' || path === '/api/connect/ig/callback') return metaCallback(env, me, url);
      const cm = path.match(/^\/api\/connections\/([\w-]+)(?:\/(meta))?$/);
      if (cm) {
        const cid = cm[1]; if (!canUseClient(me, cid)) return err(403, 'Not your client');
        if (req.method !== 'GET' && !me.designer && Array.isArray(me.areas)) return err(403, 'Only the main person on your team can change connected accounts');
        if (req.method === 'GET' && !cm[2]) { const r = await env.DB.prepare("SELECT info FROM connections WHERE client_id=? AND platform='meta'").bind(cid).first(); return json({ available: !!(env.META_APP_ID && env.META_APP_SECRET && env.META_CONFIG_ID), igAvailable: !!((env.INSTAGRAM_APP_ID && env.INSTAGRAM_APP_SECRET) || (env.META_IG_CONFIG_ID && env.META_APP_ID && env.META_APP_SECRET)), meta: metaSummary(r && JSON.parse(r.info)) }); }
        if (req.method === 'DELETE' && cm[2]) { await env.DB.prepare('DELETE FROM connections WHERE client_id=? AND platform=?').bind(cid, cm[2]).run(); return json({ ok: true }); }
        if (req.method === 'PUT' && cm[2]) { // choose which Page / Instagram account to post to
          const { pageId } = await req.json(); const c = await getConn(env, cid, 'meta');
          if (!c || !(c.info.pages || []).some(p => p.id === pageId)) return err(400, 'Unknown Page');
          c.info.pageId = pageId; await putConn(env, cid, 'meta', c.info, c.secret); return json({ meta: metaSummary(c.info) });
        }
      }
      const sau = path.match(/^\/api\/igaudio\/([\w-]+)$/); // search Instagram's music and sounds for a Reel (Audio API, Facebook Login only)
      if (sau) { if (!canUseClient(me, sau[1])) return err(403, 'Not your client'); const t = await metaTarget(env, sau[1]); if (!t || !t.igId) return err(404, 'Instagram isn’t connected for this client');
        if ((t.base || GRAPH) !== GRAPH) return err(409, 'Music needs Instagram connected through Facebook. Reconnect it from Accounts with “Facebook” to pick music here.');
        const type = url.searchParams.get('type') === 'original_sound' ? 'original_sound' : 'music', q = String(url.searchParams.get('q') || '').slice(0, 100);
        try { const d = await graph('/ig_audio', { audio_type: type, user_id: t.igId, ...(q ? { search_query: q } : {}), access_token: t.token }, 'GET', GRAPH);
          return json({ audio: (d.audio || d.data || []).slice(0, 30).map((a) => ({ id: String(a.audio_id || a.id || ''), title: a.title || '', artist: a.display_artist || a.ig_username || '', ms: a.duration_in_ms || 0, type: a.audio_type || type, cover: a.cover_artwork_thumbnail_uri || a.cover_artwork_thumbnail_url || a.profile_picture_url || '', preview: a.download_url || '', link: a.on_platform_audio_preview_link || '' })).filter((a) => a.id) }); }
        catch (e) { return err(502, String(e.message || e)); } }
      // hashtag research (Instagram Public Content Access): top or recent posts for a hashtag. Instagram allows 30 different hashtags per account every 7 days.
      const sht = path.match(/^\/api\/stats\/([\w-]+)\/hashtag$/);
      if (sht && req.method === 'GET') { if (!me.designer) return err(403, 'Studio only'); const cid = sht[1]; const t = await metaTarget(env, cid); if (!t || !t.igId) return err(404, 'Instagram isn’t connected for this client');
        if ((t.base || GRAPH) !== GRAPH) return err(400, 'Hashtag search needs the Instagram connection made through Facebook / Unified login. Reconnect Instagram with that option.');
        const q = String(url.searchParams.get('q') || '').replace(/^#/, '').toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 100), kind = url.searchParams.get('type') === 'recent' ? 'recent_media' : 'top_media';
        const U = (await getDoc(env, 'htag/' + cid)) || { data: {} }, D = U.data, wk = Date.now() - 7 * 864e5; D.used = (D.used || []).filter((x) => Date.parse(x.at) > wk);
        if (!q) return json({ used: D.used, left: Math.max(0, 30 - new Set(D.used.map((x) => x.tag)).size), saved: D.saved || [] });
        const seen = D.used.find((x) => x.tag === q), left = 30 - new Set(D.used.map((x) => x.tag)).size;
        if (!seen && left <= 0) return err(429, 'This account has used its 30 hashtags for this week. Try one you already searched.');
        try {
          let hid = seen && seen.id; if (!hid) { const r = await graph('/ig_hashtag_search', { user_id: t.igId, q, access_token: t.token }); hid = r.data && r.data[0] && r.data[0].id; if (!hid) return err(404, 'Instagram has no hashtag #' + q); D.used.push({ tag: q, id: hid, at: new Date().toISOString() }); }
          const r = await graph('/' + hid + '/' + kind, { user_id: t.igId, fields: 'id,caption,media_type,media_product_type,comments_count,like_count,permalink,timestamp,media_url,children{media_url,media_type}', limit: 30, access_token: t.token });
          await putDoc(env, 'htag/' + cid, D);
          return json({ tag: q, id: hid, kind, media: r.data || [], used: D.used, left: Math.max(0, 30 - new Set(D.used.map((x) => x.tag)).size) });
        } catch (e) { const m = String(e.message || e); return err(502, /permission|#10|#200|Public Content/i.test(m) ? 'Instagram didn’t allow hashtag search. Reconnect Instagram (Facebook / Unified login) so it can ask for it; for client accounts it needs App Review approval.' : m); } }
      if (sht && req.method === 'PUT') { if (!me.designer) return err(403, 'Studio only'); const b = await req.json().catch(() => ({})); const U = (await getDoc(env, 'htag/' + sht[1])) || { data: {} }; U.data.saved = (Array.isArray(b.saved) ? b.saved : []).map((x) => String(x).replace(/^#/, '').toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 100)).filter(Boolean).slice(0, 60); await putDoc(env, 'htag/' + sht[1], U.data); return json({ ok: true, saved: U.data.saved }); }
      const smd = path.match(/^\/api\/stats\/([\w-]+)\/media\/(\d+)(\/reply)?$/);
      if (smd) { if (!canUseClient(me, smd[1])) return err(403, 'Not your client'); const t = await metaTarget(env, smd[1]); if (!t || !t.igId) return err(404, 'Instagram isn’t connected for this client');
        const B = t.base || GRAPH, mid = smd[2];
        if (smd[3] && req.method === 'POST') { if (!me.designer) return err(403, 'Only the studio can reply'); const b = await req.json().catch(() => ({})); const text = String(b.text || '').trim().slice(0, 2200), cid = String(b.commentId || '').replace(/\D/g, '');
          if (!text) return err(400, 'Write a reply first');
          try { const r = await graph('/' + (cid || mid) + (cid ? '/replies' : '/comments'), { message: text, access_token: t.token }, 'POST', B); return json({ ok: true, id: r.id }); } catch (e) { return err(502, String(e.message || e)); } }
        if (req.method !== 'GET') return err(405, 'GET only');
        let media = null; try { media = await graph('/' + mid, { fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url,children{media_url,thumbnail_url,media_type}', access_token: t.token }, 'GET', B); } catch (e) { return err(502, String(e.message || e)); }
        const story = media.media_product_type === 'STORY', video = media.media_type === 'VIDEO' || media.media_product_type === 'REELS';
        const want = story ? ['reach', 'views', 'replies', 'shares', 'total_interactions', 'navigation', 'profile_visits', 'follows'] : ['reach', 'views', 'saved', 'shares', 'likes', 'comments', 'total_interactions', 'profile_visits', 'follows', ...(video ? ['ig_reels_avg_watch_time', 'ig_reels_video_view_total_time'] : [])];
        const insights = {}; let insErr = '';
        const one = async (ms) => { const r = await graph('/' + mid + '/insights', { metric: ms.join(','), access_token: t.token }, 'GET', B); for (const x of r.data || []) insights[x.name] = (x.values && x.values[0] && x.values[0].value) ?? (x.total_value && x.total_value.value) ?? 0; };
        try { await one(want); } catch (e) { insErr = String(e.message || e); for (const m of want) { try { await one([m]); } catch (e2) {} } if (Object.keys(insights).length) insErr = ''; }
        let comments = [], comErr = '';
        if (!story) try { const r = await graph('/' + mid + '/comments', { fields: 'id,text,username,timestamp,like_count,replies{id,text,username,timestamp,like_count}', limit: 50, access_token: t.token }, 'GET', B); comments = (r.data || []).map((c) => ({ ...c, replies: (c.replies && c.replies.data) || [] })); }
        catch (e) { comErr = /permission|scope|#10|#200/i.test(String(e.message)) ? 'Reconnect Instagram in Settings and allow comments to read and reply to them here.' : String(e.message || e); }
        return json({ media, insights, insErr, comments, comErr, story });
      }
      const sm = path.match(/^\/api\/stats\/([\w-]+)$/);
      if (sm && req.method === 'GET') { if (!canUseClient(me, sm[1])) return err(403, 'Not your client'); try { return json({ stats: await metaStats(env, sm[1]) }); } catch (e) { return json({ error: String(e.message || e) }, 502); } }
      if (path === '/api/publish' && req.method === 'POST') { // "Post now" straight to Instagram / Facebook
        const { id, platforms } = await req.json(); const d = await getDoc(env, 'posts/' + id); if (!d) return err(404, 'Post not found');
        if (!me.designer) { // a client may post their own template posts, if the designer allows it
          const c = await getDoc(env, 'clients/' + me.clientId);
          if (d.client_id !== me.clientId || d.data.by !== 'client' || (c && c.data.selfPost === false)) return err(403, 'Your designer posts this one');
        }
        const p = d.data, out = {}; p.published = p.published || {};
        for (const k of platforms || []) {
          try { const r = await postDirect(env, url.origin, p.clientId, k, p); if (!r) { out[k] = { error: 'Not connected — use Buffer or connect it in Accounts' }; continue; } p.published[k] = { at: new Date().toISOString(), mode: 'direct', id: r }; out[k] = { ok: true, id: r }; }
          catch (e) { out[k] = { error: String(e.message || e) }; }
        }
        if (Object.values(out).some(x => x.ok)) { if ((p.platforms || []).every(k => p.published[k])) p.status = 'Published'; await putDoc(env, 'posts/' + id, p); }
        return json({ results: out });
      }
      if (path === '/api/buffer' && req.method === 'POST') {
        if (!me.designer) return err(403, 'Only the designer can use Buffer');
        const { tool, args } = await req.json();
        try { return json({ payload: await bufferTool(env, url.origin, tool, args || {}) }); }
        catch (e) { return json({ error: String(e.message || e) }, 502); }
      }
      return err(404, 'Not found');
    } catch (e) { return err(500, String(e.message || e)); }
  },
  // Every 5 minutes. On the Free plan each run gets a small CPU budget, so only the time-critical jobs run every time;
  // the rest take turns (each still runs every 15 minutes) so one run never does all 8 at once.
  async scheduled(e, env, ctx) { env.__ctx = ctx; const log = n => x => console.log(n + ' failed', x && x.message);
    ctx.waitUntil(autopost(env).catch(log('autopost')).then(() => stickerReminders(env)).catch(log('post-by-hand reminders'))); ctx.waitUntil(commentDms(env).catch(log('comment DMs')));
    const turn = Math.floor((e && e.scheduledTime || Date.now()) / 300000) % 3;
    if (turn === 0) { ctx.waitUntil(autoReschedule(env).catch(log('reschedule'))); ctx.waitUntil(nasSync(env).catch(log('NAS sync')).then(() => nasWatch(env)).catch(log('NAS watch'))); }
    else if (turn === 1) { ctx.waitUntil(automations(env).catch(log('automations'))); ctx.waitUntil(boardRules(env).catch(log('board rules'))); ctx.waitUntil(lateInvoices(env).catch(log('late invoices'))); ctx.waitUntil(taskFollowups(env).catch(log('task follow-ups'))); ctx.waitUntil(igRefresh(env).catch(log('ig refresh'))); }
    else { ctx.waitUntil(init(env).then(() => nasCheck(env, { nas, alert: (s, l) => teamAlert(env, s, l) })).catch(log('backup check'))); ctx.waitUntil(trialReminders(env).catch(log('trial reminders'))); ctx.waitUntil(igSnapshots(env).catch(log('ig snapshots'))); ctx.waitUntil(mediaCleanup(env).catch(log('cleanup')).then(() => init(env)).then(() => eraseContinue(env, STORE_H)).catch(log('erased files'))); ctx.waitUntil(init(env).then(() => academyTick(env, ACADEMY_H)).catch(log('reel numbers'))); } }
};
export default APP;
