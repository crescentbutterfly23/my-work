// Drawers in the Workshop's 3D tour: a click on one opens it, a drag or a click elsewhere is left to the tour
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import vm from "node:vm";
const SRC = fs.readFileSync(new URL("../js/cb-tour-open.js", import.meta.url), "utf8");

class V { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } clone() { return new V(this.x, this.y, this.z); } sub(o) { this.x -= o.x; this.y -= o.y; this.z -= o.z; return this; } normalize() { return this; } unproject() { return this; } set(x, y, z) { Object.assign(this, { x, y, z }); return this; } setFromMatrixPosition() { return this; }
  lerpVectors(a, b, t) { for (const k of ["x", "y", "z"]) this[k] = a[k] + (b[k] - a[k]) * t; return this; } }
function world(extra = {}) {
  const on = {}, log = []; let clock = 0; const frames = [];
  class Ev { constructor(type, o = {}) { Object.assign(this, { type, button: 0, buttons: 0, pointerId: 1, isTrusted: false }, o); } stopImmediatePropagation() { this.stopped = true; } }
  class HTMLCanvasElement { style = { cursor: "grab" }; title = ""; getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; } removeAttribute() { this.title = ""; } dispatchEvent(e) { e.target = this; send(e); } }
  const send = (e) => { for (const f of [...(on[e.type] || [])]) { if (e.stopped) break; f(e); } if (!e.stopped) log.push(e); return e; };
  const canvas = new HTMLCanvasElement(); const g = { EventTarget, WeakRef, WeakMap, Set, Math, Array, Infinity, HTMLCanvasElement, PointerEvent: Ev, performance: { now: () => clock }, matchMedia: () => ({ matches: false }), requestAnimationFrame: (f) => frames.push(f), setTimeout: () => 1, clearTimeout() {}, removeEventListener() {}, addEventListener: (t, f) => (on[t] ||= []).push(f), ...extra };
  g.window = g; g.dispatchEvent = (e) => { e.target = g; send(e); }; vm.runInNewContext(SRC, g);
  const mk = (o) => ({ userData: {}, visible: true, children: [], parent: null, position: new V(), rotation: new V(), scale: new V(1, 1, 1), traverse(f) { f(this); this.children.forEach((c) => c.traverse(f)); }, updateMatrixWorld() {}, traverseVisible(f) { f(this); this.children.forEach((c) => c.traverseVisible(f)); }, add(...c) { c.forEach((x) => { x.parent = this; this.children.push(x); }); return this; }, ...o });
  const mesh = (distance, o = {}) => mk({ isMesh: true, material: {}, raycast(r, hits) { if (distance !== null && distance < r.far) hits.push({ distance, object: this }); }, ...o });
  const scene = mk({ isScene: true, onBeforeRender() {} }), front = mesh(3), drawer = mk({ userData: { open: [0, 0, 0.33], label: "A brand" } }).add(front);
  g.__THREE_DEVTOOLS__.dispatchEvent(Object.assign(new Event("observe"), { detail: scene })); scene.add(drawer);
  scene.onBeforeRender({ domElement: canvas, shadowMap: {} }, scene, { isPerspectiveCamera: true, position: new V(), matrixWorld: {} }, null);
  const click = (x2 = 50) => { send(new Ev("pointerdown", { target: canvas, clientX: 50, clientY: 50 })); if (x2 !== 50) send(new Ev("pointermove", { target: canvas, clientX: x2, clientY: 50, buttons: 1, isTrusted: true })); return send(new Ev("pointerup", { target: canvas, clientX: x2, clientY: 50 })); };
  const run = () => { for (let i = 0; i < 99 && frames.length; i++) { clock += 50; frames.shift()(); } };
  const box = () => { const lid = mk({ userData: { swing: [0, 0, -1.6] } }); drawer.userData = { open: [-0.4, -0.1, 0], path: [-0.4, 0, 0, -0.4, -0.1, 0], label: "ribbon" }; drawer.add(lid); return lid; };
  const step = () => { clock += 50; frames.shift()(); return frames.length; };
  const draw = (ms = 0) => { clock += ms; scene.onBeforeRender({ domElement: canvas, shadowMap: {} }, scene, { isPerspectiveCamera: true, position: new V(), matrixWorld: {} }, null); };
  return { canvas, draw, scene, drawer, mesh, mk, click, run, log, g, box, step };
}

test("a click opens the drawer, the next one shuts it, and the tour doesn't walk there", () => {
  const w = world(), up = w.click(); w.run(); assert.ok(up.stopped); assert.equal(w.drawer.position.z, 0.33);
  assert.ok(w.log.some((e) => e.type === "pointerup" && e.target === w.g), "the tour is told the button was let go"); w.click(); w.run(); assert.equal(w.drawer.position.z, 0); });
test("clicked again on its way out, it goes back to where it started", () => { const w = world(); w.click(); w.click(); w.run(); assert.equal(w.drawer.position.z, 0); });
test("looking around by dragging over a drawer doesn't open it", () => { const w = world(), up = w.click(80); w.run(); assert.ok(!up.stopped); assert.equal(w.drawer.position.z, 0); });
test("something standing in front of it keeps it shut, but see-through markers don't", () => {
  const a = world(); a.scene.add(a.mesh(2)); assert.ok(!a.click().stopped); const b = world(); b.scene.add(b.mesh(2, { material: { transparent: true } })); assert.ok(b.click().stopped);
  const c = world(); c.scene.add(c.mesh(2, { isSkinnedMesh: true })); assert.ok(c.click().stopped, "nor does a person"); });
test("a box comes out before it goes down, its lid opens last, and it all goes back the same way", () => {
  const w = world(), lid = w.box(), p = w.drawer.position, ok = () => { if (p.y < 0) assert.ok(Math.abs(p.x + 0.4) < 1e-9, "clear of the shelf before it goes down"); if (lid.rotation.z < 0) assert.ok(Math.abs(p.y + 0.1) < 1e-9, "on the floor before the lid opens"); };
  w.click(); while (w.step()) ok(); ok(); assert.deepEqual([p.x, p.y, lid.rotation.z].map((v) => +v.toFixed(6)), [-0.4, -0.1, -1.6]);
  w.click(); while (w.step()) ok(); assert.deepEqual([p.x, p.y, lid.rotation.z].map((v) => +v.toFixed(6) + 0), [0, 0, 0]); });
test("a box sent back halfway retraces its steps", () => {
  const w = world(); w.box(); const p = w.drawer.position; w.click(); for (let i = 0; i < 12; i++) w.step(); const was = { ...p }; assert.ok(was.y < 0 && was.y > -0.1);
  w.click(); w.step(); assert.ok(Math.abs(p.y - was.y) < 0.05, "no jump"); w.run(); assert.deepEqual([p.x, p.y].map((v) => +v.toFixed(6) + 0), [0, 0]); });
test("a lamp's switch steps every piece of it on to the next look, with a light of its own, and back", () => {
  const w = world(), on = w.mk({ userData: { group: "lamp", state: 1, light: [2, 3], lightAt: [0, 1, 0] }, scale: new V(0, 0, 0) }), other = w.mk({ userData: { group: "screen", state: 1 }, scale: new V(0, 0, 0) });
  const bulb = w.mk({ isPointLight: true, intensity: 9, castShadow: true }); bulb.clone = () => w.mk({ isPointLight: true, intensity: 9, castShadow: true }); w.scene.add(on, other, bulb); w.drawer.userData = { tap: "lamp", group: "lamp", n: 2, label: "Lamp" };
  assert.ok(w.click().stopped); assert.equal(on.scale.x, 1); assert.equal(other.scale.x, 0, "nothing else changes"); const l = on.children[0]; assert.deepEqual([l.intensity, l.distance, l.castShadow, l.visible, l.position.y], [2, 3, false, true, 1]); assert.equal(bulb.intensity, 9);
  w.click(); assert.equal(on.scale.x, 0); assert.equal(l.visible, false); w.click(); assert.equal(on.children.length, 1, "one light, used again"); assert.equal(l.visible, true); });
test("a look that isn't there can't be clicked", () => { const w = world(); w.drawer.userData = { tap: "lamp", state: 1 }; w.drawer.scale.set(0, 0, 0); assert.ok(!w.click().stopped); });
test("a toy squashes and comes back to its own shape", () => {
  const w = world(); w.drawer.userData = { tap: "hug:cres", label: "Cres" }; w.click(); let low = 1; while (w.step()) low = Math.min(low, w.drawer.scale.y); assert.ok(low < 0.9 && low > 0.6, String(low)); assert.ok(Math.abs(w.drawer.scale.y - 1) < 1e-6); assert.equal(w.drawer.position.z, 0); });
test("the chair rolls back before it turns, comes home, and stays put when somebody sits in it", () => {
  const chair = () => { const w = world(), at = (x, z) => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1] }), room = w.mk({ matrixWorld: at(0, 0) }), top = w.mk({ userData: { turns: 1 } }); w.scene.children.length = 0; w.drawer.userData = { tap: "spin", back: [0, 0, 0.3] }; w.drawer.matrixWorld = at(1, -2); w.drawer.children[0].matrixWorld = at(1, -2); w.drawer.add(top); w.scene.add(room.add(w.drawer)); return { w, top, at }; };
  const { w, top } = chair(); w.click(); let far = 0, turned = 0; while (w.step()) { far = Math.max(far, w.drawer.position.z); turned = Math.max(turned, top.rotation.y); if (top.rotation.y > 0.2 && top.rotation.y < 6) assert.ok(w.drawer.position.z > 0.25, "clear of the desk while it turns"); }
  assert.ok(far > 0.299 && turned > 6.2); assert.equal(w.drawer.position.z, 0); assert.equal(top.rotation.y, 0);
  const s = chair(), nat = s.w.mk({ matrixWorld: s.at(1.1, -2.1) }).add(s.w.mk({ isMesh: true, material: {}, raycast() {}, matrixWorld: s.at(1.1, -2.1) })); s.w.scene.add(nat); s.w.click(); s.w.run(); assert.equal(s.top.rotation.y, 0); assert.equal(s.w.drawer.position.z, 0); });
test("a person from the Furnish panel gets a switch that hides and shows them, kept on this device; nothing else does", async () => {
  const kept = {}, el = (tag) => ({ tag, kids: [], dataset: {}, style: {}, attrs: {}, append(...k) { this.kids.push(...k); }, setAttribute(k, v) { this.attrs[k] = v; }, querySelectorAll() { return this.kids.filter((k) => k.tag === "button"); }, querySelector() { return this.kids.find((k) => k.className === "cb-folk") || null; } });
  const extra = { location: { hash: "#/file/f_abc" }, localStorage: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, getComputedStyle: () => ({ position: "relative" }), document: { createElement: el }, JSON, String, Map, fetch: async () => ({ json: async () => ({ event: { items: [{ id: "i1", name: "Natalie, at the computer" }] } }) }) };
  const put = (w) => { const body = w.mesh(null, { isSkinnedMesh: true, userData: { itemId: "i1" } }), who = w.mk({ userData: { itemId: "i1" } }).add(body), table = w.mk({ userData: { itemId: "i2" } }).add(w.mesh(null, { userData: { itemId: "i2" } })); w.scene.add(who, table); w.canvas.parentElement = el("div"); return { who, table, buttons: () => w.canvas.parentElement.querySelector()?.querySelectorAll() || [] }; };
  const w = world(extra), a = put(w); w.draw(1000); await new Promise((r) => setTimeout(r, 5)); w.draw(1000); assert.equal(a.buttons().length, 1); const b = a.buttons()[0]; assert.equal(b.kids[0], "Natalie"); assert.equal(b.attrs["aria-checked"], "true");
  b.onclick(); w.draw(); assert.equal(a.who.visible, false); assert.equal(a.table.visible, true); assert.equal(b.attrs["aria-checked"], "false"); a.who.visible = true; w.draw(10); assert.equal(a.who.visible, false, "stays hidden when the Workshop draws them again");
  const later = world(extra), c = put(later); later.draw(1000); assert.equal(c.who.visible, false, "still hidden next time"); b.onclick(); w.draw(); assert.equal(a.who.visible, true); assert.equal(kept["cb-tour-hidden"], "[]"); });
test("a room with nothing that opens is left alone", () => { const w = world(); w.scene.children.length = 0; assert.ok(!w.click().stopped); });
test("the Workshop page gets it, ahead of its own script", () => { const s = fs.readFileSync(new URL("../worker/index.js", import.meta.url), "utf8"); assert.match(s, /<script src="\/js\/cb-tour-open\.js\?v=\d+"><\/script>/); });
