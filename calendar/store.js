/* Picks where the calendar keeps its data:
   - on Cloudflare (the server answers api/me) → cloud-store.js, shared and private
   - on GitHub Pages (no server)               → local-store.js, this browser only */
(function () {
  // Clients see a neutral calendar with their own logo and one accent colour — no studio branding.
  function clientLook(cid) {
    document.documentElement.classList.add('hubview');
    const s = document.createElement('script'); s.src = 'hub.js'; document.head.append(s);
    Promise.all([fetch('api/docs?since=0').then(r => r.json()), new Promise(r => s.onload = r)]).then(([d]) => {
      const get = p => (d.docs.find(x => x.path === p) || {}).data;
      const go = () => { cbApplyHub(get('brand/' + cid), get('clients/' + cid)); document.querySelectorAll('.brand .wm').forEach(e => e.remove()); };
      document.readyState === 'loading' ? addEventListener('DOMContentLoaded', go) : go();
    }).catch(() => {});
  }
  const pick = fetch('api/me', { credentials: 'same-origin' }).then(async r => {
    if (r.ok) { window.CB_CLOUD = true; const me = await r.json(); if (me.designer) addEventListener('DOMContentLoaded', () => document.querySelectorAll('.studio-link').forEach(a => a.hidden = false)); document.querySelectorAll('.studio-link').forEach(a => a.hidden = !me.designer && !a.classList.contains('dash-link')); const showDash = () => document.querySelectorAll('.dash-link').forEach(a => a.hidden = false); showDash(); addEventListener('DOMContentLoaded', showDash); if (!me.designer && me.clientId) clientLook(me.clientId); return window.cbCloudStore(me); }
    if (r.status === 401 || r.status === 403) { window.CB_CLOUD = true; throw new Error('Sign in to use the calendar.'); }
    return window.cbLocalStore();
  }, () => window.cbLocalStore());
  window.claude = { use: async n => (await pick).use(n) };
})();
