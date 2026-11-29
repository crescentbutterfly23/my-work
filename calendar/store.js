/* Picks where the calendar keeps its data:
   - on Cloudflare (the server answers api/me) → cloud-store.js, shared and private
   - on GitHub Pages (no server)               → local-store.js, this browser only */
(function () {
  const pick = fetch('api/me', { credentials: 'same-origin' }).then(async r => {
    if (r.ok) { window.CB_CLOUD = true; const me = await r.json(); if (me.designer) addEventListener('DOMContentLoaded', () => document.querySelectorAll('.studio-link').forEach(a => a.hidden = false)); document.querySelectorAll('.studio-link').forEach(a => a.hidden = !me.designer && !a.classList.contains('dash-link')); const showDash = () => document.querySelectorAll('.dash-link').forEach(a => a.hidden = false); showDash(); addEventListener('DOMContentLoaded', showDash); return window.cbCloudStore(me); }
    if (r.status === 401 || r.status === 403) { window.CB_CLOUD = true; throw new Error('Sign in to use the calendar.'); }
    return window.cbLocalStore();
  }, () => window.cbLocalStore());
  window.claude = { use: async n => (await pick).use(n) };
})();
