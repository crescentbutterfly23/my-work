/* Crop a picture by dragging a box over it (same as the Templates editor). Nothing is cut: it returns the box as fractions
   of the picture, so the original stays whole and the crop can be changed later.
   cbCropRect(src, K?) -> Promise<{ x, y, w, h, nw, nh } | null>  (nw/nh = the picture's real size) */
(function () {
  const css = `.cropdg{border:0;border-radius:16px;padding:14px;background:#1d1816;color:#f4ece2;max-width:96vw}.cropdg::backdrop{background:#000a}.cpw{position:relative;margin:0 auto;touch-action:none;user-select:none}.cpw img{width:100%;height:100%;display:block;opacity:.45}.cpr{position:absolute;outline:2px solid #fff;box-shadow:0 0 0 9999px #0008;cursor:move;background-image:linear-gradient(#fff4 1px,transparent 1px),linear-gradient(90deg,#fff4 1px,transparent 1px);background-size:33.33% 33.33%}.cpr i{position:absolute;width:22px;height:22px;background:#fff;border-radius:50%;box-shadow:0 1px 4px #0008}.cpr [data-c=nw]{left:-11px;top:-11px;cursor:nwse-resize}.cpr [data-c=ne]{right:-11px;top:-11px;cursor:nesw-resize}.cpr [data-c=sw]{left:-11px;bottom:-11px;cursor:nesw-resize}.cpr [data-c=se]{right:-11px;bottom:-11px;cursor:nwse-resize}.cpb{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:12px;font:600 13px Inter,sans-serif}.cpb button{all:unset;padding:7px 11px;border-radius:9px;background:#ffffff14;cursor:pointer}.cpb [aria-pressed=true]{background:#f4ece2;color:#1d1816}.cpb .hot{background:#ba132f}`;
  let styled = false;
  window.cbCropRect = (src, K0) => new Promise((done) => {
    if (!styled) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); styled = true; }
    const im = new Image(); im.crossOrigin = 'anonymous'; im.onerror = () => done(null);
    im.onload = () => { const NW = im.naturalWidth || 1000, NH = im.naturalHeight || 1000; let K = { ...(K0 || { x: 0, y: 0, w: 1, h: 1 }) }, lock = 0;
      const dg = document.createElement('dialog'); dg.className = 'cropdg';
      dg.innerHTML = `<div class="cpw"><img alt=""><div class="cpr"><i data-c="nw"></i><i data-c="ne"></i><i data-c="sw"></i><i data-c="se"></i></div></div>
        <div class="cpb"><span>Shape</span>${[['Free', 0], ['Square', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['16:9', 16 / 9], ['Original', NW / NH]].map(([n, r]) => `<button type="button" data-r="${r}"${!r ? ' aria-pressed="true"' : ''}>${n}</button>`).join('')}<span style="flex:1"></span><button type="button" data-all>Whole picture</button><button type="button" data-x>Cancel</button><button type="button" class="hot" data-ok>Crop</button></div>`;
      document.body.append(dg); dg.showModal(); const img = dg.querySelector('img'), wrap = dg.querySelector('.cpw'), R = dg.querySelector('.cpr'); img.src = im.src;
      const paint = () => { R.style.left = K.x * 100 + '%'; R.style.top = K.y * 100 + '%'; R.style.width = K.w * 100 + '%'; R.style.height = K.h * 100 + '%'; };
      const s = Math.min(Math.min(innerWidth * .9, 900) / NW, innerHeight * .7 / NH); wrap.style.width = NW * s + 'px'; wrap.style.height = NH * s + 'px'; paint();
      dg.querySelectorAll('[data-r]').forEach((x) => x.onclick = () => { dg.querySelectorAll('[data-r]').forEach((y) => y.setAttribute('aria-pressed', String(y === x))); lock = +x.dataset.r; if (lock) { const r = lock * NH / NW; K.w = Math.min(1, r); K.h = Math.min(1, K.w / r); K.w = K.h * r; K.x = (1 - K.w) / 2; K.y = (1 - K.h) / 2; } paint(); });
      R.addEventListener('pointerdown', (e) => { e.preventDefault(); R.setPointerCapture(e.pointerId); const c = e.target.dataset.c, r0 = wrap.getBoundingClientRect(), o = { ...K }, sx = e.clientX, sy = e.clientY, cl = (v, a, z) => Math.min(z, Math.max(a, v));
        R.onpointermove = (ev) => { const dx = (ev.clientX - sx) / r0.width, dy = (ev.clientY - sy) / r0.height;
          if (!c) { K.x = cl(o.x + dx, 0, 1 - o.w); K.y = cl(o.y + dy, 0, 1 - o.h); }
          else { let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h; if (c.includes('w')) x0 = cl(x0 + dx, 0, x1 - .05); else x1 = cl(x1 + dx, x0 + .05, 1); if (c.includes('n')) y0 = cl(y0 + dy, 0, y1 - .05); else y1 = cl(y1 + dy, y0 + .05, 1);
            if (lock) { const r = lock * NH / NW; let w = x1 - x0, h = w / r; if (c.includes('n')) { y0 = y1 - h; if (y0 < 0) { y0 = 0; h = y1; w = h * r; if (c.includes('w')) x0 = x1 - w; else x1 = x0 + w; } } else { y1 = y0 + h; if (y1 > 1) { y1 = 1; h = 1 - y0; w = h * r; if (c.includes('w')) x0 = x1 - w; else x1 = x0 + w; } } }
            K = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; } paint(); };
        R.onpointerup = () => { R.onpointermove = R.onpointerup = null; }; });
      const end = (v) => { dg.remove(); done(v); };
      dg.oncancel = (e) => { e.preventDefault(); end(null); };
      dg.querySelector('[data-x]').onclick = () => end(null);
      dg.querySelector('[data-all]').onclick = () => end({ x: 0, y: 0, w: 1, h: 1, nw: NW, nh: NH });
      dg.querySelector('[data-ok]').onclick = () => end({ ...K, nw: NW, nh: NH }); };
    im.src = src; });
  /* make a real cropped copy (for product photos): cbCropFile(src, K) -> Promise<File | null> */
  window.cbCropFile = (src, K, name) => new Promise((done) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onerror = () => done(null);
    im.onload = () => { const sx = K.x * im.naturalWidth, sy = K.y * im.naturalHeight, sw = K.w * im.naturalWidth, sh = K.h * im.naturalHeight, c = document.createElement('canvas'); c.width = Math.round(sw); c.height = Math.round(sh);
      c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height); const png = /\.png(\?|$)/i.test(src) || /cutout/i.test(src);
      c.toBlob((b) => done(b ? new File([b], (name || 'photo').replace(/\.\w+$/, '') + '-crop.' + (png ? 'png' : 'jpg'), { type: png ? 'image/png' : 'image/jpeg' }) : null), png ? 'image/png' : 'image/jpeg', .92); };
    im.src = src; });
})();
