/* Template variables, versions and data merge for the Workshop editor (desk/templates.html).
   1. Variables: text can hold {client}, {handle}, {website}, {date}, {slide}, {slides}, {price}, {title}, {caption}
      and custom ones (T.vars = [{key, label, def}]). They fill from the client's details, the calendar post the
      design is for (T.target) and the slide position. "Show tokens" draws the {tokens} instead of the values.
   2. Data merge: load a CSV (paste, file or Google Sheets link), map columns to variables, picture layers and the
      version, preview each row, export every row as PNGs in a zip, or save them as calendar drafts or one carousel post.
   3. Versions: T.versions = [{id, name, ov}] holds what each version changes on top of the base (see calendar/templates.js).
      Picking a version opens it for editing with every usual tool; on switching or saving, the changes fold back into ov.
   The renderer (calendar/templates.js) applies T.version and fills tokens through window.cbVarsFor. */
(function () { if (window.cbVarsReady) return; window.cbVarsReady = true;
  const G = (n) => { try { return eval(n); } catch (e) { return undefined; } }; // the editor's let/const globals, by name
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const call = (n, ...a) => { const f = G(n); if (typeof f === "function") return f(...a); };
  const st = (m) => { const e = document.getElementById("st"); if (e) e.textContent = m; };
  const mark = () => { try { dirty = true; } catch (e) {} st("Unsaved changes"); };
  const uidv = () => Math.random().toString(36).slice(2, 9);
  const ED = () => G("T");
  const BUILT = [["client", "Client name"], ["handle", "Instagram handle"], ["website", "Website"], ["date", "Post date"], ["slide", "Slide number"], ["slides", "Number of slides"], ["title", "Post title"], ["price", "Price"], ["caption", "Post caption"]];
  let showTokens = false, rowVars = null;

  /* ---------- values ---------- */
  const fmtDate = (d) => { const x = d ? new Date(String(d).length <= 10 ? d + "T12:00:00" : d) : new Date(); return isNaN(x) ? String(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  function builtins(t) { const cid = (t && t.clientId) || G("cid") || "", cl = (G("clients") || {})[cid] || {}, ci = (G("cinfos") || {})[cid] || {}, V = {};
    if (cl.client) V.client = cl.client;
    let h = cl.handle || ci.handle || ci.instagram || ""; if (!h) { const l = (ci.links || []).find((x) => /instagram\.com\//i.test(x.url || "")); if (l) h = l.url.replace(/\/+$/, "").split("/").pop(); }
    if (h) V.handle = h.startsWith("@") ? h : "@" + h;
    const web = ci.website || cl.website || ""; if (web) V.website = web.replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const tg = t && t.target, p = tg && tg.col === "posts" ? (G("posts") || {})[tg.id] : null;
    V.date = fmtDate(p && p.date); if (p) { if (p.title) V.title = p.title; if (p.price) V.price = p.price; if (p.caption) V.caption = String(p.caption).split("\n")[0]; }
    const g = t && t.carousel && t.carousel.group; if (g) { const S = Object.values(G("tmpls") || {}).filter((x) => x.carousel && x.carousel.group === g).sort((a, b) => (a.carousel.slide || 0) - (b.carousel.slide || 0)); V.slides = S.length; V.slide = S.findIndex((x) => x.id === t.id) + 1 || (t.carousel.slide || 0) + 1; }
    else { V.slide = 1; V.slides = 1; }
    return V; }
  const customDefs = (t) => { const d = {}; for (const v of (t && t.vars) || []) if (v && v.key) d[v.key.toLowerCase()] = v.def == null ? "" : v.def; return d; };
  const allVars = (t, row) => ({ ...builtins(t), ...customDefs(t), ...(row || {}) });
  window.cbVarsFor = (t) => (showTokens && t.preview ? null : allVars(t, ED() && t.id === ED().id ? rowVars : null));
  window.cbVarRefresh = () => { clearTimeout(window.cbVarRefresh.t); window.cbVarRefresh.t = setTimeout(() => call("render"), 80); };
  const keysOf = (t) => [...BUILT.map(([k, n]) => [k, n]), ...((t && t.vars) || []).filter((v) => v.key).map((v) => [v.key, v.label || v.key])];
  const tokensIn = (t) => { const s = new Set(); for (const b of (t && t.boxes) || []) for (const k of ["ph", "sample", "text"]) String(b[k] || "").replace(/\{([a-z][a-z0-9_]*)\}/gi, (m, x) => s.add(x.toLowerCase())); return [...s]; };

  /* ---------- styles ---------- */
  const css = document.createElement("style"); css.textContent = `
.cbv-top{display:inline-flex;gap:6px;align-items:center;margin-left:6px}.cbv-top select,.cbv-top button{font:700 11px "Space Mono",monospace;text-transform:uppercase;border:2px solid #f4ece2aa;background:#2b2523;color:#f4ece2;padding:4px 8px;border-radius:8px;cursor:pointer;max-width:170px}
.cbv-ins{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0 10px}.cbv-ins select{flex:1;min-width:140px}
.cbv-pan{position:fixed;z-index:300;right:0;top:56px;bottom:0;width:min(460px,calc(100vw - 40px));background:#fff;color:#14100f;border-left:3px solid #14100f;box-shadow:-12px 0 40px rgba(0,0,0,.35);padding:16px;overflow:auto;display:grid;gap:12px;align-content:start}
.cbv-pan h2{font-size:22px;margin:0}.cbv-pan h3{font-size:15px;margin:6px 0 0}.cbv-pan .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.cbv-pan .sp{flex:1}.cbv-pan table{width:100%;border-collapse:collapse;font-size:13px}.cbv-pan td,.cbv-pan th{padding:4px;border-bottom:1px solid #0001;text-align:left;vertical-align:middle}.cbv-pan input[type=text]{width:100%;box-sizing:border-box}
.cbv-pan .tabs{display:flex;gap:4px}.cbv-pan .tabs button[aria-pressed=true]{background:#14100f;color:#fff}.cbv-pan code{background:#f4ece2;padding:1px 4px}
.cbv-m{position:fixed;inset:0;z-index:420;background:#14100fcc;display:grid;place-items:center}.cbv-m>div{background:#fff;color:#14100f;border:3px solid #14100f;box-shadow:6px 6px 0 #14100f;padding:18px;width:min(980px,96vw);max-height:92vh;overflow:auto;display:grid;gap:12px}
.cbv-m .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:760px){.cbv-m .cols{grid-template-columns:1fr}}
.cbv-m textarea{width:100%;min-height:110px;box-sizing:border-box;font:12px "Space Mono",monospace}.cbv-m canvas{width:100%;height:auto;border:2px solid #14100f;background:#eee}.cbv-m .map{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;font-size:13px}.cbv-m .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.cbv-m .sp{flex:1}
.cbv-m .bar{height:10px;border:2px solid #14100f}.cbv-m .bar i{display:block;height:100%;width:0;background:#ba132f}`;
  document.head.append(css);

  /* ---------- versions: open one for editing, fold edits back into its overrides ---------- */
  const isMedia = (v) => v && typeof v === "object" && (v instanceof HTMLImageElement || v instanceof HTMLCanvasElement || v instanceof HTMLVideoElement || (window.ImageBitmap && v instanceof ImageBitmap));
  const SKIP = new Set(["img", "maskImg", "sampleImg"]);
  const dcBox = (b) => { const o = {}; for (const k of Object.keys(b)) { const v = b[k]; o[k] = isMedia(v) ? v : v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v; } if (b.sampleImg) Object.defineProperty(o, "sampleImg", { value: b.sampleImg, writable: true, enumerable: false, configurable: true }); return o; };
  const plain = (b) => { const o = {}; for (const k of Object.keys(b)) if (!SKIP.has(k) && !k.startsWith("_") && !isMedia(b[k])) o[k] = b[k]; return JSON.parse(JSON.stringify(o)); };
  const TK = ["fill", "fillGrad", "bg", "w", "h", "photoLayer", "autoLayout", "bgVideo", "bgVkind", "layouts"];
  const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  let base = null, live = null; // base: the template without the open version; live: the T object that shows it
  function materialize(t, vid) { const m = window.cbApplyVersion({ ...t, versions: t.versions }, vid), n = { ...m, boxes: m.boxes.map(dcBox) };
    if (n.bg !== t.bg) n.bgImg = n.bg ? window.cbImgFor(n.bg) : null; n.version = vid; n._vEdit = 1; return n; }
  function fold() { const T = ED(); if (!base || !T || T !== live) { base = live = null; return; }
    const v = (T.versions || []).find((x) => x.id === T.version); if (v) { const ot = {}, ob = {}, add = [], bIds = new Map((base.boxes || []).map((b) => [b.id, b]));
      for (const k of TK) if (!same(T[k], base[k])) ot[k] = T[k] === undefined ? null : T[k];
      for (const b of T.boxes || []) { const o = bIds.get(b.id); if (!o) { add.push(plain(b)); continue; } const P = plain(b), Q = plain(o), d = {};
        for (const k of new Set([...Object.keys(P), ...Object.keys(Q)])) if (!same(P[k], Q[k])) d[k] = P[k] === undefined ? null : P[k]; if (Object.keys(d).length) ob[b.id] = d; }
      const ids = new Set((T.boxes || []).map((b) => b.id)), hide = (base.boxes || []).filter((b) => !ids.has(b.id)).map((b) => b.id);
      v.ov = { t: ot, b: ob, add, hide }; }
    // fields the version doesn't own (name, carousel, vars, target…) follow the open copy
    const keep = { ...base }; for (const k of Object.keys(T)) if (!TK.includes(k) && k !== "boxes" && k !== "bgImg" && k !== "_vEdit") keep[k] = T[k];
    keep.versions = T.versions; keep.version = T.version; delete keep._vEdit; setT(keep); base = live = null; }
  const setT = (x) => { try { T = x; } catch (e) {} };
  function openVersion(vid) { const T = ED(); if (!T) return; fold(); const t = ED(); if (!vid) { delete t.version; } else { t.version = vid; base = t; live = materialize(t, vid); setT(live); }
    mark(); try { if (!(G("T").boxes || []).some((b) => b.id === G("sel"))) sel = null; } catch (e) {} call("render"); call("paintBoxes"); call("paintProps"); paintTop(); paintPanel(); }
  // keep base in step when the editor opens another template
  const syncState = () => { const T = ED(); if (live && T !== live) base = live = null; if (T && !live && T.version && (T.versions || []).some((v) => v.id === T.version)) { base = T; live = materialize(T, T.version); setT(live); call("render"); call("paintBoxes"); } };
  const _save = window.save; if (typeof _save === "function") { window.save = async function () { const had = live && ED() === live ? ED().version : null; fold(); try { return await _save.apply(this, arguments); } finally { const T = ED(); if (had && T && T.version === had) { base = T; live = materialize(T, had); setT(live); call("render"); call("paintBoxes"); } } }; }
  const newVersion = async () => { const T = ED(); if (!T) return; const ask = window.cbAsk ? (q, o) => cbAsk(q, o) : (q, o) => Promise.resolve(prompt(q, (o || {}).value || ""));
    const name = await ask("Name the new version (for example Dark, Spanish, Story 9:16)", { value: "Version " + (((T.versions || []).length) + 1) }); if (!name) return;
    const m = /(\d{3,4})\s*[x×]\s*(\d{3,4})/.exec(name) || (/9:16|story|reel/i.test(name) ? [0, 1080, 1920] : /1:1|square/i.test(name) ? [0, 1080, 1080] : /4:5|portrait/i.test(name) ? [0, 1080, 1350] : null);
    fold(); const t = ED(), v = { id: "v" + uidv(), name: String(name).slice(0, 40), ov: { t: m ? { w: +m[1], h: +m[2] } : {}, b: {}, add: [], hide: [] } }; t.versions = [...(t.versions || []), v]; openVersion(v.id); };

  /* ---------- top bar: version picker and Data button ---------- */
  function paintTop() { const top = document.querySelector(".wstop"), T = ED(); if (!top || !T) return; let w = top.querySelector(".cbv-top");
    if (!w) { w = document.createElement("div"); w.className = "cbv-top"; const anchor = top.querySelector(".cbm-sw") || top.querySelector(".nm") || top.firstChild; anchor ? anchor.after(w) : top.append(w); }
    const V = T.versions || [];
    w.innerHTML = `<select aria-label="Version" title="Versions of this template: each one changes text, colours, sizes or layout on top of the base"><option value="">${V.length ? "Base" : "Versions"}</option>${V.map((v) => `<option value="${esc(v.id)}"${v.id === T.version ? " selected" : ""}>${esc(v.name)}</option>`).join("")}<option value="+new">New version…</option></select><button type="button" title="Variables, versions and data merge">Data</button>`;
    w.querySelector("select").onchange = (e) => { const v = e.target.value; if (v === "+new") { e.target.value = T.version || ""; newVersion(); } else openVersion(v); };
    w.querySelector("button").onclick = () => togglePanel(); }

  /* ---------- side panel ---------- */
  let pan = null, tab = "vars";
  function togglePanel(force) { if (pan && force !== true) { pan.remove(); pan = null; return; } if (!pan) { pan = document.createElement("div"); pan.className = "cbv-pan"; pan.setAttribute("aria-label", "Data"); document.body.append(pan); } paintPanel(); }
  function paintPanel() { if (!pan) return; const T = ED(); if (!T) { pan.innerHTML = ""; return; } const V = allVars(T), C = T.vars || [], VS = T.versions || [];
    const tabs = `<div class="row"><h2>Data</h2><span class="sp"></span><button type="button" class="btn sm" data-x>Close</button></div><div class="tabs">${[["vars", "Variables"], ["vers", "Versions"], ["merge", "Data merge"]].map(([k, n]) => `<button type="button" class="btn sm" data-tab="${k}" aria-pressed="${tab === k}">${n}</button>`).join("")}</div>`;
    let body = "";
    if (tab === "vars") body = `<p class="note">Type a token like <code>{client}</code> into any text layer, or use <b>Insert a variable</b> in its properties. The design shows the filled value.</p>
      <label class="row"><input type="checkbox" data-tok${showTokens ? " checked" : ""}> Show the tokens instead of the values</label>
      <h3>Filled automatically</h3><table>${BUILT.map(([k, n]) => `<tr><td><code>{${k}}</code></td><td>${esc(n)}</td><td>${V[k] != null && V[k] !== "" ? esc(V[k]) : '<span class="note">empty here</span>'}</td></tr>`).join("")}</table>
      <h3>Custom variables</h3><p class="note">Each has a default value. Data merge can fill them per row.</p>
      <table><tr><th>Token</th><th>Label</th><th>Default</th><th></th></tr>${C.map((v, i) => `<tr><td><input type="text" data-cv="${i}" data-k="key" value="${esc(v.key)}" aria-label="Token"></td><td><input type="text" data-cv="${i}" data-k="label" value="${esc(v.label || "")}" aria-label="Label"></td><td><input type="text" data-cv="${i}" data-k="def" value="${esc(v.def || "")}" aria-label="Default"></td><td><button type="button" class="btn sm del" data-cvx="${i}" aria-label="Remove variable">Remove</button></td></tr>`).join("")}</table>
      <div class="row"><button type="button" class="btn sm" data-cvadd>Add a variable</button></div>`;
    if (tab === "vers") body = `<p class="note">One template, several versions: light and dark, other languages, other sizes. Pick one at the top to edit it; whatever you change there only changes that version.</p>
      <table><tr><td><b>Base</b></td><td>${!T.version ? "Showing" : `<button type="button" class="btn sm" data-vo="">Open</button>`}</td><td></td></tr>${VS.map((v) => `<tr><td><input type="text" data-vn="${esc(v.id)}" value="${esc(v.name)}" aria-label="Version name"></td><td>${T.version === v.id ? "Showing" : `<button type="button" class="btn sm" data-vo="${esc(v.id)}">Open</button>`}</td><td><button type="button" class="btn sm" data-vd="${esc(v.id)}">Duplicate</button> <button type="button" class="btn sm del" data-vx="${esc(v.id)}">Delete</button></td></tr>`).join("")}</table>
      <div class="row"><button type="button" class="btn sm" data-vnew>New version</button></div><p class="note">The version shown when you save is the one used in Make a post and the calendar.</p>`;
    if (tab === "merge") body = `<p class="note">Make many designs from one template: load a sheet, match its columns to variables and pictures, check each row, then export them all.</p><div class="row"><button type="button" class="btn sm hot" data-mg>Open data merge</button></div>`;
    pan.innerHTML = tabs + body;
    pan.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; const T = ED();
      if (b.dataset.x != null) return togglePanel(); if (b.dataset.tab) { tab = b.dataset.tab; return paintPanel(); }
      if (b.dataset.cvadd != null) { T.vars = [...(T.vars || []), { key: "var" + ((T.vars || []).length + 1), label: "", def: "" }]; mark(); paintPanel(); call("render"); return; }
      if (b.dataset.cvx != null) { T.vars = T.vars.filter((_, i) => i !== +b.dataset.cvx); if (base) base.vars = T.vars; mark(); paintPanel(); call("render"); return; }
      if (b.dataset.vo != null) return openVersion(b.dataset.vo); if (b.dataset.vnew != null) return newVersion();
      if (b.dataset.vd) { fold(); const t = ED(), o = t.versions.find((v) => v.id === b.dataset.vd); t.versions = [...t.versions, { id: "v" + uidv(), name: o.name + " copy", ov: JSON.parse(JSON.stringify(o.ov || {})) }]; mark(); openVersion(t.version || ""); return; }
      if (b.dataset.vx) { const id = b.dataset.vx; (window.cbConfirm ? cbConfirm("Delete this version? The base stays as it is.") : Promise.resolve(confirm("Delete this version?"))).then((ok) => { if (!ok) return; if (ED().version === id) openVersion(""); const t = ED(); t.versions = t.versions.filter((v) => v.id !== id); if (!t.versions.length) delete t.versions; mark(); paintTop(); paintPanel(); call("render"); }); return; }
      if (b.dataset.mg != null) return openMerge(); };
    pan.oninput = (e) => { const T = ED(), x = e.target;
      if (x.dataset.tok != null) { showTokens = x.checked; call("render"); return; }
      if (x.dataset.cv != null) { const v = T.vars[+x.dataset.cv]; v[x.dataset.k] = x.dataset.k === "key" ? x.value.toLowerCase().replace(/[^a-z0-9_]/g, "") : x.value; if (base) base.vars = T.vars; mark(); call("render"); return; }
      if (x.dataset.vn) { const v = (T.versions || []).find((q) => q.id === x.dataset.vn); if (v) { v.name = x.value.slice(0, 40); mark(); paintTop(); } } }; }

  /* ---------- Insert a variable, in a text layer's properties ---------- */
  let lastTa = null; document.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches('#props [data-p="ph"],#props [data-p="sample"]')) lastTa = e.target; });
  function injectIns() { const P = document.getElementById("props"), T = ED(); if (!P || !T || P.querySelector(".cbv-ins")) return; const ta = P.querySelector('[data-p="sample"]') || P.querySelector('[data-p="ph"]'); if (!ta) return;
    const d = document.createElement("div"); d.className = "cbv-ins";
    d.innerHTML = `<select aria-label="Insert a variable"><option value="">Insert a variable…</option>${keysOf(T).map(([k, n]) => `<option value="${esc(k)}">${esc(n)} {${esc(k)}}</option>`).join("")}<option value="+new">New custom variable…</option></select>`;
    (ta.closest("label") || ta).after(d);
    d.querySelector("select").onchange = async (e) => { let k = e.target.value; e.target.value = ""; if (!k) return; const T = ED();
      if (k === "+new") { const ask = window.cbAsk ? (q, o) => cbAsk(q, o) : (q) => Promise.resolve(prompt(q)); const n = await ask("Name the variable (letters, numbers and _)", { value: "offer" }); k = String(n || "").toLowerCase().replace(/[^a-z0-9_]/g, ""); if (!k) return;
        if (!(T.vars || []).some((v) => v.key === k)) { const def = await ask("Default value for {" + k + "}", { value: "" }); T.vars = [...(T.vars || []), { key: k, label: n, def: def || "" }]; } }
      const el = lastTa && lastTa.isConnected ? lastTa : P.querySelector('[data-p="sample"]') || P.querySelector('[data-p="ph"]'); if (!el) return;
      const tok = "{" + k + "}", s = el.selectionStart ?? el.value.length, en = el.selectionEnd ?? s; el.value = el.value.slice(0, s) + tok + el.value.slice(en); el.focus(); el.setSelectionRange(s + tok.length, s + tok.length);
      el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); mark(); call("render"); paintPanel(); }; }

  /* ---------- CSV ---------- */
  function parseCSV(text) { const rows = [], d = /\t/.test(text.split("\n")[0]) && !/,/.test(text.split("\n")[0]) ? "\t" : ","; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"') q = true; else if (c === d) { row.push(f); f = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); f = ""; if (row.some((x) => x !== "")) rows.push(row); row = []; } else f += c; }
    row.push(f); if (row.some((x) => x !== "")) rows.push(row); const H = (rows.shift() || []).map((h) => h.trim()); return { head: H, rows: rows.map((r) => Object.fromEntries(H.map((h, i) => [h, (r[i] || "").trim()]))) }; }
  const sheetURL = (u) => { const m = /docs\.google\.com\/spreadsheets\/d\/([^/]+)/.exec(u); if (!m || /output=csv|format=csv/.test(u)) return u; const g = /[#&?]gid=(\d+)/.exec(u); return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${g ? "&gid=" + g[1] : ""}`; };
  const loadPic = (u) => new Promise((r) => { if (!u) return r(null); const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = /^(https?:|data:|blob:|\/)/.test(u) ? u : new URL("../calendar/" + u, location.href).href; });
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

  /* ---------- Data merge ---------- */
  function openMerge() { if (!ED()) return;
    const tpl = clone0(ED()), pics = (tpl.boxes || []).filter((b) => b.type === "image" || b.type === "photo"), V = [...new Set([...keysOf(tpl).map(([k]) => k), ...tokensIn(tpl)])];
    let data = { head: [], rows: [] }, map = {}, idx = 0;
    const m = document.createElement("div"); m.className = "cbv-m"; m.innerHTML = `<div role="dialog" aria-label="Data merge"><div class="row"><h2 style="margin:0">Data merge</h2><span class="sp"></span><button type="button" class="btn sm" data-x>Close</button></div>
      <div class="cols"><div style="display:grid;gap:10px;align-content:start">
        <b>1. Load the data</b><p class="note" style="margin:0">The first row holds the column names. Paste CSV, upload a .csv file, or paste a Google Sheets link (the sheet must be shared to anyone with the link, or published to the web as CSV).</p>
        <textarea data-csv placeholder="name,price,photo&#10;Rose candle,£18,https://…"></textarea>
        <div class="row"><input type="file" accept=".csv,.tsv,text/csv" data-file hidden><button type="button" class="btn sm" data-up>Upload CSV</button><input type="url" data-url placeholder="Google Sheets link" style="flex:1;min-width:160px"><button type="button" class="btn sm" data-get>Load link</button></div>
        <div data-map></div></div>
      <div style="display:grid;gap:8px;align-content:start"><b>2. Check each row</b><canvas data-cv width="540" height="675"></canvas><div class="row"><button type="button" class="btn sm" data-p="-1" aria-label="Previous row">Previous</button><span data-n class="note">No data yet</span><button type="button" class="btn sm" data-p="1" aria-label="Next row">Next</button></div>
        <b>3. Export</b><div class="row"><button type="button" class="btn sm hot" data-zip>Download PNGs (zip)</button><button type="button" class="btn sm" data-drafts>Save as calendar drafts</button><button type="button" class="btn sm" data-car>Save as one carousel post</button></div><div class="bar" hidden><i></i></div><p class="note" data-msg></p></div></div></div>`;
    document.body.append(m); const $m = (s) => m.querySelector(s), msg = (t) => $m("[data-msg]").textContent = t;
    const close = () => { m.remove(); }; m.addEventListener("click", (e) => { if (e.target === m) close(); });
    const load = (text) => { data = parseCSV(text); idx = 0; map = {}; const H = data.head;
      for (const k of V) { const h = H.find((x) => norm(x) === norm(k)); if (h) map["v:" + k] = h; }
      for (const b of pics) { const h = H.find((x) => norm(x) === norm(b.label || "")) || H.find((x) => /photo|image|picture|img|url/i.test(x) && pics.length === 1); if (h) map["i:" + b.id] = h; }
      { const h = H.find((x) => /^version$/i.test(x)); if (h) map.ver = h; } paintMap(); preview(); };
    const opt = (cur) => `<option value="">Not used</option>${data.head.map((h) => `<option${cur === h ? " selected" : ""}>${esc(h)}</option>`).join("")}`;
    function paintMap() { if (!data.head.length) { $m("[data-map]").innerHTML = ""; return; }
      $m("[data-map]").innerHTML = `<b>Match the columns</b> <span class="note">${data.rows.length} rows</span><div class="map" style="margin-top:6px">${V.map((k) => `<span><code>{${esc(k)}}</code></span><select data-mk="v:${esc(k)}">${opt(map["v:" + k])}</select>`).join("")}
        ${pics.map((b) => `<span>Picture: ${esc(b.label || "Image")}</span><select data-mk="i:${esc(b.id)}">${opt(map["i:" + b.id])}</select>`).join("")}
        ${(tpl.versions || []).length ? `<span>Version (by name)</span><select data-mk="ver">${opt(map.ver)}</select>` : ""}
        <span>Post title</span><select data-mk="p:title">${opt(map["p:title"])}</select><span>Post caption</span><select data-mk="p:caption">${opt(map["p:caption"])}</select><span>Post date</span><select data-mk="p:date">${opt(map["p:date"])}</select></div>`;
      $m("[data-map]").onchange = (e) => { const k = e.target.dataset.mk; if (!k) return; if (e.target.value) map[k] = e.target.value; else delete map[k]; preview(); }; }
    async function renderRow(r, cv) { const vid = map.ver ? ((tpl.versions || []).find((v) => norm(v.name) === norm(r[map.ver])) || {}).id : tpl.version;
      let t = vid ? window.cbApplyVersion(tpl, vid) : tpl; t = { ...t, _vEdit: 1, preview: 0, boxes: (t.boxes || []).map((b) => ({ ...b })) }; delete t.version;
      const photos = {}; for (const b of t.boxes) { const col = map["i:" + b.id], u = col && r[col]; if (!u) continue; const im = await loadPic(u); if (!im) continue; if (b.type === "photo") photos[b.id] = im; else { b.url = u; b.img = im; } }
      const row = {}; for (const k of V) { const col = map["v:" + k]; if (col) row[k] = r[col]; } t._vars = allVars(t, row);
      const F = {}; for (const b of t.boxes) if (b.type === "text" && !b.fixed) F[b.id] = b.sample || b.ph || ""; // the words shown in the editor, with the row's values in them
      window.cbRenderCustom(cv, t, call("brand") || {}, F, photos, G("logoImg")); return cv; }
    async function preview() { const n = data.rows.length; $m("[data-n]").textContent = n ? `Row ${idx + 1} of ${n}` : "No data yet"; if (!n) return; const cv = $m("[data-cv]"); try { await renderRow(data.rows[idx], cv); } catch (e) { msg(e.message); } }
    const titleOf = (r, i) => (map["p:title"] && r[map["p:title"]]) || (tpl.name || "Design") + " " + (i + 1);
    const blobOf = (cv) => new Promise((res, rej) => { try { cv.toBlob((b) => b ? res(b) : rej(new Error("A picture couldn’t be read. Its link must allow other sites to use it.")), "image/png"); } catch (e) { rej(new Error("A picture blocks export: its link must allow other sites to use it. Upload it to the library and use that link.")); } });
    async function each(fn) { const bar = $m(".bar"), n = data.rows.length; if (!n) { msg("Load some data first."); return false; } bar.hidden = false; m.querySelectorAll("button").forEach((b) => b.disabled = true);
      try { for (let i = 0; i < n; i++) { const cv = document.createElement("canvas"); await renderRow(data.rows[i], cv); await fn(cv, data.rows[i], i); bar.firstChild.style.width = ((i + 1) / n * 100) + "%"; } return true; }
      catch (e) { msg(e.message); return false; } finally { m.querySelectorAll("button").forEach((b) => b.disabled = false); } }
    const API = G("api"), cid = G("cid");
    const upload = async (blob, name) => (await API("upload?client=" + encodeURIComponent(cid) + "&kind=posts&name=" + encodeURIComponent(name + ".png"), { method: "POST", headers: { "content-type": "image/png" }, body: blob }));
    const putPost = (p) => API("docs/posts/" + p.id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
    const newPost = (r, media, i) => ({ id: "p" + Date.now().toString(36) + i, clientId: cid, title: titleOf(r, i), caption: (map["p:caption"] && r[map["p:caption"]]) || "", date: (map["p:date"] && r[map["p:date"]]) || "", status: "Draft", media, published: {}, autoErrors: {}, feedback: [], updated: new Date().toISOString() });
    m.onclick = async (e) => { const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.x != null) return close(); if (b.dataset.up != null) return $m("[data-file]").click();
      if (b.dataset.p) { const n = data.rows.length; if (!n) return; idx = (idx + +b.dataset.p + n) % n; return preview(); }
      if (b.dataset.get != null) { const u = $m("[data-url]").value.trim(); if (!u) return; msg("Loading…"); try { const r = await fetch(sheetURL(u)); if (!r.ok) throw 0; const tx = await r.text(); if (/^\s*<!doctype|<html/i.test(tx)) throw 0; $m("[data-csv]").value = tx; load(tx); msg(""); } catch (x) { msg("Couldn’t read that link. In Google Sheets use File, Share, Publish to web, pick CSV, and paste that link; or download the CSV and upload it."); } return; }
      if (b.dataset.zip != null) { msg("Making the pictures…"); if (!window.JSZip) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"; s.onload = res; s.onerror = rej; document.head.append(s); }).catch(() => {});
        if (!window.JSZip) return msg("Couldn’t load the zip maker. Check the connection and try again.");
        const z = new JSZip(), used = new Set(); if (await each(async (cv, r, i) => { let n = String(titleOf(r, i)).replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "design-" + (i + 1); while (used.has(n)) n += "-" + (i + 1); used.add(n); z.file(n + ".png", await blobOf(cv)); })) {
          const blob = await z.generateAsync({ type: "blob" }), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = (tpl.name || "designs").replace(/[^\w\- ]+/g, "") + ".zip"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg("Downloaded " + data.rows.length + " pictures."); } return; }
      if (b.dataset.drafts != null) { msg("Saving drafts…"); let n = 0; if (await each(async (cv, r, i) => { const up = await upload(await blobOf(cv), titleOf(r, i)); const p = newPost(r, [{ id: up.id || String(Date.now()), url: up.url, kind: "image", type: "image/png", design: tpl.id }], i); await putPost(p); const P = G("posts"); if (P) P[p.id] = p; n++; })) msg("Saved " + n + " drafts. They are in the calendar under unscheduled drafts."); return; }
      if (b.dataset.car != null) { msg("Saving the carousel…"); const media = []; if (await each(async (cv, r, i) => { const up = await upload(await blobOf(cv), titleOf(r, i)); media.push({ id: up.id || String(Date.now() + i), url: up.url, kind: "image", type: "image/png", design: tpl.id }); })) {
          const r0 = data.rows[0] || {}, p = newPost(r0, media, 0); p.title = (tpl.name || "Carousel") + " (" + media.length + " slides)"; await putPost(p).catch((x) => msg(x.message)); const P = G("posts"); if (P) P[p.id] = p; msg("Saved one draft post with " + media.length + " slides."); } return; } };
    $m("[data-file]").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; const tx = await f.text(); $m("[data-csv]").value = tx; load(tx); };
    let pt = 0; $m("[data-csv]").oninput = (e) => { clearTimeout(pt); pt = setTimeout(() => load(e.target.value), 300); }; }
  const clone0 = (t) => { const fold0 = (base && ED() === live) ? (fold(), ED()) : t, c = { ...fold0, boxes: (fold0.boxes || []).map(dcBox) }; if (fold0.version) { base = fold0; live = materialize(fold0, fold0.version); setT(live); } return c; };

  window.cbVarsApi = { openVersion, fold, parseCSV, sheetURL, allVars, openMerge, togglePanel }; // also used by tests

  /* ---------- keep the UI in step with the editor's repaints ---------- */
  let q = 0; new MutationObserver(() => { clearTimeout(q); q = setTimeout(() => { syncState(); const top = document.querySelector(".wstop"); if (top && !top.querySelector(".cbv-top")) paintTop(); injectIns(); const b = document.getElementById("t-save"); if (b && b.onclick && b.onclick !== window.save && typeof window.save === "function" && window.save !== _save) b.onclick = window.save; }, 50); }).observe(document.body, { childList: true, subtree: true });
})();
