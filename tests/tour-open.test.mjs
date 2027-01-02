// Drawers in the Workshop's 3D tour: a click on one opens it, a drag or a click elsewhere is left to the tour
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import vm from "node:vm";
const SRC = fs.readFileSync(new URL("../js/cb-tour-open.js", import.meta.url), "utf8");

class V { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } clone() { return new V(this.x, this.y, this.z); } sub(o) { this.x -= o.x; this.y -= o.y; this.z -= o.z; return this; } normalize() { return this; } unproject() { return this; } setFromMatrixPosition() { return this; }
  lerpVectors(a, b, t) { for (const k of ["x", "y", "z"]) this[k] = a[k] + (b[k] - a[k]) * t; return this; } }
function world() {
  const on = {}, log = []; let clock = 0; const frames = [];
  class Ev { constructor(type, o = {}) { Object.assign(this, { type, button: 0, buttons: 0, pointerId: 1, isTrusted: false }, o); } stopImmediatePropagation() { this.stopped = true; } }
  class HTMLCanvasElement { style = { cursor: "grab" }; title = ""; getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; } removeAttribute() { this.title = ""; } dispatchEvent(e) { e.target = this; send(e); } }
  const send = (e) => { for (const f of [...(on[e.type] || [])]) { if (e.stopped) break; f(e); } if (!e.stopped) log.push(e); return e; };
  const canvas = new HTMLCanvasElement(); const g = { EventTarget, WeakRef, WeakMap, Set, Math, Array, Infinity, HTMLCanvasElement, PointerEvent: Ev, performance: { now: () => clock }, matchMedia: () => ({ matches: false }), requestAnimationFrame: (f) => frames.push(f), setTimeout: () => 1, clearTimeout() {}, removeEventListener() {}, addEventListener: (t, f) => (on[t] ||= []).push(f) };
  g.window = g; g.dispatchEvent = (e) => { e.target = g; send(e); }; vm.runInNewContext(SRC, g);
  const mk = (o) => ({ userData: {}, visible: true, children: [], parent: null, position: new V(), rotation: new V(), updateMatrixWorld() {}, traverseVisible(f) { f(this); this.children.forEach((c) => c.traverseVisible(f)); }, add(...c) { c.forEach((x) => { x.parent = this; this.children.push(x); }); return this; }, ...o });
  const mesh = (distance, o = {}) => mk({ isMesh: true, material: {}, raycast(r, hits) { if (distance !== null && distance < r.far) hits.push({ distance, object: this }); }, ...o });
  const scene = mk({ isScene: true, onBeforeRender() {} }), front = mesh(3), drawer = mk({ userData: { open: [0, 0, 0.33], label: "A brand" } }).add(front);
  g.__THREE_DEVTOOLS__.dispatchEvent(Object.assign(new Event("observe"), { detail: scene })); scene.add(drawer);
  scene.onBeforeRender({ domElement: canvas, shadowMap: {} }, scene, { isPerspectiveCamera: true, position: new V(), matrixWorld: {} }, null);
  const click = (x2 = 50) => { send(new Ev("pointerdown", { target: canvas, clientX: 50, clientY: 50 })); if (x2 !== 50) send(new Ev("pointermove", { target: canvas, clientX: x2, clientY: 50, buttons: 1, isTrusted: true })); return send(new Ev("pointerup", { target: canvas, clientX: x2, clientY: 50 })); };
  const run = () => { for (let i = 0; i < 99 && frames.length; i++) { clock += 50; frames.shift()(); } };
  const box = () => { const lid = mk({ userData: { swing: [0, 0, -1.6] } }); drawer.userData = { open: [-0.4, -0.1, 0], path: [-0.4, 0, 0, -0.4, -0.1, 0], label: "ribbon" }; drawer.add(lid); return lid; };
  const step = () => { clock += 50; frames.shift()(); return frames.length; };
  return { scene, drawer, mesh, click, run, log, g, box, step };
}

test("a click opens the drawer, the next one shuts it, and the tour doesn't walk there", () => {
  const w = world(), up = w.click(); w.run(); assert.ok(up.stopped); assert.equal(w.drawer.position.z, 0.33);
  assert.ok(w.log.some((e) => e.type === "pointerup" && e.target === w.g), "the tour is told the button was let go"); w.click(); w.run(); assert.equal(w.drawer.position.z, 0); });
test("clicked again on its way out, it goes back to where it started", () => { const w = world(); w.click(); w.click(); w.run(); assert.equal(w.drawer.position.z, 0); });
test("looking around by dragging over a drawer doesn't open it", () => { const w = world(), up = w.click(80); w.run(); assert.ok(!up.stopped); assert.equal(w.drawer.position.z, 0); });
test("something standing in front of it keeps it shut, but see-through markers don't", () => {
  const a = world(); a.scene.add(a.mesh(2)); assert.ok(!a.click().stopped); const b = world(); b.scene.add(b.mesh(2, { material: { transparent: true } })); assert.ok(b.click().stopped); });
test("a box comes out before it goes down, its lid opens last, and it all goes back the same way", () => {
  const w = world(), lid = w.box(), p = w.drawer.position, ok = () => { if (p.y < 0) assert.ok(Math.abs(p.x + 0.4) < 1e-9, "clear of the shelf before it goes down"); if (lid.rotation.z < 0) assert.ok(Math.abs(p.y + 0.1) < 1e-9, "on the floor before the lid opens"); };
  w.click(); while (w.step()) ok(); ok(); assert.deepEqual([p.x, p.y, lid.rotation.z].map((v) => +v.toFixed(6)), [-0.4, -0.1, -1.6]);
  w.click(); while (w.step()) ok(); assert.deepEqual([p.x, p.y, lid.rotation.z].map((v) => +v.toFixed(6) + 0), [0, 0, 0]); });
test("a box sent back halfway retraces its steps", () => {
  const w = world(); w.box(); const p = w.drawer.position; w.click(); for (let i = 0; i < 12; i++) w.step(); const was = { ...p }; assert.ok(was.y < 0 && was.y > -0.1);
  w.click(); w.step(); assert.ok(Math.abs(p.y - was.y) < 0.05, "no jump"); w.run(); assert.deepEqual([p.x, p.y].map((v) => +v.toFixed(6) + 0), [0, 0]); });
test("a room with nothing that opens is left alone", () => { const w = world(); w.scene.children.length = 0; assert.ok(!w.click().stopped); });
test("the Workshop page gets it, ahead of its own script", () => { const s = fs.readFileSync(new URL("../worker/index.js", import.meta.url), "utf8"); assert.match(s, /<script src="\/js\/cb-tour-open\.js\?v=\d+"><\/script>/); });
