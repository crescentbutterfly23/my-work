/* QR codes that keep working after they're printed: the code holds a short address on this site (/q/<code>),
   and the client can change where it goes at any time. Scans are counted per day in the lclicks table
   (bid 'q-<code>'), the same way as the link page: no cookies, no trackers, nothing about the person. */
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789', CODE = /^[a-hjkmnp-z2-9]{7}$/, MAX = 200;
const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|slack|telegram|discord|curl|wget|python|headless/i; // link previews aren't scans
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
export function qrUrl(v) { let u = clean(v, 1000); if (!u) return ''; if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') && !x.username && !x.password ? x.href : ''; } catch (e) { return ''; } }
const STYLES = ['dots', 'liquid', 'tag', 'petal', 'hearts', 'swarm', 'garden', 'stitch', 'reveal', 'seal', 'wings', 'halftone', 'night']; // the same names as js/cb-qr-look.js
/* how a code looks: its two colours, a style and a logo from the brand kit (js/cb-qr-look.js draws it). null = plain black on white */
export function qrLook(v) { if (!v || typeof v !== 'object') return null; const hex = (h) => /^#[0-9a-f]{6}$/i.test(h || '') ? h.toLowerCase() : '';
  const fg = hex(v.fg) || '#000000', bg = hex(v.bg) || '#ffffff', logo = typeof v.logo === 'string' && v.logo.length < 400 && /^\/(?!\/)[\w./%-]+$/.test(v.logo) ? v.logo : ''; // our own files only
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((a, c, i) => a + c * [.2126, .7152, .0722][i], 0);
  if ((lum(bg) + .05) / (lum(fg) + .05) < 4.5) return false; // phones need a dark code on a light background
  const style = STYLES.includes(v.style) ? v.style : ''; // 'night' swaps the two colours when it's drawn, so the rule above still holds
  return fg === '#000000' && bg === '#ffffff' && !logo && !style ? null : { fg, bg, logo, ...(style ? { style } : {}), ...(style === 'tag' ? { word: v.word === 'es' ? 'es' : 'en' } : {}) }; }
const seen = (x) => { let look = null; try { look = JSON.parse(x.look || 'null'); } catch (e) {} return { ...x, live: !!x.live, look }; };
const newCode = () => [...crypto.getRandomValues(new Uint8Array(7))].map((b) => ABC[b % ABC.length]).join('');
let ready = false;
async function table(env) { if (ready) return; await env.DB.batch([env.DB.prepare('CREATE TABLE IF NOT EXISTS qrcodes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, live INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL, look TEXT)'), env.DB.prepare('CREATE INDEX IF NOT EXISTS qrcodes_client ON qrcodes (client_id)')]);
  try { await env.DB.prepare('ALTER TABLE qrcodes ADD COLUMN look TEXT').run(); } catch (e) {} // tables made before codes had colours (already there after the first run)
  ready = true; }

const note = (status, en, es) => new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>QR code</title><body style="font:17px/1.5 system-ui;text-align:center;padding:64px 20px;color:#161616;background:#fff"><p>${en}</p><p lang="es">${es}</p></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

/* GET /q/<code>: count the scan and send the person on */
export async function qrScan(req, env, url, ctx, H) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
  const code = url.pathname.slice(3).replace(/\/$/, '').toLowerCase(); if (!CODE.test(code)) return note(404, 'This code isn’t in use.', 'Este código no está en uso.');
  await H.init(env); await table(env);
  const r = await env.DB.prepare('SELECT client_id, url, live FROM qrcodes WHERE code=?').bind(code).first();
  if (!r) return note(404, 'This code isn’t in use.', 'Este código no está en uso.');
  if (!r.live) return note(200, 'This code is paused right now.', 'Este código está en pausa.');
  if (req.method === 'GET' && !BOT.test(req.headers.get('user-agent') || '')) {
    const p = env.DB.prepare('INSERT INTO lclicks (client_id, bid, day, n) VALUES (?,?,?,1) ON CONFLICT(client_id, bid, day) DO UPDATE SET n = n + 1').bind(r.client_id, 'q-' + code, new Date().toISOString().slice(0, 10)).run().catch(() => {}); // counting never stops someone getting there
    if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p; }
  return new Response(null, { status: 302, headers: { location: r.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

/* /calendar/api/qr (index.js has already checked this person may manage this client's codes) */
export async function qrRoute(req, env, me, cid, H) {
  await H.init(env); await table(env);
  if (req.method === 'GET') {
    const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const [a, b, t] = await env.DB.batch([env.DB.prepare('SELECT code, name, url, live, at, look FROM qrcodes WHERE client_id=? ORDER BY at DESC').bind(cid),
      env.DB.prepare("SELECT bid, day, n FROM lclicks WHERE client_id=? AND substr(bid,1,2)='q-' AND day>=? ORDER BY day").bind(cid, since),
      env.DB.prepare("SELECT bid, SUM(n) AS n FROM lclicks WHERE client_id=? AND substr(bid,1,2)='q-' GROUP BY bid").bind(cid)]);
    const all = Object.fromEntries(t.results.map((x) => [x.bid.slice(2), x.n]));
    return H.json({ codes: a.results.map((x) => ({ ...seen(x), total: all[x.code] || 0 })), scans: b.results.map((x) => ({ code: x.bid.slice(2), day: x.day, n: x.n })) }); }
  if (req.method !== 'POST') return H.err(405, 'No');
  if (me.testing) return H.err(403, 'Testing as a client is look only');
  const b = await req.json().catch(() => ({})), who = me.designer ? 'studio' : me.email;
  const cur = b.code ? await env.DB.prepare('SELECT * FROM qrcodes WHERE code=? AND client_id=?').bind(String(b.code), cid).first() : null; if (b.code && !cur) return H.err(404, 'That code isn’t here any more. Reload the page.');
  if (b.act === 'delete') { if (!cur) return H.err(400, 'Which code?');
    await env.DB.batch([env.DB.prepare('DELETE FROM qrcodes WHERE code=? AND client_id=?').bind(cur.code, cid), env.DB.prepare('DELETE FROM lclicks WHERE client_id=? AND bid=?').bind(cid, 'q-' + cur.code)]);
    await H.logAct(env, cid, who, 'removed', 'a QR code', 0); return H.json({ ok: true }); }
  const name = clean(b.name, 80), to = qrUrl(b.url), live = b.live === false ? 0 : 1; if (!name) return H.err(400, 'Give the code a name'); if (!to) return H.err(400, 'Enter a web address, like yourshop.com/menu');
  if (new URL(to).pathname.startsWith('/q/') && new URL(to).host === new URL(req.url).host) return H.err(400, 'A code can’t point to another code'); // would send people round in circles
  const lk = b.look === undefined ? undefined : qrLook(b.look); if (lk === false) return H.err(400, 'Those colors are too close to scan. Pick a darker code or a lighter background.');
  const look = lk === undefined ? (cur ? cur.look : null) : lk && JSON.stringify(lk); // pausing a code sends no look, so it keeps the one it has
  if (cur) { await env.DB.prepare('UPDATE qrcodes SET name=?, url=?, live=?, look=? WHERE code=? AND client_id=?').bind(name, to, live, look, cur.code, cid).run(); await H.logAct(env, cid, who, 'changed', 'a QR code', 5); return H.json({ ok: true, code: cur.code }); }
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM qrcodes WHERE client_id=?').bind(cid).first(); if (n.n >= MAX) return H.err(400, `You have ${MAX} codes. Delete one you don’t use first.`);
  for (let i = 0; i < 4; i++) { const code = newCode(), r = await env.DB.prepare('INSERT OR IGNORE INTO qrcodes (code, client_id, name, url, live, at, look) VALUES (?,?,?,?,?,?,?)').bind(code, cid, name, to, live, Date.now(), look).run();
    if (r.meta.changes) { await H.logAct(env, cid, who, 'added', 'a QR code', 0); return H.json({ ok: true, code }); } }
  return H.err(500, 'Couldn’t make a code. Try again.');
}

export async function qrExport(env, cid) { await table(env); return (await env.DB.prepare('SELECT code, name, url, live, at, look FROM qrcodes WHERE client_id=? ORDER BY at').bind(cid).all()).results.map((x) => ({ ...seen(x), at: new Date(x.at).toISOString() })); }
/* delete my data: their codes, and every click and scan count (the link page's too) */
export async function qrErase(env, cid) { await table(env); await env.DB.batch([env.DB.prepare('DELETE FROM qrcodes WHERE client_id=?').bind(cid), env.DB.prepare('DELETE FROM lclicks WHERE client_id=?').bind(cid)]); }
