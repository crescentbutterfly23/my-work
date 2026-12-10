/* Builder help text: instead of a line of grey text under every setting, a small (i) next to it.
   Hover shows the text (like Photoshop's tooltips); tap or click opens it under the setting (iPad, phone).
   Only inside the builders' settings panels. Status lines (notes with an id, or that change) stay as they are.
   Loaded by desk/bar.js (studio pages) and js/cb-i18n.js (client pages). */
(function () {
  if (window.__cbTips) return; window.__cbTips = true;
  const PANELS = '#props, .props, #pR, #pL';
  const css = document.createElement('style');
  css.textContent = '.cbtip{all:unset;box-sizing:border-box;display:inline-grid;place-items:center;width:16px;height:16px;margin-left:6px;border-radius:50%;border:1.5px solid currentColor;font:700 10px/1 Georgia,serif;font-style:italic;opacity:.55;cursor:help;vertical-align:middle;flex:none}'
    + '.cbtip:hover,.cbtip:focus-visible,.cbtip[aria-expanded=true]{opacity:1}.cbtip:focus-visible{outline:2px solid #f9c4d6;outline-offset:2px}'
    + '.cbtip-row{display:inline-flex;align-items:center;gap:0;min-width:0}'
    + '.cbtip-hide{display:none!important}.cbtip-open{display:block!important;animation:cbtip .12s ease}@keyframes cbtip{from{opacity:0}}';
  document.head.append(css);
  const noSide = document.createElement('style'); // settings panels never scroll sideways: wide controls shrink to fit
  noSide.textContent = '#props,.props,#pR,#pL{overflow-x:hidden;grid-template-columns:minmax(0,1fr)}#props *,.props *,#pR *,#pL *{max-width:100%;box-sizing:border-box}#props input,#props select,#props textarea,.props input,.props select,.props textarea,#pR input,#pR select,#pR textarea{min-width:0}';
  document.head.append(noSide);
  const isTip = (n) => !n.id && !n.dataset.cbTip && !n.closest('[data-notip]') && !n.querySelector('input,button,select,textarea,a,img,svg') && (n.textContent || '').trim().length > 12 && (n.textContent || '').trim().length < 400;
  const anchorOf = (n) => { // the setting's label or heading just before the note
    for (let p = n.previousElementSibling, i = 0; p && i < 3; p = p.previousElementSibling, i++) { if (/^(LABEL|H\d|B|STRONG|SPAN|DIV|P)$/.test(p.tagName) && !p.querySelector('input,select,textarea') && p.textContent.trim() && p.textContent.trim().length < 60) return p; if (p.matches('input,select,textarea,button')) break; }
    const l = n.parentElement && n.parentElement.querySelector(':scope > label, :scope > b, :scope > h3, :scope > h4');
    return l && l !== n && !l.querySelector('input,select,textarea') ? l : null; };
  function wire(n) {
    n.dataset.cbTip = '1'; const text = n.textContent.trim(), b = document.createElement('button');
    b.type = 'button'; b.className = 'cbtip'; b.textContent = 'i'; b.title = text; b.setAttribute('aria-label', 'About this setting'); b.setAttribute('aria-expanded', 'false');
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const open = n.classList.toggle('cbtip-open'); n.classList.toggle('cbtip-hide', !open); b.setAttribute('aria-expanded', String(open)); };
    const a = anchorOf(n), place = (el) => { // keep the (i) on the same line as the label's text, even in grid or flex labels
      const tn = [...el.childNodes].find((c) => c.nodeType === 3 && c.textContent.trim()) || [...el.children].find((c) => !c.matches('input,select,textarea,button,.note') && c.textContent.trim());
      if (tn) { const row = document.createElement('span'); row.className = 'cbtip-row'; tn.replaceWith(row); row.append(tn, b); } else el.append(b); };
    if (a) place(a); else if (n.parentElement && n.parentElement.tagName === 'LABEL') place(n.parentElement); else n.before(b);
    n.classList.add('cbtip-hide');
    new MutationObserver(() => { const t = n.textContent.trim(); if (t !== text) { b.remove(); n.classList.remove('cbtip-hide', 'cbtip-open'); n.dataset.cbTip = 'status'; } }).observe(n, { childList: true, characterData: true, subtree: true }); // text that changes is a status line: show it plainly
  }
  const scan = () => document.querySelectorAll(PANELS).forEach((p) => p.querySelectorAll('.note').forEach((n) => { if (isTip(n)) wire(n); }));
  let q = 0; const later = () => { if (!q) q = requestAnimationFrame(() => { q = 0; scan(); }); };
  const start = () => { scan(); new MutationObserver(later).observe(document.body, { childList: true, subtree: true }); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
