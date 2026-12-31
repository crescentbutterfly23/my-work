/* Theme: "light", "dark" or automatic (follows the device). Kept on this device; applied before the page draws. */
(() => { const t = localStorage.getItem('cb-theme'); if (t === 'light' || t === 'dark') { document.documentElement.style.colorScheme = t; document.documentElement.dataset.theme = t; } })();
/* Client hub language: English (the page as written) or Español.
   Loaded in <head> of every client page. When Spanish is on, a dictionary turns the
   page's own interface text into Spanish as it appears — buttons, headings, help notes,
   toasts, dialogs. The client's own content (posts, product names, messages) is never
   in the dictionary and isn't touched; anything inside [data-noi18n], inputs, text
   areas or editable text is skipped too.
   Who decides: a client's own choice (Settings, saved on their sign-in), else their brand
   guide's language. Designers and the owner's "View as the client" preview stay in English
   unless they pick Español on that browser. */
if (!document.querySelector('script[src*="cb-empty"]')) { const s = document.createElement('script'); s.src = '/js/cb-empty.js?v=1'; (document.head || document.documentElement).append(s); } // a small drawing where there is nothing to show
if (!document.querySelector('script[src*="cb-missing"]')) { const s = document.createElement('script'); s.src = '/js/cb-missing.js?v=1'; (document.head || document.documentElement).append(s); } // files that do not load say why
if (!document.querySelector('script[src*="cb-keepscroll"]')) { const s = document.createElement('script'); s.src = '/js/cb-keepscroll.js?v=1'; (document.head || document.documentElement).append(s); } // arrow keys in number boxes never scroll the panel
if (!document.querySelector('script[src*="cb-keeptyping"]')) { const s = document.createElement('script'); s.src = '/js/cb-keeptyping.js?v=1'; (document.head || document.documentElement).append(s); } // windows ask before throwing away typing
if (!document.querySelector('script[src*="cb-feel"]')) { const s = document.createElement('script'); s.src = '/js/cb-feel.js?v=1'; (document.head || document.documentElement).append(s); } // phone and email boxes, recent searches, loading shapes, upload progress
if (!document.querySelector('script[src*="cb-tips"]')) { const s = document.createElement('script'); s.src = '/js/cb-tips.js?v=2'; (document.head || document.documentElement).append(s); } // setting help behind (i) buttons
(function () {
  if (window.cbI18n) return;
  const KEY = 'cb-lang', SKEY = 'cb-lang-studio';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  let lang = ls(KEY) === 'es' ? 'es' : 'en';
  const D = {}, P = []; // exact strings; [RegExp, replacement] patterns
  const api = window.cbI18n = {
    get lang() { return lang; },
    add(dict, pats) { Object.assign(D, dict || {}); if (pats) P.push(...pats); if (lang === 'es' && document.body) run(document.body); },
    t(s) { return lang === 'es' ? tr(s) : s; },
    /* who: { designer, testing } from /api/me. Saves the choice and reloads. */
    async set(l, who) {
      l = l === 'es' ? 'es' : 'en';
      const studio = who && (who.designer || who.testing);
      if (studio) ls(SKEY, l);
      else {
        const r = await fetch('/calendar/api/lang', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: l }) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error');
        document.cookie = 'cb_lang=' + l + ';path=/;max-age=31536000;samesite=lax'; // the sign-in page shows in it too
      }
      ls(KEY, l); location.reload();
    }
  };
  const norm = s => s.replace(/\s+/g, ' ');
  function tr(s) {
    if (!s) return s;
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/), core = norm(m[2]);
    if (!core || !/[A-Za-z]/.test(core)) return s;
    let o = D[core];
    if (o == null) for (const [re, rep] of P) { if (re.test(core)) { o = core.replace(re, rep); break; } }
    return o == null ? s : m[1] + o + m[3];
  }
  const SKIP = 'script,style,textarea,[contenteditable=""],[contenteditable="true"],[data-noi18n],code,pre';
  const ATTRS = ['placeholder', 'title', 'aria-label', 'data-tip', 'data-label'];
  function el(e) {
    if (e.closest && e.closest('[data-noi18n]')) return;
    for (const a of ATTRS) { const v = e.getAttribute(a); if (v) { const t = tr(v); if (t !== v) e.setAttribute(a, t); } }
    if (e.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(e.type) && e.value) { const t = tr(e.value); if (t !== e.value) e.value = t; }
  }
  function txt(n) {
    const p = n.parentElement; if (!p || p.closest(SKIP)) return;
    const v = n.nodeValue, t = tr(v); if (t !== v) n.nodeValue = t;
  }
  function run(root) {
    if (lang !== 'es' || !root) return;
    if (root.nodeType === 3) return txt(root);
    if (root.nodeType !== 1) return;
    el(root);
    const w = document.createTreeWalker(root, 5, null); let n;
    while ((n = w.nextNode())) n.nodeType === 3 ? txt(n) : el(n);
  }
  if (lang === 'es') {
    document.documentElement.lang = 'es';
    new MutationObserver(rs => { for (const r of rs) {
      if (r.type === 'characterData') txt(r.target);
      else if (r.type === 'attributes') el(r.target);
      else r.addedNodes.forEach(run);
    } }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat('value') });
    const tt = document.querySelector('title'); if (tt) new MutationObserver(() => { const v = document.title, t = v.replace(/^[^·]+/, x => tr(x.trim()) + (/\s$/.test(x) ? ' ' : '')); if (t !== v) document.title = t; }).observe(tt, { childList: true, characterData: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { run(document.body); document.title = document.title.replace(/^[^·]+/, x => tr(x.trim()) + (/\s$/.test(x) ? ' ' : '')); });
    for (const f of ['alert', 'confirm', 'prompt']) { const o = window[f]; if (o) window[f] = function (msg, ...a) { return o.call(window, tr(String(msg == null ? '' : msg)), ...a); }; }
    // toLocaleDateString etc. with no locale: show Spanish month and day names
    for (const [C, fs] of [[Date, ['toLocaleDateString', 'toLocaleString', 'toLocaleTimeString']], [Number, ['toLocaleString']]]) for (const f of fs) { const o = C.prototype[f]; C.prototype[f] = function (loc, ...a) { return o.call(this, loc === undefined || (Array.isArray(loc) && !loc.length) ? 'es' : loc, ...a); }; }
    const DTF = Intl.DateTimeFormat; Intl.DateTimeFormat = function (loc, ...a) { return new DTF(loc === undefined || /^en/.test(loc || '') ? 'es' : loc, ...a); }; Intl.DateTimeFormat.prototype = DTF.prototype; Intl.DateTimeFormat.supportedLocalesOf = DTF.supportedLocalesOf;
  }
  // check the saved choice against the server once per page; reload only if it changed
  fetch('/calendar/api/me', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(me => {
    if (!me) return; api.me = me;
    const want = me.designer || me.testing ? (ls(SKEY) === 'es' ? 'es' : 'en') : (me.lang === 'es' ? 'es' : 'en');
    if (!me.designer && !me.testing) document.cookie = 'cb_lang=' + want + ';path=/;max-age=31536000;samesite=lax';
    if (want !== lang) { ls(KEY, want); if (!sessionStorage.getItem('cb-lang-rl')) { sessionStorage.setItem('cb-lang-rl', '1'); location.reload(); } }
    else sessionStorage.removeItem('cb-lang-rl');
  }).catch(() => {});
  // the Spanish words live in their own file, fetched only when needed
  if (lang === 'es') document.write('<script src="/js/cb-i18n-es.js?v=25"><\/script>');
})();

/* "View as client" belongs to the tab that turned it on. The setting is shared by the whole browser for an hour,
   so any other tab (or a Studio page opened later) that finds it on switches back to the designer view. */
(function () {
  if (!/^\/calendar\//.test(location.pathname)) return;
  fetch('/calendar/api/me', { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : null).then((me) => {
    if (!me || !me.testing || sessionStorage.getItem('cb-testas-tab') === me.clientId) return;
    fetch('/calendar/api/test-as', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' }).then(() => location.reload());
  }).catch(() => {});
})();
(() => { if (location.protocol === 'file:') return; const s = document.createElement("script"); s.src = "/js/cb-phone-save.js?v=1"; document.head.append(s); })(); // on a phone, downloads open the share menu
