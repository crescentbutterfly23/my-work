/* Cres, the caterpillar assistant: a small chat box in the Studio and in client dashboards.
   Asks /calendar/api/cres (Workers AI). The chat is kept per tab (sessionStorage) so it
   follows you from page to page; "New chat" clears it. Hidden with "cb-cres-off" in localStorage. */
(() => {
  if (window.__cbCres) return; window.__cbCres = 1;
  if (/^\/(signin|circle|l\/|work\/)/.test(location.pathname)) return;
  const OFF = "cb-cres-off", KEY = "cb-cres-chat";
  let chat = []; try { chat = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch (e) {}
  let es = (document.documentElement.lang || "").startsWith("es"), T;
  const texts = () => es ? { ask: "Pregúntale a Cres", ph: "Escribe aquí…", send: "Enviar", fresh: "Nueva charla", hide: "Ocultar a Cres", hi: "¡Hola! Soy Cres, la oruguita del estudio. Te ayudo a escribir textos, a pensar ideas de marketing o a encontrar cosas en tu panel. ¿En qué andamos hoy?", think: "Cres está pensando, mordisqueando una hojita…", copy: "Copiar", copied: "Copiado", note: "Cres puede equivocarse. Revisa antes de publicar." }
    : { ask: "Ask Cres", ph: "Type here…", send: "Send", fresh: "New chat", hide: "Hide Cres", hi: "Hi! I'm Cres, the studio's little caterpillar. I can help you word things, dream up marketing ideas, or find your way around. What are we working on today?", think: "Cres is thinking, nibbling a leaf…", copy: "Copy", copied: "Copied", note: "Cres can make mistakes. Check before you post." };
  T = texts();
  const css = `
#cres-btn{position:fixed;right:18px;bottom:40px;z-index:2147482500;width:58px;height:58px;border-radius:50%;border:2px solid #14100f;background:#fdf6e8;overflow:hidden;box-shadow:3px 3px 0 #14100f;cursor:pointer;display:grid;place-items:center;padding:0}
#cres-btn:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 #14100f}#cres-btn cres-avatar{width:100%;height:100%;display:block}
#cres header cres-avatar{width:36px;height:36px;border-radius:50%;border:1.5px solid #14100f}
#cres .m .go{display:inline-block;margin-top:8px;font:700 12px system-ui;color:#fff;background:#4f7a2a;border:1.5px solid #14100f;border-radius:99px;padding:4px 11px;text-decoration:none}
#cres .m .tag{display:block;margin-top:6px;font:600 10px system-ui;color:#8a7f73;text-transform:uppercase;letter-spacing:.04em}
#cres{position:fixed;right:18px;bottom:40px;z-index:2147482500;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 60px));background:#fffaf3;border:2px solid #14100f;border-radius:18px;box-shadow:5px 5px 0 #14100f;display:none;flex-direction:column;overflow:hidden;font:15px/1.45 system-ui,sans-serif;color:#14100f}
#cres.on{display:flex}#cres-btn[hidden]{display:none}
#cres header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:2px solid #14100f;background:#e9f2d8}#cres header b{flex:1;font-size:16px}
#cres header button{font:600 12px system-ui;background:none;border:1px solid #14100f;border-radius:99px;padding:4px 9px;cursor:pointer;color:inherit}
#cres .log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
#cres .m{max-width:88%;padding:8px 11px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}
#cres .m.a{background:#fff;border:1px solid #d8cfc2;align-self:flex-start;border-bottom-left-radius:4px}
#cres .m.u{background:#14100f;color:#f4ece2;align-self:flex-end;border-bottom-right-radius:4px}
#cres .m.e{background:#fde8e6;border:1px solid #b3261e;align-self:flex-start}
#cres .m .cp{display:block;margin-top:6px;font:600 11px system-ui;background:none;border:0;padding:0;color:#4f7a2a;cursor:pointer}
#cres .qk{display:flex;gap:6px;padding:8px 12px 0;flex-wrap:wrap}#cres .qk button{font:600 12px system-ui;background:#fff;border:1.5px solid #14100f;border-radius:99px;padding:5px 10px;cursor:pointer;color:inherit}
#cres .qk button.on{background:#14100f;color:#fff}
#cres .fl{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}#cres .fl li{display:flex;gap:8px;align-items:center;justify-content:space-between;background:#faf6ef;border-radius:10px;padding:6px 8px;font-size:13.5px}
#cres .fl a{color:#14100f;font-weight:600;word-break:break-word}#cres .fl small a{font-weight:500;color:#4f7a2a;white-space:nowrap}
#cres .rq{display:grid;gap:6px;margin-top:8px}#cres .rq input,#cres .rq textarea{font:inherit;font-size:14px;border:1px solid #14100f;border-radius:10px;padding:6px 8px;background:#fff;color:inherit;width:100%;box-sizing:border-box}#cres .rq textarea{min-height:70px;resize:vertical}
#cres .rq button{justify-self:start;border:2px solid #14100f;background:#4f7a2a;color:#fff;border-radius:99px;padding:5px 14px;font:700 13px system-ui;cursor:pointer}
#cres form{display:flex;gap:6px;padding:10px;border-top:2px solid #14100f}
#cres textarea{flex:1;resize:none;height:44px;max-height:120px;border:1px solid #14100f;border-radius:12px;padding:8px 10px;font:inherit;background:#fff;color:inherit}
#cres form button{border:2px solid #14100f;background:#4f7a2a;color:#fff;border-radius:12px;padding:0 14px;font:700 13px system-ui;cursor:pointer}
#cres form button:disabled{opacity:.5}
#cres small{display:block;padding:0 12px 8px;color:#6b6157;font-size:11px}
@media (max-width:899px){#cres-btn{bottom:calc(96px + env(safe-area-inset-bottom,0px));right:12px;width:48px;height:48px}#cres{bottom:calc(96px + env(safe-area-inset-bottom,0px));height:min(540px,calc(100dvh - 130px))}}
@media print{#cres-btn,#cres{display:none!important}}`;
  const face = `<cres-avatar state="idle"></cres-avatar>`; // animated Cres (js/cres-avatar.js); his mood follows the chat
  if (!customElements.get("cres-avatar") && !document.querySelector('script[src^="/js/cres-avatar.js"]')) { const s = document.createElement("script"); s.src = "/js/cres-avatar.js?v=10"; document.head.append(s); }

  const CLIENT = location.pathname.startsWith("/calendar") && !document.documentElement.classList.contains("cb-studio");
  async function start() {
    if (localStorage.getItem(OFF) === "1" || document.getElementById("cres-btn")) return;
    // a client's dashboard language (their own choice, or their brand guide's), so Cres's buttons and greeting match it
    if (CLIENT && !es) { try { const m = await (await fetch("/calendar/api/me", { credentials: "same-origin" })).json(); if (m.lang === "es") { es = true; T = texts(); } } catch (e) {} }
    if (document.getElementById("cres-btn")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    const btn = document.createElement("button"); btn.id = "cres-btn"; btn.type = "button"; btn.title = T.ask; btn.setAttribute("aria-label", T.ask); btn.innerHTML = face;
    const box = document.createElement("section"); box.id = "cres"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Cres");
    box.innerHTML = `<header>${face}<b>Cres</b><button type="button" data-a="new">${T.fresh}</button><button type="button" data-a="x" aria-label="Close"><svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></header>
      <nav class="qk"><button type="button" data-q="find">${es ? "Buscar archivo" : "Find a file"}</button>${CLIENT ? `<button type="button" data-q="req">${es ? "Nueva solicitud" : "New request"}</button>` : ""}</nav>
      <div class="log" aria-live="polite"></div><small>${T.note}</small><form><textarea placeholder="${T.ph}" aria-label="${T.ph}"></textarea><button>${T.send}</button></form>`;
    document.body.append(btn, box);
    const mini = btn.querySelector("cres-avatar"), head = box.querySelector("header cres-avatar");
    let tm = 0; const mood = (s) => { clearTimeout(tm); clearTimeout(head._r); head._rest = null; head.state = s; }, // a new mood ends any reaction still playing
      oops = () => { mood("confused"); react("error", 1200); tm = setTimeout(() => mood("idle"), 6000); }, react = (s, ms) => { if (head.react) head.react(s, ms); else head.state = s; };
    const log = box.querySelector(".log"), ta = box.querySelector("textarea"), go = box.querySelector("form button");
    const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(chat.slice(-30))); } catch (e) {} };
    // the AI writes **bold** and "* " lists: show them as bold words and bullets
    const rich = (d, t) => String(t || "").replace(/^[*-] +/gm, "• ").split(/\*\*([^*\n]+)\*\*/).forEach((p, i) => { if (i % 2) { const b = document.createElement("b"); b.textContent = p; d.append(b); } else if (p) d.append(p); });
    const add = (role, text, extra) => { const d = document.createElement("div"); d.className = "m " + role; if (role === "a") { rich(d, text); text = d.textContent; } else d.textContent = text; extra = extra || {};
      if (extra.link && /^\/[\w\/.-]*$/.test(extra.link)) { const a = document.createElement("a"); a.className = "go"; a.href = extra.link; a.textContent = es ? "Ir allí →" : "Go there →"; d.append(document.createElement("br"), a); }
      if (role === "a" && text !== T.hi && !extra.action && !extra.found) { const c = document.createElement("button"); c.type = "button"; c.className = "cp"; c.textContent = T.copy; c.onclick = () => { navigator.clipboard.writeText(text).then(() => { c.textContent = T.copied; setTimeout(() => c.textContent = T.copy, 1500); }); }; d.append(c); }
      if (Array.isArray(extra.found) && extra.found.length) { const ul = document.createElement("ul"); ul.className = "fl";
        for (const f of extra.found) { const li = document.createElement("li"), a = document.createElement("a"); a.href = f.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = f.name;
          const sm = document.createElement("small"), pg = document.createElement("a"); pg.href = f.page; pg.textContent = es ? "Ver dónde está" : "Show where"; sm.append(pg); li.append(a, sm); ul.append(li); }
        d.append(ul); }
      if (extra.action === "request") reqForm(d, extra);
      if (extra.from === "ai") { const g = document.createElement("span"); g.className = "tag"; g.textContent = es ? "Respuesta de la IA" : "AI answer"; d.append(g); }
      log.append(d); log.scrollTop = log.scrollHeight; return d; };
    function reqForm(d, m) { // send what the client needs to their designer as a new request in Messages
      if (m.sent) { const a = document.createElement("a"); a.className = "go"; a.href = "/calendar/messages.html"; a.textContent = (es ? "Enviada. Ver en Mensajes" : "Sent. See it in Messages") + " →"; d.append(document.createElement("br"), a); return; }
      const f = document.createElement("form"); f.className = "rq"; const t = document.createElement("input"), x = document.createElement("textarea"), b = document.createElement("button");
      t.placeholder = es ? "Título, p. ej. Flyer para el sábado" : "Title, e.g. Flyer for Saturday"; t.maxLength = 60; t.value = m.title || ""; x.placeholder = es ? "Detalles: qué necesitas, para cuándo, tamaños, textos…" : "Details: what you need, by when, sizes, wording…"; x.value = m.details || ""; b.textContent = es ? "Enviar a mi diseñadora" : "Send to my designer";
      f.append(t, x, b); d.append(f);
      f.onsubmit = async (e) => { e.preventDefault(); const name = t.value.trim(), text = x.value.trim(); if (!name || !text) { (name ? x : t).focus(); return; }
        b.disabled = true; b.textContent = es ? "Enviando…" : "Sending…";
        try { const cid = m.cid || (await (await fetch("/calendar/api/me", { credentials: "same-origin" })).json()).clientId; if (!cid) throw new Error("no client");
          let tp = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "req"; tp += "-" + Date.now().toString(36).slice(-5);
          const at = new Date().toISOString(), J = { "content-type": "application/json" };
          let r = await fetch("/calendar/api/docs/mtopics/" + cid + "-" + tp, { method: "PUT", credentials: "same-origin", headers: J, body: JSON.stringify({ clientId: cid, name, by: "client", at, kind: "request", members: [] }) }); if (!r.ok) throw new Error();
          const id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          r = await fetch("/calendar/api/docs/msgs/" + id, { method: "PUT", credentials: "same-origin", headers: J, body: JSON.stringify({ clientId: cid, from: "client", text, files: [], at, channel: "web", topic: tp }) }); if (!r.ok) throw new Error();
          m.sent = true; save(); f.remove(); reqForm(d, m);
        } catch (er) { b.disabled = false; b.textContent = es ? "No se pudo enviar. Reintentar" : "Couldn't send. Try again"; } };
    }
    let findMode = false;
    const paint = () => { log.innerHTML = ""; add("a", T.hi); chat.forEach((m) => add(m.role === "user" ? "u" : "a", m.content, m)); };
    paint();
    const client = () => { const q = new URLSearchParams(location.search).get("client"); if (q) return q; const h = decodeURIComponent(location.hash.slice(1)); return /^c-[\w-]+$/.test(h) ? h : ""; };
    const send = async () => { const q = ta.value.trim(); if (!q || go.disabled) return; const find = findMode ? q : ""; setFind(false);
      ta.value = ""; chat.push({ role: "user", content: q }); save(); add("u", q); const w = add("a", T.think); go.disabled = true; mood("thinking");
      try { const r = await fetch("/calendar/api/cres", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: chat.map((m) => ({ role: m.role, content: m.content })), page: document.title, client: client(), ...(find ? { find } : {}) }) });
        const d = await r.json().catch(() => ({})); w.remove();
        if (!r.ok) { oops(); chat.pop(); save(); add("e", d.error || (es ? "Cres se enredó un poquito y no pudo responder (" : "Cres got a little tangled up and couldn’t answer (") + r.status + ")."); ta.value = q; }
        else { const m = { role: "assistant", content: d.text, link: d.link || null, from: d.from, found: d.found, action: d.action, cid: d.cid };
          if (d.action === "request") { m.details = q; m.title = q.replace(/^(hi|hola|please|por favor)[, ]*/i, "").split(/[.!?\n]/)[0].slice(0, 60); } chat.push(m); save(); add("a", d.text, m);
          const talk = Math.min(4200, 700 + String(d.text || "").length * 18); mood("talking"); // he "says" the answer, then reacts to it
          tm = setTimeout(() => { mood("idle"); react(d.action === "request" || (d.found && d.found.length) ? "happy" : Math.random() < .5 ? "wink" : "happy", 1500); }, talk); }
      } catch (e) { oops(); w.remove(); chat.pop(); save(); add("e", es ? "Se cayó la conexión, como una hoja con el viento. Inténtalo de nuevo." : "The connection blew away like a leaf in the wind. Try again."); ta.value = q; }
      finally { go.disabled = false; ta.focus(); } };
    const setFind = (on) => { findMode = on; const fb = box.querySelector('[data-q="find"]'); fb.classList.toggle("on", on); ta.placeholder = on ? (es ? "¿Cómo se llama el archivo?" : "What's the file called?") : T.ph; };
    box.querySelector(".qk").onclick = (e) => { const b = e.target.closest("[data-q]"); if (!b) return;
      if (b.dataset.q === "find") { setFind(!findMode); ta.focus(); }
      if (b.dataset.q === "req") { const m = { role: "assistant", content: es ? "Cuéntame qué necesitas y se lo envío a tu diseñadora." : "Tell me what you need and I'll send it to your designer.", action: "request", from: "saved" }; chat.push(m); save(); add("a", m.content, m); setTimeout(() => { const i = log.querySelector(".m:last-child .rq input"); if (i) i.focus(); }, 0); } };
    box.querySelector("form:not(.rq)").onsubmit = (e) => { e.preventDefault(); send(); };
    ta.addEventListener("input", () => { if (["idle", "listening", "confused", "sleeping"].includes(head.state)) mood(ta.value.trim() ? "listening" : "idle"); });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    // two quiet minutes and he falls asleep; any movement wakes him
    let last = Date.now(); const wake = () => { last = Date.now(); for (const c of [mini, head]) if (c.state === "sleeping") c.state = "idle"; };
    for (const n of ["pointermove", "pointerdown", "keydown", "scroll"]) addEventListener(n, wake, { passive: true, capture: true });
    setInterval(() => { if (Date.now() - last > 120000) for (const c of [mini, head]) if (c.state === "idle") c.state = "sleeping"; }, 10000);
    const open = (on) => { box.classList.toggle("on", on); btn.hidden = on; if (!on) btn.focus(); btn.setAttribute("aria-expanded", on); if (on) { ta.focus(); log.scrollTop = log.scrollHeight; mood("idle"); react("surprised", 700); } else { mini.state = "idle"; if (mini.react) mini.react("wink", 900); } };
    btn.onclick = () => open(!box.classList.contains("on"));
    box.querySelector("header").onclick = (e) => { const a = e.target.closest("[data-a]"); if (!a) return;
      if (a.dataset.a === "x") open(false);
      if (a.dataset.a === "new") { chat = []; save(); paint(); ta.focus(); }
    };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box.classList.contains("on")) open(false); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.cbCresShow = () => { localStorage.removeItem(OFF); start(); }; // bring Cres back after "Hide Cres"
})();
