import test from "node:test"; import assert from "node:assert"; import fs from "node:fs"; import vm from "node:vm";
const g = { document: { getElementById: () => ({}) } }; g.window = g; vm.createContext(g);
for (const f of ["cb-assets", "cb-wslib"]) vm.runInContext(fs.readFileSync(new URL(`../js/${f}.js`, import.meta.url), "utf8"), g);
const J = (x) => JSON.parse(JSON.stringify(x));
test("the Workshop's own files join the brand's library, once each and without its working pictures", () => {
  const lib = { brushSets: [], assets: [
    { id: "1", name: "Paper tree.png", mime: "image/png" }, { id: "2", name: "Velum logo.svg", mime: "image/svg+xml", tags: ["folder:Clients/Velum"] }, { id: "3", name: "Ad.mp4", mime: "video/mp4" },
    { id: "4", name: "Tip.png", mime: "image/png", tags: ["brush tip"] }, { id: "5", name: "Drawn.svg", mime: "image/svg+xml", smart: { key: "file:x" } }, { id: "6", name: "Sheet.pdf", mime: "application/pdf" }] };
  const L = J(g.cbWsLib.items(lib, [{ name: "Paper tree" }]));
  assert.deepEqual(L.map((a) => [a.name, a.cat, a.folder]), [["Velum logo.svg", "Logos", "Clients / Velum"], ["Ad.mp4", "Videos", ""]]);
  assert.ok(L.every((a) => a.from === "workshop")); });
