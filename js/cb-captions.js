/* Video builder: captions, like Premiere's Captions panel + CapCut's styles.
   P.captions = [{ s, e, text, words: [{ w, s, e }] }]   times in seconds on the timeline
   P.capStyle = { preset, y, size, font, upper, color, hi, bg, bgColor, stroke, anim, maxWords }
   Generate: the clips' sound is mixed in the browser to 16 kHz mono, sent to /api/captions (Workers AI Whisper), and split into short lines. */
(() => {
  const PRESETS = {
    clean: { name: "Clean", color: "#ffffff", hi: "#ffffff", bg: "none", stroke: 0, shadow: 1, size: 54, font: "body", upper: false, anim: "none", maxWords: 6 },
    bold: { name: "Bold pop", color: "#ffffff", hi: "#ffd93b", bg: "none", stroke: 8, shadow: 0, size: 72, font: "head", upper: true, anim: "pop", maxWords: 3 },
    karaoke: { name: "Karaoke", color: "#ffffffaa", hi: "#ffffff", bg: "none", stroke: 6, shadow: 0, size: 64, font: "head", upper: false, anim: "none", maxWords: 4 },
    boxed: { name: "Boxed", color: "#ffffff", hi: "#ffffff", bg: "box", bgColor: "#14100fd9", stroke: 0, shadow: 0, size: 52, font: "body", upper: false, anim: "none", maxWords: 6 },
    brand: { name: "Brand pill", color: "#ffffff", hi: "#ffffff", bg: "pill", bgColor: "brand", stroke: 0, shadow: 0, size: 56, font: "head", upper: false, anim: "fade", maxWords: 5 },
    minimal: { name: "Minimal", color: "#ffffff", hi: "#ffffff", bg: "none", stroke: 0, shadow: 1, size: 42, font: "body", upper: false, anim: "none", maxWords: 8 } };
  const st = () => ({ ...PRESETS.bold, y: .72, ...(P.capStyle || {}) });
  const fmt = (x) => { const m = Math.floor(x / 60), s = (x % 60).toFixed(1); return m + ":" + (s < 10 ? "0" : "") + s; };
  const srtT = (x) => { const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s = Math.floor(x) % 60, ms = Math.round((x % 1) * 1000); return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":") + "," + String(ms).padStart(3, "0"); };
  let tab = "lines", busy = "";

  /* ---------- drawing ---------- */
  function capDraw() { if (!P || !P.captions || !P.captions.length || P.capOff) return; const c = P.captions.find((x) => t >= x.s && t < x.e); if (!c) return;
    const cv = $("#cv"), g = cv.getContext("2d"), W = cv.width, H = cv.height, S = st(), fs = S.size * W / 1080, brand = (typeof cols === "function" && cols()[0]) || "#ba132f";
    const fam = S.font === "head" ? (fonts().head || "Archivo Black") : (fonts().body || "Inter");
    g.save(); g.font = `${S.font === "head" ? 800 : 700} ${fs}px "${fam}", Inter, sans-serif`; g.textBaseline = "middle"; if ("letterSpacing" in g) g.letterSpacing = "0px";
    // words with times (spread evenly when the line was typed by hand)
    const raw = c.words && c.words.length ? c.words : c.text.split(/\s+/).filter(Boolean).map((w, i, a) => ({ w, s: c.s + (c.e - c.s) * i / a.length, e: c.s + (c.e - c.s) * (i + 1) / a.length }));
    const ws = raw.map((x) => ({ ...x, w: S.upper ? x.w.toUpperCase() : x.w })), sp = g.measureText(" ").width, maxW = W * .86, lines = [[]]; let lw = 0;
    for (const x of ws) { x.mw = g.measureText(x.w).width; if (lw && lw + sp + x.mw > maxW) { lines.push([]); lw = 0; } lines[lines.length - 1].push(x); lw += (lw ? sp : 0) + x.mw; }
    const lh = fs * 1.18, y0 = S.y * H - (lines.length - 1) * lh / 2, inA = S.anim === "fade" ? Math.min(1, (t - c.s) / .2) : 1; g.globalAlpha = inA;
    lines.forEach((ln, li) => { const tw = ln.reduce((a, x, i) => a + x.mw + (i ? sp : 0), 0), y = y0 + li * lh; let x = W / 2 - tw / 2;
      if (S.bg !== "none") { const p = fs * .32, bc = S.bgColor === "brand" ? brand : S.bgColor || "#14100fd9"; g.fillStyle = bc; g.beginPath(); g.roundRect(x - p, y - lh / 2 - p * .15, tw + p * 2, lh + p * .3, S.bg === "pill" ? lh : fs * .18); g.fill(); }
      for (const w of ln) { const on = t >= w.s && t < w.e, past = t >= w.e; g.save(); const cx = x + w.mw / 2; g.translate(cx, y);
        if (S.anim === "pop" && on) { const q = Math.min(1, (t - w.s) / .12); g.scale(1 + .14 * (1 - Math.abs(1 - q * 2) * .0) * (1 - q * .4), 1 + .14 * (1 - q * .4)); }
        if (S.stroke) { g.lineJoin = "round"; g.lineWidth = S.stroke * W / 1080; g.strokeStyle = "#000"; g.strokeText(w.w, -w.mw / 2, 0); }
        if (S.shadow) { g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = fs * .25; g.shadowOffsetY = fs * .05; }
        g.fillStyle = on || (S.preset === "karaoke" && past) ? S.hi : S.color; g.fillText(w.w, -w.mw / 2, 0); g.restore(); x += w.mw + sp; } });
    g.restore(); }

  /* ---------- automatic captions ---------- */
  async function mixAudio() { const SR = 16000, T = total(); if (!T) throw new Error("Add a clip with sound first.");
    const vids = P.clips.map((c, i) => ({ c, at: startOf(i) })).filter(({ c }) => c.kind === "video" && !c.mute); if (!vids.length) throw new Error("There are no video clips with sound to caption.");
    if (T > 300) throw new Error("Captions work on videos up to 5 minutes.");
    const off = new OfflineAudioContext(1, Math.ceil(T * SR), SR), ac = new (window.AudioContext || window.webkitAudioContext)(); const cache = {};
    for (const { c, at } of vids) { busy = "Listening to the clips… " ; paint();
      const buf = cache[c.url] || (cache[c.url] = await fetch(c.url).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).catch(() => null)); if (!buf) continue;
      const src = off.createBufferSource(); src.buffer = buf; src.playbackRate.value = c.speed || 1; const gn = off.createGain(); gn.gain.value = c.vol ?? 1; src.connect(gn).connect(off.destination); src.start(at, c.in || 0, (c.out - c.in) || buf.duration); }
    ac.close && ac.close(); const out = await off.startRendering(), d = out.getChannelData(0);
    // 16-bit WAV, then base64 (the Worker passes the text straight to Whisper)
    const n = d.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), W = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    W(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); W(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); W(36, "data"); v.setUint32(40, n * 2, true);
    let peak = 0; for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, d[i])); peak = Math.max(peak, Math.abs(s)); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    if (peak < .01) throw new Error("The clips seem to be silent, so there’s nothing to caption.");
    const u8 = new Uint8Array(b); let bin = ""; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(bin); }
  function toLines(words, maxWords) { const out = []; let cur = [];
    const push = () => { if (!cur.length) return; out.push({ s: cur[0].s, e: Math.max(cur[cur.length - 1].e, cur[0].s + .3), text: cur.map((x) => x.w).join(" "), words: cur }); cur = []; };
    for (const w of words) { if (!w.w) continue; if (cur.length && (cur.length >= maxWords || w.s - cur[cur.length - 1].e > .6 || w.e - cur[0].s > 2.4)) push(); cur.push(w); if (/[.!?…]$/.test(w.w)) push(); } push();
    for (let i = 0; i < out.length - 1; i++) out[i].e = Math.min(out[i].e + .25, out[i + 1].s); return out; }
  async function generate() { if (!P) return; if (P.captions && P.captions.length && !(await _ok("Replace the captions you have with new ones from the audio?", { ok: "Replace", cancel: "Keep mine" }))) return;
    try { busy = "Getting the sound ready…"; paint(); const b64 = await mixAudio(); busy = "Writing the captions… (about as long as the video)"; paint();
      const r = await fetch(API + "captions", { method: "POST", headers: { "content-type": "text/plain" }, body: b64 }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Captioning failed (" + r.status + ")");
      const words = j.words && j.words.length ? j.words : (j.segments || []).flatMap((sg) => { const ws = sg.text.split(/\s+/).filter(Boolean); return ws.map((w, i) => ({ w, s: sg.s + (sg.e - sg.s) * i / ws.length, e: sg.s + (sg.e - sg.s) * (i + 1) / ws.length })); });
      if (!words.length) throw new Error("No speech was found in the clips.");
      P.captions = toLines(words.map((w) => ({ w: w.w, s: +w.s.toFixed(2), e: +w.e.toFixed(2) })), st().maxWords); P.capStyle = P.capStyle || { preset: "bold", ...PRESETS.bold, y: .72 }; busy = ""; mark("Captions added: " + P.captions.length + " lines"); draw(); paint();
    } catch (x) { busy = ""; paint(); _say(x.message); } }

  /* ---------- SRT ---------- */
  function srt() { return (P.captions || []).map((c, i) => `${i + 1}\n${srtT(c.s)} --> ${srtT(c.e)}\n${c.text}\n`).join("\n"); }
  function parseSrt(txt) { const T = (x) => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(x); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : 0; };
    return txt.replace(/\r/g, "").split(/\n\n+/).map((b) => { const l = b.trim().split("\n"), i = l.findIndex((x) => x.includes("-->")); if (i < 0) return null; const [a, z] = l[i].split("-->"); return { s: T(a), e: T(z), text: l.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").trim() }; }).filter((x) => x && x.text); }

  /* ---------- panel ---------- */
  function paint() { const box = document.getElementById("capBox"); if (!box || box.hidden) return; const S = P ? st() : PRESETS.bold, C = (P && P.captions) || [], cur = C.findIndex((x) => t >= x.s && t < x.e);
    const head = `<div class="ah"><b>Captions</b><button type="button" class="ax" data-x aria-label="Close">✕</button></div>
      <div class="af"><div class="spd" role="tablist" style="grid-template-columns:1fr 1fr"><button type="button" data-tab="lines" aria-pressed="${tab === "lines"}">Lines</button><button type="button" data-tab="style" aria-pressed="${tab === "style"}">Style</button></div>
      ${tab === "lines" ? `<button type="button" class="btn hot" data-gen${busy ? " disabled" : ""} style="width:100%">${busy ? esc(busy) : "✨ Generate from the video’s sound"}</button>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn sm" data-add>+ Line at ${fmt(t)}</button><label class="btn sm">Import .srt<input type="file" accept=".srt,.vtt,text/plain" data-imp hidden></label>${C.length ? '<button type="button" class="btn sm" data-srt>Download .srt</button><button type="button" class="btn sm" data-clr>Clear</button>' : ""}</div>
      ${C.length ? `<label class="an" style="padding:0;display:flex;gap:6px;align-items:center"><input type="checkbox" data-show${P.capOff ? "" : " checked"} style="width:auto"> Show captions on the video</label>` : ""}` : ""}</div>`;
    let body = "";
    if (!P) body = '<p class="an">Open a project first.</p>';
    else if (tab === "lines") body = C.length ? C.map((c, i) => `<div class="cpl${i === cur ? " on" : ""}" data-i="${i}"><div class="cpt"><button type="button" class="cpgo" data-go="${i}" title="Go to this line"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" style="vertical-align:-1px" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg> ${fmt(c.s)}</button><input type="number" step="0.1" min="0" data-cs="${i}" value="${c.s.toFixed(1)}" aria-label="Starts"><span>→</span><input type="number" step="0.1" min="0" data-ce="${i}" value="${c.e.toFixed(1)}" aria-label="Ends"><button type="button" class="ax" data-del="${i}" aria-label="Delete line" title="Delete">✕</button></div><textarea rows="2" data-tx="${i}" aria-label="Caption text">${esc(c.text)}</textarea></div>`).join("")
      : '<p class="an">No captions yet. Generate them from the clips’ sound, add lines by hand, or import an .srt file.</p>';
    else body = `<div class="cps">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="cpp" data-pre="${k}" aria-pressed="${S.preset === k}"><span style="font-family:${p.font === "head" ? "'Archivo Black'" : "Inter"};${p.upper ? "text-transform:uppercase;" : ""}color:${p.color.slice(0, 7)};${p.stroke ? "-webkit-text-stroke:1px #000;paint-order:stroke;" : ""}${p.bg !== "none" ? `background:${p.bgColor === "brand" ? "var(--accent,#ba132f)" : "#14100f"};padding:2px 6px;border-radius:${p.bg === "pill" ? "99px" : "4px"};` : ""}">${p.upper ? "Aa words" : "Aa words"}<b style="color:${p.hi}">!</b></span><i>${p.name}</i></button>`).join("")}</div>
      <div class="ecr"><span class="ecn">Position</span><span class="ecv"><span class="seg">${[["Top", .16], ["Middle", .5], ["Bottom", .72]].map(([n, v]) => `<button type="button" class="btn sm" data-pos="${v}" aria-pressed="${Math.abs(S.y - v) < .02}">${n}</button>`).join("")}</span></span><span></span></div>
      <div class="ecr"><span class="ecn">Height</span><span class="ecv"><input type="range" min="0.05" max="0.95" step="0.01" data-k="y" value="${S.y}"></span><span></span></div>
      <div class="ecr"><span class="ecn">Size</span><span class="ecv"><input type="range" min="24" max="140" data-k="size" value="${S.size}"><output>${S.size}</output></span><span></span></div>
      <div class="ecr"><span class="ecn">Words per line</span><span class="ecv"><input type="range" min="1" max="10" data-k="maxWords" value="${S.maxWords}"><output>${S.maxWords}</output></span><span></span></div>
      <div class="ecr"><span class="ecn">Font</span><span class="ecv"><select data-k="font"><option value="head"${S.font === "head" ? " selected" : ""}>Headline</option><option value="body"${S.font === "body" ? " selected" : ""}>Body</option></select></span><span></span></div>
      <div class="ecr"><span class="ecn">ALL CAPS</span><span class="ecv"><input type="checkbox" data-k="upper"${S.upper ? " checked" : ""} style="width:auto"></span><span></span></div>
      <div class="ecr"><span class="ecn">Text colour</span><span class="ecv"><input type="color" data-k="color" value="${S.color.slice(0, 7)}"></span><span></span></div>
      <div class="ecr"><span class="ecn">Spoken word</span><span class="ecv"><input type="color" data-k="hi" value="${S.hi.slice(0, 7)}"><em>colour of the word being said</em></span><span></span></div>
      <div class="ecr"><span class="ecn">Background</span><span class="ecv"><select data-k="bg">${[["none", "None"], ["box", "Box"], ["pill", "Pill"]].map(([v, n]) => `<option value="${v}"${S.bg === v ? " selected" : ""}>${n}</option>`).join("")}</select></span><span></span></div>
      <div class="ecr"><span class="ecn">Outline</span><span class="ecv"><input type="range" min="0" max="16" data-k="stroke" value="${S.stroke}"><output>${S.stroke}</output></span><span></span></div>
      <div class="ecr"><span class="ecn">Shadow</span><span class="ecv"><input type="checkbox" data-k="shadow"${S.shadow ? " checked" : ""} style="width:auto"></span><span></span></div>
      <div class="ecr"><span class="ecn">Animation</span><span class="ecv"><select data-k="anim">${[["none", "None"], ["pop", "Pop each word"], ["fade", "Fade in"]].map(([v, n]) => `<option value="${v}"${S.anim === v ? " selected" : ""}>${n}</option>`).join("")}</select></span><span></span></div>
      ${C.length ? '<p style="padding:6px 14px"><button type="button" class="btn sm" data-resplit>Re-split lines with this word count</button></p>' : ""}`;
    box.innerHTML = head + `<div class="al">${body}</div>`;
    const Q = (s) => box.querySelectorAll(s), set = (k, v) => { P.capStyle = { ...st(), [k]: v }; mark(); draw(); };
    box.querySelector("[data-x]").onclick = () => toggle(false); Q("[data-tab]").forEach((b) => b.onclick = () => { tab = b.dataset.tab; paint(); });
    const gb = box.querySelector("[data-gen]"); if (gb) gb.onclick = generate;
    const ad = box.querySelector("[data-add]"); if (ad) ad.onclick = () => { if (!P) return; P.captions = P.captions || []; const s0 = +t.toFixed(2), nx = P.captions.find((c) => c.s > s0); P.captions.push({ s: s0, e: +Math.min(s0 + 2, nx ? nx.s : s0 + 2).toFixed(2), text: "New caption" }); P.captions.sort((a, b) => a.s - b.s); P.capStyle = P.capStyle || { preset: "bold", ...PRESETS.bold, y: .72 }; mark(); draw(); paint(); const i = P.captions.findIndex((c) => c.s === s0), ta = box.querySelector(`[data-tx="${i}"]`); if (ta) { ta.focus(); ta.select(); } };
    const im = box.querySelector("[data-imp]"); if (im) im.onchange = async () => { const f = im.files[0]; if (!f) return; const L = parseSrt(await f.text()); if (!L.length) { _say("No captions found in that file."); return; } P.captions = L; P.capStyle = P.capStyle || { preset: "bold", ...PRESETS.bold, y: .72 }; mark("Imported " + L.length + " captions"); draw(); paint(); };
    const ds = box.querySelector("[data-srt]"); if (ds) ds.onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([srt()], { type: "text/plain" })); a.download = (P.name || "captions").replace(/[^\w -]+/g, "") + ".srt"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    const cl = box.querySelector("[data-clr]"); if (cl) cl.onclick = async () => { if (!(await _ok("Remove all captions?", { ok: "Remove", danger: true }))) return; delete P.captions; mark(); draw(); paint(); };
    const sh = box.querySelector("[data-show]"); if (sh) sh.onchange = () => { if (sh.checked) delete P.capOff; else P.capOff = true; mark(); draw(); };
    Q("[data-go]").forEach((b) => b.onclick = () => { stop(); seek(P.captions[+b.dataset.go].s + .01); paint(); });
    Q("[data-del]").forEach((b) => b.onclick = () => { P.captions.splice(+b.dataset.del, 1); mark(); draw(); paint(); });
    Q("[data-tx]").forEach((ta) => ta.oninput = () => { const c = P.captions[+ta.dataset.tx]; c.text = ta.value.replace(/\n/g, " "); delete c.words; mark(); draw(); });
    Q("[data-cs],[data-ce]").forEach((i) => i.onchange = () => { const k = "cs" in i.dataset ? "s" : "e", c = P.captions[+(i.dataset.cs ?? i.dataset.ce)]; c[k] = Math.max(0, +i.value || 0); if (c.e <= c.s) c.e = c.s + .3; delete c.words; P.captions.sort((a, b) => a.s - b.s); mark(); draw(); paint(); });
    Q("[data-pre]").forEach((b) => b.onclick = () => { P.capStyle = { ...PRESETS[b.dataset.pre], preset: b.dataset.pre, y: st().y }; delete P.capStyle.name; mark(); draw(); paint(); });
    Q("[data-pos]").forEach((b) => b.onclick = () => { set("y", +b.dataset.pos); paint(); });
    Q("[data-k]").forEach((i) => { const k = i.dataset.k, ev = i.type === "range" || i.type === "color" ? "oninput" : "onchange"; i[ev] = () => { const v = i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value; set(k, v); const o = i.nextElementSibling; if (o && o.tagName === "OUTPUT") o.textContent = i.value; }; });
    const rs = box.querySelector("[data-resplit]"); if (rs) rs.onclick = () => { const W = P.captions.flatMap((c) => c.words || c.text.split(/\s+/).filter(Boolean).map((w, i, a) => ({ w, s: c.s + (c.e - c.s) * i / a.length, e: c.s + (c.e - c.s) * (i + 1) / a.length }))); P.captions = toLines(W, st().maxWords); mark(); draw(); tab = "lines"; paint(); }; }
  function toggle(on) { const box = document.getElementById("capBox"), btn = document.getElementById("capBtn"); if (on == null) on = box.hidden; box.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if (!on) return;
    ["assetsBox", "animBox", "fxBox"].forEach((id) => { const b = document.getElementById(id); if (b) b.hidden = true; }); ["assetsBtn", "animBtn", "fxBtn"].forEach((id) => { const b = document.getElementById(id); if (b) b.setAttribute("aria-expanded", "false"); });
    const tl = document.querySelector(".tl"); box.style.bottom = innerWidth > 700 && tl ? Math.max(0, innerHeight - tl.getBoundingClientRect().top) + "px" : ""; paint(); }
  function setup() {
    const css = document.createElement("style"); css.textContent = `.anp .cpl{margin:6px 12px;padding:8px;border:1px solid #f4ece222;border-radius:10px;display:grid;gap:6px}.anp .cpl.on{border-color:#ba132f;background:#ba132f1a}.anp .cpt{display:flex;gap:6px;align-items:center;font:12px Inter,sans-serif}.anp .cpt input{width:58px;padding:4px 6px}.anp .cpgo{all:unset;cursor:pointer;font:600 12px Inter,sans-serif;color:#7cc0ff;margin-right:auto}.anp .cpl textarea{font:14px Inter,sans-serif;color:#f4ece2;background:#2b2523;border:1px solid #f4ece233;border-radius:8px;padding:6px 8px;resize:vertical}
.anp .cps{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px}.anp .cpp{all:unset;cursor:pointer;display:grid;gap:6px;justify-items:center;padding:12px 6px;border-radius:10px;background:#2b2523;border:2px solid transparent;font:14px Inter,sans-serif}.anp .cpp[aria-pressed=true]{border-color:#ba132f}.anp .cpp i{font-style:normal;font-size:12px;color:#f4ece2aa}.anp .seg .btn[aria-pressed=true]{background:#f4ece2;color:#14100f}.anp .btn.hot[disabled]{opacity:.7;cursor:progress}`;
    document.head.append(css);
    const box = document.createElement("div"); box.id = "capBox"; box.className = "adrw anp"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Captions"); document.getElementById("animBox").after(box);
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); toggle(false); document.getElementById("capBtn").focus(); } });
    const btn = document.createElement("button"); btn.className = "btn"; btn.id = "capBtn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.title = "Captions"; btn.setAttribute("aria-label", "Captions");
    btn.innerHTML = '<svg viewBox="0 0 20 20"><rect x="2" y="4" width="16" height="12" rx="2"/><path d="M8.5 8.3a2 2 0 1 0 0 3.4M14.5 8.3a2 2 0 1 0 0 3.4"/></svg>Captions'; btn.onclick = () => toggle();
    (document.getElementById("fxBtn") || document.getElementById("animBtn")).after(btn);
    ["animBtn", "assetsBtn", "fxBtn"].forEach((id) => { const b = document.getElementById(id); if (b) b.addEventListener("click", () => { if (!box.hidden) toggle(false); }, true); });
    const d0 = draw; draw = function () { d0.apply(this, arguments); capDraw(); };
    // keep the list in step with the playhead (highlight the line being said)
    let last = -1; setInterval(() => { if (box.hidden || !P || !P.captions || tab !== "lines" || box.contains(document.activeElement)) return; const i = P.captions.findIndex((x) => t >= x.s && t < x.e); if (i !== last) { last = i; box.querySelectorAll(".cpl").forEach((el) => el.classList.toggle("on", +el.dataset.i === i)); const on = box.querySelector(".cpl.on"); if (on && playing) on.scrollIntoView({ block: "nearest" }); } }, 200);
  }
  if (document.getElementById("animBtn")) setup(); else addEventListener("DOMContentLoaded", setup);
})();
