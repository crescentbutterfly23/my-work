/* Reads the PDF copy inside an Illustrator file and turns each artboard into editable layers for the Template Builder.
   Shapes keep their points, fills, outlines and gradients; text stays text when the brand has the font (outlines when it
   doesn't, with the words kept so it can become text later); pictures are picture layers; groups stay grouped.
   What has no editable match (soft masks, meshes, pattern fills) comes in as one flattened picture in the same place.

     const ai = await cbAiOpen(bytes)                          → { pages, noPdf, close() }
     const pg = await ai.page(n, { fonts: [names], upload })   → { w, h, pt, fill, fillGrad, boxes, groups, notes }
   upload(blob, name) → url. pdf.js (js/pdfjs, version 4.10) does the PDF parsing. */
import { cbFontInfo, cbFontKey } from './cb-fontfiles.mjs';
import { cbAiNoPdfText } from './cb-filetype.mjs';

const W = 1080, MAX_LAYERS = 400, MAX_JSON = 700000, MAX_FLATS = 24;
let lib = null;
const load = async () => { if (!lib) { lib = await import('/js/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = '/js/pdfjs/pdf.worker.min.mjs'; } return lib; };
const uid = () => Math.random().toString(36).slice(2, 9), r1 = (v) => Math.round(v * 10) / 10, r4 = (v) => Math.round(v * 1e4) / 1e4, r5 = (v) => Math.round(v * 1e5) / 1e5;

/* ---------- small geometry helpers ---------- */
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1e-6;
const box0 = () => [Infinity, Infinity, -Infinity, -Infinity], grow = (b, x, y) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], cut = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const empty = (b) => !(b[2] - b[0] > .01 && b[3] - b[1] > .01), holds = (a, b, t = 1) => a[0] <= b[0] + t && a[1] <= b[1] + t && a[2] >= b[2] - t && a[3] >= b[3] - t;
// the true edges of a curve, not of its handles
function curveBox(b, p, q) { grow(b, p.x, p.y); grow(b, q.x, q.y); const c1x = p.ox ?? p.x, c1y = p.oy ?? p.y, c2x = q.ix ?? q.x, c2y = q.iy ?? q.y; if (p.ox == null && q.ix == null) return;
  const at = (t, a, b1, c, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b1 + 3 * (1 - t) * t * t * c + t ** 3 * d;
  for (const [a, b1, c, d] of [[p.x, c1x, c2x, q.x], [p.y, c1y, c2y, q.y]]) { const A = -a + 3 * b1 - 3 * c + d, B = 2 * (a - 2 * b1 + c), C = b1 - a, T = []; // roots of the derivative
    if (Math.abs(A) < 1e-9) { if (Math.abs(B) > 1e-9) T.push(-C / B); } else { const D = B * B - 4 * A * C; if (D >= 0) { const s = Math.sqrt(D); T.push((-B + s) / (2 * A), (-B - s) / (2 * A)); } }
    for (const t of T) if (t > 0 && t < 1) grow(b, at(t, p.x, c1x, c2x, q.x), at(t, p.y, c1y, c2y, q.y)); } }
function boxOf(subs) { const b = box0(); for (const s of subs) { s.p.forEach((q, i) => i ? curveBox(b, s.p[i - 1], q) : grow(b, q.x, q.y)); if (s.closed && s.p.length > 1) curveBox(b, s.p[s.p.length - 1], s.p[0]); } return b; }
const isRect = (s) => { const P = s.p; if (P.length !== 4 || P.some((q) => q.ox != null || q.ix != null)) return false; const e = .05, h = (a, b) => Math.abs(a.y - b.y) < e, v = (a, b) => Math.abs(a.x - b.x) < e;
  return (h(P[0], P[1]) && v(P[1], P[2]) && h(P[2], P[3]) && v(P[3], P[0])) || (v(P[0], P[1]) && h(P[1], P[2]) && v(P[2], P[3]) && h(P[3], P[0])); };
function isEllipse(s) { const P = s.p; if (P.length !== 4 || !s.closed || P.some((q) => q.ox == null || q.ix == null)) return false; const [x0, y0, x1, y1] = boxOf([s]), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, t = Math.max(rx, ry) * .012 + .1;
  if (!P.every((q) => (Math.abs(q.x - cx) < t && Math.abs(Math.abs(q.y - cy) - ry) < t) || (Math.abs(q.y - cy) < t && Math.abs(Math.abs(q.x - cx) - rx) < t))) return false;
  return P.every((q) => Math.abs(Math.hypot((q.ox - q.x) / rx, (q.oy - q.y) / ry) - .5523) < .03); }

/* ---------- a path as the builder keeps it ---------- */
const subD = (s, x, y, sx, sy, dp) => { const X = (v) => +((v - x) * sx).toFixed(dp), Y = (v) => +((v - y) * sy).toFixed(dp), P = s.p; let d = '';
  P.forEach((q, i) => { if (!i) { d += `M${X(q.x)} ${Y(q.y)}`; return; } d += seg(P[i - 1], q); }); if (s.closed && P.length > 1) { const l = P[P.length - 1], f = P[0]; if (l.ox != null || f.ix != null) d += seg(l, f); d += 'Z'; } return d;
  function seg(a, b) { return a.ox == null && b.ix == null ? `L${X(b.x)} ${Y(b.y)}` : `C${X(a.ox ?? a.x)} ${Y(a.oy ?? a.y)} ${X(b.ix ?? b.x)} ${Y(b.iy ?? b.y)} ${X(b.x)} ${Y(b.y)}`; } };
function pathProps(subs, rule, B, filled) { const [x, y] = B, w = B[2] - B[0], h = B[3] - B[1], one = subs.length === 1 ? subs[0] : null, own = one && boxOf(subs), full = own && Math.abs(own[0] - x) < .02 && Math.abs(own[1] - y) < .02 && Math.abs(own[2] - B[2]) < .02 && Math.abs(own[3] - B[3]) < .02;
  if (one && full && one.closed && isRect(one)) return { shape: 'rect' };
  if (one && full && isEllipse(one)) return { shape: 'ellipse' };
  const ev = rule === 'evenodd' ? { rule } : {}, X = (v) => r5((v - x) / w), Y = (v) => r5((v - y) / h);
  if (one && one.p.length <= 400) return { shape: 'path', closed: one.closed || !!filled, ...ev, pts: one.p.map((q) => ({ x: X(q.x), y: Y(q.y), ...(q.ix != null ? { ix: X(q.ix), iy: Y(q.iy) } : {}), ...(q.ox != null ? { ox: X(q.ox), oy: Y(q.oy) } : {}) })) };
  return { shape: 'path', closed: !!filled, ...ev, d: subs.map((s) => subD(s, x, y, 1000 / w, 1000 / h, Math.max(w, h) > 260 ? 1 : 0)).join('') }; }
const fat = (B) => { const b = [...B]; if (b[2] - b[0] < 1) { const c = (b[0] + b[2]) / 2; b[0] = c - .5; b[2] = c + .5; } if (b[3] - b[1] < 1) { const c = (b[1] + b[3]) / 2; b[1] = c - .5; b[3] = c + .5; } return b; };

/* ---------- colours and gradients ---------- */
const hx = (v) => '#' + v.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
const colorArg = (a) => { a = a.length === 1 && Array.isArray(a[0]) ? a[0] : a; return typeof a[0] === 'string' ? a[0].slice(0, 7) : a.length === 1 ? hx([a[0] * 255, a[0] * 255, a[0] * 255]) : hx([a[0], a[1], a[2]]); };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const lerp = (S, t) => { if (t <= S[0].p) return S[0].c; for (let i = 1; i < S.length; i++) if (t <= S[i].p) { const a = S[i - 1], b = S[i], k = b.p === a.p ? 1 : (t - a.p) / (b.p - a.p), A = rgb(a.c), Z = rgb(b.c); return hx(A.map((v, j) => v + (Z[j] - v) * k)); } return S[S.length - 1].c; };
function thin(S) { // pdf.js samples a gradient many times: keep only the stops that change something
  const need = new Set([0, S.length - 1]); (function go(a, b) { if (b - a < 2) return; let worst = 0, wi = -1; for (let i = a + 1; i < b; i++) { const g = rgb(lerp([S[a], S[b]], S[i].p)), c = rgb(S[i].c), d = Math.max(...g.map((v, j) => Math.abs(v - c[j]))); if (d > worst) { worst = d; wi = i; } } if (worst > 3) { need.add(wi); go(a, wi); go(wi, b); } })(0, S.length - 1);
  return S.filter((_, i) => need.has(i)); }
// a PDF gradient, placed by matrix M, as the builder's {type, angle, stops} over box B; null when the builder can't draw it
function gradOf(ir, M, B) { if (!ir || ir[0] !== 'RadialAxial') return null; const [, type, , cs, p0, p1, r0, rad] = ir, w = B[2] - B[0], h = B[3] - B[1];
  if (!cs || !cs.length || cs.some((s) => !/^#[0-9a-f]{6}$/i.test(s[1]))) return null; // see-through ends
  const S = thin(cs.map(([p, c]) => ({ p, c })));
  if (type === 'axial') { const a = ap(M, ...p0), b = ap(M, ...p1), dx = p1[0] - p0[0], dy = p1[1] - p0[1], iso = [M[0] * -dy + M[2] * dx, M[1] * -dy + M[3] * dx], il = Math.hypot(...iso); if (!il) return null;
    let n = [-iso[1] / il, iso[0] / il]; let reach = (b[0] - a[0]) * n[0] + (b[1] - a[1]) * n[1]; if (reach < 0) { n = [-n[0], -n[1]]; reach = -reach; } if (reach < 1e-6) return null;
    const L = Math.abs(w * n[0]) + Math.abs(h * n[1]), c = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], t = (s) => ((c[0] + n[0] * L * (s - .5) - a[0]) * n[0] + (c[1] + n[1] * L * (s - .5) - a[1]) * n[1]) / reach, t0 = t(0), t1 = t(1);
    const out = [{ c: lerp(S, t0), p: 0 }, ...S.filter((s) => s.p > t0 && s.p < t1).map((s) => ({ c: s.c, p: r1((s.p - t0) / (t1 - t0) * 100) })), { c: lerp(S, t1), p: 100 }];
    return { type: 'linear', angle: r1((Math.atan2(n[1], n[0]) * 180 / Math.PI + 90 + 360) % 360), stops: out }; }
  if (type === 'radial') { const k = scaleOf(M), sx = Math.hypot(M[0], M[1]), sy = Math.hypot(M[2], M[3]); let R = rad, r = r0, c0 = p0, c1 = p1, flip = false; if (r > R) { [R, r] = [r, R]; [c0, c1] = [c1, c0]; flip = true; }
    if (!R || Math.abs(sx - sy) > sx * .03 || Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > R * .05) return null; // an oval or off-centre glow
    const c = ap(M, ...c1), half = Math.hypot(w, h) / 2, k0 = r / R, st = S.map((s) => { const p = flip ? 1 - s.p : s.p; return { c: s.c, p: r1((k0 + p * (1 - k0)) * 100) }; }).sort((a, b) => a.p - b.p);
    return { type: 'radial', angle: 180, stops: st.length > 1 ? st : [st[0], { ...st[0], p: 100 }], cx: r4((c[0] - B[0]) / w), cy: r4((c[1] - B[1]) / h), r: r4(R * k / half) }; }
  return null; }

/* ---------- opening a file ---------- */
export async function cbAiOpen(bytes) { const L = await load(); let doc;
  if (!/%PDF-/.test(String.fromCharCode(...bytes.subarray(0, 1024)))) return { pages: 0, noPdf: true, close() {} }; // an old, PostScript-only .ai
  try { doc = await L.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, fontExtraProperties: true, verbosity: 0 }).promise; } // slice: pdf.js takes the memory over
  catch (e) { if (e && e.name === 'PasswordException') throw new Error('This file is locked with a password. Save it again without one.'); throw new Error('This file is damaged or isn’t complete, so it can’t be read. Save it again from Illustrator.'); }
  const first = await doc.getPage(1), words = (await first.getTextContent()).items.map((i) => i.str || '').join(' ');
  return { pages: doc.numPages, noPdf: doc.numPages === 1 && cbAiNoPdfText(words), page: (n, o) => readPage(L, doc, n, o || {}), close: () => doc.destroy() }; }

const PATHS = new Set(['stroke', 'closeStroke', 'fill', 'eoFill', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke']);
const PICS = new Set(['paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintImageMaskXObjectGroup', 'paintInlineImageXObjectGroup', 'paintImageXObjectRepeat', 'paintImageMaskXObjectRepeat', 'paintSolidColorImageMask']);

/* ---------- step 1: walk the page's drawing commands into a flat list of items ---------- */
async function walk(L, doc, page, vp) {
  const list = await page.getOperatorList(), names = {}; for (const [k, v] of Object.entries(L.OPS)) names[v] = k;
  const oc = await doc.getOptionalContentConfig().catch(() => null), get = (id) => new Promise((ok) => { const S = String(id).startsWith('g_') ? page.commonObjs : page.objs; try { S.get(id, ok); } catch (e) { ok(null); } });
  const items = [], notes = { hidden: new Set(), layers: new Set() }, stack = [], groups = [], frames = [], marks = []; let bases = [vp.transform.slice()], path = [], pend = null, mask = null, maskDepth = 0, maskAt = 0, bt = 0, fid = 0, tm = null, lx = 0, ly = 0, tx = 0, ty = 0;
  let S = { m: vp.transform.slice(), fill: { c: '#000000' }, stroke: { c: '#000000' }, lw: 1, cap: 0, join: 0, dash: null, fa: 1, sa: 1, bm: 'source-over', mask: null, clips: [], font: null, size: 0, cs: 0, ws: 0, hs: 1, lead: 0, rise: 0, tr: 0 };
  const save = () => { stack.push(S); S = { ...S }; frames.push({ id: ++fid, kind: 'q' }); }, restore = () => { if (!stack.length) return; S = stack.pop(); frames.pop(); };
  const page0 = [0, 0, vp.width, vp.height], hidden = () => marks.some((m) => m.hidden);
  const add = (it) => { if (maskDepth || hidden()) return; items.push({ ...it, m: S.m, fa: S.fa, sa: S.sa, bm: S.bm, mask: S.mask, clips: S.clips, frames: [...marks.filter((x) => x.name), ...frames.filter((f) => f.keep)] }); };
  const endPath = () => { if (pend && path.length) { const c = { subs: path, rule: pend, box: boxOf(path) }; c.rect = path.length === 1 && isRect(path[0]); S.clips = [...S.clips, c]; const f = frames[frames.length - 1]; if (f && !(c.rect && holds(c.box, page0))) f.keep = true; } pend = null; path = []; };
  const spec = (a) => a[0] === 'Shading' ? { sh: a[1], pm: mul(bases[bases.length - 1], a[2] || [1, 0, 0, 1, 0, 0]) } : { tile: true };
  for (let i = 0; i < list.fnArray.length; i++) { const op = names[list.fnArray[i]], a = list.argsArray[i] || [];
    if (op === 'save') save(); else if (op === 'restore') restore(); else if (op === 'transform') S.m = mul(S.m, a.length === 1 ? a[0] : a);
    else if (op === 'setLineWidth') S.lw = a[0]; else if (op === 'setLineCap') S.cap = a[0]; else if (op === 'setLineJoin') S.join = a[0]; else if (op === 'setDash') S.dash = a[0] && a[0].length ? [...a[0]] : null;
    else if (op === 'setGState') { for (const [k, v] of a[0]) { if (k === 'LW') S.lw = v; else if (k === 'LC') S.cap = v; else if (k === 'LJ') S.join = v; else if (k === 'D') S.dash = v[0] && v[0].length ? [...v[0]] : null; else if (k === 'ca') S.fa = v; else if (k === 'CA') S.sa = v; else if (k === 'BM') S.bm = v; else if (k === 'SMask') S.mask = v ? mask : null; else if (k === 'Font') { S.font = v[0]; S.size = v[1]; } } }
    else if (/^setFill(RGB|CMYK)?Color$|^setFillGray$/.test(op)) S.fill = { c: colorArg(a) }; else if (/^setStroke(RGB|CMYK)?Color$|^setStrokeGray$/.test(op)) S.stroke = { c: colorArg(a) };
    else if (op === 'setFillColorN') S.fill = spec(a); else if (op === 'setStrokeColorN') S.stroke = spec(a); else if (op === 'setFillTransparent') S.fill = null; else if (op === 'setStrokeTransparent') S.stroke = null;
    else if (op === 'constructPath') { let k = 0; const c = a[1], P = (x, y) => { const q = ap(S.m, x, y); return { x: q[0], y: q[1] }; }; let cur = path[path.length - 1];
      for (const o0 of a[0]) { const o = names[o0]; if (cur && cur.closed && o !== 'moveTo' && o !== 'rectangle') { cur = { p: [{ x: cur.p[0].x, y: cur.p[0].y }] }; path.push(cur); }
        if (o === 'moveTo') { cur = { p: [P(c[k], c[k + 1])] }; k += 2; path.push(cur); }
        else if (o === 'lineTo') { cur.p.push(P(c[k], c[k + 1])); k += 2; }
        else if (o === 'curveTo' || o === 'curveTo2' || o === 'curveTo3') { const l = cur.p[cur.p.length - 1], n3 = o === 'curveTo'; let c1, c2, e; if (n3) { c1 = P(c[k], c[k + 1]); c2 = P(c[k + 2], c[k + 3]); e = P(c[k + 4], c[k + 5]); k += 6; } else if (o === 'curveTo2') { c1 = l; c2 = P(c[k], c[k + 1]); e = P(c[k + 2], c[k + 3]); k += 4; } else { c1 = P(c[k], c[k + 1]); e = P(c[k + 2], c[k + 3]); c2 = e; k += 4; }
          l.ox = c1.x; l.oy = c1.y; e.ix = c2.x; e.iy = c2.y; cur.p.push(e); }
        else if (o === 'rectangle') { const [x, y, w, h] = [c[k], c[k + 1], c[k + 2], c[k + 3]]; k += 4; path.push({ p: [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], closed: true }); cur = path[path.length - 1]; }
        else if (o === 'closePath' && cur) { cur.closed = true; const f = cur.p[0], l = cur.p[cur.p.length - 1]; if (cur.p.length > 1 && Math.hypot(f.x - l.x, f.y - l.y) < .02) { cur.p.pop(); if (l.ix != null) { f.ix = l.ix; f.iy = l.iy; } } } } }
    else if (op === 'clip') pend = 'nonzero'; else if (op === 'eoClip') pend = 'evenodd'; else if (op === 'endPath') endPath();
    else if (PATHS.has(op)) { if (/^close/.test(op) && path.length) path[path.length - 1].closed = true; const f = /fill/i.test(op) ? S.fill : null, s = /stroke/i.test(op) ? S.stroke : null, k = path.filter((q) => q.p.length > 1);
      if (k.length && (f || s)) add({ k: 'path', op: i, subs: k, rule: /eo/i.test(op) ? 'evenodd' : 'nonzero', fill: f, stroke: s, lw: S.lw * scaleOf(S.m), cap: S.cap, join: S.join, dash: S.dash && S.dash.map((v) => r1(v * scaleOf(S.m))) }); endPath(); }
    else if (op === 'shadingFill') add({ k: 'shade', op: i, fill: { sh: a[0], pm: S.m } });
    else if (op === 'paintImageXObject') add({ k: 'image', op: i, id: a[0] }); else if (op === 'paintInlineImageXObject') add({ k: 'image', op: i, data: a[0] }); else if (PICS.has(op)) add({ k: 'flat', ops: [[i, i]], why: 'pattern' });
    else if (op === 'beginText') { bt++; tm = [1, 0, 0, 1, 0, 0]; lx = ly = tx = ty = 0; } else if (op === 'setFont') { S.font = a[0]; S.size = a[1]; } else if (op === 'setCharSpacing') S.cs = a[0]; else if (op === 'setWordSpacing') S.ws = a[0]; else if (op === 'setHScale') S.hs = a[0] / 100; else if (op === 'setLeading') S.lead = -a[0]; else if (op === 'setTextRise') S.rise = a[0]; else if (op === 'setTextRenderingMode') S.tr = a[0];
    else if (op === 'setTextMatrix') { tm = a.length === 1 ? [...a[0]] : [...a]; lx = ly = tx = ty = 0; } else if (op === 'moveText') { tx = lx += a[0]; ty = ly += a[1]; } else if (op === 'setLeadingMoveText') { S.lead = a[1]; tx = lx += a[0]; ty = ly += a[1]; } else if (op === 'nextLine') { tx = lx; ty = ly += S.lead; }
    else if (op === 'showText' || op === 'showSpacedText') { const f = await get(S.font); if (!f || !tm) continue; const fm = (f.fontMatrix || [.001])[0] * S.size, x0 = tx, g = []; let s = ''; 
      for (const q of a[0]) { if (typeof q === 'number') { if (q < -180 && s && !/\s$/.test(s)) s += ' '; tx -= q * S.size / 1000 * S.hs; continue; } if (!q) continue; if ((q.unicode || '').trim() || !q.unicode) g.push({ c: q.fontChar, x: tx }); s += q.unicode || ''; tx += (q.width * fm + S.cs + (q.isSpace ? S.ws : 0)) * S.hs; }
      const M = mul(S.m, tm), p = ap(M, x0, ty + S.rise), e = ap(M, tx, ty + S.rise), sy = Math.hypot(M[2], M[3]), sx = Math.hypot(M[0], M[1]);
      if (S.tr !== 3 && (g.length || s)) add({ k: f.isType3Font || S.tr > 3 ? 'flat' : 'text', ops: [[i, i]], why: 'text', op: i, bt, str: s, glyphs: g, M, gy: ty + S.rise, x: p[0], y: p[1], w: Math.hypot(e[0] - p[0], e[1] - p[1]), ang: Math.atan2(M[1], M[0]), size: S.size * sy, fsize: S.size, h0: S.hs, hs: S.hs * sx / sy, skew: Math.abs(M[0] * M[2] + M[1] * M[3]) > sx * sy * .02 || M[0] * M[3] - M[1] * M[2] > 0, ls: S.cs / (S.size || 1), font: f, fill: S.tr === 1 ? null : S.fill, stroke: S.tr === 1 || S.tr === 2 ? S.stroke : null, lw: S.lw * scaleOf(S.m) }); }
    else if (op === 'beginMarkedContentProps' || op === 'beginMarkedContent') { const g = a[0] === 'OC' && a[1] && a[1].id && oc && oc.getGroup(a[1].id), m = {}; if (a[0] === 'OC' && oc && a[1] && !oc.isVisible(a[1])) { m.hidden = true; notes.hidden.add((g && g.name) || a[1].id); } if (g && g.name) { m.name = g.name; m.kind = 'layer'; m.id = 'L' + a[1].id; if (!m.hidden) notes.layers.add(g.name); } marks.push(m); }
    else if (op === 'endMarkedContent') marks.pop();
    else if (op === 'paintFormXObjectBegin') { save(); if (a[0]) S.m = mul(S.m, a[0]); bases.push(S.m); if (a[1]) { path = [{ p: [[0, 1], [2, 1], [2, 3], [0, 3]].map(([x, y]) => { const q = ap(S.m, a[1][x], a[1][y]); return { x: q[0], y: q[1] }; }), closed: true }]; pend = 'nonzero'; endPath(); } frames[frames.length - 1].keep = true; }
    else if (op === 'paintFormXObjectEnd') { restore(); if (bases.length > 1) bases.pop(); }
    else if (op === 'beginGroup') { if (a[0] && a[0].smask) { if (!maskDepth) maskAt = i; maskDepth++; groups.push({ smask: true }); save(); S.mask = null; continue; }
      groups.push({ at: i, n: items.length, outer: S, off: !!maskDepth }); save(); frames[frames.length - 1].keep = true; S.fa = S.sa = 1; S.bm = 'source-over'; S.mask = null; }
    else if (op === 'endGroup') { const g = groups.pop(); restore(); if (!g) continue; if (g.smask) { if (!--maskDepth) mask = [maskAt, i]; continue; }
      const o = g.outer, sub = g.off ? [] : items.slice(g.n); if (!sub.length || (o.fa >= .999 && o.bm === 'source-over' && !o.mask)) continue;
      if (sub.length === 1 && !o.mask && !sub[0].mask && (sub[0].bm === 'source-over' || o.bm === 'source-over')) { const t = sub[0]; t.fa *= o.fa; t.sa *= o.fa; if (o.bm !== 'source-over') t.bm = o.bm; continue; }
      items.length = g.n; items.push({ k: 'flat', ops: [[g.at, i], ...(o.mask ? [o.mask] : [])], why: 'mask', baked: true, bm: o.bm, fa: 1, clips: o.clips, frames: sub[0].frames.slice(0, -1) }); }
  }
  return { items, notes, get, list, names }; }

/* ---------- flattened pieces: draw the page again with only some of its commands switched on ---------- */
function flattener(L, page, list, names) { const S = 2, vp = page.getViewport({ scale: S * W / page.getViewport({ scale: 1 }).width }), mk = () => { const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height); return c; };
  const draw = (c) => { const t = page.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: vp, background: 'rgba(0,0,0,0)' });
    for (const st of page._intentStates.values()) for (const r of st.renderTasks || []) r._useRequestAnimationFrame = false; return t.promise; }; // don't wait for the screen to repaint: keeps going when the tab is in the background
   let state = null;
  return async (ops) => { if (!state) { await draw(mk()); state = [...page._intentStates.values()].find((s) => s.displayReadyCapability && s.operatorList && s.operatorList.lastChunk); if (!state) throw new Error('This file’s effects couldn’t be drawn.'); }
    const on = (i) => ops.some(([a, b]) => i >= a && i <= b), fn = [], ar = [];
    list.fnArray.forEach((f, i) => { const n = names[f], paint = PATHS.has(n) || PICS.has(n) || n === 'shadingFill' || n === 'showText'; if (!paint || on(i)) { fn.push(f); ar.push(list.argsArray[i]); } else if (PATHS.has(n)) { fn.push(L.OPS.endPath); ar.push([]); } else { fn.push(L.OPS.dependency); ar.push([]); } });
    state.operatorList = { fnArray: fn, argsArray: ar, lastChunk: true, separateAnnots: null };
    const c = mk(), x = c.getContext('2d', { willReadFrequently: true }); await draw(c); const d = x.getImageData(0, 0, c.width, c.height).data, b = box0();
    for (let y = 0, i = 3; y < c.height; y++) for (let q = 0; q < c.width; q++, i += 4) if (d[i] > 2) grow(b, q, y); if (b[2] < b[0]) return null;
    const w = b[2] - b[0] + 1, h = b[3] - b[1] + 1, o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(c, -b[0], -b[1]);
    return { blob: await new Promise((r) => o.toBlob(r, 'image/png')), box: [b[0] / S, b[1] / S, (b[2] + 1) / S, (b[3] + 1) / S] }; }; }

/* ---------- pictures ---------- */
function imageCanvas(o) { const src = o.bitmap || (o.data && o.data.close ? o.data : null), w = o.width, h = o.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
  if (src) x.drawImage(src, 0, 0); else if (o.data) { const im = x.createImageData(w, h), D = im.data, d = o.data; if (o.kind === 3 || d.length === w * h * 4) D.set(d.subarray(0, D.length)); else if (o.kind === 2) for (let i = 0, j = 0; j < D.length; i += 3, j += 4) { D[j] = d[i]; D[j + 1] = d[i + 1]; D[j + 2] = d[i + 2]; D[j + 3] = 255; } else { const row = (w + 7) >> 3; for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const v = d[y * row + (q >> 3)] >> (7 - (q & 7)) & 1 ? 255 : 0, j = (y * w + q) * 4; D[j] = D[j + 1] = D[j + 2] = v; D[j + 3] = 255; } } x.putImageData(im, 0, 0); } else return null; return c; }
async function pictureBlob(c, w, h) { const k = Math.min(1, 2400 / Math.max(w, h)), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(w * k)); o.height = Math.max(1, Math.round(h * k)); const x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height);
  const d = x.getImageData(0, 0, o.width, o.height).data; let see = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { see = true; break; } return new Promise((r) => o.toBlob(r, see ? 'image/png' : 'image/jpeg', .92)); }

/* ---------- step 2: items → layers ---------- */
async function readPage(L, doc, n, o) {
  const page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: W / v1.width }), H = Math.max(1, Math.round(vp.height)), P = [0, 0, W, H];
  const { items, notes, get, list, names } = await walk(L, doc, page, vp), flat = flattener(L, page, list, names), up = o.upload, out = [], cache = {};
  const note = { layers: 0, text: 0, outlined: 0, pictures: 0, flattened: {}, fonts: new Set(), hidden: [...notes.hidden], outside: 0, simplified: 0 }, avail = new Map([...(o.fonts || []), 'Arial', 'Helvetica', 'Georgia', 'Times New Roman', 'Courier New', 'Verdana'].map((f) => [cbFontKey(f), f]));
  avail.set('times', 'Times New Roman'); avail.set('timesnewroman', 'Times New Roman'); avail.set('courier', 'Courier New');
  const pos = (B) => ({ x: r5(B[0] / W), y: r5(B[1] / H), w: r5((B[2] - B[0]) / W), h: r5((B[3] - B[1]) / H) });
  const look = (it, a) => ({ ...(a < .999 ? { opacity: r4(a) } : {}), ...(it.bm && it.bm !== 'source-over' ? { blend: it.bm } : {}) });
  const put = (it, b) => { out.push({ it, b: { id: uid(), fixed: b.type === 'text' ? true : undefined, pin: true, ...b } }); };
  const toFlat = (it, why) => { it.flat = true; it.why = why; it.ops = it.ops || [[it.op, it.op]]; if (it.mask) it.ops = [...it.ops, it.mask]; it.k = 'flat'; };
  // what a clip leaves of box B: { gone } | { box, rect: cut to a box, shapes: [clip paths] }
  const clipOf = (it, B) => { let rect = null; const shapes = [], seen = cut(B, P); for (const c of it.clips || []) { if (empty(cut(fat(seen), fat(c.box)))) return { gone: true }; if (c.rect) { if (!holds(c.box, seen)) rect = rect ? cut(rect, c.box) : c.box; } else if (!shapes.some((q) => q.subs === c.subs)) shapes.push(c); } if (rect && empty(cut(rect, B))) return { gone: true }; return { rect, shapes }; };
  const paint = async (f, B) => { if (!f) return null; if (f.c) return { fill: f.c }; if (f.tile) return null; const ir = cache[f.sh] = cache[f.sh] || await get(f.sh), g = gradOf(ir, f.pm, B); return g ? { fill: g.stops[0].c, fillGrad: g } : null; };
  const rectSubs = (b) => [{ p: [{ x: b[0], y: b[1] }, { x: b[2], y: b[1] }, { x: b[2], y: b[3] }, { x: b[0], y: b[3] }], closed: true }];
  // a region made of several outlines that all have to hold: one path, or a combined shape
  const region = (parts) => { let B = parts.map((q) => q.box).reduce(cut); if (empty(B)) return null; B = fat(B); const rest = parts.filter((q) => !(q.rect && holds(q.box, B, .05))); if (!rest.length) return { B, props: { shape: 'rect' } };
    if (rest.length === 1 && holds(B, rest[0].box, .05)) return { B, props: pathProps(rest[0].subs, rest[0].rule, B, true) };
    return { B, props: { shape: 'compound', op: 'intersect', parts: rest.map((q) => { const b = fat(q.box); return { kind: 'shape', ...pathProps(q.subs, q.rule, b, true), x: r5((b[0] - B[0]) / (B[2] - B[0])), y: r5((b[1] - B[1]) / (B[3] - B[1])), w: r5((b[2] - b[0]) / (B[2] - B[0])), h: r5((b[3] - b[1]) / (B[3] - B[1])) }; }) } }; };

  let T = { fill: '#ffffff' }, first = true, textRun = [];
  const flushText = async () => { if (textRun.length) { const R = textRun; textRun = []; await texts(R); } };
  for (const it of items) { if (it.k !== 'text') await flushText();
    if (it.k === 'text') { const b = [it.x - it.size, it.y - it.size, it.x + it.w + it.size, it.y + it.size], c = it.ang ? {} : clipOf(it, [it.x, it.y - it.size * .7, it.x + it.w, it.y]); if (c.gone) { note.outside++; continue; } if (!it.ang && empty(cut(b, P))) { note.outside++; continue; }
      if (it.mask) toFlat(it, 'mask'); else if ((c.shapes || []).length || c.rect) toFlat(it, 'clip'); else if (it.stroke && !it.stroke.c) toFlat(it, 'stroke'); if (it.flat) { await flushText(); out.push({ it }); } else textRun.push(it); continue; }
    if (it.k === 'flat') { if (it.mask) it.ops = [...it.ops, it.mask]; out.push({ it }); first = false; continue; }
    if (it.k === 'path') { const B0 = boxOf(it.subs), half = it.stroke ? it.lw / 2 : 0, seen = [B0[0] - half, B0[1] - half, B0[2] + half, B0[3] + half]; if (empty(cut(fat(seen), P))) { note.outside++; continue; } const c = clipOf(it, B0); if (c.gone) { note.outside++; continue; }
      if (it.mask) { toFlat(it, 'mask'); out.push({ it }); continue; } if (it.stroke && !it.stroke.c) { toFlat(it, 'stroke'); out.push({ it }); continue; }
      const me = { subs: it.subs, rule: it.rule, box: B0, rect: it.subs.length === 1 && isRect(it.subs[0]) }, clipped = c.rect || c.shapes.length;
      if (clipped && it.stroke) { toFlat(it, 'clip'); out.push({ it }); continue; }
      const R = clipped ? region([me, ...(c.rect ? [{ subs: rectSubs(c.rect), rule: 'nonzero', box: c.rect, rect: true }] : []), ...c.shapes]) : { B: fat(B0), props: pathProps(it.subs, it.rule, fat(B0), !!it.fill && !(it.stroke && it.subs.some((s) => !s.closed))) }; if (!R) continue;
      const f = await paint(it.fill, R.B); if (it.fill && !f) { toFlat(it, it.fill.tile ? 'pattern' : 'mesh'); out.push({ it }); continue; }
      // a plain box behind everything is the page's background, not a layer
      if (first && f && !it.stroke && R.props.shape === 'rect' && holds(R.B, P, 1.5) && it.fa > .999 && it.bm === 'source-over') { T = { fill: f.fill, ...(f.fillGrad ? { fillGrad: (await paint(it.fill, P)).fillGrad } : {}) }; first = false; continue; } first = false;
      put(it, { type: 'shape', ...R.props, ...(f || { fill: 'none' }), ...(it.stroke ? { stroke: it.stroke.c, sw: Math.max(.25, Math.round(it.lw * 100) / 100), ...(it.cap !== 1 ? { cap: it.cap === 2 ? 'square' : 'butt' } : {}), ...(it.join !== 1 ? { join: it.join === 2 ? 'bevel' : 'miter' } : {}), ...(it.dash ? { dash: it.dash } : {}) } : { stroke: 'none', sw: 0 }), ...pos(R.B), ...look(it, it.fill ? it.fa : it.sa) }); continue; }
    first = false;
    if (it.k === 'shade') { const c = clipOf(it, P); if (c.gone) continue; if (it.mask) { toFlat(it, 'mask'); out.push({ it }); continue; } const R = region([{ subs: rectSubs(P), rule: 'nonzero', box: P, rect: true }, ...(c.rect ? [{ subs: rectSubs(c.rect), rule: 'nonzero', box: c.rect, rect: true }] : []), ...c.shapes.map((s) => ({ ...s, box: s.box }))]); if (!R) continue;
      const f = await paint(it.fill, R.B); if (!f) { toFlat(it, 'mesh'); out.push({ it }); continue; } if (!out.length && T.fill === '#ffffff' && R.props.shape === 'rect' && holds(R.B, P, 1.5) && it.fa > .999) { T = f; continue; }
      put(it, { type: 'shape', ...R.props, ...f, stroke: 'none', sw: 0, ...pos(R.B), ...look(it, it.fa) }); continue; }
    if (it.k === 'image') { const m = it.m, TL = ap(m, 0, 1), TR = ap(m, 1, 1), BL = ap(m, 0, 0), ux = [TR[0] - TL[0], TR[1] - TL[1]], uy = [BL[0] - TL[0], BL[1] - TL[1]], w = Math.hypot(...ux), h = Math.hypot(...uy), sk = Math.abs(ux[0] * uy[0] + ux[1] * uy[1]) > w * h * .02, neg = ux[0] * uy[1] - ux[1] * uy[0] < 0, ang = Math.atan2(ux[1], ux[0]) * 180 / Math.PI, cx = (TR[0] + BL[0]) / 2, cy = (TR[1] + BL[1]) / 2;
      const bb = box0(); for (const q of [[0, 0], [1, 0], [0, 1], [1, 1]]) grow(bb, ...ap(m, ...q)); if (w < .5 || h < .5) continue; const c = clipOf(it, bb); if (c.gone || empty(cut(bb, P))) { note.outside++; continue; } const turned = Math.abs(ang) > .05 && Math.abs(Math.abs(ang) - 180) > .05;
      if (it.mask || sk || (turned && (c.rect || c.shapes.length)) || c.shapes.length > 1) { toFlat(it, it.mask ? 'mask' : 'clip'); out.push({ it }); continue; }
      const ob = it.data || await get(it.id), key = (it.id || 'i' + it.op) + '|' + Math.round(w / h * 50); if (!ob) continue; // the picture at the shape it's drawn in, so it never looks squashed
      if (!cache[key]) { const cv = imageCanvas(ob); if (!cv) { toFlat(it, 'clip'); out.push({ it }); continue; } const same = Math.abs(cv.width / cv.height - w / h) < .01 * w / h, iw = same || cv.width / cv.height > w / h ? cv.width : cv.height * w / h, ih = same ? cv.height : iw * h / w; const url = await up(await pictureBlob(cv, iw, ih), 'picture'); cache[key] = { url, ar: iw / ih }; }
      const { url } = cache[key], flips = { ...(neg ? { flipY: true } : {}) }; note.pictures++;
      if (c.shapes.length) { const s = c.shapes[0], R = region([{ subs: rectSubs(bb), rule: 'nonzero', box: bb, rect: true }, ...(c.rect ? [{ subs: rectSubs(c.rect), rule: 'nonzero', box: c.rect, rect: true }] : []), s]); if (!R) continue;
        if (R.props.shape === 'compound' || neg || Math.abs(ang) > 90) { note.pictures--; toFlat(it, 'clip'); out.push({ it }); continue; }
        const bw = R.B[2] - R.B[0], bh = R.B[3] - R.B[1], z = w / (w / h * Math.max(bw / (w / h), bh)); // a picture inside a shape: still movable and zoomable with the builder's own controls
        put(it, { type: 'shape', ...R.props, fill: 'none', stroke: 'none', sw: 0, mask: url, maskZ: r5(z), maskX: w - bw > .5 ? r5((bb[0] - R.B[0]) / (bw - w)) : .5, maskY: h - bh > .5 ? r5((bb[1] - R.B[1]) / (bh - h)) : .5, ...pos(R.B), ...look(it, it.fa) }); continue; }
      const half = Math.abs(Math.abs(ang) - 180) < .05, B = c.rect ? cut(bb, c.rect) : [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; let crop; if (c.rect) { crop = { x: (B[0] - bb[0]) / w, y: (B[1] - bb[1]) / h, w: (B[2] - B[0]) / w, h: (B[3] - B[1]) / h }; if (half) crop.x = 1 - crop.x - crop.w; if (half !== neg) crop.y = 1 - crop.y - crop.h; for (const k in crop) crop[k] = r5(crop[k]); }
      put(it, { type: 'image', url, fit: 'cover', ...flips, ...(turned ? { rot: r1(ang) } : half ? { rot: 180 } : {}), ...(crop ? { crop } : {}), ...pos(B), ...look(it, it.fa) }); } }
  await flushText();

  /* text: runs → lines → blocks, then a text layer (font known) or outlines that remember their words */
  async function texts(R) { const lines = [], U = (r, x, y) => [x * Math.cos(r.ang) + y * Math.sin(r.ang), -x * Math.sin(r.ang) + y * Math.cos(r.ang)], sig = (r) => [r.font.name, r.size.toFixed(1), JSON.stringify(r.fill), JSON.stringify(r.stroke), r.ang.toFixed(3), r.fa, r.bm, r.bt, r.hs.toFixed(2), (r.frames[r.frames.length - 1] || {}).id].join('|');
    for (const r of R) { const [u, v] = U(r, r.x, r.y), l = lines[lines.length - 1], s = sig(r); if (l && l.s === s && Math.abs(l.v - v) < r.size * .1 && u - l.u - l.w > -.3 * r.size && u - l.u - l.w < 1.5 * r.size) { l.str += (u - l.u - l.w > .18 * r.size && !/\s$/.test(l.str) && !/^\s/.test(r.str) ? ' ' : '') + r.str; l.w = u + r.w - l.u; l.runs.push(r); } else if (r.str.trim() || (l && l.s === s)) lines.push({ s, u, v, w: r.w, str: r.str, runs: [r] }); }
    const blocks = []; for (const l of lines) { if (!l.str.trim()) continue; const trail = l.str.length - l.str.trimEnd().length; if (trail) { const r = l.runs[l.runs.length - 1]; l.w -= Math.min(l.w * .5, trail * r.size * .25); } l.str = l.str.trim(); const b = blocks[blocks.length - 1], z = l.runs[0].size;
      if (b && b.s === l.s) { const p = b.lines[b.lines.length - 1], d = l.v - p.v, a = Math.abs(l.u - p.u) < z * .15 ? 'left' : Math.abs(l.u + l.w / 2 - p.u - p.w / 2) < z * .2 ? 'center' : Math.abs(l.u + l.w - p.u - p.w) < z * .2 ? 'right' : ''; if (d > z * .6 && d < z * 2.2 && a && (!b.al || b.al === a) && (!b.lead || Math.abs(d - b.lead) < z * .06)) { b.al = a; b.lead = b.lead || d; b.lines.push(l); continue; } }
      blocks.push({ s: l.s, lines: [l], al: '', lead: 0 }); }
    for (const b of blocks) { const r = b.lines[0].runs[0], z = r.size, i = cbFontInfo(r.font.name), fam = avail.get(cbFontKey(i.family)), al = b.al || 'left', lh = b.lead || z * 1.2, str = b.lines.map((l) => l.str).join('\n'), slack = z * .06 + 1.5;
      let u0 = Math.min(...b.lines.map((l) => l.u)), u1 = Math.max(...b.lines.map((l) => l.u + l.w)); if (al !== 'right') u1 += slack; if (al !== 'left') u0 -= slack; const v0 = b.lines[0].v - lh / 2 - z * .35, bw = u1 - u0, bh = lh * b.lines.length, cu = (u0 + u1) / 2, cv = (v0 + v0 + bh) / 2, X = cu * Math.cos(r.ang) - cv * Math.sin(r.ang), Y = cu * Math.sin(r.ang) + cv * Math.cos(r.ang), deg = r1(r.ang * 180 / Math.PI);
      const named = i.weight !== 400 ? i.weight : r.font.black ? 900 : r.font.bold ? 700 : 400, tb = { type: 'text', label: str.replace(/\s+/g, ' ').slice(0, 24), ph: str, sample: str, resize: 'width', font: fam || i.family, size: r1(z), weight: named, italic: i.italic || !!r.font.italic || undefined, color: (r.fill && r.fill.c) || '#000000', align: al, valign: 'top', lhPx: r1(lh), ...(Math.abs(r.ls) > .001 ? { ls: r1(r.ls * 100) } : {}), ...pos([X - bw / 2, Y - bh / 2, X + bw / 2, Y + bh / 2]), ...(deg ? { rot: deg } : {}), ...look(r, r.fa) };
      const words = str.replace(/\s/g, ''), readable = words && !/[\uE000-\uF8FF\uFFFD\0]/.test(words), plain = r.fill && r.fill.c && !r.stroke && Math.abs(r.hs - 1) < .02 && !r.skew && !/[*{]/.test(str);
      if (fam && readable && plain) { note.text++; put(r, tb); continue; }
      const subs = []; for (const l of b.lines) for (const q of l.runs) for (const g of q.glyphs) subs.push(...glyph(page, q, g)); if (!subs.length) { if (readable && r.fill && r.fill.c) { note.text++; note.fonts.add(i.family); put(r, tb); } else { const f = { ...r, ops: b.lines.flatMap((l) => l.runs.map((q) => [q.op, q.op])) }; toFlat(f, 'text'); out.push({ it: f }); } continue; }
      const B = fat(boxOf(subs)), f = await paint(r.fill, B); if (r.fill && !f) { const f2 = { ...r, ops: b.lines.flatMap((l) => l.runs.map((q) => [q.op, q.op])) }; toFlat(f2, 'pattern'); out.push({ it: f2 }); continue; }
      if (!fam && readable) note.fonts.add(i.family); note.outlined++; put(r, { type: 'shape', shape: 'path', closed: true, d: subs.map((s) => subD(s, B[0], B[1], 1000 / (B[2] - B[0]), 1000 / (B[3] - B[1]), B[2] - B[0] > 260 ? 1 : 0)).join(''), ...(f || { fill: 'none' }), stroke: r.stroke ? r.stroke.c : 'none', sw: r.stroke ? r1(r.lw) : 0, ...pos(B), ...look(r, r.fa), label: tb.label, ...(readable ? { asText: tb, asBox: { x: pos(B).x, y: pos(B).y } } : {}) }); } }

  // flattened pieces: neighbours inside the same group become one picture
  const runs = []; for (const e of out) { const p = runs[runs.length - 1]; if (e.it.k === 'flat' && p && p.it.k === 'flat' && p.it.bm === e.it.bm && last(e.it) && last(p.it) === last(e.it)) p.it.ops = [...p.it.ops, ...e.it.ops]; else runs.push(e); }
  let flats = runs.filter((e) => e.it.k === 'flat'); if (flats.length > MAX_FLATS) note.simplified += flats.length - MAX_FLATS;
  for (const e of flats) { const why = e.it.why || 'mask'; if (flats.indexOf(e) >= MAX_FLATS) { flats[MAX_FLATS - 1].more = [...(flats[MAX_FLATS - 1].more || []), ...e.it.ops]; e.b = null; } }
  for (const e of flats.slice(0, MAX_FLATS)) { const f = await flat([...e.it.ops, ...(e.more || [])]); if (!f) continue; note.flattened[e.it.why] = (note.flattened[e.it.why] || 0) + 1; e.b = { id: uid(), type: 'image', url: await up(f.blob, 'flattened'), fit: 'contain', flat: true, label: 'Flattened effect', pin: true, ...pos(f.box), ...(e.it.bm && e.it.bm !== 'source-over' ? { blend: e.it.bm } : {}) }; }

  // groups: the outermost real group an item sits in, else its Illustrator layer (when the file has several)
  const done = runs.filter((e) => e.b), gid = {}, G = {}, count = {}; const pick = (e) => { const F = (e.it.frames || []).filter((f) => f.kind !== 'layer'); return F.find((f) => count[f.id] > 1 && count[f.id] < done.length) || (notes.layers.size > 1 ? (e.it.frames || []).find((f) => f.kind === 'layer') : null); };
  for (const e of done) for (const f of e.it.frames || []) count[f.id] = (count[f.id] || 0) + 1;
  for (const e of done) { const f = pick(e); if (!f) continue; const g = gid[f.id] = gid[f.id] || 'ai' + uid(); e.b.group = g; (G[g] = G[g] || { layer: ((e.it.frames || []).find((q) => q.kind === 'layer') || {}).name, own: f.kind === 'layer' ? f.name : '', b: [] }).b.push(e.b); }
  let N = {}; const kindOf = (b) => b.type === 'text' || b.asText ? 'Text' : b.flat ? 'Effect' : b.type === 'image' || b.mask ? 'Picture' : { rect: 'Box', ellipse: 'Circle' }[b.shape] || (b.closed === false ? 'Line' : 'Shape');
  for (const e of done) if (!e.b.label) { const k = kindOf(e.b); N[k] = (N[k] || 0) + 1; e.b.label = k + ' ' + N[k]; }
  const groups = {}; for (const [g, v] of Object.entries(G)) { const t = v.b.find((b) => b.type === 'text' || b.asText); groups[g] = v.own || (t ? t.label : `${v.b.length} ${v.b.every((b) => kindOf(b) === 'Picture') ? 'pictures' : 'shapes'}`) + (v.layer && notes.layers.size > 1 ? ' · ' + v.layer : ''); }
  let boxes = done.map((e) => JSON.parse(JSON.stringify(e.b)));

  // very detailed artwork: the busiest stretches become one sharp drawing each, so the design stays quick to open and save
  if (o.toSvg) for (let guard = 0; guard < 40 && (boxes.length > MAX_LAYERS || JSON.stringify(boxes).length > MAX_JSON); guard++) { let best = null, i = 0; while (i < boxes.length) { let j = i; const ok = (b) => b.type === 'shape' && !b.asText && !b.mask && !b.blend && b.group === boxes[i].group; while (j < boxes.length && ok(boxes[j])) j++; const sz = JSON.stringify(boxes.slice(i, j)).length + (j - i) * 1500; if (j - i > 1 && (!best || sz > best.sz)) best = { i, j, sz }; i = Math.max(j, i + 1); } if (!best) break;
    const S = boxes.slice(best.i, best.j), B = S.reduce((a, b) => join(a, [b.x * W - (b.sw || 0), b.y * H - (b.sw || 0), (b.x + b.w) * W + (b.sw || 0), (b.y + b.h) * H + (b.sw || 0)]), box0()), svg = await o.toSvg({ w: W, h: H, boxes: S }, B), url = await up(new Blob([svg], { type: 'image/svg+xml' }), 'artwork'); note.simplified += S.length; boxes.splice(best.i, S.length, { id: uid(), type: 'image', url, fit: 'contain', pin: true, label: `Detailed artwork (${S.length} pieces)`, ...(S[0].group ? { group: S[0].group } : {}), ...pos(B) }); }
  note.layers = boxes.length; note.fonts = [...note.fonts];
  return { w: W, h: H, pt: [Math.round(v1.width * 100) / 100, Math.round(v1.height * 100) / 100], ...T, boxes, groups, notes: note }; }
const last = (it) => ((it.frames || [])[(it.frames || []).length - 1] || {}).id;

/* one letter's outline, placed on the page (pdf.js keeps each letter's drawing as an SVG-style path, one unit = the font size) */
const glyphs = new WeakMap();
function glyph(page, r, g) { let C = glyphs.get(page); if (!C) glyphs.set(page, C = {}); const id = r.font.loadedName + '_path_' + g.c; let d = C[id]; if (d === undefined) { try { d = page.commonObjs.get(id) || ''; } catch (e) { d = ''; } C[id] = d; } if (!d) return [];
  const M = mul(r.M, [r.fsize * r.h0, 0, 0, r.fsize, g.x, r.gy]); return svgSubs(d, M); }
function svgSubs(d, M) { const T = String(d).match(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || [], out = []; let i = 0, cur = null, op = ''; const P = () => { const q = ap(M, +T[i], +T[i + 1]); i += 2; return { x: q[0], y: q[1] }; };
  while (i < T.length) { if (/[a-z]/i.test(T[i][0])) op = T[i++].toUpperCase(); if (op === 'Z') { if (cur) { cur.closed = true; const f = cur.p[0], l = cur.p[cur.p.length - 1]; if (cur.p.length > 1 && Math.hypot(f.x - l.x, f.y - l.y) < .01) { cur.p.pop(); if (l.ix != null) { f.ix = l.ix; f.iy = l.iy; } } } op = ''; continue; }
    if (op === 'M') { cur = { p: [P()], closed: true }; out.push(cur); op = 'L'; } else if (op === 'L') cur.p.push(P()); else if (op === 'C' || op === 'Q') { const l = cur.p[cur.p.length - 1]; let a = P(), b, e; if (op === 'C') { b = P(); e = P(); } else { e = P(); const q = a; a = { x: l.x + (q.x - l.x) * 2 / 3, y: l.y + (q.y - l.y) * 2 / 3 }; b = { x: e.x + (q.x - e.x) * 2 / 3, y: e.y + (q.y - e.y) * 2 / 3 }; } l.ox = a.x; l.oy = a.y; e.ix = b.x; e.iy = b.y; cur.p.push(e); } else i++; }
  return out.filter((s) => s.p.length > 1); }
