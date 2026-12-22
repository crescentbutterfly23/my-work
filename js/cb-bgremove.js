/* Remove a background without AI: works best on plain or studio backgrounds (product shots, logos, people on a wall).
   Auto clears the colour around the edges; tap any leftover area to clear it too; brush to erase or bring back by hand.
   cbRemoveBg(file | url) → Promise<File (PNG) | null>. Everything runs on this device. */
(function () {
  const css = `.cbr{position:fixed;inset:0;z-index:310;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;border:0;background:rgba(10,10,10,.82);display:grid;place-items:center;padding:14px;box-sizing:border-box;color:inherit}.cbr::backdrop{background:transparent}.cbr{font:15px Inter,system-ui,sans-serif}
.cbr-b{--ink:#14110f;--paper:#f3ebe3;color-scheme:light;background:var(--paper,#f3ebe3);color:var(--ink,#14110f);border:2px solid var(--ink,#14110f);box-shadow:6px 6px 0 var(--ink,#14110f);width:min(980px,100%);max-height:100%;overflow:auto;padding:16px;display:grid;gap:10px}
.cbr-b h2{margin:0;font:400 22px 'Archivo Black',Inter,sans-serif;text-transform:uppercase}.cbr-b p{margin:0;font-size:14px;color:#555}
.cbr-st{border:2px solid var(--ink,#14110f);background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/20px 20px;display:grid;place-items:center;max-height:62vh;overflow:hidden;touch-action:none}
.cbr-st canvas{max-width:100%;max-height:60vh;display:block;cursor:crosshair}
.cbr-r{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.cbr-r span{font:700 12px 'Space Mono',monospace;text-transform:uppercase}
.cbr-r button{font:700 12px 'Space Mono',ui-monospace,monospace;text-transform:uppercase;padding:8px 12px;border:2px solid var(--ink,#14110f);background:#fff;color:var(--ink,#14110f);box-shadow:2px 2px 0 var(--ink,#14110f);cursor:pointer}
.cbr-r button[aria-pressed=true]{background:var(--ink,#14110f);color:#fff}.cbr-r .pri{background:var(--crimson,#ba132f);color:#fff}.cbr-r input[type=range]{width:130px}`;
  let styled = false;
  window.cbRemoveBg = function (src, name) {
    if (!styled) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); styled = true; }
    return new Promise((done) => {
      const url = typeof src === 'string' ? src : URL.createObjectURL(src), img = new Image(); img.crossOrigin = 'anonymous';
      img.onerror = () => { (window.cbAlert || alert)('That picture couldn’t be opened.'); done(null); };
      img.onload = () => {
        const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
        const ov = document.createElement('dialog'); ov.className = 'cbr'; ov.setAttribute('aria-label', 'Remove background');
        ov.innerHTML = `<div class="cbr-b"><h2>Remove background</h2><p>Works best on plain backgrounds. Auto clears the colour around the edges; tap any area to clear it; use the brush to fix the rest.</p>
          <div class="cbr-st"><canvas></canvas></div>
          <div class="cbr-r"><button type="button" data-auto>Auto</button><button type="button" data-m="tap" aria-pressed="true">Tap to clear</button><button type="button" data-m="erase" aria-pressed="false">Erase brush</button><button type="button" data-m="keep" aria-pressed="false">Restore brush</button><button type="button" data-undo>Undo</button><button type="button" data-reset>Start over</button></div>
          <div class="cbr-r"><span>Tolerance</span><input type="range" min="4" max="120" value="14" data-tol aria-label="Tolerance"><span>Brush</span><input type="range" min="4" max="160" value="40" data-bs aria-label="Brush size"><span>Soft edge</span><input type="range" min="0" max="4" value="1" data-fe aria-label="Soft edge"></div>
          <div class="cbr-r"><span>Check on</span><button type="button" data-bg="ck" aria-pressed="true">Checks</button><button type="button" data-bg="#000" aria-pressed="false">Black</button><button type="button" data-bg="#fff" aria-pressed="false">White</button><button type="button" data-bg="#ff00c8" aria-pressed="false">Pink</button><button type="button" data-zm aria-pressed="false">Zoom 2×</button><span style="font-weight:400;text-transform:none">Leftover background shows up as a halo on black or pink.</span></div>
          <div class="cbr-r" style="justify-content:flex-end"><button type="button" data-x>Cancel</button><button type="button" class="pri" data-ok>Use this</button></div></div>`;
        document.body.append(ov); ov.showModal(); // a real modal, so it sits above other open windows (like the product editor)
        const cv = ov.querySelector('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, W, H); let orig; try { orig = g.getImageData(0, 0, W, H); } catch (e) { (window.cbAlert || alert)('That picture can’t be edited here.'); ov.remove(); done(null); return; }
        const A = new Uint8ClampedArray(W * H).fill(255), hist = [], tol = () => +ov.querySelector('[data-tol]').value;
        let mode = 'tap';
        const paint = () => { const d = new ImageData(new Uint8ClampedArray(orig.data), W, H), fe = +ov.querySelector('[data-fe]').value, a = fe ? soften(A, fe) : A; for (let i = 0; i < W * H; i++) d.data[i * 4 + 3] = Math.min(d.data[i * 4 + 3], a[i]); g.putImageData(d, 0, 0); };
        const soften = (a, r) => { const o = new Uint8ClampedArray(a.length), tmp = new Float32Array(a.length);
          for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { tmp[y * W + x] = s / (2 * r + 1); s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)]; } }
          for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { o[y * W + x] = s / (2 * r + 1); s += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; } }
          for (let i = 0; i < a.length; i++) if (a[i] === 0) o[i] = 0; return o; };
        const save = () => { hist.push(new Uint8ClampedArray(A)); if (hist.length > 30) hist.shift(); };
        const px = orig.data, dist = (i, r, gg, b) => { const dr = px[i * 4] - r, dg = px[i * 4 + 1] - gg, db = px[i * 4 + 2] - b; return Math.sqrt(dr * dr * .3 + dg * dg * .59 + db * db * .11) * 1.7; };
        // flood fill from seeds: clears connected pixels that match the seed colour
        const flood = (seeds) => { const T = tol(), seen = new Uint8Array(W * H), st = [];
          for (const s of seeds) { const r = px[s * 4], gg = px[s * 4 + 1], b = px[s * 4 + 2]; st.push(s); seen[s] = 1;
            while (st.length) { const i = st.pop(); if (dist(i, r, gg, b) > T) continue; A[i] = 0; const x = i % W, y = (i / W) | 0;
              if (x > 0 && !seen[i - 1]) { seen[i - 1] = 1; st.push(i - 1); } if (x < W - 1 && !seen[i + 1]) { seen[i + 1] = 1; st.push(i + 1); }
              if (y > 0 && !seen[i - W]) { seen[i - W] = 1; st.push(i - W); } if (y < H - 1 && !seen[i + W]) { seen[i + W] = 1; st.push(i + W); } } } };
        const auto = () => { save(); const seeds = []; const step = Math.max(1, Math.round(Math.min(W, H) / 60));
          for (let x = 0; x < W; x += step) seeds.push(x, (H - 1) * W + x); for (let y = 0; y < H; y += step) seeds.push(y * W, y * W + W - 1);
          // ignore seeds that are already clear or that sit on the subject (a colour far from most edges)
          flood(seeds.filter((s) => A[s])); paint(); };
        const posOf = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * W), Math.round((e.clientY - r.top) / r.height * H)]; };
        const brush = (x, y, v) => { const R = +ov.querySelector('[data-bs]').value * W / cv.getBoundingClientRect().width / 2; for (let yy = Math.max(0, y - R | 0); yy < Math.min(H, y + R); yy++) for (let xx = Math.max(0, x - R | 0); xx < Math.min(W, x + R); xx++) if ((xx - x) ** 2 + (yy - y) ** 2 <= R * R) A[yy * W + xx] = v; };
        cv.onpointerdown = (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const [x, y] = posOf(e); if (x < 0 || y < 0 || x >= W || y >= H) return; save();
          if (mode === 'tap') { flood([y * W + x]); paint(); return; }
          let last = [x, y]; brush(x, y, mode === 'erase' ? 0 : 255); paint();
          cv.onpointermove = (ev) => { const [mx, my] = posOf(ev), n = Math.max(1, Math.hypot(mx - last[0], my - last[1]) / 4); for (let i = 1; i <= n; i++) brush(last[0] + (mx - last[0]) * i / n, last[1] + (my - last[1]) * i / n, mode === 'erase' ? 0 : 255); last = [mx, my]; paint(); };
          cv.onpointerup = () => { cv.onpointermove = null; }; };
        ov.querySelector('[data-auto]').onclick = auto;
        const st = ov.querySelector('.cbr-st');
        ov.querySelectorAll('[data-bg]').forEach((b) => b.onclick = () => { ov.querySelectorAll('[data-bg]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); st.style.background = b.dataset.bg === 'ck' ? '' : b.dataset.bg; });
        const zb = ov.querySelector('[data-zm]'); zb.onclick = () => { const on = zb.getAttribute('aria-pressed') !== 'true'; zb.setAttribute('aria-pressed', String(on)); st.style.overflow = on ? 'auto' : ''; st.style.placeItems = on ? 'start' : ''; cv.style.maxWidth = cv.style.maxHeight = on ? 'none' : ''; cv.style.width = on ? Math.min(W, st.clientWidth * 2) + 'px' : ''; };
        ov.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mode = b.dataset.m; ov.querySelectorAll('[data-m]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
        ov.querySelector('[data-undo]').onclick = () => { const h = hist.pop(); if (h) { A.set(h); paint(); } };
        ov.querySelector('[data-reset]').onclick = () => { save(); A.fill(255); paint(); };
        ov.querySelector('[data-fe]').oninput = paint;
        const end = (v) => { if (typeof src !== 'string') URL.revokeObjectURL(url); ov.remove(); done(v); };
        ov.querySelector('[data-x]').onclick = () => end(null); ov.oncancel = (e) => { e.preventDefault(); end(null); };
        ov.querySelector('[data-ok]').onclick = () => { paint(); cv.toBlob((b) => end(b ? new File([b], (name || 'cutout').replace(/\.\w+$/, '') + '-cutout.png', { type: 'image/png' }) : null), 'image/png'); };
        auto();
      };
      img.src = url;
    });
  };
})();
