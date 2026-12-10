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

  const W = 72, H = 22; // drawn size in px (viewBox 0 0 208 64)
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

  const svg = `<svg viewBox="0 0 208 64" aria-hidden="true"><g class="seg" style="animation-delay:0.00s"><rect x="6.5" y="38.0" width="15" height="20.0" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="6.5" y="49.0" width="15" height="9.0" rx="6" fill="#c8dc6a"/><rect x="9" y="40.5" width="9" height="6.0" rx="4" fill="#a9cd5c"/><path d="M11 43.0 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.07s"><rect x="18.5" y="36.3" width="15" height="21.7" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="18.5" y="48.2" width="15" height="9.8" rx="6" fill="#c8dc6a"/><rect x="21" y="38.8" width="9" height="6.5" rx="4" fill="#a9cd5c"/><path d="M23 41.3 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.14s"><rect x="30.5" y="34.6" width="15" height="23.4" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="30.5" y="47.5" width="15" height="10.5" rx="6" fill="#c8dc6a"/><rect x="33" y="37.1" width="9" height="7.0" rx="4" fill="#a9cd5c"/><path d="M35 39.6 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.21s"><rect x="42.5" y="32.9" width="15" height="25.1" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="42.5" y="46.7" width="15" height="11.3" rx="6" fill="#c8dc6a"/><rect x="45" y="35.4" width="9" height="7.5" rx="4" fill="#a9cd5c"/><path d="M47 37.9 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.28s"><rect x="54.5" y="31.2" width="15" height="26.8" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="54.5" y="45.9" width="15" height="12.1" rx="6" fill="#c8dc6a"/><rect x="57" y="33.7" width="9" height="8.0" rx="4" fill="#a9cd5c"/><path d="M59 36.2 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.35s"><rect x="66.5" y="29.5" width="15" height="28.5" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="66.5" y="45.2" width="15" height="12.8" rx="6" fill="#c8dc6a"/><rect x="69" y="32.0" width="9" height="8.5" rx="4" fill="#a9cd5c"/><path d="M71 34.5 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.42s"><rect x="78.5" y="27.8" width="15" height="30.2" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="78.5" y="44.4" width="15" height="13.6" rx="6" fill="#c8dc6a"/><rect x="81" y="30.3" width="9" height="9.1" rx="4" fill="#a9cd5c"/><path d="M83 32.8 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.49s"><rect x="90.5" y="26.1" width="15" height="31.9" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="90.5" y="43.6" width="15" height="14.4" rx="6" fill="#c8dc6a"/><rect x="93" y="28.6" width="9" height="9.6" rx="4" fill="#a9cd5c"/><path d="M95 31.1 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.56s"><rect x="102.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="102.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="105" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M107 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.63s"><rect x="114.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="114.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="117" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M119 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.70s"><rect x="126.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="126.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="129" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M131 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.77s"><rect x="138.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="138.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="141" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M143 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.84s"><rect x="150.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="150.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="153" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M155 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.91s"><rect x="162.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="162.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="165" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M167 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.98s"><path d="M182 24 q-3 -12 0 -16 q2 -3 4 -1 q1 2 -1.5 2.5 M188 25 q2 -10 6 -12 q3 -1 3.5 1.5 q0 2 -2.5 1.5" fill="none" stroke="#d6e85c" stroke-width="1.6" stroke-linecap="round"/><path d="M174 52 Q172 26 188 24 Q204 24 204 40 Q204 54 188 56 Q176 57 174 52z" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><path d="M176 44 Q190 50 203 42 Q202 54 188 56 Q176 57 176 44z" fill="#c8dc6a"/><path d="M180 30 q5 -4 10 -2" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="193" cy="37" rx="3.6" ry="4.2" fill="#fff" stroke="#3f5f1f" stroke-width=".8"/><circle cx="194.2" cy="37.6" r="2.1" fill="#14100f"/><circle cx="194.8" cy="36.7" r=".6" fill="#fff"/><path d="M201 45 q1.8 .6 1.6 2" fill="none" stroke="#3f5f1f" stroke-width="1" stroke-linecap="round"/></g></svg>`;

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
  // Would the thought bubble (and its trailing dots) sit over a button, link or
  // field? Then keep walking and try again a little further on.
  const HIT = "a,button,input,select,textarea,summary,label,[role=button],[tabindex]:not([tabindex='-1'])";
  function bubbleBlocks() {
    const l = x + dir * W * 0.32 - 22 + dir * 8 - scrollX - 8, tp = y - H - 58 - scrollY - 8;
    const r = l + 44 + 16, b = tp + 8 + 64; // bubble + dots end above the caterpillar
    for (const e of document.querySelectorAll(HIT)) {
      if (e.closest("#cb-mascot,#cb-mascot-bubble")) continue;
      const q = e.getBoundingClientRect();
      if (q.width && q.height && q.left < r && q.right > l && q.top < b && q.bottom > tp) return true;
    }
    return false;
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
      if (on && t > nextPause && !bubbleBlocks()) {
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
