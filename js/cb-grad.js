/* Gradient builder shared by the editors. A gradient is {type:'linear'|'radial', angle, stops:[{c:'#hex', p:0-100}]}.
   cbGradUI(el, grad, brandColours, onChange) draws the controls into el; tap the bar to add a colour stop,
   drag a stop to move it, tap a stop then a swatch to colour it. */
(function () {
  const css = `.cg{display:grid;gap:10px}.cg-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.cg-row>span{font-weight:600;font-size:13px;min-width:64px}
.cg-seg{display:flex;border:2px solid var(--ink,#14110f)}.cg-seg button{font:700 12px 'Space Mono',ui-monospace,monospace;text-transform:uppercase;padding:6px 10px;border:0;background:#fff;color:var(--ink,#14110f);cursor:pointer}.cg-seg button[aria-pressed=true]{background:var(--ink,#14110f);color:#fff}
.cg-bar{position:relative;height:30px;border:2px solid var(--ink,#14110f);cursor:copy;touch-action:none;margin:0 9px}
.cg-st{position:absolute;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid #fff;box-shadow:0 0 0 2px var(--ink,#14110f);cursor:grab}.cg-st[aria-pressed=true]{box-shadow:0 0 0 3px var(--crimson,#ba132f);z-index:2}
.cg-sw{display:flex;gap:6px;flex-wrap:wrap}.cg-sw button{width:26px;height:26px;border:2px solid var(--ink,#14110f);cursor:pointer;padding:0}
.cg input[type=range]{flex:1;min-width:120px}.cg input[type=color]{width:34px;height:28px;border:2px solid var(--ink,#14110f);padding:0;background:none}
.cg .cg-x{font:700 12px 'Space Mono',ui-monospace,monospace;text-transform:uppercase;padding:6px 10px;border:2px solid var(--ink,#14110f);background:#fff;cursor:pointer}`;
  let styled = false;
  const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#000000';
  window.cbGradCss = (g) => { if (!g || !(g.stops || []).length) return ''; const s = [...g.stops].sort((a, b) => a.p - b.p).map((x) => `${x.c} ${Math.round(x.p)}%`).join(', ');
    return g.type === 'radial' ? `radial-gradient(circle at center, ${s})` : `linear-gradient(${Math.round(g.angle ?? 180)}deg, ${s})`; };
  // canvas gradient over a box, matching the CSS angle (0deg = to top, 90deg = to right)
  window.cbGradCanvas = (c, g, x, y, w, h) => { const S = [...(g.stops || [])].sort((a, b) => a.p - b.p); let gr;
    if (g.type === 'radial') gr = c.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.hypot(w, h) / 2);
    else { const a = ((g.angle ?? 180) - 90) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), L = Math.abs(w * dx) + Math.abs(h * dy), cx = x + w / 2, cy = y + h / 2;
      gr = c.createLinearGradient(cx - dx * L / 2, cy - dy * L / 2, cx + dx * L / 2, cy + dy * L / 2); }
    S.forEach((s) => gr.addColorStop(Math.min(1, Math.max(0, s.p / 100)), s.c)); return gr; };
  window.cbGradDefault = (cols) => ({ type: 'linear', angle: 180, stops: [{ c: hex(cols[0] || '#ffffff'), p: 0 }, { c: hex(cols[1] || cols[0] || '#000000'), p: 100 }] });
  window.cbGradUI = function (el, g, cols, onChange) {
    if (!styled) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); styled = true; }
    g = JSON.parse(JSON.stringify(g && g.stops ? g : cbGradDefault(cols))); let cur = 0;
    const fire = () => onChange(JSON.parse(JSON.stringify(g)));
    const paint = () => {
      el.innerHTML = `<div class="cg"><div class="cg-row"><span>Type</span><div class="cg-seg" role="group" aria-label="Gradient type"><button type="button" data-t="linear" aria-pressed="${g.type !== 'radial'}">Linear</button><button type="button" data-t="radial" aria-pressed="${g.type === 'radial'}">Radial</button></div></div>
        ${g.type !== 'radial' ? `<div class="cg-row"><span>Angle</span><input type="range" min="0" max="360" step="5" value="${g.angle ?? 180}" aria-label="Angle" data-ang><b data-angv>${g.angle ?? 180}°</b></div>` : ''}
        <div class="cg-bar" style="background:linear-gradient(90deg, ${[...g.stops].sort((a, b) => a.p - b.p).map((x) => `${x.c} ${x.p}%`).join(', ')})" aria-label="Colour stops. Tap to add one.">${g.stops.map((s, i) => `<button type="button" class="cg-st" data-i="${i}" aria-pressed="${i === cur}" aria-label="Stop ${i + 1}, ${s.c} at ${Math.round(s.p)}%" style="left:${s.p}%;background:${s.c}"></button>`).join('')}</div>
        <div class="cg-row"><span>Stop colour</span><div class="cg-sw">${cols.map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}" title="${c}"></button>`).join('')}</div><input type="color" value="${hex(g.stops[cur].c)}" aria-label="Any colour" data-pick>${g.stops.length > 2 ? '<button type="button" class="cg-x" data-rm>Remove stop</button>' : ''}</div></div>`;
      el.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { g.type = b.dataset.t; paint(); fire(); });
      const an = el.querySelector('[data-ang]'); if (an) an.oninput = () => { g.angle = +an.value; el.querySelector('[data-angv]').textContent = an.value + '°'; fire(); };
      el.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { g.stops[cur].c = b.dataset.c; paint(); fire(); });
      el.querySelector('[data-pick]').oninput = (e) => { g.stops[cur].c = e.target.value; fire(); };
      el.querySelector('[data-pick]').onchange = () => paint();
      const rm = el.querySelector('[data-rm]'); if (rm) rm.onclick = () => { g.stops.splice(cur, 1); cur = 0; paint(); fire(); };
      const bar = el.querySelector('.cg-bar'), pct = (e) => { const r = bar.getBoundingClientRect(); return Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)); };
      bar.onpointerdown = (e) => { const st = e.target.closest('.cg-st'); e.preventDefault();
        if (!st) { const p = pct(e), S = [...g.stops].sort((a, b) => a.p - b.p), near = S.reduce((a, b) => Math.abs(b.p - p) < Math.abs(a.p - p) ? b : a); g.stops.push({ c: near.c, p }); cur = g.stops.length - 1; paint(); fire(); return; }
        cur = +st.dataset.i; st.setPointerCapture(e.pointerId); el.querySelectorAll('.cg-st').forEach((x) => x.setAttribute('aria-pressed', String(x === st)));
        el.querySelector('[data-pick]').value = hex(g.stops[cur].c);
        st.onpointermove = (ev) => { g.stops[cur].p = pct(ev); st.style.left = g.stops[cur].p + '%'; bar.style.background = `linear-gradient(90deg, ${[...g.stops].sort((a, b) => a.p - b.p).map((x) => `${x.c} ${x.p}%`).join(', ')})`; fire(); };
        st.onpointerup = () => { st.onpointermove = null; paint(); }; };
    };
    paint();
  };
})();
