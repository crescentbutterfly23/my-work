/* Crescent Butterfly style: square buttons, 2px outlines and hard offset shadows, Space Mono labels.
   Phone layout for the template editor, as simple as the iPhone Photos editor, on a dark background.
   Top: Cancel / Save, then undo-redo · mode · preview and more. Bottom: three tabs, Add · Edit · Layers,
   lifted clear of the home bar. Above them one wrapping row of round buttons (no sideways scrolling),
   and under that only the one setting you picked, with a slider.
   Only on phones (max-width 600px); the iPad layout is untouched. */
(() => {
  const H = document.documentElement, PH = matchMedia("(max-width:600px)"), $q = (s) => document.querySelector(s);
  const on = () => PH.matches && H.classList.contains("tws");
  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IC = {
    text: I('<path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M9 19h6"/>'),
    image: I('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>'),
    sticker: I('<path d="M15.5 3H8a5 5 0 0 0-5 5v8a5 5 0 0 0 5 5h5.5L21 13.5V8.5A5.5 5.5 0 0 0 15.5 3z"/><path d="M13.5 21v-3a4.5 4.5 0 0 1 4.5-4.5h3"/><path d="M8.5 13.5s1.2 1.5 3 1.5 3-1.5 3-1.5"/><path d="M9 9h.01M15 9h.01"/>'),
    shapes: I('<path d="M8.3 10a.7.7 0 0 1-.6-1.1l3.7-6a.7.7 0 0 1 1.2 0l3.7 6a.7.7 0 0 1-.6 1.1z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>'),
    brush: I('<path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/>'),
    lib: I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>'),
    colors: I('<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-1.8a2 2 0 0 0-1.5 3.3c.4.5.3 2.7-2.7 2.7z"/><circle cx="13.5" cy="6.5" r="1" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1" fill="currentColor"/><circle cx="6.5" cy="12.5" r="1" fill="currentColor"/>'),
    layers: I('<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>'),
    add: I('<circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/>'),
    edit: I('<path d="M12 20h9"/><path d="M16.38 3.62a1 1 0 0 1 3 3L7.37 18.64a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z"/>'),
    undo: I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'), redo: I('<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
    done: I('<path d="M5 12l5 5L20 7"/>'),
    blend: I('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'),
    group: I('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M7 11v4h6M17 13V9h-6"/>'),
    ungroup: I('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>'),
    many: I('<rect x="3" y="4" width="6" height="6" rx="1"/><path d="M4.5 7l1 1 2-2"/><rect x="3" y="14" width="6" height="6" rx="1"/><path d="M4.5 17l1 1 2-2M13 7h8M13 17h8"/>'),
    eye: I('<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>'),
    more: I('<circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/><circle cx="5" cy="12" r="1" fill="currentColor"/>'),
    dup: I('<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/><path d="M15 12v6M12 15h6"/>'),
    up: I('<rect x="8" y="2" width="14" height="14" rx="2"/><path d="M4 8H3a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1"/><path d="M15 12V6M12 9l3-3 3 3"/>'),
    down: I('<rect x="2" y="8" width="14" height="14" rx="2"/><path d="M20 16h1a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v1"/><path d="M9 12v6M6 15l3 3 3-3"/>'),
    lock: I('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1" fill="currentColor"/>'),
    del: I('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>'),
    opt: I('<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>'),
    font: I('<path d="M3 18l4.5-12h1L13 18"/><path d="M4.6 14h6.8"/><circle cx="18" cy="15.5" r="2.5"/><path d="M20.5 13v5"/>'),
    size: I('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
    op: I('<circle cx="12" cy="12" r="9.5"/><path d="M12 2.5a9.5 9.5 0 0 1 0 19z" fill="currentColor" stroke="none"/>'),
    round: I('<path d="M4 20v-7a9 9 0 0 1 9-9h7"/><path d="M4 20h.01M20 4h.01"/>'),
    crop: I('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>')
  };
  // a round-button icon that fits a setting's name
  const iconFor = (n) => /^(Lock|Fixed)/.test(n) ? IC.lock : /^(Lines|Max|Hint|Label|Sample|Accent)/.test(n) ? IC.text : /font|typo|type/i.test(n) ? IC.font : /colou?r|fill|stroke/i.test(n) ? IC.colors : /opac|transp/i.test(n) ? IC.op : /size|scale|width|height/i.test(n) ? IC.size : /corner|round|radius/i.test(n) ? IC.round : /crop|fit/i.test(n) ? IC.crop : /lock|stay|fixed/i.test(n) ? IC.lock : /text|label|sample|word|placeholder|what/i.test(n) ? IC.text : /image|photo|picture/i.test(n) ? IC.image : IC.opt;
  let dock, head, tab = "add", openK = "", lastKey = "", held = null, lastSel = null;
  const ed = () => window.cbEd || {}, curSel = () => (typeof sel !== "undefined" ? sel : null), curBox = () => (typeof T !== "undefined" && T && T.boxes ? T.boxes.find((b) => b.id === curSel()) : null);
  const circ = (k, label, icon, act) => `<button type="button" class="mc${act ? " on" : ""}" data-mk="${k}"><span class="mci">${icon || IC[k] || IC.opt}</span><span class="mcl">${label}</span></button>`;

  /* number fields become a ruler slider, with the number shown above it */
  function sliders(root) { if (!root) return;
    root.querySelectorAll('input[type=number]:not([data-sl])').forEach((n) => { n.dataset.sl = 1;
      const v0 = parseFloat(n.value) || 0, min = n.min !== "" ? +n.min : Math.min(0, v0), max = n.max !== "" ? +n.max : Math.max(100, Math.ceil(v0 * 2 / 10) * 10 || 100), step = n.step && n.step !== "any" ? +n.step : (max - min <= 2 ? .01 : 1);
      const lab = (n.closest("label") ? [...n.closest("label").childNodes].find((c) => c.nodeType === 3 && c.textContent.trim()) : null);
      const wrap = document.createElement("div"); wrap.className = "mslw"; n.before(wrap);
      const top = document.createElement("div"); top.className = "mslt"; top.innerHTML = `<span>${lab ? lab.textContent.trim() : ""}</span>`; if (lab) lab.textContent = "";
      top.append(n); const rul = document.createElement("div"); rul.className = "mrul"; rul.setAttribute("role", "slider"); rul.tabIndex = 0; const fmt = (x) => +(+x).toFixed(2); rul.innerHTML = '<i class="mtk">' + '<s></s>'.repeat(41) + '</i><u class="mfl"></u><b class="mnd"></b><em class="mmn">' + fmt(min) + '</em><em class="mmx">' + fmt(max) + '</em>'; wrap.append(top, rul);
      // a plain track: min on the left, max on the right, the needle moves to the value
      const K = () => (rul.querySelector(".mtk").getBoundingClientRect().width || 300) / (max - min || 1);
      const put = (v, fire) => { v = Math.min(max, Math.max(min, Math.round(v / step) * step)); const dec = String(step).split(".")[1]; n.value = dec ? v.toFixed(dec.length) : v;
        const f = ((v - min) / (max - min || 1)) * 100; rul.style.setProperty("--fr", f / 100); rul.classList.toggle("atmin", v <= min); rul.classList.toggle("atmax", v >= max); rul.setAttribute("aria-valuenow", n.value); if (fire) n.dispatchEvent(new Event("input", { bubbles: true })); return v; };
      rul.setAttribute("aria-valuemin", min); rul.setAttribute("aria-valuemax", max); put(v0);
      rul.addEventListener("pointerdown", (e) => { e.preventDefault(); rul.setPointerCapture(e.pointerId); const sx = e.clientX, sv = parseFloat(n.value) || 0; let last = sv;
        rul.onpointermove = (ev) => { const v = put(sv + (ev.clientX - sx) / K(), true); if (v !== last && navigator.vibrate && (v % (step * 10)) === 0) navigator.vibrate(4); last = v; };
        rul.onpointerup = rul.onpointercancel = (ev) => { rul.onpointermove = null; if (ev.type === "pointerup" && Math.abs(ev.clientX - sx) < 4) { const r = rul.querySelector(".mtk").getBoundingClientRect(); if (r.width) put(min + ((ev.clientX - r.left) / r.width) * (max - min), true); } n.dispatchEvent(new Event("change", { bubbles: true })); }; });
      rul.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0; if (d) { e.preventDefault(); put((parseFloat(n.value) || 0) + d, true); } });
      n.addEventListener("input", (e) => { if (e.isTrusted) put(parseFloat(n.value) || 0); }); });
  }
  // short labels that fit under a button
  const SHORT = [[/what the client/i, "Label"], [/placeholder/i, "Hint"], [/sample/i, "Sample"], [/accent/i, "Accent"], [/max/i, "Max"], [/stay in place|stay/i, "Lock"], [/line break/i, "Lines"], [/fixed/i, "Fixed"], [/typograph/i, "Type"], [/opacity/i, "Opacity"], [/corner|round/i, "Corners"], [/fill/i, "Fill"], [/stroke|outline|border/i, "Outline"], [/shadow/i, "Shadow"], [/size/i, "Size"], [/position/i, "Position"], [/rotat/i, "Rotate"], [/remove background/i, "Cut out"], [/crop/i, "Crop"], [/fit/i, "Fit"]];
  const short = (n) => { for (const [r, v] of SHORT) if (r.test(n)) return v; return n.split(" ").slice(0, 2).join(" ").slice(0, 10); };
  function sections() { const P = $q("#props"); if (!P) return [];
    // a setting that is open in its panel still counts in its own place, so the buttons don't shift
    const kids = [...P.childNodes].map((n) => (held && n === held.ph ? held.el : n)).filter((n) => n.nodeType === 1);
    return kids.filter((el) => !/^(H2|H3|P|HR|SCRIPT)$/.test(el.tagName) && !el.classList.contains("note"))
      .map((el, i) => { let n = (el.querySelector("b,h3,legend,.st") || {}).textContent || "";
        if (!n) { const t = [...el.childNodes].find((c) => c.nodeType === 3 && c.textContent.trim()); n = t ? t.textContent : el.getAttribute("aria-label") || el.textContent; }
        n = n.replace(/\s+/g, " ").trim().split(/[—(:]/)[0].trim(); n = short(n) || "Option " + (i + 1); return { el, n }; }).filter((x) => x.el.querySelector("input,select,textarea,button"));
  }
  // the chosen setting is shown in the dock, borrowed from its panel and put back afterwards
  function giveBack() { if (held) { held.ph.isConnected ? held.ph.replaceWith(held.el) : held.el.remove(); held = null; } }
  let sheet = null;
  function sheetFor(title) { if (!sheet) { sheet = document.createElement("div"); sheet.className = "msheet cbp"; sheet.setAttribute("role", "dialog"); sheet.innerHTML = '<div class="msh"><b></b><button type="button" class="mx" aria-label="Done">' + IC.done + '</button></div><div class="msb"></div>'; document.body.append(sheet);
      sheet.querySelector(".mx").onclick = () => { openK = ""; lastKey = ""; paint(); }; }
    sheet.querySelector(".msh b").textContent = title; sheet.hidden = false; return sheet.querySelector(".msb"); }
  function closeSheet() { if (sheet) sheet.hidden = true; }
  function showIn(el, title) { giveBack(); const box = title ? sheetFor(title) : dock.querySelector(".mopt"); box.innerHTML = ""; if (!title) closeSheet(); if (!el) return;
    const ph = document.createComment("m"); el.before(ph); held = { el, ph }; box.append(el); sliders(el); }
  function showPanel(id, title) { // already showing this panel (e.g. a layer was just tapped): keep it open
    if (held && held.pid === id && held.el.isConnected) { if (title) sheetFor(title); return; }
    const p = $q(`.cbp[data-pid="${id}"] .cbpb`); if (!p || !p.firstElementChild) { giveBack(); return; } showIn(p.firstElementChild, title); if (held) held.pid = id; }

  const BLENDS = [["source-over", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["darken", "Darken"], ["lighten", "Lighten"], ["color-burn", "Colour burn"], ["color-dodge", "Colour dodge"], ["soft-light", "Soft light"], ["hard-light", "Hard light"], ["difference", "Difference"], ["exclusion", "Exclusion"], ["hue", "Hue"], ["saturation", "Saturation"], ["color", "Colour"], ["luminosity", "Luminosity"]];
  let many = false; // Layers: tap rows to pick several, then group them or blend them together
  const picked = () => (window.cbMS && cbMS.size ? [...cbMS] : (curSel() ? [curSel()] : []));
  const setBlend = (m) => { const I = picked(); T.boxes.forEach((b) => { if (I.includes(b.id)) { if (m === "source-over") delete b.blend; else b.blend = m; } }); dirty = true; const st = $q("#st"); if (st) st.textContent = "Unsaved changes"; render(); lastKey = ""; paint(); };
  function blendSheet() { const box = sheetFor("Blend mode"), cur = (curBox() || {}).blend || "source-over"; giveBack();
    box.innerHTML = `<div class="mbl">${BLENDS.map(([k, n]) => `<button type="button" data-bl="${k}" aria-pressed="${k === cur}">${n}</button>`).join("")}</div>`;
    box.onclick = (e) => { const x = e.target.closest("[data-bl]"); if (x) setBlend(x.dataset.bl); }; }
  // iPad / desktop: the arrange bar's Blend button opens the same list
  window.cbBlend = () => { blendSheet(); sheet._free = !on(); sheet.querySelector(".mx").onclick = () => { sheet.hidden = true; sheet._free = false; if (on()) { openK = ""; lastKey = ""; paint(); } }; };
  function build() { if (dock) return;
    head = document.createElement("div"); head.className = "mhead";
    head.innerHTML = `<div class="mrow"><button type="button" class="mp mx" data-mk="exit" aria-label="Exit to templates"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Exit</button><button type="button" class="mp sv" data-mk="save">Save</button></div>
      <div class="mrow"><div class="mpg"><button type="button" class="mi" data-mk="undo" aria-label="Undo">${IC.undo}</button><button type="button" class="mi" data-mk="redo" aria-label="Redo">${IC.redo}</button></div><span class="mmode"></span>
      <div class="mpg">${typeof T !== "undefined" && T && T.target && T.target.col === "posts" ? `<button type="button" class="mi" data-mk="notes" aria-label="Post notes"><svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/></svg></button>` : ""}<button type="button" class="mi" data-mk="eye" aria-label="Preview">${IC.eye}</button><button type="button" class="mi" data-mk="more" aria-label="More">${IC.more}</button></div></div>`;
    document.body.append(head);
    dock = document.createElement("div"); dock.className = "mdock";
    dock.innerHTML = `<div class="mcs" role="toolbar"></div><div class="mopt cbp" data-mopt="1"></div><nav class="mtabs" aria-label="Mode">${[["add", "Add"], ["edit", "Edit"], ["layers", "Layers"]].map(([k, n]) => `<button type="button" data-tab="${k}">${IC[k]}<span>${n}</span></button>`).join("")}</nav>`;
    document.body.append(dock);
    // tapping the open tab again folds the tools away to focus on the design; tapping any tab opens them again
    const focus = (on) => { H.classList.toggle("mfocus", on); lastH = -1; };
    document.addEventListener("click", (e) => { if (!on()) return; const tb = e.target.closest("[data-tab]"); if (tb && dock.contains(tb)) { if (tb.dataset.tab === tab && !H.classList.contains("mfocus")) { focus(true); openK = ""; lastKey = ""; paint(); return; } focus(false); tab = tb.dataset.tab; openK = ""; lastKey = ""; paint(); return; }
      const b = e.target.closest("[data-mk]"); if (!b || !(dock.contains(b) || head.contains(b))) return; const k = b.dataset.mk, T2 = window.cbTools || {};
      if (k === "exit") { // leave the editor; with unsaved changes, offer to save first
        const back = () => { const a = $q('.wstop [data-ws="back"]'); if (a) a.click(); };
        let unsaved = false; try { unsaved = !!dirty; } catch (x) {}
        if (!unsaved) return back();
        let dg = document.getElementById("mexit"); if (dg) dg.remove(); dg = document.createElement("dialog"); dg.id = "mexit"; dg.className = "mexit";
        dg.innerHTML = '<b>Save before leaving?</b><p>You have changes that aren’t saved.</p><button type="button" class="mp sv" data-x="save">Save &amp; exit</button><button type="button" class="mp" data-x="leave">Exit without saving</button><button type="button" class="mp" data-x="stay">Keep editing</button>';
        document.body.append(dg); dg.showModal();
        dg.onclick = async (ev) => { const x = ev.target.closest("[data-x]"); if (ev.target === dg) return dg.close(); if (!x) return; dg.close();
          if (x.dataset.x === "save") { const sb = $q("#t-save"); if (sb) sb.click(); for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 150)); let d = true; try { d = !!dirty; } catch (y) { d = false; } if (!d) break; } back(); }
          else if (x.dataset.x === "leave") { try { dirty = false; } catch (y) {} back(); } };
        return; }
      if (k === "save") { if (typeof T !== "undefined" && T && T.target && typeof saveToTarget === "function") return saveToTarget(); const s = $q("#t-save"); return s && s.click(); } // a design for a post or document saves back to it
      if (k === "notes") { if (typeof postNotes === "function") postNotes(); return; }
      if (k === "undo") return ed().undo && ed().undo(); if (k === "redo") return ed().redo && ed().redo();
      if (k === "eye") { const pv = $q('[data-view="preview"]'), ev = $q('[data-view="edit"]'), inPrev = pv && pv.getAttribute("aria-pressed") === "true"; const t = inPrev ? ev : pv; return t && t.click(); }
      if (k === "more") { const a = $q('.wstop [aria-label="Actions"]'); if (!a) return; a.click();
        // the real Actions button is hidden at the top left: open its menu right under the ⋯ instead
        const m = [...document.querySelectorAll(".pcpop")].pop(); if (m) { const r = b.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + "px"; m.style.top = r.bottom + 10 + "px"; } return; }
      if (k === "text") { const a = (window.cbAddBtns || {}).text; return a && a.click(); }
      if (k === "image") return window.cbAddImage && cbAddImage();
      if (k === "shapes" || k === "brush") return T2[k] && T2[k](b);
      if (k.startsWith("stk:")) { openK = ""; return window.cbAddSticker && cbAddSticker(k.slice(4)); }
      if (k === "blend") { openK = openK === "blend" ? "" : "blend"; lastKey = ""; return paint(); }
      if (k === "group") { ed().group && ed().group(); many = false; lastKey = ""; return paint(); }
      if (k === "ungroup") { ed().ungroup && ed().ungroup(); lastKey = ""; return paint(); }
      if (k === "many") { many = !many; window.cbShift = many; if (!many && window.cbMS) cbMS.clear(); H.classList.toggle("mmany", many); lastKey = ""; return paint(); }
      if (["dup", "up", "down", "lock", "del"].includes(k)) return ({ dup: () => ed().dup(), up: () => ed().order(1), down: () => ed().order(-1), lock: () => ed().lock(), del: () => ed().del() })[k]();
      openK = openK === k ? "" : k; lastKey = ""; paint();   // sticker, lib, colors, s:N toggle their option area
    });
  }
  function paint() { if (!dock) return; const b = curBox();
    if (b && lastSel !== b.id && tab === "add") { tab = "edit"; openK = ""; } if (!b && lastSel && tab === "edit") openK = ""; lastSel = b ? b.id : null;
    const S = b ? sections() : [], key = [tab, openK, many, picked().join(","), b ? b.type : "", b && b.group, S.map((s) => s.n).join("|")].join("/");
    head.querySelector(".mmode").textContent = tab === "add" ? "ADD" : tab === "layers" ? "LAYERS" : b ? "EDIT · " + String(b.label || b.type || "").toUpperCase().slice(0, 14) : "EDIT";
    dock.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.tab === tab && !H.classList.contains("mfocus"))));
    // the Properties panel redraws itself after some changes: if the open setting came from the old copy, show the new one
    const stale = held && !held.ph.isConnected && openK.startsWith("s:");
    if (key === lastKey && !stale) return; lastKey = key;
    let refocus = null; if (stale) { const a = document.activeElement; if (a && held.el.contains(a)) refocus = [...held.el.querySelectorAll("input,select,textarea")].indexOf(a); held.el.remove(); held = null; } const cs = dock.querySelector(".mcs"), box = dock.querySelector(".mopt");
    if (tab === "add") { cs.innerHTML = circ("text", "Text") + circ("image", "Image") + circ("sticker", "Sticker", 0, openK === "sticker") + circ("shapes", "Shape") + circ("brush", "Draw") + circ("lib", "Library", 0, openK === "lib");
      if (openK === "lib") showPanel("lib", "Library"); else { giveBack(); box.innerHTML = openK === "sticker" ? `<div class="msk">${Object.entries(window.IGSTK || {}).map(([k, [n, col]]) => `<button type="button" data-mk="stk:${k}" style="color:${col}">${n}</button>`).join("")}</div>` : '<p class="mhint">Tap something to add it, or tap the design to edit it</p>'; } }
    else if (tab === "edit") { if (!b) { cs.innerHTML = ""; giveBack(); box.innerHTML = '<p class="mhint">Tap a layer on the design to edit it</p>'; return; }
      cs.innerHTML = S.map((s, i) => circ("s:" + i, s.n, iconFor(s.n), openK === "s:" + i)).join("") + circ("colors", "Colour", IC.colors, openK === "colors") + circ("blend", "Blend", IC.blend, openK === "blend") + (b.group ? circ("ungroup", "Ungroup", IC.ungroup) : "") + '<i class="msep" aria-hidden="true"></i>' + circ("dup", "Copy", IC.dup) + circ("up", "Forward", IC.up) + circ("down", "Back", IC.down) + circ("lock", "Lock", IC.lock) + circ("del", "Delete", IC.del).replace('class="mc', 'class="mc dz');
      if (openK.startsWith("s:")) { const s = S[+openK.slice(2)]; showIn(s && s.el, s ? s.n : ""); if (refocus != null && refocus >= 0 && s) { const f = s.el.querySelectorAll("input,select,textarea")[refocus]; if (f) { f.focus(); try { const L = f.value.length; f.setSelectionRange(L, L); } catch (e) {} } } } else if (openK === "colors") showPanel("colors", "Colour"); else if (openK === "blend") blendSheet();
      else { giveBack(); box.innerHTML = ""; } }
    else { const n = picked().length; cs.innerHTML = circ("many", many ? "Done" : "Select", IC.many, many) + (n > 1 ? circ("group", "Group " + n, IC.group) : "") + (b && b.group ? circ("ungroup", "Ungroup", IC.ungroup) : "") + (n ? circ("blend", "Blend", IC.blend, openK === "blend") : "") + (n ? circ("dup", "Copy", IC.dup) + circ("del", "Delete", IC.del) : "");
      showPanel("layers"); if (openK === "blend") blendSheet(); }
    if (!(openK.startsWith("s:") || openK === "colors" || openK === "lib" || openK === "blend")) closeSheet();
  }
  function tick() { const o = on(); if (H.classList.contains("mob") !== o) H.classList.toggle("mob", o);
    if (!o) { giveBack(); if (!(sheet && sheet._free)) closeSheet(); if (dock) dock.hidden = head.hidden = true; return; }
    build(); dock.hidden = head.hidden = false; paint(); if (held) sliders(held.el);
    const tbs = dock.querySelector(".mtabs"); if (tbs) { const th = Math.round(innerHeight - tbs.getBoundingClientRect().top + 10); if (th > 40 && th !== lastT) { lastT = th; H.style.setProperty("--mtabs", th + "px"); } }
    let hgt = Math.round(dock.offsetHeight);
    // a settings panel covers the lower screen: the artboard shrinks to fit the space above it
    if (sheet && !sheet.hidden && sheet.offsetHeight && !H.classList.contains("mfocus")) hgt = Math.max(hgt, Math.round(innerHeight - sheet.getBoundingClientRect().top)); if (hgt && Math.abs(hgt - lastH) > 6) { lastH = hgt; H.style.setProperty("--mdock", hgt + "px"); typeof fitStage === "function" && requestAnimationFrame(() => fitStage()); } }
  let lastH = 0, lastT = 0;
  setInterval(() => { if (!document.hidden) tick(); }, 300); PH.addEventListener("change", tick);

  const st = document.createElement("style"); st.textContent = `
html.mob .wstop,html.mob .pctools,html.mob .pcside,html.mob .cbsb,html.mob .cbdock,html.mob .cbp.fl{visibility:hidden!important;pointer-events:none!important}
html.mob .wstop{height:0!important;min-height:0!important;overflow:hidden;border:0!important;padding:0!important}
html.mob .ed{grid-template-rows:0 minmax(0,1fr)!important;background:#1c1816!important}
html.mob .stagewrap{padding:calc(118px + env(safe-area-inset-top)) 14px calc(var(--mdock,290px) + 12px)!important;place-items:center!important;background:#1c1816!important}
.mhead,.mdock{display:none}.mopt.cbp{all:unset;display:block;max-height:32vh;overflow:auto}
html.mob .mhead{display:grid;gap:10px;position:fixed;left:0;right:0;top:0;z-index:330;padding:calc(10px + env(safe-area-inset-top)) 14px 8px;background:linear-gradient(#1c1816 70%,#1c181600)}
.mrow{display:flex;align-items:center;justify-content:space-between}.mmode{color:#a39890;font:600 13px Inter,system-ui,sans-serif;letter-spacing:.06em;text-align:center;flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 8px}
.mp{all:unset;cursor:pointer;padding:9px 18px;border-radius:999px;background:#2e2826;color:#f4ece2;font:700 15px Inter,system-ui,sans-serif;box-shadow:inset 0 0 0 1px #ffffff14}.mp.sv{background:#ba132f;color:#fff}
.mpg{display:flex;background:#2e2826;border-radius:999px;box-shadow:inset 0 0 0 1px #ffffff14}.mi{all:unset;cursor:pointer;width:46px;height:40px;display:grid;place-items:center;color:#f4ece2}.mi svg{width:21px;height:21px}
html.mob .mdock{display:grid;gap:12px;position:fixed;left:0;right:0;bottom:0;z-index:330;padding:12px 14px calc(22px + env(safe-area-inset-bottom));background:#1c1816;border-top:1px solid #ffffff12}
.mcs{display:flex;flex-wrap:nowrap;justify-content:safe center;gap:10px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;padding:2px 6px 8px;margin:0 -14px;padding-inline:14px;scroll-snap-type:x proximity}.mcs::-webkit-scrollbar{display:none}.mc{flex:none;scroll-snap-align:start}.mcs:empty{display:none}
.mc{all:unset;cursor:pointer;display:grid;justify-items:center;gap:5px;width:62px}.mci{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;background:#2e2826;color:#f4ece2;box-shadow:inset 0 0 0 1.5px #ffffff22}.mci svg{width:22px;height:22px}
.mcl{color:#a39890;font:600 11px Inter,system-ui,sans-serif;max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mc.on .mci{background:#f4ece2;color:#14100f}.mc.on .mcl{color:#f4ece2}
.mopt{max-height:30vh;overflow:auto;overscroll-behavior:contain;color:#f4ece2;font:14px Inter,system-ui,sans-serif}.mopt:empty{display:none}.mopt label{display:grid;gap:8px;color:#d8cec6}.mopt .note{color:#a39890}
.mopt input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=number]),.mopt select,.mopt textarea{width:100%;box-sizing:border-box;font-size:16px;background:#2e2826;color:#f4ece2;border:1px solid #ffffff22;border-radius:10px;padding:9px 11px}
.mopt .cbcol{background:none!important;color:#f4ece2}
.mopt .cblay{position:static!important;inset:auto!important;width:auto!important;max-height:none!important;box-shadow:none!important;border-radius:0!important;background:none!important;transform:none!important;display:block!important}
.mopt .cblh{display:none!important}.mopt .cbll{padding:0;overflow:visible}
.mopt .cbr{background:transparent!important;border-radius:4px;margin-bottom:6px;min-height:46px}.mopt .cbrc{background:#2e2826!important;color:#f4ece2!important;min-height:46px;border-radius:4px}.mopt .cbr.on .cbrc{background:#f4ece2!important;color:#14100f!important}.mopt .cbr:not(.sw):not(.swiping) .cbra{visibility:hidden}
.mopt .cbr *{color:inherit}.mopt b,.mopt h3,.mopt h4,.mopt strong,.mopt legend,.mopt .st{color:#f4ece2!important}.mopt .seg button{color:#f4ece2}.mopt .cbcol .lbl,.mopt .cbcol .note{color:#a39890}
.mhint{margin:2px 0;text-align:center;color:#a39890;font-size:13px}

.msl{-webkit-appearance:none;appearance:none;width:100%;height:34px;margin:0;background:repeating-linear-gradient(90deg,#6d635d 0 1.5px,transparent 1.5px 9px) center/100% 16px no-repeat;outline:none;touch-action:pan-y}
.msl::-webkit-slider-thumb{-webkit-appearance:none;width:5px;height:34px;border-radius:3px;background:#ff3b5c;box-shadow:0 0 0 3px #1c1816}.msl::-moz-range-thumb{width:5px;height:34px;border:0;border-radius:3px;background:#ff3b5c}
.mqk{display:flex;justify-content:center;gap:10px}.mqk button{all:unset;cursor:pointer;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:#2e2826;color:#f4ece2}.mqk svg{width:20px;height:20px}.mqk .dan{color:#ff8a8a}
.msk{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.msk button{all:unset;cursor:pointer;background:#fff;border-radius:12px;padding:8px 13px;font:700 14px -apple-system,Inter,sans-serif}
.mtabs{justify-self:center;display:flex;gap:4px;padding:6px 10px;background:#2e2826;border-radius:999px;box-shadow:inset 0 0 0 1px #ffffff14,0 8px 24px #0006}
.mtabs button{all:unset;cursor:pointer;display:grid;justify-items:center;gap:3px;width:74px;padding:6px 0;color:#7d726b;font:600 12px Inter,system-ui,sans-serif}.mtabs svg{width:22px;height:22px}.mtabs [aria-pressed=true]{color:#f4ece2}
html.mob .pcpop{max-width:calc(100vw - 16px);z-index:400}.msep{flex:none;width:2px;align-self:stretch;margin:6px 4px 22px;background:#f4ece233;border-radius:1px}html.mob .mc .mci{margin-right:4px}html.mob .mcs{padding-bottom:10px}html.mob .mc.dz .mci{border-color:#ff8a8a;color:#ff8a8a}.mbl{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.mbl button{all:unset;cursor:pointer;padding:11px 12px;border:2px solid #14100f;border-radius:3px;background:#fff;font:600 14px Inter,system-ui,sans-serif}.mbl [aria-pressed=true]{background:#14100f;color:#fff;box-shadow:3px 3px 0 #ba132f}
html.mob.mfocus .mcs,html.mob.mfocus .mopt,html.mob.mfocus .msheet{display:none!important}.mqi{display:grid;justify-items:center;gap:6px}.mqi small{color:#a39890;font:700 10px "Space Mono",ui-monospace,monospace;text-transform:uppercase;letter-spacing:.04em}
.mp.mx{display:inline-flex;align-items:center;gap:4px;padding-left:10px}.mp.mx svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.mexit{border:2px solid #14100f;border-radius:4px;box-shadow:6px 6px 0 #ba132f;padding:18px;width:min(320px,calc(100vw - 40px));background:#fbf8f5;color:#14100f;font:14px Inter,system-ui,sans-serif;display:grid;gap:10px}.mexit:not([open]){display:none}.mexit b{font-size:17px}.mexit p{margin:0 0 4px;color:#5c514c}.mexit .mp{justify-content:center;width:100%;box-sizing:border-box}.mexit::backdrop{background:#14100f99}
.msheet{all:unset;position:fixed;left:0;right:0;bottom:var(--mtabs,96px);z-index:340;display:flex;flex-direction:column;max-height:40vh;background:#fbf8f5;color:#14100f;border-top:2px solid #14100f;box-shadow:0 -6px 0 #ba132f;padding-bottom:14px;font:14px Inter,system-ui,sans-serif}.msheet[hidden]{display:none}
.msh{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 8px}.msh b{font:700 13px "Space Mono",ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase}
.mx{all:unset;cursor:pointer;width:42px;height:42px;display:grid;place-items:center;background:#14100f;color:#fff;border-radius:3px;box-shadow:3px 3px 0 #ba132f}.mx svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2}
.msb{overflow:auto;overscroll-behavior:contain;padding:4px 16px 8px;display:grid;gap:14px}.msb label{display:grid;gap:8px;font-weight:600;color:#3a322f}.msb .note{color:#7d726b;font-weight:400}
.msb input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=number]),.msb select,.msb textarea{width:100%;box-sizing:border-box;font-size:16px;background:#fff;color:#14100f;border:2px solid #14100f;border-radius:3px;padding:9px 11px}
.msb .cblay,.msb .cbcol{position:static!important;box-shadow:none!important;background:none!important;width:auto!important;max-height:none!important}
.mslw{display:grid;gap:6px;width:100%}.mslt{display:flex;align-items:center;justify-content:space-between;gap:10px}.mslt span{font-weight:600;color:#3a322f}
.mslt input[type=number]{all:unset;width:74px;text-align:center;background:#fff;border:2px solid #14100f;border-radius:3px;box-shadow:3px 3px 0 #ba132f;padding:6px 4px;font:700 15px "Space Mono",ui-monospace,monospace;color:#14100f}
.mrul{position:relative;height:58px;touch-action:none;cursor:ew-resize;--f:0%}
.mtk{position:absolute;left:14px;right:14px;top:6px;height:30px;display:flex;justify-content:space-between;align-items:center}
.mtk s{display:block;width:1.5px;height:45%;background:#b9b0a8;text-decoration:none}.mtk s:nth-child(5n+1){width:2px;height:80%;background:#14100f}
.mtk s:first-child,.mtk s:last-child{width:4px;height:100%;background:#14100f}
.mfl{position:absolute;left:14px;top:19px;height:4px;width:calc((100% - 28px) * var(--fr,0));background:#ba132f;opacity:.35}
.mnd{position:absolute;left:calc(14px + (100% - 28px) * var(--fr,0));top:0;height:42px;width:5px;margin-left:-2.5px;background:#ba132f;border-radius:1px;box-shadow:2px 2px 0 #14100f}
.mmn,.mmx{position:absolute;bottom:0;font:700 11px "Space Mono",ui-monospace,monospace;font-style:normal;color:#6e625c;letter-spacing:.04em}.mmn{left:6px}.mmx{right:6px}
.mmn::before{content:"MIN ";opacity:.6}.mmx::before{content:"MAX ";opacity:.6}
.mrul.atmin .mmn,.mrul.atmax .mmx{color:#ba132f}
.mrul:focus-visible{outline:2px solid #ba132f;outline-offset:2px}
html.mob .msheet .cbr{background:#fff!important;color:#14100f!important;border:2px solid #14100f}
/* brand: squares with a hard shadow */
html.mob .mp{border-radius:3px;border:2px solid #f4ece2;box-shadow:4px 4px 0 #f4ece2;font:700 13px "Space Mono",ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;padding:8px 14px}
html.mob .mp.sv{background:#ba132f;border-color:#f4ece2;box-shadow:4px 4px 0 #f4ece2}html.mob .mc.on .mci{box-shadow:4px 4px 0 #ba132f!important}
html.mob .mp:active,html.mob .mpg .mi:active,html.mob .mc:active .mci,html.mob .mqk button:active,html.mob .mtabs button:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #f4ece2}
html.mob .mpg{border-radius:3px;border:2px solid #f4ece2;box-shadow:4px 4px 0 #f4ece2;overflow:visible}html.mob .mpg .mi+.mi{border-left:2px solid #f4ece233}
html.mob .mmode{font:700 12px "Space Mono",ui-monospace,monospace;letter-spacing:.1em}
html.mob .mci{border-radius:50%;border:2px solid #f4ece2;box-shadow:4px 4px 0 #f4ece2;width:50px;height:50px}
html.mob .mc.on .mci{background:#f4ece2;color:#14100f;box-shadow:4px 4px 0 #f4ece2;border-color:#f4ece2}
html.mob .mcl{white-space:normal;max-width:70px;line-height:1.25;text-align:center;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font:700 10px "Space Mono",ui-monospace,monospace;letter-spacing:.04em;text-transform:uppercase;margin-top:3px}
html.mob .mqk button{border-radius:50%;border:2px solid #f4ece2;box-shadow:3px 3px 0 #f4ece2}html.mob .mqk .dan{border-color:#ff8a8a}
html.mob .mtabs{border-radius:4px;border:2px solid #f4ece2;box-shadow:5px 5px 0 #f4ece2;padding:4px 6px;gap:0}
html.mob .mtabs button{font:700 11px "Space Mono",ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;border-radius:2px}html.mob .mtabs [aria-pressed=true]{background:#f4ece2;color:#14100f}
html.mob .msk button{border-radius:3px;border:2px solid #14100f;box-shadow:3px 3px 0 #f4ece2}
html.mob .mopt input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=number]),html.mob .mopt select,html.mob .mopt textarea{border-radius:3px;border:2px solid #f4ece255}
html.mob .msl::-webkit-slider-thumb{border-radius:1px;background:#ba132f;box-shadow:2px 2px 0 #f4ece2}`;
  document.head.append(st);
})();
