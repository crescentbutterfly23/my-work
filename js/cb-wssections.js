/* Web builder, Add panel: ready-made sections from the Workshop, each with a picture of itself in the page's own brand.
   The sections live in the Workshop and are read from it when the panel opens, so none of them are stored in this site's code.
   Added to a page, a section becomes an ordinary block: its parts are selected, typed in and restyled like any other, and its CSS and
   the small script it needs are kept on the block, so the page works on its own. Uses window.__wbHost (desk/builder.html). */
(function () {
  const W = window.__wbHost, box = document.getElementById("wsv"); if (!W || !box) return; const esc = W.esc;

  /* ---------- which ones, and the words they start with ---------- */
  // Not offered: what the builder already has (FAQ, Tabs, Pop-up, Gallery that opens big, Forms), and the ones that need the Workshop to run.
  // t: starting words by part, so nobody has to clear out someone else's. {brand} is the brand's name.
  const S = {
    "hero-zoom": { g: "Big openings", n: "Opening with slow zoom", d: "A wide photo that slowly moves closer", t: { Eyebrow: "A small line first", Headline: "Say the one thing people should remember", Subhead: "One sentence about what you offer and who it’s for.", Button: "Get in touch" } },
    "video-bg": { g: "Big openings", n: "Video opening", d: "A quiet video behind a title, with a pause button", t: { Headline: "A title over your video", Subhead: "Select this section, then tap a video in Assets to play it here." } },
    gallery: { g: "Photos", n: "Photo grid", d: "Photos rise in one by one and open big", t: { Heading: "A closer look", Intro: "A line about these photos." } },
    carousel: { g: "Photos", n: "Photo row", d: "Photos with captions, moved with arrows or a swipe", t: { Heading: "Take a look around", "Slide 1 caption": "What this photo shows", "Slide 2 caption": "What this photo shows", "Slide 3 caption": "What this photo shows", "Slide 4 caption": "What this photo shows", "Slide 5 caption": "What this photo shows" } },
    "before-after": { g: "Photos", n: "Before and after", d: "Drag the line to compare two photos", t: { Heading: "Before and after" } },
    "photo-story": { g: "Photos", n: "Photo story", d: "The photo stays while the text scrolls past", t: { "Step 1 heading": "How it starts", "Step 1 text": "Tell the first part of the story in a sentence or two.", "Step 2 heading": "What goes into it", "Step 2 text": "Materials, people or ideas: what makes it yours.", "Step 3 heading": "How it’s made", "Step 3 text": "Walk people through the part they never see.", "Step 4 heading": "Where it ends up", "Step 4 text": "The moment someone uses it, wears it or tastes it." } },
    hotspots: { g: "Photos", n: "Photo with numbered points", d: "Points on a photo light up their line of text", t: { Heading: "What’s inside", Intro: "Point at a number to see what it is.", "Hotspot 1": "The first detail", "Hotspot 2": "The second detail", "Hotspot 3": "The third detail", "Hotspot 4": "The fourth detail" } },
    bento: { g: "Words and numbers", n: "Mosaic", d: "Photos, a number and short facts in tiles", t: { Heading: "Why {brand}", "Tile 1 title": "The main reason", "Tile 2 number": "24 h", "Tile 2 text": "to get an answer", "Tile 3 title": "Another good reason", "Tile 3 text": "One line that explains it.", "Tile 4 title": "Something people love" } },
    stats: { g: "Words and numbers", n: "Numbers that count up", d: "Four numbers that count up as they appear", t: { Eyebrow: "In numbers", "Stat 1 value": "100+", "Stat 1 label": "What this counts", "Stat 2 value": "12", "Stat 2 label": "What this counts", "Stat 3 value": "98%", "Stat 3 label": "What this counts", "Stat 4 value": "24", "Stat 4 label": "What this counts" } },
    "marquee-quotes": { g: "Words and numbers", n: "Moving reviews", d: "Short reviews that drift past", t: { "Quote 1": "“Paste a customer’s words here.”", "Name 1": "Customer name", "Quote 2": "“Keep each one to a sentence.”", "Name 2": "Customer name", "Quote 3": "“Real reviews work best.”", "Name 3": "Customer name", "Quote 4": "“Four or five are enough.”", "Name 4": "Customer name" } },
    "marquee-logos": { g: "Words and numbers", n: "Moving names", d: "Partners, stores or clients in a moving row", t: { "Logo 1": "First name", "Logo 2": "Second name", "Logo 3": "Third name", "Logo 4": "Fourth name", "Logo 5": "Fifth name", "Logo 6": "Sixth name" } },
    "anchor-nav": { g: "Words and numbers", n: "Chapters with links", d: "Links to each part that mark where you are", t: { Label: "On this page", "Link 1": "First part", "Link 2": "Second part", "Link 3": "Third part", "Chapter 1 heading": "First part", "Chapter 1 text": "Write the first part here.", "Chapter 2 heading": "Second part", "Chapter 2 text": "Write the second part here.", "Chapter 3 heading": "Third part", "Chapter 3 text": "Write the third part here." } },
    "header-shrink": { g: "Extras", n: "Header that shrinks", d: "Logo, links and a button; smaller as you scroll", t: { "Header button": "Get in touch" } },
    "scroll-progress": { g: "Extras", n: "Reading bar", d: "A thin line on top that fills as you scroll" },
    "notice-bar": { g: "Extras", n: "Notice bar", d: "A short message people can close", t: { "Notice text": "Write a short notice here, like holiday hours or a cookie message.", "Dismiss button": "Got it" } },
    "back-to-top": { g: "Extras", n: "Back to top", d: "A small button that appears further down", t: { "Back to top": "↑ Top" } },
  };

  /* ---------- a Workshop section in this brand's look ---------- */
  // the Workshop's own color and font names, pointed at the brand's
  const LOOK = `.cb-ws{--tf-font-heading:var(--b-head-f);--tf-font-display:var(--b-head-f);--tf-font-body:var(--b-body-f);--tf-bg:var(--b-bg);--tf-text:var(--b-ink);--tf-ink:var(--b-ink);--tf-muted:color-mix(in srgb,var(--b-ink) 80%,var(--b-bg));--tf-line:color-mix(in srgb,var(--b-ink) 16%,transparent);--tf-accent:var(--b-accent);--tf-brand:var(--b-accent);--tf-radius:8px;--tf-card:color-mix(in srgb,var(--b-ink) 5%,var(--b-bg));font-family:var(--b-body-f)}.cb-ws,.cb-ws *{box-sizing:border-box}`;
  const FIX = {
    "hero-zoom": ".tfx-hz{background:#1d1b1a}.tfx-hz-btn{background:var(--b-accent-fill,var(--b-accent));color:var(--b-on-accent);border-radius:999px;letter-spacing:0;text-transform:none;font-size:1rem;font-weight:600}.tfx-hz-eyebrow{letter-spacing:.02em;text-transform:none;font-size:.95rem}",
    stats: ".tfx-st-eyebrow{color:var(--tf-muted);letter-spacing:.02em;text-transform:none;font-size:.95rem}",
    bento: ".tfx-bn-ink .tfx-bn-p{color:inherit}",
    "header-shrink": ".tfx-hd-logo img{height:40px;width:auto}",
  };
  function cssFor(k, css) {
    return `${LOOK}\n${css.replace(/\{([^{}]*)\}/g, (m, r) => { let o = r;
      if (/background:var\(--tf-(accent|brand)\b/.test(o) && /(^|;)color:/.test(o)) o = o.replace(/(^|;)color:#fff\b/, "$1color:var(--b-on-accent)").replace(/background:var\(--tf-(accent|brand)\b[^)]*\)/, "background:var(--b-accent-fill,var(--b-accent))"); // words on the accent stay readable
      if (!/(^|;)color:/.test(o) && /border:1px solid rgba\(18,17,15/.test(o)) o = o.replace(/background:#fff\b/, "background:var(--tf-card)").replace(/border:1px solid rgba\([^)]*\)/, "border:1px solid var(--tf-line)"); // cards
      if (/font-family:var\(--tf-font-(heading|display)/.test(o)) o = o.replace(/font-weight:400;?/, ""); // the brand's own heading weight
      return `{${o.replace(/background-color|background:rgba\(0,0,0,\.06\)/g, (x) => (x === "background-color" ? x : "background:var(--tf-line)"))}}`; })}\n${FIX[k] || ""}`;
  }
  const T = (h) => { const t = document.createElement("template"); t.innerHTML = h; return t; };
  // photos: the brand's own products where a product photo makes sense, else a marked empty photo
  function make(sec, cid) {
    const v = W.brandVars(cid), t = T(sec.html), c = t.content, s = S[sec.key] || {}, shots = /^(gallery|carousel|photo-story|bento|hotspots)$/.test(sec.key) ? W.photos(cid) : []; let i = 0;
    c.querySelectorAll("img,video").forEach((m) => { const a = m.tagName === "IMG" ? "src" : "poster"; if (!m.getAttribute(a) && a === "poster") return; const lab = m.getAttribute("data-tf-label") || "", p = shots.length ? shots[i++ % shots.length] : null;
      m.setAttribute(a, p ? p.url : W.ph(/hero|video|poster/i.test(lab) ? 1600 : 1200, /hero|video|poster/i.test(lab) ? 1000 : 900, v, /^(before|after)/i.test(lab) ? lab.replace(/ photo/i, "") : /hero|video|poster/i.test(lab) ? " " : "")); // no words on it where a title goes on top
      if (a === "src") { if (/^(before|after)/i.test(lab)) m.setAttribute("alt", lab.split(" ")[0]); else m.setAttribute("alt", p ? p.name : ""); } });
    c.querySelectorAll("[data-tf-label]").forEach((e) => { const w = (s.t || {})[e.getAttribute("data-tf-label")]; if (w && !e.querySelector("img")) e.textContent = w.replace("{brand}", v.name); });
    c.querySelectorAll('.tfx-mq ul[aria-hidden="true"]').forEach((u) => u.remove()); // the second, moving copy is made by its script, so edits never leave an old one behind
    if (sec.key === "header-shrink") { const L = c.querySelector(".tfx-hd-logo"), P = W.pages(cid), N = [...c.querySelectorAll(".tfx-hd-nav a")]; if (v.logo) L.innerHTML = `<img src="${esc(W.absUrl(v.logo))}" alt="${esc(v.name)}">`; else L.textContent = v.name; L.setAttribute("href", (P[0] || [])[1] || "#top");
      const D = P.length > 1 ? P : [["Home", "#top"], ["About", "#about"], ["Contact", "#contact"]]; N.forEach((a, n) => { if (!D[n]) return a.remove(); a.textContent = D[n][0]; a.setAttribute("href", D[n][1]); }); }
    if (sec.key === "back-to-top") c.firstElementChild.setAttribute("href", "#top");
    // ids stay unique when a section is added twice
    const end = "-" + W.uid("").slice(-5); c.querySelectorAll("[id]").forEach((e) => { const was = e.id; e.id = was + end; c.querySelectorAll(`[href="#${was}"],[for="${was}"],[aria-controls="${was}"],[aria-labelledby="${was}"]`).forEach((x) => ["href", "for", "aria-controls", "aria-labelledby"].forEach((a) => { if (x.getAttribute(a) === (a === "href" ? "#" : "") + was) x.setAttribute(a, (a === "href" ? "#" : "") + e.id); })); });
    let root = c.children.length === 1 ? c.firstElementChild : null; if (!root) { root = document.createElement("div"); root.append(...c.childNodes); c.append(root); }
    root.classList.add("cb-ws"); root.setAttribute("data-ws", sec.key);
    return { name: s.n || sec.name, html: root.outerHTML, css: cssFor(sec.key, sec.css), js: pack.runtimes.filter((r) => root.matches(r.test) || root.querySelector(r.test)).map((r) => ({ k: r.key, js: r.js })) };
  }

  /* ---------- its picture ---------- */
  const LINES = "flex:1 0 auto;box-sizing:border-box;width:76%;margin:2.25rem auto;opacity:.13;background:repeating-linear-gradient(to bottom,currentColor 0 11px,transparent 11px 30px)";
  function card(sec, m, cid, still) { const g = sec.stage || {}, v = W.brandVars(cid);
    return `<!DOCTYPE html><html${still ? ' class="tf-still"' : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${W.pageHead(v)}<style>${m.css}
html{height:100%;overflow:hidden!important}body{min-height:100%;display:flex;flex-direction:column;justify-content:${g.page ? "flex-start" : "safe center"}}body>*{flex:none}${still ? "html.tf-still *{animation:none!important}video::-webkit-media-controls{display:none!important}" : ""}${g.css || ""}${(still ? g.still : g.live) || ""}</style></head><body>${m.html}${g.page ? `<div style="${LINES};height:${still ? "12rem" : "1900px"}"></div>` : ""}${still ? "" : m.js.map((j) => `<script>${j.js.replace(/<\/script/gi, "<\\/script")}<\/script>`).join("") + `<script>(()=>{let t0=0;const room=()=>document.documentElement.scrollHeight-innerHeight;requestAnimationFrame(function f(t){t0=t0||t;const m=room(),d=Math.max(2600,m*3.2),k=Math.max(0,t-t0-500)/d;if(m>24)scrollTo(0,m*(.5-.5*Math.cos(Math.PI*k)));requestAnimationFrame(f)})})()<\/script>`}</body></html>`; }

  let pack = null, asked = null, drawnFor = "", going = 0; const wait = [];
  const next = () => { while (going < 3 && wait.length) { going++; wait.shift()(() => { going--; next(); }); } };
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)");
  const eye = window.IntersectionObserver ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && e.target.__draw) { eye.unobserve(e.target); wait.push(e.target.__draw); next(); } }), { rootMargin: "200px" }) : null;
  // still: no scripts at all. moving: only while it's pointed at or focused
  function frame(p, html, w, play, done) { const f = document.createElement("iframe"); f.title = ""; f.tabIndex = -1; f.setAttribute("aria-hidden", "true"); f.setAttribute("sandbox", play ? "allow-scripts" : "allow-same-origin"); f.style.cssText = `width:${w}px;height:${Math.round(w / 1.6)}px;max-width:none!important;min-width:0;transform:scale(${p.clientWidth / w});opacity:0`;
    let over = false; const end = () => { if (over) return; over = true; f.style.opacity = 1; done && done(f); }; f.onload = end; setTimeout(end, 6000); f.srcdoc = html; p.append(f); return f; }
  // sec: a Workshop section, or anything with { key, n, d, stage, make, add } (js/cb-wscode.js shows the team library this way)
  function tile(sec, cid) { const m = sec.make ? sec.make(cid) : make(sec, cid), s = S[sec.key] || sec, w = (sec.stage || {}).w || 1000, el = document.createElement("div"); el.className = "wsc"; el.dataset.k = sec.key;
    el.innerHTML = `<div class="wsc-p" aria-hidden="true"></div><b>${esc(s.n)}</b><small>${esc(s.d)}</small><button type="button" aria-label="${esc("Add " + s.n)}"></button>`;
    const p = el.firstChild, b = el.lastChild; p.__draw = (free) => { if (!p.isConnected) return free(); frame(p, card(sec, m, cid, true), w, false, free); };
    let t = 0, live = null; const stop = () => { clearTimeout(t); if (live) { live.remove(); live = null; } }, play = () => { stop(); if (calm && calm.matches) return; t = setTimeout(() => { if (p.isConnected) live = frame(p, card(sec, m, cid, false), w, true); }, 300); };
    el.onpointerenter = (e) => { if (e.pointerType === "mouse") play(); }; el.onpointerleave = stop; b.onfocus = () => { if (b.matches(":focus-visible")) play(); }; b.onblur = stop;
    b.onclick = () => { stop(); if (!W.site) return; if (sec.add) return sec.add(); const x = make(sec, W.site.clientId); W.addBlock(x.html, x.css, x.name, x.js, /* a header belongs on top */ sec.key === "header-shrink" ? 0 : null); W.closeSheets(); };
    if (eye) eye.observe(p); else { wait.push(p.__draw); next(); } return el; }

  function draw() { if (!pack) return; const cid = W.site ? W.site.clientId : "", key = JSON.stringify([cid, W.brandVars(cid), W.photos(cid).slice(0, 6)]); if (key === drawnFor && box.querySelector(".wsc")) return; drawnFor = key; box.querySelectorAll(".wsc-p").forEach((p) => { if (eye) eye.unobserve(p); });
    box.innerHTML = '<h2>From the Workshop</h2><p class="note">In this brand’s colors and fonts. Point at one to see it move, tap to add it.</p>';
    const have = new Map(pack.sections.map((x) => [x.key, x])), groups = new Map(); for (const [k, s] of Object.entries(S)) if (have.has(k)) { if (!groups.has(s.g)) groups.set(s.g, []); groups.get(s.g).push(have.get(k)); }
    for (const [g, L] of groups) { const h = document.createElement("h3"); h.textContent = g; const G = document.createElement("div"); G.className = "wsg"; L.forEach((x) => G.append(tile(x, cid))); box.append(h, G); } }
  const trouble = () => { box.innerHTML = '<h2>From the Workshop</h2><p class="note">The Workshop isn’t answering, so its sections can’t be shown right now. Everything else here works. <button type="button" class="lnk">Try again</button></p>'; box.querySelector("button").onclick = () => { asked = null; open(); }; };
  async function open() { if (document.getElementById("libv").hidden || !box.isConnected) return; if (pack) return draw(); if (asked) return; asked = true; box.innerHTML = '<h2>From the Workshop</h2><p class="note">Loading its sections…</p>';
    try { const r = await fetch("/workshop/api/web-builder/sections", { headers: { "x-workshop-brand": W.norm(W.site ? W.site.clientId : "") } }); if (r.status === 404) { box.innerHTML = ""; return; } // a Workshop from before it could share them
      if (!r.ok) throw new Error(r.status); const p = await r.json(); if (!p || !Array.isArray(p.sections) || !Array.isArray(p.runtimes)) throw new Error("not sections"); pack = p; draw(); } catch (e) { trouble(); } }
  addEventListener("resize", () => { clearTimeout(open.t); open.t = setTimeout(() => document.querySelectorAll(".wsc-p").forEach((p) => p.querySelectorAll("iframe").forEach((f) => { f.style.transform = `scale(${p.clientWidth / parseFloat(f.style.width)})`; })), 150); });

  const css = document.createElement("style");
  css.textContent = `#wsv h3{font:600 12px Inter,system-ui,sans-serif;color:var(--n5);margin:14px 12px 6px}#wsv>.note{padding:0 12px;margin:2px 0 0}.wsg{display:grid;gap:10px;padding:0 12px}
.wsc{position:relative;border:1px solid var(--n2);border-radius:10px;overflow:hidden;display:grid;align-content:start;padding-bottom:9px;background:var(--n0)}.wsc:hover{border-color:var(--n3);background:var(--n1)}
.wsc-p{position:relative;aspect-ratio:1.6;overflow:hidden;background:var(--n1);border-bottom:1px solid var(--n2);margin-bottom:7px}.wsc-p iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;pointer-events:none;transition:opacity .2s;background:#fff;max-width:none}
.wsc b{font-size:13.5px;padding:0 10px}.wsc small{font-size:12px;line-height:1.35;color:#6b6b67;padding:0 10px}.wsc button{all:unset;position:absolute;inset:0;cursor:pointer;border-radius:10px}.wsc button:focus-visible{outline-offset:-2px!important}
@media(max-width:900px){.wsg{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}}`;
  document.head.append(css);
  document.addEventListener("cb-site-open", () => setTimeout(open, 0)); document.addEventListener("cb-tab", (e) => { if (e.detail === "add") open(); });
  window.cbWsSections = { LOOK, tile, list: () => Object.keys(S), make: (k, cid) => make(pack.sections.find((x) => x.key === k), cid), card: (k, cid, still) => { const s = pack.sections.find((x) => x.key === k); return card(s, make(s, cid), cid, still); }, open };
  open();
})();
