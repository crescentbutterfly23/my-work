/* The order list on /l/<handle>/order (worker/order.js draws the page). The order stays on this phone until it's sent:
   the button opens WhatsApp with the order written out, and tells the studio so a row lands on the client's Orders board. */
(() => {
  const C = window.cbOrder; if (!C) return;
  const $ = (s, r = document) => r.querySelector(s), W = C.w, P = new Map(C.p.map((p) => [p.id, p])), KEY = 'cb-order-' + C.h, MAX = 999;
  const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const k in a) if (a[k] === true) e.setAttribute(k, ''); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k]); e.append(...kids.filter((x) => x != null && x !== '')); return e; };
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} } };
  const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
  const was = C.preview ? {} : store.get(), Q = new Map((was.q || []).filter((x) => P.has(x[0]) && x[1] >= 1).map((x) => [x[0], Math.min(MAX, Math.floor(x[1]))]));
  let key = /^[a-z0-9]{16}$/.test(was.key || '') ? was.key : newKey(), sent = false;
  const nm = $('#nm'), nt = $('#nt'); if (nm) { nm.value = was.name || ''; nt.value = was.note || ''; }
  const keep = () => { if (!C.preview) store.set({ q: [...Q], key, name: nm ? nm.value : '', note: nt ? nt.value : '' }); };
  const lines = () => C.p.filter((p) => Q.has(p.id)).map((p) => ({ p, q: Q.get(p.id) }));

  /* money: only added up when every price is written the same way */
  const write = (n, a) => { const cents = Math.round(n * 100) % 100 !== 0 || !!a.dec, comma = a.dec === ','; let s = cents ? n.toFixed(2) : String(Math.round(n)); let [i, d] = s.split('.'); i = i.replace(/\B(?=(\d{3})+(?!\d))/g, comma ? '.' : ','); return a.pre + i + (d ? (comma ? ',' : '.') + d : '') + (a.suf ? (/^[A-Z]/i.test(a.suf) ? ' ' : '') + a.suf : ''); };
  const total = (L) => { const has = L.filter((x) => x.p.a); if (!has.length) return null; const a = has[0].p.a; if (has.some((x) => x.p.a.pre !== a.pre || x.p.a.suf !== a.suf)) return null; const n = has.reduce((s, x) => s + x.p.a.n * x.q, 0), w = { ...a, dec: (has.find((x) => x.p.a.dec) || has[0]).p.a.dec }; return { text: write(n, w), n, a: w, all: has.length === L.length }; };
  const message = () => { const L = lines(), t = total(L), v = (x) => (x ? x.value.trim() : '');
    return [W.hello.replace('{b}', C.biz), '', ...L.map((x) => `${x.q} × ${x.p.n}${x.p.pr ? ` (${x.p.pr})` : ''}`), '', t ? `${t.all ? W.total : W.part}: ${t.text}` : null, CP ? `${W.coupon} ${CP.code}: ${CP.says}` : null, off(t) ? `${W.after}: ${off(t)}` : null, v(nm) ? `${W.n}: ${v(nm)}` : null, v(nt) ? `${W.nt}: ${v(nt)}` : null, `${W.ref} ${key.slice(0, 5).toUpperCase()}`].filter((x) => x != null).join('\n'); };

  const ICON = { up: 'M12 5v14M5 12h14', dn: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18' }, icon = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), d = document.createElementNS(s.namespaceURI, 'path'); for (const [a, v] of Object.entries({ viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(a, v); d.setAttribute('d', ICON[k]); s.append(d); return s; };
  const stepper = (p) => el('div', { class: 'q', 'data-q': p.id }, el('button', { type: 'button', class: 'dn', 'data-d': '-1', 'aria-label': W.less + ': ' + p.n }, icon('dn')), el('output', { 'aria-live': 'polite' }, '0'), el('button', { type: 'button', class: 'up', 'data-d': '1', 'aria-label': W.more + ': ' + p.n }, icon('up'), el('span', {}, W.add)));
  const picture = (p, tag, a) => el(tag, { class: 'ph' + (p.cut ? ' cut' : ''), ...a }, p.src ? el('img', { src: p.src, alt: '', decoding: 'async' }) : el('span', { class: 'ini', 'aria-hidden': 'true' }, p.n[0]));

  const show = (box) => { const n = Q.get(box.dataset.q) || 0; box.classList.toggle('on', n > 0); $('.dn', box).hidden = !n; const o = $('output', box); o.hidden = !n; if (o.textContent !== String(n)) o.textContent = n; $('.up', box).disabled = n >= MAX; };
  function paint(list) {
    document.querySelectorAll('[data-q]').forEach(show); if (!C.take) return;
    const L = lines(), n = L.reduce((s, x) => s + x.q, 0), t = total(L), bar = $('#bar');
    bar.hidden = !n; $('#cnt').textContent = `${n} ${W.items[n === 1 ? 0 : 1]}${t && t.all ? ' · ' + t.text : ''}`; $('#sum').textContent = W.see;
    if (list) $('#li').replaceChildren(...(L.length ? L.map(({ p }) => el('li', {}, picture(p, 'div'), el('div', {}, el('b', {}, p.n), p.pr ? el('small', {}, p.pr) : null), stepper(p))) : [el('li', { style: 'display:block' }, W.empty)]));
    if (list) $('#li').querySelectorAll('[data-q]').forEach(show);
    const tt = $('#tot'); tt.hidden = !t; if (t) { tt.children[0].textContent = t.all ? W.total : W.part; tt.children[1].textContent = t.text; } $('#ask').hidden = !L.length || !!(t && t.all); if (CP) cpS.textContent = CP.says + (off(t) ? ` · ${W.after}: ${off(t)}` : '');
    const s = $('#send'); if (L.length && C.wa) { s.href = 'https://wa.me/' + C.wa + '?text=' + encodeURIComponent(message()); s.removeAttribute('aria-disabled'); } else { s.removeAttribute('href'); s.setAttribute('aria-disabled', String(!L.length)); } $('#copy').hidden = !L.length;
  }
  /* a coupon: checked with the shop, then written on the order. The total only changes when it can be worked out exactly. */
  let CP = null; const cpI = $('#cp'), cpS = $('#cps');
  const off = (t) => { if (!CP || !t || !t.all) return ''; const a = t.a; if (CP.kind === 'percent') return write(Math.round(t.n * (100 - CP.value)) / 100, { ...a, dec: a.dec || (Math.round(t.n * (100 - CP.value)) % 100 ? '.' : '') });
    const cur = CP.cur.trim().toUpperCase(), mine = (a.pre + a.suf).trim().toUpperCase(); return CP.kind === 'amount' && cur === mine ? write(Math.max(0, Math.round((t.n - CP.value) * 100) / 100), a) : ''; };
  async function coupon() { const v = cpI.value.trim(); CP = null; if (v) { let s = 0; try { const r = await fetch('/l/' + C.h + '/order?code=' + encodeURIComponent(v)); s = r.status; if (r.ok) CP = await r.json(); } catch (e) {} cpS.textContent = CP ? CP.says : s === 404 ? W.noCoupon : W.slow; if (CP) cpI.value = CP.code; } cpS.hidden = !v; fresh(); paint(); }
  const fresh = () => { if (sent) { sent = false; $('#ok').hidden = true; $('#again').hidden = true; } };

  document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { const id = b.closest('[data-q]').dataset.q, box = b.closest('[data-q]'), n = Math.max(0, Math.min(MAX, (Q.get(id) || 0) + +b.dataset.d)); if (n) Q.set(id, n); else Q.delete(id); fresh(); keep();
      const inList = !!b.closest('#li'); paint(inList && !n); if (!n) { const next = inList ? $('#li button') || $('#ord [data-x]') : $('.up', box); if (next) next.focus(); } } // the minus just went away: keep the keyboard somewhere useful
    else if (b.dataset.open) open(P.get(b.dataset.open));
    else if ('x' in b.dataset) b.closest('dialog').close(); });
  function open(p) { if (!p) return; const d = $('#one');
    d.replaceChildren(el('button', { type: 'button', class: 'xx', 'data-x': true, 'aria-label': W.close }, icon('x')), el('div', { class: 'bx' }, picture(p, 'div'), el('div', {}, el('h2', { id: 'oneT' }, p.n), p.o && !p.n.toLowerCase().includes(p.o.toLowerCase()) ? el('p', { class: 'op', style: 'white-space:pre-line' }, p.o) : null, p.pr ? el('p', { class: 'pr' }, p.pr) : null, p.d ? el('p', { class: 'ds' }, p.d) : null, C.take ? stepper(p) : null)));
    d.querySelectorAll('[data-q]').forEach(show); d.showModal(); d.scrollTop = 0; }

  if (C.take) {
    if (cpI) { $('#cpb').onclick = coupon; cpI.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); coupon(); } }); cpI.addEventListener('input', () => { if (CP) { CP = null; cpS.hidden = true; fresh(); paint(); } }); const q = new URLSearchParams(location.search).get('cupon'); if (q) { cpI.value = q.slice(0, 24); coupon(); } }
    $('#see').onclick = () => { paint(true); $('#ord').showModal(); $('#ord').scrollTop = 0; };
    for (const f of [nm, nt]) f.addEventListener('input', () => { fresh(); keep(); paint(); });
    $('#send').addEventListener('click', (e) => { const L = lines(), ok = $('#ok'); if (!L.length) return e.preventDefault();
      if (!C.wa) { e.preventDefault(); ok.textContent = W.preview; ok.hidden = false; return; }
      const body = JSON.stringify({ key, items: L.map((x) => [x.p.id, x.q]), name: nm.value.trim(), note: nt.value.trim(), ...(CP ? { code: CP.code } : {}) });
      try { navigator.sendBeacon('/l/' + C.h + '/order', body) || fetch('/l/' + C.h + '/order', { method: 'POST', body, keepalive: true }); } catch (x) {}
      sent = true; ok.textContent = W.opened; ok.hidden = false; $('#again').hidden = false; });
    $('#again').onclick = () => { Q.clear(); key = newKey(); nt.value = ''; fresh(); keep(); paint(true); $('#ord').close(); };
    $('#copy').onclick = async () => { const b = $('#copy'); try { await navigator.clipboard.writeText(message()); b.textContent = W.copied; setTimeout(() => { b.textContent = W.copy; }, 2200); } catch (x) {} };
  }
  if (!('closedBy' in HTMLDialogElement.prototype)) document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); })); // Safari: tapping outside closes it

  /* find a product, with or without accents */
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), find = $('#find');
  if (find) find.addEventListener('input', () => { const w = plain(find.value).split(/\s+/).filter(Boolean); let any = false;
    document.querySelectorAll('main section').forEach((s) => { let n = 0; s.querySelectorAll('.p').forEach((c) => { const p = P.get(c.dataset.id), t = plain(p.n + ' ' + p.o + ' ' + $('h2', s).textContent), hit = w.every((x) => t.includes(x)); c.hidden = !hit; if (hit) n++; }); s.hidden = !n; if (n) any = true; }); $('#none').hidden = any; });

  /* which section you're in */
  const nav = [...document.querySelectorAll('nav a')];
  if (nav.length && 'IntersectionObserver' in window) { const seen = new Set(), at = (id) => nav.forEach((a) => { const on = a.hash === '#' + id; if (on === (a.getAttribute('aria-current') === 'true')) return; if (on) { a.setAttribute('aria-current', 'true'); const r = a.parentElement; r.scrollTo({ left: a.offsetLeft - r.clientWidth / 2 + a.offsetWidth / 2, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } else a.removeAttribute('aria-current'); });
    const io = new IntersectionObserver((es) => { es.forEach((x) => x.isIntersecting ? seen.add(x.target.id) : seen.delete(x.target.id)); const f = nav.find((a) => seen.has(a.hash.slice(1))); if (f) at(f.hash.slice(1)); }, { rootMargin: '-80px 0px -60% 0px' });
    document.querySelectorAll('main section').forEach((s) => io.observe(s)); at(nav[0].hash.slice(1)); }
  paint(true);
  if (!C.preview) try { navigator.sendBeacon('/l/' + C.h + '/c', 'o-view'); } catch (e) {}
})();
