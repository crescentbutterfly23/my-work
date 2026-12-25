/* Portfolio companies: the studio's own concept brands (the ones on the public Work page).
   They have a brand guide, an asset library and a place in the design tools, like a client does, and they are not clients.
   The list lives in one document, settings/portfolio {list:[{id:"pf-…", name, project}]}, on purpose never in clients/,
   so no page that lists, counts, bills, writes to or posts for clients can see them. Their colors, files and guide are in brand/pf-….
   A page that lets you choose a brand to design with asks for "settings" as well and calls cbPortfolio.add(clients, docs). */
(function (root) {
  const isId = (id) => /^pf-[a-z0-9-]{2,60}$/.test(id || "");
  const list = (docs) => { const d = (docs || []).find((x) => x && x.path === "settings/portfolio" && x.data && !x.deleted), seen = new Set();
    return ((d && d.data.list) || []).filter((p) => p && isId(p.id) && p.name && !seen.has(p.id) && seen.add(p.id)); };
  // only for this page's own list of brands: nothing here is ever saved
  const add = (clients, docs) => { for (const p of list(docs)) if (!clients[p.id]) clients[p.id] = { client: p.name, portfolio: true, project: p.project || "" }; return clients; };
  const byName = (o) => (a, b) => String(o[a].client).localeCompare(String(o[b].client));
  // clients first, then the portfolio, each by name: the first brand on a page is still the first client
  const ids = (clients) => { const k = Object.keys(clients), s = byName(clients); return [...k.filter((i) => !clients[i].portfolio).sort(s), ...k.filter((i) => clients[i].portfolio).sort(s)]; };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const options = (clients, on, skip) => { const L = ids(clients).filter((i) => i !== skip), o = (i) => `<option value="${esc(i)}"${i === on ? " selected" : ""}>${esc(clients[i].client || i)}</option>`, mine = L.filter((i) => clients[i].portfolio);
    return L.filter((i) => !clients[i].portfolio).map(o).join("") + (mine.length ? `<optgroup label="Portfolio">${mine.map(o).join("")}</optgroup>` : ""); };
  /* Does the Workshop know this brand? It opens Crescent Butterfly for an id it doesn't know, so a portfolio brand must never be
     sent there (its files would land in the studio's own library) until the server lists it. */
  let known = null;
  const inWorkshop = async (id) => { if (!isId(id)) return true; known = known || fetch("/workshop/_brands", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : {})).then((d) => new Set((d.brands || []).map((b) => b.id))).catch(() => new Set()); return (await known).has(id); };
  const api = { isId, list, add, ids, options, inWorkshop };
  root.cbPortfolio = api; if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window === "object" ? window : globalThis);
