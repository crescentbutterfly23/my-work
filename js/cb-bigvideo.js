/* Videos too big for one upload go straight to the TerraMaster in pieces. worker/storage.js plays the pieces as one file,
   so the library, the video builder and Download use one ordinary address. Nothing is stored on Cloudflare.
     cbBigVideo.is(file)                    is it a video over one upload's size?
     cbBigVideo.send(file, cid, onProgress) -> { url, type, size } */
(function () {
  const ONE = 40 * 1024 * 1024, PIECE = 20 * 1024 * 1024, MAX = 1500 * 1024 * 1024, EXT = /\.(mp4|m4v|mov|webm)$/i;
  const TYPE = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" }, OFF = "Big videos are kept on the TerraMaster, and it can’t be reached right now. Try again when it’s back on.";
  const is = (f) => !!f && f.size > ONE && (/^video\//.test(f.type || "") || EXT.test(f.name || ""));
  async function send(f, cid, on) {
    const ext = ((EXT.exec(f.name || "") || [])[1] || { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }[f.type] || "").toLowerCase();
    if (!ext) throw new Error("Use an MP4, MOV or WebM video.");
    if (f.size > MAX) throw new Error("That video is over 1.5 GB. Export a smaller version and try again.");
    const h = new Uint8Array(await f.slice(0, 12).arrayBuffer()), t = String.fromCharCode(...h.slice(4, 8)); // the pieces can't be checked on their own, so look at the start of the whole file
    if (ext === "webm" ? !(h[0] === 0x1a && h[1] === 0x45) : !/^(ftyp|moov|mdat|wide|free|skip)$/.test(t)) throw new Error("“" + f.name + "” isn’t really a video, or it’s damaged. Export it again and try once more.");
    const n = Math.ceil(f.size / PIECE), ids = [];
    for (let i = 0; i < n; i++) { on && on(i / n);
      for (let go = 1; ; go++) { let r = null, j = {};
        try { r = await fetch("/calendar/api/upload?client=" + encodeURIComponent(cid) + "&nodrive=1&server=1&name=" + encodeURIComponent(f.name + ".part" + (i + 1)), { method: "POST", credentials: "same-origin", headers: { "content-type": "application/octet-stream" }, body: f.slice(i * PIECE, (i + 1) * PIECE) }); j = await r.json().catch(() => ({})); } catch (e) {}
        const id = r && r.ok && (/[0-9a-f]{32}/.exec(j.url || "") || [])[0];
        if (id) { if (!j.onServer) throw new Error(OFF); ids.push(id); break; }
        if (go >= 3 || (r && r.status < 500 && r.status !== 429)) throw new Error(j.error || (r ? "The upload stopped (" + r.status + "). Try again." : "The connection dropped while uploading. Try again."));
        await new Promise((ok) => setTimeout(ok, go * 1500)); } }
    on && on(1); return { url: "/calendar/api/storage/joined/" + ids.join("-") + "." + ext, type: TYPE[ext], size: f.size };
  }
  window.cbBigVideo = { is, send };
})();
