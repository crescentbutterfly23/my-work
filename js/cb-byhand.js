/* Posts somebody has to put up by hand, soonest first: the list with countdowns (calendar/post-it.html), Today and the iPhone widget. */
export const NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', threads: 'Threads', pinterest: 'Pinterest', youtube: 'YouTube', x: 'X', twitter: 'X', bluesky: 'Bluesky', google: 'Google' };
const META = ['instagram', 'facebook'], HOUR = 36e5;
const time = (p) => Date.parse(p.dueAt || p.date);
/* posts, clients ([{id, client, autopost}]), ids of clients whose Instagram is connected
   → [{ id, clientId, name, title, at, left: [platforms], late }] */
export function byHand({ posts = [], clients = [], connected = [], now = Date.now(), days = 14, lateHours = 60 }) {
  const on = new Set(connected), C = new Map(clients.map((c) => [c.id, c])), out = [];
  for (const p of posts) {
    const c = C.get(p.clientId), at = time(p); if (!c || !['Approved', 'Scheduled'].includes(p.status) || !(at > now - lateHours * HOUR && at < now + days * 24 * HOUR)) continue;
    // the reminder names the networks it is about; without a list it means all of them. A sticker can only be added in the Instagram app.
    const m = p.manual, told = (k) => !!m && (!Array.isArray(m.platforms) || !m.platforms.length || m.platforms.includes(k)), sticker = !!(p.stk && p.stk.type && p.stk.type !== 'none');
    // a network counts as automatic only once the studio has posted there by itself
    const works = (k) => told(k) || (sticker && k === 'instagram') ? false : META.includes(k) ? on.has(c.id) && !!c.autopost && (k !== 'facebook' || !on.has(c.id + ':ig')) : posts.some((x) => x.clientId === c.id && ((x.published || {})[k] || {}).mode === 'direct');
    const left = (p.platforms || []).filter((k) => !(p.published || {})[k] && !works(k));
    if (left.length) out.push({ id: p.id, clientId: c.id, name: c.client || 'Client', title: p.title || 'Untitled', at, left, late: at <= now });
  }
  return out.sort((a, b) => a.at - b.at);
}
/* which clients have Instagram connected; one that can't be read counts as connected, so nobody is told to post something that goes out by itself.
   "id:ig" is added when only Instagram is connected, with no Facebook Page: Facebook posts then have to go up by hand */
export const connectedIds = async (ids) => (await Promise.all(ids.map((id) => fetch('/calendar/api/connections/' + encodeURIComponent(id), { credentials: 'same-origin' }).then((r) => r.ok ? r.json() : { meta: { connected: true } }).then((c) => c.meta && c.meta.connected ? (c.meta.pageId === 'ig' ? [id, id + ':ig'] : id) : '').catch(() => id)))).flat().filter(Boolean);
/* "In 2d 3h", "In 4m 05s", "Late by 3h" */
export function countdown(at, now = Date.now()) {
  const t = at - now, s = Math.floor(Math.abs(t) / 1e3), D = Math.floor(s / 86400), H = Math.floor(s % 86400 / 3600), M = Math.floor(s % 3600 / 60);
  if (t <= 0) return s < 900 ? 'Post it now' : 'Late by ' + (D ? D + 'd ' + H + 'h' : H ? H + 'h' : M + 'm');
  return 'In ' + (D ? D + 'd ' + H + 'h' : H ? H + 'h ' + M + 'm' : M + 'm ' + String(s % 60).padStart(2, '0') + 's');
}
export const link = (x) => '/calendar/post-it.html?post=' + encodeURIComponent(x.id) + '&p=' + x.left.join(',');
