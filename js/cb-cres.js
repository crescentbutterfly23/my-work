/* Cres, the caterpillar assistant: a small chat box in the Studio and in client dashboards.
   Asks /calendar/api/cres (Workers AI). The chat is kept per tab (sessionStorage) so it
   follows you from page to page; "New chat" clears it. Hidden with "cb-cres-off" in localStorage. */
(() => {
  if (window.__cbCres) return; window.__cbCres = 1;
  if (/^\/(signin|circle|l\/|work\/)/.test(location.pathname)) return;
  const OFF = "cb-cres-off", KEY = "cb-cres-chat";
  let chat = []; try { chat = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch (e) {}
  const es = (document.documentElement.lang || "").startsWith("es");
  const T = es ? { ask: "Pregúntale a Cres", ph: "Escribe aquí…", send: "Enviar", fresh: "Nueva charla", hide: "Ocultar a Cres", hi: "¡Hola! Soy Cres 🐛. Te ayudo a redactar textos, con ideas de marketing o a encontrar cosas en tu panel. ¿Qué necesitas?", think: "Cres está pensando…", copy: "Copiar", copied: "Copiado", note: "Cres puede equivocarse. Revisa antes de publicar." }
    : { ask: "Ask Cres", ph: "Type here…", send: "Send", fresh: "New chat", hide: "Hide Cres", hi: "Hi! I'm Cres 🐛. I can help you word things, give marketing ideas, or find your way around. What do you need?", think: "Cres is thinking…", copy: "Copy", copied: "Copied", note: "Cres can make mistakes. Check before you post." };
  const css = `
#cres-btn{position:fixed;right:18px;bottom:40px;z-index:2147482500;width:54px;height:54px;border-radius:50%;border:2px solid #14100f;background:#f4ece2;box-shadow:3px 3px 0 #14100f;cursor:pointer;display:grid;place-items:center;padding:0}
#cres-btn:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 #14100f}#cres-btn svg{width:38px;height:38px}
#cres{position:fixed;right:18px;bottom:106px;z-index:2147482500;width:min(380px,calc(100vw - 24px));height:min(540px,calc(100vh - 110px));background:#fffaf3;border:2px solid #14100f;border-radius:18px;box-shadow:5px 5px 0 #14100f;display:none;flex-direction:column;overflow:hidden;font:15px/1.45 system-ui,sans-serif;color:#14100f}
#cres.on{display:flex}
#cres header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:2px solid #14100f;background:#e9f2d8}#cres header b{flex:1;font-size:16px}
#cres header button{font:600 12px system-ui;background:none;border:1px solid #14100f;border-radius:99px;padding:4px 9px;cursor:pointer;color:inherit}
#cres .log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
#cres .m{max-width:88%;padding:8px 11px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}
#cres .m.a{background:#fff;border:1px solid #d8cfc2;align-self:flex-start;border-bottom-left-radius:4px}
#cres .m.u{background:#14100f;color:#f4ece2;align-self:flex-end;border-bottom-right-radius:4px}
#cres .m.e{background:#fde8e6;border:1px solid #b3261e;align-self:flex-start}
#cres .m .cp{display:block;margin-top:6px;font:600 11px system-ui;background:none;border:0;padding:0;color:#4f7a2a;cursor:pointer}
#cres form{display:flex;gap:6px;padding:10px;border-top:2px solid #14100f}
#cres textarea{flex:1;resize:none;height:44px;max-height:120px;border:1px solid #14100f;border-radius:12px;padding:8px 10px;font:inherit;background:#fff;color:inherit}
#cres form button{border:2px solid #14100f;background:#4f7a2a;color:#fff;border-radius:12px;padding:0 14px;font:700 13px system-ui;cursor:pointer}
#cres form button:disabled{opacity:.5}
#cres small{display:block;padding:0 12px 8px;color:#6b6157;font-size:11px}
@media (max-width:899px){#cres-btn{bottom:84px;width:48px;height:48px}#cres{bottom:142px;height:min(520px,calc(100vh - 170px))}}
@media print{#cres-btn,#cres{display:none!important}}`;
  const face = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="20" cy="40" r="12" fill="#8fbf4d" stroke="#14100f" stroke-width="2.5"/><circle cx="38" cy="30" r="15" fill="#a6d15a" stroke="#14100f" stroke-width="2.5"/><circle cx="33" cy="27" r="2.6" fill="#14100f"/><circle cx="43" cy="27" r="2.6" fill="#14100f"/><path d="M33 35q5 4 10 0" fill="none" stroke="#14100f" stroke-width="2.3" stroke-linecap="round"/><path d="M32 16q-3-8-8-9M44 16q3-8 8-9" fill="none" stroke="#14100f" stroke-width="2.3" stroke-linecap="round"/></svg>`;

  function start() {
    if (localStorage.getItem(OFF) === "1" || document.getElementById("cres-btn")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    const btn = document.createElement("button"); btn.id = "cres-btn"; btn.type = "button"; btn.title = T.ask; btn.setAttribute("aria-label", T.ask); btn.innerHTML = face;
    const box = document.createElement("section"); box.id = "cres"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Cres");
    box.innerHTML = `<header>${face.replace("<svg", '<svg style="width:28px;height:28px"')}<b>Cres</b><button type="button" data-a="new">${T.fresh}</button><button type="button" data-a="x" aria-label="Close">✕</button></header>
      <div class="log" aria-live="polite"></div><small>${T.note}</small><form><textarea placeholder="${T.ph}" aria-label="${T.ph}"></textarea><button>${T.send}</button></form>`;
    document.body.append(btn, box);
    const log = box.querySelector(".log"), ta = box.querySelector("textarea"), go = box.querySelector("form button");
    const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(chat.slice(-30))); } catch (e) {} };
    const add = (role, text) => { const d = document.createElement("div"); d.className = "m " + role; d.textContent = text;
      if (role === "a" && text !== T.hi) { const c = document.createElement("button"); c.type = "button"; c.className = "cp"; c.textContent = T.copy; c.onclick = () => { navigator.clipboard.writeText(text).then(() => { c.textContent = T.copied; setTimeout(() => c.textContent = T.copy, 1500); }); }; d.append(c); }
      log.append(d); log.scrollTop = log.scrollHeight; return d; };
    const paint = () => { log.innerHTML = ""; add("a", T.hi); chat.forEach((m) => add(m.role === "user" ? "u" : "a", m.content)); };
    paint();
    const client = () => { const q = new URLSearchParams(location.search).get("client"); if (q) return q; const h = decodeURIComponent(location.hash.slice(1)); return /^c-[\w-]+$/.test(h) ? h : ""; };
    const send = async () => { const q = ta.value.trim(); if (!q || go.disabled) return;
      ta.value = ""; chat.push({ role: "user", content: q }); save(); add("u", q); const w = add("a", T.think); go.disabled = true;
      try { const r = await fetch("/calendar/api/cres", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: chat, page: document.title, client: client() }) });
        const d = await r.json().catch(() => ({})); w.remove();
        if (!r.ok) { chat.pop(); save(); add("e", d.error || "Cres could not answer (" + r.status + ")."); ta.value = q; }
        else { chat.push({ role: "assistant", content: d.text }); save(); add("a", d.text); }
      } catch (e) { w.remove(); chat.pop(); save(); add("e", "No connection. Try again."); ta.value = q; }
      finally { go.disabled = false; ta.focus(); } };
    box.querySelector("form").onsubmit = (e) => { e.preventDefault(); send(); };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    const open = (on) => { box.classList.toggle("on", on); btn.setAttribute("aria-expanded", on); if (on) { ta.focus(); log.scrollTop = log.scrollHeight; } };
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
