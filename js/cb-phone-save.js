/* Downloads on a phone or tablet open the share menu (Save to Photos, Save to Files, send it on) instead of the
   browser's download page, which has no way back when the Studio is opened as an app.
   One place for every page: any <a download>, tapped or clicked by code, on the desk, the client pages and the Workshop.
   Computers keep the usual download, and so does a file the phone won't share. */
(() => {
  if (window.cbPhoneSave || !navigator.canShare || !navigator.share || !matchMedia('(pointer:coarse)').matches) return;
  const T = () => document.documentElement.lang.startsWith('es')
    ? { get: 'Preparando el archivo…', ready: 'El archivo está listo', many: (n) => `${n} archivos están listos`, how: 'Guárdalo en Fotos o Archivos, o envíalo.', go: 'Guardar o compartir', x: 'Cerrar', bad: 'No se pudo preparar el archivo. Revisa tu conexión e inténtalo de nuevo.', out: 'Inicia sesión otra vez para descargar este archivo.', again: 'Intentar de nuevo' }
    : { get: 'Getting the file ready…', ready: 'Your file is ready', many: (n) => `Your ${n} files are ready`, how: 'Save it to Photos or Files, or send it on.', go: 'Save or share', x: 'Close', bad: 'Couldn’t get the file ready. Check your connection and try again.', out: 'Sign in again to download this file.', again: 'Try again' };
  const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', heic: 'image/heic', pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', csv: 'text/csv', txt: 'text/plain', json: 'application/json', zip: 'application/zip', html: 'text/html', psd: 'image/vnd.adobe.photoshop' };
  const DOCS = /\.(pdf|zip|csv|psd|ai|docx?|xlsx?|pptx?)$/i, vague = (t) => !t || /octet-stream|^binary/i.test(t);
  const nativeClick = HTMLAnchorElement.prototype.click, app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  let jobs = [], timer = 0, run = 0, d = null;

  /* the name it should have: the link's own, else the server's, else the address's; with an ending the phone knows */
  function named(name, r, url, type) {
    if (!name) { const h = r.headers.get('content-disposition') || '', m = /filename\*=UTF-8''([^;]+)/i.exec(h) || /filename="?([^";]+)/i.exec(h); try { name = m && decodeURIComponent(m[1]); } catch (e) { name = m[1]; } }
    if (!name && !/^(blob|data):/.test(url)) { name = new URL(url).pathname.split('/').pop(); try { name = decodeURIComponent(name); } catch (e) {} }
    name = (name || 'file').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'file';
    if (!/\.\w{2,5}$/.test(name)) { const x = Object.keys(TYPES).find((k) => TYPES[k] === type.split(';')[0]); if (x) name += '.' + x; }
    return name;
  }
  async function load(j) {
    const r = await fetch(j.url, { credentials: 'same-origin' });
    if (r.status === 401 || (r.redirected && /\/signin/.test(r.url))) throw Object.assign(new Error('out'), { out: true });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = await r.blob(), n = named(j.name, r, j.url, b.type), t = vague(b.type) ? TYPES[(n.split('.').pop() || '').toLowerCase()] || b.type : b.type;
    return new File([b], n, { type: t });
  }

  const stop = () => { run++; jobs = []; }; // closed by the person: whatever was still coming is dropped
  function sheet(html) {
    if (!d) {
      d = document.createElement('dialog'); d.className = 'cb-ps'; d.setAttribute('aria-live', 'polite'); d.dataset.noi18n = '';
      const s = document.createElement('style');
      s.textContent = '.cb-ps{position:fixed;inset:auto 0 0;margin:0 auto;width:100%;max-width:520px;box-sizing:border-box;border:0;border-radius:18px 18px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom,0px));background:#fff;color:#14100f;font:16px/1.4 Inter,system-ui,-apple-system,sans-serif}.cb-ps::backdrop{background:rgba(20,16,15,.5)}.cb-ps h2{font:700 19px/1.25 Inter,system-ui,sans-serif;margin:0 0 4px;color:inherit}.cb-ps p{margin:0 0 16px;color:#5b524c;overflow-wrap:anywhere}.cb-ps button{display:block;width:100%;min-height:50px;margin:0 0 8px;border:2px solid #14100f;border-radius:12px;background:#fff;color:#14100f;font:700 16px Inter,system-ui,sans-serif}.cb-ps button.go{background:#14100f;color:#fff}.cb-ps button:last-child{margin:0}';
      d.append(s, document.createElement('div')); d.addEventListener('cancel', stop);
    }
    if (!d.isConnected) document.body.append(d);
    d.lastElementChild.innerHTML = html; const x = d.querySelector('[data-x]'); if (x) x.onclick = () => { stop(); shut(); };
    if (!d.open) d.showModal();
    return d;
  }
  const shut = () => { if (d && d.open) d.close(); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* the phone's own menu; it only opens on a fresh tap, so a slow file gets a button to tap */
  async function share(files) {
    try { await navigator.share({ files }); shut(); }
    catch (e) { if (e && e.name === 'AbortError') return shut(); ask(files); }
  }
  function ask(files) {
    const t = T(), s = sheet(`<h2>${files.length > 1 ? t.many(files.length) : t.ready}</h2><p>${files.length > 1 ? t.how : esc(files[0].name)}</p><button type="button" class="go">${t.go}</button><button type="button" data-x>${t.x}</button>`);
    s.querySelector('.go').onclick = () => share(files);
  }
  async function flush() {
    const mine = ++run, list = jobs; jobs = []; const t = T(), wait = setTimeout(() => { if (run === mine) sheet(`<h2>${t.get}</h2><p>${esc(list.map((j) => j.name).filter(Boolean).slice(0, 3).join(', '))}</p><button type="button" data-x>${t.x}</button>`); }, 350);
    try {
      const files = await Promise.all(list.map((j) => j.file)); clearTimeout(wait); if (run !== mine) return;
      if (!navigator.canShare({ files })) { // the phone won't share this kind: the usual download
        shut(); for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); nativeClick.call(a); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } return; }
      if (navigator.userActivation && !navigator.userActivation.isActive) ask(files); else await share(files);
    } catch (e) { clearTimeout(wait); if (run !== mine) return;
      const s = sheet(`<p style="color:inherit">${e && e.out ? t.out : t.bad}</p>${e && e.out ? '' : `<button type="button" class="go">${t.again}</button>`}<button type="button" data-x>${t.x}</button>`), b = s.querySelector('.go');
      if (b) b.onclick = () => { shut(); list.forEach((j) => save(j.url, j.name)); }; }
  }
  /* several files asked for at once go into one menu */
  function save(url, name) { const j = { url, name, file: null }; j.file = load(j); j.file.catch(() => {}); jobs.push(j); clearTimeout(timer); timer = setTimeout(flush, 120); }

  const ours = (a) => { if (!a.href || a.getAttribute('aria-disabled') === 'true') return false; let u; try { u = new URL(a.href, location.href); } catch (e) { return false; }
    if (!/^(blob|data):$/.test(u.protocol) && u.origin !== location.origin) return false; // another site's file: the browser decides
    return a.hasAttribute('download') || (!!app && a.target === '_blank' && DOCS.test(u.pathname)); }; // in the app, a document in a "new tab" has no way back either

  addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (!a || !ours(a)) return;
    a.addEventListener('click', (x) => { if (x.defaultPrevented) return; x.preventDefault(); save(a.href, a.download); }, { once: true }); }, true); // after the link's own handlers
  HTMLAnchorElement.prototype.click = function () { if (ours(this)) save(this.href, this.download); else nativeClick.call(this); };
  const drop = URL.revokeObjectURL.bind(URL); URL.revokeObjectURL = (u) => { setTimeout(drop, 20000, u); }; // some pages let go of the file right after the click
  window.cbPhoneSave = { save };
})();
