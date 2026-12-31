// The Workshop is told who is asking: made-up people only
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { workshopPerson } from "../worker/workshop-person.js";
const req = (h = {}) => new Request("https://studio.example/workshop/api/print/access", { headers: { "cf-connecting-ip": "203.0.113.5", ...h } });
const ID = /^[A-Za-z0-9][A-Za-z0-9:_.-]{2,79}$/; // what the Workshop accepts (server/src/printers.ts)

test("the same person always has the same id, whichever way they type it, and it doesn't show the sign-in", async () => {
  const a = await workshopPerson({ email: "Someone@Example.com", designer: true, name: "Sam" }, req()), b = await workshopPerson({ email: " someone@example.com", clientId: "c1" }, req()), c = await workshopPerson({ email: "other@example.com" }, req());
  assert.match(a["x-workshop-person"], ID); assert.equal(a["x-workshop-person"], b["x-workshop-person"]); assert.notEqual(a["x-workshop-person"], c["x-workshop-person"]);
  assert.ok(!/someone|example/i.test(JSON.stringify(a))); assert.equal(a["x-workshop-person-name"], "Sam"); assert.equal(a["x-workshop-ip"], "203.0.113.5"); });
test("a client preview, the Studio key and nobody have no printers", async () => {
  for (const me of [{ email: "a@example.com", testing: true, clientId: "c" }, { email: "a@example.com", api: true }, { email: "" }, null]) assert.equal((await workshopPerson(me, req()))["x-workshop-person"], undefined); });
test("names travel safely, and the brand's name stands in for a missing one", async () => {
  assert.equal(decodeURIComponent((await workshopPerson({ email: "a@example.com", name: "Añá\nx-evil: 1" }, req()))["x-workshop-person-name"]), "Añá\nx-evil: 1");
  assert.equal((await workshopPerson({ email: "a@example.com" }, req(), "A Brand"))["x-workshop-person-name"], "A%20Brand"); });
test("the site adds them itself: what a browser sends is never passed on", () => {
  const s = fs.readFileSync(new URL("../worker/index.js", import.meta.url), "utf8"), i = s.indexOf("async function workshopRoute("), f = s.slice(i, s.indexOf("env.WORKSHOP.fetch('http://workshop' + url.pathname", i));
  assert.match(f, /await workshopPerson\(me, req, brandName\)/); assert.match(f, /const h = new Headers\(\);/); assert.doesNotMatch(/for \(const k of \[([^\]]+)\]/.exec(f)[1], /workshop/); });
