/* Claude Design → template layers. Loaded by desk/templates.html, which owns T, api, cid, uid, loadImg,
   render, paintBoxes, paintProps, SIZES. Claude Design exports a design as standalone HTML (or a .zip of the
   HTML and its pictures). We open that page in a sealed frame (scripts run, but it can't reach this site),
   measure every piece, and rebuild it as our own layers:
     text            → text layers (font, size, weight, colour, alignment, line height, letter spacing, case)
     boxes           → shape layers (fill, outline, corner radius, opacity); linear gradients kept
     img / bg images → image layers you can replace;  inline SVG / canvas → small SVG / picture layers
     flex boxes      → groups with auto layout (direction, gap, padding, alignment), like the Figma import
   Nothing becomes a flat background. A deck (several slides) asks which slide to bring in. */
(function () {
  /* ---------- ZIP (stored or deflate) ---------- */
  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), out = {};
    let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("That .zip file can't be read.");
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (name.endsWith("/") || /(^|\/)(__MACOSX|\.DS_Store)/.test(name)) continue;
      const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true); out[name] = { method, data: u8.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + csize) };
    }
    const get = async (name) => { const f = out[name]; if (!f) return null; if (f.method === 0) return f.data; if (f.method !== 8) throw new Error("Unsupported compression in " + name);
      return new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); };
    return { names: Object.keys(out), get };
  }
  const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", css: "text/css", js: "text/javascript", json: "application/json" };
  const dataURL = (u8, type) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(new Blob([u8], { type })); });
  // a .zip export: the HTML plus its files. Inline every file it points at, so the page is whole on its own.
  async function fromZip(buf) {
    const z = await unzip(buf), htmls = z.names.filter((n) => /\.html?$/i.test(n)).sort((a, b) => (/index\.html?$/i.test(b) - /index\.html?$/i.test(a)) || a.split("/").length - b.split("/").length);
    if (!htmls.length) throw new Error("There's no HTML page in that .zip. In Claude Design, use Export, then Download as .zip or Standalone HTML.");
    const main = htmls[0], dir = main.includes("/") ? main.slice(0, main.lastIndexOf("/") + 1) : "";
    let html = new TextDecoder().decode(await z.get(main));
    const cache = {}, resolve = (ref, base = dir) => { const parts = (base + ref.replace(/^\.\//, "")).split("/"), o = []; for (const s of parts) s === ".." ? o.pop() : o.push(s); return o.join("/"); };
    const inline = async (ref, base) => { if (/^(data:|https?:|\/\/|#|mailto:)/i.test(ref)) return null; const key = resolve(decodeURIComponent(ref.split(/[?#]/)[0]), base);
      if (!(key in cache)) { const d = await z.get(key); cache[key] = d ? (/\.(css|js)$/i.test(key) ? { text: new TextDecoder().decode(d) } : { url: await dataURL(d, MIME[(key.split(".").pop() || "").toLowerCase()] || "application/octet-stream") }) : null; }
      return cache[key]; };
    const swap = async (s, re, fn) => { const ms = [...s.matchAll(re)], rep = await Promise.all(ms.map(fn)); let i = 0; return s.replace(re, () => rep[i++]); };
    const cssUrls = (css, base) => swap(css, /url\(\s*(['"]?)([^'")]+)\1\s*\)/g, async (m) => { const f = await inline(m[2], base); return f && f.url ? `url("${f.url}")` : m[0]; });
    html = await swap(html, /<link\b[^>]*rel=["']?stylesheet[^>]*>/gi, async (m) => { const h = (m[0].match(/href=["']([^"']+)/i) || [])[1]; const f = h && await inline(h); return f && f.text ? `<style>${await cssUrls(f.text, resolve(h).replace(/[^/]*$/, ""))}</style>` : m[0]; });
    html = await swap(html, /<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, async (m) => { const f = await inline(m[2]); return f && f.text ? `<script${m[1]}${m[3]}>${f.text.replace(/<\/script/gi, "<\\/script")}</script>` : m[0]; });
    html = await swap(html, /\b(src|href|poster)=(["'])([^"']+)\2/gi, async (m) => { const f = await inline(m[3]); return f && f.url ? `${m[1]}=${m[2]}${f.url}${m[2]}` : m[0]; });
    html = await cssUrls(html);
    return html;
  }

  /* ---------- the measuring script, run inside the sealed frame ---------- */
  const PROBE = `(${function () {
    const INL = /^(SPAN|B|STRONG|I|EM|U|A|SMALL|MARK|SUB|SUP|CODE|BR|LABEL|ABBR|S|DEL|INS|Q|CITE|TIME|WBR)$/;
    const vis = (el, s) => s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.01;
    const px = (v) => parseFloat(v) || 0, R = (r) => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
    const bgOf = (s) => (s.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) ? s.backgroundColor : null;
    async function toData(src) { try { if (/^data:/.test(src)) return src; const b = await (await fetch(src)).blob(); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch (e) { return src; } }
    function textStyle(el, s) { return { font: s.fontFamily, size: px(s.fontSize), weight: +s.fontWeight || 400, italic: s.fontStyle === "italic", color: s.color, align: s.textAlign, lh: s.lineHeight, ls: s.letterSpacing, tt: s.textTransform, deco: s.textDecorationLine }; }
    // a run of text: its words, and the first inline piece styled differently (becomes the box's accent style)
    function textOf(el, base) { let alt = null, out = "";
      const walk = (n) => { for (const c of n.childNodes) {
        if (c.nodeType === 3) out += c.textContent;
        else if (c.nodeType === 1) { if (c.tagName === "BR") { out += "\n"; continue; } const cs = getComputedStyle(c); if (!vis(c, cs)) continue;
          const st = textStyle(c, cs), diff = st.color !== base.color || st.italic !== base.italic || Math.abs(st.weight - base.weight) >= 200 || st.font !== base.font;
          if (diff && (!alt || JSON.stringify(alt) === JSON.stringify(st))) { alt = st; out += "*"; walk(c); out += "*"; } else walk(c); } } };
      walk(el); return { text: out.replace(/[ \t\r\f]+/g, " ").replace(/ *\n */g, "\n").replace(/\*\s*\*/g, " ").trim(), alt }; }
    async function node(el, depth) {
      const s = getComputedStyle(el); if (!vis(el, s) || depth > 40) return null;
      const r = el.getBoundingClientRect(); if (r.width < 0.5 && r.height < 0.5 && s.display !== "contents") return null;
      const o = { tag: el.tagName, name: el.getAttribute("aria-label") || el.getAttribute("data-name") || el.id || (el.className && typeof el.className === "string" ? el.className.split(/\s+/)[0] : "") || "", r: R(r), op: +s.opacity, rot: s.transform && s.transform !== "none" ? s.transform : null };
      o.bg = bgOf(s); o.grad = /gradient\(/.test(s.backgroundImage) ? s.backgroundImage : null;
      const bu = (s.backgroundImage.match(/url\(["']?([^"')]+)/) || [])[1]; if (bu) { o.bgImg = await toData(bu); o.bgSize = s.backgroundSize; }
      o.border = px(s.borderTopWidth) && s.borderTopStyle !== "none" ? { w: px(s.borderTopWidth), c: s.borderTopColor } : null;
      o.rad = px(s.borderTopLeftRadius); o.radPct = /%/.test(s.borderTopLeftRadius) ? px(s.borderTopLeftRadius) : 0; o.shadow = s.boxShadow !== "none" ? s.boxShadow : null; o.clip = s.overflow === "hidden";
      if (el.tagName === "IMG") { o.img = await toData(el.currentSrc || el.src); o.fit = s.objectFit; return o; }
      if (el.tagName === "VIDEO") { o.img = el.poster ? await toData(el.poster) : null; o.fit = s.objectFit; return o; }
      if (el.tagName === "CANVAS") { try { o.img = el.toDataURL("image/png"); } catch (e) {} return o; }
      if (el.tagName === "svg" || el.tagName === "SVG") { const c = el.cloneNode(true); c.setAttribute("xmlns", "http://www.w3.org/2000/svg"); c.setAttribute("width", r.width); c.setAttribute("height", r.height); if (!c.getAttribute("viewBox")) c.setAttribute("viewBox", "0 0 " + r.width + " " + r.height); c.setAttribute("color", s.color);
        // currentColor and CSS-styled fills: write the computed colours on each shape
        const live = [el, ...el.querySelectorAll("*")], copy = [c, ...c.querySelectorAll("*")]; live.forEach((n, i) => { const cs = getComputedStyle(n), d = copy[i]; if (!d || !d.setAttribute) return; if (cs.fill && cs.fill !== "none" && !/url\(/.test(cs.fill)) d.setAttribute("fill", cs.fill); else if (cs.fill === "none") d.setAttribute("fill", "none"); if (cs.stroke && cs.stroke !== "none" && !/url\(/.test(cs.stroke)) { d.setAttribute("stroke", cs.stroke); d.setAttribute("stroke-width", cs.strokeWidth); } });
        o.svg = new XMLSerializer().serializeToString(c); return o; }
      if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) && el.tagName !== "BUTTON") { const t = el.value || el.placeholder || ""; if (t) { o.text = { text: t, alt: null, ...textStyle(el, s), r: R(r) }; } return o; }
      const kids = [...el.childNodes], hasText = kids.some((c) => c.nodeType === 3 && c.textContent.trim()), onlyInline = [...el.children].every((c) => INL.test(c.tagName) && !c.querySelector("img,svg,canvas,video"));
      if (hasText || (el.children.length && onlyInline && el.textContent.trim())) {
        if (onlyInline) { const base = textStyle(el, s), t = textOf(el, base), rg = document.createRange(); rg.selectNodeContents(el); const tr = rg.getBoundingClientRect();
          const pl = px(s.paddingLeft) + px(s.borderLeftWidth), pr = px(s.paddingRight) + px(s.borderRightWidth);
          if (t.text) o.text = { ...base, ...t, r: { x: r.left + pl + scrollX, y: tr.top + scrollY, w: Math.max(tr.width, r.width - pl - pr), h: tr.height } };
          return o; }
        // text mixed with blocks: each loose run of words becomes its own small text node
        o.kids = []; for (const c of kids) { if (c.nodeType === 3 && c.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(c); const tr = rg.getBoundingClientRect(); o.kids.push({ tag: "#text", r: R(tr), op: 1, text: { ...textStyle(el, s), text: c.textContent.replace(/\s+/g, " ").trim(), alt: null, r: R(tr) } }); }
          else if (c.nodeType === 1) { const k = await node(c, depth + 1); if (k) o.kids.push(k); } }
        return o; }
      if (s.display === "flex" || s.display === "inline-flex") o.flex = { dir: s.flexDirection, gap: px(s.columnGap) || px(s.rowGap) || px(s.gap), rowGap: px(s.rowGap), wrap: s.flexWrap !== "nowrap", justify: s.justifyContent, align: s.alignItems, pad: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(px) };
      o.kids = []; for (const c of el.children) { const k = await node(c, depth + 1); if (k) o.kids.push(k); }
      // ::before / ::after with their own fill (decorative bars, dots)
      for (const p of ["::before", "::after"]) { const ps = getComputedStyle(el, p); if (ps.content === "none" || ps.display === "none") continue; const bg = bgOf(ps); if (!bg || !(px(ps.width) && px(ps.height))) continue;
        o.kids[p === "::before" ? "unshift" : "push"]({ tag: "pseudo", name: "decoration", r: { x: r.left + scrollX + (ps.position === "absolute" ? px(ps.left) : 0), y: r.top + scrollY + (ps.position === "absolute" ? px(ps.top) : 0), w: px(ps.width), h: px(ps.height) }, op: +ps.opacity, bg, rad: px(ps.borderTopLeftRadius), kids: [] }); }
      return o; }
    // the design itself: a deck's slides, a single artboard, or the whole page
    function pages() { const b = document.body, all = [...b.querySelectorAll("section, [class*=slide], [class*=artboard], [class*=page], [data-slide], [data-page], main > div, body > div")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 200 && r.height > 200; });
      const sig = (e) => { const r = e.getBoundingClientRect(); return Math.round(r.width) + "x" + Math.round(r.height); }, groups = {};
      for (const e of all) { if (all.some((o) => o !== e && o.contains(e) && sig(o) === sig(e))) continue; (groups[sig(e) + "|" + (e.parentElement ? [...e.parentElement.children].indexOf(e) >= 0 && e.parentElement.tagName : "")] ||= []).push(e); }
      const deck = Object.values(groups).filter((g) => g.length >= 2 && g.every((e) => e.parentElement === g[0].parentElement)).sort((a, b) => b.length - a.length)[0];
      if (deck) return deck;
      const kids = [...b.children].filter((e) => { const s = getComputedStyle(e); return vis(e, s) && !/^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE)$/.test(e.tagName); });
      if (kids.length === 1) { const r = kids[0].getBoundingClientRect(); const W = document.documentElement.scrollWidth; if (r.width < W * 0.98 && r.width > 100 && r.height > 100) return kids; }
      return [b]; }
    async function go() {
      try { if (document.fonts) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]); } catch (e) {}
      await new Promise((r) => setTimeout(r, 500));
      document.querySelectorAll("*").forEach((e) => { e.style.animation = "none"; e.style.transition = "none"; });
      const P = pages(), want = +(window.__cdPage || 0), el = P[Math.min(want, P.length - 1)];
      const fams = new Set(); for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) if (r.type === 5) fams.add(r.style.getPropertyValue("font-family").replace(/["']/g, "").trim()); } catch (e) {} }
      const links = [...document.querySelectorAll('link[href*="fonts.googleapis"]')].map((l) => l.href);
      const pageBg = bgOf(getComputedStyle(el)) || bgOf(getComputedStyle(document.body)) || bgOf(getComputedStyle(document.documentElement));
      const root = await node(el, 0); const r = el.getBoundingClientRect();
      if (el === document.body) { root.r = { x: 0, y: 0, w: document.documentElement.scrollWidth, h: Math.max(document.documentElement.scrollHeight, r.height) }; }
      const sc = el.offsetWidth ? r.width / el.offsetWidth : 1;
      parent.postMessage({ cd: true, root, sc, pages: P.length, pageBg, title: document.title, links, fams: [...fams] }, "*"); }
    if (document.readyState === "complete") go(); else addEventListener("load", go);
  }})();`;

  function measure(html, page, width) {
    return new Promise((res, rej) => {
      const fr = document.createElement("iframe"); fr.setAttribute("sandbox", "allow-scripts"); fr.style.cssText = `position:fixed;left:-${width + 200}px;top:0;width:${width}px;height:${Math.round(width * 1.25)}px;border:0;opacity:0;pointer-events:none`;
      const doc = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `<script>window.__cdPage=${page};${PROBE}<\/script></body>`) : html + `<script>window.__cdPage=${page};${PROBE}<\/script>`;
      const done = (f) => { clearTimeout(t); removeEventListener("message", on); fr.remove(); f(); };
      const on = (e) => { if (e.source !== fr.contentWindow || !e.data || !e.data.cd) return; done(() => res(e.data)); };
      const t = setTimeout(() => done(() => rej(new Error("The page took too long to open. Try the Standalone HTML export."))), 30000);
      addEventListener("message", on); fr.srcdoc = doc; document.body.append(fr);
    });
  }

  /* ---------- CSS values → ours ---------- */
  const hex = (c) => { const m = String(c || "").match(/rgba?\(([^)]+)\)/); if (!m) return /^#/.test(c) ? c : null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return "#" + v.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, "0")).join(""); };
  const alpha = (c) => { const m = String(c || "").match(/rgba\(([^)]+)\)/); if (!m) return 1; const v = m[1].split(/[\s,/]+/).filter(Boolean); return v.length > 3 ? +v[3] : 1; };
  const fam = (f) => (f || "").split(",").map((x) => x.replace(/["']/g, "").trim()).find((x) => x && !/^(system-ui|-apple-system|BlinkMacSystemFont|ui-sans-serif|ui-serif|sans-serif|serif|monospace|inherit)$/i.test(x)) || "";
  function gradient(css) { // linear-gradient(angle, colour stop, …) → { type, angle, stops:[{c,p}] }
    const m = css.match(/linear-gradient\((.*)\)/); if (!m) return null; const parts = m[1].split(/,(?![^(]*\))/).map((s) => s.trim()); let ang = 180;
    if (/deg|turn|^to /.test(parts[0])) { const a = parts.shift(); ang = /deg/.test(a) ? parseFloat(a) : /turn/.test(a) ? parseFloat(a) * 360 : ({ "to top": 0, "to right": 90, "to bottom": 180, "to left": 270, "to top right": 45, "to bottom right": 135, "to bottom left": 225, "to top left": 315 })[a] ?? 180; }
    const stops = parts.map((p, i) => { const c = (p.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}|[a-z]+/i) || [])[0], q = parseFloat((p.match(/([\d.]+)%/) || [])[1]); return { c: hex(c) || c, p: isNaN(q) ? Math.round(i / Math.max(1, parts.length - 1) * 100) : q }; }).filter((s) => s.c);
    return stops.length >= 2 ? { type: "linear", angle: ang, stops } : null; }

  async function claudeDesignImport(file, opts = {}) {
    if (!T) throw new Error("Open a template first.");
    const st = document.querySelector("#st"), say = (t) => { if (st) st.textContent = t; };
    say("Opening the Claude Design export…");
    const buf = await file.arrayBuffer(), isZip = new Uint8Array(buf, 0, 2)[0] === 0x50 && new Uint8Array(buf, 0, 2)[1] === 0x4b;
    const html = isZip ? await fromZip(buf) : new TextDecoder().decode(buf);
    if (!/<(html|body|div|section|svg)\b/i.test(html)) throw new Error("That file isn't a Claude Design page. In Claude Design, use Export, then Standalone HTML or Download as .zip.");
    const width = T.w || 1080;
    let D = await measure(html, 0, width);
    if (D.pages > 1) { const a = typeof cbAsk === "function" ? await cbAsk(`This design has ${D.pages} slides. Which one should come in? (1 to ${D.pages})`, { value: "1", ok: "Import" }) : "1"; if (a == null) return 0;
      const n = Math.max(1, Math.min(D.pages, parseInt(a, 10) || 1)); if (n > 1) D = await measure(html, n - 1, width); }
    const FB = D.root.r, empty = !(T.boxes || []).filter((b) => !b.frame).length;
    if (empty) { const ratio = FB.w / FB.h, best = (window.SIZES || SIZES).map(([v]) => v.split("x").map(Number)).filter((s) => s[0] && s[1]).sort((a, b) => Math.abs(a[0] / a[1] - ratio) - Math.abs(b[0] / b[1] - ratio))[0]; if (best) { T.w = best[0]; T.h = best[1]; } }
    const W = T.w, H = T.h, k = Math.min(W / FB.w, H / FB.h), ox = (W - FB.w * k) / 2, oy = (H - FB.h * k) / 2;
    const ks = k * (D.sc || 1); // CSS lengths: the viewer may show the design scaled
    const geo = (r) => ({ x: ((r.x - FB.x) * k + ox) / W, y: ((r.y - FB.y) * k + oy) / H, w: Math.max(1, r.w * k) / W, h: Math.max(1, r.h * k) / H });
    const inside = (r) => r.x + r.w > FB.x - 1 && r.y + r.h > FB.y - 1 && r.x < FB.x + FB.w + 1 && r.y < FB.y + FB.h + 1;
    const rad = (n) => { const m = Math.min(n.r.w, n.r.h) / 2 || 1; return n.radPct >= 50 ? 1 : Math.min(1, (n.rad || 0) * (D.sc || 1) / m); };
    const out = [], L = { ...(T.layouts || {}) }, G = { ...(T.groups || {}) }, pics = [], fonts = new Set(), top = "g" + uid();
    G[top] = (D.title || file.name.replace(/\.\w+$/, "") || "Claude Design").slice(0, 40);
    if (D.pageBg) T.fill = hex(D.pageBg);
    const label = (n, d) => (String(n.name || "").replace(/[-_]+/g, " ").trim() || d).slice(0, 40);
    const add = (b, g, op) => { if (g) b.group = g; if (op < 0.99) b.opacity = Math.round(op * 100) / 100; out.push(b); return b; };
    const textBox = (t, g, op, name) => { const f = fam(t.font); if (f) fonts.add(f); const al = { start: "left", left: "left", center: "center", right: "right", end: "right", justify: "justify", "-webkit-center": "center" }[t.align] || "left";
      const b = { id: uid(), type: "text", label: (name || t.text.split("\n")[0]).slice(0, 40), fixed: true, ph: t.text, sample: t.text, ...geo(t.r), font: f || "body", size: Math.max(6, Math.round(t.size * ks)), weight: t.weight, color: hex(t.color) || "#14110f", align: al };
      if (t.italic) b.italic = true; if (parseFloat(t.lh)) b.lhPx = Math.round(parseFloat(t.lh) * ks); if (parseFloat(t.ls)) b.ls = Math.round(parseFloat(t.ls) / t.size * 1000) / 10;
      if (t.tt === "uppercase") b.case = "upper"; else if (t.tt === "lowercase") b.case = "lower"; else if (t.tt === "capitalize") b.case = "title";
      if (alpha(t.color) < 1) b.opacity = Math.round(alpha(t.color) * op * 100) / 100;
      if (t.alt) { const A = {}; if (t.alt.italic !== t.italic) A.italic = t.alt.italic; else A.italic = false; if (t.alt.color !== t.color) A.color = hex(t.alt.color); if (t.alt.weight !== t.weight) A.weight = t.alt.weight; const af = fam(t.alt.font); if (af && af !== f) { A.font = af; fonts.add(af); } b.alt = A; }
      else b.ph = b.sample = t.text.replace(/\*/g, "");
      return add(b, g, op && op < 1 ? op : 1); };
    const walk = (n, g, op, inFlex) => {
      if (!inside(n.r) && !n.kids) return; const o = op * (n.op ?? 1);
      if (n.tag === "#text") return textBox(n.text, g, o);
      // the box itself: fill, gradient, outline
      const deco = n.bg || n.grad || n.border; let gg = g;
      const kids = (n.kids || []).filter((c) => c.text || c.kids && c.kids.length || c.bg || c.grad || c.border || c.img || c.svg || c.bgImg);
      if (n.flex && kids.length >= 2) { gg = "g" + uid(); const v = /column/.test(n.flex.dir), J = { "flex-start": "start", start: "start", normal: "start", center: "center", "flex-end": "end", end: "end", "space-between": "between", "space-around": "between", "space-evenly": "between" }, A = { "flex-start": "start", start: "start", normal: "start", stretch: "start", center: "center", "flex-end": "end", end: "end", baseline: "end" };
        const p = n.flex.pad.map((x) => Math.round(x * ks)), lay = { dir: v ? "v" : "h", gap: Math.round(n.flex.gap * ks), justify: J[n.flex.justify] || "start", align: A[n.flex.align] || "start", ...(g ? { parent: g } : {}) };
        if (p.every((x) => x === p[0])) lay.pad = p[0]; else { lay.padSep = true; lay.pad = p[0]; [lay.padT, lay.padR, lay.padB, lay.padL] = p; }
        if (n.flex.wrap) { lay.wrap = true; lay.rowGap = Math.round((n.flex.rowGap || n.flex.gap) * ks); } if (n.clip) lay.clip = true;
        L[gg] = lay; G[gg] = label(n, v ? "Column" : "Row"); }
      else if (kids.length >= 2 && g) { gg = "g" + uid(); G[gg] = label(n, "Group"); if (inFlex) L[gg] = { free: true, parent: g }; }
      const isPage = n === D.root;
      if (deco && !isPage) { const b = { id: uid(), type: "shape", shape: "rect", label: label(n, "Box"), ...geo(n.r), fill: n.bg ? hex(n.bg) : "none", stroke: n.border ? hex(n.border.c) : "none", sw: n.border ? Math.max(1, Math.round(n.border.w * ks)) : 0, r: rad(n) };
        if (n.grad) { const gr = gradient(n.grad); if (gr) { b.fillGrad = gr; if (b.fill === "none") b.fill = gr.stops[0].c; } }
        if (b.fill === "none" && b.stroke === "none") b.fill = "#cccccc";
        if (gg !== g && L[gg] && !L[gg].free) b.frame = true; if (alpha(n.bg) < 1 && n.bg) b.opacity = alpha(n.bg);
        add(b, gg, o * (b.opacity || 1)); }
      else if (isPage && n.grad) { const gr = gradient(n.grad); if (gr) T.fillGrad = gr; }
      if (n.bgImg && !isPage) pics.push(add({ id: uid(), type: "image", label: label(n, "Picture"), ...geo(n.r), fit: /contain/.test(n.bgSize || "") ? "contain" : "cover", _src: n.bgImg }, gg, o));
      else if (n.bgImg && isPage) pics.push(add({ id: uid(), type: "image", label: "Background picture", ...geo(n.r), fit: "cover", _src: n.bgImg }, gg, o));
      if (n.img) pics.push(add({ id: uid(), type: "image", label: label(n, "Picture"), ...geo(n.r), fit: n.fit === "contain" ? "contain" : "cover", _src: n.img }, gg, o));
      if (n.svg) pics.push(add({ id: uid(), type: "image", label: label(n, "Icon"), ...geo(n.r), fit: "contain", _svg: n.svg }, gg, o));
      if (n.text) textBox(n.text, gg, o, n.tag === "BUTTON" ? label(n, "Button") : "");
      for (const c of n.kids || []) walk(c, gg, o, !!(n.flex && gg !== g));
    };
    walk(D.root, top, 1, false);
    let i = 0; for (const b of pics) { i++; say(`Bringing in picture ${i} of ${pics.length}…`);
      try { let blob; if (b._svg) blob = new Blob([b._svg], { type: "image/svg+xml" }); else if (/^data:/.test(b._src)) blob = await (await fetch(b._src)).blob(); else blob = null;
        if (blob) { const up = await api("upload?client=" + encodeURIComponent(cid) + "&nodrive=1", { method: "POST", headers: { "content-type": blob.type || "image/png" }, body: blob }); b.url = up.url; } else b.url = b._src;
        Object.defineProperty(b, "img", { value: await loadImg(b.url), writable: true, enumerable: false, configurable: true }); } catch (x) { b.url = b.url || ""; }
      delete b._svg; delete b._src; }
    const kept = out;
    const fs = [...fonts].filter((f) => !/^(Arial|Helvetica|Georgia|Times|Times New Roman|Courier|Verdana)$/i.test(f)); if (fs.length && typeof cbLoadBrandFonts === "function") try { await cbLoadBrandFonts({ fonts: fs.map((n) => ({ name: n })) }); } catch (x) {}
    T.boxes = [...(T.boxes || []), ...kept]; T.layouts = L; T.groups = G; dirty = true;
    const nt = kept.filter((b) => b.type === "text").length, ns = kept.filter((b) => b.type === "shape").length, ni = kept.filter((b) => b.type === "image").length, nl = Object.values(L).filter((o) => o && !o.free).length;
    say(`Brought in ${kept.length} layers from Claude Design: ${nt} text, ${ns} shapes, ${ni} pictures${nl ? `, ${nl} auto layouts` : ""}. Save to keep it.`);
    render(); if (typeof paintBoxes === "function") paintBoxes(); if (typeof paintProps === "function") paintProps();
    return kept.length; }

  window.cbClaudeDesignImport = claudeDesignImport;
  window.cbClaudeDesignMeasure = measure; window.cbClaudeDesignZip = fromZip; // for tests
})();
