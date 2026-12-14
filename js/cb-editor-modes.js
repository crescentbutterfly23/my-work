/* Template editor modes, the way Figma splits them: Design (the usual tools), Motion and Code.
   Motion: drop a video or GIF in as a layer or as the background; a design with moving media becomes a video design.
     Layers get simple in and out animations (fade, slide, scale) with a start time and duration; play and scrub on the
     canvas; export as MP4 (WebM where the browser can't make MP4), recorded with the same recorder as the video editor.
   Code: read-only HTML/CSS or SVG of the selected layer or the whole design, with a copy button.
   Data it adds to a template: T.dur (seconds), T.motion (true when it has moving media), T.bgVideo + T.bgVkind,
   and on boxes: b.video + b.vkind ("video" | "gif"), b.loop, b.sound, b.anim = { in: {fx,start,dur}, out: {fx,start,dur} }.
   The renderer (calendar/templates.js) draws media from window.cbVidMedia and applies window.cbAnimAt at window.cbMotionT. */
(function () { if (window.cbModesReady) return; window.cbModesReady = true;
  window.cbVidMedia = window.cbVidMedia || {};
  const M = window.cbVidMedia, H = document.documentElement;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const abs = (u) => new URL(/^(https?:|data:|blob:|\/)/.test(u) ? u : "../calendar/" + u, location.href).href;
  // the editor's own globals (declared with let/function in desk/templates.html), read and set by name
  const GV = { T: () => typeof T !== "undefined" ? T : null, sel: () => typeof sel !== "undefined" ? sel : null, cid: () => typeof cid !== "undefined" ? cid : "", logoImg: () => typeof logoImg !== "undefined" ? logoImg : null,
    api: () => typeof api !== "undefined" ? api : null, uid: () => typeof uid !== "undefined" ? uid : null, designSVG: () => typeof designSVG !== "undefined" ? designSVG : null,
    brand: () => typeof brand !== "undefined" ? brand : null, render: () => typeof render !== "undefined" ? render : null, paintBoxes: () => typeof paintBoxes !== "undefined" ? paintBoxes : null, paintProps: () => typeof paintProps !== "undefined" ? paintProps : null };
  const G = (n) => { try { return GV[n](); } catch (e) { return undefined; } };
  const setSel = (id) => { try { sel = id; } catch (e) {} };
  const ed = () => G("T"); const st = (m) => { const e = document.getElementById("st"); if (e) e.textContent = m; };
  const mark = () => { try { dirty = true; } catch (e) {} st("Unsaved changes"); };
  const call = (n, ...a) => { const f = G(n); if (typeof f === "function") return f(...a); };
  const r2 = (v) => Math.round(v * 100) / 100;
  let mode = "design";

  /* ---------- animation maths (used by the renderer) ---------- */
  const ease = (p) => 1 - Math.pow(1 - p, 3);
  const FX = [["none", "None"], ["fade", "Fade"], ["up", "Slide up"], ["down", "Slide down"], ["left", "Slide left"], ["right", "Slide right"], ["scale", "Scale"]];
  window.cbAnimAt = (b, t, W, Hh) => { const A = b.anim || {}; let a = 1, dx = 0, dy = 0, s = 1;
    const ap = (fx, p) => { const e = ease(Math.max(0, Math.min(1, p))), d = .12;
      a *= e; if (fx === "up") dy += (1 - e) * d * Hh; else if (fx === "down") dy -= (1 - e) * d * Hh; else if (fx === "left") dx += (1 - e) * d * W; else if (fx === "right") dx -= (1 - e) * d * W; else if (fx === "scale") s *= .6 + .4 * e; };
    const I = A.in, O = A.out;
    if (I && I.fx && I.fx !== "none") { const s0 = +I.start || 0, du = Math.max(.05, +I.dur || .6); if (t < s0) return { a: 0 }; ap(I.fx, (t - s0) / du); }
    if (O && O.fx && O.fx !== "none") { const s0 = +O.start || 0, du = Math.max(.05, +O.dur || .6); if (t >= s0 + du) return { a: 0 }; if (t > s0) ap(O.fx, 1 - (t - s0) / du); }
    return { a, dx, dy, s }; };

  /* ---------- media: videos are <video>, GIFs are decoded into a canvas we step through ---------- */
  const used = (T) => { const L = []; if (T && T.bgVideo) L.push([T.bgVideo, T.bgVkind || "video", null]); for (const b of (T && T.boxes) || []) if (b.video) L.push([b.video, b.vkind || "video", b]); return L; };
  const hasMotion = (T) => used(T).length > 0;
  function media(url, kind) { if (!url) return null; if (M[url]) return M[url];
    if (kind === "gif") { const cv = document.createElement("canvas"); cv.width = cv.height = 0; const P = cv._gif = { frames: [], dur: 0 }; M[url] = cv;
      (async () => { try { if (!window.ImageDecoder) throw 0; const r = await fetch(abs(url)), dec = new ImageDecoder({ data: r.body, type: "image/gif" }); await dec.tracks.ready;
          const n = dec.tracks.selectedTrack.frameCount; let at = 0; for (let i = 0; i < n; i++) { const { image } = await dec.decode({ frameIndex: i }), d = Math.max(.02, (image.duration || 100000) / 1e6); P.frames.push({ bm: await createImageBitmap(image), at, d }); at += d; image.close(); } P.dur = at; }
        catch (e) { const im = new Image(); im.crossOrigin = "anonymous"; im.src = abs(url); try { await im.decode(); } catch (x) { return; } P.frames = [{ bm: im, at: 0, d: 1 }]; P.dur = 0; }
        const f = P.frames[0].bm; cv.width = f.width || f.naturalWidth; cv.height = f.height || f.naturalHeight; P.cur = null; gifAt(cv, tNow); refresh(); })();
      return cv; }
    const v = document.createElement("video"); v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = abs(url);
    v.addEventListener("loadeddata", () => { try { v.currentTime = 0.001; } catch (e) {} }, { once: true }); v.addEventListener("seeked", () => { if (!playing) refresh(); }); v.addEventListener("loadedmetadata", () => paintDock());
    M[url] = v; return v; }
  const mdur = (el) => !el ? 0 : el._gif ? el._gif.dur : isFinite(el.duration) ? el.duration : 0;
  function gifAt(cv, t) { const P = cv._gif; if (!P || !P.frames.length) return; const tt = P.dur ? t % P.dur : 0; let f = P.frames[0]; for (const x of P.frames) if (x.at <= tt) f = x; if (P.cur === f) return; P.cur = f; const c = cv.getContext("2d"); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(f.bm, 0, 0); }
  const prep = () => { for (const [u, k] of used(ed())) media(u, k); };

  /* ---------- timeline length ---------- */
  function length(T) { T = T || ed(); if (!T) return 5; if (T.dur) return +T.dur; let L = 0;
    for (const [u, k, b] of used(T)) { const d = mdur(M[u]); if (d) L = Math.max(L, d); }
    for (const b of T.boxes || []) { const A = b.anim || {}; for (const k of ["in", "out"]) if (A[k] && A[k].fx && A[k].fx !== "none") L = Math.max(L, (+A[k].start || 0) + (+A[k].dur || .6)); }
    return Math.max(1, Math.round((L || 5) * 10) / 10); }

  /* ---------- play and scrub ---------- */
  let tNow = 0, playing = false, raf = 0, t0 = 0, w0 = 0, onFrame = null;
  function draw(cv) { const T = ed(); if (!T) return; cv = cv || document.getElementById("cv"); if (!cv) return; cbRenderCustom(cv, { ...T, preview: cv.id === "cv" ? 1 : 0 }, call("brand"), {}, {}, G("logoImg")); }
  function syncMedia(t, hard) { for (const [u] of used(ed())) { const el = M[u]; if (!el) continue; if (el._gif) { gifAt(el, t); continue; }
      const d = mdur(el); if (!d) continue; const want = t % d; if (hard || Math.abs(el.currentTime - want) > .3) { try { el.currentTime = want; } catch (e) {} } } }
  function refresh() { if (mode === "motion") window.cbMotionT = tNow; if (playing) return; if (mode === "motion") draw(); else call("render"); }
  function seek(t) { tNow = Math.max(0, Math.min(length(), t)); window.cbMotionT = mode === "motion" ? tNow : null; syncMedia(tNow, true); draw(); paintHead(); }
  function play(opts) { if (playing) return; const L = length(); if (tNow >= L - .02) tNow = 0; playing = true; t0 = tNow; w0 = performance.now(); window.cbMotionT = tNow; syncMedia(tNow, true);
    for (const [u] of used(ed())) { const el = M[u]; if (el && el.play) { el.loop = true; el.play().catch(() => {}); } }
    const tick = () => { if (!playing) return; tNow = t0 + (performance.now() - w0) / 1000;
      if (tNow >= L) { if (opts && opts.once) { tNow = L; stop(); if (opts.end) opts.end(); return; } t0 = 0; w0 = performance.now(); tNow = 0; syncMedia(0, true); }
      window.cbMotionT = tNow; syncMedia(tNow, false); draw(); if (onFrame) onFrame(tNow); paintHead(); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); paintHead(); }
  function stop() { playing = false; cancelAnimationFrame(raf); for (const el of Object.values(M)) if (el.pause) el.pause(); paintHead(); }

  /* ---------- styles ---------- */
  const css = document.createElement("style"); css.textContent = `
html.tws .wstop .cbm-sw{display:inline-flex;flex:none;background:#2b2523;border-radius:10px;padding:3px;gap:2px}
html.tws .wstop .cbm-sw button{all:unset;cursor:pointer;padding:6px 12px;border-radius:8px;font:600 13px Inter,sans-serif;color:#f4ece2}
html.tws .wstop .cbm-sw button[aria-pressed=true]{background:#ba132f;color:#fff}html.tws .wstop .cbm-sw button:focus-visible{outline:2px solid #f9c4d6}
html.tws .wstop .cbm-badge{flex:none;font:700 11px "Space Mono",monospace;text-transform:uppercase;letter-spacing:.04em;background:#f9c4d6;color:#14100f;padding:3px 8px;border-radius:6px}
.cbm-dock,.cbm-code{display:none}
html.tws.cbm-motion .cbm-dock{display:grid;position:fixed;z-index:255;left:64px;right:320px;bottom:0;max-height:44vh;overflow:auto;background:#14100f;color:#f4ece2;border-top:2px solid #ba132f;padding:10px 12px calc(10px + env(safe-area-inset-bottom));gap:8px;font:13px Inter,sans-serif}
html.tws.cbm-motion .stagewrap{padding-bottom:calc(44vh + 20px)}
.cbm-dock .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cbm-dock .sp{flex:1}
.cbm-dock button,.cbm-code button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border-radius:8px;font:600 12.5px Inter,sans-serif;color:#f4ece2;background:#2b2523}
.cbm-dock button:hover{background:#3a322f}.cbm-dock button.hot,.cbm-code button.hot{background:#ba132f;color:#fff}.cbm-dock button:focus-visible,.cbm-code button:focus-visible{outline:2px solid #f9c4d6}
.cbm-dock button[aria-pressed=true]{background:#f9c4d6;color:#14100f}
.cbm-dock svg,.cbm-code svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cbm-dock .tm{font:700 12px "Space Mono",monospace;min-width:104px}
.cbm-dock input[type=range]{flex:1;min-width:120px;accent-color:#ba132f}
.cbm-dock input[type=number],.cbm-dock select{width:auto;background:#2b2523;color:#f4ece2;border:1px solid #f4ece244;border-radius:6px;padding:4px 6px;font:12.5px Inter,sans-serif}.cbm-dock input[type=number]{width:62px}
.cbm-dock label{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#f4ece2cc}
.cbm-tl{display:grid;grid-template-columns:150px minmax(0,1fr);gap:3px 8px;align-items:center;position:relative}
.cbm-tl .nm{all:unset;cursor:pointer;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:3px 6px;border-radius:6px}.cbm-tl .nm[aria-current=true]{background:#ba132f;color:#fff}
.cbm-tl .tr{position:relative;height:20px;background:#2b2523;border-radius:5px;cursor:pointer}
.cbm-tl .bar{position:absolute;top:3px;bottom:3px;background:#f4ece255;border-radius:4px}.cbm-tl .bar.v{background:repeating-linear-gradient(90deg,#f9c4d6 0 8px,#f9c4d6aa 8px 10px)}
.cbm-tl .bar i{position:absolute;top:0;bottom:0;background:#ba132f;border-radius:4px}
.cbm-tl .ruler{grid-column:2;position:relative;height:14px;font:10px "Space Mono",monospace;color:#f4ece288}.cbm-tl .ruler span{position:absolute;transform:translateX(-50%)}
.cbm-tl .head{position:absolute;top:0;bottom:0;width:2px;background:#ba132f;pointer-events:none}
.cbm-an{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;border-top:1px solid #f4ece233;padding-top:8px}.cbm-an b{font-size:12px}
html.tws.cbm-code .cbm-code{display:grid;grid-template-rows:auto auto minmax(0,1fr);position:fixed;z-index:256;right:0;top:56px;bottom:0;width:min(480px,calc(100vw - 64px));background:#fff;border-left:3px solid var(--ink,#14100f);box-shadow:-12px 0 40px rgba(0,0,0,.35);padding:14px;gap:10px}
.cbm-code h2{font-size:22px}.cbm-code .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.cbm-code .sp{flex:1}
.cbm-code .seg{display:inline-flex;border:2px solid var(--ink,#14100f);box-shadow:2px 2px 0 var(--ink,#14100f)}.cbm-code .seg button{all:unset;cursor:pointer;padding:5px 10px;font:700 11px "Space Mono",monospace;text-transform:uppercase;color:#14100f;background:#fff}.cbm-code .seg button[aria-pressed=true]{background:#14100f;color:#fff}
.cbm-code pre{margin:0;overflow:auto;background:#14100f;color:#f4ece2;padding:12px;font:12px/1.55 "Space Mono",ui-monospace,monospace;white-space:pre;tab-size:2}
.cbm-prog{position:fixed;inset:0;z-index:400;background:#14100fcc;display:grid;place-items:center}.cbm-prog>div{background:#fff;border:3px solid #14100f;box-shadow:6px 6px 0 #14100f;padding:18px;width:min(460px,92vw);display:grid;gap:10px}
.cbm-prog .b{height:10px;border:2px solid #14100f}.cbm-prog .b i{display:block;height:100%;width:0;background:#ba132f}`;
  document.head.append(css);
  const ICO = { play: '<svg viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z"/></svg>', pause: '<svg viewBox="0 0 20 20"><path d="M6 4v12M14 4v12"/></svg>', add: '<svg viewBox="0 0 20 20"><rect x="2.5" y="5" width="11" height="10" rx="1.5"/><path d="M13.5 9l4-2.5v7l-4-2.5"/></svg>', bg: '<svg viewBox="0 0 20 20"><rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M8 7.5l4.5 2.5L8 12.5z"/></svg>', exp: '<svg viewBox="0 0 20 20"><path d="M10 3v10M6 9l4 4 4-4M4 16h12"/></svg>', copy: '<svg viewBox="0 0 20 20"><rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M13 4H4.5A1.5 1.5 0 0 0 3 5.5V13"/></svg>' };

  /* ---------- the mode switch on the top bar ---------- */
  function setMode(m) { if (m === mode) return; if (playing) stop(); mode = m; H.classList.toggle("cbm-motion", m === "motion"); H.classList.toggle("cbm-code", m === "code");
    document.querySelectorAll(".cbm-sw button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
    if (m === "motion") { prep(); window.cbMotionT = tNow; paintDock(); seek(tNow); } else { window.cbMotionT = null; call("render"); }
    if (m === "code") paintCode(); }
  function inject() { const top = document.querySelector(".wstop"); if (!top || top.querySelector(".cbm-sw")) return;
    const sw = document.createElement("div"); sw.className = "cbm-sw"; sw.setAttribute("role", "group"); sw.setAttribute("aria-label", "Mode");
    sw.innerHTML = [["design", "Design", "Draw, type and lay out"], ["motion", "Motion", "Video, GIFs and animation"], ["code", "Code", "See the design as HTML, CSS or SVG"]].map(([k, n, t]) => `<button type="button" data-m="${k}" title="${t}" aria-pressed="${k === mode}">${n}</button>`).join("");
    sw.onclick = (e) => { const b = e.target.closest("button"); if (b) setMode(b.dataset.m); };
    const nm = top.querySelector(".nm"); (nm || top.firstChild).after(sw); badge(); prep(); }
  function badge() { const top = document.querySelector(".wstop"), T = ed(); if (!top) return; let b = top.querySelector(".cbm-badge"); const on = T && hasMotion(T);
    if (T) T.motion = on || undefined; if (!on) { if (b) b.remove(); return; } if (!b) { b = document.createElement("span"); b.className = "cbm-badge"; top.querySelector(".cbm-sw").after(b); } b.textContent = "Video · " + length().toFixed(1) + "s"; b.title = "This design has moving media, so it exports as a video"; }
  let qT = 0; new MutationObserver(() => { clearTimeout(qT); qT = setTimeout(() => { inject(); if (mode === "code") paintCode(); }, 60); }).observe(document.body, { childList: true, subtree: true });
  addEventListener("keydown", (e) => { if (mode !== "motion" || e.key !== " " || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "") || (e.target || {}).isContentEditable) return; e.preventDefault(); playing ? stop() : play(); });

  /* ---------- Motion dock ---------- */
  const dock = document.createElement("div"); dock.className = "cbm-dock"; dock.setAttribute("aria-label", "Motion timeline"); document.body.append(dock);
  const fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "video/mp4,video/webm,video/quicktime,video/*,image/gif"; fileIn.hidden = true; document.body.append(fileIn);
  let addAs = "layer";
  const lbl = (b) => b.label || (b.type === "text" ? (b.sample || b.ph || "Text").slice(0, 24) : b.video ? (b.vkind === "gif" ? "GIF" : "Video") : b.type[0].toUpperCase() + b.type.slice(1));
  function paintHead() { if (mode !== "motion") return; const L = length(), tm = dock.querySelector(".tm"), rg = dock.querySelector("[data-scrub]"), hd = dock.querySelector(".head"), pb = dock.querySelector("[data-play]");
    if (tm) tm.textContent = tNow.toFixed(1) + "s / " + L.toFixed(1) + "s"; if (rg && document.activeElement !== rg) { rg.max = L; rg.value = tNow; }
    if (hd) { const tr = dock.querySelector(".cbm-tl .tr"); if (tr) { hd.style.left = (tr.offsetLeft + tNow / L * tr.offsetWidth) + "px"; } }
    if (pb) { pb.innerHTML = (playing ? ICO.pause : ICO.play) + (playing ? "Pause" : "Play"); pb.setAttribute("aria-label", playing ? "Pause" : "Play"); } }
  function paintDock() { if (mode !== "motion") return; const T = ed(); if (!T) { dock.innerHTML = ""; return; } const L = length(), sel = G("sel"), b = (T.boxes || []).find((q) => q.id === sel);
    const pct = (v) => Math.max(0, Math.min(100, v / L * 100)) + "%";
    const bar = (q) => { const A = q.anim || {}, I = A.in && A.in.fx !== "none" ? A.in : null, O = A.out && A.out.fx !== "none" ? A.out : null, s0 = I ? +I.start || 0 : 0, e0 = O ? (+O.start || 0) + (+O.dur || .6) : L, el = q.video && M[q.video], vd = mdur(el);
      return `<div class="bar${q.video ? " v" : ""}" style="left:${pct(s0)};width:calc(${pct(Math.max(0, e0 - s0))})" title="${q.video && vd ? "Clip " + vd.toFixed(1) + "s" : ""}">${I ? `<i style="left:0;width:${(+I.dur || .6) / Math.max(.01, e0 - s0) * 100}%"></i>` : ""}${O ? `<i style="right:0;width:${(+O.dur || .6) / Math.max(.01, e0 - s0) * 100}%"></i>` : ""}</div>`; };
    const rows = [...(T.boxes || [])].reverse(), step = L > 20 ? 5 : L > 8 ? 2 : 1, ticks = []; for (let s = 0; s <= L + 1e-6; s += step) ticks.push(`<span style="left:${pct(s)}">${s}s</span>`);
    const anRow = (k, n) => { const A = (b.anim || {})[k] || {}; return `<b>${n}</b><div class="row"><select data-a="${k}.fx" aria-label="${n} animation">${FX.map(([v, t]) => `<option value="${v}"${(A.fx || "none") === v ? " selected" : ""}>${t}</option>`).join("")}</select><label>Starts at <input type="number" step="0.1" min="0" data-a="${k}.start" value="${A.start != null ? A.start : k === "in" ? 0 : r2(Math.max(0, L - .6))}">s</label><label>Lasts <input type="number" step="0.1" min="0.1" data-a="${k}.dur" value="${A.dur != null ? A.dur : .6}">s</label></div>`; };
    dock.innerHTML = `<div class="row"><button type="button" data-play>${ICO.play}Play</button><span class="tm"></span><input type="range" data-scrub min="0" step="0.01" aria-label="Scrub through the video">
      <label title="How long the video runs. Empty: as long as the longest clip or animation">Length <input type="number" data-len step="0.5" min="1" max="180" placeholder="${L}" value="${T.dur || ""}">s</label></div>
      <div class="row"><button type="button" data-addv title="Add a video or GIF as a layer you can move and size">${ICO.add}Add video or GIF</button><button type="button" data-addbg title="Use a video or GIF as the background, under every layer">${ICO.bg}${T.bgVideo ? "Change video background" : "Video background"}</button>${T.bgVideo ? `<button type="button" data-rmbg>Remove video background</button>` : ""}<span class="sp"></span><button type="button" class="hot" data-exp title="Record the design as a video file">${ICO.exp}Export video</button></div>
      <div class="cbm-tl"><span></span><div class="ruler">${ticks.join("")}</div>${T.bgVideo ? `<span class="nm" style="cursor:default">Background ${T.bgVkind === "gif" ? "GIF" : "video"}</span><div class="tr"><div class="bar v" style="left:0;width:100%"></div></div>` : ""}${rows.map((q) => `<button type="button" class="nm" data-sel="${esc(q.id)}" aria-current="${q.id === sel}">${esc(lbl(q))}</button><div class="tr" data-trk="${esc(q.id)}">${bar(q)}</div>`).join("")}<div class="head"></div></div>
      ${b ? `<div class="cbm-an"><b style="grid-column:1/-1">${esc(lbl(b))}: animation</b>${anRow("in", "In")}${anRow("out", "Out")}${b.video ? `<b>Clip</b><div class="row"><label><input type="checkbox" data-vk="loop"${b.loop ? " checked" : ""}> Loop it for the whole video</label><label><input type="checkbox" data-vk="sound"${b.sound ? " checked" : ""}> Keep its sound in the export</label></div>` : ""}</div>` : `<p style="font-size:12px;color:#f4ece2aa">Select a layer (on the canvas or in the list) to animate it. Space plays and pauses.</p>`}`;
    dock.querySelector("[data-play]").onclick = () => playing ? stop() : play();
    const rg = dock.querySelector("[data-scrub]"); rg.oninput = () => { if (playing) stop(); seek(+rg.value); };
    dock.querySelector("[data-len]").onchange = (e) => { const v = +e.target.value; T.dur = v > 0 ? v : undefined; mark(); badge(); paintDock(); seek(Math.min(tNow, length())); };
    dock.querySelector("[data-addv]").onclick = () => { addAs = "layer"; fileIn.click(); }; dock.querySelector("[data-addbg]").onclick = () => { addAs = "bg"; fileIn.click(); };
    const rm = dock.querySelector("[data-rmbg]"); if (rm) rm.onclick = () => { delete T.bgVideo; delete T.bgVkind; mark(); badge(); paintDock(); seek(tNow); };
    dock.querySelector("[data-exp]").onclick = exportVideo;
    dock.querySelectorAll("[data-sel]").forEach((x) => x.onclick = () => pick(x.dataset.sel));
    dock.querySelectorAll("[data-trk]").forEach((x) => x.onpointerdown = (e) => { const r = x.getBoundingClientRect(); pick(x.dataset.trk); if (playing) stop(); seek((e.clientX - r.left) / r.width * length()); });
    dock.querySelectorAll("[data-a]").forEach((x) => x.onchange = () => { const [k, f] = x.dataset.a.split("."), A = b.anim = b.anim || {}, o = A[k] = A[k] || { fx: "none", start: k === "in" ? 0 : r2(Math.max(0, L - .6)), dur: .6 };
      o[f] = f === "fx" ? x.value : Math.max(0, +x.value || 0); if (f === "fx" && x.value !== "none") { if (o.start == null) o.start = k === "in" ? 0 : r2(Math.max(0, L - (o.dur || .6))); if (!o.dur) o.dur = .6; }
      if (!A.in || A.in.fx === "none") delete A.in; if (!A.out || A.out.fx === "none") delete A.out; if (!A.in && !A.out) delete b.anim;
      mark(); badge(); paintDock(); seek(f === "start" ? o.start : tNow); });
    dock.querySelectorAll("[data-vk]").forEach((x) => x.onchange = () => { if (x.checked) b[x.dataset.vk] = true; else delete b[x.dataset.vk]; mark(); badge(); paintDock(); });
    paintHead(); }
  function pick(id) { setSel(id); call("paintBoxes"); call("paintProps"); paintDock(); }
  // keep the dock in step with selection and edits made on the canvas or in the properties
  let qD = 0; const later = () => { clearTimeout(qD); qD = setTimeout(() => { if (mode === "motion" && !playing && !dock.contains(document.activeElement)) { paintDock(); draw(); } if (mode === "code") paintCode(); badge(); }, 150); };
  addEventListener("pointerup", (e) => { if (!dock.contains(e.target) && !code.contains(e.target)) later(); }, true); addEventListener("keyup", (e) => { if (!dock.contains(e.target) && !code.contains(e.target)) later(); }, true);

  fileIn.onchange = async () => { const f = fileIn.files[0]; fileIn.value = ""; const T = ed(); if (!f || !T) return; const kind = /gif$/i.test(f.type) || /\.gif$/i.test(f.name) ? "gif" : "video";
    if (kind === "video" && !/^video\//.test(f.type) && !/\.(mp4|mov|m4v|webm)$/i.test(f.name)) { st("Pick a video (MP4, MOV, WebM) or a GIF."); return; }
    st("Uploading " + f.name + "…"); let url;
    try { const cid = G("cid") || ""; url = (await G("api")("upload?client=" + encodeURIComponent(cid) + "&nodrive=1&name=" + encodeURIComponent(f.name), { method: "POST", headers: { "content-type": f.type || (kind === "gif" ? "image/gif" : "video/mp4") }, body: f })).url; }
    catch (x) { st("Couldn’t upload: " + x.message); return; }
    const el = media(url, kind); await new Promise((r) => { if (el._gif) { const w = () => el.width ? r() : setTimeout(w, 80); w(); setTimeout(r, 8000); } else { if (el.readyState >= 1) r(); else { el.addEventListener("loadedmetadata", r, { once: true }); el.addEventListener("error", r, { once: true }); setTimeout(r, 8000); } } });
    const vw = el.videoWidth || el.width || 16, vh = el.videoHeight || el.height || 9, W = T.w || 1080, Hh = T.h || 1350;
    if (addAs === "bg") { T.bgVideo = url; T.bgVkind = kind; st("Video background added. Save to keep it."); }
    else { let bw = .7, bh = bw * W / vw * vh / Hh; if (bh > .7) { bh = .7; bw = bh * Hh / vh * vw / W; }
      const uid = G("uid"), box = { id: typeof uid === "function" ? uid() : "b" + Date.now().toString(36), type: "image", label: f.name.replace(/\.[^.]+$/, "").slice(0, 30) || (kind === "gif" ? "GIF" : "Video"), video: url, vkind: kind, fit: "cover", x: r2((1 - bw) / 2), y: r2((1 - bh) / 2), w: bw, h: bh, loop: true };
      T.boxes.push(box); setSel(box.id); st((kind === "gif" ? "GIF" : "Video") + " added. Save to keep it."); }
    mark(); badge(); call("render"); call("paintProps"); paintDock(); seek(tNow); };

  /* ---------- export: the design plays through once while it records ---------- */
  const loadJs = (src) => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
  async function exportVideo() { const T = ed(); if (!T) return;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { st("This browser can’t export video. Try Safari or Chrome."); return; }
    try { await loadJs("/js/mp4-muxer.js"); await loadJs("/js/cb-mp4rec.js"); } catch (e) {}
    const nativeMp4 = ["video/mp4;codecs=avc1,mp4a", "video/mp4"].find((x) => MediaRecorder.isTypeSupported(x)), canConvert = !nativeMp4 && window.VideoEncoder && window.MediaStreamTrackProcessor && window.Mp4Muxer && window.cbMp4Rec;
    const type = nativeMp4 || (canConvert ? "video/mp4" : ["video/webm;codecs=vp9,opus", "video/webm"].find((x) => MediaRecorder.isTypeSupported(x))); if (!type) { st("This browser can’t export video."); return; }
    stop(); prep(); const cv = document.createElement("canvas"); cv.width = (T.w || 1080) & ~1; cv.height = (T.h || 1350) & ~1; const L = length(); tNow = 0; window.cbMotionT = 0; syncMedia(0, true);
    await new Promise((r) => setTimeout(r, 500)); draw(cv); const stream = cv.captureStream(30);
    let ac; const loud = used(T).filter(([u, k, b]) => k === "video" && b && b.sound).map(([u]) => M[u]).filter(Boolean);
    if (loud.length) try { ac = new (window.AudioContext || window.webkitAudioContext)(); const dest = ac.createMediaStreamDestination(); for (const el of loud) { if (!el._src) el._src = ac.createMediaElementSource(el); el._src.connect(dest); el.muted = false; } dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr)); } catch (e) {}
    const parts = [], rec = canConvert ? window.cbMp4Rec(stream, cv.width, cv.height, parts) : new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10e6 }); if (!canConvert) rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const ov = document.createElement("div"); ov.className = "cbm-prog"; ov.innerHTML = `<div><h2 style="font-size:22px">Exporting</h2><p class="note">The design plays through once while it records (${L.toFixed(1)}s). Keep this tab open.</p><div class="b"><i></i></div><div><button class="btn" data-x>Cancel</button></div></div>`; document.body.append(ov);
    let cancelled = false; const bar = ov.querySelector(".b i"); ov.querySelector("[data-x]").onclick = () => { cancelled = true; stop(); rec.stop(); };
    const done = new Promise((r) => rec.onstop = r); rec.start(250);
    onFrame = (t) => { draw(cv); bar.style.width = Math.min(100, t / L * 100) + "%"; };
    play({ once: true, end: () => setTimeout(() => rec.state !== "inactive" && rec.stop(), 250) });
    await done; onFrame = null; for (const el of loud) { el.muted = true; try { el._src.disconnect(); el._src.connect(ac.destination); } catch (e) {} } seek(0);
    if (cancelled) { ov.remove(); return; }
    const blob = new Blob(parts, { type: type.split(";")[0] }), ext = /mp4/.test(type) ? "mp4" : "webm", name = (T.name || "video").replace(/[^\w -]+/g, "").trim() || "video", url = URL.createObjectURL(blob);
    ov.firstElementChild.innerHTML = `<h2 style="font-size:22px">Your video is ready</h2><p class="note">${L.toFixed(1)}s · ${(blob.size / 1e6).toFixed(1)} MB · ${ext.toUpperCase()}${ext === "webm" ? " (this browser can’t make MP4; Safari can)" : ""}</p><video src="${url}" controls playsinline style="width:100%;max-height:50vh;background:#000"></video>
      <div class="row" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn hot" href="${url}" download="${esc(name)}.${ext}">Download</a><button class="btn" data-up>Save to the client’s media</button><button class="btn" data-x>Close</button></div><p class="note" data-m></p>`;
    ov.querySelector("[data-x]").onclick = () => { ov.remove(); URL.revokeObjectURL(url); };
    ov.querySelector("[data-up]").onclick = async (e) => { e.target.disabled = true; const m = ov.querySelector("[data-m]"); m.textContent = "Uploading…";
      try { const cid = G("cid") || "", up = await G("api")("upload?client=" + encodeURIComponent(cid) + "&kind=posts&name=" + encodeURIComponent(name + "." + ext), { method: "POST", headers: { "content-type": blob.type }, body: blob }); T.exports = (T.exports || []).concat({ url: up.url, at: new Date().toISOString() }); mark(); m.innerHTML = `Saved to their media. <a href="${esc(up.url)}" target="_blank" rel="noopener">Open it</a>. Save the template to keep the link.`; } catch (x) { m.textContent = "Couldn’t upload: " + x.message; e.target.disabled = false; } }; }

  /* ---------- Code view ---------- */
  const code = document.createElement("div"); code.className = "cbm-code"; code.setAttribute("aria-label", "Code"); document.body.append(code);
  let cScope = "sel", cFmt = "html";
  const fam = (f) => { const fs = ((call("brand") || {}).fonts || []).filter((x) => x && x.name); return f === "head" ? ((fs.find((x) => /head|title|display/i.test(x.use || "")) || fs[0] || {}).name || "Georgia") : f === "body" ? ((fs.find((x) => /body|text|copy/i.test(x.use || "")) || fs[1] || fs[0] || {}).name || "Helvetica") : f || "Helvetica"; };
  const plain = (s) => String(s || "").replace(/\{s\d+\|([^}]*)\}/g, "$1").replace(/\*/g, "");
  const slug = (b, i) => ((b.label || b.type) + "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "layer-" + i;
  const KF = { fade: "from{opacity:0}to{opacity:1}", up: "from{opacity:0;transform:translateY(12%)}to{opacity:1;transform:none}", down: "from{opacity:0;transform:translateY(-12%)}to{opacity:1;transform:none}", left: "from{opacity:0;transform:translateX(12%)}to{opacity:1;transform:none}", right: "from{opacity:0;transform:translateX(-12%)}to{opacity:1;transform:none}", scale: "from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}" };
  function layerCode(T, b, i, kfs) { const W = T.w || 1080, Hh = T.h || 1350, x = r2(b.x * W), y = r2(b.y * Hh), w = r2(b.w * W), h = r2(b.h * Hh), cls = "l" + i + "-" + slug(b, i), P = [`position: absolute;`, `left: ${x}px;`, `top: ${y}px;`, `width: ${w}px;`, `height: ${h}px;`];
    const tf = [b.rot ? `rotate(${b.rot}deg)` : "", b.flipX ? "scaleX(-1)" : "", b.flipY ? "scaleY(-1)" : ""].filter(Boolean).join(" "); if (tf) P.push(`transform: ${tf};`);
    if (b.opacity != null && b.opacity < 1) P.push(`opacity: ${b.opacity};`); if (b.blend && b.blend !== "source-over") P.push(`mix-blend-mode: ${b.blend};`);
    const fx = b.fx || {}, flt = [fx.shadow ? `drop-shadow(${fx.shadow.x || 0}px ${fx.shadow.y || 0}px ${fx.shadow.blur || 0}px ${fx.shadow.color || "rgba(0,0,0,.35)"})` : "", fx.blur ? `blur(${fx.blur}px)` : ""].filter(Boolean).join(" "); if (flt) P.push(`filter: ${flt};`);
    const A = b.anim || {}, an = []; for (const k of ["in", "out"]) { const o = A[k]; if (!o || !o.fx || o.fx === "none") continue; const nm = "cb-" + o.fx + "-" + k; kfs.add(nm); an.push(`${nm} ${o.dur || .6}s ${k === "in" ? "ease-out" : "ease-in"} ${o.start || 0}s ${k === "in" ? "both" : "forwards"}`); } if (an.length) P.push(`animation: ${an.join(", ")};`);
    let html = "";
    if (b.type === "text") { const sz = b.size || 48; P.push(`margin: 0;`, `font-family: "${fam(b.font)}", sans-serif;`, `font-size: ${sz}px;`, `font-weight: ${b.weight || (b.font === "head" ? 700 : 400)};`, `line-height: ${b.lh || 1.15};`, `color: ${b.color || "#000"};`, `text-align: ${b.align || "left"};`);
      if (b.italic) P.push(`font-style: italic;`); if (b.ls) P.push(`letter-spacing: ${r2(b.ls / 100)}em;`); if (b.upper || b.case === "upper") P.push(`text-transform: uppercase;`);
      const txt = b.fixed ? b.ph : (b.sample || b.ph || b.label || ""); html = `<p class="${cls}">${esc(plain(txt)).replace(/\n/g, "<br>")}</p>`; }
    else if (b.type === "image" && b.video) { P.push(`object-fit: ${b.fit === "cover" ? "cover" : "contain"};`); html = b.vkind === "gif" ? `<img class="${cls}" src="${esc(b.video)}" alt="${esc(b.label || "")}">` : `<video class="${cls}" src="${esc(b.video)}" autoplay muted${b.loop ? " loop" : ""} playsinline></video>`; }
    else if (b.type === "image") { P.push(`object-fit: ${b.fit === "cover" ? "cover" : "contain"};`); html = `<img class="${cls}" src="${esc(b.url || "")}" alt="${esc(b.label || "")}">`; }
    else if (b.type === "logo") { P.push(`object-fit: contain;`, `object-position: ${b.align || "center"};`); html = `<img class="${cls}" src="logo.svg" alt="Logo">`; }
    else if (b.type === "photo") { P.push(`object-fit: ${b.fit === "contain" ? "contain" : "cover"};`); html = `<img class="${cls}" src="${esc(b.samplePhoto || "photo.jpg")}" alt="${esc(b.label || "Photo")}">`; }
    else if (b.type === "shape" && (b.shape || "rect") === "rect") { const rr = Math.min(w, h) / 2 * Math.min(1, Math.max(0, b.r || 0)); if (b.fill && b.fill !== "none") P.push(`background: ${b.fill};`); if (rr) P.push(`border-radius: ${r2(rr)}px;`); if (b.stroke && b.stroke !== "none" && b.sw > 0) P.push(`border: ${b.sw}px solid ${b.stroke};`, `box-sizing: border-box;`); html = `<div class="${cls}"></div>`; }
    else if (b.type === "shape" && b.shape === "ellipse") { if (b.fill && b.fill !== "none") P.push(`background: ${b.fill};`); P.push(`border-radius: 50%;`); if (b.stroke && b.stroke !== "none" && b.sw > 0) P.push(`border: ${b.sw}px solid ${b.stroke};`, `box-sizing: border-box;`); html = `<div class="${cls}"></div>`; }
    else if (b.type === "shape" && typeof designSVG === "function") { html = svgOf(T, b).replace(/^<svg /, `<svg class="${cls}" `); }
    else html = `<div class="${cls}"><!-- ${esc(b.type)} layer --></div>`;
    return { html, css: `.${cls} {\n${P.map((p) => "  " + p).join("\n")}\n}` }; }
  function svgOf(T, b) { const W = T.w || 1080, Hh = T.h || 1350, x = r2(b.x * W), y = r2(b.y * Hh), w = r2(b.w * W), h = r2(b.h * Hh);
    let s = G("designSVG")({ ...T, fill: "none", boxes: [b] }); const pad = b.sw ? b.sw : 0; return s.replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="${r2(x - pad)} ${r2(y - pad)} ${r2(w + pad * 2)} ${r2(h + pad * 2)}" width="${r2(w + pad * 2)}" height="${r2(h + pad * 2)}"`); }
  function genCode(T, b) {
    if (cFmt === "svg" && !G("designSVG")) return "<!-- SVG isn\u2019t available here. Switch to HTML/CSS. -->";
    if (cFmt === "svg") { if (b) return b.type === "text" || b.type === "shape" || (b.type === "image" && b.url) ? svgOf(T, b).replace(/></g, ">\n<") : "<!-- This layer has no SVG form. Switch to HTML/CSS. -->"; return G("designSVG")(T).replace(/></g, ">\n<"); }
    const kfs = new Set(); const W = T.w || 1080, Hh = T.h || 1350;
    const kfOut = () => [...kfs].map((k) => { let body = KF[k.split("-")[1]]; if (k.endsWith("-out")) body = body.replace(/^from\{([^}]*)\}to\{([^}]*)\}$/, "from{$2}to{$1}"); return `@keyframes ${k} {${body}}`; });
    if (b) { const L = layerCode(T, b, (T.boxes || []).indexOf(b), kfs), kf = kfOut(); return `<!-- HTML -->\n${L.html}\n\n/* CSS (px at ${W} × ${Hh}) */\n${L.css}${kf.length ? "\n" + kf.join("\n") : ""}\n`; }
    const Ls = (T.boxes || []).filter((q) => !q.hidden && !(q.type === "igsticker")).map((q) => layerCode(T, q, T.boxes.indexOf(q), kfs)), bg = T.fillGrad ? "" : T.fill || "#ffffff";
    const root = [`position: relative;`, `width: ${W}px;`, `height: ${Hh}px;`, `overflow: hidden;`]; if (bg) root.push(`background: ${bg};`);
    const kf = kfOut();
    const bgv = T.bgVideo ? `  ${T.bgVkind === "gif" ? `<img class="bg" src="${esc(T.bgVideo)}" alt="">` : `<video class="bg" src="${esc(T.bgVideo)}" autoplay muted loop playsinline></video>`}\n` : T.bg ? `  <img class="bg" src="${esc(T.bg)}" alt="">\n` : "";
    return `<!-- HTML -->\n<div class="design">\n${bgv}${Ls.map((l) => "  " + l.html).join("\n")}\n</div>\n\n/* CSS (px at ${W} × ${Hh}) */\n.design {\n${root.map((p) => "  " + p).join("\n")}\n}\n${bgv ? `.design .bg {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n}\n` : ""}${Ls.map((l) => l.css).join("\n")}${kf.length ? "\n" + kf.join("\n") : ""}\n`; }
  function paintCode() { if (mode !== "code") return; const T = ed(); if (!T) { code.innerHTML = ""; return; } const b = cScope === "sel" ? (T.boxes || []).find((q) => q.id === G("sel")) : null, txt = genCode(T, b);
    const pre = code.querySelector("pre code"); if (pre && code.dataset.k === cScope + cFmt) { if (pre.textContent !== txt) pre.textContent = txt; const h = code.querySelector("[data-what]"); if (h) h.textContent = cScope === "sel" ? (b ? lbl(b) : "No layer selected: showing the whole design") : "Whole design"; return; }
    code.dataset.k = cScope + cFmt;
    code.innerHTML = `<div class="row"><h2>Code</h2><span class="note">Read only</span><span class="sp"></span><button type="button" class="hot" data-copy>${ICO.copy}Copy</button><button type="button" data-cx title="Back to Design">Close</button></div>
      <div class="row"><div class="seg" role="group" aria-label="What to show"><button type="button" data-sc="sel" aria-pressed="${cScope === "sel"}">Selected layer</button><button type="button" data-sc="all" aria-pressed="${cScope === "all"}">Whole design</button></div><div class="seg" role="group" aria-label="Format"><button type="button" data-fm="html" aria-pressed="${cFmt === "html"}">HTML/CSS</button><button type="button" data-fm="svg" aria-pressed="${cFmt === "svg"}">SVG</button></div><span class="note" data-what>${esc(cScope === "sel" ? (b ? lbl(b) : "No layer selected: showing the whole design") : "Whole design")}</span></div>
      <pre><code></code></pre>`;
    code.querySelector("pre code").textContent = txt;
    code.querySelectorAll("[data-sc]").forEach((x) => x.onclick = () => { cScope = x.dataset.sc; paintCode(); }); code.querySelectorAll("[data-fm]").forEach((x) => x.onclick = () => { cFmt = x.dataset.fm; paintCode(); });
    code.querySelector("[data-cx]").onclick = () => setMode("design");
    code.querySelector("[data-copy]").onclick = async (e) => { const bt = e.currentTarget; try { await navigator.clipboard.writeText(code.querySelector("pre code").textContent); bt.lastChild.textContent = "Copied"; } catch (x) { bt.lastChild.textContent = "Couldn’t copy"; } setTimeout(() => bt.lastChild.textContent = "Copy", 1400); }; }

  window.cbEditorModes = { setMode, get mode() { return mode; }, length, play, stop, seek, exportVideo, genCode: (b) => genCode(ed(), b) };
})();
