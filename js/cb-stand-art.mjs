/* Logos for the stand maker: an SVG's own shapes, or a picture traced into solid shapes. Both give { regions: [{ hex, polys }] }, y down. */
const hexOf = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

// What you see is what you get: a shape painted later hides what's under it. M: the geometry module.
export async function fromSVG(M, text) {
  const { SVGLoader } = await import('./vendor/stand/SVGLoader.js');
  const CS = M.CrossSection, by = [], put = (hex, cs) => {
    for (const r of by) r.cs = r.cs.subtract(cs);
    const r = by.find((x) => x.hex === hex); if (r) r.cs = r.cs.add(cs); else by.push({ hex, cs }); };
  for (const p of new SVGLoader().parse(text).paths) {
    const st = p.userData.style || {}; if (st.fill !== 'none' && st.fill !== 'transparent' && st.fillOpacity !== 0 && st.opacity !== 0) {
      const polys = p.subPaths.map((s) => s.getPoints(14).map((v) => [v.x, v.y])).filter((a) => a.length > 2);
      if (polys.length) put('#' + p.color.getHexString(), st.fillRule === 'evenodd' ? CS.evenOdd(polys) : CS.nonZero(polys));
    }
    if (st.stroke && st.stroke !== 'none' && st.strokeWidth > 0) { // lines become solid strips
      const hex = /^#[0-9a-f]{6}$/i.test(st.stroke) ? st.stroke.toLowerCase() : '#' + p.color.clone().setStyle(st.stroke).getHexString(), segs = [];
      for (const s of p.subPaths) { const v = s.getPoints(14); for (let i = 0; i + 1 < v.length; i++) { const dx = v[i + 1].x - v[i].x, dy = v[i + 1].y - v[i].y, L = Math.hypot(dx, dy); if (L < 1e-6) continue; segs.push(CS.hull([CS.circle(st.strokeWidth / 2, 16).translate([v[i].x, v[i].y]), CS.circle(st.strokeWidth / 2, 16).translate([v[i + 1].x, v[i + 1].y])])); } }
      if (segs.length) put(hex, CS.union(segs));
    }
  }
  return { regions: by.filter((r) => !r.cs.isEmpty()).map((r) => ({ hex: r.hex, polys: r.cs.toPolygons().map((p) => p.map((q) => [q[0], q[1]])) })) };
}

// { data, width, height } (canvas pixels): the plain background goes, and up to four flat colors stay
export function tracePixels({ data, width: w, height: h }) {
  const n = w * h, solid = new Float32Array(n), at = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const corners = [0, w - 1, n - w, n - 1], clear = corners.filter((i) => data[i * 4 + 3] < 40).length >= 2, bg = at(0);
  for (let i = 0; i < n; i++) solid[i] = clear ? data[i * 4 + 3] / 255 : Math.min(1, gap(at(i), bg) / 90);
  const bins = new Map(); let total = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (solid[i] < 0.95) continue; const c = at(i); if (gap(c, at(i - 1)) > 14 || gap(c, at(i - w)) > 14) continue; total++;
    const k = (c[0] >> 4) << 8 | (c[1] >> 4) << 4 | c[2] >> 4, b = bins.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += c[0]; b[2] += c[1]; b[3] += c[2]; bins.set(k, b); }
  const pal = []; for (const b of [...bins.values()].sort((a, c) => c[0] - a[0])) { const c = [b[1] / b[0], b[2] / b[0], b[3] / b[0]], near = pal.find((p) => gap(p.c, c) < 80); if (near) near.n += b[0]; else if (pal.length < 4 && b[0] > total * 0.01) pal.push({ c, n: b[0] }); }
  const cols = pal.filter((p) => p.n > total * 0.025); if (!cols.length) return { regions: [] };
  const own = new Uint8Array(n); for (let i = 0; i < n; i++) { const c = at(i); let b = 0, d = Infinity; cols.forEach((p, j) => { const g = gap(p.c, c); if (g < d) { d = g; b = j; } }); own[i] = b; }
  return { regions: cols.map((p, j) => {
    const f = new Float32Array((w + 2) * (h + 2)), W = w + 2; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (own[i] === j) f[(y + 1) * W + x + 1] = solid[i]; }
    return { hex: hexOf(...p.c), polys: outlines(cols.length > 1 ? blur(f, W, h + 2) : f, W, h + 2, n * 0.00003) }; }).filter((r) => r.polys.length) };
}
function blur(f, w, h) { const o = new Float32Array(f.length); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; o[i] = (f[i] * 4 + (f[i - 1] + f[i + 1] + f[i - w] + f[i + w]) * 2 + f[i - w - 1] + f[i - w + 1] + f[i + w - 1] + f[i + w + 1]) / 16; } return o; }
function outlines(f, w, h, speck) { // marching squares at one half, joined into closed loops
  const L = 0.5, next = new Map(), pt = new Map(), key = (x, y, v) => (y * w + x) * 2 + v;
  const H = (x, y) => { const k = key(x, y, 0); if (!pt.has(k)) { const a = f[y * w + x], b = f[y * w + x + 1]; pt.set(k, [x + (L - a) / (b - a), y]); } return k; }, V = (x, y) => { const k = key(x, y, 1); if (!pt.has(k)) { const a = f[y * w + x], b = f[(y + 1) * w + x]; pt.set(k, [x, y + (L - a) / (b - a)]); } return k; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x, c = (f[i] > L ? 8 : 0) | (f[i + 1] > L ? 4 : 0) | (f[i + w + 1] > L ? 2 : 0) | (f[i + w] > L ? 1 : 0); if (!c || c === 15) continue;
    const t = () => H(x, y), r = () => V(x + 1, y), b = () => H(x, y + 1), l = () => V(x, y), go = (p, q) => next.set(p, q);
    ({ 1: () => go(l(), b()), 2: () => go(b(), r()), 3: () => go(l(), r()), 4: () => go(r(), t()), 5: () => { go(l(), t()); go(r(), b()); }, 6: () => go(b(), t()), 7: () => go(l(), t()), 8: () => go(t(), l()), 9: () => go(t(), b()), 10: () => { go(t(), r()); go(b(), l()); }, 11: () => go(t(), r()), 12: () => go(r(), l()), 13: () => go(r(), b()), 14: () => go(b(), l()) })[c]();
  }
  const out = []; while (next.size) { const s = next.keys().next().value, loop = []; let k = s; while (next.has(k)) { loop.push(pt.get(k)); const q = next.get(k); next.delete(k); k = q; }
    const a = Math.abs(loop.reduce((t, p, i) => { const q = loop[(i + 1) % loop.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); if (loop.length > 3 && a > Math.max(4, speck)) out.push(thin(loop, 0.45)); }
  return out.filter((p) => p.length > 2);
}
function thin(p, e) { // fewer points, same outline (Douglas-Peucker on a closed loop)
  let far = 0, d = 0; p.forEach((q, i) => { const g = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (g > d) { d = g; far = i; } });
  const run = (a) => { const keep = new Uint8Array(a.length); keep[0] = keep[a.length - 1] = 1; const st = [[0, a.length - 1]];
    while (st.length) { const [i, j] = st.pop(), [x, y] = a[i], dx = a[j][0] - x, dy = a[j][1] - y, l = Math.hypot(dx, dy) || 1; let m = 0, k = 0; for (let t = i + 1; t < j; t++) { const g = Math.abs((a[t][0] - x) * dy - (a[t][1] - y) * dx) / l; if (g > m) { m = g; k = t; } } if (m > e) { keep[k] = 1; st.push([i, k], [k, j]); } }
    return a.filter((_, i) => keep[i]); };
  return [...run(p.slice(0, far + 1)).slice(0, -1), ...run([...p.slice(far), p[0]]).slice(0, -1)];
}
export async function fromImage(blob) {
  const im = await createImageBitmap(blob), k = Math.min(4, Math.max(900 / Math.max(im.width, im.height), 0.01)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); return tracePixels(x.getImageData(0, 0, c.width, c.height));
}
