// Clients see the print shop in their menu only while it's open with something for sale; characters show their Workshop picture.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("the menu link needs the shop open and at least one product", () => { const s = read("calendar/hub.js"); assert.match(s, /s\.open === true && Array\.isArray\(s\.items\) && s\.items\.length > 0/); assert.match(s, /'print-shop': 'messages'/); });
test("characters use the still the Workshop already made", () => { assert.match(read("js/cb-ws.js"), /mold\|character\|garment\|event\)\$\/\.test\(fk\)/); });
