/* dropdowns everywhere: our own arrow with room on its right (the browser's sat against the edge) */
(() => { const s = document.createElement('style'); s.textContent = 'select:not([multiple]):not([size]){-webkit-appearance:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23888%27 stroke-width=%273%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 14px center!important;background-size:12px!important;padding-right:38px!important}'; (document.head || document.documentElement).append(s); })();
/* in-app dialogs (prompt / confirm / alert replacements) */
if (!window.cbAsk && !document.querySelector('script[src*="cb-dialog"]')) { const s = document.createElement('script'); s.src = '/js/cb-dialog.js?v=2'; document.head.append(s); }
/* Client hub look: neutral greys plus ONE accent from the client's own brand.
   No studio branding — the header shows the client's logo. */
(function () {
  const lum = h => { const m = String(h).replace('#', ''); const n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
  const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  window.cbHubAccent = brand => {
    const cs = ((brand && brand.colors) || []).map(c => c.hex).filter(h => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h || ''));
    // most colourful brand colour that white text can sit on; otherwise the darkest; otherwise neutral black
    const sat = h => { const m = h.replace('#', ''), n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return Math.max(r, g, b) - Math.min(r, g, b); };
    return cs.filter(h => con(h, '#ffffff') >= 3).sort((a, b) => sat(b) - sat(a))[0] || cs.sort((a, b) => lum(a) - lum(b)).find(h => con(h, '#ffffff') >= 4.5) || '#1a1a1a';
  };
  // on a dark page a dark brand color disappears, and the main button with it: lift it until both it and its white words show
  window.cbHubLift = a => { const m = a.replace('#', ''), n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16), p = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; let out = a;
    for (let k = 0; k <= 1 && con(out, '#1c1c1c') < 3; k += .04) { const h = '#' + p.map(v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join(''); if (con(h, '#ffffff') < 3) break; out = h; } return out; };
  window.cbApplyHub = (brand, client) => {
    // the Workshop add-on: a link in the header, before Messages
    const nv = document.querySelector('header nav');
    const phoneM = matchMedia('(max-width:700px)').matches && nv && nv.querySelector('.cbn-m a[href*="make.html"]'); // phones: inside Marketing, so the menu stays on one line
    if (nv && client && client.workshop && !nv.querySelector('#navWs')) { const w = document.createElement('a'); w.href = '/workshop/'; w.target = '_blank'; w.rel = 'noopener'; w.id = 'navWs'; w.textContent = 'Workshop'; // always its own tab
      const ref = nv.querySelector(':scope > #navMsg') || nv.querySelector(':scope > a[href="/signout"]'); if (phoneM) { w.setAttribute('role', 'menuitem'); phoneM.after(w); } else nv.insertBefore(w, ref || null); } // only a direct child can be the anchor (the menu may have grouped links into dropdowns)
    const a = cbHubAccent(brand), r = document.documentElement.style;
    const two = `light-dark(${a}, ${cbHubLift(a)})`; r.setProperty('--accent', two); r.setProperty('--rose', two);
    r.setProperty('--rose2', `color-mix(in srgb, ${a} 11%, var(--bg))`);
    // header logo: the brand's version made for light backgrounds; otherwise its logo on its own brand colour
    const gl = ((brand && brand.guide && brand.guide.logos) || []), light = gl.find(l => l.bg && lum(l.bg) > .6), first = gl[0];
    const logo = (light && light.url) || (first && first.url) || (brand && brand.logo) || (client && client.avatar) || '', tile = !light && first && first.bg ? first.bg : '';
    const name = (client && client.client) || (brand && brand.name) || '';
    // dark theme: use the version made for dark backgrounds, or keep the light one on its own light tile so it doesn't vanish
    const hd = document.querySelector('header'), hb = hd ? getComputedStyle(hd).backgroundColor.match(/\d+(\.\d+)?/g) : null, darkHdr = hb && hb.length >= 3 && (0.2126 * hb[0] + 0.7152 * hb[1] + 0.0722 * hb[2]) / 255 < .4;
    const darkL = darkHdr && gl.find(l => l.bg && lum(l.bg) < .4 && l.url), logo2 = darkL ? darkL.url : logo, tile2 = darkL ? '' : (darkHdr ? ((light && light.bg) || tile || '#fff') : tile);
    document.querySelectorAll('.mk').forEach(i => { const logo = logo2, tile = tile2; if (logo) { i.src = logo; i.alt = name; i.hidden = false; if (tile) { i.style.background = tile; i.style.padding = '4px 8px'; i.style.borderRadius = '8px'; } } else i.hidden = true; });
    document.querySelectorAll('.hubname').forEach(e => e.textContent = name);
    if (logo) { let l = document.querySelector('link[rel=icon]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.append(l); } l.href = logo; }
    if (name) document.title = document.title.replace(/ · .*$/, '') + ' · ' + name;
  };
})();

/* Feedback and bug reports about the tool: a small button on every hub page (clients only). */
(function () {
  const API = '/calendar/api/';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ES = window.cbI18n ? cbI18n.lang === 'es' : /^es/.test(navigator.language || '');
  const L = ES ? { btn: 'Comentarios', title: 'Cuéntanos', sub: '¿Algo no funciona o tienes una idea para mejorar esta herramienta? Llega directo a tu diseñadora.', bug: 'Algo no funciona', idea: 'Una idea', other: 'Otro comentario', ph: '¿Qué pasó o qué te gustaría? Si es un error, dinos qué estabas haciendo.', shot: 'Añadir captura de pantalla (opcional)', send: 'Enviar', cancel: 'Cancelar', ok: '¡Gracias! Lo recibimos.', fail: 'No se pudo enviar' }
    : { btn: 'Feedback', title: 'Tell us', sub: 'Something not working, or an idea to make this tool better? It goes straight to your designer.', bug: 'Something’s not working', idea: 'An idea', other: 'Other feedback', ph: 'What happened, or what would you like? For a bug, tell us what you were doing.', shot: 'Add a screenshot (optional)', send: 'Send', cancel: 'Cancel', ok: 'Thank you! We got it.', fail: 'Couldn’t send' };
  const css = `.cbfb-b{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:60;font:600 13.5px Inter,system-ui,sans-serif;padding:9px 14px;border-radius:999px;border:1px solid var(--line,#e6e6e4);background:var(--bg,#fff);color:var(--ink,#161616);box-shadow:0 4px 14px rgba(0,0,0,.12);cursor:pointer;display:flex;gap:6px;align-items:center}
.cbfb-b svg,.cbfb-n svg{width:16px;height:16px}.cbfb-n{all:unset;cursor:pointer;font-weight:600;font-size:14px;padding:7px 12px;border-radius:999px;display:inline-flex;gap:6px;align-items:center}.cbfb-n:hover{background:var(--rose2,#efefef)}.cbfb-n:focus-visible{outline:2px solid var(--accent,#161616)}@media(max-width:600px){.cbfb-n{padding:6px 9px;font-size:13px}}.cbfb-d{border:0;border-radius:16px;padding:0;width:min(480px,94vw);background:var(--bg,#fff);color:var(--ink,#161616);box-shadow:0 20px 60px rgba(0,0,0,.3)}.cbfb-d::backdrop{background:rgba(0,0,0,.4)}
.cbfb-d form{padding:20px;display:grid;gap:12px;font:15px/1.45 Inter,system-ui,sans-serif}.cbfb-d h2{margin:0;font:650 20px Inter,system-ui,sans-serif}.cbfb-d p{margin:0;color:var(--mute,#6b6b6b);font-size:14px}
.cbfb-t{display:flex;gap:6px;flex-wrap:wrap}.cbfb-t label{display:flex;gap:6px;align-items:center;border:1.5px solid var(--line,#e6e6e4);border-radius:999px;padding:7px 12px;font-size:14px;cursor:pointer}.cbfb-t label:has(input:checked){border-color:var(--ink,#161616);background:var(--panel,#f6f6f5)}.cbfb-t input{accent-color:var(--ink,#161616);margin:0}
.cbfb-d textarea{font:16px Inter,system-ui,sans-serif;min-height:120px;border:1.5px solid var(--line,#e6e6e4);border-radius:10px;padding:10px;resize:vertical;background:var(--bg,#fff);color:inherit}.cbfb-d .f{font-size:14px}
.cbfb-a{display:flex;justify-content:flex-end;gap:8px}.cbfb-a button{font:600 14.5px Inter,system-ui,sans-serif;padding:10px 16px;border-radius:999px;border:1.5px solid var(--line,#e6e6e4);background:var(--bg,#fff);color:inherit;cursor:pointer}.cbfb-a .p{background:var(--ink,#161616);color:var(--bg,#fff);border-color:var(--ink,#161616)}
.cbfb-m{font-size:14px;min-height:1em}@media print{.cbfb-b{display:none}}`;
  async function go() {
    if (window.__cbfb) return; window.__cbfb = 1;
    let me; try { me = await (await fetch(API + 'me')).json(); } catch (e) { return; }
    if (!me || me.designer || !me.clientId) return;
    const s = document.createElement('style'); s.textContent = css; document.head.append(s);
    const b = document.createElement('button'); b.className = 'cbfb-b'; b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3M12 13.5v.01"/></svg>' + esc(L.btn);
    const out = document.querySelector('header nav a[href*="logout"]');
    if (out) { b.className = 'cbfb-n'; b.setAttribute('role', 'menuitem'); out.parentNode.insertBefore(b, out); } else document.body.append(b);
    const d = document.createElement('dialog'); d.className = 'cbfb-d';
    d.innerHTML = `<form method="dialog"><h2>${esc(L.title)}</h2><p>${esc(L.sub)}</p><div class="cbfb-t" role="radiogroup">${[['bug', L.bug], ['idea', L.idea], ['other', L.other]].map(([v, t], i) => `<label><input type="radio" name="ty" value="${v}"${i ? '' : ' checked'}> ${esc(t)}</label>`).join('')}</div>
      <textarea name="tx" required maxlength="4000" placeholder="${esc(L.ph)}" aria-label="${esc(L.title)}"></textarea><label class="f">${esc(L.shot)}<br><input type="file" name="sh" accept="image/*"></label>
      <p class="cbfb-m" aria-live="polite"></p><div class="cbfb-a"><button type="button" data-x>${esc(L.cancel)}</button><button class="p">${esc(L.send)}</button></div></form>`;
    document.body.append(d);
    const f = d.querySelector('form'), m = d.querySelector('.cbfb-m');
    b.onclick = () => { m.textContent = ''; d.showModal(); f.tx.focus(); };
    d.querySelector('[data-x]').onclick = () => d.close();
    f.onsubmit = async e => { e.preventDefault(); const btn = f.querySelector('.p'); btn.disabled = true; m.textContent = '…';
      try {
        const files = [], file = f.sh.files[0];
        if (file) { const q = 'kind=feedback&nodrive=1&name=' + encodeURIComponent(file.name); const r = window.cbUploadPhoto ? await cbUploadPhoto(API, file, 'kind=feedback&nodrive=1') : await (await fetch(API + 'upload?' + q, { method: 'POST', headers: { 'content-type': file.type || 'image/png' }, body: file })).json(); if (r && r.url) files.push({ name: file.name, url: r.url, type: file.type || 'image/png' }); }
        const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const r = await fetch(API + 'docs/feedback/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: f.ty.value, text: f.tx.value.trim(), page: location.pathname.replace('/calendar/', '') + location.hash, device: (navigator.userAgent || '').slice(0, 200), files }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || L.fail);
        f.reset(); m.textContent = L.ok; setTimeout(() => d.close(), 1400);
      } catch (x) { m.textContent = L.fail + ': ' + x.message; }
      btn.disabled = false; };
  }
  if (!/\/desk\//.test(location.pathname)) document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
})();

/* Two things stay at the top while you scroll: the studio's "‹ Studio" bar (when it's there) and the page's header.
   --cb-bar is the bar's height and --cb-top is both together, so the bar never covers the client's logo and
   side panels stop below them. On a phone only the bar stays; the header scrolls away to leave room. */
const cbPin = (() => {
  const st = document.createElement('style'); st.textContent = `body>header{top:var(--cb-bar,0px)!important}@media(max-width:700px){html.cb-barred{--hh:0px!important}html.cb-barred body>header{position:static!important}}`; document.head.append(st);
  const root = document.documentElement; let bar = null, hd = null;
  const fit = () => { const b = bar ? bar.offsetHeight : 0, stuck = hd && getComputedStyle(hd).position === 'sticky'; root.style.setProperty('--cb-bar', b + 'px'); root.style.setProperty('--cb-top', b + (stuck ? hd.offsetHeight : 0) + 'px'); };
  const ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
  const go = () => { hd = document.querySelector('body>header'); if (hd && ro) ro.observe(hd); addEventListener('resize', fit); fit(); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
  return (el) => { bar = el; root.classList.add('cb-barred'); document.body.prepend(el); if (ro) ro.observe(el); fit(); };
})();

/* TEST AS CLIENT bar (owner only, temporary): start from a client's dashboard preview, stop any time; ends by itself after an hour. */
(function () {
  if (/\/desk\//.test(location.pathname)) return;
  const go = async () => {
    let me; try { me = await (await fetch('/calendar/api/me')).json(); } catch (e) { return; }
    const cid = new URLSearchParams(location.search).get('client');
    const bar = document.createElement('div'); bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:sticky;top:0;z-index:70;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px 14px;font:600 14px Inter,system-ui,sans-serif;background:var(--accent,#14100f);color:#fff';
    const btn = (t) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'font:700 13px Inter,system-ui,sans-serif;padding:6px 12px;border-radius:999px;border:0;background:#fff;color:var(--accent,#14100f);cursor:pointer'; return b; };
    // Opening a client's dashboard from the Studio goes straight into "test as this client", so the owner sees exactly
    // what the client sees. "Designer view" (remembered for this tab) turns that off.
    // only the client's dashboard itself opens in client view; Studio tools that take ?client= (videos, posts, documents) stay in designer view
    const isDash = /\/calendar\/home\.html$/.test(location.pathname);
    const want = (me.testing && cid && cid !== me.clientId) || (!me.testing && isDash && me.designer && me.owner && cid && sessionStorage.getItem('cb-designer-view') !== '1');
    const tries = +(sessionStorage.getItem('cb-testas-try') || 0); // never loop if the browser refuses the test cookie
    if (want && tries < 2) { sessionStorage.setItem('cb-testas-try', tries + 1); sessionStorage.setItem('cb-testas-tab', cid); // only this tab is in client view (js/cb-i18n.js)
      const r = await fetch('/calendar/api/test-as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: cid }) }).catch(() => null);
      if (r && r.ok) { location.replace(location.pathname + location.search + location.hash); return; } }
    sessionStorage.removeItem('cb-testas-try');
    if (me.testing) {
      bar.style.background = '#ba132f';
      const back = document.createElement('a'); back.href = sessionStorage.getItem('cb-last-desk') || '/desk/clients.html#' + encodeURIComponent(me.clientId); back.textContent = '‹ Studio'; back.style.cssText = 'color:#fff;font-weight:600;margin-right:auto;text-decoration:none';
      back.onclick = async (e) => { e.preventDefault(); sessionStorage.removeItem('cb-testas-tab'); await fetch('/calendar/api/test-as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); location.href = back.href; }; bar.append(back);
      bar.append('Viewing as the client: exactly what they see. Anything you send or save is done as them (recorded with your email).');
      // switch to another client without leaving
      const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Client'); sel.style.cssText = 'font:600 13px Inter,system-ui,sans-serif;padding:5px 8px;border-radius:999px;border:0;color:#14100f';
      fetch('/calendar/api/test-as').then((r) => r.ok ? r.json() : null).then((d) => { if (!d || !d.clients) return; sel.innerHTML = d.clients.map((c) => `<option value="${String(c.id).replace(/"/g, '')}"${c.id === me.clientId ? ' selected' : ''}>${String(c.name).replace(/[<&]/g, '')}</option>`).join(''); }).catch(() => {});
      sel.onchange = async () => { sessionStorage.setItem('cb-testas-tab', sel.value); await fetch('/calendar/api/test-as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: sel.value }) }); location.href = location.pathname + '?client=' + encodeURIComponent(sel.value) + location.hash; }; bar.append(sel);
      const b = btn('Designer view'); b.title = 'See this dashboard with your designer tools instead'; b.onclick = async () => { sessionStorage.setItem('cb-designer-view', '1'); sessionStorage.removeItem('cb-testas-tab'); await fetch('/calendar/api/test-as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); location.href = location.pathname + '?client=' + encodeURIComponent(me.clientId) + location.hash; }; bar.append(b);
      cbPin(bar);
    } else if (me.designer && me.owner && cid) {
      bar.style.background = '#14100f';
      const back = document.createElement('a'); back.href = sessionStorage.getItem('cb-last-desk') || '/desk/clients.html#' + encodeURIComponent(cid); /* the Studio page you came from */ back.textContent = '‹ Studio'; back.style.cssText = 'color:#fff;font-weight:600;margin-right:auto;text-decoration:none'; bar.append(back);
      const isBrand = /\/calendar\/brand(\.html)?$/.test(location.pathname); // brand guides open as a Studio page, with no way into the client's dashboard
      if (isBrand) { bar.append('Studio view of the brand guide.'); const st = document.createElement('style'); st.textContent = 'header nav{display:none!important}'; document.head.append(st); cbPin(bar); return; }
      bar.append('Designer view of this dashboard.');
      // the page's own "previewing as the client" strip would contradict this bar
      { const st = document.createElement('style'); st.textContent = '#pv{display:none!important}'; document.head.append(st); }
      const b = btn('View as the client'); b.style.color = '#14100f'; b.onclick = async () => { sessionStorage.removeItem('cb-designer-view'); sessionStorage.setItem('cb-testas-tab', cid); const r = await fetch('/calendar/api/test-as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: cid }) }); if (r.ok) location.href = location.pathname + location.hash; }; bar.append(b);
      cbPin(bar);
    }
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
})();

/* Header: nine links joined into Dashboard · Posts ▾ · Brand guide · Business ▾ · Messages · More ▾.
   The page's own links are moved (not copied), so each page still sets their addresses as before. */
(function () {
  const css = `.cbn-badge{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:#c8364a;color:#fff;font:700 11px/1 Inter,system-ui,sans-serif;vertical-align:1px}.cbn-badge[hidden]{display:none}header nav.cbn{display:flex;gap:4px;align-items:center;flex-wrap:nowrap;margin-left:auto}
header nav.cbn>a,.cbn-dd>summary{font-weight:600;font-size:14px;padding:7px 12px;border-radius:999px;text-decoration:none;color:inherit;cursor:pointer;list-style:none;display:inline-flex;gap:5px;align-items:center;white-space:nowrap}
.cbn-dd>summary::-webkit-details-marker{display:none}.cbn-dd{position:relative}.cbn-dd>summary{display:inline-flex;align-items:center}.cbn-sl{display:inline-flex;align-items:center;gap:5px}.cbn-sl>span{display:inline-flex;align-items:center}.cbn-dd>summary svg{width:12px;height:12px;flex:none;display:block;margin:0!important;transition:transform .15s}.cbn-dd[open]>summary svg{transform:rotate(180deg)}
header nav.cbn>a:hover,.cbn-dd>summary:hover{background:var(--rose2,#efefef)}header nav.cbn>a[aria-current],.cbn-dd.cur>summary{background:var(--rose2,#efefef);box-shadow:inset 0 -2px 0 var(--accent,#161616)}
.cbn-m{position:absolute;right:0;top:calc(100% + 6px);z-index:80;min-width:210px;display:grid;padding:6px;border-radius:14px;background:var(--bg,#fff);border:1px solid var(--line,#e6e6e4);box-shadow:0 14px 40px rgba(0,0,0,.16)}
.cbn-dd:not(.r) .cbn-m{left:0;right:auto}.cbn-m a,.cbn-m button{all:unset;cursor:pointer;display:block;padding:9px 12px;border-radius:9px;font:600 14px Inter,system-ui,sans-serif;color:var(--ink,#161616)}.cbn-m a:hover,.cbn-m button:hover,.cbn-m a:focus-visible,.cbn-m button:focus-visible{background:var(--panel,#f6f6f5)}.cbn-m a[aria-current]{background:var(--rose2,#efefef)}
.cbn-m .cbfb-n{display:block;padding:9px 12px;border-radius:9px}
@media(max-width:700px){.cbn-sub{flex-wrap:nowrap!important;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;scroll-padding:0 16px}.cbn-sub::-webkit-scrollbar{display:none}.cbn-sub a{flex:none}}
.cbn-sub{display:flex;gap:6px;flex-wrap:wrap;max-width:1080px;margin:14px auto 0;padding:0 clamp(16px,4vw,40px);width:100%;box-sizing:border-box}.cbn-sub a{font:600 14px Inter,system-ui,sans-serif;padding:8px 14px;border-radius:999px;border:1.5px solid var(--line,#e6e6e4);text-decoration:none;color:inherit}.cbn-sub a[aria-current]{background:var(--ink,#161616);color:var(--bg,#fff);border-color:var(--ink,#161616)}
.cbn .s{display:none}
@media(max-width:600px){header:has(nav.cbn){flex-wrap:wrap;row-gap:6px}header nav.cbn{margin-left:0;width:100%;flex-wrap:wrap;justify-content:flex-start;gap:2px 0;position:relative}.cbn-dd{position:static}.cbn-dd .cbn-m,.cbn-dd:not(.r) .cbn-m{left:0;right:0;min-width:0}header nav.cbn>a,.cbn-dd>summary{padding:6px 7px;font-size:13.5px}.cbn .l{display:none}.cbn .s{display:inline}.cbn-dd>summary svg.ch{display:none}header:has(nav.cbn){padding-inline:10px}}
.cbn-m .cbfb-n{display:flex!important;gap:8px;align-items:center}`;
  const CHEV = '<svg class="ch" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const file = (a) => { const h = a.getAttribute('href') || ''; if (/logout/.test(h)) return 'logout'; const f = h.split('?')[0].split('#')[0].replace(/^.*\//, ''); return f === '' || f === '.' ? 'index' : f.replace('.html', ''); };
  const here = (location.pathname.replace(/^.*\//, '').replace('.html', '') || 'index').replace(/^catalogs$/, 'catalog');
  const PAGE_AREA = { drive: 'files', sheets: 'files', boards: 'boards', sales: 'sales', finance: 'finance', index: 'posts', make: 'posts', files: 'posts', insights: 'posts', video: 'posts', review: 'posts', 'post-it': 'posts', strategy: 'posts', learn: 'posts', brand: 'brand', assets: 'brand', links: 'brand', qr: 'brand', rewards: 'products', products: 'products', events: 'events', catalog: 'catalog', documents: 'documents', messages: 'messages', 'print-shop': 'messages' };
  let AR = null, HUB = null; window.cbMeP = window.cbMeP || fetch('/calendar/api/me').then((r) => r.ok ? r.json() : {}).catch(() => ({}));
  const hubOf = async (m) => { if (!m.designer) return !!m.hub; const c = new URLSearchParams(location.search).get('client'); if (!c) return false; try { const d = await (await fetch('/calendar/api/docs?since=0&col=clients')).json(); const r = (d.docs || []).find((x) => x.path === 'clients/' + c); return !!(r && r.data && r.data.hub); } catch (e) { return false; } };
  window.cbMeP.then(async (m) => { HUB = await hubOf(m); if (HUB) document.documentElement.classList.add('cb-hub'); if (HUB && m.hubTrial && !m.designer) { const left = Math.round((Date.parse(m.hubTrial) - Date.parse(new Date().toISOString().slice(0, 10))) / 864e5) + 1; // the trial note: days left, today included
      if (left > 0 && left <= 30 && !document.getElementById('cbTrial')) { const t = document.createElement('a'); t.id = 'cbTrial'; t.href = '/calendar/messages.html'; t.textContent = `Business Hub trial: ${left} day${left === 1 ? '' : 's'} left. Message us to keep it.`;
        t.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:50;background:#2a2118;color:#f3e7c9;border:1px solid #b07a12;border-radius:999px;padding:7px 14px;font:600 13px system-ui;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.25)'; document.body.append(t); } } const nav = document.querySelector('header nav.cbn'); if (nav && nav.dataset.hub !== String(!!HUB)) rebuild(); });
  function rebuild() { const nav = document.querySelector('header nav.cbn'); if (nav && nav._orig) { nav.replaceWith(nav._orig); document.querySelectorAll('.cbn-sub').forEach((x) => x.remove()); } build(); }
  window.cbMeP.then((m) => { if (m.designer || !Array.isArray(m.areas)) return; AR = m.areas; hideAreas();
    const a = PAGE_AREA[here]; if (a && !AR.includes(a)) { const main = document.querySelector('main') || document.body; main.innerHTML = '<div style="max-width:560px;margin:60px auto;padding:0 20px;text-align:center;font:16px/1.5 Inter,system-ui,sans-serif"><h1 style="font-size:24px">This part isn’t on your account</h1><p>Ask the main person on your team if you need it.</p><p><a href="home.html">Go to the dashboard</a></p></div>'; } }).catch(() => {});
  function hideAreas() { if (!AR) return; document.querySelectorAll('header nav a').forEach((a) => { const h = a.getAttribute('href') || '', f = h.split('?')[0].split('#')[0].replace(/^.*\//, '').replace('.html', '') || (h.includes('view=insights') ? 'insights' : 'index'); const k = h.includes('view=insights') ? 'insights' : f; if (PAGE_AREA[k] && !AR.includes(PAGE_AREA[k])) a.remove(); });
    document.querySelectorAll('.cbn-dd').forEach((d) => { if (!d.querySelector('.cbn-m a,.cbn-m button')) d.remove(); }); document.querySelectorAll('.cbn-sub a').forEach((a) => { const f = (a.getAttribute('href') || '').split('?')[0].replace(/^.*\//, '').replace('.html', ''); if (PAGE_AREA[f] && !AR.includes(PAGE_AREA[f])) a.remove(); }); }
  /* Messages badge: chats whose latest message is from the studio and hasn't been answered yet */
  async function unanswered(b) { if (!b) return; try { const c = new URLSearchParams(location.search).get('client');
      const d = await (await fetch('/calendar/api/docs?since=0&col=msgs' + (c ? '&client=' + encodeURIComponent(c) : ''))).json(), last = {};
      for (const x of d.docs || []) { const m = x.data; if (!m || x.deleted || (c && m.clientId !== c)) continue; const t = m.topic || ''; if (!last[t] || String(m.at) > String(last[t].at)) last[t] = m; }
      const n = Object.values(last).filter((m) => m.from === 'designer').length; if (n) { b.textContent = n; b.hidden = false; b.title = n + ' unanswered'; b.setAttribute('aria-label', n + ' unanswered messages'); } } catch (e) {} }
  /* Print shop: in the menu only while the studio has it on and something is for sale. Orders go to Messages, so it goes with that area. */
  let SHOP = null; const shopOn = () => SHOP = SHOP || fetch('/calendar/api/print-shop').then((r) => r.ok ? r.json() : {}).then((s) => s.open === true && Array.isArray(s.items) && s.items.length > 0).catch(() => false);
  async function shopLink(nav, tools, before, q) { if (!(await shopOn()) || !nav.isConnected || nav.querySelector('#navShop')) return;
    const mk = () => { const a = document.createElement('a'); a.href = 'print-shop.html' + q; a.textContent = 'Print shop'; if (here === 'print-shop') a.setAttribute('aria-current', 'page'); return a; }, a = mk(), sub = document.querySelector('.cbn-sub'); a.id = 'navShop';
    if (tools.isConnected) { a.setAttribute('role', 'menuitem'); tools.querySelector('.cbn-m').append(a); if (here === 'print-shop') tools.classList.add('cur'); } else nav.insertBefore(a, before.isConnected ? before : null);
    if (sub) sub.append(mk()); hideAreas(); }
  function build() {
    const nav0 = document.querySelector('header nav'); if (!nav0 || nav0.classList.contains('cbn')) return !!nav0; const nav = nav0, orig = nav0.cloneNode(true);
    const fb = nav.querySelector('.cbfb-n'); const A = {}; nav.querySelectorAll(':scope > a').forEach(a => { A[file(a)] = a; a.removeAttribute('aria-current'); });
    if (!A.home || !A.messages) return true; // not a client hub header
    const cq = () => { const c = new URLSearchParams(location.search).get('client'); return c ? '?client=' + encodeURIComponent(c) : ''; };
    { const c = new URLSearchParams(location.search).get('client'); A.insights = document.createElement('a'); A.insights.href = './?view=insights' + (c ? '&client=' + encodeURIComponent(c) + '#' + encodeURIComponent(c) : ''); }
    if (here === 'index' && new URLSearchParams(location.search).get('view') === 'insights') A.index && (A.index.dataset.notcur = '1');
    for (const [k, t] of [['general', 'General'], ['team', 'Team'], ['accts', 'Accounts & automations'], ['request', 'Design requests'], ['business', 'Overview'], ['files', 'Send files'], ['settings', 'Settings'], ['video', 'Make a video'], ['catalog', 'Catalogs'], ['drive', 'Files'], ['sheets', 'Spreadsheets'], ['boards', 'Boards'], ['sales', 'Sales'], ['finance', 'Financials'], ['links', 'Link page'], ['qr', 'QR codes'], ['rewards', 'Rewards & coupons'], ['learn', 'Video lessons']]) if (!A[k]) { const a = document.createElement('a'); const tab = { general: 'general', team: 'team', accts: 'accounts' }[k];
      a.href = tab ? 'settings.html' + (cq() ? cq() + '&' : '?') + 'tab=' + tab : k === 'request' ? 'messages.html' + (cq() ? cq() + '&' : '?') + 'new=request' : k + '.html' + cq(); a.textContent = t; A[k] = a; }
    if (A.catalog) A.catalog.href = (A.catalog.getAttribute('href') || '').replace(/(^|\/)catalog\.html/, '$1catalogs.html');
    const s = document.createElement('style'); s.textContent = css; document.head.append(s);
    const dd = (label, keys, right) => { const d = document.createElement('details'); d.className = 'cbn-dd' + (right ? ' r' : '') + (keys.includes(here) ? ' cur' : '');
      d.innerHTML = `<summary${right ? ' aria-label="More"' : ''}><span class="cbn-sl">${label}${CHEV}</span></summary><div class="cbn-m" role="menu"></div>`; const m = d.querySelector('.cbn-m');
      keys.forEach(k => { const a = A[k]; if (!a) return; if ((k === here && !a.dataset.notcur) || (k === 'insights' && A.index && A.index.dataset.notcur)) a.setAttribute('aria-current', 'page'); a.setAttribute('role', 'menuitem'); m.append(a); }); return d; };
    const N = { business: 'Business overview', insights: 'Insights', files: HUB ? 'Send files to your designer' : 'Documents', settings: 'Settings', index: 'Content calendar', make: 'Create a post or video', video: 'Create a post or video', products: 'Products & services', events: 'Events', catalog: 'Catalogs', documents: 'Billing', drive: 'Documents', sheets: 'Spreadsheets', boards: 'Boards', sales: 'Sales', finance: 'Financials', brand: 'Brand guide', links: 'Link page', qr: 'QR codes', rewards: 'Rewards & coupons', logout: 'Sign out' };
    for (const k in N) if (A[k]) A[k].textContent = N[k];
    /* One clear menu: Home (stats) · Documents (their folders) · Tools (what they've been given) · Marketing · Messages · Account.
       Billing (agreement & invoices) lives under Account. */
    A.home.innerHTML = '<span class="l">Home</span><span class="s">Home</span>';
    nav.innerHTML = ''; nav.classList.add('cbn'); nav.dataset.hub = String(!!HUB); nav._orig = orig;
    nav.append(A.home); if (here === 'home') A.home.setAttribute('aria-current', 'page');
    const docs = HUB ? A.drive : A.files; if (docs) { docs.textContent = 'Documents'; if (here === (HUB ? 'drive' : 'files')) docs.setAttribute('aria-current', 'page'); nav.append(docs); }
    const tools = dd('Tools', (HUB ? ['sales', 'finance'] : []).concat(['products', 'events', 'catalog', 'rewards'], HUB ? ['sheets', 'boards'] : [])); nav.append(tools);
    if (here === 'video') A.make && A.make.setAttribute('aria-current', 'page'); delete A.video;
    nav.append(dd('Marketing', ['index', 'insights', 'make', 'brand', 'links', 'qr', 'learn', 'request'].concat(HUB ? ['files'] : [])));
    A.messages.innerHTML = '<span>Messages</span><span class="cbn-badge" hidden></span>'; nav.append(A.messages); if (here === 'messages') A.messages.setAttribute('aria-current', 'page');
    const tab = new URLSearchParams(location.search).get('tab');
    const more = dd('<span class="l">Account</span><span class="s" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>', ['general', 'accts', 'team', 'documents', 'logout'], true);
    if (here === 'settings') { more.classList.add('cur'); const k = { team: 'team', accounts: 'accts' }[tab] || 'general'; A[k] && A[k].setAttribute('aria-current', 'page'); }
    if (!A.logout) { const so = document.createElement('a'); so.href = '/signout'; so.textContent = 'Sign out'; so.setAttribute('role', 'menuitem'); more.querySelector('.cbn-m').append(so); }
    if (fb) more.querySelector('.cbn-m').prepend(fb); nav.append(more);
    if (cq()) nav.querySelectorAll('a[href]').forEach((a) => { const h = a.getAttribute('href'); if (/^[a-z-]+\.html(#.*)?$/.test(h)) { const [p, hs] = h.split('#'); a.setAttribute('href', p + cq() + (hs ? '#' + hs : '')); } }); // designer view: never lose the client
    unanswered(A.messages.querySelector('.cbn-badge'));
    hideAreas();
    document.addEventListener('click', e => nav.querySelectorAll('details[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
    nav.addEventListener('keydown', e => { if (e.key === 'Escape') nav.querySelectorAll('details[open]').forEach(d => { d.open = false; d.querySelector('summary').focus(); }); });
    if (['products', 'events', 'catalog', 'rewards', 'sheets', 'boards', 'sales', 'finance'].includes(here)) { // the Tools pages share one set of tabs
      const sub = document.createElement('nav'); sub.className = 'cbn-sub'; sub.setAttribute('aria-label', 'Tools');
      (HUB ? ['sales', 'finance'] : []).concat(['products', 'events', 'catalog', 'rewards'], HUB ? ['sheets', 'boards'] : []).forEach(k => { const t = document.createElement('a'); t.textContent = N[k]; t.href = A[k].getAttribute('href'); if (k === here) t.setAttribute('aria-current', 'page');
        t.addEventListener('click', e => { e.preventDefault(); location.href = A[k].href; }); sub.append(t); });
      const pv = document.querySelector('.preview'), mainEl = document.querySelector('main'); (mainEl || pv).before(sub); { const c = sub.querySelector('[aria-current]'); if (c) sub.scrollLeft = c.offsetLeft - sub.offsetLeft - 60; } // phones: one row that scrolls, with this page in view
    }
    shopLink(nav, tools, A.messages, cq());
    return true;
  }
  const tick = () => { if (!build()) setTimeout(tick, 60); }; let tries = 0; const go = () => { if (build() || ++tries > 50) return; setTimeout(go, 60); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
})();

/* Activity log: a client person opening a hub page is noted (once an hour per page) for their main person to see in Settings. Studio previews are never logged. */
(function () {
  if (/\/desk\//.test(location.pathname)) return;
  const PG = { home: 'the dashboard', index: 'the content calendar', make: 'Make a post', files: 'Send files', settings: 'settings', brand: 'the brand guide', assets: 'brand assets', products: 'products', events: 'events', catalog: 'catalogs', documents: 'documents', messages: 'messages', business: 'the business overview', drive: 'Files', sheets: 'a spreadsheet', boards: 'Boards', sales: 'sales', finance: 'the financials', strategy: 'the strategy', review: 'a review', qr: 'QR codes', video: 'Make a video' };
  const here = location.pathname.replace(/^.*\//, '').replace('.html', '') || 'index', what = new URLSearchParams(location.search).get('view') === 'insights' ? 'insights' : PG[here];
  if (!what) return;
  window.cbLogAct = (act, w) => fetch('/calendar/api/activity', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ act, what: w }) }).catch(() => {});
  fetch('/calendar/api/me').then((r) => r.ok ? r.json() : {}).then((m) => { if (!m.designer && !m.testing && m.clientId) cbLogAct('viewed', what); }).catch(() => {});
})();
(() => { if (window.__cbCres) return; const s = document.createElement("script"); s.src = "/js/cb-cres.js?v=11"; s.defer = true; document.head.append(s); })(); // Cres, the caterpillar assistant
