/* Crescent Butterfly caterpillar mascot: walks on top of the dashboard cards,
   falls (with gravity) from card to card, and
   sometimes stops to think (an emote in a thought bubble). Dashboard only.
   Never takes clicks; hidden with the small "hide" link, remembered in
   localStorage ("cb-mascot-off"); sits still under prefers-reduced-motion;
   stops its loop while the tab is hidden. */
(() => {
  const KEY = "cb-mascot-off";
  if (window.__cbMascot) return;
  window.__cbMascot = 1;

  const W = 58, H = 16; // drawn size in px (viewBox 0 0 230 64)
  const css = `
#cb-mascot{position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:2147482000;pointer-events:none;transform-origin:50% 100%;transition:none;will-change:transform}
#cb-mascot svg{width:100%;height:100%;overflow:visible;display:block}
#cb-mascot .seg{animation:cbm-hump .9s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
#cb-mascot.still .seg{animation-play-state:paused}
@keyframes cbm-hump{0%,100%{transform:translateY(0)}50%{transform:translateY(-18%)}}
#cb-mascot-bubble{position:absolute;left:0;top:0;z-index:2147482000;pointer-events:none;width:44px;height:44px;border-radius:50%;background:#f4ece2;border:2px solid #14100f;display:grid;place-items:center;font-size:22px;line-height:1;opacity:0;transform:scale(.4);transition:opacity .25s,transform .25s cubic-bezier(.3,1.6,.5,1)}
#cb-mascot-bubble.on{opacity:1;transform:scale(1)}
#cb-mascot-bubble i,#cb-mascot-bubble b{position:absolute;border-radius:50%;background:#f4ece2;border:2px solid #14100f}
#cb-mascot-bubble i{width:11px;height:11px}#cb-mascot-bubble b{width:6px;height:6px}
#cb-mascot-toggle{position:fixed;right:10px;bottom:6px;z-index:2147482001;font:600 11px/1 system-ui,sans-serif;color:#14100f;opacity:.55;background:#f4ece2;border:1px solid #14100f;border-radius:99px;padding:4px 8px;cursor:pointer}
#cb-mascot-toggle:hover,#cb-mascot-toggle:focus-visible{opacity:1}
@media (max-width:899px){#cb-mascot-toggle{bottom:auto;top:6px}}
@media print{#cb-mascot,#cb-mascot-bubble,#cb-mascot-toggle{display:none!important}}`;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  const svg = `<svg viewBox="0 0 230 64" aria-hidden="true"><g class="seg" style="animation-delay:0.00s"><circle cx="12" cy="50.0" r="8.0" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="10.5" cy="46.4" rx="3.6" ry="1.8" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.06s"><circle cx="24" cy="49.8" r="8.2" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="22.5" cy="46.1" rx="3.7" ry="1.8" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.12s"><circle cx="36" cy="49.6" r="8.4" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="34.5" cy="45.9" rx="3.8" ry="1.8" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.18s"><circle cx="48" cy="49.5" r="8.5" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="46.5" cy="45.6" rx="3.8" ry="1.9" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.24s"><circle cx="60" cy="49.3" r="8.7" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="58.5" cy="45.4" rx="3.9" ry="1.9" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.30s"><circle cx="72" cy="49.1" r="8.9" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="70.5" cy="45.1" rx="4.0" ry="2.0" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.36s"><circle cx="84" cy="48.9" r="9.1" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="82.5" cy="44.8" rx="4.1" ry="2.0" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.42s"><circle cx="96" cy="48.7" r="9.3" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="94.5" cy="44.6" rx="4.2" ry="2.0" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.48s"><circle cx="108" cy="48.6" r="9.4" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="106.5" cy="44.3" rx="4.2" ry="2.1" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.54s"><circle cx="120" cy="48.4" r="9.6" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="118.5" cy="44.1" rx="4.3" ry="2.1" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.60s"><circle cx="132" cy="48.2" r="9.8" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="130.5" cy="43.8" rx="4.4" ry="2.2" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.66s"><circle cx="144" cy="48.0" r="10.0" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="142.5" cy="43.5" rx="4.5" ry="2.2" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.72s"><circle cx="156" cy="47.8" r="10.2" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="154.5" cy="43.3" rx="4.6" ry="2.2" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.78s"><circle cx="168" cy="47.7" r="10.3" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="166.5" cy="43.0" rx="4.7" ry="2.3" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.84s"><circle cx="180" cy="47.5" r="10.5" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="178.5" cy="42.7" rx="4.7" ry="2.3" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.90s"><circle cx="192" cy="47.3" r="10.7" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="190.5" cy="42.5" rx="4.8" ry="2.4" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.96s"><path d="M204 33 q-2 -8 -6 -9 q-3 0 -2 2.5 M213 33 q2 -8 6 -9 q3 0 2 2.5" fill="none" stroke="#4f8a2b" stroke-width="1.6" stroke-linecap="round"/><circle cx="198" cy="23.5" r="2" fill="#9fd352" stroke="#4f8a2b" stroke-width="1.2"/><circle cx="219" cy="23.5" r="2" fill="#9fd352" stroke="#4f8a2b" stroke-width="1.2"/><circle cx="208" cy="44" r="13" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><circle cx="205" cy="42" r="2" fill="#14100f"/><circle cx="213" cy="42" r="2" fill="#14100f"/><ellipse cx="201" cy="48" rx="2.6" ry="1.6" fill="#f9c4d6"/><ellipse cx="217" cy="48" rx="2.6" ry="1.6" fill="#f9c4d6"/><path d="M207 48 q2.5 2.5 5 0" fill="none" stroke="#14100f" stroke-width="1.6" stroke-linecap="round"/></g></svg>`;

  const EMOTES = ["❤️", "✨", "☕", "💡", "🎨", "🦋", "🌸", "📅", "😊", "🍃"];
  let el, bub, raf = 0, run = false;
  let last = 0, pauseUntil = 0, nextPause = 0, ei = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // It lives on the page: stands on the top edge of a tile or panel, inches
  // along it, and at an edge either turns back or steps off and falls (with
  // gravity) onto whatever card is below. Positioned in page coordinates, so it
  // scrolls with the content.
  const SEL = "main .tile, main .panel";
  let plats = [], platsAt = 0, x = 0, y = 0, vy = 0, dir = 1, on = null;
  function measure(t) {
    if (t - platsAt < 1000 && plats.length) return;
    platsAt = t;
    const sx = scrollX, sy = scrollY;
    plats = [...document.querySelectorAll(SEL)].map((e) => e.getBoundingClientRect())
      .filter((r) => r.width >= W * 1.6 && r.height > 20)
      .map((r) => ({ l: r.left + sx, r: r.right + sx, t: r.top + sy }));
    if (on) on = plats.find((p) => Math.abs(p.t - on.t) < 2 && p.l <= x && x <= p.r) || null;
  }
  function spawn() {
    // drop in above a card that's on screen
    const vis = plats.filter((p) => p.t > scrollY + 40 && p.t < scrollY + innerHeight - 20);
    const p = (vis.length ? vis : plats)[Math.floor(Math.random() * (vis.length || plats.length))];
    if (!p) return false;
    x = p.l + W / 2 + Math.random() * (p.r - p.l - W); y = Math.max(scrollY, p.t - 220); vy = 0; on = null;
    dir = Math.random() < 0.5 ? 1 : -1;
    return true;
  }
  function land(prevY) {
    // highest card top crossed this frame, under the caterpillar's middle
    let best = null;
    for (const p of plats) if (p.l + 6 <= x && x <= p.r - 6 && p.t >= prevY - 0.5 && p.t <= y && (!best || p.t < best.t)) best = p;
    return best;
  }
  function place() {
    el.style.transform = `translate(${x - W / 2}px,${y - H + 3}px) scaleX(${dir})`;
    // bubble floats above the head
    const hx = x + dir * W * 0.32;
    bub.style.left = hx - 22 + dir * 8 + "px"; bub.style.top = y - H - 58 + "px";
    const [i, s] = bub.children;
    i.style.left = 16 - dir * 10 + "px"; i.style.top = "44px";
    s.style.left = 19 - dir * 16 + "px"; s.style.top = "58px";
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(64, t - (last || t)); last = t;
    measure(t);
    if (t < pauseUntil) return;
    if (bub.classList.contains("on")) { bub.classList.remove("on"); el.classList.remove("still"); }
    if (!on) {
      // falling
      const py = y; vy = Math.min(vy + dt * 0.0022, 1.4); y += vy * dt;
      const p = land(py);
      if (p) { on = p; y = p.t; vy = 0; el.classList.remove("still"); }
      else if (y > document.documentElement.scrollHeight + 50) { if (!spawn()) return; }
      else el.classList.add("still");
    } else {
      // inching: speed swells and dips with the hump cycle (0.9s)
      x += dir * dt * 0.03 * (0.3 + 0.7 * Math.max(0, Math.sin((t / 900) * Math.PI * 2)));
      y = on.t;
      const edge = dir > 0 ? x > on.r - W * 0.15 : x < on.l + W * 0.15;
      if (edge) {
        if (Math.random() < 0.45) dir = -dir;          // look over the edge, turn back
        else { on = null; vy = 0; x += dir * W * 0.35; } // step off and fall
      }
      if (on && t > nextPause) {
        pauseUntil = t + 3200; nextPause = t + 3200 + 9000 + Math.random() * 12000;
        bub.firstChild.nodeValue = EMOTES[ei++ % EMOTES.length];
        bub.classList.add("on"); el.classList.add("still");
      }
    }
    place();
  }
  function start() {
    if (run || reduce.matches || document.hidden) return;
    run = true; last = 0; nextPause = performance.now() + 7000;
    el.classList.remove("still"); raf = requestAnimationFrame(tick);
  }
  function stop() { run = false; cancelAnimationFrame(raf); el && el.classList.add("still"); }
  function mount() {
    el = document.createElement("div"); el.id = "cb-mascot"; el.innerHTML = svg;
    bub = document.createElement("div"); bub.id = "cb-mascot-bubble"; bub.setAttribute("aria-hidden", "true");
    bub.append(document.createTextNode(""), document.createElement("i"), document.createElement("b"));
    document.body.append(el, bub);
    measure(-1e9);
    if (!spawn()) { x = 140; y = 120; }
    if (reduce.matches) {
      // sit still on a card with a butterfly thought
      const p = plats[0]; if (p) { on = p; x = p.l + W; y = p.t; }
      el.classList.add("still"); bub.firstChild.nodeValue = "🦋"; bub.classList.add("on");
    }
    place(); start();
  }
  function unmount() { stop(); el && el.remove(); bub && bub.remove(); el = bub = null; }

  const tog = document.createElement("button");
  tog.id = "cb-mascot-toggle"; tog.type = "button";
  const label = () => { const off = localStorage.getItem(KEY) === "1"; tog.textContent = off ? "🐛 show caterpillar" : "hide caterpillar"; };
  tog.onclick = () => {
    const off = localStorage.getItem(KEY) !== "1";
    off ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY);
    off ? unmount() : mount(); label();
  };
  document.body.appendChild(tog); label();
  if (localStorage.getItem(KEY) !== "1") mount();

  document.addEventListener("visibilitychange", () => el && (document.hidden ? stop() : start()));
  reduce.addEventListener?.("change", () => { if (!el) return; reduce.matches ? stop() : start(); });
  addEventListener("resize", () => { platsAt = -1e9; if (el && !reduce.matches) { on = null; } });
})();
