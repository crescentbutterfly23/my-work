// Web builder: Workshop sections keep the script and styles they need, once per page, in the brand's own colors.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
const page = fs.readFileSync(new URL("../desk/builder.html", import.meta.url), "utf8"), sec = fs.readFileSync(new URL("../js/cb-wssections.js", import.meta.url), "utf8");
const cut = (s, from, to) => { const i = s.indexOf(from); assert.ok(i >= 0, "not found: " + from); return s.slice(i, s.indexOf(to, i)); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");

const blockJs = (site, header) => new Function("headerOf", "esc", cut(page, "const blockJs =", "/* ---------- document for the canvas") + "return blockJs;")(() => header, esc)(site);
const cssFor = new Function(cut(sec, "const LOOK =", "const T = ") + "return cssFor;")();

test("a script used by several sections goes on the page once", () => {
  const j = { k: "motion", js: "one()" }, h = blockJs({ blocks: [{ js: [j] }, { js: [j, { k: "gallery", js: "two()" }] }, {}] });
  assert.equal(h.match(/data-ws-js="motion"/g).length, 1); assert.equal(h.match(/<script /g).length, 2); });
test("a script can't end its own tag early", () => { const h = blockJs({ blocks: [{ js: [{ k: "a", js: 'x="</script><b>"' }] }] }); assert.equal(h.match(/<\/script>/g).length, 1); });
test("the shared header's scripts come along, and a page without sections gets none", () => {
  const head = { blocks: [{ js: [{ k: "header-shrink", js: "h()" }] }] };
  assert.match(blockJs({ blocks: [{ shared: "header" }] }, head), /header-shrink/); assert.equal(blockJs({ blocks: [{}, {}] }, head), ""); });
test("sections use the brand's colors and heading weight", () => {
  const c = cssFor("x", ".a{background:var(--tf-accent,#000);color:#fff}.b{background:#fff;border:1px solid rgba(18,17,15,.1)}.c{font-family:var(--tf-font-heading,serif);font-weight:400;font-size:2rem}.d{background:#fff;color:#111}");
  assert.match(c, /\.a\{background:var\(--b-accent-fill,var\(--b-accent\)\);color:var\(--b-on-accent\)\}/); assert.match(c, /\.b\{background:var\(--tf-card\);border:1px solid var\(--tf-line\)\}/);
  assert.doesNotMatch(c, /font-weight:400/); assert.match(c, /\.d\{background:#fff;color:#111\}/); });
test("the sections themselves stay in the Workshop", () => { assert.match(sec, /\/workshop\/api\/web-builder\/sections/); assert.doesNotMatch(sec + page, /<section class="tfx-/); });
test("words on the accent are readable, and an accent that already is stays as it is", () => {
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const fill = new Function("con", cut(page, "const fillOf =", "const varsCss =") + "return fillOf;")(con);
  for (const [accent, onAccent] of [["#b8762a", "#ffffff"], ["#a96c3a", "#ffffff"], ["#8a8a2a", "#181716"]]) assert.ok(con(onAccent, fill({ accent, onAccent })) >= 4.5, accent);
  assert.equal(fill({ accent: "#0b1a8c", onAccent: "#ffffff" }), "#0b1a8c"); assert.equal(fill({ accent: "red", onAccent: "#fff" }), "red"); });
test("a page made in the Workshop doesn't bring along fonts the builder already loads, or huge ones", () => {
  const keep = new Function(cut(page, "const keepFaces =", "const wsRuntimes =") + "return keepFaces;")(), f = (n, len = 10) => `@font-face{font-family:"${n}";src:url(data:font/woff2;base64,${"A".repeat(len)})}`;
  const out = keep(f("Rubik") + f("Mine") + f("Other") + f("Big", 160000) + ".a{color:red}", { fonts: ["rubik"], custom: [{ family: "Mine" }] });
  assert.equal(out, f("Other") + ".a{color:red}"); });
test("a page made in the Workshop is joined to one builder page, never copied twice", () => { const f = cut(page, "async function newFromWorkshop", "const keepFaces"); assert.match(f, /x\.ws\.id === m\.file/); assert.match(f, /ws: \{ id: m\.file/); });
