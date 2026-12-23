// Cres's page tips: every page exists, every tip is in both languages, short, and without emoji.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import vm from "node:vm";
const root = new URL("..", import.meta.url), window = {}; vm.runInNewContext(fs.readFileSync(new URL("js/cb-cres-tips.js", root), "utf8"), { window });
const T = window.cbCresTips;
test("tips point at real pages", () => { for (const set of [T.client, T.studio]) for (const p of Object.keys(set)) assert.ok(fs.existsSync(new URL("." + p + (p.endsWith("/") ? "index.html" : ""), root)), p); });
test("tips are in both languages, short, no emoji", () => { for (const set of [T.client, T.studio]) for (const [p, l] of Object.entries(set)) { assert.ok(l.length, p); for (const t of l) { assert.equal(t.length, 2, p); for (const s of t) { assert.ok(s.length > 30 && s.length < 170, `${p}: ${s.length}`); assert.doesNotMatch(s, /\p{Extended_Pictographic}/u); } } } });
test("clients never get studio tips", () => { assert.equal(T.for("/desk/clients.html", true).length, 0); assert.equal(T.for("/calendar/index.html", true), T.client["/calendar/"]); assert.equal(T.for("/calendar/index.html", false), T.studio["/calendar/"]); assert.equal(T.for("/nowhere", true).length, 0); });
