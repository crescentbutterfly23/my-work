/* The video template: scenes drawn on a canvas, one frame at a time. The preview and the saved file come from the same drawing.
   Photos, words and the finished video never leave the person's device. Needs paper.js, a KIT, and ../js/mp4-muxer.js for saving. */
{
const $ = (id) => document.getElementById(id), D = window.KIT, W = 1080, H = 1920, FPS = 30, WIPE = .45;
const el = (t, a = {}, ...k) => { const e = Object.assign(document.createElement(t), a); e.append(...k); return e; };
const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const KEY = "kit-" + D.key, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
let S = Object.assign({ set: D.sets[0].id, tone: 0, font: 0, brand: "", colors: null, pace: 1, text: {}, pos: {}, off: {} }, load(KEY, {}));
const imgs = {}, samples = {}, past = []; let saving = false, sel = null, scene = 0, T = 0, playing = false, busy = false, hits = [], fields = [], slots = [], thumbs = [];
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const mark = () => { past.push(JSON.stringify(S)); if (past.length > 60) past.shift(); $("undo").disabled = false; };
let sayT; const say = (t) => { $("msg").textContent = t; clearTimeout(sayT); if (t && !t.endsWith("…") && matchMedia("(max-width:900px)").matches) sayT = setTimeout(() => { $("msg").textContent = ""; }, 7000); };
const set = () => D.sets.find((s) => s.id === S.set) || D.sets[0], pal = () => S.colors || D.tones[S.tone] || D.tones[0], face = () => D.fonts[S.font] || D.fonts[0];

/* photos stay in this browser only */
const dbp = new Promise((ok) => { try { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore("p"); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const put = async (k, v) => { const d = await Promise.race([dbp, new Promise((ok) => setTimeout(ok, 3000))]); if (!d) return; try { const s = d.transaction("p", "readwrite").objectStore("p"); v ? s.put(v, k) : s.delete(k); } catch {} };
const size = (im) => [im.naturalWidth || im.width, im.naturalHeight || im.height];
const decode = async (blob) => { const u = URL.createObjectURL(blob), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 1900 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); return c; };

/* ---------- drawing ---------- */
const ease = { out: (u) => 1 - Math.pow(1 - u, 3), back: (u) => 1 + 2.1 * Math.pow(u - 1, 3) + 1.1 * Math.pow(u - 1, 2) };
const list = () => D.scenes.filter((s) => !S.off[s.id]);
const dur = (s) => Math.round(s.dur / S.pace * FPS) / FPS;
const total = () => list().reduce((a, s) => a + dur(s), 0);
const startOf = (i) => list().slice(0, i).reduce((a, s) => a + dur(s), 0);
const locate = (t) => { const L = list(); let a = 0; for (let i = 0; i < L.length; i++) { const d = dur(L[i]); if (t < a + d - 1e-6 || i === L.length - 1) return [i, clamp(t - a, 0, d)]; a += d; } return [0, 0]; };
/* no photo of theirs in a spot, but some elsewhere: use those again, never our samples */
const slotKeys = () => list().flatMap((s) => s.slots.map((x) => s.id + "." + x));
const photoFor = (k, sample) => { if (imgs[k]) return imgs[k]; const own = Object.keys(imgs).filter((x) => imgs[x]).sort(); if (!own.length) return samples[sample]; return imgs[own[Math.max(0, slotKeys().indexOf(k)) % own.length]]; };
const fits = new Map(), meter = document.createElement("canvas").getContext("2d");
/* the largest size at which the words fit their box */
function fit(t, fam, o) { const k = [t, fam, o.size, o.w, o.h, o.max, o.lh].join("|"); if (fits.has(k)) return fits.get(k); let s = o.size, ls; const lines = () => { meter.font = fam.replace("$", s + "px"); const out = []; for (const par of t.split("\n")) { let l = ""; for (const wd of par.split(" ")) { const n = l ? l + " " + wd : wd; if (l && meter.measureText(n).width > o.w) { out.push(l); l = wd; } else l = n; } out.push(l); } return out; };
  ls = lines(); while (s > 18 && ((o.h && ls.length * s * o.lh > o.h) || (o.max && ls.length > o.max) || ls.some((l) => meter.measureText(l).width > o.w))) { s -= 2; ls = lines(); } const v = { s, ls }; if (fits.size > 400) fits.clear(); fits.set(k, v); return v; }

/* one scene at t seconds into it. pick: gather what can be edited */
function paint(g, sc, t, pick) {
  const p = pal(), f = face(), d = dur(sc), v = S.pace;
  const c = { g, W, H, p, t, d,
    go: (delay, len = .5, e = "out") => ease[e](clamp((t * v - delay) / len)),
    bg(col) { g.drawImage(Paper.page(W, H, p[col] || col), 0, 0); },
    /* move, turn and scale whatever fn draws around a point */
    at(cx, cy, { dx = 0, dy = 0, rot = 0, k = 1, a = 1 }, fn) { g.save(); g.globalAlpha *= a; g.translate(cx + dx, cy + dy); g.rotate(rot * Math.PI / 180); g.scale(k, k); g.translate(-cx, -cy); fn(); g.restore(); },
    has: (id) => !!(S.text[S.set + "." + sc.id + "." + id] ?? (set().words[sc.id] || {})[id] ?? "").trim(),
    /* a strip or sheet of torn paper; with the id of its words, it leaves when they're deleted */
    sheet(x, y, w, h, col, seed = 1, amp = 11, id) { if (id && !c.has(id)) return; Paper.draw(g, x, y, w, h, { seed, amp, color: p[col] || col }); },
    tape(cx, cy, w, rot, col = "soft", seed = 3) { Paper.tape(g, cx, cy, w, 58, rot, p[col] || col, seed); },
    /* a photo on torn paper, or a straight print with a white border */
    photo(id, x, y, w, h, o = {}) { const k = sc.id + "." + id, im = photoFor(k, o.sample), q = S.pos[k] || {}, own = !!imgs[k]; if (pick) { hits.push({ k, x, y, w, h }); slots.push(k); }
      g.save(); if (o.print) { g.save(); g.shadowColor = "rgba(32,8,14,.34)"; g.shadowBlur = 24; g.shadowOffsetY = 10; g.fillStyle = "#fffdf9"; g.fillRect(x - 24, y - 24, w + 48, h + 48 + (o.foot || 0)); g.restore(); g.beginPath(); g.rect(x, y, w, h); g.clip(); } else { Paper.draw(g, x, y, w, h, { seed: o.seed || 1 }); Paper.face(g, x, y, w, h, { seed: o.seed || 1 }); }
      g.fillStyle = p.soft; g.fillRect(x - 20, y - 20, w + 40, h + 40); if (im) { const [iw, ih] = size(im), z = Math.max((w + 24) / iw, (h + 24) / ih) * (q.z || 1) * (1 + (o.drift ?? .05) * clamp(t / d)), dw = iw * z, dh = ih * z, fx = q.x ?? (own ? .5 : o.fx ?? .5), fy = q.y ?? (own ? .5 : o.fy ?? .5); g.imageSmoothingQuality = "high"; g.drawImage(im, x - 12 - (dw - w - 24) * fx, y - 12 - (dh - h - 24) * fy, dw, dh); }
      g.restore(); if (pick && sel === k) { g.save(); g.lineWidth = 12; g.strokeStyle = "#1684ff"; g.strokeRect(x - 6, y - 6, w + 12, h + 12); g.restore(); } },
    /* words. Centered on y between y and y + h */
    text(id, x, y, w, h, o = {}) { const k = S.set + "." + sc.id + "." + id, def = o.brand ? "" : (set().words[sc.id] || {})[id] ?? ""; let s = o.brand ? S.brand || (saving ? "" : "Your name") : S.text[k] ?? def; if (pick && !o.brand) fields.push({ k, def, label: o.label || "Words", long: def.length > 26 }); if (!s.trim()) return; if (o.caps) s = s.toUpperCase();
      const fam = o.hand ? D.hand : o.sub ? f.sub : f.head, lh = o.lh || 1.04, r = fit(s, fam, { size: o.size || 100, w, h, max: o.max, lh }); g.save(); g.font = fam.replace("$", r.s + "px"); g.fillStyle = p[o.color || "deep"] || o.color; g.textAlign = o.align || "center"; g.textBaseline = "alphabetic"; const ax = o.align === "left" ? x : o.align === "right" ? x + w : x + w / 2, bh = r.ls.length * r.s * lh, y0 = o.top ? y : y + (h - bh) / 2; r.ls.forEach((l, i) => g.fillText(l, ax, y0 + i * r.s * lh + r.s * (lh / 2 + .345))); g.restore(); },
  };
  sc.draw(c);
}
/* the whole video at t: each new scene is pulled up over the last one by a torn edge */
function frame(g, t, k = 1) {
  g.setTransform(k, 0, 0, k, 0, 0); const [i, u] = locate(t), L = list(); if (!L.length) return;
  if (i === 0 || u >= WIPE) return paint(g, L[i], u);
  paint(g, L[i - 1], dur(L[i - 1])); const e = ease.out(u / WIPE), y = H + 60 - (H + 170) * e, E = Paper.edge(W, 20 + i);
  g.save(); g.shadowColor = "rgba(32,8,14,.4)"; g.shadowBlur = 34 * k; g.shadowOffsetY = -8 * k; g.fillStyle = "#fffaf5"; g.beginPath(); E.forEach(([x, a], j) => (j ? g.lineTo(x, y + a) : g.moveTo(x, y + a))); g.lineTo(W + 20, H + 80); g.lineTo(-20, H + 80); g.closePath(); g.fill(); g.restore();
  g.save(); g.beginPath(); E.forEach(([x, , b], j) => (j ? g.lineTo(x, y + b) : g.moveTo(x, y + b))); g.lineTo(W + 20, H + 80); g.lineTo(-20, H + 80); g.closePath(); g.clip(); paint(g, L[i], u); g.restore();
}

/* ---------- preview ---------- */
const cv = $("cv"), PV = .5; cv.width = W * PV; cv.height = H * PV; const pg = cv.getContext("2d");
const clock = (t) => { const s = Math.round(t); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
function show() { frame(pg, T, PV); const [i, u] = locate(T); if (!playing) { hits = []; pg.save(); pg.setTransform(PV, 0, 0, PV, 0, 0); if (u >= WIPE || i === 0) { fields = []; slots = []; paint(pg, list()[i], u, true); } pg.restore(); }
  $("seek").max = total().toFixed(2); $("seek").value = T; $("seek").setAttribute("aria-valuetext", clock(T) + " of " + clock(total())); $("time").textContent = clock(T) + " / " + clock(total()); if (i !== scene) { scene = i; mk(); } }
let raf = 0, last = 0;
const tick = (n) => { if (!playing) return; T += Math.min(.1, (n - last) / 1000); last = n; if (T >= total()) { T = total() - .001; stop(); show(); panel(); return; } show(); raf = requestAnimationFrame(tick); };
const icon = () => { document.querySelectorAll(".play").forEach((b) => { b.setAttribute("aria-label", playing ? "Pause" : "Play"); b.innerHTML = playing ? '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4 3h4v14H4zM12 3h4v14h-4z"/></svg>' : '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 2.500v15l12.500-7.500z"/></svg>'; }); };
const play = () => { if (busy) return; if (T >= total() - .05) T = 0; sel = null; playing = true; last = performance.now(); icon(); raf = requestAnimationFrame(tick); }, stop = () => { playing = false; cancelAnimationFrame(raf); icon(); };
/* the moment in a scene when everything has landed */
const hero = (i) => { const s = list()[i]; return startOf(i) + Math.min(dur(s) - .02, dur(s) * (s.hero || .8)); };
const go = (i) => { stop(); scene = clamp(i, 0, list().length - 1); T = hero(scene); sel = null; show(); panel(); mk(); };
let tq = 0; const strip = () => { cancelAnimationFrame(tq); tq = requestAnimationFrame(() => list().forEach((s, i) => { const t = thumbs[i]; if (!t) return; t.width = 180; t.height = 320; const g = t.getContext("2d"); g.setTransform(180 / W, 0, 0, 180 / W, 0, 0); g.imageSmoothingQuality = "high"; paint(g, s, dur(s) * (s.hero || .8)); })); };
const mk = () => $("strip").querySelectorAll("button").forEach((b, i) => { b.setAttribute("aria-current", i === scene); if (i === scene) $("strip").scrollTo({ left: b.offsetLeft - 60, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); });

/* ---------- editing ---------- */
function panel() {
  if (playing) return; show(); const sc = list()[scene]; $("name").textContent = sc.name; $("why").textContent = sc.why || "";
  $("words").replaceChildren(...fields.map((f, i) => { const id = "w" + i, inp = el(f.long ? "textarea" : "input", { id, value: S.text[f.k] ?? f.def, maxLength: 160 }); if (f.long) inp.rows = 2; let first = true; inp.addEventListener("input", () => { if (first) { mark(); first = false; } S.text[f.k] = inp.value; keep(); show(); strip(); }); return el("div", { className: "f" }, el("label", { htmlFor: id, textContent: f.label }), inp); }));
  $("pics").replaceChildren(...slots.map((k, i) => { const b = el("button", { type: "button", className: "tap" + (sel === k ? " on" : ""), textContent: (imgs[k] ? "Change" : "Add") + " photo" + (slots.length > 1 ? " " + (i + 1) : "") }); b.addEventListener("click", () => { sel = k; panel(); one.click(); }); return b; }));
  $("tune").hidden = !(sel && imgs[sel]); if (sel && imgs[sel]) $("zoom").value = (S.pos[sel]?.z || 1) * 100; $("skip").hidden = !sc.optional;
}
function build() {
  const seg = (box, items, on, pick, dress) => $(box).replaceChildren(...items.map((x, i) => { const b = el("button", { type: "button", textContent: x.name }); b.setAttribute("aria-pressed", on(x, i)); dress?.(b, x); b.addEventListener("click", () => { mark(); pick(x, i); keep(); build(); }); return b; }));
  seg("sets", D.sets, (x) => x.id === S.set, (x) => { S.set = x.id; });
  seg("tones", D.tones, (x, i) => !S.colors && i === S.tone, (x, i) => { S.tone = i; S.colors = null; }, Themes.chip);
  seg("fonts", D.fonts, (x, i) => i === S.font, (x, i) => { S.font = i; }, (b, f) => { b.style.font = f.head.replace("$", "18px"); });
  seg("pace", D.paces, (x) => x.v === S.pace, (x) => { const i = scene; S.pace = x.v; T = hero(Math.min(i, list().length - 1)); });
  for (const k of ["deep", "soft", "paper"]) $("c-" + k).value = pal()[k]; $("c-own").value = pal().soft; $("brand").value = S.brand; $("cap").value = set().caption; $("holds").textContent = slotKeys().length;
  const off = D.scenes.filter((s) => S.off[s.id]); $("back").hidden = !off.length; $("back").replaceChildren(...off.map((s) => { const b = el("button", { type: "button", className: "tap", textContent: "Put back: " + s.name }); b.addEventListener("click", () => { mark(); delete S.off[s.id]; keep(); build(); go(list().indexOf(s)); }); return b; }));
  thumbs = []; $("strip").replaceChildren(...list().map((s, i) => { const c = el("canvas"), b = el("button", { type: "button" }, c, el("span", { textContent: s.name })); thumbs.push(c); b.setAttribute("aria-current", i === scene); b.addEventListener("click", () => go(i)); return b; }));
  T = Math.min(T, total() - .001); strip(); playing ? show() : panel();
}
const one = $("one"), many = $("many");
const addTo = async (k, file) => { try { imgs[k] = await decode(file); delete S.pos[k]; put(k, file); return true; } catch { return false; } };
one.addEventListener("change", async () => { const f = one.files[0]; one.value = ""; if (!f || !sel) return; say((await addTo(sel, f)) ? "Photo added. Drag it to move it." : "That photo couldn’t be opened. Try a JPG or PNG."); keep(); strip(); panel(); });
async function dump(files) { stop(); const L = [...files], all = slotKeys(), open = all.filter((k) => !imgs[k]), spots = open.length ? open : all; let ok = 0; for (let i = 0; i < Math.min(L.length, spots.length); i++) { say(`Placing photo ${i + 1} of ${Math.min(L.length, spots.length)}…`); if (await addTo(spots[i], L[i])) ok++; } keep(); strip(); go(scene); const left = all.filter((k) => !imgs[k]).length;
  say(!ok ? "Those photos couldn’t be opened. Try JPG or PNG." : `${ok} ${ok === 1 ? "photo" : "photos"} placed.` + (left ? ` ${left} more ${left === 1 ? "spot" : "spots"} to fill. Until then your photos repeat.` : L.length > spots.length ? ` The video holds ${all.length}.` : "")); }
many.addEventListener("change", () => { const f = [...many.files]; many.value = ""; if (f.length) dump(f); });
addEventListener("dragover", (e) => e.preventDefault()); addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].filter((x) => x.type.startsWith("image/")); if (f.length && !busy) dump(f); });
document.querySelectorAll(".add").forEach((b) => b.addEventListener("click", () => many.click()));
document.querySelectorAll(".play").forEach((b) => b.addEventListener("click", () => { if (playing) { stop(); panel(); } else play(); }));
$("seek").addEventListener("input", () => { stop(); T = Math.min(+$("seek").value, total() - .001); show(); }); $("seek").addEventListener("change", panel);
$("zoom").addEventListener("input", () => { S.pos[sel] = { x: .5, y: .5, ...S.pos[sel], z: $("zoom").value / 100 }; keep(); show(); strip(); });
$("drop").addEventListener("click", () => { delete imgs[sel]; delete S.pos[sel]; put(sel, null); keep(); strip(); panel(); });
$("skip").addEventListener("click", () => { mark(); S.off[list()[scene].id] = 1; keep(); const i = scene; build(); go(Math.min(i, list().length - 1)); });
$("undo").addEventListener("click", () => { const p = past.pop(); if (!p) return; S = JSON.parse(p); keep(); build(); $("undo").disabled = !past.length; });
let bf = true; $("brand").addEventListener("input", () => { if (bf) { mark(); bf = false; } S.brand = $("brand").value; keep(); show(); strip(); }); $("brand").addEventListener("blur", () => { bf = true; });
for (const k of ["deep", "soft", "paper"]) $("c-" + k).addEventListener("input", (e) => { S.colors = { ...pal(), name: "Yours", [k]: e.target.value }; keep(); $("tones").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", false)); show(); strip(); });
for (const k of ["deep", "soft", "paper"]) $("c-" + k).addEventListener("change", () => say(Themes.close(pal())));
$("c-own")?.addEventListener("pointerdown", mark); $("c-own")?.addEventListener("input", (e) => { S.colors = Themes.from(e.target.value); keep(); for (const k of ["deep", "soft", "paper"]) $("c-" + k).value = S.colors[k]; $("tones").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", false)); show(); strip(); });
$("copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("cap").value); say("Caption copied."); } catch { $("cap").select(); say("Select the caption and copy it."); } });
/* tap a photo to choose it, drag to move it */
{ let d = null; const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  cv.addEventListener("pointerdown", (e) => { if (playing || busy) return; const [x, y] = at(e), h = [...hits].reverse().find((h) => x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.h); d = { x, y, h, was: sel, moved: false, q: h && { x: .5, y: .5, ...S.pos[h.k] } }; if (h && imgs[h.k] && sel === h.k) { try { cv.setPointerCapture(e.pointerId); } catch {} } });
  cv.addEventListener("pointermove", (e) => { if (!d) return; const [x, y] = at(e); if (Math.hypot(x - d.x, y - d.y) > 16) d.moved = true; if (d.moved && d.h && imgs[d.h.k] && d.was === d.h.k) { const [iw, ih] = size(imgs[d.h.k]), z = Math.max(d.h.w / iw, d.h.h / ih) * (d.q.z || 1), ex = iw * z - d.h.w, ey = ih * z - d.h.h; S.pos[d.h.k] = { ...d.q, x: ex > 1 ? clamp(d.q.x - (x - d.x) / ex) : .5, y: ey > 1 ? clamp(d.q.y - (y - d.y) / ey) : .5 }; show(); } });
  cv.addEventListener("pointerup", () => { if (playing) { d = null; stop(); panel(); return; } if (!d) return; const k = d; d = null; if (k.moved) { keep(); strip(); return; } if (!k.h) { sel = null; panel(); return; } const again = k.was === k.h.k; sel = k.h.k; panel(); if (!imgs[sel] || again) one.click(); });
  cv.addEventListener("pointercancel", () => { d = null; }); cv.style.touchAction = "pan-y"; }
cv.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); playing ? (stop(), panel()) : play(); } if (e.key === "ArrowRight") go(scene + 1); if (e.key === "ArrowLeft") go(scene - 1); });

/* ---------- saving ---------- */
const CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42e028"];
/* some phones say yes to a format and then never answer, so each one has to finish a few frames before it gets the job */
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("too slow")), ms))]);
async function trial(cfg) { let n = 0, bad = null, enc; try { enc = new VideoEncoder({ output: () => { n++; }, error: (e) => { bad = e; } }); enc.configure(cfg); const c = document.createElement("canvas"); c.width = cfg.width; c.height = cfg.height; const g = c.getContext("2d", { alpha: false }); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#0f434c" : "#85ced1"; g.fillRect(0, 0, c.width, c.height); const f = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: !i }); f.close(); } await within(enc.flush(), 2500); return !bad && n === 4; } catch { return false; } finally { try { enc.close(); } catch {} } }
const chosen = {};
async function encoderFor(w, h) { if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined" || !window.Mp4Muxer) return null; if (chosen[w]) return chosen[w]; for (const codec of CODECS) { const cfg = { codec, width: w, height: h, bitrate: w > 800 ? 9e6 : 5e6, framerate: FPS, avc: { format: "avc" } }; try { if ((await VideoEncoder.isConfigSupported(cfg)).supported && (await trial(cfg))) return (chosen[w] = cfg); } catch {} } return null; }
/* the good way: draw every frame, as fast as the device can, and pack an MP4 */
async function encode(w, h, on, gone) {
  const cfg = await encoderFor(w, h); if (!cfg) return null; const M = Mp4Muxer, mux = new M.Muxer({ target: new M.ArrayBufferTarget(), video: { codec: "avc", width: w, height: h, frameRate: FPS }, fastStart: "in-memory" }); let bad = null;
  const enc = new VideoEncoder({ error: (e) => { bad = e; }, output: (c, m) => { if (m?.decoderConfig && !m.decoderConfig.colorSpace) m = { ...m, decoderConfig: { ...m.decoderConfig, colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } } }; const d = new Uint8Array(c.byteLength); c.copyTo(d); mux.addVideoChunkRaw(d, c.type, c.timestamp, c.duration || 1e6 / FPS, m); } }); enc.configure(cfg);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { alpha: false }), n = Math.round(total() * FPS);
  try { for (let i = 0; i < n; i++) { if (gone()) return "gone"; if (bad) throw bad; frame(g, i / FPS, w / W); const f = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: i % FPS === 0 }); f.close(); if (i % 3 === 0) { on((i + 1) / n); await new Promise((r) => setTimeout(r)); } const w0 = performance.now(); while (enc.encodeQueueSize > 6 && !bad) { if (performance.now() - w0 > 12000) throw new Error("stalled"); await new Promise((r) => setTimeout(r, 4)); } }
    await within(enc.flush(), 20000); if (bad) throw bad; mux.finalize(); return new Blob([mux.target.buffer], { type: "video/mp4" }); } finally { try { enc.close(); } catch {} }
}
/* the older way: play it once and record the canvas. MP4 where the browser can, otherwise WebM, and we say so */
async function record(w, h, on, gone) {
  if (typeof MediaRecorder === "undefined" || !cv.captureStream) return null; const type = (window.kitTypes || ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"]).find((t) => MediaRecorder.isTypeSupported(t)); if (!type) return null;
  const c = document.createElement("canvas"); c.width = w; c.height = h; c.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none"; document.body.append(c); const g = c.getContext("2d", { alpha: false }); frame(g, 0, w / W); const parts = [], r = new MediaRecorder(c.captureStream(FPS), { mimeType: type, videoBitsPerSecond: 8e6 }), done = new Promise((ok, no) => { r.onstop = ok; r.onerror = (e) => no(e.error || e); }); r.ondataavailable = (e) => e.data.size && parts.push(e.data); r.start(500);
  const t0 = performance.now(), end = total(); await new Promise((ok) => { const step = () => { const t = (performance.now() - t0) / 1000; if (gone() || t >= end) return ok(); frame(g, t, w / W); on(t / end); requestAnimationFrame(step); }; step(); }); r.stop(); await done; c.remove(); return gone() ? "gone" : new Blob(parts, { type: type.split(";")[0] });
}
/* open the file we made before calling it done */
const opens = (blob) => new Promise((ok) => { const v = document.createElement("video"), u = URL.createObjectURL(blob), end = (x) => { clearTimeout(t); URL.revokeObjectURL(u); ok(x); }, t = setTimeout(() => end(false), 9000); v.muted = true; v.playsInline = true; v.preload = "metadata"; v.onloadedmetadata = () => end(v.videoWidth > 0 && (!isFinite(v.duration) || Math.abs(v.duration - total()) < 1.5)); v.onerror = () => end(false); v.src = u; v.load(); });
async function render(on = () => {}, gone = () => false) {
  await document.fonts.ready; saving = true; try { const tries = window.kitTries || [[encode, 1080, 1920], [encode, 720, 1280], [record, 1080, 1920], [record, 720, 1280]];
  for (const [how, w, h] of tries) { try { const b = await how(w, h, on, gone); if (b === "gone") return null; if (b && b.size > 20000 && (await opens(b))) return b; } catch (e) { console.warn("video:", how.name, w, e); } } return undefined; } finally { saving = false; }
}
window.kitVideo = { render, encode, record, total, frame, state: () => S, set: (o) => { Object.assign(S, o); build(); }, ready: false };

const phone = matchMedia("(pointer:coarse)").matches, sheet = $("sheet"); let made = null, quit = false, lock = null, url = "";
const say2 = (h, p) => { $("dh").textContent = h; $("dp").textContent = p; };
const inApp = /Instagram|FBAN|FBAV|Threads|TikTok|musical_ly|Bytedance/i.test(navigator.userAgent);
const down = (blob, name) => { const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
async function start() {
  if (busy) return; stop(); busy = true; quit = false; made = null; const sig = JSON.stringify(S); say2("Making your video", "Keep this page open. It usually takes less than a minute."); $("bar").hidden = false; $("bar").value = 0; $("vid").hidden = $("get").hidden = $("pics2").hidden = $("tip").hidden = true; $("shut").textContent = "Cancel"; sheet.showModal ? sheet.showModal() : sheet.setAttribute("open", "");
  try { lock = await navigator.wakeLock?.request("screen"); } catch {}
  const b = await render((v) => { $("bar").value = v; }, () => quit).catch(() => undefined); busy = false; try { lock?.release(); } catch {} if (b === null) return; $("bar").hidden = true; $("shut").textContent = "Close";
  if (!b) { say2("This browser can’t make the video", "Open this page in Safari or Chrome, up to date, and it will work there. You can also save each part as a picture right now."); $("pics2").hidden = false; return; }
  made = new File([b], `${D.key}.${b.type.includes("mp4") ? "mp4" : "webm"}`, { type: b.type }); made.sig = sig; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(made); { const c = document.createElement("canvas"); c.width = 540; c.height = 960; saving = true; frame(c.getContext("2d"), hero(0), .5); saving = false; $("vid").poster = c.toDataURL("image/jpeg", .85); } $("vid").src = url; $("vid").hidden = $("get").hidden = false; $("get").textContent = phone ? "Save to my phone" : "Download the video";
  if (made.type.includes("mp4")) say2("Your video is ready", "Add the song when you post it, so you can use the app’s own music."); else { say2("Your video is ready, as a WebM file", "This browser can’t make an MP4, and Instagram may not take a WebM. For an MP4, open this page in Safari or Chrome."); $("pics2").hidden = false; }
  if (inApp) { $("tip").hidden = false; $("tip").textContent = "You opened this inside another app. If saving does nothing, use the menu at the top right to open the page in your browser."; }
}
document.querySelectorAll(".save").forEach((b) => b.addEventListener("click", start));
$("get").addEventListener("click", async () => { if (!made) return; if (phone && navigator.canShare?.({ files: [made] })) { try { await navigator.share({ files: [made] }); $("dp").textContent = "Done. If you chose Save Video, it’s in your photos."; return; } catch (e) { if (e.name === "AbortError") return; } } down(made, made.name); $("dp").textContent = phone ? "Saved to your downloads." : "Saved to your downloads."; });
$("pics2").addEventListener("click", async () => { const fs = []; saving = true; for (const [i, s] of list().entries()) { const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); paint(g, s, dur(s) * (s.hero || .8)); fs.push(new File([await new Promise((ok) => c.toBlob(ok, "image/jpeg", .93))], `${D.key}-${i + 1}.jpg`, { type: "image/jpeg" })); } saving = false; if (phone && navigator.canShare?.({ files: fs })) { try { await navigator.share({ files: fs }); return; } catch (e) { if (e.name === "AbortError") return; } } fs.forEach((f, i) => setTimeout(() => down(f, f.name), i * 350)); });
$("shut").addEventListener("click", () => sheet.close()); sheet.addEventListener("close", () => { quit = true; $("vid").pause(); });

/* ---------- start ---------- */
(async () => { const soon = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]); icon(); T = hero(0); build();
  await Promise.all(Object.entries(window.SAMPLES).map(async ([k, u]) => { const im = new Image(); im.src = u; try { await im.decode(); samples[k] = im; } catch {} })); build();
  const fresh = () => { fits.clear(); strip(); show(); }; await soon(Promise.allSettled([...D.fonts.flatMap((f) => [f.head, f.sub]), D.hand].map((f) => document.fonts.load(f.replace("$", "40px"), "Aañ2"))), 6000); fresh(); document.fonts.addEventListener("loadingdone", fresh);
  const d = await soon(dbp, 3000); if (d) await new Promise((ok) => { const s = d.transaction("p").objectStore("p"), r = s.getAllKeys(), v = s.getAll(); v.onsuccess = async () => { for (let i = 0; i < v.result.length; i++) try { imgs[r.result[i]] = await decode(v.result[i]); } catch {} ok(); }; v.onerror = ok; }); build(); window.kitVideo.ready = true;
  if (!matchMedia("(prefers-reduced-motion:reduce)").matches && !Object.keys(imgs).length && !location.search.includes("still")) { T = 0; play(); } })();
}
