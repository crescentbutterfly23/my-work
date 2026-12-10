/* No lost typing in any window (<dialog>): after you type in one, Esc or a click on the dimmed backdrop asks first.
   Save/Cancel buttons and the window's own close still work as before. The app's own small confirm boxes (.cbd) are left alone.
   Loaded by desk/bar.js (studio pages) and js/cb-i18n.js (client pages). */
(function () {
  if (window.__cbKeepTyping || typeof HTMLDialogElement === 'undefined') return; window.__cbKeepTyping = true;
  const TEXT = 'input[type=text],input[type=email],input[type=url],input[type=search],input[type=tel],input:not([type]),textarea,[contenteditable=""],[contenteditable=true]';
  const guarded = (d) => d && !d.classList.contains('cbd') && !d.hasAttribute('data-notyping');
  const ask = async () => window.cbConfirm ? cbConfirm('Close without saving what you typed?', { ok: 'Close', cancel: 'Keep editing' }) : confirm('Close without saving what you typed?');
  document.addEventListener('input', (e) => { const t = e.target, d = t && t.closest && t.closest('dialog[open]'); if (guarded(d) && t.matches(TEXT)) d.dataset.typed = '1'; }, true);
  document.addEventListener('close', (e) => { if (e.target instanceof HTMLDialogElement) delete e.target.dataset.typed; }, true);
  document.addEventListener('cancel', async (e) => { const d = e.target; if (!(d instanceof HTMLDialogElement) || !guarded(d) || !d.dataset.typed) return; // Esc
    e.preventDefault(); if (await ask()) { delete d.dataset.typed; d.close(); } }, true);
  let downOn = null; document.addEventListener('pointerdown', (e) => { downOn = e.target; }, true);
  const close0 = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function (v) { const ev = window.event;
    if (guarded(this) && this.dataset.typed && ev && ev.type === 'click' && ev.target === this && downOn === this) { // a click on the backdrop
      ask().then((ok) => { if (ok) { delete this.dataset.typed; close0.call(this, v); } }); return; }
    if (guarded(this) && this.dataset.typed && ev && ev.type === 'click' && ev.target === this && downOn !== this) return; // a text selection dragged out of the window: not a close
    return close0.call(this, v); };
})();
