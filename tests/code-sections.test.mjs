// Web builder: code sections (js/cb-wscode.js) and the page check's reading, form and phone findings (js/cb-pagecheck.js).
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
const code = fs.readFileSync(new URL("../js/cb-wscode.js", import.meta.url), "utf8"), page = fs.readFileSync(new URL("../desk/builder.html", import.meta.url), "utf8"), chk = fs.readFileSync(new URL("../js/cb-pagecheck.js", import.meta.url), "utf8");
const { wrapJs, ownJs, checkCode, paintCode, carryMarks } = new Function(code.slice(code.indexOf("const wrapJs"), code.indexOf("const W = window.__wbHost")) + "return { wrapJs, ownJs, checkCode, paintCode, carryMarks };")();

test("a section's script runs once for each copy, with root set to that copy", () => {
  const seen = [], document = { querySelectorAll: (q) => (q === '[data-cbc="c1"]' ? ["one", "two"] : []) };
  new Function("document", "seen", wrapJs("c1", "seen.push(root) // the end"))(document, seen); assert.deepEqual(seen, ["one", "two"]); });
test("the script typed here is told apart from the Workshop's own", () => {
  assert.equal(ownJs({ js: [{ k: "motion", js: "x" }] }), null); assert.equal(ownJs({}), null); assert.equal(ownJs({ js: [{ k: "motion", js: "x" }, { k: "c-1", js: "y", src: "z" }] }).src, "z"); });
test("plain-word checks catch what breaks a section, and leave good code alone", () => {
  const t = (o) => checkCode(o).map((x) => x.text).join(" ");
  assert.match(t({ css: ".a{opacity:0}" }), /starts hidden/); assert.match(t({ css: ".a{width:100vw}" }), /100vw/); assert.match(t({ css: ".a{color:red" }), /missing 1 closing brace/); assert.match(t({ css: ".a{color:red}}" }), /too many/);
  assert.match(t({ html: '<script src="https://x.y/z.js"></script>' }), /another address/); assert.match(t({ html: "<script>a()</script>" }), /moves there/); assert.match(t({ js: "document.write('x')" }), /wipes the page/);
  assert.equal(t({ html: "<section><h2>Hi</h2></section>", css: "/* { */.a{opacity:.8}.a:hover{opacity:0}@media (prefers-reduced-motion:no-preference){.a{opacity:0}}@keyframes in{from{opacity:0}to{opacity:1}}", js: "root.click()" }), ""); });
test("coloring shows the code exactly as typed", () => {
  for (const [s, l] of [['<a href="x">Hi & <b>you</b></a><!-- open', "html"], [".a{color:#fff;margin:2px}/* x", "css"], ["const a='</script>'; // `x\nif (a<b) root.x=`y`", "js"]]) {
    const plain = paintCode(s, l).replace(/<\/?i[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"); assert.equal(plain, s); } });
test("edited HTML keeps the marks of the parts it had", () => {
  const el = (tag, cls, e, kids = []) => ({ tagName: tag, dataset: e ? { e } : {}, children: kids, getAttribute: () => cls });
  const now = el("SECTION", "a", "", [el("H2", "", ""), el("P", "new", ""), el("P", "", ""), el("A", "btn", "")]);
  carryMarks(el("SECTION", "a", "r", [el("H2", "", "h"), el("P", "", "p"), el("A", "btn", "b")]), now);
  assert.deepEqual([now.dataset.e, ...now.children.map((c) => c.dataset.e || "")], ["r", "h", "", "p", "b"]); });
test("a page brought back from the Workshop keeps its code sections, and the check can point at each part", () => {
  assert.match(page, /querySelectorAll\("\[data-ws\],\[data-cbc\]"\)/); assert.match(page, /cbPageCheck\.both\(markedHtml\(\)\)/); assert.match(page, /cb-wscode\.js\?v=\d/); });
test("reading tips don't hold up publishing; a page that scrolls sideways or a form that isn't connected does", () => {
  for (const k of ["small", "tight", "center", "slow"]) assert.match(chk, new RegExp(`add\\('${k}', false`)); assert.match(chk, /add\('wide', true/); assert.match(chk, /add\('form', true/); });
test("nothing from the Workshop's own code editor or library is in this repository", () => assert.doesNotMatch(code, /CODE_STARTER|tfx-/));
