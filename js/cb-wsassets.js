/* Web builder: the Assets and Brand panels.
   Assets lists what the page's brand has in its Workshop library (photos, vectors, designs, packaging, video). Drag one onto the page,
   or tap it to swap the selected photo. The page gets its own copy, uploaded like any site photo; nothing changes in the Workshop.
   Brand shows the logos, colors and fonts of the brand kit, ready to use on the selected part. Uses window.__wbHost (desk/builder.html). */
(function () {
  const W = window.__wbHost; if (!W) return; const $ = (s, r) => (r || document).querySelector(s), esc = W.esc;
  const API = "/calendar/api/", MAXW = 2400, MAX_VID = 4 * 1024 * 1024, PAGE = 48;
  const TABS = [["photo", "Photos"], ["vector", "Vectors"], ["design", "Designs"], ["pack", "Packaging"], ["video", "Video"]];
  const box = $("#assetv"), bbox = $("#brandv"); if (!box) return;
  const brandId = () => W.norm(W.site ? W.site.clientId : ($("#br") || {}).value || "");
  const say = (t) => { const s = $("#st"); if (s) s.textContent = t; const m = $("#asM"); if (m) m.textContent = t; };
  const css = document.createElement("style");
  css.textContent = `.as{padding:12px 10px 18px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;font:13px/1.4 Inter,system-ui,sans-serif}.as h2{padding:0!important;font:600 15px Inter,system-ui,sans-serif!important;color:var(--n5)!important}
.as-top{display:flex;gap:6px;align-items:center}.as-top input{flex:1;min-width:0;height:34px;border:1px solid var(--n3);border-radius:8px;padding:0 10px;font:13.5px Inter,system-ui,sans-serif}.as-top button{all:unset;cursor:pointer;display:grid;place-items:center;width:34px;height:34px;border-radius:8px;border:1px solid var(--n3);flex:none;box-sizing:border-box}.as-top svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.as-k{display:flex;flex-wrap:wrap;gap:6px}.as-k button{border:1px solid var(--n3);border-radius:999px;background:var(--n0);color:var(--n5);font:600 12.5px Inter,system-ui,sans-serif;padding:6px 11px;min-height:30px;cursor:pointer}.as-k button[aria-pressed=true]{background:var(--n5);border-color:var(--n5);color:#fff}
.as-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:10px 8px}.as-t{cursor:grab;display:grid;gap:4px;min-width:0;border-radius:9px;-webkit-user-select:none;user-select:none}.as-t:active{cursor:grabbing}.as-t.busy{opacity:.5;pointer-events:none}
.as-p{aspect-ratio:1;border:1px solid var(--n2);border-radius:9px;overflow:hidden;display:grid;place-items:center;color:var(--n4);font:600 11px Inter,system-ui,sans-serif;text-align:center;background:repeating-conic-gradient(#f1f1f0 0 25%,#fbfbfa 0 50%) 0 0/14px 14px}.as-t:hover .as-p,.as-t:focus-visible .as-p{border-color:var(--n5)}.as-p img{width:100%;height:100%;object-fit:contain;pointer-events:none}.as-p.c img{object-fit:cover}
.as-t span{font-size:12px;line-height:1.3;color:var(--n5);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}.as .note{margin:0;font-size:12.5px}.as-m:empty{display:none}
.as-b{all:unset;cursor:pointer;font:600 13px Inter,system-ui,sans-serif;color:var(--n5);padding:4px 0}.as-b:hover{text-decoration:underline}
.br-c{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:8px}.br-c button{all:unset;cursor:pointer;aspect-ratio:1;border-radius:9px;border:1px solid rgba(0,0,0,.18);box-sizing:border-box}.br-f{display:grid;gap:6px}.br-f button{all:unset;cursor:pointer;border:1px solid var(--n3);border-radius:9px;padding:9px 11px;font-size:16px;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.br-f button:hover{background:var(--n1)}`;
  document.head.append(css);

  /* ---------- the brand's Workshop library ---------- */
  const libs = new Map(), thumbs = new Map(), placed = new Map(), docs = new Map();
  let kind = "photo", q = "", shown = PAGE, inFile = null, turn = 0;
  async function ws(p, o = {}) { const { brand, ...r } = o, res = await fetch("/workshop/api/" + p, { ...r, headers: { "x-workshop-brand": brand || brandId(), ...(r.body ? { "content-type": "application/json" } : {}) } });
    if (!res.ok) { let m = ""; try { m = (await res.json()).error; } catch (e) {} throw new Error(m || (res.status === 401 || res.status === 403 ? "Sign in to the studio again to open the Workshop’s files" : "The Workshop didn’t answer")); } return res; }
  async function library(brand, again) { const L = libs.get(brand); if (L && !again && Date.now() - L.at < 120000) return L;
    const lib = await (await ws("library", { brand, cache: "no-store" })).json(), fold = new Map((lib.folders || []).map((f) => [f.id, f.name])), items = [], no = (t) => (t || []).some((x) => /^(do not place|no usar|brush tip|mask|practice|poster|web still)$/i.test(x)), piece = (a) => !a.link && /\S · \S/.test(a.name || ""); // left out: brush stamps, masks, and layers pulled out of an imported Photoshop file
    const drawn = new Map((lib.assets || []).filter((a) => a.smart).map((a) => [a.smart.key, a]));
    for (const a of lib.assets || []) { if (a.smart || a.missing || no(a.tags) || piece(a)) continue; const m = a.mime || "", k = m === "image/svg+xml" ? "vector" : /^image\//.test(m) ? "photo" : /^video\//.test(m) ? "video" : ""; if (!k) continue;
      items.push({ key: "a:" + a.id, kind: k, id: a.id, asset: a, name: clean(a.name), at: a.createdAt || "", find: [a.name, ...(a.tags || []), fold.get(a.folderId) || ""].join(" ").toLowerCase() }); }
    const FK = { vector: "vector", design: "design", layout: "design", presentation: "design", whiteboard: "design", packaging: "pack", model3d: "pack", video: "video" };
    for (const f of lib.files || []) { const k = FK[f.kind]; if (!k || f.trashedAt) continue; const d = drawn.get("file:" + f.id);
      items.push({ key: "f:" + f.id, kind: k, id: f.id, file: f, drawn: d && d.smart.version === f.updatedAt ? d : null, name: f.name || "Untitled", at: f.updatedAt || "", find: [f.name, f.kind, fold.get(f.folderId) || ""].join(" ").toLowerCase() }); }
    items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)); const out = { at: Date.now(), items, brand }; libs.set(brand, out); return out; }
  const clean = (n) => String(n || "Untitled").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").trim();
  // a camera's or generator's file name says nothing about the picture: leave the description out, so Check this page asks for one
  const altOf = (n) => { const s = clean(n).replace(/-+/g, " ").trim(); return /[a-záéíóúñ]{3}/i.test(s) && !/^(img|dsc|dscn|pxl|image|photo|foto|screenshot|captura|untitled|frame|artboard|chatgpt)\b/i.test(s) && !/\d{5,}|[0-9a-f]{12,}/i.test(s) ? s.slice(0, 120) : ""; };

  /* ---------- finished pictures ---------- */
  let going = 0; const queue = []; const slot = (f) => new Promise((ok, no) => { queue.push([f, ok, no]); pump(); });
  function pump() { while (going < 3 && queue.length) { const [f, ok, no] = queue.shift(); going++; f().then(ok, no).finally(() => { going--; pump(); }); } }
  async function frames(it, brand) { const k = brand + it.id + it.file.updatedAt; if (!docs.has(k)) docs.set(k, ws("files/" + it.id, { brand }).then((r) => r.json()).catch((e) => { docs.delete(k); throw e; })); const doc = await docs.get(k), out = [];
    (doc.pages || []).forEach((p) => (p.children || []).forEach((n) => { if (n.type === "FRAME" && n.visible !== false && !n.master) out.push({ page: p, node: n }); })); return { doc, out }; }
  // a frame as art with its words turned into outlines, so no font is needed to show it; nothing is saved in the Workshop
  async function art(it, brand, fid) { const { doc, out } = await frames(it, brand), f = fid ? out.find((x) => x.node.id === fid) : out[0]; if (!f) throw new Error(`“${it.name}” is empty`);
    const { pages, web, photo, video, ...rest } = doc, r = await (await ws("vector/artwork", { brand, method: "POST", body: JSON.stringify({ doc: { ...rest, pages: [{ ...f.page, children: [] }] }, board: f.node }) })).json();
    return { svg: r.svg, w: r.width, h: r.height, notes: r.notes || [], name: out.length > 1 && f.node.name ? `${it.name}, ${f.node.name}` : it.name }; }
  const picOf = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => no(new Error("That picture couldn’t be drawn")); i.src = src; });
  async function raster(svg, w, h, max) { const u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); try { const i = await picOf(u), k = Math.min(max / Math.max(w, h), 3), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("That picture couldn’t be drawn"))), "image/png")); } finally { URL.revokeObjectURL(u); } }
  // only drawing in a vector: no scripts, no outside links
  function safeSvg(t) { const d = new DOMParser().parseFromString(t, "image/svg+xml"), r = d.documentElement; if (!r || r.nodeName.toLowerCase() !== "svg" || d.querySelector("parsererror")) throw new Error("That vector file couldn’t be read");
    r.querySelectorAll("script,foreignObject,iframe,object,embed").forEach((x) => x.remove());
    for (const x of [r, ...r.querySelectorAll("*")]) for (const a of [...x.attributes]) if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !/^(#|data:image\/)/i.test(a.value.trim()))) x.removeAttribute(a.name);
    const vb = (r.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number), n = (k, i) => (/%/.test(r.getAttribute(k) || "") ? 0 : parseFloat(r.getAttribute(k))) || vb[i] || 0, w = n("width", 2) || 600, h = n("height", 3) || 600; if (!r.getAttribute("viewBox")) r.setAttribute("viewBox", `0 0 ${w} ${h}`); r.setAttribute("width", w); r.setAttribute("height", h);
    return { svg: new XMLSerializer().serializeToString(d), w, h }; }
  // words left live in a vector need their font inside it: a picture on a page can't use the page's fonts
  const data64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  async function withFonts(svg, brand) { if (!/<text[\s>]/i.test(svg)) return { svg, notes: [] }; const want = new Set([...svg.matchAll(/font-family\s*[:=]\s*["']?([^;">]+)/gi)].flatMap((m) => m[1].replace(/&(quot|apos|#39);/g, "").split(",")).map((x) => x.replace(/["']/g, "").trim().toLowerCase()).filter(Boolean)); let faces = "", got = new Set();
    try { const t = await (await ws("fonts.css", { brand })).text(); for (const m of t.matchAll(/@font-face\{font-family:"([^"]+)"[^}]*?url\("\/(?:workshop\/)?api\/([^"]+)"\)[^}]*\}/g)) if (want.has(m[1].toLowerCase())) { faces += m[0].replace(/url\("[^"]+"\)/, `url("${await data64(await (await ws(m[2], { brand })).blob())}")`); got.add(m[1].toLowerCase()); } } catch (e) {}
    return { svg: faces ? svg.replace(/(<svg[^>]*>)/i, (m) => `${m}<style>${faces}</style>`) : svg, notes: got.size ? [] : ["Its words may show in a different font. In the Workshop, turn the words into outlines to keep them exact."] }; }

  async function thumb(it, brand, fid) { const k = [brand, it.key, fid || "", it.at].join("|"); if (thumbs.has(k)) return thumbs.get(k);
    const p = slot(async () => { let b = null;
      if (it.asset) b = /^video\//.test(it.asset.mime) ? null : await (await ws(`assets/${it.id}?w=320`, { brand })).blob();
      else if (it.kind === "pack" || it.kind === "video") b = await (await ws(`files/${it.id}/still`, { brand })).blob();
      else if (it.drawn && !fid) b = await (await ws(`assets/${it.drawn.id}?w=320`, { brand })).blob();
      else { const a = await art(it, brand, fid); b = await raster(a.svg, a.w, a.h, 320); }
      return b ? URL.createObjectURL(b) : ""; }); thumbs.set(k, p); p.catch(() => thumbs.delete(k)); return p; }

  /* ---------- the page's own copy ---------- */
  async function upload(blob, name, cid) { const ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/svg+xml": ".svg", "image/gif": ".gif", "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov" }[blob.type] || "";
    let f = new File([blob], name.slice(0, 80) + ext, { type: blob.type }); if (window.cbShrink) f = (await cbShrink(f)).file; // the original stays in the Workshop, so no second one goes to Drive
    const r = await fetch(API + "upload?kind=site&nodrive=1&name=" + encodeURIComponent(f.name) + (cid ? "&client=" + encodeURIComponent(cid) : ""), { method: "POST", credentials: "same-origin", headers: { "content-type": f.type }, body: f });
    if (!r.ok) { let m = ""; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || "The upload didn’t go through"); } return W.absUrl((await r.json()).url); }
  async function ready(it, fid) { if (it.url) return { url: it.url, name: it.name, notes: [] }; const brand = it.brand, cid = W.site.clientId || "", key = [brand, cid, it.key, fid || "", it.at].join("|"); if (placed.has(key)) return placed.get(key);
    const make = async () => { let blob, w, h, name = it.name, notes = [];
      if (it.kind === "video") { if (it.asset) { if (it.asset.bytes > MAX_VID) throw tooBig(it.asset.bytes); blob = await (await ws("assets/" + it.id, { brand })).blob(); }
        else { const J = await (await ws(`files/${it.id}/video/jobs`, { brand })).json(), j = J.find((x) => x.status === "done" && x.kind === "mp4"); if (!j) throw new Error(`“${it.name}” has no finished video yet. Render it in the Workshop, then try again.`); if ((j.rows[0] || {}).bytes > MAX_VID) throw tooBig(j.rows[0].bytes); blob = await (await ws(`video/jobs/${j.id}/file/0`, { brand })).blob(); }
        if (blob.size > MAX_VID) throw tooBig(blob.size); return { url: await upload(blob, name, cid), name, notes, video: true }; }
      if (it.kind === "pack") { let r; try { r = await ws(`files/${it.id}/still`, { brand }); } catch (e) { throw new Error(`“${it.name}” has no picture yet. Open it in the Workshop once and it makes one.`); } blob = await r.blob(); }
      else if (it.asset && it.asset.mime !== "image/svg+xml") { const a = it.asset, odd = !/^image\/(jpeg|png|webp|gif)$/.test(a.mime), big = Math.max(a.width || 0, a.height || 0) > MAXW && a.mime !== "image/gif"; blob = await (await ws(`assets/${it.id}${odd || big ? "?w=2048" : ""}`, { brand })).blob(); if (!/^image\/(jpeg|png|webp|gif)$/.test(blob.type)) throw new Error("That kind of picture can’t go on a web page. Save it as a JPG or PNG in the Workshop first."); w = a.width; h = a.height; }
      else { let svg; if (it.asset) ({ svg, w, h } = safeSvg(await (await ws("assets/" + it.id, { brand })).text())); else { const a = await art(it, brand, fid); ({ w, h, name, notes } = a); svg = safeSvg(a.svg).svg; }
        const f = await withFonts(svg, brand); svg = f.svg; notes = [...notes, ...f.notes];
        // plain drawings stay vectors, sharp at any size; art with photos in it becomes a picture
        if (!/<image[\s>]/i.test(svg) && svg.length < 400000) { try { return { url: await upload(new Blob([svg], { type: "image/svg+xml" }), name, cid), name, notes, w, h }; } catch (e) {} }
        blob = await raster(svg, w, h, MAXW); }
      return { url: await upload(blob, name, cid), name, notes, w, h }; };
    const p = make(); placed.set(key, p); p.catch(() => placed.delete(key)); return p; }
  const tooBig = (n) => new Error(`That video is ${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB. A web page needs 4 MB or less, so export a shorter or smaller one from the Workshop.`);

  /* ---------- onto the page ---------- */
  const near = (d, id) => id && d.querySelector(`[data-e="${id}"]`);
  const inShared = (el) => !!(el && el.closest("[data-shared]"));
  const media = (r, id) => { const e = document.createElement(r.video ? "video" : "img"); e.dataset.e = id; e.setAttribute("src", r.url);
    if (r.video) { e.setAttribute("data-cb-vid", ""); e.setAttribute("controls", ""); e.setAttribute("playsinline", ""); e.setAttribute("preload", "metadata"); e.setAttribute("aria-label", altOf(r.name) || "Video"); }
    else { const a = altOf(r.name); if (a) e.setAttribute("alt", a); e.setAttribute("loading", "lazy"); } return e; };
  function swap(el, r) { if (r.video) return beside(el, r, "after"); W.select(el.dataset.e); el.setAttribute("src", r.url); el.removeAttribute("srcset"); el.removeAttribute("sizes"); const p = el.closest("picture"); if (p) p.querySelectorAll("source").forEach((x) => x.remove());
    const a = altOf(r.name); if (a) el.setAttribute("alt", a); else el.removeAttribute("alt"); W.syncFromDom("Photo"); W.panel(); }
  function beside(el, r, where) { const id = W.uid("e"), m = media(r, id); if (where === "in") el.append(m); else if (where === "before") el.before(m); else el.after(m); added(id, r); }
  function added(id, r) { W.syncFromDom("Photo"); W.site.styles = W.site.styles || {}; W.site.styles[id] = { d: { "max-width": "100%", height: "auto", ...(r.w && r.w < 1200 && !r.video ? { width: Math.round(r.w) + "px" } : {}) } }; W.dirty("Photo", true); W.setSel(id); W.repaint(); }
  function section(r) { const id = W.uid("e"), m = media(r, id); m.removeAttribute("data-e"); m.setAttribute("style", "display:block;max-width:100%;height:auto;margin:0 auto"); W.addBlock(`<section style="padding:48px 24px">${m.outerHTML}</section>`, "", r.video ? "Video" : "Photo"); }
  function backdrop(el, r) { W.select(el.dataset.e); W.setStyle("background-image", `url("${r.url}")`, 1); W.setStyle("background-size", "cover", 1); W.setStyle("background-position", "center"); W.panel(); }
  async function put(it, fid, at, tile) { const s = W.site; if (!s) return say("Open a page first."); if (tile) tile.classList.add("busy"); say(it.kind === "video" ? "Adding the video…" : "Adding the picture…");
    try { const r = await ready(it, fid); if (W.site !== s) return say("The page changed while that was loading, so nothing was added. Try again."); const d = W.cdoc();
      if (at.how === "section") section(r); else { const el = near(d, at.e); if (!el) return say("That part of the page is gone. Try again."); if (at.how === "swap") swap(el, r); else if (at.how === "back") backdrop(el, r); else beside(el, r, at.how); }
      const m = $("#asM"); if (m) m.textContent = r.notes.length ? r.notes[0] : at.how === "swap" ? "Photo swapped." : "Added to the page."; if (window.innerWidth <= 900) W.closeSheets(); return true;
    } catch (e) { say(e.message); if (window.innerWidth > 900 || !$("#asM")) return; } finally { if (tile) tile.classList.remove("busy"); } }

  // where a drop lands: on a photo it swaps it; anywhere else it goes before or after the part under the pointer
  function spot(e) { const d = W.cdoc(); let t = e.target.nodeType === 1 ? e.target : e.target.parentElement; t = t && t.closest("[data-e]"); if (!t) return { how: "section" }; if (inShared(t)) return { no: "The header is shared by every page. Open it under Pages to change it." };
    if (W.fromData(t)) return { no: "That part fills itself in from your projects." };
    if (t.tagName === "IMG") return t.dataset.cbField ? { no: "That photo changes by itself with each product. Drop next to it instead." } : { how: "swap", e: t.dataset.e, el: t };
    const w = d.defaultView; while (t.parentElement && t.parentElement !== d.body && t.parentElement.dataset.e && (/^inline/.test(w.getComputedStyle(t).display) || /^(A|BUTTON|LI|SVG|TR|TD|TH|TBODY|THEAD|OPTION|SOURCE)$/i.test(t.tagName))) t = t.parentElement;
    const kids = [...t.children].filter((x) => x.dataset.e && x.getClientRects().length && !/^(absolute|fixed)$/.test(w.getComputedStyle(x).position)), top = t.parentElement === d.body;
    if (kids.length && !/^(H\d|P)$/.test(t.tagName)) { let best = null, bd = 1e9; for (const k of kids) { const r = k.getBoundingClientRect(), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), D = Math.hypot(dx, dy); if (D < bd) { bd = D; best = k; } } t = best; } else if (top) return { how: "in", e: t.dataset.e, el: t };
    const r = t.getBoundingClientRect(), pc = t.parentElement && w.getComputedStyle(t.parentElement), row = pc && (/flex/.test(pc.display) ? /^row/.test(pc.flexDirection) : /grid/.test(pc.display) && pc.gridTemplateColumns.split(" ").length > 1);
    return { how: (row ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2) ? "before" : "after", e: t.dataset.e, el: t, row }; }
  let drag = null; const MIME = "application/x-cb-asset";
  function mark(at) { const d = W.cdoc(); if (!d || !d.body) return; let m = d.getElementById("cb-drop"); if (!at || at.no || !at.el) { if (m) m.remove(); return; } if (!m) { m = d.createElement("div"); m.id = "cb-drop"; d.body.append(m); }
    const r = at.el.getBoundingClientRect(), b = "position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;";
    m.style.cssText = at.how === "swap" || at.how === "in" ? `${b}left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;outline:4px solid #2f6fed;outline-offset:-4px;background:rgba(47,111,237,.14)` : at.row ? `${b}left:${(at.how === "before" ? r.left : r.right) - 2}px;top:${r.top}px;width:5px;height:${r.height}px;background:#2f6fed;border-radius:3px` : `${b}left:${r.left}px;top:${(at.how === "before" ? r.top : r.bottom) - 2}px;width:${r.width}px;height:5px;background:#2f6fed;border-radius:3px`; }
  function wire() { const d = W.cdoc(); if (!d || d.__cbAs) return; d.__cbAs = true;
    d.addEventListener("dragover", (e) => { if (!drag) return; const at = spot(e); mark(at); if (at.no) { say(at.no); return; } e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
    d.addEventListener("dragleave", (e) => { if (drag && !e.relatedTarget) mark(null); });
    d.addEventListener("drop", (e) => { if (!drag) return; e.preventDefault(); const g = drag, at = spot(e); drag = null; mark(null); if (at.no) return say(at.no); delete at.el; put(g.it, g.fid, at, g.tile); }); }
  $("#cv").addEventListener("load", wire); wire();

  function menu(tile, it, fid) { const d = W.cdoc(), el = W.selEl && W.selEl(), ok = el && el.dataset.e && !inShared(el) && !W.fromData(el);
    if (ok && el.tagName === "IMG" && !el.dataset.cbField && it.kind !== "video") return put(it, fid, { how: "swap", e: el.dataset.e }, tile);
    if (!W.site) return say("Open a page first."); const L = [], top = ok && el.parentElement === d.body;
    if (ok) { L.push([top ? "Add inside the selected section" : "Add after the selected part", { how: top ? "in" : "after", e: el.dataset.e }]); if (it.kind !== "video" && el.tagName !== "IMG") L.push(["Use as its background", { how: "back", e: el.dataset.e }]); } L.push(["Add as a new section", { how: "section" }]);
    document.querySelectorAll(".sp-pop").forEach((x) => x.remove()); const m = document.createElement("div"); m.className = "sp-pop"; m.setAttribute("role", "menu"); m.innerHTML = L.map(([t], i) => `<button type="button" role="menuitem" data-i="${i}">${t}</button>`).join(""); document.body.append(m);
    const r = tile.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + "px"; m.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8)) + "px"; m.firstChild.focus();
    const out = (e) => { if (!m.contains(e.target)) shut(); }, key = (e) => { const B = [...m.children], i = B.indexOf(document.activeElement); if (e.key === "Escape") { shut(); tile.focus(); } else if (/^Arrow(Down|Up)$/.test(e.key)) { e.preventDefault(); B[(i + (e.key === "ArrowDown" ? 1 : B.length - 1)) % B.length].focus(); } }, shut = () => { m.remove(); removeEventListener("pointerdown", out, true); removeEventListener("keydown", key); };
    setTimeout(() => addEventListener("pointerdown", out, true), 0); addEventListener("keydown", key); m.onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b) return; shut(); put(it, fid, L[+b.dataset.i][1], tile); }; }

  /* ---------- the panel ---------- */
  const eye = window.IntersectionObserver && new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { eye.unobserve(e.target); if (e.target.__more) e.target.__more(); else if (e.target.__see) e.target.__see(); } }), { rootMargin: "160px" });
  function tileOf(it, fid, name) { const t = document.createElement("div"); t.className = "as-t"; t.tabIndex = 0; t.setAttribute("role", "button"); t.draggable = true; t.title = name || it.name; t.innerHTML = `<div class="as-p${it.asset && it.kind === "photo" && it.asset.mime === "image/jpeg" ? " c" : ""}"></div><span>${esc(name || it.name)}</span>`;
    const p = t.firstChild; t.__see = () => (it.url ? Promise.resolve(it.url) : thumb(it, it.brand, fid)).then((u) => { p.innerHTML = u ? `<img src="${esc(u)}" alt="">` : "Video"; }).catch(() => { p.textContent = it.kind === "video" ? "Video" : "No picture yet"; }); if (eye) eye.observe(t); else t.__see();
    const go = async () => { if (it.file && !fid && /^(vector|design)$/.test(it.kind)) { t.classList.add("busy"); try { const { out } = await frames(it, it.brand); if (out.length > 1) { inFile = it; return paint(); } } catch (e) { return say(e.message); } finally { t.classList.remove("busy"); } } menu(t, it, fid); };
    t.onclick = go; t.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    t.ondragstart = (e) => { drag = { it, fid, tile: t }; e.dataTransfer.setData(MIME, it.key); e.dataTransfer.effectAllowed = "copy"; const i = p.querySelector("img"); if (i) e.dataTransfer.setDragImage(i, 30, 30); }; t.ondragend = () => { drag = null; mark(null); }; return t; }
  async function paint(again) { if (box.hidden) return; const me = ++turn, brand = brandId();
    if (!box.firstChild) { box.className = "as"; box.innerHTML = `<h2>Assets</h2><div class="as-top"><input type="search" id="asQ" placeholder="Search" aria-label="Search the Workshop’s files"><button type="button" id="asR" title="Look again for new files" aria-label="Look again for new files"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/></svg></button></div><div class="as-k" role="group" aria-label="Kind of file">${TABS.map(([k, n]) => `<button type="button" data-k="${k}">${n}</button>`).join("")}</div><p class="note as-m" id="asM" role="status"></p><div id="asL"></div><p class="note" data-notip id="asH">Drag onto the page, or tap to swap the selected photo.</p>`;
      let t; $("#asQ").oninput = (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim().toLowerCase(); shown = PAGE; inFile = null; paint(); }, 160); }; $("#asR").onclick = () => { inFile = null; paint(true); }; $(".as-k", box).onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) { kind = b.dataset.k; shown = PAGE; inFile = null; $("#asM").textContent = ""; paint(); } }; }
    box.querySelectorAll("[data-k]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === kind))); const L = $("#asL"); $("#asQ").placeholder = "Search " + (W.brandName(brand) || "files");
    if (!libs.has(brand) || again) L.innerHTML = '<p class="note" data-notip>Opening the Workshop’s files…</p>'; let lib;
    try { lib = await library(brand, again); } catch (e) { if (me === turn) { L.innerHTML = `<p class="note" data-notip>${esc(e.message)}.</p><button type="button" class="as-b">Try again</button>`; $("button", L).onclick = () => paint(true); } return; } if (me !== turn) return;
    lib.items.forEach((x) => (x.brand = brand)); const g = document.createElement("div"); g.className = "as-g"; if (inFile && inFile.brand !== brand) inFile = null;
    if (inFile) { const it = inFile, { out } = await frames(it, brand); if (me !== turn) return; const b = document.createElement("button"); b.type = "button"; b.className = "as-b"; b.textContent = "‹ All files"; b.onclick = () => { inFile = null; paint(); }; out.slice(0, 200).forEach((f, i) => g.append(tileOf(it, f.node.id, f.node.name || `Page ${i + 1}`))); const h = document.createElement("p"); h.className = "note"; h.dataset.notip = ""; h.textContent = it.name; L.replaceChildren(b, h, g); return; }
    const words = q.split(/\s+/).filter(Boolean), all = lib.items.filter((x) => x.kind === kind && words.every((w) => x.find.includes(w)));
    if (!all.length) { const n = TABS.find((x) => x[0] === kind)[1].toLowerCase(); L.innerHTML = `<p class="note" data-notip>${q ? `Nothing in ${n} matches “${esc(q)}”.` : `No ${n} in ${esc(W.brandName(brand) || "this brand")}’s Workshop yet.`}</p>`; return; }
    all.slice(0, shown).forEach((x) => g.append(tileOf(x))); L.replaceChildren(g);
    if (all.length > shown) { const more = document.createElement("button"); more.type = "button"; more.className = "as-b"; more.textContent = `Show more (${all.length - shown})`; more.onclick = more.__more = () => { if (more.isConnected) { shown += PAGE; paint(); } }; L.append(more); if (eye) eye.observe(more); } }

  /* ---------- the brand kit ---------- */
  let use = "color";
  function paintBrand() { if (!bbox || bbox.hidden) return; const cid = brandId(), b = W.brand(cid), v = W.brandVars(cid), logos = ((b.guide || {}).logos || []).filter((x) => x.url), cols = (b.colors || []).filter((c) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.hex || "")), fonts = [...new Set([...(((b.guide || {}).type) || []).map((t) => t.name), ...(b.fonts || []).map((f) => f.name)].filter(Boolean))];
    bbox.className = "as"; bbox.innerHTML = `<h2>${esc(v.name || "Brand")}</h2><p class="note as-m" id="brM" role="status" data-notip></p><b>Logos</b><div class="as-g" id="brL"></div><b>Colors</b><div class="as-k" role="group" aria-label="Where a color goes"><button type="button" data-u="color" aria-pressed="${use === "color"}">Text</button><button type="button" data-u="background-color" aria-pressed="${use !== "color"}">Background</button></div><div class="br-c">${cols.map((c) => `<button type="button" data-c="${esc(c.hex)}" style="background:${esc(c.hex)}" title="${esc(c.name || c.hex)}" aria-label="${esc(c.name || c.hex)}"></button>`).join("") || '<p class="note" data-notip style="grid-column:1/-1">No colors in the brand kit yet.</p>'}</div><b>Fonts</b><div class="br-f">${fonts.map((f) => `<button type="button" data-f="${esc(f)}" style="font-family:'${esc(f.replace(/'/g, ""))}',system-ui">${esc(f)}</button>`).join("") || '<p class="note" data-notip>No fonts in the brand kit yet.</p>'}</div><p class="note" data-notip>Select a part of the page, then tap a color or font to use it there.</p>`;
    const g = $("#brL"); logos.slice(0, 24).forEach((l, i) => { const u = W.absUrl(l.url), t = tileOf({ key: "logo:" + i, kind: "logo", url: u, name: l.name || l.label || (v.name || "Brand") + " logo", at: "" }); if (l.bg) $(".as-p", t).style.background = l.bg; g.append(t); }); if (!logos.length) g.innerHTML = '<p class="note" data-notip style="grid-column:1/-1">No logos in the brand kit yet.</p>';
    const set = (p, x) => { const el = W.selEl(); if (!el || inShared(el)) { $("#brM").textContent = "Select a part of the page first."; return; } $("#brM").textContent = ""; W.setStyle(p, x); W.panel(); };
    bbox.onclick = (e) => { const u = e.target.closest("[data-u]"), c = e.target.closest("[data-c]"), f = e.target.closest("[data-f]"); if (u) { use = u.dataset.u; paintBrand(); } else if (c) set(use, c.dataset.c); else if (f) set("font-family", `'${f.dataset.f.replace(/'/g, "")}', sans-serif`); }; }

  document.addEventListener("cb-tab", (e) => { if (e.detail === "assets") paint(); if (e.detail === "brand") paintBrand(); });
  document.addEventListener("cb-site-open", () => { inFile = null; shown = PAGE; paint(); paintBrand(); }); $("#br").addEventListener("change", () => setTimeout(() => { inFile = null; paint(); paintBrand(); }, 0));
})();
