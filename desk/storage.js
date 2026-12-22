/* Storage page: limits, space per client, rules, unused and duplicate files (worker/storage.js answers). Every clean-up asks first. */
(() => {
  const box = $("#more"), KINDS = [["photos", "Photos"], ["videos", "Videos"], ["documents", "Documents"], ["drafts", "Drafts"], ["other", "Other"]];
  const WHY = { "server-old": "the studio server needs the studio-store 1.6 update first", "server-off": "the studio server is off" };
  const size = (b) => !b ? "0" : b >= 1e12 ? (b / 1e12).toFixed(2) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
  const call = async (p, body) => { const r = await fetch("/calendar/api/storage/" + p, body ? { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin" }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Error " + r.status); return d; };
  const ask = (t, ok) => window.cbConfirm ? cbConfirm(t, { ok, danger: true }) : Promise.resolve(confirm(t));
  const say = (t) => (window.cbAlert || alert)(t);
  const many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  let D = null;
  const limit = (name, used, max, note) => { const p = max ? used / max : 0; return `<div class="lim"><div class="t"><b>${name}</b><span>${note || `${size(used)} of ${size(max)} (${Math.round(p * 100)}%)`}</span></div>${note ? "" : `<div class="bar${p >= D.warnAt ? " hi" : ""}"><i style="width:${Math.min(100, Math.max(1, p * 100)).toFixed(1)}%"></i></div>`}</div>`; };
  const fileRow = (f, i, group) => `<div class="row"><label class="pick"><input type="checkbox" data-k="${esc(f.key)}" data-g="${group}"${f.canDelete || group === "move" ? "" : " disabled"}>${/^image\//.test(f.type) ? `<img loading="lazy" src="/calendar/m/${encodeURIComponent(f.key)}" alt="">` : ""}<span>${esc(f.type || "File")} · ${size(f.size)}${f.at ? " · " + esc(new Date(f.at).toLocaleDateString()) : ""}<br><small>${f.where ? "Used in " + esc(f.where) : f.canDelete ? "Not used anywhere" : "Not used, but too new to delete"}</small></span></label><a class="btn sm" href="/calendar/m/${encodeURIComponent(f.key)}" target="_blank" rel="noopener">Open</a></div>`;
  const picked = (g) => [...box.querySelectorAll(`input[data-g="${g}"]:checked`)].map((x) => x.dataset.k);
  const actions = (g, label) => `<div class="act"><label><input type="checkbox" data-all="${g}"> Select all</label><button class="btn sm hot" data-do="${g}">${label}</button></div>`;

  function paint() { const s = D.server, R = D.rules, full = s && s.total ? 1 - s.free / s.total : 0, warn = [];
    if (D.db.used / D.db.limit >= D.warnAt) warn.push(`The Cloudflare database is ${Math.round(D.db.used / D.db.limit * 100)}% full.`); if (full >= D.warnAt) warn.push(`The studio server is ${Math.round(full * 100)}% full.`);
    box.innerHTML = `<section class="box"><h2>Limits</h2>${warn.map((w) => `<p class="limwarn" role="alert">${esc(w)} Free some space below.</p>`).join("")}
      ${limit("Cloudflare database (D1)", D.db.used, D.db.limit)}${limit("Cloudflare files (R2)", 0, D.r2.limit, `Not used by the app · ${size(D.r2.limit)} free`)}${limit("Cloudflare key storage (KV)", 0, D.kv.limit, `Not used by the app · ${size(D.kv.limit)} free`)}
      ${s && s.total ? limit("Studio server (TerraMaster)", s.total - s.free, s.total) : '<p class="note" style="margin-top:12px">The studio server hasn’t been checked yet.</p>'}
      ${s && !s.canDelete ? `<p class="note" style="margin-top:12px">Deleting and moving files needs studio-store 1.6 on the TerraMaster${s.version ? ` (it has ${esc(s.version)})` : ""}. Steps are in nas/studio-store/INSTALL.md.</p>` : ""}</section>
    <section class="box"><h2>Space per client</h2><p class="note">Size of uploaded files on the studio server, by kind. Drafts are files used only in drafts and templates.</p>
      <div class="tw"><table><thead><tr><th scope="col">Client</th><th scope="col">Files</th>${KINDS.map((k) => `<th scope="col">${k[1]}</th>`).join("")}<th scope="col">Server</th><th scope="col">Cloudflare</th></tr></thead><tbody>${D.clients.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.files}</td>${KINDS.map((k) => `<td>${size(c.kinds[k[0]])}</td>`).join("")}<td><b>${size(c.server)}</b></td><td>${size(c.cloud)}</td></tr>`).join("") || '<tr><td colspan="9">No files yet</td></tr>'}</tbody></table></div></section>
    <section class="box"><h2>Rules</h2><p class="note">Rules decide what this page suggests. Files only move or go when you press the button and confirm.</p>
      <form class="rules" id="rules"><label>Cloudflare keeps <select name="cloud"><option value="all">a full backup</option><option value="recent"${R.cloud === "recent" ? " selected" : ""}>only recent files</option></select></label>
      <label>Recent means the last <input type="number" name="recentDays" min="7" value="${R.recentDays}"> days</label>
      <label><input type="checkbox" name="videosToServer"${R.videosToServer ? " checked" : ""}> Keep videos over <input type="number" name="videoMB" min="1" max="50" value="${R.videoMB}" aria-label="Megabytes"> MB on the studio server only (anything over 8 MB already is)</label>
      <label>Suggest unused files after <input type="number" name="unusedDays" min="7" value="${R.unusedDays}"> days</label>
      <label>Suggest old website versions after <input type="number" name="versionDays" min="7" value="${R.versionDays}"> days (the newest 3 of each page always stay)</label>
      <div><button class="btn sm hot">Save rules</button></div></form>
      ${D.moveCount ? `<div class="grp"><h3>${many(D.moveCount, "file")} could leave Cloudflare · ${size(D.moveBytes)}</h3><p class="note">Each one is compared with the server’s copy first. After this the server’s copy is the only one in the app, so the file won’t open while the server is off.</p>${D.move.map((f, i) => fileRow(f, i, "move")).join("")}${actions("move", "Keep on the server only")}</div>` : ""}</section>
    <section class="box"><h2>Unused files</h2><p class="note">Uploads that no post, message, brand kit, document, template or page points to. A link you pasted somewhere outside the app can’t be seen from here, so open a file if you’re not sure.</p>
      ${D.unusedCount ? `<p style="margin-top:10px"><b>${many(D.unusedCount, "file")}</b>${D.unusedCount > D.unused.length ? `, the largest ${D.unused.length} shown` : ""}</p>${D.unused.map((f, i) => fileRow(f, i, "delete")).join("")}${actions("delete", "Delete selected")}` : '<p class="ok" style="margin-top:10px">No unused files.</p>'}
      ${D.versions.length ? `<div class="grp"><h3>${many(D.versions.length, "old website version")} · ${size(D.versions.reduce((a, v) => a + v.size, 0))}</h3>${D.versions.map((v) => `<div class="row"><label class="pick"><input type="checkbox" data-g="versions" data-k="${esc(v.id)}"><span>${esc(v.name || "Saved version")} · ${esc(new Date(v.at).toLocaleDateString())}</span></label><span>${size(v.size)}</span></div>`).join("")}${actions("versions", "Delete selected versions")}</div>` : ""}</section>
    <section class="box"><h2>Duplicate files</h2><p class="note">Compares the contents of files with the same size. A copy that’s in use can’t be deleted from here.</p><div class="act"><button class="btn sm hot" id="dup">Find duplicates</button></div><div id="dupRes"></div></section>`;
    wire(box); }

  async function run(g, keys) { const path = g === "move" ? "move" : g === "versions" ? "versions" : "delete", kept = []; let ok = 0;
    for (let i = 0; i < keys.length; i += 3) { const part = keys.slice(i, i + 3), d = await call(path, g === "versions" ? { ids: part, confirm: true } : { keys: part, confirm: true });
      if (g === "versions") ok += d.removed; else for (const f of d.files) f.gone ? ok++ : kept.push(f.kept); if (kept.some((k) => WHY[k])) break; }
    return { ok, kept }; }
  function wire(root) {
    root.querySelectorAll("[data-all]").forEach((a) => a.onchange = () => box.querySelectorAll(`input[data-g="${a.dataset.all}"]:not(:disabled)`).forEach((x) => { x.checked = a.checked; }));
    root.querySelectorAll("[data-do]").forEach((b) => b.onclick = async () => { const g = b.dataset.do, keys = picked(g); if (!keys.length) return say("Select something first.");
      if (g === "dup" && [...box.querySelectorAll(".dupg")].some((x) => { const L = [...x.querySelectorAll('input[data-g="dup"]')]; return L.length && L.every((i) => i.checked); })) return say("Leave at least one copy in each group.");
      const T = g === "move" ? [`Remove Cloudflare’s copy of ${many(keys.length, "file")}? The studio server’s copy stays.`, "Keep on server only"] : [`Delete ${many(keys.length, g === "versions" ? "saved version" : "file")} for good? This can’t be undone.`, "Delete"];
      if (!(await ask(T[0], T[1]))) return; b.disabled = true; b.textContent = "Working…";
      try { const r = await run(g, keys); if (r.kept.length) say(`${r.ok} done. ${many(r.kept.length, "file")} kept: ${[...new Set(r.kept.map((k) => WHY[k] || k))].join(", ")}.`); await load(); } catch (e) { say(e.message); await load(); } });
    const f = root.querySelector("#rules"); if (f) f.onsubmit = async (e) => { e.preventDefault(); const v = new FormData(f); try { await call("rules", { cloud: v.get("cloud"), recentDays: v.get("recentDays"), videosToServer: v.get("videosToServer") === "on", videoMB: v.get("videoMB"), unusedDays: v.get("unusedDays"), versionDays: v.get("versionDays") }); await load(); } catch (x) { say(x.message); } };
    const d = root.querySelector("#dup"); if (d) d.onclick = async () => { d.disabled = true; const all = D.same.flat(), sums = {}; let skipped = 0;
      try { for (let i = 0; i < all.length; i += 3) { d.textContent = `Comparing ${i} of ${all.length}…`; Object.assign(sums, (await call("sums", { keys: all.slice(i, i + 3).map((x) => x.key) })).sums); }
        const by = {}; for (const x of all) { if (!sums[x.key]) { skipped++; continue; } (by[sums[x.key]] = by[sums[x.key]] || []).push(x); } const G = Object.values(by).filter((L) => L.length > 1), res = box.querySelector("#dupRes");
        res.innerHTML = (G.length ? G.map((L) => `<div class="grp dupg"><h3>${L.length} identical copies · ${size(L[0].size)} each</h3>${L.map((x, i) => fileRow(x, i, "dup")).join("")}</div>`).join("") + actions("dup", "Delete selected copies") : '<p class="ok" style="margin-top:12px">No duplicates.</p>') + (skipped ? `<p class="note" style="margin-top:10px">${many(skipped, "file")} couldn’t be compared. Files kept only on the studio server need it on, with studio-store 1.6.</p>` : ""); wire(res); }
      catch (e) { say(e.message); } d.disabled = false; d.textContent = "Find duplicates"; }; }
  async function load() { try { D = await call("report"); paint(); } catch (e) { box.innerHTML = `<section class="box"><h2>Space and clean-up</h2><p class="note">${esc(e.message)}</p></section>`; } }
  box.innerHTML = '<section class="box"><p class="note">Checking every file…</p></section>'; load();
})();
