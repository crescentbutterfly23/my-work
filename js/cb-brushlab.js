/* Brush library, brush maker and the sheet they open in.
   cbSheet(title, html, wide) → { el, close }: a centred panel over the editor (Escape or the backdrop closes it).
   cbBrushLibrary({ lib, pick, color, onPick(id), onImport(), onRemove(ids), onNew() }): every imported brush as a
     picture of its stroke, grouped by pack, with search and remove.
   cbBrushMaker({ colors, layer, edit, onSave(brush) }): make a brush from a drawn tip, an image, or the selected
     layer (layer: a canvas, or null), with spacing, scatter, size and angle variation; edit: a brush to change.
   Uses cbBrushes (js/cb-brushes.js). */
(function () {
  if (window.cbBrushLibrary) return;
  const css = `.cbsh-bg{position:fixed;inset:0;background:#14100f66;z-index:9990;display:grid;place-items:center;padding:16px}
.cbsh{background:var(--paper,#fff);color:var(--ink,#14100f);border:2px solid var(--ink,#14100f);border-radius:14px;box-shadow:0 18px 50px #0004;width:min(560px,100%);max-height:min(88vh,820px);display:flex;flex-direction:column;font:14px Inter,system-ui,sans-serif;overflow:hidden}
.cbsh.wide{width:min(900px,100%)}
.cbsh>header{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line,#0002)}.cbsh>header h2{margin:0;font:700 16px Inter,system-ui,sans-serif;flex:1}
.cbsh>header button{border:0;background:none;width:32px;height:32px;border-radius:50%;cursor:pointer;color:inherit}.cbsh>header button:hover{background:#0000000d}
.cbsh>.cbsh-b{padding:14px 16px;overflow:auto;display:grid;gap:12px}.cbsh>footer{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid var(--line,#0002);flex-wrap:wrap}
.cbsh input[type=search],.cbsh input[type=text]{font:inherit;padding:7px 12px;border:1.5px solid var(--ink,#14100f);border-radius:99px;width:100%;box-sizing:border-box}
.cbsh .sl{display:grid;gap:3px;font-size:12px}.cbsh .sl span{display:flex;justify-content:space-between;font-weight:600}.cbsh .sl input{width:100%;accent-color:var(--crimson,#ba132f)}
.cbsh .seg{display:inline-flex;border:1.5px solid var(--ink,#14100f);border-radius:99px;overflow:hidden}.cbsh .seg button{font:600 12px Inter,system-ui,sans-serif;border:0;background:none;padding:6px 12px;cursor:pointer;color:inherit}.cbsh .seg button[aria-pressed=true]{background:var(--ink,#14100f);color:#fff}
.cbbl-pk{display:grid;gap:6px}.cbbl-pk h3{margin:0;font:700 12px Inter,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.04em;display:flex;justify-content:space-between;align-items:center;opacity:.8}
.cbbl-pk h3 button{font:600 11px Inter,system-ui,sans-serif;text-transform:none;letter-spacing:0;border:0;background:none;color:var(--crimson,#ba132f);cursor:pointer}
.cbbl-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px}
.cbbl-i{position:relative;border:1.5px solid #0002;border-radius:10px;background:#fff;padding:4px 4px 6px;cursor:pointer;display:grid;gap:2px;text-align:left;font:inherit;color:inherit}
.cbbl-i:hover{border-color:var(--ink,#14100f)}.cbbl-i[aria-pressed=true]{border-color:var(--crimson,#ba132f);box-shadow:0 0 0 2px var(--crimson,#ba132f)}
.cbbl-i canvas{width:100%;height:56px;display:block;border-radius:6px;background:#f6f3f1}.cbbl-i b{font:600 11px Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 4px}
.cbbl-x{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;border:0;background:#14100fcc;color:#fff;font:700 13px/22px Inter,sans-serif;cursor:pointer;display:none;padding:0}.cbbl-i:hover .cbbl-x,.cbbl-i:focus-within .cbbl-x{display:block}
.cbbm{display:grid;grid-template-columns:200px 1fr;gap:16px}@media(max-width:640px){.cbbm{grid-template-columns:1fr}}
.cbbm-tip{width:200px;height:200px;border-radius:10px;background:#fff;border:1.5px solid #0003;touch-action:none;cursor:crosshair;background-image:conic-gradient(#eee 25%,#fff 0 50%,#eee 0 75%,#fff 0);background-size:16px 16px}
.cbbm-pv{width:100%;height:130px;border-radius:10px;background:#f6f3f1;border:1.5px solid #0002;touch-action:none;cursor:crosshair}
.cbbm-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const X = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l10 10M15 5L5 15"/></svg>';

  function sheet(title, html, wide) {
    const bg = document.createElement("div"); bg.className = "cbsh-bg";
    bg.innerHTML = `<div class="cbsh${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button type="button" data-x aria-label="Close">${X}</button></header>${html}</div>`;
    document.body.append(bg); const el = bg.firstChild;
    const close = () => { bg.remove(); document.removeEventListener("keydown", k, true); };
    const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", k, true); bg.onpointerdown = (e) => { if (e.target === bg) close(); }; el.querySelector("[data-x]").onclick = close;
    return { el, close };
  }
  window.cbSheet = sheet;

  /* ---------- library ---------- */
  window.cbBrushLibrary = function (o) {
    const S = sheet("Brushes", `<div class="cbsh-b"><input type="search" placeholder="Search brushes" aria-label="Search brushes"><div data-list style="display:grid;gap:14px"></div></div>
      <footer><button class="btn sm" type="button" data-new>New brush</button><button class="btn sm" type="button" data-imp>Import brushes</button><button class="btn sm" type="button" data-done>Done</button></footer>`, true);
    const list = S.el.querySelector("[data-list]"), q = S.el.querySelector("input");
    const thumbs = new Map(); // id → canvas, kept while the panel is open
    const paint = () => {
      const t = q.value.trim().toLowerCase(), packs = {};
      o.lib.filter((b) => !t || b.name.toLowerCase().includes(t) || (b.pack || "").toLowerCase().includes(t)).forEach((b) => { const k = b.pack || (b.from === "made" ? "Made in the studio" : b.from ? "From " + b.from : "Imported"); (packs[k] = packs[k] || []).push(b); });
      const keys = Object.keys(packs);
      list.innerHTML = !o.lib.length ? '<p style="margin:0;opacity:.75">No textured brushes yet. Import Photoshop (.abr), Procreate (.brush, .brushset), GIMP (.gbr) or a PNG tip, or make your own.</p>'
        : !keys.length ? '<p style="margin:0;opacity:.75">No brush matches that search.</p>'
        : keys.map((k) => `<section class="cbbl-pk"><h3>${esc(k)} <span>${packs[k].length} · <button type="button" data-rp="${esc(k)}">Remove pack</button></span></h3><div class="cbbl-g">${packs[k].map((b) => `<div class="cbbl-i" role="button" tabindex="0" data-id="${esc(b.id)}" aria-pressed="${o.pick === "lib:" + b.id}" title="${esc(b.name)}"><span data-c></span><b>${esc(b.name)}</b><button type="button" class="cbbl-x" data-rm="${esc(b.id)}" aria-label="Remove ${esc(b.name)}">×</button>${b.from === "made" ? `<button type="button" data-ed="${esc(b.id)}" style="position:absolute;top:4px;left:4px;border:0;border-radius:99px;background:#fffd;font:600 10px Inter,sans-serif;padding:2px 7px;cursor:pointer">Edit</button>` : ""}</div>`).join("")}</div></section>`).join("");
      list.querySelectorAll("[data-id]").forEach(async (el) => { const b = o.lib.find((x) => x.id === el.dataset.id); let c = thumbs.get(b.id); if (!c) { c = await cbBrushes.preview(b, 118, 56, "#14100f"); thumbs.set(b.id, c); } el.querySelector("[data-c]").replaceWith(c.cloneNode ? (() => { const n = document.createElement("canvas"); n.width = c.width; n.height = c.height; n.getContext("2d").drawImage(c, 0, 0); return n; })() : c); });
      list.querySelectorAll("[data-id]").forEach((el) => { const go = () => { o.onPick(el.dataset.id); S.close(); }; el.onclick = (e) => { if (!e.target.closest("button")) go(); }; el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }; });
      list.querySelectorAll("[data-rm]").forEach((x) => x.onclick = async () => { const b = o.lib.find((y) => y.id === x.dataset.rm); if (!(await cbConfirm(`Remove the brush "${b.name}" from the studio's library?`, { ok: "Remove" }))) return; await o.onRemove([b.id]); paint(); });
      list.querySelectorAll("[data-rp]").forEach((x) => x.onclick = async () => { const ids = (packs[x.dataset.rp] || []).map((b) => b.id); if (!(await cbConfirm(`Remove all ${ids.length} brushes in "${x.dataset.rp}"?`, { ok: "Remove all" }))) return; await o.onRemove(ids); paint(); });
      list.querySelectorAll("[data-ed]").forEach((x) => x.onclick = () => { S.close(); o.onEdit(o.lib.find((y) => y.id === x.dataset.ed)); });
    };
    q.oninput = paint; paint(); setTimeout(() => q.focus(), 30);
    S.el.querySelector("[data-imp]").onclick = () => { S.close(); o.onImport(); };
    S.el.querySelector("[data-new]").onclick = () => { S.close(); o.onNew(); };
    S.el.querySelector("[data-done]").onclick = S.close;
    return S;
  };

  /* ---------- brush maker ---------- */
  const SL = [["spacing", "Spacing", 2, 200, "Gap between prints, as a share of the brush size"], ["scatter", "Scatter", 0, 100, "Prints land off the line"], ["sizeJit", "Size variation", 0, 100, "Prints come out at random smaller sizes"], ["jitter", "Rotation variation", 0, 100, "Each print turns a random amount"], ["angle", "Angle", 0, 359, "Turn every print"], ["pSize", "Pressure → size", 0, 100, "Apple Pencil: pressing harder makes prints bigger"], ["flow", "Opacity", 5, 100, ""]];
  window.cbBrushMaker = function (o) {
    const B = { spacing: 12, scatter: 0, sizeJit: 0, jitter: 0, angle: 0, pSize: 60, flow: 100, follow: false, size: 40, name: "", soft: 50 };
    if (o.edit) Object.assign(B, { spacing: Math.round(o.edit.spacing * 100), scatter: Math.round((o.edit.scatter || 0) * 100), sizeJit: Math.round((o.edit.sizeJit || 0) * 100), jitter: Math.round((o.edit.jitter || 0) * 100), angle: o.edit.angle || 0, pSize: Math.round((o.edit.pSize ?? .6) * 100), flow: Math.round((o.edit.flow ?? 1) * 100), follow: !!o.edit.follow, size: o.edit.size, name: o.edit.name });
    const S = sheet(o.edit ? "Edit brush" : "New brush", `<div class="cbsh-b"><div class="cbbm"><div style="display:grid;gap:8px;align-content:start">
        <canvas class="cbbm-tip" width="256" height="256" aria-label="Brush tip: draw here"></canvas>
        <div class="cbbm-row"><span class="seg" role="group" aria-label="Tip pen"><button type="button" data-tp="paint" aria-pressed="true">Paint</button><button type="button" data-tp="erase" aria-pressed="false">Erase</button></span><button class="btn sm" type="button" data-clr>Clear</button></div>
        <label class="sl"><span>Pen softness <b data-v="soft">${B.soft}</b></span><input type="range" min="0" max="100" value="${B.soft}" data-k="soft"></label>
        <div class="cbbm-row"><button class="btn sm" type="button" data-shp="round">Round</button><button class="btn sm" type="button" data-shp="soft">Soft</button><button class="btn sm" type="button" data-shp="chalk">Chalk</button><button class="btn sm" type="button" data-shp="splat">Splatter</button></div>
        <div class="cbbm-row"><button class="btn sm" type="button" data-img>Use an image</button>${o.layer ? '<button class="btn sm" type="button" data-lay>Use selected layer</button>' : ""}<input type="file" accept="image/png,image/jpeg,image/webp" hidden></div>
        <p style="margin:0;font-size:12px;opacity:.7">Black paints, clear stays empty. The brush takes any colour when you use it.</p></div>
      <div style="display:grid;gap:10px;align-content:start"><input type="text" placeholder="Brush name" aria-label="Brush name" value="${esc(B.name)}" data-name>
        ${SL.map(([k, n, a, z, t]) => `<label class="sl" title="${t}"><span>${n} <b data-v="${k}">${B[k]}${k === "angle" ? "°" : "%"}</b></span><input type="range" min="${a}" max="${z}" value="${B[k]}" data-k="${k}"></label>`).join("")}
        <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-fol ${B.follow ? "checked" : ""}> Turn with the stroke</label>
        <canvas class="cbbm-pv" aria-label="Try the brush here"></canvas><span style="font-size:12px;opacity:.7;margin-top:-6px">Try it here. Tap to clear.</span></div></div></div>
      <footer><button class="btn sm" type="button" data-cancel>Cancel</button><button class="btn sm" type="button" data-save style="background:var(--ink,#14100f);color:#fff">${o.edit ? "Save changes" : "Save brush"}</button></footer>`, true);
    const el = S.el, tc = el.querySelector(".cbbm-tip"), tg = tc.getContext("2d", { willReadFrequently: true }), pv = el.querySelector(".cbbm-pv");
    let mode = "paint";
    const brush = () => ({ id: o.edit ? o.edit.id : "br" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (el.querySelector("[data-name]").value.trim() || "My brush").slice(0, 40), from: "made", pack: "Made in the studio",
      shape: tc.toDataURL("image/png"), grain: "", spacing: B.spacing / 100, scatter: B.scatter / 100, sizeJit: B.sizeJit / 100, jitter: B.jitter / 100, angle: B.angle, pSize: B.pSize / 100, pFlow: .2, minSize: .1, flow: B.flow / 100, follow: B.follow, size: B.size, alphaTip: 1 });
    // the tip: black ink on a clear square; the painter turns alpha into paint
    const dot = (x, y, r) => { const g = tg.createRadialGradient(x, y, 0, x, y, r), h = Math.max(0, 1 - B.soft / 100); g.addColorStop(0, "#000"); g.addColorStop(Math.max(.01, h), "#000"); g.addColorStop(1, "#0000"); tg.fillStyle = g; tg.beginPath(); tg.arc(x, y, r, 0, 7); tg.fill(); };
    const preset = (k) => { tg.clearRect(0, 0, 256, 256); tg.globalCompositeOperation = "source-over";
      if (k === "round") { tg.fillStyle = "#000"; tg.beginPath(); tg.arc(128, 128, 110, 0, 7); tg.fill(); }
      if (k === "soft") { const g = tg.createRadialGradient(128, 128, 0, 128, 128, 124); g.addColorStop(0, "#000"); g.addColorStop(1, "#0000"); tg.fillStyle = g; tg.fillRect(0, 0, 256, 256); }
      if (k === "chalk") for (let i = 0; i < 2600; i++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 112; tg.fillStyle = `rgba(0,0,0,${Math.random() * .7})`; tg.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * .8, 1 + Math.random() * 3, 1 + Math.random() * 3); }
      if (k === "splat") for (let i = 0; i < 40; i++) { const a = Math.random() * 7, r = Math.pow(Math.random(), 1.6) * 110, s = 2 + Math.random() * (24 - r / 6); tg.fillStyle = "#000"; tg.beginPath(); tg.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, Math.max(1.5, s), 0, 7); tg.fill(); }
      if (k === "splat" || k === "chalk") { B.scatter = k === "splat" ? 30 : 0; B.jitter = 100; B.spacing = k === "splat" ? 60 : 15; sync(); }
      tryIt(); };
    const fromImage = (im) => { tg.clearRect(0, 0, 256, 256); const k = 240 / Math.max(im.width || im.naturalWidth, im.height || im.naturalHeight), w = (im.width || im.naturalWidth) * k, h = (im.height || im.naturalHeight) * k;
      const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d"); g.drawImage(im, 128 - w / 2, 128 - h / 2, w, h); const d = g.getImageData(0, 0, 256, 256), p = d.data;
      let hasA = false; for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { hasA = true; break; }
      // photos with no transparency: dark parts paint (like a Photoshop brush made from a picture)
      for (let i = 0; i < p.length; i += 4) { const l = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255; p[i + 3] = hasA ? p[i + 3] : Math.round((1 - l) * 255); p[i] = p[i + 1] = p[i + 2] = 0; }
      tg.putImageData(d, 0, 0); tryIt(); };
    let down = null; const at = (e) => { const r = tc.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 256, (e.clientY - r.top) / r.height * 256]; };
    tc.onpointerdown = (e) => { e.preventDefault(); tc.setPointerCapture(e.pointerId); tg.globalCompositeOperation = mode === "erase" ? "destination-out" : "source-over"; down = at(e); dot(...down, 6 + 14 * (e.pressure && e.pointerType === "pen" ? e.pressure : .5)); };
    tc.onpointermove = (e) => { if (!down) return; const p = at(e), d = Math.hypot(p[0] - down[0], p[1] - down[1]), r = 6 + 14 * (e.pressure && e.pointerType === "pen" ? e.pressure : .5); for (let s = 0; s < d; s += r / 4) dot(down[0] + (p[0] - down[0]) * s / d, down[1] + (p[1] - down[1]) * s / d, r); down = p; };
    tc.onpointerup = tc.onpointercancel = () => { if (down) { down = null; tg.globalCompositeOperation = "source-over"; tryIt(); } };
    el.querySelectorAll("[data-tp]").forEach((b) => b.onclick = () => { mode = b.dataset.tp; el.querySelectorAll("[data-tp]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
    el.querySelector("[data-clr]").onclick = () => { tg.clearRect(0, 0, 256, 256); tryIt(); };
    el.querySelectorAll("[data-shp]").forEach((b) => b.onclick = () => preset(b.dataset.shp));
    const fi = el.querySelector("input[type=file]"); el.querySelector("[data-img]").onclick = () => fi.click();
    fi.onchange = () => { const f = fi.files[0]; if (!f) return; const im = new Image(); im.onload = () => fromImage(im); im.src = URL.createObjectURL(f); if (!el.querySelector("[data-name]").value) el.querySelector("[data-name]").value = f.name.replace(/\.[^.]+$/, "").slice(0, 40); };
    if (o.layer) el.querySelector("[data-lay]").onclick = () => fromImage(o.layer);
    const sync = () => el.querySelectorAll("[data-k]").forEach((i) => { i.value = B[i.dataset.k]; const v = el.querySelector(`[data-v="${i.dataset.k}"]`); v.textContent = B[i.dataset.k] + (i.dataset.k === "angle" ? "°" : i.dataset.k === "soft" ? "" : "%"); });
    el.querySelectorAll("[data-k]").forEach((i) => i.oninput = () => { B[i.dataset.k] = +i.value; sync(); if (i.dataset.k !== "soft") tryIt(); });
    el.querySelector("[data-fol]").onchange = (e) => { B.follow = e.target.checked; tryIt(); };
    // the try-out strip: a sample S-curve, then anything drawn on it
    const color = (o.colors && o.colors[1]) || "#14100f", pg = pv.getContext("2d");
    let tipKey = 0; const fit = () => { const r = pv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); pv.width = r.width * d; pv.height = r.height * d; pg.setTransform(d, 0, 0, d, 0, 0); return r; };
    async function tryIt() { const b = brush(); b.shape = tc.toDataURL("image/png") + "#" + (++tipKey); const r = fit(); pg.clearRect(0, 0, r.width, r.height);
      const pts = []; for (let i = 0; i <= 50; i++) { const t = i / 50; pts.push({ x: r.width * .06 + t * r.width * .88, y: r.height / 2 + Math.sin(t * Math.PI * 2) * r.height * .25, p: Math.sin(t * Math.PI) * .8 + .2 }); }
      await cbBrushes.stamp(pg, b, pts, color, Math.min(r.height * .4, 36)); }
    let tp = null; pv.onpointerdown = (e) => { e.preventDefault(); pv.setPointerCapture(e.pointerId); const r = pv.getBoundingClientRect(); tp = { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pointerType === "pen" ? e.pressure : .5, moved: false }; };
    pv.onpointermove = async (e) => { if (!tp) return; const r = pv.getBoundingClientRect(), q = { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pointerType === "pen" ? e.pressure : .5 };
      if (!tp.moved) { tp.moved = true; pg.clearRect(0, 0, r.width, r.height); } const b = brush(); b.shape = tc.toDataURL("image/png") + "#" + tipKey; await cbBrushes.stamp(pg, b, [tp, q], color, B.size * .6); tp = { ...q, moved: true }; };
    pv.onpointerup = () => { if (tp && !tp.moved) tryIt(); tp = null; };
    el.querySelector("[data-cancel]").onclick = S.close;
    el.querySelector("[data-save]").onclick = async (e) => { const d = tg.getImageData(0, 0, 256, 256).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) { ink++; if (ink > 20) break; }
      if (ink <= 20) { await cbAlert("The tip is empty. Draw a shape in the square, pick a starting shape, or use an image."); return; }
      e.target.disabled = true; try { await o.onSave(brush()); S.close(); } catch (x) { e.target.disabled = false; await cbAlert("Couldn't save the brush: " + x.message); } };
    sync(); // the tip last: tryIt needs the try-out strip set up above
    if (o.edit) cbBrushes.load(o.edit.shape).then((im) => { if (im) tg.drawImage(im, 0, 0, 256, 256); setTimeout(tryIt, 40); }); else setTimeout(() => preset("round"), 40);
    return S;
  };
})();
