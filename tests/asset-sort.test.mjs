import test from "node:test"; import assert from "node:assert"; import fs from "node:fs"; import vm from "node:vm";
const g = { document: { getElementById: () => ({}) } }; g.window = g; vm.createContext(g);
for (const f of ["cb-assets", "cb-assetsort"]) vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), "utf8"), g);
const J = (x) => JSON.parse(JSON.stringify(x)), S = g.cbAssetSort;
const brand = () => ({ files: [
  { name: "Paper craft, camera", url: "/a.png", type: "image/png", cat: "Icons", themes: ["Paper"] },
  { name: "Tree", url: "/b.jpg", type: "image/jpeg", cat: "Photos", themes: ["Christmas"] },
  { name: "Sheet", url: "/c.png", type: "image/png", cat: "Paper and craft" },
  { name: "Old logo", url: "/d.png", type: "image/png" }] });
test("a brand's own category is kept, not shown as a photo", () => {
  assert.deepEqual(J(g.cbAssets(brand()).map((a) => a.cat)), ["Icons", "Photos", "Paper and craft", "Logos"]);
  assert.ok(g.cbAssetCats(brand()).includes("Paper and craft")); });
test("search reads names, categories and themes together", () => {
  const A = g.cbAssets(brand()), f = (q) => J(A.filter((a) => g.cbAssetMatch(a, q)).map((a) => a.url));
  assert.deepEqual(f("paper icons"), ["/a.png"]); assert.deepEqual(f("christmas photo"), ["/b.jpg"]); assert.deepEqual(f("christmas icon"), []); assert.equal(f("").length, 4); });
test("a name already there is reused, and reserved names are refused", () => { const b = brand();
  assert.equal(S.addName(b, "theme", " christmas "), "Christmas"); assert.equal(S.addName(b, "cat", "icons"), "Icons"); assert.equal(S.addName(b, "cat", "all"), "");
  assert.equal(S.addName(b, "theme", "Fall"), "Fall"); assert.deepEqual(J(b.assetThemes), ["Fall"]); });
test("renaming moves the files, and joins two themes when the name exists", () => { const b = brand();
  assert.equal(S.rename(b, "cat", "Paper and craft", "Paper"), "Paper"); assert.equal(b.files[2].cat, "Paper");
  S.addTheme(b.files[0], "Christmas"); assert.equal(S.rename(b, "theme", "Paper", "christmas"), "Christmas"); assert.deepEqual(J(b.files[0].themes), ["Christmas"]); });
test("deleting a category or theme never deletes a file", () => { const b = brand();
  S.remove(b, "cat", "Paper and craft"); S.remove(b, "theme", "Paper"); assert.equal(b.files.length, 4); assert.equal(b.files[2].cat, "Photos"); assert.equal(b.files[0].themes, undefined); });
