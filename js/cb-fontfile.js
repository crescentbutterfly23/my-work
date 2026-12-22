/* Finds the studio's own copy of a font a PSD asks for. PSDs name fonts like "Montserrat-SemiBold" (the PostScript name);
   the same name is written inside .ttf and .otf files, so files are matched by what they are, not by how they were named.
   .woff/.woff2 files are packed, so those go by their file name. */
(function (root) {
  const norm = (s) => String(s || "").toLowerCase().replace(/\.(ttf|otf|woff2?)$/, "").replace(/[^a-z0-9]/g, "");
  function fontNames(buf) { // { ps, family, style, variable } from a .ttf/.otf, or null
    try { const d = new DataView(buf), v = d.getUint32(0); if (![0x00010000, 0x4F54544F, 0x74727565].includes(v)) return null; const n = d.getUint16(4); let nm = 0, variable = false;
      for (let i = 0; i < n; i++) { const t = d.getUint32(12 + i * 16); if (t === 0x6E616D65) nm = d.getUint32(20 + i * 16); if (t === 0x66766172) variable = true; } if (!nm) return null;
      const cnt = d.getUint16(nm + 2), so = nm + d.getUint16(nm + 4), got = {};
      for (let i = 0; i < cnt; i++) { const r = nm + 6 + i * 12, pl = d.getUint16(r), id = d.getUint16(r + 6), len = d.getUint16(r + 8), o = so + d.getUint16(r + 10); if (![1, 2, 6, 16, 17].includes(id) || (got[id] && pl !== 3)) continue; let s = ""; if (pl === 1) for (let k = 0; k < len; k++) s += String.fromCharCode(d.getUint8(o + k)); else for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode(d.getUint16(o + k)); got[id] = s; }
      return { ps: got[6] || "", family: got[16] || got[1] || "", style: got[17] || got[2] || "", variable }; } catch (e) { return null; } }
  const weightOf = (s) => /black|heavy/i.test(s) ? 900 : /extra-?bold|ultra-?bold/i.test(s) ? 800 : /semi-?bold|demi/i.test(s) ? 600 : /bold/i.test(s) ? 700 : /medium/i.test(s) ? 500 : /extra-?light|ultra-?light/i.test(s) ? 200 : /light/i.test(s) ? 300 : /thin|hairline/i.test(s) ? 100 : 400;
  const italic = (s) => /italic|oblique/i.test(s);
  /* files: [{ name, url }], ps: the PSD's font name, get(url): its bytes. Returns { file, buf, variable } or null */
  async function findFont(files, ps, get) {
    const want = norm(ps), fam = norm(String(ps).split("-")[0]).replace(/(mt|ps|psmt|std|pro)$/, "") || want, list = files.filter((f) => /\.(ttf|otf|woff2?)$/i.test(f.name || ""));
    const near = list.filter((f) => norm(f.name).includes(fam)), exact = near.find((f) => norm(f.name) === want); let vary = null;
    for (const f of [...new Set([...(exact ? [exact] : []), ...near, ...list.slice(0, 12)])]) { const packed = /\.woff2?$/i.test(f.name); if (packed && f !== exact) continue; let buf; try { buf = await get(f.url); } catch (e) { continue; } if (!buf) continue; if (packed) return { file: f, buf, variable: false };
      const n = fontNames(buf); if (!n) continue; if (norm(n.ps) === want && !n.variable) return { file: f, buf, variable: false };
      if (norm(n.family) === fam || norm(n.family) === norm(String(ps).split("-")[0])) { if (n.variable && italic(n.ps + n.style + f.name) === italic(ps)) vary ||= { file: f, buf, variable: true }; else if (!n.variable && weightOf(n.style) === weightOf(ps) && italic(n.style) === italic(ps)) return { file: f, buf, variable: false }; } }
    return vary; }
  root.cbFontFile = { fontNames, findFont, weightOf, italic };
})(typeof window !== "undefined" ? window : globalThis);
