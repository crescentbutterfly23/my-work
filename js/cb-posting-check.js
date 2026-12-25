/* What won't go out in the next seven days, and why. One rule set for both places that ask:
   the "Posting check" on Today (desk/index.html) and the morning message (worker/nas-check.js). */
const DAY = 864e5, META = ['instagram', 'facebook'], SKIP = ['Published', 'Idea'];
export const NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', threads: 'Threads', pinterest: 'Pinterest', youtube: 'YouTube', x: 'X', google: 'Google' };
const name = (k) => NAMES[k] || k, time = (p) => Date.parse(p.dueAt || p.date), list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
/* comments with the keyword whose message Instagram didn't let through: the check forgets the reason a few minutes later, but not the comment */
export const unsent = (r) => r.on ? Math.max(0, (r.done || []).length - (+r.sent || 0)) : 0;
const n = (c, w) => `${c} ${w}${c === 1 ? '' : 's'}`;

/* posts, clients ([{id, client, autopost}]), replies (the dmauto records) and the ids of clients whose Instagram is connected
   → [{ id, name, items: [{ k, t, posts: [id] }] }], only clients with something to fix */
export function postingCheck({ posts = [], clients = [], replies = [], connected = [], now = Date.now() }) {
  const on = new Set(connected);
  return clients.map((c) => {
    const mine = posts.filter((p) => p.clientId === c.id), next = mine.filter((p) => !SKIP.includes(p.status) && time(p) > now && time(p) < now + 7 * DAY), items = [];
    const add = (k, L, t) => { if (L.length) items.push({ k, t, posts: L.map((p) => p.id) }); };
    const left = (p) => (p.platforms || []).filter((k) => !(p.published || {})[k]);
    const auto = next.filter((p) => !p.manual), meta = auto.filter((p) => left(p).some((k) => META.includes(k)));
    if (!on.has(c.id)) add('connect', meta, `Instagram isn’t connected, so ${n(meta.length, 'post')} won’t go out`);
    else if (!c.autopost) add('auto', meta, `Automatic posting is off for ${n(meta.length, 'post')}`);
    // the other networks say so only when a post is refused: go by the last answer, unless one went out there since
    const off = [...new Set(auto.flatMap(left))].filter((k) => !META.includes(k)).filter((k) => {
      const bad = Math.max(0, ...mine.map((p) => { const e = (p.autoErrors || {})[k]; return e && /connect this account/i.test(e.msg || '') ? Date.parse(e.at) || 1 : 0; }));
      return bad && !mine.some((p) => Date.parse(((p.published || {})[k] || {}).at) > bad); });
    const lost = auto.filter((p) => left(p).some((k) => off.includes(k)));
    add('network', lost, `${list(off.map(name))} ${off.length === 1 ? 'isn’t' : 'aren’t'} connected (${n(lost.length, 'post')})`);
    const bare = next.filter((p) => !(p.media || []).length); add('media', bare, `${n(bare.length, 'post')} without a picture or video`);
    const wait = next.filter((p) => !['Approved', 'Scheduled'].includes(p.status)); add('approve', wait, `${n(wait.length, 'post')} not approved yet`);
    const gone = replies.filter((r) => r.clientId === c.id && r.on && /does not exist/i.test(r.lastErr || ''));
    if (gone.length) items.push({ k: 'reply', t: `${n(gone.length, 'automatic reply').replace('replys', 'replies')} for a post that’s gone`, posts: [] });
    const no = replies.filter((r) => r.clientId === c.id && unsent(r) && !gone.includes(r));
    if (no.length) items.push({ k: 'dm', t: `Instagram refused ${n(no.reduce((a, r) => a + unsent(r), 0), 'automatic message')}. Reconnect Instagram`, posts: [] });
    return { id: c.id, name: c.client || 'Client', items };
  }).filter((c) => c.items.length).sort((a, b) => a.name.localeCompare(b.name));
}
/* changes only when there is something new to say, so the same message isn't sent every morning */
export const fingerprint = (R) => R.flatMap((c) => c.items.flatMap((i) => (i.posts.length ? i.posts : ['-']).map((p) => [c.id, i.k, p].join(':')))).sort();
