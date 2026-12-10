/* Smaller photos, same look: before a big photo is stored, it's resized so its longest side is at most
   2400 px (sharper than any feed shows) and saved as a high-quality JPEG, or PNG when it has see-through parts.
   The full-size original still goes to the studio's Google Drive when Drive is connected.
   Videos, SVGs, GIFs and small files are left exactly as they are. */
(function () {
  const MAX = 2400, MIN_BYTES = 1.2 * 1024 * 1024;
  async function decode(file) {
    if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {} }
    return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
  }
  function hasAlpha(ctx, w, h) { // sample the picture for transparent pixels
    const d = ctx.getImageData(0, 0, w, h).data, step = Math.max(4, Math.floor(d.length / 4 / 40000)) * 4;
    for (let i = 3; i < d.length; i += step) if (d[i] < 250) return true; return false;
  }
  window.cbShrink = async function (file) {
    const heic = !!file && (/^image\/hei[cf]$/i.test(file.type || '') || /\.hei[cf]$/i.test(file.name || '')); // most browsers can't show HEIC: always turn it into a JPEG
    if (!file || (!heic && (!/^image\/(jpeg|png|webp)$/i.test(file.type || '') || file.size < MIN_BYTES))) return { file, shrunk: false };
    try {
      const img = await decode(file), w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
      const k = Math.min(1, MAX / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
      const png = /png/i.test(file.type) && hasAlpha(ctx, w, h);
      const blob = await new Promise((r) => c.toBlob(r, png ? 'image/png' : 'image/jpeg', png ? undefined : 0.9));
      if (!blob || (!heic && blob.size >= file.size)) return { file, shrunk: false };
      const name = String(file.name || 'photo').replace(/\.(png|jpe?g|webp|heic|heif)$/i, '') + (png ? '.png' : '.jpg');
      return { file: new File([blob], name, { type: blob.type }), shrunk: true, original: file };
    } catch (e) { return { file, shrunk: false }; }
  };
  /* Upload through the studio server: the smaller copy is stored, the original goes to Drive (when connected). */
  window.cbUploadPhoto = async function (apiBase, file, query) {
    const s = await cbShrink(file), q = query ? '&' + query : '';
    const r = await fetch(apiBase + 'upload?name=' + encodeURIComponent(s.file.name) + q + (s.shrunk ? '&nodrive=1' : ''), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': s.file.type || 'application/octet-stream' }, body: s.file });
    if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || 'Error ' + r.status); }
    const out = await r.json();
    if (s.shrunk) fetch(apiBase + 'drive/original?name=' + encodeURIComponent(s.original.name) + q, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': s.original.type }, body: s.original }).catch(() => {});
    return out;
  };
})();
