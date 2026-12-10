/* Crescent Butterfly caterpillar mascot: crawls around the page edges and
   sometimes stops to think (an emote in a thought bubble). Dashboard only.
   Never takes clicks; hidden with the small "hide" link, remembered in
   localStorage ("cb-mascot-off"); sits still under prefers-reduced-motion;
   stops its loop while the tab is hidden. */
(() => {
  const KEY = "cb-mascot-off";
  if (window.__cbMascot) return;
  window.__cbMascot = 1;

  const W = 70, H = 28; // drawn size in px (viewBox 160x64)
  const css = `
#cb-mascot{position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:2147482000;pointer-events:none;transform-origin:50% 100%;will-change:transform}
#cb-mascot svg{width:100%;height:100%;overflow:visible;display:block}
#cb-mascot .seg{animation:cbm-hump .9s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
#cb-mascot.still .seg{animation-play-state:paused}
@keyframes cbm-hump{0%,100%{transform:translateY(0)}50%{transform:translateY(-18%)}}
#cb-mascot-bubble{position:fixed;left:0;top:0;z-index:2147482000;pointer-events:none;width:44px;height:44px;border-radius:50%;background:#f4ece2;border:2px solid #14100f;display:grid;place-items:center;font-size:22px;line-height:1;opacity:0;transform:scale(.4);transition:opacity .25s,transform .25s cubic-bezier(.3,1.6,.5,1)}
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

  const svg = `<svg viewBox="0 0 160 64" aria-hidden="true"><g class="seg" style="animation-delay:0.0s"><ellipse cx="14" cy="49" rx="9" ry="9" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="12" cy="44.95" rx="4.05" ry="1.98" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.1s"><ellipse cx="25" cy="48.55" rx="9.45" ry="9.45" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="23" cy="44.2975" rx="4.2524999999999995" ry="2.0789999999999997" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.2s"><ellipse cx="36" cy="48.1" rx="9.9" ry="9.9" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="34" cy="43.645" rx="4.455" ry="2.178" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.3s"><ellipse cx="47" cy="47.65" rx="10.35" ry="10.35" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="45" cy="42.9925" rx="4.6575" ry="2.277" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.4s"><ellipse cx="58" cy="47.2" rx="10.8" ry="10.8" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="56" cy="42.34" rx="4.86" ry="2.3760000000000003" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.5s"><ellipse cx="69" cy="46.75" rx="11.25" ry="11.25" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="67" cy="41.6875" rx="5.0625" ry="2.475" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.6s"><ellipse cx="80" cy="46.3" rx="11.7" ry="11.7" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="78" cy="41.035" rx="5.265" ry="2.574" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.7s"><ellipse cx="91" cy="45.85" rx="12.15" ry="12.15" fill="#8cc63f" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="89" cy="40.3825" rx="5.4675" ry="2.673" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-0.8s"><ellipse cx="102" cy="45.4" rx="12.6" ry="12.6" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><ellipse cx="100" cy="39.73" rx="5.67" ry="2.772" fill="#e3f4b8" opacity=".8"/></g><g class="seg" style="animation-delay:-.9s"><path d="M124 30 Q120 16 114 13 M138 30 Q142 16 149 14" fill="none" stroke="#4f8a2b" stroke-width="2.4" stroke-linecap="round"/><circle cx="114" cy="12" r="3.4" fill="#ba132f"/><circle cx="149" cy="13" r="3.4" fill="#ba132f"/><circle cx="131" cy="42" r="16" fill="#9fd352" stroke="#4f8a2b" stroke-width="2"/><circle cx="127" cy="39" r="2.4" fill="#14100f"/><circle cx="138" cy="39" r="2.4" fill="#14100f"/><circle cx="127.8" cy="38.2" r=".8" fill="#fff"/><circle cx="138.8" cy="38.2" r=".8" fill="#fff"/><ellipse cx="122" cy="46" rx="3.2" ry="2" fill="#f9c4d6"/><ellipse cx="143" cy="46" rx="3.2" ry="2" fill="#f9c4d6"/><path d="M128.5 46 q3 3 6 0" fill="none" stroke="#14100f" stroke-width="1.8" stroke-linecap="round"/></g></svg>`;

  const EMOTES = ["❤️", "✨", "☕", "💡", "🎨", "🦋", "🌸", "📅", "😊", "🍃"];
  let el, bub, raf = 0, run = false;
  let d = 0, last = 0, pauseUntil = 0, nextPause = 0, ei = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // The loop: bottom edge left→right, right edge up, top edge right→left, left edge down.
  // Inset so it skirts the sidebar (72px) on desktop and the tab bar on phones.
  function box() {
    const mobile = innerWidth < 900;
    const L = (mobile ? 0 : 72) + 4, R = innerWidth - 4;
    const T = 4, B = innerHeight - (mobile ? 74 : 4);
    return { L, R, T, B, w: R - L - W, h: B - T - W };
  }
  function place(t) {
    const b = box(), per = 2 * (b.w + b.h);
    let p = ((d % per) + per) % per, x, y, a, nx, ny;
    // (x,y) = foot-centre point on the edge; a = rotation; (nx,ny) = inward normal
    if (p < b.w) { x = b.L + W / 2 + p; y = b.B; a = 0; nx = 0; ny = -1; }
    else if ((p -= b.w) < b.h) { x = b.R; y = b.B - W / 2 - p; a = -90; nx = -1; ny = 0; }
    else if ((p -= b.h) < b.w) { x = b.R - W / 2 - p; y = b.T; a = -180; nx = 0; ny = 1; }
    else { p -= b.w; x = b.L; y = b.T + W / 2 + p; a = -270; nx = 1; ny = 0; }
    el.style.transform = `translate(${x - W / 2}px,${y - H}px) rotate(${a}deg)`;
    // bubble sits inward from the caterpillar, a little ahead of its head
    const hx = x + Math.cos((a * Math.PI) / 180) * W * 0.3, hy = y + Math.sin((a * Math.PI) / 180) * W * 0.3;
    const bx = hx + nx * 62 - 22, by = hy + ny * 62 - 22;
    bub.style.left = bx + "px"; bub.style.top = by + "px";
    const [i, s] = bub.children; // trailing dots toward the head
    i.style.left = 16 - nx * 26 + "px"; i.style.top = 16 - ny * 26 + "px";
    s.style.left = 19 - nx * 40 + "px"; s.style.top = 19 - ny * 40 + "px";
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(64, t - (last || t)); last = t;
    if (t < pauseUntil) return;
    if (bub.classList.contains("on")) { bub.classList.remove("on"); el.classList.remove("still"); }
    // inching: speed swells and dips with the hump cycle (0.9s)
    d += dt * 0.028 * (0.35 + 0.65 * Math.max(0, Math.sin((t / 900) * Math.PI * 2)));
    if (t > nextPause) {
      pauseUntil = t + 3200; nextPause = t + 3200 + 9000 + Math.random() * 12000;
      bub.firstChild.nodeValue = EMOTES[ei++ % EMOTES.length];
      bub.classList.add("on"); el.classList.add("still");
    }
    place(t);
  }
  function start() {
    if (run || reduce.matches || document.hidden) return;
    run = true; last = 0; nextPause = performance.now() + 6000;
    el.classList.remove("still"); raf = requestAnimationFrame(tick);
  }
  function stop() { run = false; cancelAnimationFrame(raf); el.classList.add("still"); }
  function mount() {
    el = document.createElement("div"); el.id = "cb-mascot"; el.innerHTML = svg;
    bub = document.createElement("div"); bub.id = "cb-mascot-bubble"; bub.setAttribute("aria-hidden", "true");
    bub.append(document.createTextNode(""), document.createElement("i"), document.createElement("b"));
    document.body.append(el, bub);
    d = 40; place(0);
    if (reduce.matches) { el.classList.add("still"); bub.firstChild.nodeValue = "🦋"; bub.classList.add("on"); }
    start();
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
  addEventListener("resize", () => el && place(performance.now()));
})();
