/* Procreate-style workspace for the template editor (desk/templates.html calls cbLayout() after each
   workspace build). Top left: back, name, Actions. Top right: the tool group with pop-out menus.
   Left edge: size + opacity sliders with undo/redo. Bottom: the arrange pill, only what applies.
   Every panel (Settings, Library, Layers, Properties) can float anywhere or dock left/right, stacked;
   open/closed and placement are remembered on this device. */
(function () {
  const $q = (s, r = document) => r.querySelector(s), H = document.documentElement;
  const I = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const IC = { add: I('<path d="M12 5v14M5 12h14"/>'), shapes: I('<rect x="3" y="11" width="9" height="9" rx="1"/><circle cx="16.5" cy="7.5" r="4.5"/>'), brush: I('<path d="M20 4c-2 1-7 6-8.6 8.2l1.4 1.4C15 12 20 7 21 5z"/><path d="M11 13c-2.2 0-3.4 1.6-3.4 3.3S6.5 19 5 19c2.2 1.6 7.3 1.1 7.3-3.9z"/>'),
    lib: I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 17.5h7M17.5 14v7"/>'), layers: I('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
    props: I('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'), actions: I('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'),
    undo: I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: I('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>') };
  const PREF = (() => { try { return JSON.parse(localStorage.getItem("cb-panels") || "{}"); } catch (e) { return {}; } })();
  const DEF = { colors: { open: false, dock: "float", x: null, y: 70 }, layers: { open: true, dock: "right" }, props: { open: true, dock: "right" }, settings: { open: false, dock: "left" }, lib: { open: false, dock: "left" } };
  const pref = (id) => ({ ...DEF[id], ...(PREF[id] || {}) });
  const keep = (id, o) => { PREF[id] = { ...pref(id), ...o }; try { localStorage.setItem("cb-panels", JSON.stringify(PREF)); } catch (e) {} };
  const TITLE = { colors: "Colours", settings: "Settings", lib: "Library", layers: "Layers", props: "Properties" };

  function docks() { let L = $q("#cbdL"), R = $q("#cbdR"); if (!L) { L = document.createElement("div"); L.id = "cbdL"; L.className = "cbdock"; document.body.append(L); } if (!R) { R = document.createElement("div"); R.id = "cbdR"; R.className = "cbdock"; document.body.append(R); } return [L, R]; }
  const SH = {}; function shell(id) { let p = SH[id] || $q(`.cbp[data-pid="${id}"]`); if (p) return (SH[id] = p);
    p = document.createElement("section"); p.className = "cbp"; p.dataset.pid = id; p.setAttribute("aria-label", TITLE[id]);
    p.innerHTML = `<header class="cbph" title="Drag to move"><span class="grip" aria-hidden="true">⋮⋮</span><b>${TITLE[id]}</b><span class="sp"></span>`
      + `<button type="button" data-d="left" title="Dock left" aria-label="Dock left">${I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>')}</button>`
      + `<button type="button" data-d="float" title="Float" aria-label="Float">${I('<rect x="6" y="6" width="12" height="12" rx="2"/>')}</button>`
      + `<button type="button" data-d="right" title="Dock right" aria-label="Dock right">${I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>')}</button>`
      + `<button type="button" data-x title="Close" aria-label="Close">✕</button></header><div class="cbpb"></div>`;
    p.querySelectorAll("[data-d]").forEach((b) => b.onclick = () => { keep(id, { dock: b.dataset.d }); place(id); });
    p.querySelector("[data-x]").onclick = () => toggle(id, false);
    const hd = p.querySelector(".cbph");
    hd.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; e.preventDefault(); const r = p.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; let moved = false;
      const mv = (ev) => { if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
        if (!moved) { moved = true; document.body.append(p); p.classList.add("fl", "moving"); p.style.width = Math.min(340, r.width) + "px"; }
        p.style.left = Math.max(0, Math.min(innerWidth - p.offsetWidth, ev.clientX - ox)) + "px"; p.style.top = Math.max(50, Math.min(innerHeight - 60, ev.clientY - oy)) + "px";
        const ed = ev.clientX < 80 ? "left" : ev.clientX > innerWidth - 80 ? "right" : ""; p.dataset.hint = ed; };
      const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); p.classList.remove("moving"); if (!moved) return; const ed = p.dataset.hint; delete p.dataset.hint;
        keep(id, ed ? { dock: ed } : { dock: "float", x: parseFloat(p.style.left), y: parseFloat(p.style.top) }); place(id); };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); });
    return (SH[id] = p); }
  function place(id) { const p = shell(id), P = pref(id), [L, R] = docks(); p.hidden = !P.open; p.classList.toggle("fl", P.dock === "float"); p.style.left = p.style.top = p.style.width = "";
    p.querySelectorAll("[data-d]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.d === P.dock)));
    if (PHONE()) { p.classList.remove("fl"); R.append(p); } else if (P.dock === "left") L.append(p); else if (P.dock === "right") R.append(p);
    else { document.body.append(p); p.style.left = Math.max(4, Math.min(innerWidth - 330, P.x ?? 120)) + "px"; p.style.top = Math.max(60, Math.min(innerHeight - 120, P.y ?? 90)) + "px"; }
    // never let a panel run past the bottom of the window: it scrolls inside instead
    p.style.maxHeight = P.dock === "float" && !PHONE() ? Math.max(120, innerHeight - parseFloat(p.style.top || 60) - 10) + "px" : "";
    sync(); }
  const PHONE = () => matchMedia("(max-width:600px), (max-height:500px) and (pointer:coarse)").matches;
  window.cbPanel = (id, on) => toggle(id, on);
  function toggle(id, on) { const P = pref(id); on = on ?? !P.open;
    if (on && PHONE()) for (const k of Object.keys(TITLE)) if (k !== id && pref(k).open) { keep(k, { open: false }); place(k); } // phone: one sheet at a time
    keep(id, { open: on }); place(id); }
  const setC = (c, on) => { if (H.classList.contains(c) !== !!on) H.classList.toggle(c, !!on); };
  function sync() { const [L, R] = docks(); const vis = (d) => [...d.children].some((c) => !c.hidden); setC("pc-l", vis(L)); setC("pc-r", vis(R));
    document.querySelectorAll("[data-pt]").forEach((b) => b.setAttribute("aria-pressed", String(!!pref(b.dataset.pt).open))); }
  function adopt(id, el) { if (!el) return; const p = shell(id), b = p.querySelector(".cbpb"); if (el.parentElement !== b) { b.innerHTML = ""; b.append(el); } el.hidden = false; place(id); }

  function pop(btn, items) { document.querySelectorAll(".pcpop").forEach((m) => m.remove()); if (btn.getAttribute("aria-expanded") === "true") { btn.setAttribute("aria-expanded", "false"); return; }
    const m = document.createElement("div"); m.className = "pcpop"; m.setAttribute("role", "menu"); const r = btn.getBoundingClientRect(); document.body.append(m);
    items.forEach((it) => { if (it === "|") { m.append(Object.assign(document.createElement("hr"))); return; } if (it.el) { it.el.classList.add("pci"); m.append(it.el); return; } const b = document.createElement("button"); b.type = "button"; b.className = "pci"; b.setAttribute("role", "menuitem"); b.innerHTML = (it.icon || "") + `<span>${it.label}</span>`; if (it.danger) b.classList.add("dan"); b.onclick = () => { m.remove(); btn.setAttribute("aria-expanded", "false"); it.run(); }; m.append(b); });
    const w = m.offsetWidth; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; m.style.top = (r.top > innerHeight * .55 ? Math.max(8, r.top - m.offsetHeight - 8) : r.bottom + 8) + "px"; btn.setAttribute("aria-expanded", "true");
    m.addEventListener("click", (e) => { if (e.target.closest(".pci") && !e.target.closest("input,select")) { m.remove(); btn.setAttribute("aria-expanded", "false"); } });
    setTimeout(() => addEventListener("pointerdown", function off(ev) { if (!m.contains(ev.target) && ev.target !== btn && !btn.contains(ev.target)) { m.remove(); btn.setAttribute("aria-expanded", "false"); removeEventListener("pointerdown", off); } }), 0); }

  /* ---------- left sidebar: size + opacity, undo / redo ---------- */
  function slider(cls, label, get, set) { const s = document.createElement("div"); s.className = "pcsl " + cls; s.setAttribute("role", "slider"); s.setAttribute("aria-label", label); s.tabIndex = 0; s.innerHTML = '<i></i><b></b>';
    const paint = () => { const v = get(); if (v == null) { s.hidden = true; return; } s.hidden = false; s.querySelector("i").style.height = v * 100 + "%"; s.querySelector("b").style.bottom = `calc(${v * 100}% - 9px)`; s.setAttribute("aria-valuenow", Math.round(v * 100)); };
    const at = (e) => { const r = s.getBoundingClientRect(); return Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); };
    s.addEventListener("pointerdown", (e) => { e.preventDefault(); s.setPointerCapture(e.pointerId); set(at(e)); paint(); const mv = (ev) => { set(at(ev)); paint(); }; s.onpointermove = mv; s.onpointerup = () => { s.onpointermove = s.onpointerup = null; if (typeof paintProps === "function") paintProps(); }; });
    s.addEventListener("keydown", (e) => { const v = get(); if (v == null) return; if (e.key === "ArrowUp") { set(Math.min(1, v + .05)); paint(); } if (e.key === "ArrowDown") { set(Math.max(0, v - .05)); paint(); } });
    s.paint = paint; return s; }
  function side() { let sd = $q(".pcside"); if (sd) return sd; sd = document.createElement("div"); sd.className = "pcside"; document.body.append(sd);
    const brushOn = () => !!$q("#brush"), b = () => T && T.boxes.find((q) => q.id === sel);
    const size = slider("sz", "Brush size", () => brushOn() ? Math.sqrt(Math.max(0, (brushSize - 2) / 198)) : null, (v) => { brushSize = Math.round(2 + v * v * 198); const r = $q(".penbar input[type=range]"); if (r) r.value = brushSize; });
    const op = slider("op", "Opacity", () => brushOn() ? (BOPT.op - 5) / 95 : b() ? (b().opacity ?? 1) : null, (v) => { if (brushOn()) { BOPT.op = Math.round(5 + v * 95); try { localStorage.setItem("cb-brush-opt", JSON.stringify(BOPT)); } catch (e) {} } else if (b()) { const q = b(); q.opacity = Math.max(.05, Math.round(v * 100) / 100); if (q.opacity >= 1) delete q.opacity; dirty = true; render(); } });
    const u = document.createElement("button"); u.type = "button"; u.className = "pcb"; u.title = "Undo (⌘Z)"; u.setAttribute("aria-label", "Undo"); u.innerHTML = IC.undo; u.onclick = () => window.cbEd && cbEd.undo();
    const r = document.createElement("button"); r.type = "button"; r.className = "pcb"; r.title = "Redo (⇧⌘Z)"; r.setAttribute("aria-label", "Redo"); r.innerHTML = IC.redo; r.onclick = () => window.cbEd && cbEd.redo();
    sd.append(size, document.createElement("hr"), op, document.createElement("hr"), u, r); setInterval(() => { if (!document.hidden && H.classList.contains("pc")) { size.paint(); op.paint(); } }, 300); return sd; }

  /* ---------- Colours: brand palette first, then a picker, hex and recent colours ---------- */
  let CUR = "#14100f"; const hist = () => { try { return JSON.parse(localStorage.getItem("cb-col-hist") || "[]"); } catch (e) { return []; } };
  const hx = (h) => { h = String(h || "").trim(); if (/^#?[0-9a-f]{3}$/i.test(h)) h = h.replace(/^#?(.)(.)(.)$/, "#$1$1$2$2$3$3"); if (/^#?[0-9a-f]{6}$/i.test(h)) return (h[0] === "#" ? h : "#" + h).toLowerCase(); return null; };
  const toHsv = (h) => { const n = parseInt(h.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let H = 0; if (d) H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [((H * 60) + 360) % 360, mx ? d / mx : 0, mx]; };
  const fromHsv = (H, S, V) => { const f = (n) => { const k = (n + H / 60) % 6; return V - V * S * Math.max(0, Math.min(k, 4 - k, 1)); }; return "#" + [f(5), f(3), f(1)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join(""); };
  function applyColour(c, final) { CUR = c; if (typeof brushColor !== "undefined") brushColor = c; const bc = $q(".penbar input[type=color]"); if (bc) bc.value = c;
    const I2 = window.cbMS && cbMS.size > 1 ? [...cbMS] : (typeof sel !== "undefined" && sel ? [sel] : []), L = T ? T.boxes.filter((q) => I2.includes(q.id) && !q.lock) : [];
    for (const q of L) { if (q.type === "text") { q.color = c; delete q.colorGrad; } else if (q.type === "shape") { if (q.shape === "line" || (q.shape === "path" && !q.closed)) q.stroke = c; else { q.fill = c; delete q.fillGrad; } } else if (q.type === "device") q.frame = c; }
    if (L.length) { dirty = true; const st = $q("#st"); if (st) st.textContent = "Unsaved changes"; render(); if (final && typeof paintProps === "function") paintProps(); }
    if (final) { const h = [c, ...hist().filter((x) => x !== c)].slice(0, 14); try { localStorage.setItem("cb-col-hist", JSON.stringify(h)); } catch (e) {} }
    paintColours(); }
  function colourEl() { let el = $q(".cbcol"); if (el) return el; el = document.createElement("div"); el.className = "cbcol";
    el.innerHTML = '<div class="cbbrand"></div><div class="sv" role="slider" aria-label="Saturation and brightness" tabindex="0"><i></i></div><div class="hue" role="slider" aria-label="Hue" tabindex="0"><i></i></div><div class="hxr"><span class="cur"></span><input type="text" maxlength="7" aria-label="Hex colour" spellcheck="false"></div><b class="lbl">Recent</b><div class="cbhist"></div>';
    let hsv = toHsv(CUR); const sv = el.querySelector(".sv"), hue = el.querySelector(".hue");
    const drag = (node, fn) => node.addEventListener("pointerdown", (e) => { e.preventDefault(); node.setPointerCapture(e.pointerId); const go = (ev) => { const r = node.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))); }; go(e); node.onpointermove = go; node.onpointerup = () => { node.onpointermove = node.onpointerup = null; applyColour(CUR, 1); }; });
    drag(sv, (x, y) => { hsv = [hsv[0], x, 1 - y]; applyColour(fromHsv(...hsv)); }); drag(hue, (x) => { hsv = [x * 360, hsv[1] || .8, hsv[2] || .8]; applyColour(fromHsv(...hsv)); });
    const inp = el.querySelector("input"); inp.onchange = () => { const c = hx(inp.value); if (c) { hsv = toHsv(c); applyColour(c, 1); } else inp.value = CUR; };
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (b) { hsv = toHsv(b.dataset.c); applyColour(b.dataset.c, 1); } });
    el.sync = () => { hsv = toHsv(CUR); }; return el; }
  function paintColours() { const el = $q(".cbcol"); if (!el) return; const [H, S, V] = toHsv(CUR), sv = el.querySelector(".sv"), hue = el.querySelector(".hue");
    sv.style.background = `linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${H},100%,50%))`; sv.querySelector("i").style.cssText = `left:${S * 100}%;top:${(1 - V) * 100}%;background:${CUR}`; hue.querySelector("i").style.left = H / 360 * 100 + "%";
    el.querySelector(".cur").style.background = CUR; const inp = el.querySelector("input"); if (document.activeElement !== inp) inp.value = CUR;
    const B = (typeof brand === "function" ? brand().colors || [] : []).filter((c) => hx(c.hex)), name = (typeof brand === "function" && ((typeof clients !== "undefined" && clients[cid] && clients[cid].client) || "Brand")) || "Brand";
    el.querySelector(".cbbrand").innerHTML = `<b class="lbl">${esc(name)} palette</b>` + (B.length ? `<div class="sws">${B.map((c) => `<button type="button" data-c="${hx(c.hex)}" style="background:${hx(c.hex)}" title="${esc((c.name || "") + " " + hx(c.hex))}" aria-label="${esc(c.name || hx(c.hex))}"${hx(c.hex) === CUR ? ' aria-pressed="true"' : ""}></button>`).join("")}</div><div class="names">${B.map((c) => `<span>${esc(c.name || "")}</span>`).join("")}</div>` : '<p class="note">No brand colours yet: add them on the brand page.</p>')
      + `<div class="sws sm">${["#ffffff", "#f4ece2", "#8a7f77", "#14100f", "#000000"].map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div>`;
    el.querySelector(".cbhist").innerHTML = hist().map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("") || '<span class="note">Colours you use show here.</span>';
    const cb = $q('.pct[data-pt="colors"]'); if (cb) cb.style.setProperty("--cc", CUR); }
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // the circle follows the selected layer's colour
  setInterval(() => { if (document.hidden || !H.classList.contains("pc") || typeof T === "undefined" || !T) return; const q = T.boxes.find((x) => x.id === sel); const c = q && hx(q.type === "text" ? q.color : q.type === "shape" ? (q.shape === "line" || (q.shape === "path" && !q.closed) ? q.stroke : q.fill) : q.type === "device" ? q.frame : null);
    if (c && c !== CUR && !document.querySelector(".cbcol .sv[style*=cursor]")) { CUR = c; const el = $q(".cbcol"); if (el && el.sync) el.sync(); paintColours(); } }, 400);
  /* ---------- build the layout after each workspace build ---------- */
  document.addEventListener("selectstart", (e) => { if (!document.documentElement.classList.contains("tws")) return; if (e.target.closest && e.target.closest("input,textarea,[contenteditable]")) return; e.preventDefault(); });
  window.cbLayout = function (ed, top, rail) {
    setC("pc", 1); side();
    // top left: back + name + Actions; right: view switch, status, Save, then the tool group
    const back = top.querySelector("[data-ws=back]"), nm = top.querySelector(".nm"), setB = top.querySelector("[data-ws=set]"), propB = top.querySelector("[data-ws=props]");
    const save = top.querySelector("#t-save"), del = top.querySelector("#t-del"), make = [...top.querySelectorAll("a")].find((a) => /make\.html/.test(a.href)), dup = [...top.querySelectorAll("button")].find((b) => /Duplicate/.test(b.textContent));
    [setB, propB].forEach((b) => b && b.remove());
    const actB = document.createElement("button"); actB.type = "button"; actB.className = "wb pci-t"; actB.title = "Actions"; actB.setAttribute("aria-label", "Actions"); actB.setAttribute("aria-haspopup", "menu"); actB.innerHTML = IC.actions;
    nm.after(actB); [del, make, dup].forEach((x) => x && x.remove());
    actB.onclick = () => pop(actB, [{ label: "Template settings", icon: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'), run: () => toggle("settings", true) },
      { label: "Duplicate template", icon: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>'), run: () => dup && dup.click() },
      { label: "Make a post with it", icon: I('<path d="M5 12h14M13 6l6 6-6 6"/>'), run: () => window.cbQuickPost ? cbQuickPost() : make && window.open(make.href, "_blank", "noopener") },
      { label: "Export SVG, PDF, PNG or JPEG", icon: I('<path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 19h14"/>'), run: () => window.cbExport && cbExport() },
      ...(typeof T !== "undefined" && T && T.src && T.src.kind === "ai" ? [{ label: "About this Illustrator file", icon: I('<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h6M9 16h6"/>'), run: () => cbAiAbout() }] : []), "|",
      { label: "Reset panel layout", icon: I('<path d="M4 4v6h6"/><path d="M20 12a8 8 0 1 1-2.3-5.7L20 9"/>'), run: () => { for (const k of Object.keys(PREF)) delete PREF[k]; try { localStorage.removeItem("cb-panels"); } catch (e) {} Object.keys(TITLE).forEach(place); } },
      { label: "Delete template", danger: 1, icon: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), run: () => del && del.click() }]);
    const tools = document.createElement("div"); tools.className = "pctools"; tools.setAttribute("role", "toolbar"); tools.setAttribute("aria-label", "Tools");
    const tb = (k, label, run, pt) => { const b = document.createElement("button"); b.type = "button"; b.className = "pct"; b.title = label; b.setAttribute("aria-label", label); b.innerHTML = IC[k]; if (pt) b.dataset.pt = pt; b.onclick = (e) => run(b, e); tools.append(b); (window.cbTools = window.cbTools || {})[pt || k] = run; return b; };
    const adds = [...rail.querySelectorAll("[data-add]")].map((b) => ({ el: lab(b) }));
    window.cbAddBtns = Object.fromEntries([...rail.querySelectorAll("[data-add]")].map((b) => [b.dataset.add, b]));
    const shapes = [...rail.querySelectorAll("[data-shape]"), rail.querySelector("#penBtn")].filter(Boolean).map((b) => ({ el: lab(b) }));
    const devB = [...rail.querySelectorAll("button")].find((b) => /device/i.test(b.getAttribute("aria-label") || ""));
    tb("add", "Add text, image, photo spot or logo", (b) => pop(b, [{ label: "Image from Photos or Files", icon: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>'), run: () => window.cbAddImage && cbAddImage() }, ...adds, "|", ...Object.entries(window.IGSTK || {}).map(([k, [n]]) => ({ label: "Instagram sticker: " + n, icon: I('<rect x="4" y="7" width="16" height="10" rx="5"/><path d="M8 12h8"/>'), run: () => window.cbAddSticker && cbAddSticker(k) }))])); tb("shapes", "Shapes, pen and device frames", (b) => pop(b, [...shapes, "|", ...(typeof DEVK !== "undefined" ? Object.entries(DEVK).map(([k, [n]]) => ({ label: n + " frame", icon: devB ? devB.innerHTML : "", run: () => addDevice(k) })) : [])]));
    const br = rail.querySelector("#brushBtn"); tb("brush", "Brush (tap again for brush options)", () => br && br.click()).dataset.brush = 1;
    tb("lib", "Library: logos, icons, patterns, photos, slogans", () => toggle("lib"), "lib"); tb("layers", "Layers", () => toggle("layers"), "layers"); tb("props", "Properties of the selected layer", () => toggle("props"), "props"); { const cb = tb("lib", "Colours: brand palette, picker, recent", () => toggle("colors"), "colors"); cb.innerHTML = '<span class="ccirc"></span>'; }
    top.append(tools); if (save) tools.before(save);
    // rail and its old drawers step aside; their contents become panels
    rail.hidden = true; if (devB) rail.append(devB); if (br) rail.append(br);
    adopt("colors", colourEl()); paintColours(); adopt("settings", ed.querySelector(".side")); adopt("props", ed.querySelector("#props")); adopt("lib", ed.querySelector(".wslib"));
    const ly = $q(".cblay"); if (ly) adopt("layers", ly); else { keep("layers", {}); place("layers"); }
    ["tws-set", "tws-props", "tws-lib"].forEach((c) => setC(c, 0));
    if (PHONE()) { let one = false; for (const k of Object.keys(TITLE)) if (pref(k).open) { if (one) { keep(k, { open: false }); place(k); } one = true; } }
    sync(); fitStage(); render(); };
  const lab = (b) => { const n = b.getAttribute("aria-label") || b.title || b.textContent.trim(); if (!b.querySelector(".pcl")) b.insertAdjacentHTML("beforeend", `<span class="pcl">${n}</span>`); return b; };
  // the Layers panel is made by cb-edtools a moment later: adopt it when it shows up
  setInterval(() => { if (document.hidden || !H.classList.contains("pc") || !H.classList.contains("tws")) return; const ly = $q(".cblay"); if (ly && !ly.closest(".cbp")) adopt("layers", ly);
    setC("hassel", typeof sel !== "undefined" && sel); const bb = $q('.pct[data-brush]'); if (bb) bb.setAttribute("aria-pressed", String(!!$q("#brush")));
    if (!H.classList.contains("tws")) document.querySelectorAll(".cbp,.cbdock,.pcside").forEach((x) => x.hidden = true); }, 250);
  // leaving the workspace: tidy up
  // (only touch the class list when something actually changes: removing a class always re-fires this observer, which froze Safari)
  new MutationObserver(() => { const on = H.classList.contains("tws"); document.querySelectorAll(".cbdock,.pcside,.cbp.fl").forEach((x) => { const d = on ? "" : "none"; if (x.style.display !== d) x.style.display = d; }); if (!on) ["pc", "pc-l", "pc-r"].forEach((c) => { if (H.classList.contains(c)) H.classList.remove(c); }); }).observe(H, { attributes: true, attributeFilter: ["class"] });
  addEventListener("resize", () => { if (H.classList.contains("pc")) Object.keys(TITLE).forEach((id) => { const p = $q(`.cbp[data-pid="${id}"]`); if (p) place(id); }); });

  const css = document.createElement("style"); css.textContent = `
html.pc .ed{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:52px minmax(0,1fr)!important}
html.pc .ed .stagewrap{grid-column:1!important;padding-left:calc(56px + var(--pcL,0px));padding-right:calc(16px + var(--pcR,0px))}
html.pc.pc-l{--pcL:316px}html.pc.pc-r{--pcR:316px}
html.pc .wsrail,html.pc .actbar{display:none!important}
html.pc .wstop{gap:6px}html.pc .wstop .pci-t{padding:0 9px}html.pc .wstop .vbar{margin-left:8px}
.pctools{display:flex;gap:2px;margin-left:8px;padding-left:8px;border-left:1px solid #f4ece233}
.pct{all:unset;cursor:pointer;width:40px;height:40px;display:grid;place-items:center;border-radius:10px;color:#f4ece2;flex:none}.pct:hover{background:#2b2523}.pct[aria-pressed=true],.pct[aria-expanded=true]{background:#2b2523;color:#f9c4d6}
.pct svg,.pcb svg,.pcpop svg,.cbph svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.pct:focus-visible,.pcb:focus-visible{outline:2px solid #f9c4d6}
.pcpop{position:fixed;z-index:400;min-width:200px;background:#1d1816f2;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-radius:14px;padding:6px;box-shadow:0 14px 40px rgba(0,0,0,.45);display:grid;gap:2px}
.pcpop hr{border:0;border-top:1px solid #f4ece222;margin:4px 6px}
.pcpop .pci{all:unset;cursor:pointer;display:flex!important;align-items:center;gap:12px;padding:10px 14px!important;border-radius:9px!important;color:#f4ece2!important;opacity:1!important;font:500 14.5px Inter,system-ui,sans-serif;width:auto!important;height:auto!important;box-shadow:none!important;border:0!important;background:none!important}
.pcpop .pci:hover,.pcpop .pci:focus-visible,.pcpop .pci[aria-pressed=true]{background:#3a322f!important;color:#fff!important;outline:none}.pcpop .pci svg{stroke:currentColor!important}.pcpop .pci.dan{color:#f9a3b4}.pcpop .pci svg{flex:none}.pcpop .pcl{display:inline}.pcl{display:none}
.cbp #props,.cbp .side,.cbp .wslib{position:static!important;transform:none!important;width:auto!important;box-shadow:none!important;inset:auto!important}
.cbp .cbpb{overflow-x:hidden;min-width:0}.cbp .cbpb *{max-width:100%;box-sizing:border-box}.cbp .cbpb .row{flex-wrap:wrap}.cbp .cbpb input:not([type=checkbox]):not([type=radio]):not([type=range]),.cbp .cbpb select,.cbp .cbpb textarea{width:100%;min-width:0}.cbp .cbpb .sw{flex-wrap:wrap}
html.tws body,html.tws .ed,html.tws .cbp,html.tws .cbdock,html.tws .pcside,html.tws #slides,html.tws .cbsb{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}html.tws input,html.tws textarea,html.tws select,html.tws [contenteditable]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}html.tws img{-webkit-user-drag:none}
.cbdock{position:fixed;top:52px;bottom:0;width:310px;z-index:270;display:flex;flex-direction:column;gap:8px;padding:8px;overflow:hidden;pointer-events:none}#cbdL{left:0}#cbdR{right:0}.cbdock>.cbp{pointer-events:auto}
.cbp{background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;flex-direction:column;min-height:0;max-height:calc(100vh - 70px);overflow:hidden;color:#14100f}
.cbdock>.cbp{flex:0 1 auto;min-height:44px;max-height:100%}.cbdock>.cbp[data-pid=layers]{max-height:45%}.cbdock>.cbp[data-pid=props],.cbdock>.cbp[data-pid=settings]{flex:1 1 0;min-height:120px}.cbdock>.cbp>.cbpb{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.cbp.fl{position:fixed;z-index:280;width:310px}.cbp.moving{opacity:.92;transition:none}.cbp[data-hint]:not([data-hint=""]){outline:3px solid #ba132f}
.cbph{display:flex;align-items:center;gap:2px;padding:6px 6px 6px 10px;border-bottom:1px solid #eee5dc;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;font:600 13.5px Inter,system-ui,sans-serif;flex:none}.cbph .grip{color:#b5aaa1;letter-spacing:-3px;margin-right:6px}.cbph .sp{flex:1}
.cbph button{all:unset;cursor:pointer;width:28px;height:28px;display:grid;place-items:center;border-radius:7px;color:#6b5f57}.cbph button svg{width:15px;height:15px}.cbph button:hover{background:#f4ece2}.cbph button[aria-pressed=true]{background:#f9c4d6;color:#14100f}
.cbpb{overflow-y:auto;min-height:0}.cbpb>*{position:static!important;transform:none!important;width:auto!important;max-height:none!important;box-shadow:none!important;border:0!important;border-radius:0!important;margin:0!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important}
.cbpb>.side,.cbpb>.wslib,.cbpb>#props{display:grid!important}.cbpb>.cblay>.cblh{display:none}.cbpb>.cblay{display:flex!important}.cbpb .wslib>.row:first-child{display:none}
.pcside{position:fixed;left:10px;top:50%;transform:translateY(-50%);z-index:275;display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 6px;background:#1d1816e6;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
html.pc.pc-l .pcside{left:326px}.pcside hr{width:22px;border:0;border-top:1px solid #f4ece233;margin:0}
.pcsl{position:relative;width:28px;height:150px;border-radius:14px;background:#2b2523;cursor:ns-resize;touch-action:none}.pcsl i{position:absolute;left:0;right:0;bottom:0;border-radius:14px;background:#f4ece255}.pcsl b{position:absolute;left:2px;width:24px;height:18px;border-radius:7px;background:#f4ece2;box-shadow:0 1px 4px #0006}.pcsl:focus-visible{outline:2px solid #f9c4d6}
.pcb{all:unset;cursor:pointer;width:34px;height:34px;display:grid;place-items:center;border-radius:9px;color:#f4ece2}.pcb:hover{background:#2b2523}
html.pc .cbsb{bottom:16px;border-radius:16px;background:#1d1816f2}html.pc .cbsb button:disabled{display:none}html.pc .cbsb [data-k=undo],html.pc .cbsb [data-k=redo],html.pc .cbsb [data-k=ly]{display:none}
html.pc .penbar.br{top:auto;bottom:70px}
@media(max-width:1000px){.cbdock{width:290px}html.pc.pc-l{--pcL:0px}html.pc.pc-r{--pcR:0px}html.pc.pc-l .pcside{left:10px}.pctools .pct{width:36px}}
@media(max-width:760px){html.pc .wstop .vbar{display:none}}
@media(max-height:500px) and (pointer:coarse) and (min-width:601px){
 .cbdock#cbdL{display:none}.cbdock#cbdR{top:44px;width:min(300px,40vw);padding:6px}.cbdock#cbdR>.cbp{flex:1 1 auto;max-height:none}
 .cbph [data-d]{display:none}.cbph .grip{display:none}.cbph{cursor:default}
 html.pc{--pcL:0px!important}html.pc.pc-l .pcside{left:6px}
 html.tws .wstop{min-height:44px}html.pc .wstop{overflow-x:auto;scrollbar-width:none;gap:4px;padding-inline:max(6px,env(safe-area-inset-left))}html.pc .wstop::-webkit-scrollbar{display:none}html.pc .wstop>*{flex:none}html.pc .wstop .nm{max-width:120px}html.pc .wstop .vbar{display:none}
 .pcside{padding:6px 4px;gap:4px}.pcside .pcsl{height:90px}
 .cbp.fl{left:auto!important;right:6px;top:50px!important;width:min(300px,40vw)}
}
@media(max-width:600px){
 .cbdock#cbdL{display:none}.cbdock#cbdR{top:auto;left:0;right:0;bottom:0;width:auto;max-height:46vh;padding:0;overflow:visible}
 .cbdock#cbdR>.cbp{max-height:46vh;border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom);box-shadow:0 -8px 30px rgba(0,0,0,.35)}
 .cbph [data-d]{display:none}.cbph{cursor:default;padding:10px 8px 8px 14px;font-size:15px}.cbph .grip{display:none}.cbph button{width:36px;height:36px}
 html.pc{--pcL:0px!important;--pcR:0px!important}html.pc.pc-l .pcside{left:6px}
 html.pc .wstop{overflow-x:auto;scrollbar-width:none;gap:4px;padding-inline:6px}html.pc .wstop::-webkit-scrollbar{display:none}html.pc .wstop>*{flex:none}html.pc .wstop .nm{max-width:110px}
 html.pc .wstop #t-save{padding:8px 12px;font-size:14px}.pctools{flex:none}.pctools .pct{width:38px}
 .pcside{top:auto;bottom:84px;transform:none;flex-direction:row;padding:6px 8px}.pcside .pcsl{display:none}.pcside hr{width:1px;height:22px;border-top:0;border-left:1px solid #f4ece233}
 .cbp.fl{left:0!important;right:0;top:auto!important;bottom:0;width:auto}
}
html.pc .bx:not(.sel):not(.msel){border-color:transparent!important;background:none!important}html.pc .bx:not(.sel):not(.msel) .tag,html.pc .bx:not(.sel):not(.msel) .h{display:none}@media(hover:hover){html.pc .bx:not(.sel):hover{border:1px solid #ba132f88!important}}
.pct .ccirc{width:24px;height:24px;border-radius:50%;background:var(--cc,#14100f);border:2px solid #f4ece2;box-shadow:0 0 0 1px #0006}
.cbcol{display:grid;gap:10px;padding:12px;font:13px Inter,system-ui,sans-serif}.cbcol .lbl{font-weight:600;font-size:12px;color:#6b5f57;display:block;margin-bottom:6px}
.cbcol .sws{display:flex;flex-wrap:wrap;gap:6px}.cbcol .sws button{all:unset;cursor:pointer;width:38px;height:38px;border-radius:9px;box-shadow:inset 0 0 0 1px #0002}.cbcol .sws button[aria-pressed=true]{box-shadow:0 0 0 2px #fff,0 0 0 4px #14100f}.cbcol .sws.sm{margin-top:8px}.cbcol .sws.sm button{width:26px;height:26px;border-radius:50%}
.cbcol .names{display:flex;flex-wrap:wrap;gap:6px;font-size:10px;color:#8a7f77}.cbcol .names span{width:38px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cbcol .sv{position:relative;height:170px;border-radius:10px;cursor:crosshair;touch-action:none}.cbcol .sv i{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px #0006;pointer-events:none}
.cbcol .hue{position:relative;height:18px;border-radius:9px;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);cursor:ew-resize;touch-action:none}.cbcol .hue i{position:absolute;top:-2px;width:10px;height:22px;margin-left:-5px;border-radius:5px;background:#fff;box-shadow:0 0 0 1px #0006;pointer-events:none}
.cbcol .hxr{display:flex;gap:8px;align-items:center}.cbcol .cur{width:34px;height:34px;border-radius:9px;box-shadow:inset 0 0 0 1px #0003;flex:none}.cbcol .hxr input{font:600 14px "Space Mono",monospace;padding:7px 10px;border:1px solid #d8d0c7;border-radius:8px;width:110px;text-transform:uppercase}
.cbhist{display:flex;flex-wrap:wrap;gap:4px}.cbhist button{all:unset;cursor:pointer;width:24px;height:24px;border-radius:6px;box-shadow:inset 0 0 0 1px #0002}.cbcol .note{font-size:12px;color:#8a7f77}
html:not(.tws) .cbdock,html:not(.tws) .pcside,html:not(.tws) .cbp.fl{display:none!important}`;
  document.head.append(css);
})();
