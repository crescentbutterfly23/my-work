/* Open any PDF (Canva, Illustrator, Word, clients' files…) as editable pages.
   Each page becomes: the page's artwork as a picture layer (with the words taken out) + every line of text as its own text layer,
   in its place, size, weight and colour. Uses pdf.js (Apache-2.0), loaded only when needed.
   cbPdfImport(file, { width: 1080, onProgress }) → [{ w, h, bg: Blob (jpeg), lines: [{ x, y, w, h, text, size, weight, italic, color, family }] }] (px on a 1080-wide page) */
(() => {
  let lib = null;
  const load = async () => { if (lib) return lib; lib = await import("/js/pdfjs/pdf.min.mjs"); lib.GlobalWorkerOptions.workerSrc = "/js/pdfjs/pdf.worker.min.mjs"; return lib; };
  const hex = (r, g, b) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  async function cbPdfImport(file, o = {}) { const L = await load(), W = o.width || 1080, data = new Uint8Array(await file.arrayBuffer());
    const doc = await L.getDocument({ data, isEvalSupported: false }).promise, out = [];
    for (let n = 1; n <= doc.numPages; n++) { if (o.onProgress) o.onProgress(n, doc.numPages);
      const page = await doc.getPage(n), v0 = page.getViewport({ scale: 1 }), scale = W / v0.width, vp = page.getViewport({ scale }), Hh = Math.round(vp.height);
      const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = Hh; return c; };
      // 1) the full page (to read text colours) 2) the page with its words left out (the artwork layer)
      const full = mk(); await page.render({ canvasContext: full.getContext("2d"), viewport: vp }).promise;
      const bare = mk(), bx = bare.getContext("2d"); const ft = bx.fillText, st = bx.strokeText; bx.fillText = () => {}; bx.strokeText = () => {};
      await page.render({ canvasContext: bx, viewport: vp }).promise; bx.fillText = ft; bx.strokeText = st;
      // text items → lines
      const tc = await page.getTextContent(), items = [];
      for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const tr = L.Util.transform(vp.transform, it.transform), size = Math.hypot(tr[2], tr[3]), x = tr[4], base = tr[5], w = (it.width || 0) * scale;
        const sty = tc.styles[it.fontName] || {}; let real = ""; try { if (page.commonObjs.has(it.fontName)) { const fo = page.commonObjs.get(it.fontName); real = (fo && (fo.name || fo.loadedName)) || ""; } } catch (e) {} const fam = String(sty.fontFamily || "") + " " + real, name = String(it.fontName || "") + " " + fam;
        items.push({ x, base, w, size, str: it.str, weight: /bold|black|heavy|semibold|800|900/i.test(name) ? 700 : 400, italic: /italic|oblique/i.test(name), family: /times|georgia|garamond|serif/i.test(fam) && !/sans/i.test(fam) ? "serif" : "sans" }); }
      items.sort((a, b) => a.base - b.base || a.x - b.x); const lines = [];
      for (const it of items) { const l = lines.find((q) => Math.abs(q.base - it.base) < it.size * .35 && it.x >= q.x - 2 && it.x - (q.x + q.w) < it.size * 1.2 && Math.abs(q.size - it.size) < it.size * .25);
        if (l) { const gap = it.x - (l.x + l.w); l.text += (gap > it.size * .15 && !/\s$/.test(l.text) && !/^\s/.test(it.str) ? " " : "") + it.str; l.w = Math.max(l.w, it.x + it.w - l.x); }
        else lines.push({ ...it, text: it.str }); }
      // colour of each line: the darkest-differing pixels between the full and bare renders
      const fd = full.getContext("2d").getImageData(0, 0, W, Hh).data, bd = bx.getImageData(0, 0, W, Hh).data;
      for (const l of lines) { const y0 = Math.max(0, Math.round(l.base - l.size * .8)), y1 = Math.min(Hh - 1, Math.round(l.base + l.size * .15)), x0 = Math.max(0, Math.round(l.x)), x1 = Math.min(W - 1, Math.round(l.x + l.w)); let best = null, bestD = 40;
        for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const i = (y * W + x) * 4, d = Math.abs(fd[i] - bd[i]) + Math.abs(fd[i + 1] - bd[i + 1]) + Math.abs(fd[i + 2] - bd[i + 2]); if (d > bestD) { bestD = d; best = [fd[i], fd[i + 1], fd[i + 2]]; } }
        l.color = best ? hex(...best) : "#14110f"; }
      const bg = await new Promise((r) => bare.toBlob(r, "image/jpeg", .9));
      out.push({ w: W, h: Hh, bg, lines: lines.map((l) => ({ x: l.x, y: l.base - l.size * .95, w: Math.max(l.w, l.size), h: l.size * 1.25, text: l.text.trim(), size: Math.round(l.size), weight: l.weight, italic: l.italic, color: l.color, family: l.family })) }); }
    return out; }
  window.cbPdfImport = cbPdfImport;
})();
