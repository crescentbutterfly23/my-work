/* Posts somebody has to put up by hand, soonest first: the list with countdowns (calendar/post-it.html), Today and the iPhone widget. */
const META = ['instagram', 'facebook'], HOUR = 36e5;
const time = (p) => Date.parse(p.dueAt || p.date);
/* posts, clients ([{id, client, autopost}]), ids of clients whose Instagram is connected
   → [{ id, clientId, name, title, at, left: [platforms], late }] */
export function byHand({ posts = [], clients = [], connected = [], now = Date.now(), days = 14, lateHours = 60 }) {
  const on = new Set(connected), C = new Map(clients.map((c) => [c.id, c])), out = [];
  for (const p of posts) {
    const c = C.get(p.clientId), at = time(p); if (!c || !['Approved', 'Scheduled'].includes(p.status) || !(at > now - lateHours * HOUR && at < now + days * 24 * HOUR)) continue;
    const auto = on.has(c.id) && c.autopost && !p.manual;
    // a network counts as automatic only once the studio has posted there by itself
    const works = (k) => META.includes(k) ? auto : !p.manual && posts.some((x) => x.clientId === c.id && ((x.published || {})[k] || {}).mode === 'direct');
    const left = (p.platforms || []).filter((k) => !(p.published || {})[k] && !works(k));
    if (left.length) out.push({ id: p.id, clientId: c.id, name: c.client || 'Client', title: p.title || 'Untitled', at, left, late: at <= now });
  }
  return out.sort((a, b) => a.at - b.at);
}
export const link = (x) => '/calendar/post-it.html?post=' + encodeURIComponent(x.id) + '&p=' + x.left.join(',');
