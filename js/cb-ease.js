/* Easing panel, like Figma's: pick a preset, drag the two curve handles, or switch to Spring.
   cbEaseUI(host, obj, f, onChange) edits obj[f.e] (curve name), obj[f.b] ([x1,y1,x2,y2]) and obj[f.s] ({b: bounciness, d: damping}).
   Needs cbEase(name, p, bezier, spring) from the page. */
(() => {
  const PRESETS = [["linear", "Linear", [0, 0, 1, 1]], ["inout", "Ease in & out", [.65, 0, .35, 1]], ["out", "Ease out", [.33, 1, .68, 1]], ["in", "Ease in", [.32, 0, .67, 0]],
    ["back", "Anticipate", [.36, 0, .66, -.56]], ["overshoot", "Overshoot", [.34, 1.56, .64, 1]], ["bounce", "Bounce", null], ["spring", "Spring", null], ["bezier", "Custom curve", null]];
  const name = (k) => (PRESETS.find((p) => p[0] === k) || PRESETS[1])[1];
  const st = document.createElement("style");
  st.textContent = `.cbe{display:grid;gap:8px;margin:4px 0 10px}.cbe-sum{all:unset;cursor:pointer;display:flex;gap:8px;align-items:center;padding:6px 8px;border:1.5px solid var(--line,#ccc);border-radius:8px;font:600 13px Inter,sans-serif}
.cbe-sum svg{flex:0 0 auto;background:#fff;border-radius:4px}.cbe-sum:focus-visible{outline:2px solid var(--rose,#ba132f)}
.cbe-p{display:grid;gap:8px;padding:10px;border:1.5px solid var(--line,#ccc);border-radius:10px;background:#1f1a18;color:#f4ece2}
.cbe-p select,.cbe-p input[type=text]{font:13px Inter,sans-serif;color:#f4ece2;background:#2b2523;border:1px solid #f4ece233;border-radius:8px;padding:7px 9px;width:100%;box-sizing:border-box}
.cbe-tabs{display:grid;grid-template-columns:1fr 1fr;background:#2b2523;border-radius:8px;padding:3px}.cbe-tabs button{all:unset;cursor:pointer;text-align:center;padding:6px;border-radius:6px;font:600 13px Inter,sans-serif;color:#f4ece2aa}.cbe-tabs button[aria-pressed=true]{background:#14100f;color:#fff;box-shadow:inset 0 0 0 1px #f4ece233}
.cbe-cv{width:100%;aspect-ratio:1;background:#2b2523;border-radius:8px;touch-action:none;display:block}.cbe-cv .h{cursor:grab;fill:#2b2523;stroke:#7cc0ff;stroke-width:2.5}.cbe-cv .h:focus-visible{stroke:#fff;outline:none}
.cbe-sp label{display:grid;grid-template-columns:90px 1fr 36px;gap:8px;align-items:center;font:12px Inter,sans-serif}.cbe-p .cbe-n{font:11px Inter,sans-serif;color:#f4ece288}
.cbe-dot{height:6px;background:#2b2523;border-radius:3px;position:relative}.cbe-dot i{position:absolute;top:-3px;width:12px;height:12px;border-radius:50%;background:#7cc0ff;left:0}`;
  document.head.append(st);
  const pathD = (fn, W, H, pad) => { let d = ""; for (let i = 0; i <= 60; i++) { const p = i / 60, y = fn(p); d += (i ? "L" : "M") + (pad + p * W).toFixed(1) + " " + (pad + H - y * H).toFixed(1); } return d; };
  const mini = (fn) => `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path d="${pathD(fn, 24, 18, 4).replace(/ (\d)/g, (m, a) => " " + a)}" transform="translate(0,3)" stroke="#ba132f" stroke-width="2" fill="none"/></svg>`;
  const OPEN = new WeakMap(); // stays open when the side panel repaints
  window.cbEaseUI = (host, o, f, onChange) => {
    const get = () => ({ k: o[f.e] || f.def || "inout", b: o[f.b], s: o[f.s] || { b: 11, d: 6.5 } });
    const fn = () => { const g = get(); return (p) => cbEase(g.k, p, g.b, g.s); };
    let open = !!(OPEN.get(o) || {})[f.e];
    const paint = () => {
      const g = get(), spring = g.k === "spring", bz = g.b || (PRESETS.find((p) => p[0] === g.k) || [])[2];
      host.innerHTML = `<div class="cbe"><button type="button" class="cbe-sum" aria-expanded="${open}">${mini(fn())}<span>${f.label ? f.label + ": " : ""}${name(g.k)}</span></button>${open ? `<div class="cbe-p">
        <select aria-label="Easing preset">${PRESETS.map(([v, n]) => `<option value="${v}"${g.k === v ? " selected" : ""}>${n}</option>`).join("")}</select>
        <div class="cbe-tabs" role="group" aria-label="Curve or spring"><button type="button" data-t="curve" aria-pressed="${!spring}">Curve</button><button type="button" data-t="spring" aria-pressed="${spring}">Spring</button></div>
        ${spring ? `<div class="cbe-sp"><label>Bounciness<input type="range" min="2" max="30" step=".5" data-sp="b" value="${g.s.b}"><output>${g.s.b}</output></label><label>Damping<input type="range" min="1" max="20" step=".5" data-sp="d" value="${g.s.d}"><output>${g.s.d}</output></label></div>
          <svg class="cbe-cv" viewBox="0 0 200 200" aria-hidden="true"><path d="${pathD(fn(), 160, 110, 20).replace(/^M20/, "M20")}" transform="translate(0,30)" stroke="#fff" stroke-width="2.5" fill="none"/></svg>`
        : bz ? `<svg class="cbe-cv" viewBox="0 0 200 200" role="group" aria-label="Drag the two handles to shape the curve"></svg><input type="text" aria-label="Curve numbers x1, y1, x2, y2" value="${bz.map((v) => +(+v).toFixed(2)).join(", ")}"><span class="cbe-n">Drag the handles, use the arrow keys on a handle, or paste 4 numbers like 0.25, 0.1, 0.25, 1.</span>`
        : `<svg class="cbe-cv" viewBox="0 0 200 200" aria-hidden="true"><path d="${pathD(fn(), 160, 110, 20)}" transform="translate(0,30)" stroke="#fff" stroke-width="2.5" fill="none"/></svg>`}
        <div class="cbe-dot" aria-hidden="true"><i></i></div></div>` : ""}</div>`;
      host.querySelector(".cbe-sum").onclick = () => { open = !open; OPEN.set(o, { ...(OPEN.get(o) || {}), [f.e]: open }); paint(); };
      if (!open) return;
      const P = host.querySelector(".cbe-p"), set = (patch) => { Object.assign(o, patch); for (const k in patch) if (patch[k] == null) delete o[k]; onChange(); paint(); play(); };
      P.querySelector("select").onchange = (e) => { const v = e.target.value, pr = PRESETS.find((p) => p[0] === v); if (v === "bezier") set({ [f.e]: "bezier", [f.b]: (bz || [.25, .1, .25, 1]).slice() }); else set({ [f.e]: v, [f.b]: null, [f.s]: v === "spring" ? g.s : null }); void pr; };
      P.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => { if (b.dataset.t === "spring") set({ [f.e]: "spring", [f.s]: g.s, [f.b]: null }); else if (spring) set({ [f.e]: "out", [f.s]: null }); });
      P.querySelectorAll("[data-sp]").forEach((r) => r.oninput = () => { o[f.s] = { ...get().s, [r.dataset.sp]: +r.value }; r.nextElementSibling.textContent = r.value; onChange(); const sv = P.querySelector(".cbe-cv path"); if (sv) sv.setAttribute("d", pathD(fn(), 160, 110, 20)); });
      P.querySelectorAll("[data-sp]").forEach((r) => r.onchange = play);
      const cv = P.querySelector(".cbe-cv[role=group]"); if (cv) drawCurve(cv, bz.slice(), (nb, done) => { o[f.e] = "bezier"; o[f.b] = nb; onChange(); const ti = P.querySelector("input[type=text]"); if (ti) ti.value = nb.map((v) => +v.toFixed(2)).join(", "); const sel = P.querySelector("select"); if (sel) sel.value = "bezier"; const sm = host.querySelector(".cbe-sum svg"); if (sm) sm.outerHTML = mini(fn()); if (done) play(); });
      const ti = P.querySelector("input[type=text]"); if (ti) ti.onchange = () => { const n = ti.value.match(/-?\d*\.?\d+/g); if (n && n.length === 4) set({ [f.e]: "bezier", [f.b]: n.map(Number).map((v, i) => i % 2 ? Math.max(-1, Math.min(2, v)) : Math.max(0, Math.min(1, v))) }); else ti.value = (get().b || bz).join(", "); };
    };
    let raf; const play = () => { const d = host.querySelector(".cbe-dot i"); if (!d) return; cancelAnimationFrame(raf); const t0 = performance.now(), F = fn(); const go = () => { const p = Math.min(1, (performance.now() - t0) / 900); d.style.left = `calc(${(F(p) * 100).toFixed(2)}% - ${F(p) * 12}px)`; if (p < 1) raf = requestAnimationFrame(go); }; go(); };
    function drawCurve(sv, b, cb) {
      const X = (v) => 30 + v * 140, Y = (v) => 170 - v * 140, iv = (px, py) => [(px - 30) / 140, (170 - py) / 140];
      const r = () => { sv.innerHTML = `<line x1="30" y1="170" x2="170" y2="170" stroke="#f4ece222"/><line x1="30" y1="30" x2="170" y2="30" stroke="#f4ece222"/>
        <line x1="${X(0)}" y1="${Y(0)}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="#f4ece288" stroke-width="2"/><line x1="${X(1)}" y1="${Y(1)}" x2="${X(b[2])}" y2="${Y(b[3])}" stroke="#f4ece288" stroke-width="2"/>
        <path d="M${X(0)} ${Y(0)} C${X(b[0])} ${Y(b[1])} ${X(b[2])} ${Y(b[3])} ${X(1)} ${Y(1)}" stroke="#fff" stroke-width="3" fill="none"/>
        <circle cx="${X(0)}" cy="${Y(0)}" r="4" fill="#f4ece2"/><circle cx="${X(1)}" cy="${Y(1)}" r="4" fill="#f4ece2"/>
        <circle class="h" data-h="0" tabindex="0" role="slider" aria-label="First handle" aria-valuetext="${b[0].toFixed(2)}, ${b[1].toFixed(2)}" cx="${X(b[0])}" cy="${Y(b[1])}" r="8"/><circle class="h" data-h="1" tabindex="0" role="slider" aria-label="Second handle" aria-valuetext="${b[2].toFixed(2)}, ${b[3].toFixed(2)}" cx="${X(b[2])}" cy="${Y(b[3])}" r="8"/>`;
        sv.querySelectorAll(".h").forEach((h) => { h.onkeydown = (e) => { const i = +h.dataset.h * 2, s = e.shiftKey ? .1 : .01, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (!m) return; e.preventDefault(); b[i] = Math.max(0, Math.min(1, b[i] + m[0])); b[i + 1] = Math.max(-1, Math.min(2, b[i + 1] + m[1])); r(); sv.querySelector(`[data-h="${i / 2}"]`).focus(); cb(b.slice(), true); }; }); };
      r();
      sv.onpointerdown = (e) => { const h = e.target.closest(".h"); if (!h) return; e.preventDefault(); const i = +h.dataset.h * 2; sv.setPointerCapture(e.pointerId);
        const mv = (ev) => { const R = sv.getBoundingClientRect(), [x, y] = iv((ev.clientX - R.left) / R.width * 200, (ev.clientY - R.top) / R.height * 200); b[i] = Math.max(0, Math.min(1, x)); b[i + 1] = Math.max(-1, Math.min(2, y)); r(); cb(b.slice(), false); };
        sv.onpointermove = mv; sv.onpointerup = () => { sv.onpointermove = null; cb(b.slice(), true); }; };
    }
    paint();
  };
})();
