/* Reading text and photo names out of an imported SVG (Page Builder → Import SVG pages).
   No page code here, so it can be checked on its own: node scripts/check-page-builder.mjs */
(function (root) {
  const plain = (t) => String(t).replace(/\[\/?(?:b|i|u|c|s|f)(?:=[^\]]*)?\]/g, "");
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
  const spread = (a) => Math.max(...a) - Math.min(...a);

  /* An SVG has no paragraphs, only lines at fixed places. Lines that ended because the next word didn't fit are joined
     with a space, so the box holds one paragraph that wraps by itself; real breaks (a short line, a list, a gap) are kept.
     L = [{ t, x0, x1, y0, y1 }] top to bottom. Gives { text, step, flows, justify }: step = distance between lines. */
  function paragraph(L) {
    const steps = L.slice(1).map((l, i) => l.y0 - L[i].y0), step = median(steps), W = Math.max(...L.map((l) => l.x1 - l.x0));
    const longest = Math.max(...L.map((l) => plain(l.t).length)), runs = [[L[0]]]; let text = L.length ? L[0].t : "", flows = false;
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i], ta = plain(a.t), tb = plain(b.t), wa = a.x1 - a.x0, each = wa / Math.max(1, ta.length), first = (tb.match(/^\S+/) || [""])[0];
      const gap = steps[i - 1] > step * 1.25, item = /^(?:[-–—•·*▪◦]|\d{1,2}[.)])\s?/.test(tb);
      if (longest >= 24 && !gap && !item && wa + (first.length + 1) * each > W * .97) {
        text += (/[A-Za-zÀ-ÿ]-$/.test(ta) ? "" : " ") + b.t; flows = true; runs[runs.length - 1].push(b);
      } else { text += (steps[i - 1] > step * 1.7 ? "\n\n" : "\n") + b.t; runs.push([b]); }
    }
    // justified: every line but a paragraph's last reaches both edges
    const full = runs.flatMap((r) => r.slice(0, -1)), tol = Math.max(.3, W * .003);
    const justify = full.length >= 2 && spread(full.map((l) => l.x0)) <= tol && spread(full.map((l) => l.x1)) <= tol;
    return { text, step, flows, justify };
  }

  /* Illustrator writes a font as "Montserrat-BoldItalic, Montserrat". The family is what loads; the ending is its weight. */
  const WEIGHTS = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, book: 400, regular: 400, roman: 400, medium: 500, semibold: 600, demibold: 600, demi: 600, bold: 700, extrabold: 800, ultrabold: 800, heavy: 800, black: 900 };
  function font(css) {
    const names = String(css || "").split(",").map((x) => x.replace(/["']/g, "").trim()).filter(Boolean), n = names[0] || "Inter";
    const m = /^(.+?)-([A-Za-z]+?)(?:MT)?$/.exec(n); if (!m) return { family: n };
    const it = /(italic|oblique|it)$/i.test(m[2]), w = m[2].replace(/(italic|oblique|it)$/i, "").toLowerCase(); if (w && !WEIGHTS[w]) return { family: n };
    const next = names[1] && !/^(serif|sans-serif|monospace|cursive|system-ui)$/i.test(names[1]) ? names[1] : m[1].replace(/([a-z])([A-Z])/g, "$1 $2");
    return { family: next, weight: w ? WEIGHTS[w] : undefined, italic: it || undefined };
  }

  /* photo names: the same picture, whatever its folder, case, spaces, accents or ending */
  const decode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } }; // a plain "100% cotton.jpg" isn't an encoded name
  const fileName = (u) => decode(String(u || "").split(/[?#]/)[0].split(/[\\/]/).pop() || "");
  const nameKey = (u) => fileName(u).replace(/\.(?:jpe?g|png|webp|gif|svg|tiff?|psd|psb|ai|eps|pdf|heic|avif|bmp)$/i, "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  /* a photo linked from the designer's computer, not one already online */
  const isLinked = (u) => !!u && !/^(?:data:|https?:|blob:|\/\/|\/calendar\/|\/assets\/|#|\{\{)/i.test(u);

  root.cbSvgText = { paragraph, font, fileName, nameKey, isLinked, plain };
})(typeof window === "undefined" ? globalThis : window);
