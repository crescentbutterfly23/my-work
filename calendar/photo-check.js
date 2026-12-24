/* Photo check for products: which photos aren't ready for a catalog, and one button that cleans white edges.
   Everything runs on this device. The original photo is always kept (photo.orig), and nothing is saved until asked.
   cbPhotoCheck({ items: [{ id, name, photos }], asset, upload(file) → url, save(id, photos), open(id) }) */
(function (root) {
  const LIGHT = 200, CM = 200 / 2.54; // 200 dots an inch still looks sharp in a printed catalog
  const lum = (d, i) => d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114, low = (d, i) => Math.min(d[i], d[i + 1], d[i + 2]);

  /* pixels on the outline of a cut-out, each with the way in: [index, dx, dy] */
  function outline(d, W, H) { const out = [], clear = (x, y) => x < 0 || y < 0 || x >= W || y >= H || d[(y * W + x) * 4 + 3] < 40;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] < 40) continue; let dx = 0, dy = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && clear(x + a, y + b)) { dx -= a; dy -= b; n++; }
      if (n && (dx || dy)) { const l = Math.hypot(dx, dy); out.push([i, dx / l, dy / l, x, y]); } }
    return out; }
  /* white left from the old background: light on the outline, clearly darker a little further in. A white bottle is light all the way, so it doesn't count */
  const fringe = (d, W, H, p, deep) => { const [i, dx, dy, x, y] = p; if (low(d, i) < LIGHT) return false;
    for (let s = 2; s <= deep; s++) { const a = Math.round(x + dx * s), b = Math.round(y + dy * s); if (a < 0 || b < 0 || a >= W || b >= H) return false; const j = (b * W + a) * 4; if (d[j + 3] > 200 && lum(d, i) - lum(d, j) > 55) return true; }
    return false; };
  const depth = (W, H) => Math.max(3, Math.round(Math.max(W, H) / 240));

  function look(d, W, H) { let edge = 0, open = 0; const see = (x, y) => { edge++; if (d[(y * W + x) * 4 + 3] < 40) open++; };
    for (let x = 0; x < W; x++) { see(x, 0); see(x, H - 1); } for (let y = 0; y < H; y++) { see(0, y); see(W - 1, y); }
    if (open / edge < .2) return { cut: false, white: 0 };
    const o = outline(d, W, H), n = depth(W, H); return { cut: true, white: o.length ? o.filter((p) => fringe(d, W, H, p, n)).length / o.length : 0 }; }

  /* white flecks left around a cut-out: first thin light whiskers, then any bit not joined to the product and under a thousandth of its size */
  function specks(d, W, H) { const A = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : d[(y * W + x) * 4 + 3];
    for (let k = 0; k < 5; k++) { const hit = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] < 8 || low(d, i) < 170) continue; let n = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && A(x + a, y + b) >= 128) n++; if (n <= 3) hit.push(i); }
      if (!hit.length) break; for (const i of hit) d[i + 3] = 0; }
    const seen = new Uint8Array(W * H), keep = new Uint8Array(W * H), parts = [];
    for (let s = 0; s < W * H; s++) { if (seen[s] || d[s * 4 + 3] < 128) continue; const part = [s]; seen[s] = 1;
      for (let q = 0; q < part.length; q++) { const x = part[q] % W, y = (part[q] / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + b) * W + x + a; if (A(x + a, y + b) < 128 || seen[j]) continue; seen[j] = 1; part.push(j); } }
      parts.push(part); }
    const big = parts.reduce((m, p) => Math.max(m, p.length), 0); for (const p of parts) if (p.length >= big / 1000) for (const i of p) keep[i] = 1;
    const near = (x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H && keep[Y * W + X]) return true; } return false; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = y * W + x; if (!keep[s] && d[s * 4 + 3] && !near(x, y)) d[s * 4 + 3] = 0; } }

  /* takes the white rim off, a pixel at a time, then gives soft edge pixels the colour just inside them. Changes d; answers how many pixels went */
  function clean(d, W, H) { const n = depth(W, H); let gone = 0;
    for (let k = 0; k < n; k++) { const hit = outline(d, W, H).filter((p) => fringe(d, W, H, p, n - k + 2)); if (!hit.length) break; for (const [i] of hit) d[i + 3] = 0; gone += hit.length; }
    if (gone) specks(d, W, H);
    if (gone) for (const [i, dx, dy, x, y] of outline(d, W, H)) { const a = Math.round(x + dx * 2), b = Math.round(y + dy * 2); if (a < 0 || b < 0 || a >= W || b >= H) continue; const j = (b * W + a) * 4;
      if (d[j + 3] > 200 && lum(d, i) - lum(d, j) > 40) { d[i] = d[j]; d[i + 1] = d[j + 1]; d[i + 2] = d[j + 2]; } }
    return gone; }

  /* what to say about one photo; w and h are its real size */
  function verdict(w, h, r) { const cm = Math.round(h / CM); // a catalog page is about 28 cm tall
    const small = h < 900 && w < 900 ? `Small: sharp up to ${Math.round(w / CM)} × ${cm} cm` : '';
    if (r.white > .12) return { k: 'white', t: 'White edge', small }; if (!r.cut) return { k: 'bg', t: 'Background not removed', small }; return { k: small ? 'small' : 'ok', t: small || 'Ready', small: '' }; }
  root.cbPhotoLook = { look, clean, verdict }; if (typeof document === 'undefined') return;

  const css = `.pc{border:0;border-radius:18px;padding:0;width:min(860px,96vw);max-height:92dvh;color:var(--ink,#161616);background:var(--bg,#fff);box-shadow:0 20px 60px rgba(0,0,0,.3)}.pc::backdrop{background:rgba(0,0,0,.45)}
.pc-h{padding:20px 20px 12px}.pc h2{margin:0;font:700 20px/1.2 Inter,system-ui,sans-serif}.pc-h p{margin:4px 0 0;color:var(--mute,#6b6b6b);font-size:14px}
.pc-l{display:grid;padding:0 20px}.pc-r{display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line,#ddd)}.pc-r .tx{flex:1;min-width:0}.pc-r b{display:block;font-size:15px;overflow-wrap:anywhere}.pc-r small{color:var(--mute,#6b6b6b);font-size:13px}
.pc-p{flex:none;width:64px;height:76px;border-radius:8px;background:#24324a;display:grid;place-items:center;overflow:hidden}.pc-p img,.pc-p canvas{width:64px;height:76px;object-fit:contain;display:block}
.pc-r button{flex:none;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--line,#ddd);background:none;color:inherit;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}.pc-r input{width:22px;height:22px;flex:none}
.pc-b{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-end;padding:14px 20px;position:sticky;bottom:0;background:var(--bg,#fff);border-top:1px solid var(--line,#ddd)}.pc-b p{margin:0;flex:1 1 180px;font-size:13px;color:var(--mute,#6b6b6b)}.pc-b p:empty{display:none}
@media(max-width:600px){.pc-r{flex-wrap:wrap;row-gap:6px}.pc-r .tx{order:1;flex:1 0 100%}.pc-r button{margin-left:auto}}`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const open = (url) => new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error('That photo couldn’t be opened')); m.src = url; });
  const read = (m, max) => { const k = Math.min(1, max / Math.max(m.naturalWidth, m.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(m.naturalWidth * k)); c.height = Math.max(1, Math.round(m.naturalHeight * k));
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0, c.width, c.height); return { c, g, d: g.getImageData(0, 0, c.width, c.height) }; };

  root.cbPhotoCheck = function (o) {
    if (!document.getElementById('pc-css')) { const s = document.createElement('style'); s.id = 'pc-css'; s.textContent = css; document.head.append(s); }
    const D = document.createElement('dialog'); D.className = 'pc'; D.setAttribute('aria-labelledby', 'pc-t');
    D.innerHTML = `<div class="pc-h"><h2 id="pc-t">Photo check</h2><p id="pc-s" aria-live="polite">Looking at the photos…</p></div><div class="pc-l"></div><div class="pc-b"><p id="pc-m" aria-live="polite"></p><button type="button" class="pr-btn ghost" data-x>Close</button><button type="button" class="pr-btn" data-go hidden></button></div>`;
    document.body.append(D); D.showModal(); const $ = (s) => D.querySelector(s), rows = []; let off = false;
    const close = () => { off = true; D.close(); D.remove(); }; D.addEventListener('cancel', (e) => { e.preventDefault(); if (!D.dataset.busy) close(); }); $('[data-x]').onclick = close;
    const count = () => { const n = rows.filter((r) => r.k === 'white' && r.on).length; $('[data-go]').hidden = !n; $('[data-go]').textContent = `Clean ${n} edge${n === 1 ? '' : 's'}`; };
    const paint = () => { const bad = rows.filter((r) => r.k !== 'ok'), n = rows.length - bad.length;
      $('#pc-s').textContent = `${n} of ${rows.length} ready for a catalog.${bad.some((r) => r.k === 'white') ? ' Cleaning keeps the original photo. If a patch of background is left, open that product and use Redo cut-out or Remove bg.' : ''}`;
      $('.pc-l').innerHTML = bad.map((r) => `<div class="pc-r" data-i="${rows.indexOf(r)}">${r.k === 'white' ? `<input type="checkbox" ${r.on ? 'checked' : ''} aria-label="Clean ${esc(r.name)}">` : ''}<span class="pc-p">${r.url ? `<img src="${esc(r.url)}" alt="">` : ''}</span>${r.k === 'white' ? '<span class="pc-p" data-new></span>' : ''}<span class="tx"><b>${esc(r.name)}</b><small>${esc([r.t, r.small].filter(Boolean).join('. '))}</small></span><button type="button" data-open aria-label="Open ${esc(r.name)}">Open</button></div>`).join('');
      D.querySelectorAll('.pc-r').forEach((e) => { const r = rows[+e.dataset.i], b = e.querySelector('[data-open]'), c = e.querySelector('input'); const n = e.querySelector('[data-new]'); if (n && r.shown) n.append(r.shown); if (b) b.onclick = () => { close(); o.open(r.id); }; if (c) c.onchange = () => { r.on = c.checked; count(); }; }); count(); };
    (async () => { for (const p of o.items) { if (off) return; const ph = (p.photos || [])[0], r = { id: p.id, name: p.name || 'Untitled', url: ph ? o.asset(ph.url) : '' };
      if (!r.url) Object.assign(r, { k: 'none', t: 'No photo yet' }); else try { const m = await open(r.url), s = read(m, 700); Object.assign(r, verdict(m.naturalWidth, m.naturalHeight, look(s.d.data, s.c.width, s.c.height)));
        if (r.k === 'white') { clean(s.d.data, s.c.width, s.c.height); s.g.putImageData(s.d, 0, 0); r.shown = s.c; r.on = true; } } catch (e) { Object.assign(r, { k: 'err', t: e.message }); }
      rows.push(r); $('#pc-s').textContent = `Looking at the photos… ${rows.length} of ${o.items.length}`; } const order = ['white', 'none', 'err', 'bg', 'small', 'ok']; rows.sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k)); paint(); })();
    $('[data-go]').onclick = async () => { const todo = rows.filter((r) => r.k === 'white' && r.on); D.dataset.busy = '1'; D.querySelectorAll('button,input').forEach((b) => { b.disabled = true; }); let done = 0, fail = '';
      for (const r of todo) { $('#pc-m').textContent = `Cleaning ${done + 1} of ${todo.length}…`;
        try { const p = o.items.find((x) => x.id === r.id), ph = p.photos[0], s = read(await open(r.url), 4000); clean(s.d.data, s.c.width, s.c.height); s.g.putImageData(s.d, 0, 0);
          const b = await new Promise((ok) => s.c.toBlob(ok, 'image/png')), url = await o.upload(new File([b], (ph.name || 'photo').replace(/\.\w+$/, '') + '-clean-cutout.png', { type: 'image/png' }));
          const was = { url: ph.url, withBg: ph.withBg, noBg: ph.noBg }; await o.save(r.id, [{ ...ph, orig: ph.orig || was, withBg: ph.withBg || ph.url, noBg: url, url }, ...p.photos.slice(1)]); r.k = r.small ? 'small' : 'ok'; r.t = r.small || 'Ready'; r.small = ''; r.url = o.asset(url); done++; }
        catch (e) { fail = e.message; } }
      delete D.dataset.busy; D.querySelectorAll('button,input').forEach((b) => { b.disabled = false; }); paint(); $('#pc-m').textContent = `${done} photo${done === 1 ? '' : 's'} cleaned.${fail ? ' Some couldn’t be saved: ' + fail : ''}`; };
  };
})(typeof window === 'undefined' ? globalThis : window);
