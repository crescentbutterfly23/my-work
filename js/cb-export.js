/* Export a design (template object {w,h,fill,bg,boxes}, boxes in 0-1 fractions) as files other programs open editable:
   SVG, HTML, PDF, AI (a PDF Illustrator opens), PSD (layers, live text) and PNG. Used by the Brand canvas (js/cb-canvas.js)
   and the Workshop (desk/templates.html: designSVG).
   How: each layer is drawn on its own by calendar/templates.js (cbRenderCustom), the same renderer the app uses, so
   every export matches the screen. While a text layer draws, its fillText calls are recorded: that gives each line's
   words, font, size, colour and exact place, which become live text. Plain shapes become vector paths. Anything
   else (photos, brush strokes, gradients, shadows, masks) becomes a picture of just that layer, in its place.
   Needs calendar/templates.js. PSD needs js/vendor/ag-psd.js (MIT), loaded the first time a PSD is made. */
(() => {
  const r2 = (v) => Math.round(v * 100) / 100;
  const ex = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const famOf = (brand, f) => { const F = ((brand && brand.fonts) || []).filter((x) => x && x.name);
    return f === "head" ? ((F.find((x) => /head|title|display/i.test(x.use || "")) || F[0] || {}).name || "Georgia") : f === "body" ? ((F.find((x) => /body|text|copy/i.test(x.use || "")) || F[1] || F[0] || {}).name || "Helvetica") : f || "Helvetica"; };
  const abs = (u) => new URL(/^(https?:|data:|blob:|\/)/.test(u) ? u : "../calendar/" + u, location.href).href;

  /* ---------- vector shapes ---------- */
  // one shape box as SVG markup in a W×H frame (rect, ellipse, line, polygon, star, pen path, brush paths)
  function shapeSVG(b, W, H) {
    const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H, cx = x + w / 2, cy = y + h / 2, k = b.shape || "rect";
    const open = k === "line" || (k === "path" && !b.closed && !(b.paths || []).length);
    const tf = [b.rot ? `rotate(${b.rot} ${r2(cx)} ${r2(cy)})` : "", b.flipX || b.flipY ? `translate(${r2(cx)} ${r2(cy)}) scale(${b.flipX ? -1 : 1} ${b.flipY ? -1 : 1}) translate(${r2(-cx)} ${r2(-cy)})` : ""].filter(Boolean).join(" ");
    const g = (inner) => `<g${tf ? ` transform="${tf}"` : ""}${b.opacity != null && b.opacity < 1 ? ` opacity="${b.opacity}"` : ""}${b.blend && b.blend !== "source-over" ? ` style="mix-blend-mode:${ex(b.blend)}"` : ""}>${inner}</g>`;
    const paint = ` fill="${open || !b.fill || b.fill === "none" ? "none" : ex(b.fill)}"${b.stroke && b.stroke !== "none" && b.sw > 0 ? ` stroke="${ex(b.stroke)}" stroke-width="${r2(b.sw)}" stroke-linejoin="round" stroke-linecap="round"` : ""}`;
    let d = "";
    if (k === "rect") { const rr = Math.min(w, h) / 2 * Math.min(1, Math.max(0, b.r || 0)); return g(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}"${rr ? ` rx="${r2(rr)}"` : ""}${paint}/>`); }
    if (k === "ellipse") return g(`<ellipse cx="${r2(cx)}" cy="${r2(cy)}" rx="${r2(w / 2)}" ry="${r2(h / 2)}"${paint}/>`);
    if (k === "line") d = `M${r2(x)} ${r2(cy)}H${r2(x + w)}`;
    else if (k === "polygon" || k === "star") { const n = Math.max(3, Math.min(24, b.sides || (k === "star" ? 5 : 6))), inn = k === "star" ? Math.min(.95, Math.max(.1, b.inner || .45)) : 1, m = k === "star" ? n * 2 : n;
      for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / m, rr = k === "star" && i % 2 ? inn : 1; d += (i ? "L" : "M") + r2(cx + Math.cos(a) * w / 2 * rr) + " " + r2(cy + Math.sin(a) * h / 2 * rr); } d += "Z"; }
    else if (k === "path" && (b.paths || []).length) d = b.paths.filter((P) => P && P.length > 2).map((P) => P.map((q, i) => (i ? "L" : "M") + r2(x + q[0] * w) + " " + r2(y + q[1] * h)).join("") + "Z").join("");
    else if (k === "path") { const P = b.pts || [], X = (v) => r2(x + v * w), Y = (v) => r2(y + v * h);
      P.forEach((q, i) => { if (!i) { d += `M${X(q.x)} ${Y(q.y)}`; return; } const o = P[i - 1]; d += `C${X(o.ox ?? o.x)} ${Y(o.oy ?? o.y)} ${X(q.ix ?? q.x)} ${Y(q.iy ?? q.y)} ${X(q.x)} ${Y(q.y)}`; });
      if (b.closed && P.length > 2) { const o = P[P.length - 1], q = P[0]; d += `C${X(o.ox ?? o.x)} ${Y(o.oy ?? o.y)} ${X(q.ix ?? q.x)} ${Y(q.iy ?? q.y)} ${X(q.x)} ${Y(q.y)}Z`; } }
    return d ? g(`<path d="${d}"${paint}${(b.paths || []).length ? ' fill-rule="nonzero"' : ""}/>`) : ""; }
  // a shape the vector writer draws the same as the screen: plain colours, no mask, gradient, effect or combined parts
  const VSHAPES = ["rect", "ellipse", "line", "polygon", "star", "path"];
  const plainShape = (b) => b.type === "shape" && VSHAPES.includes(b.shape || "rect") && !b.fillGrad && !b.strokeGrad && !b.mask && !b.maskImg && !b.fx && !b._clip && !b.anim;

  /* The Workshop's editable SVG (kept as it was, now shared): shapes, text from the layer's own settings, placed images */
  function designSVG(t, brand) {
    const W = t.w || 1080, H = t.h || 1350, out = [];
    if (t.fill && !/^(none|transparent)$/i.test(t.fill)) out.push(`<rect width="${W}" height="${H}" fill="${ex(t.fill)}"/>`);
    for (const b of t.boxes || []) { if (b.hidden) continue;
      const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H, cx = x + w / 2, cy = y + h / 2;
      const tf = [b.rot ? `rotate(${b.rot} ${r2(cx)} ${r2(cy)})` : "", b.flipX || b.flipY ? `translate(${r2(cx)} ${r2(cy)}) scale(${b.flipX ? -1 : 1} ${b.flipY ? -1 : 1}) translate(${r2(-cx)} ${r2(-cy)})` : ""].filter(Boolean).join(" ");
      const g = (inner) => out.push(`<g${tf ? ` transform="${tf}"` : ""}${b.opacity != null && b.opacity < 1 ? ` opacity="${b.opacity}"` : ""}${b.blend && b.blend !== "source-over" ? ` style="mix-blend-mode:${ex(b.blend)}"` : ""}>${inner}</g>`);
      if (b.type === "shape") { const s = shapeSVG(b, W, H); if (s) out.push(s); continue; }
      if (b.type === "text") { const txt = b.fixed ? (b.ph || "") : (b.sample || b.ph || ""); if (!txt) continue;
        const size = b.size || 48, lh = (b.lh || 1.15) * size, anchor = b.align === "center" ? "middle" : b.align === "right" ? "end" : "start", tx = b.align === "center" ? cx : b.align === "right" ? x + w : x;
        const lines = String(b.upper || b.case === "upper" ? txt.toUpperCase() : txt).replace(/\*/g, "").split("\n");
        g(`<text font-family="${ex(famOf(brand, b.font))}" font-size="${r2(size)}" font-weight="${b.weight || 400}"${b.italic ? ' font-style="italic"' : ""} fill="${ex(b.color || "#14100f")}" text-anchor="${anchor}"${b.ls ? ` letter-spacing="${r2(b.ls / 100 * size)}"` : ""}>${lines.map((l, i) => `<tspan x="${r2(tx)}" y="${r2(y + size + i * lh)}">${ex(l)}</tspan>`).join("")}</text>`); continue; }
      if (b.type === "image" && b.url) g(`<image href="${ex(abs(b.url))}" x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" preserveAspectRatio="xMidYMid meet"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${out.join("")}</svg>`; }

  /* ---------- layers, drawn by the app's own renderer ---------- */
  const LN = (b, i) => b.name || b.label || (b.type === "text" ? String(b.sample || b.ph || "Text").split("\n")[0].slice(0, 40) : b.type === "shape" ? (b.shape || "Shape").replace(/^./, (c) => c.toUpperCase()) : b.type === "image" ? "Picture" : b.type === "photo" ? "Photo" : b.type === "logo" ? "Logo" : "Layer " + (i + 1));
  const clone = (q) => { const c = JSON.parse(JSON.stringify(q)); for (const k of ["img", "maskImg", "sampleImg"]) if (q[k]) Object.defineProperty(c, k, { value: q[k], writable: true, enumerable: false, configurable: true }); return c; };
  // the words a design shows: what was typed, or the sample text for a template; the photo spots' sample pictures
  const fieldsOf = (T) => { const F = {}, P = {}; for (const b of T.boxes || []) { if (b.type === "text" && !b.fixed && (b.sample || b.ph)) F[b.id] = b.sample || b.ph; if (b.type === "photo" && b.sampleImg) P[b.id] = b.sampleImg; } return { F, P }; };
  let REC = null; const P2 = CanvasRenderingContext2D.prototype, fT = P2.fillText;
  function draw(T, brand, logoImg, F, photos, rec) { const cv = document.createElement("canvas"), keep = window.cbMotionT; window.cbMotionT = null;
    if (rec) { REC = { cv, out: rec }; P2.fillText = function (t, x, y, mw) { if (REC && this.canvas === REC.cv && this.globalAlpha > .001) { const M = this.getTransform(); REC.out.push({ t: String(t), x, y, mw, font: this.font, fill: this.fillStyle, align: this.textAlign, base: this.textBaseline, ls: this.letterSpacing || "0px", alpha: this.globalAlpha, M: [M.a, M.b, M.c, M.d, M.e, M.f] }); } return fT.apply(this, arguments); }; }
    try { cbRenderCustom(cv, { ...T, preview: 0 }, brand, F || {}, photos || {}, logoImg); } finally { if (rec) { P2.fillText = fT; REC = null; } window.cbMotionT = keep; }
    return cv; }
  // the smallest box around what was drawn (so a layer picture is only as big as the layer)
  function crop(cv) { const W = cv.width, H = cv.height, d = cv.getContext("2d").getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) { const o = y * W * 4; for (let x = 0; x < W; x++) if (d[o + x * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) return null; const w = x1 - x0 + 1, h = y1 - y0 + 1, c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(cv, x0, y0, w, h, 0, 0, w, h); return { x: x0, y: y0, w, h, cv: c }; }
  const MC = document.createElement("canvas").getContext("2d");
  // a recorded fillText → a line of live text: font parts, colour, where its baseline starts, which way it is anchored
  function runOf(r) { MC.font = r.font; MC.letterSpacing = r.ls; const f = MC.font, m = f.match(/^(?:(italic|oblique) )?(?:small-caps )?(?:(\d+|bold|normal|lighter|bolder) )?(?:\w+-?\w* )?([\d.]+)px (.+)$/) || [];
    const style = m[1] || "", wt = m[2] === "bold" ? 700 : m[2] && /^\d+$/.test(m[2]) ? +m[2] : 400, size = +m[3] || 16, fams = (m[4] || "sans-serif").split(",").map((s) => s.trim().replace(/^["']|["']$/g, ""));
    MC.textBaseline = r.base; const a = MC.measureText("Hg").actualBoundingBoxAscent; MC.textBaseline = "alphabetic"; const mm = MC.measureText(r.t), a0 = MC.measureText("Hg").actualBoundingBoxAscent;
    const al = r.align === "center" ? "center" : r.align === "right" || r.align === "end" ? "right" : "left";
    return { t: r.t, x: r.x, y: r.y - a + a0, M: r.M, alpha: r.alpha, size, wt, style, fam: fams[0], fams, color: r.fill, al, ls: parseFloat(r.ls) || 0, width: mm.width, asc: mm.fontBoundingBoxAscent, desc: mm.fontBoundingBoxDescent }; }
  const solid = (s) => typeof s === "string";

  /* One frame as layers: { W, H, bg: {fill} or {pic}, full (canvas), layers: [{name, kind: shape|text|pic, b, svg, runs, pic}] } */
  async function frameLayers(T, brand, logoImg) {
    const W = T.w || 1080, H = T.h || 1350, { F, P } = fieldsOf(T), boxes = (T.boxes || []).filter((b) => !b.hidden && b.type !== "igsticker");
    const full = draw(T, brand, logoImg, F, P);
    const none = (keep) => (T.boxes || []).map((q) => { const c = clone(q); if (q !== keep) { c.opacity = 0; if (c.fx) delete c.fx; } return c; });
    const quiet = { ...T, boxes: none(null) };
    const plainBg = !T.fillGrad && !T.bgImg && !T.bgVideo && !T.pattern && !T.bgPattern;
    let bg; if (plainBg) bg = { fill: T.fill || "#ffffff" }; else { const c = crop(draw(quiet, brand, null, F, {})); bg = c ? { pic: c } : { fill: "rgba(0,0,0,0)" }; }
    const layers = [];
    boxes.forEach((b, i) => { const name = LN(b, i);
      if (plainShape(b)) { const s = shapeSVG(b, W, H); if (s) { layers.push({ name, kind: "shape", b, svg: s, pic: crop(draw({ ...T, fill: "rgba(0,0,0,0)", fillGrad: null, bgImg: null, bgVideo: null, boxes: none(b) }, brand, null, F, {})) }); return; } }
      const rec = b.type === "text" ? [] : null, ph = b.type === "photo" && P[b.id] ? { [b.id]: P[b.id] } : {};
      const cv = draw({ ...T, fill: "rgba(0,0,0,0)", fillGrad: null, bgImg: null, bgVideo: null, photoLayer: T.photoLayer, boxes: none(b) }, brand, b.type === "logo" ? logoImg : null, F, ph, rec);
      const pic = crop(cv); if (!pic) return;
      const live = rec && rec.length && !b.maskImg && !b.colorGrad && !(b.fx && (b.fx.blur || b.fx.shadow)) && rec.every((r) => solid(r.fill));
      layers.push(live ? { name, kind: "text", b, runs: rec.map(runOf), pic } : { name, kind: "pic", b, pic }); });
    return { W, H, bg, full, layers }; }

  /* ---------- writers ---------- */
  const png = (c) => c.toDataURL("image/png");
  const famCSS = (r) => r.fams.map((f) => /^(serif|sans-serif|monospace|cursive|system-ui)$/.test(f) ? f : `"${f}"`).join(", ");
  const famAttr = (r) => r.fams.map((f) => /^(serif|sans-serif|monospace|cursive|system-ui)$/.test(f) ? f : `'${f}'`).join(", ");
  const isId = (M) => M[0] === 1 && M[1] === 0 && M[2] === 0 && M[3] === 1 && M[4] === 0 && M[5] === 0;
  const idOf = (s) => String(s).replace(/[^\w-]+/g, "_").replace(/^(\d)/, "_$1").slice(0, 60) || "layer";
  function svgFrame(L, name, seen) { const o = [], uid = (n) => { let k = idOf(n), i = 2; while (seen.has(k)) k = idOf(n) + "_" + i++; seen.add(k); return k; };
    o.push(L.bg.fill ? `<rect width="${L.W}" height="${L.H}" fill="${ex(L.bg.fill)}"/>` : `<image x="${L.bg.pic.x}" y="${L.bg.pic.y}" width="${L.bg.pic.w}" height="${L.bg.pic.h}" href="${png(L.bg.pic.cv)}"/>`);
    for (const l of L.layers) { const id = ` id="${ex(uid(l.name))}" data-name="${ex(l.name)}"`;
      if (l.kind === "shape") o.push(l.svg.replace(/^<g/, `<g${id}`));
      else if (l.kind === "text") o.push(`<g${id}${l.b.blend && l.b.blend !== "source-over" ? ` style="mix-blend-mode:${ex(l.b.blend)}"` : ""}>` + l.runs.map((r) => `<text xml:space="preserve"${isId(r.M) ? "" : ` transform="matrix(${r.M.map(r2).join(" ")})"`} x="${r2(r.x)}" y="${r2(r.y)}" font-family="${ex(famAttr(r))}" font-size="${r2(r.size)}" font-weight="${r.wt}"${r.style ? ` font-style="${r.style}"` : ""} fill="${ex(r.color)}"${r.alpha < 1 ? ` opacity="${r2(r.alpha)}"` : ""}${r.al !== "left" ? ` text-anchor="${r.al === "center" ? "middle" : "end"}"` : ""}${r.ls ? ` letter-spacing="${r2(r.ls)}"` : ""}>${ex(r.t)}</text>`).join("") + "</g>");
      else o.push(`<image${id} x="${l.pic.x}" y="${l.pic.y}" width="${l.pic.w}" height="${l.pic.h}" href="${png(l.pic.cv)}"/>`); }
    return `<g id="${ex(uid(name))}" data-name="${ex(name)}">${o.join("")}</g>`; }
  // pages: [{ name, L (frameLayers), X, Y }] in px; one frame is one artboard, a section keeps the canvas layout
  function toSVG(pages) { const one = pages.length === 1, x0 = Math.min(...pages.map((p) => p.X)), y0 = Math.min(...pages.map((p) => p.Y)), W = Math.max(...pages.map((p) => p.X - x0 + p.L.W)), H = Math.max(...pages.map((p) => p.Y - y0 + p.L.H));
    const seen = new Set(), body = pages.map((p, i) => { const cid = "clip" + i, g = svgFrame(p.L, p.name, seen); return one ? g : `<g transform="translate(${r2(p.X - x0)} ${r2(p.Y - y0)})"><clipPath id="${cid}"><rect width="${p.L.W}" height="${p.L.H}"/></clipPath><g clip-path="url(#${cid})">${g}</g></g>`; }).join("");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${fontStyle(pages)}${body}</svg>`; }
  const famsOf = (pages) => [...new Set(pages.flatMap((p) => p.L.layers.filter((l) => l.kind === "text").flatMap((l) => l.runs.map((r) => r.fam))))].filter((f) => f && !/^(serif|sans-serif|monospace|system-ui|Georgia|Helvetica|Arial)$/i.test(f));
  // fonts differ in which weights and italics exist, and Google Fonts refuses a request for one that doesn't: find the widest that works
  const GF = {}, gq = (f, q) => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replace(/%20/g, "+")}${q}&display=block`, gfont = (f) => GF[f] || gq(f, "");
  async function findFonts(pages) { for (const f of famsOf(pages)) { if (GF[f]) continue;
    for (const q of [":ital,wght@0,100..900;1,100..900", ":wght@100..900", ":ital,wght@0,400;0,700;1,400;1,700", ":wght@400;700", ""]) { try { const r = await fetch(gq(f, q)); if (r.ok) { GF[f] = gq(f, q); break; } } catch (e) { break; } } } }
  const fontStyle = (pages) => { const F = famsOf(pages); return F.length ? `<defs><style>${F.map((f) => `@import url("${gfont(f).replace(/&/g, "&amp;")}");`).join("")}</style></defs>` : ""; };
  function htmlFrame(L) { const o = [], P = (p) => `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px`;
    o.push(L.bg.fill ? `<div class="bg" style="inset:0;background:${ex(L.bg.fill)}"></div>` : `<img class="bg" alt="" style="${P(L.bg.pic)}" src="${png(L.bg.pic.cv)}">`);
    for (const l of L.layers) { const dn = ` data-layer="${ex(l.name)}"`;
      if (l.kind === "shape") { const p = l.pic || { x: 0, y: 0, w: L.W, h: L.H }; o.push(`<svg${dn} style="${P(p)}" viewBox="${p.x} ${p.y} ${p.w} ${p.h}" width="${p.w}" height="${p.h}" xmlns="http://www.w3.org/2000/svg" overflow="visible">${l.svg}</svg>`); }
      else if (l.kind === "text") o.push(`<div${dn} class="tl"${l.b.blend && l.b.blend !== "source-over" ? ` style="mix-blend-mode:${ex(l.b.blend)}"` : ""}>` + l.runs.map((r) => { const left = r.x - (r.al === "center" ? r.width / 2 : r.al === "right" ? r.width : 0), top = r.y - r.asc;
        return `<span style="left:${r2(left)}px;top:${r2(top)}px;line-height:${r2(r.asc + r.desc)}px;font:${r.style ? r.style + " " : ""}${r.wt} ${r2(r.size)}px ${ex(famCSS(r))};color:${ex(r.color)}${r.ls ? `;letter-spacing:${r2(r.ls)}px` : ""}${r.alpha < 1 ? `;opacity:${r2(r.alpha)}` : ""}${isId(r.M) ? "" : `;transform:matrix(${r.M.map(r2).join(",")});transform-origin:${r2(-left)}px ${r2(-top)}px`}">${ex(r.t)}</span>`; }).join("") + "</div>");
      else o.push(`<img${dn} alt="" style="${P(l.pic)}" src="${png(l.pic.cv)}">`); }
    return o.join(""); }
  // print: one page per frame (sizes may differ); web: a section keeps the canvas layout
  function toHTML(pages, title, print) { const x0 = Math.min(...pages.map((p) => p.X)), y0 = Math.min(...pages.map((p) => p.Y));
    const sizes = [...new Set(pages.map((p) => p.L.W + "x" + p.L.H))];
    const css = `*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.fr{position:relative;overflow:hidden}.fr>*,.tl>span{position:absolute}.tl{position:absolute;inset:0}.tl>span{white-space:pre}img{display:block}`
      + (print ? sizes.map((s, i) => `@page s${i}{size:${s.replace("x", "px ")}px;margin:0}`).join("") + `.fr{break-after:page}.fr:last-child{break-after:auto}` : `body{background:#e8e4df;position:relative;min-height:100vh}.fr{position:absolute;box-shadow:0 1px 4px rgba(0,0,0,.15)}.fr>h6{display:none}`);
    const body = pages.map((p) => `<section class="fr" data-frame="${ex(p.name)}" style="width:${p.L.W}px;height:${p.L.H}px${print ? `;page:s${sizes.indexOf(p.L.W + "x" + p.L.H)}` : `;left:${p.X - x0 + 40}px;top:${p.Y - y0 + 40}px`}">${htmlFrame(p.L)}</section>`).join("\n");
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${ex(title)}</title>${famsOf(pages).map((f) => `<link rel="stylesheet" href="${ex(gfont(f))}">`).join("")}<style>${css}</style></head><body>\n${body}\n</body></html>`; }

  // PDF: the server prints the HTML in Chrome, which keeps text as text and shapes as paths
  async function toPDF(pages, title, apiBase) { const html = toHTML(pages, title, true), p0 = pages[0].L;
    const r = await fetch(apiBase + "catalog/pdf", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ html, w: p0.W * .75, h: p0.H * .75, name: title }) });
    if (!r.ok) { let m = ""; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || "The PDF maker answered " + r.status); }
    return r.blob(); }

  // PSD: one layer per box (a folder per frame for a section), text layers stay editable in Photoshop
  let psdLib = null; const loadPsd = () => psdLib || (psdLib = new Promise((res, rej) => { if (window.agPsd) return res(window.agPsd); const s = document.createElement("script"); s.src = new URL("../js/vendor/ag-psd.js", location.href).href; s.onload = () => res(window.agPsd); s.onerror = () => { psdLib = null; rej(new Error("The Photoshop writer didn’t load")); }; document.head.append(s); }));
  const rgb = (s) => { MC.fillStyle = "#000"; MC.fillStyle = s; const v = MC.fillStyle; if (v[0] === "#") return { r: parseInt(v.slice(1, 3), 16), g: parseInt(v.slice(3, 5), 16), b: parseInt(v.slice(5, 7), 16) }; const n = v.match(/[\d.]+/g) || [0, 0, 0]; return { r: +n[0], g: +n[1], b: +n[2] }; };
  const WN = { 100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
  // the weight the font really has (Archivo Black has only 400, even when a layer asks for 700), for Photoshop's font name
  const realWt = (fam, wt) => { const W = [...document.fonts].filter((f) => f.status === "loaded" && f.family.replace(/["']/g, "") === fam).map((f) => { const [a, b] = String(f.weight).split(" ").map(Number); return b ? Math.max(a, Math.min(b, wt)) : a; }).filter((v) => v > 0);
    return W.length ? W.reduce((p, c) => (Math.abs(c - wt) < Math.abs(p - wt) ? c : p)) : wt; };
  const psName = (r) => { const n = WN[Math.round(realWt(r.fam, r.wt) / 100) * 100] || "Regular"; return r.fam.replace(/\s+/g, "") + "-" + (n === "Regular" && r.style ? "" : n) + (r.style ? "Italic" : ""); };
  const BLEND = { multiply: "multiply", screen: "screen", overlay: "overlay", darken: "darken", lighten: "lighten", "color-dodge": "color dodge", "color-burn": "color burn", "hard-light": "hard light", "soft-light": "soft light", difference: "difference", exclusion: "exclusion", hue: "hue", saturation: "saturation", color: "color", luminosity: "luminosity" };
  function psdLayers(L, dx, dy) { const out = [];
    if (L.bg.fill) { const c = document.createElement("canvas"); c.width = L.W; c.height = L.H; const g = c.getContext("2d"); g.fillStyle = L.bg.fill; g.fillRect(0, 0, L.W, L.H); out.push({ name: "Background", left: dx, top: dy, canvas: c }); }
    else out.push({ name: "Background", left: dx + L.bg.pic.x, top: dy + L.bg.pic.y, canvas: L.bg.pic.cv });
    for (const l of L.layers) { if (!l.pic) continue; const Ly = { name: l.name, left: dx + l.pic.x, top: dy + l.pic.y, canvas: l.pic.cv, blendMode: BLEND[l.b.blend] || "normal" };
      if (l.kind === "text") { const R = l.runs, r = R[0], lead = R.length > 1 ? Math.abs(R[1].y - R[0].y) : r.size * 1.2;
        // the renderer places every line itself: read the alignment back from where the lines start and end
        const lft = R.map((q) => q.x - (q.al === "center" ? q.width / 2 : q.al === "right" ? q.width : 0)), same = (v) => Math.max(...v) - Math.min(...v) < 2;
        const al = R.length < 2 ? r.al : same(lft) ? "left" : same(lft.map((v, i) => v + R[i].width / 2)) ? "center" : same(lft.map((v, i) => v + R[i].width)) ? "right" : "left";
        const ax = lft[0] + (al === "center" ? r.width / 2 : al === "right" ? r.width : 0);
        Ly.text = { text: R.map((q) => q.t).join("\n"), transform: [r.M[0], r.M[1], r.M[2], r.M[3], dx + r.M[0] * ax + r.M[2] * r.y + r.M[4], dy + r.M[1] * ax + r.M[3] * r.y + r.M[5]],
          style: { font: { name: psName(r) }, fontSize: r.size, fillColor: rgb(r.color), autoLeading: R.length < 2, leading: lead, tracking: r.ls ? Math.round(r.ls / r.size * 1000) : 0 },
          paragraphStyle: { justification: al } };
        if (r.alpha < 1) Ly.opacity = r.alpha; }
      out.push(Ly); }
    return out; }
  async function toPSD(pages) { const ag = await loadPsd(), one = pages.length === 1, x0 = Math.min(...pages.map((p) => p.X)), y0 = Math.min(...pages.map((p) => p.Y));
    const W = Math.max(...pages.map((p) => p.X - x0 + p.L.W)), H = Math.max(...pages.map((p) => p.Y - y0 + p.L.H)), comp = document.createElement("canvas"); comp.width = W; comp.height = H; const g = comp.getContext("2d");
    if (!one) { g.fillStyle = "#e8e4df"; g.fillRect(0, 0, W, H); } for (const p of pages) g.drawImage(p.L.full, p.X - x0, p.Y - y0);
    const children = one ? psdLayers(pages[0].L, 0, 0) : pages.map((p) => ({ name: p.name, opened: true, children: psdLayers(p.L, p.X - x0, p.Y - y0) }));
    if (!one) children.unshift({ name: "Canvas", left: 0, top: 0, canvas: (() => { const c = document.createElement("canvas"); c.width = W; c.height = H; const q = c.getContext("2d"); q.fillStyle = "#e8e4df"; q.fillRect(0, 0, W, H); return c; })() });
    const buf = ag.writePsd({ width: W, height: H, canvas: comp, children }, { invalidateTextLayers: true, generateThumbnail: true });
    return new Blob([buf], { type: "image/vnd.adobe.photoshop" }); }

  async function toPNG(pages) { if (pages.length === 1) return new Promise((r) => pages[0].L.full.toBlob(r, "image/png"));
    const x0 = Math.min(...pages.map((p) => p.X)), y0 = Math.min(...pages.map((p) => p.Y)), c = document.createElement("canvas"); c.width = Math.max(...pages.map((p) => p.X - x0 + p.L.W)); c.height = Math.max(...pages.map((p) => p.Y - y0 + p.L.H));
    const g = c.getContext("2d"); for (const p of pages) g.drawImage(p.L.full, p.X - x0, p.Y - y0); return new Promise((r) => c.toBlob(r, "image/png")); }

  /* make(fmt, frames, opts): frames [{ name, T (prepped with cbPrepTemplate), X, Y }]; opts { brand, logoImg, title, api } → { blob, name } */
  const EXT = { png: "png", svg: "svg", html: "html", pdf: "pdf", ai: "ai", psd: "psd" };
  async function make(fmt, frames, o) { if (!EXT[fmt]) throw new Error("Unknown format");
    try { await cbLoadBrandFonts(o.brand, window.cbTemplateFonts ? cbTemplateFonts(frames.map((f) => f.T)) : []); } catch (e) {}
    const pages = []; for (const f of frames) { pages.push({ name: f.name, X: f.X || 0, Y: f.Y || 0, L: await frameLayers(f.T, o.brand, o.logoImg) }); await new Promise((r) => setTimeout(r, 0)); }
    if (fmt !== "png" && fmt !== "psd") await findFonts(pages);
    let blob; const title = o.title || frames[0].name || "Design";
    try {
      if (fmt === "png") blob = await toPNG(pages);
      else if (fmt === "svg") blob = new Blob([toSVG(pages)], { type: "image/svg+xml" });
      else if (fmt === "html") blob = new Blob([toHTML(pages, title, false)], { type: "text/html" });
      else if (fmt === "psd") blob = await toPSD(pages);
      else { blob = await toPDF(pages, title, o.api || "../calendar/api/"); if (fmt === "ai") blob = new Blob([blob], { type: "application/pdf" }); }
    } catch (x) { if (x && x.name === "SecurityError") throw new Error("A picture from another website can’t be copied into the file. Upload it to the brand assets first."); throw x; }
    return { blob, name: String(title).replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 80) + "." + EXT[fmt] }; }

  window.cbExport = { make, frameLayers, toSVG, toHTML, toPSD, shapeSVG, designSVG, plainShape };
  window.cbDesignSVG = designSVG;
})();
