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
    } else if (tg) { body = ctlHTML(tg);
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
    if (tab === "ctl" && tg) bindCtl(box, tg); }
  /* Effect Controls, like Premiere: fixed sections (Motion, Opacity, Time, Audio) then each applied effect.
     Every property: stopwatch (keyframes, layers), blue number you can drag or type, reset arrow. Each effect: fx switch to turn it off without losing it. */
  const SW = '<svg viewBox="0 0 20 20"><circle cx="10" cy="11" r="6"/><path d="M10 11V8M8 3h4M15 5l1.5-1.5"/></svg>', RS = '<svg viewBox="0 0 20 20"><path d="M5 8a6 6 0 1 1 1 6M5 3v5h5"/></svg>';
  const BLENDS = [["", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["darken", "Darken"], ["lighten", "Lighten"], ["color-dodge", "Color dodge"], ["color-burn", "Color burn"], ["hard-light", "Hard light"], ["soft-light", "Soft light"], ["difference", "Difference"], ["luminosity", "Luminosity"]];
  const del0 = (o, k, v, d) => { if (v === d || v == null || Number.isNaN(v)) delete o[k]; else o[k] = v; };
  function props(tg) { const R = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
    if (tg.kind === "clip") { const c = tg.C, cr = () => (c.crop = c.crop || {}), crSet = (k) => (v) => { cr()[k] = Math.max(0, Math.min(90, v)); if (!c.crop[k]) delete c.crop[k]; if (!Object.keys(c.crop).length) delete c.crop; };
      const S = [["Motion", [
        { n: "Position", v: [["X", () => R((c.px || 0) * 1080), (v) => del0(c, "px", v / 1080, 0)], ["Y", () => R((c.py || 0) * 1920), (v) => del0(c, "py", v / 1920, 0)]], reset: () => { delete c.px; delete c.py; } },
        { n: "Scale", u: "%", v: [["", () => R((c.zoom || 1) * 100), (v) => del0(c, "zoom", Math.max(.1, v / 100), 1)]], reset: () => delete c.zoom },
        { n: "Scale Width", u: "%", v: [["", () => R(c.sw ?? 100), (v) => del0(c, "sw", Math.max(5, v), 100)]], reset: () => delete c.sw },
        { n: "Rotation", u: "°", v: [["", () => R(c.rot || 0), (v) => del0(c, "rot", v, 0)]], reset: () => delete c.rot },
        ...[["l", "Crop Left"], ["t", "Crop Top"], ["r", "Crop Right"], ["b", "Crop Bottom"]].map(([k, n]) => ({ n, u: "%", v: [["", () => R((c.crop && c.crop[k]) || 0), crSet(k)]], reset: () => crSet(k)(0) }))]],
        ["Opacity", [{ n: "Opacity", u: "%", v: [["", () => R((c.fx && c.fx.opac) ?? 100), (v) => { c.fx = c.fx || {}; del0(c.fx, "opac", Math.max(0, Math.min(100, v)), 100); }]], reset: () => { if (c.fx) delete c.fx.opac; } }]],
        ["Time Remapping", [{ n: "Speed", u: "%", v: [["", () => R((c.speed || 1) * 100), (v) => del0(c, "speed", Math.max(10, Math.min(1000, v)) / 100, 1)]], reset: () => delete c.speed }]]];
      if (c.kind === "video") S.push(["Audio", [{ n: "Volume", u: "%", v: [["", () => R((c.vol ?? 1) * 100), (v) => del0(c, "vol", Math.max(0, Math.min(200, v)) / 100, 1)]], reset: () => delete c.vol },
        { n: "Fade in", u: "s", v: [["", () => R(+c.afIn || 0), (v) => del0(c, "afIn", Math.max(0, v), 0)]], reset: () => delete c.afIn },
        { n: "Fade out", u: "s", v: [["", () => R(+c.afOut || 0), (v) => del0(c, "afOut", Math.max(0, v), 0)]], reset: () => delete c.afOut },
        { n: "Mute", chk: [() => !!c.mute, (b) => del0(c, "mute", b || undefined, undefined)], reset: () => delete c.mute }]]);
      return S; }
    if (tg.kind === "layer") { const L = tg.L;
      return [["Motion", [
        { n: "Position", sw: "x", v: [["X", () => R(L.x * 1080), (v) => { L.x = v / 1080; }], ["Y", () => R(L.y * 1920), (v) => { L.y = v / 1920; }]], reset: () => { L.x = .5; L.y = .5; } },
        ...(L.type === "text" ? [{ n: "Font size", u: "px", v: [["", () => R(L.size), (v) => { L.size = Math.max(6, v); }]] }] : [{ n: "Width", u: "%", v: [["", () => R(L.w * 100), (v) => { L.w = Math.max(.01, v / 100); }]] }]),
        { n: "Scale", sw: "s", u: "%", note: "Animate it with the stopwatch", v: [] },
        { n: "Rotation", sw: "r", u: "°", v: [["", () => R(L.rot || 0), (v) => del0(L, "rot", v, 0)]], reset: () => delete L.rot }]],
        ["Opacity", [{ n: "Opacity", sw: "o", u: "%", v: [["", () => R((L.opacity ?? 1) * 100), (v) => del0(L, "opacity", Math.max(0, Math.min(100, v)) / 100, 1)]], reset: () => delete L.opacity },
          { n: "Blend Mode", sel: [BLENDS, () => L.blend || "", (v) => del0(L, "blend", v || undefined, undefined)], reset: () => delete L.blend }]],
        ["Time", [{ n: "Starts", u: "s", v: [["", () => R(L.start, 2), (v) => { L.start = Math.max(0, Math.min(L.end - .1, v)); }]] }, { n: "Ends", u: "s", v: [["", () => R(L.end, 2), (v) => { L.end = Math.max(L.start + .1, v); }]] },
          { n: "Comes in over", u: "s", v: [["", () => R(L.din || .6, 2), (v) => del0(L, "din", Math.max(.05, Math.min(5, v)), .6)]], reset: () => delete L.din }, { n: "Goes out over", u: "s", v: [["", () => R(L.dout || .35, 2), (v) => del0(L, "dout", Math.max(.05, Math.min(5, v)), .35)]], reset: () => delete L.dout }]]]; }
    return []; }
  const offOf = (tg) => tg.kind === "layer" ? (tg.L.fxOff = tg.L.fxOff || {}) : tg.kind === "clip" ? (tg.C.fxOff = tg.C.fxOff || {}) : (P.gradeOff = P.gradeOff || {});
  const fxOf = (tg) => tg.kind === "layer" ? (tg.L.fx = tg.L.fx || {}) : tg.kind === "clip" ? (tg.C.fx = tg.C.fx || {}) : (P.grade = P.grade || {});
  const SKIP = new Set(["opac", "glowAll", "tintColor"]);
  let shut = new Set();
  function ctlHTML(tg) { const S = props(tg), fx = fxOf(tg), off = offOf(tg), keys = (L, f) => L && (L.keys || []).some((k) => f === "x" ? k.x != null || k.y != null : k[f] != null);
    const row = (p, si, pi) => `<div class="ecr"><span class="ecn">${p.sw && tg.L ? `<button type="button" class="ecsw" data-sw="${p.sw}" aria-pressed="${keys(tg.L, p.sw)}" title="${keys(tg.L, p.sw) ? "Add a keyframe at the playhead" : "Animate: add a keyframe at the playhead"}">${SW}</button>` : '<span class="ecsw0"></span>'}${esc(p.n)}</span><span class="ecv">${
      p.chk ? `<input type="checkbox" data-pc="${si}:${pi}"${p.chk[0]() ? " checked" : ""}>` : p.sel ? `<select data-ps="${si}:${pi}">${p.sel[0].map(([v, n]) => `<option value="${v}"${p.sel[1]() === v ? " selected" : ""}>${n}</option>`).join("")}</select>` :
      p.v.length ? p.v.map(([lab, g], vi) => `<label>${lab ? `<i>${lab}</i>` : ""}<input type="number" step="any" data-pv="${si}:${pi}:${vi}" value="${g()}" aria-label="${esc(p.n + " " + lab)}">${p.u ? `<i>${p.u}</i>` : ""}</label>`).join("") : `<em>${esc(p.note || "")}</em>`}</span>${p.reset ? `<button type="button" class="ecr0" data-pr="${si}:${pi}" title="Reset">${RS}</button>` : '<span class="ecr0"></span>'}</div>`;
    const sec = (name, inner, extra = "") => `<div class="ecs"><div class="ech"><button type="button" class="ect" data-sh="${esc(name)}" aria-expanded="${!shut.has(name)}">${shut.has(name) ? "▸" : "▾"}</button>${extra}<b>${esc(name)}</b></div>${shut.has(name) ? "" : inner}</div>`;
    let h = tg.kind === "video" ? '<p class="an">Effects on the whole video. Select a clip or layer on the timeline to see its Motion, Opacity and more.</p>' : "";
    h += S.map(([name, ps], si) => sec(name, ps.map((p, pi) => row(p, si, pi)).join(""), '<span class="ecfx on" title="Built in">fx</span>')).join("");
    const applied = [...new Set([...Object.keys(fx), ...Object.keys(off)])].filter((k) => !SKIP.has(k) && ALL.find((e) => e.key === k));
    if (applied.length) h += `<div class="ecg">Effects</div>` + applied.map((k) => { const e = ALL.find((x) => x.key === k), on = k in fx, v = on ? fx[k] : off[k];
      return sec(e.name, `<div class="ecr"><span class="ecn"><span class="ecsw0"></span>${e.toggle ? "On" : "Amount"}</span><span class="ecv">${e.toggle ? "" : `<label><input type="number" step="1" min="${e.min}" max="${e.max}" data-ev="${k}" value="${Math.round(v)}"${on ? "" : " disabled"}>${e.unit ? `<i>${e.unit}</i>` : ""}</label><input type="range" min="${e.min}" max="${e.max}" data-er="${k}" value="${v}"${on ? "" : " disabled"}>`}</span><button type="button" class="ecr0" data-erst="${k}" title="Reset to default">${RS}</button></div>
        ${e.color ? `<div class="ecr"><span class="ecn"><span class="ecsw0"></span>Colour</span><span class="ecv"><input type="color" data-ec="${e.color}" value="${fx[e.color] || "#ba132f"}"></span><span class="ecr0"></span></div>` : ""}<div class="ecr"><span></span><span></span><button type="button" class="ecx" data-rm="${k}">Remove</button></div>`,
        `<button type="button" class="ecfx${on ? " on" : ""}" data-fxo="${k}" aria-pressed="${on}" title="${on ? "Turn this effect off" : "Turn this effect on"}">fx</button>`); }).join("");
    else h += '<p class="an">No added effects. Pick one on the Effects tab.</p>';
    return h; }
  function bindCtl(box, tg) { const S = props(tg), fx = fxOf(tg), off = offOf(tg), at = (s) => s.split(":").map(Number), live = () => { mark(); draw(); }, re = () => { mark(); paintTL(); draw(); paint(); paintPropsQuiet(); };
    box.querySelectorAll("[data-sh]").forEach((b) => b.onclick = () => { const n = b.dataset.sh; shut.has(n) ? shut.delete(n) : shut.add(n); paint(); });
    box.querySelectorAll("[data-pv]").forEach((i) => { i.oninput = () => { const [a, b, c] = at(i.dataset.pv); if (i.value === "" || isNaN(+i.value)) return; S[a][1][b].v[c][2](+i.value); live(); }; i.onchange = () => { const [a, b, c] = at(i.dataset.pv); i.value = S[a][1][b].v[c][1](); paintTL(); paintPropsQuiet(); }; });
    box.querySelectorAll("[data-pc]").forEach((i) => i.onchange = () => { const [a, b] = at(i.dataset.pc); S[a][1][b].chk[1](i.checked); live(); });
    box.querySelectorAll("[data-ps]").forEach((i) => i.onchange = () => { const [a, b] = at(i.dataset.ps); S[a][1][b].sel[2](i.value); live(); });
    box.querySelectorAll("[data-pr]").forEach((b) => b.onclick = () => { const [a, c] = at(b.dataset.pr); S[a][1][c].reset(); re(); });
    box.querySelectorAll("[data-sw]").forEach((b) => b.onclick = () => { const L = tg.L; L._open = true; paintTL(); const k = document.querySelector(`[data-kadd2="${L.id}:${b.dataset.sw}"]`); if (k) k.click(); $("#msg").textContent = "Keyframe added at " + fmtT(t) + ". Move the playhead and change the value to animate."; paint(); });
    const setFx = (k, v) => { fx[k] = v; const n = box.querySelector(`[data-ev="${k}"]`), r = box.querySelector(`[data-er="${k}"]`); if (n && document.activeElement !== n) n.value = Math.round(v); if (r && document.activeElement !== r) { r.value = v; r.dispatchEvent(new Event("input")); } live(); };
    box.querySelectorAll("[data-ev]").forEach((i) => i.oninput = () => { if (i.value !== "" && !isNaN(+i.value)) setFx(i.dataset.ev, +i.value); });
    box.querySelectorAll("[data-er]").forEach((i) => i.addEventListener("input", (e) => { if (e.isTrusted) setFx(i.dataset.er, +i.value); }));
    box.querySelectorAll("[data-ec]").forEach((i) => i.oninput = () => { fx[i.dataset.ec] = i.value; live(); });
    box.querySelectorAll("[data-erst]").forEach((b) => b.onclick = () => { const k = b.dataset.erst, e = ALL.find((x) => x.key === k); if (k in fx) fx[k] = e.toggle ? 1 : e.def; else off[k] = e.toggle ? 1 : e.def; re(); });
    box.querySelectorAll("[data-fxo]").forEach((b) => b.onclick = () => { const k = b.dataset.fxo; if (k in fx) { off[k] = fx[k]; delete fx[k]; if (k === "glow") delete fx.glowAll; } else { fx[k] = off[k]; delete off[k]; if (k === "glow" && tg.kind !== "layer") fx.glowAll = 1; } re(); });
    box.querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => { const k = b.dataset.rm; delete fx[k]; delete off[k]; if (k === "glow") delete fx.glowAll; if (k === "tint") delete fx.tintColor; re(); }); }
  let quiet = false; function paintPropsQuiet() { quiet = true; paintProps(); quiet = false; }
  function toggle(on) { const box = document.getElementById("fxBox"), btn = document.getElementById("fxBtn"); if (on == null) on = box.hidden; box.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if (!on) return;
    ["assetsBox", "animBox"].forEach((id) => { const b = document.getElementById(id); if (b) b.hidden = true; }); ["assetsBtn", "animBtn"].forEach((id) => { const b = document.getElementById(id); if (b) b.setAttribute("aria-expanded", "false"); });
    const tl = document.querySelector(".tl"); box.style.bottom = innerWidth > 700 && tl ? Math.max(0, innerHeight - tl.getBoundingClientRect().top) + "px" : ""; paint(); const s = box.querySelector("input[type=search]"); if (s) s.focus(); }
  function setup() {
    const st = document.createElement("style"); st.textContent = `.anp .fold{font-weight:600}.anp .sub{padding-left:40px}.anp .ec{margin:8px 12px;padding:10px;border:1px solid #f4ece222;border-radius:10px;display:grid;gap:6px}.anp .eh{display:flex;align-items:center;justify-content:space-between}.anp .eh b{display:flex;gap:8px;align-items:center;font:600 14px Inter,sans-serif}.anp .eh svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6}
.anp .er{display:grid;grid-template-columns:1fr 48px;gap:8px;align-items:center;font:12px Inter,sans-serif}.anp .er output{text-align:right;font:600 12px Inter,sans-serif}.anp .er input[type=color]{width:48px;height:28px;padding:0;border:1px solid #f4ece233;background:none}`;
    st.textContent += `.anp .ecs{border-bottom:1px solid #f4ece214}.anp .ech{display:flex;align-items:center;gap:6px;padding:6px 10px}.anp .ech b{font:600 13px Inter,sans-serif}.anp .ect{all:unset;cursor:pointer;width:16px;text-align:center}.anp .ecfx{all:unset;cursor:pointer;font:italic 700 12px Georgia,serif;padding:0 4px;border-radius:4px;color:#f4ece255}.anp .ecfx.on{color:#f4ece2}.anp span.ecfx{cursor:default}
.anp .ecr{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.4fr) 24px;gap:6px;align-items:center;padding:3px 10px 3px 26px;font:13px Inter,sans-serif}.anp .ecn{display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.anp .ecsw,.anp .ecsw0,.anp .ecr0{all:unset;cursor:pointer;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;color:#f4ece288}.anp .ecsw0,.anp span.ecr0{cursor:default}.anp .ecsw svg,.anp .ecr0 svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.7}.anp .ecsw[aria-pressed=true]{color:#7cc0ff}.anp .ecr0:hover,.anp .ecsw:hover{color:#fff}
.anp .ecv{display:flex;gap:8px;align-items:center;min-width:0}.anp .ecv label{display:inline-flex;align-items:center;gap:3px}.anp .ecv i{font-style:normal;font-size:11px;color:#f4ece288}.anp .ecv input[type=number]{all:unset;width:54px;color:#7cc0ff;font:600 13px Inter,sans-serif;cursor:ew-resize;border-bottom:1px dashed #7cc0ff66}.anp .ecv input[type=number]:focus{cursor:text;border-bottom-style:solid;color:#fff}.anp .ecv input[type=number]:disabled{color:#f4ece255}
.anp .ecv input[type=range]{flex:1;min-width:40px}.anp .ecv select{padding:4px 6px;font-size:12px}.anp .ecv input[type=checkbox]{width:auto}.anp .ecv em{font-size:11px;color:#f4ece288;font-style:normal}.anp .ecx{all:unset;cursor:pointer;font:12px Inter,sans-serif;color:#f9a3b4;justify-self:end;grid-column:2/4}.anp .ecg{padding:12px 12px 4px;font:700 11px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.06em;color:#f4ece288}`;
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
    const pp = window.paintProps; window.paintProps = paintProps = function () { pp.apply(this, arguments); if (!box.hidden && !quiet && !box.contains(document.activeElement)) paint(); };
  }
  if (document.getElementById("animBtn")) setup(); else addEventListener("DOMContentLoaded", setup);
})();
