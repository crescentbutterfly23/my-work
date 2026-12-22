/* Book and magazine covers for the Page Builder: the spine math, with no page code in it so it can be checked on its own
   (node scripts/check-page-builder.mjs). Sizes are in points (72 = 1 inch); paper thickness is in inches per sheet. */
(function (root) {
  const STOCKS = [["Uncoated text 50 lb (74 gsm)", .0040], ["Uncoated text 60 lb (89 gsm)", .0045], ["Uncoated text 70 lb (104 gsm)", .0052], ["Uncoated text 80 lb (118 gsm)", .0060], ["Gloss text 80 lb (118 gsm)", .0036], ["Gloss text 100 lb (148 gsm)", .0045], ["Matte / silk text 80 lb (118 gsm)", .0040], ["Matte / silk text 100 lb (148 gsm)", .0050]];
  const COVERS = [["Cover 80 lb (216 gsm)", .0090], ["Cover 100 lb (270 gsm)", .0110], ["Cover 120 lb (325 gsm)", .0140], ["Same paper as the inside", -1]];
  const MIN_GLUE = 4.5;   // 1/16 in: thinner than this, glue has too little to hold
  const MIN_DESIGN = 9;   // 1/8 in: thinner than this, words on the spine land on the front or back when it's folded
  const MAX_STAPLE = 64;  // pages: thicker stapled books won't lie flat

  /* 2 pages per sheet, plus the cover paper wrapping both sides. Stapled books fold, so they have no spine. */
  function spine(cover, pages) {
    const cv = cover || {}; if (cv.bind === "saddle") return 0;
    const cal = cv.cal || .0045, cc = cv.ccal == null ? .009 : cv.ccal < 0 ? cal : cv.ccal;
    return Math.round((Math.ceil(Math.max(0, pages) / 2) * cal + 2 * cc) * 72 * 100) / 100;
  }
  /* what this book can have: design = words or art on the spine are safe to print */
  function check(cover, pages) {
    const saddle = !!cover && cover.bind === "saddle", w = spine(cover, pages);
    return { w, saddle, design: !saddle && w >= MIN_DESIGN, tooThinToGlue: !saddle && w < MIN_GLUE,
      needPages: saddle && pages % 4 ? Math.ceil(pages / 4) * 4 : 0, tooThickToStaple: saddle && pages > MAX_STAPLE };
  }
  /* fewest inside pages (even) that give this paper a spine you can design */
  function pagesForDesign(cover) { const cv = { ...(cover || {}), bind: "perfect" }; for (let n = 2; n <= 2000; n += 2) if (spine(cv, n) >= MIN_DESIGN) return n; return 0; }

  /* how wide a piece looks once turned (a spine title is a long box turned 90 degrees) */
  function seenWidth(e) { const a = (e.rot || 0) * Math.PI / 180; return Math.abs(e.w * Math.cos(a)) + Math.abs((e.h || 0) * Math.sin(a)); }
  /* is this piece the spine's own design? Its middle sits on the spine and it isn't a background running across the cover */
  function onSpine(e, pageW, sp) { const c = e.x + e.w / 2; return c >= pageW - 1 && c <= pageW + sp + 1 && seenWidth(e) <= Math.max(sp * 1.5, 18); }
  /* the spine went from `was` to `now`: front pieces move over, spine pieces stay centred, backgrounds across the whole cover stretch */
  function shift(els, pageW, was, now) {
    const d = now - was; if (!d) return;
    for (const e of els) {
      const c = e.x + e.w / 2;
      if (e.spine || onSpine(e, pageW, was)) e.x += d / 2;
      else if (!(e.rot || 0) && e.x < pageW && e.x + e.w > pageW + was) e.w += d;
      else if (c >= pageW + was / 2) e.x += d;
    }
  }
  /* the page size changed: the spine keeps its width while both covers scale */
  function rescale(els, pageW, sp, sx, sy) {
    const W = pageW * sx;
    for (const e of els) {
      const c = e.x + e.w / 2, over = !(e.rot || 0) && e.x < pageW && e.x + e.w > pageW + sp, mid = e.spine || onSpine(e, pageW, sp);
      if (mid) { const off = c - pageW - sp / 2; e.w *= sx; e.x = W + sp / 2 + off - e.w / 2; }
      else if (over) { e.x *= sx; e.w = (e.w - sp) * sx + sp; }
      else if (c > pageW + sp / 2) { e.x = W + sp + (e.x - pageW - sp) * sx; e.w *= sx; }
      else { e.x *= sx; e.w *= sx; }
      e.y *= sy; e.h *= sy;
    }
  }
  root.cbBook = { STOCKS, COVERS, MIN_GLUE, MIN_DESIGN, MAX_STAPLE, spine, check, pagesForDesign, onSpine, shift, rescale };
})(typeof window === "undefined" ? globalThis : window);
