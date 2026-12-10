// Butterfly Circle — the members area (/circle/), its admin side (/desk/api/circle/…) and the public journal feed (/circle/pub/…).
//
// Members sign in with an emailed link (or the 6-digit code in the same email) — no password, and
// completely separate from the Studio's Cloudflare Access. A member session is a cookie scoped to
// /circle only, and nothing in this file ever reads the Studio's `docs` table except:
//   • the admin side (designers only, checked by desk() in index.js before it calls circleAdmin), and
//   • the founding-list sign-ups (col='beta', program='circle') when Natalie approves one.
// So a member can never reach client data or a Studio page: those paths only accept Access sign-ins.

const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const err = (s, m) => json({ error: m }, s);
const now = () => Date.now();
const lc = (s) => String(s || '').trim().toLowerCase();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n).trim();
const isEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const month = (t = now()) => new Date(t).toISOString().slice(0, 7);
const weekKey = (t = now()) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }; // Monday

export const LINK_MINUTES = 15, MAX_LINKS_PER_HOUR = 5, SESSION_DAYS = 30, COOKIE = 'cb_circle';
const TAGS = ['tool', 'lesson', 'behind the scenes', 'template', 'note'];

/* ---------- tables (all prefixed circle_, nothing shared with the Studio) ---------- */
let ready = false;
export async function circleInit(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_members (uid TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, studio TEXT, link TEXT, bio TEXT, founding INTEGER NOT NULL DEFAULT 0, poster INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', beta_id TEXT, joined INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_links (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, code TEXT NOT NULL, exp INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_reqs (k TEXT NOT NULL, at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS circle_reqs_k ON circle_reqs (k, at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_sessions (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL)`),
    // kind: drop (journal post; members_only decides public or locked) · board (member feed) · critique (the pinned weekly thread) · intro
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_posts (id TEXT PRIMARY KEY, kind TEXT NOT NULL, author TEXT NOT NULL, title TEXT, body TEXT, tag TEXT, image TEXT, work_id TEXT, members_only INTEGER NOT NULL DEFAULT 1, pinned INTEGER NOT NULL DEFAULT 0, month TEXT, wk TEXT, at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS circle_posts_kind ON circle_posts (kind, at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS circle_comments_post ON circle_comments (post_id, at)`),
    // a member's own pieces of work; nda=1 means it can never be shared to the feed
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_work (id TEXT PRIMARY KEY, uid TEXT NOT NULL, title TEXT, note TEXT, image TEXT, nda INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_jobs (id TEXT PRIMARY KEY, poster TEXT NOT NULL, title TEXT NOT NULL, body TEXT, budget TEXT, visible TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open', picked TEXT, at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_hands (job_id TEXT NOT NULL, uid TEXT NOT NULL, note TEXT, at INTEGER NOT NULL, PRIMARY KEY (job_id, uid))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_dms (id TEXT PRIMARY KEY, pair TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS circle_dms_pair ON circle_dms (pair, at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_help (id TEXT PRIMARY KEY, email TEXT, body TEXT, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_media (id TEXT PRIMARY KEY, uid TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL, at INTEGER NOT NULL)`),
    // one row per member per drop file: how many members downloaded each studio-made mockup
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS circle_dl (post_id TEXT NOT NULL, uid TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL, PRIMARY KEY (post_id, uid))`)
  ]);
  try { await env.DB.prepare('ALTER TABLE circle_posts ADD COLUMN mockup_id TEXT').run(); } catch (e) {} // a drop can carry a studio-made mockup PSD (already there after the first run)
  ready = true;
}
const STUDIO = '_studio';
export const DROP_LICENSE = 'For use in your own and your clients\u2019 projects while you\u2019re a Circle member. Don\u2019t resell, share or redistribute the file.'; // author id for posts Natalie makes from the Studio side

/* ---------- email: the studio's Gmail (the same sender as the sign-in codes; index.js hands it over with useMailer).
   Without GMAIL_APP_PASSWORD nothing is sent and callers say so. ---------- */
let gmail = null;
export const useMailer = (fn) => { gmail = fn; };
export const mailReady = (env) => !!(gmail && String(env.GMAIL_APP_PASSWORD || '').trim());
/* the same email for the Studio (inbox mentions): lines are already-escaped HTML */
export const studioMail = (env, to, subject, lines, button) => mail(env, to, subject, lines, button, 'Crescent Butterfly Studio');
async function mail(env, to, subject, lines, button, sign) {
  if (!mailReady(env)) return false;
  const html = `<div style="font:16px/1.5 Helvetica,Arial,sans-serif;color:#14110f;max-width:520px">${lines.map((l) => `<p>${l}</p>`).join('')}${button ? `<p style="margin:26px 0"><a href="${esc(button[1])}" style="background:#14100f;color:#fff;padding:12px 20px;text-decoration:none;font-weight:700">${esc(button[0])}</a></p>` : ''}<p style="margin-top:24px">${sign ? esc(sign) : 'Natalie<br>Crescent Butterfly · Butterfly Circle'}</p></div>`;
  const text = lines.map((l) => String(l).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")).join('\n\n') + (button ? `\n\n${button[0]}: ${button[1]}` : '') + '\n\n' + (sign || 'Natalie, Crescent Butterfly · Butterfly Circle');
  try { await gmail(env, to, subject, text, html); return true; } catch (e) { console.log('mail failed', e.message); return false; }
}

/* ---------- sessions ---------- */
const cookieOf = (req) => { const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})')); return m ? m[1] : null; };
async function member(req, env) {
  const tok = cookieOf(req); if (!tok) return null;
  const s = await env.DB.prepare('SELECT uid, exp FROM circle_sessions WHERE hash=?').bind(await sha(tok)).first();
  if (!s || s.exp < now()) return null;
  const m = await env.DB.prepare("SELECT * FROM circle_members WHERE uid=? AND status='active'").bind(s.uid).first();
  return m || null;
}
const setCookie = (v, age) => `${COOKIE}=${v}; Path=/circle; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
async function startSession(env, uid) {
  const tok = rand(32);
  await env.DB.prepare('INSERT INTO circle_sessions (hash, uid, exp) VALUES (?,?,?)').bind(await sha(tok), uid, now() + SESSION_DAYS * 864e5).run();
  return setCookie(tok, SESSION_DAYS * 86400);
}
// JSON-only + same-origin writes: a page on another site can't post here with the member's cookie.
function sameOrigin(req, url) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const o = req.headers.get('origin'); if (o && o !== url.origin) return false;
  return (req.headers.get('content-type') || '').includes('application/json');
}
async function body(req) { try { const t = await req.text(); if (t.length > 20000) return null; return t ? JSON.parse(t) : {}; } catch (e) { return null; } }
async function hit(env, k, windowMs, max) { // counts requests for k in the window; true = over the limit
  const t = now();
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM circle_reqs WHERE k=? AND at>?').bind(k, t - windowMs).first();
  if ((c && c.n) >= max) return true;
  await env.DB.batch([env.DB.prepare('INSERT INTO circle_reqs (k, at) VALUES (?,?)').bind(k, t), env.DB.prepare('DELETE FROM circle_reqs WHERE at<?').bind(t - 864e5)]);
  return false;
}

/* ---------- shared lookups ---------- */
async function people(env) { const { results } = await env.DB.prepare("SELECT uid, name, studio, link, bio, founding, poster, joined FROM circle_members WHERE status='active' ORDER BY joined").all(); return results; }
const studioPerson = { uid: STUDIO, name: 'Natalie', studio: 'Crescent Butterfly', founding: 0, host: true };
async function namesFor(env) { const m = new Map((await people(env)).map((p) => [p.uid, { uid: p.uid, name: p.name, studio: p.studio, founding: !!p.founding }])); m.set(STUDIO, studioPerson); return m; }
async function comments(env, ids) {
  if (!ids.length) return {};
  const { results } = await env.DB.prepare(`SELECT * FROM circle_comments WHERE post_id IN (${ids.map(() => '?').join(',')}) ORDER BY at`).bind(...ids).all();
  const out = {}; for (const c of results) (out[c.post_id] = out[c.post_id] || []).push(c); return out;
}
async function ensureCritique(env) { // one pinned critique thread per week, made on first visit
  const wk = weekKey(), have = await env.DB.prepare("SELECT id FROM circle_posts WHERE kind='critique' AND wk=?").bind(wk).first();
  if (have) return;
  await env.DB.batch([
    env.DB.prepare("UPDATE circle_posts SET pinned=0 WHERE kind='critique'"),
    env.DB.prepare('INSERT OR IGNORE INTO circle_posts (id, kind, author, title, body, pinned, wk, members_only, at) VALUES (?,?,?,?,?,1,?,1,?)')
      .bind('crit-' + wk, 'critique', STUDIO, 'Weekly critique · week of ' + wk, 'Share one piece you’re working on and what kind of feedback you want. Give honest, kind notes on at least one other piece.', wk, now())
  ]);
}
async function savePic(env, uid, b) { // { image: "data:image/…;base64,…" } → circle_media id (max ~1.4 MB, jpeg/png/webp/gif)
  const m = String(b.image || '').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/); if (!m) return null;
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)); if (bytes.length > 1.4e6) throw new Error('Pictures can be up to 1.4 MB');
  const id = rand(12); await env.DB.prepare('INSERT INTO circle_media (id, uid, type, data, at) VALUES (?,?,?,?,?)').bind(id, uid, m[1], bytes, now()).run(); return id;
}
async function servePic(env, id) {
  const r = await env.DB.prepare('SELECT type, data FROM circle_media WHERE id=?').bind(id).first(); if (!r) return new Response('Not found', { status: 404 });
  return new Response(r.data, { headers: { 'content-type': r.type, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
}
// locked teaser for members-only posts: at most 160 characters and never more than ~40% of the post
const preview = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim(), n = Math.min(160, Math.floor(t.length * 0.4)); return n < 20 ? '' : t.slice(0, n).replace(/\s\S*$/, '') + '…'; };
const pair = (a, b) => [a, b].sort().join('|');
const visibleTo = (job, uid) => job.poster === uid || JSON.parse(job.visible || '[]').includes(uid);

/* ---------- /circle/… (members, sign-in, public journal feed) ---------- */
export async function circleRoute(req, env, url, H) {
  await circleInit(env);
  const p = url.pathname;
  // Public journal feed for journal.html: public drops in full, members-only ones as a locked preview.
  if (p === '/circle/pub/posts') {
    const { results } = await env.DB.prepare("SELECT id, title, body, tag, image, members_only, month, at FROM circle_posts WHERE kind='drop' ORDER BY at DESC LIMIT 60").all();
    const out = results.map((r) => r.members_only ? { id: r.id, title: r.title, tag: r.tag, month: r.month, at: r.at, locked: true, preview: preview(r.body), image: null } : { id: r.id, title: r.title, tag: r.tag, month: r.month, at: r.at, body: r.body, image: r.image ? '/circle/pub/m/' + r.image : null });
    return json(out, 200, { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' });
  }
  { const pm = p.match(/^\/circle\/pub\/m\/([a-f0-9]{24})$/); if (pm) { // only pictures of public drops
    const ok = await env.DB.prepare("SELECT 1 FROM circle_posts WHERE kind='drop' AND members_only=0 AND image=?").bind(pm[1]).first();
    return ok ? servePic(env, pm[1]) : new Response('Not found', { status: 404 }); } }

  if (p === '/circle') return Response.redirect(url.origin + '/circle/', 301);
  if (p.startsWith('/circle/api/')) {
    if (!sameOrigin(req, url)) return err(403, 'Not allowed');
    try { return await api(req, env, url, p.slice('/circle/api'.length), H); } catch (e) { console.log('circle api', e.stack || e.message); return err(500, e.message || 'Something went wrong'); }
  }
  const me = await member(req, env);
  { const pm = p.match(/^\/circle\/m\/([a-f0-9]{24})$/); if (pm) return me ? servePic(env, pm[1]) : new Response('Sign in', { status: 401 }); }
  // pages: the sign-in page is open; everything else needs a member session
  if (/^\/circle\/signin(\.html)?$/.test(p)) return env.ASSETS.fetch(new Request(url.origin + '/circle/signin', req)); // extensionless: assets would redirect .html
  if (p === '/circle/circle.css') return env.ASSETS.fetch(req);
  if (!me) return Response.redirect(url.origin + '/circle/signin.html', 302);
  const r = await env.ASSETS.fetch(req); const h = new Headers(r.headers); h.set('cache-control', 'no-cache'); h.set('x-robots-tag', 'noindex');
  return new Response(r.body, { status: r.status, headers: h });
}

async function api(req, env, url, path, H) {
  const M = req.method;
  /* --- sign-in (no session needed) --- */
  if (path === '/auth/start' && M === 'POST') {
    const b = await body(req); const email = lc(b && b.email);
    if (!isEmail(email)) return err(400, 'Please type a valid email');
    // The same answer whether or not the email is a member, so this can't be used to find out who's in.
    const same = json({ ok: true, mail: mailReady(env) });
    if (!mailReady(env)) return same;
    if (await hit(env, 'link:' + email, 36e5, MAX_LINKS_PER_HOUR)) return err(429, 'That’s a lot of sign-in emails. Please wait an hour, or use “Can’t get in?” below.');
    const m = await env.DB.prepare("SELECT uid, name FROM circle_members WHERE email=? AND status='active'").bind(email).first();
    if (!m) return same;
    const tok = rand(32), code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    const th = await sha(tok); // only hashes are stored: the link token's, and the code's salted with it
    await env.DB.prepare('INSERT INTO circle_links (hash, uid, code, exp) VALUES (?,?,?,?)').bind(th, m.uid, await sha(code + '|' + th), now() + LINK_MINUTES * 6e4).run();
    await env.DB.prepare('DELETE FROM circle_links WHERE exp<?').bind(now() - 864e5).run();
    const link = url.origin + '/circle/signin.html#t=' + tok;
    await mail(env, email, 'Your Butterfly Circle sign-in', [`Hi ${esc((m.name || '').split(/\s+/)[0] || 'there')},`, `Tap the button to sign in to Butterfly Circle. It works once and only for the next ${LINK_MINUTES} minutes.`, `On another device? Type this code there instead: <b style="font-size:22px;letter-spacing:.15em">${code}</b>`, 'Didn’t ask for this? You can ignore this email.'], ['Sign in to the Circle', link]);
    return same;
  }
  if (path === '/auth/verify' && M === 'POST') {
    const b = await body(req) || {}; let row;
    if (b.t && /^[a-f0-9]{64}$/.test(b.t)) {
      row = await env.DB.prepare('SELECT * FROM circle_links WHERE hash=?').bind(await sha(b.t)).first();
      if (!row || row.used || row.exp < now()) return err(400, 'This link has expired or was already used. Ask for a new one below.');
    } else {
      const email = lc(b.email), code = String(b.code || '').replace(/\D/g, '');
      if (!isEmail(email) || code.length !== 6) return err(400, 'Type your email and the 6-digit code from the email');
      if (await hit(env, 'code:' + email, 36e5, 15)) return err(429, 'Too many tries. Ask for a new email in an hour.');
      const m = await env.DB.prepare("SELECT uid FROM circle_members WHERE email=? AND status='active'").bind(email).first();
      const { results } = m ? await env.DB.prepare('SELECT * FROM circle_links WHERE uid=? AND used=0 AND exp>? ORDER BY exp DESC LIMIT 1').bind(m.uid, now()).all() : { results: [] };
      row = results[0];
      // only the newest unused link's code counts, with at most 5 wrong tries per link
      if (!row || row.tries >= 5 || !(await codeMatches(env, row, code))) { if (row) await env.DB.prepare('UPDATE circle_links SET tries=tries+1 WHERE hash=?').bind(row.hash).run(); return err(400, 'That code didn’t work. Check the newest email, or ask for a new one.'); }
    }
    const done = await env.DB.prepare('UPDATE circle_links SET used=1 WHERE hash=? AND used=0').bind(row.hash).run();
    if (!done.meta || !done.meta.changes) return err(400, 'This link was already used. Ask for a new one below.');
    return json({ ok: true }, 200, { 'set-cookie': await startSession(env, row.uid) });
  }
  if (path === '/help' && M === 'POST') { // "Can't get in?" — goes to Natalie, no sign-in needed
    const b = await body(req) || {}; const email = lc(b.email).slice(0, 160), msg = txt(b.message, 2000);
    if (!msg) return err(400, 'Please write a short message');
    const ip = await sha((req.headers.get('cf-connecting-ip') || '') + '|help');
    if (await hit(env, 'help:' + ip.slice(0, 24), 36e5, 4)) return err(429, 'Message already sent. Natalie will reply by email.');
    await env.DB.prepare('INSERT INTO circle_help (id, email, body, at) VALUES (?,?,?,?)').bind(rand(8), email, msg, now()).run();
    if (H && H.notifyOwners) H.notifyOwners(env);
    const to = String(env.DESIGNERS || '').split(',')[0]; if (to) await mail(env, to.trim(), 'Butterfly Circle: someone can’t get in', [`From: ${esc(email || '(no email given)')}`, esc(msg).replace(/\n/g, '<br>')]).catch(() => {});
    return json({ ok: true });
  }

  /* --- everything below: signed-in members only --- */
  const me = await member(req, env);
  if (!me) return err(401, 'Please sign in again');
  const uid = me.uid;
  if (path === '/auth/out' && M === 'POST') { const tok = cookieOf(req); if (tok) await env.DB.prepare('DELETE FROM circle_sessions WHERE hash=?').bind(await sha(tok)).run(); return json({ ok: true }, 200, { 'set-cookie': setCookie('', 0) }); }
  if (path === '/me' && M === 'GET') return json({ uid, email: me.email, name: me.name, studio: me.studio, link: me.link, bio: me.bio, founding: !!me.founding, poster: !!me.poster, mail: mailReady(env) });
  if (path === '/me' && M === 'PUT') { const b = await body(req) || {};
    await env.DB.prepare('UPDATE circle_members SET name=?, studio=?, link=?, bio=? WHERE uid=?').bind(txt(b.name, 120) || me.name, txt(b.studio, 140), txt(b.link, 200), txt(b.bio, 600), uid).run(); return json({ ok: true }); }
  if (path === '/people' && M === 'GET') return json((await people(env)).map((x) => ({ uid: x.uid, name: x.name, studio: x.studio, link: x.link, bio: x.bio, founding: !!x.founding, joined: x.joined })).concat([studioPerson]));

  /* board + drops */
  if (path === '/feed' && M === 'GET') { // kind=board (board, intros, critique) or kind=drops
    const drops = url.searchParams.get('kind') === 'drops';
    if (!drops) await ensureCritique(env);
    const { results } = drops ? await env.DB.prepare("SELECT * FROM circle_posts WHERE kind='drop' ORDER BY at DESC LIMIT 200").all()
      : await env.DB.prepare("SELECT * FROM circle_posts WHERE kind IN ('board','critique','intro') ORDER BY pinned DESC, at DESC LIMIT 100").all();
    const names = await namesFor(env), cm = await comments(env, results.map((r) => r.id));
    return json(results.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, tag: r.tag, month: r.month, pinned: !!r.pinned, membersOnly: !!r.members_only, at: r.at, mine: r.author === uid,
      file: r.mockup_id ? { url: '/circle/api/drops/' + r.id + '/file', license: DROP_LICENSE } : null,
      image: r.image ? '/circle/m/' + r.image : null, author: names.get(r.author) || { name: 'Former member' },
      comments: (cm[r.id] || []).map((c) => ({ id: c.id, body: c.body, at: c.at, mine: c.author === uid, author: names.get(c.author) || { name: 'Former member' } })) })));
  }
  { const df = path.match(/^\/drops\/([\w-]+)\/file$/); if (df && M === 'GET') { // a studio-made mockup on a drop: members only, streamed from the studio server
    const d = await env.DB.prepare("SELECT id, mockup_id FROM circle_posts WHERE id=? AND kind='drop'").bind(df[1]).first(); if (!d || !d.mockup_id) return err(404, 'This drop has no file');
    const m = await H.getDoc(env, 'mockups/' + d.mockup_id); if (!m || !m.data.own) return err(404, 'This file is no longer offered');
    let r; try { r = await H.nas(env, `/mockups/${d.mockup_id}/file`); } catch (e) { r = null; }
    if (!r || !r.ok) return err(r && r.status === 404 ? 404 : 503, r && r.status === 404 ? 'The file isn\u2019t on the studio server any more' : 'The studio server is offline right now. Please try again later.');
    await env.DB.prepare('INSERT INTO circle_dl (post_id, uid, n, at) VALUES (?, ?, 1, ?) ON CONFLICT (post_id, uid) DO UPDATE SET n=n+1, at=excluded.at').bind(d.id, uid, now()).run();
    const name = String(m.data.file || m.data.name || 'mockup').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 120) || 'mockup';
    const h = new Headers({ 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'private, no-store', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(/\.psd$/i.test(name) ? name : name + '.psd')}` });
    if (r.headers.get('content-length')) h.set('content-length', r.headers.get('content-length'));
    return new Response(r.body, { status: 200, headers: h }); } }
  if (path === '/posts' && M === 'POST') { const b = await body(req) || {};
    let workId = null, image = null, title = txt(b.title, 160), text = txt(b.body, 5000);
    if (b.workId) { // share a piece of your own work: never one marked NDA
      const w = await env.DB.prepare('SELECT * FROM circle_work WHERE id=? AND uid=?').bind(String(b.workId), uid).first();
      if (!w) return err(404, 'No such piece of work');
      if (w.nda) return err(403, 'This piece is marked NDA, so it can’t be shared to the feed');
      workId = w.id; image = w.image; title = title || w.title;
    } else if (b.image) image = await savePic(env, uid, b);
    if (!text && !image) return err(400, 'Write something or add a picture');
    const id = 'p' + now().toString(36) + rand(3);
    await env.DB.prepare("INSERT INTO circle_posts (id, kind, author, title, body, image, work_id, members_only, at) VALUES (?, 'board', ?, ?, ?, ?, ?, 1, ?)").bind(id, uid, title, text, image, workId, now()).run();
    return json({ ok: true, id });
  }
  { const pd = path.match(/^\/posts\/([\w-]+)$/); if (pd && M === 'DELETE') { await env.DB.batch([env.DB.prepare("DELETE FROM circle_posts WHERE id=? AND author=? AND kind IN ('board','intro')").bind(pd[1], uid), env.DB.prepare('DELETE FROM circle_comments WHERE post_id=? AND post_id NOT IN (SELECT id FROM circle_posts)').bind(pd[1])]); return json({ ok: true }); } }
  { const pc = path.match(/^\/posts\/([\w-]+)\/comments$/); if (pc && M === 'POST') { const b = await body(req) || {}; const t = txt(b.body, 3000); if (!t) return err(400, 'Write a comment');
    if (!(await env.DB.prepare('SELECT 1 FROM circle_posts WHERE id=?').bind(pc[1]).first())) return err(404, 'Post not found');
    if (await hit(env, 'cm:' + uid, 6e4, 20)) return err(429, 'Slow down a little');
    await env.DB.prepare('INSERT INTO circle_comments (id, post_id, author, body, at) VALUES (?,?,?,?,?)').bind('c' + now().toString(36) + rand(3), pc[1], uid, t, now()).run(); return json({ ok: true }); } }
  { const cd = path.match(/^\/comments\/([\w-]+)$/); if (cd && M === 'DELETE') { await env.DB.prepare('DELETE FROM circle_comments WHERE id=? AND author=?').bind(cd[1], uid).run(); return json({ ok: true }); } }

  /* my work (with the NDA flag) */
  if (path === '/work' && M === 'GET') { const { results } = await env.DB.prepare('SELECT id, title, note, image, nda, at FROM circle_work WHERE uid=? ORDER BY at DESC').bind(uid).all(); return json(results.map((w) => ({ ...w, nda: !!w.nda, image: w.image ? '/circle/m/' + w.image : null }))); }
  if (path === '/work' && M === 'POST') { const b = await body(req) || {}; const image = b.image ? await savePic(env, uid, b) : null; if (!image && !txt(b.title, 160)) return err(400, 'Add a title or a picture');
    const id = 'w' + now().toString(36) + rand(3); await env.DB.prepare('INSERT INTO circle_work (id, uid, title, note, image, nda, at) VALUES (?,?,?,?,?,?,?)').bind(id, uid, txt(b.title, 160), txt(b.note, 2000), image, b.nda ? 1 : 0, now()).run(); return json({ ok: true, id }); }
  { const wk = path.match(/^\/work\/([\w-]+)$/); if (wk && M === 'PUT') { const b = await body(req) || {}; await env.DB.prepare('UPDATE circle_work SET title=?, note=?, nda=? WHERE id=? AND uid=?').bind(txt(b.title, 160), txt(b.note, 2000), b.nda ? 1 : 0, wk[1], uid).run();
      if (b.nda) await env.DB.prepare("DELETE FROM circle_posts WHERE work_id=? AND author=?").bind(wk[1], uid).run(); // marking NDA later takes it off the feed
      return json({ ok: true }); }
    if (wk && M === 'DELETE') { await env.DB.batch([env.DB.prepare('DELETE FROM circle_work WHERE id=? AND uid=?').bind(wk[1], uid), env.DB.prepare('DELETE FROM circle_posts WHERE work_id=? AND author=?').bind(wk[1], uid)]); return json({ ok: true }); } }

  /* referrals: a member only ever sees listings they were chosen for */
  if (path === '/jobs' && M === 'GET') {
    const { results } = await env.DB.prepare("SELECT * FROM circle_jobs WHERE status!='deleted' ORDER BY at DESC").all();
    const mine = results.filter((j) => visibleTo(j, uid)), names = await namesFor(env);
    const hands = mine.length ? (await env.DB.prepare(`SELECT * FROM circle_hands WHERE job_id IN (${mine.map(() => '?').join(',')})`).bind(...mine.map((j) => j.id)).all()).results : [];
    return json(mine.map((j) => { const own = j.poster === uid, hs = hands.filter((h) => h.job_id === j.id);
      return { id: j.id, title: j.title, body: j.body, budget: j.budget, status: j.status, at: j.at, own, poster: names.get(j.poster) || { name: 'Former member' },
        raised: hs.some((h) => h.uid === uid), picked: j.picked === uid ? 'you' : j.picked ? 'someone' : null,
        hands: own ? hs.map((h) => ({ uid: h.uid, note: h.note, at: h.at, who: names.get(h.uid) })) : undefined, visible: own ? JSON.parse(j.visible) : undefined }; }));
  }
  if (path === '/jobs' && M === 'POST') { if (!me.poster) return err(403, 'Posting referrals isn’t turned on for your account yet'); return saveJob(env, uid, await body(req)); }
  { const jh = path.match(/^\/jobs\/([\w-]+)\/(hand|pick)$/); if (jh && M === 'POST') {
    const j = await env.DB.prepare('SELECT * FROM circle_jobs WHERE id=?').bind(jh[1]).first(); if (!j || !visibleTo(j, uid)) return err(404, 'Not found');
    const b = await body(req) || {};
    if (jh[2] === 'hand') { if (j.status !== 'open') return err(400, 'This one is closed');
      if (b.down) await env.DB.prepare('DELETE FROM circle_hands WHERE job_id=? AND uid=?').bind(j.id, uid).run();
      else await env.DB.prepare('INSERT OR REPLACE INTO circle_hands (job_id, uid, note, at) VALUES (?,?,?,?)').bind(j.id, uid, txt(b.note, 600), now()).run();
      if (H && H.notifyOwners && j.poster === STUDIO) H.notifyOwners(env);
      return json({ ok: true }); }
    if (j.poster !== uid) return err(403, 'Only the person who posted it can choose');
    return pickJob(env, j, String(b.uid || ''));
  } }

  /* private messages between members */
  if (path === '/dms' && M === 'GET') { // conversation list
    const { results } = await env.DB.prepare("SELECT pair, sender, body, at, seen FROM circle_dms WHERE pair LIKE ? OR pair LIKE ? ORDER BY at DESC LIMIT 500").bind(uid + '|%', '%|' + uid).all();
    const names = await namesFor(env), seen = new Set(), out = [];
    for (const r of results) { const other = r.pair.split('|').find((x) => x !== uid) || uid; if (seen.has(r.pair)) { if (r.sender !== uid && !r.seen) out.find((o) => o.pair === r.pair).unread++; continue; }
      seen.add(r.pair); out.push({ pair: r.pair, with: names.get(other) || { uid: other, name: 'Former member' }, last: r.body.slice(0, 120), at: r.at, unread: r.sender !== uid && !r.seen ? 1 : 0 }); }
    return json(out);
  }
  { const dm = path.match(/^\/dms\/([\w-]+)$/); if (dm) {
    const other = dm[1]; if (other === uid) return err(400, 'That’s you');
    const ok = other === STUDIO || await env.DB.prepare("SELECT 1 FROM circle_members WHERE uid=? AND status='active'").bind(other).first(); if (!ok) return err(404, 'No such member');
    const pr = pair(uid, other);
    if (M === 'GET') { await env.DB.prepare('UPDATE circle_dms SET seen=1 WHERE pair=? AND sender!=?').bind(pr, uid).run();
      const { results } = await env.DB.prepare('SELECT id, sender, body, at FROM circle_dms WHERE pair=? ORDER BY at LIMIT 500').bind(pr).all(); return json(results.map((r) => ({ id: r.id, mine: r.sender === uid, body: r.body, at: r.at }))); }
    if (M === 'POST') { const b = await body(req) || {}; const t = txt(b.body, 3000); if (!t) return err(400, 'Write a message');
      if (await hit(env, 'dm:' + uid, 6e4, 30)) return err(429, 'Slow down a little');
      await env.DB.prepare('INSERT INTO circle_dms (id, pair, sender, body, at) VALUES (?,?,?,?,?)').bind('d' + now().toString(36) + rand(3), pr, uid, t, now()).run();
      if (other === STUDIO && H && H.notifyOwners) H.notifyOwners(env);
      return json({ ok: true }); }
  } }
  return err(404, 'Not found');
}

async function saveJob(env, poster, b) {
  b = b || {}; const title = txt(b.title, 160); if (!title) return err(400, 'Give the job a title');
  const vis = [...new Set((Array.isArray(b.visible) ? b.visible : []).map(String))].slice(0, 200);
  if (!vis.length) return err(400, 'Choose at least one member who can see it');
  const { results } = await env.DB.prepare(`SELECT uid FROM circle_members WHERE status='active' AND uid IN (${vis.map(() => '?').join(',')})`).bind(...vis).all();
  const ok = results.map((r) => r.uid);
  if (b.id) { const j = await env.DB.prepare('SELECT poster FROM circle_jobs WHERE id=?').bind(String(b.id)).first(); if (!j || j.poster !== poster) return err(404, 'Not found');
    await env.DB.prepare('UPDATE circle_jobs SET title=?, body=?, budget=?, visible=?, status=? WHERE id=?').bind(title, txt(b.body, 5000), txt(b.budget, 80), JSON.stringify(ok), ['open', 'closed', 'assigned', 'deleted'].includes(b.status) ? b.status : 'open', String(b.id)).run(); return json({ ok: true, id: b.id }); }
  const id = 'j' + now().toString(36) + rand(3);
  await env.DB.prepare('INSERT INTO circle_jobs (id, poster, title, body, budget, visible, at) VALUES (?,?,?,?,?,?,?)').bind(id, poster, title, txt(b.body, 5000), txt(b.budget, 80), JSON.stringify(ok), now()).run();
  return json({ ok: true, id });
}
async function pickJob(env, j, who) {
  if (!(await env.DB.prepare('SELECT 1 FROM circle_hands WHERE job_id=? AND uid=?').bind(j.id, who).first())) return err(400, 'Pick someone who raised their hand');
  await env.DB.prepare("UPDATE circle_jobs SET picked=?, status='assigned' WHERE id=?").bind(who, j.id).run();
  const m = await env.DB.prepare('SELECT email, name FROM circle_members WHERE uid=?').bind(who).first();
  if (m) await mail(env, m.email, 'You got the referral: ' + j.title, [`Hi ${esc((m.name || '').split(/\s+/)[0] || 'there')},`, `You were picked for “${esc(j.title)}”. Open the Circle to see the details and reply.`]).catch(() => {});
  return json({ ok: true });
}
// links keep sha(code + '|' + sha(token)), so a stolen database row doesn't reveal the code
async function codeMatches(env, row, code) { return row.code === await sha(code + '|' + row.hash); }

/* ---------- admin: /desk/api/circle/… (index.js has already checked this is a designer; approvals are owner-only) ---------- */
export async function circleAdmin(req, env, url, dz, H) {
  await circleInit(env);
  if (!dz.owner) return err(403, 'Only the studio owner runs Butterfly Circle');
  if (!sameOrigin(req, url)) return err(403, 'Not allowed');
  const path = url.pathname.slice('/desk/api/circle'.length), M = req.method;
  try {
    if (path === '' && M === 'GET') { // everything the admin page needs in one go
      const { results: beta } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='beta' AND deleted=0").all();
      const reqs = beta.map((r) => ({ id: r.path.split('/')[1], ...JSON.parse(r.data) })).filter((d) => d.program === 'circle').map(({ ip, ...d }) => d).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const { results: mem } = await env.DB.prepare('SELECT * FROM circle_members ORDER BY joined DESC').all();
      const { results: help } = await env.DB.prepare('SELECT * FROM circle_help ORDER BY at DESC LIMIT 100').all();
      const { results: drops } = await env.DB.prepare("SELECT p.id, p.title, p.body, p.tag, p.image, p.members_only, p.month, p.at, p.mockup_id, (SELECT count(*) FROM circle_dl d WHERE d.post_id=p.id) AS dls FROM circle_posts p WHERE p.kind='drop' ORDER BY p.at DESC").all();
      const { results: jobs } = await env.DB.prepare("SELECT * FROM circle_jobs WHERE poster=? AND status!='deleted' ORDER BY at DESC").bind(STUDIO).all();
      const { results: hands } = await env.DB.prepare('SELECT * FROM circle_hands').all();
      const { results: cl } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all();
      const { results: dms } = await env.DB.prepare('SELECT pair, sender, body, at, seen FROM circle_dms WHERE pair LIKE ? OR pair LIKE ? ORDER BY at DESC LIMIT 300').bind(STUDIO + '|%', '%|' + STUDIO).all();
      return json({ mail: mailReady(env), requests: reqs, members: mem, help, drops: drops.map((d) => ({ ...d, mockupId: d.mockup_id || null, downloads: d.dls || 0, membersOnly: !!d.members_only, image: d.image ? '/desk/api/circle/m/' + d.image : null })),
        jobs: jobs.map((j) => ({ ...j, visible: JSON.parse(j.visible), hands: hands.filter((h) => h.job_id === j.id) })),
        projects: cl.map((r) => { const d = JSON.parse(r.data); return { id: r.path.split('/')[1], name: d.client || r.path.split('/')[1], nda: !!d.nda }; }).sort((a, b) => a.name.localeCompare(b.name)),
        dms });
    }
    { const pm = path.match(/^\/m\/([a-f0-9]{24})$/); if (pm) return servePic(env, pm[1]); }
    const b = M === 'GET' ? {} : (await body(req) || {});
    if (path === '/approve' && M === 'POST') { // founding-list sign-up → member (+ intro post, welcome email)
      const doc = await H.getDoc(env, 'beta/' + String(b.id)); if (!doc || doc.data.program !== 'circle') return err(404, 'Request not found');
      const d = doc.data, email = lc(d.email); if (!isEmail(email)) return err(400, 'This request has no valid email');
      let m = await env.DB.prepare('SELECT * FROM circle_members WHERE email=?').bind(email).first();
      if (!m) { const uidN = 'u' + rand(6); await env.DB.prepare("INSERT INTO circle_members (uid, email, name, studio, link, bio, founding, status, beta_id, joined) VALUES (?,?,?,?,?,?,?, 'active', ?, ?)").bind(uidN, email, d.name, d.business, d.link || '', d.industry || '', b.founding === false ? 0 : 1, String(b.id), now()).run();
        await env.DB.prepare("INSERT INTO circle_posts (id, kind, author, title, body, members_only, at) VALUES (?, 'intro', ?, ?, ?, 1, ?)").bind('intro-' + uidN, uidN, 'Say hi to ' + (d.name || 'a new member'), [d.business && 'Studio: ' + d.business, d.industry && 'Designs: ' + d.industry, d.link && 'Work: ' + d.link, txt(b.intro, 600)].filter(Boolean).join('\n'), now()).run();
      } else await env.DB.prepare("UPDATE circle_members SET status='active' WHERE uid=?").bind(m.uid).run();
      await H.putDoc(env, 'beta/' + String(b.id), { ...d, status: 'approved', decidedAt: new Date().toISOString() });
      const sent = await mail(env, email, 'Welcome to Butterfly Circle', [`Hi ${esc((d.name || '').split(/\s+/)[0] || 'there')},`, 'You’re in. Welcome to Butterfly Circle' + (b.founding === false ? '.' : ' as a founding member.'), 'Sign in with this email address: we’ll email you a link each time, no password needed.'], ['Open the Circle', url.origin + '/circle/signin.html']).catch(() => false);
      return json({ ok: true, emailed: sent });
    }
    if (path === '/decline' && M === 'POST') { const doc = await H.getDoc(env, 'beta/' + String(b.id)); if (!doc || doc.data.program !== 'circle') return err(404, 'Request not found');
      await H.putDoc(env, 'beta/' + String(b.id), { ...doc.data, status: 'declined', decidedAt: new Date().toISOString(), note: txt(b.note, 600) }); return json({ ok: true }); }
    if (path === '/member' && M === 'PUT') { // change email, founding badge, can post referrals, remove/restore
      const m = await env.DB.prepare('SELECT * FROM circle_members WHERE uid=?').bind(String(b.uid)).first(); if (!m) return err(404, 'No such member');
      const email = b.email != null ? lc(b.email) : m.email; if (!isEmail(email)) return err(400, 'That email doesn’t look right');
      if (email !== m.email && await env.DB.prepare('SELECT 1 FROM circle_members WHERE email=?').bind(email).first()) return err(409, 'Another member already uses that email');
      const status = b.status === 'removed' ? 'removed' : b.status === 'active' ? 'active' : m.status;
      const q = [env.DB.prepare('UPDATE circle_members SET email=?, founding=?, poster=?, status=? WHERE uid=?').bind(email, b.founding == null ? m.founding : b.founding ? 1 : 0, b.poster == null ? m.poster : b.poster ? 1 : 0, status, m.uid)];
      if (email !== m.email || status === 'removed') q.push(env.DB.prepare('DELETE FROM circle_sessions WHERE uid=?').bind(m.uid), env.DB.prepare('DELETE FROM circle_links WHERE uid=?').bind(m.uid)); // old email's links and sessions stop working
      await env.DB.batch(q); return json({ ok: true });
    }
    if (path === '/drops' && M === 'POST') { // a journal post; members_only decides locked or public
      const image = b.image && String(b.image).startsWith('data:') ? await savePic(env, STUDIO, b) : undefined;
      const tag = TAGS.includes(b.tag) ? b.tag : 'note', mo = /^\d{4}-\d{2}$/.test(b.month) ? b.month : month();
      if (!txt(b.title, 160)) return err(400, 'Give the post a title');
      let mk = b.mockupId === undefined ? undefined : null; if (b.mockupId) { const md = await H.getDoc(env, 'mockups/' + String(b.mockupId)); if (!md || !md.data.own) return err(400, 'Only mockups the studio made can go in a Drop'); mk = String(b.mockupId); }
      if (b.id) { const cur = await env.DB.prepare("SELECT image FROM circle_posts WHERE id=? AND kind='drop'").bind(String(b.id)).first(); if (!cur) return err(404, 'Not found');
        await env.DB.prepare('UPDATE circle_posts SET title=?, body=?, tag=?, month=?, members_only=?, image=?, mockup_id=COALESCE(?, mockup_id) WHERE id=?').bind(txt(b.title, 160), txt(b.body, 20000), tag, mo, b.membersOnly || mk ? 1 : 0, image === undefined ? (b.removeImage ? null : cur.image) : image, mk === undefined ? null : mk, String(b.id)).run();
        if (mk === null) await env.DB.prepare('UPDATE circle_posts SET mockup_id=NULL WHERE id=?').bind(String(b.id)).run(); return json({ ok: true, id: b.id }); }
      const id = 'dr' + now().toString(36) + rand(3);
      await env.DB.prepare("INSERT INTO circle_posts (id, kind, author, title, body, tag, image, members_only, month, at, mockup_id) VALUES (?, 'drop', ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, STUDIO, txt(b.title, 160), txt(b.body, 20000), tag, image || null, b.membersOnly || mk ? 1 : 0, mo, now(), mk || null).run();
      return json({ ok: true, id });
    }
    { const dd = path.match(/^\/drops\/([\w-]+)$/); if (dd && M === 'DELETE') { await env.DB.batch([env.DB.prepare("DELETE FROM circle_posts WHERE id=? AND kind='drop'").bind(dd[1]), env.DB.prepare('DELETE FROM circle_comments WHERE post_id=?').bind(dd[1]), env.DB.prepare('DELETE FROM circle_dl WHERE post_id=?').bind(dd[1])]); return json({ ok: true }); } }
    if (path === '/share' && M === 'POST') { // share studio work to the Board; refused for projects marked NDA
      if (b.clientId) { const c = await H.getDoc(env, 'clients/' + String(b.clientId)); if (!c) return err(404, 'No such project'); if (c.data.nda) return err(403, 'This project is marked NDA, so it can’t be shared to the feed'); }
      const image = b.image ? await savePic(env, STUDIO, b) : null; if (!txt(b.body, 5000) && !image) return err(400, 'Write something or add a picture');
      const id = 'p' + now().toString(36) + rand(3);
      await env.DB.prepare("INSERT INTO circle_posts (id, kind, author, title, body, image, work_id, members_only, at) VALUES (?, 'board', ?, ?, ?, ?, ?, 1, ?)").bind(id, STUDIO, txt(b.title, 160), txt(b.body, 5000), image, b.clientId ? 'client:' + String(b.clientId) : null, now()).run();
      return json({ ok: true, id });
    }
    if (path === '/nda' && M === 'POST') { // the NDA flag on a Studio project (client); flagging it also takes its shares off the feed
      const c = await H.getDoc(env, 'clients/' + String(b.clientId)); if (!c) return err(404, 'No such project');
      await H.putDoc(env, 'clients/' + String(b.clientId), { ...c.data, nda: !!b.nda });
      if (b.nda) await env.DB.prepare('DELETE FROM circle_posts WHERE work_id=?').bind('client:' + String(b.clientId)).run();
      return json({ ok: true });
    }
    if (path === '/jobs' && M === 'POST') return saveJob(env, STUDIO, b);
    if (path === '/pick' && M === 'POST') { const j = await env.DB.prepare('SELECT * FROM circle_jobs WHERE id=? AND poster=?').bind(String(b.jobId), STUDIO).first(); if (!j) return err(404, 'Not found'); return pickJob(env, j, String(b.uid || '')); }
    if (path === '/help' && M === 'PUT') { await env.DB.prepare('UPDATE circle_help SET done=? WHERE id=?').bind(b.done ? 1 : 0, String(b.id)).run(); return json({ ok: true }); }
    { const dm = path.match(/^\/dms\/([\w-]+)$/); if (dm) { const pr = pair(STUDIO, dm[1]);
      if (M === 'GET') { await env.DB.prepare('UPDATE circle_dms SET seen=1 WHERE pair=? AND sender!=?').bind(pr, STUDIO).run(); const { results } = await env.DB.prepare('SELECT id, sender, body, at FROM circle_dms WHERE pair=? ORDER BY at').bind(pr).all(); return json(results.map((r) => ({ id: r.id, mine: r.sender === STUDIO, body: r.body, at: r.at }))); }
      if (M === 'POST') { const t = txt(b.body, 3000); if (!t) return err(400, 'Write a message'); await env.DB.prepare('INSERT INTO circle_dms (id, pair, sender, body, at) VALUES (?,?,?,?,?)').bind('d' + now().toString(36) + rand(3), pr, STUDIO, t, now()).run(); return json({ ok: true }); } } }
    return err(404, 'Not found');
  } catch (e) { console.log('circle admin', e.stack || e.message); return err(500, e.message || 'Something went wrong'); }
}
