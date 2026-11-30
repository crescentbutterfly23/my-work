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
  window.cbApplyHub = (brand, client) => {
    const a = cbHubAccent(brand), r = document.documentElement.style;
    r.setProperty('--accent', a); r.setProperty('--rose', a);
    r.setProperty('--rose2', `color-mix(in srgb, ${a} 11%, var(--bg))`);
    // header logo: the brand's version made for light backgrounds; otherwise its logo on its own brand colour
    const gl = ((brand && brand.guide && brand.guide.logos) || []), light = gl.find(l => l.bg && lum(l.bg) > .6), first = gl[0];
    const logo = (light && light.url) || (first && first.url) || (brand && brand.logo) || (client && client.avatar) || '', tile = !light && first && first.bg ? first.bg : '';
    const name = (client && client.client) || (brand && brand.name) || '';
    document.querySelectorAll('.mk').forEach(i => { if (logo) { i.src = logo; i.alt = name; i.hidden = false; if (tile) { i.style.background = tile; i.style.padding = '4px 8px'; i.style.borderRadius = '8px'; } } else i.hidden = true; });
    document.querySelectorAll('.hubname').forEach(e => e.textContent = name);
    if (logo) { let l = document.querySelector('link[rel=icon]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.append(l); } l.href = logo; }
    if (name) document.title = document.title.replace(/ · .*$/, '') + ' · ' + name;
  };
})();

/* Feedback and bug reports about the tool: a small button on every hub page (clients only). */
(function () {
  const API = '/calendar/api/';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ES = /^es/.test(navigator.language || '');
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
    const nav = document.querySelector('header nav'), out = nav && nav.querySelector('a[href*="logout"]');
    if (out) { b.className = 'cbfb-n'; nav.insertBefore(b, out); } else document.body.append(b);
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
