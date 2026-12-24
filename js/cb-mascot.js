/* Crescent Butterfly caterpillar mascot: walks on top of the dashboard cards,
   falls (with gravity) from card to card, and
   sometimes stops to think (an emote in a thought bubble). Dashboard only.
   Never takes clicks; hidden with the small "hide" link, remembered in
   localStorage ("cb-mascot-off"); sits still under prefers-reduced-motion;
   stops its loop while the tab is hidden. */
(() => {
  const KEY = "cb-mascot-off", PHONE = matchMedia("(max-width:899px)");
  if (window.__cbMascot) return;
  if (PHONE.matches && /^\/desk\/(builder|canvas)(\.html)?$/.test(location.pathname)) return; // full-screen tools on a phone: nothing walks over the work
  window.__cbMascot = 1;

  const W = 72, H = 22; // body size in px at rest (body art spans viewBox 0 0 208 64)
  // The drawing box is much bigger than the body, so the tall hump, rearing up and
  // the forward stretch never poke out of it (a browser may clip what does).
  const VB = [-20, -112, 310, 176], KS = W / 208, BW = VB[2] * KS, BH = VB[3] * KS;
  const OX = (104 - VB[0]) * KS, OY = (58 - VB[1]) * KS; // where his rest centre-foot sits in the box
  const css = `
#cb-mascot{position:absolute;left:0;top:0;width:${BW}px;height:${BH}px;z-index:2147482000;pointer-events:none;transform-origin:${OX}px ${OY}px;transition:none;will-change:transform}
#cb-mascot svg{width:100%;height:100%;overflow:visible;display:block}
#cb-mascot .seg{transition:none}
#cb-mascot-bubble{position:absolute;left:0;top:0;border:0;border-radius:0;background:none;display:block;font-size:0;z-index:2147482000;pointer-events:none;width:70px;height:68px;opacity:0;transform:scale(.4);transform-origin:8% 100%;transition:opacity .25s,transform .3s cubic-bezier(.3,1.6,.5,1)}
#cb-mascot-bubble.flip{transform-origin:92% 100%}
#cb-mascot-bubble.on{opacity:1;transform:scale(1)}
#cb-mascot-bubble>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#cb-mascot-bubble.flip>svg{transform:scaleX(-1)}
#cb-mascot-bubble span{position:absolute;left:10px;width:50px;top:7px;height:34px;display:grid;place-items:center}#cb-mascot-bubble span svg{position:static;width:24px;height:24px;transform:none}
#cb-mascot-toggle{position:fixed;right:10px;bottom:6px;z-index:2147482001;font:600 11px/1 system-ui,sans-serif;color:#14100f;opacity:.55;background:#f4ece2;border:1px solid #14100f;border-radius:99px;padding:4px 8px;cursor:pointer}
#cb-mascot-toggle:hover,#cb-mascot-toggle:focus-visible{opacity:1}
@media (max-width:899px){#cb-mascot-toggle{opacity:.92;right:auto;left:10px;bottom:calc(6px + env(safe-area-inset-bottom,0px))}html:has(#cb-tabs) #cb-mascot-toggle{bottom:calc(96px + env(safe-area-inset-bottom,0px))}} /* bottom left: the top corner is where pages keep their buttons */
#cb-mascot-z{position:absolute;left:0;top:0;z-index:2147482000;pointer-events:none;width:40px;height:40px;font:700 13px/1 "Archivo Black",system-ui,sans-serif;color:#4f7a22;opacity:0;transition:opacity .4s}
#cb-mascot-z.on{opacity:1}
#cb-mascot-z b{position:absolute;bottom:0;left:0;animation:cbm-z 2.4s linear infinite;opacity:0}
#cb-mascot-z b:nth-child(2){animation-delay:.8s;font-size:15px}#cb-mascot-z b:nth-child(3){animation-delay:1.6s;font-size:18px}
@keyframes cbm-z{0%{opacity:0;transform:translate(0,0)}20%{opacity:1}100%{opacity:0;transform:translate(18px,-34px)}}
#cb-sheet #cb-mascot-toggle.row{position:static;display:block;width:100%;text-align:left;opacity:1;background:none;border:0;border-radius:12px;padding:15px 16px 15px 58px;font:500 17px/1.2 Inter,system-ui,sans-serif;color:#14100f;box-shadow:none;text-transform:none;letter-spacing:0}
@media print{#cb-mascot-z,#cb-mascot,#cb-mascot-bubble,#cb-mascot-toggle{display:none!important}}`;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  const svg = `<svg viewBox="${VB.join(' ')}" aria-hidden="true"><g class="seg" style="animation-delay:0.00s"><rect x="6.5" y="38.0" width="15" height="20.0" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="6.5" y="49.0" width="15" height="9.0" rx="6" fill="#c8dc6a"/><rect x="9" y="40.5" width="9" height="6.0" rx="4" fill="#a9cd5c"/><path d="M11 43.0 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.07s"><rect x="18.5" y="36.3" width="15" height="21.7" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="18.5" y="48.2" width="15" height="9.8" rx="6" fill="#c8dc6a"/><rect x="21" y="38.8" width="9" height="6.5" rx="4" fill="#a9cd5c"/><path d="M23 41.3 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.14s"><rect x="30.5" y="34.6" width="15" height="23.4" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="30.5" y="47.5" width="15" height="10.5" rx="6" fill="#c8dc6a"/><rect x="33" y="37.1" width="9" height="7.0" rx="4" fill="#a9cd5c"/><path d="M35 39.6 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.21s"><rect x="42.5" y="32.9" width="15" height="25.1" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="42.5" y="46.7" width="15" height="11.3" rx="6" fill="#c8dc6a"/><rect x="45" y="35.4" width="9" height="7.5" rx="4" fill="#a9cd5c"/><path d="M47 37.9 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.28s"><rect x="54.5" y="31.2" width="15" height="26.8" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="54.5" y="45.9" width="15" height="12.1" rx="6" fill="#c8dc6a"/><rect x="57" y="33.7" width="9" height="8.0" rx="4" fill="#a9cd5c"/><path d="M59 36.2 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.35s"><rect x="66.5" y="29.5" width="15" height="28.5" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="66.5" y="45.2" width="15" height="12.8" rx="6" fill="#c8dc6a"/><rect x="69" y="32.0" width="9" height="8.5" rx="4" fill="#a9cd5c"/><path d="M71 34.5 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.42s"><rect x="78.5" y="27.8" width="15" height="30.2" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="78.5" y="44.4" width="15" height="13.6" rx="6" fill="#c8dc6a"/><rect x="81" y="30.3" width="9" height="9.1" rx="4" fill="#a9cd5c"/><path d="M83 32.8 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.49s"><rect x="90.5" y="26.1" width="15" height="31.9" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="90.5" y="43.6" width="15" height="14.4" rx="6" fill="#c8dc6a"/><rect x="93" y="28.6" width="9" height="9.6" rx="4" fill="#a9cd5c"/><path d="M95 31.1 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.56s"><rect x="102.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="102.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="105" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M107 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.63s"><rect x="114.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="114.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="117" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M119 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.70s"><rect x="126.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="126.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="129" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M131 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.77s"><rect x="138.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="138.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="141" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M143 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.84s"><rect x="150.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="150.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="153" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M155 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.91s"><rect x="162.5" y="24.4" width="15" height="33.6" rx="7.5" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><rect x="162.5" y="42.9" width="15" height="15.1" rx="6" fill="#c8dc6a"/><rect x="165" y="26.9" width="9" height="10.1" rx="4" fill="#a9cd5c"/><path d="M167 29.4 q3 -2.5 6 0" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/></g><g class="seg" style="animation-delay:-0.98s"><path d="M182 24 q-3 -12 0 -16 q2 -3 4 -1 q1 2 -1.5 2.5 M188 25 q2 -10 6 -12 q3 -1 3.5 1.5 q0 2 -2.5 1.5" fill="none" stroke="#d6e85c" stroke-width="1.6" stroke-linecap="round"/><path d="M174 52 Q172 26 188 24 Q204 24 204 40 Q204 54 188 56 Q176 57 174 52z" fill="#8fb94b" stroke="#d6e85c" stroke-width="1.4"/><path d="M176 44 Q190 50 203 42 Q202 54 188 56 Q176 57 176 44z" fill="#c8dc6a"/><path d="M180 30 q5 -4 10 -2" fill="none" stroke="#f3f9e4" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="193" cy="37" rx="3.6" ry="4.2" fill="#fff" stroke="#3f5f1f" stroke-width=".8"/><circle cx="194.2" cy="37.6" r="2.1" fill="#14100f"/><circle cx="194.8" cy="36.7" r=".6" fill="#fff"/><path d="M201 45 q1.8 .6 1.6 2" fill="none" stroke="#3f5f1f" stroke-width="1" stroke-linecap="round"/></g></svg>`;

  const CLOUD = `<svg viewBox="0 0 70 68" aria-hidden="true"><path d="M10.0 24.0 A10.0 10.0 0 0 1 19.6 11.0 A9.8 9.8 0 0 1 35.0 7.5 A12.8 12.8 0 0 1 54.7 13.8 A7.1 7.1 0 0 1 60.0 24.0 A10.0 10.0 0 0 1 50.4 37.0 A9.8 9.8 0 0 1 35.0 40.5 A12.8 12.8 0 0 1 15.3 34.2 A7.1 7.1 0 0 1 10.0 24.0z" fill="#fff"/><g fill="none" stroke="#14100f" stroke-width="2.4" stroke-linecap="round"><path d="M10.0 24.0 A10.0 10.0 0 0 1 19.6 11.0"/><path d="M19.6 11.0 A9.8 9.8 0 0 1 35.0 7.5"/><path d="M35.0 7.5 A12.8 12.8 0 0 1 54.7 13.8"/><path d="M54.7 13.8 A7.1 7.1 0 0 1 60.0 24.0"/><path d="M60.0 24.0 A10.0 10.0 0 0 1 50.4 37.0"/><path d="M50.4 37.0 A9.8 9.8 0 0 1 35.0 40.5"/><path d="M35.0 40.5 A12.8 12.8 0 0 1 15.3 34.2"/><path d="M15.3 34.2 A7.1 7.1 0 0 1 10.0 24.0"/><path d="M10.0 24.0 l3.2 -0.0"/><path d="M19.6 11.0 l2.4 2.1"/><path d="M35.0 7.5 l0.0 3.2"/><path d="M54.7 13.8 l-2.8 1.5"/><path d="M60.0 24.0 l-3.2 0.0"/><path d="M50.4 37.0 l-2.4 -2.1"/><path d="M35.0 40.5 l-0.0 -3.2"/><path d="M15.3 34.2 l2.8 -1.5"/></g><circle cx="15" cy="53" r="4.6" fill="#fff" stroke="#14100f" stroke-width="2.2"/><circle cx="7" cy="62" r="2.8" fill="#fff" stroke="#14100f" stroke-width="2"/></svg>`;
  // what he thinks about: small drawn icons in brand colours (no emoji)
  const ICONS = {
    "heart": "<path d=\"M12 20.5s-7.5-4.6-7.5-10.4A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.5c0 5.8-7.5 10.4-7.5 10.4z\" fill=\"#ba132f\" stroke=\"#14100f\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>",
    "sparkle": "<path d=\"M10 3c.8 5 2.4 6.6 7.4 7.4-5 .8-6.6 2.4-7.4 7.4-.8-5-2.4-6.6-7.4-7.4 5-.8 6.6-2.4 7.4-7.4z\" fill=\"#f9c4d6\" stroke=\"#14100f\" stroke-width=\"1.3\" stroke-linejoin=\"round\"/><path d=\"M18 14c.4 2.4 1.1 3.1 3.5 3.5-2.4.4-3.1 1.1-3.5 3.5-.4-2.4-1.1-3.1-3.5-3.5 2.4-.4 3.1-1.1 3.5-3.5z\" fill=\"#d0485f\" stroke=\"#14100f\" stroke-width=\"1.1\" stroke-linejoin=\"round\"/>",
    "coffee": "<path d=\"M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z\" fill=\"#f4ece2\" stroke=\"#14100f\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/><path d=\"M16 11.5h1.5a2.5 2.5 0 0 1 0 5H15.6\" fill=\"none\" stroke=\"#14100f\" stroke-width=\"1.5\"/><path d=\"M8.5 7.5c-1-1.2 1-2 0-3.5M12.5 7.5c-1-1.2 1-2 0-3.5\" fill=\"none\" stroke=\"#d0485f\" stroke-width=\"1.4\" stroke-linecap=\"round\"/>",
    "idea": "<path d=\"M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-.7c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z\" fill=\"#d6e85c\" stroke=\"#14100f\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/><path d=\"M9.6 19.2h4.8M10.4 21.3h3.2\" stroke=\"#14100f\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>",
    "palette": "<path d=\"M12 3.5c-5 0-8.5 3.6-8.5 8 0 4.6 3.6 8.5 8 8.5 1.6 0 2-1.1 1.4-2.2-.6-1.2.1-2.6 1.6-2.6h2.2c2.2 0 3.8-1.6 3.8-3.8C20.5 7 16.8 3.5 12 3.5z\" fill=\"#f4ece2\" stroke=\"#14100f\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/><circle cx=\"8\" cy=\"11\" r=\"1.5\" fill=\"#ba132f\"/><circle cx=\"11\" cy=\"7.4\" r=\"1.5\" fill=\"#f9c4d6\" stroke=\"#14100f\" stroke-width=\".6\"/><circle cx=\"15.4\" cy=\"8.2\" r=\"1.5\" fill=\"#8fb94b\"/>",
    "butterfly": "<path d=\"M12 8.5C10 4 4.5 3 4 6.5c-.4 3 2.6 5 6 5.2-3.4.6-5.4 3.4-4 5.6 1.6 2.4 5 .3 6-3.3 1 3.6 4.4 5.7 6 3.3 1.4-2.2-.6-5-4-5.6 3.4-.2 6.4-2.2 6-5.2C19.5 3 14 4 12 8.5z\" fill=\"#ba132f\" stroke=\"#14100f\" stroke-width=\"1.3\" stroke-linejoin=\"round\"/><path d=\"M12 8v10\" stroke=\"#14100f\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>",
    "flower": "<g fill=\"#f9c4d6\" stroke=\"#14100f\" stroke-width=\"1.2\"><circle cx=\"12\" cy=\"6.6\" r=\"3.2\"/><circle cx=\"17.1\" cy=\"10.3\" r=\"3.2\"/><circle cx=\"15.2\" cy=\"16.3\" r=\"3.2\"/><circle cx=\"8.8\" cy=\"16.3\" r=\"3.2\"/><circle cx=\"6.9\" cy=\"10.3\" r=\"3.2\"/></g><circle cx=\"12\" cy=\"12\" r=\"2.6\" fill=\"#ba132f\" stroke=\"#14100f\" stroke-width=\"1.2\"/>",
    "calendar": "<rect x=\"4\" y=\"5.5\" width=\"16\" height=\"14.5\" rx=\"2\" fill=\"#f4ece2\" stroke=\"#14100f\" stroke-width=\"1.5\"/><path d=\"M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V10H4z\" fill=\"#ba132f\" stroke=\"#14100f\" stroke-width=\"1.5\" stroke-linejoin=\"round\"/><path d=\"M8.5 3.5v4M15.5 3.5v4\" stroke=\"#14100f\" stroke-width=\"1.5\" stroke-linecap=\"round\"/><circle cx=\"9\" cy=\"14.5\" r=\"1\" fill=\"#14100f\"/><circle cx=\"12.5\" cy=\"14.5\" r=\"1\" fill=\"#d0485f\"/>",
    "leaf": "<path d=\"M5 19C4 11 9 5 19.5 4.5 20 14 14 19.5 5 19z\" fill=\"#8fb94b\" stroke=\"#14100f\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/><path d=\"M5 19c4-4.5 7.5-8 11.5-11\" fill=\"none\" stroke=\"#d6e85c\" stroke-width=\"1.3\" stroke-linecap=\"round\"/>"
    };
  const EMOTES = Object.keys(ICONS);
  const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
  let el, bub, emo, zz, spine, eyes, lid, munchLeaf, curlLeaf, raf = 0, run = false;
  let last = 0, pauseUntil = 0, nextPause = 0, ei = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // It lives on the page: stands on the top edge of a tile or panel, inches
  // along it, and at an edge either turns back or steps off and falls (with
  // gravity) onto whatever card is below. Positioned in page coordinates, so it
  // scrolls with the content.
  const SEL = "main .tile, main .panel, .wrap .box, .wrap .card, .wrap section.panel, #detail .cgrp"; // Studio home cards, and the boxes on the other Studio pages
  let plats = [], platsAt = 0, x = 0, y = 0, vy = 0, dir = 1, on = null;
  // Inchworm gait: the tail hauls up to the head (body arches high), then the
  // head stretches forward (arch flattens). One stride = S viewBox units.
  const K = W / 208, S = 50, L0 = 170, STRIDE_MS = 1250; // a lower, rounder hump: the sections stay touching at the top
  let g = 0, segs = [], rest = [];
  // Resting poses (from Natalie's sheet): think (head tilts up, cloud), rear
  // (front half stands up and sways), munch (leaf, chewing), sleep (eyes shut,
  // Zzz, breathing) and curl (cradled on a leaf, both ends up).
  const POSES = [["think", 3400], ["think", 3400], ["rear", 3000], ["munch", 3800], ["sleep", 6500], ["curl", 4500]];
  let mode = "walk", modeFrom = 0, modeTo = 0, pi = Math.floor(Math.random() * POSES.length);
  const RAD = Math.PI / 180;
  // Walking body = a smooth bell curve from tail to head: ends flat, hump up. Height is solved so the curve keeps
  // the body's length; segments sit at equal arc length along it.
  let bezKey = "", bezTab = null;
  function bezPts(x0, L, f, hgt) {
    // bell-shaped hump: head and tail lie flat on the card, the middle rises
    const pts = [], FL = 0.05;
    for (let j = 0; j <= 60; j++) {
      const t = j / 60, v = (t - FL) / (1 - 2 * FL);
      const bell = v <= 0 || v >= 1 ? 0 : Math.sin(Math.PI * v) ** 2;
      pts.push([x0 + t * L, -hgt * bell]);
    }
    return pts;
  }
  const lenOf = (pts) => pts.reduce((s, q, j) => (j ? s + Math.hypot(q[0] - pts[j - 1][0], q[1] - pts[j - 1][1]) : 0), 0);
  function bez(x0, L, f, u) {
    const key = x0.toFixed(2) + "," + L.toFixed(2);
    if (key !== bezKey) {
      let lo = 0, hi = L0;
      for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; lenOf(bezPts(x0, L, f, m)) < L0 ? (lo = m) : (hi = m); }
      const pts = bezPts(x0, L, f, lo), cum = [0];
      for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
      bezTab = { pts, cum }; bezKey = key;
    }
    const { pts, cum } = bezTab, want = u * cum[cum.length - 1];
    let j = 1; while (j < cum.length - 1 && cum[j] < want) j++;
    const q0 = pts[j - 1], q1 = pts[j], r = (want - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    return { px: q0[0] + (q1[0] - q0[0]) * r, py: q0[1] + (q1[1] - q0[1]) * r, a: Math.atan2(q1[1] - q0[1], q1[0] - q0[0]) / RAD };
  }
  function pose(t) {
    const e = (v) => v * v * (3 - 2 * v); // smoothstep
    const n = segs.length - 1;
    // k: how far into the pose (eases in over 450ms, out over the last 450ms)
    const k = mode === "walk" ? 0 : e(Math.max(0, Math.min(1, (t - modeFrom) / 450, (modeTo - t) / 450)));
    const spinePts = [];
    segs.forEach((sg, i) => {
      const u = (rest[i] - 14) / L0;
      let px, py, a;
      if (mode === "walk") {
        const c = S * (g < 0.5 ? e(g * 2) : e(2 - 2 * g)), L = L0 - c;
        const tail = 14 + (g < 0.5 ? c : S);
        ({ px, py, a } = bez(tail, L, c / S, u));
        if (i === n || i === 0) a = 0; // head and tail stay flat
      } else if (mode === "rear") {
        // back half flat; front half bends up to standing, with a little sway
        const u0 = 0.5, th = k * 88 * RAD * (1 + 0.07 * Math.sin(t / 260)), kap = th / ((1 - u0) * L0);
        if (u <= u0) { px = 14 + u * L0; py = 0; a = 0; }
        else { const sl = (u - u0) * L0; px = 14 + u0 * L0 + Math.sin(kap * sl) / kap; py = -(1 - Math.cos(kap * sl)) / kap; a = -kap * sl / RAD; }
        if (i === n) a = 6 * Math.sin(t / 260); // head upright, bobbing
      } else if (mode === "curl") {
        // cradled: both ends lift, middle rests on the leaf
        const A = k * 30, v = 2 * u - 1;
        px = 14 + u * L0 - k * 14 * v; py = -A * v * v;
        a = Math.atan2(-A * 4 * v, L0) / RAD;
        if (i === n) a *= 0.4;
      } else {
        px = 14 + u * L0; py = 0; a = 0;
        if (mode === "sleep") py = -k * 3 * (0.5 + 0.5 * Math.sin(t / 650)) * Math.sin(Math.PI * u);
        if (i === n && mode === "think") a = -14 * k;
        if (i === n && mode === "munch") { a = k * 7 * Math.sin(t / 110); py = -k * 2; }
      }
      sg.setAttribute("transform", `translate(${(px - rest[i]).toFixed(2)} ${py.toFixed(2)}) rotate(${a.toFixed(1)} ${rest[i]} 48)`);
      if (i < n) spinePts.push(`${px.toFixed(1)} ${(py + 47).toFixed(1)}`);
    });
    // a body core behind the segments fills any gaps where the body bends
    spine.setAttribute("d", "M" + spinePts.join(" L"));
    // props: closed eyes, munch leaf (gets bitten smaller), curl leaf
    const sleeping = mode === "sleep" && k > 0.3;
    eyes.forEach((q) => (q.style.display = sleeping ? "none" : ""));
    lid.style.display = sleeping ? "" : "none";
    const left = mode === "munch" ? 1 - Math.min(0.6, Math.floor(((t - modeFrom) / (modeTo - modeFrom)) * 4) * 0.2) : 0;
    munchLeaf.style.display = mode === "munch" ? "" : "none";
    munchLeaf.setAttribute("transform", `translate(${rest[n] + 20} 52) scale(${(1.7 * k * left).toFixed(2)}) rotate(-25)`);
    curlLeaf.style.display = mode === "curl" ? "" : "none";
    curlLeaf.style.opacity = k;
  }
  function measure(t) {
    if (t - platsAt < 1000 && plats.length) return;
    platsAt = t;
    const sx = scrollX, sy = scrollY;
    plats = [...document.querySelectorAll(SEL)].map((e) => e.getBoundingClientRect())
      .filter((r) => r.width >= W * 1.6 && r.height > 20)
      .map((r) => ({ l: r.left + sx, r: r.right + sx, t: r.top + sy }));
    if (on && !on.floor) on = plats.find((p) => Math.abs(p.t - on.t) < 2 && p.l <= x && x <= p.r) || null;
  }
  function spawn() {
    // drop in above a card that's on screen
    const vis = plats.filter((p) => p.t > scrollY + 40 && p.t < scrollY + innerHeight - 20);
    const p = (vis.length ? vis : plats)[Math.floor(Math.random() * (vis.length || plats.length))];
    if (!p) return false;
    x = p.l + W / 2 + Math.random() * (p.r - p.l - W); y = scrollY - 30; vy = 0; on = null; // from the top of the screen
    dir = Math.random() < 0.5 ? 1 : -1;
    return true;
  }
  // The floor: the bottom of the screen (above the phone tab bar). If he
  // falls past every card he lands here and keeps walking; it moves with scroll.
  // Scroll mode (the public website): see scrollTick.
  const SCROLL = !!(document.currentScript && document.currentScript.dataset.mode === "scroll") || window.CB_MASCOT_SCROLL === true;
  let lastSY = scrollY, idleFrom = 0, idlePose = 0;
  function floor() {
    const mobile = innerWidth < 900;
    return { l: scrollX + (mobile ? 0 : 72), r: scrollX + document.documentElement.clientWidth, t: scrollY + innerHeight - (mobile ? 78 : 6), floor: true };
  }
  function reenter() {
    g = 0;
    if (Math.random() < 0.5 && spawn()) return; // drop in from above a card on screen
    const f = floor(); dir = Math.random() < 0.5 ? 1 : -1;
    on = f; y = f.t; x = dir > 0 ? f.l - W * 0.6 : f.r + W * 0.6; // walk in from a side
  }
  function land(prevY) {
    // highest card top crossed this frame, under the caterpillar's middle
    let best = null;
    for (const p of plats) if (p.l + 6 <= x && x <= p.r - 6 && p.t >= prevY - 0.5 && p.t <= y && (!best || p.t < best.t)) best = p;
    if (best) return best;
    const f = floor();
    if (y >= f.t) { x = Math.min(Math.max(x, f.l + W), f.r - W); y = f.t; return f; }
    return null;
  }
  function place() {
    // on the bottom of the screen he's pinned to the window, so scrolling (even mid-pause) never carries him away;
    // on a card he's placed in the page and rides along with it
    const pin = !!(on && on.floor && !SCROLL);
    if (pin) { on = floor(); y = on.t; }
    const ox = pin ? scrollX : 0, oy = pin ? scrollY : 0, pos = pin ? "fixed" : "absolute";
    if (el.style.position !== pos) { el.style.position = bub.style.position = zz.style.position = pos; }
    el.style.transform = `translate(${Math.round(x - ox - OX)}px,${Math.round(y - oy - OY + 1)}px) scaleX(${dir})`;
    const b = bubbleBox();
    bub.style.left = b.l - ox + "px"; bub.style.top = b.t - oy + "px"; bub.classList.toggle("flip", dir < 0);
    zz.style.left = x - ox + dir * W * 0.42 - 10 + "px"; zz.style.top = y - oy - H - 40 + "px";
    pose(performance.now());
  }
  // cloud sits above and beside the head; its little circles trail down to it
  function bubbleBox() {
    const hx = x + dir * W * 0.42;
    return { l: dir > 0 ? hx - 4 : hx - 66, t: y - H - 70 };
  }
  // Would the thought bubble (and its trailing dots) sit over a button, link or
  // field? Then keep walking and try again a little further on.
  const HIT = "a,button,input,select,textarea,summary,label,[role=button],[tabindex]:not([tabindex='-1'])";
  function bubbleBlocks() {
    const bb = bubbleBox(), l = bb.l - scrollX - 6, tp = bb.t - scrollY - 6;
    const r = l + 70 + 12, b = tp + 6 + 68; // cloud + circles end above the caterpillar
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
    if (SCROLL) { scrollTick(t, dt); place(); return; }
    measure(t);
    if (t < pauseUntil) { place(); return; }
    if (mode !== "walk") { mode = "walk"; bub.classList.remove("on"); zz.classList.remove("on"); el.classList.remove("still"); }
    if (!on) {
      // falling
      const py = y; vy = Math.min(vy + dt * 0.0022, 1.4); y += vy * dt;
      const p = land(py);
      if (p) { on = p; y = p.t; vy = 0; g = 0; }
      else if (y > document.documentElement.scrollHeight + 50) reenter();
    } else {
      if (on.floor) on = floor();
      y = on.t;
      g += dt / STRIDE_MS;
      if (g >= 1) {
        // stride done: the body is straight again, so move the anchor and decide
        g -= 1; x += dir * S * K;
        if (on.floor) {
          // on the bottom of the screen he walks right off the side, then comes
          // back somewhere else: dropping onto a card, or walking in from an edge
          if (dir > 0 ? x > on.r + W : x < on.l - W) reenter();
        } else if (dir > 0 ? x > on.r - W * 0.35 : x < on.l + W * 0.35) {
          if (Math.random() < 0.45) dir = -dir;          // look over the edge, turn back
          else { on = null; vy = 0; g = 0; x += dir * W * 0.5; } // step off and fall
        }
        let [m, ms] = POSES[pi % POSES.length];
        // the cloud and the Zzz float above: near buttons/links, do a ground pose instead
        if ((m === "think" || m === "sleep") && bubbleBlocks()) [m, ms] = POSES[2 + Math.floor(Math.random() * 2) * 3]; // rear or curl
        if (on && t > nextPause) {
          pi++;
          mode = m; modeFrom = t; modeTo = pauseUntil = t + ms; nextPause = t + ms + 8000 + Math.random() * 10000;
          g = 0; el.classList.add("still");
          if (m === "think") { emo.innerHTML = icon(EMOTES[ei++ % EMOTES.length]); bub.classList.add("on"); }
          if (m === "sleep") zz.classList.add("on");
        }
      }
    }
    place();
  }
  // Public site: an easter egg. He sits on top of a card or section that's on screen and inches along its top edge as
  // you scroll; when that card leaves the screen he slips away and turns up on the next one. He never falls.
  const PUB_SEL = "section, article, figure, .card, .tile, .panel, main img, footer";
  let spot = null, shown = false, visits = 0, waitUntil = innerHeight * 0.8; // rare: first after some scrolling, then a screen and a half apart, 3 per page
  // Only things that sit still in the page: on anything pinned, sliding, tilted or still fading in, he'd trail behind it by a frame.
  function still(e) {
    for (let q = e; q && q !== document.body; q = q.parentElement) {
      const c = getComputedStyle(q);
      if (c.position === "sticky" || c.position === "fixed" || c.transform !== "none" || (c.translate && c.translate !== "none") || (c.rotate && c.rotate !== "none") || +c.opacity < 0.99 || (q !== e && /auto|scroll/.test(c.overflowX))) return false;
    }
    return true;
  }
  function pickSpot() {
    const vh = innerHeight, best = { d: 1e9, p: null };
    for (const e of document.querySelectorAll(PUB_SEL)) {
      if (e.closest("#cb-mascot,#cb-mascot-bubble,#cres,header,nav")) continue;
      const r = e.getBoundingClientRect(); if (r.width < W * 2.2 || r.height < 60) continue;
      if (r.top < vh * 0.18 || r.top > vh * 0.88) continue;           // its top edge must be well inside the screen
      const d = Math.abs(r.top - vh * 0.55); if (d < best.d && still(e)) { best.d = d; best.p = { e, l: r.left + scrollX, r: r.right + scrollX, t: r.top + scrollY }; }
    }
    return best.p;
  }
  function scrollTick(t, dt) {
    const dy = scrollY - lastSY; lastSY = scrollY;
    // keep the card he's on while its top edge stays on screen; otherwise find another
    if (spot) { const r = spot.e.getBoundingClientRect(); if (!spot.e.isConnected || r.top < innerHeight * 0.1 || r.top > innerHeight * 0.95) spot = null; else if (Math.abs(r.top + scrollY - spot.t) > 1.5) spot = null; } // it moved: slip away instead of chasing it
    if (!spot && shown) { waitUntil = scrollY + innerHeight * (1.5 + Math.random()); }
    if (!spot && Math.abs(dy) < 40 && visits < 3 && scrollY >= waitUntil) { const p = pickSpot(); if (p && Math.random() < 0.6) visits++; else { if (p) waitUntil = scrollY + innerHeight * 0.6; } if (p && scrollY >= waitUntil) { spot = p; x = p.l + W * 0.8 + Math.random() * Math.max(0, (p.r - p.l) * 0.3); dir = Math.random() < 0.5 ? 1 : -1; g = 0; } }
    if (!!spot !== shown) { shown = !!spot; el.style.transition = "opacity .35s"; el.style.opacity = shown ? "1" : "0"; if (!shown) { bub.classList.remove("on"); zz.classList.remove("on"); } }
    if (!spot) return;
    on = spot; y = spot.t;
    if (Math.abs(dy) > 0.5) {
      // scrolling: inch along the edge (one step per ~240px of scroll), turning at the ends
      if (mode !== "walk") { mode = "walk"; bub.classList.remove("on"); zz.classList.remove("on"); el.classList.remove("still"); }
      g += Math.abs(dy) / 240; idleFrom = t;
      while (g >= 1) { g -= 1; x += dir * S * K; if (x > spot.r - W * 0.6) dir = -1; else if (x < spot.l + W * 0.6) dir = 1; }
    } else if (mode === "walk" && t - idleFrom > 280) {
      // stopped: finish the step, then pose (a different one each stop; naps if left alone)
      if (g > 0.02) { g += dt / 500; if (g >= 1) { g = 0; x += dir * S * K; } }
      else { g = 0; const m = ["think", "rear", "munch", "curl"][idlePose++ % 4];
        mode = m; modeFrom = t; modeTo = t + 1e9; el.classList.add("still");
        if (m === "think") { emo.innerHTML = icon(EMOTES[ei++ % EMOTES.length]); bub.classList.add("on"); } }
    } else if (mode !== "walk" && mode !== "sleep" && t - idleFrom > 12000) {
      bub.classList.remove("on"); mode = "sleep"; modeFrom = t; modeTo = t + 1e9; zz.classList.add("on");
    }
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
    bub.innerHTML = CLOUD + "<span></span>"; emo = bub.lastChild;
    zz = document.createElement("div"); zz.id = "cb-mascot-z"; zz.setAttribute("aria-hidden", "true"); zz.innerHTML = "<b>z</b><b>z</b><b>Z</b>";
    segs = [...el.querySelectorAll(".seg")];
    const sv = el.firstChild, NS = "http://www.w3.org/2000/svg", head = segs[segs.length - 1];
    const mk = (tag, attrs) => { const q = document.createElementNS(NS, tag); for (const k in attrs) q.setAttribute(k, attrs[k]); return q; };
    eyes = [...head.querySelectorAll("ellipse[fill='#fff'], circle")];
    const ex = +head.querySelector("ellipse[fill='#fff']").getAttribute("cx");
    lid = mk("path", { d: `M${ex - 3.5} 37.5 q3.5 2.6 7 0`, fill: "none", stroke: "#3f5f1f", "stroke-width": 1.4, "stroke-linecap": "round" });
    head.append(lid);
    const leafD = "M0 0 C6 -10 22 -12 30 0 C22 12 6 10 0 0z";
    munchLeaf = mk("g", {}); munchLeaf.append(mk("path", { d: leafD, fill: "#5f9a35", stroke: "#d6e85c", "stroke-width": 1.4 }), mk("path", { d: "M2 0 H26", stroke: "#d6e85c", "stroke-width": 1.2 }));
    sv.append(munchLeaf);
    curlLeaf = mk("g", { transform: "translate(0 52) scale(7.2 1.5)" });
    curlLeaf.append(mk("path", { d: leafD, fill: "#5f9a35" }), mk("path", { d: "M2 0 H27", stroke: "#d6e85c", "stroke-width": 0.6 }));
    sv.insertBefore(curlLeaf, sv.firstChild);
    spine = mk("path", { fill: "none", stroke: "#8fb94b", "stroke-width": 24, "stroke-linecap": "round", "stroke-linejoin": "round" });
    sv.insertBefore(spine, segs[0]);
    rest = segs.map((_, i) => (i < segs.length - 1 ? 14 + i * 12 : 14 + (segs.length - 1) * 12 + 2));
    document.body.append(el, bub, zz);
    measure(-1e9);
    if (SCROLL) { el.style.transition = "opacity .35s"; el.style.opacity = "0"; idleFrom = -1e9; }
    else if (!spawn()) { x = 140; y = 120; }
    if (reduce.matches) {
      // sit still on a card with a butterfly thought
      const p = plats[0]; if (p) { on = p; x = p.l + W; y = p.t; }
      el.classList.add("still"); emo.innerHTML = icon("butterfly"); bub.classList.add("on");
    }
    place(); start();
  }
  function unmount() { stop(); el && el.remove(); bub && bub.remove(); zz && zz.remove(); el = bub = emo = zz = null; }

  const tog = document.createElement("button");
  tog.id = "cb-mascot-toggle"; tog.type = "button";
  const label = () => { const off = localStorage.getItem(KEY) === "1"; tog.textContent = off ? "Show caterpillar" : "Hide caterpillar"; };
  tog.onclick = () => {
    const off = localStorage.getItem(KEY) !== "1";
    off ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY);
    off ? unmount() : mount(); label();
  };
  // phones: the button lives in the More menu, so it never covers the page
  const seat = () => { const hr = PHONE.matches && document.querySelector("#cb-sheet > hr"); tog.classList.toggle("row", !!hr); hr ? hr.before(tog) : document.body.appendChild(tog); };
  seat(); PHONE.addEventListener?.("change", seat); addEventListener("cb-bar", seat); label();
  if (localStorage.getItem(KEY) !== "1") mount();

  document.addEventListener("visibilitychange", () => el && (document.hidden ? stop() : start()));
  reduce.addEventListener?.("change", () => { if (!el) return; reduce.matches ? stop() : start(); });
  addEventListener("resize", () => { platsAt = -1e9; if (el && !reduce.matches) { on = null; } });
})();
