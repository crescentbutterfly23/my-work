import { unsent } from '../js/cb-posting-check.js';
/* Tells the studio about new Instagram comments, and about an automatic reply Instagram refused to send.
   Runs with the 15-minute jobs (academyTick). One Instagram request per connected client, at most CLIENTS a run, taking turns. */
const SITE = 'https://my-work.crescentbutterfly23.workers.dev', K = 'comments', WAIT = 'say:', CLIENTS = 3, POSTS = 12, DAY = 864e5, RETRY = 2 * 36e5;
const short = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

/* media (Instagram's answer), ids already seen → the comments worth telling: new, from the last day, not written by the account itself */
export function newComments(media, seen, now) {
  const had = new Set(seen), fresh = [], ids = [];
  for (const m of media || []) for (const c of (m.comments && m.comments.data) || []) {
    ids.push(c.id); const who = c.username || (c.from && c.from.username) || '';
    if (had.has(c.id) || (who && who === m.username) || !(now - Date.parse(c.timestamp) < DAY)) continue;
    fresh.push({ id: c.id, who, text: short(c.text, 140), post: short(m.caption, 50), link: m.permalink || '' }); }
  return { fresh, ids };
}
const byHand = (r) => [r.dm.replace(/\s*\{name\}/g, ''), r.link].filter(Boolean).join(' ');
const line = (c) => `${c.who ? '@' + c.who : 'Someone'}: “${c.text}”${c.post ? ` on “${c.post}”` : ''} ${c.link}`.trim();

export async function commentTick(env, H, alert, now = Date.now()) {
  const row = await env.DB.prepare('SELECT v FROM nas_state WHERE k=?').bind(K).first(), was = row ? JSON.parse(row.v) : {}, S = { at: {}, seen: {}, err: {}, retry: {}, ...was };
  const { results: docs } = await env.DB.prepare("SELECT path, data FROM docs WHERE deleted=0 AND (col='dmauto' OR path IN (SELECT 'clients/' || client_id FROM connections WHERE platform='meta'))").all();
  const of = (c) => docs.filter((d) => d.path.startsWith(c + '/')).map((d) => ({ ...JSON.parse(d.data), id: d.path.split('/')[1] })), clients = Object.fromEntries(of('clients').map((c) => [c.id, c.client || 'Client']));
  const say = [];
  for (const r of of('dmauto')) { const miss = unsent(r); if (!miss) { if (+r.sent) { delete S.err[r.id]; delete S.retry[r.id]; } continue; }
    if (miss > (S.err[r.id] || 0)) { S.err[r.id] = miss; S.retry[r.id] ??= { from: now, at: now };
      say.push(['An automatic message didn’t send', [`${clients[r.clientId] || 'Client'}: ${miss === 1 ? 'somebody' : miss + ' people'} commented ${(r.words || [])[0] || 'your word'}, but Instagram refused the message. Reconnect Instagram in Settings and allow messages; the studio keeps trying for a week.`, ...(r.dm ? [`To send it yourself: ${byHand(r)}`] : []), ...(r.postId ? [`Everything to copy: ${SITE}/calendar/post-it.html?post=${encodeURIComponent(r.postId)}`] : [])]]); }
    // forgetting the comments makes the next check try them again. Only when nothing was sent, so nobody gets it twice; Instagram allows it for 7 days
    const t = S.retry[r.id]; if (t && !+r.sent && now - t.from < 7 * DAY && now - t.at > RETRY) { t.at = now; const { id, ...data } = r; await H.putDoc(env, 'dmauto/' + id, { ...data, done: [] }); } }
  const due = Object.keys(clients).sort((a, b) => (S.at[a] || 0) - (S.at[b] || 0)).slice(0, CLIENTS);
  await Promise.all(due.map(async (cid) => { S.at[cid] = now;
    try {
      const t = await H.metaTarget(env, cid); if (!t || !t.igId) return;
      const r = await H.graph('/' + t.igId + '/media', { fields: 'id,caption,permalink,username,comments.limit(25){id,text,username,timestamp}', limit: POSTS, access_token: t.token }, 'GET', t.base || H.GRAPH);
      const { fresh, ids } = newComments(r.data, S.seen[cid] || [], now); S.seen[cid] = ids;
      if (fresh.length) say.push([fresh.length === 1 ? `New comment for ${clients[cid]}` : `${fresh.length} new comments for ${clients[cid]}`, fresh.slice(0, 6).map(line)]);
    } catch (e) { console.warn('comments', cid, String(e.message || e).slice(0, 200)); } }));
  // saved first: if a message fails, it isn't sent again every 15 minutes
  await env.DB.prepare('INSERT OR REPLACE INTO nas_state (k, v) VALUES (?, ?)').bind(K, JSON.stringify({ at: S.at, seen: S.seen, err: S.err, retry: S.retry })).run();
  // both jobs run in the same minute, so what waits is kept in rows of its own: neither can put back what the other has sent
  if (alert) for (const [s, l] of say) await alert(s, l);
  else for (const x of say) await env.DB.prepare('INSERT INTO nas_state (k, v) VALUES (?, ?)').bind(WAIT + crypto.randomUUID(), JSON.stringify(x)).run();
  return say;
}
/* sends what commentTick left waiting, for a run whose helpers can't send */
export async function sendWaiting(env, H) {
  const { results } = await env.DB.prepare('DELETE FROM nas_state WHERE k LIKE ? RETURNING v').bind(WAIT + '%').all(); // taken out first: never sent twice
  for (const x of results) await H.alert(...JSON.parse(x.v)); return results.length;
}
