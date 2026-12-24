/* Comment replies ("comment WORD and we'll DM you") belong to one Instagram post. When the studio publishes, it knows which one.
   When someone posts by hand, to add a song for example, this finds the new post on Instagram and turns its replies on. */
const DAY = 864e5, norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const reel = (p) => p.fmt === 'reel' || (p.media || []).some((m) => /^video/.test(String((m || {}).type || (m || {}).kind || '')) || /\.(mp4|mov|webm)(\?|$)/i.test(String((m || {}).url || '')));

/* posts whose replies are written but not tied to anything on Instagram yet */
export function waiting(posts, replies, now = Date.now()) {
  const have = new Set(replies.map((r) => r.postId).filter(Boolean));
  return posts.filter((p) => { const ig = (p.published || {}).instagram, D = p.dmauto || {}, at = Date.parse((ig && ig.at) || p.dueAt || p.date);
    return D.on && (D.words || []).length && D.dm && p.fmt !== 'story' && !have.has(p.id) && (ig ? ig.mode === 'manual' && !ig.id : !!p.manual) && at < now + DAY && at > now - 7 * DAY; });
}
/* the post on Instagram: the same caption, or, right after "I posted it", the only new one */
export function find(p, media, taken, now = Date.now()) {
  const ig = (p.published || {}).instagram, due = Date.parse(p.dueAt || p.date) || now, posted = ig && Date.parse(ig.at), from = Math.min(due, posted || due) - DAY;
  const free = (media || []).filter((m) => m && m.id && !taken.has(String(m.id)) && Date.parse(m.timestamp) > from && (!reel(p) || /VIDEO|REEL/i.test(m.media_type || 'VIDEO')));
  const cap = norm(p.caption).slice(0, 60), same = cap.length < 20 ? [] : free.filter((m) => norm(m.caption).startsWith(cap));
  if (same.length) return same.sort((a, b) => Math.abs(Date.parse(a.timestamp) - (posted || due)) - Math.abs(Date.parse(b.timestamp) - (posted || due)))[0];
  const fresh = posted ? free.filter((m) => { const t = Date.parse(m.timestamp); return t > posted - 3 * 36e5 && t < posted + 6e5; }) : [];
  return fresh.length === 1 ? fresh[0] : null;
}
export const record = (p, m) => ({ on: true, words: p.dmauto.words, dm: p.dmauto.dm, link: p.dmauto.link || '', replies: p.dmauto.replies || [], clientId: p.clientId, mediaId: String(m.id), postId: p.id });

/* → the ids of the posts whose replies were just turned on */
export async function connect({ posts, replies, all = posts, api = '/calendar/api/', get = fetch }) {
  const todo = waiting(posts, replies), done = [], opt = { credentials: 'same-origin', cache: 'no-store' }; if (!todo.length) return done;
  const taken = new Set([...replies.map((r) => String(r.mediaId || '')), ...all.flatMap((p) => Object.values(p.published || {}).map((v) => String((v && v.id) || '')))]);
  for (const cid of new Set(todo.map((p) => p.clientId))) {
    const r = await get(api + 'stats/' + encodeURIComponent(cid), opt).then((x) => x.json()).catch(() => null), media = r && r.stats && r.stats.media; if (!media) continue;
    for (const p of todo.filter((x) => x.clientId === cid)) { const m = find(p, media, taken); if (!m) continue;
      const w = await get(api + 'docs/dmauto/' + encodeURIComponent(m.id), { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record(p, m)) }).catch(() => null);
      if (w && w.ok) { taken.add(String(m.id)); done.push(p.id); } } }
  return done;
}
