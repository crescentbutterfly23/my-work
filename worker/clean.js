/* Makes what people send safe to keep and show. Pages in the Studio open what clients save, signed in as the studio, so nothing saved may be able to run.
   Used by index.js for everything a client writes, by the live catalog room, and by the sign-in page. Tests: tests/clean.test.mjs and tests/security.test.mjs. */

/* ---------- addresses ---------- */
const bare = (v) => String(v).replace(/[\u0000-\u0020\u007f-\u00a0\u2028\u2029]+/g, '');
/* true for an address that would run code when opened: javascript:, vbscript:, or a page written inside a data: link (pictures, sound, video and fonts are fine) */
export const runs = (v) => { const b = bare(String(v).slice(0, 400)).toLowerCase(); return /^(javascript|vbscript):/.test(b) || (/^data:/.test(b) && /^data:([a-z]+\/|[,;])/.test(b) && !/^data:(image|audio|video|font)\//.test(b)); };
/* where the sign-in page sends someone afterwards: only a page on this same site, otherwise `or` */
export function samePage(to, origin, or) { const t = String(to || ''); if (t[0] !== '/') return or;
  try { const u = new URL(t, origin), p = u.pathname + u.search + u.hash; return u.origin === origin && !/^\/[/\\]/.test(p) ? p : or; } catch (e) { return or; } }
/* a value written into a page's own <script> */
export const inScript = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/* ---------- what a client saves ---------- */
// words people type: always shown as plain text, so they stay exactly as written
const WORDS = new Set(['title', 'caption', 'text', 'name', 'notes', 'note', 'description', 'desc', 'label', 'hook', 'script', 'brief', 'message', 'body', 'copy', 'alt', 'quote', 'cta', 'hashtags', 'tags', 'firstComment', 'comment', 'feedback', 'sub', 'headline', 'subtitle', 'category', 'price', 'options', 't', 'v', 'k']);
// small settings pages use as they are (an id, a date, a size): quotes and angle brackets never belong in them
const SETTINGS = new Set(['id', 'at', 'date', 'dueAt', 'due', 'time', 'status', 'type', 'kind', 'mode', 'format', 'ratio', 'platforms', 'w', 'h', 'x', 'y', 'width', 'height', 'color', 'hex', 'size', 'clientId', 'post', 'postId', 'dur', 'order', 'n']);
const strip = (s) => (/["'<>`]/.test(s) ? s.replace(/["'<>`]/g, '') : s);
function walk(v, key, f, deep = 0) { if (deep > 40) return null; if (typeof v === 'string') return f(v, key); if (Array.isArray(v)) return v.map((x) => walk(x, key, f, deep + 1)); if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) if (k !== '__proto__') o[k] = walk(x, k, f, deep + 1); return o; } return v; }
/* links that would run code are emptied; settings lose quotes and angle brackets */
export const cleanSaved = (body) => walk(body, '', (s, k) => (WORDS.has(k) ? s : runs(s) ? '' : SETTINGS.has(k) ? strip(s) : s));

/* a print catalog: the page builder writes sizes and positions straight into the page, so everything that isn't words, a link or a drawing loses quotes and angle brackets */
const FREE = new Set(['text', 'title', 'name', 't', 'k', 'v', 'note', 'notes', 'link', 'src', 'label', 'vars', 'font']);
export function cleanCatalog(v, key = '') { const go = (x, k, deep) => { if (deep > 40) return null; if (typeof x === 'string') return k === 'svg' ? cleanDrawing(x) : FREE.has(k) ? (WORDS.has(k) || !runs(x) ? x : '') : strip(runs(x) ? '' : x);
    if (Array.isArray(x)) return k === 'rows' ? x : x.map((y) => go(y, k, deep + 1)); // rows: the client's own spreadsheet, shown as plain text; its headings can be anything
    if (x && typeof x === 'object') { const o = {}; for (const [kk, y] of Object.entries(x)) if (kk !== '__proto__') o[kk] = go(y, kk, deep + 1); return o; } return x; }; return go(v, key, 0); }

/* ---------- text with styles, and drawings ---------- */
const INLINE = new Set('b strong i em u s br span a small sup sub font div p mark'.split(' ')), INLINE_ATTR = /^(class|style|href|target|rel|title|lang|dir|color|face|size|data-e|aria-[\w-]+)$/;
const DRAW = new Set('svg g path rect circle ellipse line polyline polygon text tspan textpath defs lineargradient radialgradient stop clippath mask pattern symbol use image marker title desc style filter feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg fefuncr fegaussianblur feimage femerge femergenode femorphology feoffset fepointlight fespecularlighting fespotlight fetile feturbulence'.split(' '));
const TAG = /<(\/?)([a-z][a-z0-9]*)((?:[\s/]+[a-z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*(\/?)>/gi, ATTR = /([a-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+)))?/gi;
const okLink = (v, drawing) => { const b = bare(v), head = b.split(/[/?#]/)[0]; if (drawing) return /^#/.test(b) || /^https?:\/\//i.test(b) || /^data:image\//i.test(b) || /^\/(?!\/)/.test(b); return !head.includes('&') && (!head.includes(':') || /^(https?|mailto|tel):/i.test(head)); };
/* rebuilds the markup from a short list of allowed tags; anything else becomes plain words */
function rebuild(html, tags, attrOk, drawing) { const src = String(html || '').replace(/<!--[\s\S]*?(-->|$)/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!doctype[^>[]*(\[[\s\S]*?\])?[^>]*>/gi, '').replace(/<(script|iframe|foreignobject|object|embed|template|noscript|noembed|noframes|textarea|select|math|xmp|plaintext)\b[\s\S]*?(<\/\1\s*>|$)/gi, '').replace(/<(set|animate\w*)\b[^>]*>/gi, '');
  let out = '', at = 0, style = false; const words = (s) => (style ? s.replace(/[<&]/g, '') : s.replace(/</g, '&lt;'));
  for (const m of src.matchAll(TAG)) { out += words(src.slice(at, m.index)); at = m.index + m[0].length; const n = m[2].toLowerCase(); if (!tags.has(n)) continue; if (n === 'style') style = !m[1]; if (m[1]) { out += `</${m[2]}>`; continue; }
    let a = ''; for (const x of m[3].matchAll(ATTR)) { const k = x[1].toLowerCase(), v = x[2] ?? x[3] ?? x[4]; if (/^on/.test(k) || !attrOk(k)) continue; if (/(^|:)(href|src)$/.test(k) && !okLink(v || '', drawing)) continue; a += v === undefined ? ` ${x[1]}` : ` ${x[1]}="${v.replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`; }
    if (m[4] && n === 'style') style = false; out += `<${m[2]}${a}${m[4] ? '/' : ''}>`; }
  return out + words(src.slice(at)); }
/* wording a client suggests on their website: bold, links and line breaks stay */
export const cleanWords = (html) => rebuild(html, INLINE, (k) => INLINE_ATTR.test(k), false);
/* an SVG drawing: shapes, colours and gradients stay */
export const cleanDrawing = (svg) => rebuild(svg, DRAW, () => true, true);
