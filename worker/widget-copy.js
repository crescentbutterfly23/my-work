// The iPhone widget with its token already inside. The widgets page sends the token when the button is tapped and gets
// a link that works for two minutes and at most twice. Nothing is saved: the token travels sealed inside the link
// itself, and the file is put together as it is downloaded. The shared file in /widgets never holds a token.
const LIFE = 2 * 60000, enc = new TextEncoder(), dec = new TextDecoder(), FILE = '/widgets/Studio-Desk.scripting';
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = async (env) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('widget-copy|' + env.MEDIA_SECRET)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(env, token, now = Date.now()) { const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(env), enc.encode(JSON.stringify([now + LIFE, token])))); const out = new Uint8Array(12 + box.length); out.set(iv); out.set(box, 12); return b64(out); }
export async function unseal(env, code, now = Date.now()) { try { const u = un64(code), [exp, token] = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await keyOf(env), u.slice(12)))); return exp > now ? token : null; } catch { return null; } }

const crc = (u) => { let c = ~0; for (const b of u) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
/* the .scripting file is a zip that isn't compressed: read its files, fill in the token, write it again */
export function fill(zip, token) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.length), files = []; let p = 0;
  while (p + 30 < zip.length && v.getUint32(p, true) === 0x04034b50) { const size = v.getUint32(p + 18, true), n = v.getUint16(p + 26, true), at = p + 30 + n + v.getUint16(p + 28, true);
    if (v.getUint16(p + 8, true)) throw new Error('compressed'); files.push([zip.slice(p + 30, p + 30 + n), zip.slice(at, at + size)]); p = at + size; }
  let filled = 0; const parts = [], dir = []; let off = 0, dirLen = 0;
  for (const [name, raw] of files) { const text = dec.decode(raw), next = text.replace(/^const TOKEN = ""$/m, () => { filled++; return 'const TOKEN = ' + JSON.stringify(token); }), data = enc.encode(next), sum = crc(data);
    const head = (sig, extra) => { const h = new DataView(new ArrayBuffer(extra ? 46 : 30)), o = extra ? 2 : 0; h.setUint32(0, sig, true); if (extra) h.setUint16(4, 20, true); h.setUint16(4 + o, 20, true); h.setUint16(12 + o, (46 << 9) | (12 << 5) | 26, true); h.setUint32(14 + o, sum, true); h.setUint32(18 + o, data.length, true); h.setUint32(22 + o, data.length, true); h.setUint16(26 + o, name.length, true); if (extra) h.setUint32(42, off, true); return new Uint8Array(h.buffer); };
    const c = head(0x02014b50, true), l = head(0x04034b50); dir.push(c, name); dirLen += c.length + name.length; parts.push(l, name, data); off += l.length + name.length + data.length; }
  if (filled !== 2) throw new Error('token place not found');
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, dirLen, true); end.setUint32(16, off, true);
  const all = [...parts, ...dir, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of all) { out.set(x, i); i += x.length; } return out;
}

export async function widgetCopy(req, env, url, take) {
  const no = (s, error) => new Response(JSON.stringify({ error }), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  if (!env.MEDIA_SECRET) return no(503, 'Not available');
  if (url.pathname === '/f/widget') {
    if (req.method !== 'POST') return no(405, 'Not allowed');
    if (req.headers.get('origin') !== url.origin) return no(403, 'Not allowed');
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 500)); } catch {}
    if (!/^[\w.-]{16,200}$/.test(String(b.token || ''))) return no(400, 'No token');
    return new Response(JSON.stringify({ url: `${url.origin}/f/widget/${await seal(env, b.token)}/Studio-Desk.scripting` }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  const m = url.pathname.match(/^\/f\/widget\/([\w-]{40,600})\/Studio-Desk\.scripting$/), gone = () => no(410, 'This link has ended. Tap Add to Scripting again.');
  if (!m || (req.method !== 'GET' && req.method !== 'HEAD')) return no(404, 'Not found');
  const token = await unseal(env, m[1]); if (!token) return gone();
  const headers = { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="Studio-Desk.scripting"', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  if (req.method === 'HEAD') return new Response(null, { headers });
  if (!(await take(env, 'wcopy:' + m[1].slice(0, 32), 2, 0))) return gone();
  const r = await env.ASSETS.fetch(new Request(url.origin + FILE)); if (!r.ok) return no(503, 'Not available');
  return new Response(fill(new Uint8Array(await r.arrayBuffer()), token), { headers });
}
