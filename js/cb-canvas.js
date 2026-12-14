/* Brand canvas (desk/canvas.html): one brand's templates, post graphics, video projects, components and assets on one
   infinite canvas, like one Figma file. Grid view shows every frame grouped in sections; asset view steps frame by frame.
   Frames are drawn with calendar/templates.js (cbRenderCustom) and edits save back to the same tmpl / posts / brand docs.
   Layout (sections, frame places) lives in brand.canvas; components use the Workshop's model in brand.components
   (main = px boxes; instance boxes carry comp + cref, own text = ovr, own look = ovrLook). */
(() => {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const API = "../calendar/api/", STUDIO = "c-cbstudio8r", K = 4; // world units = px / K
  const api = async (p, o) => { const r = await fetch(API + p, { credentials: "same-origin", ...(o || {}) }); if (!r.ok) { let m = ""; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || "Error " + r.status); } return r.json(); };
  const put = (path, data) => api("docs/" + path, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const uid = () => Math.random().toString(36).slice(2, 9);
  const IMG = {}; const loadImg = (src) => { if (!src) return Promise.resolve(null); if (IMG[src]) return IMG[src];
    return (IMG[src] = new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = /^(https?:|data:|blob:|\/)/.test(src) ? src : new URL("../calendar/" + src, location.href).href; }).then((i) => (window.cbSizedImg ? cbSizedImg(i, src) : i))); };
  const hidden = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, enumerable: false, configurable: true });
  const cloneBox = (q) => { const c = JSON.parse(JSON.stringify(q)); for (const k of ["img", "maskImg", "sampleImg"]) if (q[k]) hidden(c, k, q[k]); return c; };
  const say = (s) => { $("#st").textContent = s || ""; };
  const I = (d) => `<svg class="ic" viewBox="0 0 24 24">${d}</svg>`;
  const IC = { frame: I('<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>'), sec: I('<rect x="3" y="5" width="18" height="15" rx="1"/><path d="M3 9h7V5"/>'), comp: I('<path d="m12 3 3.5 3.5L12 10 8.5 6.5zM12 14l3.5 3.5L12 21l-3.5-3.5zM6.5 8.5 10 12l-3.5 3.5L3 12zM17.5 8.5 21 12l-3.5 3.5L14 12z"/>'),
    inst: I('<path d="m12 3 9 9-9 9-9-9z"/>'), text: I('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'), img: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>'), shape: I('<rect x="4" y="5" width="16" height="14" rx="1"/>'),
    video: I('<rect x="3" y="5" width="14" height="14" rx="2"/><path d="m17 10 4-2v8l-4-2"/>'), chevD: I('<path d="m6 9 6 6 6-6"/>'), chevR: I('<path d="m9 6 6 6-6 6"/>'), grp: I('<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 3"/>') };
  const PLAY = '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg>', PAUSE = '<svg viewBox="0 0 10 10"><path d="M2 1h2v8H2zM6 1h2v8H6z"/></svg>';

  /* motion maths, as the Workshop's Motion mode (js/cb-editor-modes.js) */
  if (!window.cbAnimAt) { const ease = (p) => 1 - Math.pow(1 - p, 3);
    window.cbAnimAt = (b, t, W, Hh) => { const A = b.anim || {}; let a = 1, dx = 0, dy = 0, s = 1;
      const ap = (fx, p) => { const e = ease(Math.max(0, Math.min(1, p))), d = .12; a *= e; if (fx === "up") dy += (1 - e) * d * Hh; else if (fx === "down") dy -= (1 - e) * d * Hh; else if (fx === "left") dx += (1 - e) * d * W; else if (fx === "right") dx -= (1 - e) * d * W; else if (fx === "scale") s *= .6 + .4 * e; };
      const In = A.in, O = A.out;
      if (In && In.fx && In.fx !== "none") { const s0 = +In.start || 0, du = Math.max(.05, +In.dur || .6); if (t < s0) return { a: 0 }; ap(In.fx, (t - s0) / du); }
      if (O && O.fx && O.fx !== "none") { const s0 = +O.start || 0, du = Math.max(.05, +O.dur || .6); if (t >= s0 + du) return { a: 0 }; if (t > s0) ap(O.fx, 1 - (t - s0) / du); }
      return { a, dx, dy, s }; }; }
  const VM = window.cbVidMedia = window.cbVidMedia || {};
  const vidOf = (url) => { if (!url) return null; if (VM[url]) return VM[url]; const v = document.createElement("video"); v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.loop = true; v.preload = "auto";
    v.src = /^(https?:|\/)/.test(url) ? url : new URL("../calendar/" + url, location.href).href; v.addEventListener("loadeddata", () => { try { v.currentTime = .001; } catch (e) {} paintAll(); }, { once: true }); return (VM[url] = v); };
  const usedVids = (T) => { const L = []; if (T.bgVideo && T.bgVkind !== "gif") L.push(T.bgVideo); for (const b of T.boxes || []) if (b.video && b.vkind !== "gif") L.push(b.video); return L; };
  const hasMotion = (T) => !!T && (usedVids(T).length > 0 || (T.boxes || []).some((b) => b.anim && ["in", "out"].some((k) => b.anim[k] && b.anim[k].fx && b.anim[k].fx !== "none")));
  const motionLen = (T) => { if (T.dur) return +T.dur; let L = 0; for (const u of usedVids(T)) { const d = VM[u] && isFinite(VM[u].duration) ? VM[u].duration : 0; L = Math.max(L, d); }
    for (const b of T.boxes || []) { const A = b.anim || {}; for (const k of ["in", "out"]) if (A[k] && A[k].fx && A[k].fx !== "none") L = Math.max(L, (+A[k].start || 0) + (+A[k].dur || .6)); } return Math.max(1, Math.round((L || 5) * 10) / 10); };

  /* ---------- data ---------- */
  let clients = {}, brands = {}, tmpls = {}, posts = {}, vprojs = {}, cid = "", logoImg = null, prevComps = {};
  let FR = [], FK = {}, LAY = { sec: [], pos: {} };
  const brand = () => brands[cid] || (brands[cid] = { colors: [], fonts: [] });
  const comps = () => brand().components || [];
  async function load() {
    const { docs } = await api("docs?since=0&col=clients,brand,tmpl,posts,vproj");
    for (const d of docs) { if (!d.data) continue; const [col, id] = d.path.split("/");
      if (col === "clients") clients[id] = d.data; else if (col === "brand") brands[id] = d.data; else if (col === "tmpl") tmpls[id] = d.data; else if (col === "posts") posts[id] = { ...d.data, id }; else if (col === "vproj") vprojs[id] = d.data; }
    const ids = Object.keys(clients).sort((a, b) => String(clients[a].client).localeCompare(clients[b].client));
    const q = new URLSearchParams(location.search).get("client");
    cid = q && clients[q] ? q : clients[STUDIO] ? STUDIO : ids[0] || "";
    $("#cl").innerHTML = ids.map((id) => `<option value="${esc(id)}"${id === cid ? " selected" : ""}>${esc(clients[id].client || id)}</option>`).join("");
    $("#cl").onchange = async (e) => { await flush(); cid = e.target.value; history.replaceState(null, "", "?client=" + encodeURIComponent(cid)); openClient(); };
    await openClient();
  }

  /* ---------- frames ---------- */
  const monthOf = (d) => { const t = Date.parse(d || ""); return t ? new Date(t).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "No date"; };
  const compT = (C) => { const T = { id: C.id, name: C.name, w: Math.max(8, Math.round(C.w)), h: Math.max(8, Math.round(C.h)), fill: "rgba(0,0,0,0)", boxes: (C.boxes || []).map((q) => { const c = cloneBox(q); c.x = q.x / C.w; c.y = q.y / C.h; c.w = q.w / C.w; c.h = q.h / C.h; return c; }) }; return T; };
  function buildFrames() {
    const mine = Object.values(tmpls).filter((t) => t && t.clientId === cid && t.id);
    const out = [];
    for (const t of mine) { const tg = t.target, p = tg && tg.col === "posts" ? posts[tg.id] : null;
      const sec = p ? "Posts · " + monthOf(p.date) : tg && tg.col === "brand" ? "Brand assets" : t.carousel && t.carousel.group ? "Carousel · " + (t.carousel.name || t.name || "Slides") : t.draft ? "Drafts" : tg ? "Documents" : "Templates";
      out.push({ key: "tmpl:" + t.id, kind: "tmpl", id: t.id, T: t, name: t.name || "Untitled", w: t.w || 1080, h: t.h || 1350, sec, order: (t.carousel && t.carousel.slide) || 0 }); }
    const designed = new Set(mine.map((t) => t.id));
    for (const p of Object.values(posts).filter((p) => p.clientId === cid)) (p.media || []).forEach((m, i) => {
      if (!m || !m.url && !m.vproj) return; if (m.design && designed.has(m.design)) return;
      if (m.vproj) return; // drawn with its video project
      if (m.kind && m.kind !== "image" && !/^image/.test(m.type || "")) return;
      out.push({ key: "post:" + p.id + ":" + i, kind: "post", id: p.id, i, url: m.url, name: (p.title || "Post") + ((p.media || []).length > 1 ? " · " + (i + 1) : ""), w: 1080, h: 1350, sec: "Posts · " + monthOf(p.date) }); });
    for (const v of Object.values(vprojs).filter((v) => v && v.clientId === cid && v.id)) out.push({ key: "vproj:" + v.id, kind: "vproj", id: v.id, name: v.name || "Video", w: v.w || 1080, h: v.h || 1920, sec: "Videos" });
    const linked = new Set(mine.map((t) => t.id));
    (brand().files || []).forEach((f, i) => { if (!f || !f.url || (f.design && linked.has(f.design))) return; if (!/^image/.test(f.type || "") && !/\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(f.url)) return;
      out.push({ key: "asset:" + f.url, kind: "asset", i, url: f.url, name: f.name || "Asset", w: 1080, h: 1080, sec: "Brand assets" }); });
    for (const C of comps()) out.push({ key: "comp:" + C.id, kind: "comp", id: C.id, T: compT(C), name: C.name || "Component", w: Math.max(8, C.w), h: Math.max(8, C.h), sec: "Components" });
    FR = out; FK = {}; for (const f of FR) FK[f.key] = f;
  }

  /* ---------- layout: sections and places, kept in brand.canvas ---------- */
  const fw = (f) => f.w / K, fh = (f) => f.h / K, SECPAD = 40, GAP = 40, ROWW = 1900;
  const secOf = (id) => LAY.sec.find((s) => s.id === id);
  let layCid = null;
  function layout() {
    if (layCid !== cid) { layCid = cid; LAY = JSON.parse(JSON.stringify(brand().canvas || { sec: [], pos: {} })); LAY.sec = LAY.sec || []; LAY.pos = LAY.pos || {}; }
    for (const k of Object.keys(LAY.pos)) if (!FK[k]) delete LAY.pos[k]; // gone frames
    let changed = false; const bottom = () => LAY.sec.reduce((m, s) => Math.max(m, s.y + (s.col ? 40 : s.h)), -120);
    const order = ["Templates", "Components", "Brand assets", "Videos", "Drafts", "Documents"], rank = (n) => { const i = order.indexOf(n); return i < 0 ? (/^Carousel/.test(n) ? 1.5 : 2.5) : i; };
    const fresh = FR.filter((f) => !LAY.pos[f.key] || (LAY.pos[f.key].s && !secOf(LAY.pos[f.key].s)));
    const byName = {}; for (const f of fresh) (byName[f.sec] = byName[f.sec] || []).push(f);
    const names = Object.keys(byName).sort((a, b) => rank(a) - rank(b) || (/^Posts/.test(a) && /^Posts/.test(b) ? Date.parse("1 " + b.slice(8)) - Date.parse("1 " + a.slice(8)) : a.localeCompare(b)));
    for (const n of names) { let s = LAY.sec.find((x) => x.name === n && x.auto); if (!s) { s = { id: "s" + uid(), name: n, x: 0, y: bottom() + 120, w: 400, h: 300, auto: 1 }; LAY.sec.push(s); }
      const inS = FR.filter((f) => LAY.pos[f.key] && LAY.pos[f.key].s === s.id);
      let x = SECPAD, y = SECPAD, rowH = 0; if (inS.length) { const last = inS.reduce((m, f) => Math.max(m, LAY.pos[f.key].y + fh(f)), 0); y = last + GAP; }
      for (const f of byName[n].sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name))) {
        if (x > SECPAD && x + fw(f) > ROWW) { x = SECPAD; y += rowH + GAP + 18; rowH = 0; }
        LAY.pos[f.key] = { s: s.id, x, y: y + 8 }; x += fw(f) + GAP; rowH = Math.max(rowH, fw(f) ? fh(f) : 0); }
      fitSec(s); changed = true; }
    // keep the sections apart when one grew over the next
    if (changed) { const S = LAY.sec.slice().sort((a, b) => a.y - b.y); for (let i = 1; i < S.length; i++) { const p = S[i - 1]; if (S[i].auto && S[i].x < p.x + p.w && S[i].y < p.y + p.h + 80) S[i].y = p.y + p.h + 120; } saveLayout(); }
  }
  function fitSec(s) { const inS = FR.filter((f) => LAY.pos[f.key] && LAY.pos[f.key].s === s.id); if (!inS.length) return;
    const r = inS.reduce((m, f) => Math.max(m, LAY.pos[f.key].x + fw(f)), 0), b = inS.reduce((m, f) => Math.max(m, LAY.pos[f.key].y + fh(f)), 0); s.w = Math.max(s.w || 0, r + SECPAD); s.h = Math.max(s.h || 0, b + SECPAD); }
  const wpos = (f) => { const p = LAY.pos[f.key] || { x: 0, y: 0 }, s = p.s && secOf(p.s); return { x: (s ? s.x : 0) + p.x, y: (s ? s.y : 0) + p.y }; };
  const isShown = (f) => { const p = LAY.pos[f.key], s = p && p.s && secOf(p.s); return !(s && s.col); };
  let layT = 0; function saveLayout() { brand().canvas = LAY; clearTimeout(layT); layT = setTimeout(() => saveBrand({ canvas: LAY }).catch((x) => say("Couldn’t save the layout: " + x.message)), 700); }
  async function saveBrand(part) { const { docs } = await api("docs?since=0&col=brand"), cur = ((docs.find((d) => d.path === "brand/" + cid) || {}).data) || {};
    const B = { ...cur, ...part }; await put("brand/" + cid, B); Object.assign(brand(), part); }

  /* ---------- camera ---------- */
  const cam = { x: 80, y: 80, z: .5 }; const vp = () => $("#vp");
  function applyCam() { $("#world").style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`; $("#zm").textContent = Math.round(cam.z * 100) + "%"; vp().classList.toggle("far", cam.z < .3);
    const inv = 1 / cam.z; for (const e of $$(".sec .sh,.fr .fl")) e.style.transform = `scale(${inv})`; for (const e of $$(".fr .mo")) e.style.transform = `scale(${inv})`;
    for (const f of FR) if (f.el) { f.el.querySelector(".fl").style.maxWidth = Math.max(40, fw(f) * cam.z - (f.el.querySelector(".mo") ? 150 : 0)) + "px"; }
    paintSel(); clearTimeout(applyCam.t); applyCam.t = setTimeout(() => FR.forEach((f) => f.el && needRes(f) && draw(f)), 180); }
  const toWorld = (cx, cy) => { const r = vp().getBoundingClientRect(); return { x: (cx - r.left - cam.x) / cam.z, y: (cy - r.top - cam.y) / cam.z }; };
  function zoomAt(z, cx, cy) { const r = vp().getBoundingClientRect(); cx = cx == null ? r.left + r.width / 2 : cx; cy = cy == null ? r.top + r.height / 2 : cy; const w = toWorld(cx, cy);
    cam.z = Math.min(8, Math.max(.03, z)); cam.x = cx - r.left - w.x * cam.z; cam.y = cy - r.top - w.y * cam.z; applyCam(); }
  function fitRect(x, y, w, h, pad) { const r = vp().getBoundingClientRect(); pad = pad == null ? 60 : pad; cam.z = Math.min(4, Math.max(.03, Math.min((r.width - pad * 2) / w, (r.height - pad * 2 - (mode === "asset" ? 50 : 0)) / h)));
    cam.x = (r.width - w * cam.z) / 2 - x * cam.z; cam.y = (r.height - h * cam.z) / 2 - y * cam.z - (mode === "asset" ? 20 : 0); applyCam(); }
  function fitAll() { const S = LAY.sec; if (!S.length) return; const x0 = Math.min(...S.map((s) => s.x)), y0 = Math.min(...S.map((s) => s.y)) - 30, x1 = Math.max(...S.map((s) => s.x + s.w)), y1 = Math.max(...S.map((s) => s.y + (s.col ? 30 : s.h))); fitRect(x0, y0, x1 - x0, y1 - y0); }
  function fitFrame(f) { const p = wpos(f); fitRect(p.x, p.y - 30 / cam.z, fw(f), fh(f) + 30 / cam.z, mode === "asset" ? 70 : 120); }

  /* ---------- drawing ---------- */
  const OFF = document.createElement("canvas");
  const resW = (f) => Math.max(64, Math.min(f.w, Math.ceil(fw(f) * cam.z * (devicePixelRatio || 1) * 1.1 / 64) * 64));
  const needRes = (f) => f.cv && f.kind !== "vproj" && Math.abs(f.cv.width - resW(f)) > 63 && isShown(f) && onScreen(f);
  const onScreen = (f) => { const p = wpos(f), r = vp().getBoundingClientRect(), x = p.x * cam.z + cam.x, y = p.y * cam.z + cam.y; return x < r.width && y < r.height && x + fw(f) * cam.z > 0 && y + fh(f) * cam.z > 0; };
  function draw(f) { if (!f.cv) return; const w = resW(f), h = Math.round(w * f.h / f.w);
    if (f.kind === "tmpl" || f.kind === "comp") { window.cbMotionT = f.t != null ? f.t : null;
      try { cbRenderCustom(OFF, { ...f.T, preview: 1 }, brand(), {}, {}, logoImg); } catch (e) { console.warn(e); } window.cbMotionT = null;
      if (f.cv.width !== w || f.cv.height !== h) { f.cv.width = w; f.cv.height = h; } const c = f.cv.getContext("2d"); c.clearRect(0, 0, w, h); c.drawImage(OFF, 0, 0, w, h); return; }
    if (f.kind === "post" || f.kind === "asset") { loadImg(f.url).then((im) => { if (!im) return; if (f.cv.width !== w || f.cv.height !== h) { f.cv.width = w; f.cv.height = h; } const c = f.cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
      const s = f.kind === "post" ? Math.max(w / im.naturalWidth, h / im.naturalHeight) : Math.min(w / im.naturalWidth, h / im.naturalHeight) * .9; c.drawImage(im, (w - im.naturalWidth * s) / 2, (h - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); }); } }
  let paintQ = 0; function paintAll() { const now = [], later = []; for (const f of FR) if (f.el && isShown(f)) (onScreen(f) ? now : later).push(f); now.forEach(draw);
    const q = ++paintQ, step = () => { if (q !== paintQ) return; const t0 = performance.now(); while (later.length && performance.now() - t0 < 30) draw(later.shift()); if (later.length) setTimeout(step, 0); }; setTimeout(step, 50); }
  function build() {
    const W = $("#world"); W.innerHTML = "";
    for (const s of LAY.sec) { const d = document.createElement("div"); d.className = "sec" + (s.col ? " col" : ""); d.dataset.s = s.id; hidden(s, "el", d);
      const n = FR.filter((f) => LAY.pos[f.key] && LAY.pos[f.key].s === s.id).length;
      d.innerHTML = `<div class="sh" data-sh><button type="button" data-col aria-label="${s.col ? "Expand" : "Collapse"} section">${s.col ? IC.chevR : IC.chevD}</button><span class="sn">${esc(s.name)}</span><small>${n}</small></div><div class="rz" data-rz></div>`;
      W.append(d); }
    for (const f of FR) { const d = document.createElement("div"); d.className = "fr" + (f.kind === "comp" ? " cmpf" : ""); d.dataset.k = f.key; f.el = d;
      const ic = f.kind === "comp" ? IC.comp : f.kind === "vproj" ? IC.video : f.kind === "asset" ? IC.img : IC.frame;
      d.innerHTML = `<div class="fl" data-fl>${ic}<span class="nm">${esc(f.name)}</span></div>`;
      if (f.kind === "vproj") { const fr = document.createElement("iframe"); fr.loading = "lazy"; fr.tabIndex = -1; fr.title = f.name; fr.src = `../calendar/video.html?client=${encodeURIComponent(cid)}&id=${encodeURIComponent(f.id)}&embed=1`; d.append(fr); f.ifr = fr; f.playing = true; }
      else { const c = document.createElement("canvas"); d.append(c); f.cv = c; }
      if (f.kind === "vproj" || (f.T && hasMotion(f.T))) { if (f.T) usedVids(f.T).forEach(vidOf); const m = document.createElement("div"); m.className = "mo"; m.innerHTML = `<time>0:00</time><input type="range" min="0" max="1000" value="0" aria-label="Timeline"><button type="button" data-pp aria-label="Play">${f.playing ? PAUSE : PLAY}</button>`; d.append(m); f.mo = m; }
      W.append(d); }
    place(); applyCam(); paintAll(); paintTree(); }
  function place() { for (const s of LAY.sec) { if (!s.el) continue; Object.assign(s.el.style, { left: s.x + "px", top: s.y + "px", width: s.w + "px", height: (s.col ? 0 : s.h) + "px" }); s.el.classList.toggle("col", !!s.col); }
    for (const f of FR) { if (!f.el) continue; const p = wpos(f); Object.assign(f.el.style, { left: p.x + "px", top: p.y + "px", width: fw(f) + "px", height: fh(f) + "px", display: isShown(f) ? "" : "none" }); } }

  /* ---------- motion: play / pause and a scrubber in each animated frame's corner ---------- */
  const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  let raf = 0; function tick() { raf = 0; let any = false; const now = performance.now();
    for (const f of FR) { if (!f.mo) continue;
      if (f.kind === "vproj") { const cw = f.ifr && f.ifr.contentWindow; try { if (cw && cw.eval) { const T = cw.eval("total()") || 1, t = cw.eval("t"); f.mo.querySelector("input").value = Math.round(t / T * 1000); f.mo.querySelector("time").textContent = fmt(t); } } catch (e) {} any = any || f.playing; continue; }
      if (!f.playing) continue; any = true; const L = motionLen(f.T); f.t = ((now - f.t0) / 1000) % L;
      for (const u of usedVids(f.T)) { const v = VM[u]; if (v && isFinite(v.duration) && v.duration) { const want = f.t % v.duration; if (Math.abs(v.currentTime - want) > .3) try { v.currentTime = want; } catch (e) {} } }
      draw(f); f.mo.querySelector("input").value = Math.round(f.t / L * 1000); f.mo.querySelector("time").textContent = fmt(f.t); }
    if (any) raf = requestAnimationFrame(tick); }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
  function togglePlay(f) { f.playing = !f.playing; f.mo.querySelector("[data-pp]").innerHTML = f.playing ? PAUSE : PLAY; f.mo.querySelector("[data-pp]").setAttribute("aria-label", f.playing ? "Pause" : "Play");
    if (f.kind === "vproj") { const cw = f.ifr.contentWindow; try { if (!f.playing) { cw._cbPlay = cw._cbPlay || cw.play; cw.play = () => {}; cw.stop(); } else { if (cw._cbPlay) cw.play = cw._cbPlay; cw.play(); } } catch (e) {} kick(); return; }
    const L = motionLen(f.T); if (f.playing) { f.t0 = performance.now() - (f.t || 0) * 1000; for (const u of usedVids(f.T)) VM[u] && VM[u].play().catch(() => {}); kick(); } else { for (const u of usedVids(f.T)) VM[u] && VM[u].pause(); draw(f); } void L; }
  function scrub(f, v) { if (f.kind === "vproj") { const cw = f.ifr.contentWindow; try { if (f.playing) togglePlay(f); cw.seek(v * cw.eval("total()")); } catch (e) {} kick(); return; }
    const L = motionLen(f.T); f.t = v * L; if (f.playing) f.t0 = performance.now() - f.t * 1000; for (const u of usedVids(f.T)) { const el = VM[u]; if (el && el.duration) try { el.currentTime = f.t % el.duration; } catch (e) {} }
    f.mo.querySelector("time").textContent = fmt(f.t); draw(f); }

  /* ---------- selection ---------- */
  let sel = { f: null, ids: [] }, selSec = null, hover = null, mode = "grid", deep = false;
  const selF = () => sel.f && FK[sel.f];
  const boxesOf = (f) => (f && f.T && f.T.boxes) || [];
  const unitOf = (f, b) => { if (deep) return [b.id]; const g = b.group; if (g) return boxesOf(f).filter((q) => q.group === g).map((q) => q.id); return [b.id]; };
  function hit(f, wx, wy) { const p = wpos(f), u = (wx - p.x) / fw(f), v = (wy - p.y) / fh(f); const B = boxesOf(f);
    for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; if (b.hidden || b.lock) continue; if (u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h) return b; } return null; }
  function select(fk, ids, secId) { selStyle = null; sel = { f: fk, ids: ids || [] }; selSec = secId || null; if (!ids || !ids.length) deep = false;
    $$(".fr.on").forEach((e) => e.classList.remove("on")); $$(".sec.on").forEach((e) => e.classList.remove("on"));
    if (fk && FK[fk] && FK[fk].el) FK[fk].el.classList.add("on"); if (secId && secOf(secId) && secOf(secId).el) secOf(secId).el.classList.add("on");
    paintSel(); paintProps(); paintTree(); if (mode === "asset" && fk) { const i = seq().findIndex((f) => f.key === fk); if (i >= 0 && i !== ai) { ai = i; focusAsset(); } } }
  const bbox = (f, ids) => { const B = boxesOf(f).filter((q) => ids.includes(q.id)); if (!B.length) return null; const x0 = Math.min(...B.map((q) => q.x)), y0 = Math.min(...B.map((q) => q.y)); return { x: x0, y: y0, w: Math.max(...B.map((q) => q.x + q.w)) - x0, h: Math.max(...B.map((q) => q.y + q.h)) - y0 }; };
  function scr(f, r) { const p = wpos(f); return { x: (p.x + r.x * fw(f)) * cam.z + cam.x, y: (p.y + r.y * fh(f)) * cam.z + cam.y, w: r.w * fw(f) * cam.z, h: r.h * fh(f) * cam.z }; }
  function paintSel() { const O = $("#ov"); O.innerHTML = ""; const add = (r, cls) => { const d = document.createElement("div"); d.className = "bx " + (cls || ""); Object.assign(d.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); O.append(d); return d; };
    if (hover && hover.f && FK[hover.f] && !(sel.f === hover.f && sel.ids.includes(hover.id))) { const f = FK[hover.f], b = boxesOf(f).find((q) => q.id === hover.id); if (b) add(scr(f, b), "hv" + (b.comp ? " c" : "")); }
    const f = selF(); if (!f || !f.el || !isShown(f)) return;
    if (!sel.ids.length) { const r = scr(f, { x: 0, y: 0, w: 1, h: 1 }); add(r, f.kind === "comp" ? "c" : ""); const s = document.createElement("div"); s.className = "sz"; s.textContent = Math.round(f.w) + " × " + Math.round(f.h); Object.assign(s.style, { left: r.x + r.w / 2 + "px", top: r.y + r.h + "px" }); O.append(s); return; }
    const B = boxesOf(f).filter((q) => sel.ids.includes(q.id)); if (B.length > 1) for (const b of B) add(scr(f, b), "dash" + (b.comp ? " c" : ""));
    const bb = bbox(f, sel.ids); if (!bb) return; const r = scr(f, bb), isC = B.some((q) => q.comp); add(r, isC ? "c" : "");
    if (!B.some((q) => q.comp && f.kind !== "comp")) for (const [k, x, y] of [["se", r.x + r.w, r.y + r.h], ["nw", r.x, r.y], ["ne", r.x + r.w, r.y], ["sw", r.x, r.y + r.h]]) { const h = document.createElement("div"); h.className = "hd"; h.dataset.h = k; h.style.left = x + "px"; h.style.top = y + "px"; if (k === "ne" || k === "sw") h.style.cursor = "nesw-resize"; O.append(h); }
    const s = document.createElement("div"); s.className = "sz"; s.textContent = Math.round(bb.w * f.w) + " × " + Math.round(bb.h * f.h); Object.assign(s.style, { left: r.x + r.w / 2 + "px", top: r.y + r.h + "px" }); O.append(s); }

  /* ---------- saving ---------- */
  const pend = new Map(); let saveT = 0, undo = [];
  const snapOf = (f) => JSON.stringify({ ...f.T, bgImg: undefined });
  function before(f) { if (!f || !f.T) return; const s = snapOf(f); if (undo.length && undo[undo.length - 1].k === f.key && undo[undo.length - 1].s === s) return; undo.push({ k: f.key, s }); if (undo.length > 60) undo.shift(); }
  function touched(f, quiet) { if (RO()) return; draw(f); pend.set(f.key, f); say("Saving…"); clearTimeout(saveT); saveT = setTimeout(flush, 900); if (!quiet) { paintSel(); } }
  const plain = (T) => { const o = JSON.parse(JSON.stringify({ ...T, bgImg: undefined })); return o; };
  async function flush() { clearTimeout(saveT); if (!pend.size) return; const list = [...pend.values()]; pend.clear();
    try { for (const f of list) { if (f.kind === "tmpl") { await put("tmpl/" + f.id, plain(f.T)); tmpls[f.id] = f.T; if (f.T.target && f.T.target.col === "posts") postOut(f); }
        else if (f.kind === "comp") await saveMain(f); }
      say("All changes saved"); } catch (x) { say("Couldn’t save: " + x.message); for (const f of list) pend.set(f.key, f); } }
  // a calendar post's graphic: its picture is re-made and the post points at it, as "Save to post" does in the Workshop
  const outT = {}; function postOut(f) { clearTimeout(outT[f.id]); outT[f.id] = setTimeout(async () => { const T = f.T, tg = T.target; try {
    const cv = document.createElement("canvas"); cbRenderCustom(cv, { ...T, preview: 0 }, brand(), {}, {}, logoImg); const bl = await new Promise((r) => cv.toBlob(r, "image/jpeg", .92));
    const up = await api("upload?client=" + encodeURIComponent(cid) + "&name=" + encodeURIComponent((T.name || "post") + ".jpg"), { method: "POST", headers: { "content-type": "image/jpeg" }, body: bl });
    const { docs } = await api("docs?since=0&col=posts"), cur = ((docs.find((d) => d.path === "posts/" + tg.id) || {}).data); if (!cur) return;
    const media = [...(cur.media || [])], m = { ...(media[tg.i] || {}), id: up.id || String(Date.now()), url: up.url, kind: "image", type: "image/jpeg", design: T.id };
    if (tg.i != null && tg.i < media.length) media[tg.i] = m; else media.push(m); const P = { ...cur, media, updated: new Date().toISOString() }; await put("posts/" + tg.id, P); posts[tg.id] = { ...P, id: tg.id }; say("Post picture updated"); }
    catch (x) { say("Couldn’t update the post picture: " + x.message); } }, 1800); }

  /* ---------- components ---------- */
  const LOOK = ["fill", "fillGrad", "color", "colorGrad", "stroke", "sw", "url", "mask", "maskX", "maskY", "maskZ", "opacity", "fx"];
  const keepOvr = (oldB, newB) => newB.map((q) => { const o = oldB.find((z) => (z.cref || z.id) === (q.cref || q.id)); if (!o) return q; let n = q;
    if (o.ovr) n = { ...n, ph: o.ph, sample: o.sample, ovr: true };
    if (o.ovrLook) { n = { ...n, ovrLook: true }; for (const k of LOOK) { if (o[k] != null) n[k] = o[k]; else delete n[k]; } for (const k of ["img", "maskImg"]) if (o[k]) hidden(n, k, o[k]); }
    for (const k of ["img", "maskImg", "sampleImg"]) if (q[k] && !n[k]) hidden(n, k, q[k]); return n; });
  const placeComp = (C, t, x0, y0, g) => { const W = t.w || 1080, H = t.h || 1350; g = g || (C.boxes.length > 1 ? "g" + uid() : undefined);
    return C.boxes.map((q) => { const c = cloneBox(q); Object.assign(c, { id: uid(), cref: q.cref || q.id, comp: C.id, x: x0 + q.x / W, y: y0 + q.y / H, w: q.w / W, h: q.h / H }); if (g) c.group = g; else delete c.group; return c; }); };
  // the copies of one component in a template: one per group (a piece placed twice is two copies)
  const instancesIn = (t, id) => { const B = (t.boxes || []).filter((q) => q.comp === id), M = new Map(); for (const q of B) { const k = q.group || "_" + (B.length && !B.some((z) => z.group) ? "one" : q.id); (M.get(k) || M.set(k, []).get(k)).push(q); } return [...M.values()]; };
  const origin = (t, inst, Cold) => { const W = t.w || 1080, H = t.h || 1350; for (const q of inst) { const m = Cold && Cold.boxes.find((z) => z.id === (q.cref || q.id)); if (m) return { x: q.x - m.x / W, y: q.y - m.y / H }; }
    return { x: Math.min(...inst.map((q) => q.x)), y: Math.min(...inst.map((q) => q.y)) }; };
  async function rebuildIn(t, C, Cold, onlyInst) { let ch = false; for (const inst of instancesIn(t, C.id)) { if (onlyInst && !inst.some((q) => onlyInst.includes(q.id))) continue;
      const o = origin(t, inst, Cold), at = t.boxes.indexOf(inst[0]), nb = keepOvr(inst, placeComp(C, t, o.x, o.y, inst[0].group));
      t.boxes = t.boxes.filter((q) => !inst.includes(q)); t.boxes.splice(at, 0, ...nb); ch = true; }
    if (ch) await cbPrepTemplate(t, loadImg).catch(() => {}); return ch; }
  // the main changed: brand.components takes it, then every copy in this brand's templates follows (own text / own look stay)
  async function saveMain(f) { const T = f.T, list = comps().map((c) => c.id !== f.id ? c : { ...c, w: T.w, h: T.h, at: new Date().toISOString(),
      boxes: T.boxes.map((q) => { const c2 = JSON.parse(JSON.stringify(q)); delete c2.group; delete c2.comp; delete c2.cref; return { ...c2, x: q.x * T.w, y: q.y * T.h, w: q.w * T.w, h: q.h * T.h }; }) });
    await saveBrand({ components: list }); const C = list.find((c) => c.id === f.id); for (const b of C.boxes) { const s = T.boxes.find((q) => q.id === b.id); if (s && s.img) hidden(b, "img", s.img); }
    const Cold = prevComps[f.id]; let n = 0;
    for (const t of Object.values(tmpls).filter((x) => x && x.clientId === cid && (x.boxes || []).some((q) => q.comp === f.id))) { if (await rebuildIn(t, C, Cold)) { await put("tmpl/" + t.id, plain(t)); n++; const g = FK["tmpl:" + t.id]; if (g) { draw(g); if (t.target && t.target.col === "posts") postOut(g); } } }
    prevComps[f.id] = JSON.parse(JSON.stringify(C)); paintAssets(); if (n) say(`Main component saved · ${n} design${n > 1 ? "s" : ""} updated`); }
  async function makeComponent() { const f = selF(); if (!f || f.kind !== "tmpl" || !sel.ids.length) { say("Select layers in a frame first"); return; }
    const B = f.T.boxes.filter((q) => sel.ids.includes(q.id)); if (B.some((q) => q.comp)) { say("That is already part of a component"); return; }
    const nm = await (window.cbAsk ? cbAsk("Name this component", { value: (f.T.groups || {})[B[0].group] || B[0].label || "Component", ok: "Create" }) : Promise.resolve(prompt("Name this component", "Component"))); if (!nm) return;
    before(f); const id = "c" + uid(), W = f.T.w || 1080, H = f.T.h || 1350, bb = bbox(f, sel.ids), g = B.length > 1 ? (B.every((q) => q.group && q.group === B[0].group) ? B[0].group : "g" + uid()) : undefined;
    const C = { id, name: nm.trim(), w: bb.w * W, h: bb.h * H, at: new Date().toISOString(), boxes: B.map((q) => { const c = JSON.parse(JSON.stringify(q)); delete c.group; return { ...c, x: (q.x - bb.x) * W, y: (q.y - bb.y) * H, w: q.w * W, h: q.h * H }; }) };
    for (const q of B) { q.comp = id; q.cref = q.id; if (g) q.group = g; } if (g) f.T.groups = { ...(f.T.groups || {}), [g]: C.name };
    say("Creating the component…"); await saveBrand({ components: comps().concat(C) }); prevComps[id] = JSON.parse(JSON.stringify(C)); touched(f);
    rebuild(); select("comp:" + id, []); say("Component created · drag it from Assets into any frame"); }
  async function placeInstance(compId, f, at) { const C = comps().find((c) => c.id === compId); if (!C || !f || f.kind !== "tmpl") { say("Drop a component on a template or post frame"); return; }
    before(f); const W = f.T.w || 1080, H = f.T.h || 1350, cw = C.w / W, ch = C.h / H, x0 = at ? Math.min(1 - cw, Math.max(0, at.x - cw / 2)) : Math.max(0, (1 - cw) / 2), y0 = at ? Math.min(1 - ch, Math.max(0, at.y - ch / 2)) : Math.max(0, (1 - ch) / 2);
    const L = placeComp(C, f.T, x0, y0); if (L.length > 1) f.T.groups = { ...(f.T.groups || {}), [L[0].group]: C.name }; f.T.boxes.push(...L); await cbPrepTemplate(f.T, loadImg).catch(() => {});
    touched(f); select(f.key, L.map((q) => q.id)); }
  async function resetOverrides(f, ids) { const B = f.T.boxes.filter((q) => ids.includes(q.id) && q.comp); if (!B.length) return; const C = comps().find((c) => c.id === B[0].comp); if (!C) return; before(f);
    for (const q of f.T.boxes) if (q.comp === C.id && (ids.includes(q.id) || (B[0].group && q.group === B[0].group))) { delete q.ovr; delete q.ovrLook; }
    await rebuildIn(f.T, C, C, ids); touched(f); select(f.key, f.T.boxes.filter((q) => q.comp === C.id && (!B[0].group || q.group === B[0].group)).map((q) => q.id)); say("Overrides reset"); }

  /* ---------- shared styles (brand.styles): colour, text, button, background ----------
     A layer links with o.sty[k] = { id, v }: v is what the style gave it. When a style changes, every link whose layer
     still holds v takes the new values; a layer changed by hand (here or in the Workshop) no longer matches and is left alone. */
  const STY = () => brand().styles || [], styOf = (id) => STY().find((x) => x.id === id);
  const TXT = ["font", "size", "weight", "lh", "ls", "italic", "upper"], KINDN = { color: "Colour", text: "Text", button: "Button", bg: "Background" };
  const def = (o) => { const n = {}; for (const k of Object.keys(o)) if (o[k] != null && o[k] !== "") n[k] = o[k]; return n; };
  function valsFor(st, o, k) { if (k === "fill" || k === "color" || k === "stroke") return { [k]: st.hex };
    if (k === "text") { const n = {}; for (const p of TXT) if (st[p] != null && st[p] !== "") n[p] = st[p]; return n; }
    if (k === "button") return o.type === "text" ? def({ color: st.color, font: st.font, size: st.size, weight: st.weight }) : def({ fill: st.fill, r: st.r, stroke: st.stroke, sw: st.sw });
    if (k === "frame") return def({ fill: st.fill, bg: st.img }); return {}; }
  const snapV = (o, keys) => { const v = {}; for (const p of keys) v[p] = o[p] == null ? null : o[p]; return v; };
  const sameV = (o, v) => Object.keys(v).every((p) => (o[p] == null ? null : o[p]) === v[p]);
  function link(o, k, st) { const pt = valsFor(st, o, k); Object.assign(o, pt); if (k === "fill" || k === "color" || k === "stroke") delete o[k + "Grad"]; if (k === "frame") { delete o.fillGrad; if (pt.bg) o.bgImg = null; }
    o.sty = { ...(o.sty || {}), [k]: { id: st.id, v: snapV(o, Object.keys(pt)) } }; }
  function unlinkKeys(o, keys) { if (!o.sty) return; for (const k of Object.keys(o.sty)) if (Object.keys(o.sty[k].v || {}).some((p) => keys.includes(p))) delete o.sty[k]; if (!Object.keys(o.sty).length) delete o.sty; }
  const styUses = (id) => { let n = 0; for (const f of FR) if (f.T) for (const o of [f.T, ...(f.T.boxes || [])]) if (o.sty) for (const k of Object.keys(o.sty)) if (o.sty[k].id === id) n++; return n; };
  let styT = 0; function styleChanged(st) { clearTimeout(styT); styT = setTimeout(async () => { say("Updating everything that uses “" + st.name + "”…");
    try { await saveBrand({ styles: STY() }); let n = 0;
      for (const f of FR) { if (!f.T) continue; let ch = false;
        for (const o of [f.T, ...(f.T.boxes || [])]) { if (!o.sty) continue; for (const k of Object.keys(o.sty)) { const rf = o.sty[k]; if (rf.id !== st.id) continue;
          if (sameV(o, rf.v)) { link(o, k, st); ch = true; } else { delete o.sty[k]; ch = true; } } if (o.sty && !Object.keys(o.sty).length) delete o.sty; }
        if (ch) { if (f.T.bg && !f.T.bgImg) f.T.bgImg = await loadImg(f.T.bg); touched(f, true); n++; } }
      await flush(); say(`“${st.name}” updated in ${n} frame${n === 1 ? "" : "s"}`); paintAssets(); } catch (x) { say("Couldn’t save the style: " + x.message); } }, 700); }
  async function newStyle(kind, from) { const br = brand(), bc = (br.colors || []).map((c) => c.hex).filter(Boolean), n = STY().filter((x) => x.kind === kind).length + 1;
    const st = { id: "s" + uid(), kind, name: KINDN[kind] + " " + n, ...(kind === "color" ? { hex: bc[0] || "#ba132f" } : kind === "text" ? { font: "head", size: 64, weight: 700 } : kind === "button" ? { fill: bc[0] || "#ba132f", color: "#ffffff", r: .3, font: "body", size: 40, weight: 700 } : { fill: bc[bc.length - 1] || "#f4ece2" }), ...(from || {}) };
    br.styles = STY().concat(st); await saveBrand({ styles: br.styles }); return st; }
  async function stylesFromKit() { const br = brand(), cs = (br.colors || []).filter((c) => c && c.hex), have = new Set(STY().filter((x) => x.kind === "color").map((x) => x.hex.toLowerCase())), add = [];
    cs.forEach((c, i) => { if (!have.has(c.hex.toLowerCase())) add.push({ id: "s" + uid(), kind: "color", name: c.name || "Colour " + (i + 1), hex: c.hex }); });
    if (!STY().some((x) => x.kind === "text")) add.push({ id: "s" + uid(), kind: "text", name: "Heading", font: "head", size: 96, weight: 800, lh: 1.05 }, { id: "s" + uid(), kind: "text", name: "Body", font: "body", size: 36, weight: 400, lh: 1.35 });
    if (!STY().some((x) => x.kind === "button")) add.push({ id: "s" + uid(), kind: "button", name: "Primary button", fill: (cs[0] || {}).hex || "#ba132f", color: "#ffffff", r: .3, font: "body", size: 40, weight: 700 });
    br.styles = STY().concat(add); await saveBrand({ styles: br.styles }); paintAssets(); say(add.length + " styles made from the brand kit"); }
  let selStyle = null;
  function paintStyle(st) { const P = $("#rp"), sw = (brand().colors || []).map((c) => `<span class="sw" style="background:${esc(c.hex)}" data-sk="${esc(c.hex)}" title="${esc(c.name || c.hex)}"></span>`).join(""), col = (k, l) => `<label>${l}<div class="rw"><input type="color" data-sv="${k}" value="${hex(st[k])}"><div class="swl" data-for="${k}">${sw}</div></div></label>`;
    const num = (k, l, step) => `<label>${l}<input type="number" step="${step || 1}" data-sv="${k}" value="${st[k] == null ? "" : esc(st[k])}"></label>`, fnt = `<label>Font<select data-sv="font">${[["head", "Brand heading"], ["body", "Brand body"]].map(([v, n]) => `<option value="${v}"${st.font === v ? " selected" : ""}>${n}</option>`).join("")}${st.font && st.font !== "head" && st.font !== "body" ? `<option selected>${esc(st.font)}</option>` : ""}</select></label>`;
    let body = st.kind === "color" ? col("hex", "Colour") : st.kind === "text" ? fnt + `<div class="g4">${num("size", "Size")}${num("weight", "Weight", 100)}${num("lh", "Line height", .05)}${num("ls", "Letter spacing", .01)}</div>`
      : st.kind === "button" ? col("fill", "Fill") + col("color", "Label colour") + `<div class="g4">${num("r", "Roundness 0–1", .05)}${num("sw", "Border")}</div>` + fnt + `<div class="g4">${num("size", "Size")}${num("weight", "Weight", 100)}</div>`
      : col("fill", "Colour") + `<label>Picture <span class="note">optional</span><div class="rw"><button type="button" class="b" id="sImg">${st.img ? "Replace" : "Add"} picture</button>${st.img ? `<button type="button" class="b" id="sImgX">Remove</button>` : ""}<input type="file" id="sImgF" accept="image/*" hidden></div></label>`;
    P.innerHTML = `<div class="grp"><h3>${KINDN[st.kind]} style</h3><label>Name<input type="text" id="sNm" value="${esc(st.name)}"></label>${body}<p class="note">Used by ${styUses(st.id)} layer${styUses(st.id) === 1 ? "" : "s"} or frames. Changes reach every one of them.</p><button type="button" class="b del" id="sDel">Delete style</button></div>`;
    const up = () => { paintAssets(); styleChanged(st); };
    $("#sNm", P).onchange = (e) => { st.name = e.target.value.trim() || st.name; up(); };
    $$("[data-sv]", P).forEach((x) => x[x.type === "color" ? "oninput" : "onchange"] = () => { const k = x.dataset.sv; st[k] = x.type === "number" ? (x.value === "" ? undefined : +x.value) : x.value; up(); });
    $$("[data-sk]", P).forEach((x) => x.onclick = () => { const k = x.parentElement.dataset.for; st[k] = x.dataset.sk; paintStyle(st); up(); });
    const im = $("#sImg", P); if (im) { im.onclick = () => $("#sImgF", P).click(); $("#sImgF", P).onchange = async (e) => { const fl = e.target.files[0]; if (!fl) return; const u = await upload(fl); st.img = u.url; paintStyle(st); up(); }; }
    const ix = $("#sImgX", P); if (ix) ix.onclick = () => { delete st.img; paintStyle(st); up(); };
    $("#sDel", P).onclick = async () => { if (!(await (window.cbConfirm ? cbConfirm(`Delete “${st.name}”? Layers using it keep how they look now.`, { ok: "Delete", danger: true }) : confirm("Delete?")))) return;
      for (const f of FR) if (f.T) { let ch = false; for (const o of [f.T, ...(f.T.boxes || [])]) if (o.sty) for (const k of Object.keys(o.sty)) if (o.sty[k].id === st.id) { delete o.sty[k]; ch = true; } if (ch) touched(f, true); }
      brand().styles = STY().filter((x) => x.id !== st.id); await saveBrand({ styles: brand().styles }); selStyle = null; paintProps(); paintAssets(); }; }
  // the style picker for one property of a layer or frame
  const pick = (o, k, kind, label) => { const L = STY().filter((x) => x.kind === kind), cur = o.sty && o.sty[k] && o.sty[k].id;
    return `<label>${label}<div class="rw"><select data-pick="${k}" data-kind="${kind}" style="flex:1"><option value="">None</option>${L.map((x) => `<option value="${esc(x.id)}"${x.id === cur ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select><button type="button" class="b" data-mk="${k}" data-kind="${kind}" title="Save what this has now as a new style">New</button></div></label>`; };
  function wirePicks(f, o) { const P = $("#rp");
    $$("[data-pick]", P).forEach((x) => x.onchange = () => { before(f); const k = x.dataset.pick; if (x.value) link(o, k, styOf(x.value)); else { if (o.sty) delete o.sty[k]; if (o.sty && !Object.keys(o.sty).length) delete o.sty; }
      if (k === "frame" && o.bg && !o.bgImg) loadImg(o.bg).then((im) => { o.bgImg = im; draw(f); }); touched(f); paintProps(); });
    $$("[data-mk]", P).forEach((x) => x.onclick = async () => { const k = x.dataset.mk, kind = x.dataset.kind, from = kind === "color" ? { hex: hex(o[k]) } : kind === "text" ? def(snapV(o, TXT)) : kind === "bg" ? def({ fill: o.fill, img: o.bg }) : o.type === "text" ? def({ color: o.color, font: o.font, size: o.size, weight: o.weight }) : def({ fill: o.fill, r: o.r, stroke: o.stroke, sw: o.sw });
      const nm = await (window.cbAsk ? cbAsk("Name this style", { value: KINDN[kind] + " " + (STY().filter((y) => y.kind === kind).length + 1), ok: "Save" }) : Promise.resolve(prompt("Name", "Style"))); if (!nm) return;
      const st = await newStyle(kind, { ...from, name: nm.trim() }); before(f); link(o, k, st); touched(f); paintProps(); paintAssets(); }); }

  /* ---------- editing a layer ---------- */
  function edit(f, b, patch, kind) { before(f); unlinkKeys(b, Object.keys(patch)); Object.assign(b, patch); if (f.kind === "tmpl" && b.comp) { if (kind === "text") b.ovr = true; if (kind === "look") b.ovrLook = true; } touched(f); paintProps(); }
  const nb = (f, type, extra) => { const W = f.T.w || 1080, H = f.T.h || 1350, n = f.T.boxes.filter((q) => q.type === type).length + 1; return { id: uid(), type, pin: true, ...extra(W, H, n) }; };
  async function addLayer(kind, file) { if (RO()) return; let f = selF(); if (!f || (f.kind !== "tmpl" && f.kind !== "comp")) { say("Select a template, post or component frame first"); return; }
    const br = brand(), bc = (br.colors || []).map((c) => c.hex).filter(Boolean); let b;
    if (kind === "text") b = nb(f, "text", (W, H, n) => ({ label: "Text" + (n > 1 ? " " + n : ""), ph: "Your text", fixed: true, font: "head", size: Math.round(W / 14), weight: 700, color: bc[0] || "#14100f", align: "left", valign: "top", resize: "fixed", x: .1, y: .1, w: .8, h: .12 }));
    else if (kind === "rect" || kind === "ellipse") b = nb(f, "shape", (W, H, n) => ({ shape: kind, label: (kind === "rect" ? "Rectangle" : "Ellipse") + (n > 1 ? " " + n : ""), fill: bc[1] || bc[0] || "#ba132f", stroke: "none", sw: 0, r: 0, x: .3, y: .3, w: .4, h: .4 * W / H }));
    else if (kind === "image") { say("Uploading…"); const up = await upload(file); const im = await loadImg(up.url); const ar = im ? im.naturalHeight / im.naturalWidth : 1;
      b = nb(f, "image", (W, H) => { const w = .5, h = Math.min(.9, w * ar * W / H); return { url: up.url, label: file.name.replace(/\.[^.]+$/, "") || "Image", fit: "contain", x: (1 - w) / 2, y: (1 - h) / 2, w, h }; }); if (im) hidden(b, "img", im); }
    if (!b) return; before(f); f.T.boxes.push(b); touched(f); select(f.key, [b.id]); }
  async function upload(file) { const type = file.type || "application/octet-stream"; return api("upload?client=" + encodeURIComponent(cid) + "&name=" + encodeURIComponent(file.name || "image"), { method: "POST", headers: { "content-type": type }, body: file }); }
  async function addAssetImage(url, name, f, at) { if (!f || (f.kind !== "tmpl" && f.kind !== "comp")) { say("Drop pictures on a template, post or component frame"); return; } const im = await loadImg(url), ar = im ? im.naturalHeight / im.naturalWidth : 1;
    const b = nb(f, "image", (W, H) => { const w = .4, h = Math.min(.9, w * ar * W / H); return { url, label: name || "Image", fit: "contain", x: at ? Math.min(1 - w, Math.max(0, at.x - w / 2)) : (1 - w) / 2, y: at ? Math.min(1 - h, Math.max(0, at.y - h / 2)) : (1 - h) / 2, w, h }; }); if (im) hidden(b, "img", im);
    before(f); f.T.boxes.push(b); touched(f); select(f.key, [b.id]); }
  function delLayers() { const f = selF(); if (!f || !sel.ids.length || !f.T) return; before(f); f.T.boxes = f.T.boxes.filter((q) => !sel.ids.includes(q.id)); touched(f); select(f.key, []); }
  function doUndo() { const u = undo.pop(); if (!u) { say("Nothing to undo"); return; } const f = FK[u.k]; if (!f) return; const o = JSON.parse(u.s);
    const old = f.T; Object.keys(old).forEach((k) => { if (k !== "bgImg") delete old[k]; }); Object.assign(old, o);
    cbPrepTemplate(f.T, loadImg).then(() => { touched(f); select(f.key, sel.ids.filter((id) => f.T.boxes.some((q) => q.id === id))); }); }

  /* inline text editing: double-click a text layer */
  function textEdit(f, b) { const r = scr(f, b), V = vp().getBoundingClientRect(), ta = document.createElement("textarea"); ta.id = "ted"; vp().append(ta);
    Object.assign(ta.style, { left: Math.max(0, r.x) + "px", top: Math.max(0, r.y) + "px", width: Math.max(160, Math.min(V.width - 10, r.w)) + "px", height: Math.max(48, Math.min(V.height - 10, r.h)) + "px" });
    const key = b.fixed ? "ph" : "sample"; ta.value = b[key] || b.ph || ""; ta.focus(); ta.select();
    const done = (keep) => { if (!ta.isConnected) return; const v = ta.value; ta.remove(); if (keep && v !== (b[key] || "")) edit(f, b, b.fixed ? { ph: v } : { sample: v, ph: b.ph || v }, "text"); };
    ta.onblur = () => done(true); ta.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") done(false); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) done(true); }; }

  /* ---------- properties panel ---------- */
  const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || "") ? c : /^#[0-9a-f]{3}$/i.test(c || "") ? "#" + c.slice(1).replace(/./g, "$&$&") : "#000000";
  function paintProps() { const P = $("#rp"), f = selF(); if (selStyle && styOf(selStyle)) { paintStyle(styOf(selStyle)); return; }
    if (!f && selSec) { const s = secOf(selSec); if (!s) return; P.innerHTML = `<div class="grp"><h3>Section</h3><label>Name<input type="text" id="pSn" value="${esc(s.name)}"></label><div class="rw"><button type="button" class="b" id="pSc">${s.col ? "Expand" : "Collapse"}</button><button type="button" class="b" id="pSf">Fit to contents</button><button type="button" class="b" id="pSx">Export…</button><button type="button" class="b del" id="pSd">Delete section</button></div><p class="note">Frames in a deleted section stay on the canvas.</p></div>`;
      $("#pSn").onchange = (e) => { s.name = e.target.value.trim() || s.name; s.auto = 0; s.el.querySelector(".sn").textContent = s.name; saveLayout(); paintTree(); };
      $("#pSx").onclick = openExport; $("#pSc").onclick = () => { s.col = !s.col; rebuild(); select(null, [], s.id); }; $("#pSf").onclick = () => { s.w = s.h = 0; fitSec(s); if (!s.w) { s.w = 400; s.h = 300; } place(); saveLayout(); };
      $("#pSd").onclick = () => { for (const f2 of FR) { const p = LAY.pos[f2.key]; if (p && p.s === s.id) LAY.pos[f2.key] = { x: s.x + p.x, y: s.y + p.y }; } LAY.sec = LAY.sec.filter((x) => x !== s); saveLayout(); rebuild(); select(null, []); }; return; }
    if (!f) { P.innerHTML = `<div class="grp"><h3>${esc((clients[cid] || {}).client || "Brand")}</h3><p class="note">${FR.length} frames in ${LAY.sec.length} sections.</p><p class="note">Click a frame’s name to select it, click a layer to edit it, double-click to go inside a group or type in a text layer. Drag a frame by its name into another section.</p>
      <p class="note"><kbd>Space</kbd>+drag or scroll to pan · <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+scroll to zoom · <kbd>Shift</kbd>+<kbd>1</kbd> fit all · <kbd>←</kbd> <kbd>→</kbd> step in Asset view</p></div>`; return; }
    const kindName = { tmpl: f.T && f.T.target && f.T.target.col === "posts" ? "Calendar post graphic" : f.T && f.T.carousel ? "Carousel slide" : "Template", post: "Calendar post picture", vproj: "Video project", asset: "Brand asset", comp: "Main component" }[f.kind];
    const ws = f.kind === "tmpl" ? `<button type="button" class="b hot" id="pWs">Open in Workshop</button>` : f.kind === "vproj" ? `<a class="b hot" href="../calendar/video.html?client=${encodeURIComponent(cid)}&id=${encodeURIComponent(f.id)}">Open video editor</a>` : f.kind === "post" ? `<button type="button" class="b hot" id="pSplit">Make editable layers</button>` : "";
    if (!sel.ids.length) { let h = `<div class="grp"><h3>${esc(kindName)}</h3><label>Name<input type="text" id="pNm" value="${esc(f.name)}"${f.kind === "tmpl" || f.kind === "comp" ? "" : " disabled"}></label><p class="note">${Math.round(f.w)} × ${Math.round(f.h)}</p><div class="rw">${ws}</div></div>`;
      if (f.kind === "tmpl" || f.kind === "comp") { const T = f.T; if (f.kind === "tmpl") h += `<div class="grp"><h3>Fill</h3><div class="rw"><input type="color" id="pFill" value="${hex(T.fill)}" aria-label="Frame colour">${pick(T, "frame", "bg", "Background style")}<div class="swl">${(brand().colors || []).map((c) => `<span class="sw" style="background:${esc(c.hex)}" data-fc="${esc(c.hex)}" title="${esc(c.name || c.hex)}"></span>`).join("")}</div></div></div>`;
        if (f.kind === "tmpl" && (T.versions || []).length) h += `<div class="grp"><h3>Version</h3><select id="pVer"><option value="">Main design</option>${T.versions.map((v) => `<option value="${esc(v.id)}"${T.version === v.id ? " selected" : ""}>${esc(v.name || v.id)}</option>`).join("")}</select></div>`;
        if (f.kind === "tmpl" && (T.vars || []).length) h += `<div class="grp"><h3>Variables</h3>${T.vars.filter((v) => v.key).map((v, i) => `<label>${esc(v.label || v.key)} <span class="note">{${esc(v.key)}}</span><input type="text" data-var="${i}" value="${esc(v.def || "")}"></label>`).join("")}</div>`;
        if (f.kind === "comp") { const n = Object.values(tmpls).filter((t) => t && t.clientId === cid).reduce((m, t) => m + instancesIn(t, f.id).length, 0); h += `<div class="grp"><h3>Instances</h3><p class="note">${n} cop${n === 1 ? "y" : "ies"} in this brand’s designs. Edit the layers here and every copy updates, keeping its own text, colour or picture.</p><button type="button" class="b del" id="pCdel">Delete component</button></div>`; } }
      P.innerHTML = h; wireFrame(f); if (f.T) wirePicks(f, f.T); return; }
    const B = f.T.boxes.filter((q) => sel.ids.includes(q.id)), b = B[0], one = B.length === 1, W = f.T.w || 1080, H = f.T.h || 1350;
    let h = "";
    if (b.comp && f.kind === "tmpl") { const C = comps().find((c) => c.id === b.comp), ov = B.some((q) => q.ovr || q.ovrLook);
      h += `<div class="grp"><h3 style="color:var(--comp)">Instance</h3><p class="note">${C ? "Of <b>" + esc(C.name) + "</b>." : "Its main component is gone."}${ov ? " Has its own " + [B.some((q) => q.ovr) && "text", B.some((q) => q.ovrLook) && "look"].filter(Boolean).join(" and ") + "." : ""}</p><div class="rw">${C ? `<button type="button" class="b pur" id="pMain">Go to main</button>` : ""}<button type="button" class="b" id="pReset"${ov && C ? "" : " disabled"}>Reset overrides</button><button type="button" class="b" id="pDet">Detach</button></div></div>`; }
    h += `<div class="grp"><h3>${one ? esc(b.label || b.type) : B.length + " layers"}</h3>${one ? `<div class="g4"><label>X<input type="number" data-g="x" value="${Math.round(b.x * W)}"></label><label>Y<input type="number" data-g="y" value="${Math.round(b.y * H)}"></label><label>W<input type="number" data-g="w" value="${Math.round(b.w * W)}"${b.comp && f.kind === "tmpl" ? " disabled" : ""}></label><label>H<input type="number" data-g="h" value="${Math.round(b.h * H)}"${b.comp && f.kind === "tmpl" ? " disabled" : ""}></label></div>` : ""}
      <label>Opacity<input type="number" id="pOp" min="0" max="100" value="${Math.round((b.opacity == null ? 1 : b.opacity) * 100)}"></label></div>`;
    if (one && b.type === "text") h += `<div class="grp"><h3>Text</h3><textarea id="pTx" rows="3">${esc(b.fixed ? b.ph || "" : b.sample || b.ph || "")}</textarea><div class="g4"><label>Size<input type="number" id="pTs" value="${Math.round(b.size || 48)}"></label><label>Weight<select id="pTw">${[300, 400, 500, 600, 700, 800, 900].map((w) => `<option${(b.weight || 400) == w ? " selected" : ""}>${w}</option>`).join("")}</select></label></div></div>`;
    const ck = one && (b.type === "text" ? "color" : b.type === "shape" ? (b.fill && b.fill !== "none" ? "fill" : "stroke") : null);
    if (one && b.type === "text") h += `<div class="grp"><h3>Styles</h3>${pick(b, "text", "text", "Text style")}${pick(b, "button", "button", "Button style")}</div>`;
    else if (one && b.type === "shape") h += `<div class="grp"><h3>Styles</h3>${pick(b, "button", "button", "Button style")}</div>`;
    if (ck) h += `<div class="grp"><h3>Colour</h3>${pick(b, ck, "color", "Colour style")}<div class="rw"><input type="color" id="pCol" value="${hex(b[ck])}" aria-label="Colour"><div class="swl">${(brand().colors || []).map((c) => `<span class="sw" style="background:${esc(c.hex)}" data-bc="${esc(c.hex)}" title="${esc(c.name || c.hex)}"></span>`).join("")}</div></div></div>`;
    if (one && (b.type === "image" || b.type === "device")) h += `<div class="grp"><h3>Picture</h3><button type="button" class="b" id="pPic">Replace picture</button><input type="file" id="pPicF" accept="image/*" hidden><p class="note">Or drag one from Assets onto the layer.</p></div>`;
    h += `<div class="grp"><div class="rw">${f.kind === "tmpl" && !B.some((q) => q.comp) ? `<button type="button" class="b pur" id="pMk">Create component</button>` : ""}<button type="button" class="b del" id="pDel">Delete</button></div>${f.kind === "tmpl" ? `<button type="button" class="b full" id="pWs">More tools in Workshop</button><p class="note">Brushes, patterns, devices, effects, motion and data merge.</p>` : ""}</div>`;
    P.innerHTML = h; wireLayer(f, B); if (one) wirePicks(f, b); }
  function wireFrame(f) { const P = $("#rp"), on = (s, ev, fn) => { const e = $(s, P); if (e) e[ev] = fn; };
    on("#pWs", "onclick", () => openWorkshop(f)); on("#pSplit", "onclick", () => splitPost(f));
    on("#pNm", "onchange", (e) => { const v = e.target.value.trim(); if (!v) return; f.name = v; f.el.querySelector(".nm").textContent = v; if (f.kind === "comp") { const C = comps().find((c) => c.id === f.id); if (C) { C.name = v; saveBrand({ components: comps() }).then(paintAssets); } } else { before(f); f.T.name = v; touched(f); } paintTree(); });
    on("#pFill", "oninput", (e) => { before(f); unlinkKeys(f.T, ["fill"]); f.T.fill = e.target.value; delete f.T.fillGrad; touched(f); });
    $$("[data-fc]", P).forEach((x) => x.onclick = () => { before(f); unlinkKeys(f.T, ["fill"]); f.T.fill = x.dataset.fc; delete f.T.fillGrad; touched(f); paintProps(); });
    on("#pVer", "onchange", (e) => { before(f); if (e.target.value) f.T.version = e.target.value; else delete f.T.version; touched(f); });
    $$("[data-var]", P).forEach((x) => x.onchange = () => { before(f); f.T.vars[+x.dataset.var].def = x.value; touched(f); });
    on("#pCdel", "onclick", async () => { if (!(await (window.cbConfirm ? cbConfirm("Delete this component? Its copies stay as plain layers.", { ok: "Delete", danger: true }) : confirm("Delete?")))) return;
      for (const t of Object.values(tmpls).filter((t) => t && t.clientId === cid && (t.boxes || []).some((q) => q.comp === f.id))) { t.boxes.forEach((q) => { if (q.comp === f.id) { delete q.comp; delete q.cref; } }); await put("tmpl/" + t.id, plain(t)); }
      await saveBrand({ components: comps().filter((c) => c.id !== f.id) }); rebuild(); select(null, []); }); }
  function wireLayer(f, B) { const P = $("#rp"), b = B[0], W = f.T.w || 1080, H = f.T.h || 1350, on = (s, ev, fn) => { const e = $(s, P); if (e) e[ev] = fn; };
    $$("[data-g]", P).forEach((x) => x.onchange = () => { const k = x.dataset.g, v = +x.value / (k === "x" || k === "w" ? W : H); edit(f, b, { [k]: v }); paintSel(); });
    on("#pOp", "onchange", (e) => { before(f); for (const q of B) { q.opacity = Math.max(0, Math.min(1, +e.target.value / 100)); if (q.comp && f.kind === "tmpl") q.ovrLook = true; } touched(f); });
    on("#pTx", "oninput", (e) => edit(f, b, b.fixed ? { ph: e.target.value } : { sample: e.target.value }, "text"));
    on("#pTs", "onchange", (e) => edit(f, b, { size: +e.target.value || b.size })); on("#pTw", "onchange", (e) => edit(f, b, { weight: +e.target.value }));
    const ck = b.type === "text" ? "color" : b.fill && b.fill !== "none" ? "fill" : "stroke";
    on("#pCol", "oninput", (e) => edit(f, b, { [ck]: e.target.value, [ck + "Grad"]: undefined }, "look")); $$("[data-bc]", P).forEach((x) => x.onclick = () => edit(f, b, { [ck]: x.dataset.bc, [ck + "Grad"]: undefined }, "look"));
    on("#pPic", "onclick", () => $("#pPicF").click()); on("#pPicF", "onchange", async (e) => { const fl = e.target.files[0]; if (!fl) return; say("Uploading…"); try { const up = await upload(fl), im = await loadImg(up.url); hidden(b, "img", im); edit(f, b, { url: up.url }, "look"); } catch (x) { say(x.message); } });
    on("#pMk", "onclick", makeComponent); on("#pDel", "onclick", delLayers); on("#pWs", "onclick", () => openWorkshop(f));
    on("#pMain", "onclick", () => { const g = FK["comp:" + b.comp]; if (!g) return; if (mode === "asset") setMode("grid"); select(g.key, []); fitFrame(g); });
    on("#pReset", "onclick", () => resetOverrides(f, B.map((q) => q.id)));
    on("#pDet", "onclick", () => { before(f); for (const q of f.T.boxes) if (q.comp === b.comp && (B.includes(q) || (b.group && q.group === b.group))) { delete q.comp; delete q.cref; delete q.ovr; delete q.ovrLook; } touched(f); paintProps(); }); }

  /* ---------- left panel: layers tree and assets ---------- */
  let lt = "layers";
  function paintTree() { if (lt !== "layers") return; const P = $("#lpb"); const f0 = selF(); let h = '<div class="tree">';
    const secs = LAY.sec.slice().sort((a, b) => a.y - b.y || a.x - b.x), loose = FR.filter((f) => !(LAY.pos[f.key] && LAY.pos[f.key].s));
    const frameRow = (f) => { let r = `<div class="row l1${f.key === sel.f && !sel.ids.length ? " on" : ""}${f.kind === "comp" ? " cmp" : ""}" data-tf="${esc(f.key)}">${f.kind === "comp" ? IC.comp : f.kind === "vproj" ? IC.video : f.kind === "asset" ? IC.img : IC.frame}<span>${esc(f.name)}</span></div>`;
      if (f0 === f && f.T) { const seen = new Set(); for (const b of f.T.boxes.slice().reverse()) { const g = b.group; if (g && seen.has(g)) continue; if (g) seen.add(g); const ids = g ? f.T.boxes.filter((q) => q.group === g).map((q) => q.id) : [b.id];
          const cn = b.comp && (comps().find((c) => c.id === b.comp) || {}).name, nm = cn || (g ? (f.T.groups || {})[g] || "Group" : b.label || b.type), ic = b.comp ? IC.inst : g ? IC.grp : b.type === "text" ? IC.text : b.type === "image" || b.type === "photo" || b.type === "device" ? IC.img : IC.shape;
          r += `<div class="row l2${b.comp ? " cmp" : ""}${ids.every((i) => sel.ids.includes(i)) && sel.ids.length ? " on" : ""}" data-tl="${esc(ids.join(","))}">${ic}<span>${esc(nm)}</span></div>`; } } return r; };
    for (const s of secs) { const inS = FR.filter((f) => LAY.pos[f.key] && LAY.pos[f.key].s === s.id).sort((a, b) => LAY.pos[a.key].y - LAY.pos[b.key].y || LAY.pos[a.key].x - LAY.pos[b.key].x);
      h += `<div class="row${selSec === s.id ? " on" : ""}" data-ts="${esc(s.id)}">${IC.sec}<b style="font-weight:600">${esc(s.name)}</b><small class="note">&nbsp;${inS.length}</small></div>` + (s.col ? "" : inS.map(frameRow).join("")); }
    h += loose.map(frameRow).join("") + "</div>"; if (!FR.length) h = `<p class="empty">Nothing for this brand yet. Make a template in the Workshop or a post in the calendar.</p>`; P.innerHTML = h;
    $$("[data-ts]", P).forEach((x) => x.onclick = () => { const s = secOf(x.dataset.ts); if (mode === "asset") setMode("grid"); select(null, [], s.id); fitRect(s.x, s.y - 30, s.w, (s.col ? 40 : s.h) + 30); });
    $$("[data-tf]", P).forEach((x) => x.onclick = () => { const f = FK[x.dataset.tf]; const s = LAY.pos[f.key] && secOf(LAY.pos[f.key].s); if (s && s.col) { s.col = false; place(); saveLayout(); } select(f.key, []); if (mode === "grid") fitFrame(f); });
    $$("[data-tl]", P).forEach((x) => x.onclick = () => select(sel.f, x.dataset.tl.split(","))); }
  function paintAssets() { if (lt !== "assets") return; const P = $("#lpb"), br = brand(), C = comps(), files = (br.files || []).filter((f) => f && f.url && (/^image/.test(f.type || "") || /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(f.url)));
    const studio = cid !== STUDIO ? ((brands[STUDIO] || {}).components || []) : [];
    const S = STY(), chip = (x) => `<div class="row stc${selStyle === x.id ? " on" : ""}" data-st="${esc(x.id)}">${x.kind === "color" || x.kind === "bg" ? `<span class="sw" style="width:16px;height:16px;background:${esc(x.hex || x.fill)}"></span>` : x.kind === "button" ? `<span class="sw" style="width:22px;height:14px;border-radius:4px;background:${esc(x.fill)}"></span>` : `<b style="font:${x.weight || 400} 13px serif;width:16px;text-align:center">Aa</b>`}<span>${esc(x.name)}</span></div>`;
    P.innerHTML = `<div class="grp"><h3>Styles</h3>${S.length ? ["color", "text", "button", "bg"].map((k) => S.some((x) => x.kind === k) ? `<div class="note" style="margin-top:2px">${KINDN[k]}</div><div class="tree" style="padding:0">${S.filter((x) => x.kind === k).map(chip).join("")}</div>` : "").join("") : `<p class="note">Styles are shared colours, text, buttons and backgrounds. Change one and every frame using it updates.</p><button type="button" class="b" id="stKit">Make styles from the brand kit</button>`}
      <div class="rw">${["color", "text", "button", "bg"].map((k) => `<button type="button" class="b" data-ns="${k}">+ ${KINDN[k]}</button>`).join("")}</div></div>
      <div class="grp"><h3>Components</h3>${C.length ? `<div class="cl">${C.map((c) => `<div class="cc" draggable="true" data-cc="${esc(c.id)}" title="Drag onto a frame, or click to place in the selected frame"><canvas data-cv="${esc(c.id)}"></canvas><b>${esc(c.name)}</b></div>`).join("")}</div>` : `<p class="note">Select layers in a frame and press <b>Create component</b>. It lands here and in the Components section.</p>`}</div>
      ${studio.length ? `<div class="grp"><h3>From your studio</h3><p class="note">Copied in as plain layers.</p><div class="cl">${studio.map((c) => `<div class="cc" draggable="true" data-sc="${esc(c.id)}"><b>${esc(c.name)}</b></div>`).join("")}</div></div>` : ""}
      <div class="grp"><h3>Colours</h3><div class="swl">${(br.colors || []).map((c) => `<span class="sw" style="background:${esc(c.hex)}" data-ac="${esc(c.hex)}" title="${esc((c.name ? c.name + " " : "") + c.hex)}"></span>`).join("") || '<span class="note">Add colours on the Clients page.</span>'}</div><p class="note">Click to colour the selected layer.</p></div>
      <div class="grp"><h3>Pictures</h3>${files.length ? `<div class="cl">${files.map((f) => `<div class="cc" draggable="true" data-af="${esc(f.url)}" data-an="${esc(f.name || "")}"><img src="${esc(/^(https?:|\/)/.test(f.url) ? f.url : "../calendar/" + f.url)}" alt="" loading="lazy"><b>${esc(f.name || "Picture")}</b></div>`).join("")}</div>` : `<p class="note">Upload in the <a href="assets.html?c=${encodeURIComponent(cid)}">Asset library</a>.</p>`}</div>`;
    for (const c of C) { const cv = $(`[data-cv="${CSS.escape(c.id)}"]`, P); if (!cv) continue; const T = compT(c); cbPrepTemplate(T, loadImg).then(() => { try { cbRenderCustom(OFF, { ...T, preview: 1 }, br, {}, {}, logoImg); const s = Math.min(200 / T.w, 200 / T.h); cv.width = 200; cv.height = 200; cv.getContext("2d").drawImage(OFF, (200 - T.w * s) / 2, (200 - T.h * s) / 2, T.w * s, T.h * s); } catch (e) {} }); }
    $$("[data-st]", P).forEach((x) => x.onclick = () => { select(null, []); selStyle = x.dataset.st; paintProps(); paintAssets(); });
    $$("[data-ns]", P).forEach((x) => x.onclick = async () => { const st = await newStyle(x.dataset.ns); select(null, []); selStyle = st.id; paintProps(); paintAssets(); });
    const kb = $("#stKit", P); if (kb) kb.onclick = () => stylesFromKit().catch((e) => say(e.message));
    $$("[data-cc]", P).forEach((x) => { x.ondragstart = (e) => e.dataTransfer.setData("text/cb-comp", x.dataset.cc); x.onclick = () => placeInstance(x.dataset.cc, selF()); });
    $$("[data-sc]", P).forEach((x) => { x.ondragstart = (e) => e.dataTransfer.setData("text/cb-scomp", x.dataset.sc); x.onclick = () => placeStudio(x.dataset.sc, selF()); });
    $$("[data-af]", P).forEach((x) => { x.ondragstart = (e) => { e.dataTransfer.setData("text/cb-img", x.dataset.af); e.dataTransfer.setData("text/cb-imgname", x.dataset.an); }; x.onclick = () => addAssetImage(x.dataset.af, x.dataset.an, selF()); });
    $$("[data-ac]", P).forEach((x) => x.onclick = () => { const f = selF(); if (!f || !sel.ids.length) { say("Select a layer first"); return; } const b = f.T.boxes.find((q) => q.id === sel.ids[0]), k = b.type === "text" ? "color" : b.type === "shape" ? (b.fill && b.fill !== "none" ? "fill" : "stroke") : null; if (k) edit(f, b, { [k]: x.dataset.ac }, "look"); }); }
  async function placeStudio(id, f, at) { const C0 = ((brands[STUDIO] || {}).components || []).find((c) => c.id === id); if (!C0 || !f || f.kind !== "tmpl") return; before(f);
    const W = f.T.w || 1080, H = f.T.h || 1350, L = placeComp(C0, f.T, at ? Math.max(0, at.x - C0.w / W / 2) : Math.max(0, (1 - C0.w / W) / 2), at ? Math.max(0, at.y - C0.h / H / 2) : Math.max(0, (1 - C0.h / H) / 2)); L.forEach((q) => { delete q.comp; delete q.cref; });
    f.T.boxes.push(...L); await cbPrepTemplate(f.T, loadImg).catch(() => {}); touched(f); select(f.key, L.map((q) => q.id)); }

  /* ---------- Workshop, for the tools that live there ---------- */
  function openWorkshop(f, extra) { flush(); const d = document.createElement("div"); d.id = "wsx";
    d.innerHTML = `<div class="h"><b>${esc(f.name)}</b><span class="sp"></span><span class="note" style="color:#cfc4ba">Save in the Workshop, then come back.</span><button type="button" class="b hot" id="wsDone" style="background:#f4ece2;color:#14100f">Back to the canvas</button></div><iframe title="Workshop" src="templates.html?client=${encodeURIComponent(cid)}&t=${encodeURIComponent(f.id)}${extra || ""}"></iframe>`;
    document.body.append(d); const fr = $("iframe", d); fr.onload = () => { try { const s = fr.contentDocument.createElement("style"); s.textContent = "#cb-side,#cb-tabs{display:none!important}html.cb-nav body{padding-left:0!important}"; fr.contentDocument.head.append(s); } catch (e) {} };
    $("#wsDone").onclick = async () => { d.remove(); say("Loading changes…"); try { const { docs } = await api("docs?since=0&col=tmpl,brand"); for (const x of docs) { if (!x.data) continue; const [col, id] = x.path.split("/"); if (col === "tmpl" && x.data.clientId === cid) tmpls[id] = x.data; if (col === "brand" && id === cid) brands[id] = x.data; }
      await openClient(true); select(f.key, []); say("Up to date"); } catch (x) { say(x.message); } }; }
  async function splitPost(f) { const p = posts[f.id]; if (!p) return; const im = await loadImg(f.url); const id = "tm" + Date.now().toString(36);
    const t = { id, name: f.name.slice(0, 40), desc: "Edited from a calendar post", w: 1080, h: im ? Math.round(1080 * im.naturalHeight / im.naturalWidth) : 1350, fill: "#ffffff", bg: f.url, photoLayer: "under", boxes: [], on: false, clientId: cid, by: "designer", target: { col: "posts", id: p.id, i: f.i, name: p.title || "" } };
    try { await put("tmpl/" + id, t); tmpls[id] = t; const key = "tmpl:" + id, old = LAY.pos[f.key]; if (old) LAY.pos[key] = { ...old }; delete LAY.pos[f.key];
      const m = (p.media || [])[f.i]; if (m) { const media = [...p.media]; media[f.i] = { ...m, design: id }; const P = { ...p, media }; delete P.id; await put("posts/" + p.id, P); posts[p.id] = { ...P, id: p.id }; }
      await openClient(true); const nf = FK[key]; if (nf) { select(key, []); openWorkshopSplit(nf); } } catch (x) { say("Couldn’t start: " + x.message); } }
  function openWorkshopSplit(f) { openWorkshop(f, "&split=1"); }

  /* ---------- grid view / asset view ---------- */
  let ai = 0; const seq = () => { const out = []; for (const s of LAY.sec.slice().sort((a, b) => a.y - b.y || a.x - b.x)) out.push(...FR.filter((f) => LAY.pos[f.key] && LAY.pos[f.key].s === s.id).sort((a, b) => LAY.pos[a.key].y - LAY.pos[b.key].y || LAY.pos[a.key].x - LAY.pos[b.key].x)); return out.concat(FR.filter((f) => !(LAY.pos[f.key] && LAY.pos[f.key].s))); };
  function setMode(m) { mode = m; $("#vGrid").setAttribute("aria-pressed", String(m === "grid")); $("#vAsset").setAttribute("aria-pressed", String(m === "asset")); vp().classList.toggle("asset", m === "asset"); $("#bot").hidden = m !== "asset";
    if (m === "asset") { const S = seq(), i = sel.f ? S.findIndex((f) => f.key === sel.f) : -1; ai = i >= 0 ? i : 0; focusAsset(); } else { $$(".fr.focus").forEach((e) => e.classList.remove("focus")); const f = selF(); if (f) fitFrame(f); else fitAll(); } }
  function focusAsset() { const S = seq(); if (!S.length) return; ai = (ai + S.length) % S.length; const f = S[ai]; const s = LAY.pos[f.key] && secOf(LAY.pos[f.key].s); if (s && s.col) { s.col = false; place(); }
    $$(".fr.focus").forEach((e) => e.classList.remove("focus")); f.el.classList.add("focus"); if (sel.f !== f.key) { sel = { f: f.key, ids: [] }; $$(".fr.on").forEach((e) => e.classList.remove("on")); f.el.classList.add("on"); paintProps(); paintTree(); }
    $("#aN").textContent = ai + 1 + " / " + S.length; $("#aNm").textContent = (s ? s.name + " · " : "") + f.name; fitFrame(f); draw(f); }

  /* ---------- pointer: pan, zoom, select, move, resize, sections ---------- */
  /* phones are view and export only: not enough room for the tools. iPad and computers edit. */
  const RO = () => matchMedia("(max-width: 767px)").matches;
  const pts = new Map(); let pinch = null;
  /* ---------- export: a frame or a whole section as PNG, PDF, SVG, HTML, PSD or AI (js/cb-export.js); phones too ---------- */
  const XF = [["png", "PNG", "A picture. A section comes out as one picture of its frames, laid out as on the canvas."],
    ["pdf", "PDF", "Vector, with live text. A section gives one page per frame."],
    ["svg", "SVG", "Vector layers with live text. Drag or paste it into Figma, or open it in Illustrator or Inkscape, to edit each layer."],
    ["html", "HTML", "One web page file: each layer placed where it sits, real text in the brand fonts, pictures inside the file."],
    ["psd", "PSD", "Photoshop file: each design layer is its own layer, text stays live text, a folder per frame for a section."],
    ["ai", "AI", "For Illustrator: this is a PDF file with live text and paths, named .ai so Illustrator opens it. Save it there to make a native .ai."]];
  const xKinds = (f) => f.kind !== "vproj";
  function xTargets() { const out = []; for (const s of LAY.sec.slice().sort((a, b) => a.y - b.y || a.x - b.x)) { const L = seq().filter((f) => LAY.pos[f.key].s === s.id && xKinds(f)); if (L.length) out.push({ s, L }); } return out; }
  function openExport() { const T = xTargets(); if (!T.length) { say("Nothing to export yet"); return; }
    const f0 = selF() || (mode === "asset" || RO() ? seq()[ai] : null), cur = selSec ? "s:" + selSec : f0 && xKinds(f0) ? "f:" + f0.key : "f:" + T[0].L[0].key;
    const d = document.createElement("dialog"); d.id = "xd"; d.setAttribute("aria-label", "Export");
    d.innerHTML = `<div class="xh"><b>Export</b><button type="button" class="tbi" data-x="close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <label class="xl">What to export<select id="xW">${T.map(({ s, L }) => `<optgroup label="${esc(s.name)}"><option value="s:${esc(s.id)}">Whole section: ${esc(s.name)} (${L.length} frame${L.length > 1 ? "s" : ""})</option>${L.map((f) => `<option value="f:${esc(f.key)}">${esc(f.name)}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <div class="xg">${XF.map(([k, n, t]) => `<button type="button" class="xo" data-f="${k}"><b>${n}</b><span>${t}</span></button>`).join("")}</div>
      <p class="xn"><b>Figma (.fig):</b> Figma’s own file format can’t be written by other apps. Export SVG, then drag the file into Figma or paste its contents: every layer comes in editable, text as text.</p>
      <p class="xn">Videos export from the video editor.</p><p class="xs" role="status" aria-live="polite"></p>`;
    document.body.append(d); d.showModal(); const W = $("#xW", d); W.value = [...W.options].some((o) => o.value === cur) ? cur : W.options[0].value; const st = $(".xs", d);
    const close = () => { d.close(); d.remove(); }; d.addEventListener("close", () => d.remove()); d.onclick = async (e) => { if (e.target === d || e.target.closest("[data-x=close]")) { close(); return; } const b = e.target.closest("[data-f]"); if (!b || d.dataset.busy) return;
      d.dataset.busy = 1; $$(".xo", d).forEach((x) => x.disabled = true); st.textContent = b.dataset.f === "pdf" || b.dataset.f === "ai" ? "Making the file… a PDF can take up to a minute" : "Making the file…";
      try { await exportAs(b.dataset.f, W.value); st.textContent = "Done. Check your downloads."; } catch (x) { st.textContent = "Couldn’t export: " + x.message; }
      delete d.dataset.busy; $$(".xo", d).forEach((x) => x.disabled = false); }; }
  async function xFrame(f) { if (f.T) return f.T; const T = { id: f.key, name: f.name, w: f.w, h: f.h, fill: "#ffffff", boxes: [f.kind === "post" ? { id: "pic", type: "image", url: f.url, x: 0, y: 0, w: 1, h: 1, fit: "cover", name: f.name } : { id: "pic", type: "image", url: f.url, x: .05, y: .05, w: .9, h: .9, fit: "contain", name: f.name }] };
    await cbPrepTemplate(T, loadImg); return T; }
  async function exportAs(fmt, what) { await flush(); let L, title;
    if (what.startsWith("s:")) { const s = secOf(what.slice(2)); L = seq().filter((f) => LAY.pos[f.key].s === s.id && xKinds(f)); title = s.name; } else { const f = FK[what.slice(2)]; L = [f]; title = f.name; }
    const frames = []; for (const f of L) { const p = LAY.pos[f.key] || { x: 0, y: 0 }; frames.push({ name: f.name, T: await xFrame(f), X: Math.round(p.x * K), Y: Math.round(p.y * K) }); }
    const { blob, name } = await cbExport.make(fmt, frames, { brand: brand(), logoImg, title, api: API }); const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
    if (RO() && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  function paintRO() { const ro = RO(); $("#ro").hidden = !ro; if (ro && drag && drag.t !== "pan") drag = null; }
  let space = false, drag = null;
  function onDown(e) { if (e.target.closest("#bot,#ted,#tools,#ro")) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, x: cam.x, y: cam.y }; drag = null; return; }
    if (RO()) { if (e.target.closest("[data-pp]")) { togglePlay(FK[e.target.closest(".fr").dataset.k]); return; } const fe = e.target.closest(".fr"); if (fe) select(fe.dataset.k, []); else if (e.target.closest("[data-col]")) { const s = secOf(e.target.closest(".sec").dataset.s); s.col = !s.col; place(); return; }
      drag = { t: "pan", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }; vp().setPointerCapture(e.pointerId); return; } if (e.button === 1 || space || (e.button === 0 && e.target === vp()) || e.target.id === "world") {
      if (!(e.button === 1 || space)) { select(null, []); }
      drag = { t: "pan", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }; vp().classList.add("panning"); vp().setPointerCapture(e.pointerId); return; }
    const w = toWorld(e.clientX, e.clientY), hd = e.target.closest("#ov .hd");
    if (hd) { const f = selF(); before(f); drag = { t: "rz", h: hd.dataset.h, f, w, bb: bbox(f, sel.ids), B: f.T.boxes.filter((q) => sel.ids.includes(q.id)).map((q) => ({ q, o: { x: q.x, y: q.y, w: q.w, h: q.h, size: q.size } })) }; vp().setPointerCapture(e.pointerId); return; }
    if (e.target.closest("[data-pp]")) { const f = FK[e.target.closest(".fr").dataset.k]; togglePlay(f); return; }
    if (e.target.closest(".mo")) return;
    const sh = e.target.closest("[data-sh]"), rz = e.target.closest("[data-rz]");
    if (sh || rz) { const s = secOf(e.target.closest(".sec").dataset.s); if (e.target.closest("[data-col]")) { s.col = !s.col; place(); saveLayout(); rebuild(); return; }
      select(null, [], s.id); drag = { t: rz ? "srz" : "sec", s, w, o: { x: s.x, y: s.y, w: s.w, h: s.h } }; vp().setPointerCapture(e.pointerId); return; }
    const fe = e.target.closest(".fr"); if (!fe) { if (e.target.closest(".sec")) { const s = secOf(e.target.closest(".sec").dataset.s); select(null, [], s.id); drag = { t: "sec", s, w, o: { x: s.x, y: s.y, w: s.w, h: s.h } }; vp().setPointerCapture(e.pointerId); } return; }
    const f = FK[fe.dataset.k];
    if (e.target.closest("[data-fl]") || !f.T) { select(f.key, []); if (mode === "grid") { drag = { t: "fr", f, w, o: { ...LAY.pos[f.key] }, moved: false }; vp().setPointerCapture(e.pointerId); } return; }
    const b = hit(f, w.x, w.y);
    if (!b) { if (sel.f === f.key && sel.ids.length) { select(f.key, []); return; } select(f.key, []); if (mode === "grid") { drag = { t: "fr", f, w, o: { ...LAY.pos[f.key] }, moved: false }; vp().setPointerCapture(e.pointerId); } return; }
    let ids = sel.f === f.key && sel.ids.includes(b.id) ? sel.ids : unitOf(f, b);
    if (e.shiftKey && sel.f === f.key) { const u = unitOf(f, b); ids = u.every((i) => sel.ids.includes(i)) ? sel.ids.filter((i) => !u.includes(i)) : [...new Set(sel.ids.concat(u))]; }
    if (sel.f !== f.key || ids.join() !== sel.ids.join()) select(f.key, ids);
    drag = { t: "mv", f, w, B: f.T.boxes.filter((q) => ids.includes(q.id)).map((q) => ({ q, x: q.x, y: q.y })), moved: false }; vp().setPointerCapture(e.pointerId); }
  function onMove(e) {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = vp().getBoundingClientRect(), wx = (pinch.cx - r.left - pinch.x) / pinch.z, wy = (pinch.cy - r.top - pinch.y) / pinch.z;
      cam.z = Math.min(8, Math.max(.03, pinch.z * d / pinch.d)); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; cam.x = mx - r.left - wx * cam.z; cam.y = my - r.top - wy * cam.z; applyCam(); return; }
    if (!drag) { const fe = e.target.closest && e.target.closest(".fr"); let hv = null; if (fe && !e.target.closest("[data-fl],.mo")) { const f = FK[fe.dataset.k], w = toWorld(e.clientX, e.clientY), b = f && f.T && hit(f, w.x, w.y); if (b) hv = { f: f.key, id: b.id }; }
      if (JSON.stringify(hv) !== JSON.stringify(hover)) { hover = hv; paintSel(); } return; }
    const w = toWorld(e.clientX, e.clientY);
    if (drag.t === "pan") { cam.x = drag.cx + e.clientX - drag.sx; cam.y = drag.cy + e.clientY - drag.sy; applyCam(); return; }
    const dx = w.x - drag.w.x, dy = w.y - drag.w.y;
    if (drag.t === "sec") { drag.s.x = Math.round(drag.o.x + dx); drag.s.y = Math.round(drag.o.y + dy); place(); paintSel(); return; }
    if (drag.t === "srz") { drag.s.w = Math.max(120, Math.round(drag.o.w + dx)); drag.s.h = Math.max(80, Math.round(drag.o.h + dy)); place(); return; }
    if (drag.t === "fr") { if (!drag.moved && Math.hypot(dx, dy) * cam.z < 4) return; drag.moved = true; const p = LAY.pos[drag.f.key]; p.x = Math.round(drag.o.x + dx); p.y = Math.round(drag.o.y + dy); place(); paintSel();
      const c = wpos(drag.f), cx = c.x + fw(drag.f) / 2, cy = c.y + fh(drag.f) / 2, tgt = LAY.sec.slice().reverse().find((s) => !s.col && cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h);
      $$(".sec.drop").forEach((x) => x.classList.remove("drop")); if (tgt && tgt.id !== p.s) tgt.el.classList.add("drop"); drag.tgt = tgt; return; }
    if (drag.t === "mv") { if (!drag.moved && Math.hypot(dx, dy) * cam.z < 3) return; if (!drag.moved) before(drag.f); drag.moved = true; const ux = dx / fw(drag.f), uy = dy / fh(drag.f);
      for (const o of drag.B) { o.q.x = o.x + ux; o.q.y = o.y + uy; } draw(drag.f); paintSel(); return; }
    if (drag.t === "rz") { const f = drag.f, bb = drag.bb, ux = dx / fw(f), uy = dy / fh(f), h = drag.h; let nx = bb.x, ny = bb.y, nw = bb.w, nh = bb.h;
      if (h.includes("e")) nw = bb.w + ux; if (h.includes("s")) nh = bb.h + uy; if (h.includes("w")) { nx = bb.x + ux; nw = bb.w - ux; } if (h.includes("n")) { ny = bb.y + uy; nh = bb.h - uy; }
      if (e.shiftKey || drag.B.length > 1 || drag.B.some((o) => o.q.type === "image" && o.q.fit !== "cover")) { const k = Math.max(nw / bb.w, nh / bb.h); nw = bb.w * k; nh = bb.h * k; if (h.includes("w")) nx = bb.x + bb.w - nw; if (h.includes("n")) ny = bb.y + bb.h - nh; }
      nw = Math.max(.005, nw); nh = Math.max(.005, nh); const sx = nw / bb.w, sy = nh / bb.h;
      for (const o of drag.B) { o.q.x = nx + (o.o.x - bb.x) * sx; o.q.y = ny + (o.o.y - bb.y) * sy; o.q.w = o.o.w * sx; o.q.h = o.o.h * sy; if (drag.B.length > 1 && o.o.size && o.q.type === "text") o.q.size = Math.round(o.o.size * Math.min(sx, sy)); }
      draw(f); paintSel(); } }
  function onUp(e) { if (e) pts.delete(e.pointerId); if (pts.size < 2) pinch = null; const d = drag; drag = null; vp().classList.remove("panning"); if (!d) return;
    if (d.t === "sec" || d.t === "srz") { saveLayout(); return; }
    if (d.t === "fr" && d.moved) { const p = LAY.pos[d.f.key], tgt = d.tgt; $$(".sec.drop").forEach((x) => x.classList.remove("drop"));
      const cur = p.s && secOf(p.s); if (tgt && tgt !== cur) { const c = wpos(d.f); LAY.pos[d.f.key] = { s: tgt.id, x: c.x - tgt.x, y: c.y - tgt.y }; fitSec(tgt); rebuild(); }
      else if (!tgt && cur) { const r = { x: cur.x + p.x, y: cur.y + p.y }, inside = r.x + fw(d.f) / 2 >= cur.x && r.x + fw(d.f) / 2 <= cur.x + cur.w && r.y + fh(d.f) / 2 >= cur.y && r.y + fh(d.f) / 2 <= cur.y + cur.h; if (!inside) { LAY.pos[d.f.key] = r; rebuild(); } }
      saveLayout(); return; }
    if (d.t === "mv" && d.moved) touched(d.f);
    if (d.t === "rz") touched(d.f); }
  function onDbl(e) { if (RO()) return; const el = document.elementFromPoint(e.clientX, e.clientY), fe = el && el.closest(".fr"); if (!fe) return; const f = FK[fe.dataset.k]; if (!f.T) { if (f.kind === "vproj") location.href = `../calendar/video.html?client=${encodeURIComponent(cid)}&id=${encodeURIComponent(f.id)}`; return; }
    const w = toWorld(e.clientX, e.clientY), b = hit(f, w.x, w.y); if (!b) return;
    if (b.type === "text" && (sel.ids.length === 1 && sel.ids[0] === b.id || !b.group)) { select(f.key, [b.id]); textEdit(f, b); return; }
    deep = true; select(f.key, [b.id]); }
  function onWheel(e) { e.preventDefault(); if (e.ctrlKey || e.metaKey) { zoomAt(cam.z * Math.exp(-e.deltaY * (e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 50 ? .01 : .002)), e.clientX, e.clientY); return; }
    cam.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; cam.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY; applyCam(); }
  function onDrop(e) { e.preventDefault(); if (RO()) return; const fe = e.target.closest(".fr"), f = fe && FK[fe.dataset.k]; const w = toWorld(e.clientX, e.clientY), at = f ? { x: (w.x - wpos(f).x) / fw(f), y: (w.y - wpos(f).y) / fh(f) } : null;
    const c = e.dataTransfer.getData("text/cb-comp"), sc = e.dataTransfer.getData("text/cb-scomp"), im = e.dataTransfer.getData("text/cb-img");
    if (c) return placeInstance(c, f, at); if (sc) return placeStudio(sc, f, at);
    if (im) { const b = f && f.T && hit(f, w.x, w.y); if (b && (b.type === "image" || b.type === "device")) { loadImg(im).then((x) => { hidden(b, "img", x); edit(f, b, { url: im }, "look"); }); return; } return addAssetImage(im, e.dataTransfer.getData("text/cb-imgname"), f, at); }
    const fl = e.dataTransfer.files && e.dataTransfer.files[0]; if (fl && /^image/.test(fl.type) && f && f.T) { if (sel.f !== f.key) select(f.key, []); addLayer("image", fl); } }

  function newSection() { const r = vp().getBoundingClientRect(), c = toWorld(r.left + r.width / 2, r.top + r.height / 2), s = { id: "s" + uid(), name: "Section " + (LAY.sec.length + 1), x: Math.round(c.x - 400), y: Math.round(c.y - 250), w: 800, h: 500 }; LAY.sec.push(s); saveLayout(); rebuild(); select(null, [], s.id); }
  function rebuild() { const keep = { ...sel }, ks = selSec; buildFrames(); layout(); build(); sel = { f: keep.f && FK[keep.f] ? keep.f : null, ids: keep.f && FK[keep.f] ? keep.ids : [] }; selSec = ks && secOf(ks) ? ks : null; if (sel.f) FK[sel.f].el.classList.add("on"); if (selSec) secOf(selSec).el.classList.add("on"); paintProps(); paintAssets(); paintSel(); if (mode === "asset") focusAsset(); }

  async function openClient(keepCam) { $("#load").hidden = false; $("#load").textContent = "Loading the brand…"; select(null, []);
    const b = brand(); try { await cbLoadBrandFonts(b); } catch (e) {} logoImg = await loadImg(b.logo || (clients[cid] || {}).avatar);
    const mine = Object.values(tmpls).filter((t) => t && t.clientId === cid); try { await cbLoadBrandFonts(b, cbTemplateFonts(mine)); } catch (e) {}
    await Promise.all(mine.map((t) => cbPrepTemplate(t, loadImg).catch(() => t)));
    prevComps = {}; for (const C of comps()) prevComps[C.id] = JSON.parse(JSON.stringify(C));
    buildFrames(); for (const f of FR) if (f.kind === "comp") await cbPrepTemplate(f.T, loadImg).catch(() => {});
    layout(); build(); paintAssets(); paintProps(); $("#load").hidden = true; if (!keepCam) fitAll(); kick();
    const want = new URLSearchParams(location.search).get("f"); if (want && FK[want] && !openClient.did) { openClient.did = 1; select(want, []); fitFrame(FK[want]); } }

  /* ---------- wiring ---------- */
  addEventListener("DOMContentLoaded", () => {
    const V = vp(); V.addEventListener("pointerdown", onDown); addEventListener("pointermove", onMove); addEventListener("pointerup", onUp); V.addEventListener("dblclick", onDbl); V.addEventListener("wheel", onWheel, { passive: false });
    V.addEventListener("dragover", (e) => e.preventDefault()); V.addEventListener("drop", onDrop);
    V.addEventListener("input", (e) => { if (e.target.matches(".mo input")) scrub(FK[e.target.closest(".fr").dataset.k], +e.target.value / 1000); });
    V.addEventListener("pointerleave", () => { if (hover) { hover = null; paintSel(); } });
    $("#vGrid").onclick = () => setMode("grid"); $("#vAsset").onclick = () => setMode("asset"); $("#aPrev").onclick = () => { ai--; focusAsset(); }; $("#aNext").onclick = () => { ai++; focusAsset(); };
    $("#zIn").onclick = () => zoomAt(cam.z * 1.25); $("#zOut").onclick = () => zoomAt(cam.z / 1.25); $("#zm").onclick = () => mode === "asset" ? focusAsset() : fitAll();
    $("#aSec").onclick = newSection; $("#aText").onclick = () => addLayer("text"); $("#aRect").onclick = () => addLayer("rect"); $("#aEll").onclick = () => addLayer("ellipse"); $("#aComp").onclick = makeComponent;
    $("#aImg").onclick = () => { const f = selF(); if (!f || !f.T) { say("Select a template, post or component frame first"); return; } $("#imgf").click(); };
    $("#imgf").onchange = (e) => { const fl = e.target.files[0]; e.target.value = ""; if (fl) addLayer("image", fl).catch((x) => say(x.message)); };
    $$("[data-lt]").forEach((x) => x.onclick = () => { lt = x.dataset.lt; $$("[data-lt]").forEach((y) => y.setAttribute("aria-pressed", String(y === x))); if (lt === "layers") paintTree(); else paintAssets(); });
    addEventListener("resize", () => { paintRO(); applyCam(); }); paintRO(); $("#roExp").onclick = $("#xBtn").onclick = openExport;
    addEventListener("pointercancel", onUp);
    addEventListener("keydown", (e) => { if (RO() && !e.key.startsWith("Arrow")) return; const tag = (e.target.tagName || "").toLowerCase(); if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
      if (e.code === "Space") { space = true; vp().classList.add("pan"); e.preventDefault(); return; }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); return; }
      if (mod && e.altKey && e.code === "KeyK") { e.preventDefault(); makeComponent(); return; }
      if (e.shiftKey && e.code === "Digit1") { e.preventDefault(); mode === "asset" ? setMode("grid") : fitAll(); return; }
      if (e.shiftKey && e.code === "Digit2") { const f = selF(); if (f) { e.preventDefault(); fitFrame(f); } return; }
      if (mod && (e.key === "=" || e.key === "+")) { e.preventDefault(); zoomAt(cam.z * 1.25); return; } if (mod && e.key === "-") { e.preventDefault(); zoomAt(cam.z / 1.25); return; }
      const f = selF();
      if ((e.key === "Delete" || e.key === "Backspace") && f && sel.ids.length) { e.preventDefault(); delLayers(); return; }
      if (e.key === "Escape") { if (deep) { deep = false; const b = f && boxesOf(f).find((q) => q.id === sel.ids[0]); if (b) { select(f.key, unitOf(f, b)); return; } } if (sel.ids.length) select(sel.f, []); else select(null, []); return; }
      if (e.key === "Enter" && f && sel.ids.length === 1) { const b = boxesOf(f).find((q) => q.id === sel.ids[0]); if (b && b.type === "text") { e.preventDefault(); textEdit(f, b); } return; }
      if (f && sel.ids.length && e.key.startsWith("Arrow")) { e.preventDefault(); before(f); const st = (e.shiftKey ? 10 : 1), ux = st / (f.T.w || 1080), uy = st / (f.T.h || 1350);
        for (const q of f.T.boxes) if (sel.ids.includes(q.id)) { if (e.key === "ArrowLeft") q.x -= ux; if (e.key === "ArrowRight") q.x += ux; if (e.key === "ArrowUp") q.y -= uy; if (e.key === "ArrowDown") q.y += uy; } touched(f); return; }
      if (mode === "asset" && (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowUp")) { e.preventDefault(); ai += e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1; focusAsset(); return; }
      if (mod) return; const k = e.key.toLowerCase(); if (k === "t") addLayer("text"); else if (k === "r") addLayer("rect"); else if (k === "o") addLayer("ellipse"); else if (k === "s") newSection(); });
    addEventListener("keyup", (e) => { if (e.code === "Space") { space = false; vp().classList.remove("pan"); } });
    addEventListener("beforeunload", (e) => { if (pend.size) { flush(); e.preventDefault(); } });
    load().catch((x) => { $("#load").textContent = "Couldn’t load: " + x.message; });
  });
})();
