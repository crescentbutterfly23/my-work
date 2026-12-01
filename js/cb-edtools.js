/* Template editor tools, Figma/Canva style (loaded by desk/templates.html, which owns T, sel,
   render, paintBoxes, paintProps, dirty). Adds: undo/redo, duplicate, copy/paste, delete,
   arrow-key nudge, snapping with smart guides, align and distribute, rotate, lock, layer order,
   and a floating selection bar. */
(function () {
  const $q = (s) => document.querySelector(s);
  const changed = () => { dirty = true; const st = $q("#st"); if (st) st.textContent = "Unsaved changes"; render(); paintBoxes(); paintProps(); };
  const box = () => T && T.boxes.find((b) => b.id === sel);
  const nid = () => Math.random().toString(36).slice(2, 9);

  /* ---------- undo / redo: snapshots of the template, taken whenever it settles ---------- */
  let H = [], R = [], last = "", tid = null, lastT = null, restoring = false;
  const snap = () => JSON.stringify(T, (k, v) => (k === "bgImg" || k === "img" || k === "sampleImg" ? undefined : v));
  function watch() { if (!T || restoring) return; if (T !== lastT) { lastT = T; H = []; R = []; last = snap(); return; } const s = snap(); if (s !== last) { H.push(last); if (H.length > 80) H.shift(); R = []; last = s; } }
  setInterval(watch, 350);
  function restore(s) { restoring = true; const old = new Map(T.boxes.map((b) => [b.id, b])), bg = T.bgImg, n = JSON.parse(s);
    for (const k of Object.keys(T)) if (k !== "bgImg") delete T[k]; Object.assign(T, n); T.bgImg = bg;
    T.boxes.forEach((b) => { const o = old.get(b.id); for (const k of ["img", "sampleImg"]) { const v = o && o[k]; if (v) Object.defineProperty(b, k, { value: v, writable: true, enumerable: false, configurable: true }); }
      if (!b.img && b.url && typeof loadImg === "function") loadImg(b.url).then((im) => { if (im) { Object.defineProperty(b, "img", { value: im, writable: true, enumerable: false, configurable: true }); render(); } }); });
    if (sel && !T.boxes.some((b) => b.id === sel)) sel = null; last = s; changed(); restoring = false; }
  const undo = () => { watch(); if (!H.length) return; R.push(last); restore(H.pop()); };
  const redo = () => { if (!R.length) return; H.push(last); restore(R.pop()); };

  /* ---------- actions ---------- */
  let clip = null;
  const act = {
    undo, redo,
    del() { const b = box(); if (!b || b.lock) return; T.boxes = T.boxes.filter((x) => x !== b); sel = null; changed(); },
    dup(dx = .02) { const b = box(); if (!b) return; const c = JSON.parse(JSON.stringify(b)); c.id = nid(); c.x = Math.min(1 - c.w, c.x + dx); c.y = Math.min(1 - c.h, c.y + dx); delete c.lock;
      if (c.label) c.label = c.label.replace(/( copy( \d+)?)?$/, " copy"); for (const k of ["img", "sampleImg"]) if (b[k]) Object.defineProperty(c, k, { value: b[k], writable: true, enumerable: false, configurable: true });
      T.boxes.splice(T.boxes.indexOf(b) + 1, 0, c); sel = c.id; changed(); },
    copy() { const b = box(); if (b) clip = { b: JSON.parse(JSON.stringify(b)), img: b.img, sampleImg: b.sampleImg }; },
    paste() { if (!clip || !T) return; const c = JSON.parse(JSON.stringify(clip.b)); c.id = nid(); c.x = Math.min(1 - c.w, c.x + .02); c.y = Math.min(1 - c.h, c.y + .02); delete c.lock;
      for (const k of ["img", "sampleImg"]) if (clip[k]) Object.defineProperty(c, k, { value: clip[k], writable: true, enumerable: false, configurable: true }); T.boxes.push(c); sel = c.id; clip.b = JSON.parse(JSON.stringify(c)); changed(); },
    nudge(dx, dy) { const b = box(); if (!b || b.lock) return; b.x = Math.min(1 - b.w, Math.max(0, b.x + dx / (T.w || 1080))); b.y = Math.min(1 - b.h, Math.max(0, b.y + dy / (T.h || 1350))); changed(); },
    order(d) { const b = box(); if (!b) return; const a = T.boxes, i = a.indexOf(b), j = d === "front" ? a.length - 1 : d === "back" ? 0 : i + d; if (j < 0 || j >= a.length || j === i) return; a.splice(i, 1); a.splice(j, 0, b); changed(); },
    align(k) { const b = box(); if (!b || b.lock) return; if (k === "l") b.x = 0; if (k === "c") b.x = (1 - b.w) / 2; if (k === "r") b.x = 1 - b.w; if (k === "t") b.y = 0; if (k === "m") b.y = (1 - b.h) / 2; if (k === "b") b.y = 1 - b.h; changed(); },
    rot(d) { const b = box(); if (!b || b.lock) return; b.rot = ((((b.rot || 0) + d) % 360) + 360) % 360; if (b.rot === 0) delete b.rot; changed(); },
    lock() { const b = box(); if (!b) return; b.lock = !b.lock || undefined; changed(); },
    // even out the spaces between every unlocked layer, left→right (or top→bottom when they stack)
    distribute() { const L = T.boxes.filter((b) => !b.lock && !(b.w >= .95 && b.h >= .95)); // full-bleed backgrounds stay put if (L.length < 3) return;
      const sx = Math.max(...L.map((b) => b.x)) - Math.min(...L.map((b) => b.x)), sy = Math.max(...L.map((b) => b.y)) - Math.min(...L.map((b) => b.y)), ax = sx >= sy ? "x" : "y", sz = ax === "x" ? "w" : "h";
      const s = [...L].sort((a, b) => a[ax] - b[ax]), a0 = s[0][ax], a1 = s[s.length - 1][ax] + s[s.length - 1][sz], gap = (a1 - a0 - s.reduce((t, b) => t + b[sz], 0)) / (s.length - 1);
      let p = a0; for (const b of s) { b[ax] = p; p += b[sz] + gap; } changed(); },
  };
  window.cbEd = act;

  /* ---------- keyboard ---------- */
  addEventListener("keydown", (e) => { if (!T || !$q("#stage")) return; const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); if (typing || document.querySelector("dialog[open]") || $q("#pen") || $q("#pts")) return;
    const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (m && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (m && k === "y") { e.preventDefault(); redo(); return; }
    if (m && k === "d") { e.preventDefault(); act.dup(); return; } if (m && k === "c") { act.copy(); return; } if (m && k === "v") { e.preventDefault(); act.paste(); return; }
    if (m && e.key === "]") { e.preventDefault(); act.order(e.shiftKey ? "front" : 1); return; } if (m && e.key === "[") { e.preventDefault(); act.order(e.shiftKey ? "back" : -1); return; }
    if (!sel) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); act.del(); return; }
    const st = e.shiftKey ? 10 : 1; if (e.key === "ArrowLeft") { e.preventDefault(); act.nudge(-st, 0); } if (e.key === "ArrowRight") { e.preventDefault(); act.nudge(st, 0); } if (e.key === "ArrowUp") { e.preventDefault(); act.nudge(0, -st); } if (e.key === "ArrowDown") { e.preventDefault(); act.nudge(0, st); }
    if (e.key === "Escape" && !document.documentElement.classList.contains("tws-set") && !document.documentElement.classList.contains("tws-props")) { sel = null; paintBoxes(); paintProps(); } });

  /* ---------- drag with snapping + smart guides (replaces the page's own drag) ---------- */
  const SNAP = 6; // screen pixels
  function guides(lines) { const g = $q("#bxs"); if (!g) return; g.querySelectorAll(".cbg").forEach((x) => x.remove()); for (const [ax, v] of lines) { const d = document.createElement("div"); d.className = "cbg"; d.style.cssText = ax === "x" ? `left:${v * 100}%;top:0;bottom:0;width:0;border-left:1px solid #ff3d8b` : `top:${v * 100}%;left:0;right:0;height:0;border-top:1px solid #ff3d8b`; d.style.position = "absolute"; d.style.pointerEvents = "none"; d.style.zIndex = 9; g.append(d); } }
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest && e.target.closest(".bx"); if (!el || !T) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const b = T.boxes.find((q) => q.id === el.dataset.b); if (!b) return; sel = b.id; paintBoxes(); paintProps();
    if (b.lock) return;
    const st = $q("#stage").getBoundingClientRect(), resize = !!e.target.closest("[data-h]"), sx = e.clientX, sy = e.clientY, o = { ...b }, ratio = o.w / o.h;
    const tx = SNAP / st.width, ty = SNAP / st.height, others = T.boxes.filter((q) => q !== b);
    const XS = [0, .5, 1, ...others.flatMap((q) => [q.x, q.x + q.w / 2, q.x + q.w])], YS = [0, .5, 1, ...others.flatMap((q) => [q.y, q.y + q.h / 2, q.y + q.h])];
    const near = (vals, cands, tol) => { let best = null; for (const [v, off] of vals) for (const c of cands) { const d = c - v; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, c }; } return best; };
    const mv = (ev) => { let dx = (ev.clientX - sx) / st.width, dy = (ev.clientY - sy) / st.height; const cl = (v, a, z) => Math.min(z, Math.max(a, v)), free = ev.altKey, lines = [];
      if (resize) { let w = cl(o.w + dx, .02, 1 - o.x), h = cl(o.h + dy, .015, 1 - o.y); if (ev.shiftKey || b.type === "logo" || b.type === "image") { h = w / ratio; if (o.y + h > 1) { h = 1 - o.y; w = h * ratio; } }
        if (!free) { const sxr = near([[o.x + w, 0]], XS, tx), syb = near([[o.y + h, 0]], YS, ty); if (sxr) { w += sxr.d; lines.push(["x", sxr.c]); } if (syb && !(ev.shiftKey || b.type === "logo" || b.type === "image")) { h += syb.d; lines.push(["y", syb.c]); } }
        b.w = w; b.h = h; }
      else { if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } let x = cl(o.x + dx, 0, 1 - o.w), y = cl(o.y + dy, 0, 1 - o.h);
        if (!free) { const s1 = near([[x, 0], [x + o.w / 2, 0], [x + o.w, 0]], XS, tx), s2 = near([[y, 0], [y + o.h / 2, 0], [y + o.h, 0]], YS, ty); if (s1) { x += s1.d; lines.push(["x", s1.c]); } if (s2) { y += s2.d; lines.push(["y", s2.c]); } }
        b.x = cl(x, 0, 1 - b.w); b.y = cl(y, 0, 1 - b.h); }
      dirty = true; const s = $q("#st"); if (s) s.textContent = "Unsaved changes"; render(); guides(lines); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); guides([]); paintProps(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  }, true);

  /* ---------- floating selection bar + rotation/lock shown on the boxes ---------- */
  const I = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const BTN = [
    ["undo", "Undo (⌘Z)", I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), () => undo()],
    ["redo", "Redo (⇧⌘Z)", I('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'), () => redo()], ["|"],
    ["al", "Align left", I('<path d="M4 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="7" y="14" width="6" height="4"/>'), () => act.align("l"), 1],
    ["ac", "Align centre", I('<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4"/><rect x="8" y="14" width="8" height="4"/>'), () => act.align("c"), 1],
    ["ar", "Align right", I('<path d="M20 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="11" y="14" width="6" height="4"/>'), () => act.align("r"), 1],
    ["at", "Align top", I('<path d="M3 4h18"/><rect x="6" y="7" width="4" height="10"/><rect x="14" y="7" width="4" height="6"/>'), () => act.align("t"), 1],
    ["am", "Align middle", I('<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12"/><rect x="14" y="8" width="4" height="8"/>'), () => act.align("m"), 1],
    ["ab", "Align bottom", I('<path d="M3 20h18"/><rect x="6" y="7" width="4" height="10"/><rect x="14" y="11" width="4" height="6"/>'), () => act.align("b"), 1],
    ["ds", "Even out the spaces between layers", I('<path d="M4 4v16M20 4v16"/><rect x="9" y="7" width="6" height="10"/>'), () => act.distribute()], ["|"],
    ["rl", "Rotate left 15°", I('<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>'), () => act.rot(-15), 1],
    ["rr", "Rotate right 15°", I('<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>'), () => act.rot(15), 1],
    ["fw", "Bring forward (⌘])", I('<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>'), () => act.order(1), 1],
    ["bk", "Send backward (⌘[)", I('<rect x="4" y="4" width="12" height="12"/><path d="M20 8v12H8"/>'), () => act.order(-1), 1],
    ["dp", "Duplicate (⌘D)", I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>'), () => act.dup(), 1],
    ["lk", "Lock / unlock", I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), () => act.lock(), 1],
    ["dl", "Delete (⌫)", I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), () => act.del(), 1],
  ];
  const css = document.createElement("style");
  css.textContent = `.cbsb{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:8;display:flex;gap:2px;align-items:center;background:#14100f;border-radius:12px;padding:4px;box-shadow:0 8px 24px rgba(0,0,0,.35);max-width:calc(100% - 16px);overflow-x:auto;scrollbar-width:none}
.cbsb button{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;border-radius:8px;color:#f4ece2;flex:none}.cbsb button:hover{background:#2b2523}.cbsb button:disabled{opacity:.3;cursor:default}.cbsb button[aria-pressed=true]{background:#ba132f}
.cbsb button:focus-visible{outline:2px solid #f9c4d6}.cbsb svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cbsb i{width:1px;height:22px;background:#f4ece233;margin:0 4px;flex:none}
.stagewrap{position:relative}.bx.lk{border-style:dotted!important;cursor:default}.bx.lk .h{display:none}.bx.lk::after{content:"🔒";position:absolute;right:2px;top:2px;font-size:11px}
html:not(.tws) .cbsb{position:sticky;bottom:8px;left:auto;transform:none;margin:10px auto 0;width:max-content}`;
  document.head.append(css);
  function bar() { const sw = $q(".stagewrap"); if (!sw) return; let b = sw.querySelector(".cbsb");
    if (!b) { b = document.createElement("div"); b.className = "cbsb"; b.setAttribute("role", "toolbar"); b.setAttribute("aria-label", "Arrange");
      b.innerHTML = BTN.map((x) => x[0] === "|" ? "<i></i>" : `<button type="button" data-k="${x[0]}" title="${x[1]}" aria-label="${x[1]}">${x[2]}</button>`).join(""); sw.append(b);
      b.querySelectorAll("button").forEach((el) => { const x = BTN.find((y) => y[0] === el.dataset.k); el.onclick = () => x[3](); }); }
    const s = box(); b.querySelectorAll("button").forEach((el) => { const x = BTN.find((y) => y[0] === el.dataset.k); if (x[4]) el.disabled = !s || (!!s.lock && !["lk", "dp", "fw", "bk"].includes(x[0])); });
    b.querySelector('[data-k="undo"]').disabled = !H.length && snap() === last; b.querySelector('[data-k="redo"]').disabled = !R.length; const lk = b.querySelector('[data-k="lk"]'); lk.setAttribute("aria-pressed", String(!!(s && s.lock)));
    // boxes: show rotation and lock
    if (T) T.boxes.forEach((q) => { const el = $q(`.bx[data-b="${q.id}"]`); if (!el) return; el.classList.toggle("lk", !!q.lock); el.style.transform = q.rot ? `rotate(${q.rot}deg)` : ""; }); }
  setInterval(() => { try { bar(); } catch (e) {} }, 250);
})();
