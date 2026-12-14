/* Repeating patterns, like Illustrator's Pattern Options.
   cbPatternMaker({ source, W, H, colors, saved, onApply(kind, canvas, recipe), onSave(tileCanvas, recipe), onForget(id) })
     source: a canvas of the selected layers (or null); W, H: the design's size.
     kind: "bg" (fill the background) or "layer" (a new layer the size of the design).
   The motif comes from the selected layers, an image, or a saved pattern. Tile types: Grid, Brick by row,
   Brick by column, Hex by row, Hex by column; spacing (negative overlaps), scale, pattern angle, motif angle,
   mirror every other tile, a background colour. Needs cbSheet (js/cb-brushlab.js). */
(function () {
  if (window.cbPatternMaker) return;
  const css = `.cbpt{display:grid;grid-template-columns:1fr 260px;gap:16px}@media(max-width:700px){.cbpt{grid-template-columns:1fr}}
.cbpt-pv{width:100%;border-radius:10px;border:1.5px solid #0002;display:block;background-image:conic-gradient(#eee 25%,#fff 0 50%,#eee 0 75%,#fff 0);background-size:16px 16px}
.cbpt-c{display:grid;gap:10px;align-content:start}.cbpt-src{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.cbpt-sv{display:grid;grid-template-columns:repeat(auto-fill,52px);gap:6px}.cbpt-sv button{position:relative;width:52px;height:52px;border-radius:8px;border:1.5px solid #0002;padding:0;cursor:pointer;background-size:cover}
.cbpt-sv button[aria-pressed=true]{box-shadow:0 0 0 2px var(--crimson,#ba132f)}.cbpt-sv i{position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:#14100f;color:#fff;font:700 11px/18px Inter,sans-serif;font-style:normal;display:none}.cbpt-sv button:hover i{display:block}
.cbpt select{font:inherit;padding:6px 10px;border:1.5px solid var(--ink,#14100f);border-radius:99px;background:#fff}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);
  const TYPES = [["grid", "Grid"], ["brickRow", "Brick by row"], ["brickCol", "Brick by column"], ["hexRow", "Hex by row"], ["hexCol", "Hex by column"]];
  const DEF = { type: "grid", offset: .5, scale: 30, gapX: 20, gapY: 20, angle: 0, turn: 0, mirror: false, bg: "", density: 0 };

  // paint the pattern made of motif m over a w × h canvas
  function draw(g, m, R, w, h) {
    g.clearRect(0, 0, w, h); if (R.bg) { g.fillStyle = R.bg; g.fillRect(0, 0, w, h); } if (!m) return;
    const k = R.scale / 100 * Math.min(w, h) / Math.max(m.width, m.height), mw = m.width * k, mh = m.height * k;
    const hex = R.type.startsWith("hex"), cw = Math.max(4, mw + R.gapX / 100 * mw), ch = Math.max(4, mh + R.gapY / 100 * mh);
    const sx = R.type === "hexCol" ? cw * .75 : cw, sy = R.type === "hexRow" ? ch * .75 : ch, off = hex ? .5 : R.offset;
    const D = Math.hypot(w, h), nx = Math.ceil(D / sx) + 3, ny = Math.ceil(D / sy) + 3;
    g.save(); g.translate(w / 2, h / 2); g.rotate(R.angle * Math.PI / 180);
    for (let r = -ny; r <= ny; r++) for (let c = -nx; c <= nx; c++) {
      let x = c * sx, y = r * sy;
      if (R.type === "brickRow" || R.type === "hexRow") x += (((r % 2) + 2) % 2) * off * cw;
      if (R.type === "brickCol" || R.type === "hexCol") y += (((c % 2) + 2) % 2) * off * ch;
      g.save(); g.translate(x, y); if (R.turn) g.rotate(R.turn * Math.PI / 180);
      if (R.mirror && ((r + c) % 2 + 2) % 2) g.scale(-1, 1);
      g.drawImage(m, -mw / 2, -mh / 2, mw, mh); g.restore(); }
    g.restore();
  }
  window.cbPatternDraw = draw;

  // the motif cropped to its painted pixels, so spacing is measured from the art, not the empty space around it
  function trim(src) { const c = document.createElement("canvas"); c.width = src.width || src.naturalWidth; c.height = src.height || src.naturalHeight; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d").drawImage(c, -x0, -y0); return o; }

  window.cbPatternMaker = function (o) {
    const R = { ...DEF }, cols = (o.colors || []).slice(0, 6);
    let motif = o.source ? trim(o.source) : null, pickSaved = null;
    const S = cbSheet("Make a pattern", `<div class="cbsh-b"><div class="cbpt"><div style="display:grid;gap:8px;align-content:start"><canvas class="cbpt-pv" aria-label="Pattern preview"></canvas>
        <p style="margin:0;font-size:12px;opacity:.7" data-msg>${motif ? "Made from the selected layers." : "Pick the motif: select layers on the design first, or use an image."}</p></div>
      <div class="cbpt-c">
        <div class="cbpt-src">${o.source ? '<button class="btn sm" type="button" data-sel>Selected layers</button>' : ""}<button class="btn sm" type="button" data-img>Use an image</button><input type="file" accept="image/*" hidden></div>
        ${(o.saved || []).length ? `<div><b style="font-size:12px">Saved patterns</b><div class="cbpt-sv" style="margin-top:4px">${o.saved.map((p) => `<button type="button" data-sv="${p.id}" title="${p.name || "Pattern"}" style="background-image:url('${p.tile}')"><i data-fg="${p.id}" role="button" aria-label="Forget this pattern">×</i></button>`).join("")}</div></div>` : ""}
        <label class="sl"><span>Tile type</span><select data-r="type">${TYPES.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
        <label class="sl" data-offrow><span>Brick offset</span><select data-r="offset"><option value="0.5">1/2</option><option value="0.3333">1/3</option><option value="0.25">1/4</option><option value="0.2">1/5</option></select></label>
        ${[["scale", "Motif size", 3, 100, "%"], ["gapX", "Horizontal spacing", -60, 200, "%"], ["gapY", "Vertical spacing", -60, 200, "%"], ["angle", "Pattern angle", -90, 90, "°"], ["turn", "Turn each motif", 0, 359, "°"]].map(([k, n, a, z, u]) => `<label class="sl"><span>${n} <b data-v="${k}" data-u="${u}">${R[k]}${u}</b></span><input type="range" min="${a}" max="${z}" value="${R[k]}" data-r="${k}"></label>`).join("")}
        <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-r="mirror"> Mirror every other tile</label>
        <div><b style="font-size:12px">Background</b><div class="cbpt-src" style="margin-top:4px"><button type="button" data-bg="" aria-label="No background" title="No background" style="width:26px;height:26px;border-radius:50%;border:1.5px solid #0004;background:linear-gradient(135deg,#fff 45%,#ba132f 46%,#ba132f 54%,#fff 55%);padding:0;cursor:pointer"></button>${cols.map((c) => `<button type="button" data-bg="${c}" aria-label="Background ${c}" title="${c}" style="width:26px;height:26px;border-radius:50%;border:1.5px solid #0004;background:${c};padding:0;cursor:pointer"></button>`).join("")}<input type="color" data-bgc aria-label="Custom background" style="width:32px;height:28px;border:0;padding:0;background:none"></div></div>
      </div></div></div>
      <footer>${o.onSave ? '<button class="btn sm" type="button" data-save>Save to library</button>' : ""}<button class="btn sm" type="button" data-dl>Download PNG</button><button class="btn sm" type="button" data-ap="layer">Add as a layer</button><button class="btn sm" type="button" data-ap="bg" style="background:var(--ink,#14100f);color:#fff">Fill the background</button></footer>`, true);
    const el = S.el, pv = el.querySelector(".cbpt-pv"), pg = pv.getContext("2d"), W = o.W || 1080, H = o.H || 1350;
    const fit = () => { const w = pv.getBoundingClientRect().width || 500, d = Math.min(2, devicePixelRatio || 1); pv.width = w * d; pv.height = w * H / W * d; pv.style.maxHeight = "60vh"; };
    // the preview is the design at a smaller size, so the motif size reads the same as the final
    const paint = () => { draw(pg, motif, R, pv.width, pv.height); el.querySelector("[data-offrow]").hidden = !R.type.startsWith("brick"); };
    el.querySelectorAll("[data-r]").forEach((i) => { const k = i.dataset.r; if (i.type === "checkbox") i.checked = R[k]; else i.value = String(R[k]);
      i.oninput = i.onchange = () => { R[k] = i.type === "checkbox" ? i.checked : k === "type" ? i.value : +i.value; const v = el.querySelector(`[data-v="${k}"]`); if (v) v.textContent = R[k] + v.dataset.u; paint(); }; });
    const setR = (r) => { Object.assign(R, DEF, r || {}); el.querySelectorAll("[data-r]").forEach((i) => { const k = i.dataset.r; if (i.type === "checkbox") i.checked = R[k]; else i.value = String(R[k]); const v = el.querySelector(`[data-v="${k}"]`); if (v) v.textContent = R[k] + v.dataset.u; }); };
    el.querySelectorAll("[data-bg]").forEach((b) => b.onclick = () => { R.bg = b.dataset.bg; paint(); });
    el.querySelector("[data-bgc]").oninput = (e) => { R.bg = e.target.value; paint(); };
    const fi = el.querySelector("input[type=file]"), msg = el.querySelector("[data-msg]");
    el.querySelector("[data-img]").onclick = () => fi.click();
    fi.onchange = () => { const f = fi.files[0]; if (!f) return; const im = new Image(); im.onload = () => { motif = trim(im); pickSaved = null; msg.textContent = "Made from " + f.name + "."; paint(); }; im.src = URL.createObjectURL(f); };
    const sb = el.querySelector("[data-sel]"); if (sb) sb.onclick = () => { motif = trim(o.source); pickSaved = null; msg.textContent = "Made from the selected layers."; paint(); };
    el.querySelectorAll("[data-sv]").forEach((b) => b.onclick = async (e) => { const p = o.saved.find((x) => x.id === b.dataset.sv);
      if (e.target.dataset.fg) { if (!(await cbConfirm("Forget this saved pattern?", { ok: "Forget" }))) return; await o.onForget(p.id); b.remove(); return; }
      const im = await new Promise((r) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = p.tile; }); if (!im) { await cbAlert("Couldn't load that pattern."); return; }
      motif = trim(im); pickSaved = p.id; setR(p.recipe); el.querySelectorAll("[data-sv]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); msg.textContent = "Saved pattern: " + (p.name || "Pattern") + "."; paint(); });
    const full = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; draw(c.getContext("2d"), motif, R, W, H); return c; };
    const need = async () => { if (motif) return true; await cbAlert("Pick a motif first: select layers on the design before opening this, or use an image."); return false; };
    el.querySelectorAll("[data-ap]").forEach((b) => b.onclick = async () => { if (!(await need())) return; b.disabled = true; try { await o.onApply(b.dataset.ap, full(), { ...R }); S.close(); } catch (x) { b.disabled = false; await cbAlert(x.message); } });
    el.querySelector("[data-dl]").onclick = async () => { if (!(await need())) return; full().toBlob((bl) => { const a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = "pattern.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, "image/png"); };
    const sv = el.querySelector("[data-save]"); if (sv) sv.onclick = async () => { if (!(await need())) return; if (pickSaved) { await cbAlert("This one is already in the library."); return; } const name = await cbAsk("Name this pattern", { placeholder: "Pattern", ok: "Save" }); if (name == null) return;
      sv.disabled = true; try { await o.onSave(motif, { ...R }, name.trim() || "Pattern"); sv.textContent = "Saved"; } catch (x) { sv.disabled = false; await cbAlert("Couldn't save: " + x.message); } };
    requestAnimationFrame(() => { fit(); paint(); });
    return S;
  };
})();
