/* Figma frame → template layers, keeping Figma's auto layout. Loaded by desk/templates.html, which owns
   T, api, cid, loadImg, uid, render, paintBoxes, paintProps. The worker (/api/figma?as=layers) sends the frame's layer
   tree: text becomes text layers, plain rectangles become shapes, anything else (icons, vectors, pictures) a small SVG.
   Every Figma auto layout frame becomes a group with T.layouts settings (cbFigmaLayout); its fill becomes the stack's
   background frame. A plain frame inside an auto layout becomes a "free" block: it moves as one item in the stack. */
(function () {
  const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
  const solid = (n) => { const f = (n.fills || []).find((x) => x.visible !== false && x.type === "SOLID"); return f ? hex(f.color) : null; };
  const isAL = (n) => n.layoutMode && n.layoutMode !== "NONE";
  // Figma's auto layout panel → ours. k scales Figma pixels to the template's pixels; FW/FH is the page size in Figma pixels.
  window.cbFigmaLayout = (n, k, FW, FH) => { k = k || 1; const v = n.layoutMode !== "HORIZONTAL", P = { MIN: "start", CENTER: "center", MAX: "end", SPACE_BETWEEN: "between", BASELINE: "end" };
    const p = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft].map((x) => Math.round((x || 0) * k)), o = { dir: v ? "v" : "h", gap: Math.round((n.itemSpacing || 0) * k), justify: P[n.primaryAxisAlignItems] || "start", align: P[n.counterAxisAlignItems] || "start" };
    if (o.align === "between") o.align = "start";
    if (p.every((x) => x === p[0])) o.pad = p[0]; else { o.padSep = true; o.pad = p[0]; [o.padT, o.padR, o.padB, o.padL] = p; }
    const bb = n.absoluteBoundingBox || {}, fixH = n.layoutSizingHorizontal ? n.layoutSizingHorizontal !== "HUG" : (v ? n.counterAxisSizingMode : n.primaryAxisSizingMode) === "FIXED",
      fixV = n.layoutSizingVertical ? n.layoutSizingVertical !== "HUG" : (v ? n.primaryAxisSizingMode : n.counterAxisSizingMode) === "FIXED";
    if (fixH && FW) o.width = bb.width / FW; if (fixV && FH) o.height = bb.height / FH;
    if (n.layoutWrap === "WRAP") { o.wrap = true; if (n.counterAxisSpacing != null) o.rowGap = Math.round(n.counterAxisSpacing * k); }
    if (n.clipsContent) o.clip = true; return o; };

  async function figmaImport(link) {
    if (!T) throw new Error("Open a template first.");
    const st = document.querySelector("#st"), say = (t) => { if (st) st.textContent = t; };
    say("Asking Figma…");
    const r = await api("figma?as=layers&url=" + encodeURIComponent(link)), F = r.frame; if (!F) throw new Error("No frame found at that link.");
    const FB = F.absoluteBoundingBox, empty = !(T.boxes || []).length;
    // an empty template takes the frame's size; otherwise the frame is fitted inside the page
    if (empty) { const s = Math.min(2160 / Math.max(FB.width, FB.height), Math.max(1, 1080 / FB.width)); T.w = Math.round(FB.width * s); T.h = Math.round(FB.height * s); }
    const W = T.w || 1080, H = T.h || 1350, k = Math.min(W / FB.width, H / FB.height), ox = (W - FB.width * k) / 2, oy = (H - FB.height * k) / 2;
    const geo = (n) => { const b = n.absoluteBoundingBox || FB; return { x: ((b.x - FB.x) * k + ox) / W, y: ((b.y - FB.y) * k + oy) / H, w: Math.max(1, b.width * k) / W, h: Math.max(1, b.height * k) / H }; };
    const radius = (n) => { const b = n.absoluteBoundingBox || {}, m = Math.min(b.width || 1, b.height || 1) / 2; return n.cornerRadius ? Math.min(1, n.cornerRadius / m) : 0; };
    const out = [], L = { ...(T.layouts || {}) }, G = { ...(T.groups || {}) }, arts = [];
    const text = (n, g, inAL) => { const s = n.style || {}, sz = (s.fontSize || 24) * k, al = { LEFT: "left", CENTER: "center", RIGHT: "right", JUSTIFIED: "justify" }[s.textAlignHorizontal] || "left";
      const b = { id: uid(), type: "text", label: n.name || "Text", fixed: true, ph: n.characters || "", ...geo(n), font: s.fontFamily || "body", size: Math.round(sz), weight: s.fontWeight || 400, color: solid(n) || "#14110f", align: al };
      if (s.lineHeightPx) b.lhPx = Math.round(s.lineHeightPx * k); if (s.letterSpacing) b.ls = Math.round(s.letterSpacing / (s.fontSize || 24) * 100 * 10) / 10; if (s.italic) b.italic = true;
      if (s.textCase === "UPPER") b.case = "upper"; else if (s.textCase === "LOWER") b.case = "lower"; else if (s.textCase === "TITLE") b.case = "title";
      if (n.textAutoResize === "NONE" || n.textAutoResize === "TRUNCATE") b.hug = false; if (g) b.group = g; child(b, n, inAL); out.push(b); };
    // how this layer sits in its stack (Figma: Fill container / Absolute position)
    const child = (b, n, inAL) => { if (!inAL) return; const v = inAL === "v";
      if (n.layoutAlign === "STRETCH" || (v ? n.layoutSizingHorizontal : n.layoutSizingVertical) === "FILL") b.fillW = true;
      if (n.layoutGrow === 1 || (v ? n.layoutSizingVertical : n.layoutSizingHorizontal) === "FILL") b.fillMain = true;
      if (n.layoutPositioning === "ABSOLUTE") { delete b.group; b.pin = true; } };
    const walk = (n, g, inAL, top) => {
      if (n.type === "TEXT") return text(n, g, inAL);
      if (n.children) { let gg = g, al2 = null;
        if (isAL(n)) { gg = "g" + uid(); L[gg] = { ...cbFigmaLayout(n, k, W / k, H / k), ...(g ? { parent: g } : {}) }; G[gg] = n.name || "Auto layout"; al2 = L[gg].dir;
          const fl = solid(n); if (fl && !top) out.push({ id: uid(), type: "shape", shape: "rect", frame: true, stroke: "none", sw: 0, group: gg, label: (n.name || "Stack") + " frame", ...geo(n), fill: fl, r: radius(n), pin: true }); }
        else if (inAL && g) { gg = "g" + uid(); L[gg] = { free: true, parent: g }; G[gg] = n.name || "Group"; }
        if (!isAL(n) && !top) { const fl = solid(n); if (fl) out.push({ id: uid(), type: "shape", shape: "rect", stroke: "none", sw: 0, label: n.name || "Box", ...geo(n), fill: fl, r: radius(n), ...(gg ? { group: gg } : {}) }); }
        if (top) { const fl = solid(n); if (fl) T.fill = fl; }
        n.children.forEach((c) => walk(c, gg, isAL(n) ? al2 : null)); return; }
      if (n.art) { if (!n.svg) return; const b = { id: uid(), type: "image", label: n.name || "Picture", ...geo(n), fit: "contain", _svg: n.svg }; if (g) b.group = g; child(b, n, inAL); arts.push(b); out.push(b); return; }
      const b = { id: uid(), type: "shape", shape: "rect", stroke: "none", sw: 0, label: n.name || "Box", ...geo(n), fill: solid(n) || "#cccccc", r: radius(n) }; if (n.opacity != null && n.opacity < 1) b.opacity = n.opacity; if (g) b.group = g; child(b, n, inAL); out.push(b); };
    walk(F, null, null, true);
    let i = 0; for (const b of arts) { i++; say(`Bringing in picture ${i} of ${arts.length}…`);
      const up = await api("upload?client=" + encodeURIComponent(cid) + "&nodrive=1", { method: "POST", headers: { "content-type": "image/svg+xml" }, body: new Blob([b._svg], { type: "image/svg+xml" }) }); delete b._svg; b.url = up.url;
      Object.defineProperty(b, "img", { value: await loadImg(up.url), writable: true, enumerable: false, configurable: true }); }
    T.boxes = [...(T.boxes || []), ...out]; T.layouts = L; T.groups = G; dirty = true;
    const n = Object.values(L).filter((o) => !o.free).length;
    say(`Brought in ${out.length} layers from “${F.name}”${n ? `, with ${n} auto layout${n > 1 ? "s" : ""}` : ""}. Save to keep it.`); render(); if (typeof paintBoxes === "function") paintBoxes(); if (typeof paintProps === "function") paintProps();
    return out.length; }
  window.cbFigmaImport = figmaImport;
})();
