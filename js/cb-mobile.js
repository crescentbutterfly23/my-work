/* Phone layout for the template editor, as simple as the iPhone Photos editor, on a dark background.
   Top: Cancel / Save, then undo-redo · mode · preview and more. Bottom: three tabs, Add · Edit · Layers,
   lifted clear of the home bar. Above them one wrapping row of round buttons (no sideways scrolling),
   and under that only the one setting you picked, with a slider.
   Only on phones (max-width 600px); the iPad layout is untouched. */
(() => {
  const H = document.documentElement, PH = matchMedia("(max-width:600px)"), $q = (s) => document.querySelector(s);
  const on = () => PH.matches && H.classList.contains("tws");
  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    text: I('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'), image: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>'),
    sticker: I('<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 12h8"/>'), shapes: I('<rect x="3" y="13" width="8" height="8" rx="1"/><circle cx="17" cy="7" r="4"/><path d="M14 21l3-6 3 6z"/>'),
    brush: I('<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 3 2 9 1 9-4z"/>'), lib: I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/>'),
    colors: I('<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/>'), layers: I('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
    add: I('<path d="M12 5v14M5 12h14"/>'), edit: I('<path d="M4 20h4L20 8l-4-4L4 16z"/>'), undo: I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: I('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
    eye: I('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), more: I('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
    dup: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'), up: I('<path d="M12 19V5M6 11l6-6 6 6"/>'), down: I('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), del: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), opt: I('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
    font: I('<path d="M4 20l6-16h1l6 16M7 14h7"/><path d="M17 20h4"/>'), size: I('<path d="M4 20L20 4M14 4h6v6M10 20H4v-6"/>'), op: I('<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/>'), round: I('<path d="M4 20V10a6 6 0 0 1 6-6h10"/>'), crop: I('<path d="M6 2v16h16M2 6h16v16"/>')
  };
  // a round-button icon that fits a setting's name
  const iconFor = (n) => /font|typo|type/i.test(n) ? IC.font : /colou?r|fill|stroke/i.test(n) ? IC.colors : /opac|transp/i.test(n) ? IC.op : /size|scale|width|height/i.test(n) ? IC.size : /corner|round|radius/i.test(n) ? IC.round : /crop|fit/i.test(n) ? IC.crop : /lock|stay|fixed/i.test(n) ? IC.lock : /text|label|sample|word|placeholder|what/i.test(n) ? IC.text : /image|photo|picture/i.test(n) ? IC.image : IC.opt;
  let dock, head, tab = "add", openK = "", lastKey = "", held = null, lastSel = null;
  const ed = () => window.cbEd || {}, curSel = () => (typeof sel !== "undefined" ? sel : null), curBox = () => (typeof T !== "undefined" && T && T.boxes ? T.boxes.find((b) => b.id === curSel()) : null);
  const circ = (k, label, icon, act) => `<button type="button" class="mc${act ? " on" : ""}" data-mk="${k}"><span class="mci">${icon || IC[k] || IC.opt}</span><span class="mcl">${label}</span></button>`;

  /* number fields become a ruler slider, with the number shown above it */
  function sliders(root) { if (!root) return;
    root.querySelectorAll('input[type=number]:not([data-sl])').forEach((n) => { n.dataset.sl = 1;
      const v = parseFloat(n.value) || 0, min = n.min !== "" ? +n.min : Math.min(0, v), max = n.max !== "" ? +n.max : Math.max(100, Math.ceil(v * 2 / 10) * 10 || 100), step = n.step && n.step !== "any" ? n.step : (max - min <= 2 ? .01 : 1);
      const r = document.createElement("input"); r.type = "range"; r.className = "msl"; r.min = min; r.max = max; r.step = step; r.value = v; r.setAttribute("aria-label", (n.closest("label") || {}).textContent || "Value");
      const wrap = document.createElement("span"); wrap.className = "mslw"; n.before(wrap); wrap.append(n, r);
      r.oninput = () => { n.value = r.value; n.dispatchEvent(new Event("input", { bubbles: true })); };
      r.onchange = () => n.dispatchEvent(new Event("change", { bubbles: true }));
      n.addEventListener("input", () => { if (+n.value > +r.max) r.max = n.value; r.value = n.value; }); });
  }
  /* each setting of the selected layer, made from the Properties panel */
  function sections() { const P = $q("#props"); if (!P) return [];
    return [...P.children].filter((el) => !/^(H2|H3|P|HR|SCRIPT)$/.test(el.tagName) && !el.classList.contains("note"))
      .map((el, i) => { let n = (el.querySelector("b,h3,legend,.st") || {}).textContent || "";
        if (!n) { const t = [...el.childNodes].find((c) => c.nodeType === 3 && c.textContent.trim()); n = t ? t.textContent : el.getAttribute("aria-label") || el.textContent; }
        n = n.replace(/\s+/g, " ").trim().split(/[—(:]/)[0].trim().slice(0, 14) || "Option " + (i + 1); return { el, n }; }).filter((x) => x.el.querySelector("input,select,textarea,button"));
  }
  // the chosen setting is shown in the dock, borrowed from its panel and put back afterwards
  function giveBack() { if (held) { held.ph.isConnected ? held.ph.replaceWith(held.el) : held.el.remove(); held = null; } }
  function showIn(el) { giveBack(); const box = dock.querySelector(".mopt"); box.innerHTML = ""; if (!el) return;
    const ph = document.createComment("m"); el.before(ph); held = { el, ph }; box.append(el); sliders(el); }
  function showPanel(id) { giveBack(); const box = dock.querySelector(".mopt"); box.innerHTML = "";
    const p = $q(`.cbp[data-pid="${id}"] .cbpb`); if (!p || !p.firstElementChild) return; showIn(p.firstElementChild); }

  function build() { if (dock) return;
    head = document.createElement("div"); head.className = "mhead";
    head.innerHTML = `<div class="mrow"><button type="button" class="mp" data-mk="cancel">Cancel</button><button type="button" class="mp sv" data-mk="save">Save</button></div>
      <div class="mrow"><div class="mpg"><button type="button" class="mi" data-mk="undo" aria-label="Undo">${IC.undo}</button><button type="button" class="mi" data-mk="redo" aria-label="Redo">${IC.redo}</button></div><span class="mmode"></span>
      <div class="mpg"><button type="button" class="mi" data-mk="eye" aria-label="Preview">${IC.eye}</button><button type="button" class="mi" data-mk="more" aria-label="More">${IC.more}</button></div></div>`;
    document.body.append(head);
    dock = document.createElement("div"); dock.className = "mdock";
    dock.innerHTML = `<div class="mcs" role="toolbar"></div><div class="mopt cbp" data-mopt="1"></div><nav class="mtabs" aria-label="Mode">${[["add", "Add"], ["edit", "Edit"], ["layers", "Layers"]].map(([k, n]) => `<button type="button" data-tab="${k}">${IC[k]}<span>${n}</span></button>`).join("")}</nav>`;
    document.body.append(dock);
    document.addEventListener("click", (e) => { if (!on()) return; const tb = e.target.closest("[data-tab]"); if (tb && dock.contains(tb)) { tab = tb.dataset.tab; openK = ""; lastKey = ""; paint(); return; }
      const b = e.target.closest("[data-mk]"); if (!b || !(dock.contains(b) || head.contains(b))) return; const k = b.dataset.mk, T2 = window.cbTools || {};
      if (k === "cancel") { const a = $q(".wstop a[href]"); return a && a.click(); }
      if (k === "save") { const s = $q("#t-save"); return s && s.click(); }
      if (k === "undo") return ed().undo && ed().undo(); if (k === "redo") return ed().redo && ed().redo();
      if (k === "eye") { const pv = $q('[data-view="preview"]'), ev = $q('[data-view="edit"]'), inPrev = pv && pv.getAttribute("aria-pressed") === "true"; const t = inPrev ? ev : pv; return t && t.click(); }
      if (k === "more") { const a = $q('.wstop [aria-label="Actions"]'); return a && a.click(); }
      if (k === "text") { const a = (window.cbAddBtns || {}).text; return a && a.click(); }
      if (k === "image") return window.cbAddImage && cbAddImage();
      if (k === "shapes" || k === "brush") return T2[k] && T2[k](b);
      if (k.startsWith("stk:")) { openK = ""; return window.cbAddSticker && cbAddSticker(k.slice(4)); }
      if (["dup", "up", "down", "lock", "del"].includes(k)) return ({ dup: () => ed().dup(), up: () => ed().order(1), down: () => ed().order(-1), lock: () => ed().lock(), del: () => ed().del() })[k]();
      openK = openK === k ? "" : k; lastKey = ""; paint();   // sticker, lib, colors, s:N toggle their option area
    });
  }
  function paint() { if (!dock) return; const b = curBox();
    if (b && lastSel !== b.id && tab === "add") { tab = "edit"; openK = ""; } if (!b && lastSel && tab === "edit") openK = ""; lastSel = b ? b.id : null;
    const S = b ? sections() : [], key = [tab, openK, b ? b.id : "", b ? b.type : "", S.map((s) => s.n).join("|")].join("/");
    head.querySelector(".mmode").textContent = tab === "add" ? "ADD" : tab === "layers" ? "LAYERS" : b ? "EDIT · " + String(b.label || b.type || "").toUpperCase().slice(0, 14) : "EDIT";
    dock.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.tab === tab)));
    if (key === lastKey) return; lastKey = key; const cs = dock.querySelector(".mcs"), box = dock.querySelector(".mopt");
    if (tab === "add") { cs.innerHTML = circ("text", "Text") + circ("image", "Image") + circ("sticker", "Sticker", 0, openK === "sticker") + circ("shapes", "Shape") + circ("brush", "Draw") + circ("lib", "Library", 0, openK === "lib");
      if (openK === "lib") showPanel("lib"); else { giveBack(); box.innerHTML = openK === "sticker" ? `<div class="msk">${Object.entries(window.IGSTK || {}).map(([k, [n, col]]) => `<button type="button" data-mk="stk:${k}" style="color:${col}">${n}</button>`).join("")}</div>` : '<p class="mhint">Tap something to add it, or tap the design to edit it</p>'; } }
    else if (tab === "edit") { if (!b) { cs.innerHTML = ""; giveBack(); box.innerHTML = '<p class="mhint">Tap a layer on the design to edit it</p>'; return; }
      cs.innerHTML = S.map((s, i) => circ("s:" + i, s.n, iconFor(s.n), openK === "s:" + i)).join("") + circ("colors", "Colour", IC.colors, openK === "colors");
      if (openK.startsWith("s:")) { const s = S[+openK.slice(2)]; showIn(s && s.el); } else if (openK === "colors") showPanel("colors");
      else { giveBack(); box.innerHTML = `<div class="mqk">${["dup", "up", "down", "lock", "del"].map((k) => `<button type="button" data-mk="${k}" aria-label="${{ dup: "Duplicate", up: "Forward", down: "Backward", lock: "Lock", del: "Delete" }[k]}"${k === "del" ? ' class="dan"' : ""}>${IC[k]}</button>`).join("")}</div>`; } }
    else { cs.innerHTML = ""; showPanel("layers"); }
  }
  function tick() { const o = on(); if (H.classList.contains("mob") !== o) H.classList.toggle("mob", o);
    if (!o) { giveBack(); if (dock) dock.hidden = head.hidden = true; return; }
    build(); dock.hidden = head.hidden = false; paint(); if (held) sliders(held.el); }
  setInterval(tick, 300); PH.addEventListener("change", tick);

  const st = document.createElement("style"); st.textContent = `
html.mob .wstop,html.mob .pctools,html.mob .pcside,html.mob .cbsb,html.mob .cbdock,html.mob .cbp.fl{visibility:hidden!important;pointer-events:none!important}
html.mob .wstop{height:0!important;min-height:0!important;overflow:hidden;border:0!important;padding:0!important}
html.mob .ed{grid-template-rows:0 minmax(0,1fr)!important;background:#1c1816!important}
html.mob .stagewrap{padding:calc(118px + env(safe-area-inset-top)) 14px calc(290px + env(safe-area-inset-bottom))!important;place-items:center!important;background:#1c1816!important}
.mhead,.mdock{display:none}.mopt.cbp{all:unset;display:block;max-height:32vh;overflow:auto}
html.mob .mhead{display:grid;gap:10px;position:fixed;left:0;right:0;top:0;z-index:330;padding:calc(10px + env(safe-area-inset-top)) 14px 8px;background:linear-gradient(#1c1816 70%,#1c181600)}
.mrow{display:flex;align-items:center;justify-content:space-between}.mmode{color:#a39890;font:600 13px Inter,system-ui,sans-serif;letter-spacing:.06em;text-align:center;flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 8px}
.mp{all:unset;cursor:pointer;padding:9px 18px;border-radius:999px;background:#2e2826;color:#f4ece2;font:700 15px Inter,system-ui,sans-serif;box-shadow:inset 0 0 0 1px #ffffff14}.mp.sv{background:#ba132f;color:#fff}
.mpg{display:flex;background:#2e2826;border-radius:999px;box-shadow:inset 0 0 0 1px #ffffff14}.mi{all:unset;cursor:pointer;width:46px;height:40px;display:grid;place-items:center;color:#f4ece2}.mi svg{width:21px;height:21px}
html.mob .mdock{display:grid;gap:12px;position:fixed;left:0;right:0;bottom:0;z-index:330;padding:12px 14px calc(22px + env(safe-area-inset-bottom));background:linear-gradient(#1c181600,#1c1816 22%)}
.mcs{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 8px}.mcs:empty{display:none}
.mc{all:unset;cursor:pointer;display:grid;justify-items:center;gap:5px;width:62px}.mci{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:#2e2826;color:#f4ece2;box-shadow:inset 0 0 0 1.5px #ffffff22}.mci svg{width:22px;height:22px}
.mcl{color:#a39890;font:600 11px Inter,system-ui,sans-serif;max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mc.on .mci{background:#f4ece2;color:#14100f}.mc.on .mcl{color:#f4ece2}
.mopt{max-height:32vh;overflow:auto;overscroll-behavior:contain;color:#f4ece2;font:14px Inter,system-ui,sans-serif}.mopt:empty{display:none}.mopt label{display:grid;gap:8px;color:#d8cec6}.mopt .note{color:#a39890}
.mopt input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=number]),.mopt select,.mopt textarea{width:100%;box-sizing:border-box;font-size:16px;background:#2e2826;color:#f4ece2;border:1px solid #ffffff22;border-radius:10px;padding:9px 11px}
.mopt .cbcol,.mopt .cblay{background:none!important;color:#f4ece2}.mopt .cbcol .lbl,.mopt .cbcol .note{color:#a39890}
.mhint{margin:2px 0;text-align:center;color:#a39890;font-size:13px}
.mslw{display:grid;gap:4px;justify-items:center;width:100%}.mslw input[type=number]{all:unset;width:80px;text-align:center;color:#f4ece2;font:700 15px Inter,system-ui,sans-serif}
.msl{-webkit-appearance:none;appearance:none;width:100%;height:34px;margin:0;background:repeating-linear-gradient(90deg,#6d635d 0 1.5px,transparent 1.5px 9px) center/100% 16px no-repeat;outline:none;touch-action:pan-y}
.msl::-webkit-slider-thumb{-webkit-appearance:none;width:5px;height:34px;border-radius:3px;background:#ff3b5c;box-shadow:0 0 0 3px #1c1816}.msl::-moz-range-thumb{width:5px;height:34px;border:0;border-radius:3px;background:#ff3b5c}
.mqk{display:flex;justify-content:center;gap:10px}.mqk button{all:unset;cursor:pointer;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:#2e2826;color:#f4ece2}.mqk svg{width:20px;height:20px}.mqk .dan{color:#ff8a8a}
.msk{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.msk button{all:unset;cursor:pointer;background:#fff;border-radius:12px;padding:8px 13px;font:700 14px -apple-system,Inter,sans-serif}
.mtabs{justify-self:center;display:flex;gap:4px;padding:6px 10px;background:#2e2826;border-radius:999px;box-shadow:inset 0 0 0 1px #ffffff14,0 8px 24px #0006}
.mtabs button{all:unset;cursor:pointer;display:grid;justify-items:center;gap:3px;width:74px;padding:6px 0;color:#7d726b;font:600 12px Inter,system-ui,sans-serif}.mtabs svg{width:22px;height:22px}.mtabs [aria-pressed=true]{color:#f4ece2}
html.mob .pcpop{max-width:calc(100vw - 16px);z-index:400}`;
  document.head.append(st);
})();
