/* Service pages: scroll scenes. Without JavaScript, or with reduced motion on, every step simply shows in order. */
(() => {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const scenes = [...document.querySelectorAll(".scene")], says = [...document.querySelectorAll(".say")], bands = [...document.querySelectorAll(".band")];
  const clamp = (n) => Math.max(0, Math.min(1, n));
  says.forEach((s) => { const p = s.querySelector("p"), words = p.textContent.trim().split(/\s+/); p.textContent = "";
    words.forEach((w, i) => { const x = document.createElement("span"); x.className = "w"; x.style.setProperty("--i", i); x.textContent = w; p.append(x, " "); });
    s.style.setProperty("--n", words.length + 1); });
  function step(sc, n) { if (sc.dataset.step === String(n)) return; sc.dataset.step = n;
    sc.querySelectorAll(".beat").forEach((b, i) => { b.classList.toggle("on", i === n); b.classList.toggle("past", i < n); });
    sc.dispatchEvent(new CustomEvent("step", { detail: n })); }
  let queued = false, was = -1; const bar = document.querySelector("header.site");
  function paint() { queued = false; if (calm.matches) return; const H = innerHeight, hd = bar ? bar.offsetHeight : 0; if (hd !== was) { was = hd; root.style.setProperty("--hd", hd + "px"); }
    for (const sc of scenes) { const r = sc.getBoundingClientRect(); if (r.bottom < -H || r.top > 2 * H) continue;
      const p = clamp((hd - r.top) / Math.max(1, r.height - H)), n = sc.querySelectorAll(".beat").length;
      sc.style.setProperty("--p", p.toFixed(4)); step(sc, Math.min(n - 1, Math.floor(p * n * .999))); }
    for (const s of says) { const r = s.getBoundingClientRect(); s.style.setProperty("--p", clamp((H * .86 - r.top - r.height * .2) / (H * .5)).toFixed(3)); }
    for (const b of bands) { const r = b.getBoundingClientRect(); b.style.setProperty("--p", clamp((H - r.top) / (H + r.height)).toFixed(4)); } }
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  function mode() { root.classList.toggle("motion", !calm.matches);
    if (calm.matches) scenes.forEach((s) => { s.style.removeProperty("--p"); step(s, s.querySelectorAll(".beat").length - 1); }); else ask(); }
  scenes.forEach((s) => s.style.setProperty("--steps", s.querySelectorAll(".beat").length));
  calm.addEventListener("change", mode); addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); mode();
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".rise").forEach((e) => seen.observe(e));
  /* a row of choices: <div class="pick" data-for="#id" data-key="look"><button value="…"> sets data-look on the target */
  document.querySelectorAll(".pick[data-for]").forEach((g) => { const t = document.querySelector(g.dataset.for);
    g.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); t.dataset[g.dataset.key] = b.value; t.dispatchEvent(new CustomEvent("pick", { detail: b.value })); }); });
})();
