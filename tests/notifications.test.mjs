// Phone notifications (desk/sw.js) and the posting page they open (calendar/post-it.html), with made-up data.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import vm from "node:vm";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), SW = read("desk/sw.js"), ORIGIN = "https://studio.test", ME = "owner@one.test";
const ago = (min) => new Date(Date.now() - min * 60e3).toISOString();
const remind = (id, post, p, min = 0, clientId = "c1") => ({ path: "msgs/" + id, data: { clientId, from: "designer", byName: "Studio (automatic)", at: ago(min), text: `Time to post your Reel "Text title" on Instagram. Open this: ${ORIGIN}/calendar/post-it.html?post=${post}&p=${p}` } });
const post = (id, x = {}) => ({ path: "posts/" + id, data: { clientId: "c1", title: "Winter menu", fmt: "post", media: [{ kind: "image" }], published: {}, manual: { by: "client" }, ...x } });
const CLIENTS = [{ path: "clients/c1", data: { client: "Sample Bakery", logins: ["Owner@One.test"] } }, { path: "clients/c2", data: { client: "Other", logins: ["someone@two.test"] } }];

// a phone: its own storage, the notifications on its screen, its open windows
function phone(api = {}, windows = []) {
  const on = {}, store = new Map(), screen = [], log = [], opened = [];
  const caches = { open: async () => ({ match: async (k) => store.has(k) ? new Response(store.get(k)) : undefined, put: async (k, r) => void store.set(k, await r.text()), delete: async (k) => store.delete(k) }) };
  const state = { unread: { total: 0, items: [] }, docs: [], clients: CLIENTS, alerts: {}, nas: null, status: 200, ...api };
  const fetch = async (u) => { if (state.offline) throw new TypeError("offline"); if (state.status !== 200) return new Response("Sign in", { status: state.status });
    const p = u.replace("/calendar/api/", ""); return p.startsWith("docs") ? Response.json({ now: Date.now(), docs: /col=clients/.test(p) ? state.clients : state.docs }) : p === "me" ? Response.json({ designer: true, email: ME }) : state[p] ? Response.json(state[p]) : new Response("", { status: 404 }); };
  const registration = { showNotification: async (title, o) => { log.push({ title, ...o }); const i = screen.findIndex((n) => n.tag === o.tag); if (i >= 0) screen.splice(i, 1); const n = { title, ...o, close: () => screen.splice(screen.indexOf(n), 1) }; screen.push(n); }, getNotifications: async ({ tag }) => screen.filter((n) => n.tag === tag) };
  const self = { addEventListener: (k, f) => (on[k] = f), registration, location: { origin: ORIGIN }, navigator: {}, skipWaiting() {}, clients: { claim() {}, matchAll: async () => windows, openWindow: async (u) => void opened.push(u) } };
  vm.runInNewContext(SW, { self, caches, fetch, Response, URL, Date, console });
  const fire = (k, e = {}) => { let w; on[k]({ ...e, waitUntil: (p) => (w = p) }); return w; };
  return { state, screen, log, opened, store, push: () => fire("push"), tap: (n) => fire("notificationclick", { notification: n }) };
}
const EMPTY = /something new in your inbox/i;

test("a due post says which post it is and opens its own page", async () => {
  const p = phone({ docs: [remind("m1", "abc", "instagram,threads"), post("abc")] }); await p.push();
  assert.equal(p.screen.length, 1); const n = p.screen[0]; assert.equal(n.title, "Time to post: Winter menu"); assert.match(n.body, /^Post for Instagram, Threads · Sample Bakery\./);
  assert.equal(n.data.link, "/calendar/post-it.html?post=abc&p=instagram,threads"); await p.tap(n); assert.deepEqual(p.opened, [ORIGIN + n.data.link]); assert.equal(p.screen.length, 0);
});
test("two posts due together: one notification each, even with two pushes at once", async () => {
  const p = phone({ docs: [remind("m1", "a", "instagram"), post("a", { title: "One" }), remind("m2", "b", "instagram"), post("b", { title: "Two" })] });
  await Promise.all([p.push(), p.push()]); assert.deepEqual(p.screen.map((n) => n.title).sort(), ["Time to post: One", "Time to post: Two"]);
});
test("no reminder for a post that was deleted, is already up, belongs to a client who posts it, or is old", async () => {
  for (const docs of [[remind("m", "a", "instagram"), { path: "posts/a", data: null }], [remind("m", "a", "instagram"), post("a", { published: { instagram: { at: "x" } } })], [remind("m", "a", "instagram", 0, "c2"), post("a", { clientId: "c2" })], [remind("m", "a", "instagram", 60), post("a")]]) {
    const p = phone({ docs }); await p.push(); assert.equal(p.screen.length, 0); assert.ok(p.log.length, "phones insist on a notification for every push"); }
  const half = phone({ docs: [remind("m", "a", "instagram,threads"), post("a", { published: { instagram: { at: "x" } } })] }); await half.push(); assert.match(half.screen[0].data.link, /&p=threads$/);
});
test("a post moved later is due for another reminder; any other edit keeps the mark", async () => {
  const sent = [], DUE = "2026-12-20T17:00:00.000Z", TOLD = "2026-12-20T17:00:06.000Z", window = {};
  vm.runInNewContext(read("calendar/cloud-store.js"), { window, document: { addEventListener() {} }, setInterval() {}, console, JSON, Date, fetch: async (u, o = {}) => { if (o.method === "PUT") sent.push(JSON.parse(o.body)); return Response.json({ now: 1, docs: [] }); } });
  const db = await window.cbCloudStore({ designer: false, email: ME }).use("db"), save = async (x, path = "posts/a") => { await db.doc(path).set({ title: "Menu", date: DUE, manual: { notifiedAt: TOLD, by: "client" }, published: { instagram: { at: "x" } }, ...x }); return sent.at(-1); };
  const edit = await save({ title: "New title" }); assert.equal(edit.manual.notifiedAt, TOLD); assert.ok(!("remindedAt" in edit));
  const earlier = await save({ date: "2026-12-20T15:00:00.000Z" }); assert.ok(earlier.manual, "moved earlier: already reminded");
  const later = await save({ date: "2026-12-20T23:00:00.000Z" }); assert.ok(!("manual" in later)); assert.equal(later.remindedAt, TOLD); assert.equal(later.dueAt, "2026-12-20T23:00:00.000Z"); assert.ok(later.published.instagram, "what already went out stays marked");
  assert.ok((await save({ date: "2026-12-20T23:00:00.000Z" }, "events/a")).manual, "only posts"); assert.ok(!("remindedAt" in await save({ manual: undefined, date: "2027-01-01T17:00:00.000Z" })));
});
test("an old reminder doesn't show once its post has moved, and the new one does", async () => {
  const later = new Date(Date.now() + 6 * 36e5).toISOString(), p = phone({ docs: [remind("m1", "a", "instagram", 5), post("a", { dueAt: later, manual: undefined, remindedAt: ago(5) })] }); await p.push(); assert.equal(p.screen.length, 0);
  p.state.docs = [remind("m2", "a", "instagram"), post("a", { dueAt: ago(1), remindedAt: ago(300) })]; await p.push(); assert.equal(p.screen[0].title, "Time to post: Winter menu");
});
test("a client's message shows once and opens that conversation", async () => {
  const item = (id, text) => ({ id, client: "Sample Bakery", topic: "New menu", text, link: "/desk/messages.html#" + id });
  const p = phone({ unread: { total: 2, items: [item("new", "Hello"), item("old", "Earlier")] } }); await p.push();
  assert.deepEqual(p.screen.map((n) => n.body), ["Hello"], "older unread messages aren't news"); p.screen[0].close();
  p.state.unread.items.unshift(item("newer", "And this")); await p.push(); assert.deepEqual(p.screen.map((n) => n.body), ["And this"]); assert.equal(p.screen[0].data.link, "/desk/messages.html#newer");
});
test("a waiting message doesn't hide a reminder", async () => {
  const p = phone({ unread: { total: 1, items: [{ id: "u", client: "Sample Bakery", text: "Hi", link: "/desk/messages.html#u" }] } }); await p.push();
  p.state.docs = [remind("m1", "abc", "instagram"), post("abc")]; await p.push(); assert.equal(p.log.at(-1).title, "Time to post: Winter menu");
});
test("sign-in codes, the studio server and the test notification say what they are", async () => {
  const p = phone({ alerts: { signin: { at: 5, code: "123456", email: "a@one.test", who: "Sample" } }, nas: { setup: true, health: { ok: false, down: true, downSince: 7 } } }); await p.push();
  assert.deepEqual(p.screen.map((n) => n.title), ["Sign-in code 123456", "The studio server is down"]);
  p.state.alerts = {}; p.state.nas.health = { ok: true, lastOutage: { to: Date.now() - 6e4 } }; await p.push(); assert.equal(p.screen.at(-1).title, "The studio server is back");
  const t = phone(); t.store.set("/cb-notif/test", String(Date.now())); await t.push(); assert.equal(t.screen[0].title, "Notifications are on");
});
test("nothing new leaves nothing on the screen; signed out or offline says so", async () => {
  const p = phone(); await p.push(); assert.equal(p.screen.length, 0);
  const out = phone({ status: 401 }); await out.push(); assert.equal(out.screen[0].title, "Sign in to the Studio"); const off = phone({ offline: true }); await off.push(); assert.match(off.screen[0].body, /connection/);
  for (const x of [p, out, off]) for (const n of x.log) assert.doesNotMatch(n.title + n.body, EMPTY);
});
test("tapping never takes over a window with other work in it", async () => {
  const w = (path, ok = true) => ({ url: ORIGIN + path, went: null, focused: false, async navigate(u) { if (!ok) throw new TypeError("not controlled"); this.went = u; return this; }, async focus() { this.focused = true; } });
  const n = (link) => ({ close() {}, data: { link } });
  const edit = w("/desk/builder.html"), a = phone({}, [edit]); await a.tap(n("/desk/messages.html#x")); assert.equal(edit.went, null); assert.deepEqual(a.opened, [ORIGIN + "/desk/messages.html#x"]);
  const inbox = w("/desk/messages.html"), b = phone({}, [edit, inbox]); await b.tap(n("/desk/messages.html#x")); assert.equal(inbox.went, ORIGIN + "/desk/messages.html#x"); assert.ok(inbox.focused); assert.equal(b.opened.length, 0);
  const stuck = w("/desk/messages.html", false), c = phone({}, [stuck]); await c.tap(n("/desk/messages.html#x")); assert.equal(c.opened.length, 1);
});
test("the inbox follows a link that arrives while it is already open", () => { assert.match(read("desk/messages.html"), /addEventListener\("hashchange"/); });

test("the posting page: Spanish for everything it says, no emojis, reachable from the calendar", () => {
  const D = {}, P = []; vm.runInNewContext(read("js/cb-i18n-es.js"), { cbI18n: { add(d, p) { Object.assign(D, d); if (p) P.push(...p); } } });
  const page = read("calendar/post-it.html"), body = page.slice(page.indexOf("<body>")); assert.doesNotMatch(page, /\p{Extended_Pictographic}|✓/u);
  const said = [...new Set([...body.matchAll(/["`>]([A-Z][a-z’]+(?: [^"`<>${}]*)?[a-zé.…:!?])(?=["`<])/g)].map((m) => m[1]).filter((s) => !/[=;(]|^(Instagram|Facebook|Threads|Pinterest|Bluesky|Arrow\w+|Error)$|^[A-Z]\w+Error$|^Save or share$/.test(s)))];
  assert.ok(said.length > 40, "found " + said.length); const missing = said.filter((s) => !(s in D) && !P.some(([re]) => re.test(s))); assert.deepEqual(missing, []);
  for (const s of ["New time: Friday", "Set for Friday", "Slide 2", "Save or share all 5", "Download all 5", "I posted it on YouTube", "Posted on X", "Open Instagram"]) assert.ok(P.some(([re]) => re.test(s)), s);
  for (const s of ["Save or share", "Download"]) for (const w of ["video", "picture"]) { assert.ok(`${s} the ${w}` in D); assert.ok(`${s} only this ${w}` in D); }
  assert.match(read("calendar/index.html"), /data-mm="postit"/); assert.match(read("calendar/save.js"), /post-it\.html\?post=/);
});

test("the Workshop going down and coming back are told apart from the server", async () => {
  const p = phone({ nas: { setup: true, health: { ok: true, workshop: { ok: false, down: true, downSince: 7 } } } }); await p.push(); assert.deepEqual(p.screen.map((n) => n.title), ["The Workshop is down"]); p.screen[0].close();
  p.state.nas.health.workshop = { ok: true, down: false, lastOutage: { from: 7, to: Date.now() - 6e4 } }; await p.push(); assert.equal(p.screen.at(-1).title, "The Workshop is back");
});
