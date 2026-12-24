/* Web builder: code sections. The Add panel's Code group starts a new one or takes one from the Workshop's team library (shared by everyone
   in the studio), and "Edit code" opens any block's HTML, CSS and JavaScript in a small window over the page, with a working preview,
   the errors it reports, and plain-word checks. What's typed lands on the page as you go, and Undo covers it.
   A block's own JavaScript is kept beside the scripts Workshop sections use (block.js) and runs once per copy, with root set to that copy.
   Uses window.__wbHost (desk/builder.html), window.cbWs (js/cb-ws.js) and window.cbWsSections (js/cb-wssections.js). */
(function () {
  /* ---------- plain pieces, no page needed (tests/code-sections.test.mjs) ---------- */
  const wrapJs = (id, src) => `document.querySelectorAll('[data-cbc="${id}"]').forEach(function (root) {\n${src}\n});`;
  const ownJs = (b) => (Array.isArray(b.js) ? b.js : []).find((j) => typeof j.src === "string") || null;
  // CSS with everything that's allowed to hide taken out (motion that only runs where it's welcome, keyframes), so what's left is the page at rest
  function atRest(css) { let s = String(css || "").replace(/\/\*[\s\S]*?\*\//g, ""); const re = /@media[^{]*prefers-reduced-motion\s*:\s*no-preference[^{]*\{|@supports[^{]*animation-timeline[^{]*\{|@(-webkit-)?keyframes[^{]*\{/i;
    for (let m, n = 0; n < 60 && (m = re.exec(s)); n++) { let d = 1, k = m.index + m[0].length; while (k < s.length && d) { if (s[k] === "{") d++; else if (s[k] === "}") d--; k++; } s = s.slice(0, m.index) + s.slice(k); } return s; }
  function checkCode({ html = "", css = "", js = "" }) { const out = [], add = (bad, text) => out.push({ bad, text });
    for (const m of atRest(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const q = m[1].trim(); if (/:hover|:focus|:checked|::|\[hidden\]|\[aria-hidden|\.(is|has|js|cb)-/i.test(q)) continue;
      if (/(^|;|\s)(opacity\s*:\s*0(?![.\d])|visibility\s*:\s*hidden)/i.test(m[2])) add(false, `“${q.replace(/\s+/g, " ").slice(0, 60)}” starts hidden, so it never shows if its script doesn’t run. Start it visible and let the script hide it just before it moves.`); }
    if (/\b100vw\b/.test(css + html)) add(false, "100vw is a little wider than the page on some computers, so it scrolls sideways. Use 100% instead.");
    if (/<script\b[^>]*\bsrc\s*=/i.test(html)) add(true, "A script from another address is left out. Paste its code in JavaScript instead.");
    else if (/<script\b/i.test(html)) add(false, "Scripts belong in JavaScript. This one moves there when you leave HTML.");
    if (/document\.write\s*\(/.test(js)) add(true, "document.write wipes the page once it has loaded. Change root.innerHTML or add elements instead.");
    const n = (css.replace(/\/\*[\s\S]*?\*\//g, "").match(/\{/g) || []).length - (css.replace(/\/\*[\s\S]*?\*\//g, "").match(/\}/g) || []).length; if (n) add(true, n > 0 ? `The CSS is missing ${n} closing brace${n > 1 ? "s" : ""} ( } ).` : "The CSS has a closing brace ( } ) too many.");
    return out; }
  // edited HTML keeps the marks of the parts it had, so styles, animations and interactions set on them stay
  function carryMarks(was, now) { const sig = (e) => e.tagName + "." + (e.getAttribute("class") || "").split(/\s+/)[0]; if (was.dataset.e) now.dataset.e = was.dataset.e;
    const A = [...was.children], B = [...now.children], a = A.length, b = B.length, L = Array.from({ length: a + 1 }, () => new Int32Array(b + 1)); if (a * b > 250000) return;
    for (let i = a - 1; i >= 0; i--) for (let j = b - 1; j >= 0; j--) L[i][j] = sig(A[i]) === sig(B[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const left = [], free = []; let i = 0, j = 0; while (i < a && j < b) { if (sig(A[i]) === sig(B[j])) carryMarks(A[i++], B[j++]); else if (L[i + 1][j] >= L[i][j + 1]) left.push(A[i++]); else free.push(B[j++]); } left.push(...A.slice(i)); free.push(...B.slice(j));
    for (const n of free) { const k = left.findIndex((o) => o.tagName === n.tagName); if (k >= 0) carryMarks(left.splice(k, 1)[0], n); } }
  const X = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const RULES = {
    html: /(<!--[\s\S]*?(?:-->|$))|(<\/?[a-zA-Z][\w-]*|\/?>)|([\w:@-]+)(?==["'])|("[^"]*"|'[^']*')/g,
    css: /(\/\*[\s\S]*?(?:\*\/|$))|(@[\w-]+|[.#][A-Za-z_][\w-]*(?=[^{};]*\{))|([\w-]+)(?=\s*:[^{}]*[;}\n])|("[^"\n]*"|'[^'\n]*'|#[0-9a-fA-F]{3,8}\b|\b\d[\d.]*(?:px|rem|em|%|s|ms|vh|vw|fr|deg)?)/g,
    js: /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|\b(const|let|var|function|return|if|else|for|while|of|in|new|class|async|await|try|catch|finally|throw|typeof|null|true|false|this|switch|case|break|continue|default)\b|\b(root|document|window)\b|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|\b\d[\d.]*\b)/g };
  function paintCode(s, lang) { if (s.length > 60000) return X(s); let out = "", at = 0; for (const m of s.matchAll(RULES[lang])) { const k = m[1] ? "c" : m[2] ? "k" : m[3] ? "a" : "s"; out += X(s.slice(at, m.index)) + `<i class="${k}">${X(m[0])}</i>`; at = m.index + m[0].length; } return out + X(s.slice(at)); }

  const W = window.__wbHost, box = document.getElementById("wcv"); if (!W || !box) return; const esc = W.esc, $ = (s, r) => (r || document).querySelector(s);
  const say = (t) => { const s = $("#st"); if (s) s.textContent = t; }, ws = (p, o = {}) => window.cbWs.ws(p, { ...o, brand: W.norm(W.site ? W.site.clientId : "") });
  const LOOKS = /^\.cb-ws\{[^}]*\}\.cb-ws,\.cb-ws \*\{[^}]*\}(?:\.cb-ws\{[^}]*\})?\n/, TEAM = "{--tf-surface:var(--b-soft);--tf-on-accent:var(--b-on-accent)}";
  const T = (h) => { const t = document.createElement("template"); t.innerHTML = h; return t; };
  // one element holds the section, whatever was typed
  function oneRoot(html) { const c = T(html).content, els = [...c.children], words = [...c.childNodes].some((n) => n.nodeType === 3 && n.data.trim()); if (els.length === 1 && !words) return els[0]; const d = document.createElement("div"); d.append(...c.childNodes); return d; }

  /* ---------- a section to start from ---------- */
  function starter() { const c = "code-" + W.uid("").slice(-4); return { name: "Code section",
    html: `<section class="${c}">\n  <h2>A section of your own</h2>\n  <p>Change these words here, or right on the page.</p>\n  <button type="button" aria-expanded="false">Show more</button>\n  <p class="more" hidden>This part opens and closes with the button.</p>\n</section>`,
    css: `.${c} {\n  padding: clamp(3rem, 6vw, 6rem) 1.5rem;\n  text-align: center;\n  background: var(--b-soft);\n  color: var(--b-ink);\n}\n.${c} h2 {\n  font-family: var(--b-head-f);\n  font-size: clamp(1.75rem, 4vw, 3rem);\n  margin: 0 0 .5em;\n}\n.${c} button {\n  font: inherit;\n  padding: .8rem 1.6rem;\n  border: 0;\n  border-radius: 999px;\n  background: var(--b-accent-fill, var(--b-accent));\n  color: var(--b-on-accent);\n  cursor: pointer;\n}`,
    js: `// root is this section. Look for its parts inside it.\nconst button = root.querySelector('button');\nconst more = root.querySelector('.more');\nbutton.addEventListener('click', () => {\n  more.hidden = !more.hidden;\n  button.setAttribute('aria-expanded', String(!more.hidden));\n  button.textContent = more.hidden ? 'Show more' : 'Show less';\n});` }; }
  function build(s, team) { const r = oneRoot(s.html), js = []; if (team) r.classList.add("cb-ws"); r.setAttribute("data-cbc", ""); if ((s.js || "").trim()) { const id = W.uid("c"); r.setAttribute("data-cbc", id); js.push({ k: "c-" + id, js: wrapJs(id, s.js), src: s.js }); }
    return { name: s.name, html: r.outerHTML, css: (team ? `${window.cbWsSections.LOOK}.cb-ws${TEAM}\n` : "") + (s.css || ""), js }; }

  /* ---------- the Add panel ---------- */
  let team = null, busy = false;
  function draw(state) { const list = team || []; box.innerHTML = `<h2>Code</h2><div class="wsg"><button type="button" class="blk" id="wcNew"><i class="code"></i><span><b>New code section</b><small>Write HTML, CSS and JavaScript, and see it work</small></span></button></div>${list.length ? '<h3>Team library</h3><p class="note">Saved by the studio, for any brand.</p><div class="wsg" id="wcT"></div>' : ""}${state ? `<p class="note">${state} <button type="button" class="wbtn" id="wcTry">Try again</button></p>` : ""}`;
    if (state) $("#wcTry").onclick = () => load(true);
    $("#wcNew").onclick = () => { if (!W.site) return; const s = build(starter()); W.addBlock(s.html, s.css, s.name, s.js); W.closeSheets(); open(W.blocks().find((b) => b.root === W.sel()), "html"); };
    const g = $("#wcT"); if (g) list.forEach((t) => { const el = window.cbWsSections.tile({ key: "team-" + t.id, n: t.name, d: "Saved " + new Date(t.updatedAt).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }), stage: {}, make: () => build(t, true), add: () => { const s = build(t, true); W.addBlock(s.html, s.css, s.name, s.js); const b = W.blocks().find((x) => x.root === W.sel()); if (b) { b.team = t.id; W.dirty("Block", 1); } W.closeSheets(); } }, W.site ? W.site.clientId : "");
      const x = document.createElement("button"); x.type = "button"; x.className = "wsc-x"; x.title = "Delete from the team library"; x.setAttribute("aria-label", `Delete ${t.name} from the team library`); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>';
      x.onclick = async () => { if (!(await cbConfirm(`Delete “${t.name}” from the team library?\n\nIt’s gone for everyone in the studio. Pages that already use it keep their copy.`, { ok: "Delete", danger: true }))) return; try { await ws("web-sections/" + encodeURIComponent(t.id), { method: "DELETE" }); say("Deleted from the team library"); load(true); } catch (e) { cbAlert("Couldn’t delete it: " + e.message); } }; el.append(x); g.append(el); }); }
  async function load(again) { if ($("#libv").hidden || busy || !window.cbWsSections) return; if (team && !again) return draw(); busy = true; if (!team) draw();
    try { const L = await (await ws("web-sections", { cache: "no-store" })).json(); team = (Array.isArray(L) ? L : []).filter((t) => t && t.id && t.html && (t.type === "web" || t.type === "ad")); busy = false; draw(); }
    catch (e) { busy = false; draw(/^(Not found|No such)/i.test(e.message) ? "" : "The team library can’t be shown while the Workshop isn’t answering."); } }

  /* ---------- the code window ---------- */
  const TABS = [["html", "HTML"], ["css", "CSS"], ["js", "JavaScript"], ["try", "Try it"]];
  let win = null, bid = "", tabOn = "html", text = {}, sent = "", timer = 0, last = 0, errs = [], token = "", from = null, runT = 0;
  const block = () => W.blocks().find((b) => b.id === bid) || null;
  const tidy = (root) => { [root, ...root.querySelectorAll("*")].forEach((e) => { e.removeAttribute("data-e"); if (e.hasAttribute("data-cbc")) e.removeAttribute("data-cbc"); }); return root; };
  const read = (b) => { const o = ownJs(b); return { html: tidy(T(b.html).content.firstElementChild).outerHTML, css: String(b.css || "").replace(LOOKS, ""), js: o ? o.src : "" }; };
  const look = (b) => (String(b.css || "").match(LOOKS) || [""])[0], stamp = (b) => [b.html, b.css, (ownJs(b) || {}).src || ""].join("\u0001");

  function open(b, t) { if (!b) return; if (win && bid === b.id) { show(t || tabOn); return; } shut(); bid = b.id; text = read(b); sent = stamp(b); tabOn = t || "html"; errs = []; from = document.activeElement;
    win = document.createElement("section"); win.className = "cw"; win.setAttribute("role", "dialog"); win.setAttribute("aria-label", "Code of " + (b.name || "this block"));
    win.innerHTML = `<header class="cw-h"><input class="cw-n" aria-label="Section name" value="${esc(b.name || "")}"><button type="button" class="wbtn hot" id="cwX">Done</button></header>
<div class="cw-t" role="tablist" aria-label="Code">${TABS.map(([k, n]) => `<button type="button" role="tab" id="cw-${k}" data-k="${k}" aria-controls="cwP">${n}</button>`).join("")}</div>
<div class="cw-p" id="cwP" role="tabpanel"><div class="cw-e"><div class="cw-l" aria-hidden="true"></div><div class="cw-w"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-describedby="cwH"></textarea></div></div><div class="cw-y"></div></div>
<div class="cw-s" role="log" aria-label="Errors and tips"></div><footer class="cw-f"><span class="note" id="cwH"></span><span class="acts"></span></footer>`;
    document.body.append(win); place(); const ta = $("textarea", win);
    $("#cwX").onclick = shut; $(".cw-n", win).onchange = (e) => { const x = block(); if (!x) return; W.snap(); x.name = e.target.value.trim() || "Code section"; e.target.value = x.name; W.dirty("Name"); W.repaint(); };
    win.querySelectorAll("[role=tab]").forEach((x, i, A) => { x.onclick = () => show(x.dataset.k); x.onkeydown = (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); const y = A[(i + d + A.length) % A.length]; show(y.dataset.k, true); y.focus(); }; });
    win.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape" && e.target !== ta) shut(); });
    let out = false; ta.onkeydown = (e) => { if (e.key === "Escape") { out = true; return; } if (e.key === "Tab" && !out && !e.shiftKey) { e.preventDefault(); document.execCommand("insertText", false, "  "); } else if (e.key !== "Shift") out = false; }; ta.onblur = () => { out = false; if (tabOn === "html") moveScripts(); };
    ta.oninput = () => { text[tabOn] = ta.value; color(); tell(); clearTimeout(timer); timer = setTimeout(land, 600); };
    ta.onscroll = () => { const p = $("pre", win), l = $(".cw-l", win); p.style.transform = `translate(${-ta.scrollLeft}px,${-ta.scrollTop}px)`; l.style.transform = `translateY(${-ta.scrollTop}px)`; };
    drag($(".cw-h", win)); show(tabOn); }
  function shut() { if (!win) return; if (tabOn === "html") moveScripts(); if (timer) land(); clearTimeout(runT); const w = win; win = null; bid = ""; token = ""; w.remove(); if (from && from.isConnected) from.focus({ preventScroll: true }); from = null; }
  function show(k, stay) { if (tabOn === "html" && k !== "html") moveScripts(); tabOn = k; win.querySelectorAll("[role=tab]").forEach((x) => { const on = x.dataset.k === k; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; }); $(".cw-p", win).dataset.k = k; $("#cwP").setAttribute("aria-labelledby", "cw-" + k);
    const ta = $("textarea", win), b = block(), lib = b && (b.js || []).some((j) => typeof j.src !== "string");
    $("#cwH").textContent = k === "js" ? (lib ? "This section already has the Workshop’s script. Yours runs after it, with root set to the section." : "root is this section. Look for its parts inside it.") : k === "css" ? "var(--b-accent), var(--b-ink) and var(--b-soft) follow the brand." : k === "try" ? "Working copy: tap and scroll it. The page itself shows it without scripts while you edit." : "Tab adds a space. Press Esc, then Tab, to move on.";
    if (k !== "try") { ta.setAttribute("aria-label", TABS.find((t) => t[0] === k)[1]); ta.value = text[k]; ta.scrollTop = ta.scrollLeft = 0; color(); ta.onscroll(); if (!stay && innerWidth > 900) ta.focus({ preventScroll: true }); }
    acts(); tell(); run(); }
  function color() { const s = text[tabOn] || ""; $("pre", win).innerHTML = paintCode(s, tabOn) + "\n"; const n = s.split("\n").length, bad = new Set(tabOn === "js" ? errs.map((e) => e.line) : []); $(".cw-l", win).innerHTML = Array.from({ length: n }, (x, i) => `<span${bad.has(i + 1) ? ' class="bad"' : ""}>${i + 1}</span>`).join(""); }
  function moveScripts() { if (!/<script\b/i.test(text.html || "")) return; const t = T(text.html), code = []; t.content.querySelectorAll("script").forEach((s) => { if (!s.src && s.textContent.trim() && !/json|template/i.test(s.type)) code.push(s.textContent.trim()); s.remove(); });
    text.html = t.innerHTML.trim(); if (code.length) text.js = [text.js.trim(), ...code].filter(Boolean).join("\n\n"); if (win && tabOn === "html") { $("textarea", win).value = text.html; color(); } clearTimeout(timer); land(); tell(); }
  // what's typed goes on the page
  function land() { clearTimeout(timer); timer = 0; const b = block(); if (!b) return; const r = oneRoot(text.html.replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi, "")), was = T(b.html).content.firstElementChild; if (!text.html.trim()) return; // nothing left to show: the block stays until it's deleted
    carryMarks(was, r); r.dataset.e = b.root; const src = text.js, had = ownJs(b), rest = (b.js || []).filter((j) => typeof j.src !== "string"), code = was.hasAttribute("data-cbc"); let id = was.getAttribute("data-cbc") || "";
    if (src.trim()) { if (!id || (had && had.src !== src && W.blocks().some((x) => x !== b && String(x.html).includes(`data-cbc="${id}"`)))) id = W.uid("c"); } else id = ""; // a copy that's changed gets a script of its own
    if (id || code) r.setAttribute("data-cbc", id); const css = look(b) + text.css, js = src.trim() ? [...rest, { k: "c-" + id, js: wrapJs(id, src), src }] : rest, html = W.ids(r.outerHTML), nw = stamp({ html, css, js }); if (nw === sent) return;
    if (Date.now() - last > 4000) W.snap(); last = Date.now(); b.html = html; b.css = css; if (js.length) b.js = js; else delete b.js; sent = nw; W.dirty("Code", 1); W.repaint(); run(); }
  // undo, or a change made on the page: the window follows
  document.addEventListener("cb-paint", () => { if (!win) return; const b = block(); if (!b) return shut(); if (!timer && stamp(b) !== sent) { text = read(b); sent = stamp(b); $(".cw-n", win).value = b.name || ""; if (tabOn !== "try") { $("textarea", win).value = text[tabOn]; color(); } tell(); run(); } });

  /* ---------- trying it, and what it reports ---------- */
  function run() { clearTimeout(runT); runT = setTimeout(() => { if (!win) return; const b = block(); if (!b) return; const y = $(".cw-y", win), pane = Math.max(300, win.clientWidth), w = Math.max(pane, W.dev() === "m" ? 390 : W.dev() === "t" ? 800 : 1100), k = pane / w; token = W.uid("t"); errs = [];
    const libs = (b.js || []).filter((j) => typeof j.src !== "string").map((j) => j.js), safe = (s) => s.replace(/<\/script/gi, "<\\/script"), r = oneRoot(text.html.replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi, "")); r.setAttribute("data-cbc", "try");
    const head = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank">${W.pageHead(W.brandVars(W.site.clientId))}<style>${(look(b) + text.css).replace(/<\/style/gi, "")}</style><script>(()=>{const t=${JSON.stringify(token)},s=(m,l)=>parent.postMessage({cbCode:t,m:String(m).slice(0,300),l},"*");addEventListener("error",e=>{if(e.message)s(e.message,e.lineno)});addEventListener("unhandledrejection",e=>s(e.reason&&e.reason.message||e.reason,0))})()<\/script></head><body>${r.outerHTML}${libs.map((j) => `<script>${safe(j)}<\/script>`).join("")}`;
    const f = document.createElement("iframe"); f.title = "The section, working"; f.setAttribute("sandbox", "allow-scripts"); f.dataset.at = head.split("\n").length + 1; f.style.cssText = `width:${w}px;height:${Math.round(Math.max(200, y.clientHeight) / k)}px;transform:scale(${k})`;
    f.srcdoc = `${head}${text.js.trim() ? `<script>${safe(wrapJs("try", text.js))}<\/script>` : ""}</body></html>`; y.replaceChildren(f); tell(); if (tabOn === "js") color(); }, 350); }
  addEventListener("message", (e) => { const d = e.data, f = win && $(".cw-y iframe", win); if (!d || !d.cbCode || d.cbCode !== token || !f || e.source !== f.contentWindow) return; const line = d.l ? d.l - +f.dataset.at + 1 : 0; if (errs.length < 8 && !errs.some((x) => x.text === d.m && x.line === line)) { errs.push({ text: String(d.m), line: line > 0 ? line : 0 }); tell(); if (tabOn === "js") color(); } });
  function tell() { if (!win) return; const L = [...errs.map((e) => ({ bad: true, text: `${e.line ? `JavaScript, line ${e.line}: ` : ""}${e.text}` })), ...checkCode(text)], s = $(".cw-s", win), h = L.length ? `<ul>${L.map((x) => `<li${x.bad ? ' class="bad"' : ""}>${esc(x.text)}</li>`).join("")}</ul>` : ""; if (s.innerHTML !== h) s.innerHTML = h; $("#cw-js").dataset.n = errs.length || ""; }

  /* ---------- the team library ---------- */
  // the builder's color names, said the Workshop's way, so a saved section follows whichever brand it lands on
  const SAY = { bg: "bg", ink: "text", accent: "accent", "accent-fill": "accent", soft: "surface", muted: "muted", "on-accent": "on-accent", "head-f": "font-heading", "body-f": "font-body" };
  function forTeam(b) { const v = W.brandVars(W.site.clientId), val = { bg: v.bg, ink: v.ink, accent: v.accent, "accent-fill": v.accent, soft: v.soft, muted: v.muted, "on-accent": v.onAccent, "head-f": "Georgia, serif", "body-f": "system-ui, sans-serif" };
    const swap = (s) => s.replace(/var\(--b-accent-fill\s*,\s*var\(--b-accent\)\)/g, "var(--b-accent)").replace(/var\(--b-([a-z-]+)(?:\s*,[^()]*)?\)/g, (m, k) => (SAY[k] ? `var(--tf-${SAY[k]}, ${val[k]})` : m));
    const r = oneRoot(text.html); r.classList.remove("cb-ws"); if (!r.getAttribute("class")) r.removeAttribute("class"); r.removeAttribute("data-ws"); const libs = (b.js || []).filter((j) => typeof j.src !== "string").map((j) => j.js);
    return { name: b.name || "Code section", html: swap(r.outerHTML), css: swap(text.css), js: [...libs, text.js.trim()].filter(Boolean).join("\n\n"), type: "web" }; }
  function acts() { const b = block(), a = $(".cw-f .acts", win); a.innerHTML = ""; if (!b) return; const own = !/\bcb-(sec|in|btn|eye)\b|data-cb(-|=)/.test(b.html); if (!own) return; // the builder's own blocks are kept in Your blocks instead
    const btn = (label, upd) => { const x = document.createElement("button"); x.type = "button"; x.className = "wbtn"; x.textContent = label; x.onclick = async () => { if (tabOn === "html") moveScripts(); if (timer) land(); const c = block(); if (!c) return; x.disabled = true;
      try { const t = await (await ws("web-sections", { method: "POST", body: JSON.stringify({ ...forTeam(c), ...(upd ? { id: c.team } : {}) }) })).json(); if (c.team !== t.id) { c.team = t.id; W.dirty("Team library", 1); } say(upd ? "Updated in the team library" : "Saved to the team library"); if (win) { acts(); $("#cwH").textContent = `${upd ? "Updated" : "Saved"}. Anyone in the studio can add it from Add, under Team library.`; } load(true); }
      catch (e) { x.disabled = false; cbAlert("Couldn’t save it to the team library: " + e.message); } }; a.append(x); };
    if (b.team) btn("Update team copy", true); btn(b.team ? "Save as new" : "Save to team library", false); }

  /* ---------- the window itself ---------- */
  const KEY = "cb-code-window"; let spot = null; try { spot = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  const keep = () => { if (!win || innerWidth <= 900) return; const r = win.getBoundingClientRect(); if (!r.width) return; spot = { x: r.left, y: r.top, w: r.width, h: r.height }; try { localStorage.setItem(KEY, JSON.stringify(spot)); } catch (e) {} };
  function place() { if (!win) return; if (innerWidth <= 900) { win.style.cssText = ""; return; } const w = Math.min((spot && spot.w) || 620, innerWidth - 24), h = Math.min((spot && spot.h) || 440, innerHeight - 80), x = Math.max(8, Math.min(spot ? spot.x : 300, innerWidth - w - 8)), y = Math.max(56, Math.min(spot ? spot.y : innerHeight - h - 20, innerHeight - h - 8)); win.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; }
  function drag(h) { h.onpointerdown = (e) => { if (innerWidth <= 900 || e.button || e.target.closest("input,button")) return; const r = win.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; h.setPointerCapture(e.pointerId); win.classList.add("mv");
      h.onpointermove = (m) => { win.style.left = Math.max(8 - r.width + 120, Math.min(m.clientX - dx, innerWidth - 120)) + "px"; win.style.top = Math.max(8, Math.min(m.clientY - dy, innerHeight - 60)) + "px"; }; h.onpointerup = h.onpointercancel = () => { h.onpointermove = h.onpointerup = h.onpointercancel = null; if (win) win.classList.remove("mv"); keep(); }; };
    if (window.ResizeObserver) { let t = 0, first = true; new ResizeObserver(() => { if (first) { first = false; return; } clearTimeout(t); t = setTimeout(() => { keep(); if (win) run(); }, 250); }).observe(win); } }
  addEventListener("resize", place);

  const css = document.createElement("style");
  css.textContent = `#wcv h3{font:600 12px Inter,system-ui,sans-serif;color:var(--n5);margin:14px 12px 6px}#wcv>.note{padding:0 12px;margin:2px 0 8px}#wcv{padding-bottom:18px}#wcNew{width:100%}
.wsc .wsc-x{inset:auto 6px 6px auto;width:28px;height:28px;display:grid;place-items:center;border-radius:7px;color:#6b6b67}.wsc .wsc-x:hover{background:var(--n2);color:#a1261b}.wsc-x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#wcT .wsc small{padding-right:40px}
.cw{position:fixed;z-index:70;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto auto;min-width:380px;min-height:280px;background:var(--n0);color:var(--n5);border:1px solid var(--n3);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.28);overflow:hidden;resize:both;font:13px/1.45 Inter,system-ui,sans-serif}.cw.mv{user-select:none;-webkit-user-select:none}.cw.mv iframe{pointer-events:none}
.cw-h{display:flex;gap:10px;align-items:center;padding:10px 12px;cursor:grab;touch-action:none}.cw.mv .cw-h{cursor:grabbing}.cw-n{flex:0 1 260px;min-width:0;height:34px;border:1px solid var(--n3);border-radius:8px;padding:0 10px;font:600 14px Inter,system-ui,sans-serif;background:var(--n0);color:var(--n5)}.cw-h .wbtn{margin-left:auto}
.cw-t{display:flex;border-bottom:1px solid var(--n3);padding:0 8px}.cw-t button{all:unset;cursor:pointer;padding:8px 12px 9px;font-weight:600;color:#6b6b67}.cw-t button[aria-selected=true]{color:var(--n5);box-shadow:inset 0 -2px 0 var(--n5)}.cw-t button[data-n]:not([data-n=""])::after{content:attr(data-n);margin-left:6px;padding:1px 6px;border-radius:99px;background:#a1261b;color:#fff;font-size:11px}
.cw-p{position:relative;overflow:hidden;min-height:0}.cw-e,.cw-y{position:absolute;inset:0}.cw-e{display:grid;grid-template-columns:46px minmax(0,1fr);background:#fbfbfa}.cw-p[data-k=try] .cw-e{visibility:hidden}.cw-p:not([data-k=try]) .cw-y{visibility:hidden}.cw-y{background:#fff}.cw-y iframe{border:0;transform-origin:0 0;display:block;max-width:none}
.cw-l{padding:10px 0;text-align:right;color:#767672;background:var(--n1)}.cw-l,.cw-w pre,.cw-w textarea{font:13px/20px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2}.cw-l span{display:block;padding-right:10px}.cw-l .bad{background:#a1261b;color:#fff}.cw-e{overflow:hidden}
.cw-w{position:relative;overflow:hidden}.cw-w pre{position:absolute;left:0;top:0;margin:0;padding:10px 12px;white-space:pre;pointer-events:none;color:#2a2a28}.cw-w pre i{font-style:normal}.cw-w pre .c{color:#6d6d68}.cw-w pre .k{color:#8a2355}.cw-w pre .a{color:#1d5a9a}.cw-w pre .s{color:#2b6a35}
.cw-w textarea{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:10px 12px;border:0;border-radius:0;resize:none;background:transparent;color:transparent;caret-color:#2a2a28;white-space:pre;overflow:auto}.cw-w textarea::selection{background:rgba(47,111,237,.25)}.cw-w textarea:focus-visible{outline-offset:-2px!important}
.cw-s{max-height:104px;overflow:auto}.cw-s ul{margin:0;padding:8px 14px 8px 30px;border-top:1px solid var(--n2)}.cw-s li{margin:3px 0}.cw-s .bad{color:#a1261b}.cw-f{display:flex;gap:10px;align-items:center;padding:9px 18px 10px 12px;border-top:1px solid var(--n2)}.cw-f .note{flex:1;margin:0;color:#6b6b67;font-size:12.5px}.cw-f .acts{flex-wrap:nowrap}
@media(max-width:900px){.cw{left:0;right:0;bottom:calc(58px + var(--cbtab,64px));height:min(66dvh,560px);min-width:0;resize:none;border-radius:14px 14px 0 0;z-index:62}.cw-h{cursor:default;touch-action:auto}.cw-n{font-size:16px}.cw-w textarea,.cw-w pre,.cw-l{font-size:16px;line-height:23px}.cw-f{flex-wrap:wrap}.cw-f .note{flex-basis:100%}.cw-t button{padding:11px 10px}}`;
  document.head.append(css);
  document.addEventListener("cb-site-open", () => { if (win && !block()) shut(); setTimeout(load, 0); }); document.addEventListener("cb-tab", (e) => { if (e.detail === "add") load(true); });
  window.cbCode = { open: (b, t) => { W.closeSheets(); open(b, t); }, close: shut, land, isOpen: () => !!win, checkCode };
  load();
})();
