/* Web builder: Logic, step-by-step recipes (like Apple Shortcuts) that make a page do anything, connectors to other services included.
   No code: you pick a trigger, then add steps from menus; values are text with {{tokens}} picked from the { } menu.
   Saved on the page as site.logic; exported as <script type="application/json" id="cb-logic"> and played by js/cb-site.js.
   Needs from builder.html: site (via window.__wbHost), dirty, syncFromDom, cdoc, sel, selEl, uid, api, esc, norm, cbAsk, cbConfirm. */
(() => {
  const H = () => window.__wbHost || {}, HS = () => H().site;
  const dirty = (...a) => H().dirty(...a), syncFromDom = (...a) => H().syncFromDom(...a), cdoc = () => H().cdoc(), selEl = () => H().selEl(), uid = (p) => H().uid(p), api = (...a) => H().api(...a), esc = (x) => H().esc(x), norm = (c) => H().norm(c);
  const TRIG = [["click", "Something is clicked or tapped"], ["submit", "A form is sent"], ["load", "The page opens"], ["inview", "Something scrolls into view"], ["hover", "Something is hovered (computer)"], ["change", "A field is changed"], ["timer", "Every few seconds"], ["url", "The page address has a word in it"]];
  const ACTS = [["Page", [["show", "Show"], ["hide", "Hide"], ["toggle", "Show or hide (switch)"], ["text", "Change text"], ["attr", "Change a link, photo or field"], ["style", "Change the look"], ["scroll", "Scroll to"], ["popup", "Open a pop-up"], ["close", "Close a pop-up"]]],
    ["Remember", [["set", "Remember a value"], ["add", "Add to a number"]]], ["Decide", [["if", "If… then… otherwise"], ["each", "For each item in a list"], ["wait", "Wait"], ["stop", "Stop here"]]],
    ["Connect", [["call", "Ask a connector"], ["go", "Go to a page or link"], ["copy", "Copy text"], ["toast", "Show a message"]]]];
  const ACTN = Object.fromEntries(ACTS.flatMap(([, L]) => L));
  const OPS = [["is", "is"], ["isnt", "is not"], ["has", "contains"], ["gt", "is more than"], ["lt", "is less than"], ["empty", "is empty"], ["full", "is not empty"]];
  const STY = [["color", "Text colour"], ["background", "Background"], ["opacity", "See-through (0 to 1)"], ["font-size", "Text size"], ["border-color", "Border colour"], ["width", "Width"], ["border-radius", "Corner roundness"]];
  const NEEDS_T = new Set(["show", "hide", "toggle", "text", "attr", "style", "scroll", "popup", "close", "each"]);
  const L = { conns: {}, cid: null, view: "list", edit: null, test: null };
  const E = (tag, a = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(a)) { if (v == null || v === false) continue; if (k === "on") Object.entries(v).forEach(([e, f]) => n.addEventListener(e, f)); else if (k === "style") n.style.cssText = v; else if (k in n && k !== "list") n[k] = v; else n.setAttribute(k, v === true ? "" : v); } for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c)); return n; };
  const opt = (A, v) => A.map(([a, b]) => E("option", { value: a, selected: a === v }, b));
  const save = (w) => { dirty(w || "Logic"); };
  const cid = () => norm(HS() && HS().clientId);

  /* ---------- parts of the page a trigger or step can point at ---------- */
  function parts() { const d = cdoc(); if (!d) return []; const out = [], seen = new Set(), lab = (n) => (n.getAttribute("aria-label") || n.innerText || n.alt || n.placeholder || n.name || "").trim().replace(/\s+/g, " ").slice(0, 34);
    const add = (n, kind) => { if (!n || seen.has(n) || !n.dataset || !n.dataset.e) return; seen.add(n); const lb = n.tagName === "IMG" ? (n.alt || "photo") : n.tagName === "INPUT" || n.tagName === "SELECT" || n.tagName === "TEXTAREA" ? ((n.labels && n.labels[0] && n.labels[0].innerText) || n.name || "field").trim() : lab(n); out.push({ n, label: kind + ": " + (lb || n.tagName.toLowerCase()) }); };
    d.querySelectorAll("[id]").forEach((n) => add(n, n.tagName === "DIALOG" ? "Pop-up" : "Named"));
    d.querySelectorAll("dialog").forEach((n) => add(n, "Pop-up")); d.querySelectorAll("form").forEach((n) => add(n, "Form"));
    d.querySelectorAll("button, a.cb-btn, a[href]").forEach((n) => add(n, "Button/link")); d.querySelectorAll("input:not([name=_gotcha]), select, textarea").forEach((n) => add(n, "Field"));
    d.querySelectorAll("h1, h2, h3").forEach((n) => add(n, "Heading")); d.querySelectorAll("body > *, [data-cb-list], [data-cb-item]").forEach((n) => add(n, "Section")); d.querySelectorAll("img").forEach((n) => add(n, "Photo"));
    return out.slice(0, 200); }
  const idFor = (n) => { if (!n.id) { n.id = "part-" + uid("").slice(-6); syncFromDom("Name a part"); } return "#" + n.id; };
  function partPicker(cur, onPick, filter) { const P = parts().filter((p) => !filter || filter(p.n)), d = cdoc(), curEl = cur && d ? (() => { try { return d.querySelector(cur); } catch (e) { return null; } })() : null;
    const s = E("select", { "aria-label": "Which part", on: { change: () => { if (s.value === "sel") { const el = selEl(); if (!el) { (window.cbAlert || alert)("Select something on the page first, then pick this again."); s.value = ""; return; } onPick(idFor(el)); } else if (s.value === "") onPick(""); else onPick(idFor(P[+s.value].n)); } } },
      E("option", { value: "" }, "Pick a part of the page…"), E("option", { value: "sel" }, "⊙ What's selected on the page now"), ...P.map((p, i) => E("option", { value: String(i), selected: curEl === p.n }, p.label)));
    if (cur && !curEl) s.prepend(E("option", { value: "", selected: true }, "⚠ Removed from the page: pick another"));
    return s; }

  /* ---------- the { } menu: everything a value can use ---------- */
  const walkSample = (v, pre, out, depth = 0) => { if (depth > 4 || out.length > 120) return; if (Array.isArray(v)) { out.push([pre, "list of " + v.length]); if (v[0] && typeof v[0] === "object") walkSample(v[0], pre + ".0", out, depth + 1); return; }
    if (v && typeof v === "object") { for (const [k, x] of Object.entries(v)) { const p = pre ? pre + "." + k : k; if (x && typeof x === "object") walkSample(x, p, out, depth + 1); else out.push([p, String(x).slice(0, 30)]); } } };
  function tokens(ctx) { const G = []; const all = (HS().logic || []).flatMap((r) => flat(r.steps));
    const rem = []; for (const st of all) { if ((st.a === "set" || st.a === "add") && st.k) rem.push([st.k, "remembered"]); if (st.a === "call" && st.k) { rem.push([st.k + "_ok", "answered ok (true/false)"]); const c = L.conns[st.conn]; if (c && c.sample) walkSample(c.sample, st.k, rem); else rem.push([st.k, "the answer"]); } }
    if (ctx && ctx.item) G.push(["This item", ctx.item]); if (rem.length) G.push(["Remembered & answers", rem]);
    const d = cdoc(), F = []; if (d) d.querySelectorAll("form [name]").forEach((x) => { if (x.name !== "_gotcha" && !F.some((f) => f[0] === "form." + x.name)) F.push(["form." + x.name, ((x.labels && x.labels[0] && x.labels[0].innerText) || "").trim().slice(0, 24)]); });
    if (F.length) G.push(["What was typed in the form", F]);
    G.push(["The thing that started it", [["this.text", "its text"], ["this.value", "a field's value"]]], ["Now", [["now.date", "today's date"], ["now.time", "the time"], ["now.hour", "hour 0–23"], ["now.year", "year"]]], ["Page address", [["url.…", "type the word after url."]]]);
    if (ctx && ctx.index) G.push(["Counting", [["index", "item number"]]]); return G; }
  function flat(S) { const o = []; for (const s of S || []) { o.push(s); if (s.then) o.push(...flat(s.then)); if (s.else) o.push(...flat(s.else)); if (s.steps) o.push(...flat(s.steps)); } return o; }
  function valueField(obj, key, ph, ctx, onDone) { const inp = E("input", { value: obj[key] || "", placeholder: ph || "Type, or pick from { }", on: { input: () => { obj[key] = inp.value; }, change: () => { obj[key] = inp.value; save(); onDone && onDone(); } } });
    const b = E("button", { type: "button", className: "lg-tok", title: "Insert a value", "aria-label": "Insert a value", on: { click: (e) => { e.stopPropagation(); menu(b, tokens(ctx), (t) => { const p = inp.selectionStart ?? inp.value.length; inp.value = inp.value.slice(0, p) + "{{" + t + "}}" + inp.value.slice(inp.selectionEnd ?? p); obj[key] = inp.value; save(); inp.focus(); onDone && onDone(); }); } } }, "{ }");
    return E("div", { className: "lg-val" }, inp, b); }
  function menu(anchor, groups, pick) { document.querySelectorAll(".lg-menu").forEach((m) => m.remove()); const m = E("div", { className: "lg-menu", role: "menu" });
    for (const [g, items] of groups) { m.append(E("b", {}, g)); for (const [t, hint] of items) m.append(E("button", { type: "button", role: "menuitem", on: { click: () => { m.remove(); if (t === "url.…") { cbAsk("Which word in the page address? For ?ref=insta it's ref", { value: "ref" }).then((w) => w && pick("url." + w.replace(/[^\w-]/g, ""))); } else pick(t); } } }, E("code", {}, t), hint ? E("small", {}, " " + hint) : "")); }
    document.body.append(m); const r = anchor.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - 300, r.right - 280)) + "px"; m.style.top = Math.min(innerHeight - 40, r.bottom + 4) + "px"; m.style.maxHeight = Math.max(160, innerHeight - r.bottom - 16) + "px";
    setTimeout(() => document.addEventListener("click", function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("click", off); } }), 0); m.querySelector("button") && m.querySelector("button").focus(); }

  /* ---------- steps ---------- */
  function stepList(S, ctx) { const box = E("div", { className: "lg-steps" });
    S.forEach((st, i) => box.append(stepCard(S, i, ctx)));
    const add = E("select", { className: "lg-add", "aria-label": "Add a step", on: { change: () => { const a = add.value; if (!a) return; const st = { a }; if (a === "if") { st.conds = [{ a: "", op: "is", b: "" }]; st.then = []; st.else = []; } if (a === "each") { st.max = 20; } if (a === "wait") st.v = "1"; S.push(st); save("Step"); paint(); } } },
      E("option", { value: "" }, "+ Add a step…"), ...ACTS.map(([g, A]) => E("optgroup", { label: g }, ...opt(A, null))));
    box.append(add); return box; }
  function stepCard(S, i, ctx) { const st = S[i], card = E("div", { className: "lg-step" }); const re = () => { save("Step"); paint(); };
    const act = E("select", { className: "lg-act", "aria-label": "Step", on: { change: () => { const keep = { a: act.value }; if (keep.a === "if") Object.assign(keep, { conds: [{ a: "", op: "is", b: "" }], then: [], else: [] }); S[i] = keep; re(); } } }, ...ACTS.map(([g, A]) => E("optgroup", { label: g }, ...opt(A, st.a))));
    card.append(E("div", { className: "lg-sh" }, E("span", { className: "lg-n" }, String(i + 1)), act,
      E("span", { className: "lg-tools" }, i ? E("button", { type: "button", title: "Move up", "aria-label": "Move step up", on: { click: () => { [S[i - 1], S[i]] = [S[i], S[i - 1]]; re(); } } }, "↑") : "", i < S.length - 1 ? E("button", { type: "button", title: "Move down", "aria-label": "Move step down", on: { click: () => { [S[i + 1], S[i]] = [S[i], S[i + 1]]; re(); } } }, "↓") : "",
        E("button", { type: "button", title: "Duplicate", "aria-label": "Duplicate step", on: { click: () => { S.splice(i + 1, 0, JSON.parse(JSON.stringify(st))); re(); } } }, "⧉"), E("button", { type: "button", title: "Remove", "aria-label": "Remove step", on: { click: () => { S.splice(i, 1); re(); } } }, "✕"))));
    const row = (label, el) => card.append(E("label", { className: "lg-f" }, E("span", {}, label), el));
    if (NEEDS_T.has(st.a)) row(st.a === "each" ? "Repeat inside" : st.a === "popup" || st.a === "close" ? "Which pop-up" : "On", partPicker(st.t, (t) => { st.t = t; re(); }, st.a === "popup" || st.a === "close" ? (n) => n.tagName === "DIALOG" : null));
    if (st.a === "text") row("New text", valueField(st, "v", "e.g. Hi {{form.name}}!", ctx));
    if (st.a === "attr") row("New link, photo address or value", valueField(st, "v", "https://…", ctx));
    if (st.a === "style") { row("What", E("select", { on: { change: (e) => { st.k = e.target.value; save(); } } }, ...opt(STY, st.k || "color"))); row("To", valueField(st, "v", "e.g. #ba132f, 0.5 or 24px", ctx)); }
    if (st.a === "set" || st.a === "add") { row("Name it", E("input", { value: st.k || "", placeholder: st.a === "add" ? "e.g. cartCount" : "e.g. city", on: { change: (e) => { st.k = e.target.value.replace(/[^\w-]/g, ""); re(); } } })); row(st.a === "add" ? "Add (use -1 to take away)" : "Value", valueField(st, "v", st.a === "add" ? "1" : "", ctx));
      card.append(E("label", { className: "lg-c" }, E("input", { type: "checkbox", checked: !!st.keep, on: { change: (e) => { st.keep = e.target.checked; save(); } } }), " Keep it on this visitor's device for next time")); }
    if (st.a === "wait") row("Seconds", E("input", { type: "number", min: ".1", step: ".5", value: st.v || "1", on: { change: (e) => { st.v = e.target.value; save(); } } }));
    if (st.a === "go") { row("Page or link", valueField(st, "v", "contact.html or https://…", ctx)); card.append(E("label", { className: "lg-c" }, E("input", { type: "checkbox", checked: !!st.nw, on: { change: (e) => { st.nw = e.target.checked; save(); } } }), " Open in a new tab")); }
    if (st.a === "copy") row("Text to copy", valueField(st, "v", "e.g. WELCOME10", ctx));
    if (st.a === "toast") row("Message", valueField(st, "v", "e.g. Added to your list", ctx));
    if (st.a === "call") { const C = Object.entries(L.conns);
      row("Connector", E("select", { on: { change: (e) => { if (e.target.value === "+") { newConn(); return; } st.conn = e.target.value; st.name = (L.conns[st.conn] || {}).name; st.args = inputsOf(L.conns[st.conn]).map((k) => ({ k, v: (st.args || []).find((x) => x.k === k)?.v || "" })); if (!st.k) st.k = slug(st.name); re(); } } },
        E("option", { value: "" }, C.length ? "Pick a connector…" : "No connectors yet"), ...C.map(([id, c]) => E("option", { value: id, selected: st.conn === id }, c.name)), E("option", { value: "+" }, "+ New connector…")));
      const c = L.conns[st.conn]; if (c) { for (const k of inputsOf(c)) { let a = (st.args = st.args || []).find((x) => x.k === k); if (!a) st.args.push(a = { k, v: "" }); row("Send as " + k, valueField(a, "v", "", ctx)); }
        row("Call the answer", E("input", { value: st.k || "", placeholder: "e.g. weather", on: { change: (e) => { st.k = e.target.value.replace(/[^\w-]/g, "") || "result"; re(); } } }));
        card.append(E("p", { className: "lg-note" }, c.sample ? `Then use {{${st.k || "result"}.…}} from { } in the next steps.` : "Open the connector and press Try it once, so its answers show up in { }.")); } }
    if (st.a === "if") { const cs = st.conds = st.conds || [];
      card.append(E("div", { className: "lg-f" }, E("span", {}, "If"), E("select", { on: { change: (e) => { st.all = e.target.value; save(); } } }, ...opt([["all", "all of these are true"], ["any", "any of these is true"]], st.all || "all"))));
      cs.forEach((q, k) => card.append(E("div", { className: "lg-cond" }, valueField(q, "a", "a value, e.g. {{form.email}}", ctx), E("select", { on: { change: (e) => { q.op = e.target.value; re(); } } }, ...opt(OPS, q.op || "is")), /empty|full/.test(q.op) ? "" : valueField(q, "b", "compare with", ctx), cs.length > 1 ? E("button", { type: "button", className: "lg-x", "aria-label": "Remove condition", on: { click: () => { cs.splice(k, 1); re(); } } }, "✕") : "")));
      card.append(E("button", { type: "button", className: "lg-link", on: { click: () => { cs.push({ a: "", op: "is", b: "" }); re(); } } }, "+ Another condition"));
      card.append(E("div", { className: "lg-br" }, E("b", {}, "Then"), stepList(st.then = st.then || [], ctx)), E("div", { className: "lg-br" }, E("b", {}, "Otherwise"), stepList(st.else = st.else || [], ctx))); }
    if (st.a === "each") { row("The list", valueField(st, "v", "pick a list from { }, e.g. {{products.items}}", ctx, () => paint()));
      row("At most", E("input", { type: "number", min: "1", max: "200", value: st.max || 20, on: { change: (e) => { st.max = e.target.value; save(); } } }));
      const keys = itemKeys(st.v); card.append(E("p", { className: "lg-note" }, "The first thing inside that part (or the one marked as the item) is the card that repeats, once per item; everything else in it stays put. Type {{item.…}} in the card’s text, or pick from { }." + (keys.length ? "" : " (Try the connector first to see what each item has.)")));
      card.append(E("div", { className: "lg-br" }, E("b", {}, "Also, for each item"), stepList(st.steps = st.steps || [], { ...ctx, item: keys.map((k) => ["item." + k, ""]), index: 1 }))); }
    return card; }
  const slug = (s) => String(s || "result").toLowerCase().replace(/[^a-z0-9]+(.)?/g, (m, c) => c ? c.toUpperCase() : "").replace(/^[^a-z]+/, "") || "result";
  function itemKeys(v) { const m = /\{\{\s*([\w-]+)((?:\.[\w-]+)*)\s*\}\}/.exec(v || ""); if (!m) return []; const st = (HS().logic || []).flatMap((r) => flat(r.steps)).find((x) => x.a === "call" && x.k === m[1]); const c = st && L.conns[st.conn]; if (!c || !c.sample) return [];
    let x = c.sample; for (const k of (m[2] || "").split(".").filter(Boolean)) x = x == null ? x : x[k]; const first = Array.isArray(x) ? x[0] : x && typeof x === "object" ? Object.values(x)[0] : null; const out = []; if (first && typeof first === "object") walkSample(first, "", out); return out.map((o) => o[0]).filter((k) => !/\.0(\.|$)/.test(k)).slice(0, 40); }
  const inputsOf = (c) => { if (!c) return []; const s = [c.url, ...(c.body || []).map((x) => x.v), ...(c.headers || []).filter((h) => !h.secret).map((h) => h.v)].join(" "); return [...new Set([...s.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map((m) => m[1]))]; };

  /* ---------- recipes ---------- */
  function recipeCard(r, i) { const R = HS().logic, re = () => { save("Recipe"); paint(); };
    const c = E("section", { className: "lg-rec" + (r.off ? " off" : "") });
    c.append(E("div", { className: "lg-rh" }, E("input", { className: "lg-name", value: r.name || "", "aria-label": "Recipe name", placeholder: "Name this recipe", on: { change: (e) => { r.name = e.target.value; save(); } } }),
      E("label", { className: "lg-sw", title: r.off ? "Off" : "On" }, E("input", { type: "checkbox", checked: !r.off, "aria-label": "Recipe on", on: { change: (e) => { r.off = !e.target.checked; re(); } } }), E("span", {})),
      i ? E("button", { type: "button", "aria-label": "Move recipe up", on: { click: () => { [R[i - 1], R[i]] = [R[i], R[i - 1]]; re(); } } }, "↑") : "",
      E("button", { type: "button", "aria-label": "Duplicate recipe", on: { click: () => { const d = JSON.parse(JSON.stringify(r)); d.id = uid("r"); d.name = (r.name || "Recipe") + " copy"; R.splice(i + 1, 0, d); re(); } } }, "⧉"),
      E("button", { type: "button", "aria-label": "Delete recipe", on: { click: async () => { if (await cbConfirm(`Delete “${r.name || "this recipe"}”?`, { ok: "Delete", danger: true })) { R.splice(i, 1); re(); } } } }, "✕")));
    const o = r.on = r.on || { type: "click" }, w = E("div", { className: "lg-when" });
    w.append(E("b", {}, "When"), E("select", { "aria-label": "When", on: { change: (e) => { r.on = { type: e.target.value }; re(); } } }, ...opt(TRIG, o.type)));
    if (["click", "submit", "inview", "hover", "change"].includes(o.type)) w.append(partPicker(o.t, (t) => { o.t = t; re(); }, o.type === "submit" ? (n) => n.tagName === "FORM" : o.type === "change" ? (n) => /^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName) : null));
    if (o.type === "timer") w.append(E("label", { className: "lg-inl" }, "every ", E("input", { type: "number", min: "1", value: o.every || 10, style: "width:64px", on: { change: (e) => { o.every = e.target.value; save(); } } }), " seconds"));
    if (o.type === "load") w.append(E("label", { className: "lg-inl" }, "after ", E("input", { type: "number", min: "0", step: ".5", value: o.after || 0, style: "width:64px", on: { change: (e) => { o.after = e.target.value; save(); } } }), " seconds"));
    if (o.type === "url") w.append(E("label", { className: "lg-inl" }, "?", E("input", { value: o.param || "", placeholder: "ref", style: "width:110px", on: { change: (e) => { o.param = e.target.value.replace(/[^\w-]/g, ""); save(); } } })));
    if (o.type === "submit") w.append(E("p", { className: "lg-note" }, "Use {{form.…}} in the steps for what was typed. Studio forms still send to the inbox too."));
    c.append(w, E("div", { className: "lg-do" }, E("b", {}, "Do"), stepList(r.steps = r.steps || [], {})));
    return c; }

  /* ---------- connectors ---------- */
  async function loadConns() { if (!HS()) return; const id = cid(); if (L.cid === id) return; L.cid = id; L.conns = {}; try { L.conns = (await api("site/hooks?cid=" + encodeURIComponent(id))).conns || {}; } catch (e) { L.err = e.message; } paint(); }
  function newConn() { const id = "c" + Math.random().toString(36).slice(2, 8); L.edit = { id, c: { name: "New connector", method: "GET", url: "", headers: [], body: [], bodyAs: "json" }, fresh: true }; L.test = null; L.view = "conn"; paint(); }
  function trimSample(v, d = 0) { if (d > 6) return null; if (Array.isArray(v)) return v.slice(0, 3).map((x) => trimSample(x, d + 1)); if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).slice(0, 60).map(([k, x]) => [k, trimSample(x, d + 1)])); return typeof v === "string" ? v.slice(0, 120) : v; }
  function tree(v, path) { if (v && typeof v === "object") { const kids = Array.isArray(v) ? v.map((x, i) => [String(i), x]).slice(0, 3) : Object.entries(v); const d = E("details", { open: path.split(".").length < 3 }, E("summary", {}, E("code", {}, path.split(".").pop() || "answer"), E("small", {}, Array.isArray(v) ? ` list of ${v.length}` : "")));
      kids.forEach(([k, x]) => d.append(tree(x, path ? path + "." + k : k))); return d; }
    return E("button", { type: "button", className: "lg-leaf", title: "Copy {{…." + path + "}}", on: { click: async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(path); } catch (x) {} b.dataset.ok = "1"; setTimeout(() => delete b.dataset.ok, 1200); } } }, E("code", {}, path.split(".").pop()), " ", E("span", {}, String(v).slice(0, 60))); }
  function connView() { const { id, c } = L.edit, box = E("div", { className: "lg-conn" });
    const hdr = (h, k) => E("div", { className: "lg-kv" }, E("input", { value: h.k, placeholder: "Name, e.g. Authorization", on: { change: (e) => h.k = e.target.value } }), E("input", { value: h.v, type: h.secret ? "password" : "text", placeholder: h.secret ? (h.has ? "•••••• saved (type to replace)" : "the key") : "value", on: { change: (e) => h.v = e.target.value } }),
      E("label", { className: "lg-c", title: "Kept on the Studio's server, never put in the page" }, E("input", { type: "checkbox", checked: !!h.secret, on: { change: (e) => { h.secret = e.target.checked; paint(); } } }), " secret"), E("button", { type: "button", "aria-label": "Remove", on: { click: () => { c.headers.splice(k, 1); paint(); } } }, "✕"));
    const bod = (x, k) => E("div", { className: "lg-kv" }, E("input", { value: x.k, placeholder: "field", on: { change: (e) => x.k = e.target.value } }), E("input", { value: x.v, placeholder: "value or {{name}}", on: { change: (e) => x.v = e.target.value } }), E("button", { type: "button", "aria-label": "Remove", on: { click: () => { c.body.splice(k, 1); paint(); } } }, "✕"));
    box.append(E("button", { type: "button", className: "lg-link", on: { click: () => { L.view = "list"; paint(); } } }, "← Back to recipes"), E("h3", {}, "Connector"),
      E("label", { className: "lg-f" }, E("span", {}, "Name"), E("input", { value: c.name, on: { change: (e) => c.name = e.target.value } })),
      E("label", { className: "lg-f" }, E("span", {}, "It"), E("select", { on: { change: (e) => { c.method = e.target.value; paint(); } } }, ...opt([["GET", "Gets information"], ["POST", "Sends information"], ["PUT", "Replaces information (PUT)"], ["PATCH", "Updates information (PATCH)"], ["DELETE", "Deletes (DELETE)"]], c.method))),
      E("label", { className: "lg-f" }, E("span", {}, "Web address (from the service's docs or share link)"), E("input", { value: c.url, placeholder: "https://api.example.com/items?city={{city}}", on: { change: (e) => { c.url = e.target.value.trim(); paint(); } } })),
      E("p", { className: "lg-note" }, "Put {{a name}} where something should change each time, e.g. {{city}}. Steps fill it in."),
      E("b", { className: "lg-sub" }, "Keys and extra settings (headers)"), ...c.headers.map(hdr), E("button", { type: "button", className: "lg-link", on: { click: () => { c.headers.push({ k: "Authorization", v: "", secret: true }); paint(); } } }, "+ Add a key or setting"));
    if (c.method !== "GET") box.append(E("b", { className: "lg-sub" }, "What to send"), ...c.body.map(bod), E("button", { type: "button", className: "lg-link", on: { click: () => { c.body.push({ k: "", v: "" }); paint(); } } }, "+ Add a field"),
      E("label", { className: "lg-f" }, E("span", {}, "Send as"), E("select", { on: { change: (e) => c.bodyAs = e.target.value } }, ...opt([["json", "JSON (most services)"], ["form", "Form fields"]], c.bodyAs || "json"))));
    const ins = inputsOf(c); L.tv = L.tv || {}; if (ins.length) { box.append(E("b", { className: "lg-sub" }, "Try with")); ins.forEach((k) => box.append(E("label", { className: "lg-f" }, E("span", {}, k), E("input", { value: L.tv[k] || "", on: { change: (e) => L.tv[k] = e.target.value } })))); }
    const st = E("p", { className: "lg-note", role: "status" });
    box.append(E("div", { className: "lg-acts" }, E("button", { type: "button", className: "wbtn", on: { click: async () => { st.textContent = "Calling…"; try { const r = await api("site/hooks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cid: cid(), id, conn: c, vars: L.tv }) }); L.test = r; c.sample = trimSample(r.data); st.textContent = ""; paint(); } catch (x) { st.textContent = x.message; } } } }, "▶ Try it"),
      E("button", { type: "button", className: "wbtn hot", on: { click: async () => { st.textContent = "Saving…"; try { const r = await api("site/hooks", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ cid: cid(), id, conn: c }) }); L.conns = r.conns; L.edit.fresh = false; st.textContent = "Saved. Use it with the step “Ask a connector”."; paint(); } catch (x) { st.textContent = x.message; } } } }, "Save connector"),
      !L.edit.fresh ? E("button", { type: "button", className: "wbtn", on: { click: async () => { if (!(await cbConfirm(`Delete the connector “${c.name}”? Recipes that use it stop asking it.`, { ok: "Delete", danger: true }))) return; const r = await api("site/hooks", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ cid: cid(), id, conn: null }) }); L.conns = r.conns; L.view = "list"; paint(); } } }, "Delete") : ""), st);
    if (L.test) box.append(E("b", { className: "lg-sub" }, `The answer (${L.test.status}${L.test.ok ? ", worked" : ", the service said no"})`), E("p", { className: "lg-note" }, "This is what steps can use. Press Save so it shows in the { } menus."), E("div", { className: "lg-tree" }, tree(L.test.data, "")));
    else if (c.sample) box.append(E("b", { className: "lg-sub" }, "Last answer"), E("div", { className: "lg-tree" }, tree(c.sample, "")));
    return box; }

  /* ---------- the sheet ---------- */
  let sheet = null;
  function paint() { if (!sheet || sheet.hidden) return; const body = sheet.querySelector(".lg-body"), y = body.scrollTop; body.innerHTML = "";
    if (!HS()) { body.append(E("p", { className: "lg-note" }, "Open a page first.")); return; }
    if (L.view === "conn" && L.edit) { body.append(connView()); body.scrollTop = y; return; }
    HS().logic = HS().logic || [];
    body.append(E("p", { className: "lg-intro" }, "Recipes make this page do things: When something happens, Do these steps. No code. Try them with 👁 Preview, which shows each step as it runs."));
    HS().logic.forEach((r, i) => body.append(recipeCard(r, i)));
    body.append(E("div", { className: "lg-acts" }, E("button", { type: "button", className: "wbtn hot", on: { click: () => { HS().logic.push({ id: uid("r"), name: "Recipe " + (HS().logic.length + 1), on: { type: "click" }, steps: [] }); save("Recipe"); paint(); } } }, "+ New recipe")));
    const C = Object.entries(L.conns); body.append(E("h3", {}, "Connectors"), E("p", { className: "lg-note" }, "A connector talks to another service (Google Sheets, Airtable, a booking tool, a weather or shop service…). Keys you mark secret stay on the Studio's server."),
      ...C.map(([id, c]) => E("button", { type: "button", className: "lg-cbtn", on: { click: () => { L.edit = { id, c: JSON.parse(JSON.stringify(c)) }; L.test = null; L.view = "conn"; paint(); } } }, E("b", {}, c.name), E("small", {}, (c.method || "GET") + " " + String(c.url || "").replace(/^https?:\/\//, "").slice(0, 46)))),
      E("button", { type: "button", className: "wbtn", on: { click: newConn } }, "+ New connector"), L.err ? E("p", { className: "lg-note" }, L.err) : "");
    body.scrollTop = y; }
  function open(on) { if (!sheet) { sheet = E("aside", { className: "lg-sheet", "aria-label": "Logic", hidden: true }, E("div", { className: "lg-top" }, E("b", {}, "⚡ Logic"), E("span", { style: "flex:1" }), E("button", { type: "button", className: "wbtn", "aria-label": "Close Logic", on: { click: () => open(false) } }, "Close")), E("div", { className: "lg-body" }));
      document.body.append(sheet); sheet.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.querySelector(".lg-menu")) open(false); }); }
    sheet.hidden = !on; document.getElementById("tL") && document.getElementById("tL").setAttribute("aria-pressed", String(!!on)); if (on) { L.view = "list"; paint(); loadConns(); } }
  document.addEventListener("cb-site-open", () => { L.cid = null; if (sheet && !sheet.hidden) { L.view = "list"; paint(); loadConns(); } });
  window.cbLogic = { open, toggle: () => open(!sheet || sheet.hidden), paint };
  const css = document.createElement("style");
  css.textContent = `.lg-sheet{position:fixed;left:0;top:44px;bottom:0;width:min(540px,100vw);z-index:60;background:var(--n0,#fff);border-right:1px solid var(--n3,#ddd);box-shadow:8px 0 30px rgba(0,0,0,.12);display:flex;flex-direction:column;font:14px/1.4 Inter,system-ui,sans-serif;color:var(--ink,#14100f)}
.lg-top{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--n3,#ddd)}.lg-body{overflow:auto;padding:14px;display:grid;gap:14px;align-content:start}
.lg-sheet input,.lg-sheet select{font:13px Inter,system-ui,sans-serif;padding:7px 9px;border:1px solid var(--n3,#ccc);border-radius:7px;background:#fff;color:inherit;min-width:0;width:100%;box-sizing:border-box}
.lg-intro,.lg-note{margin:0;color:var(--n4,#6b625d);font-size:12.5px}.lg-sheet h3{margin:8px 0 0;font-size:15px}
.lg-rec{border:1.5px solid var(--ink,#14100f);border-radius:12px;padding:12px;display:grid;gap:10px;background:#fff;box-shadow:3px 3px 0 var(--ink,#14100f)}.lg-rec.off{opacity:.55}
.lg-rh{display:flex;gap:6px;align-items:center}.lg-rh .lg-name{font-weight:700;font-size:14px;border-color:transparent;padding-left:2px}.lg-rh .lg-name:hover,.lg-rh .lg-name:focus{border-color:var(--n3,#ccc)}
.lg-rh button,.lg-tools button,.lg-kv button,.lg-x{border:0;background:none;cursor:pointer;font-size:14px;padding:4px 6px;border-radius:6px;color:inherit}.lg-rh button:hover,.lg-tools button:hover{background:var(--n1,#f1ede8)}
.lg-sw{position:relative;width:34px;height:20px;flex:0 0 auto}.lg-sw input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer;z-index:1}.lg-sw span{position:absolute;inset:0;border-radius:99px;background:#c9c2bc;transition:.15s}.lg-sw span::after{content:"";position:absolute;left:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#fff;transition:.15s}.lg-sw input:checked+span{background:#ba132f}.lg-sw input:checked+span::after{left:17px}.lg-sw input:focus-visible+span{outline:2px solid #2f6fed;outline-offset:2px}
.lg-when,.lg-do{display:grid;gap:6px}.lg-when>b,.lg-do>b,.lg-br>b{font:700 11px "Space Mono",monospace;text-transform:uppercase;letter-spacing:.06em;color:#ba132f}
.lg-steps{display:grid;gap:8px;border-left:2px solid var(--n3,#ddd);padding-left:10px}.lg-step{border:1px solid var(--n3,#ddd);border-radius:10px;padding:8px;display:grid;gap:6px;background:var(--n0,#fff)}
.lg-sh{display:flex;gap:6px;align-items:center}.lg-n{font:700 11px "Space Mono",monospace;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--ink,#14100f);color:#fff;flex:0 0 auto}.lg-act{font-weight:600!important}.lg-tools{display:flex;flex:0 0 auto}
.lg-f{display:grid;gap:3px}.lg-f>span{font-size:11.5px;color:var(--n4,#6b625d);font-weight:600}.lg-c{display:flex;gap:6px;align-items:center;font-size:12.5px}.lg-c input{width:auto!important}.lg-inl{display:flex;align-items:center;gap:6px;font-size:13px}
.lg-val{display:flex;gap:4px}.lg-tok{flex:0 0 auto;border:1px solid var(--n3,#ccc);background:var(--n1,#f6f2ee);border-radius:7px;font:700 12px "Space Mono",monospace;padding:0 8px;cursor:pointer}.lg-tok:hover{border-color:#ba132f;color:#ba132f}
.lg-cond{display:grid;grid-template-columns:1fr auto 1fr auto;gap:4px;align-items:center}.lg-cond select{width:auto}.lg-br{display:grid;gap:6px;padding:6px 0 0}
.lg-add{border-style:dashed!important;color:var(--n4,#6b625d)!important;font-weight:600!important}.lg-link{border:0;background:none;color:#2f6fed;cursor:pointer;padding:2px 0;font:600 12.5px Inter,sans-serif;justify-self:start}.lg-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.lg-menu{position:fixed;z-index:9999;width:280px;overflow:auto;background:#1f1a18;color:#f4ece2;border-radius:10px;padding:6px;box-shadow:0 12px 30px rgba(0,0,0,.35);display:grid;gap:1px;font:13px Inter,sans-serif}
.lg-menu b{font:700 10.5px "Space Mono",monospace;text-transform:uppercase;letter-spacing:.06em;opacity:.6;padding:8px 8px 2px}.lg-menu button{all:unset;cursor:pointer;padding:6px 8px;border-radius:6px;display:block}.lg-menu button:hover,.lg-menu button:focus{background:#ba132f}.lg-menu code{font:12px "Space Mono",monospace}.lg-menu small{opacity:.65}
.lg-cbtn{display:grid;text-align:left;gap:2px;border:1px solid var(--n3,#ddd);background:#fff;border-radius:10px;padding:10px;cursor:pointer}.lg-cbtn small{color:var(--n4,#6b625d)}.lg-cbtn:hover{border-color:var(--ink,#14100f)}
.lg-conn{display:grid;gap:8px}.lg-sub{font-size:12.5px;margin-top:6px}.lg-kv{display:grid;grid-template-columns:1fr 1.3fr auto auto;gap:4px;align-items:center}
.lg-tree{border:1px solid var(--n3,#ddd);border-radius:8px;padding:8px;max-height:340px;overflow:auto;font-size:12.5px}.lg-tree details{padding-left:12px}.lg-tree summary{cursor:pointer}.lg-tree code{font:12px "Space Mono",monospace;color:#ba132f}
.lg-leaf{all:unset;display:block;padding:2px 0 2px 12px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lg-leaf:hover{background:var(--n1,#f6f2ee)}.lg-leaf[data-ok]::after{content:"  copied";color:#2a8a4a;font-weight:700}
.pv-log{position:fixed;left:16px;bottom:16px;max-width:min(420px,80vw);max-height:40%;overflow:auto;background:rgba(20,16,15,.9);color:#f4ece2;border-radius:10px;padding:8px 10px;font:12px/1.5 "Space Mono",monospace;z-index:210}.pv-log .bad{color:#ffb3b3}
@media (max-width:700px){.lg-sheet{top:0;width:100vw}.lg-cond{grid-template-columns:1fr}.lg-kv{grid-template-columns:1fr 1fr}}`;
  document.head.append(css);
})();
