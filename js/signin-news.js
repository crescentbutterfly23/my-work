/* Sign-in pages, looks only: nothing here sends a code, checks one or knows who is signing in.
   - cbPerch(input): the butterfly that sits on a code or passcode field and opens its wings as it's typed.
   - On the client sign-in page (/signin) it also adds the news panel. The news is data/signin-news.json.
   If this file or the news can't load, the page works exactly as it did without them. */
(() => {
  if (window.cbPerch) return;
  const here = document.currentScript && document.currentScript.src;
  if (![...document.styleSheets].some((s) => /signin-news\.css/.test(s.href || "")) && here) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = here.replace(/signin-news\.js.*$/, "signin-news.css?v=1"); document.head.append(l); }

  const wing = (dots) => `<path class="w" d="M13 11C150-10 298 90 298 245 298 350 230 450 142 470 158 440 156 410 162 384 176 335 210 303 255 296 150 304 68 230 63 135 58 95 40 50 13 11Z"/><path class="s" d="M40 56C140 85 220 140 267 232 200 180 130 145 60 124 56 100 50 80 40 56ZM261 322C250 380 210 430 168 462 205 452 235 420 249 396 254 370 258 345 261 322Z"/>${dots}`;
  const DOT = [[82, 38], [152, 66], [212, 114]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17"/>`).join("");
  const BUTTERFLY = `<svg viewBox="0 0 631 480"><g>${wing(DOT)}</g><g><g style="transform:translateX(631px) scaleX(-1);transform-origin:0 0">${wing(DOT)}</g></g></svg>`;

  window.cbPerch = (input, { max = 6, button } = {}) => {
    if (!input || !input.parentElement) return null;
    const box = input.parentElement, b = document.createElement("span"); b.className = "cbf"; b.setAttribute("aria-hidden", "true"); b.innerHTML = BUTTERFLY;
    if (getComputedStyle(box).position === "static") box.style.position = "relative";
    box.append(b);
    const dots = [...b.querySelectorAll("circle")];
    const paint = () => { const n = Math.min(max, input.value.replace(/\s/g, "").length); b.style.setProperty("--open", (.6 + .4 * n / max).toFixed(3)); dots.forEach((d, i) => d.classList.toggle("on", i < Math.round(n / max * dots.length))); };
    const place = () => { b.style.top = input.offsetTop + "px"; b.style.left = input.offsetLeft + input.offsetWidth - 70 + "px"; };
    const api = { el: b, paint, no() { b.classList.remove("no"); void b.getBoundingClientRect(); b.classList.add("no"); setTimeout(() => b.classList.remove("no"), 500); } };
    input.addEventListener("input", paint); if (window.ResizeObserver) new ResizeObserver(place).observe(input); place(); paint();
    if (button) new MutationObserver(() => { const was = b.classList.contains("busy"), now = button.disabled && input.value.length > 0; b.classList.toggle("busy", now); if (was && !now) api.no(); }).observe(button, { attributes: true, attributeFilter: ["disabled"] });
    return api;
  };

  /* ---------- the client sign-in page ---------- */
  const rgb = (c) => (String(c).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = (c) => c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const BUTTERFLY_FLAT = BUTTERFLY.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/<path class="s"[^>]*>|<circle[^>]*>/g, "");
  const start = () => {
    const em = document.getElementById("em"), cd = document.getElementById("cd"), bt = document.getElementById("bt"), main = document.querySelector("main");
    if (!em || !cd || !bt || !main || !/^\/signin(\/|$)/.test(location.pathname)) return;
    const root = document.documentElement, ES = (root.lang || "").toLowerCase().startsWith("es");
    const acc = rgb(getComputedStyle(bt).backgroundColor);
    if (acc.length === 3) { root.style.setProperty("--sn-accent", `rgb(${acc.join(",")})`); root.style.setProperty("--sn-on", 1.05 / (lum(acc) + .05) >= 4.5 ? "#fff" : "#14110f"); }
    cbPerch(cd, { button: bt });
    if (document.activeElement === document.body && matchMedia("(hover:hover) and (pointer:fine)").matches) em.focus({ preventScroll: true });
    fetch(new URL("../data/signin-news.json", here || location.origin + "/js/"), { credentials: "omit" }).then((r) => r.ok ? r.json() : null).then((d) => { if (d) panel(d.items, ES, main, (d.photos || {})[decodeURIComponent(location.pathname.split("/")[2] || "studio").toLowerCase()]); }).catch(() => {});
  };

  const TAGS = { new: ["New", "Nuevo"], tip: ["Good to know", "Para saber"], next: ["Your next step up", "Tu próximo paso"] };
  const ICON = { prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', pause: '<path d="M9 6v12M15 6v12"/>', play: '<path d="M8 5.5v13l10-6.5z"/>' };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };

  /* the panel's picture: the brand's photo when data/signin-news.json names one; otherwise just the brand's colour (the studio's own page gets its butterfly). */
  function art(p, photo, logo) {
    const root = document.documentElement.style, studio = !/^\/signin\/[^/]/.test(location.pathname);
    const plain = () => { if (!studio) return; const m = el("div", "sn-mark"); m.style.setProperty("--sn-mask", `url("data:image/svg+xml,${encodeURIComponent(BUTTERFLY_FLAT)}")`); p.prepend(m); };
    const go = () => { const c = second(logo);
      if (c) { root.setProperty("--sn-tag", `rgb(${c.join(",")})`); root.setProperty("--sn-tag-on", lum(c) > .18 ? "#14110f" : "#fff"); }
      if (!photo || !photo.src) return plain();
      const i = new Image(); i.className = "sn-art"; i.alt = ""; i.decoding = "async"; i.fetchPriority = "low"; if (photo.at) i.style.objectPosition = photo.at;
      i.onload = () => { p.classList.add("photo"); p.prepend(i); }; i.onerror = plain; i.src = new URL("../" + photo.src, here || location.origin + "/js/"); };
    if (!logo || logo.complete) go(); else { logo.addEventListener("load", go, { once: true }); logo.addEventListener("error", go, { once: true }); }
  }
  /* a second colour from the logo that stands out on the panel, for the label (Velum's gold). None found: the label stays plain. */
  function second(img) {
    try { if (!img || !img.naturalWidth) return null; const w = 96, h = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth)), c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, acc = rgb(getComputedStyle(document.documentElement).getPropertyValue("--sn-accent")), bins = {};
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 230) continue; const q = [d[i], d[i + 1], d[i + 2]], mx = Math.max(...q), mn = Math.min(...q); if (mx - mn < 70) continue;
        const L1 = lum(q), L2 = lum(acc), con = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); if (con < 3) continue; const k = q.map((v) => v >> 5).join(); (bins[k] = bins[k] || { n: 0, s: [0, 0, 0] }).n++; q.forEach((v, j) => bins[k].s[j] += v); }
      const top = Object.values(bins).sort((a, b) => b.n - a.n)[0];
      return top && top.n >= 12 ? top.s.map((v) => Math.round(v / top.n)) : null; } catch (e) { return null; }
  }

  function panel(items, es, main, photo) {
    const L = es ? "es" : "en", today = new Date().toLocaleDateString("en-CA");
    items = (Array.isArray(items) ? items : []).filter((x) => x && x[L] && x[L].title && x[L].text && !(x.until && today > x.until));
    if (!items.length || document.querySelector(".sn")) return;
    const p = el("aside", "sn"); p.setAttribute("aria-label", es ? "Novedades para tu negocio" : "News for your business");
    const body = el("div", "sn-body"); p.append(body); art(p, photo, main.querySelector("img.lg"));
    const face = getComputedStyle(main.querySelector("h1") || main).fontFamily, ul = el("ul", "sn-list");
    const lis = items.map((x) => { const li = el("li"), h = el("h2"); if (TAGS[x.tag]) li.append(el("span", "sn-tag", TAGS[x.tag][es ? 1 : 0]));
      if (x.number != null) { const n = el("span", "sn-num", x.number); h.append(n, " "); } h.append(x[L].title); h.style.fontFamily = face; li.append(h, el("p", "", x[L].text)); ul.append(li); return li; });
    body.append(ul);
    const openers = items.map((x, i) => x.opens ? i : -1).filter((i) => i >= 0), day = Math.floor(Date.now() / 864e5);
    let at = openers.length ? openers[day % openers.length] : 0;
    const calm = matchMedia("(prefers-reduced-motion:reduce)"); let still = calm.matches, held = false, timer = 0;
    const nav = el("div", "sn-nav"), btn = (k, label, fn) => { const b = el("button"); b.type = "button"; b.innerHTML = svg(k); b.setAttribute("aria-label", label); b.onclick = fn; nav.append(b); return b; };
    const count = el("span");
    const show = (i) => { at = (i + lis.length) % lis.length; lis.forEach((li, k) => li.classList.toggle("on", k === at)); count.textContent = `${at + 1} / ${lis.length}`; };
    const run = () => { clearTimeout(timer); if (!still && !held && !document.hidden && lis.length > 1) timer = setTimeout(() => { show(at + 1); run(); }, 8000); };
    const W = es ? ["Anterior", "Pausar", "Continuar", "Siguiente"] : ["Previous", "Pause", "Play", "Next"];
    let pp; const label = () => { p.classList.toggle("still", still); pp.innerHTML = svg(still ? "play" : "pause"); pp.setAttribute("aria-label", still ? W[2] : W[1]); };
    const go = (d) => { show(at + d); still = true; label(); run(); }; // choosing one yourself stops the slideshow
    if (lis.length > 1) { btn("prev", W[0], () => go(-1)); pp = btn("pause", W[1], () => { still = !still; label(); run(); }); btn("next", W[3], () => go(1)); nav.append(count); body.append(nav); label(); }
    p.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { held = true; run(); } }); p.addEventListener("pointerleave", () => { held = false; run(); });
    p.addEventListener("focusin", () => { held = true; run(); }); p.addEventListener("focusout", () => { held = false; run(); });
    document.addEventListener("visibilitychange", run); calm.addEventListener("change", () => { still = calm.matches; if (pp) label(); run(); });
    show(at); document.body.classList.add("sn-page"); main.after(p); run();
  }

  document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
})();
