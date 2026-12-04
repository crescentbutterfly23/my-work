/* Video builder: Effects panel, like Premiere's Effects + Effect Controls.
   Effects tab: folders by kind, search, click to apply to the selected clip or layer (or the whole video when nothing is selected).
   Effect Controls tab: every effect on the selection with its slider, and × to take it off. Uses the page's P, sel, mark, draw, paintProps. */
(() => {
  const N = (key, name, min, max, def, o = {}) => ({ key, name, min, max, def, ...o }), T = (key, name, o = {}) => ({ key, name, toggle: true, ...o });
  const FX = [
    ["Presets", null],
    ["Adjust", [N("bright", "Brightness", -100, 100, 20), N("contrast", "Contrast", -100, 100, 20), N("invert", "Invert", 0, 100, 100), N("opac", "Opacity", 0, 100, 70, { unit: "%" })]],
    ["Blur & Sharpen", [N("blur", "Gaussian blur", 0, 40, 6, { unit: "px" }), N("sharp", "Sharpen", 0, 100, 50)]],
    ["Color Correction", [N("sat", "Saturation", -100, 100, 30), N("hue", "Hue", -180, 180, 30, { unit: "°" }), N("temp", "Temperature", -100, 100, 40, { frame: 1, hint: "warm ↔ cool" }), N("tint", "Tint", 0, 100, 40, { frame: 1, color: "tintColor" }), N("gray", "Black & white", 0, 100, 100), N("sepia", "Sepia", 0, 100, 60)]],
    ["Distort", [T("flip", "Flip horizontal", { frame: 1 }), T("mirror", "Mirror", { frame: 1 })]],
    ["Generate", [N("leak", "Light leak", 0, 100, 60, { frame: 1 })]],
    ["Keying", [{ key: "key", name: "Green screen", clipOnly: 1, act: (c) => { c.key = c.key || { color: "#00ff00", tol: 35, soft: 20 }; } }]],
    ["Lights & Glows", [N("glow", "Glow", 0, 100, 40)]],
    ["Noise & Grain", [N("grain", "Film grain", 0, 100, 35, { frame: 1 })]],
    ["Perspective", [T("shadow", "Drop shadow", { layerOnly: 1 })]],
    ["Stylize", [N("vignette", "Vignette", 0, 100, 45, { frame: 1 }), N("rgb", "RGB split", 0, 100, 30, { frame: 1 }), N("pixel", "Pixelate", 0, 100, 30, { frame: 1 }), N("poster", "Posterize", 0, 100, 50)]],
    ["Time", [{ key: "speed2", name: "Speed up 2×", clipOnly: 1, act: (c) => { c.speed = 2; } }, { key: "speed05", name: "Slow motion ½×", clipOnly: 1, act: (c) => { c.speed = .5; } }, { key: "speed1", name: "Normal speed", clipOnly: 1, act: (c) => { delete c.speed; } }]],
    ["Transform", [{ key: "zoom", name: "Zoom", clipOnly: 1, prop: 1, min: 1, max: 3, def: 1.2, step: .01, unit: "×" }]],
    ["Video Transitions", "trans"]];
  const ALL = FX.flatMap(([, l]) => Array.isArray(l) ? l : []);
  const ICON = '<svg viewBox="0 0 20 20"><path d="M3 6h5l2 2h7v8H3z"/></svg>', FXI = '<svg viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="2"/><path d="M7 13l2-6 2 6M7.7 11h2.6M13 7v6"/></svg>';
  let tab = "fx", q = "", open = new Set(["Adjust", "Color Correction"]);
  function target() { const L = P && P.layers.find((l) => l.id === sel), C = P && P.clips.find((c) => c.id === sel);
    if (L) return { kind: "layer", L, fx: () => (L.fx = L.fx || {}), label: L.type === "text" ? (L.text || "Text").split("\n")[0] : L.name || L.type };
    if (C) return { kind: "clip", C, fx: () => (C.fx = C.fx || {}), label: C.name || "Clip" };
    return P ? { kind: "video", fx: () => (P.grade = P.grade || {}), label: "Whole video" } : null; }
  const allowed = (e, tg) => !tg ? false : e.clipOnly ? tg.kind === "clip" : e.layerOnly ? tg.kind === "layer" : e.frame ? tg.kind !== "layer" : true;
  const why = (e) => e.clipOnly ? "Select a clip" : e.layerOnly ? "Select a layer" : e.frame ? "Clips & whole video" : "";
  function changed() { mark(); paintTL(); paintProps(); draw(); paint(); }
  function apply(e, tg) { const fx = tg.fx();
    if (e.act) { e.act(tg.C); changed(); return; }
    if (e.prop) { tg.C.zoom = e.def; tab = "ctl"; changed(); return; }
    if (e.toggle) fx[e.key] = 1; else fx[e.key] = fx[e.key] ? fx[e.key] : e.def;
    if (e.key === "glow" && tg.kind !== "layer") fx.glowAll = 1; if (e.color && !fx[e.color]) fx[e.color] = "#ba132f"; tab = "ctl"; changed(); }
  function paint() { const box = document.getElementById("fxBox"); if (!box || box.hidden) return; const tg = target(), ql = q.trim().toLowerCase();
    const head = `<div class="ah"><b>${tab === "fx" ? "Effects" : "Effect Controls"}</b><button type="button" class="ax" data-x aria-label="Close">✕</button></div>
      <div class="af"><div class="spd" role="tablist" style="grid-template-columns:1fr 1fr"><button type="button" role="tab" data-tab="fx" aria-pressed="${tab === "fx"}">Effects</button><button type="button" role="tab" data-tab="ctl" aria-pressed="${tab === "ctl"}">Effect Controls</button></div>
      ${tab === "fx" ? `<input type="search" placeholder="Search effects" aria-label="Search effects" value="${esc(q)}">` : ""}<p class="an" style="padding:0">Applies to: <b>${esc(tg ? tg.label : "—")}</b></p></div>`;
    let body = "";
    if (tab === "fx") {
      body = FX.map(([cat, list]) => {
        const isOpen = ql || open.has(cat);
        let items = [];
        if (cat === "Presets") items = Object.keys(LOOKS).filter((k) => k).map((k) => ({ look: k, name: k[0].toUpperCase() + k.slice(1) + " look" }));
        else if (list === "trans") items = [{ trans: 1, name: "Open transitions…" }];
        else items = list;
        items = items.filter((e) => !ql || e.name.toLowerCase().includes(ql) || cat.toLowerCase().includes(ql)); if (!items.length) return "";
        return `<button type="button" class="ai fold" data-cat="${esc(cat)}" aria-expanded="${!!isOpen}">${isOpen ? "▾" : "▸"} ${ICON}${esc(cat)}<span class="tg">${items.length}</span></button>${isOpen ? items.map((e) => {
          const ok = e.look || e.trans ? !!tg : allowed(e, tg), on = tg && !e.look && !e.trans && (e.act ? false : e.prop ? !!(tg.C && tg.C.zoom) : !!(tg.fx()[e.key]));
          return `<button type="button" class="ai sub" data-e="${esc(e.key || e.look || "trans")}" data-k="${e.look ? "look" : e.trans ? "trans" : "fx"}" aria-pressed="${!!on}"${ok ? "" : " disabled"}>${FXI}${esc(e.name)}<span class="tg">${ok ? "" : why(e)}</span></button>`; }).join("") : ""}`; }).join("") || '<p class="an">No effects match.</p>';
    } else if (tg) {
      const fx = tg.kind === "layer" ? tg.L.fx || {} : tg.kind === "clip" ? tg.C.fx || {} : P.grade || {}, rows = [];
      for (const k of Object.keys(fx)) { const e = ALL.find((x) => x.key === k); if (!e) continue;
        rows.push(`<div class="ec"><div class="eh"><b>${FXI}${esc(e.name)}</b><button type="button" class="ax" data-rm="${k}" aria-label="Remove ${esc(e.name)}" title="Remove">✕</button></div>${e.toggle ? `<p class="an" style="padding:0">On</p>` : `<label class="er"><input type="range" min="${e.min}" max="${e.max}" step="${e.step || 1}" data-v="${k}" value="${fx[k]}"><output>${Math.round(fx[k])}${e.unit || ""}</output></label>`}${e.color ? `<label class="er"><span>Colour</span><input type="color" data-c="${e.color}" value="${fx[e.color] || "#ba132f"}"></label>` : ""}${e.hint ? `<p class="an" style="padding:0">${e.hint}</p>` : ""}</div>`); }
      if (tg.C && tg.C.zoom) rows.push(`<div class="ec"><div class="eh"><b>${FXI}Zoom</b><button type="button" class="ax" data-rmz aria-label="Remove zoom">✕</button></div><label class="er"><input type="range" min="1" max="3" step=".01" data-z value="${tg.C.zoom}"><output>${(+tg.C.zoom).toFixed(2)}×</output></label></div>`);
      if (tg.C && tg.C.speed) rows.push(`<div class="ec"><div class="eh"><b>${FXI}Speed ${tg.C.speed}×</b><button type="button" class="ax" data-rms aria-label="Normal speed">✕</button></div></div>`);
      if (tg.C && tg.C.key) rows.push(`<div class="ec"><div class="eh"><b>${FXI}Green screen</b><button type="button" class="ax" data-rmk aria-label="Remove green screen">✕</button></div><p class="an" style="padding:0">Fine-tune it in the clip settings on the right.</p></div>`);
      body = rows.length ? rows.join("") + `<p style="padding:6px 14px"><button type="button" class="btn sm" data-reset>Remove all effects</button></p>` : '<p class="an">No effects yet. Pick one on the Effects tab.</p>';
    } else body = '<p class="an">Open a project first.</p>';
    box.innerHTML = head + `<div class="al">${body}</div>`;
    box.querySelector("[data-x]").onclick = () => toggle(false);
    box.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { tab = b.dataset.tab; paint(); });
    const si = box.querySelector("input[type=search]"); if (si) si.oninput = () => { q = si.value; const p0 = si.selectionStart; paint(); const n = box.querySelector("input[type=search]"); n.focus(); n.setSelectionRange(p0, p0); };
    box.querySelectorAll("[data-cat]").forEach((b) => b.onclick = () => { const c = b.dataset.cat; open.has(c) ? open.delete(c) : open.add(c); paint(); });
    box.querySelectorAll(".sub:not([disabled])").forEach((b) => b.onclick = () => { const k = b.dataset.k, id = b.dataset.e; if (!tg) return;
      if (k === "look") { Object.assign(tg.fx(), LOOKS[id]); tab = "ctl"; changed(); return; }
      if (k === "trans") { toggle(false); aCat = "trans"; toggleAnim(true); return; }
      apply(ALL.find((x) => x.key === id), tg); });
    const fxo = tg && (tg.kind === "layer" ? tg.L.fx : tg.kind === "clip" ? tg.C.fx : P.grade);
    box.querySelectorAll("[data-v]").forEach((r) => r.oninput = () => { fxo[r.dataset.v] = +r.value; const e = ALL.find((x) => x.key === r.dataset.v); r.nextElementSibling.textContent = Math.round(+r.value) + (e.unit || ""); mark(); draw(); });
    box.querySelectorAll("[data-v]").forEach((r) => r.onchange = () => paintProps());
    box.querySelectorAll("[data-c]").forEach((r) => r.oninput = () => { fxo[r.dataset.c] = r.value; mark(); draw(); });
    box.querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => { const k = b.dataset.rm; delete fxo[k]; if (k === "glow") delete fxo.glowAll; if (k === "tint") delete fxo.tintColor; changed(); });
    const z = box.querySelector("[data-z]"); if (z) z.oninput = () => { tg.C.zoom = +z.value; z.nextElementSibling.textContent = (+z.value).toFixed(2) + "×"; mark(); draw(); };
    const rz = box.querySelector("[data-rmz]"); if (rz) rz.onclick = () => { delete tg.C.zoom; changed(); };
    const rs = box.querySelector("[data-rms]"); if (rs) rs.onclick = () => { delete tg.C.speed; changed(); };
    const rk = box.querySelector("[data-rmk]"); if (rk) rk.onclick = () => { delete tg.C.key; changed(); };
    const rr = box.querySelector("[data-reset]"); if (rr) rr.onclick = () => { if (tg.kind === "layer") delete tg.L.fx; else if (tg.kind === "clip") { delete tg.C.fx; delete tg.C.zoom; delete tg.C.key; delete tg.C.speed; } else delete P.grade; changed(); }; }
  function toggle(on) { const box = document.getElementById("fxBox"), btn = document.getElementById("fxBtn"); if (on == null) on = box.hidden; box.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if (!on) return;
    ["assetsBox", "animBox"].forEach((id) => { const b = document.getElementById(id); if (b) b.hidden = true; }); ["assetsBtn", "animBtn"].forEach((id) => { const b = document.getElementById(id); if (b) b.setAttribute("aria-expanded", "false"); });
    const tl = document.querySelector(".tl"); box.style.bottom = innerWidth > 700 && tl ? Math.max(0, innerHeight - tl.getBoundingClientRect().top) + "px" : ""; paint(); const s = box.querySelector("input[type=search]"); if (s) s.focus(); }
  function setup() {
    const st = document.createElement("style"); st.textContent = `.anp .fold{font-weight:600}.anp .sub{padding-left:40px}.anp .ec{margin:8px 12px;padding:10px;border:1px solid #f4ece222;border-radius:10px;display:grid;gap:6px}.anp .eh{display:flex;align-items:center;justify-content:space-between}.anp .eh b{display:flex;gap:8px;align-items:center;font:600 14px Inter,sans-serif}.anp .eh svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6}
.anp .er{display:grid;grid-template-columns:1fr 48px;gap:8px;align-items:center;font:12px Inter,sans-serif}.anp .er output{text-align:right;font:600 12px Inter,sans-serif}.anp .er input[type=color]{width:48px;height:28px;padding:0;border:1px solid #f4ece233;background:none}`;
    document.head.append(st);
    const box = document.createElement("div"); box.id = "fxBox"; box.className = "adrw anp"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Effects"); document.getElementById("animBox").after(box);
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); toggle(false); document.getElementById("fxBtn").focus(); } });
    const btn = document.createElement("button"); btn.className = "btn"; btn.id = "fxBtn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.title = "Effects (E)"; btn.setAttribute("aria-label", "Effects");
    btn.innerHTML = '<svg viewBox="0 0 20 20"><path d="M10 2l1.8 4.6L16.5 7l-3.6 3.1 1.1 4.8L10 12.4 6 14.9l1.1-4.8L3.5 7l4.7-.4z"/></svg>Effects'; btn.onclick = () => toggle();
    const anim = document.getElementById("animBtn"); anim.after(btn);
    // keep the other drawers from staying open underneath
    ["animBtn", "assetsBtn"].forEach((id) => document.getElementById(id).addEventListener("click", () => { if (!box.hidden) toggle(false); }, true));
    addEventListener("keydown", (e) => { if (e.target.closest("input,textarea,select") || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key.toLowerCase() === "e") { e.preventDefault(); toggle(); } });
    // follow the selection like Premiere's Effect Controls
    const pp = window.paintProps; window.paintProps = paintProps = function () { pp.apply(this, arguments); if (!box.hidden && !box.contains(document.activeElement)) paint(); };
  }
  if (document.getElementById("animBtn")) setup(); else addEventListener("DOMContentLoaded", setup);
})();
