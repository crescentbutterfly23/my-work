/* How every page behaves while you use it, in one place. Loaded by desk/bar.js, js/cb-i18n.js (client pages), shared.js (public site) and the Circle.
   Phone boxes format as you type · email boxes say what's wrong as you leave them · search boxes offer your last searches ·
   "Loading…" lines become the shape of what's coming · big uploads show how far and how long · every button answers the press. */
(function (root) {
  /* ---------- the thinking, testable without a page ---------- */
  // only plain US numbers are formatted; anything starting with + (other than +1) is left as typed
  function phone(v) { v = String(v || ""); const plus = /^\s*\+/.test(v); let d = v.replace(/\D/g, ""); if (/[a-z]/i.test(v) || (plus && d[0] !== "1")) return v; if (!d) return v;
    const one = d.length > 1 && d[0] === "1" && (plus || d.length === 11); if (plus && !one) return v; if (one) d = d.slice(1); if (d.length > 10) return /^(\+?1 )?\(\d{3}\) [\d-]+$/.test(v) ? (one ? (plus ? "+1" : "1") : "") + d : v; if (d.length < 4) return (one ? (plus ? "+1 " : "1 ") : "") + d;
    return (one ? (plus ? "+1 " : "1 ") : "") + `(${d.slice(0, 3)}) ${d.slice(3, 6)}${d.length > 6 ? "-" + d.slice(6) : ""}`; }
  // a number that ends up shorter isn't a US one: give it back without the brackets
  const phoneDone = (v) => { const d = v.replace(/\D/g, ""), f = phone(v); return d.length < 10 && /^(\+1 |1 )?\(/.test(v) ? (/^\+/.test(v) ? "+" : "") + d : f; };
  const NEAR = { "gmail.con": "gmail.com", "gmail.co": "gmail.com", "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com", "gnail.com": "gmail.com", "gmailcom": "gmail.com", "hotmail.con": "hotmail.com", "hotmai.com": "hotmail.com", "hotmailcom": "hotmail.com", "yahoo.con": "yahoo.com", "yaho.com": "yahoo.com", "yahoocom": "yahoo.com", "outlook.con": "outlook.com", "outlookcom": "outlook.com", "icloud.con": "icloud.com", "icloudcom": "icloud.com" };
  // what's wrong with an email, and the likely fix; null when it's fine
  function email(v) { v = String(v || "").trim(); if (!v) return null; const at = v.split("@"); if (at.length < 2) return { k: "at" }; if (at.length > 2) return { k: "ats" }; if (/[\s,;<>"]/.test(v)) return { k: "space" };
    if (!at[0]) return { k: "name" }; const d = at[1].toLowerCase(); if (!d) return { k: "end" }; if (NEAR[d]) return { k: d.includes(".") ? "near" : "dot", fix: at[0] + "@" + NEAR[d], soft: d === "gmail.co" };
    if (!d.includes(".")) return { k: "dot" }; if (!/^[^.].*\.[^.\s]{2,}$/.test(d) || d.includes("..")) return { k: "end" }; return null; }
  function left(s, es) { s = Math.max(1, Math.round(s)); if (s >= 90) { const m = Math.round(s / 60); return es ? `Quedan unos ${m} minutos` : `About ${m} minutes left`; } if (s > 20) s = Math.round(s / 5) * 5; return s === 1 ? (es ? "Queda 1 segundo" : "1 second left") : es ? `Quedan unos ${s} segundos` : `About ${s} seconds left`; }
  const remember = (list, q) => { q = String(q || "").replace(/\s+/g, " ").trim().slice(0, 60); if (q.length < 2) return list; const low = q.toLowerCase(); return [q, ...list.filter((x) => { const y = x.toLowerCase(); return y !== low && !low.startsWith(y); })].slice(0, 5); };
  root.cbFeel = { phone, phoneDone, email, left, remember };
  if (!root.document || root.__cbFeel) return; root.__cbFeel = true;

  const doc = document, ES = () => (root.cbI18n ? cbI18n.lang === "es" : /^es/i.test(doc.documentElement.lang || ""));
  const T = (en, es) => (ES() ? es : en), of = (e) => (e.composedPath && e.composedPath()[0]) || e.target;
  const css = doc.createElement("style"); css.textContent = `
:where(button,summary,select,label,a,input,[role=button]){touch-action:manipulation}
:where(button:not(:disabled),.btn,[role=button],summary):active{opacity:.7}
.cbf-e{display:block;margin:4px 0 0;color:#b3141f;color:color-mix(in srgb,#d3202c 68%,currentColor);font:600 13.5px/1.35 Inter,system-ui,sans-serif;letter-spacing:0;text-transform:none}.cbf-e:empty{display:none}.cbf-e button,.er .cbf-fix{all:unset;cursor:pointer;text-decoration:underline;text-underline-offset:3px;font-weight:700}.cbf-e button:focus-visible,.er .cbf-fix:focus-visible{outline:2px solid currentColor;outline-offset:2px}
input.cbf-bad{border-color:#b3141f!important}
input.cbf-ok{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Ccircle cx='10' cy='10' r='9' fill='%23217a43'/%3E%3Cpath d='M5.8 10.3l2.8 2.8 5.6-6' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 11px center!important;background-size:18px!important;padding-right:38px!important}
.cbf-r{position:fixed;z-index:2147483000;margin:0;border:1px solid rgba(0,0,0,.2);border-radius:10px;background:var(--bg,#fff);color:var(--ink,#161616);box-shadow:0 14px 34px rgba(0,0,0,.2);padding:6px;font:14.5px Inter,system-ui,sans-serif;box-sizing:border-box}html.cb-nav .cbf-r{background:#fff;color:#14100f;border:2px solid #14100f;border-radius:0}
.cbf-r div{display:flex;justify-content:space-between;align-items:center;padding:4px 8px 6px;font-weight:600;font-size:13px}.cbf-r button{all:unset;box-sizing:border-box;cursor:pointer}.cbf-r div button{text-decoration:underline;text-underline-offset:3px;padding:4px}.cbf-r>button{display:flex;width:100%;align-items:center;gap:9px;min-height:40px;padding:6px 8px;border-radius:7px;overflow-wrap:anywhere}.cbf-r>button:hover,.cbf-r>button.on{background:rgba(127,127,127,.17)}.cbf-r svg{width:17px;height:17px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.cbf-sk{color:transparent!important;-webkit-user-select:none;user-select:none;height:124px;min-height:0;overflow:hidden;width:100%;box-sizing:border-box;border:0!important;box-shadow:none!important;background:repeating-linear-gradient(180deg,rgba(127,127,127,.2) 0 16px,transparent 16px 36px) 0 0/100% 100% no-repeat!important;border-radius:6px;-webkit-mask:linear-gradient(90deg,#000 0 100%);animation:cbfsk 1.3s ease-in-out infinite alternate}
.cbf-sk.g{grid-column:1/-1;height:260px;background:repeating-linear-gradient(90deg,rgba(127,127,127,.2) 0 156px,transparent 156px 172px)!important}@keyframes cbfsk{to{opacity:.45}}
.cbf-up{position:fixed;left:50%;bottom:calc(86px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483001;width:min(340px,calc(100vw - 32px));box-sizing:border-box;background:#161616;color:#fff;border-radius:12px;border:1px solid #5a5a5a;padding:12px 14px;font:600 14px/1.35 Inter,system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.3)}.cbf-up b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cbf-up span{font-weight:500;font-size:13px}.cbf-up i{display:block;height:6px;border-radius:9px;background:#4a4a4a;margin-top:8px;overflow:hidden}.cbf-up i::after{content:"";display:block;height:100%;width:var(--p,0%);background:#fff;border-radius:9px;transition:width .2s linear}
.cbf-go{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483002;background:var(--crimson,var(--accent,#ba132f));transform-origin:0 50%;animation:cbfgo 6s cubic-bezier(.1,.7,.1,1) forwards;pointer-events:none}@keyframes cbfgo{from{transform:scaleX(.08)}to{transform:scaleX(.92)}}
@media (prefers-reduced-motion:reduce){.cbf-sk{animation:none}.cbf-go{animation:none;transform:scaleX(.5)}.cbf-up i::after{transition:none}}`;
  (doc.head || doc.documentElement).append(css);

  /* ---------- phone and email boxes ---------- */
  const isTel = (i) => i && i.tagName === "INPUT" && i.type === "tel", isMail = (i) => i && i.tagName === "INPUT" && i.type === "email";
  const SAY = { at: ["Missing the @", "Falta la @"], ats: ["There’s more than one @", "Hay más de una @"], space: ["Take out the space or comma", "Quita el espacio o la coma"], name: ["Missing the part before the @", "Falta lo que va antes de la @"], dot: ["Missing a dot, like .com", "Falta un punto, como .com"], end: ["Check the part after the @", "Revisa lo que va después de la @"], near: ["Check the part after the @", "Revisa lo que va después de la @"], phone: ["That number looks too short", "Ese número parece corto"] };
  const box = (i, make) => { const ids = (i.getAttribute("aria-describedby") || "").split(/\s+/), own = ids.map((x) => x && i.getRootNode().getElementById(x)).find((x) => x && (x.classList.contains("er") || x.classList.contains("cbf-e"))); if (own || !make) return own;
    const e = doc.createElement("small"); e.className = "cbf-e"; e.id = "cbf" + Math.random().toString(36).slice(2, 8); e.setAttribute("role", "status"); i.after(e); i.setAttribute("aria-describedby", [...ids, e.id].filter(Boolean).join(" ")); return e; };
  function show(i, bad, soft) { const e = box(i, !!bad); i.classList.toggle("cbf-bad", !!bad && !soft); if (bad && !soft) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid"); if (!e) return; e.textContent = "";
    if (!bad) return; if (!soft) e.append(T(...SAY[bad.k])); if (bad.fix) { const b = doc.createElement("button"); b.type = "button"; b.className = "cbf-fix"; b.textContent = T("Use ", "Usar ") + bad.fix; b.onclick = (ev) => { ev.preventDefault(); i.value = bad.fix; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); judge(i); }; e.append(soft ? T("Did you mean it? ", "¿Quisiste decir esto? ") : ". ", b); } }
  function judge(i) { if (i.multiple || i.closest("[data-cb-own]")) return; const v = i.value.trim(), bad = !v ? null : isMail(i) ? email(v) : v.replace(/\D/g, "").length < 6 ? { k: "phone" } : null; show(i, bad, bad && bad.soft); i.classList.toggle("cbf-ok", !!v && !bad && !!i.closest("form")); i.dataset.cbfSeen = "1"; }
  const shadowed = (i) => i.getRootNode() !== doc; // the form builder's forms say it in their own words
  doc.addEventListener("input", (e) => { const i = of(e);
    if (isTel(i) && (e.inputType || "").indexOf("delete") !== 0 && i.selectionStart === i.value.length) { const f = phone(i.value); if (f !== i.value) i.value = f; }
    if ((isTel(i) || isMail(i)) && !shadowed(i)) { i.classList.remove("cbf-ok"); if (i.classList.contains("cbf-bad") && (isMail(i) ? !email(i.value) : i.value.replace(/\D/g, "").length > 5)) judge(i); } }, true);
  doc.addEventListener("focusout", (e) => { const i = of(e); if (isTel(i)) { const f = phoneDone(i.value); if (f !== i.value) { i.value = f; i.dispatchEvent(new Event("input", { bubbles: true, composed: true })); } }
    if (isMail(i) && i.value !== i.value.trim()) i.value = i.value.trim(); if ((isTel(i) || isMail(i)) && !shadowed(i) && (i.value || i.dataset.cbfSeen)) judge(i); }, true);

  /* ---------- recent searches, kept in this browser ---------- */
  let pop = null, popFor = null, timer = 0; const Q = new URLSearchParams(location.search);
  const isFind = (i) => i && i.tagName === "INPUT" && i.type === "search" && !i.closest("[data-norecent]");
  const key = (i) => "cb-recent:" + location.pathname.replace(/\.html$/, "") + ":" + (Q.get("client") || Q.get("c") || "") + ":" + (i.id || i.getAttribute("aria-label") || i.placeholder || "");
  const read = (i) => { try { const l = JSON.parse(localStorage.getItem(key(i)) || "[]"); return Array.isArray(l) ? l.filter((x) => typeof x === "string") : []; } catch (e) { return []; } };
  const write = (i, l) => { try { l.length ? localStorage.setItem(key(i), JSON.stringify(l)) : localStorage.removeItem(key(i)); } catch (e) {} };
  const keep = (i) => { if (isFind(i) && i.value.trim().length > 1) write(i, remember(read(i), i.value)); };
  const shut = () => { if (pop) pop.remove(); pop = popFor = null; };
  function offer(i) { const l = read(i); if (pop && popFor === i) return; shut(); if (!l.length || i.value) return; popFor = i; pop = doc.createElement("div"); pop.className = "cbf-r"; pop.setAttribute("role", "group"); pop.setAttribute("aria-label", T("Recent searches", "Búsquedas recientes"));
    const h = doc.createElement("div"), t = doc.createElement("span"), x = doc.createElement("button"); t.textContent = T("Recent", "Recientes"); x.type = "button"; x.textContent = T("Clear", "Borrar"); x.onclick = () => { write(i, []); shut(); i.focus(); }; h.append(t, x); pop.append(h);
    l.forEach((q) => { const b = doc.createElement("button"); b.type = "button"; b.dataset.noi18n = ""; b.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 5.8V10l3 1.8"/></svg>'; b.append(q); b.onclick = () => { shut(); i.value = q; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }; pop.append(b); });
    pop.addEventListener("pointerdown", (e) => e.preventDefault()); // the box keeps the cursor
    (i.closest("dialog") || doc.body).append(pop); const r = i.getBoundingClientRect(), w = Math.max(r.width, 220); pop.style.cssText = `left:${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px;top:${r.bottom + 4}px;width:${w}px`; const o = pop.getBoundingClientRect(); if (Math.abs(o.top - r.bottom - 4) > 2) { pop.style.top = r.bottom + 4 - (o.top - r.bottom - 4) + "px"; pop.style.left = parseFloat(pop.style.left) - (o.left - r.left) + "px"; } }
  doc.addEventListener("focusin", (e) => { const i = of(e); if (isFind(i)) offer(i); else if (pop && !pop.contains(i)) shut(); });
  doc.addEventListener("click", (e) => { const i = of(e); if (isFind(i)) offer(i); else if (pop && !pop.contains(i)) shut(); });
  doc.addEventListener("input", (e) => { const i = of(e); if (!isFind(i)) return; clearTimeout(timer); if (i.value) { shut(); timer = setTimeout(() => keep(i), 1500); } else offer(i); });
  doc.addEventListener("focusout", (e) => { const i = of(e); if (isFind(i)) { keep(i); setTimeout(() => { if (pop && doc.activeElement !== popFor && !pop.contains(doc.activeElement)) shut(); }, 0); } });
  doc.addEventListener("keydown", (e) => { if (!pop) return; const B = [...pop.querySelectorAll(":scope>button")], n = B.findIndex((b) => b.classList.contains("on")); if (e.key === "Escape") { shut(); e.stopPropagation(); e.preventDefault(); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (n >= 0) B[n].classList.remove("on"); const m = B[(n + (e.key === "ArrowDown" ? 1 : B.length - (n < 0 ? 0 : 1))) % B.length]; m.classList.add("on"); } else if (e.key === "Enter" && n >= 0) { e.preventDefault(); B[n].click(); } }, true);
  addEventListener("scroll", (e) => { if (pop && !pop.contains(e.target)) shut(); }, true); addEventListener("resize", shut);

  /* ---------- "Loading…" becomes the shape of what's coming ---------- */
  const WAIT = /^(Loading|Cargando)\b[^.<]{0,40}…$/;
  const sk = (p) => { if (!p || p.nodeType !== 1 || !/^(P|DIV)$/.test(p.tagName)) return; const on = p.classList.contains("cbf-sk"), yes = !p.id && !p.children.length && (/\b(note|empty|sub)\b/.test(p.className) || (p.parentElement && p.parentElement.tagName === "MAIN")) && !p.closest("[contenteditable],.cbf-up,dialog.cbd") && WAIT.test(p.textContent.trim()); if (on === yes) return;
    p.classList.toggle("cbf-sk", yes); if (yes) { p.setAttribute("aria-busy", "true"); const g = p.parentElement; if (g && getComputedStyle(g).display === "grid" && getComputedStyle(g).gridTemplateColumns.split(" ").length > 1) p.classList.add("g"); } else { p.classList.remove("g"); p.removeAttribute("aria-busy"); } };
  const scan = (n) => { if (n.nodeType === 3) return sk(n.parentElement); if (n.nodeType !== 1) return; sk(n); if (n.children.length && n.children.length < 400) n.querySelectorAll("p.note,p.empty,p.sub,div.empty,main>p").forEach(sk); };
  new MutationObserver((L) => { for (const m of L) { if (m.type === "characterData") sk(m.target.parentElement); else { if (m.target.nodeType === 1 && m.target.classList.contains("cbf-sk")) sk(m.target); m.addedNodes.forEach(scan); } } }).observe(doc.documentElement, { childList: true, subtree: true, characterData: true });
  if (doc.body) scan(doc.body);

  /* ---------- big uploads: how far, how long ---------- */
  const go = root.fetch.bind(root), jobs = new Set(); let pill = null;
  const paint = () => { if (!jobs.size) { if (pill) pill.remove(); pill = null; return; } const J = [...jobs]; if (J.every((j) => Date.now() - j.t0 < 500)) return; if (!pill || !pill.isConnected) { pill = doc.createElement("div"); pill.className = "cbf-up"; pill.setAttribute("role", "status"); pill.dataset.noi18n = ""; pill.innerHTML = "<b></b><span></span><i></i>"; const D = [...doc.querySelectorAll("dialog[open]")].pop(); (D || doc.body).append(pill); }
    const done = J.reduce((a, j) => a + j.sent, 0), all = J.reduce((a, j) => a + j.size, 0), sec = (Date.now() - Math.min(...J.map((j) => j.t0))) / 1000, p = all ? done / all : 0; pill.firstChild.textContent = J.length > 1 ? T(`Uploading ${J.length} files`, `Subiendo ${J.length} archivos`) : T("Uploading ", "Subiendo ") + J[0].name;
    pill.children[1].textContent = p >= .995 ? T("Finishing…", "Terminando…") : Math.round(p * 100) + "%" + (sec > 1.5 && p > .02 ? " · " + left((all - done) / (done / sec), ES()) : ""); pill.style.setProperty("--p", Math.round(p * 100) + "%"); };
  const sizeOf = (b) => b instanceof Blob ? b.size : b instanceof ArrayBuffer ? b.byteLength : 0;
  root.fetch = (input, init) => { const u = typeof input === "string" ? input : "", o = init || {}, size = o.body ? sizeOf(o.body) : 0; if (size < 700000 || !/^post$/i.test(o.method || "") || !/(^|\/)api\/upload(\?|$)/.test(u) || o.signal) return go(input, init);
    return new Promise((ok, no) => { const x = new XMLHttpRequest(), j = { t0: Date.now(), sent: 0, size, name: (o.body.name || new URLSearchParams(u.split("?")[1] || "").get("name") || T("your file", "tu archivo")).slice(0, 60) }, end = () => { jobs.delete(j); paint(); };
      x.open("POST", u); x.responseType = "blob"; new Headers(o.headers || {}).forEach((v, k) => x.setRequestHeader(k, v)); x.upload.onprogress = (e) => { j.sent = e.loaded; paint(); };
      x.onload = () => { end(); const h = new Headers(); x.getAllResponseHeaders().trim().split(/\r?\n/).forEach((l) => { const i = l.indexOf(":"); if (i > 0) try { h.append(l.slice(0, i).trim(), l.slice(i + 1).trim()); } catch (e) {} }); ok(new Response([204, 205, 304].includes(x.status) ? null : x.response, { status: x.status, statusText: x.statusText, headers: h })); };
      x.onerror = x.onabort = x.ontimeout = () => { end(); no(new TypeError("Failed to fetch")); }; jobs.add(j); x.send(o.body); }); };

  /* ---------- a link answers at once, even when the next page is slow ---------- */
  let bar = null; const off = () => { if (bar) bar.remove(); bar = null; };
  addEventListener("click", (e) => { const a = of(e).closest && of(e).closest("a[href]"); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.origin !== location.origin || (a.pathname === location.pathname && a.search === location.search) || /\/calendar\/(m|api)\//.test(a.pathname)) return;
    off(); setTimeout(() => { if (bar) return; bar = doc.createElement("div"); bar.className = "cbf-go"; bar.setAttribute("aria-hidden", "true"); doc.body.append(bar); setTimeout(off, 8000); }, 90); });
  addEventListener("pageshow", off);
})(typeof window === "undefined" ? globalThis : window);
