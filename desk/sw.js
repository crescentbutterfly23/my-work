/* Studio service worker: shows a notification when the server pushes. Pushes carry nothing, so the worker asks
   the Studio what's new (it needs you to be signed in) and only shows things that are really there:
   a sign-in code, a post that's due, the studio server going down or coming back, or something unread in the inbox.
   Each one opens its own page. Nothing new → nothing stays on the screen. */
const ICON = { icon: '/desk/icon-192.png', badge: '/desk/icon-192.png' };
const RECENT = 20 * 60e3; // a "time to post" reminder older than this belongs to an earlier push
const SHOWN = '/cb-notif/shown'; // what this device already showed, kept in the browser's own storage
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// → the answer, or null when the Studio couldn't be reached. Sets `out` when it says to sign in.
async function ask(path, st) {
  try { const r = await fetch('/calendar/api/' + path, { credentials: 'include', cache: 'no-store' });
    if (r.status === 401 || /\/signin/.test(r.url || '')) st.out = true;
    return r.ok ? await r.json() : null; } catch (x) { return null; }
}
async function shownList() { try { const r = await (await caches.open('cb-notif')).match(SHOWN); return r ? await r.json() : null; } catch (x) { return null; } }
async function keepShown(l) { try { await (await caches.open('cb-notif')).put(SHOWN, new Response(JSON.stringify(l.slice(-300)))); } catch (x) {} }
// the Studio leaves a note here when you turn notifications on, so the test notification says what it is
async function testNote() { try { const c = await caches.open('cb-notif'), r = await c.match('/cb-notif/test'); if (!r) return false; await c.delete('/cb-notif/test'); return Date.now() - +(await r.text()) < 5 * 60e3; } catch (x) { return false; } }

const PN = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', threads: 'Threads', pinterest: 'Pinterest', youtube: 'YouTube', x: 'X', twitter: 'X', bluesky: 'Bluesky' };
const low = (s) => String(s || '').trim().toLowerCase();

/* "Time to post" reminders are saved as a message from the studio, so they never count as unread. Find the new ones,
   leave out posts that are gone, already up, or that a client posts themselves, and point each at its own posting page. */
function reminders(docs, clients, email, now) {
  const at = {}; for (const d of docs || []) at[d.path] = d.data;
  const cl = {}; for (const d of clients || []) if (d.data && d.path.startsWith('clients/')) cl[d.path.slice(8)] = d.data;
  const out = [];
  for (const d of docs || []) { const m = d.data; if (!m || !d.path.startsWith('msgs/') || m.from !== 'designer') continue;
    const hit = /\/calendar\/post-it\.html\?post=([\w-]+)(?:&p=([\w,]+))?/.exec(m.text || ''), t = Date.parse(m.at); if (!hit || !(now - t < RECENT)) continue;
    const path = 'posts/' + hit[1], p = at[path]; if (path in at && !p) continue; // deleted
    if (p && Date.parse(p.dueAt) > t + 60e3) continue; // moved since: it gets a new reminder at its new time
    const c = cl[m.clientId] || {}, mine = (c.logins || []).some((x) => low(x) === low(email));
    if (p && p.manual && p.manual.by === 'client' && !mine) continue;
    const ks = (hit[2] || '').split(',').filter((k) => k && !(p && p.published && p.published[k])); if (hit[2] && !ks.length) continue;
    const title = (p && p.title) || (/[“"]([^”"]+)[”"]/.exec(m.text) || [])[1] || 'your post';
    const video = p && (p.media || []).some((x) => x && /video/.test(x.kind || x.type || '')), kind = p && p.fmt === 'story' ? 'Story' : p && (p.fmt === 'reel' || video) ? 'Reel' : 'Post';
    out.push({ id: d.path, at: t, title: 'Time to post: ' + title, body: [kind + (ks.length ? ' for ' + ks.map((k) => PN[k] || k).join(', ') : ''), c.client].filter(Boolean).join(' · ') + '. Tap for the files and caption.',
      link: '/calendar/post-it.html?post=' + encodeURIComponent(hit[1]) + (ks.length ? '&p=' + ks.join(',') : '') }); }
  return out;
}
function server(n) { const h = n && n.setup && n.health; return h ? [...machine(h), ...shop(h.workshop)] : []; }
function shop(w) { const to = w && w.lastOutage && w.lastOutage.to;
  if (w && w.down) return [{ id: 'ws-down-' + w.downSince, title: 'The Workshop is down', body: 'The TerraMaster is on, but the Workshop isn’t answering. Restart it in Container Manager.', link: '/desk/storage.html' }];
  return to && Date.now() - new Date(to) < RECENT ? [{ id: 'ws-up-' + to, title: 'The Workshop is back', body: 'It answers again. Reload any Workshop tab that was open.', link: '/desk/templates.html' }] : []; }
function machine(h) { const link = '/desk/storage.html';
  if (h.down && h.downSince) return [{ id: 'nas-down-' + h.downSince, title: 'The studio server is down', body: 'The app keeps working. Files kept only on the server won’t open until it’s back.', link }];
  const to = h.lastOutage && h.lastOutage.to; return to && Date.now() - new Date(to) < RECENT ? [{ id: 'nas-up-' + to, title: 'The studio server is back', body: 'Files on the server open again.', link }] : []; }

async function onPush() {
  const st = {}, now = Date.now();
  const show = (x) => self.registration.showNotification(x.title, { body: x.body, tag: x.id, data: { link: x.link }, ...ICON, ...(x.opt || {}) });
  const [al, un, me, docs, cl, nas] = await Promise.all([ask('alerts', st), ask('unread', st), ask('me', st), ask('docs?since=' + (now - RECENT) + '&col=msgs,posts', st), ask('docs?since=0&col=clients', st), ask('nas', st)]);
  if (un && self.navigator && 'setAppBadge' in self.navigator) self.navigator.setAppBadge(un.total).catch(() => {});
  const list = [], s = al && al.signin;
  if (s) list.push({ id: 'signin-' + s.at, title: s.code ? `Sign-in code ${s.code}` : 'Sign-in code requested', body: `${s.code ? 'For ' : ''}${s.email}${s.who ? ' (' + s.who + ')' : ' · not on any list, no code was sent'}`, link: '/desk/clients.html', opt: { requireInteraction: !!s.code } });
  list.push(...reminders(docs && docs.docs, cl && cl.docs, me && me.email, now), ...server(nas));
  const inbox = ((un && un.items) || []).map((i) => ({ id: i.id, title: `${i.client}${i.topic ? ' · ' + i.topic : ''}`, body: i.text || 'New message', link: i.link || '/desk/messages.html' }));
  const before = await shownList(), seen = new Set(before || []), fresh = (l) => l.filter((x) => !seen.has(x.id));
  // the first time on a device, only the newest unread message: the older ones aren't news
  let now1 = [...fresh(list), ...(before ? fresh(inbox).slice(0, 3) : inbox.slice(0, 1))];
  await keepShown([...seen, ...[...list, ...inbox].map((x) => x.id).filter((x) => !seen.has(x))]);
  if (await testNote()) now1.push({ id: 'studio-test', title: 'Notifications are on', body: 'You’ll hear about new messages and posts that are due.', link: '/desk/' });
  // two pushes at the same moment: the first one showed everything, so the second just refreshes the newest in place
  if (!now1.length) now1 = [...list, ...inbox].slice(0, 1).map((x) => ({ ...x, opt: { ...(x.opt || {}), silent: true } }));
  if (now1.length) { for (const x of now1) await show(x); return; }
  if (st.out) return show({ id: 'studio', title: 'Sign in to the Studio', body: 'Something came in, but this device is signed out. Tap to sign in and see it.', link: '/desk/messages.html' });
  if (!un || !docs) return show({ id: 'studio', title: 'Studio', body: 'Couldn’t check what’s new because the connection dropped. Tap to look.', link: '/desk/messages.html' });
  // already read on another device. Phones insist on a notification for every push, so show one and take it away
  await show({ id: 'studio-none', title: 'Studio', body: 'You’re all caught up.', link: '/desk/messages.html', opt: { silent: true } });
  for (const n of await self.registration.getNotifications({ tag: 'studio-none' })) n.close();
}
let line = Promise.resolve(); // one push at a time, so two together never show the same thing twice
self.addEventListener('push', (e) => { line = line.then(onPush).catch(() => self.registration.showNotification('Studio', { body: 'Couldn’t check what’s new. Tap to look.', tag: 'studio', data: { link: '/desk/messages.html' }, ...ICON })); e.waitUntil(line); });

/* Tapping opens that exact page. A window already on it is reused; any other window keeps what it was doing. */
self.addEventListener('notificationclick', (e) => { e.notification.close(); const to = new URL((e.notification.data || {}).link || '/desk/messages.html', self.location.origin);
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = all.find((c) => c.url === to.href); if (same) return same.focus();
    const inbox = to.pathname === '/desk/messages.html' && all.find((c) => new URL(c.url).pathname === to.pathname);
    if (inbox) try { const w = await inbox.navigate(to.href); return await (w || inbox).focus(); } catch (x) {}
    return self.clients.openWindow(to.href); })()); });
