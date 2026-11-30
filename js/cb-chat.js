/* Crescent Butterfly website support chat.
   Put on a page:  <div data-cb-chat="CLIENT_ID" data-lang="es"><button>Chat with us</button></div>
                   <script src="https://my-work.crescentbutterfly23.workers.dev/js/cb-chat.js" defer></script>
   The button keeps the look given to it in the web builder; the chat box takes its colours from it.
   Messages go to the client's hub and the Crescent Butterfly Studio; replies show up here. */
(function () {
  var me = document.currentScript, API = me && me.src ? new URL(me.src).origin + "/chat" : "/chat";
  var T = {
    es: { title: "Escríbenos", hi: "Hola, ¿en qué te podemos ayudar? Te respondemos aquí mismo.", name: "Tu nombre (opcional)", email: "Tu email, por si cerramos esto (opcional)", ph: "Escribe tu mensaje…", send: "Enviar", close: "Cerrar", wa: "O escríbenos por WhatsApp", err: "No se pudo enviar. Inténtalo de nuevo.", team: "Equipo", you: "Tú" },
    en: { title: "Chat with us", hi: "Hi! How can we help? We'll answer right here.", name: "Your name (optional)", email: "Your email, in case you close this (optional)", ph: "Write your message…", send: "Send", close: "Close", wa: "Or message us on WhatsApp", err: "Couldn't send. Please try again.", team: "Team", you: "You" }
  };
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function tok(cid) { var k = "cb-chat-" + cid, t = store(k); if (!t || !/^[A-Za-z0-9]{32}$/.test(t)) { var a = new Uint8Array(32), c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; crypto.getRandomValues(a); t = ""; for (var i = 0; i < 32; i++) t += c[a[i] % 62]; store(k, t); } return t; }
  function lum(rgb) { var m = (rgb || "").match(/\d+(\.\d+)?/g); if (!m) return 1; var f = function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(+m[0]) + .7152 * f(+m[1]) + .0722 * f(+m[2]); }
  function setup(box) {
    if (box.__cb) return; box.__cb = 1;
    var cid = box.getAttribute("data-cb-chat"), dl = box.getAttribute("data-lang") || "auto", lang = ((dl === "auto" ? navigator.language : dl) || "en").slice(0, 2) === "es" ? "es" : "en", L = T[lang];
    var wa = (box.getAttribute("data-wa") || "").replace(/[^\d]/g, ""), btn0 = box.querySelector("button,a") || box;
    var cs = getComputedStyle(btn0), accent = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) ? cs.backgroundColor : "#141414", on = lum(accent) > .45 ? "#141414" : "#ffffff";
    var label = (btn0.textContent || L.title).trim() || L.title, font = cs.fontFamily || "system-ui,sans-serif", radius = cs.borderRadius || "999px";
    box.style.display = "none";
    var host = document.createElement("div"); host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483000"; document.body.appendChild(host);
    var R = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    R.innerHTML = '<style>*{box-sizing:border-box}:host{all:initial}.b{font:600 15px/1 ' + font + ';background:' + accent + ';color:' + on + ';border:0;border-radius:' + radius + ';padding:14px 20px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.18);display:flex;gap:8px;align-items:center}.b svg{width:18px;height:18px}'
      + '.p{position:fixed;right:16px;bottom:16px;width:min(360px,calc(100vw - 32px));height:min(520px,calc(100vh - 32px));background:#fff;color:#141414;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;font:15px/1.45 ' + font + '}.p.o{display:flex}'
      + '.h{background:' + accent + ';color:' + on + ';padding:14px 16px;display:flex;justify-content:space-between;align-items:center;font-weight:700}.h button{background:none;border:0;color:inherit;font-size:22px;line-height:1;cursor:pointer;padding:4px 8px}'
      + '.l{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f6f6f5}.m{max-width:85%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}.m.t{background:#fff;align-self:flex-start;border:1px solid #e6e6e4}.m.y{background:' + accent + ';color:' + on + ';align-self:flex-end}.m small{display:block;opacity:.65;font-size:11px;margin-top:3px}'
      + '.f{padding:10px;display:grid;gap:6px;border-top:1px solid #e6e6e4}.f input,.f textarea{font:inherit;font-size:16px;border:1px solid #d6d6d3;border-radius:10px;padding:9px 10px;width:100%;resize:none}.f .r{display:flex;gap:6px}.f .r textarea{flex:1}.f .s{background:' + accent + ';color:' + on + ';border:0;border-radius:10px;padding:0 16px;font-weight:700;cursor:pointer}.e{color:#b3261e;font-size:13px}.w{font-size:13px;text-align:center;color:#555}.w a{color:inherit}.hp{position:absolute;left:-9999px}</style>'
      + '<button class="b" type="button" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span></span></button>'
      + '<div class="p" role="dialog" aria-label=""><div class="h"><span></span><button type="button" aria-label="' + L.close + '">×</button></div><div class="l" aria-live="polite"></div><form class="f"><input class="hp" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true"><input name="n" autocomplete="name" placeholder="' + L.name + '"><input name="e" type="email" autocomplete="email" placeholder="' + L.email + '"><div class="r"><textarea name="t" rows="2" placeholder="' + L.ph + '" required></textarea><button class="s">' + L.send + '</button></div><div class="e" hidden></div>' + (wa ? '<div class="w"><a href="https://wa.me/' + wa + '" target="_blank" rel="noopener">' + L.wa + '</a></div>' : '') + '</form></div>';
    var q = function (s) { return R.querySelector(s); }, b = q(".b"), p = q(".p"), list = q(".l"), f = q("form"), er = q(".e"), t = tok(cid), timer = 0, msgs = [];
    q(".b span").textContent = label; q(".h span").textContent = label; p.setAttribute("aria-label", label);
    if (store("cb-chat-n-" + cid)) { f.n.style.display = f.e.style.display = "none"; }
    function draw() { list.innerHTML = ""; var all = [{ from: "team", text: L.hi }].concat(msgs); all.forEach(function (m) { var d = document.createElement("div"); d.className = "m " + (m.from === "team" ? "t" : "y"); d.textContent = m.text; if (m.at) { var s = document.createElement("small"); s.textContent = new Date(m.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); d.appendChild(s); } list.appendChild(d); }); list.scrollTop = list.scrollHeight; }
    function pull() { fetch(API + "?client=" + encodeURIComponent(cid) + "&token=" + t).then(function (r) { return r.json(); }).then(function (j) { if (j.msgs && j.msgs.length !== msgs.length) { msgs = j.msgs; draw(); } }).catch(function () {}); }
    function open(o) { p.classList.toggle("o", o); b.style.display = o ? "none" : ""; b.setAttribute("aria-expanded", o); clearInterval(timer); if (o) { draw(); pull(); timer = setInterval(pull, 8000); f.t.focus(); } else b.focus(); }
    b.onclick = function () { open(true); }; q(".h button").onclick = function () { open(false); };
    f.t.onkeydown = function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); f.requestSubmit ? f.requestSubmit() : f.onsubmit(e); } };
    f.onsubmit = function (e) { e.preventDefault(); var text = f.t.value.trim(); if (!text) return; er.hidden = true; var sb = q(".s"); sb.disabled = true;
      fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client: cid, token: t, text: text, name: f.n.value, email: f.e.value, page: location.href.slice(0, 300), _gotcha: f._gotcha.value }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || L.err); return j; }); })
        .then(function (j) { msgs = j.msgs || msgs; f.t.value = ""; if (f.n.value || f.e.value) { store("cb-chat-n-" + cid, "1"); f.n.style.display = f.e.style.display = "none"; } draw(); })
        .catch(function (x) { er.textContent = x.message || L.err; er.hidden = false; }).then(function () { sb.disabled = false; }); };
    if (store("cb-chat-n-" + cid)) pull();
  }
  function go() { var n = document.querySelectorAll("[data-cb-chat]"); for (var i = 0; i < n.length; i++) setup(n[i]); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
