// The news on the sign-in page is edited by hand: catch a slip before it goes live.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, statSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const { items: news, photos, studio } = JSON.parse(read("data/signin-news.json"));

const items = [...news, ...studio];

test("every item has a title and text in English and Spanish", () => {
  assert.ok(items.length > 0);
  for (const x of items) for (const l of ["en", "es"]) { assert.ok(x[l]?.title?.trim(), `${l} title: ${JSON.stringify(x)}`); assert.ok(x[l]?.text?.trim(), `${l} text: ${JSON.stringify(x)}`); assert.ok(x[l].title.length <= 60 && x[l].text.length <= 190, `too long for a phone: ${x[l].title}`); }
});
test("tags, numbers and dates are ones the page understands", () => {
  for (const x of items) { assert.ok(["new", "tip", "next", ...(studio.includes(x) ? [undefined] : [])].includes(x.tag), x.en.title); if ("number" in x) assert.equal(typeof x.number, "number"); if ("until" in x) assert.match(x.until, /^\d{4}-\d\d-\d\d$/); }
  assert.ok(items.some((x) => x.opens));
});
test("no emojis, emails or money amounts", () => {
  const all = JSON.stringify(items); assert.doesNotMatch(all, /\p{Extended_Pictographic}/u); assert.doesNotMatch(all, /[\w.]+@[\w.]+\.\w+|[$€£]\s?\d/);
});
test("the page's extras never send anything", () => {
  const js = read("js/signin-news.js"); assert.doesNotMatch(js, /method\s*:|sendBeacon|XMLHttpRequest|localStorage|sessionStorage|document\.cookie/); assert.equal(js.match(/fetch\(/g).length, 1);
});
test("every brand photo is in the site and light enough for a phone", () => {
  for (const [slug, x] of Object.entries(photos)) { assert.match(slug, /^[a-z0-9-]+$/); assert.match(x.src, /^assets\/.+\.(jpe?g|webp|avif)$/); assert.ok(statSync(new URL("../" + x.src, import.meta.url)).size < 400e3, x.src); }
});
test("every studio ad has a light photo and a page that exists", () => {
  for (const x of studio) { assert.match(x.photo, /^assets\/.+\.webp$/); assert.ok(statSync(new URL("../" + x.photo, import.meta.url)).size < 300e3, x.photo); assert.match(x.link, /^\/[a-z/-]+$/); assert.ok(statSync(new URL(".." + x.link + ".html", import.meta.url)).size, x.link); }
});
