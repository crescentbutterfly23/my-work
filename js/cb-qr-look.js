/* QR codes in a client's colours with their logo in the middle (calendar/qr.js; needs js/qrcode.js).
   Two rules keep them scanning: the code is clearly darker than its background, and the logo stays small enough for the
   code's own error correction to rebuild what it covers (tests/qr.test.mjs measures both). */
(function (root) {
  const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i, MIN = 4.5, M = 4; // M: the empty border every scanner needs
  const full = (h) => (h.length === 4 ? '#' + h.slice(1).replace(/./g, '$&$&') : h).toLowerCase();
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lumOf = (c) => c.map((v) => v / 255).map((v) => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const lum = (h) => lumOf(rgb(h)), ok = (fg, bg) => (lum(bg) + .05) / (lum(fg) + .05) >= MIN;
  const sat = (h) => Math.max(...rgb(h)) - Math.min(...rgb(h));
  const darker = (h) => { for (let k = .95; k > .05; k -= .05) { const d = '#' + rgb(h).map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join(''); if (ok(d, '#ffffff')) return d; } return '#000000'; };

  /* the brand colours that work: dark ones for the code (most colourful first), light ones for behind it */
  function colors(brand) {
    const all = [...new Map(((brand && brand.colors) || []).filter((c) => c && HEX.test(c.hex || '')).map((c) => [full(c.hex), { hex: full(c.hex), name: String(c.name || '') }])).values()];
    const fg = all.filter((c) => ok(c.hex, '#ffffff')).sort((a, b) => sat(b.hex) - sat(a.hex));
    if (!fg.length && all.length) { const c = [...all].sort((a, b) => sat(b.hex) - sat(a.hex))[0]; if (sat(c.hex) > 12) fg.push({ hex: darker(c.hex), name: c.name }); } // an all-pastel brand gets a deeper shade of its own colour
    const bg = all.filter((c) => c.hex !== '#ffffff' && lum(c.hex) > .5);
    return { fg: [...fg.filter((c) => c.hex !== '#000000'), { hex: '#000000', name: '' }], bg: [{ hex: '#ffffff', name: '' }, ...bg] };
  }

  /* the logos on file, as addresses on this site (a picture from elsewhere can't be put in a download) */
  function logos(brand, client, origin) {
    const b = brand || {}, out = new Map(), add = (u, name) => { u = String(u || '').trim().replace(/ /g, '%20'); if (origin && u.startsWith(origin + '/')) u = u.slice(origin.length); if (/^\/(?!\/)[\w./%-]+$/.test(u) && !out.has(u)) out.set(u, String(name || '')); };
    for (const l of (b.guide && b.guide.logos) || []) if (l) add(l.url, l.name);
    add(b.logo); for (const f of b.files || []) if (f && (f.logo || f.cat === 'Logos') && /\.(png|jpe?g|svg|webp)$/i.test(f.url || '')) add(f.url, f.name);
    if (!out.size && client) add(client.avatar);
    return [...out].slice(0, 12).map(([url, name]) => ({ url, name }));
  }

  /* the cleared space for a logo, in squares of the code: centred exactly, 6% of it at most */
  function hole(n, aspect) {
    const a = Math.min(3, Math.max(1 / 3, aspect || 1)), area = n * n * .06, odd = (v) => { const f = Math.floor(v); return Math.max(5, f % 2 ? f : f - 1); };
    const w = odd(Math.sqrt(area * a)), h = odd(Math.sqrt(area / a)); return { x: (n - w) / 2, y: (n - h) / 2, w, h };
  }
  const code = (text, strong) => { const q = root.qrcode(0, strong ? 'H' : 'Q'); q.addData(text); q.make(); return q; }; // Q rebuilds a quarter of the code, H close to a third

  const PICTURE = ['reveal', 'halftone']; // the logo is the whole picture here, so it needs a clear background
  /* where everything sits: which squares are dark, and the space for the logo. logo = { aspect, light, solid, lum } once it has loaded */
  function plan(text, look, logo) {
    const L = look || {}, style = L.style || '', mid = logo && !PICTURE.includes(style) ? logo : null, q = code(text, mid || style), n = q.getModuleCount(), night = style === 'night', fg = (night ? L.bg : L.fg) || (night ? '#ffffff' : '#000000'), bg = (night ? L.fg : L.bg) || (night ? '#000000' : '#ffffff'), h = mid ? hole(n, mid.aspect) : null, cells = [];
    const inHole = (c, r) => !!h && c >= h.x && c < h.x + h.w && r >= h.y && r < h.y + h.h, raw = (c, r) => c >= 0 && r >= 0 && c < n && r < n && q.isDark(r, c);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (raw(c, r) && !inHole(c, r)) cells.push([c, r]);
    let pic = null, tile = null;
    if (h) { const patch = night ? !mid.solid && mid.lum < .18 : mid.light, pad = patch ? 1 : .5, bw = h.w - 2 * pad, bh = h.h - 2 * pad, w = Math.min(bw, bh * mid.aspect), ph = w / mid.aspect; pic = { x: M + h.x + (h.w - w) / 2, y: M + h.y + (h.h - ph) / 2, w, h: ph };
      if (patch) tile = { x: M + h.x + .4, y: M + h.y + .4, w: h.w - .8, h: h.h - .8 }; } // a logo that would vanish goes on a patch of the code's colour
    return { n, size: n + 2 * M, fg, bg, cells, hole: h, pic, tile, raw, inHole, style };
  }

  /* --- the styles. Each is a list of shapes, which svg() writes out and canvas() paints, so the two can't differ --- */
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const f = (v) => +v.toFixed(3), flip = (r) => [r, [r[1], r[0], r[3], r[2]], [r[3], r[2], r[1], r[0]]];
  const box = (x, y, w, h, r = 0) => { const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r], arc = (k, X, Y) => (k ? `A${f(k)} ${f(k)} 0 0 1 ${f(X)} ${f(Y)}` : ''); return `M${f(x + a)} ${f(y)}H${f(x + w - b)}${arc(b, x + w, y + b)}V${f(y + h - c)}${arc(c, x + w - c, y + h)}H${f(x + d)}${arc(d, x, y + h - d)}V${f(y + a)}${arc(a, x + a, y)}Z`; };
  const dot = (x, y, r) => `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const any = (c, r) => { let h = (c + 101) * 73856093 ^ (r + 103) * 19349663; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }; // chance, but the same every time it's drawn
  const WINGS = 'a3b16/b24/b28/a1b12c3b15/a2b10c5b16/a2b9c6b19/a3b8c6b21/a4b8c5b22/a4b9c3b12c4b9/a5b23c5b10/a5b22c6b11/a6b21c6b13/a6c2b20c5b14/a7c4b18c2b17/a7c7b36/a8c8b35/a8c11b33/a8c13b21c4b7/a9c14b19c5b7/a9c16b16c6b8/a9c18b14c6b9/a10c19b13c5b10/a10c20b13c2b12/a10c22b26/a11c23b25/a11c24b25/a11c26b24/a11c27b23/a12c28b22/a12b1c28b21/a12b4c26b11c4b6/a12b7c24b9c6b6/a12b9c24b7c6b6/a13b11c22b6c6b7/a13b13c21b6c4b8/a13b15c20b18/a13b17c19b17/a13b19c18b16/a13b21c17b16/a14b22c16b15/a14b24c15b14/a14b26c14b14/a14b28c12b14/a15b29c11b13/a15b30c11b13/a16b31c10b12/a16b33c8b12/a17b33c8b11/a17b35c7b11/a18b36c5b11/a18b37c5b10/a19b38c4b9/a20b38c3b9/a20b40c2b8/a21b40c1b9/a22b49/a23b48/a23b48/a25b46/a25b46/a26b45/a28b43/a29b42/a30b41/a32b39/a33b37/a35b35/a37b33/a39b31/a42b28/a45b25/a50b20/a57b12/a54b15/a52b17/a50b19/a49b19/a47b21/a46b22/a45b22/a44b23/a43b17c1b6/a42b18c1b5/a41b19c1b5/a41b18c1b5/a40b19c1b5/a39b19c2b4/a39b19c2b4/a38b19c3b3/a38b19c3b3/a38b18c3b3/a37b18c4b3/a37b18c4b2/a37b17c5b1/a36b17c6b1/a36b17c6/a36b16c6/a36b15c6/a36b14c7/a36b14c6/a36b13c6/a35b13c6/a35b12c6/a35b12c5/a35b11c5/a35b10c5/a35b9c5/a35b8c4b1/a34b8c4/a34b7c4/a34b7c2/a33b7c1b1/a33b6/a32b5/a32b2'; let wing = null; // the wings' outline: rows of runs, left half. a outside, b wing, c highlight
  const wingAt = (u, v) => { wing ||= WINGS.split('/').map((r) => [...r.matchAll(/([abc])(\d+)/g)].map((m) => m[1].repeat(+m[2])).join('')); let x = Math.floor(u * 150); const y = Math.floor(v * wing.length); if (x < 0 || x > 149 || y < 0 || y >= wing.length) return ''; if (x > 74) x = 149 - x; return { b: 'd', c: 'l' }[wing[y][x]] || ''; };
  const ABC = { S: [3.6, 'M3.4 1.2A1.6 1.4 0 0 0 1.8 0H1.7A1.5 1.5 0 0 0 1.7 3H2A1.5 1.5 0 0 1 2 6H1.8A1.6 1.4 0 0 1 .2 4.8'], C: [3.8, 'M3.8 1.4A1.95 1.95 0 0 0 0 2V4A1.95 1.95 0 0 0 3.8 4.6'], A: [4, 'M0 6V2A2 2 0 0 1 4 2V6M0 3.9H4'], N: [4, 'M0 6V0L4 6V0'], M: [5, 'M0 6V0L2.5 3.8L5 0V6'], E: [3.2, 'M3.2 0H0V6H3.2M0 3H2.7'], 'É': [3.2, 'M3.2 0H0V6H3.2M0 3H2.7M1.3 -1.5L2.2 -2.3'], ' ': [1.6, ''] }; // drawn letters: a print shop never has to have the font
  const letters = (word, cx, y, max) => { const w = [...word].reduce((a, c) => a + ABC[c][0] + 1.7, -1.7), k = Math.min(1, max / w); let x = cx - w * k / 2; const out = []; for (const c of word) { const [cw, d] = ABC[c]; if (d) out.push(d.replace(/([MLHVA])([^MLHVA]*)/g, (_, o, a) => { const v = a.trim().split(/[ ,]+|(?=-)/).filter(Boolean).map(Number), X = (i) => f(x + v[i] * k), Y = (i) => f(y + v[i] * k); return o === 'H' ? 'H' + X(0) : o === 'V' ? 'V' + Y(0) : o === 'A' ? `A${f(v[0] * k)} ${f(v[1] * k)} 0 ${v[3]} ${v[4]} ${X(5)} ${Y(6)}` : `${o}${X(0)} ${Y(1)}`; })); x += (cw + 1.7) * k; } return { d: out.join(''), k }; };

  const heart = (c, r) => `M${f(c + .5)} ${f(r + 1.02)}C${f(c + .2)} ${f(r + .78)} ${f(c - .04)} ${f(r + .58)} ${f(c - .04)} ${f(r + .3)}C${f(c - .04)} ${f(r + .1)} ${f(c + .1)} ${f(r - .02)} ${f(c + .26)} ${f(r - .02)}C${f(c + .37)} ${f(r - .02)} ${f(c + .46)} ${f(r + .04)} ${f(c + .5)} ${f(r + .13)}C${f(c + .54)} ${f(r + .04)} ${f(c + .63)} ${f(r - .02)} ${f(c + .74)} ${f(r - .02)}C${f(c + .9)} ${f(r - .02)} ${f(c + 1.04)} ${f(r + .1)} ${f(c + 1.04)} ${f(r + .3)}C${f(c + 1.04)} ${f(r + .58)} ${f(c + .8)} ${f(r + .78)} ${f(c + .5)} ${f(r + 1.02)}Z`;
  const MOTH = [[.5, .34], [.42, .08, .12, -.04, .02, .08], [-.04, .26, .06, .5, .26, .54], [.1, .6, .12, .9, .26, .94], [.4, .96, .48, .82, .5, .7], [.52, .82, .6, .96, .74, .94], [.88, .9, .9, .6, .74, .54], [.94, .5, 1.04, .26, .98, .08], [.88, -.04, .58, .08, .5, .34]];
  const moth = (c, r) => MOTH.map((v, i) => (i ? 'C' : 'M') + v.map((k, j) => f(k + (j % 2 ? r : c))).join(' ')).join('') + 'Z';

  /* x, y, w, h: the picture's edges, in squares, with the code's own corner at 0,0 */
  function draw(text, look, logo) {
    const p = plan(text, look, logo), { n, fg, bg, style } = p, deep = mix(fg, style === 'night' ? '#ffffff' : '#000000', .42), eye = (c, r) => (c < 7 && r < 7) || (c >= n - 7 && r < 7) || (c < 7 && r >= n - 7), body = p.cells.filter(([c, r]) => !eye(c, r)), on = (c, r) => p.raw(c, r) && !eye(c, r) && !p.inHole(c, r), at3 = [[0, 0], [n - 7, 0], [0, n - 7]], o = [], each = (fn, from = body) => from.map(([c, r]) => fn(c, r)).join('');
    const add = (d, fill, more) => { if (d) o.push({ d, fill, ...more }); }, out = { x: -M, y: -M, w: n + 2 * M, h: n + 2 * M };
    const eyes = (ring, mid, a = fg, b = a) => at3.forEach(([x, y], i) => { const t = (r) => (Array.isArray(r) ? flip(r)[i] : r), inn = Array.isArray(ring) ? t(ring).map((v) => Math.max(0, v - 1)) : Math.max(0, ring - 1); add(box(x, y, 7, 7, t(ring)) + box(x + 1, y + 1, 5, 5, inn), a, { hole: true }); add(box(x + 2, y + 2, 3, 3, t(mid)), b); });
    const liquid = () => { let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const N = (a, b) => on(c + a, r + b); if (on(c, r)) { const k = (a, b) => (N(a, 0) || N(0, b) ? 0 : .5); d += box(c, r, 1, 1, [k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)]); } else if (!p.inHole(c, r)) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (N(a, 0) && N(0, b) && N(a, b)) { const x = c + (a > 0), y = r + (b > 0), s = .32; d += `M${x} ${y}L${f(x - a * s)} ${y}A${s} ${s} 0 0 ${a * b > 0 ? 1 : 0} ${x} ${f(y - b * s)}Z`; } } return d; };
    const fit = (k) => { const a = logo.aspect, w = a >= 1 ? n * k : n * k * a, h = w / a; return { x: (n - w) / 2, y: (n - h) / 2, w, h }; }, ground = (r = 0) => add(box(out.x, out.y, out.w, out.h, r), bg);
    const S = {
      '': () => { ground(); add(each((c, r) => `M${c} ${r}h1v1h-1z`, p.cells), fg, { crisp: true }); },
      dots: () => { ground(); add(each((c, r) => dot(c + .5, r + .5, .46)), fg); eyes(2.2, 1.5, fg, deep); },
      liquid: () => { ground(); const g = { line: [0, 0, n, n], stops: [[0, mix(fg, '#000000', .6)], [.55, fg], [1, deep]] }; add(liquid(), g); eyes(2.4, 1.2, g); },
      tag: () => { const frame = fg, word = look.word === 'es' ? 'ESCANÉAME' : 'SCAN ME'; Object.assign(out, { x: -6, y: -6, w: n + 12, h: n + 23 }); add(box(out.x, out.y, out.w, out.h, 5), frame); add(box(-4, -4, n + 8, n + 8, 3), bg); let d = ''; for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) if (on(c, r)) { let e = r; while (on(c, e + 1)) e++; d += box(c + .1, r + .05, .8, e - r + .9, .4); r = e; } add(d, deep); eyes(2, 1, fg); const t = letters(word, n / 2, n + 7.5, n - 4); o.push({ d: t.d, stroke: bg, sw: 1.5 * t.k }); },
      petal: () => { ground(); add(each((c, r) => box(c + .03, r + .03, .94, .94, (c + r) % 2 ? [.47, 0, .47, 0] : [0, .47, 0, .47])), fg); eyes([3.4, 0, 3.4, 3.4], [1.5, 0, 1.5, 1.5], fg, deep); },
      hearts: () => { ground(); add(each(heart), fg); eyes(2.4, 1.5, fg, deep); },
      swarm: () => { ground(); const tone = [fg, deep, mix(fg, '#000000', .7)]; tone.forEach((t, i) => add(each(moth, body.filter(([c, r]) => (c * 7 + r * 3) % 3 === i)), t)); eyes(2.2, 1.5, fg, deep); },
      garden: () => { ground(); const used = new Set(), K = (c, r) => c + ',' + r, free = (c, r) => on(c, r) && !used.has(K(c, r)), tone = [fg, mix(fg, '#000000', .2), deep], leaf = ok('#1f4a33', bg) ? '#1f4a33' : deep, by = tone.map(() => ''), four = [[0, 0], [1, 0], [0, 1], [1, 1]]; let green = '', middle = ''; for (const [c, r] of body) { if (!free(c, r)) continue; const k = Math.floor(any(c, r) * 3);
        if (four.every(([x, y]) => free(c + x, r + y))) { four.forEach(([x, y]) => used.add(K(c + x, r + y))); by[k] += four.map(([x, y]) => dot(c + .5 + x, r + .5 + y, .56)).join(''); middle += dot(c + 1, r + 1, .27); } else { used.add(K(c, r)); if ((c * 5 + r) % 3) by[k] += dot(c + .5, r + .5, .45); else green += box(c + .02, r + .02, .96, .96, [.7, 0, .7, 0]); } }
        by.forEach((d, i) => add(d, tone[i])); add(green, leaf); add(middle, mix(fg, bg, .75)); for (const [x, y] of at3) { add(dot(x + 3.5, y + 3.5, 3.5) + dot(x + 3.5, y + 3.5, 2.5), deep, { hole: true }); add([0, 1, 2, 3, 4, 5].map((i) => dot(x + 3.5 + .92 * Math.cos(i * Math.PI / 3), y + 3.5 + .92 * Math.sin(i * Math.PI / 3), .72)).join(''), fg); add(dot(x + 3.5, y + 3.5, .62), deep); } },
      stitch: () => { ground(); let g = ''; for (let i = -M; i <= n + M; i++) g += `M${-M} ${i}H${n + M}M${i} ${-M}V${n + M}`; o.push({ d: g, stroke: mix(bg, fg, .1), sw: .1 }); const X = (c, r) => `M${f(c + .12)} ${f(r + .12)}L${f(c + .88)} ${f(r + .88)}M${f(c + .88)} ${f(r + .12)}L${f(c + .12)} ${f(r + .88)}`; eyes(0, 0, mix(fg, '#000000', .15)); o.push({ d: each(X), stroke: fg, sw: .4 }, { d: each(X, p.cells.filter(([c, r]) => eye(c, r))), stroke: deep, sw: .4 }); },
      reveal: () => { ground(); const b = fit(.98), g = { '': '', d: '', l: '' }; if (logo) o.push({ img: [mix(fg, bg, .76), mix(fg, bg, .92)], ...b }); for (const [c, r] of body) g[logo ? logo.at((c + .5 - b.x) / b.w, (r + .5 - b.y) / b.h) : ''] += box(c, r, 1, 1, .22); const dark = mix(fg, '#000000', .78); add(g[''], dark); add(g.d, fg); add(g.l, deep); eyes(1.6, .9, dark); },
      seal: () => { const R = n * Math.SQRT1_2 + 2.2, m = n / 2, E = R + 3.2; Object.assign(out, { x: m - E, y: m - E, w: 2 * E, h: 2 * E }); add(dot(m, m, f(E)), fg); add(dot(m, m, f(R + 1)), bg); let d = ''; for (let r = -16; r < n + 16; r++) for (let c = -16; c < n + 16; c++) if (!(c >= -2 && r >= -2 && c < n + 2 && r < n + 2) && Math.hypot(c + .5 - m, r + .5 - m) < R - .7 && any(c, r) < .5) d += dot(c + .5, r + .5, .46); add(d, mix(fg, bg, .42)); add(each((c, r) => dot(c + .5, r + .5, .47)), fg); eyes(3.5, 1.5, fg, deep); },
      wings: () => { const W = n * 2.75, H = W * 115 / 150, X = (n - W) / 2, Y = (n - H) / 2 + 3; Object.assign(out, { x: X - 3, y: Y - 3, w: W + 6, h: H + 6 }); ground(); let d = '', l = ''; for (let r = Math.floor(Y); r < Y + H; r++) for (let c = Math.floor(X); c < X + W; c++) { if (c >= -3 && r >= -3 && c < n + 3 && r < n + 3) continue; const k = wingAt((c + .5 - X) / W, (r + .5 - Y) / H); if (k === 'd') d += dot(c + .5, r + .5, .47); else if (k) l += dot(c + .5, r + .5, .36); } add(d, mix(fg, bg, .42)); add(l, mix(fg, bg, .66)); add(each((c, r) => dot(c + .5, r + .5, .47)), fg); eyes(2.4, 1.5, fg, deep); },
      halftone: () => { ground(); const b = fit(1), s = .64, t = 1 / 3, g = { k: '', r: '', w: '' }; let u = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (eye(c, r)) continue; const A = (x, y) => (logo ? logo.at((x - b.x) / b.w, (y - b.y) / b.h) : ''); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = c + i * t, y = r + j * t; if (A(x + t / 2, y + t / 2) === 'd' && (i === 1 || j === 1 || (c + r + i + j) % 2)) u += `M${f(x)} ${f(y)}h.34v.34h-.34z`; } g[p.raw(c, r) ? (A(c + .5, r + .5) ? 'r' : 'k') : 'w'] += box(c + (1 - s) / 2, r + (1 - s) / 2, s, s, .1); } const dark = mix(fg, '#000000', .78); add(u, mix(fg, bg, .52)); add(g.w, bg); add(g.k, dark); add(g.r, deep); eyes(.6, .4, dark); },
      night: () => { ground(); add(liquid(), fg); eyes(2.4, 1.2, fg, deep); },
    };
    if (PICTURE.includes(style) && !logo) logo = null, S.reveal = S.halftone = () => { ground(); add(each((c, r) => box(c, r, 1, 1, .22)), fg); eyes(1.6, .9); }; // no logo to show: a plain rounded code
    (S[style] || S[''])();
    if (p.tile) add(box(p.tile.x - M, p.tile.y - M, p.tile.w, p.tile.h, .8), fg); if (p.pic) o.push({ img: true, x: p.pic.x - M, y: p.pic.y - M, w: p.pic.w, h: p.pic.h });
    return { ...out, n, shapes: o };
  }
  const STYLES = ['', 'dots', 'liquid', 'tag', 'petal', 'hearts', 'swarm', 'garden', 'stitch', 'reveal', 'seal', 'wings', 'halftone', 'night'];
  /* narrowest it should be printed, in cm. A plain code of 45 squares reads at 2 cm; in simulated photos every style here needed squares up to a sixth bigger, so all of them get that */
  const least = (text, look, logo) => Math.ceil(20 / 45 * 3.5 / 3 * draw(text, look, logo).w / 5) / 2;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); let ids = 0;
  function svg(text, look, logo, label) {
    const d = draw(text, look, logo); let defs = ''; const paint = (c) => { if (typeof c === 'string') return c; const id = 'cbq' + ++ids, [x1, y1, x2, y2] = c.line; defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${c.stops.map(([o, k]) => `<stop offset="${o}" stop-color="${k}"/>`).join('')}</linearGradient>`; return `url(#${id})`; }; // ids differ, as a page shows many codes
    const body = d.shapes.map((s) => { if (s.img) { const u = s.img === true ? logo.data : logo.tint(...s.img).toDataURL('image/png'); return `<image x="${f(s.x)}" y="${f(s.y)}" width="${f(s.w)}" height="${f(s.h)}" href="${u}" xlink:href="${u}"/>`; } // xlink: older Illustrator only reads that one
      return s.stroke ? `<path fill="none" stroke="${s.stroke}" stroke-width="${f(s.sw)}" stroke-linecap="round" stroke-linejoin="round" d="${s.d}"/>` : `<path fill="${paint(s.fill)}"${s.hole ? ' fill-rule="evenodd"' : ''}${s.crisp ? ' shape-rendering="crispEdges"' : ''} d="${s.d}"/>`; }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${f(d.x)} ${f(d.y)} ${f(d.w)} ${f(d.h)}" role="img" aria-label="${esc(label)}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
  }
  function canvas(text, look, logo, px) {
    const d = draw(text, look, logo), s = Math.max(px >= 1000 ? 24 : 1, Math.ceil(px / d.w)), cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = Math.round(d.w * s); cv.height = Math.round(d.h * s); g.setTransform(s, 0, 0, s, -d.x * s, -d.y * s); g.lineCap = g.lineJoin = 'round'; g.imageSmoothingQuality = 'high';
    const paint = (c) => { if (typeof c === 'string') return c; const l = g.createLinearGradient(...c.line); c.stops.forEach(([o, k]) => l.addColorStop(o, k)); return l; };
    for (const q of d.shapes) { if (q.img) g.drawImage(q.img === true ? logo.canvas : logo.tint(...q.img), q.x, q.y, q.w, q.h); else if (q.stroke) { g.strokeStyle = q.stroke; g.lineWidth = q.sw; g.stroke(new Path2D(q.d)); } else { g.fillStyle = paint(q.fill); g.fill(new Path2D(q.d), q.hole ? 'evenodd' : 'nonzero'); } }
    return cv;
  }

  /* load a logo once: cut off its empty edges, and see whether it's a light one */
  const kept = new Map();
  function load(url) { if (!kept.has(url)) { const p = read(url); kept.set(url, p); p.catch(() => kept.delete(url)); } return kept.get(url); }
  async function read(url) {
    const i = new Image(); i.src = url; await i.decode();
    const iw = i.naturalWidth || 600, ih = i.naturalHeight || 600, vector = /\.svg$/i.test(url), k = vector ? 1000 / Math.max(iw, ih) : Math.min(1, 1000 / Math.max(iw, ih));
    const a = document.createElement('canvas'), g = a.getContext('2d', { willReadFrequently: true }); a.width = Math.max(1, Math.round(iw * k)); a.height = Math.max(1, Math.round(ih * k)); g.drawImage(i, 0, 0, a.width, a.height);
    const d = g.getImageData(0, 0, a.width, a.height).data; let x0 = a.width, y0 = a.height, x1 = -1, y1 = -1, sum = 0, cnt = 0;
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) { const o = (y * a.width + x) * 4; if (d[o + 3] < 24) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (d[o + 3] > 128) { sum += lumOf([d[o], d[o + 1], d[o + 2]]); cnt++; } }
    if (x1 < 0) throw new Error('empty logo');
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d', { willReadFrequently: true }).drawImage(a, -x0, -y0);
    const mean = sum / Math.max(1, cnt), solid = cnt / (c.width * c.height) >= .95, w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data, tints = new Map(); // solid: fills its box, so it has its own background already
    const kind = (o) => (px[o + 3] < 128 ? '' : lumOf([px[o], px[o + 1], px[o + 2]]) > mean + .15 ? 'l' : 'd'); // '' outside the logo, d its darker parts, l its lighter ones
    const at = (u, v) => { const X = Math.floor(u * w), Y = Math.floor(v * h); return X < 0 || Y < 0 || X >= w || Y >= h ? '' : kind((Y * w + X) * 4); };
    const tint = (a, b) => { const key = a + b; if (!tints.has(key)) { if (tints.size > 8) tints.clear(); const t = document.createElement('canvas'), q = t.getContext('2d'); t.width = w; t.height = h; const im = q.createImageData(w, h), A = rgb(a), B = rgb(b); for (let o = 0; o < px.length; o += 4) { const k = lumOf([px[o], px[o + 1], px[o + 2]]) > mean + .15 ? B : A; im.data[o] = k[0]; im.data[o + 1] = k[1]; im.data[o + 2] = k[2]; im.data[o + 3] = px[o + 3]; } q.putImageData(im, 0, 0); tints.set(key, t); } return tints.get(key); };
    return { canvas: c, data: c.toDataURL('image/png'), aspect: w / h, light: !solid && mean > .6, solid, lum: mean, at, tint };
  }

  root.cbQr = { ok, colors, logos, hole, plan, draw, least, svg, canvas, load, STYLES, PICTURE };
})(typeof window === 'undefined' ? globalThis : window);
