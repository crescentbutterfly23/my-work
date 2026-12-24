// A client's WordPress site, for the web builder. Optional: the builder works the same without it.
// Signs in with a WordPress "application password" (WordPress 5.6 or later), made by the client and revocable by them at any
// time. It's locked (AES-GCM) in its own table: never in a record, never sent to a browser, never copied to the studio server.
// What it can do there: list pages, open one, add photos, make a draft page, and update one page (WordPress keeps the old version).
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const no = (status, error, more = {}) => J({ error, ...more }, status);
const fail = (status, message, more) => Object.assign(new Error(message), { status, more });
const enc = new TextEncoder(), dec = new TextDecoder(), b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/* ---------- the saved connection ---------- */
let made = false;
async function table(env) { if (made) return; await env.DB.prepare('CREATE TABLE IF NOT EXISTS wp_conn (client_id TEXT PRIMARY KEY, site TEXT NOT NULL, api TEXT NOT NULL, usr TEXT NOT NULL, lock TEXT NOT NULL, name TEXT, code INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)').run(); made = true; }
async function key(env, cid) { if (!String(env.MEDIA_SECRET || '').trim()) throw fail(503, 'The studio’s secret key isn’t set, so a password can’t be stored safely.');
  const k = await crypto.subtle.importKey('raw', enc.encode(env.MEDIA_SECRET), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('wp:' + cid), info: enc.encode('cb wordpress connection') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
export async function lock(env, cid, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env, cid), enc.encode(text)))); }
export async function unlock(env, cid, s) { try { const [iv, d] = String(s).split('.'); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, await key(env, cid), un64(d))); } catch (e) { throw e.status ? e : fail(409, 'The saved WordPress password can’t be opened any more. Connect the site again.'); } }

/* ---------- talking to the site ---------- */
// Only a public https address: never an IP, a port, a name on a private network, or an address with a sign-in inside it.
export function siteUrl(v) { let u; try { u = new URL(/^[a-z]+:\/\//i.test(String(v).trim()) ? String(v).trim() : 'https://' + String(v).trim()); } catch (e) { return null; }
  if (u.protocol === 'http:') u.protocol = 'https:'; const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|arpa|test|invalid)$/.test(h)) return null;
  return u.origin + u.pathname.replace(/\/(wp-admin|wp-login\.php|wp-json)(\/.*)?$/, '').replace(/\/+$/, ''); }
const bare = (h) => h.toLowerCase().replace(/^www\./, '');
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; StudioWebBuilder/1.0)', accept: 'application/json' };
const get = (u, o = {}) => fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...o, headers: { ...UA, ...(o.headers || {}) } });
const asJson = async (r) => { const t = await r.text(); try { return JSON.parse(t.replace(/^\ufeff/, '')); } catch (e) { return null; } };

// Find the site's WordPress address, without the password: it can sit at /wp-json/ or behind ?rest_route=, with or without www.
export async function findApi(site) { let base = siteUrl(site); if (!base) throw fail(400, 'Type the site’s address, like https://their-site.com');
  for (let hop = 0; hop < 4; hop++) { let moved = null;
    for (const path of ['/wp-json/', '/?rest_route=/']) { let r; try { r = await get(base + path); } catch (e) { throw fail(502, 'That website didn’t answer. Check the address.'); }
      if (r.status >= 300 && r.status < 400) { const to = r.headers.get('location'); let n = null; try { n = siteUrl(new URL(to, base + path).href); } catch (e) {}
        if (n && new URL(n).origin !== new URL(base).origin && bare(new URL(n).hostname) === bare(new URL(base).hostname)) { moved = new URL(n).origin + new URL(base).pathname.replace(/\/$/, ''); break; } continue; }
      const j = r.ok ? await asJson(r) : null;
      if (j && Array.isArray(j.namespaces) && j.namespaces.includes('wp/v2')) return { site: base, api: path === '/wp-json/' ? base + '/wp-json' : base + '/?rest_route=', name: String(j.name || '').slice(0, 120), passwords: !!(j.authentication && j.authentication['application-passwords']) }; }
    if (!moved) break; base = moved; }
  throw fail(422, 'This site doesn’t answer like WordPress. Either it isn’t a WordPress site, or a security plugin is blocking outside tools (look for “REST API” in its settings).'); }

const link = (api, path, q = {}) => { const s = new URLSearchParams(q).toString(); return api + path + (s ? (api.includes('?') ? '&' : '?') + s : ''); };
const WHY = (status, j) => { const c = String((j && j.code) || '');
  if (status === 401 || /incorrect_password|invalid_username|not_logged_in/.test(c)) return 'WordPress didn’t accept that username and application password. Make a new one and paste it exactly. If it still fails, their hosting may be removing sign-ins sent by outside tools.';
  if (status === 403) return 'WordPress won’t let this user do that. It needs an Editor or Administrator account.';
  if (status === 404) return 'That page isn’t in WordPress any more.'; if (status === 413) return 'That’s too big for this WordPress site’s upload limit.';
  return 'WordPress said no' + (j && j.message ? ': ' + String(j.message).replace(/<[^>]*>/g, '').slice(0, 200) : ` (error ${status}).`); };
async function wp(c, method, path, q, body, headers) { let r;
  try { r = await get(link(c.api, path, q), { method, body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body), signal: AbortSignal.timeout(60000), headers: { authorization: 'Basic ' + b64(enc.encode(c.usr + ':' + c.pass)), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers } }); }
  catch (e) { throw fail(502, 'Their WordPress site didn’t answer. Try again soon.'); }
  if (r.status >= 300 && r.status < 400) throw fail(502, 'Their site’s address has changed. Connect it again with the new address.'); // the password is never sent on to another address
  const j = await asJson(r); if (!r.ok || !j) throw fail(r.ok ? 502 : r.status === 401 ? 422 : r.status, r.ok ? 'WordPress sent back something unexpected. A plugin may be interfering.' : WHY(r.status, j)); return { j, r }; }

const row = (env, cid) => env.DB.prepare('SELECT * FROM wp_conn WHERE client_id=?').bind(cid).first();
const shown = (c) => (c ? { connected: true, site: c.site, user: c.usr, name: c.name || '', code: !!c.code, at: c.at } : { connected: false });
const title = (p) => String((p.title && (p.title.raw || p.title.rendered)) || '').replace(/&#8211;/g, '–').replace(/&#8217;/g, '’').replace(/&amp;/g, '&').slice(0, 200) || 'Untitled page';
const brief = (c, p) => ({ id: p.id, title: title(p), slug: p.slug || '', link: p.link || '', status: p.status || '', modified: p.modified_gmt || '', edit: `${c.site}/wp-admin/post.php?post=${p.id}&action=edit` });
// Where a page's design lives. Only 'content' can be replaced from outside; for the others an update would change nothing people see.
export function kindOf(raw, rendered) { if (/data-elementor-(type|id)=/.test(rendered || '')) return 'elementor'; return String(raw || '').replace(/<!--[\s\S]*?-->/g, '').trim() ? 'content' : 'theme'; }
// Parts WordPress builds itself each time (forms, latest posts, shops). Saving over them would leave a fixed copy.
export function liveParts(raw, rendered) { const L = new Set(); for (const m of String(raw || '').matchAll(/<!-- wp:([\w/-]+)(?:\s+\{[\s\S]*?\})?\s*\/-->/g)) if (!/^(spacer|separator|image)$/.test(m[1])) L.add(m[1]);
  for (const m of String(raw || '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/\[([a-z][\w-]{2,40})(?:\s[^\]]*)?\/?\]/gi)) if (!String(rendered || '').includes(m[0])) L.add(m[1]);
  return [...L].slice(0, 8); }
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
const MAX = 3e6;

export async function wpRoute(req, env, url, me, H) {
  try {
    if (!me || !me.designer) return no(me ? 403 : 401, me ? 'This is only for the studio.' : 'Sign in first.');
    if (req.method !== 'GET') { const o = req.headers.get('origin'); if (o && o !== url.origin) return no(403, 'Not allowed'); if (!/json/.test(req.headers.get('content-type') || '')) return no(415, 'Not allowed'); }
    const b = req.method === 'GET' ? {} : await req.json().catch(() => ({})), cid = String((req.method === 'GET' ? url.searchParams.get('cid') : b.cid) || '');
    if (!/^[\w-]{2,60}$/.test(cid)) return no(400, 'Which client?'); if (!H || !H.inScope || !H.inScope(me, cid)) return no(403, 'That client isn’t assigned to you');
    await table(env); const c = await row(env, cid);
    if (req.method === 'GET') return J(shown(c));
    if (req.method === 'PUT') {
      if (b.remove) { await env.DB.prepare('DELETE FROM wp_conn WHERE client_id=?').bind(cid).run(); return J({ connected: false }); }
      const usr = String(b.user || '').trim(), pass = String(b.pass || '').trim(); if (!usr || usr.length > 120 || usr.includes(':')) return no(400, 'Type their WordPress username'); if (!pass || pass.length > 200) return no(400, 'Paste the application password');
      const f = await findApi(b.site), t = { api: f.api, usr, pass };
      const { j } = await wp(t, 'GET', '/wp/v2/users/me', { context: 'edit' }), can = j.capabilities || {};
      if (!can.edit_pages) throw fail(422, 'That WordPress user can’t edit pages. Use an Editor or Administrator account.');
      const at = Date.now(), code = can.unfiltered_html ? 1 : 0;
      await env.DB.prepare('INSERT OR REPLACE INTO wp_conn (client_id, site, api, usr, lock, name, code, at) VALUES (?,?,?,?,?,?,?,?)').bind(cid, f.site, f.api, usr, await lock(env, cid, pass), f.name, code, at).run();
      return J(shown({ site: f.site, usr, name: f.name, code, at })); }
    if (req.method !== 'POST') return no(405, 'Not allowed');
    if (!c) return no(409, 'This client’s WordPress isn’t connected yet.'); const s = { ...c, pass: await unlock(env, cid, c.lock) };
    const id = Number(b.id); if (['get', 'update'].includes(b.op) && !(Number.isInteger(id) && id > 0)) return no(400, 'Which page?');
    if (b.op === 'list') { const pages = []; let more = false;
      for (let n = 1; n <= 3; n++) { const { j, r } = await wp(s, 'GET', '/wp/v2/pages', { context: 'edit', per_page: '100', page: String(n), status: 'publish,draft,pending,private,future', orderby: 'modified', order: 'desc', _fields: 'id,title,slug,link,status,modified_gmt' });
        pages.push(...j.map((p) => brief(s, p))); more = n < Number(r.headers.get('x-wp-totalpages') || 1); if (!more) break; }
      return J({ ...shown(c), pages, more }); }
    if (b.op === 'get') { const { j: p } = await wp(s, 'GET', '/wp/v2/pages/' + id, { context: 'edit' }); const rendered = String((p.content && p.content.rendered) || ''), raw = String((p.content && p.content.raw) || ''); let html = '';
      // the page as visitors see it, asked for without the password
      if (p.status === 'publish' && p.link && siteUrl(p.link) && bare(new URL(p.link).hostname) === bare(new URL(s.site).hostname)) { try { const r = await fetch(p.link, { signal: AbortSignal.timeout(20000), headers: { ...UA, accept: 'text/html' } }); if (r.ok && /html/.test(r.headers.get('content-type') || '')) { const t = await r.text(); if (t.length < 6e6) html = t; } } catch (e) {} }
      return J({ ...brief(s, p), kind: kindOf(raw, rendered), live: liveParts(raw, rendered), rendered, html, base: p.link || s.site }); }
    if (b.op === 'media') { const ext = TYPES[b.type]; if (!ext) return no(415, 'WordPress takes photos as JPG, PNG, WebP, GIF or AVIF.'); let bytes; try { bytes = un64(String(b.data || '')); } catch (e) { return no(400, 'That photo couldn’t be read'); } if (!bytes.length || bytes.length > 15e6) return no(413, 'Photos can be up to 15 MB.');
      const nm = (String(b.name || 'photo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.\w+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'photo') + '.' + ext;
      const { j } = await wp(s, 'POST', '/wp/v2/media', {}, bytes, { 'content-type': b.type, 'content-disposition': `attachment; filename="${nm}"` }); if (!j.source_url) throw fail(502, 'WordPress didn’t give back the photo’s address.');
      const alt = String(b.alt || '').slice(0, 300); if (alt) await wp(s, 'POST', '/wp/v2/media/' + j.id, {}, { alt_text: alt }).catch(() => {}); return J({ id: j.id, url: j.source_url }); }
    const html = String(b.html || ''); if (!html.trim()) return no(400, 'There’s nothing on this page to save.'); if (html.length > MAX) return no(413, 'This page is too heavy for WordPress. Photos inside it need to be uploaded first.');
    const content = `<!-- wp:html -->\n${html}\n<!-- /wp:html -->`;
    if (b.op === 'draft') { const { j } = await wp(s, 'POST', '/wp/v2/pages', {}, { title: String(b.title || 'New page').slice(0, 200), content, status: 'draft' }); return J(brief(s, j)); } // always a draft: nobody sees it until it's published in WordPress
    if (b.op === 'update') { const { j: p } = await wp(s, 'GET', '/wp/v2/pages/' + id, { context: 'edit' });
      const k = kindOf(p.content && p.content.raw, p.content && p.content.rendered); if (k !== 'content') return no(409, k === 'elementor' ? 'This page is built with Elementor, which keeps its own copy of the design. Save it as a new draft page instead.' : 'This page’s design comes from their theme, not from the page itself. Save it as a new draft page instead.', { kind: k });
      if (!b.modified || p.modified_gmt !== b.modified) return no(409, 'Someone changed this page in WordPress after you opened it here. Open it again to get their changes, or save yours as a new draft page.', { changed: true });
      const { j } = await wp(s, 'POST', '/wp/v2/pages/' + id, {}, { content }); return J(brief(s, j)); }
    return no(400, 'Not allowed');
  } catch (e) { if (e && e.status) return no(e.status, e.message, e.more); console.log('wordpress failed', e && e.message); return no(500, 'Something went wrong with the WordPress connection.'); }
}
