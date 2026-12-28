// Every item in the studio's side menu needs its own "is this the page I'm on" rule: one without it stops the whole menu from showing.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
test("every side menu item has a rule", () => {
  const s = readFileSync(new URL("../desk/bar.js", import.meta.url), "utf8"), from = s.indexOf("const on = {"), rules = s.slice(from, s.indexOf("\n  };", from));
  const keys = [...new Set([...s.matchAll(/\["(\w+)", "[^"]+", "\//g)].map((m) => m[1]))]; assert.ok(keys.length > 20);
  assert.deepEqual(keys.filter((k) => !new RegExp(`\\b${k}: \\(`).test(rules)), []);
});
