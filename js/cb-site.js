/* Crescent Butterfly smart blocks: one small script on published pages that makes builder blocks work with no code.
   Everything is driven by data-cb attributes the web builder writes. Blocks still show their content if this script never loads. */
(function () {
  if (window.cbSite) return; window.cbSite = true;
  const ORIGIN = (() => { try { return new URL(document.currentScript.src).origin; } catch (e) { return ""; } })();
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


  /* Scroll & entrance animations: data-cb-anim on any element (C). Plain CSS transitions, started when the element scrolls into view. */
  const EASE = { out: "cubic-bezier(.33,1,.68,1)", inout: "cubic-bezier(.65,0,.35,1)", in: "cubic-bezier(.32,0,.67,0)", linear: "linear", overshoot: "cubic-bezier(.34,1.56,.64,1)", back: "cubic-bezier(.36,0,.66,-.56)",
    spring: "linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017 20%,1.067 23.4%,1.077 27.1%,1.05 32.6%,1.009 39.1%,.993 44.6%,1.001 59.7%,1)",
    bounce: "linear(0,.004,.016,.035,.063,.098,.141 13.6%,.25,.391,.563,.765,1,.891 40.9%,.848,.813,.785,.766,.754,.75,.754,.766,.785,.813,.848,.891 68.2%,1 72.7%,.973,.953,.941,.938,.941,.953,.973,1,.988,.984,.988,1)" };
  const FROM = { fade: "", "fade-up": "translateY(36px)", "fade-down": "translateY(-36px)", "slide-left": "translateX(56px)", "slide-right": "translateX(-56px)", zoom: "scale(.88)", "zoom-out": "scale(1.12)", blur: "", flip: "perspective(800px) rotateX(24deg)", rise: "translateY(80px) scale(.96)" };
  const anim = document.createElement("style");
  anim.textContent = `.cb-js .cb-a{transition-property:opacity,transform,filter;transition-duration:var(--cb-d,.7s);transition-timing-function:var(--cb-e,${EASE.out});transition-delay:var(--cb-dl,0s)}
.cb-js .cb-a:not(.cb-on){opacity:0;transform:var(--cb-from)}.cb-js .cb-a.cb-blur:not(.cb-on){filter:blur(14px)}`;
  document.head.append(anim);
  function animate(scope) { const els = $$("[data-cb-anim]", scope); if (!els.length) return;
    const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { const t = e.target; if (e.isIntersecting) { t.classList.add("cb-on"); if (!t.__rep) io.unobserve(t); } else if (t.__rep && e.boundingClientRect.top > 0) t.classList.remove("cb-on"); }), { threshold: .15, rootMargin: "0px 0px -6% 0px" }) : null;
    els.forEach((el) => { if (el.__cba) return; el.__cba = 1; const k = el.dataset.cbAnim;
      if (k === "parallax") { if (reduce) return; const sp = parseFloat(el.dataset.cbSpeed) || .2; let q = 0; const go = () => { q = 0; const r = el.getBoundingClientRect(), c = r.top + r.height / 2 - innerHeight / 2; el.style.transform = `translate3d(0,${(-c * sp).toFixed(1)}px,0)`; };
        addEventListener("scroll", () => { if (!q) q = requestAnimationFrame(go); }, { passive: true }); go(); return; }
      if (reduce || !(k in FROM)) return;
      const st = parseFloat(el.dataset.cbStagger), targets = st > 0 ? [...el.children] : [el], d0 = parseFloat(el.dataset.cbDelay) || 0;
      targets.forEach((t, i) => { t.classList.add("cb-a"); if (k === "blur") t.classList.add("cb-blur"); t.style.setProperty("--cb-from", FROM[k] || "none");
        t.style.setProperty("--cb-d", (parseFloat(el.dataset.cbDur) || .7) + "s"); t.style.setProperty("--cb-e", EASE[el.dataset.cbEase] || el.dataset.cbEase || EASE.out); t.style.setProperty("--cb-dl", (d0 + (st > 0 ? i * st : 0)).toFixed(2) + "s");
        t.__rep = el.hasAttribute("data-cb-repeat");
        if (el.dataset.cbWhen === "load" || !io) requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add("cb-on"))); else io.observe(t); }); }); }
  (window.cbSiteHooks = window.cbSiteHooks || []).push(animate);
  window.cbAnimFrom = FROM; window.cbAnimEase = EASE;


  /* Forms that send (D): form[data-cb-form] posts to the Studio; the business gets it in their inbox and by email */
  function forms(scope) { $$("form[data-cb-form]", scope).forEach((f) => { if (f.__cbf) return; f.__cbf = 1; const t0 = Date.now();
    const msg = f.querySelector("[data-cb-msg]") || f.appendChild(Object.assign(document.createElement("p"), { className: "cb-msg" })); msg.setAttribute("role", "status"); msg.setAttribute("aria-live", "polite");
    f.addEventListener("submit", async (e) => { e.preventDefault(); if (!f.reportValidity()) return; const btn = f.querySelector("[type=submit]"), fields = {}; let gotcha = "";
      for (const el of f.elements) { if (!el.name || el.type === "submit") continue; if (el.name === "_gotcha") { gotcha = el.value; continue; } if ((el.type === "checkbox" || el.type === "radio") && !el.checked) continue;
        const lab = (el.labels && el.labels[0] ? el.labels[0].textContent : el.name).replace(/\s*\*\s*$/, "").trim(); fields[lab] = fields[lab] ? fields[lab] + ", " + el.value : el.value; }
      if (btn) { btn.disabled = true; btn.dataset.t = btn.dataset.t || btn.textContent; btn.textContent = f.dataset.sending || "Sending…"; } msg.textContent = "";
      try { const r = await fetch((f.dataset.endpoint || ORIGIN) + "/form", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client: f.dataset.client, form: f.dataset.cbForm, fields, page: location.href, _gotcha: gotcha, ms: Date.now() - t0 }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "It didn’t send. Please try again.");
        const ok = f.querySelector("[data-cb-sent]"); if (ok) { [...f.children].forEach((c) => { if (c !== ok) c.hidden = true; }); ok.hidden = false; ok.tabIndex = -1; ok.focus(); } else msg.textContent = "Thanks! We got your message.";
        if (f.dataset.go) location.href = f.dataset.go;
      } catch (x) { msg.textContent = x.message === "Failed to fetch" ? "No connection. Check your internet and try again." : x.message; }
      finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } } }); }); }
  (window.cbSiteHooks = window.cbSiteHooks || []).push(forms);


  /* Interactions (B): data-cb-on (when) + data-cb-do (what) + data-cb-target (on what), set in the builder's Interactions panel */
  function interactions(scope) {
    $$("[data-cb-start-hidden]", scope).forEach((t) => { if (!t.__cbh) { t.__cbh = 1; t.hidden = true; } });
    $$("[data-cb-ix], [data-cb-on]", scope).forEach((el) => { if (el.__cbi) return; el.__cbi = 1;
      let L = []; try { L = JSON.parse(el.dataset.cbIx || "[]"); } catch (e) {} // several: [{on, do, t, after, nw}]
      if (!L.length && el.dataset.cbOn) L = [{ on: el.dataset.cbOn, do: el.dataset.cbDo, t: el.dataset.cbTarget, after: el.dataset.cbAfter, nw: el.hasAttribute("data-cb-new") }];
      L = L.filter((x) => x && x.on && x.do); if (!L.length) return;
      const tgt = (v) => { try { return v && /^#[\w-]+$/.test(v) ? document.querySelector(v) : null; } catch (e) { return null; } };
      const vis = L.find((x) => ["show", "hide", "toggle"].includes(x.do) && tgt(x.t));
      const run = (x, rev) => { const act = x.do, val = x.t || "", t = tgt(val);
        if (act === "go") { if (!rev && val) { if (x.nw) open(val, "_blank", "noopener"); else location.href = val; } return; }
        if (act === "copy") { if (rev) return; (navigator.clipboard ? navigator.clipboard.writeText(val) : Promise.reject()).then(() => { if (el.children.length === 0) { const o = el.textContent; el.textContent = "Copied ✓"; setTimeout(() => el.textContent = o, 1600); } }).catch(() => prompt("Copy this:", val)); return; }
        if (!t) return;
        if (act === "show") t.hidden = !!rev;
        else if (act === "hide") t.hidden = !rev;
        else if (act === "toggle") t.hidden = !t.hidden;
        else if (act === "scroll") { if (!rev) t.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); }
        else if (act === "popup") { if (!rev && t.showModal && !t.open) t.showModal(); }
        else if (act === "animate") { t.classList.remove("cb-on"); void t.offsetWidth; if (!rev) t.classList.add("cb-on"); }
        if (["show", "hide", "toggle"].includes(act)) { if (vis === x) el.setAttribute("aria-expanded", String(!t.hidden)); if (!t.hidden && !reduce) t.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" }); } };
      if (vis) { const t0 = tgt(vis.t); el.setAttribute("aria-controls", id(t0, "cbt")); el.setAttribute("aria-expanded", String(!t0.hidden)); }
      const of = (k) => L.filter((x) => x.on === k);
      const C = of("click"); if (C.length) { if (!/^(A|BUTTON|INPUT|SUMMARY)$/.test(el.tagName)) { el.setAttribute("role", "button"); el.tabIndex = 0; el.style.cursor = "pointer"; el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); C.forEach((x) => run(x)); } }); }
        el.addEventListener("click", (e) => { if (el.tagName === "A" && !C.some((x) => x.do === "go")) e.preventDefault(); C.forEach((x) => run(x)); }); }
      const H = of("hover"); if (H.length) { const enter = () => H.forEach((x) => run(x)), leave = () => H.forEach((x) => { if (x.do !== "toggle") run(x, true); });
        el.addEventListener("mouseenter", enter); el.addEventListener("mouseleave", leave); el.addEventListener("focusin", enter); el.addEventListener("focusout", leave); }
      const V = of("inview"); if (V.length) { if ("IntersectionObserver" in window) { const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { V.forEach((x) => run(x)); io.disconnect(); } }), { threshold: .3 }); io.observe(el); } else V.forEach((x) => run(x)); }
      of("load").forEach((x) => setTimeout(() => run(x), (parseFloat(x.after) || 0) * 1000)); }); }
  (window.cbSiteHooks = window.cbSiteHooks || []).push(interactions);


  /* Live lists (E): [data-cb-list=products|services|events] keeps its first [data-cb-item] as the design and fills one per item from the Studio */
  function lists(scope) { $$("[data-cb-list]", scope).forEach(async (box) => { if (box.__cbl) return; box.__cbl = 1; const tpl = box.querySelector("[data-cb-item]"); if (!tpl || !box.dataset.client) return;
    try { const r = await fetch(ORIGIN + "/feed?client=" + encodeURIComponent(box.dataset.client) + "&kind=" + encodeURIComponent(box.dataset.cbList)); if (!r.ok) return; let { items } = await r.json();
      const cat = (box.dataset.cat || "").trim().toLowerCase(); if (cat) items = items.filter((x) => String(x.category).toLowerCase() === cat); items = items.slice(0, +box.dataset.limit || 60);
      const empty = box.parentElement && box.parentElement.querySelector("[data-cb-empty]"); if (!items.length) { if (empty) { empty.hidden = false; [...box.querySelectorAll("[data-cb-item]")].forEach((x) => x.remove()); } return; }
      const fmt = (d) => { const t = Date.parse(d); return isNaN(t) ? d : new Date(t + (d.length <= 10 ? 12 * 36e5 : 0)).toLocaleDateString(document.documentElement.lang || undefined, { weekday: "short", month: "short", day: "numeric" }); };
      const made = items.map((it) => { const c = tpl.cloneNode(true); c.querySelectorAll("[data-f]").forEach((el) => { const f = el.dataset.f, v = f === "date" ? (it.date ? fmt(it.date) : "") : it[f];
          if (!v) { el.hidden = true; return; } if (el.tagName === "IMG") { el.src = v; el.alt = it.name || ""; } else if (el.tagName === "A") el.href = v; else el.textContent = v; });
        if (!it.photo) c.querySelectorAll("img[data-f=photo]").forEach((x) => x.hidden = true); return c; });
      [...box.querySelectorAll("[data-cb-item]")].forEach((x) => x.remove()); made.forEach((c) => box.append(c)); if (window.cbSiteInit) window.cbSiteInit(box);
    } catch (e) { /* keep what was published */ } }); }
  (window.cbSiteHooks = window.cbSiteHooks || []).push(lists);


  /* Logic recipes (no-code): <script type="application/json" id="cb-logic"> holds { client, recipes:[{ on:{type,…}, steps:[…] }] } written by the builder's Logic tab.
     Nothing here runs code from the page: each step is one of the actions below, and values are text with {{tokens}}. */
  const LOG = (m, bad) => { try { console[bad ? "warn" : "info"]("Logic: " + m); if (parent !== window) parent.postMessage({ cbLog: m, bad: !!bad }, "*"); } catch (e) {} };
  const V = {}; try { Object.assign(V, JSON.parse(localStorage.getItem("cb-vars") || "{}")); } catch (e) {}
  const get = (o, path) => path.split(".").reduce((a, k) => a == null ? a : Array.isArray(a) && /^\d+$/.test(k) ? a[+k] : a[k], o);
  const scopeOf = (c) => ({ ...V, form: c.form || {}, url: Object.fromEntries(new URLSearchParams(location.search)), item: c.item, index: c.index, this: c.el ? { text: (c.el.textContent || "").trim(), value: c.el.value } : {}, now: { date: new Date().toLocaleDateString(), time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), year: new Date().getFullYear(), hour: new Date().getHours() } });
  const raw = (v, c) => { const m = /^\s*\{\{\s*([\w.-]+)\s*\}\}\s*$/.exec(v || ""); return m ? get(scopeOf(c), m[1]) : fill(v, c); };
  const fill = (v, c) => { const S = scopeOf(c); return String(v == null ? "" : v).replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (m, k) => { const x = get(S, k); return x == null ? "" : typeof x === "object" ? JSON.stringify(x) : String(x); }); };
  const pick = (t) => { try { return t && /^#[\w-]+$/.test(t) ? document.querySelector(t) : null; } catch (e) { return null; } };
  const num = (x) => parseFloat(String(x).replace(/[^\d.-]/g, ""));
  const test = (q, c) => { const a = raw(q.a, c), b = fill(q.b, c), A = a == null ? "" : typeof a === "object" ? JSON.stringify(a) : String(a);
    switch (q.op) { case "isnt": return A.toLowerCase() !== b.toLowerCase(); case "has": return A.toLowerCase().includes(b.toLowerCase()); case "gt": return num(A) > num(b); case "lt": return num(A) < num(b);
      case "empty": return !A || A === "[]" || A === "{}"; case "full": return !!A && A !== "[]" && A !== "{}"; default: return A.toLowerCase() === b.toLowerCase(); } };
  const fillTree = (node, c) => { const walk = (n) => { if (n.nodeType === 3) { if (n.nodeValue.includes("{{")) n.nodeValue = fill(n.nodeValue, c); return; } if (n.nodeType !== 1) return;
      for (const a of ["src", "href", "alt", "title", "aria-label", "value"]) { const v = n.getAttribute(a); if (v && v.includes("{{")) n.setAttribute(a, fill(decodeURIComponent(v), c)); }
      if (n.dataset && n.dataset.f && c.item) { const v = c.item[n.dataset.f]; if (v == null || v === "") n.hidden = true; else if (n.tagName === "IMG") n.src = v; else if (n.tagName === "A") n.href = v; else n.textContent = v; }
      [...n.childNodes].forEach(walk); }; walk(node); };
  let CLIENT = "";
  async function steps(L, c) { for (const st of L || []) { if (c.stop) return; try { await step(st, c); } catch (e) { LOG((st.a || "step") + ": " + e.message, true); } } }
  async function step(st, c) { const t = pick(st.t); const need = () => { if (!t) throw new Error("the part it points to isn’t on this page"); return t; };
    switch (st.a) {
      case "show": need().hidden = false; break; case "hide": need().hidden = true; break; case "toggle": need().hidden = !need().hidden; break;
      case "text": need().textContent = fill(st.v, c); break;
      case "attr": { const el = need(), v = fill(st.v, c); if (el.tagName === "IMG") el.src = v; else if (el.tagName === "A") el.href = v; else if ("value" in el) el.value = v; else el.setAttribute(st.k || "title", v); break; }
      case "style": need().style.setProperty(st.k || "color", fill(st.v, c)); break;
      case "class": { const el = need(), k = "cb-state-" + String(st.k || "on").replace(/[^\w-]/g, ""); st.mode === "off" ? el.classList.remove(k) : st.mode === "flip" ? el.classList.toggle(k) : el.classList.add(k); break; }
      case "set": { const v = raw(st.v, c); V[st.k] = v; if (st.keep) { const K = JSON.parse(localStorage.getItem("cb-vars") || "{}"); K[st.k] = v; localStorage.setItem("cb-vars", JSON.stringify(K)); } LOG(`Remembered ${st.k} = ${String(typeof v === "object" ? JSON.stringify(v) : v).slice(0, 60)}`); break; }
      case "add": { V[st.k] = (num(V[st.k]) || 0) + (num(fill(st.v, c)) || 0); if (st.keep) { const K = JSON.parse(localStorage.getItem("cb-vars") || "{}"); K[st.k] = V[st.k]; localStorage.setItem("cb-vars", JSON.stringify(K)); } LOG(`${st.k} is now ${V[st.k]}`); break; }
      case "if": { const ok = (st.all === "any" ? (st.conds || []).some((q) => test(q, c)) : (st.conds || []).every((q) => test(q, c))); LOG(`Check: ${ok ? "yes" : "no"}`); await steps(ok ? st.then : st.else, c); break; }
      case "each": { const box = need(), list = raw(st.v, c), arr = Array.isArray(list) ? list : list && typeof list === "object" ? Object.values(list) : [];
        if (!box.__tpl) { const t0 = box.querySelector("[data-cb-item]") || box.firstElementChild; box.__mark = document.createComment("cb-each"); if (t0) { t0.before(box.__mark); box.__tpl = t0.cloneNode(true); t0.remove(); } else { box.append(box.__mark); box.__tpl = document.createElement("div"); } box.__made = []; }
        box.__made.forEach((n) => n.remove()); box.__made = []; const max = +st.max || 50, frag = document.createDocumentFragment(); // only the repeated item is replaced; anything else in the box stays
        arr.slice(0, max).forEach((item, i) => { const n = box.__tpl.cloneNode(true); n.hidden = false; fillTree(n, { ...c, item, index: i + 1 }); box.__made.push(n); frag.append(n); }); box.__mark.after(frag); if ((st.steps || []).length) for (const [i, item] of arr.slice(0, max).entries()) { if (c.stop) break; await steps(st.steps, { ...c, item, index: i + 1, el: box.__made[i] }); }
        LOG(`Showed ${Math.min(arr.length, max)} item${arr.length === 1 ? "" : "s"}`); if (window.cbSiteInit) window.cbSiteInit(box); break; }
      case "call": { const vars = {}; for (const x of st.args || []) if (x.k) vars[x.k] = fill(x.v, c); LOG(`Asking ${st.name || "the connector"}…`);
        const r = await fetch(ORIGIN + "/hook", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client: CLIENT, conn: st.conn, vars }) }); const j = await r.json().catch(() => ({}));
        if (!r.ok) { V[st.k || "result"] = null; V[(st.k || "result") + "_ok"] = false; throw new Error(j.error || "the connector didn’t answer"); }
        V[st.k || "result"] = j.data; V[(st.k || "result") + "_ok"] = !!j.ok; LOG(`${st.name || "Connector"} answered (${j.status})`, !j.ok); break; }
      case "wait": await new Promise((r) => setTimeout(r, (parseFloat(st.v) || 1) * 1000)); break;
      case "scroll": need().scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); break;
      case "popup": { const d = need(); if (d.showModal && !d.open) d.showModal(); break; }
      case "close": { const d = need(); if (d.close) d.close(); break; }
      case "go": { const u = fill(st.v, c); if (u) st.nw ? open(u, "_blank", "noopener") : (location.href = u); break; }
      case "copy": { const v = fill(st.v, c); await navigator.clipboard.writeText(v).catch(() => prompt("Copy this:", v)); break; }
      case "toast": { const m = fill(st.v, c); let tw = document.getElementById("cb-toast"); if (!tw) { tw = document.createElement("div"); tw.id = "cb-toast"; tw.setAttribute("role", "status"); tw.style.cssText = "position:fixed;left:50%;bottom:24px;translate:-50% 0;z-index:9999;background:#14100f;color:#fff;padding:12px 18px;border-radius:999px;font:600 15px/1.3 system-ui;box-shadow:0 8px 24px rgba(0,0,0,.25);transition:opacity .3s;max-width:90vw;text-align:center"; document.body.append(tw); }
        tw.textContent = m; tw.style.opacity = "1"; clearTimeout(tw.__t); tw.__t = setTimeout(() => tw.style.opacity = "0", 3200); break; }
      case "stop": c.stop = true; break;
      default: LOG("Unknown step " + st.a, true); } }
  function logic() { const el = document.getElementById("cb-logic"); if (!el || el.__cbr) return; el.__cbr = 1; let D; try { D = JSON.parse(el.textContent); } catch (e) { return LOG("couldn’t read the recipes", true); }
    CLIENT = D.client || ""; (D.recipes || []).filter((r) => !r.off && r.on).forEach((r) => { const o = r.on, go = (ex) => { LOG(`▶ ${r.name || "Recipe"}`); steps(r.steps, { el: ex && ex.el, form: ex && ex.form }); }, t = pick(o.t);
      if (o.type === "load") setTimeout(() => go(), (parseFloat(o.after) || 0) * 1000);
      else if (o.type === "timer") setInterval(() => { if (!document.hidden) go(); }, Math.max(1, parseFloat(o.every) || 10) * 1000);
      else if (o.type === "url") { if (new URLSearchParams(location.search).has(o.param || "")) go(); }
      else if (!t) LOG(`“${r.name || "Recipe"}” points to a part that isn’t on this page`, true);
      else if (o.type === "click") { if (!/^(A|BUTTON|INPUT|SUMMARY)$/.test(t.tagName)) { t.setAttribute("role", "button"); t.tabIndex = 0; t.style.cursor = "pointer"; t.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go({ el: t }); } }); } t.addEventListener("click", (e) => { if (t.tagName === "A" && (t.getAttribute("href") || "#").startsWith("#")) e.preventDefault(); go({ el: t }); }); }
      else if (o.type === "hover") t.addEventListener("mouseenter", () => go({ el: t }));
      else if (o.type === "change") t.addEventListener("change", () => go({ el: t }));
      else if (o.type === "inview") { const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.disconnect(); go({ el: t }); } }), { threshold: .3 }); io.observe(t); }
      else if (o.type === "submit") { const f = t.tagName === "FORM" ? t : t.querySelector("form"); if (!f) return LOG(`“${r.name}” needs a form`, true);
        f.addEventListener("submit", (e) => { if (!f.hasAttribute("data-cb-form")) e.preventDefault(); const form = {}; for (const x of f.elements) if (x.name && x.name !== "_gotcha" && !((x.type === "checkbox" || x.type === "radio") && !x.checked)) form[x.name] = x.value; go({ el: f, form }); }); } }); }
  (window.cbSiteHooks = window.cbSiteHooks || []).push(logic);

  // a short video carried inside the page: some browsers (Safari) only play it as a file, so hand it over as one
  const vids = (root) => $$("video[data-cb-vid]", root).forEach((v) => { const m = /^data:(video\/[\w.+-]+);base64,(.*)$/.exec(v.getAttribute("src") || ""); if (!m || v.__cbv) return; v.__cbv = 1; try { const b = atob(m[2]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); v.src = URL.createObjectURL(new Blob([u], { type: m[1] })); } catch (e) {} });
  (window.cbSiteHooks = window.cbSiteHooks || []).push(vids);

  const KINDS = { menu, accordion, tabs, slider, lightbox, popup, countdown };
  function init(scope) { $$("[data-cb]", scope).forEach((el) => { if (el.__cb) return; const f = KINDS[el.dataset.cb]; if (f) { el.__cb = 1; try { f(el); } catch (e) { console.warn("cb-site", el.dataset.cb, e); } } });
    (window.cbSiteHooks || []).forEach((h) => { try { h(scope || document); } catch (e) {} }); }
  window.cbSiteInit = init;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init()); else init();
})();
