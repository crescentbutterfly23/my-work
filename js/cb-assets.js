/* Brand asset library: every logo, icon, graphic and photo a brand has, sorted into categories.
   Files live on the brand doc as b.files = [{ name, url, type, cat }]. Logos and photos on the brand
   guide show up too (read only here; edit them on the brand page). SVGs can be recoloured. */
(function () {
  const CATS = ["Logos", "Icons", "Graphics", "Patterns", "Photos", "Mockups", "Videos", "Website", "From client", "Design files", "Fonts", "Other"];
  const isVid = (f) => /^video\//.test(f.type || "") || /\.(mp4|mov|m4v|webm)$/i.test(f.name || f.url || "");
  const isImg = (f) => /^image\//.test(f.type || "") || /\.(png|jpe?g|webp|svg|gif|avif)$/i.test(f.name || f.url || "");
  const isSvg = (a) => /svg/i.test(a.type || "") || /\.svg(\?|$)/i.test(a.name || "") || /\.svg(\?|$)/i.test(a.url || "");
  const guess = (f) => /logo|wordmark|monogram|isotipo/i.test(f.name || "") ? "Logos" : /icon/i.test(f.name || "") ? "Icons" : /pattern|texture/i.test(f.name || "") ? "Patterns" : /mock/i.test(f.name || "") ? "Mockups" : isSvg(f) ? "Graphics" : "Photos";
  // files kept for download: Illustrator, InDesign, EPS, Photoshop, PDF, fonts. Only the Asset library page asks for them ({ docs: true })
  const docOf = (f) => (/\.(ai|ait|eps|indd|idml|psd|psb|pdf|otf|ttf|woff2?)$/i.exec(f.name || "") || /\.(ai|eps|indd|idml|psd|pdf|otf|ttf|woff2?)(?:\?|$)/i.exec(f.url || "") || [])[1];
  function cbAssets(b, o) {
    b = b || {}; const g = b.guide || {}, out = [], seen = new Set();
    const hid = new Set(b.hidden || []), add = (a) => { if (!a.url || seen.has(a.url) || (a.from === "guide" && hid.has(a.url))) return; seen.add(a.url); a.svg = isSvg(a); out.push(a); };
    (b.files || []).forEach((f, i) => { if (isVid(f)) add({ url: f.url, name: f.name, type: f.type, cat: f.cat && !CATS.includes(f.cat) ? f.cat : "Videos", themes: f.themes, video: true, from: "file", i }); else if (isImg(f)) add({ url: f.url, name: f.name, type: f.type, cat: f.cat || guess(f), themes: f.themes, from: "file", i }); else if (o && o.docs && docOf(f)) { const x = docOf(f).toUpperCase(), font = /^(OTF|TTF|WOFF2?)$/.test(x); add({ url: f.url, name: f.name, type: f.type, doc: x, noPdf: !!f.noPdf, parts: f.parts, cat: f.cat || (font ? "Fonts" : "Design files"), themes: f.themes, from: "file", i }); } });
    (g.logos || []).forEach((l) => add({ url: l.url, name: l.name || "Logo", cat: "Logos", from: "guide" }));
    add({ url: b.logo, name: "Logo", cat: "Logos", from: "guide" });
    ((g.photo || {}).samples || []).forEach((u, i) => add({ url: u, name: "Photo " + (i + 1), cat: "Photos", from: "guide" }));
    (g.sections || []).forEach((s) => (s.images || []).forEach((u) => add({ url: u, name: s.title || "Image", cat: "Photos", from: "guide" })));
    return out;
  }
  // a brand's own categories come after the usual ones; themes are a second label, several per file
  const uniq = (l) => [...new Set(l.filter(Boolean))];
  const cbAssetCats = (b) => uniq([...CATS, ...((b || {}).assetCats || []), ...((b || {}).files || []).map((f) => f.cat)]);
  const cbAssetThemes = (b) => uniq([...((b || {}).assetThemes || []), ...((b || {}).files || []).flatMap((f) => f.themes || [])]);
  // search reads the name, the category and the themes: "christmas photos" finds photos in the Christmas theme
  const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const cbAssetMatch = (a, q) => { const w = plain(q).split(/\s+/).filter(Boolean); if (!w.length) return true; const h = plain([a.name, a.cat, ...(a.themes || [])].join(" ")); return w.every((x) => h.includes(x) || (x.length > 3 && /s$/.test(x) && h.includes(x.slice(0, -1)))); };
  /* SVG colours: the hex colours an SVG uses, and a copy with some swapped */
  const txt = {};
  async function svgText(url) { if (!txt[url]) txt[url] = fetch(url).then((r) => r.ok ? r.text() : "").catch(() => ""); return txt[url]; }
  const norm = (h) => { h = h.toLowerCase(); return h.length === 4 ? "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h; };
  async function cbSvgColors(url) { const s = await svgText(url), set = new Set();
    (s.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) || []).forEach((h) => set.add(norm(h)));
    if (!set.size && /<(path|rect|circle|polygon|ellipse|text)\b/i.test(s)) set.add("#000000"); // no colour set means black
    return [...set]; }
  async function cbSvgRecolor(url, map) { let s = await svgText(url); if (!s || !map || !Object.keys(map).length) return url;
    s = s.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, (h) => map[norm(h)] || h);
    if (map["#000000"] && !/#[0-9a-f]{3,6}\b/i.test(await svgText(url))) s = s.replace(/<svg\b/i, `<svg fill="${map["#000000"]}"`);
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s); }
  /* a picker: category chips, search, grid. opts: { assets, onPick(a), onUpload(files, cat), U(url) } */
  function cbAssetPicker(el, opts) {
    const U = opts.U || ((u) => u), esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    let cat = el.dataset.cat || "All", theme = el.dataset.theme || "", q = "";
    const draw = () => { const A = opts.assets(), n = (c) => A.filter((a) => a.cat === c).length, T = uniq(A.flatMap((a) => a.themes || [])), cats = uniq([...CATS, ...A.map((a) => a.cat)]); if (theme && !T.includes(theme)) theme = el.dataset.theme = "";
      const L = A.filter((a) => (cat === "All" || a.cat === cat) && (!theme || (a.themes || []).includes(theme)) && cbAssetMatch(a, q));
      el.innerHTML = `<div class="cba-chips">${["All", ...cats].filter((c) => c === "All" || n(c) || c === cat).map((c) => `<button type="button" data-c="${esc(c)}" aria-pressed="${c === cat}">${esc(c)}<i>${c === "All" ? A.length : n(c)}</i></button>`).join("")}</div>
        <div class="cba-bar"><input type="search" placeholder="Search assets" value="${esc(q)}" aria-label="Search assets">${T.length ? `<select aria-label="Theme"><option value="">Any theme</option>${T.map((t) => `<option value="${esc(t)}"${t === theme ? " selected" : ""} data-noi18n>${esc(t)}</option>`).join("")}</select>` : ""}${opts.onUpload ? `<label class="btn sm">Upload${cat !== "All" ? " to " + esc(cat) : ""}<input type="file" accept="image/*,.svg" multiple hidden></label>` : ""}</div>
        <div class="cba-grid">${L.length ? L.map((a) => `<button type="button" data-u="${esc(a.url)}" title="${esc(a.name || "")}" aria-label="Place ${esc(a.name || "asset")}"><span style="background-image:url('${esc(U(a.url))}')"></span><em>${esc(a.name || "")}</em>${a.svg ? "<b>SVG</b>" : ""}</button>`).join("") : `<p class="note">${A.length ? "Nothing here yet." : "No assets yet. Upload logos, icons and photos."}</p>`}</div>`;
      el.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => { cat = el.dataset.cat = b.dataset.c; draw(); });
      const ts = el.querySelector(".cba-bar select"); if (ts) ts.onchange = () => { theme = el.dataset.theme = ts.value; draw(); };
      const s = el.querySelector("input[type=search]"); s.oninput = () => { q = s.value; const p = s.selectionStart; draw(); const s2 = el.querySelector("input[type=search]"); s2.focus(); s2.setSelectionRange(p, p); };
      const f = el.querySelector("input[type=file]"); if (f) f.onchange = async () => { const fs = [...f.files]; f.value = ""; if (fs.length) { await opts.onUpload(fs, cat === "All" ? null : cat); draw(); } };
      el.querySelectorAll("[data-u]").forEach((b) => { const pick = (a, at) => Promise.resolve(opts.onPick(a, at)).catch((e) => (window.cbToast || alert)("Couldn’t add it: " + e.message));
        b.onclick = () => { if (b._dragged) { b._dragged = false; return; } const a = opts.assets().find((x) => x.url === b.dataset.u); if (a) pick(a); };
        // drag a tile onto the artboard to drop it where you let go
        b.addEventListener("pointerdown", (e) => { const sx = e.clientX, sy = e.clientY; let gh = null;
          const mv = (ev) => { if (!gh && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 12) return; ev.preventDefault();
            if (!gh) { gh = b.cloneNode(true); gh.style.cssText = `position:fixed;z-index:9999;pointer-events:none;width:${b.offsetWidth}px;height:${b.offsetHeight}px;opacity:.85;transform:translate(-50%,-50%) scale(1.05);border-radius:10px;box-shadow:0 10px 30px #0006`; document.body.append(gh); }
            gh.style.left = ev.clientX + "px"; gh.style.top = ev.clientY + "px"; };
          const up = (ev) => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (!gh) return; gh.remove(); b._dragged = true; setTimeout(() => b._dragged = false, 400);
            const st = document.getElementById("stage"), r = st && st.getBoundingClientRect(); if (!r || ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
            const a = opts.assets().find((x) => x.url === b.dataset.u); if (a) pick(a, { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height }); };
          addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", up); });
        b.style.touchAction = "none"; }); };
    draw(); return { draw };
  }
  /* recolour panel for an SVG on the canvas. item keeps src (the original file) and recolor {from: to}; item.url becomes the recoloured copy */
  async function cbSvgColorUI(el, item, brandHex, onChange) { const src = item.src || item.url; if (!isSvg({ url: src, name: item.name || item.label })) { el.innerHTML = ""; return; }
    const cs = await cbSvgColors(src); if (!cs.length) { el.innerHTML = ""; return; } const map = item.recolor || {};
    el.innerHTML = `<b class="st" style="display:block;margin:8px 0 4px">SVG colours</b>` + cs.map((c) => `<div class="cba-rc"><i style="background:${c}" title="Original ${c}"></i><span>→</span>${brandHex.map((h) => `<button type="button" data-f="${c}" data-t="${h}" aria-label="Use ${h}" aria-pressed="${(map[c] || c) === h.toLowerCase()}" style="background:${h}"></button>`).join("")}<input type="color" data-f="${c}" value="${map[c] || c}" aria-label="Custom colour"></div>`).join("") + (Object.keys(map).length ? `<button type="button" class="btn sm" data-reset>Original colours</button>` : "");
    const apply = async () => { item.src = src; item.recolor = map; if (!Object.keys(map).length) { delete item.recolor; item.url = src; } else item.url = await cbSvgRecolor(src, map); onChange(item.url); cbSvgColorUI(el, item, brandHex, onChange); };
    el.querySelectorAll("button[data-f]").forEach((b) => b.onclick = () => { if (b.dataset.t.toLowerCase() === b.dataset.f) delete map[b.dataset.f]; else map[b.dataset.f] = b.dataset.t.toLowerCase(); apply(); });
    el.querySelectorAll("input[data-f]").forEach((x) => x.onchange = () => { map[x.dataset.f] = x.value.toLowerCase(); apply(); });
    const r = el.querySelector("[data-reset]"); if (r) r.onclick = () => { Object.keys(map).forEach((k) => delete map[k]); apply(); }; }
  if (!document.getElementById("cba-css")) { const st = document.createElement("style"); st.id = "cba-css"; st.textContent = `
.cba-chips{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px}.cba-chips button{font:700 11px 'Space Mono',monospace;text-transform:uppercase;border:2px solid var(--ink,#14100f);background:#fff;color:#14100f;padding:3px 7px;cursor:pointer;display:inline-flex;gap:5px;align-items:center}
.cba-chips button i{font-style:normal;opacity:.55}.cba-chips button[aria-pressed=true]{background:var(--ink,#14100f);color:#fff}
.cba-bar{display:flex;gap:6px;margin-bottom:6px}.cba-bar input{flex:1;min-width:0;border:2px solid var(--ink,#14100f);padding:6px 8px;font:14px Inter,system-ui,sans-serif}
.cba-bar select{min-width:0;max-width:40%;border:2px solid var(--ink,#14100f);background:#fff;color:#14100f;padding:6px;font:13px Inter,system-ui,sans-serif}@media (max-width:600px){.cba-bar select{font-size:16px}}
.cba-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;max-height:300px;overflow:auto}
.cba-grid button{position:relative;border:2px solid var(--ink,#14100f);background:#fff;padding:0;cursor:copy;display:grid;grid-template-rows:64px auto;text-align:left}
.cba-grid button span{background:#f4f2ef center/contain no-repeat;margin:3px}.cba-grid em{font:500 10px Inter,system-ui,sans-serif;font-style:normal;color:#14100f;padding:0 4px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cba-rc{display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin-bottom:4px}.cba-rc i,.cba-rc button{width:22px;height:22px;border:2px solid var(--ink,#14100f);padding:0;cursor:pointer}.cba-rc button[aria-pressed=true]{outline:2px solid var(--ink,#14100f);outline-offset:1px}.cba-rc input{width:28px;height:24px;padding:0;border:0}
.cba-grid b{position:absolute;top:2px;right:2px;font:700 8px 'Space Mono',monospace;background:var(--ink,#14100f);color:#fff;padding:1px 3px}
/* phone: one swipeable row of small chips, search + upload on one line, the grid gets the room */
@media (max-width:600px){
.assets,.wsl-a .assets{gap:8px!important;margin:0!important;border:0!important;padding:0!important}
.assets>.row{display:flex!important;align-items:center;justify-content:space-between;gap:8px}.assets>.row .btn{width:auto!important;min-height:36px!important;padding:6px 12px!important;font-size:12px!important}
.cba-chips{flex-wrap:nowrap!important;overflow-x:auto;gap:6px!important;margin:0 -2px 8px!important;padding:2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.cba-chips::-webkit-scrollbar{display:none}
.cba-chips button{flex:0 0 auto!important;width:auto!important;min-width:0!important;min-height:34px!important;height:34px!important;padding:0 12px!important;font-size:12px!important;white-space:nowrap;border-radius:999px}
.cba-bar{gap:8px!important;align-items:stretch}.cba-bar input{height:40px!important;min-height:0!important;font-size:16px!important;padding:0 10px!important}.cba-bar .btn{width:auto!important;min-height:40px!important;padding:0 12px!important;font-size:12px!important;display:inline-flex;align-items:center;white-space:nowrap}
.cba-grid{grid-template-columns:repeat(3,1fr)!important;gap:8px!important;max-height:none!important;overflow:visible!important}
.cba-grid button{grid-template-rows:1fr auto!important;aspect-ratio:1;min-height:0!important;width:auto!important;padding:0!important}.cba-grid em{font-size:11px!important;padding:2px 6px 4px!important}}`; document.head.append(st); }
  Object.assign(window, { CB_ASSET_CATS: CATS, cbAssets, cbAssetCats, cbAssetThemes, cbAssetMatch, cbAssetPicker, cbSvgColors, cbSvgRecolor, cbSvgColorUI, cbIsSvg: isSvg });
})();
