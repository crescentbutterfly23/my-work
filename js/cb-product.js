/* Product pages that stay linked to the template (web builder).
   A product's page = the template, filled with that product's details, plus only what was changed on that one product.
   Only those changes are saved (record role "pdiff"), so an edit to the template still reaches every product.
   Elements are matched by data-e. Where both changed the same thing, the product's own change wins.
     base(tplBlocks, details)  -> the template's blocks filled for one product
     diff(base, page)          -> what this page changes  { els, cut, add, ord, blk, styles, logic }
     apply(base, diff)         -> the page again (parts the template no longer has are skipped) */
(() => {
  const J = (x) => JSON.stringify(x), copy = (x) => (x === undefined ? x : JSON.parse(J(x)));
  const T = (h) => { const t = document.createElement("template"); t.innerHTML = h || ""; return t; };
  const isRef = (n) => n.nodeType === 1 && n.dataset && n.dataset.e, idOf = (n) => n.dataset.e;
  const html = (n) => (n.nodeType === 1 ? n.outerHTML : n.nodeType === 8 ? `<!--${n.data}-->` : n.nodeType === 3 ? n.data.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : "");
  const map = (root) => { const m = new Map(); root.querySelectorAll("[data-e]").forEach((x) => { if (!m.has(x.dataset.e)) m.set(x.dataset.e, x); }); return m; };
  const kids = (el) => [...el.childNodes].filter(isRef);
  const attrs = (el) => Object.fromEntries([...el.attributes].filter((a) => a.name !== "data-e").map((a) => [a.name, a.value]));
  // an element's own text and unmarked pieces, with ids standing in for its marked children
  const parts = (el) => { const out = []; for (const n of el.childNodes) { if (isRef(n)) out.push({ r: idOf(n) }); else { const h = html(n); if (!h) continue; if (typeof out[out.length - 1] === "string") out[out.length - 1] += h; else out.push(h); } } return out; };
  const words = (el) => J(parts(el).filter((x) => typeof x === "string").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean));
  const same = (a, b) => J(a) === J(b);

  /* ---- lists (children of an element, or the page's blocks): what was taken out, put in, or moved ---- */
  function listDiff(B, C, make) { // B, C: ids in order
    const b = new Set(B), c = new Set(C), d = {}, cut = B.filter((x) => !c.has(x)), add = [];
    C.forEach((x, i) => { if (!b.has(x)) add.push({ after: i ? C[i - 1] : null, ...make(x) }); });
    if (cut.length) d.cut = cut; if (add.length) d.add = add;
    const kb = B.filter((x) => c.has(x)), kc = C.filter((x) => b.has(x)); if (!same(kb, kc)) d.ord = kc; return d; }
  // the order after a move: moved ids take their new order; ids the template added since keep their place behind their neighbour
  function reorder(now, ord) { const has = new Set(now), o = ord.filter((x) => has.has(x)), inO = new Set(o), out = [...o];
    now.forEach((x, i) => { if (inO.has(x)) return; const p = i ? out.indexOf(now[i - 1]) : -1; out.splice(p + 1, 0, x); }); return out; }

  function elsDiff(bRoot, cRoot) {
    const mb = map(bRoot), mc = map(cRoot), out = {};
    const one = (key, b, c) => { const e = {};
      if (key) { const A = attrs(b), Z = attrs(c), a = {}; for (const k of new Set([...Object.keys(A), ...Object.keys(Z)])) if (A[k] !== Z[k]) a[k] = k in Z ? Z[k] : null; if (Object.keys(a).length) e.a = a; }
      const B = kids(b).map(idOf), C = kids(c).map(idOf), isNew = (n) => !B.includes(idOf(n));
      if (words(b) !== words(c)) { e.t = parts(c).map((x) => (x.r && !B.includes(x.r) ? { n: kids(c).find((k) => idOf(k) === x.r).outerHTML, r: x.r } : x)); e.had = B; }
      else Object.assign(e, listDiff(B, C, (id) => ({ id, html: kids(c).find((k) => isNew(k) && idOf(k) === id).outerHTML })));
      if (Object.keys(e).length) out[key] = e; };
    one("", bRoot, cRoot);
    for (const [id, c] of mc) { const b = mb.get(id); if (!b) continue; const pb = b.parentElement, pc = c.parentElement; if ((pb && pb.dataset.e) !== (pc && pc.dataset.e)) continue; one(id, b, c); } // moved to another parent: kept whole where it went
    return out; }
  function elsApply(root, els) {
    const nodes = map(root), at = (id) => (id === "" ? root : nodes.get(id));
    for (const [id, e] of Object.entries(els || {})) { const el = at(id); if (!el) continue;
      for (const [k, v] of Object.entries(e.a || {})) { try { v == null ? el.removeAttribute(k) : el.setAttribute(k, v); } catch (x) {} }
      const now = new Map(kids(el).map((k) => [idOf(k), k])), order = kids(el).map(idOf);
      if (e.t) { const had = new Set(e.had || []), fresh = order.filter((x) => !had.has(x)), seq = [];
        for (const p of e.t) { if (typeof p === "string") seq.push(...T(p).content.childNodes); else if (p.n) seq.push(...T(p.n).content.childNodes); else if (now.has(p.r)) seq.push(now.get(p.r)); }
        for (const x of fresh) { const i = order.indexOf(x), prev = i ? now.get(order[i - 1]) : null, k = prev ? seq.indexOf(prev) : -1; k >= 0 ? seq.splice(k + 1, 0, now.get(x)) : i ? seq.push(now.get(x)) : seq.unshift(now.get(x)); }
        el.replaceChildren(...seq); continue; }
      for (const x of e.cut || []) if (now.has(x)) { now.get(x).remove(); now.delete(x); }
      if (e.ord) { const cur = kids(el), want = reorder(cur.map(idOf), e.ord).map((x) => now.get(x)), marks = cur.map((k) => { const m = document.createComment("cb"); k.replaceWith(m); return m; }); marks.forEach((m, i) => m.replaceWith(want[i])); }
      for (const x of e.add || []) { const n = [...T(x.html).content.childNodes].find(isRef); if (!n || now.has(x.id)) continue; const p = x.after && now.get(x.after); if (p) p.after(n); else if (x.after) el.append(n); else el.prepend(n); now.set(x.id, n); }
    } }

  function stylesDiff(B, C) { B = B || {}; C = C || {}; const out = {};
    for (const e of new Set([...Object.keys(B), ...Object.keys(C)])) for (const k of ["d", "t", "m"]) { const b = (B[e] || {})[k] || {}, c = (C[e] || {})[k] || {};
      for (const p of new Set([...Object.keys(b), ...Object.keys(c)])) if (b[p] !== c[p]) ((out[e] = out[e] || {})[k] = out[e][k] || {})[p] = p in c ? c[p] : null; }
    return out; }
  function stylesApply(B, d) { const out = copy(B || {}); for (const [e, dv] of Object.entries(d || {})) for (const [k, ps] of Object.entries(dv)) for (const [p, v] of Object.entries(ps)) { const o = ((out[e] = out[e] || {})[k] = out[e][k] || {}); if (v == null) delete o[p]; else o[p] = v; } return out; }

  function diff(base, page) {
    const B = base.blocks || [], C = page.blocks || [], bb = new Map(B.map((b) => [b.id, b])), out = {}, blk = {};
    const l = listDiff(B.map((b) => b.id), C.map((b) => b.id), (id) => ({ id, block: copy(C.find((c) => c.id === id)) })); Object.assign(out, l);
    for (const c of C) { const b = bb.get(c.id); if (!b || b.shared) continue; const e = {};
      if ((b.html || "") !== (c.html || "")) { const els = elsDiff(T(b.html).content, T(c.html).content); if (Object.keys(els).length) e.els = els; }
      for (const k of ["css", "name"]) if ((b[k] || "") !== (c[k] || "")) e[k] = c[k] || "";
      if (Object.keys(e).length) blk[c.id] = e; }
    if (Object.keys(blk).length) out.blk = blk;
    const st = stylesDiff(base.styles, page.styles); if (Object.keys(st).length) out.styles = st;
    if (!same(base.logic || [], page.logic || [])) out.logic = copy(page.logic || []);
    return out; }

  function apply(base, d) { d = d || {};
    let blocks = copy(base.blocks || []); const cut = new Set(d.cut || []); blocks = blocks.filter((b) => !cut.has(b.id));
    if (d.ord) { const m = new Map(blocks.map((b) => [b.id, b])); blocks = reorder(blocks.map((b) => b.id), d.ord).map((x) => m.get(x)); }
    for (const x of d.add || []) { if (blocks.some((b) => b.id === x.id)) continue; const i = x.after ? blocks.findIndex((b) => b.id === x.after) : -1; blocks.splice(x.after && i < 0 ? blocks.length : i + 1, 0, copy(x.block)); }
    for (const b of blocks) { const e = (d.blk || {})[b.id]; if (!e || b.shared) continue;
      if (e.els) { const t = T(b.html); elsApply(t.content, e.els); b.html = t.innerHTML; }
      for (const k of ["css", "name"]) if (k in e) b[k] = e[k]; }
    return { blocks, styles: stylesApply(base.styles, d.styles), logic: copy(d.logic || base.logic || []) }; }

  /* ---- one product's details in the template's marked places ---- */
  const TOKEN = /\{\{\s*(name|price|description|category|sku|ribbon)\s*\}\}/g, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const details = (d) => ({ name: d.name || "", price: d.price || "", description: d.description || "", category: d.category || "", options: (Array.isArray(d.options) ? d.options.join(" · ") : d.options) || "", sku: d.sku || "", ribbon: d.ribbon || "",
    photos: (d.photos || []).map((p) => (typeof p === "string" ? p : p && p.url)).filter(Boolean).map((u) => (/^(https?:|data:)/.test(u) ? u : new URL(u, location.origin + "/calendar/").href)), link: d.link || "" });
  function fields(root, v, mark) { // mark: give gallery photos steady ids so each one can be selected
    root.querySelectorAll("[data-cb-field]").forEach((el) => { const f = el.dataset.cbField;
      if (f === "photo") { if (v.photos[0]) el.setAttribute("src", v.photos[0]); el.setAttribute("alt", v.name); }
      else if (f === "gallery") el.innerHTML = v.photos.slice(1, 9).map((u, i) => `<img src="${esc(u)}" alt=""${mark && el.dataset.e ? ` data-e="${el.dataset.e}g${i}"` : ""} style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px">`).join("");
      else if (f === "link") { if (v.link) el.setAttribute("href", v.link); else el.remove(); }
      else if (f in v && f !== "photos") { if (v[f]) el.textContent = v[f]; else el.remove(); } }); }
  const tokens = (h, v) => h.replace(TOKEN, (m, k) => esc(v[k]));
  function base(tpl, d) { const v = details(d);
    return { blocks: (tpl.blocks || []).map((b) => { if (b.shared) return copy(b); const t = T(b.html); fields(t.content, v, true); return { ...copy(b), html: tokens(t.innerHTML, v) }; }), styles: copy(tpl.styles || {}), logic: copy(tpl.logic || []) }; }

  /* ---- a real product page as the template: find which parts show the product, so every product can fill them ---- */
  function mark(blocks) { const L = blocks.map((b) => (b.shared ? null : T(b.html))), found = []; let h1 = null, home = null;
    for (const t of L) { const h = t && [...t.content.querySelectorAll("h1")].find((x) => x.textContent.trim()); if (h) { h1 = h; home = t; break; } }
    if (!h1) return { blocks, found };
    const N = h1.textContent.replace(/\s+/g, " ").trim(), clean = (x) => x.textContent.replace(/\s+/g, " ").trim(), after = (x) => !!(h1.compareDocumentPosition(x) & 4), off = (x) => { for (let n = x; n && n.nodeType === 1; n = n.parentElement) if (/display:\s*none/i.test(n.getAttribute("style") || "")) return true; return false; };
    const set = (el, f) => { if (!el || el.dataset.cbField) return; el.dataset.cbField = f; if (!found.includes(f)) found.push(f); };
    let name = h1; while (name.children.length === 1 && clean(name.children[0]) === clean(name)) name = name.children[0]; set(name, "name");
    const bg = [...home.content.querySelectorAll("img")]; let pic = bg.find((i) => (i.getAttribute("alt") || "").replace(/\s+/g, " ").trim() === N);
    let box = h1.parentElement; while (box && !(pic ? box.contains(pic) : box.querySelector("img"))) box = box.parentElement; if (!box) box = h1.parentElement || home.content; if (!pic) pic = box.querySelector("img");
    if (pic) { pic.removeAttribute("srcset"); set(pic, "photo"); }
    const leaf = [...box.querySelectorAll("*")].filter((x) => after(x) && !x.children.length && !off(x) && !/^(BUTTON|OPTION|INPUT|SCRIPT|STYLE)$/.test(x.tagName));
    set(leaf.find((x) => /^(?:[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£]|USD|CUP|EUR|MLC))(?:\s?[A-Z]{3})?$/.test(clean(x))), "price");
    const say = [...box.querySelectorAll("p,[class*=desc]")].filter((x) => after(x) && !off(x) && clean(x).length > 40 && !x.querySelector("p,div,ul,table,button,form")); set(say.find((x) => x.closest("[class*=desc]")) || say[0], "description");
    const crumbs = [...home.content.querySelectorAll('[class*=breadcrumb] a')]; if (crumbs.length > 1) { const c = crumbs[crumbs.length - 1]; if (clean(c) !== N) { const C = clean(c), w = document.createTreeWalker(box, 4); let n; while ((n = w.nextNode())) if (n.data.trim() === C && !c.contains(n) && !n.parentElement.closest("[data-cb-field],script,style,button,option")) n.data = n.data.replace(C, "{{category}}"); c.setAttribute("href", crumbs[crumbs.length - 2].getAttribute("href") || "#"); set(c, "category"); } }
    for (const t of L) if (t) { const w = document.createTreeWalker(t.content, 4); let n; while ((n = w.nextNode())) if (N.length > 3 && !n.parentElement?.closest("[data-cb-field],script,style") && n.data.includes(N)) n.data = n.data.split(N).join("{{name}}"); }
    return { blocks: blocks.map((b, i) => (L[i] ? { ...b, html: L[i].innerHTML } : b)), found, name: N }; }

  window.cbProduct = { mark, diff, apply, base, details, fields, tokens, esc, empty: (d) => !d || !Object.keys(d).length };
})();
