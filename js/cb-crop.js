/* Photo editor for profile pictures and banners: drag to move, slider or pinch to zoom, with the platform's own
   shape and the parts it hides shown on top. cbCrop(file, spec) → Promise<File | null> at the exact size. */
(function () {
  const css = `.cbc{position:fixed;inset:0;z-index:300;background:rgba(10,10,10,.82);display:grid;place-items:center;padding:16px;font:15px Inter,system-ui,sans-serif}
.cbc-box{background:var(--paper,#f3ebe3);color:var(--ink,#14110f);border:2px solid var(--ink,#14110f);box-shadow:6px 6px 0 var(--ink,#14110f);border-radius:0;width:min(920px,100%);max-height:100%;overflow:auto;padding:18px;display:grid;gap:12px}
.cbc-box h2{margin:0;font:400 24px 'Archivo Black',Inter,sans-serif;text-transform:uppercase;letter-spacing:-.01em}.cbc-box p{margin:0;color:#666;font-size:14px;line-height:1.45}
.cbc-st{position:relative;width:100%;background:#e9e7e4;border:2px solid var(--ink,#14110f);overflow:hidden;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
.cbc-st:active{cursor:grabbing}.cbc-st canvas{display:block;width:100%;height:auto}
.cbc-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.cbc-row input[type=range]{flex:1;min-width:160px}
.cbc-row button{font:700 12px 'Space Mono',ui-monospace,monospace;text-transform:uppercase;letter-spacing:.04em;padding:10px 14px;border-radius:0;border:2px solid var(--ink,#14110f);background:#fff;color:var(--ink,#14110f);box-shadow:3px 3px 0 var(--ink,#14110f);cursor:pointer}
.cbc-row .pri{background:var(--crimson,#ba132f);color:#fff}.cbc-sp{flex:1}.cbc-k{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:#555}.cbc-k i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}`;
  let styled = false;
  window.cbCrop = function (file, spec) {
    if (!styled) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); styled = true; }
    return new Promise((done) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onerror = () => { URL.revokeObjectURL(url); (window.cbAlert || alert)('That file couldn’t be opened as a picture.'); done(null); };
      img.onload = () => {
        const W = spec.w, H = spec.h, PW = Math.min(860, window.innerWidth - 64), k = PW / W, PH = Math.round(H * k);
        const ov = document.createElement('div'); ov.className = 'cbc'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', spec.title);
        ov.innerHTML = `<div class="cbc-box"><h2>${spec.title}</h2><p>${spec.note || 'Drag the picture to move it, and use the slider to zoom.'}</p>
          <div class="cbc-st"><canvas width="${PW * 2}" height="${PH * 2}" style="aspect-ratio:${W}/${H}"></canvas></div>
          ${(spec.zones || []).length ? `<div class="cbc-k">${spec.zones.map((z) => `<span><i style="background:${z.key}"></i>${z.label}</span>`).join('')}</div>` : ''}
          <div class="cbc-row"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom"><button type="button" data-fit>Fit whole picture</button></div>
          <div class="cbc-row"><span class="cbc-sp" style="font-size:13px;color:#777">Saved at ${W} × ${H} px</span><button type="button" data-x>Cancel</button><button type="button" class="pri" data-ok>Use this</button></div></div>`;
        document.body.append(ov);
        const cv = ov.querySelector('canvas'), g = cv.getContext('2d'), zr = ov.querySelector('input[type=range]'), S = cv.width / W;
        const base = Math.max(W / img.width, H / img.height); let z = 1, cx = img.width / 2, cy = img.height / 2, fitMode = false;
        const scale = () => (fitMode ? Math.min(W / img.width, H / img.height) : base) * z;
        const clamp = () => { const s = scale(), hw = W / s / 2, hh = H / s / 2;
          if (img.width * s >= W) cx = Math.min(img.width - hw, Math.max(hw, cx)); else cx = img.width / 2;
          if (img.height * s >= H) cy = Math.min(img.height - hh, Math.max(hh, cy)); else cy = img.height / 2; };
        const drawTo = (ctx, f, guides) => { const s = scale() * f; ctx.fillStyle = spec.fill || '#ffffff'; ctx.fillRect(0, 0, W * f, H * f);
          ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, W * f / 2 - cx * s, H * f / 2 - cy * s, img.width * s, img.height * s);
          if (!guides) return;
          ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.5)';
          if (spec.shape === 'circle' || spec.shape === 'rounded') { ctx.beginPath(); ctx.rect(0, 0, W * f, H * f); if (spec.shape === 'circle') ctx.arc(W * f / 2, H * f / 2, Math.min(W, H) * f / 2, 0, Math.PI * 2, true); else { const r = W * f * .08; ctx.roundRect(0, 0, W * f, H * f, r); } ctx.fill('evenodd'); }
          (spec.zones || []).forEach((zn) => { ctx.lineWidth = 3; ctx.setLineDash(zn.dash ? [14, 10] : []); ctx.strokeStyle = zn.key; ctx.fillStyle = zn.fill || 'transparent';
            zn.rects.forEach(([x, y, w, h, round]) => { ctx.beginPath(); if (round) ctx.arc((x + w / 2) * f, (y + h / 2) * f, w * f / 2, 0, Math.PI * 2); else ctx.rect(x * f, y * f, w * f, h * f); if (zn.fill) ctx.fill(); ctx.stroke(); }); });
          ctx.restore(); };
        const paint = () => { clamp(); drawTo(g, S, true); };
        paint();
        zr.oninput = () => { z = +zr.value; paint(); };
        ov.querySelector('[data-fit]').onclick = (e) => { fitMode = !fitMode; z = 1; zr.value = 1; e.target.textContent = fitMode ? 'Fill the space' : 'Fit whole picture'; paint(); };
        // drag and pinch
        const pts = new Map(); let last = null, pinch = null;
        const st = ov.querySelector('.cbc-st'), toImg = (dx) => dx / (st.clientWidth / W) / scale();
        st.onpointerdown = (e) => { st.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY];
          if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z }; } };
        st.onpointermove = (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
          if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; z = Math.min(4, Math.max(1, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); zr.value = z; paint(); return; }
          if (last) { cx -= toImg(e.clientX - last[0]); cy -= toImg(e.clientY - last[1]); last = [e.clientX, e.clientY]; paint(); } };
        st.onpointerup = st.onpointercancel = (e) => { pts.delete(e.pointerId); pinch = null; last = pts.size ? [...pts.values()][0] : null; };
        st.onwheel = (e) => { e.preventDefault(); z = Math.min(4, Math.max(1, z * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); zr.value = z; paint(); };
        const end = (v) => { URL.revokeObjectURL(url); ov.remove(); removeEventListener('keydown', key); done(v); }, key = (e) => { if (e.key === 'Escape') end(null); };
        addEventListener('keydown', key);
        ov.querySelector('[data-x]').onclick = () => end(null);
        ov.querySelector('[data-ok]').onclick = () => { const out = document.createElement('canvas'); out.width = W; out.height = H; drawTo(out.getContext('2d'), 1, false);
          const png = spec.type === 'png', t = png ? 'image/png' : 'image/jpeg';
          out.toBlob((b) => end(b ? new File([b], (spec.name || 'photo') + (png ? '.png' : '.jpg'), { type: t }) : null), t, .92); };
        ov.querySelector('[data-ok]').focus();
      };
      img.src = url;
    });
  };
  // each platform's banner: size it's uploaded at, and what covers or crops it
  window.cbCropSpecs = {
    avatar: { w: 1080, h: 1080, shape: 'circle', title: 'Profile picture', note: 'Shown as a circle on every platform (LinkedIn rounds the corners). Keep the logo or face inside the circle.' },
    facebook: { w: 1640, h: 624, title: 'Facebook cover', note: 'Phones show only the middle; your profile picture sits over the bottom left.',
      zones: [{ label: 'Hidden on phones', key: '#e0a020', fill: 'rgba(224,160,32,.28)', rects: [[0, 0, 140, 624], [1500, 0, 140, 624]] }, { label: 'Profile picture covers this', key: '#d33', fill: 'rgba(221,51,51,.25)', rects: [[60, 330, 340, 340, 1]] }] },
    x: { w: 1500, h: 500, title: 'X header', note: 'Your profile picture overlaps the bottom left, and some screens trim the top and bottom.',
      zones: [{ label: 'May be trimmed', key: '#e0a020', fill: 'rgba(224,160,32,.28)', rects: [[0, 0, 1500, 60], [0, 440, 1500, 60]] }, { label: 'Profile picture covers this', key: '#d33', fill: 'rgba(221,51,51,.25)', rects: [[60, 300, 400, 400, 1]] }] },
    linkedin: { w: 1128, h: 191, title: 'LinkedIn cover', note: 'The logo covers the left side on the page.',
      zones: [{ label: 'Logo covers this', key: '#d33', fill: 'rgba(221,51,51,.25)', rects: [[40, 80, 170, 111]] }] },
    youtube: { w: 2560, h: 1440, title: 'YouTube banner', note: 'Only the middle strip shows on every device. Put the name and logo inside the dashed box.',
      zones: [{ label: 'Safe on every device', key: '#1a7f37', dash: 1, rects: [[507, 508, 1546, 423]] }, { label: 'Shows on desktop', key: '#e0a020', dash: 1, rects: [[0, 508, 2560, 423]] }] }
  };
})();
