// The sign-in code email: the code always survives, nobody is offered what they have, and trouble means the original email goes out.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { readCode, pick, codeEmail, dressCode } from "../worker/code-email.js";
const news = JSON.parse(readFileSync(new URL("../data/signin-news.json", import.meta.url), "utf8"));
const TEXT = "Your sign-in code is 204816. It works for 10 minutes.", TO = "ana@example.com";
const env = (client, extra = {}) => ({ ASSETS: { fetch: async () => new Response(JSON.stringify(news)) }, DB: { prepare: (q) => ({ all: async () => ({ results: [{ path: "clients/demo", data: JSON.stringify(client) }] }), bind: () => ({ first: async () => ({ data: JSON.stringify({ colors: [{ hex: "#123a5a" }, { hex: "#ffffff" }] }) }) }) }) }, ...extra });

test("only sign-in codes are recognised", () => {
  assert.deepEqual(readCode("Your code", TEXT), { code: "204816", minutes: 10, es: false });
  assert.deepEqual(readCode("Tu código", "Tu código para entrar es 204816"), { code: "204816", minutes: 0, es: true });
  for (const [s, t] of [["Invoice 204816", "Please pay by Friday"], ["Butterfly Circle sign-in", "Your code: 204816"], ["Your code", "Sign in with 204816 or 111222"], ["New booking code", "Reference 204816"], ["Sign-in code", "Balance $204816 due"]]) assert.equal(readCode(s, t), null, s + " / " + t);
});
test("the invitation goes only to the person in charge, and never for something they have", () => {
  const at = (c, to = TO) => pick(news, c, to, 3, "2026-12-23");
  assert.equal(at({ logins: [TO] }).offer.plan, "hub"); assert.equal(at({ logins: [TO], hub: true }).offer, null);
  assert.equal(at({ logins: ["boss@example.com", TO] }).offer, null); assert.equal(at({ logins: ["x@example.com", TO], admin: TO }).offer.plan, "hub"); assert.equal(at(null).offer, null);
  assert.match(at({ logins: [TO], hub: true, hubTrial: "2027-01-12" }).offer.en.text, /January 12/); assert.equal(at({ logins: [TO], hub: true, hubTrial: "2026-12-01" }).offer.plan, "hub");
  for (let d = 0; d < 9; d++) assert.notEqual(pick(news, null, TO, d, "2026-12-23").item.tag, "next");
});
test("the code comes first, in one piece, and names are escaped", () => {
  const { html } = codeEmail({ code: "204816", minutes: 10, es: false, name: "<b>Shop</b>", logo: "", brand: { colors: [{ hex: "#123a5a" }] }, photo: "", ...pick(news, { logins: [TO] }, TO, 1, "2026-12-23") });
  assert.ok(html.indexOf(">204816<") > 0 && html.indexOf(">204816<") < html.indexOf("Your next step up")); assert.ok(!html.includes("<b>Shop</b>")); assert.ok(html.length < 9e4); assert.doesNotMatch(html, /<script|undefined|null/);
});
test("the plain-text version keeps every word it had", async () => {
  const out = await dressCode(env({ client: "Demo", logins: [TO] }), TO, "Your code", TEXT, "<p>204816</p>"); assert.ok(out.text.startsWith(TEXT)); assert.match(out.html, />204816</); assert.match(out.html, /Ask about Business Hub/);
});
test("other emails and any trouble leave the original untouched", async () => {
  const o = { text: "Hello", html: "<p>Hello</p>" }; assert.deepEqual(await dressCode(env({}), TO, "Hi", o.text, o.html), o);
  const bad = { DB: { prepare() { throw new Error("down"); } } }; assert.deepEqual(await dressCode(bad, TO, "Your code", TEXT, "<p>x</p>"), { text: TEXT, html: "<p>x</p>" });
});
test("the panel is a brand colour white text reads well on, with a bright label beside it", () => {
  const html = codeEmail({ code: "204816", minutes: 0, es: false, name: "x", logo: "", brand: { colors: ["#e9b44c", "#fff8ea", "#4a2c1a"].map((hex) => ({ hex })) }, photo: "", ...pick(news, null, TO, 1, "2026-12-23") }).html;
  assert.match(html, /background:#4a2c1a;color:#ffffff/); assert.match(html, /background:#e9b44c;color:#14110f/);
});
test("Copy code opens the copy page with the code after the #, so it never reaches a server", () => {
  for (const [es, hex] of [[false, "#123A5A"], [true, "#ffe9b0"]]) {
    const { html, extra } = codeEmail({ code: "204816", minutes: 10, es, name: "x", logo: "", brand: { colors: [{ hex }] }, photo: "", ...pick(news, null, TO, 1, "2026-12-23") });
    const link = new URL(/href="([^"]*copy-code[^"]*)"/.exec(html)[1]); assert.equal(link.pathname, "/copy-code"); assert.equal(link.search, ""); assert.match(link.hash, es ? /^#204816\.es\.[0-9a-f]{6}$/ : /^#204816\.en\.123a5a$/);
    assert.ok(html.includes(es ? ">Copiar código<" : ">Copy code<")); assert.ok(html.indexOf(">204816<") < html.indexOf("copy-code")); assert.doesNotMatch(extra, /copy-code/);
  }
});
test("the copy page keeps the code to itself", () => {
  const page = readFileSync(new URL("../copy-code.html", import.meta.url), "utf8");
  assert.doesNotMatch(page, /fetch\(|sendBeacon|XMLHttpRequest|localStorage|sessionStorage|document\.cookie|innerHTML|<script src|https?:\/\//); assert.match(page, /history\.replaceState/); assert.match(page, /no-referrer/);
});
