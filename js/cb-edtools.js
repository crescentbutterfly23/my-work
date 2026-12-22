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
  setInterval(() => { if (!document.hidden) watch(); }, 350);
  function restore(s) { restoring = true; const old = new Map(T.boxes.map((b) => [b.id, b])), bg = T.bgImg, n = JSON.parse(s);
    for (const k of Object.keys(T)) if (k !== "bgImg") delete T[k]; Object.assign(T, n); T.bgImg = bg;
    T.boxes.forEach((b) => { const o = old.get(b.id); for (const k of ["img", "sampleImg", "maskImg"]) { const v = o && o[k]; if (v) Object.defineProperty(b, k, { value: v, writable: true, enumerable: false, configurable: true }); }
      if (!b.img && b.url && typeof loadImg === "function") loadImg(b.url).then((im) => { if (im) { Object.defineProperty(b, "img", { value: im, writable: true, enumerable: false, configurable: true }); render(); } }); });
    if (T.bg && !T.bgImg && typeof loadImg === "function") loadImg(T.bg).then((im) => { T.bgImg = im; render(); }); if (!T.bg) T.bgImg = null;
    if (sel && !T.boxes.some((b) => b.id === sel)) sel = null; last = s; changed(); restoring = false; cleanCheck(s); }
  /* undoing back to the saved version: nothing left to save, so drop the "Unsaved changes" state */
  function cleanCheck(s) { try { const saved = typeof tmpls === "object" && T && tmpls[T.id]; if (!saved) return;
      const rep = (k, v) => (k === "bgImg" || k === "img" || k === "sampleImg" ? undefined : v);
      if (JSON.stringify(saved, rep) === s) { dirty = false; const st = document.getElementById("st"); if (st) st.textContent = ""; } } catch (_) {} }
  const undo = () => { watch(); if (!H.length) return; R.push(last); restore(H.pop()); };
  const redo = () => { if (!R.length) return; H.push(last); restore(R.pop()); };

  /* ---------- actions ---------- */
  let clip = null;
  const act = {
    undo, redo,
    del() { const b = box(); if (!b || b.lock) return; T.boxes = T.boxes.filter((x) => x !== b); sel = null; changed(); },
    dup(dx = .02) { const b = box(); if (!b) return; const c = JSON.parse(JSON.stringify(b)); c.id = nid(); c.x = Math.min(1 - c.w, c.x + dx); c.y = Math.min(1 - c.h, c.y + dx); delete c.lock;
      if (c.label) c.label = c.label.replace(/( copy( \d+)?)?$/, " copy"); for (const k of ["img", "sampleImg", "maskImg"]) if (b[k]) Object.defineProperty(c, k, { value: b[k], writable: true, enumerable: false, configurable: true });
      T.boxes.splice(T.boxes.indexOf(b) + 1, 0, c); sel = c.id; changed(); },
    copy() { const b = box(); if (b) clip = { b: JSON.parse(JSON.stringify(b)), img: b.img, sampleImg: b.sampleImg, maskImg: b.maskImg }; },
    paste() { if (!clip || !T) return; const c = JSON.parse(JSON.stringify(clip.b)); c.id = nid(); c.x = Math.min(1 - c.w, c.x + .02); c.y = Math.min(1 - c.h, c.y + .02); delete c.lock;
      for (const k of ["img", "sampleImg", "maskImg"]) if (clip[k]) Object.defineProperty(c, k, { value: clip[k], writable: true, enumerable: false, configurable: true }); T.boxes.push(c); sel = c.id; clip.b = JSON.parse(JSON.stringify(c)); changed(); },
    nudge(dx, dy) { const b = box(); if (!b || b.lock) return; b.x = Math.min(1 - b.w, Math.max(0, b.x + dx / (T.w || 1080))); b.y = Math.min(1 - b.h, Math.max(0, b.y + dy / (T.h || 1350))); changed(); },
    order(d) { const b = box(); if (!b) return; const a = T.boxes, i = a.indexOf(b), j = d === "front" ? a.length - 1 : d === "back" ? 0 : i + d; if (j < 0 || j >= a.length || j === i) return; a.splice(i, 1); a.splice(j, 0, b); changed(); },
    // align: 2+ selected → line them up with each other (the edges of the selection); one layer or one group → line it up on the canvas
    // align: 2+ selected → line them up with each other (the edges of the selection); one layer or one group → on the canvas.
    // Alt/Option-click an align button (or turn on "Key object") to line everything up to the last layer you clicked, which stays still, like Illustrator.
    // Rotated layers align by what you see (their turned outline), not their unturned box.
    align(k) { const I = ids(), L = T.boxes.filter((q) => I.includes(q.id) && !q.lock); if (!L.length) return;
      const W = T.w || 1080, H = T.h || 1350, rb = (q) => { const r = (q.rot || 0) * Math.PI / 180; if (!r) return { x: q.x, y: q.y, w: q.w, h: q.h }; const cx = q.x + q.w / 2, cy = q.y + q.h / 2, pw = q.w * W, ph = q.h * H, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), bw = (pw * c + ph * s) / W, bh = (pw * s + ph * c) / H; return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }; };
      const multi = MS.size > 1, keyOn = multi && sel && L.some((q) => q.id === sel) && ((window.event && window.event.altKey) || act.keyObj), key = keyOn ? rb(T.boxes.find((q) => q.id === sel)) : null;
      const R = L.map(rb), x0 = key ? key.x : Math.min(...R.map((r) => r.x)), y0 = key ? key.y : Math.min(...R.map((r) => r.y)), x1 = key ? key.x + key.w : Math.max(...R.map((r) => r.x + r.w)), y1 = key ? key.y + key.h : Math.max(...R.map((r) => r.y + r.h));
      const to = (r) => { let dx = 0, dy = 0; if (k === "l") dx = x0 - r.x; if (k === "c") dx = (x0 + x1 - r.w) / 2 - r.x; if (k === "r") dx = x1 - r.w - r.x; if (k === "t") dy = y0 - r.y; if (k === "m") dy = (y0 + y1 - r.h) / 2 - r.y; if (k === "b") dy = y1 - r.h - r.y; return [dx, dy]; };
      if (multi) L.forEach((q, n) => { if (keyOn && q.id === sel) return; const [dx, dy] = to(R[n]); q.x += dx; q.y += dy; });
      else { const gx0 = Math.min(...R.map((r) => r.x)), gy0 = Math.min(...R.map((r) => r.y)), gw = Math.max(...R.map((r) => r.x + r.w)) - gx0, gh = Math.max(...R.map((r) => r.y + r.h)) - gy0;
        const dx = k === "l" ? -gx0 : k === "c" ? (1 - gw) / 2 - gx0 : k === "r" ? 1 - gw - gx0 : 0, dy = k === "t" ? -gy0 : k === "m" ? (1 - gh) / 2 - gy0 : k === "b" ? 1 - gh - gy0 : 0; L.forEach((q) => { q.x += dx; q.y += dy; }); }
      changed(); },
    rot(d) { const b = box(); if (!b || b.lock) return; b.rot = ((((b.rot || 0) + d) % 360) + 360) % 360; if (b.rot === 0) delete b.rot; changed(); },
    lock() { const b = box(); if (!b) return; b.lock = !b.lock || undefined; changed(); },
    // ⌘D: repeat the last move. After an Alt-drag copy it makes another copy the same distance away (step and repeat); otherwise it duplicates
    again() { const A = window.cbAgain, b = box(); if (!A || !b) { act.dup(); return; }
      if (A.kind === "dupmove") act.dup(0); const c = box(); if (!c || c.lock) return; c.x = Math.min(1 - c.w, Math.max(0, c.x + A.dx)); c.y = Math.min(1 - c.h, Math.max(0, c.y + A.dy)); changed(); },
    keys() { let d = document.getElementById("cbkeys"); if (d) { d.remove(); return; } const mac = /Mac|iP/.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.userAgent), M = mac ? "⌘" : "Ctrl+", A = mac ? "⌥" : "Alt+";
      const L = [["Move a copy", A + "drag"], ["Move straight / keep proportions", "Shift + drag"], ["Repeat last move or copy", M + "D"], ["Copy · Cut · Paste", M + "C · " + M + "X · " + M + "V"], ["Undo · Redo", M + "Z · " + M + "Shift+Z"], ["Select all · Deselect", M + "A · " + M + "Shift+A"], ["Group · Ungroup", M + "G · " + M + "Shift+G"], ["Auto layout (stack with spacing)", "Shift+A"], ["Bring forward · to front", M + "] · " + M + "Shift+]"], ["Send backward · to back", M + "[ · " + M + "Shift+["], ["Lock · Hide", M + "2 · " + M + "3"], ["Nudge · 10 px", "Arrows · Shift+Arrows"], ["Nudge a copy", A + "Arrows"], ["Zoom in · out · fit", M + "+ · " + M + "− · " + M + "0"], ["Pen · Brush · Text", "P · B · T"], ["Rectangle · Ellipse · Line", "M · L · \\"], ["Flip horizontally", "H"], ["Delete", "Delete"], ["Deselect · leave a tool", "Esc"], ["These shortcuts", "?"]];
      d = document.createElement("div"); d.id = "cbkeys"; d.innerHTML = `<div class="kh"><b>Keyboard shortcuts</b><button type="button" aria-label="Close">×</button></div><table>${L.map(([a, k]) => `<tr><td>${a}</td><td><kbd>${k}</kbd></td></tr>`).join("")}</table>`;
      document.body.append(d); d.querySelector("button").onclick = () => d.remove(); },
    flip(ax) { const I = ids(); if (!I.length) return; const L = T.boxes.filter((q) => I.includes(q.id) && !q.lock); if (!L.length) return; const k = ax === "y" ? "flipY" : "flipX";
      // several layers flip as one picture: mirror their positions inside the selection too
      if (L.length > 1) { const x0 = Math.min(...L.map((q) => q.x)), x1 = Math.max(...L.map((q) => q.x + q.w)), y0 = Math.min(...L.map((q) => q.y)), y1 = Math.max(...L.map((q) => q.y + q.h)); L.forEach((q) => { if (ax === "y") q.y = y0 + y1 - q.y - q.h; else q.x = x0 + x1 - q.x - q.w; }); }
      L.forEach((q) => { q[k] = !q[k] || undefined; if (q.rot) q.rot = (360 - q.rot) % 360 || undefined; }); changed(); },
    // even out the spaces between every unlocked layer, left→right (or top→bottom when they stack)
    distribute() { const L = T.boxes.filter((b) => !b.lock && !(b.w >= .95 && b.h >= .95)); if (L.length < 3) return; // full-bleed backgrounds stay put
      const sx = Math.max(...L.map((b) => b.x)) - Math.min(...L.map((b) => b.x)), sy = Math.max(...L.map((b) => b.y)) - Math.min(...L.map((b) => b.y)), ax = sx >= sy ? "x" : "y", sz = ax === "x" ? "w" : "h";
      const s = [...L].sort((a, b) => a[ax] - b[ax]), a0 = s[0][ax], a1 = s[s.length - 1][ax] + s[s.length - 1][sz], gap = (a1 - a0 - s.reduce((t, b) => t + b[sz], 0)) / (s.length - 1);
      let p = a0; for (const b of s) { b[ax] = p; p += b[sz] + gap; } changed(); },
  };
  /* ---------- zoom: buttons, ⌘+ / ⌘- / ⌘0, pinch with two fingers, ⌘/Ctrl + scroll; scroll or two-finger drag to move around ---------- */
  function zoom(f, cx, cy) { const sw = $q(".stagewrap"), sg = $q("#stage"); if (!sw || !sg) return; const z0 = window.cbZoom || 1, z = f === 0 ? 1 : Math.min(6, Math.max(.2, z0 * f));
    const r = sw.getBoundingClientRect(), px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top, ax = (sw.scrollLeft + px) / Math.max(1, sw.scrollWidth), ay = (sw.scrollTop + py) / Math.max(1, sw.scrollHeight);
    window.cbZoom = z; fitStage(); render(); sw.scrollLeft = ax * sw.scrollWidth - px; sw.scrollTop = ay * sw.scrollHeight - py; const v = $q(".cbsb .zv"); if (v) v.textContent = Math.round(z * 100) + "%"; }
  act.zoom = zoom;
  addEventListener("keydown", (e) => { if (!(e.metaKey || e.ctrlKey) || !$q("#stage")) return; if (e.key === "=" || e.key === "+") { e.preventDefault(); zoom(1.25); } if (e.key === "-") { e.preventDefault(); zoom(1 / 1.25); } if (e.key === "0") { e.preventDefault(); zoom(0); } });
  addEventListener("wheel", (e) => { const sw = e.target.closest && e.target.closest(".stagewrap"); if (!sw || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); zoom(Math.exp(-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
  { const P = new Map(); let d0 = 0, z0 = 1, m0 = null, s0 = null;
    addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch") return; const sw = e.target.closest && e.target.closest(".stagewrap"); if (!sw || e.target.closest(".cblay,.cbsb,.penbar")) return; P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = window.cbZoom || 1; m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; s0 = [sw.scrollLeft, sw.scrollTop]; } }, true);
    addEventListener("pointermove", (e) => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size !== 2 || !d0) return; const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const want = z0 * d / d0, cur = window.cbZoom || 1; if (Math.abs(want - cur) / cur > .02) zoom(want / cur, m[0], m[1]); const sw = $q(".stagewrap"); sw.scrollLeft += (m0[0] - m[0]) * .5; sw.scrollTop += (m0[1] - m[1]) * .5; m0 = m; }, true);
    const end = (e) => { P.delete(e.pointerId); if (P.size < 2) d0 = 0; }; addEventListener("pointerup", end, true); addEventListener("pointercancel", end, true); }
  /* finger taps on the canvas, Procreate style: three-finger tap undoes, four-finger tap redoes */
  { const F = new Map(); let t0 = 0, most = 0, far = false;
    const on = (e) => e.pointerType === "touch" && e.target.closest && e.target.closest(".stagewrap") && !e.target.closest(".cblay,.cbsb,.cbp");
    addEventListener("pointerdown", (e) => { if (!on(e)) return; if (!F.size) { t0 = e.timeStamp; most = 0; far = false; } F.set(e.pointerId, [e.clientX, e.clientY]); most = Math.max(most, F.size); }, true);
    addEventListener("pointermove", (e) => { const p = F.get(e.pointerId); if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 24) far = true; }, true);
    const up = (e) => { if (!F.delete(e.pointerId) || F.size) return; if (far || e.timeStamp - t0 > 450) return;
      if (most === 3) { undo(); flash("Undo"); } else if (most === 4) { redo(); flash("Redo"); } };
    addEventListener("pointerup", up, true); addEventListener("pointercancel", (e) => { F.delete(e.pointerId); far = true; }, true);
    window.cbToast = (t) => flash(t);
    function flash(t) { let n = document.querySelector(".cbtoast"); if (!n) { n = document.createElement("div"); n.className = "cbtoast"; n.style.cssText = "position:fixed;left:50%;top:70px;transform:translateX(-50%);background:#1d1816f2;color:#fff;font:600 13px Inter,sans-serif;padding:7px 14px;border-radius:99px;z-index:9999;pointer-events:none;transition:opacity .3s"; document.body.append(n); }
      n.textContent = t; n.style.opacity = "1"; clearTimeout(n._t); n._t = setTimeout(() => n.style.opacity = "0", 700); } }
  /* tapping empty canvas or the grey around it clears the selection */
  document.addEventListener("pointerdown", (e) => { if (!T || !e.isPrimary) return; const t = e.target; if (!t.closest || !t.closest(".stagewrap")) return;
    if (t.closest(".bx,.rh,.cblay,.cbsb,.penbar,.vbar,.wsslides,#slides,button,input,select,textarea,[data-h]")) return;
    if (!sel && !MS.size) return; sel = null; MS.clear(); paintBoxes(); paintProps(); render(); });
  addEventListener("resize", () => {});
  window.cbEd = act;

  /* ---------- keyboard ---------- */
  addEventListener("keydown", (e) => { if (!T || !$q("#stage")) return; const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); if (typing || document.querySelector("dialog[open]") || $q("#pen") || $q("#pts")) return;
    const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (m && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (m && k === "y") { e.preventDefault(); redo(); return; }
    if (m && k === "g") { e.preventDefault(); e.shiftKey ? act.ungroup() : act.group(); return; }
    if (m && k === "d") { e.preventDefault(); act.again(); return; }
    // ⇧A: auto layout (like Figma): stack the selected layers with spacing; on a group, toggles it
    if (!m && e.shiftKey && !e.altKey && k === "a" && T) { e.preventDefault(); act.autoLayout(); return; }
    if (m && k === "a") { e.preventDefault(); if (e.shiftKey) { MS.clear(); sel = null; paintBoxes(); paintProps(); } else { MS.clear(); T.boxes.forEach((q) => { if (!q.lock && !q.hidden) MS.add(q.id); }); sel = [...MS].pop() || null; window.cbShift = false; paintBoxes(); paintProps(); } return; }
    if (m && k === "x") { e.preventDefault(); act.copy(); act.del(); return; }
    if (m && k === "2") { e.preventDefault(); act.lock(); return; }
    if (m && k === "3") { e.preventDefault(); const b = box(); if (b) { b.hidden = !b.hidden || undefined; changed(); } return; }
    if (!m && !e.altKey) { // tool keys, like Illustrator
      const click = (q) => { const x = document.querySelector(q); if (x) { e.preventDefault(); x.click(); return true; } };
      if (k === "p" && click("#penBtn")) return; if (k === "b" && click("#brushBtn")) return; if (k === "t" && click('[data-add="text"]')) return;
      if ((k === "m" || k === "r") && click('[data-shape="rect"]')) return; if (k === "l" && click('[data-shape="ellipse"]')) return; if (k === "\\" && click('[data-shape="line"]')) return;
      if (k === "v" && $q("#pen")) { e.preventDefault(); penMode(false); return; }
      if (e.key === "?" || (k === "/" && e.shiftKey)) { e.preventDefault(); act.keys(); return; }
      if (k === "h" && sel) { e.preventDefault(); act.flip("x"); return; } }
    if (e.altKey && !m && sel && /^arrow/.test(k)) { e.preventDefault(); const st2 = e.shiftKey ? 10 : 1; act.dup(0); act.nudge(k === "arrowleft" ? -st2 : k === "arrowright" ? st2 : 0, k === "arrowup" ? -st2 : k === "arrowdown" ? st2 : 0); return; } // Alt+arrow: nudge a copy
    if (m && k === "c") { act.copy(); return; } if (m && k === "v") { e.preventDefault(); act.paste(); return; }
    if (m && e.key === "]") { e.preventDefault(); act.order(e.shiftKey ? "front" : 1); return; } if (m && e.key === "[") { e.preventDefault(); act.order(e.shiftKey ? "back" : -1); return; }
    if (!sel) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); act.del(); return; }
    const st = e.shiftKey ? 10 : 1; if (e.key === "ArrowLeft") { e.preventDefault(); act.nudge(-st, 0); } if (e.key === "ArrowRight") { e.preventDefault(); act.nudge(st, 0); } if (e.key === "ArrowUp") { e.preventDefault(); act.nudge(0, -st); } if (e.key === "ArrowDown") { e.preventDefault(); act.nudge(0, st); }
    if (e.key === "Escape" && !document.documentElement.classList.contains("tws-set") && !document.documentElement.classList.contains("tws-props")) { sel = null; paintBoxes(); paintProps(); } });

  /* ---------- selection: one layer, a group, or several (Shift-tap / the ⇧ button) ---------- */
  const KM = /Mac|iP/.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.userAgent) ? "⌘" : "Ctrl+";
  const MS = new Set(); window.cbMS = MS;
  const ids = () => { const b = box(); if (MS.size > 1) return [...MS]; if (b && b.group) return T.boxes.filter((q) => q.group === b.group).map((q) => q.id); return b ? [b.id] : []; };
  const shiftOn = (e) => !!(e && e.shiftKey) || !!window.cbShift;
  act.group = () => { const I = ids(); if (I.length < 2) return; const g = "g" + nid(), L = T.boxes.filter((q) => I.includes(q.id)), top = Math.max(...L.map((q) => T.boxes.indexOf(q)));
    T.boxes = T.boxes.filter((q) => !I.includes(q.id)); const at = Math.min(T.boxes.length, top - L.length + 1); L.forEach((q) => q.group = g); T.boxes.splice(at, 0, ...L);
    T.groups = { ...(T.groups || {}), [g]: "Group " + (Object.keys(T.groups || {}).length + 1) }; MS.clear(); changed(); };
  // combine 2+ selected shapes into one (like Illustrator's Pathfinder): union, subtract (top shapes cut the bottom one), intersect, exclude
  act.combine = (op) => { const I = ids(), L0 = T.boxes.filter((q) => I.includes(q.id) && ((q.type === "shape" && q.shape !== "line" && q.shape !== "compound") || (q.type === "text" && (q.fixed || q.ph || q.sample)))), L = [...L0].sort((a2, b2) => (a2.type === "text") - (b2.type === "text")); if (L.length < 2 || L[0].type !== "shape") { (window.cbToast || alert)("Select two or more shapes (text can be one of them) to combine."); return; }
    const x0 = Math.min(...L.map((q) => q.x)), y0 = Math.min(...L.map((q) => q.y)), x1 = Math.max(...L.map((q) => q.x + q.w)), y1 = Math.max(...L.map((q) => q.y + q.h)), w = x1 - x0, h = y1 - y0;
    const at = Math.min(...L.map((q) => T.boxes.indexOf(q))), base = L[0];
    const c = { id: nid(), type: "shape", shape: "compound", op, label: { union: "Merged", subtract: "Cut-out", intersect: "Overlap", exclude: "Exclusion" }[op] + " shape", x: x0, y: y0, w, h, fill: base.fill, fillGrad: base.fillGrad, opacity: base.opacity, fx: base.fx, pin: true,
      parts: L.map((q) => { const { id, label, x, y, w: qw, h: qh, fx, opacity, group, ...rest } = JSON.parse(JSON.stringify(q)); const geo = { x: (x - x0) / w, y: (y - y0) / h, w: qw / w, h: qh / h }; return q.type === "text" ? { kind: "text", text: q.fixed ? q.ph : (q.sample || q.ph || ""), font: q.font, weight: q.weight, italic: q.italic, upper: q.upper, case: q.case, align: q.align, ...geo } : { ...rest, ...geo }; }) };
    if (!c.fillGrad) delete c.fillGrad; if (!c.fx) delete c.fx;
    T.boxes = T.boxes.filter((q) => !L.includes(q)); T.boxes.splice(at, 0, c); MS.clear(); sel = c.id; changed(); };
  // edit the parts of a combined shape: split it for editing (points, sizes, moves), then combine again with the same look
  act.editParts = () => { const b = box(); if (!b || b.shape !== "compound") return; const key = "rc" + nid(), look = { op: b.op, fill: b.fill, fillGrad: b.fillGrad, stroke: b.stroke, sw: b.sw, mask: b.mask, maskX: b.maskX, maskY: b.maskY, maskZ: b.maskZ, opacity: b.opacity, fx: b.fx, label: b.label };
    (act._mi = act._mi || {})[key] = b.maskImg; act.uncombine(); T.boxes.forEach((q) => { if (q._new) { q.recomb = { key, ...JSON.parse(JSON.stringify(look)) }; q.group = key; delete q._new; } }); T.groups = { ...(T.groups || {}), [key]: "Editing " + (b.label || "shape") }; changed(); (window.cbToast || (() => {}))("Edit the parts, then tap Combine again"); };
  act.recombine = (key) => { const L = T.boxes.filter((q) => q.recomb && q.recomb.key === key); if (L.length < 2) { L.forEach((q) => { delete q.recomb; }); changed(); return; } const look = L[0].recomb; MS.clear(); L.forEach((q) => { MS.add(q.id); delete q.recomb; delete q.group; }); sel = L[0].id; if (T.groups) delete T.groups[key];
    act.combine(look.op || "union"); const c = box(); if (c) { for (const k of ["fill", "fillGrad", "stroke", "sw", "mask", "maskX", "maskY", "maskZ", "opacity", "fx", "label"]) if (look[k] != null) c[k] = look[k]; else delete c[k];
      if (c.mask && act._mi && act._mi[key]) Object.defineProperty(c, "maskImg", { value: act._mi[key], writable: true, enumerable: false, configurable: true }); } changed(); };
  act.uncombine = () => { const b = box(); if (!b || b.shape !== "compound") return; const at = T.boxes.indexOf(b);
    const out = b.parts.map((q) => { const geo = { _new: true, id: nid(), x: b.x + q.x * b.w, y: b.y + q.y * b.h, w: q.w * b.w, h: q.h * b.h }; if (q.kind === "text") { const { kind, text, x, y, w, h, ...rest } = q; return { type: "text", label: "Text", fixed: true, ph: text, resize: "width", ...rest, ...geo }; } return { ...q, label: "Shape", ...geo }; });
    T.boxes.splice(at, 1, ...out); sel = out[out.length - 1].id; setTimeout(() => T.boxes.forEach((q) => delete q._new), 0); changed(); };
  act.autoLayout = () => { if (!T) return; let b = box();
      // nesting: the selection spans an existing auto layout plus other layers or layouts → wrap them all in a new outer stack
      { const L0 = T.layouts || {}, sb = [...MS].map((id) => T.boxes.find((q) => q.id === id)).filter(Boolean), gs = [...new Set(sb.map((q) => q.group).filter((g) => g && L0[g]))];
        if (MS.size > 1 && gs.length && (gs.length > 1 || sb.some((q) => !q.group))) { const top = (g) => { while (L0[g] && L0[g].parent) g = L0[g].parent; return g; }, outer = "g" + nid();
          [...new Set(gs.map(top))].forEach((g) => { L0[g].parent = outer; }); sb.filter((q) => !q.group).forEach((q) => q.group = outer);
          T.layouts = { ...L0, [outer]: { dir: L0[gs[0]].dir === "h" ? "v" : "h", gap: 24, pad: 0, align: "start" } }; T.groups = { ...(T.groups || {}), [outer]: "Stack " + (Object.keys(T.groups || {}).length + 1) }; MS.clear(); changed(); if (typeof paintProps === "function") paintProps(); return; } }; if (MS.size > 1 && !(b && b.group && [...MS].every((id) => (T.boxes.find((q) => q.id === id) || {}).group === b.group))) { act.group(); b = box(); }
      if (b && b.group) { const L = T.layouts = T.layouts || {}; if (L[b.group]) delete L[b.group]; else L[b.group] = { dir: "v", gap: 24, pad: 0, align: "start" }; changed(); if (typeof paintProps === "function") paintProps(); } };
  act.ungroup = () => { const b = box(); if (!b || !b.group) return; const g = b.group; T.boxes.forEach((q) => { if (q.group === g) delete q.group; }); if (T.groups) delete T.groups[g]; changed(); };

  /* ---------- drag with snapping + smart guides (replaces the page's own drag) ---------- */
  const SNAP = 6; // screen pixels
  /* layout grid: a visual guide over the artboard (off → columns → square grid), also snapped to when snapping is on */
  let gridMode = "off"; try { gridMode = localStorage.getItem("cb-grid") || "off"; } catch (e) {}
  const GRID = { cols: 6, margin: .06, gutter: .02, sq: 12 };
  const gridLines = () => { if (gridMode === "cols") { const { cols, margin: m, gutter: g } = GRID, cw = (1 - m * 2 - g * (cols - 1)) / cols, xs = [m, 1 - m]; for (let i = 0; i < cols; i++) xs.push(m + i * (cw + g), m + i * (cw + g) + cw); return { xs, ys: [m, .5, 1 - m] }; }
    if (gridMode === "sq") { const xs = [], ys = [], r = (T && T.h && T.w ? T.h / T.w : 1.25), n = GRID.sq; for (let i = 1; i < n; i++) xs.push(i / n); for (let i = 1; i < Math.round(n * r); i++) ys.push(i / Math.round(n * r)); return { xs, ys }; } return { xs: [], ys: [] }; };
  function paintGrid() { const st = $q("#stage"); if (!st) return; let o = st.querySelector(".cbgrid"); if (gridMode === "off" || (typeof view !== "undefined" && view !== "edit")) { if (o) o.remove(); return; }
    if (!o) { o = document.createElement("div"); o.className = "cbgrid"; o.setAttribute("aria-hidden", "true"); st.append(o); }
    const { cols, margin: m, gutter: g } = GRID, key = gridMode + (T ? T.w + "x" + T.h : ""); if (o.dataset.k === key) return; o.dataset.k = key;
    if (gridMode === "cols") { const cw = (1 - m * 2 - g * (cols - 1)) / cols; o.innerHTML = Array.from({ length: cols }, (_, i) => `<i style="left:${(m + i * (cw + g)) * 100}%;width:${cw * 100}%"></i>`).join("") + `<b style="inset:${m * 100}%"></b>`; o.style.backgroundImage = ""; }
    else { const r = T && T.w ? T.h / T.w : 1.25, n = GRID.sq; o.innerHTML = ""; o.style.backgroundImage = "linear-gradient(to right,rgba(186,19,47,.28) 1px,transparent 1px),linear-gradient(to bottom,rgba(186,19,47,.28) 1px,transparent 1px)"; o.style.backgroundSize = `${100 / n}% ${100 / Math.round(n * r)}%`; } }
  setInterval(() => { if (!document.hidden) paintGrid(); }, 400);
  const gst = document.createElement("style"); gst.textContent = ".cbgrid{position:absolute;inset:0;pointer-events:none;z-index:3}.cbgrid i{position:absolute;top:0;bottom:0;background:rgba(186,19,47,.08);border-left:1px solid rgba(186,19,47,.35);border-right:1px solid rgba(186,19,47,.35)}.cbgrid b{position:absolute;border:1px dashed rgba(186,19,47,.5)}"; document.head.append(gst);
  let snapOn = true; try { snapOn = localStorage.getItem("cb-snap") !== "off"; } catch (e) {} window.cbSnapOn = () => snapOn;
  function guides(lines) { const g = $q("#bxs"); if (!g) return; g.querySelectorAll(".cbg").forEach((x) => x.remove()); for (const [ax, v] of lines) { const d = document.createElement("div"); d.className = "cbg"; d.style.cssText = ax === "x" ? `left:${v * 100}%;top:0;bottom:0;width:0;border-left:1px solid #ff3d8b` : `top:${v * 100}%;left:0;right:0;height:0;border-top:1px solid #ff3d8b`; d.style.position = "absolute"; d.style.pointerEvents = "none"; d.style.zIndex = 9; g.append(d); } }
  // rotate handle: drag the round knob above the selected layer
  document.addEventListener("pointerdown", (e) => { const rh = e.target.closest && e.target.closest(".rh,.rz"); if (!rh || !T) return; e.preventDefault(); e.stopImmediatePropagation();
    const el = rh.closest(".bx"), b = T.boxes.find((q) => q.id === el.dataset.b); if (!b || b.lock) return; const st = $q("#stage").getBoundingClientRect(), cx = st.left + (b.x + b.w / 2) * st.width, cy = st.top + (b.y + b.h / 2) * st.height;
    const mv = (ev) => { let a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90; a = ((a % 360) + 360) % 360; if (snapOn && shiftOn(ev)) a = Math.round(a / 15) * 15; else if (snapOn) { const n = Math.round(a / 45) * 45; if (Math.abs(a - n) < 2) a = n; } a = Math.round(a) % 360; b.rot = a || undefined; render(); el.style.transform = a ? `rotate(${a}deg)` : ""; const s = $q("#st"); if (s) s.textContent = "Rotation " + a + "°"; dirty = true; };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); paintProps(); const s = $q("#st"); if (s) s.textContent = "Unsaved changes"; };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); }, true);
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest && e.target.closest(".bx"); if (!el || !T || (e.pointerType === "touch" && !e.isPrimary)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const b = T.boxes.find((q) => q.id === el.dataset.b); if (!b) return;
    if (shiftOn(e) && !e.target.closest("[data-h]")) { if (!MS.size && sel) MS.add(sel); MS.has(b.id) ? MS.delete(b.id) : MS.add(b.id); sel = b.id; paintBoxes(); paintProps(); return; }
    if (!MS.has(b.id)) MS.clear(); sel = b.id; paintBoxes(); paintProps();
    const st = $q("#stage").getBoundingClientRect(), resize = !!e.target.closest("[data-h]") && !b.lock, sx = e.clientX, sy = e.clientY; const HD = resize ? (e.target.closest("[data-h]").dataset.h || "se") : "", HX = /e/.test(HD) ? 1 : /w/.test(HD) ? -1 : 0, HY = /s/.test(HD) ? 1 : /n/.test(HD) ? -1 : 0;
    const I = resize ? [b.id] : ids(), L = T.boxes.filter((q) => I.includes(q.id) && !q.lock); if (!L.length) return;
    // Option/Alt-drag: leave the originals in place and drag copies (Illustrator, Figma)
    if (e.altKey && !resize) { const bi = L.indexOf(b), C = L.map((q) => { const c = JSON.parse(JSON.stringify(q)); c.id = nid(); delete c.lock; delete c.comp; for (const k of ["img", "sampleImg", "maskImg"]) if (q[k]) Object.defineProperty(c, k, { value: q[k], writable: true, enumerable: false, configurable: true }); T.boxes.splice(T.boxes.indexOf(q) + 1, 0, c); return c; });
      L.length = 0; L.push(...C); MS.clear(); if (C.length > 1) C.forEach((c) => MS.add(c.id)); sel = C[bi >= 0 ? bi : 0].id; dirty = true; paintBoxes(); paintProps(); const s0 = $q("#st"); if (s0) s0.textContent = C.length > 1 ? "Copied " + C.length + " layers" : "Copied the layer"; }
    const O = new Map(L.map((q) => [q.id, { ...q }])), o = O.get(b.id) || O.get(sel) || { ...b }, ratio = o.w / o.h;
    const U = { x: Math.min(...L.map((q) => q.x)), y: Math.min(...L.map((q) => q.y)) }; U.w = Math.max(...L.map((q) => q.x + q.w)) - U.x; U.h = Math.max(...L.map((q) => q.y + q.h)) - U.y;
    // a tap (Apple Pencil wobble included) only selects: nothing moves until the pointer travels a little
    const slop = e.pointerType === "mouse" ? 3 : 9; let moving = false;
    const tx = SNAP / st.width, ty = SNAP / st.height, others = T.boxes.filter((q) => !I.includes(q.id) && !L.includes(q));
    const GL = gridLines(), XS = [0, .5, 1, ...GL.xs, ...others.flatMap((q) => [q.x, q.x + q.w / 2, q.x + q.w])], YS = [0, .5, 1, ...GL.ys, ...others.flatMap((q) => [q.y, q.y + q.h / 2, q.y + q.h])];
    const near = (vals, cands, tol) => { let best = null; for (const [v] of vals) for (const c of cands) { const d = c - v; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, c }; } return best; };
    const mv = (ev) => { if (!moving) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < slop) return; moving = true; }
      let dx = (ev.clientX - sx) / st.width, dy = (ev.clientY - sy) / st.height; const cl = (v, a, z) => Math.min(z, Math.max(a, v)), free = ev.altKey || !snapOn, lines = [], keep = shiftOn(ev) || b.type === "logo" || b.type === "image";
      if (resize) { const ctr = ev.altKey, k2 = ctr ? 2 : 1; let w = o.w + HX * dx * k2, h = o.h + HY * dy * k2;
        if (!free && !ctr) { if (HX) { const ex = HX > 0 ? o.x + w : o.x + o.w - w, sn = near([[ex]], XS, tx); if (sn) { w += HX * sn.d; lines.push(["x", sn.c]); } } if (HY) { const ey = HY > 0 ? o.y + h : o.y + o.h - h, sn = near([[ey]], YS, ty); if (sn) { h += HY * sn.d; lines.push(["y", sn.c]); } } }
        if (keep) { if (HX && HY) { if (Math.abs(w / o.w - 1) >= Math.abs(h / o.h - 1)) h = w / ratio; else w = h * ratio; } else if (HX) h = w / ratio; else w = h * ratio; }
        w = Math.max(.02, w); h = Math.max(.015, h);
        let x = ctr || (!HX && keep) ? o.x + (o.w - w) / 2 : HX < 0 ? o.x + o.w - w : o.x, y = ctr || (!HY && keep) ? o.y + (o.h - h) / 2 : HY < 0 ? o.y + o.h - h : o.y;
        if (x < 0) { w += x; x = 0; } if (y < 0) { h += y; y = 0; } w = Math.min(w, 1 - x); h = Math.min(h, 1 - y); if (keep) { if (w / h > ratio) w = h * ratio; else h = w / ratio; }
        b.x = x; b.y = y; b.w = w; b.h = h; }
      else { if (shiftOn(ev)) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } dx = cl(dx, -U.x, 1 - U.w - U.x); dy = cl(dy, -U.y, 1 - U.h - U.y); let x = U.x + dx, y = U.y + dy;
        if (!free) { const s1 = near([[x], [x + U.w / 2], [x + U.w]].map((v, i) => [v[0], i]), XS, tx), s2 = near([[y], [y + U.h / 2], [y + U.h]].map((v, i) => [v[0], i]), YS, ty); if (s1) { dx += s1.d; lines.push(["x", s1.c]); } if (s2) { dy += s2.d; lines.push(["y", s2.c]); } }
        for (const q of L) { const oo = O.get(q.id); q.x = cl(oo.x + dx, 0, 1 - q.w); q.y = cl(oo.y + dy, 0, 1 - q.h); } }
      dirty = true; const s = $q("#st"); if (s) s.textContent = "Unsaved changes"; render(); guides(lines); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); guides([]); if (moving) paintProps(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  }, true);

  /* ---------- Layers panel: front at the top, drag a row to reorder, groups fold, Canva-style client lock ---------- */
  const LI = { text: '<path d="M5 6h14M12 6v13"/>', photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/>', logo: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-6-6-9 8"/>', shape: '<path d="M12 4l8 15H4z"/>', group: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M7 11v4h6M17 13V9h-6"/>' };
  const nameOf = (q) => q.type === "logo" ? "Logo" : q.label || (typeof SHN !== "undefined" && SHN[q.shape]) || q.type;
  const clientEditable = (q) => q.type === "text" || q.type === "photo";
  const fold = new Set();
  function paintLayers() { const pn = $q(".cblay"); if (!pn || !T) return; const list = pn.querySelector(".cbll"), I = new Set(ids()), rows = [], seen = new Set();
    for (const q of [...T.boxes].reverse()) { if (q.group) { if (seen.has(q.group)) continue; seen.add(q.group); const M = [...T.boxes].reverse().filter((x) => x.group === q.group);
        rows.push(`<div class="cbr g${M.every((x) => I.has(x.id)) ? " on" : ""}" data-g="${q.group}"><button type="button" class="tw" data-fold="${q.group}" aria-label="Show or hide the layers in this group" aria-expanded="${!fold.has(q.group)}">${fold.has(q.group) ? "▸" : "▾"}</button><svg viewBox="0 0 24 24">${LI.group}</svg><span>${esc((T.groups || {})[q.group] || "Group")}</span><button type="button" class="ug" data-ug="${q.group}" title="Ungroup">Ungroup</button></div>`);
        if (!fold.has(q.group)) M.forEach((x) => rows.push(row(x, I, 1))); }
      else rows.push(row(q, I, 0)); }
    list.innerHTML = rows.join("") || '<p class="note" style="padding:8px">No layers yet.</p>'; }
  const row = (q, I, ind) => `<div class="cbr${I.has(q.id) || q.id === sel ? " on" : ""}${ind ? " in" : ""}" data-id="${q.id}"><div class="cbra" aria-hidden="true"><button type="button" data-lk="${q.id}" tabindex="-1">${q.lock ? "Unlock" : "Lock"}</button><button type="button" data-dpl="${q.id}" tabindex="-1">Duplicate</button><button type="button" class="dl" data-del="${q.id}" tabindex="-1">Delete</button></div><div class="cbrc"><svg viewBox="0 0 24 24">${LI[q.type] || LI.shape}</svg><span>${esc(nameOf(q))}</span>${q.lock ? '<i class="lki" title="Locked in the editor (swipe left to unlock)"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></i>' : ""}
    ${clientEditable(q) ? `<button type="button" class="ce${q.fixed ? " on" : ""}" data-ce="${q.id}" title="${q.fixed ? "Client can't change this: tap to let them" : "Client can change this: tap to lock it for clients"}" aria-label="Lock for clients" aria-pressed="${!!q.fixed}"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6"/>${q.fixed ? '<rect x="13" y="14" width="8" height="7" rx="1.5"/><path d="M14.5 14v-1.5a2.5 2.5 0 0 1 5 0V14"/>' : '<path d="M14 20l6-6M17 14h3v3"/>'}</svg></button>` : `<span class="ce na" title="Part of the design: clients never edit this" aria-label="Design only"></span>`}<button type="button" class="more" data-more="${q.id}" aria-label="Layer actions: lock, duplicate, delete" title="Lock, duplicate, delete (or swipe left)">⋯</button></div></div>`;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function layersPanel() { const sw = $q(".stagewrap"); if (!sw || !T) return; let pn = document.querySelector(".cblay"); // it may live in a docked panel now
    if (!pn) { pn = document.createElement("div"); pn.className = "cblay"; pn.hidden = (() => { try { return localStorage.getItem("cb-lay") === "0"; } catch (e) { return false; } })();
      const D = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
      pn.innerHTML = '<div class="cblh" title="Drag to move the panel"><span class="grip" aria-hidden="true">⋮⋮</span><b>Layers</b><span class="note">Drag rows to reorder</span>'
        + `<button type="button" data-dock="left" title="Dock on the left" aria-label="Dock on the left">${D('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>')}</button>`
        + `<button type="button" data-dock="float" title="Float (drag it anywhere)" aria-label="Float the panel">${D('<rect x="6" y="6" width="12" height="12" rx="2"/>')}</button>`
        + `<button type="button" data-dock="right" title="Dock on the right" aria-label="Dock on the right">${D('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>')}</button>`
        + '<button type="button" data-lx aria-label="Close layers">✕</button></div><div class="cbll" role="list"></div>'; sw.append(pn);
      pn.querySelector("[data-lx]").onclick = () => togLayers(false); hookLayers(pn.querySelector(".cbll")); dockable(pn); }
    paintLayers(); }
  /* Layers panel placement: dock left / right, or float anywhere by dragging its header.
     Dragging it close to the left or right edge docks it. Remembered on this device. */
  const POS = () => { try { return JSON.parse(localStorage.getItem("cb-lay-pos") || "null") || { dock: "float" }; } catch (e) { return { dock: "float" }; } };
  function place(pn, P) { pn.classList.remove("dk-left", "dk-right", "dk-float"); pn.classList.add("dk-" + P.dock); pn.style.left = pn.style.top = "";
    if (P.dock === "float") { const w = pn.offsetWidth || 250, h = pn.offsetHeight || 200, x = P.x ?? innerWidth - w - 340, y = P.y ?? 70; pn.style.left = Math.max(4, Math.min(innerWidth - w - 4, x)) + "px"; pn.style.top = Math.max(60, Math.min(innerHeight - Math.min(h, 120), y)) + "px"; }
    pn.querySelectorAll("[data-dock]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dock === P.dock))); }
  const save = (P) => { try { localStorage.setItem("cb-lay-pos", JSON.stringify(P)); } catch (e) {} };
  function dockable(pn) { place(pn, POS());
    pn.querySelectorAll("[data-dock]").forEach((b) => b.onclick = (e) => { e.stopPropagation(); const P = { ...POS(), dock: b.dataset.dock }; save(P); place(pn, P); });
    const hd = pn.querySelector(".cblh");
    hd.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; e.preventDefault(); const r = pn.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; let moved = false;
      const mv = (ev) => { if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; if (!moved) { moved = true; pn.classList.remove("dk-left", "dk-right"); pn.classList.add("dk-float", "moving"); }
        pn.style.left = Math.max(0, Math.min(innerWidth - pn.offsetWidth, ev.clientX - ox)) + "px"; pn.style.top = Math.max(56, Math.min(innerHeight - 60, ev.clientY - oy)) + "px";
        const edge = ev.clientX < 90 ? "left" : ev.clientX > innerWidth - 90 ? "right" : ""; pn.dataset.hint = edge; };
      const up = (ev) => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); pn.classList.remove("moving"); if (!moved) return; const edge = pn.dataset.hint; delete pn.dataset.hint;
        const P = edge ? { ...POS(), dock: edge } : { dock: "float", x: parseFloat(pn.style.left), y: parseFloat(pn.style.top) }; save(P); place(pn, P); };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); });
    addEventListener("resize", () => { if (document.body.contains(pn)) place(pn, POS()); }); }
  function togLayers(on) { const pn = $q(".cblay"); if (!pn) return; pn.hidden = !(on ?? pn.hidden); try { localStorage.setItem("cb-lay", pn.hidden ? "0" : "1"); } catch (e) {} paintLayers(); }
  act.layers = () => togLayers();
  function hookLayers(list) {
    list.addEventListener("click", (e) => { const t = e.target.closest("button"); if (!t) return; e.stopPropagation();
      if (t.dataset.fold) { fold.has(t.dataset.fold) ? fold.delete(t.dataset.fold) : fold.add(t.dataset.fold); paintLayers(); return; }
      if (t.dataset.ug) { const q = T.boxes.find((x) => x.group === t.dataset.ug); if (q) { sel = q.id; act.ungroup(); } return; }
      if (t.dataset.lk) { const q = T.boxes.find((x) => x.id === t.dataset.lk); q.lock = !q.lock || undefined; changed(); return; }
      if (t.dataset.dpl) { sel = t.dataset.dpl; MS.clear(); act.dup(); return; }
      if (t.dataset.del) { const q = T.boxes.find((x) => x.id === t.dataset.del); if (q) { T.boxes = T.boxes.filter((x) => x !== q); if (sel === q.id) sel = null; changed(); } return; }
      if (t.dataset.more) { const r = t.closest(".cbr"), open = r.classList.contains("sw"); list.querySelectorAll(".cbr.sw").forEach((x) => x.classList.remove("sw")); if (!open) r.classList.add("sw"); return; }
      if (t.dataset.ce) { const q = T.boxes.find((x) => x.id === t.dataset.ce); q.fixed = !q.fixed || undefined; changed(); return; } });
    list.addEventListener("dblclick", async (e) => { const r = e.target.closest(".cbr"); if (!r || !window.cbAsk) return; if (r.dataset.g) { const n = await cbAsk("Group name", { value: (T.groups || {})[r.dataset.g] || "Group", ok: "Rename" }); if (n) { T.groups = { ...(T.groups || {}), [r.dataset.g]: n.slice(0, 40) }; changed(); } return; }
      const q = T.boxes.find((x) => x.id === r.dataset.id); if (!q || q.type === "logo") return; const n = await cbAsk("Layer name", { value: q.label || "", ok: "Rename" }); if (n) { q.label = n.slice(0, 40); changed(); } });
    list.addEventListener("pointerdown", (e) => { const r = e.target.closest(".cbr"); if (!r || e.target.closest("button")) return;
      // finger: the list scrolls normally; hold a row for about half a second to pick it up and move it
      const touch = e.pointerType !== "mouse"; if (!touch) e.preventDefault();
      const sx = e.clientX, sy = e.clientY, slop = touch ? 8 : 4; let drag = false, ghost = null, mark = null, armed = !touch, gone = false;
      const hold = touch ? setTimeout(() => { if (gone) return; armed = true; r.classList.add("armed"); if (navigator.vibrate) navigator.vibrate(12); }, 450) : 0;
      const pick = () => { if (r.dataset.g) { const M = T.boxes.filter((x) => x.group === r.dataset.g); MS.clear(); M.forEach((x) => MS.add(x.id)); sel = M[M.length - 1].id; }
        else if (shiftOn(e)) { if (!MS.size && sel) MS.add(sel); MS.has(r.dataset.id) ? MS.delete(r.dataset.id) : MS.add(r.dataset.id); sel = r.dataset.id; } else { MS.clear(); sel = r.dataset.id; } paintBoxes(); paintProps(); paintLayers(); };
      const rowsNow = () => [...list.querySelectorAll(".cbr")].filter((x) => x !== r);
      let swipe = false; const open0 = r.classList.contains("sw"), RW = 210;
      const mv = (ev) => { const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (touch && !armed && !swipe && Math.abs(dy) > slop && Math.abs(dy) >= Math.abs(dx)) { gone = true; clearTimeout(hold); removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); return; } // a scroll
        if (armed && touch) ev.preventDefault();
        // a sideways swipe reveals Lock / Duplicate / Delete (like Procreate); up/down drags the row
        if (!drag && !swipe && Math.abs(dx) > slop && Math.abs(dx) > Math.abs(dy) * 1.3) { swipe = true; list.querySelectorAll(".cbr.sw").forEach((x) => x !== r && x.classList.remove("sw")); r.classList.add("swiping"); }
        if (swipe) { const off = Math.max(-RW, Math.min(0, (open0 ? -RW : 0) + dx)); r.style.setProperty("--sx", off + "px"); return; }
        if (!drag) { if (!armed || Math.hypot(dx, dy) < slop) return; drag = true; list.querySelectorAll(".cbr.sw").forEach((x) => x.classList.remove("sw")); ghost = r.cloneNode(true); ghost.classList.add("ghost"); ghost.style.width = r.offsetWidth + "px"; document.body.append(ghost); r.classList.add("dragging"); mark = document.createElement("div"); mark.className = "cbmark"; list.append(mark); }
        ghost.style.left = r.getBoundingClientRect().left + "px"; ghost.style.top = ev.clientY - r.offsetHeight / 2 + "px";
        const R = rowsNow(), lr = list.getBoundingClientRect(); let before = R.find((x) => ev.clientY < x.getBoundingClientRect().top + x.offsetHeight / 2); mark.style.top = (before ? before.getBoundingClientRect().top : (R.length ? R[R.length - 1].getBoundingClientRect().bottom : lr.top)) - lr.top + list.scrollTop - 1 + "px"; mark._b = before || null;
        if (ev.clientY < lr.top + 24) list.scrollTop -= 8; if (ev.clientY > lr.bottom - 24) list.scrollTop += 8; };
      const up = () => { gone = true; clearTimeout(hold); r.classList.remove("armed"); removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        if (swipe) { const off = parseFloat(r.style.getPropertyValue("--sx")) || 0; r.classList.remove("swiping"); r.style.removeProperty("--sx"); r.classList.toggle("sw", off < -RW / 3); return; }
        if (!drag) { if (r.classList.contains("sw") || list.querySelector(".cbr.sw")) { list.querySelectorAll(".cbr.sw").forEach((x) => x.classList.remove("sw")); return; } pick(); return; }
        ghost.remove(); r.classList.remove("dragging"); const before = mark._b; mark.remove();
        // rows run front → back; T.boxes runs back → front
        const moving = r.dataset.g ? T.boxes.filter((x) => x.group === r.dataset.g) : [T.boxes.find((x) => x.id === r.dataset.id)];
        let rest = T.boxes.filter((x) => !moving.includes(x)), at;
        if (!before) at = 0; else { const bq = before.dataset.g ? rest.filter((x) => x.group === before.dataset.g) : [rest.find((x) => x.id === before.dataset.id)]; at = Math.max(...bq.map((x) => rest.indexOf(x))) + 1; }
        if (!r.dataset.g) { const m = moving[0], inGroup = before && before.classList.contains("in") ? T.boxes.find((x) => x.id === before.dataset.id).group : null; if (inGroup) m.group = inGroup; else delete m.group; }
        rest.splice(at, 0, ...moving); T.boxes = rest; if (T.groups) for (const g of Object.keys(T.groups)) if (!T.boxes.some((x) => x.group === g)) delete T.groups[g]; changed(); };
      // once a row is picked up, stop the list from scrolling under the finger
      const tm = (ev) => { if (armed && touch) ev.preventDefault(); }; if (touch) { document.addEventListener("touchmove", tm, { passive: false }); const off = () => { document.removeEventListener("touchmove", tm); removeEventListener("pointerup", off); removeEventListener("pointercancel", off); }; addEventListener("pointerup", off); addEventListener("pointercancel", off); }
      addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up); });
  }

  /* ---------- floating selection bar + rotation/lock shown on the boxes ---------- */
  const I = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const BTN = [
    ["undo", "Undo (" + KM + "Z)", I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), () => undo()],
    ["redo", "Redo (⇧" + KM + "Z)", I('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'), () => redo()], ["|"],
    ["al", "Align left", I('<path d="M4 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="7" y="14" width="6" height="4"/>'), () => act.align("l"), 1],
    ["ac", "Align centre", I('<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4"/><rect x="8" y="14" width="8" height="4"/>'), () => act.align("c"), 1],
    ["ar", "Align right", I('<path d="M20 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="11" y="14" width="6" height="4"/>'), () => act.align("r"), 1],
    ["at", "Align top", I('<path d="M3 4h18"/><rect x="6" y="7" width="4" height="10"/><rect x="14" y="7" width="4" height="6"/>'), () => act.align("t"), 1],
    ["am", "Align middle", I('<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12"/><rect x="14" y="8" width="4" height="8"/>'), () => act.align("m"), 1],
    ["ab", "Align bottom", I('<path d="M3 20h18"/><rect x="6" y="7" width="4" height="10"/><rect x="14" y="11" width="4" height="6"/>'), () => act.align("b"), 1],
    ["ky", "Key object: align to the last layer you clicked (it stays still). Or hold Alt/Option while tapping an align button", I('<rect x="4" y="4" width="10" height="10"/><rect x="10" y="10" width="10" height="10" stroke-width="3"/>'), () => { act.keyObj = !act.keyObj; (window.cbToast || ((t) => {}))(act.keyObj ? "Key object on: align to the last layer you clicked" : "Key object off"); }],
    ["ds", "Even out the spaces between layers", I('<path d="M4 4v16M20 4v16"/><rect x="9" y="7" width="6" height="10"/>'), () => act.distribute()], ["|"],
    ["rl", "Rotate left 15°", I('<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>'), () => act.rot(-15), 1],
    ["rr", "Rotate right 15°", I('<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>'), () => act.rot(15), 1],
    ["fh", "Flip horizontally", I('<path d="M12 3v18"/><path d="M9 7L4 12l5 5z"/><path d="M15 7l5 5-5 5z" fill="none"/>'), () => act.flip("x"), 1],
    ["fv", "Flip vertically", I('<path d="M3 12h18"/><path d="M7 9l5-5 5 5z"/><path d="M7 15l5 5 5-5z" fill="none"/>'), () => act.flip("y"), 1],
    ["fw", "Bring forward (" + KM + "])", I('<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>'), () => act.order(1), 1],
    ["bk", "Send backward (" + KM + "[)", I('<rect x="4" y="4" width="12" height="12"/><path d="M20 8v12H8"/>'), () => act.order(-1), 1],
    ["dp", "Duplicate (" + KM + "D)", I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/><path d="M14 11v6M11 14h6"/>'), () => act.dup(), 1],
    ["lk", "Lock / unlock", I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), () => act.lock(), 1],
    ["dl", "Delete (⌫)", I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), () => act.del(), 1], ["|"],
    ["bl", "Blend mode: multiply, screen, overlay…", I('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'), () => window.cbBlend && cbBlend()],
    ["gp", "Group the selected layers (" + KM + "G)", I('<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M7 11v4h6M17 13V9h-6"/>'), () => act.group()],
    ["cu", "Combine: merge the selected shapes", I('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'), () => act.combine("union")],
    ["cs", "Combine: cut the top shapes out of the bottom one", I('<rect x="3" y="5" width="12" height="12"/><circle cx="16" cy="12" r="5" stroke-dasharray="2 2"/>'), () => act.combine("subtract")],
    ["ci", "Combine: keep only where shapes overlap", I('<circle cx="9" cy="12" r="6" stroke-dasharray="2 2"/><circle cx="15" cy="12" r="6" stroke-dasharray="2 2"/><path d="M12 7a6 6 0 0 1 0 10a6 6 0 0 1 0-10z"/>'), () => act.combine("intersect")],
    ["cx", "Combine: remove where shapes overlap", I('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/><path d="M12 7v10" stroke-dasharray="2 2"/>'), () => act.combine("exclude")],
    ["cn", "Split a combined shape back into its parts", I('<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M14 4l6 6M20 4l-6 6"/>'), () => act.uncombine()],
    ["lo", "Auto layout: stack the selected layers with spacing (⇧A)", I('<rect x="4" y="3" width="16" height="5" rx="1"/><rect x="4" y="10" width="16" height="5" rx="1"/><rect x="4" y="17" width="16" height="4" rx="1"/>'), () => act.autoLayout()],
    ["ug", "Ungroup (⇧" + KM + "G)", I('<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>'), () => act.ungroup()],
    ["gr", "Grid: off, columns, square", I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'), () => { gridMode = gridMode === "off" ? "cols" : gridMode === "cols" ? "sq" : "off"; try { localStorage.setItem("cb-grid", gridMode); } catch (e) {} paintGrid(); const k = document.querySelector('.cbsb [data-k="gr"]'); if (k) k.setAttribute("aria-pressed", String(gridMode !== "off")); if (window.cbToast) cbToast(gridMode === "off" ? "Grid off" : gridMode === "cols" ? "Column grid" : "Square grid"); }],
    ["sn", "Snapping on/off: guides and rotation steps", I('<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 7h4M14 7h4"/>'), () => { snapOn = !snapOn; try { localStorage.setItem("cb-snap", snapOn ? "on" : "off"); } catch (e) {} const k = document.querySelector('.cbsb [data-k="sn"]'); if (k) k.setAttribute("aria-pressed", String(snapOn)); if (window.cbToast) cbToast(snapOn ? "Snapping on" : "Snapping off"); }],
    ["sh", "Shift: keep proportions, straight lines, and tap layers to select several", '<b style="font:700 15px Inter,sans-serif">⇧</b>', () => { window.cbShift = !window.cbShift; }],
    ["zo", "Zoom out", I('<circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/>'), () => zoom(1 / 1.25)],
    ["zf", "Fit to screen (tap) — current zoom", '<b class="zv" style="font:600 12px Inter,sans-serif;min-width:34px;text-align:center">100%</b>', () => zoom(0)],
    ["zi", "Zoom in", I('<circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/>'), () => zoom(1.25)],
    ["ly", "Layers panel", I('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'), () => act.layers()],
  ];
  const css = document.createElement("style");
  css.textContent = `.cbsb{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:8;display:flex;gap:2px;align-items:center;background:#14100f;border-radius:12px;padding:4px;box-shadow:0 8px 24px rgba(0,0,0,.35);max-width:calc(100% - 16px);overflow-x:auto;scrollbar-width:none}
.cbsb button{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;border-radius:8px;color:#f4ece2;flex:none}.cbsb button:hover{background:#2b2523}.cbsb button:disabled{opacity:.3;cursor:default}.cbsb button[aria-pressed=true]{background:#ba132f}
.cbsb button:focus-visible{outline:2px solid #f9c4d6}.cbsb svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cbsb i{width:1px;height:22px;background:#f4ece233;margin:0 4px;flex:none}
.stagewrap{position:relative}.bx.lk{border-style:dotted!important;cursor:default}.bx.lk .h{display:none}.bx.lk::after{content:"";width:14px;height:14px;background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23ba132f%27 stroke-width=%272.2%27%3E%3Crect x=%275%27 y=%2711%27 width=%2714%27 height=%2710%27 rx=%272%27/%3E%3Cpath d=%27M8 11V7a4 4 0 0 1 8 0v4%27/%3E%3C/svg%3E") center/contain no-repeat;position:absolute;right:2px;top:2px;font-size:11px}
.rh{position:absolute;left:50%;top:-30px;width:16px;height:16px;margin-left:-8px;border-radius:50%;background:#fff;border:2px solid #ba132f;cursor:grab;touch-action:none}.rh::after{content:"";position:absolute;left:50%;top:14px;width:2px;height:14px;margin-left:-1px;background:#ba132f}
.rz{position:absolute;width:22px;height:22px;cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M5 13a7 7 0 1 0 2-5' fill='none' stroke='%23fff' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M5 13a7 7 0 1 0 2-5' fill='none' stroke='%23000' stroke-width='1.8' stroke-linecap='round'/%3E%3Cpath d='M3 4v6h6z' fill='%23000' stroke='%23fff' stroke-width='1'/%3E%3C/svg%3E") 12 12, grab;touch-action:none;z-index:-1}.rz.tl{left:-24px;top:-24px}.rz.tr{right:-24px;top:-24px}.rz.bl{left:-24px;bottom:-24px}.rz.br{right:-24px;bottom:-24px}.rh{cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M5 13a7 7 0 1 0 2-5' fill='none' stroke='%23fff' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M5 13a7 7 0 1 0 2-5' fill='none' stroke='%23000' stroke-width='1.8' stroke-linecap='round'/%3E%3Cpath d='M3 4v6h6z' fill='%23000' stroke='%23fff' stroke-width='1'/%3E%3C/svg%3E") 12 12, grab!important}
html.cb-alt .bx:not(.lk){cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 26 26'%3E%3Cpath d='M3 2l11 11H8l-3 6z' fill='%23fff' stroke='%23000' stroke-width='1.2'/%3E%3Cpath d='M12 4l11 11h-6l-3 6z' fill='%23000' stroke='%23fff' stroke-width='1'/%3E%3C/svg%3E") 3 2, copy}html.cb-alt .bx [data-h]{cursor:nwse-resize}
html.cb-space .stagewrap,html.cb-space .stagewrap *{cursor:grab!important}html.cb-panning .stagewrap,html.cb-panning .stagewrap *{cursor:grabbing!important}.bx.hov{outline:2px solid #2f7bff;outline-offset:1px}
.bx.msel{outline:2px solid #ff3d8b;outline-offset:2px}
.cbm{position:relative;display:inline-flex}.cbmb{position:relative}.cbmb em{position:absolute;right:2px;bottom:1px;font-size:8px;font-style:normal;opacity:.6}
.cbpop{position:fixed;overflow-y:auto;background:#14100f;border:1px solid #f4ece233;border-radius:12px;padding:6px;display:grid;gap:2px;min-width:230px;box-shadow:0 12px 30px #0008;z-index:20}.cbpop[hidden]{display:none}.cbpop>b{font:700 11px Inter,sans-serif;color:#f4ece2aa;padding:4px 8px;text-transform:uppercase;letter-spacing:.06em}
.cbsb .cbpop button.cbmi{width:auto!important;height:36px;display:flex!important;gap:10px;justify-content:flex-start;padding:0 10px;border-radius:8px}.cbmi span{font:500 13px Inter,sans-serif;color:#f4ece2;white-space:nowrap}.cbsb .cbmi:disabled{opacity:.35}
.cbsbpop{z-index:2147483000}.cbsbpop button{all:unset;cursor:pointer;color:#f4ece2;flex:none;box-sizing:border-box}.cbsbpop button.cbmi{width:auto;height:36px;display:flex;gap:10px;align-items:center;justify-content:flex-start;padding:0 10px;border-radius:8px}.cbsbpop button:disabled{opacity:.35;cursor:default}.cbsbpop button:focus-visible{outline:2px solid #f9c4d6}.cbsbpop svg{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cbsbpop button:hover{background:#2b2523}.cbsbpop button[aria-pressed=true]{background:#ba132f}.cbsbpop i{display:block;height:1px;background:#f4ece233;margin:4px 0}
.cblay{position:fixed;z-index:240;width:250px;max-height:calc(100vh - 140px);display:flex;flex-direction:column;background:#fff;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);overflow:hidden;font:13px Inter,system-ui,sans-serif;color:#14100f}
.cblh{display:flex;align-items:center;gap:4px;padding:6px 6px 6px 8px;border-bottom:1px solid #eee5dc;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}.cblh .grip{color:#b5aaa1;letter-spacing:-3px;margin-right:4px}.cblh b{margin-right:4px}.cblh button svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.7}.cblh button[aria-pressed=true]{background:#f9c4d6}
.cblay.dk-float{box-shadow:0 10px 30px rgba(0,0,0,.35)}.cblay.moving{opacity:.92;cursor:grabbing;transition:none}.cblay[data-hint=left]{outline:3px solid #ba132f;outline-offset:-3px}.cblay[data-hint=right]{outline:3px solid #ba132f;outline-offset:-3px}
.cblay.dk-left,.cblay.dk-right{top:56px;bottom:0;max-height:none;border-radius:0;box-shadow:0 0 30px rgba(0,0,0,.3)}.cblay.dk-left{left:64px}.cblay.dk-right{right:320px}@media(max-width:1000px){.cblay.dk-right{right:0}}html:not(.tws) .cblay.dk-left,html:not(.tws) .cblay.dk-right{top:0}.cblh .note{flex:1;font-size:11px;color:#8a7f77;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cblh button{all:unset;cursor:pointer;width:24px;height:24px;display:grid;place-items:center;border-radius:6px}.cblh button:hover{background:#f4ece2}
.cbll{position:relative;overflow-y:auto;padding:4px;touch-action:pan-y;-webkit-overflow-scrolling:touch}.cbr.armed{transform:scale(1.03);box-shadow:4px 4px 0 #ba132f;z-index:3;transition:transform .12s,box-shadow .12s}.cbr.armed .cbrc{background:#f9c4d6!important;color:#14100f!important}.cbr{display:flex;align-items:center;gap:7px;padding:0 6px;min-height:38px;border-radius:8px;cursor:grab;user-select:none;-webkit-user-select:none}.cbr:hover{background:#f7f1ea}.cbr.on{background:#f9c4d6}.cbr.in{padding-left:24px}.cbr.dragging{opacity:.35}
.cbr>svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cbr span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cbr button{all:unset;cursor:pointer;width:28px;height:28px;display:grid;place-items:center;border-radius:6px;color:#b5aaa1;flex:none}.cbr button:hover{background:#0000000d}.cbr button.on{color:#ba132f}.cbr button svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cbr .ce.na{width:28px;text-align:center;color:#d6ccc3;flex:none}
.cbr:not(.g){position:relative;overflow:hidden;padding:0}.cbrc{display:flex;align-items:center;gap:7px;padding:0 6px;min-height:38px;width:100%;background:inherit;border-radius:8px;position:relative;z-index:1;transform:translateX(var(--sx,0));transition:transform .18s ease}.cbr.in .cbrc{padding-left:24px}.cbr.swiping .cbrc{transition:none}.cbr.sw .cbrc{transform:translateX(-210px)}
.cbr:not(.g){background:#fff}.cbr.on:not(.g){background:#f9c4d6}.cbr:hover .cbrc{background:#f7f1ea}.cbr.on .cbrc{background:#f9c4d6}
.cbra{position:absolute;top:0;right:0;bottom:0;width:210px;display:flex}.cbra button{all:unset;flex:1;width:auto!important;height:auto!important;border-radius:0!important;display:grid;place-items:center;font:600 12px Inter,system-ui,sans-serif;color:#fff;background:#3a322f;cursor:pointer}.cbra button+button{border-left:1px solid #0003}.cbra button:hover{background:#4a403c}.cbra .dl{background:#d9381e}.cbra .dl:hover{background:#c02f17}
.cbrc>svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.cbrc span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cbrc .lki{font-style:normal;font-size:11px;opacity:.7}
.cbr .more{color:#8a7f77;font-size:18px;line-height:1}
.cbr.g{font-weight:600}.cbr .tw{width:18px;color:#14100f}.cbr .ug{width:auto;padding:0 6px;font-size:11px;color:#6b5f57}.cbr:focus-visible,.cbr button:focus-visible{outline:2px solid #ba132f}
.cbr.ghost{position:fixed;z-index:9999;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.3);pointer-events:none;opacity:.95}.cbmark{position:absolute;left:6px;right:6px;height:2px;background:#ba132f;pointer-events:none}
html.tws .ed .side h2:has(+ .row [data-add]),html.tws .ed .side .layers,html.tws .ed .side h2:nth-of-type(2){display:none}
@media(max-width:700px){.cblay.dk-float{width:calc(100% - 24px)}}
html:not(.tws) .cbsb{position:sticky;bottom:8px;left:auto;transform:none;margin:10px auto 0;width:max-content}`;
  document.head.append(css);
  function bar() { const sw = $q(".stagewrap"); if (!sw) return; let b = sw.querySelector(".cbsb");
    if (!b) { b = document.createElement("div"); b.className = "cbsb"; b.setAttribute("role", "toolbar"); b.setAttribute("aria-label", "Arrange");
      // a short bar: the most used tools stay on it; the rest live in menus that open above it (each with its name written out)
      const MENUS = [["mAlign", "Align & distribute", I('<path d="M4 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="7" y="14" width="6" height="4"/>'), ["al", "ac", "ar", "at", "am", "ab", "ds", "ky"]],
        ["mArr", "Rotate, flip & order", I('<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>'), ["rl", "rr", "fh", "fv", "fw", "bk"]],
        ["mGrp", "Group & auto layout", I('<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M11 7h4v4"/>'), ["gp", "ug", "lo"]],
        ["mComb", "Combine shapes", I('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/><path d="M12 7v10"/>'), ["cu", "cs", "ci", "cx", "cn"]],
        ["mView", "Grid, snapping & Shift", I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'), ["gr", "sn", "sh"]]];
      const inMenu = new Set(MENUS.flatMap((m) => m[3])), TOP = ["undo", "redo", "|", "mAlign", "mArr", "mGrp", "mComb", "|", "dp", "lk", "dl", "bl", "|", "mView", "|", "zo", "zf", "zi", "ly"];
      const btn = (x) => `<button type="button" data-k="${x[0]}" title="${x[1]}" aria-label="${x[1]}">${x[2]}</button>`;
      b.innerHTML = TOP.map((k) => { if (k === "|") return "<i></i>"; const m = MENUS.find((q) => q[0] === k); if (m) return `<span class="cbm"><button type="button" class="cbmb" data-m="${m[0]}" title="${m[1]}" aria-label="${m[1]}" aria-expanded="false">${m[2]}<em>▴</em></button><div class="cbpop" hidden role="menu" aria-label="${m[1]}"><b>${m[1]}</b>${m[3].map((id) => { const x = BTN.find((y) => y[0] === id); return x ? `<button type="button" data-k="${x[0]}" title="${x[1]}" aria-label="${x[1]}" class="cbmi">${x[2]}<span>${x[1].replace(/ \(.*\)$/, "").replace(/^Combine: /, "")}</span></button>` : ""; }).join("")}</div></span>`;
        const x = BTN.find((y) => y[0] === k); return x ? btn(x) : ""; }).join("") + BTN.filter((x) => x[0] !== "|" && !inMenu.has(x[0]) && !TOP.includes(x[0])).map(btn).join(""); sw.append(b);
      const placePop = (mb, p) => { const r = mb.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), up = r.top - h - 10 >= 8; const y = up ? r.top - h - 10 : Math.min(innerHeight - h - 8, r.bottom + 10); p.style.left = x + "px"; p.style.top = y + "px"; p.style.maxHeight = (innerHeight - 16) + "px";
        // a transformed toolbar makes "fixed" measure from the toolbar, not the window: shift by however far off it landed
        const q = p.getBoundingClientRect(); if (Math.abs(q.left - x) > 1 || Math.abs(q.top - y) > 1) { p.style.left = (2 * x - q.left) + "px"; p.style.top = (2 * y - q.top) + "px"; } };
      const pops = [...b.querySelectorAll(".cbpop")]; pops.forEach((p) => { p._mb = p.previousElementSibling; });
      // open menus live on <body>: the toolbar scrolls sideways and would cut them off
      const closeAll = () => pops.forEach((p) => { p.hidden = true; p._mb.setAttribute("aria-expanded", "false"); if (p.parentNode !== p._mb.parentNode) p._mb.after(p); });
      b.querySelectorAll(".cbmb").forEach((mb) => mb.onclick = (e) => { e.stopPropagation(); const p = pops.find((x) => x._mb === mb), open = p.hidden; closeAll(); p.hidden = !open; mb.setAttribute("aria-expanded", String(open)); if (open) { p.classList.add("cbsbpop"); document.body.append(p); placePop(mb, p); } });
      addEventListener("resize", closeAll); b.addEventListener("scroll", closeAll);
      document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".cbm,.cbpop")) closeAll(); });
      b.querySelectorAll("button[data-k]").forEach((el) => { const x = BTN.find((y) => y[0] === el.dataset.k); el.onclick = () => { x[3](); if (el.classList.contains("cbmi") && !["sh", "sn", "gr", "ky"].includes(x[0])) closeAll(); }; }); }
    const s = box(); b.querySelectorAll("button[data-k]").forEach((el) => { const x = BTN.find((y) => y[0] === el.dataset.k); if (x && x[4]) el.disabled = !s || (!!s.lock && !["lk", "dp", "fw", "bk"].includes(x[0])); });
    { const I2 = ids(); b.querySelector('[data-k="gp"]').disabled = I2.length < 2 || (MS.size < 2); b.querySelector('[data-k="ug"]').disabled = !(s && s.group); b.querySelector('[data-k="sh"]').setAttribute("aria-pressed", String(!!window.cbShift)); b.querySelector('[data-k="sn"]').setAttribute("aria-pressed", String(snapOn)); b.querySelector('[data-k="gr"]').setAttribute("aria-pressed", String(gridMode !== "off")); const lp = $q(".cblay"); b.querySelector('[data-k="ly"]').setAttribute("aria-pressed", String(!!lp && !lp.hidden)); }
    if (T) { const I3 = new Set(ids()); document.querySelectorAll(".bx").forEach((el) => el.classList.toggle("msel", I3.size > 1 && I3.has(el.dataset.b))); }
    { const sig = T ? JSON.stringify([T.boxes.map((q) => [q.id, q.label, q.group, q.lock, q.fixed, q.type]), T.groups, sel, [...MS], [...fold]]) : ""; if (sig !== bar.sig || !$q(".cblay")) { bar.sig = sig; layersPanel(); } }
    b.querySelector('[data-k="undo"]').disabled = !H.length && snap() === last; b.querySelector('[data-k="redo"]').disabled = !R.length; const lk = b.querySelector('[data-k="lk"]'); lk.setAttribute("aria-pressed", String(!!(s && s.lock)));
    // boxes: show rotation and lock
    if (T) T.boxes.forEach((q) => { const el = $q(`.bx[data-b="${q.id}"]`); if (!el) return; el.classList.toggle("lk", !!q.lock); el.style.transform = q.rot ? `rotate(${q.rot}deg)` : "";
      const want = q.id === sel && !q.lock && MS.size < 2; el.querySelectorAll("[data-h]").forEach((h) => { const a0 = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }[h.dataset.h], a = (((a0 + (q.rot || 0)) % 180) + 180) % 180, c = ["ns", "nesw", "ew", "nwse"][Math.round(a / 45) % 4] + "-resize"; if (h.style.cursor !== c) h.style.cursor = c; });
      let rh = el.querySelector(".rh"); if (want && !rh) { rh = document.createElement("span"); rh.className = "rh"; rh.title = "Drag to rotate (⇧ for 15° steps)"; el.append(rh); ["tl", "tr", "bl", "br"].forEach((c) => { const z = document.createElement("span"); z.className = "rz " + c; z.setAttribute("aria-hidden", "true"); el.append(z); }); } else if (!want && rh) { rh.remove(); el.querySelectorAll(".rz").forEach((z) => z.remove()); } }); }
  setInterval(() => { if (document.hidden) return; try { bar(); } catch (e) { console.warn("toolbar", e); } }, 250);
  { let space = false; const H2 = document.documentElement, typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    addEventListener("keydown", (e) => { if (e.code !== "Space" || typing(e.target) || !$q(".stagewrap")) return; e.preventDefault(); if (!space) { space = true; H2.classList.add("cb-space"); } });
    addEventListener("keyup", (e) => { if (e.code === "Space") { space = false; H2.classList.remove("cb-space"); } }); addEventListener("blur", () => { space = false; H2.classList.remove("cb-space", "cb-panning"); });
    document.addEventListener("pointerdown", (e) => { const sw = space && e.target.closest && e.target.closest(".stagewrap"); if (!sw || e.target.closest(".cbsb,.cblay,.cbp")) return; e.preventDefault(); e.stopImmediatePropagation();
      const x0 = e.clientX, y0 = e.clientY, l0 = sw.scrollLeft, t0 = sw.scrollTop; H2.classList.add("cb-panning");
      const mv = (ev) => { sw.scrollLeft = l0 - (ev.clientX - x0); sw.scrollTop = t0 - (ev.clientY - y0); }, up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); H2.classList.remove("cb-panning"); };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); }, true); }
  // hovering a row in Layers outlines that layer on the artboard
  document.addEventListener("pointerover", (e) => { const r = e.target.closest && e.target.closest(".cbr[data-id],.cbr[data-g]"); document.querySelectorAll(".bx.hov").forEach((x) => x.classList.remove("hov")); if (!r || !T) return;
    const I = r.dataset.id ? [r.dataset.id] : T.boxes.filter((q) => q.group === r.dataset.g).map((q) => q.id); I.forEach((id) => { const el = $q(`.bx[data-b="${id}"]`); if (el) el.classList.add("hov"); }); });
  // cursor cues: show what a drag will do before it happens
  const altCue = (e) => document.documentElement.classList.toggle("cb-alt", !!e.altKey);
  addEventListener("keydown", altCue); addEventListener("keyup", altCue); addEventListener("pointermove", altCue, { passive: true }); addEventListener("blur", () => document.documentElement.classList.remove("cb-alt"));
})();

/* keyboard shortcuts sheet */
{ const st = document.createElement("style"); st.textContent = "#cbkeys{position:fixed;z-index:400;right:16px;bottom:16px;width:min(420px,calc(100vw - 32px));max-height:80vh;overflow:auto;background:#fbf8f5;color:#14100f;border:2px solid #14100f;border-radius:6px;box-shadow:6px 6px 0 #ba132f;font:14px Inter,system-ui,sans-serif;padding:10px 14px}#cbkeys .kh{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}#cbkeys .kh button{all:unset;cursor:pointer;font-size:20px;padding:0 6px}#cbkeys table{width:100%;border-collapse:collapse}#cbkeys td{padding:5px 0;border-top:1px solid #e6ddd4}#cbkeys td:last-child{text-align:right}#cbkeys kbd{font:600 12.5px 'Space Mono',ui-monospace,monospace;background:#fff;border:1px solid #14100f;border-radius:4px;padding:2px 6px;white-space:nowrap}"; document.head.append(st); }
