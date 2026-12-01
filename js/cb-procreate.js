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
  const DEF = { layers: { open: true, dock: "right" }, props: { open: true, dock: "right" }, settings: { open: false, dock: "left" }, lib: { open: false, dock: "left" } };
  const pref = (id) => ({ ...DEF[id], ...(PREF[id] || {}) });
  const keep = (id, o) => { PREF[id] = { ...pref(id), ...o }; try { localStorage.setItem("cb-panels", JSON.stringify(PREF)); } catch (e) {} };
  const TITLE = { settings: "Settings", lib: "Library", layers: "Layers", props: "Properties" };

  function docks() { let L = $q("#cbdL"), R = $q("#cbdR"); if (!L) { L = document.createElement("div"); L.id = "cbdL"; L.className = "cbdock"; document.body.append(L); } if (!R) { R = document.createElement("div"); R.id = "cbdR"; R.className = "cbdock"; document.body.append(R); } return [L, R]; }
  function shell(id) { let p = $q(`.cbp[data-pid="${id}"]`); if (p) return p;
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
    return p; }
  function place(id) { const p = shell(id), P = pref(id), [L, R] = docks(); p.hidden = !P.open; p.classList.toggle("fl", P.dock === "float"); p.style.left = p.style.top = p.style.width = "";
    p.querySelectorAll("[data-d]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.d === P.dock)));
    if (P.dock === "left") L.append(p); else if (P.dock === "right") R.append(p);
    else { document.body.append(p); p.style.left = Math.max(4, Math.min(innerWidth - 330, P.x ?? 120)) + "px"; p.style.top = Math.max(60, Math.min(innerHeight - 120, P.y ?? 90)) + "px"; }
    sync(); }
  function toggle(id, on) { const P = pref(id); on = on ?? !P.open; keep(id, { open: on }); place(id); }
  function sync() { const [L, R] = docks(); const vis = (d) => [...d.children].some((c) => !c.hidden); H.classList.toggle("pc-l", vis(L)); H.classList.toggle("pc-r", vis(R));
    document.querySelectorAll("[data-pt]").forEach((b) => b.setAttribute("aria-pressed", String(!!pref(b.dataset.pt).open))); }
  function adopt(id, el) { if (!el) return; const p = shell(id), b = p.querySelector(".cbpb"); if (el.parentElement !== b) { b.innerHTML = ""; b.append(el); } el.hidden = false; place(id); }

  function pop(btn, items) { document.querySelectorAll(".pcpop").forEach((m) => m.remove()); if (btn.getAttribute("aria-expanded") === "true") { btn.setAttribute("aria-expanded", "false"); return; }
    const m = document.createElement("div"); m.className = "pcpop"; m.setAttribute("role", "menu"); const r = btn.getBoundingClientRect(); document.body.append(m);
    items.forEach((it) => { if (it === "|") { m.append(Object.assign(document.createElement("hr"))); return; } if (it.el) { it.el.classList.add("pci"); m.append(it.el); return; } const b = document.createElement("button"); b.type = "button"; b.className = "pci"; b.setAttribute("role", "menuitem"); b.innerHTML = (it.icon || "") + `<span>${it.label}</span>`; if (it.danger) b.classList.add("dan"); b.onclick = () => { m.remove(); btn.setAttribute("aria-expanded", "false"); it.run(); }; m.append(b); });
    const w = m.offsetWidth; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; m.style.top = r.bottom + 8 + "px"; btn.setAttribute("aria-expanded", "true");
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
    sd.append(size, document.createElement("hr"), op, document.createElement("hr"), u, r); setInterval(() => { if (H.classList.contains("pc")) { size.paint(); op.paint(); } }, 300); return sd; }

  /* ---------- build the layout after each workspace build ---------- */
  window.cbLayout = function (ed, top, rail) {
    H.classList.add("pc"); side();
    // top left: back + name + Actions; right: view switch, status, Save, then the tool group
    const back = top.querySelector("[data-ws=back]"), nm = top.querySelector(".nm"), setB = top.querySelector("[data-ws=set]"), propB = top.querySelector("[data-ws=props]");
    const save = top.querySelector("#t-save"), del = top.querySelector("#t-del"), make = [...top.querySelectorAll("a")].find((a) => /make\.html/.test(a.href)), dup = [...top.querySelectorAll("button")].find((b) => /Duplicate/.test(b.textContent));
    [setB, propB].forEach((b) => b && b.remove());
    const actB = document.createElement("button"); actB.type = "button"; actB.className = "wb pci-t"; actB.title = "Actions"; actB.setAttribute("aria-label", "Actions"); actB.setAttribute("aria-haspopup", "menu"); actB.innerHTML = IC.actions;
    nm.after(actB); [del, make, dup].forEach((x) => x && x.remove());
    actB.onclick = () => pop(actB, [{ label: "Template settings", icon: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'), run: () => toggle("settings", true) },
      { label: "Duplicate template", icon: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>'), run: () => dup && dup.click() },
      { label: "Make a post with it", icon: I('<path d="M5 12h14M13 6l6 6-6 6"/>'), run: () => make && window.open(make.href, "_blank", "noopener") }, "|",
      { label: "Reset panel layout", icon: I('<path d="M4 4v6h6"/><path d="M20 12a8 8 0 1 1-2.3-5.7L20 9"/>'), run: () => { for (const k of Object.keys(PREF)) delete PREF[k]; try { localStorage.removeItem("cb-panels"); } catch (e) {} Object.keys(TITLE).forEach(place); } },
      { label: "Delete template", danger: 1, icon: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), run: () => del && del.click() }]);
    const tools = document.createElement("div"); tools.className = "pctools"; tools.setAttribute("role", "toolbar"); tools.setAttribute("aria-label", "Tools");
    const tb = (k, label, run, pt) => { const b = document.createElement("button"); b.type = "button"; b.className = "pct"; b.title = label; b.setAttribute("aria-label", label); b.innerHTML = IC[k]; if (pt) b.dataset.pt = pt; b.onclick = (e) => run(b, e); tools.append(b); return b; };
    const adds = [...rail.querySelectorAll("[data-add]")].map((b) => ({ el: lab(b) }));
    const shapes = [...rail.querySelectorAll("[data-shape]"), rail.querySelector("#penBtn")].filter(Boolean).map((b) => ({ el: lab(b) }));
    const devB = [...rail.querySelectorAll("button")].find((b) => /device/i.test(b.getAttribute("aria-label") || ""));
    tb("add", "Add text, photo or logo", (b) => pop(b, adds)); tb("shapes", "Shapes, pen and device frames", (b) => pop(b, [...shapes, "|", ...(typeof DEVK !== "undefined" ? Object.entries(DEVK).map(([k, [n]]) => ({ label: n + " frame", icon: devB ? devB.innerHTML : "", run: () => addDevice(k) })) : [])]));
    const br = rail.querySelector("#brushBtn"); tb("brush", "Brush (tap again for brush options)", () => br && br.click()).dataset.brush = 1;
    tb("lib", "Library: logos, icons, patterns, photos, slogans", () => toggle("lib"), "lib"); tb("layers", "Layers", () => toggle("layers"), "layers"); tb("props", "Properties of the selected layer", () => toggle("props"), "props");
    top.append(tools); if (save) tools.before(save);
    // rail and its old drawers step aside; their contents become panels
    rail.hidden = true; if (devB) rail.append(devB); if (br) rail.append(br);
    adopt("settings", ed.querySelector(".side")); adopt("props", ed.querySelector("#props")); adopt("lib", ed.querySelector(".wslib"));
    const ly = $q(".cblay"); if (ly) adopt("layers", ly); else { keep("layers", {}); place("layers"); }
    H.classList.remove("tws-set", "tws-props", "tws-lib");
    sync(); fitStage(); render(); };
  const lab = (b) => { const n = b.getAttribute("aria-label") || b.title || b.textContent.trim(); if (!b.querySelector(".pcl")) b.insertAdjacentHTML("beforeend", `<span class="pcl">${n}</span>`); return b; };
  // the Layers panel is made by cb-edtools a moment later: adopt it when it shows up
  setInterval(() => { if (!H.classList.contains("pc") || !H.classList.contains("tws")) return; const ly = $q(".cblay"); if (ly && !ly.closest(".cbp")) adopt("layers", ly);
    H.classList.toggle("hassel", !!(typeof sel !== "undefined" && sel)); const bb = $q('.pct[data-brush]'); if (bb) bb.setAttribute("aria-pressed", String(!!$q("#brush")));
    if (!H.classList.contains("tws")) document.querySelectorAll(".cbp,.cbdock,.pcside").forEach((x) => x.hidden = true); }, 250);
  // leaving the workspace: tidy up
  new MutationObserver(() => { const on = H.classList.contains("tws"); document.querySelectorAll(".cbdock,.pcside,.cbp.fl").forEach((x) => x.style.display = on ? "" : "none"); if (!on) H.classList.remove("pc", "pc-l", "pc-r"); }).observe(H, { attributes: true, attributeFilter: ["class"] });
  addEventListener("resize", () => { if (H.classList.contains("pc")) Object.keys(TITLE).forEach((id) => { const p = $q(`.cbp[data-pid="${id}"]`); if (p && pref(id).dock === "float") place(id); }); });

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
.cbdock{position:fixed;top:52px;bottom:0;width:310px;z-index:240;display:flex;flex-direction:column;gap:8px;padding:8px;overflow-y:auto;pointer-events:none}#cbdL{left:0}#cbdR{right:0}.cbdock>.cbp{pointer-events:auto}
.cbp{background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;flex-direction:column;min-height:0;max-height:calc(100vh - 70px);overflow:hidden;color:#14100f}
.cbdock>.cbp{flex:0 1 auto}.cbdock>.cbp[data-pid=props],.cbdock>.cbp[data-pid=settings]{flex:1 1 auto}
.cbp.fl{position:fixed;z-index:250;width:310px}.cbp.moving{opacity:.92;transition:none}.cbp[data-hint]:not([data-hint=""]){outline:3px solid #ba132f}
.cbph{display:flex;align-items:center;gap:2px;padding:6px 6px 6px 10px;border-bottom:1px solid #eee5dc;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;font:600 13.5px Inter,system-ui,sans-serif;flex:none}.cbph .grip{color:#b5aaa1;letter-spacing:-3px;margin-right:6px}.cbph .sp{flex:1}
.cbph button{all:unset;cursor:pointer;width:28px;height:28px;display:grid;place-items:center;border-radius:7px;color:#6b5f57}.cbph button svg{width:15px;height:15px}.cbph button:hover{background:#f4ece2}.cbph button[aria-pressed=true]{background:#f9c4d6;color:#14100f}
.cbpb{overflow-y:auto;min-height:0}.cbpb>*{position:static!important;transform:none!important;width:auto!important;max-height:none!important;box-shadow:none!important;border:0!important;border-radius:0!important;margin:0!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important}
.cbpb>.side,.cbpb>.wslib,.cbpb>#props{display:grid!important}.cbpb>.cblay>.cblh{display:none}.cbpb>.cblay{display:flex!important}.cbpb .wslib>.row:first-child{display:none}
.pcside{position:fixed;left:10px;top:50%;transform:translateY(-50%);z-index:245;display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 6px;background:#1d1816e6;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
html.pc.pc-l .pcside{left:326px}.pcside hr{width:22px;border:0;border-top:1px solid #f4ece233;margin:0}
.pcsl{position:relative;width:28px;height:150px;border-radius:14px;background:#2b2523;cursor:ns-resize;touch-action:none}.pcsl i{position:absolute;left:0;right:0;bottom:0;border-radius:14px;background:#f4ece255}.pcsl b{position:absolute;left:2px;width:24px;height:18px;border-radius:7px;background:#f4ece2;box-shadow:0 1px 4px #0006}.pcsl:focus-visible{outline:2px solid #f9c4d6}
.pcb{all:unset;cursor:pointer;width:34px;height:34px;display:grid;place-items:center;border-radius:9px;color:#f4ece2}.pcb:hover{background:#2b2523}
html.pc .cbsb{bottom:16px;border-radius:16px;background:#1d1816f2}html.pc .cbsb button:disabled{display:none}html.pc .cbsb [data-k=undo],html.pc .cbsb [data-k=redo],html.pc .cbsb [data-k=ly]{display:none}
html.pc .penbar.br{top:auto;bottom:70px}
@media(max-width:1000px){.cbdock{width:290px}html.pc.pc-l{--pcL:0px}html.pc.pc-r{--pcR:0px}html.pc.pc-l .pcside{left:10px}.pctools .pct{width:36px}}
@media(max-width:760px){html.pc .wstop .vbar{display:none}}
html.pc .bx:not(.sel):not(.msel){border-color:transparent!important;background:none!important}html.pc .bx:not(.sel):not(.msel) .tag,html.pc .bx:not(.sel):not(.msel) .h{display:none}@media(hover:hover){html.pc .bx:not(.sel):hover{border:1px solid #ba132f88!important}}
html:not(.tws) .cbdock,html:not(.tws) .pcside,html:not(.tws) .cbp.fl{display:none!important}`;
  document.head.append(css);
})();
