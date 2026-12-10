/* Arrow keys in a number box or slider change the value, never scroll the panel around it.
   Some browsers (Safari, iPad) scroll the settings panel when a value changes or the box is redrawn.
   Loaded by desk/bar.js (studio pages) and js/cb-i18n.js (client pages). */
(function () {
  if (window.__cbKeepScroll) return; window.__cbKeepScroll = true;
  const KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);
  const scrollers = (el) => { const out = []; for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY + s.overflowX)) out.push([p, p.scrollTop, p.scrollLeft]); } out.push([document.scrollingElement, scrollY, scrollX]); return out; };
  addEventListener('keydown', (e) => {
    const t = e.target; if (!KEYS.has(e.key) || !t || t.tagName !== 'INPUT' || !/^(number|range)$/.test(t.type)) return;
    const keep = scrollers(t), put = () => keep.forEach(([p, y, x]) => { if (p === document.scrollingElement) { if (scrollY !== y || scrollX !== x) scrollTo(x, y); } else if (p.isConnected && (p.scrollTop !== y || p.scrollLeft !== x)) { p.scrollTop = y; p.scrollLeft = x; } });
    let n = 0; const loop = () => { put(); if (++n < 6) requestAnimationFrame(loop); }; requestAnimationFrame(loop); // a redraw can land a few frames later
    t.addEventListener('input', put, { once: true });
  }, true);
})();
