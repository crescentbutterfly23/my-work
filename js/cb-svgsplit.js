/* Break apart an imported SVG design into separate layers, so each piece (a laptop, a phone, a sticker,
   a photo) can be moved, resized, recoloured, swapped or deleted. Loaded by desk/templates.html, which owns
   T, api, cid, loadImg, render, paintBoxes, paintProps. Each piece keeps its exact look: it becomes its own
   small SVG (with the shared gradients, clips and fonts), positioned where it was. Raster pictures inside
   the design become ordinary image layers you can replace. */
(function () {
  const NS = "http://www.w3.org/2000/svg", XL = "http://www.w3.org/1999/xlink";
  const DRAWN = new Set(["g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "image", "use", "svg"]);
  async function breakApart(opts = {}) {
    if (!T || !T.bg) throw new Error("This template has no imported design to break apart.");
    const st = document.querySelector("#st"), say = (t) => { if (st) st.textContent = t; };
    say("Reading the design…");
    const txt = T.bg.startsWith("data:") ? decodeURIComponent(T.bg.split(",")[1] || "") : await (await fetch(T.bg, { credentials: "same-origin" })).text();
    const doc = new DOMParser().parseFromString(txt, "image/svg+xml"), src = doc.documentElement; if (src.nodeName !== "svg") throw new Error("The design isn't an SVG, so it can't be broken apart. Import an SVG export of it instead.");
    const vb = (src.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number); const VW = vb[2] || parseFloat(src.getAttribute("width")) || T.w || 1080, VH = vb[3] || parseFloat(src.getAttribute("height")) || T.h || 1350, VX = vb[2] ? vb[0] : 0, VY = vb[2] ? vb[1] : 0;
    // measure in the page: an offscreen copy at its real size
    const host = document.createElement("div"); host.style.cssText = `position:fixed;left:-${VW + 100}px;top:0;width:${VW}px;height:${VH}px;overflow:hidden;opacity:0;pointer-events:none`;
    const live = document.importNode(src, true); live.setAttribute("width", VW); live.setAttribute("height", VH); live.setAttribute("viewBox", `${VX} ${VY} ${VW} ${VH}`); live.setAttribute("preserveAspectRatio", "none"); host.append(live); document.body.append(host);
    try {
      const defs = [...live.querySelectorAll("defs, style")].map((d) => d.outerHTML).join("");
      // the pieces: top-level drawn elements; if everything sits in one wrapper group, go one level in (repeat)
      let level = [...live.children].filter((n) => DRAWN.has(n.localName));
      while (level.length === 1 && level[0].localName === "g" && [...level[0].children].filter((n) => DRAWN.has(n.localName)).length > 1) level = [...level[0].children].filter((n) => DRAWN.has(n.localName));
      const R = live.getBoundingClientRect(), kx = VW / R.width, ky = VH / R.height, pieces = [];
      for (const el of level) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        const x = (r.left - R.left) * kx, y = (r.top - R.top) * ky, w = r.width * kx, h = r.height * ky; if (w < 1 && h < 1) continue;
        // a full-size background rectangle stays as the template's background colour instead of a layer
        if (el.localName === "rect" && w >= VW * .98 && h >= VH * .98 && !el.getAttribute("filter")) { const f = el.getAttribute("fill") || getComputedStyle(el).fill; if (/^#[0-9a-f]{3,8}$/i.test(f)) T.fill = f; continue; }
        pieces.push({ el, x, y, w, h }); }
      if (pieces.length < 2) throw new Error("This design is a single piece, so there's nothing to break apart. In Figma or Illustrator, keep the parts as separate groups or layers when you export the SVG.");
      if (pieces.length > 80 && !opts.many) throw new Error(`This design has ${pieces.length} separate pieces. Group the parts you want to edit in your design app first (e.g. one group per device), then export again.`);
      const g = "g" + Math.random().toString(36).slice(2, 8), added = [];
      let i = 0;
      for (const p of pieces) { i++; say(`Making layer ${i} of ${pieces.length}…`);
        // keep the parents' transforms and styles: wrap the piece in shallow copies of its ancestors
        let node = p.el.cloneNode(true); for (let a = p.el.parentElement; a && a !== live; a = a.parentElement) { const c = a.cloneNode(false); c.append(node); node = c; }
        const pad = 2, bx = p.x - pad, by = p.y - pad, bw = p.w + pad * 2, bh = p.h + pad * 2;
        const raster = p.el.localName === "image" && !p.el.getAttribute("transform") && !p.el.getAttribute("clip-path") && !p.el.getAttribute("mask") && p.el.parentElement === live;
        const href = raster ? (p.el.getAttribute("href") || p.el.getAttributeNS(XL, "href") || "") : "";
        let url;
        if (raster && /^(data:image\/|https?:|\/)/.test(href)) url = href.startsWith("data:") ? await upload(new Blob([await (await fetch(href)).blob()], { type: (href.match(/^data:([^;,]+)/) || [])[1] || "image/png" })) : href;
        else { const svg = `<svg xmlns="${NS}" xmlns:xlink="${XL}" viewBox="${bx + VX} ${by + VY} ${bw} ${bh}" width="${Math.round(bw)}" height="${Math.round(bh)}">${defs}${node.outerHTML}</svg>`; url = await upload(new Blob([svg], { type: "image/svg+xml" })); }
        const im = await loadImg(url), nm = name(p.el, i);
        const box = { id: Math.random().toString(36).slice(2, 9), type: "image", url, label: nm, x: Math.max(0, bx / VW), y: Math.max(0, by / VH), w: Math.min(1, bw / VW), h: Math.min(1, bh / VH), fit: raster ? "cover" : "contain", pin: true, group: g };
        Object.defineProperty(box, "img", { value: im, writable: true, enumerable: false, configurable: true }); added.push(box); }
      // the pieces sit behind any boxes already on top of the design, in the design's own order
      T.boxes = [...added, ...T.boxes]; T.groups = { ...(T.groups || {}), [g]: "Imported design" };
      T.bgPrev = T.bg; T.bg = ""; T.bgImg = null; dirty = true;
      say(`Broke the design into ${added.length} layers ✓ (in the “Imported design” group). Save to keep it.`); render(); paintBoxes(); paintProps();
      return added.length;
    } finally { host.remove(); }
  }
  async function upload(blob) { const r = await api("upload?client=" + encodeURIComponent(cid) + "&nodrive=1", { method: "POST", headers: { "content-type": blob.type || "image/svg+xml" }, body: blob }); return r.url; }
  function name(el, i) { const t = el.getAttribute("id") || el.getAttribute("inkscape:label") || el.getAttribute("data-name") || (el.querySelector && el.querySelector("title") && el.querySelector("title").textContent) || "";
    const clean = t.replace(/[_-]+/g, " ").replace(/\s+\d+$/, "").trim(); return (clean && !/^(g|path|rect|svg)?\s*\d*$/i.test(clean) ? clean : ({ g: "Group", image: "Picture", text: "Text art", path: "Shape", rect: "Box", circle: "Circle", ellipse: "Ellipse", use: "Symbol" }[el.localName] || "Piece") + " " + i).slice(0, 40); }
  window.cbBreakApart = breakApart;
})();
