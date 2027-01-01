/* Editing a voice recording: the sums behind desk/voice.html. Every function takes sound as one Float32Array and gives back a new one,
   so a step can be undone by keeping the old one. Nothing here speeds a voice up, slows it down or changes how it sounds. */
const db = (v) => 20 * Math.log10(Math.max(v, 1e-7)), amp = (d) => 10 ** (d / 20);

/* how loud each hundredth of a second is, in dB */
export function levels(x, r) { const n = Math.round(r / 100), out = new Float32Array(Math.ceil(x.length / n)); for (let i = 0; i < out.length; i++) { let s = 0, k = 0; for (let j = i * n; j < Math.min(x.length, (i + 1) * n); j++, k++) s += x[j] * x[j]; out[i] = db(Math.sqrt(s / Math.max(k, 1))); } return out; }
const quietLine = (L) => { const s = Float32Array.from(L).sort(); return Math.max(-62, s[Math.floor(s.length * 0.95)] - 35); };

/* the quiet stretches: {a, b} in samples, `edge` for the ones at the very start or end */
export function pauses(x, r, min = 0.15) {
  if (!x.length) return []; const L = levels(x, r), line = quietLine(L), n = Math.round(r / 100), out = [];
  for (let i = 0; i < L.length;) { if (L[i] >= line) { i++; continue; } let j = i; while (j < L.length && L[j] < line) j++; const a = i * n, b = Math.min(x.length, j * n); if ((b - a) / r >= min) out.push({ a, b, edge: a === 0 || b >= x.length }); i = j; }
  return out; }

/* take out a…b and put `mid` in its place, blending 5 thousandths of a second at each join so nothing clicks */
export function splice(x, r, a, b, mid = new Float32Array(0)) {
  a = Math.max(0, Math.min(x.length, Math.round(a))); b = Math.max(a, Math.min(x.length, Math.round(b)));
  const join = (p, q) => { const f = Math.min(Math.round(r * 0.005), p.length, q.length), o = new Float32Array(p.length + q.length - f); o.set(p); for (let i = 0; i < f; i++) { const t = (i + 1) / (f + 1); o[p.length - f + i] = p[p.length - f + i] * (1 - t) + q[i] * t; } o.set(q.subarray(f), p.length); return o; };
  const head = x.subarray(0, a), tail = x.subarray(b); return join(mid.length ? join(head, mid) : head, tail); }

/* more of the room's own quiet, played forwards then backwards, so a longer pause doesn't drop into dead silence */
function room(x, a, b, n) { const pad = Math.floor((b - a) * 0.25), s = x.subarray(a + pad, b - pad), o = new Float32Array(n); if (s.length < 64) return o; const p = 2 * (s.length - 1); for (let i = 0; i < n; i++) { const k = i % p; o[i] = s[k < s.length ? k : p - k]; } return o; }

export function setPause(x, r, p, seconds) { const want = Math.max(0, Math.round(seconds * r)), has = p.b - p.a, mid = Math.round((p.a + p.b) / 2), f = Math.round(r * 0.005);
  if (want < has) { const cut = has - want; return splice(x, r, mid - cut / 2, mid + cut / 2 - f); }
  return want > has ? splice(x, r, mid, mid, room(x, p.a, p.b, want - has + 2 * f)) : x; }
/* every pause between words: fn gets its length in seconds and says how long it should be */
export function setPauses(x, r, fn) { let o = x; for (const p of pauses(x, r).filter((p) => !p.edge).reverse()) o = setPause(o, r, p, fn((p.b - p.a) / r)); return o; }

export function trimEnds(x, r, lead = 0.12, tail = 0.3) { const P = pauses(x, r, 0.02); if (P.length === 1 && P[0].a === 0 && P[0].b >= x.length) return x; const s = P.find((p) => p.a === 0), e = P.find((p) => p.b >= x.length && p !== s);
  const a = s ? Math.max(0, s.b - Math.round(lead * r)) : 0, b = e ? Math.min(x.length, e.a + Math.round(tail * r)) : x.length, o = x.slice(a, b), f = Math.min(Math.round(r / 100), o.length >> 1); for (let i = 0; i < f; i++) { o[i] *= i / f; o[o.length - 1 - i] *= i / f; } return o; }

/* bring quiet phrases up and loud ones down (6 dB at most), then set the whole thing to a good level for a video, never past -1 dB */
export function evenOut(x, r, speech = -18) {
  const P = pauses(x, r, 0.15), L = levels(x, r), line = quietLine(L), n = Math.round(r / 100), phrases = []; let at = 0; for (const p of [...P, { a: x.length, b: x.length }]) { if (p.a > at) phrases.push({ a: at, b: p.a }); at = p.b; }
  const loud = (a, b) => { let s = 0, k = 0; for (let i = Math.floor(a / n); i < Math.min(L.length, Math.ceil(b / n)); i++) if (L[i] > line) { s += 10 ** (L[i] / 10); k++; } return k ? 10 * Math.log10(s / k) : null; };
  const H = phrases.map((p) => ({ ...p, d: loud(p.a, p.b) })).filter((p) => p.d !== null && p.b - p.a > r * 0.1); if (!H.length) return x;
  const mid = H.map((p) => p.d).sort((a, b) => a - b)[H.length >> 1], o = new Float32Array(x.length); H.forEach((p) => { p.g = Math.max(-6, Math.min(6, mid - p.d)); });
  let k = 0; for (let i = 0; i < x.length; i++) { while (k < H.length - 1 && i >= H[k + 1].a) k++; const c = H[k], q = H[k + 1]; const g = q && i > c.b ? c.g + (q.g - c.g) * (i - c.b) / Math.max(1, q.a - c.b) : c.g; o[i] = x[i] * amp(g); }
  let peak = 0; for (const v of o) peak = Math.max(peak, Math.abs(v)); const g = Math.min(amp(speech - mid), amp(-1) / Math.max(peak, 1e-7)); return o.map((v) => v * g); }

export function joinOn(x, y, r, gap = 0.4) { if (!x.length) return y.slice(); const p = trimEnds(x, r, 1e9, 0.05), q = trimEnds(y, r, 0.05, 1e9), o = new Float32Array(p.length + Math.round(gap * r) + q.length); o.set(p); o.set(q, o.length - q.length); return o; }

/* A Script Lab script as words to say. Its beats and its full script are edited apart, so when they differ both come back to choose from. */
export function scriptWords(s) { const beats = (s.beats || []).map((b) => String(b.text || "").trim()).filter(Boolean).join("\n\n"), full = String(s.script || "").trim(), flat = (t) => t.replace(/\s+/g, " "); return !beats || flat(beats) === flat(full) ? (full ? [["Full script", full]] : []) : full ? [["Beats", beats], ["Full script", full]] : [["Beats", beats]]; }
export const wordCount = (t) => (String(t).match(/[\p{L}\p{N}’'-]+/gu) || []).length, sayTime = (t) => Math.round(wordCount(t) / 2.5); // the studio's own pace, as in Script Lab

/* a WAV file: one channel, 24 bit */
export function wav(x, r) { const d = new DataView(new ArrayBuffer(44 + x.length * 3 + (x.length & 1))), t = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  t(0, "RIFF"); d.setUint32(4, d.byteLength - 8, true); t(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, r, true); d.setUint32(28, r * 3, true); d.setUint16(32, 3, true); d.setUint16(34, 24, true); t(36, "data"); d.setUint32(40, x.length * 3, true);
  for (let i = 0, o = 44; i < x.length; i++, o += 3) { const v = Math.round(Math.max(-1, Math.min(1, x[i])) * 8388607); d.setUint8(o, v & 255); d.setUint8(o + 1, (v >> 8) & 255); d.setUint8(o + 2, (v >> 16) & 255); } return d.buffer; }
