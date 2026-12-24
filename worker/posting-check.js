/* The morning posting check: at 8 in the studio's time zone, one message about what won't go out this week, and only when there's something new. */
import { postingCheck, fingerprint } from '../js/cb-posting-check.js';
const ZONE = 'America/New_York', HOUR = 8;

export async function morningCheck(env, H, now = Date.now()) {
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  const day = `${f.year}-${f.month}-${f.day}`; if (+f.hour !== HOUR) return null;
  const row = await env.DB.prepare("SELECT v FROM nas_state WHERE k='posting'").first(), was = row ? JSON.parse(row.v) : {}; if (was.day === day) return null;
  const { results } = await env.DB.prepare("SELECT path, col, data FROM docs WHERE deleted=0 AND col IN ('posts','clients','dmauto')").all();
  const of = (c) => results.filter((d) => d.col === c).map((d) => ({ ...JSON.parse(d.data), id: d.path.split('/')[1] }));
  const conn = await env.DB.prepare('SELECT client_id FROM connections').all();
  const R = postingCheck({ posts: of('posts'), clients: of('clients'), replies: of('dmauto'), connected: conn.results.map((r) => r.client_id), now }), seen = fingerprint(R), old = new Set(was.seen || []);
  // marked first: if the message fails it isn't tried again every 15 minutes
  await env.DB.prepare("INSERT OR REPLACE INTO nas_state (k, v) VALUES ('posting', ?)").bind(JSON.stringify({ day, seen })).run();
  if (seen.some((x) => !old.has(x))) await H.alert('Posts that won’t go out this week', [...R.map((c) => `${c.name}: ${c.items.map((i) => i.t).join('. ')}.`), 'The list is on Today in the studio.']);
  return R;
}
