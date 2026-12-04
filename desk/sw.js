/* Studio service worker: shows a notification when the server pushes. Pushes carry nothing;
   the worker asks the Studio what's new (needs you to be signed in). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => e.waitUntil((async () => {
  try { const ar = await fetch('/calendar/api/alerts', { credentials: 'include' }); const al = ar.ok ? await ar.json() : {};
    if (al.signin) { const s = al.signin; return self.registration.showNotification(s.code ? `Sign-in code ${s.code}` : 'Sign-in code requested', { body: `${s.code ? 'For ' : ''}${s.email}${s.who ? ' (' + s.who + ')' : ' · not on any list, no code was sent'}`, tag: 'signin-' + s.at, requireInteraction: !!s.code, data: { link: '/desk/clients.html' }, icon: '/desk/icon-192.png', badge: '/desk/icon-192.png' }); } } catch (x) {}
  let d = null; try { const r = await fetch('/calendar/api/unread', { credentials: 'include' }); if (r.ok) d = await r.json(); } catch (x) {}
  const it = d && d.items && d.items[0];
  const title = it ? `${it.client}${it.topic ? ' · ' + it.topic : ''}` : 'Studio';
  const body = it ? it.text || 'New message' : 'You have something new in your inbox.';
  if (self.navigator && 'setAppBadge' in self.navigator && d) self.navigator.setAppBadge(d.total).catch(() => {});
  await self.registration.showNotification(title, { body, tag: it ? it.id : 'studio', data: { link: it ? it.link : '/desk/messages.html' }, icon: '/desk/icon-192.png', badge: '/desk/icon-192.png' });
})()));
self.addEventListener('notificationclick', (e) => { e.notification.close(); const link = (e.notification.data || {}).link || '/desk/messages.html';
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of all) { if ('navigate' in c) { await c.focus(); return c.navigate(link); } } return self.clients.openWindow(link); })()); });
