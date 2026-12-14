/* Split a flat picture background (PNG/JPG) into layers you can edit, the way Break apart does for SVGs.
   Loaded by desk/templates.html, which owns T, api, cid, loadImg, render, paintBoxes, paintProps, dirty.
   It reads the picture and rebuilds what it can as native shapes:
   - the background colour becomes the template fill
   - ruled lines (lined paper, a margin line) become one lines shape
   - a grid of dots becomes one dots shape
   - solid boxes (also tilted ones) become rectangles, round ones ellipses
   - outlined cards with an offset shadow become a shadow + card pair
   Anything else (a butterfly, lettering, a photo) becomes a cut-out picture layer with a clear background,
   so it can still be moved, resized or deleted. */
(function () {
  const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const lum = (c) => .299 * c[0] + .587 * c[1] + .114 * c[2];
  const uid = () => Math.random().toString(36).slice(2, 9);

  async function splitPicture(opts = {}) {
    if (!T || !T.bg) throw new Error("This template has no background picture to split.");
    const st = document.querySelector("#st"), say = (t) => { if (st) st.textContent = t; };
    say("Reading the picture…");
    const W = T.w || 1080, H = T.h || 1350, im = T.bgImg && T.bgImg.naturalWidth ? T.bgImg : await loadImg(T.bg);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(im, 0, 0, W, H); const D = g.getImageData(0, 0, W, H).data, N = W * H;
    const col = (i) => [D[i * 4], D[i * 4 + 1], D[i * 4 + 2]];
    // 1. background colour: the most common colour
    const hist = new Map(); for (let i = 0; i < N; i += 3) { const k = (D[i * 4] >> 3) << 10 | (D[i * 4 + 1] >> 3) << 5 | D[i * 4 + 2] >> 3; hist.set(k, (hist.get(k) || 0) + 1); }
    const bk = [...hist.entries()].sort((a, b) => b[1] - a[1])[0][0], base = [(bk >> 10 & 31) * 8 + 4, (bk >> 5 & 31) * 8 + 4, (bk & 31) * 8 + 4];
    { let s = [0, 0, 0], n = 0; for (let i = 0; i < N; i += 7) { const c = col(i); if (d2(c, base) < 120) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } } if (n) base.splice(0, 3, s[0] / n, s[1] / n, s[2] / n); }
    const BGT = opts.tol || 260; // squared colour distance that still counts as background
    const fg = new Uint8Array(N); for (let i = 0; i < N; i++) fg[i] = d2(col(i), base) > BGT ? 1 : 0;
    const out = [];

    // 2. ruled lines: rows (or columns) that are mostly one colour other than the background
    const lineBands = (horiz) => { const L = horiz ? H : W, S = horiz ? W : H, rows = [];
      for (let a = 0; a < L; a++) { let n = 0, s = [0, 0, 0]; for (let b = 0; b < S; b += 2) { const i = horiz ? a * W + b : b * W + a; if (fg[i]) { n++; const c = col(i); s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; } }         let ok = n / (S / 2) > .55;
        // a ruled line is one colour and reaches both edges (a wide button across dots is neither)
        if (ok) { const m = s.map((v) => v / n); let same = 0, l = 0, r = 0; for (let b = 0; b < S; b += 2) { const i = horiz ? a * W + b : b * W + a; if (!fg[i]) continue; if (d2(col(i), m) < 900) same++; if (b < S * .12) l++; else if (b > S * .88) r++; }
          ok = same > n * .85 && l > S * .03 && r > S * .03; }
        rows.push(ok ? s.map((v) => v / n) : null); }
      const bands = []; for (let a = 0; a < L; a++) if (rows[a]) { const b0 = a; while (a + 1 < L && rows[a + 1]) a++; if (a - b0 < 7) bands.push({ a: b0, b: a, c: rows[b0] }); }
      return bands; };
    for (const horiz of [true, false]) { const bands = lineBands(horiz); if (!bands.length) continue;
      // group bands by colour: a set of evenly spaced thin lines is paper; a lone line stays its own shape
      const groups = []; for (const b of bands) { const gp = groups.find((x) => d2(x.c, b.c) < 900); gp ? gp.list.push(b) : groups.push({ c: b.c, list: [b] }); }
      // second pass: a line partly hidden behind a card still counts, once its colour is known
      for (const gp of groups) { if (gp.list.length < 4) continue; const L = horiz ? H : W, S = horiz ? W : H, hit = [];
        for (let a = 0; a < L; a++) { let n = 0; for (let b = 0; b < S; b += 2) { const i = horiz ? a * W + b : b * W + a; if (fg[i] && d2(col(i), gp.c) < 450) n++; } hit.push(n / (S / 2) > .1); }
        for (let a = 0; a < L; a++) if (hit[a]) { const b0 = a; while (a + 1 < L && hit[a + 1]) a++; if (a - b0 < 7 && !gp.list.some((x) => x.a <= a && x.b >= b0)) gp.list.push({ a: b0, b: a, c: gp.c }); } }
      for (const gp of groups) { const S = horiz ? W : H, L = horiz ? H : W;
        const paths = gp.list.map((b) => horiz ? [[0, b.a / L], [1, b.a / L], [1, (b.b + 1) / L], [0, (b.b + 1) / L]] : [[b.a / L, 0], [(b.b + 1) / L, 0], [(b.b + 1) / L, 1], [b.a / L, 1]]);
        out.push({ type: "shape", shape: "path", closed: true, paths, x: 0, y: 0, w: 1, h: 1, fill: hex(...gp.c), stroke: "none", sw: 0, label: gp.list.length > 3 ? (horiz ? "Paper lines" : "Column lines") : (horiz ? "Rule" : "Margin line"), lock: gp.list.length > 3 });
        for (const b of gp.list) for (let a = b.a; a <= b.b; a++) for (let s = 0; s < S; s++) { const i = horiz ? a * W + s : s * W + a; if (fg[i] && d2(col(i), gp.c) < 900) fg[i] = 0; } } }

    // 3. connected pieces of what's left
    const lab = new Int32Array(N), comps = []; let q = new Int32Array(N);
    for (let i = 0; i < N; i++) { if (!fg[i] || lab[i]) continue; const id = comps.length + 1; let h = 0, t = 0; q[t++] = i; lab[i] = id; let x0 = W, y0 = H, x1 = 0, y1 = 0;
      while (h < t) { const p = q[h++], x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && fg[p - 1] && !lab[p - 1]) { lab[p - 1] = id; q[t++] = p - 1; } if (x < W - 1 && fg[p + 1] && !lab[p + 1]) { lab[p + 1] = id; q[t++] = p + 1; }
        if (y > 0 && fg[p - W] && !lab[p - W]) { lab[p - W] = id; q[t++] = p - W; } if (y < H - 1 && fg[p + W] && !lab[p + W]) { lab[p + W] = id; q[t++] = p + W; } }
      comps.push({ id, px: q.slice(0, t), x0, y0, x1, y1 }); }
    q = null;

    // 4. dots: many tiny pieces of one colour in a grid
    const tiny = comps.filter((c) => c.px.length <= 64 && c.x1 - c.x0 < 10 && c.y1 - c.y0 < 10);
    if (tiny.length >= 40) { const dc = avg(tiny.flatMap((c) => [...c.px.slice(0, 4)]));
      const same = tiny.filter((c) => d2(avg(c.px), dc) < 2500);
      // a real dot grid spreads over a good part of the page; scattered specks don't
      const sx = same.length ? Math.max(...same.map((c) => c.x1)) - Math.min(...same.map((c) => c.x0)) : 0, sy = same.length ? Math.max(...same.map((c) => c.y1)) - Math.min(...same.map((c) => c.y0)) : 0;
      if (same.length >= 40 && sx > W * .3 && sy > H * .2 && same.length > sx * sy / 2500) {
        const round = same.reduce((s, c) => s + c.px.length / ((c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1)), 0) / same.length < .85;
        const paths = same.map((c) => { const x0 = c.x0, y0 = c.y0, w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
          return round ? [...Array(8)].map((_, k) => [(x0 + w / 2 + Math.cos(k * Math.PI / 4) * w / 2) / W, (y0 + h / 2 + Math.sin(k * Math.PI / 4) * h / 2) / H]) : [[x0 / W, y0 / H], [(x0 + w) / W, y0 / H], [(x0 + w) / W, (y0 + h) / H], [x0 / W, (y0 + h) / H]]; });
        out.push({ type: "shape", shape: "path", closed: true, paths, x: 0, y: 0, w: 1, h: 1, fill: hex(...dc), stroke: "none", sw: 0, label: "Dot pattern", lock: true });
        same.forEach((c) => c.done = true); } }
    function avg(px) { const s = [0, 0, 0]; let n = 0; for (let k = 0; k < px.length; k += Math.max(1, (px.length / 400) | 0)) { const c = col(px[k]); s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } return s.map((v) => v / n); }

    // 5. each bigger piece: a box, a card, or a cut-out picture
    const big = comps.filter((c) => !c.done && c.px.length >= 30), pics = [];
    say(`Rebuilding ${big.length} parts…`);
    const mark = new Uint8Array(N), seen = new Uint8Array(N);
    for (const c of big) { const r = shapeOf(c.px); if (!r) { pics.push(c); continue; } if (Array.isArray(r)) { out.push(...r); continue; } out.push(...r.shapes);
      // leftovers on a card: keep clumps (tape), drop the thin edge fringe
      for (const p of r.rest) mark[p] = 1;
      for (const p0 of r.rest) { if (seen[p0]) continue; const st2 = [p0], got = []; seen[p0] = 1; let x0 = W, y0 = H, x1 = 0, y1 = 0;
        while (st2.length) { const p = st2.pop(), x = p % W, y = (p / W) | 0; got.push(p); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (const nb of [p - 1, p + 1, p - W, p + W]) if (nb >= 0 && nb < N && mark[nb] && !seen[nb]) { seen[nb] = 1; st2.push(nb); } }
        if (got.length >= 80 && Math.min(x1 - x0, y1 - y0) >= 5) { const sub = { px: Int32Array.from(got), x0, y0, x1, y1 }; const s2 = shapeOf(sub.px); if (Array.isArray(s2)) out.push(...s2); else pics.push(sub); } } }
    // lettering and art come in many little pieces: pieces close together become one picture
    const merged = []; for (const c of pics.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
      const m = merged.find((g) => c.x0 <= g.x1 + 14 && c.x1 >= g.x0 - 14 && c.y0 <= g.y1 + 14 && c.y1 >= g.y0 - 14);
      if (m) { m.parts.push(c); m.x0 = Math.min(m.x0, c.x0); m.y0 = Math.min(m.y0, c.y0); m.x1 = Math.max(m.x1, c.x1); m.y1 = Math.max(m.y1, c.y1); } else merged.push({ parts: [c], x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }); }
    // merging can make neighbours overlap: settle until stable
    for (let again = true; again;) { again = false; for (let a = 0; a < merged.length; a++) for (let b = a + 1; b < merged.length; b++) { const A = merged[a], B = merged[b];
      if (B.x0 <= A.x1 + 14 && B.x1 >= A.x0 - 14 && B.y0 <= A.y1 + 14 && B.y1 >= A.y0 - 14) { A.parts.push(...B.parts); A.x0 = Math.min(A.x0, B.x0); A.y0 = Math.min(A.y0, B.y0); A.x1 = Math.max(A.x1, B.x1); A.y1 = Math.max(A.y1, B.y1); merged.splice(b, 1); again = true; b--; } } }
    let n = 0; for (const m of merged) { n++; say(`Cutting out picture ${n} of ${merged.length}…`);
      const pad = 2, x0 = Math.max(0, m.x0 - pad), y0 = Math.max(0, m.y0 - pad), w = Math.min(W, m.x1 + pad + 1) - x0, h = Math.min(H, m.y1 + pad + 1) - y0;
      const c2 = document.createElement("canvas"); c2.width = w; c2.height = h; const g2 = c2.getContext("2d"), id = g2.createImageData(w, h), own = new Uint8Array(w * h);
      for (const p of m.parts) for (const i of p.px) { const x = i % W - x0, y = ((i / W) | 0) - y0; if (x >= 0 && y >= 0 && x < w && y < h) own[y * w + x] = 1; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y0 + y) * W + x0 + x, o = (y * w + x) * 4, c = col(i);
        // soft edges: pixels near the background colour fade out instead of keeping a halo; other layers' pixels stay out
        const dd = Math.sqrt(d2(c, base)), a = own[y * w + x] ? 255 : fg[i] ? 0 : Math.max(0, Math.min(255, (dd - 6) * 12));
        id.data[o] = c[0]; id.data[o + 1] = c[1]; id.data[o + 2] = c[2]; id.data[o + 3] = a; }
      g2.putImageData(id, 0, 0); const blob = await new Promise((ok) => c2.toBlob(ok, "image/png"));
      const url = opts.dry ? URL.createObjectURL(blob) : (await api("upload?client=" + encodeURIComponent(cid) + "&nodrive=1", { method: "POST", headers: { "content-type": "image/png" }, body: blob })).url;
      out.push({ type: "image", url, fit: "contain", x: x0 / W, y: y0 / H, w: w / W, h: h / H, label: w * h > W * H * .12 ? "Picture" : "Art" }); }

    if (!out.length) throw new Error("Nothing to split: this picture is one flat colour. Its colour is now the template's fill.");
    const gid = "g" + uid(); T.groups = { ...(T.groups || {}), [gid]: "Background" };
    const boxes = out.map((b) => ({ id: uid(), pin: true, group: gid, ...b }));
    for (const b of boxes) if (b.type === "image") Object.defineProperty(b, "img", { value: await loadImg(b.url), writable: true, enumerable: false, configurable: true });
    T.fill = hex(...base); T.fillGrad = null; T.bgPrev = T.bg; T.bg = ""; T.bgImg = null;
    T.boxes = [...boxes, ...T.boxes]; dirty = true;
    say(`Split the picture into ${boxes.length} layers ✓ (in the “Background” group). Save to keep it.`);
    if (!opts.quiet) { render(); paintBoxes(); paintProps(); }
    return boxes.length;

    /* A piece as native shapes, or null. Works in the piece's own tilt: the angle with the tightest box. */
    function shapeOf(px) {
      const pts = new Float32Array(px.length * 2); for (let k = 0; k < px.length; k++) { pts[k * 2] = px[k] % W; pts[k * 2 + 1] = (px[k] / W) | 0; }
      let best = { area: Infinity }; const step = px.length > 60000 ? 3 : 1;
      for (let deg = -15; deg <= 15; deg += .5) { const t = deg * Math.PI / 180, co = Math.cos(t), si = Math.sin(t); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
        for (let k = 0; k < px.length; k += step) { const x = pts[k * 2], y = pts[k * 2 + 1], u = x * co + y * si, v = -x * si + y * co; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
        const area = (u1 - u0 + 1) * (v1 - v0 + 1); if (area < best.area - .5 || (Math.abs(area - best.area) <= .5 && Math.abs(deg) < Math.abs(best.deg))) best = { area, deg, co, si, u0, u1, v0, v1 }; }
      const { deg, co, si } = best, U = (k) => pts[k * 2] * co + pts[k * 2 + 1] * si, V = (k) => -pts[k * 2] * si + pts[k * 2 + 1] * co;
      const box = (u0, v0, u1, v1, o) => { const w = u1 - u0 + 1, h = v1 - v0 + 1, cu = (u0 + u1 + 1) / 2, cv2 = (v0 + v1 + 1) / 2, cx = cu * co - cv2 * si, cy = cu * si + cv2 * co;
        return { type: "shape", shape: "rect", x: (cx - w / 2) / W, y: (cy - h / 2) / H, w: w / W, h: h / H, rot: Math.abs(deg) < .3 ? 0 : deg, stroke: "none", sw: 0, ...o }; };
      const fill = px.length / best.area, ww = best.u1 - best.u0 + 1, hh = best.v1 - best.v0 + 1;
      // colours in the piece
      const cl = []; for (let k = 0; k < px.length; k += Math.max(1, (px.length / 3000) | 0)) { const c = col(px[k]), f = cl.find((x) => d2(x.c, c) < 1600); f ? (f.n++, f.s[0] += c[0], f.s[1] += c[1], f.s[2] += c[2]) : cl.push({ c, n: 1, s: [...c] }); }
      cl.forEach((x) => x.m = x.s.map((v) => v / x.n)); cl.sort((a, b) => b.n - a.n); const tot = cl.reduce((s, x) => s + x.n, 0);
      // a solid box (or a round one)
      if (cl[0].n / tot > .9) { const c = hex(...cl[0].m);
        if (fill > .93) return [box(best.u0, best.v0, best.u1, best.v1, { fill: c, label: ww > W * .5 ? "Band" : "Box" })];
        if (fill > .74 && fill < .83 && ww > 8 && hh > 8) return [{ ...box(best.u0, best.v0, best.u1, best.v1, { fill: c, label: "Circle" }), shape: "ellipse" }];
        // a rounded box: the missing corners say how round (radius as a share of half the short side)
        if (fill > .83) { const rad = Math.sqrt((1 - fill) * ww * hh / .8584), r = Math.min(1, rad / (Math.min(ww, hh) / 2)); return [box(best.u0, best.v0, best.u1, best.v1, { fill: c, r: +r.toFixed(2), label: "Box" })]; } }
      // a card: a dark outline + offset shadow around a lighter face
      const ink = cl.find((x) => lum(x.m) < 70), face = cl.find((x) => x !== ink && lum(x.m) >= 70);
      if (ink && face && fill > .85 && (ink.n + face.n) / tot > .8) {
        // the face's edges: where face pixels pile up, so a few stray light pixels at the border don't count
        const hu = new Int32Array(Math.ceil(ww) + 2), hv = new Int32Array(Math.ceil(hh) + 2); let nf = 0;
        for (let k = 0; k < px.length; k += step) { if (d2(col(px[k]), face.m) > 400) continue; nf++; hu[Math.round(U(k) - best.u0)]++; hv[Math.round(V(k) - best.v0)]++; }
        const edge = (h, from) => { const mx = Math.max(...h) * .3; if (from) { for (let i = 0; i < h.length; i++) if (h[i] >= mx) return i; } else for (let i = h.length - 1; i >= 0; i--) if (h[i] >= mx) return i; return 0; };
        const f0 = best.u0 + edge(hu, 1), f1 = best.u0 + edge(hu, 0), g0 = best.v0 + edge(hv, 1), g1 = best.v0 + edge(hv, 0);
        const sw = Math.round(Math.min(f0 - best.u0, g0 - best.v0)), offU = Math.round(best.u1 - f1 - sw), offV = Math.round(best.v1 - g1 - sw), off = Math.max(0, Math.min(offU, offV));
        if (sw >= 1 && sw <= 10 && nf * step / ((f1 - f0 + 1) * (g1 - g0 + 1)) > .85) {
          const cu0 = f0 - sw, cv0 = g0 - sw, cu1 = f1 + sw, cv1 = g1 + sw, inkc = hex(...ink.m), h2 = sw / 2, res = [];
          if (off > 1) res.push(box(cu0 + off, cv0 + off, cu1 + off, cv1 + off, { fill: inkc, label: "Card shadow" }));
          // the outline is drawn on the edge, so the box sits half an outline in
          res.push(box(cu0 + h2, cv0 + h2, cu1 - h2, cv1 - h2, { fill: hex(...face.m), stroke: inkc, sw, label: "Card" }));
          // anything else on the card (tape, a sticker) is kept as its own piece
          const rest = []; for (let k = 0; k < px.length; k++) { const c = col(px[k]); if (d2(c, face.m) > 1600 && d2(c, ink.m) > 3600) rest.push(px[k]); }
          return { shapes: res, rest }; } }
      return null; }
  }
  window.cbSplitPicture = splitPicture;
  // any background: an SVG breaks apart into its own pieces; a picture (or an SVG that is one piece) is split here
  window.cbSplitAny = async (o = {}) => { if (/svg/i.test(T.bg || "") && window.cbBreakApart) { try { return await cbBreakApart({ many: true }); } catch (x) { if (!/single piece/i.test(x.message)) throw x; } } return splitPicture(o); };
})();
