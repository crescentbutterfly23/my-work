/* Reading a brand's Workshop library from a studio page: its files, and a finished picture of each. Nothing here changes the Workshop.
   Used by the web builder's Assets panel (js/cb-wsassets.js) and the single-tool pages (desk/tool.html). */
(function () {
  const docs = new Map(), thumbs = new Map();
  async function ws(p, o = {}) { const { brand, ...r } = o, res = await fetch("/workshop/api/" + p, { ...r, headers: { "x-workshop-brand": brand || "", ...(r.body ? { "content-type": "application/json" } : {}) } });
    if (!res.ok) { let m = ""; try { m = (await res.json()).error; } catch (e) {} throw new Error(m || (res.status === 401 || res.status === 403 ? "Sign in to the studio again to open the Workshop’s files" : "The Workshop didn’t answer")); } return res; }
  const clean = (n) => String(n || "Untitled").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").trim();
  let going = 0; const queue = []; const slot = (f) => new Promise((ok, no) => { queue.push([f, ok, no]); pump(); });
  function pump() { while (going < 5 && queue.length) { const [f, ok, no] = queue.shift(); going++; f().then(ok, no).finally(() => { going--; pump(); }); } }
  async function frames(it, brand) { const k = brand + it.id + it.file.updatedAt; if (!docs.has(k)) docs.set(k, ws("files/" + it.id, { brand }).then((r) => r.json()).catch((e) => { docs.delete(k); throw e; })); const doc = await docs.get(k), out = [];
    (doc.pages || []).forEach((p) => (p.children || []).forEach((n) => { if (n.type === "FRAME" && n.visible !== false && !n.master) out.push({ page: p, node: n }); })); return { doc, out }; }
  // a frame as art with its words turned into outlines, so no font is needed to show it; nothing is saved in the Workshop
  async function art(it, brand, fid) { const { doc, out } = await frames(it, brand), f = fid ? out.find((x) => x.node.id === fid) : out[0]; if (!f) throw new Error(`“${it.name}” is empty`);
    const { pages, web, photo, video, ...rest } = doc, r = await (await ws("vector/artwork", { brand, method: "POST", body: JSON.stringify({ doc: { ...rest, pages: [{ ...f.page, children: [] }] }, board: f.node }) })).json();
    return { svg: r.svg, w: r.width, h: r.height, notes: r.notes || [], name: out.length > 1 && f.node.name ? `${it.name}, ${f.node.name}` : it.name }; }
  const picOf = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => no(new Error("That picture couldn’t be drawn")); i.src = src; });
  async function raster(svg, w, h, max) { const u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); try { const i = await picOf(u), k = Math.min(max / Math.max(w, h), 3), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("That picture couldn’t be drawn"))), "image/png")); } finally { URL.revokeObjectURL(u); } }
  // it: { id, key, at, kind, file | asset, drawn }
  // finished pictures are kept in this browser until the project changes, so a list you've seen before shows at once
  // Pictures saved before the brand fonts were added were drawn in a similar font: let them go, so they are drawn again.
  if (window.caches) caches.delete("cb-ws-pictures-1").catch(() => {});
  const SHELF = "cb-ws-pictures-2", shelf = () => (window.caches ? caches.open(SHELF).catch(() => null) : Promise.resolve(null)), spot = (brand, it, fid) => `${location.origin}/__picture/${encodeURIComponent(brand)}/${encodeURIComponent(it.key)}/${encodeURIComponent(fid || "first")}`;
  async function kept(brand, it, fid) { try { const c = await shelf(), r = c && await c.match(spot(brand, it, fid)); return r && r.headers.get("x-at") === String(it.at) ? await r.blob() : null; } catch (e) { return null; } }
  async function keep(brand, it, fid, b) { try { const c = await shelf(); if (!c) return; await c.put(spot(brand, it, fid), new Response(b, { headers: { "content-type": b.type, "x-at": String(it.at) } })); const all = await c.keys(); if (all.length > 600) for (const k of all.slice(0, 100)) await c.delete(k); } catch (e) {} }
  async function thumb(it, brand, fid) { const k = [brand, it.key, fid || "", it.at].join("|"); if (thumbs.has(k)) return thumbs.get(k); const fk = it.file && it.file.kind;
    const p = kept(brand, it, fid).then((have) => have ? URL.createObjectURL(have) : slot(async () => { let b = null;
      if (it.asset) b = /^video\//.test(it.asset.mime) ? null : await (await ws(`assets/${it.id}?w=320`, { brand })).blob();
      else if (/^(packaging|model3d|video|web|typeface|mold|character|garment|event)$/.test(fk)) b = await (await ws(`files/${it.id}/still`, { brand })).blob();
      else if (it.drawn && !fid) b = await (await ws(`assets/${it.drawn.id}?w=320`, { brand })).blob();
      else { const a = await art(it, brand, fid); b = await raster(a.svg, a.w, a.h, 320); }
      if (b) keep(brand, it, fid, b); return b ? URL.createObjectURL(b) : ""; })); thumbs.set(k, p); p.catch(() => thumbs.delete(k)); return p; }
  // a Workshop file as something to send a client: a picture when it's one page, a PDF with its links when it's more.
  // Used by the inbox's paperclip (calendar/messages.js) and the Workshop's own "Send draft" panel.
  async function draft(id, brand) { const doc = await (await ws("files/" + encodeURIComponent(id), { brand, cache: "no-store" })).json(), nm = String(doc.name || "Draft").replace(/[\\/:*?"<>|]+/g, " ").trim(), it = { id, name: nm, file: { updatedAt: doc.updatedAt, kind: doc.kind } };
    let blob = null; if (doc.kind === "photo") { if (!doc.photo || !doc.photo.output) throw new Error("Open that photo in the Workshop once, so it has a finished picture to send."); blob = await (await ws("assets/" + doc.photo.output, { brand })).blob(); }
    else if (!/^(packaging|model3d|video|web|typeface|mold)$/.test(doc.kind) && (await frames(it, brand)).out.length === 1) { const a = await art(it, brand); blob = await raster(a.svg, a.w, a.h, 2000); }
    else blob = await (await ws("files/" + encodeURIComponent(id) + "/draft", { brand })).blob();
    const ext = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[blob.type]; if (!ext) throw new Error("That draft can’t be sent as a picture or PDF yet.");
    if (blob.size > 25 * 1024 * 1024) throw new Error(nm + " is over 25 MB. Make its photos smaller, or send fewer pages.");
    return new File([blob], nm + "." + ext, { type: blob.type }); }
  window.cbWs = { ws, clean, frames, art, raster, thumb, draft };
})();
