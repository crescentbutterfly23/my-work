/* Imported brushes: Procreate (.brush / .brushset), GIMP (.gbr) and plain tip images (PNG/JPG).
   Everything is read in the browser. Each brush becomes { id, name, src, shape, grain, spacing,
   size, flow, jitter, scatter, follow, pSize, pFlow, minSize, from }, where shape/grain are image
   URLs. cbBrushStamp() paints a stroke from points [{x, y, p}] onto a canvas. */
(function () {
  if (window.cbBrushes) return;

  /* ---------- ZIP (Procreate files are ZIPs) ---------- */
  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), out = {};
    let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("This file isn't a brush archive.");
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (name.endsWith("/")) continue;
      const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true), data = u8.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + csize);
      out[name] = { method, data };
    }
    return {
      names: Object.keys(out),
      async get(name) { const f = out[name]; if (!f) return null; if (f.method === 0) return f.data;
        if (f.method !== 8) throw new Error("Unsupported compression in " + name);
        if (!window.DecompressionStream) throw new Error("This browser can't open brush files. Update Safari or try Chrome.");
        return new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); },
    };
  }

  /* ---------- binary plist (Procreate's Brush.archive) → flat { key: value } ---------- */
  function bplist(u8) {
    try {
      if (new TextDecoder().decode(u8.subarray(0, 8)) !== "bplist00") return {};
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), L = u8.length, os = u8[L - 26], rs = u8[L - 25];
      const num = Number(dv.getBigUint64(L - 24)), top = Number(dv.getBigUint64(L - 16)), ot = Number(dv.getBigUint64(L - 8));
      const rd = (o, s) => { let v = 0; for (let i = 0; i < s; i++) v = v * 256 + u8[o + i]; return v; };
      const off = (i) => rd(ot + i * os, os);
      const len = (o) => { const lo = u8[o] & 15; if (lo !== 15) return [lo, o + 1]; const m = u8[o + 1], s = 1 << (m & 15); return [rd(o + 2, s), o + 2 + s]; };
      const obj = (i, d = 0) => { if (d > 40) return null; const o = off(i), t = u8[o] >> 4, lo = u8[o] & 15;
        if (t === 0) return lo === 8 ? false : lo === 9 ? true : null;
        if (t === 1) { const s = 1 << lo; return s === 8 ? Number(dv.getBigInt64(o + 1)) : rd(o + 1, s); }
        if (t === 2) return lo === 2 ? dv.getFloat32(o + 1) : dv.getFloat64(o + 1);
        if (t === 5) { const [n, s] = len(o); return new TextDecoder("latin1").decode(u8.subarray(s, s + n)); }
        if (t === 6) { const [n, s] = len(o); let r = ""; for (let k = 0; k < n; k++) r += String.fromCharCode(dv.getUint16(s + k * 2)); return r; }
        if (t === 8) return { uid: rd(o + 1, lo + 1) };
        if (t === 10) { const [n, s] = len(o); return Array.from({ length: n }, (_, k) => obj(rd(s + k * rs, rs), d + 1)); }
        if (t === 13) { const [n, s] = len(o), r = {}; for (let k = 0; k < n; k++) r[obj(rd(s + k * rs, rs), d + 1)] = obj(rd(s + (n + k) * rs, rs), d + 1); return r; }
        return null; };
      const root = obj(top), objs = root && root.$objects; if (!Array.isArray(objs)) return {};
      const flat = {}, deref = (v) => (v && typeof v === "object" && "uid" in v ? objs[v.uid] : v);
      for (const o of objs) if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) { if (k.startsWith("$")) continue; const r = deref(v); if (r == null || typeof r === "object") continue; if (!(k in flat)) flat[k] = r; }
      return flat;
    } catch (e) { return {}; }
  }

  const blobURL = (u8, type = "image/png") => URL.createObjectURL(new Blob([u8], { type }));
  const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
  const uid = () => "br" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function fromProcreate(s, shape, grain, from) {
    const has = (k) => typeof s[k] === "number";
    return { id: uid(), name: String(s.name || "Brush").slice(0, 40), from, shape, grain,
      spacing: Math.min(2, Math.max(.02, num(s.plotSpacing, .1))), jitter: Math.min(1, num(s.plotJitter, 0)), scatter: Math.min(1, num(s.shapeScatter, 0)),
      size: Math.round(Math.max(4, Math.min(200, 12 + num(s.maxSize, .25) * 120))), flow: Math.min(1, Math.max(.05, num(s.paintOpacity, 1))),
      pSize: has("dynamicsPressureSize") ? Math.min(1, s.dynamicsPressureSize) : .6, pFlow: has("dynamicsPressureOpacity") ? Math.min(1, s.dynamicsPressureOpacity) : .2,
      minSize: Math.min(1, num(s.minSize, .1)), follow: s.shapeOrientation !== 1 && s.shapeAzimuth !== false };
  }

  /* GIMP .gbr: a header, then 8-bit grey (or RGBA) pixels */
  function gbr(u8, from) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), hs = dv.getUint32(0), w = dv.getUint32(8), h = dv.getUint32(12), bpp = dv.getUint32(16), sp = dv.getUint32(24);
    const name = new TextDecoder().decode(u8.subarray(28, hs)).replace(/\0+$/, "") || "GIMP brush";
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), id = g.createImageData(w, h), px = u8.subarray(hs);
    for (let i = 0; i < w * h; i++) { const a = bpp === 1 ? px[i] : px[i * 4 + 3]; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = a; }
    g.putImageData(id, 0, 0);
    return { id: uid(), name: name.slice(0, 40), from, shape: c.toDataURL("image/png"), grain: "", spacing: Math.max(.02, (sp || 25) / 100), size: Math.min(200, Math.max(8, w)), flow: 1, jitter: 0, scatter: 0, pSize: .6, pFlow: .2, minSize: .1, follow: false, alphaTip: 1 };
  }

  /* Photoshop .abr (v6 and later: Photoshop CS onwards). The brush tips live in the "samp" section as
     8- or 16-bit greyscale, raw or PackBits-compressed; brightness is the paint. Names come from the file. */
  function abr(u8, base) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), ver = dv.getUint16(0), sub = dv.getUint16(2), out = [];
    if (ver < 6) throw new Error("This is an old Photoshop brush file (version " + ver + "). Open it in Photoshop and save the brushes again, or export the tips as PNGs.");
    const tag = (o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
    let p = 4, samp = null, desc = null;
    while (p + 12 <= u8.length) { if (tag(p) !== "8BIM") break; const t = tag(p + 4), n = dv.getUint32(p + 8); if (t === "samp") samp = [p + 12, p + 12 + n]; if (t === "desc") desc = [p + 12, p + 12 + n]; p += 12 + n + (n % 2 ? 1 : 0); }
    // brush names: each brush has a "Nm  TEXT" entry (then one for its source file); plain numbers get the pack's name in front
    const names = []; if (desc) { for (let k = desc[0]; k < desc[1] - 12; k++) if (u8[k] === 78 && u8[k + 1] === 109 && u8[k + 2] === 32 && u8[k + 3] === 32 && tag(k + 4) === "TEXT") {
      const L = dv.getUint32(k + 8); let t = ""; for (let j = 0; j < L; j++) t += String.fromCharCode(dv.getUint16(k + 12 + j * 2)); names.push(t.replace(/\0+$/, "").trim()); k += 12 + L * 2 - 1; } }
    // each brush lists its name, then its sampled tip's name (a copy, or the .psd it came from): keep the first of each pair
    if (names.length % 2 === 0 && names.every((n, k) => k % 2 === 0 || n === names[k - 1] || /\.(psd|png|jpe?g|tiff?)$/i.test(n))) for (let k = names.length - 1; k > 0; k -= 2) names.splice(k, 1);
    const pack = base.replace(/[_-]+/g, " ").replace(/\b(free|photoshop|brushes?|abr)\b/gi, "").replace(/\s+\d+\s*$/, "").replace(/\s+/g, " ").trim() || base;
    const nameOf = (k) => { const n = names[k]; return !n ? pack + " " + (k + 1) : /^\d+$/.test(n) ? pack + " " + n : n; };
    if (!samp) throw new Error("No brush tips found in this .abr file. Some newer Photoshop brushes keep only settings; export the tip as a PNG instead.");
    let q = samp[0], i = 0;
    while (q + 4 < samp[1] && out.length < 200) {
      const size = dv.getUint32(q); let end = size; while (end % 4) end++; const next = q + 4 + end; let r = q + 4;
      try {
        r += 37; r += sub === 1 ? 10 : 264;
        const top = dv.getInt32(r), left = dv.getInt32(r + 4), bottom = dv.getInt32(r + 8), right = dv.getInt32(r + 12), depth = dv.getUint16(r + 16), comp = u8[r + 18]; r += 19;
        const w = right - left, h = bottom - top, bpp = depth >> 3 || 1;
        if (w > 0 && h > 0 && w <= 5000 && h <= 5000) {
          let px = new Uint8Array(w * h * bpp);
          if (!comp) px = u8.subarray(r, r + w * h * bpp);
          else { const rows = []; for (let k = 0; k < h * (bpp === 2 ? 2 : 1); k++) rows.push(dv.getUint16(r + k * 2)); let s = r + rows.length * 2, o = 0;
            for (const n of rows) { const e = s + n; while (s < e) { const c = (u8[s++] << 24) >> 24; if (c >= 0) { for (let k = 0; k <= c; k++) px[o++] = u8[s++]; } else if (c !== -128) { const v = u8[s++]; for (let k = 0; k < 1 - c; k++) px[o++] = v; } } } }
          // big tips (lens flares come at 5000 px) are averaged down to 1024 px as they are decoded, so a pack doesn't eat the iPad's memory
          const f = Math.max(1, Math.ceil(Math.max(w, h) / 1024)), W = Math.ceil(w / f), H = Math.ceil(h / f);
          const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), id = g.createImageData(W, H);
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let yy = y * f; yy < Math.min(h, y * f + f); yy++) for (let xx = x * f; xx < Math.min(w, x * f + f); xx++) { s += px[(yy * w + xx) * bpp]; c++; }
            const k = y * W + x; id.data[k * 4] = id.data[k * 4 + 1] = id.data[k * 4 + 2] = 255; id.data[k * 4 + 3] = s / c; }
          g.putImageData(id, 0, 0);
          // a wide or big tip (a flare, a wash, an underline) is a stamp: one tap, one print; small round ones paint lines
          const big = Math.max(w, h) > 600;
          out.push({ id: uid(), name: nameOf(i).slice(0, 40), pack, from: "Photoshop", shape: cv.toDataURL("image/png"), grain: "", spacing: big ? .6 : .25, size: Math.min(600, Math.max(8, Math.round(Math.max(w, h) / (big ? 6 : 4)))), flow: 1, jitter: 0, scatter: 0, pSize: big ? .2 : .6, pFlow: .2, minSize: .1, follow: w > h * 3, alphaTip: 1 }); i++;
        }
      } catch (e) {}
      if (next <= q) break; q = next;
    }
    { const seen = {}; out.forEach((b) => { seen[b.name] = (seen[b.name] || 0) + 1; if (seen[b.name] > 1) b.name = (b.name + " " + String.fromCharCode(96 + seen[b.name])).slice(0, 40); }); }
    if (!out.length) throw new Error("Couldn’t read the brush tips in this .abr file. Export them as PNGs from Photoshop and import those.");
    return out;
  }
  async function read(file) {
    const n = file.name.toLowerCase(), buf = await file.arrayBuffer(), base = file.name.replace(/\.[^.]+$/, "");
    if (/\.(png|jpe?g|webp)$/.test(n)) return [{ id: uid(), name: base.slice(0, 40), from: "image", shape: URL.createObjectURL(file), grain: "", spacing: .12, size: 40, flow: 1, jitter: 0, scatter: 0, pSize: .6, pFlow: .2, minSize: .1, follow: false }];
    if (n.endsWith(".gbr")) return [gbr(new Uint8Array(buf), "GIMP")];
    if (n.endsWith(".abr")) return abr(new Uint8Array(buf), base);
    if (/\.(brush|brushset|zip)$/.test(n)) {
      const z = await unzip(buf), out = [];
      const dirs = [...new Set(z.names.filter((x) => /(^|\/)Brush\.archive$/.test(x)).map((x) => x.replace(/Brush\.archive$/, "")))];
      for (const d of dirs) {
        const shape = await z.get(d + "Shape.png"), grain = await z.get(d + "Grain.png"), arc = await z.get(d + "Brush.archive");
        if (!shape) continue;
        const b = fromProcreate(arc ? bplist(arc) : {}, blobURL(shape), grain ? blobURL(grain) : "", "Procreate");
        if (b.name === "Brush" && dirs.length === 1) b.name = base.slice(0, 40);
        out.push(b);
      }
      // a zip of brushes (as sold online): open each .brush/.brushset inside
      if (!out.length) for (const x of z.names.filter((x) => /\.(brush|brushset)$/i.test(x) && !x.includes("__MACOSX"))) { const d = await z.get(x); if (d) out.push(...(await read(new File([d], x.split("/").pop())))); }
      if (!out.length) throw new Error("No brushes found in " + file.name + ".");
      return out;
    }
    throw new Error("Brush files supported: Procreate .brush / .brushset, GIMP .gbr, or a PNG/JPG brush tip.");
  }

  /* ---------- painting ---------- */
  const imgs = {};
  const load = (src) => imgs[src] || (imgs[src] = new Promise((r) => { if (!src) return r(null); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }));
  // Procreate tips are white-on-black: brightness is the paint. Tips with transparency use their alpha.
  async function mask(src, alphaTip) {
    const im = await load(src); if (!im) return null; const s = Math.min(512, Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * s / Math.max(im.naturalWidth, im.naturalHeight))); c.height = Math.max(1, Math.round(im.naturalHeight * s / Math.max(im.naturalWidth, im.naturalHeight)));
    const g = c.getContext("2d"); g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    let hasA = false; for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { hasA = true; break; }
    for (let i = 0; i < p.length; i += 4) { const l = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255, a = alphaTip || hasA ? p[i + 3] * (hasA && !alphaTip ? 1 : 1) : 255 * l; p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = hasA ? p[i + 3] : a; }
    g.putImageData(d, 0, 0); return c;
  }
  const tinted = {};
  async function tip(b, color) { const k = b.shape + "|" + color; if (tinted[k]) return tinted[k];
    const m = await mask(b.shape, b.alphaTip); if (!m) return null; const c = document.createElement("canvas"); c.width = m.width; c.height = m.height; const g = c.getContext("2d");
    g.drawImage(m, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return (tinted[k] = c); }

  /* pts: [{x, y, p}] in canvas pixels, p = pressure 0–1 (0.5 when unknown). size in canvas pixels. */
  async function stamp(ctx, b, pts, color, size) {
    const t = await tip(b, color); if (!t || !pts.length) return;
    const ar = t.height / t.width, sp = Math.max(1, size * b.spacing);
    const draw = (x, y, p, ang) => { const s = size * (1 - b.pSize + b.pSize * Math.max(b.minSize, p)) * (b.sizeJit ? 1 - Math.random() * b.sizeJit : 1), a = b.flow * (1 - b.pFlow + b.pFlow * p);
      const jx = b.scatter ? (Math.random() - .5) * size * b.scatter * 2 : 0, jy = b.scatter ? (Math.random() - .5) * size * b.scatter * 2 : 0;
      ctx.save(); ctx.globalAlpha = Math.max(.02, Math.min(1, a)); ctx.translate(x + jx, y + jy); if (b.angle) ctx.rotate(b.angle * Math.PI / 180); if (b.follow) ctx.rotate(ang); if (b.jitter) ctx.rotate((Math.random() - .5) * Math.PI * b.jitter);
      ctx.drawImage(t, -s / 2, -s * ar / 2, s, s * ar); ctx.restore(); };
    let carry = 0; draw(pts[0].x, pts[0].y, pts[0].p, 0);
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], q = pts[i], d = Math.hypot(q.x - a.x, q.y - a.y); if (!d) continue; const ang = Math.atan2(q.y - a.y, q.x - a.x);
      let s = sp - carry; while (s <= d) { const f = s / d; draw(a.x + (q.x - a.x) * f, a.y + (q.y - a.y) * f, a.p + (q.p - a.p) * f, ang); s += sp; } carry = d - (s - sp); }
  }
  // grain: the texture inside the stroke, like paper tooth
  async function grain(ctx, b, w, h, scale) { if (!b.grain) return; const m = await mask(b.grain); if (!m) return;
    const c = document.createElement("canvas"), sz = Math.max(64, Math.round(256 * (scale || 1))); c.width = c.height = sz; c.getContext("2d").drawImage(m, 0, 0, sz, sz);
    ctx.save(); ctx.globalCompositeOperation = "destination-in"; ctx.fillStyle = ctx.createPattern(c, "repeat"); ctx.fillRect(0, 0, w, h); ctx.restore(); }

  // turn blob: tips into data: URLs so a brush can be saved and reused later
  // tips are kept at most 512 px, so a whole library fits in the Studio's free database
  // upload(blob) → url: when given, each tip is saved as its own file and the library keeps only the link
  // (75 Photoshop tips as data URLs would be several MB, more than one database record holds)
  async function portable(b, upload) { const conv = async (u) => { if (!u || /^\/|^https?:/.test(u)) return u; if (!upload && u.startsWith("data:") && u.length < 400000) return u; const im = await load(u); if (!im) return "";
      const k = Math.min(1, 512 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      if (upload) return upload(await new Promise((r) => c.toBlob(r, "image/png")));
      return c.toDataURL("image/png"); };
    return { ...b, shape: await conv(b.shape), grain: await conv(b.grain) }; }

  // a small S-curve stroke (or one print, for stamp brushes) to show what a brush paints
  async function preview(b, w, h, color) { const c = document.createElement("canvas"), dpr = Math.min(2, devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; const g = c.getContext("2d"); g.scale(dpr, dpr);
    const stampy = b.spacing >= .5 && !b.scatter;
    if (stampy) { await stamp(g, { ...b, pSize: 0, jitter: 0, sizeJit: 0, scatter: 0 }, [{ x: w / 2, y: h / 2, p: 1 }], color, Math.min(w, h) * .9); return c; }
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push({ x: w * .08 + t * w * .84, y: h / 2 + Math.sin(t * Math.PI * 2) * h * .22, p: Math.sin(t * Math.PI) * .8 + .2 }); }
    await stamp(g, b, pts, color, Math.min(h * .45, Math.max(6, b.size * .4))); await grain(g, b, w, h, 1); return c; }

  window.cbBrushes = { read, stamp, grain, portable, preview, load };
})();
