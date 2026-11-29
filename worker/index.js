// Crescent Butterfly — my-work site on Cloudflare.
// The public site is plain static files (served without this Worker).
// This Worker only runs for /calendar/: it serves the calendar app, keeps data and uploads in D1, checks every
// request's Cloudflare Access login, proxies Buffer with a server-side key,
// and (when AUTO_POST is "on") posts approved posts to Buffer when they're due.

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const err = (s, m) => json({ error: m }, s);
const now = () => Date.now();
const lc = s => String(s || '').trim().toLowerCase();

/* ---------- database ---------- */
let ready = false;
async function init(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, col TEXT NOT NULL, client_id TEXT, data TEXT NOT NULL, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS docs_sync ON docs (updated)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS docs_col ON docs (col, client_id)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS media (key TEXT NOT NULL, part INTEGER NOT NULL, type TEXT, size INTEGER, data BLOB NOT NULL, PRIMARY KEY (key, part))`)
  ]);
  ready = true;
}
const clientOf = (col, id, d) => col === 'clients' || col === 'insights' ? id : col === 'posts' || col === 'pnotes' ? String(d.clientId || '') : null;
async function getDoc(env, path) { const r = await env.DB.prepare('SELECT data, client_id, deleted FROM docs WHERE path=?').bind(path).first(); return r && !r.deleted ? { data: JSON.parse(r.data), client_id: r.client_id } : null; }
async function putDoc(env, path, data) {
  const [col, id] = path.split('/'); const t = now();
  await env.DB.prepare('INSERT INTO docs (path,col,client_id,data,updated,deleted) VALUES (?,?,?,?,?,0) ON CONFLICT(path) DO UPDATE SET col=excluded.col, client_id=excluded.client_id, data=excluded.data, updated=excluded.updated, deleted=0')
    .bind(path, col, clientOf(col, id, data), JSON.stringify(data), t).run();
  return t;
}
async function delDoc(env, path) { await env.DB.prepare("UPDATE docs SET deleted=1, data='{}', updated=? WHERE path=?").bind(now(), path).run(); }

/* ---------- who is asking (Cloudflare Access) ---------- */
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
let certs = null, certsAt = 0;
async function accessEmail(req, env) {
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
async function whoami(req, env) {
  const email = await accessEmail(req, env); if (!email) return null;
  const designers = String(env.DESIGNERS || '').split(',').map(lc).filter(Boolean);
  if (designers.includes(email)) return { email, designer: true, clientId: null };
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='clients' AND deleted=0").all();
  for (const r of results) { const d = JSON.parse(r.data); if ((d.logins || []).map(lc).includes(email)) return { email, designer: false, clientId: r.path.split('/')[1] }; }
  return { email, designer: false, clientId: null };
}

/* ---------- permissions ---------- */
const COLS = ['clients', 'cinfo', 'posts', 'pnotes', 'insights', 'settings']; // cinfo = private client notes & brand assets (designer only)
const visible = (me, row) => me.designer || (me.clientId && row.client_id === me.clientId && row.col !== 'settings');
const CLIENT_STATUS = ['Approved', 'Changes requested', 'For review'];

async function write(env, me, path, body) {
  const [col, id] = path.split('/');
  if (!COLS.includes(col) || !id || path.split('/').length !== 2) return err(400, 'Bad path');
  if (me.designer) return json({ updated: await putDoc(env, path, body) });
  if (!me.clientId) return err(403, 'Not linked to a client');
  if (col === 'posts') { // clients may only approve / request changes / comment
    const cur = await getDoc(env, path);
    if (!cur || cur.client_id !== me.clientId) return err(403, 'Not your post');
    const next = { ...cur.data };
    if (CLIENT_STATUS.includes(body.status)) next.status = body.status;
    if (Array.isArray(body.feedback)) next.feedback = body.feedback.slice(-200).map(f => ({ ...f, byId: f.byId || me.email }));
    return json({ updated: await putDoc(env, path, next) });
  }
  if (col === 'pnotes') {
    const cur = await getDoc(env, path);
    if ((cur && cur.client_id !== me.clientId) || body.clientId !== me.clientId) return err(403, 'Not your client');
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
async function servePub(req, env, rest) {
  const m = rest.match(/^([\w-]+)\.([0-9a-f]{40})(\.\w+)?$/); if (!m) return err(404, 'Not found');
  const p = new TextDecoder().decode(b64u(m[1]));
  if (await sign(env, p) !== m[2]) return err(404, 'Not found');
  return p.startsWith('m/') ? serveMedia(env, p.slice(2)) : env.ASSETS.fetch(new Request(new URL('/calendar/' + p, req.url)));
}
// Uploads live in the database itself (no separate storage service needed),
// split into parts because one database row holds at most 2 MB.
const PART = 1900000, MAX_UPLOAD = 50 * 1024 * 1024;
async function putMedia(env, key, type, buf) {
  const bytes = new Uint8Array(buf), stmts = [];
  for (let i = 0, n = 0; i < bytes.length || n === 0; i += PART, n++) stmts.push(env.DB.prepare('INSERT INTO media (key, part, type, size, data) VALUES (?,?,?,?,?)').bind(key, n, type, bytes.length, bytes.slice(i, i + PART)));
  for (let i = 0; i < stmts.length; i += 10) await env.DB.batch(stmts.slice(i, i + 10));
}
async function serveMedia(env, key) {
  const { results } = await env.DB.prepare('SELECT part, type, data FROM media WHERE key=? ORDER BY part').bind(key).all();
  if (!results.length) return err(404, 'Not found');
  const parts = results.map(r => new Uint8Array(r.data)), size = parts.reduce((a, b) => a + b.length, 0), out = new Uint8Array(size);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return new Response(out, { headers: { 'content-type': results[0].type || 'application/octet-stream', 'cache-control': 'private, max-age=86400', 'content-length': String(size) } });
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

/* ---------- auto-posting (cron) ---------- */
function metaFor(p, svc) {
  const vid = (p.media || []).some(m => m.kind === 'video'), one = (p.media || []).length === 1, st = p.fmt === 'story';
  if (svc === 'instagram') return { instagram: st ? { type: 'story' } : { type: vid && one ? 'reel' : 'post', shouldShareToFeed: true } };
  if (svc === 'facebook') return { facebook: { type: st ? 'story' : vid && one ? 'reel' : 'post' } };
  if (svc === 'youtube' && p.title) return { youtube: { title: p.title } };
  if (svc === 'pinterest' && p.title) return { pinterest: { title: p.title } };
  return null;
}
async function autopost(env) {
  if (env.AUTO_POST !== 'on' || !env.BUFFER_TOKEN || !env.PUBLIC_ORIGIN) return;
  await init(env);
  const t = new Date(), from = new Date(t - 6 * 36e5).toISOString();
  const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='posts' AND deleted=0 AND json_extract(data,'$.status')='Approved' AND json_extract(data,'$.dueAt') <= ? AND json_extract(data,'$.dueAt') >= ? LIMIT 10").bind(t.toISOString(), from).all();
  const settings = await getDoc(env, 'settings/main'), chans = ((settings && settings.data.buffer) || {}).channels || [];
  for (const r of results) {
    const p = JSON.parse(r.data), c = await getDoc(env, 'clients/' + p.clientId);
    if (!c || !c.data.autopost) continue;
    const map = (c.data.buffer && c.data.buffer.map) || {};
    p.published = p.published || {}; p.autoErrors = p.autoErrors || {};
    let ok = 0, bad = 0;
    for (const k of p.platforms || []) {
      if (p.published[k] || p.autoErrors[k]) continue;
      const ch = map[k]; if (!ch) { p.autoErrors[k] = { at: t.toISOString(), msg: 'No Buffer channel picked for this platform' }; bad++; continue; }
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
const isDesigner = (env, email) => !!email && String(env.DESIGNERS || '').split(',').map(lc).includes(email);
async function withBar(req, env, res, email) {
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  if (email === undefined) email = await accessEmail(req, env).catch(() => null);
  if (!isDesigner(env, email)) return res;
  return new HTMLRewriter().on('head', { element(e) { e.append('<script src="/desk/bar.js" defer></script>', { html: true }); } }).transform(res);
}

/* ---------- the studio desk (desk/, admin.html, project-edit.html) ---------- */
const DESK_PAGES = ['/desk', '/admin', '/admin.html', '/project-edit', '/project-edit.html'];
async function desk(req, env, url) {
  const email = await accessEmail(req, env);
  const designers = String(env.DESIGNERS || '').split(',').map(lc).filter(Boolean);
  if (!email && !url.pathname.startsWith('/desk/api/')) return Response.redirect(url.origin + '/calendar/signin?to=' + encodeURIComponent(url.pathname + url.search), 302);
  if (!email || !designers.includes(email)) return new Response('The studio desk is only for the designer. Sign in with your studio email.', { status: email ? 403 : 401 });
  if (url.pathname === '/desk/api/me') return json({ email, github: !!env.GITHUB_TOKEN });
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
  if (url.pathname.startsWith('/desk/api/')) return err(404, 'Not found');
  if (url.pathname === '/desk') return Response.redirect(url.origin + '/desk/', 301);
  return withBar(req, env, await env.ASSETS.fetch(req), email); // the studio dashboard (desk/), admin.html, project-edit.html
}

/* ---------- routes ---------- */
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/calendar') return Response.redirect(url.origin + '/calendar/' + url.search, 301);
    // Signed, unguessable image links Buffer fetches when posting. Outside /calendar
    // on purpose, so the one sign-in application on calendar/ never blocks them.
    if (url.pathname.startsWith('/p/')) return servePub(req, env, url.pathname.slice(3));
    if (DESK_PAGES.includes(url.pathname) || url.pathname.startsWith('/desk/')) return desk(req, env, url);
    if (TOOL_PAGES.includes(url.pathname)) return withBar(req, env, await env.ASSETS.fetch(req));
    if (!url.pathname.startsWith('/calendar/')) {
      const r = await env.ASSETS.fetch(req); // the public site
      // Files too big for Cloudflare (over 25 MB) still live on GitHub Pages.
      if (r.status === 404 && /\.pdf$/i.test(url.pathname)) return Response.redirect('https://crescentbutterfly23.github.io/my-work' + url.pathname, 302);
      return r;
    }
    const path = url.pathname.slice('/calendar'.length); // "/", "/api/…", "/m/…"
    await init(env);
    const me = await whoami(req, env);
    if (!me) return new Response('Sign in to use the calendar.', { status: 401 });
    if (path === '/signin') { // after signing in through the calendar, go back where you were headed
      const to = url.searchParams.get('to') || '/calendar/';
      return Response.redirect(url.origin + (/^\/(?!\/)/.test(to) ? to : '/calendar/'), 302);
    }
    if (!path.startsWith('/api/') && !path.startsWith('/m/')) {
      if (!me.designer && !me.clientId) return new Response(`You're signed in as ${me.email}, but this calendar hasn't been shared with that address yet. Ask your designer to add it.`, { status: 403 });
      return me.designer ? withBar(req, env, await env.ASSETS.fetch(req)) : env.ASSETS.fetch(req);
    }
    try {
      if (path.startsWith('/m/') && req.method === 'GET') return serveMedia(env, path.slice(3));
      if (path === '/api/me') { // aud: which Access application this sign-in came through (for pinning ACCESS_AUD)
        const tok = req.headers.get('cf-access-jwt-assertion') || ''; let aud = null;
        try { aud = JSON.parse(new TextDecoder().decode(b64u(tok.split('.')[1]))).aud; } catch (e) {}
        return json({ ...me, aud });
      }
      if (path === '/api/docs' && req.method === 'GET') {
        const since = Number(url.searchParams.get('since') || 0);
        const { results } = await env.DB.prepare('SELECT path, col, client_id, data, updated, deleted FROM docs WHERE updated > ?').bind(since).all();
        return json({ now: now(), docs: results.filter(r => visible(me, r)).map(r => ({ path: r.path, data: r.deleted ? null : JSON.parse(r.data), updated: r.updated })) });
      }
      const dm = path.match(/^\/api\/docs\/(\w+\/[\w.-]+)$/);
      if (dm && req.method === 'PUT') return write(env, me, dm[1], await req.json());
      if (dm && req.method === 'DELETE') { if (!me.designer) return err(403, 'Only the designer can delete'); await delDoc(env, dm[1]); return json({ ok: true }); }
      if (path === '/api/upload' && req.method === 'POST') {
        if (!me.designer) return err(403, 'Only the designer can upload');
        const type = req.headers.get('content-type') || 'application/octet-stream';
        const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/quicktime': '.mov' })[type] || '';
        const key = hex(crypto.getRandomValues(new Uint8Array(16))) + ext;
        const buf = await req.arrayBuffer();
        if (buf.byteLength > MAX_UPLOAD) return err(413, 'That file is over 50 MB. Export a smaller version and try again.');
        await putMedia(env, key, type, buf);
        return json({ id: key, url: '/calendar/m/' + key, contentType: type });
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
  async scheduled(_e, env, ctx) { ctx.waitUntil(autopost(env)); }
};
