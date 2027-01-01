// The voice editor's sums (js/cb-voice.mjs), on made-up sound: a tone stands in for talking, near-silence for the pauses.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { pauses, splice, setPause, setPauses, trimEnds, evenOut, joinOn, wav, scriptWords, sayTime } from "../js/cb-voice.mjs";
const r = 48000, make = (...parts) => { const o = []; for (const [s, a] of parts) for (let i = 0, n = Math.round(s * r); i < n; i++) o.push(a ? a * Math.sin(i * 0.03) : 0.0002 * Math.sin(i * 1.7)); return Float32Array.from(o); };
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`), sec = (x) => x.length / r, gaps = (x) => pauses(x, r).filter((p) => !p.edge).map((p) => (p.b - p.a) / r);
const jump = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; }, rms = (x, a, b) => Math.sqrt(x.subarray(a * r, b * r).reduce((s, v) => s + v * v, 0) / ((b - a) * r));
const talk = make([0.8, 0], [1, 0.3], [0.5, 0], [1, 0.3], [0.9, 0], [1, 0.3], [1.5, 0]);
test("finds the pauses between words, and the quiet at each end", () => { const P = pauses(talk, r); assert.equal(P.length, 4); assert.deepEqual(P.map((p) => p.edge), [true, false, false, true]); near(gaps(talk)[0], 0.5); near(gaps(talk)[1], 0.9); });
test("one pause gets shorter or longer, the others stay", () => { const p = pauses(talk, r)[1]; for (const want of [0.2, 1.3]) { const o = setPause(talk, r, p, want); near(gaps(o)[0], want); near(gaps(o)[1], 0.9); near(sec(o), sec(talk) + want - 0.5); } });
test("all pauses at once", () => { const o = setPauses(talk, r, (s) => Math.min(s, 0.4)); gaps(o).forEach((g) => near(g, 0.4)); const l = setPauses(talk, r, (s) => s + 0.2); near(gaps(l)[0], 0.7); near(gaps(l)[1], 1.1); });
test("the ends are trimmed, the talking isn't", () => { const o = trimEnds(talk, r); near(sec(o), 0.12 + 1 + 0.5 + 1 + 0.9 + 1 + 0.3); near(sec(trimEnds(make([1, 0]), r)), 1); });
test("cutting a piece doesn't click", () => { const o = splice(talk, r, 1.2 * r, 1.5 * r); near(sec(o), sec(talk) - 0.3); const at = jump(o.subarray(1.18 * r, 1.22 * r)); assert.ok(at < 0.3 * 0.03 * 2, "a jump of " + at); });
test("volume: a quiet phrase comes up, nothing passes -1 dB, no sound is left silent", () => { const t = make([1, 0.3], [0.4, 0], [1, 0.18], [0.4, 0], [1, 0.3]), o = evenOut(t, r); near(rms(o, 0.2, 0.8) / rms(o, 1.6, 2.2), 1, 0.03); assert.ok(Math.max(...o.filter((_, i) => i % 7 === 0).map(Math.abs)) <= 0.892); assert.equal(o.length, t.length); });
test("joining two recordings leaves one pause between them", () => { const o = joinOn(make([1, 0.3], [2, 0]), make([2, 0], [1, 0.3]), r, 0.4); near(gaps(o)[0], 0.5, 0.03); });
test("nothing is changed in place", () => { const c = talk.slice(); setPauses(talk, r, () => 0.3); trimEnds(talk, r); evenOut(talk, r); joinOn(talk, talk, r); assert.deepEqual(talk, c); });
test("the WAV is 48 kHz, one channel, 24 bit, and reads back the same", () => { const b = wav(talk, r), d = new DataView(b); assert.equal(d.getUint32(24, true), 48000); assert.equal(d.getUint16(22, true), 1); assert.equal(d.getUint16(34, true), 24); assert.equal(d.getUint32(40, true), talk.length * 3); assert.equal(b.byteLength, d.getUint32(4, true) + 8);
  for (const i of [50000, 60001, 70002]) { const o = 44 + i * 3; let v = d.getUint8(o) | d.getUint8(o + 1) << 8 | d.getInt8(o + 2) << 16; near(v / 8388607, talk[i], 1e-6); } });
test("a Script Lab script: one version when beats and full script agree, both when they don't", () => {
  assert.deepEqual(scriptWords({ script: "One.  Two.", beats: [{ text: "One." }, { text: " Two. " }] }), [["Full script", "One.  Two."]]);
  assert.deepEqual(scriptWords({ script: "One. Two.", beats: [{ text: "One." }, { text: "Two, better." }] }), [["Beats", "One.\n\nTwo, better."], ["Full script", "One. Two."]]);
  assert.deepEqual(scriptWords({ script: "", beats: [{ text: "Hi." }, { text: "" }] }), [["Beats", "Hi."]]); assert.deepEqual(scriptWords({ script: " ", beats: [] }), []); assert.equal(sayTime("It’s a clue, not the final logo. Thank them. Yes."), 4); });
