/* Cut lines for stickers and labels: where the printer's blade goes. The shape sits on the trimmed size, so the bleed is outside it.
   cut = { shape: 'round' | 'oval' | 'rect' | 'own', r (pt, for round), inset (pt), pts: [[x, y]…] 0–1 (for own) }
   The PDF holds only the line, in a spot colour named CutContour (the name most cutters look for) on its own layer. */
(() => {
const K = 0.5522847498, f = (n) => String(Math.round(n * 1000) / 1000);
/* [cmd, ...numbers] in points, y down */
function outline(cut, w, h) { const c = cut || {}, i = Math.max(0, Math.min(+c.inset || 0, Math.min(w, h) / 2 - 1)), x0 = i, y0 = i, x1 = w - i, y1 = h - i, W = x1 - x0, H = y1 - y0;
  if (c.shape === 'own') { const p = (c.pts || []).map(([x, y]) => [x0 + x * W, y0 + y * H]); return p.length < 3 ? [] : [['M', ...p[0]], ...p.slice(1).map((q) => ['L', ...q]), ['Z']]; }
  if (c.shape === 'rect') return [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']];
  if (c.shape !== 'round' && c.shape !== 'oval') return [];
  const most = Math.min(W, H) / 2, rx = c.shape === 'oval' ? W / 2 : Math.max(0, Math.min(+c.r || 0, most)), ry = c.shape === 'oval' ? H / 2 : rx, kx = rx * (1 - K), ky = ry * (1 - K);
  return [['M', x0 + rx, y0], ['L', x1 - rx, y0], ['C', x1 - kx, y0, x1, y0 + ky, x1, y0 + ry], ['L', x1, y1 - ry], ['C', x1, y1 - ky, x1 - kx, y1, x1 - rx, y1], ['L', x0 + rx, y1], ['C', x0 + kx, y1, x0, y1 - ky, x0, y1 - ry], ['L', x0, y0 + ry], ['C', x0, y0 + ky, x0 + kx, y0, x0 + rx, y0], ['Z']]; }
const svgPath = (cut, w, h) => outline(cut, w, h).map(([c, ...n]) => c + n.map(f).join(' ')).join('');
/* page size and offset match the print PDF, so the two files line up: off = bleed + room for crop marks */
function pdf(cut, w, h, off, bleed, pages) { const W = w + 2 * off, H = h + 2 * off, op = { M: 'm', L: 'l', C: 'c' }, L = outline(cut, w, h);
  const body = '/OC /Cut BDC\nq\n/CutContour CS 1 SCN\n0.25 w\n' + L.map(([c, ...n]) => c === 'Z' ? 'h' : n.map((v, i) => f(i % 2 ? H - off - v : off + v)).join(' ') + ' ' + op[c]).join('\n') + '\nS\nQ\nEMC';
  const n = Math.max(1, pages || 1), first = 7, o = ['', `<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [4 0 R] /D << /Order [4 0 R] /ON [4 0 R] >> >> >>`, `<< /Type /Pages /Count ${n} /Kids [${[...Array(n)].map((_, i) => first + i + ' 0 R').join(' ')}] >>`,
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, '<< /Type /OCG /Name (CutContour) >>', '[/Separation /CutContour /DeviceCMYK 6 0 R]', '<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [0 1 0 0] /N 1 >>'];
  for (let i = 0; i < n; i++) o.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /BleedBox [${[off - bleed, off - bleed, off + w + bleed, off + h + bleed].map(f).join(' ')}] /TrimBox [${[off, off, off + w, off + h].map(f).join(' ')}] /Contents 3 0 R /Resources << /ColorSpace << /CutContour 5 0 R >> /Properties << /Cut 4 0 R >> >> >>`);
  let s = '%PDF-1.6\n'; const at = [0]; for (let i = 1; i < o.length; i++) { at.push(s.length); s += `${i} 0 obj\n${o[i]}\nendobj\n`; }
  const x = s.length; s += `xref\n0 ${o.length}\n0000000000 65535 f \n` + at.slice(1).map((a) => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${o.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`; return s; }
/* the outline of the biggest shape in an SVG file, as up to 360 points from 0 to 1 */
async function fromSvg(text) { const d = new DOMParser().parseFromString(text, 'image/svg+xml'), src = d.documentElement; if (d.querySelector('parsererror') || src.nodeName !== 'svg') throw new Error('That isn’t an SVG file.');
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', src.getAttribute('viewBox') || '0 0 1000 1000'); s.style.cssText = 'position:fixed;left:-9999px;width:1000px;height:1000px;visibility:hidden';
  const copy = (n, to) => { for (const c of n.children) { if (!/^(g|path|rect|circle|ellipse|polygon)$/.test(c.nodeName)) continue; const e = document.createElementNS('http://www.w3.org/2000/svg', c.nodeName); for (const a of ['d', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'points', 'transform']) if (c.hasAttribute(a)) e.setAttribute(a, c.getAttribute(a)); to.append(e); copy(c, e); } }; copy(src, s); document.body.append(s); // only plain shapes are copied, never scripts or links
  try { let best = null, size = 0; for (const e of s.querySelectorAll('path,rect,circle,ellipse,polygon')) { let len = 0; try { len = e.getTotalLength(); } catch (x) {} if (!len) continue; const m = s.getCTM() ? s.getCTM().inverse().multiply(e.getCTM()) : e.getCTM(), N = 360; let p = [];
      if (e.nodeName === 'path') { const first = (/^\s*[Mm][^Mm]*/.exec(e.getAttribute('d') || '') || [''])[0]; if (first) { e.setAttribute('d', first); len = e.getTotalLength(); } } // the outer line, not the holes inside it
      for (let i = 0; i < N; i++) { const q = e.getPointAtLength(len * i / N).matrixTransform(m); p.push([q.x, q.y]); }
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); if (a > size) { size = a; best = { p, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; } }
    if (!best || !(best.w > 0) || !(best.h > 0)) throw new Error('No outline found in that file. Export the cut shape as a single path.');
    return { pts: best.p.map(([x, y]) => [Math.round((x - best.x) / best.w * 1e4) / 1e4, Math.round((y - best.y) / best.h * 1e4) / 1e4]), ratio: best.w / best.h }; } finally { s.remove(); } }
const api = { outline, svgPath, pdf, fromSvg }; if (typeof window !== 'undefined') window.cbCut = api; if (typeof globalThis !== 'undefined') globalThis.cbCut = api;
})();
