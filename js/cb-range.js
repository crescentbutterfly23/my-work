/* Sliders in the Studio's own style instead of the browser's blue: a thin ink track, a crimson fill up to the value,
   and a square handle with the same hard offset shadow as the buttons. Works on light and dark panels (follows the text colour). */
(function () { if (window.cbRangeReady) return; window.cbRangeReady = true;
  const st = document.createElement("style");
  st.textContent = `input[type=range]{-webkit-appearance:none;appearance:none;background:transparent;height:24px;margin:0;cursor:pointer;--p:50%;--fill:var(--rose,#ba132f);min-width:60px}
input[type=range]:focus{outline:none}input[type=range]:focus-visible::-webkit-slider-thumb{outline:2px solid var(--fill);outline-offset:2px}
input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,var(--fill) 0 var(--p),color-mix(in srgb,currentColor 22%,transparent) var(--p) 100%)}
input[type=range]::-moz-range-track{height:4px;border-radius:2px;background:color-mix(in srgb,currentColor 22%,transparent)}input[type=range]::-moz-range-progress{height:4px;border-radius:2px;background:var(--fill)}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:14px;height:14px;margin-top:-5px;background:#fff;border:2px solid #14100f;border-radius:3px;box-shadow:2px 2px 0 #14100f;transition:transform .1s}
input[type=range]::-moz-range-thumb{width:12px;height:12px;background:#fff;border:2px solid #14100f;border-radius:3px;box-shadow:2px 2px 0 #14100f}
input[type=range]:hover::-webkit-slider-thumb{transform:scale(1.12)}input[type=range]:active::-webkit-slider-thumb{cursor:grabbing;transform:scale(1.12)}
input[type=range]:disabled{opacity:.4;cursor:default}`;
  document.head.append(st);
  const fill = (r) => { const lo = +r.min || 0, hi = r.max === "" ? 100 : +r.max, v = +r.value; r.style.setProperty("--p", (hi > lo ? (v - lo) / (hi - lo) * 100 : 0) + "%"); };
  const all = () => document.querySelectorAll("input[type=range]").forEach(fill);
  document.addEventListener("input", (e) => { if (e.target.type === "range") fill(e.target); }, true);
  let q = 0; new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; all(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  // values set from code (no input event) still update the fill
  const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value"); Object.defineProperty(HTMLInputElement.prototype, "value", { ...d, set(v) { d.set.call(this, v); if (this.type === "range") fill(this); } });
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", all); else all();
})();
