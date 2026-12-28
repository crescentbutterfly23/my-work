/* What a brand has only in the Workshop, for its Asset library page (desk/assets.html): shown beside the files kept here, and
   organized in the Workshop. Pictures and videos already here by name, brush stamps, and pictures the Workshop drew itself stay out.
   The same rules as the Workshop's own Assets page (products/sortAssets.ts, hub/madeHere.ts): keep them alike. */
(function () {
  const stem = (s) => String(s || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim().toLowerCase();
  const LEFT = /^(brush tip|brush pattern|do not place|no usar|3d still|web still|poster|cut-?out|mask|practice|smart|smart output)$/i;
  function items(lib, here) { const have = new Set((here || []).map((a) => stem(a.name))), tips = new Set((lib.brushSets || []).flatMap((s) => (s.brushes || []).flatMap((b) => [b.tip, b.tipId, b.assetId, b.tip && b.tip.assetId].filter((x) => typeof x === "string"))));
    return (lib.assets || []).filter((a) => /^(image|video)\//.test(a.mime || "") && !a.missing && !a.smart && !tips.has(a.id) && !/\/(web3d|smart-out)\/[^/]*$/.test(a.link || "") && !(a.tags || []).some((t) => LEFT.test(t)) && !have.has(stem(a.name)))
      .map((a) => { const t = (a.tags || []).find((x) => x.startsWith("folder:")), folder = t ? t.slice(7).split("/").map((x) => x.trim()).filter(Boolean) : [], video = /^video\//.test(a.mime);
        const cat = video ? "Videos" : (CB_ASSET_CATS.includes(folder[0]) && folder[0]) || (cbAssets({ files: [{ url: "ws:" + a.id, name: a.name, type: a.mime }] })[0] || {}).cat || "Photos";
        return { url: "ws:" + a.id, name: a.name, cat, themes: folder.filter((x) => x !== cat), folder: folder.join(" / "), from: "workshop", video, svg: /svg/.test(a.mime), wsId: a.id, mime: a.mime, at: a.createdAt || "" }; }); }
  const libs = new Map();
  async function load(brand) { if (!brand || !(await cbPortfolio.inWorkshop(brand))) return null; const had = libs.get(brand); if (had && Date.now() - had.at < 60000) return had.lib;
    const lib = await (await cbWs.ws("library", { brand, cache: "no-store" })).json(); libs.set(brand, { at: Date.now(), lib }); return lib; }
  window.cbWsLib = { items, load };
})();
