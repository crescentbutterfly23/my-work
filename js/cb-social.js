/* Social tools (desk/social.html): the sums and shapes behind captions, stories, best posts and the monthly report.
   Nothing here draws or saves. Every number comes from Instagram or the calendar; when there isn't enough, it says so. */
const DAY = 864e5;
export const num = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v);
export const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const median = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); const n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : 0; };
const time = (t) => Date.parse(String(t || '').replace(/\+0000$/, 'Z')) || 0;
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- captions ---------- */
export const KINDS = { caption: 'Caption', tags: 'Hashtags', cta: 'Call to action' };
/* the hashtags at the end of a caption, apart from its words (one used inside a sentence stays there) */
export function split(text) {
  const w = String(text || '').trimEnd(), m = /(?:^|\s)((?:#[\p{L}\p{N}_]+[\s,·.]*)+)$/u.exec(w);
  if (!m) return { text: w.trim(), tags: '' };
  return { text: w.slice(0, m.index).trim(), tags: (m[1].match(/#[\p{L}\p{N}_]+/gu) || []).join(' ') };
}
const ASK = /\b(comment|save|send|dm|message|tap|book|follow|share|visit|order|reply|link in bio|comenta|guarda|env[ií]a|escr[ií]be\p{L}*|manda|reserva|s[ií]gue\p{L}*|comparte|visita|pide|link en la bio)\b/iu;
/* things worth keeping from posts already written, leaving out what's saved */
export function suggest(posts, saved) {
  const seen = new Set((saved || []).map((x) => norm(x.text))), out = [];
  const add = (kind, text, title) => { const k = norm(text); if (k.length < 3 || seen.has(k)) return; seen.add(k); out.push({ kind, text, title }); };
  for (const p of [...posts].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))) {
    if (!p.caption || p.fmt === 'story') continue;
    const s = split(p.caption), last = s.text.split(/\n+/).pop().trim();
    if (s.text) add('caption', s.text, p.title || '');
    if (s.tags.split(' ').length > 1) add('tags', s.tags, 'From ' + (p.title || 'a post'));
    if (last !== s.text && last.length < 140 && ASK.test(last)) add('cta', last, 'From ' + (p.title || 'a post'));
  }
  return out;
}
/* put saved words into a caption that may already have some: hashtags go last, a call to action before them */
export function drop(now, item) {
  const c = split(now), j = (...a) => a.filter(Boolean).join('\n\n');
  if (item.kind === 'tags') { const have = new Set(c.tags.toLowerCase().split(' ')); return j(c.text, [c.tags, ...item.text.split(/\s+/).filter((t) => !have.has(t.toLowerCase()))].filter(Boolean).join(' ')); }
  const i = item.kind === 'cta' ? { text: item.text, tags: '' } : split(item.text);
  return j(c.text, i.text, [c.tags, i.tags].filter(Boolean).join(' '));
}

/* ---------- results ---------- */
/* one row per Instagram post: today's numbers, or the last ones kept for posts Instagram no longer lists */
export function rows(stats, posts, kept) {
  const by = {}; for (const p of posts) for (const [k, v] of Object.entries(p.published || {})) if (v && v.id) by[k + ':' + v.id] = p;
  const R = {};
  for (const [id, r] of Object.entries(kept || {})) R[id] = { ...r, id };
  for (const m of (stats && stats.media) || []) R[m.id] = { id: String(m.id), at: time(m.timestamp), caption: String(m.caption || ''), link: m.permalink || '', kind: m.media_type === 'VIDEO' ? 'video' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : 'photo',
    img: m.thumbnail_url || (m.media_type === 'VIDEO' ? '' : m.media_url) || '', reach: num(m.reach), views: num(m.views), likes: num(m.like_count), comments: num(m.comments_count), saves: num(m.saved), shares: num(m.shares) };
  return Object.values(R).filter((r) => r.at).map((r) => { const post = by['instagram:' + r.id] || null, did = (r.likes || 0) + (r.comments || 0) + (r.saves || 0) + (r.shares || 0);
    return { ...r, did, post, title: (post && post.title) || r.caption.split('\n')[0].slice(0, 70) || 'Instagram post' }; }).sort((a, b) => b.at - a.at);
}
/* what is kept so older posts can still be found later; the photo's address goes stale, so it isn't */
export const keep = (R, max = 400) => Object.fromEntries(R.slice(0, max).map((r) => [r.id, { at: r.at, caption: r.caption.slice(0, 2200), link: r.link, kind: r.kind, reach: r.reach, views: r.views, likes: r.likes, comments: r.comments, saves: r.saves, shares: r.shares }]));
/* reach when Instagram gave it for most posts, otherwise reactions */
export const yard = (R) => (R.length && R.filter((r) => r.reach != null).length >= R.length * .7 ? 'reach' : 'did');
export function best(R, o = {}) {
  const now = o.now || Date.now(), days = o.days || 14, key = yard(R), settled = R.filter((r) => r.at < now - 2 * DAY && r[key] != null), usual = median(settled.map((r) => r[key]));
  const done = new Set((o.posts || []).map((p) => p.refreshOf).filter(Boolean));
  const list = settled.length < 4 ? [] : settled.filter((r) => r.at < now - days * DAY && r[key] > usual).map((r) => ({ ...r, times: usual ? r[key] / usual : 0, again: done.has(r.id) })).sort((a, b) => b[key] - a[key]);
  return { key, usual, seen: settled.length, enough: settled.length >= 4, list };
}
/* a new draft from an old post: same words and pictures, nothing scheduled, nothing marked as posted */
export function fresh(r, clientId) {
  const p = r.post || {};
  return { id: uid('rf'), clientId, title: 'New version: ' + r.title, status: 'Draft', date: '', caption: p.caption || r.caption, platforms: p.platforms && p.platforms.length ? [...p.platforms] : ['instagram'], pillar: p.pillar || '', fmt: p.fmt || 'post',
    media: (p.media || []).filter((m) => m && m.url).map(({ id, url, kind, type, poster, name }) => JSON.parse(JSON.stringify({ id, url, kind, type, poster, name }))), feedback: [], published: {}, by: 'designer', refreshOf: r.id, updated: new Date().toISOString() };
}

/* ---------- the month ---------- */
export const monthOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
export function month(R, posts, ym, now = Date.now()) {
  const mine = R.filter((r) => monthOf(r.at) === ym), sum = (k, L = mine) => { const v = L.map((r) => r[k]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const plat = {}; let stories = 0; const ig = new Set(), other = [];
  for (const p of posts) { const P = Object.entries(p.published || {}).filter(([, v]) => v && monthOf(Date.parse(v.at) || Date.parse(p.dueAt || p.date) || 0) === ym); if (!P.length) continue;
    if (p.fmt === 'story') { stories++; continue; } for (const [k, v] of P) { if (k === 'instagram' && v.id) ig.add(String(v.id)); plat[k] = (plat[k] || 0) + 1; } if (!P.some(([k, v]) => k === 'instagram' && v.id && mine.some((r) => r.id === String(v.id)))) other.push(p); }
  const extra = mine.filter((r) => !ig.has(r.id)).length; if (extra) plat.instagram = (plat.instagram || 0) + extra; // put up outside the calendar
  const key = yard(mine), top = [...mine].filter((r) => r[key] != null).sort((a, b) => b[key] - a[key]).slice(0, 3), usual = median(mine.map((r) => r[key])), learned = [];
  if (mine.length >= 4 && top[0] && usual && top[0][key] >= 10 && top[0][key] >= usual * 1.5) learned.push({ k: 'top', title: top[0].title, n: top[0][key], usual, by: key });
  const useful = [...mine].sort((a, b) => (b.saves || 0) + (b.shares || 0) - (a.saves || 0) - (a.shares || 0))[0], u = useful ? (useful.saves || 0) + (useful.shares || 0) : 0; if (u >= 3) learned.push({ k: 'useful', title: useful.title, n: u });
  const kinds = ['video', 'carousel', 'photo'].map((k) => ({ kind: k, L: mine.filter((r) => r.kind === k && r[key] != null) })).filter((x) => x.L.length >= 3).map((x) => ({ kind: x.kind, n: x.L.length, mid: median(x.L.map((r) => r[key])) })).sort((a, b) => b.mid - a.mid);
  if (kinds.length > 1 && kinds[0].mid >= 10 && kinds[0].mid >= kinds[kinds.length - 1].mid * 1.4) learned.push({ k: 'kind', hi: kinds[0], lo: kinds[kinds.length - 1], by: key });
  return { ym, posts: mine.length + other.length, stories, plat, reach: sum('reach'), views: sum('views'), did: mine.length ? sum('did') : null, saves: sum('saves'), shares: sum('shares'), comments: sum('comments'), top, other, learned, by: key, measured: mine.length, whole: ym < monthOf(now) };
}

/* ---------- stories ---------- */
export const STICKERS = { none: 'No sticker', poll: 'Poll', question: 'Questions', link: 'Link', countdown: 'Countdown', tag: 'Hashtag or mention' };
export const PLANS = {
  day: ['A day in the studio', [['09:00', 'Good morning, what’s on the table today', '', 'none'], ['11:00', 'Close-up of the work in progress', '', 'none'], ['13:00', 'Which one would you pick?', 'Two options side by side', 'poll'], ['16:00', 'Ask me about this project', '', 'question'], ['19:00', 'How it looks at the end of the day', '', 'link']]],
  launch: ['Something new', [['09:00', 'Something new is here', 'Only a detail, not the whole thing', 'none'], ['11:00', 'What it is and who it’s for', '', 'none'], ['14:00', 'What’s included', 'One line per item', 'none'], ['17:00', 'Questions about it?', '', 'question'], ['19:00', 'Get yours', '', 'link']]],
  offer: ['An offer that ends', [['09:00', 'The offer, in one line', '', 'none'], ['12:00', 'How it works', 'Three short steps', 'none'], ['15:00', 'It ends soon', '', 'countdown'], ['19:00', 'Last call', '', 'link']]],
  ask: ['Questions and answers', [['10:00', 'Ask me anything about…', 'Name the subject', 'question'], ['14:00', 'Answer one', 'Show it, don’t only write it', 'none'], ['17:00', 'Answer two', '', 'none'], ['19:00', 'Was this useful?', '', 'poll']]],
  before: ['Before and after', [['10:00', 'Where it started', 'The before photo', 'none'], ['13:00', 'What needed to change', '', 'none'], ['16:00', 'The after', '', 'none'], ['18:00', 'Which part do you like most?', '', 'poll'], ['19:30', 'Want this for your business?', '', 'link']]] };
export const frame = (at = '12:00', text = '', note = '', type = 'none') => ({ id: uid('f'), at, text, note, type, label: '', a: '', b: '', url: '', ends: '', hl: '' });
export const planFrom = (k, date) => ({ id: uid('sp'), name: k ? PLANS[k][0] : 'New day', date, frames: k ? PLANS[k][1].map((f) => frame(...f)) : [frame()] });
/* what's still missing before a frame can go up */
export function gaps(f) { const L = []; if (!f.text.trim()) L.push('what it says'); if (f.type === 'link' && !/^https?:\/\/\S+\.\S+/.test(f.url)) L.push('the link'); if (f.type === 'poll' && !(f.a.trim() && f.b.trim())) L.push('both poll options'); if (f.type === 'countdown' && !f.ends) L.push('when the countdown ends'); if (f.type === 'tag' && !f.label.trim()) L.push('the hashtag or mention'); return L; }
/* each frame becomes a draft story in the calendar; sent again it updates the same draft, and one already posted is left alone */
export function toPosts(plan, clientId, posts) {
  const have = Object.fromEntries(posts.map((p) => [p.id, p])), out = [], kept = [];
  plan.frames.forEach((f, i) => { const old = f.postId && have[f.postId]; if (old && (Object.keys(old.published || {}).length || !['Idea', 'Write', 'Design', 'Draft'].includes(old.status))) { kept.push(f); return; }
    const date = plan.date + 'T' + (f.at || '12:00'), t = new Date(date), id = old ? old.id : uid('sf');
    out.push({ frame: f.id, post: { platforms: ['instagram'], media: [], feedback: [], published: {}, pillar: '', status: 'Draft', by: 'designer', ...(old || {}), id, clientId, fmt: 'story', title: (f.text.trim().split('\n')[0] || 'Story ' + (i + 1)).slice(0, 80), date, dueAt: isNaN(t) ? undefined : t.toISOString(),
      caption: [f.text.trim(), f.note.trim()].filter(Boolean).join('\n\n'), hl: f.hl || '', stk: { ...((old && old.stk) || { pos: 'low' }), type: f.type, text: f.label || (f.type === 'question' || f.type === 'poll' ? f.text.trim() : ''), a: f.a, b: f.b, url: f.url, date: f.ends }, updated: new Date().toISOString() } }); });
  return { out, kept };
}

/* ---------- color ---------- */
const lum = (h) => { const n = parseInt(String(h).replace('#', ''), 16), f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/* the brand's own color that reads best on this one, preferring its earlier (main) colors when they already read well */
export const onto = (bg, colors, min = 4.5) => colors.find((c) => contrast(bg, c) >= min) || [...colors, '#ffffff', '#111111'].sort((a, b) => contrast(bg, b) - contrast(bg, a))[0];
export const darkest = (colors) => [...colors].sort((a, b) => lum(a) - lum(b))[0] || '#111111';
export const lightest = (colors) => [...colors].sort((a, b) => lum(b) - lum(a))[0] || '#ffffff';
