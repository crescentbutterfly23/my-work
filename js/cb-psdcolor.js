/* Print colour for the Mockup Builder: reads ICC profiles (the one saved inside a CMYK PSD, or one chosen on this computer)
   and turns ink (CMYK) into screen colour and back, the way Photoshop does by default: relative colorimetric with black point
   compensation. No profile is shipped with the site. Without one, an open approximation of U.S. Web Coated (SWOP) v2 is used.
   Ink runs 0 (none) to 1 (full). PSDs store ink upside down (255 = none); the "planes" functions use that form.
   Pure math, no page needed: node --test tests/mockups.test.mjs checks it. */
(function (root) {
  const D50 = [0.9642, 1, 0.8249], c01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  const lin = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, gam = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  const f = (t) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116, fi = (t) => t > 6 / 29 ? t * t * t : (116 * t - 16) * 27 / 24389;
  const labToXyz = (L, a, b) => { const y = (L + 16) / 116; return [D50[0] * fi(y + a / 500), fi(y), D50[2] * fi(y - b / 200)]; };
  const xyzToLab = (X, Y, Z) => { const x = f(X / D50[0]), y = f(Y), z = f(Z / D50[2]); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  // sRGB seen under the profile world's D50 white (Bradford)
  const xyzToRgb = (X, Y, Z) => [3.1338561 * X - 1.6168667 * Y - 0.4906146 * Z, -0.9787684 * X + 1.9161415 * Y + 0.0334540 * Z, 0.0719453 * X - 0.2289914 * Y + 1.4052427 * Z].map((v) => c01(gam(c01(v))));
  const rgbToXyz = (r, g, b) => { r = lin(r); g = lin(g); b = lin(b); return [0.4360747 * r + 0.3850649 * g + 0.1430804 * b, 0.2225045 * r + 0.7168786 * g + 0.0606169 * b, 0.0139322 * r + 0.0971045 * g + 0.7141733 * b]; };

  /* a colour table with any number of inputs, blended between its nearest corners */
  function clut(tbl, grid, nIn, nOut, x, out) {
    const st = new Array(nIn), lo = new Array(nIn), fr = new Array(nIn); let s = nOut;
    for (let i = nIn - 1; i >= 0; i--) { st[i] = s; s *= grid[i]; const p = c01(x[i]) * (grid[i] - 1); lo[i] = Math.min(Math.max(0, grid[i] - 2), Math.floor(p)); fr[i] = p - lo[i]; }
    for (let o = 0; o < nOut; o++) out[o] = 0;
    for (let c = 0; c < 1 << nIn; c++) { let w = 1, at = 0; for (let i = 0; i < nIn; i++) { const hi = c >> i & 1; w *= hi ? fr[i] : 1 - fr[i]; at += (lo[i] + hi) * st[i]; } if (w) for (let o = 0; o < nOut; o++) out[o] += w * tbl[at + o]; }
    return out;
  }
  const line = (t, x) => { const p = c01(x) * (t.length - 1), i = Math.min(Math.max(0, t.length - 2), Math.floor(p)), k = p - i; return t.length === 1 ? t[0] : t[i] * (1 - k) + t[i + 1] * k; };
  const tagName = (d, o) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));

  function readCurve(d, o) { // 'curv' or 'para'; returns [function, bytes used]
    const t = tagName(d, o);
    if (t === "curv") { const n = d.getUint32(o + 8), used = 12 + n * 2; if (!n) return [(x) => x, used]; if (n === 1) { const g = d.getUint16(o + 12) / 256; return [(x) => c01(x) ** g, used]; }
      const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = d.getUint16(o + 12 + i * 2) / 65535; return [(x) => line(a, x), used]; }
    if (t === "para") { const k = d.getUint16(o + 8), n = [1, 3, 4, 5, 7][k]; if (!n) throw new Error("Unknown curve in the profile"); const p = []; for (let i = 0; i < n; i++) p.push(d.getInt32(o + 12 + i * 4) / 65536);
      const [g, a = 1, b = 0, c = 0, dd = 0, e = 0, ff = 0] = p, P = (v) => Math.max(0, v) ** g;
      const fn = k === 0 ? (x) => P(x) : k === 1 ? (x) => x >= -b / a ? P(a * x + b) : 0 : k === 2 ? (x) => x >= -b / a ? P(a * x + b) + c : c : k === 3 ? (x) => x >= dd ? P(a * x + b) : c * x : (x) => x >= dd ? P(a * x + b) + e : c * x + ff;
      return [fn, 12 + n * 4]; }
    throw new Error("Unknown curve in the profile");
  }
  function readLut(d, o) { // one A2B or B2A tag; returns a function from device (or encoded PCS) to encoded PCS (or device), 0..1
    const t = tagName(d, o), nIn = d.getUint8(o + 8), nOut = d.getUint8(o + 9);
    if (t === "mft1" || t === "mft2") {
      const g = d.getUint8(o + 10), wide = t === "mft2", nI = wide ? d.getUint16(o + 48) : 256, nO = wide ? d.getUint16(o + 50) : 256; let p = o + (wide ? 52 : 48);
      const take = (n) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = wide ? d.getUint16(p) / 65535 : d.getUint8(p) / 255; p += wide ? 2 : 1; } return a; };
      const inT = Array.from({ length: nIn }, () => take(nI)), tbl = take(g ** nIn * nOut), outT = Array.from({ length: nOut }, () => take(nO)), grid = new Array(nIn).fill(g), tmp = new Array(nOut);
      return { nIn, nOut, legacy: wide, run: (x) => { clut(tbl, grid, nIn, nOut, inT.map((c, i) => line(c, x[i])), tmp); return outT.map((c, i) => line(c, tmp[i])); } };
    }
    if (t === "mAB " || t === "mBA ") {
      const at = [12, 16, 20, 24, 28].map((k) => d.getUint32(o + k)), curves = (off, n) => { if (!off) return null; const r = []; let p = o + off; for (let i = 0; i < n; i++) { const [fn, used] = readCurve(d, p); r.push(fn); p += used + 3 & ~3; } return r; };
      const ab = t === "mAB ", nB = ab ? nOut : nIn, nA = ab ? nIn : nOut, B = curves(at[0], nB), M = curves(at[2], nB), A = curves(at[4], nA);
      let mx = null, tbl = null, grid = null; if (at[1]) { mx = []; for (let i = 0; i < 12; i++) mx.push(d.getInt32(o + at[1] + i * 4) / 65536); }
      if (at[3]) { const p = o + at[3]; grid = []; for (let i = 0; i < nIn; i++) grid.push(d.getUint8(p + i)); const wide = d.getUint8(p + 16) === 2, n = grid.reduce((a, b) => a * b, 1) * nOut; tbl = new Float32Array(n); for (let i = 0; i < n; i++) tbl[i] = wide ? d.getUint16(p + 20 + i * 2) / 65535 : d.getUint8(p + 20 + i) / 255; }
      const c = (x, k) => k ? x.map((v, i) => k[i](c01(v))) : x, m = (x) => mx ? [0, 1, 2].map((i) => mx[i * 3] * x[0] + mx[i * 3 + 1] * x[1] + mx[i * 3 + 2] * x[2] + mx[9 + i]) : x, l = (x) => tbl ? clut(tbl, grid, nIn, nOut, x, new Array(nOut)) : x;
      return { nIn, nOut, legacy: false, run: ab ? (x) => c(m(c(l(c(x, A)), M)), B) : (x) => c(l(c(m(c(x, B)), M)), A) };
    }
    throw new Error("This profile uses a table the builder can’t read (" + t + ")");
  }
  function parseICC(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); if (u.length < 132) throw new Error("That isn’t an ICC profile");
    const d = new DataView(u.buffer, u.byteOffset, u.byteLength); if (tagName(d, 36) !== "acsp") throw new Error("That isn’t an ICC profile");
    const tags = {}, n = d.getUint32(128); for (let i = 0; i < n && 144 + i * 12 <= u.length; i++) tags[tagName(d, 132 + i * 12)] = d.getUint32(136 + i * 12);
    let name = ""; try { const o = tags.desc; if (o) { const t = tagName(d, o); if (t === "desc") { const l = d.getUint32(o + 8); for (let i = 0; i < l - 1; i++) name += String.fromCharCode(d.getUint8(o + 12 + i)); }
      else if (t === "mluc") { const l = d.getUint32(o + 20), at = o + d.getUint32(o + 24); for (let i = 0; i + 1 < l; i += 2) name += String.fromCharCode(d.getUint16(at + i)); } } } catch (e) {}
    const p = { space: tagName(d, 16), pcs: tagName(d, 20), name: name.replace(/\0+$/, "").trim() || "Unnamed profile" };
    const lut = (k) => { if (!(k in tags)) return null; try { return readLut(d, tags[k]); } catch (e) { p.bad = e.message; return null; } };
    for (const k of ["A2B0", "A2B1", "B2A0", "B2A1"]) p[k] = lut(k); return p;
  }
  const decodePcs = (v, pcs, legacy) => pcs === "Lab " ? (legacy ? labToXyz(v[0] * 6553500 / 65280, v[1] * 65535 / 256 - 128, v[2] * 65535 / 256 - 128) : labToXyz(v[0] * 100, v[1] * 255 - 128, v[2] * 255 - 128)) : v.map((x) => x * 65535 / 32768);
  const encodePcs = (xyz, pcs, legacy) => { if (pcs !== "Lab ") return xyz.map((x) => c01(x * 32768 / 65535)); const [L, a, b] = xyzToLab(...xyz); return legacy ? [L * 65280 / 6553500, (a + 128) * 256 / 65535, (b + 128) * 256 / 65535].map(c01) : [L / 100, (a + 128) / 255, (b + 128) / 255].map(c01); };

  /* Approximation of U.S. Web Coated (SWOP) v2 used when there is no profile. Coefficients from pdf.js (DeviceCmykCS),
     Copyright 2012 Mozilla Foundation, Apache License 2.0. */
  const swop = (c, m, y, k) => [255 + c * (-4.387332384609988 * c + 54.48615194189176 * m + 18.82290502165302 * y + 212.25662451639585 * k - 285.2331026137004) + m * (1.7149763477362134 * m - 5.6096736904047315 * y - 17.873870861415444 * k - 5.497006427196366) + y * (-2.5217340131683033 * y - 21.248923337353073 * k + 17.5119270841813) + k * (-21.86122147463605 * k - 189.48180835922747),
    255 + c * (8.841041422036149 * c + 60.118027045597366 * m + 6.871425592049007 * y + 31.159100130055922 * k - 79.2970844816548) + m * (-15.310361306967817 * m + 17.575251261109482 * y + 131.35250912493976 * k - 190.9453302588951) + y * (4.444339102852739 * y + 9.8632861493405 * k - 24.86741582555878) + k * (-20.737325471181034 * k - 187.80453709719578),
    255 + c * (0.8842522430003296 * c + 8.078677503112928 * m + 30.89978309703729 * y - 0.23883238689178934 * k - 14.183576799673286) + m * (10.49593273432072 * m + 63.02378494754052 * y + 50.606957656360734 * k - 112.23884253719248) + y * (0.03296041114873217 * y + 115.60384449646641 * k - 193.58209356861505) + k * (-22.33816807309886 * k - 180.12613974708367)].map((v) => c01(v / 255));

  /* ink for a colour when the profile has no table for it: black set by how dark the colour is, then C, M, Y stepped until they match */
  function solveInk(toRgb, r, g, b) {
    const want = [r, g, b], at = (x, k) => toRgb(x[0], x[1], x[2], k); let best = null;
    const attempt = (k, pref) => { const x = [c01(1 - r - k), c01(1 - g - k), c01(1 - b - k)];
      for (let it = 0; it < 16; it++) { const v = at(x, k), e = v.map((q, i) => q - want[i]); if (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] < 1e-8) break;
        const J = [[], [], []]; for (let j = 0; j < 3; j++) { const h = x[j] > .5 ? -.004 : .004, y = x.slice(); y[j] += h; const w = at(y, k); for (let i = 0; i < 3; i++) J[i][j] = (w[i] - v[i]) / h; }
        const [[a, b1, c], [d, e1, f1], [g1, h1, i1]] = J, det = a * (e1 * i1 - f1 * h1) - b1 * (d * i1 - f1 * g1) + c * (d * h1 - e1 * g1); if (Math.abs(det) < 1e-9) break;
        const inv = [[e1 * i1 - f1 * h1, c * h1 - b1 * i1, b1 * f1 - c * e1], [f1 * g1 - d * i1, a * i1 - c * g1, c * d - a * f1], [d * h1 - e1 * g1, b1 * g1 - a * h1, a * e1 - b1 * d]];
        for (let j = 0; j < 3; j++) x[j] = c01(x[j] - (inv[j][0] * e[0] + inv[j][1] * e[1] + inv[j][2] * e[2]) / det); }
      const v = at(x, k), er = v.reduce((s, q, i) => s + (q - want[i]) ** 2, 0), score = Math.max(er, 2e-6) + Math.abs(k - pref) * 1e-6; if (!best || score < best.score) best = { score, er, ink: [...x, k] }; };
    const pref = c01((1 - Math.max(r, g, b) - .2) / .8) ** 1.3; attempt(pref, pref); if (best.er > 2e-6) for (let i = 0; i <= 10; i++) attempt(i / 10, pref);
    return best.ink;
  }

  /* a CMYK space ready to use. bytes: an ICC profile, or nothing for the approximation. opts.bpc: black point compensation (on) */
  function space(bytes, opts = {}) {
    const bpc = opts.bpc !== false; let name = "Approximate SWOP v2", exact, inkOf, builtin = true;
    if (bytes) { const p = parseICC(bytes); if (p.space !== "CMYK") throw new Error(`“${p.name}” isn’t a CMYK print profile`); const A = p.A2B1 || p.A2B0, B = p.B2A1 || p.B2A0; if (!A) throw new Error(p.bad || "This profile has no ink table");
      name = p.name; builtin = false; const xyz = (c, m, y, k) => decodePcs(A.run([c, m, y, k]), p.pcs, A.legacy); let s = [1, 1, 1], t = [0, 0, 0];
      if (bpc) { const P = p.B2A0 || B, ink = P ? P.run(encodePcs([0, 0, 0], p.pcs, P.legacy)) : [0, 0, 0, 1], L = Math.min(50, Math.max(0, xyzToLab(...xyz(...ink))[0])), bp = labToXyz(L, 0, 0); s = D50.map((w, i) => w / (w - bp[i])); t = D50.map((w, i) => -bp[i] * s[i]); } // darkest ink becomes screen black
      exact = (c, m, y, k) => { const v = xyz(c, m, y, k); return xyzToRgb(v[0] * s[0] + t[0], v[1] * s[1] + t[1], v[2] * s[2] + t[2]); };
      inkOf = B ? (r, g, b) => { const v = rgbToXyz(r, g, b); return B.run(encodePcs(v.map((q, i) => (q - t[i]) / s[i]), p.pcs, B.legacy)).map(c01); } : (r, g, b) => solveInk(exact, r, g, b); }
    else { exact = swop; inkOf = (r, g, b) => solveInk(swop, r, g, b); }

    const N = 17, NR = bytes ? 33 : 17; let G4 = null, G3 = null, P3 = null;
    const grid4 = () => { if (G4) return G4; G4 = new Float32Array(N ** 4 * 3); let o = 0; const q = N - 1; for (let c = 0; c < N; c++) for (let m = 0; m < N; m++) for (let y = 0; y < N; y++) for (let k = 0; k < N; k++) { const v = exact(c / q, m / q, y / q, k / q); G4[o++] = v[0] * 255; G4[o++] = v[1] * 255; G4[o++] = v[2] * 255; } return G4; };
    const grid3 = () => { if (G3) return G3; G3 = new Float32Array(NR ** 3 * 4); let o = 0; const q = NR - 1; for (let r = 0; r < NR; r++) for (let g = 0; g < NR; g++) for (let b = 0; b < NR; b++) { const v = inkOf(r / q, g / q, b / q); for (let i = 0; i < 4; i++) G3[o++] = v[i] * 255; } return G3; };
    // what each screen colour looks like once printed, and how far off it is (Lab distance)
    const gridP = () => { if (P3) return P3; const g3 = grid3(), n = g3.length / 4, q = NR - 1; P3 = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const v = exact(g3[i * 4] / 255, g3[i * 4 + 1] / 255, g3[i * 4 + 2] / 255, g3[i * 4 + 3] / 255), w = [Math.floor(i / NR / NR) / q, Math.floor(i / NR) % NR / q, i % NR / q], a = xyzToLab(...rgbToXyz(...v)), b = xyzToLab(...rgbToXyz(...w));
        for (let k = 0; k < 3; k++) P3[i * 4 + k] = v[k] * 255; P3[i * 4 + 3] = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); } return P3; };
    const o3 = new Float32Array(4), look3 = (T, r, g, b) => { const k = (NR - 1) / 255; r *= k; g *= k; b *= k; const m = NR - 2, r0 = Math.min(m, r | 0), g0 = Math.min(m, g | 0), b0 = Math.min(m, b | 0), fr = r - r0, fg = g - g0, fb = b - b0, i0 = ((r0 * NR + g0) * NR + b0) * 4, R = NR * NR * 4, Q = NR * 4;
      for (let i = 0; i < 4; i++) { const i1 = i0 + i, a = T[i1] + (T[i1 + 4] - T[i1]) * fb, c = T[i1 + Q] + (T[i1 + Q + 4] - T[i1 + Q]) * fb, e = T[i1 + R] + (T[i1 + R + 4] - T[i1 + R]) * fb, h = T[i1 + R + Q] + (T[i1 + R + Q + 4] - T[i1 + R + Q]) * fb, x = a + (c - a) * fg, y = e + (h - e) * fg; o3[i] = x + (y - x) * fr; } return o3; };

    /* cmy and k: RGBA pixels holding upside-down ink (cmy in R, G, B; k in R). Writes screen colour into out (may be cmy itself). */
    function planesToRgb(cmy, kk, out) { const T = grid4(), S1 = 3, S2 = N * 3, S3 = N * N * 3, S4 = N * N * N * 3, q = (N - 1) / 255, M = N - 2; let last = -1, lr = 0, lg = 0, lb = 0;
      for (let i = 0; i < cmy.length; i += 4) { const A = cmy[i + 3]; if (!A) { out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0; continue; }
        const c = 255 - cmy[i], m = 255 - cmy[i + 1], y = 255 - cmy[i + 2], k = 255 - kk[i], key = c << 24 | m << 16 | y << 8 | k;
        if (key !== last || !i) { last = key; const pc = c * q, pm = m * q, py = y * q, pk = k * q, c0 = Math.min(M, pc | 0), m0 = Math.min(M, pm | 0), y0 = Math.min(M, py | 0), k0 = Math.min(M, pk | 0), fc = pc - c0, fm = pm - m0, fy = py - y0, fk = pk - k0, at = c0 * S4 + m0 * S3 + y0 * S2 + k0 * S1;
          let r = 0, g = 0, b = 0; for (let j = 0; j < 8; j++) { const w = (j & 4 ? fc : 1 - fc) * (j & 2 ? fm : 1 - fm) * (j & 1 ? fy : 1 - fy); if (!w) continue; const p = at + (j & 4 ? S4 : 0) + (j & 2 ? S3 : 0) + (j & 1 ? S2 : 0), w1 = w * fk, w0 = w - w1; r += T[p] * w0 + T[p + 3] * w1; g += T[p + 1] * w0 + T[p + 4] * w1; b += T[p + 2] * w0 + T[p + 5] * w1; }
          lr = r + .5 | 0; lg = g + .5 | 0; lb = b + .5 | 0; }
        out[i] = lr; out[i + 1] = lg; out[i + 2] = lb; out[i + 3] = A; } return out; }
    function rgbToPlanes(rgb, cmy, kk) { const T = grid3(); let last = -1, a0 = 255, a1 = 255, a2 = 255, a3 = 255;
      for (let i = 0; i < rgb.length; i += 4) { const A = rgb[i + 3], key = rgb[i] << 16 | rgb[i + 1] << 8 | rgb[i + 2]; if (key !== last) { last = key; const v = look3(T, rgb[i], rgb[i + 1], rgb[i + 2]); a0 = 255.5 - v[0] | 0; a1 = 255.5 - v[1] | 0; a2 = 255.5 - v[2] | 0; a3 = 255.5 - v[3] | 0; }
        cmy[i] = a0; cmy[i + 1] = a1; cmy[i + 2] = a2; kk[i] = kk[i + 1] = kk[i + 2] = a3; cmy[i + 3] = kk[i + 3] = A; } }
    /* shows RGB pixels as they would print, in place; returns the share (0..1) that print can't match closely */
    function proof(px) { const T = gridP(); let n = 0, out = 0, last = -1, r = 0, g = 0, b = 0, far = 0; for (let i = 0; i < px.length; i += 4) { if (!px[i + 3]) continue; n++; const key = px[i] << 16 | px[i + 1] << 8 | px[i + 2]; if (key !== last) { last = key; const v = look3(T, px[i], px[i + 1], px[i + 2]); r = v[0]; g = v[1]; b = v[2]; far = v[3] > 5 ? 1 : 0; } out += far; px[i] = r + .5; px[i + 1] = g + .5; px[i + 2] = b + .5; } return n ? out / n : 0; }
    return { name, builtin, exact, inkOf, planesToRgb, rgbToPlanes, proof, ink: (r, g, b) => { const v = look3(grid3(), r, g, b); return [v[0], v[1], v[2], v[3]]; } };
  }

  /* any colour ag-psd can hand us, as screen RGB 0..255. cm: a CMYK space, for ink colours */
  function colorRGB(c, cm) {
    if (!c) return [0, 0, 0]; if ("r" in c) return [c.r, c.g, c.b]; if ("fr" in c) return [c.fr, c.fg, c.fb].map((v) => c01(v) * 255);
    if ("h" in c) { const h = c.h * 6, q = (n) => { const k = (n + h) % 6; return (c.b - c.b * c.s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; }; return [q(5), q(3), q(1)]; }
    if ("c" in c) return (cm || (dflt ||= space())).exact(c.c / 255, c.m / 255, c.y / 255, (c.k || 0) / 255).map((v) => v * 255);
    if ("l" in c) return xyzToRgb(...labToXyz(c.l * 100, c.a * (c.a < 0 ? 128 : 127), c.b * (c.b < 0 ? 128 : 127))).map((v) => v * 255);
    if ("k" in c) return [255 - c.k, 255 - c.k, 255 - c.k]; return [0, 0, 0];
  }
  let dflt = null;

  /* the flattened picture at the end of a PSD, written as ink, so other programs also show the right print colours.
     file: PSD bytes whose layers are already right; cmy, k: upside-down ink planes. Returns the new file. */
  function setComposite(file, w, h, cmy, kk) {
    const d = new DataView(file.buffer, file.byteOffset, file.byteLength), big = d.getUint16(4) === 2; let p = 26; p += 4 + d.getUint32(p); p += 4 + d.getUint32(p); p += big ? 8 + d.getUint32(p) * 4294967296 + d.getUint32(p + 4) : 4 + d.getUint32(p);
    const ch = d.getUint16(12), rows = [], lens = []; let total = 0;
    for (let c = 0; c < ch; c++) for (let y = 0; y < h; y++) { const src = c === 3 ? kk : cmy, off = c === 3 ? 0 : c === 4 ? 3 : c, row = new Uint8Array(w); for (let x = 0; x < w; x++) row[x] = src[(y * w + x) * 4 + off]; const r = packBits(row); rows.push(r); lens.push(r.length); total += r.length; }
    const lb = big ? 4 : 2, out = new Uint8Array(p + 2 + lens.length * lb + total), o = new DataView(out.buffer); out.set(file.subarray(0, p)); o.setUint16(p, 1); p += 2; for (const n of lens) { big ? o.setUint32(p, n) : o.setUint16(p, n); p += lb; } for (const r of rows) { out.set(r, p); p += r.length; } return out;
  }
  /* the other way: the flattened picture of an 8-bit CMYK PSD as ink planes, or null when it's stored another way */
  function compositePlanes(raw, psd) {
    if (!raw || raw.length < 2 || (psd.bitsPerChannel || 8) !== 8) return null; const w = psd.width, h = psd.height, inf = psd.rawCompositeDataInfo || {}, n = psd.channels, d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), kind = d.getUint16(0), cmy = new Uint8ClampedArray(w * h * 4).fill(255), k = new Uint8ClampedArray(w * h * 4).fill(255);
    if (kind > 1 || n < 4) return null; const lb = inf.large ? 4 : 2; let p = kind ? 2 + n * h * lb : 2; const want = inf.globalAlpha && n > 4 ? 5 : 4;
    for (let c = 0; c < want; c++) { const t = c === 3 ? k : cmy, o = c === 3 ? 0 : c === 4 ? 3 : c; for (let y = 0; y < h; y++) { let at = y * w * 4 + o; const put = (v) => { t[at] = v; if (c === 3) t[at + 1] = t[at + 2] = v; at += 4; };
        if (!kind) { for (let x = 0; x < w; x++) put(raw[p++]); continue; } const i = 2 + (c * h + y) * lb, end = p + (inf.large ? d.getUint32(i) : d.getUint16(i)); let x = 0; while (p < end && x < w) { const b = raw[p++]; if (b < 128) { for (let j = 0; j <= b && x < w; j++, x++) put(raw[p + j]); p += b + 1; } else if (b > 128) { for (let j = 0; j < 257 - b && x < w; j++, x++) put(raw[p]); p++; } } p = end; } }
    return { cmy, k }; }
  function packBits(row) { const out = [], n = row.length; let i = 0; while (i < n) { let r = 1; while (r < 128 && i + r < n && row[i + r] === row[i]) r++; if (r > 2) { out.push(257 - r, row[i]); i += r; continue; }
      let j = i; while (j < n && j - i < 128 && !(j + 2 < n && row[j] === row[j + 1] && row[j] === row[j + 2])) j++; out.push(j - i - 1); for (; i < j; i++) out.push(row[i]); } return Uint8Array.from(out); }

  root.cbPsdColor = { parseICC, space, colorRGB, setComposite, compositePlanes, packBits, labToXyz, xyzToLab, xyzToRgb, rgbToXyz };
})(typeof window !== "undefined" ? window : globalThis);
