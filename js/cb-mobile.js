/* Phone layout for the template editor, in the spirit of Adobe Express:
   the canvas fills the screen, one tool bar along the bottom, a small quick-action row for the
   selected layer, and every setting opens on its own as a sheet with sliders.
   Only on phones (max-width 600px); the iPad layout is untouched. */
(() => {
  const H = document.documentElement, PH = matchMedia("(max-width:600px)"), $q = (s) => document.querySelector(s);
  const on = () => PH.matches && H.classList.contains("tws");
  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    text: I('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'), image: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>'),
    shapes: I('<rect x="3" y="13" width="8" height="8" rx="1"/><circle cx="17" cy="7" r="4"/><path d="M14 21l3-6 3 6z"/>'), brush: I('<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 3 2 9 1 9-4z"/>'),
    lib: I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/>'),
    layers: I('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'), colors: I('<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/>'),
    bg: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 15l5-5 5 5 3-3 5 5"/>'), undo: I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: I('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
    dup: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'), up: I('<path d="M12 19V5M6 11l6-6 6 6"/>'), down: I('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), del: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), done: I('<path d="M5 12l5 5L20 7"/>'),
    sticker: I('<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 12h8"/>'),
    opt: I('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'), eye: I('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')
  };
  let bar, quick, sheet, lastKey = "";
  const curSel = () => (typeof sel !== "undefined" ? sel : null), curBox = () => (typeof T !== "undefined" && T && T.boxes ? T.boxes.find((b) => b.id === curSel()) : null);
  const btn = (k, label, run, cls = "") => `<button type="button" class="mb ${cls}" data-mk="${k}" aria-label="${label}">${IC[k] || IC.opt}<span>${label}</span></button>`;
  const ed = () => window.cbEd || {};

  /* ---------- sliders: every number field gets a slider beside it ---------- */
  function sliders(root) { if (!root) return;
    root.querySelectorAll('input[type=number]:not([data-sl])').forEach((n) => { n.dataset.sl = 1;
      const v = parseFloat(n.value) || 0, min = n.min !== "" ? +n.min : Math.min(0, v), max = n.max !== "" ? +n.max : Math.max(100, Math.ceil(v * 2 / 10) * 10 || 100), step = n.step && n.step !== "any" ? n.step : (max - min <= 2 ? .01 : 1);
      const r = document.createElement("input"); r.type = "range"; r.className = "msl"; r.min = min; r.max = max; r.step = step; r.value = v; r.setAttribute("aria-label", n.getAttribute("aria-label") || (n.closest("label") || {}).textContent || "Value");
      const wrap = document.createElement("span"); wrap.className = "mslw"; n.before(wrap); wrap.append(r, n);
      r.oninput = () => { n.value = r.value; n.dispatchEvent(new Event("input", { bubbles: true })); };
      r.onchange = () => n.dispatchEvent(new Event("change", { bubbles: true }));
      n.addEventListener("input", () => { if (+n.value > +r.max) r.max = n.value; r.value = n.value; }); });
  }

  /* ---------- each setting on its own: chips made from the Properties panel ---------- */
  function sections() { const P = $q("#props"); if (!P) return [];
    return [...P.children].filter((el) => !/^(H2|H3|P|HR|SCRIPT)$/.test(el.tagName) && !el.classList.contains("note"))
      .map((el, i) => { let n = (el.querySelector("b,h3,legend,.st") || {}).textContent || "";
        if (!n) { const t = [...el.childNodes].find((c) => c.nodeType === 3 && c.textContent.trim()); n = t ? t.textContent : el.getAttribute("aria-label") || el.textContent; }
        n = n.replace(/\s+/g, " ").trim().slice(0, 22) || "Option " + (i + 1); return { el, n }; }).filter((x) => x.el.querySelector("input,select,textarea,button"));
  }
  function openSheet(title, el) { closeSheet(); sheet = document.createElement("div"); sheet.className = "msheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", title);
    sheet.innerHTML = `<div class="msh"><b>${title}</b><button type="button" class="mx" aria-label="Done">${IC.done}</button></div><div class="msb"></div>`; document.body.append(sheet);
    if (el) { const ph = document.createComment("m"); el.before(ph); sheet._back = () => { if (ph.isConnected) ph.replaceWith(el); else el.remove(); }; sheet.querySelector(".msb").append(el); sliders(el); }
    sheet.querySelector(".mx").onclick = closeSheet; requestAnimationFrame(() => sheet && sheet.classList.add("in")); }
  function closeSheet() { if (!sheet) return; sheet._back && sheet._back(); sheet.remove(); sheet = null; }

  /* ---------- the bottom bar and quick row ---------- */
  function build() { if (bar) return;
    bar = document.createElement("nav"); bar.className = "mbar"; bar.setAttribute("aria-label", "Tools"); document.body.append(bar);
    quick = document.createElement("div"); quick.className = "mquick"; quick.setAttribute("role", "toolbar"); quick.setAttribute("aria-label", "Selected layer");
    quick.innerHTML = btn("dup", "Duplicate") + btn("up", "Forward") + btn("down", "Backward") + btn("lock", "Lock") + btn("del", "Delete", "", "dan");
    document.body.append(quick);
    const tp = document.createElement("div"); tp.className = "mtopx"; tp.innerHTML = `<button type="button" class="mt" data-mk="undo" aria-label="Undo">${IC.undo}</button><button type="button" class="mt" data-mk="redo" aria-label="Redo">${IC.redo}</button><button type="button" class="mt" data-mk="eye" aria-label="Preview">${IC.eye}</button>`;
    const top = $q(".wstop"); if (top) { const sv = top.querySelector("#t-save"); sv ? sv.before(tp) : top.append(tp); }
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-mk]"); if (!b || !on()) return; const k = b.dataset.mk, T2 = window.cbTools || {};
      if (k === "undo") return ed().undo && ed().undo(); if (k === "redo") return ed().redo && ed().redo();
      if (k === "eye") { const pv = $q('[data-view="preview"]'), edv = $q('[data-view="edit"]'); const inPrev = pv && pv.getAttribute("aria-pressed") === "true"; (inPrev ? edv : pv) && (inPrev ? edv : pv).click(); return; }
      if (k === "dup") return ed().dup && ed().dup(); if (k === "up") return ed().order && ed().order(1); if (k === "down") return ed().order && ed().order(-1);
      if (k === "lock") return ed().lock && ed().lock(); if (k === "del") return ed().del && ed().del();
      if (k === "text") { const a = (window.cbAddBtns || {}).text; return a && a.click(); }
      if (k === "image") return window.cbAddImage && cbAddImage();
      if (k === "sticker") { closeSheet(); const box = document.createElement("div"); box.className = "mstk"; box.innerHTML = Object.entries(window.IGSTK || {}).map(([kk, [n, col]]) => `<button type="button" data-st="${kk}" style="color:${col}">${n}</button>`).join(""); box.onclick = (e) => { const x = e.target.closest("[data-st]"); if (x) { closeSheet(); window.cbAddSticker && cbAddSticker(x.dataset.st); } }; openSheet("Instagram stickers", null); sheet.querySelector(".msb").append(box); return; }
      if (k === "shapes" || k === "add") return T2[k] && T2[k](b);
      if (k === "brush") return T2.brush && T2.brush(b);
      if (["lib", "layers", "colors"].includes(k)) { closeSheet(); return window.cbPanel && cbPanel(k); }
      if (k === "bg") { closeSheet(); return window.cbPanel && cbPanel("settings"); }
      if (k === "done") { if (typeof sel !== "undefined") { sel = null; typeof paintBoxes === "function" && paintBoxes(); typeof paintProps === "function" && paintProps(); typeof render === "function" && render(); } closeSheet(); return; }
      if (k.startsWith("s:")) { const s = sections()[+k.slice(2)]; if (s) { ["lib", "layers", "colors", "props"].forEach((p) => window.cbPanel && cbPanel(p, false)); openSheet(s.n, s.el); } }
    });
  }
  function paint() { if (!bar) return; const b = curBox(), key = b ? b.id + ":" + b.type + ":" + (($q("#props") || {}).innerHTML || "").length : "none";
    quick.hidden = !b; if (key === lastKey) return; lastKey = key;
    if (!b) { bar.innerHTML = btn("text", "Text") + btn("image", "Image") + btn("sticker", "Stickers") + btn("shapes", "Shapes") + btn("lib", "Library") + btn("brush", "Draw") + btn("colors", "Colours") + btn("bg", "Template") + btn("layers", "Layers"); return; }
    bar.innerHTML = btn("done", "Done", "", "hot") + sections().map((s, i) => btn("s:" + i, s.n)).join("") + btn("colors", "Colours") + btn("layers", "Layers");
  }
  function tick() { const o = on(); H.classList.toggle("mob", o); if (!o) { closeSheet(); if (bar) { bar.hidden = quick.hidden = true; } return; }
    build(); bar.hidden = false; paint(); if (sheet) sliders(sheet); const P = $q("#props"); if (P) sliders(P); }
  setInterval(tick, 300); PH.addEventListener("change", tick);

  const st = document.createElement("style"); st.textContent = `
html.mob .pctools,html.mob .pcside,html.mob .cbsb,html.mob #slides .slx{display:none!important}
html.mob .wstop{gap:2px;padding-inline:8px}html.mob .wstop .vbar,html.mob .wstop .nm{display:none!important}
.mtopx{display:none}html.mob .mtopx{display:flex;gap:2px;margin-left:auto}html.mob .mtopx .mt{all:unset;cursor:pointer;width:40px;height:40px;display:grid;place-items:center;color:#f4ece2;border-radius:10px}.mtopx .mt svg{width:22px;height:22px}
html.mob .stagewrap{padding:14px 10px 170px!important;place-items:center!important}
.mbar{position:fixed;left:0;right:0;bottom:0;z-index:300;display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:#14100f;border-top:1px solid #ffffff14}.mbar::-webkit-scrollbar{display:none}
.mb{all:unset;cursor:pointer;flex:none;min-width:64px;display:grid;justify-items:center;gap:4px;padding:6px 4px;border-radius:12px;color:#f4ece2;font:500 11px Inter,system-ui,sans-serif;text-align:center}.mb svg{width:24px;height:24px}.mb span{max-width:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mb:active{background:#ffffff14}.mb.hot{color:#ff8fa3}
.mquick{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(92px + env(safe-area-inset-bottom));z-index:300;display:flex;gap:4px;padding:5px;background:#2b2523f2;border-radius:999px;box-shadow:0 8px 24px #0007}.mquick[hidden]{display:none}
.mquick .mb{min-width:0;width:44px;height:44px;padding:0;place-items:center;border-radius:50%;background:#3a322f}.mquick .mb span{display:none}.mquick .mb svg{width:20px;height:20px}.mquick .dan{color:#ff8a8a}
.msheet{position:fixed;left:0;right:0;bottom:0;z-index:320;max-height:52vh;display:flex;flex-direction:column;background:#fbf8f5;color:#14100f;border-radius:18px 18px 0 0;box-shadow:0 -10px 30px #0006;transform:translateY(100%);transition:transform .22s ease;padding-bottom:env(safe-area-inset-bottom)}.msheet.in{transform:none}
.msh{display:flex;align-items:center;justify-content:space-between;padding:12px 14px 6px;font:700 15px Inter,system-ui,sans-serif}.mx{all:unset;cursor:pointer;width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#14100f;color:#fff}.mx svg{width:20px;height:20px}
.msb{overflow:auto;padding:6px 16px 16px;font:14px Inter,system-ui,sans-serif}.msb label{display:grid;gap:8px}.msb input:not([type=range]):not([type=checkbox]):not([type=radio]),.msb select,.msb textarea{width:100%;box-sizing:border-box;font-size:16px}
.mslw{display:flex;align-items:center;gap:10px;width:100%}.msl{flex:1;min-width:0;accent-color:#ba132f;height:28px}.mslw input[type=number]{width:64px!important;flex:none;font-size:15px}
html.mob .cbdock#cbdR{bottom:calc(76px + env(safe-area-inset-bottom))!important}html.mob .cbp.fl{bottom:calc(76px + env(safe-area-inset-bottom))!important}
html.mob .pcpop{max-width:calc(100vw - 16px)}.mstk{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;padding:4px 0 10px}.mstk button{all:unset;cursor:pointer;background:#fff;border-radius:14px;padding:10px 16px;font:700 16px -apple-system,Inter,sans-serif;box-shadow:0 2px 8px #0002}`;
  document.head.append(st);
})();
