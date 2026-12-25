/* Sorting for the Asset library pages (desk/assets.html, calendar/assets.html).
   Two layers: a category says what a file is (Icons, Photos, or one of the brand's own), themes say what it goes with
   (Paper, Christmas) and a file can have several. Kept on the brand doc: files[].cat, files[].themes, assetCats, assetThemes. */
(function () {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const tidy = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const RESERVED = ["All", "Product photos"];
  const own = (c) => !CB_ASSET_CATS.includes(c) && !RESERVED.includes(c);

  /* ---------- the changes, on the brand doc ---------- */
  // each returns the name used: an existing one is reused whatever its capitals
  function addName(b, kind, name) { name = tidy(name); if (!name || (kind === "cat" && RESERVED.some((x) => same(x, name)))) return "";
    const list = kind === "cat" ? cbAssetCats(b) : cbAssetThemes(b), hit = list.find((x) => same(x, name)); if (hit) return hit;
    const k = kind === "cat" ? "assetCats" : "assetThemes"; b[k] = [...(b[k] || []), name]; return name; }
  const setCat = (f, c) => { f.cat = c; };
  const addTheme = (f, t) => { if (!(f.themes || []).includes(t)) f.themes = [...(f.themes || []), t]; };
  const dropTheme = (f, t) => { f.themes = (f.themes || []).filter((x) => x !== t); if (!f.themes.length) delete f.themes; };
  // renaming onto a name that is already there joins the two
  function rename(b, kind, from, to) { to = tidy(to); if (!to || to === from || (kind === "cat" && RESERVED.some((x) => same(x, to)))) return from;
    const k = kind === "cat" ? "assetCats" : "assetThemes", names = kind === "cat" ? cbAssetCats(b) : cbAssetThemes(b); to = names.find((x) => x !== from && same(x, to)) || to;
    const list = b[k] || []; b[k] = [...new Set(list.includes(from) ? list.map((x) => x === from ? to : x) : [...list, to])].filter((x) => kind !== "cat" || own(x));
    (b.files || []).forEach((f) => { if (kind === "cat") { if (f.cat === from) f.cat = to; } else if ((f.themes || []).includes(from)) f.themes = [...new Set(f.themes.map((x) => x === from ? to : x))]; }); return to; }
  // the files stay: they go back to the category their name and type suggest
  function remove(b, kind, name) { const k = kind === "cat" ? "assetCats" : "assetThemes"; b[k] = (b[k] || []).filter((x) => x !== name);
    (b.files || []).forEach((f) => { if (kind === "theme") dropTheme(f, name); else if (f.cat === name) { delete f.cat; f.cat = (cbAssets({ files: [f] }, { docs: true })[0] || {}).cat || "Other"; } }); }

  /* ---------- the page ---------- */
  // P: { b(), save(), paint(), side, tools, grid, search(), assets(), upload(files, cat, theme) }
  function make(P) {
    const S = { cat: "All", theme: "", picked: new Set(), empty: false };
    const files = () => P.b().files || [], done = () => { P.save(); P.paint(); };
    const ask = async (kind) => { const n = await cbAsk(kind === "cat" ? "Name the new category" : "Name the new theme", { placeholder: kind === "cat" ? "Packaging" : "Christmas", ok: "Add" }); return n ? addName(P.b(), kind, n) : ""; };
    const inCat = (a, c = S.cat) => c === "All" || a.cat === c, inTheme = (a, t = S.theme) => !t || (a.themes || []).includes(t);
    const shown = () => P.assets().filter((a) => inCat(a) && inTheme(a) && cbAssetMatch(a, P.search()));
    const apply = (idx, fn) => { idx.forEach((i) => { const f = files()[i]; if (f) fn(f); }); done(); };
    const moved = (e) => { const i = e.dataTransfer.getData("text/cb-asset"); if (i === "") return null; const f = files()[+i]; return f && S.picked.has(f.url) ? pickedIdx() : [+i]; };
    const pickedIdx = () => files().flatMap((f, i) => S.picked.has(f.url) ? [i] : []);
    const opts = (list, on) => list.map((c) => `<option value="${esc(c)}"${own(c) ? " data-noi18n" : ""}${c === on ? " selected" : ""}>${esc(c)}</option>`).join("");
    const nm = (c, mine) => `<span${mine ? " data-noi18n" : ""}>${esc(c)}</span>`;

    function side() { const A = P.assets(), b = P.b(), T = A.filter((a) => inTheme(a)), C = A.filter((a) => inCat(a)), n = (c) => T.filter((a) => a.cat === c).length, total = (c) => A.some((a) => a.cat === c);
      const all = [...cbAssetCats(b), ...(total("Product photos") ? ["Product photos"] : [])], cats = all.filter((c) => S.empty || total(c) || c === S.cat || (b.assetCats || []).includes(c)), hid = all.length - cats.length, themes = cbAssetThemes(b);
      P.side.innerHTML = `<h2>Categories</h2><div class="cl">${["All", ...cats].map((c) => `<button type="button" data-c="${esc(c)}" aria-pressed="${c === S.cat}">${nm(c, own(c))}<span>${c === "All" ? T.length : n(c)}</span></button>`).join("")}<button type="button" class="nw" data-new="cat">New category</button>${hid || S.empty ? `<button type="button" class="nw" data-empty>${S.empty ? "Hide empty ones" : "Show empty ones"}</button>` : ""}</div>
        <h2>Themes</h2><div class="cl">${themes.map((t) => `<button type="button" data-t="${esc(t)}" aria-pressed="${t === S.theme}">${nm(t, true)}<span>${C.filter((a) => inTheme(a, t)).length}</span></button>`).join("")}<button type="button" class="nw" data-new="theme">New theme</button></div>`;
      P.side.querySelectorAll("[data-c],[data-t]").forEach((el) => { const c = el.dataset.c, t = el.dataset.t;
        el.onclick = () => { if (c != null) S.cat = c; else S.theme = S.theme === t ? "" : t; S.picked.clear(); P.paint(); };
        if (c === "All" || c === "Product photos") return;
        el.ondragover = (e) => { e.preventDefault(); el.classList.add("drop"); }; el.ondragleave = () => el.classList.remove("drop");
        el.ondrop = (e) => { e.preventDefault(); el.classList.remove("drop"); const I = moved(e); if (I) apply(I, (f) => c != null ? setCat(f, c) : addTheme(f, t)); else if (e.dataTransfer.files.length) P.upload([...e.dataTransfer.files], c != null ? c : S.cat, t != null ? t : S.theme); }; });
      P.side.querySelectorAll("[data-new]").forEach((x) => x.onclick = async () => { const k = x.dataset.new, v = await ask(k); if (!v) return; if (k === "cat") S.cat = v; else S.theme = v; done(); });
      const e = P.side.querySelector("[data-empty]"); if (e) e.onclick = () => { S.empty = !S.empty; P.paint(); }; }

    function tools() { const b = P.b(), urls = new Set(files().map((f) => f.url)); S.picked.forEach((u) => urls.has(u) || S.picked.delete(u)); const k = S.picked.size, has = [...new Set(files().filter((f) => S.picked.has(f.url)).flatMap((f) => f.themes || []))];
      const open = [S.cat !== "All" && own(S.cat) ? ["cat", S.cat] : null, S.theme ? ["theme", S.theme] : null].filter(Boolean), can = shown().filter((a) => a.from === "file");
      P.tools.className = "sorts" + (k ? " on" : ""); P.tools.innerHTML = k ? `<b>${k} selected</b><select data-mv aria-label="Move to a category"><option value="">Move to…</option>${opts(cbAssetCats(b))}<option value="+">New category…</option></select><select data-at aria-label="Add a theme"><option value="">Add theme…</option>${opts(cbAssetThemes(b))}<option value="+">New theme…</option></select>${has.length ? `<select data-dt aria-label="Take off a theme"><option value="">Take off theme…</option>${opts(has)}</select>` : ""}${can.length > k ? `<button type="button" class="btn sm" data-all>Select all ${can.length}</button>` : ""}<button type="button" class="btn sm" data-none>Done</button>`
        : open.map(([w, v]) => `<span class="op"><b data-noi18n>${esc(v)}</b><button type="button" class="btn sm" data-ren="${w}">Rename</button><button type="button" class="btn sm" data-del="${w}">Delete</button></span>`).join("") + (can.length ? `<button type="button" class="btn sm" data-all>Select all ${can.length}</button>` : "");
      const on = (s, fn) => P.tools.querySelectorAll(s).forEach((x) => fn(x)), cur = (w) => w === "cat" ? S.cat : S.theme;
      on("[data-mv]", (x) => x.onchange = async () => { const v = x.value === "+" ? await ask("cat") : x.value; if (!v) { x.value = ""; return; } const I = pickedIdx(); S.picked.clear(); apply(I, (f) => setCat(f, v)); });
      on("[data-at]", (x) => x.onchange = async () => { const v = x.value === "+" ? await ask("theme") : x.value; if (!v) { x.value = ""; return; } apply(pickedIdx(), (f) => addTheme(f, v)); });
      on("[data-dt]", (x) => x.onchange = () => { if (x.value) apply(pickedIdx(), (f) => dropTheme(f, x.value)); });
      on("[data-all]", (x) => x.onclick = () => { can.forEach((a) => S.picked.add(a.url)); P.paint(); });
      on("[data-none]", (x) => x.onclick = () => { S.picked.clear(); P.paint(); });
      on("[data-ren]", (x) => x.onclick = async () => { const w = x.dataset.ren, v = await cbAsk("Rename it to", { value: cur(w), ok: "Rename" }); if (!v) return; const to = rename(P.b(), w, cur(w), v); if (w === "cat") S.cat = to; else S.theme = to; done(); });
      on("[data-del]", (x) => x.onclick = async () => { const w = x.dataset.del; if (!(await cbConfirm(w === "cat" ? "Delete this category? Its files stay in the library." : "Delete this theme? Its files stay in the library.", { ok: "Delete", danger: true }))) return; remove(P.b(), w, cur(w)); if (w === "cat") S.cat = "All"; else S.theme = ""; done(); }); }

    // the parts of a card
    const tick = (a) => `<label class="pk"><input type="checkbox" data-pk="${esc(a.url)}"${S.picked.has(a.url) ? " checked" : ""} aria-label="Select ${esc(a.name || "file")}"></label>`;
    const fields = (a) => { const th = a.themes || [], rest = cbAssetThemes(P.b()).filter((t) => !th.includes(t)); return `<select data-k="${a.i}" aria-label="Category">${opts(cbAssetCats(P.b()), a.cat)}<option value="+">New category…</option></select>
      <div class="th">${th.map((t) => `<button type="button" data-tx="${a.i}" data-v="${esc(t)}" title="Take off this theme" data-noi18n>${esc(t)}<svg viewBox="0 0 10 10" width="9" height="9" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7"/></svg></button>`).join("")}<select data-ta="${a.i}" aria-label="Add a theme"><option value="">Add theme…</option>${opts(rest)}<option value="+">New theme…</option></select></div>`; };
    function wire() { const g = P.grid;
      g.querySelectorAll("[data-pk]").forEach((x) => x.onchange = () => { S.picked[x.checked ? "add" : "delete"](x.dataset.pk); x.closest(".card").classList.toggle("sel", x.checked); tools(); });
      g.querySelectorAll("[data-k]").forEach((x) => x.onchange = async () => { const v = x.value === "+" ? await ask("cat") : x.value; if (!v) return P.paint(); apply([+x.dataset.k], (f) => setCat(f, v)); });
      g.querySelectorAll("[data-ta]").forEach((x) => x.onchange = async () => { const v = x.value === "+" ? await ask("theme") : x.value; if (!v) return P.paint(); apply([+x.dataset.ta], (f) => addTheme(f, v)); });
      g.querySelectorAll("[data-tx]").forEach((x) => x.onclick = () => apply([+x.dataset.tx], (f) => dropTheme(f, x.dataset.v))); }
    return { S, side, tools, tick, fields, wire, shown, reset() { S.cat = "All"; S.theme = ""; S.picked.clear(); } };
  }
  if (!document.getElementById("cbs-css")) { const st = document.createElement("style"); st.id = "cbs-css"; st.textContent = `
.lay{grid-template-columns:200px minmax(0,1fr)}.cats h2{font:600 13px Inter,system-ui,sans-serif;margin:0 0 2px;letter-spacing:0;text-transform:none}.cats .cl+h2{margin-top:14px}.cats .cl{display:grid;gap:4px}
.cats button{align-items:center;gap:8px}.cats button span:first-child{min-width:0;overflow-wrap:anywhere}.cats .nw{border-style:dashed!important}
.sorts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;font:14px Inter,system-ui,sans-serif}.sorts:empty{display:none}.sorts .op{display:inline-flex;gap:6px;align-items:center;margin-right:8px}
.sorts select{border:1px solid currentColor;padding:7px 8px;font:14px Inter,system-ui,sans-serif;background:var(--bg,#fff);color:inherit;max-width:180px}
.sorts.on{position:sticky;top:0;z-index:5;background:var(--bg,#fff);border:2px solid var(--ink);padding:10px}
.bar input[type=search]{flex:1 1 230px;min-width:0;max-width:340px}.card{grid-template-rows:auto 1fr}.card .bd{align-content:start}.card .im{position:relative}.card .pk{position:absolute;top:0;left:0;padding:8px;cursor:pointer;z-index:1}.card .pk input{width:20px;height:20px;margin:0;padding:0;accent-color:var(--ink);display:block;cursor:pointer}.card.sel{outline:3px solid var(--ink);outline-offset:2px}
.card .mo{flex:1 1 auto;display:flex;flex-wrap:wrap;min-width:0}.card .mo summary{list-style:none;cursor:pointer;flex:1;justify-content:center;text-align:center}.card .mo summary::-webkit-details-marker{display:none}.card .mo[open]{flex-basis:100%}.card .mo>div{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;width:100%}
.card .th{display:flex;flex-wrap:wrap;gap:5px}.card .th button{display:inline-flex;align-items:center;gap:5px;border:1px solid currentColor;border-radius:999px;background:none;color:inherit;font:600 11.5px Inter,system-ui,sans-serif;padding:4px 8px;cursor:pointer}.card .th select{flex:1 1 100px;width:auto;font-size:12px}
@media (max-width:760px){.lay{grid-template-columns:minmax(0,1fr)!important}.cats{min-width:0}.cats .cl{display:flex;overflow-x:auto;gap:6px;padding:2px 2px 6px;scrollbar-width:none}.cats .cl::-webkit-scrollbar{display:none}.cats .cl button{flex:0 0 auto;min-height:40px;white-space:nowrap}
.grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))!important}.card input[type=text],.card select,.sorts select{font-size:16px!important}.card .th button{min-height:34px}.card .pk{padding:10px}.card .pk input{width:24px;height:24px}}`; document.head.append(st); }
  window.cbAssetSort = make; Object.assign(make, { addName, rename, remove, addTheme, dropTheme });
})();
