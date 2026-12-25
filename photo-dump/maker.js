/* One small layout engine for every kit: slides are drawn on a canvas, so what you see is the file you save. */
{
const $ = (id) => document.getElementById(id), D = window.KIT, W = 1080;
const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const KEY = "kit-" + D.key;
D.sets.forEach((x) => x.slides.forEach((sl, i) => { sl.id = "s" + (i + 1); }));
let S = Object.assign({ set: D.sets[0].id, i: 0, tone: 0, font: 0, story: false, brand: "", colors: null, text: {}, pos: {} }, load(KEY, {}), window.claude?.hot?.data || {});
const imgs = {}, samples = {}, past = [];
let sel = null, hits = [], fields = [], slots = [], thumbs = [];
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
window.claude?.hot?.snapshot?.(() => S);
const mark = () => { past.push(JSON.stringify(S)); if (past.length > 60) past.shift(); $("undo").disabled = false; };

/* photos stay in this browser only */
const dbp = new Promise((ok) => { try { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore("p"); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const put = async (k, v) => { const d = await Promise.race([dbp, new Promise((ok) => setTimeout(ok, 3000))]); if (!d) return; const s = d.transaction("p", "readwrite").objectStore("p"); v ? s.put(v, k) : s.delete(k); };
const decode = async (blob) => { const u = URL.createObjectURL(blob), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)); if (k === 1) return im; const c = document.createElement("canvas"); c.width = im.naturalWidth * k; c.height = im.naturalHeight * k; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return c; };
const set = () => D.sets.find((s) => s.id === S.set) || D.sets[0];
const key = (sl, id) => set().id + "." + sl.id + "." + id;
const pal = () => S.colors || set().tones[S.tone] || set().tones[0];
const face = () => D.fonts[S.font] || D.fonts[0];

function heart(g, x, y, w, h) { g.beginPath(); g.moveTo(x + w * .5, y + h); g.bezierCurveTo(x + w * .2, y + h * .77, x, y + h * .56, x, y + h * .3); g.bezierCurveTo(x, y + h * .1, x + w * .13, y, x + w * .27, y); g.bezierCurveTo(x + w * .37, y, x + w * .46, y + h * .06, x + w * .5, y + h * .17); g.bezierCurveTo(x + w * .54, y + h * .06, x + w * .63, y, x + w * .73, y); g.bezierCurveTo(x + w * .87, y, x + w, y + h * .1, x + w, y + h * .3); g.bezierCurveTo(x + w, y + h * .56, x + w * .8, y + h * .77, x + w * .5, y + h); g.closePath(); }

function paint(cv, sl, H, live) {
  cv.width = W; cv.height = H; const g = cv.getContext("2d"), p = pal(), f = face(); if (live) { hits = []; fields = []; slots = []; }
  const c = { g, W, H, p, story: H > 1500,
    bg(col) { g.fillStyle = p[col] || col; g.fillRect(0, 0, W, H); },
    box(x, y, w, h, col, r = 0) { g.fillStyle = p[col] || col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); },
    /* torn paper, where the page loads paper.js: a whole page, a sheet (gone when its words are), a strip of tape */
    page(col) { g.drawImage(Paper.page(W, H, p[col] || col), 0, 0); },
    sheet(x, y, w, h, col, seed, o = {}) { const k = o.words && key(sl, o.words); if (k && S.text[k] != null && !S.text[k].trim()) return; g.save(); if (o.rot) { g.translate(x + w / 2, y + h / 2); g.rotate(o.rot * Math.PI / 180); g.translate(-x - w / 2, -y - h / 2); } Paper.draw(g, x, y, w, h, { seed, amp: o.amp || 10, color: p[col] || col }); g.restore(); },
    tape(x, y, w, rot, col, seed) { Paper.tape(g, x, y, w, 56, rot, p[col] || col, seed); },
    line(x, y, w, col, t = 3) { g.fillStyle = p[col] || col; g.fillRect(x, y, w, t); },
    /* a photo in any shape: {r, heart, torn: seed, rot, border:[color,size,bottom], sample} */
    photo(id, x, y, w, h, o = {}) {
      const k = key(sl, id), im = imgs[k] || samples[o.sample], q = S.pos[k] || {}; if (live) { hits.push({ k, x, y, w, h }); slots.push({ k, o }); }
      g.save(); if (o.rot) { g.translate(x + w / 2, y + h / 2); g.rotate(o.rot * Math.PI / 180); g.translate(-x - w / 2, -y - h / 2); }
      if (o.border) { const [col, s, b = s] = o.border; g.save(); g.shadowColor = "rgba(30,10,14,.28)"; g.shadowBlur = 34; g.shadowOffsetY = 14; g.fillStyle = p[col] || col; g.fillRect(x - s, y - s, w + 2 * s, h + s + b); g.restore(); }
      if (o.torn) { Paper.draw(g, x, y, w, h, { seed: o.torn }); Paper.face(g, x, y, w, h, { seed: o.torn }); x -= 12; y -= 12; w += 24; h += 24; } else { if (o.heart) heart(g, x, y, w, h); else { g.beginPath(); g.roundRect(x, y, w, h, o.r || 0); } g.clip(); } g.fillStyle = p.soft; g.fillRect(x, y, w, h);
      if (im) { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, z = Math.max(w / iw, h / ih) * (q.z || (imgs[k] ? 1 : o.z || 1)), dw = iw * z, dh = ih * z, fx = q.x ?? (imgs[k] ? .5 : o.fx ?? .5), fy = q.y ?? (imgs[k] ? .5 : o.fy ?? .5); g.drawImage(im, x - (dw - w) * fx, y - (dh - h) * fy, dw, dh); }
      if (o.shade) { const s = g.createLinearGradient(0, o.shade === "top" ? y + h * .5 : y + h * .42, 0, o.shade === "top" ? y : y + h); s.addColorStop(0, "rgba(28,6,10,0)"); s.addColorStop(1, "rgba(28,6,10,.72)"); g.fillStyle = s; g.fillRect(x, y, w, h); }
      if (live && sel === k) { g.lineWidth = 14; g.strokeStyle = "#1684ff"; if (o.heart) heart(g, x, y, w, h); else { g.beginPath(); g.rect(x, y, w, h); } g.stroke(); }
      g.restore();
    },
    /* words that shrink to fit their box; returns the y under the last line */
    text(id, def, x, y, w, o = {}) {
      const k = key(sl, id); let t = o.brand ? (S.brand || "Your Brand") : S.text[k] ?? def; if (live && !o.brand && !o.fixed) fields.push({ k, def, label: o.label || "Words", long: def.length > 34 || def.includes("\n") }); if (o.fixed) t = def;
      let s = o.size || 60; const lh = o.lh || 1.06, max = o.h || 1e4, fam = o.sub ? f.sub : o.hand ? D.hand || f.sub : f.head, lines = () => { g.font = fam.replace("$", s + "px"); const out = []; for (const par of String(t).split("\n")) { let l = ""; for (const wd of par.split(" ")) { const n = l ? l + " " + wd : wd; if (g.measureText(n).width > w && l) { out.push(l); l = wd; } else l = n; } out.push(l); } return out; };
      let ls = lines(); while (s > 20 && (ls.length * s * lh > max || (o.max && ls.length > o.max) || ls.some((l) => g.measureText(l).width > w))) { s -= 2; ls = lines(); }
      g.save(); g.fillStyle = p[o.color || "deep"] || o.color; g.textAlign = o.align || "left"; g.textBaseline = "alphabetic"; g.letterSpacing = "0px"; const ax = o.align === "center" ? x + w / 2 : o.align === "right" ? x + w : x; let yy = y + s * .8; if (o.mid) yy = y + (o.h - ls.length * s * lh) / 2 + s * (lh / 2 + .345); if (o.bottom) yy = y - (ls.length - 1) * s * lh - s * .16; if (o.rot) { const cx = o.mid ? x + w / 2 : ax, cy = o.mid ? y + o.h / 2 : yy; g.translate(cx, cy); g.rotate(o.rot * Math.PI / 180); g.translate(-cx, -cy); }
      if (o.shadow) { g.shadowColor = "rgba(28,6,10,.55)"; g.shadowBlur = 22; } ls.forEach((l, i) => g.fillText(l, ax, yy + i * s * lh)); g.restore(); return o.bottom ? y : y + ls.length * s * lh;
    } };
  sl.draw(c);
}

const slides = () => set().slides, high = () => (S.story ? 1920 : 1350);
function draw() { paint($("cv"), slides()[S.i], high(), true); $("cv").setAttribute("aria-label", slides()[S.i].name + ", preview"); }
let tq = 0; const strip = () => { cancelAnimationFrame(tq); tq = requestAnimationFrame(() => slides().forEach((sl, i) => { const b = document.createElement("canvas"), t = thumbs[i]; if (!t) return; paint(b, sl, high()); t.width = 270; t.height = high() / 4; const x = t.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, t.width, t.height); })); };
const el = (t, a = {}, ...k) => { const e = Object.assign(document.createElement(t), a); e.append(...k); return e; };

function panel() {
  draw(); const sl = slides()[S.i]; $("name").textContent = sl.name; $("why").textContent = sl.why || "";
  $("words").replaceChildren(...fields.map((f, i) => { const id = "w" + i, inp = el(f.long ? "textarea" : "input", { id, value: S.text[f.k] ?? f.def }); if (f.long) inp.rows = 3; let first = true; inp.addEventListener("input", () => { if (first) { mark(); first = false; } S.text[f.k] = inp.value; keep(); draw(); strip(); }); return el("div", { className: "f" }, el("label", { htmlFor: id, textContent: f.label }), inp); }));
  $("nowords").hidden = fields.length > 0;
  $("pics").replaceChildren(...slots.map((s, i) => { const has = !!imgs[s.k], b = el("button", { type: "button", className: "tap" + (sel === s.k ? " on" : ""), textContent: (has ? "Change" : "Add") + " photo" + (slots.length > 1 ? " " + (i + 1) : "") }); b.addEventListener("click", () => { pick(s.k); one.click(); }); return b; }));
  tune();
}
function tune() { const im = sel && imgs[sel]; $("tune").hidden = !im; if (im) $("zoom").value = (S.pos[sel]?.z || 1) * 100; }
const pick = (k) => { sel = k; panel(); };
function build() {
  const s = set(); if (S.i >= s.slides.length) S.i = 0;
  $("sets").replaceChildren(...D.sets.map((x) => { const b = el("button", { type: "button", textContent: x.name }); b.setAttribute("aria-pressed", x.id === s.id); b.addEventListener("click", () => { S.set = x.id; S.i = 0; S.tone = 0; S.colors = null; if (x.font != null) S.font = x.font; sel = null; keep(); build(); }); return b; })); $("sets").hidden = D.sets.length < 2;
  thumbs = []; $("strip").replaceChildren(...s.slides.map((sl, i) => { const c = el("canvas"), b = el("button", { type: "button" }, c, el("span", { textContent: sl.name })); thumbs.push(c); b.setAttribute("aria-current", i === S.i); b.addEventListener("click", () => { S.i = i; sel = null; keep(); mk(); panel(); }); return b; }));
  $("tones").replaceChildren(...s.tones.map((t, i) => { const b = el("button", { type: "button", title: t.name }); b.setAttribute("aria-label", t.name); b.setAttribute("aria-pressed", !S.colors && i === S.tone); if (D.named) Themes.chip(b, t); else b.style.background = `linear-gradient(90deg,${t.deep} 0 34%,${t.soft} 34% 67%,${t.paper} 67%)`; b.addEventListener("click", () => { mark(); S.tone = i; S.colors = null; keep(); build(); }); return b; }));
  for (const k of ["deep", "soft", "paper"]) $("c-" + k).value = pal()[k]; if ($("c-own")) $("c-own").value = pal().soft;
  $("fonts").replaceChildren(...D.fonts.map((f, i) => { const b = el("button", { type: "button", textContent: f.name }); b.style.font = f.head.replace("$", "19px"); b.setAttribute("aria-pressed", i === S.font); b.addEventListener("click", () => { mark(); S.font = i; keep(); build(); }); return b; }));
  $("size").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", (b.value === "story") === S.story)); $("brand").value = S.brand; $("cap").value = s.caption; panel(); strip();
}
const mk = () => $("strip").querySelectorAll("button").forEach((b, i) => { b.setAttribute("aria-current", i === S.i); if (i === S.i) $("strip").scrollTo({ left: b.offsetLeft - 60, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); });
const step = (n) => { S.i = (S.i + n + slides().length) % slides().length; sel = null; keep(); mk(); panel(); };
const say = (t) => { $("msg").textContent = t; };

/* photos: one spot, or a whole dump at once */
const one = $("one"), many = $("many");
async function fill(k, file) { try { imgs[k] = await decode(file); delete S.pos[k]; put(k, file); return true; } catch { return false; } }
one.addEventListener("change", async () => { const f = one.files[0]; one.value = ""; if (!f) return; say((await fill(sel, f)) ? "Photo added. Drag it to move it." : "That photo couldn’t be opened. Try a JPG or PNG."); keep(); panel(); strip(); });
async function dump(files) { const all = []; slides().forEach((sl) => { const n = slots; paint(document.createElement("canvas"), sl, high(), true); slots.forEach((s) => all.push(s.k)); slots = n; }); const list = [...files]; let ok = 0; const open = all.filter((k) => !imgs[k]), spots = open.length ? open : all; say("Placing your photos…"); for (let i = 0; i < Math.min(list.length, spots.length); i++) if (await fill(spots[i], list[i])) ok++; keep(); panel(); strip(); say(ok ? `${ok} ${ok === 1 ? "photo" : "photos"} placed.${list.length > spots.length ? ` This set holds ${all.length}.` : ""}` : "Those photos couldn’t be opened. Try JPG or PNG."); }
many.addEventListener("change", () => { const f = [...many.files]; many.value = ""; if (f.length) dump(f); });
addEventListener("dragover", (e) => e.preventDefault()); addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files || [])].filter((x) => x.type.startsWith("image/")); if (f.length) dump(f); });
$("zoom").addEventListener("input", () => { S.pos[sel] = { x: .5, y: .5, ...S.pos[sel], z: $("zoom").value / 100 }; keep(); draw(); strip(); });
$("drop").addEventListener("click", () => { delete imgs[sel]; delete S.pos[sel]; put(sel, null); keep(); panel(); strip(); });

/* tap a photo to choose it, drag to move it, swipe elsewhere to change slide */
{ const cv = $("cv"); let d = null; const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * high() / r.height]; };
  cv.addEventListener("pointerdown", (e) => { const [x, y] = at(e), h = [...hits].reverse().find((h) => x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.h); d = { x, y, h, was: sel, q: h && { x: .5, y: .5, ...S.pos[h.k] }, moved: false }; if (h && imgs[h.k]) { try { cv.setPointerCapture(e.pointerId); } catch {} } });
  cv.addEventListener("pointermove", (e) => { if (!d) return; const [x, y] = at(e); if (Math.hypot(x - d.x, y - d.y) > 14) d.moved = true; if (d.moved && d.h && imgs[d.h.k] && d.was === d.h.k) { const im = imgs[d.h.k], iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, z = Math.max(d.h.w / iw, d.h.h / ih) * (d.q.z || 1), ex = iw * z - d.h.w, ey = ih * z - d.h.h, cl = (v) => Math.min(1, Math.max(0, v)); S.pos[d.h.k] = { ...d.q, x: ex > 1 ? cl(d.q.x - (x - d.x) / ex) : .5, y: ey > 1 ? cl(d.q.y - (y - d.y) / ey) : .5 }; draw(); } });
  cv.addEventListener("pointerup", (e) => { if (!d) return; const [x] = at(e), k = d; d = null; if (k.moved) { if (k.h && k.was === k.h.k && imgs[k.h.k]) { keep(); strip(); } else if (Math.abs(x - k.x) > 160) step(x < k.x ? 1 : -1); return; } if (k.h) { const again = k.was === k.h.k; pick(k.h.k); if (!imgs[k.h.k] || again) one.click(); } else { sel = null; panel(); } });
  cv.addEventListener("pointercancel", () => { d = null; });
  cv.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }); }
$("prev").addEventListener("click", () => step(-1)); $("next").addEventListener("click", () => step(1));
$("undo").addEventListener("click", () => { const p = past.pop(); if (!p) return; S = JSON.parse(p); keep(); build(); $("undo").disabled = !past.length; });
let bf = true; $("brand").addEventListener("input", () => { if (bf) { mark(); bf = false; } S.brand = $("brand").value; keep(); draw(); strip(); }); $("brand").addEventListener("blur", () => { bf = true; });
for (const k of ["deep", "soft", "paper"]) $("c-" + k).addEventListener("input", (e) => { S.colors = { ...pal(), name: "Yours", [k]: e.target.value }; keep(); $("tones").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", false)); draw(); strip(); });
if (D.named) for (const k of ["deep", "soft", "paper"]) $("c-" + k).addEventListener("change", () => say(Themes.close(pal())));
$("c-own")?.addEventListener("pointerdown", mark); $("c-own")?.addEventListener("input", (e) => { S.colors = Themes.from(e.target.value); keep(); for (const k of ["deep", "soft", "paper"]) $("c-" + k).value = S.colors[k]; $("tones").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", false)); draw(); strip(); });
$("size").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { S.story = b.value === "story"; keep(); build(); } });
$("copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("cap").value); say("Caption copied."); } catch { $("cap").select(); say("Select the caption and copy it."); } });

/* saving: PNG files at full size */
const file = (i) => `${D.key}-${set().id}-${S.story ? "story" : "post"}-${i + 1}.png`;
const jpg = (sl) => new Promise((ok) => { const c = document.createElement("canvas"), k = sel; sel = null; paint(c, sl, high()); sel = k; c.toBlob(ok, "image/jpeg", .93); });
const phone = matchMedia("(pointer:coarse)").matches; let ready = null;
const down = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
const make = async (idx) => { const out = []; for (const i of idx) out.push(new File([await jpg(slides()[i])], file(i).replace("png", "jpg"), { type: "image/jpeg" })); return out; };
function show(files) { const d = $("sheet"); $("sheetpics").replaceChildren(...files.map((f, i) => el("img", { src: URL.createObjectURL(f), alt: "Slide " + (i + 1) }))); d.showModal ? d.showModal() : d.setAttribute("open", ""); }
async function share(files, btn) { try { await navigator.share({ files }); say("Done. Look in your photos."); ready = null; } catch (e) { if (e.name === "AbortError") { say(""); ready = null; } else if (e.name === "NotAllowedError" && ready !== files) { ready = files; say("Your slides are ready. Tap save once more."); } else { ready = null; show(files); } } }
async function save(idx) { const sig = JSON.stringify([idx, S]); if (ready && ready.sig === sig) return share(ready); ready = null; say("Getting your slides ready…"); let f; try { f = await make(idx); } catch { say("Something went wrong. Please try again."); return; } f.sig = sig;
  if (phone) { if (navigator.canShare?.({ files: f })) return share(f); say(""); return show(f); }
  try { if (f.length === 1) down(f[0], f[0].name); else { const z = new JSZip(); f.forEach((x) => z.file(x.name, x)); down(await z.generateAsync({ type: "blob" }), `${D.key}-${set().id}.zip`); } say("Saved to your downloads."); } catch { show(f); say(""); } }
$("save").hidden = $("all").hidden = false; if (phone) $("all").textContent = "Save all to my photos";
$("all").addEventListener("click", () => save(slides().map((_, i) => i))); $("save").addEventListener("click", () => save([S.i]));
$("open").addEventListener("click", async () => { say("Getting your slides ready…"); show(await make(slides().map((_, i) => i))); say(""); }); $("shut").addEventListener("click", () => $("sheet").close());

/* start */
(async () => { build(); await Promise.all(Object.entries(window.SAMPLES).map(async ([k, u]) => { const im = new Image(); im.src = u; try { await im.decode(); samples[k] = im; } catch {} })); build(); const fams = [...D.fonts.flatMap((f) => [f.head, f.sub]), D.hand].filter(Boolean); const soon = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]); await soon(Promise.allSettled(fams.map((f) => document.fonts.load(f.replace("$", "40px"), "Aañ"))), 6000); build();
  const d = await soon(dbp, 3000); if (d) await new Promise((ok) => { const s = d.transaction("p").objectStore("p"), r = s.getAllKeys(), v = s.getAll(); v.onsuccess = async () => { for (let i = 0; i < v.result.length; i++) try { imgs[r.result[i]] = await decode(v.result[i]); } catch {} ok(); }; v.onerror = ok; }); build(); window.ready = true; })();
document.fonts.addEventListener("loadingdone", () => { draw(); strip(); });
window.kitPaint = (setId, i, story) => { S.set = setId; S.font = set().font ?? 0; S.story = story; const c = document.createElement("canvas"); paint(c, slides()[i], high()); return c.toDataURL("image/jpeg", .9); };
}
