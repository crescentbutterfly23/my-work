/* Save a post's graphics + caption for posting by hand (backup when an account
   can't be connected). Phones: opens the share sheet so images go to Photos.
   Computers: one file downloads as-is, several come as a .zip. */
(function () {
  const cache = {};
  const slug = s => (String(s || 'post').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'post').slice(0, 40);
  const extOf = (m, type) => (String(m.url).match(/\.(jpe?g|png|webp|gif|mp4|mov)(?:$|\?)/i) || [, ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov' })[type] || 'bin'])[1].toLowerCase();
  async function toPng(svg) {
    const u = URL.createObjectURL(svg), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const c = document.createElement('canvas'), k = 1080 / Math.max(im.naturalWidth || 1080, im.naturalHeight || 1080); c.width = Math.round((im.naturalWidth || 1080) * k); c.height = Math.round((im.naturalHeight || 1080) * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  }
  async function one(p, media, i) {
    const r = await fetch(media[i].url); if (!r.ok) throw new Error('Couldn’t get file ' + (i + 1));
    let b = await r.blob();
    if (/svg/.test(b.type)) b = await toPng(b); // apps don't take SVG: save a 1080 px PNG instead
    const base = media[i].name ? slug(String(media[i].name).replace(/\.(jpe?g|png|webp|gif|mp4|mov|svg)$/i, '')) : `${slug(p.title)}${media.length > 1 ? '-' + (i + 1) : ''}`;
    return new File([b], `${base}.${/png/.test(b.type) ? 'png' : extOf(media[i], b.type)}`, { type: b.type || 'application/octet-stream' });
  }
  async function files(p) {
    if (cache[p.id]) return cache[p.id];
    const media = (p.media || []).filter(m => m && m.url);
    const out = [];
    for (let i = 0; i < media.length; i++) out.push(await one(p, media, i));
    return (cache[p.id] = out);
  }
  // tiny .zip writer (no compression — images/videos are already compressed)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function zip(list) {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    for (const f of list) {
      const data = new Uint8Array(await f.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(h, name, data);
      const d = new DataView(new ArrayBuffer(46)); d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint32(16, crc, true); d.setUint32(20, data.length, true); d.setUint32(24, data.length, true); d.setUint16(28, name.length, true); d.setUint32(42, off, true);
      dir.push(d, name); off += 30 + name.length + data.length;
    }
    const size = dir.reduce((n, x) => n + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...dir, e], { type: 'application/zip' });
  }
  function download(blob, name) { if (window.cbLogAct) cbLogAct('downloaded', 'post graphics (' + name + ')'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const phone = () => matchMedia('(pointer:coarse)').matches && navigator.canShare;

  // one post's own page (post-it.html): big files, caption, open the app, mark as posted. Needs the server, so not in the browser-only test copy
  const page = p => p && p.id && !/^hlc:/.test(p.id) && (p.media || []).length && /^http/.test(location.protocol) && !/github\.io$/.test(location.hostname) ? 'post-it.html?post=' + encodeURIComponent(p.id) : '';
  window.cbSaveKit = { one, zip, download, phone, slug, page }; // post-it.html saves the same way
  window.cbSaveButtons = p => (p.media || []).length || p.caption ? `<div class="cb-save">${(p.media || []).length ? `<button type="button" data-cbsave="${String(p.id).replace(/"/g, '')}">${phone() ? 'Save graphics' : 'Download graphics'}${p.media.length > 1 ? ` (${p.media.length})` : ''}</button>` : ''}${p.caption ? `<button type="button" data-cbcopy="${String(p.id).replace(/"/g, '')}">Copy caption</button>` : ''}${page(p) ? `<a class="btn" href="${page(p)}">Open posting page</a>` : ''}<span class="cb-save-msg" role="status"></span></div>` : '';

  window.cbSaveWire = getPost => document.addEventListener('click', async e => {
    const s = e.target.closest('[data-cbsave]'), c = e.target.closest('[data-cbcopy]'); if (!s && !c) return;
    const b = s || c, p = getPost(b.dataset.cbsave || b.dataset.cbcopy), msg = b.parentElement.querySelector('.cb-save-msg'); if (!p) return;
    const say = t => { if (msg) msg.textContent = t; };
    if (c) { try { await navigator.clipboard.writeText(p.caption || ''); say('Caption copied.'); } catch (err) { say('Couldn’t copy — select the caption and copy it.'); } return; }
    try {
      const ready = !!cache[p.id];
      if (!ready) { b.disabled = true; say('Getting the files…'); }
      const list = await files(p); b.disabled = false;
      if (phone() && navigator.canShare({ files: list })) {
        if (!ready) { b.textContent = 'Ready — tap to save'; say(''); return; } // phones need a fresh tap to open the share sheet
        if (window.cbLogAct) cbLogAct('downloaded', 'post graphics'); await navigator.share({ files: list }).catch(() => {}); say('Choose “Save Image” to add them to Photos.'); return;
      }
      if (list.length === 1) download(list[0], list[0].name); else download(await zip(list), slug(p.title) + '.zip');
      say('Downloaded.');
    } catch (err) { b.disabled = false; say(String(err.message || err)); }
  });
})();
