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
  assert.match(c, /\.a\{background:var\(--tf-accent,#000\);color:var\(--b-on-accent\)\}/); assert.match(c, /\.b\{background:var\(--tf-card\);border:1px solid var\(--tf-line\)\}/);
  assert.doesNotMatch(c, /font-weight:400/); assert.match(c, /\.d\{background:#fff;color:#111\}/); });
test("the sections themselves stay in the Workshop", () => { assert.match(sec, /\/workshop\/api\/web-builder\/sections/); assert.doesNotMatch(sec + page, /<section class="tfx-/); });
