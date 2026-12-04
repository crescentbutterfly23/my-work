/* Crescent Butterfly smart blocks: one small script on published pages that makes builder blocks work with no code.
   Everything is driven by data-cb attributes the web builder writes. Blocks still show their content if this script never loads. */
(function () {
  if (window.cbSite) return; window.cbSite = true;
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let n = 0; const id = (el, p) => el.id || (el.id = (p || "cb") + "-" + (++n));
  document.documentElement.classList.add("cb-js");
  const css = document.createElement("style");
  css.textContent = `.cb-js [data-cb=tabs] [data-cb-pane][hidden]{display:none}
.cb-lb{position:fixed;inset:0;z-index:9999;background:rgba(10,8,8,.92);display:grid;place-items:center;border:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;color:#fff}
.cb-lb img{max-width:92vw;max-height:86vh;object-fit:contain}.cb-lb button{position:absolute;background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:999px;width:48px;height:48px;font:24px/1 system-ui;cursor:pointer}
.cb-lb button:focus-visible{outline:2px solid #fff;outline-offset:2px}.cb-lb .x{top:16px;right:16px}.cb-lb .p{left:16px;top:50%}.cb-lb .n{right:16px;top:50%}.cb-lb p{position:absolute;bottom:14px;margin:0;font:14px system-ui;opacity:.8}
.cb-sl-nav{display:flex;gap:8px;justify-content:center;align-items:center;margin-top:14px}.cb-sl-nav button{border:0;background:color-mix(in srgb,currentColor 18%,transparent);color:inherit;border-radius:999px;cursor:pointer}
.cb-sl-nav .ar{width:40px;height:40px;font-size:18px}.cb-sl-nav .dot{width:9px;height:9px;padding:0}.cb-sl-nav .dot[aria-current=true]{background:currentColor}`;
  document.head.append(css);

  /* Menu: a hamburger that opens the nav on small screens */
  function menu(root) { const b = root.querySelector("[data-cb-toggle]"), p = root.querySelector("[data-cb-panel]"); if (!b || !p) return;
    b.setAttribute("aria-controls", id(p, "menu")); b.setAttribute("aria-expanded", "false");
    const set = (on) => { root.toggleAttribute("data-open", on); b.setAttribute("aria-expanded", String(on)); b.setAttribute("aria-label", on ? "Close menu" : "Open menu"); };
    b.addEventListener("click", () => set(!root.hasAttribute("data-open")));
    p.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.hasAttribute("data-open")) { set(false); b.focus(); } });
    document.addEventListener("click", (e) => { if (root.hasAttribute("data-open") && !root.contains(e.target)) set(false); }); }

  /* FAQ: native <details>; optionally only one open at a time */
  function accordion(root) { if (!root.hasAttribute("data-single")) return; const all = $$("details", root);
    all.forEach((d) => d.addEventListener("toggle", () => { if (d.open) all.forEach((o) => { if (o !== d) o.open = false; }); })); }

  /* Tabs: buttons [data-cb-tab] and panels [data-cb-pane], arrow keys like a real tablist */
  function tabs(root) { const T = $$("[data-cb-tab]", root), P = $$("[data-cb-pane]", root); if (!T.length) return;
    const list = T[0].parentElement; list.setAttribute("role", "tablist");
    const go = (i, focus) => { T.forEach((t, j) => { const on = i === j; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; if (P[j]) P[j].hidden = !on; }); if (focus) T[i].focus(); };
    T.forEach((t, i) => { t.setAttribute("role", "tab"); t.type = "button"; if (P[i]) { P[i].setAttribute("role", "tabpanel"); t.setAttribute("aria-controls", id(P[i], "pane")); P[i].setAttribute("aria-labelledby", id(t, "tab")); }
      t.addEventListener("click", () => go(i));
      t.addEventListener("keydown", (e) => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (k) { e.preventDefault(); go((i + k + T.length) % T.length, true); } else if (e.key === "Home") { e.preventDefault(); go(0, true); } else if (e.key === "End") { e.preventDefault(); go(T.length - 1, true); } }); });
    go(0); }

  /* Slider: a scroll-snap track; adds arrows, dots, swipe (native) and optional autoplay that pauses on hover/focus */
  function slider(root) { const tr = root.querySelector("[data-cb-track]"); if (!tr) return; const S = [...tr.children]; if (S.length < 2) return;
    root.setAttribute("role", "region"); root.setAttribute("aria-roledescription", "carousel"); if (!root.getAttribute("aria-label")) root.setAttribute("aria-label", "Slides");
    S.forEach((s, i) => { s.setAttribute("role", "group"); s.setAttribute("aria-roledescription", "slide"); s.setAttribute("aria-label", (i + 1) + " of " + S.length); });
    const nav = document.createElement("div"); nav.className = "cb-sl-nav";
    nav.innerHTML = `<button type="button" class="ar" aria-label="Previous slide">‹</button>${S.map((_, i) => `<button type="button" class="dot" aria-label="Go to slide ${i + 1}"></button>`).join("")}<button type="button" class="ar" aria-label="Next slide">›</button>`;
    root.append(nav); const dots = $$(".dot", nav);
    const cur = () => { let b = 0, bd = 1e9; S.forEach((s, i) => { const d = Math.abs(s.offsetLeft - tr.offsetLeft - tr.scrollLeft); if (d < bd) { bd = d; b = i; } }); return b; };
    const to = (i) => { i = (i + S.length) % S.length; tr.scrollTo({ left: S[i].offsetLeft - tr.offsetLeft, behavior: reduce ? "auto" : "smooth" }); };
    const mark = () => { const c = cur(); dots.forEach((d, i) => d.setAttribute("aria-current", String(i === c))); };
    nav.firstElementChild.onclick = () => to(cur() - 1); nav.lastElementChild.onclick = () => to(cur() + 1); dots.forEach((d, i) => d.onclick = () => to(i));
    tr.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true }); mark();
    const sec = +root.dataset.auto || 0; if (sec && !reduce) { let hold = false; ["mouseenter", "focusin", "touchstart"].forEach((e) => root.addEventListener(e, () => hold = true, { passive: true })); ["mouseleave", "focusout"].forEach((e) => root.addEventListener(e, () => hold = false));
      setInterval(() => { if (!hold && !document.hidden) to(cur() + 1); }, sec * 1000); } }

  /* Lightbox: click a photo in the gallery to see it big; arrows, swipe, Esc */
  function lightbox(root) { const imgs = $$("img", root); if (!imgs.length) return; let i = 0, dlg = null, last = null;
    const show = () => { const im = imgs[i]; dlg.querySelector("img").src = im.dataset.full || im.currentSrc || im.src; dlg.querySelector("img").alt = im.alt || ""; dlg.querySelector("p").textContent = (i + 1) + " / " + imgs.length; };
    const open = (k) => { i = k; last = document.activeElement; if (!dlg) { dlg = document.createElement("dialog"); dlg.className = "cb-lb"; dlg.setAttribute("aria-label", "Photo viewer");
        dlg.innerHTML = '<img alt=""><button type="button" class="x" aria-label="Close">✕</button><button type="button" class="p" aria-label="Previous photo">‹</button><button type="button" class="n" aria-label="Next photo">›</button><p></p>';
        document.body.append(dlg); dlg.querySelector(".x").onclick = () => dlg.close(); dlg.querySelector(".p").onclick = () => { i = (i - 1 + imgs.length) % imgs.length; show(); }; dlg.querySelector(".n").onclick = () => { i = (i + 1) % imgs.length; show(); };
        dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener("close", () => last && last.focus && last.focus());
        dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") dlg.querySelector(".p").click(); if (e.key === "ArrowRight") dlg.querySelector(".n").click(); });
        let x0 = null; dlg.addEventListener("touchstart", (e) => x0 = e.touches[0].clientX, { passive: true }); dlg.addEventListener("touchend", (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) dlg.querySelector(dx > 0 ? ".p" : ".n").click(); x0 = null; }); }
      show(); dlg.showModal(); dlg.querySelector(".x").focus(); };
    imgs.forEach((im, k) => { im.style.cursor = "zoom-in"; im.tabIndex = 0; im.setAttribute("role", "button"); im.setAttribute("aria-label", "Open photo " + (k + 1) + (im.alt ? ": " + im.alt : ""));
      im.addEventListener("click", () => open(k)); im.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(k); } }); }); }

  /* Pop-up: a <dialog data-cb=popup>. Opens from any link to #its-id, after a delay, or when leaving; "once" remembers the visitor */
  function popup(d) { const key = "cb-pop-" + id(d, "pop"), once = d.hasAttribute("data-once");
    const open = (auto) => { if (d.open || (auto && once && localStorage.getItem(key))) return; d.showModal(); if (once) localStorage.setItem(key, "1"); };
    if (!d.querySelector("[data-cb-close]")) { const x = document.createElement("button"); x.type = "button"; x.setAttribute("data-cb-close", ""); x.setAttribute("aria-label", "Close"); x.textContent = "✕"; x.style.cssText = "position:absolute;top:10px;right:10px;border:0;background:none;font-size:20px;cursor:pointer;color:inherit"; d.prepend(x); }
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-cb-close]")) d.close(); });
    document.addEventListener("click", (e) => { const a = e.target.closest(`a[href="#${d.id}"]`); if (a) { e.preventDefault(); open(false); } });
    const sec = parseFloat(d.dataset.delay); if (sec >= 0 && !isNaN(sec)) setTimeout(() => open(true), sec * 1000);
    if (d.hasAttribute("data-exit")) document.addEventListener("mouseout", (e) => { if (!e.relatedTarget && e.clientY < 8) open(true); }); }

  /* Countdown to a date; shows the "ended" text after */
  function countdown(root) { const to = Date.parse(root.dataset.to); if (isNaN(to)) return; const U = { d: 864e5, h: 36e5, m: 6e4, s: 1e3 };
    const tick = () => { let ms = Math.max(0, to - Date.now()); for (const k of ["d", "h", "m", "s"]) { const el = root.querySelector(`[data-u=${k}]`), v = Math.floor(ms / U[k]); ms -= v * U[k]; if (el) el.textContent = String(v).padStart(k === "d" ? 1 : 2, "0"); }
      if (to <= Date.now()) { const end = root.querySelector("[data-cb-ended]"); if (end) { end.hidden = false; root.querySelector("[data-cb-left]")?.setAttribute("hidden", ""); } return; } setTimeout(tick, 1000); };
    root.setAttribute("role", "timer"); tick(); }

  const KINDS = { menu, accordion, tabs, slider, lightbox, popup, countdown };
  function init(scope) { $$("[data-cb]", scope).forEach((el) => { if (el.__cb) return; const f = KINDS[el.dataset.cb]; if (f) { el.__cb = 1; try { f(el); } catch (e) { console.warn("cb-site", el.dataset.cb, e); } } });
    (window.cbSiteHooks || []).forEach((h) => { try { h(scope || document); } catch (e) {} }); }
  window.cbSiteInit = init;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init()); else init();
})();
