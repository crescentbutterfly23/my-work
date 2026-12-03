/* Tiny PDF writer: one JPEG per page, page size = the design size (px → pt at 72 dpi, scaled to fit A-sizes is not needed).
   cbPdfFromCanvases([canvas, ...]) → Promise<Blob> */
(() => {
  const enc = new TextEncoder();
  async function cbPdfFromCanvases(cvs, quality = 0.92, design) {
    const imgs = [];
    for (const cv of cvs) { const b = await new Promise((r) => cv.toBlob(r, "image/jpeg", quality)); imgs.push({ bytes: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height }); }
    const parts = [], offs = []; let len = 0; const push = (x) => { const u = typeof x === "string" ? enc.encode(x) : x; parts.push(u); len += u.length; };
    const obj = (n, body) => { offs[n] = len; push(n + " 0 obj\n"); body(); push("\nendobj\n"); };
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const N = imgs.length, kids = imgs.map((_, i) => (3 + i * 3) + " 0 R").join(" ");
    obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${N} >>`));
    imgs.forEach((im, i) => { const p = 3 + i * 3, W = (im.w * 0.75).toFixed(2), H = (im.h * 0.75).toFixed(2), cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
      obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`));
      obj(p + 1, () => { push(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`); push(im.bytes); push("\nendstream"); });
      obj(p + 2, () => push(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`)); });
    // editable PDF: the design's layers ride along inside the file (like Illustrator's editing data), so opening it in the builder gives every layer back
    if (design) { const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(design)))); push("%CBDESIGN-BEGIN\n"); for (let i = 0; i < b64.length; i += 76) push("%" + b64.slice(i, i + 76) + "\n"); push("%CBDESIGN-END\n"); }
    const xref = len, total = 3 + N * 3; push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, "0") + " 00000 n \n");
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: "application/pdf" });
  }
  // read the layers back out of a PDF made here (null if it wasn't)
  async function cbPdfDesign(file) { const t = await file.text(), m = /%CBDESIGN-BEGIN\n([\s\S]*?)%CBDESIGN-END/.exec(t); if (!m) return null;
    try { return JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/[%\s]/g, ""))))); } catch (e) { return null; } }
  window.cbPdfFromCanvases = cbPdfFromCanvases; window.cbPdfDesign = cbPdfDesign;
})();
