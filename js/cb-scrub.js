/* Drag sideways across any number box to change it — finger or mouse. A tap still types.
   On iPad the keyboard only opens on a real tap, never at the start of a drag.
   Whole numbers when dragging (one decimal only for small values like line height). Hold Shift for steps of 10. */
(function () { if (window.cbScrubReady) return;
  const isNum = (x) => x && x.tagName === "INPUT" && (x.type === "number" || x.dataset.scrub != null) && !x.disabled && !x.readOnly;
  const parse = (x) => { const m = /^(-?[\d.]+)([a-z%]*)$/i.exec((x.value || x.placeholder || "0").trim()); return m ? { v: +m[1], u: m[2] } : null; };
  const fmt = (v, small) => small ? Math.round(v * 10) / 10 : Math.round(v);
  const fire = (x, type) => x.dispatchEvent(new Event(type, { bubbles: true }));
  const step = (x) => { const s = parseFloat(x.step); return isFinite(s) && s > 0 && s < 1 ? s : 1; };
  function begin(x, cx, cy, mouse) {
    const p = parse(x); if (!p) return null; const small = Math.abs(p.v) < 5 && step(x) < 1, min = x.min !== "" ? +x.min : -Infinity, max = x.max !== "" ? +x.max : Infinity;
    let on = false;
    return { move(nx, ny, shift) { const dx = nx - cx; if (!on) { if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(ny - cy)) return false; on = true; x.classList.add("cb-scrubbing"); }
        const per = small ? step(x) : 1, k = mouse ? 1 : .5, v = Math.min(max, Math.max(min, fmt(p.v + Math.round(dx * k / (small ? 4 : 1)) * per * (shift ? 10 : 1), small)));
        x.value = x.type === "number" ? v : v + p.u; fire(x, "input"); return true; },
      end() { x.classList.remove("cb-scrubbing"); if (on) fire(x, "change"); return on; } };
  }
  // touch (iPad): stop the tap from focusing until we know it isn't a drag
  document.addEventListener("touchstart", (e) => { const x = e.target; if (!isNum(x) || document.activeElement === x || e.touches.length > 1) return;
    e.preventDefault(); const t0 = e.touches[0], s = begin(x, t0.clientX, t0.clientY, false); if (!s) { x.focus(); return; } let scrolled = false, y0 = t0.clientY, sc = document.scrollingElement;
    const mv = (ev) => { const t = ev.touches[0]; if (s.move(t.clientX, t.clientY, false)) { ev.preventDefault(); return; } if (Math.abs(t.clientY - y0) > 8) { scrolled = true; const pane = x.closest("[data-scroll], .sty, aside, .panel") || sc; pane.scrollTop -= t.clientY - y0; y0 = t.clientY; } };
    const up = () => { removeEventListener("touchmove", mv); removeEventListener("touchend", up); removeEventListener("touchcancel", up); if (!s.end() && !scrolled) { x.focus(); try { x.select(); } catch (er) {} } };
    addEventListener("touchmove", mv, { passive: false }); addEventListener("touchend", up); addEventListener("touchcancel", up); }, { passive: false, capture: true });
  // mouse and pencil
  document.addEventListener("pointerdown", (e) => { const x = e.target; if (e.pointerType === "touch" || !isNum(x) || document.activeElement === x || e.button) return;
    const s = begin(x, e.clientX, e.clientY, e.pointerType === "mouse"); if (!s) return; let moved = false;
    const mv = (ev) => { if (s.move(ev.clientX, ev.clientY, ev.shiftKey)) { moved = true; ev.preventDefault(); } };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (s.end()) { x.blur(); x.addEventListener("click", (c) => c.preventDefault(), { once: true, capture: true }); } };
    addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up); }, true);
  // Figma-style: drag the label ("Size", "Line h."…) to change its number. Works with Apple Pencil
  // (Scribble can't grab a label) and fingers, without ever opening the keyboard. A tap on the label still focuses the box.
  const labelOf = (t) => { if (!t || !t.closest || isNum(t)) return null; const l = t.closest("label, .kv, .fl"); if (!l) return null; const xs = [...l.querySelectorAll("input")].filter(isNum); return xs.length === 1 ? xs[0] : null; };
  document.addEventListener("pointerdown", (e) => { if (e.button) return; const x = labelOf(e.target); if (!x) return; e.preventDefault();
    const s = begin(x, e.clientX, e.clientY, e.pointerType === "mouse"); if (!s) return; let moved = false; const lab = e.target.closest("label, .kv, .fl");
    const mv = (ev) => { if (s.move(ev.clientX, ev.clientY, ev.shiftKey || !!window.cbShift)) { moved = true; ev.preventDefault(); } };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); s.end();
      if (moved) lab.addEventListener("click", (c) => { c.preventDefault(); c.stopPropagation(); }, { once: true, capture: true }); };
    addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up); }, true);
  const st = document.createElement("style"); st.textContent = `label:has(> input[type=number]),label:has(> input[data-scrub]),.kv:has(input[type=number]),.fl:has(> input[type=number]){cursor:ew-resize;touch-action:none;user-select:none;-webkit-user-select:none}label:has(> input[type=number]) input,.kv:has(input[type=number]) input{touch-action:pan-y;user-select:text;-webkit-user-select:text}input[type=number],input[data-scrub]{cursor:ew-resize;touch-action:pan-y}input[type=number]:focus,input[data-scrub]:focus{cursor:text}.cb-scrubbing{outline:2px solid #2f6fed!important;outline-offset:1px}`; document.head.append(st);
  window.cbScrubReady = true;
})();
