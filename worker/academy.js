/* Video Academy + Script Lab (server side).
   Scripts, reel numbers, one-thing tests, lessons, progress and the playbook, all in D1. Nothing here goes to GitHub.
   Pages: desk/academy.html (studio) and calendar/learn.html (clients). Shared rules: calendar/academy-core.js.
   worker/index.js only calls academyRoute() for /calendar/api/academy/* and academyTick() from the cron. */
import '../calendar/academy-core.js';
import { COURSES } from './academy-lessons.js';
import { commentTick } from './comment-alerts.js';
const Core = globalThis.AcademyCore;

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const err = (s, m) => json({ error: m }, s);
const now = () => Date.now();
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n);
const idOk = (v) => (/^[\w-]{1,60}$/.test(String(v || '')) ? String(v) : '');
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const parse = (s, d) => { try { return JSON.parse(s); } catch (e) { return d; } };
const secs = (v) => { const n = Core.num(v); return n === null ? null : Math.min(3600, Math.max(0, Math.round(n * 10) / 10)); };
const web = (v) => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.slice(0, 600) : ''; } catch (e) { return ''; } };

/* ---------- tables ---------- */
let ready = false;
async function init(env) {
  if (ready) return;
  const has = await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ac_play'").first(); // the last one made: if it's there, they all are
  if (!has) await env.DB.batch([
    `CREATE TABLE IF NOT EXISTS ac_scripts (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, reel_id TEXT, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS ac_scripts_c ON ac_scripts (client_id, updated)`,
    `CREATE TABLE IF NOT EXISTS ac_reels (media_id TEXT PRIMARY KEY, client_id TEXT NOT NULL, posted INTEGER, info TEXT NOT NULL, metrics TEXT NOT NULL, synced INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS ac_reels_c ON ac_reels (client_id, posted)`,
    `CREATE TABLE IF NOT EXISTS ac_sync (client_id TEXT PRIMARY KEY, at INTEGER NOT NULL, note TEXT)`,
    `CREATE TABLE IF NOT EXISTS ac_tests (id TEXT PRIMARY KEY, client_id TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS ac_tests_c ON ac_tests (client_id, created)`,
    `CREATE TABLE IF NOT EXISTS ac_lessons (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)`, // only what was edited or added; the drafts are in academy-lessons.js
    `CREATE TABLE IF NOT EXISTS ac_assign (client_id TEXT NOT NULL, lesson TEXT NOT NULL, at INTEGER NOT NULL, who TEXT, PRIMARY KEY (client_id, lesson))`,
    `CREATE TABLE IF NOT EXISTS ac_progress (who TEXT NOT NULL, lesson TEXT NOT NULL, client_id TEXT, at INTEGER NOT NULL, PRIMARY KEY (who, lesson))`,
    `CREATE TABLE IF NOT EXISTS ac_play (id TEXT PRIMARY KEY, kind TEXT NOT NULL, client_id TEXT, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  ].map((q) => env.DB.prepare(q)));
  ready = true;
}
const all = async (env, q, ...a) => (await env.DB.prepare(q).bind(...a).all()).results || [];
const one = (env, q, ...a) => env.DB.prepare(q).bind(...a).first();
const run = (env, q, ...a) => env.DB.prepare(q).bind(...a).run();

const outScript = (r) => ({ ...parse(r.data, {}), id: r.id, client: r.client_id, reel: r.reel_id || '', created: r.created, updated: r.updated });
const outReel = (r) => ({ id: r.media_id, client: r.client_id, posted: r.posted, ...parse(r.info, {}), metrics: parse(r.metrics, {}), synced: r.synced });
const outTest = (r) => ({ ...parse(r.data, {}), id: r.id, client: r.client_id, status: r.status, created: r.created, updated: r.updated });
const outPlay = (r) => ({ ...parse(r.data, {}), id: r.id, kind: r.kind, client: r.client_id || '', created: r.created, updated: r.updated });

/* ---------- lessons: the drafts in the code, with Natalie's edits from D1 on top ---------- */
async function library(env) {
  const rows = Object.fromEntries((await all(env, 'SELECT id, data FROM ac_lessons')).map((r) => [r.id, parse(r.data, {})]));
  const courses = COURSES.map((c) => ({ id: c.id, title: c.title, about: c.about, lessons: c.lessons.map((l) => ({ status: 'draft', def: false, video: '', ...l, ...(rows[l.id] || {}), id: l.id, course: c.id, builtin: true })) }));
  for (const [id, d] of Object.entries(rows)) { if (courses.some((c) => c.lessons.some((l) => l.id === id))) continue; const c = courses.find((x) => x.id === d.course) || courses[0]; c.lessons.push({ status: 'draft', def: false, video: '', ...d, id, course: c.id }); }
  return courses;
}
const two = (v, n) => ({ en: txt(v && v.en, n), es: txt(v && v.es, n) });
/* Lesson videos are unlisted YouTube links (docs/lesson-videos.md). Only the video's id is kept, so nothing else can be embedded. */
function videoId(v) {
  v = String(v || '').trim(); if (!v) return ''; if (/^[\w-]{11}$/.test(v)) return v;
  let u; try { u = new URL(v); } catch (e) { return null; }
  const host = u.hostname.replace(/^(www|m)\./, ''); let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/) || [])[1] || '';
  return /^[\w-]{11}$/.test(id) ? id : null;
}

/* ---------- reel numbers from Instagram ----------
   Uses the client's existing connection (metaTarget). The access key never leaves the server.
   Meta's docs: numbers can be 48 hours late and are kept for 2 years, so once a day is enough. There is no per-second curve. */
const METRICS = ['views', 'reach', 'likes', 'comments', 'saved', 'shares', 'total_interactions', 'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time'];
const NAMES = { views: 'views', reach: 'reach', likes: 'likes', comments: 'comments', saved: 'saves', shares: 'shares', total_interactions: 'interactions', reels_skip_rate: 'skip' };
const PER_RUN = 12; // the free plan allows 50 outside requests per run, shared with the other cron jobs
export function readMetrics(rows) { // a number Instagram didn't send stays missing: it is not a zero
  const m = {};
  for (const x of rows || []) { const v = (x.values && x.values[0] && x.values[0].value) ?? (x.total_value && x.total_value.value); if (typeof v !== 'number') continue;
    if (x.name === 'ig_reels_avg_watch_time') m.avg = Math.round(v / 100) / 10; // sent in milliseconds
    else if (x.name === 'ig_reels_video_view_total_time') m.total = Math.round(v / 1000);
    else if (NAMES[x.name]) m[NAMES[x.name]] = v; }
  return m;
}
async function syncClient(env, H, cid) {
  const done = async (note, n = 0) => { await run(env, 'INSERT INTO ac_sync (client_id, at, note) VALUES (?,?,?) ON CONFLICT(client_id) DO UPDATE SET at=excluded.at, note=excluded.note', cid, now(), note); return { note, reels: n }; };
  try {
    const t = await H.metaTarget(env, cid); if (!t || !t.igId) return await done('not-connected');
    const base = t.base || H.GRAPH, get = (p, q) => H.graph(p, { ...q, access_token: t.token }, 'GET', base);
    const list = ((await get('/' + t.igId + '/media', { fields: 'id,caption,media_product_type,permalink,timestamp,thumbnail_url', limit: 50 })).data || []).filter((m) => m.media_product_type === 'REELS');
    const seen = Object.fromEntries((await all(env, 'SELECT media_id, synced FROM ac_reels WHERE client_id=?', cid)).map((r) => [r.media_id, r.synced]));
    const todo = list.filter((m) => !seen[m.id] || now() - Date.parse(m.timestamp) < 90 * 864e5).sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0) || String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, PER_RUN);
    const rows = []; let denied = '', skipOff = false, failed = '';
    for (let i = 0; i < todo.length && !denied; i += 4) await Promise.all(todo.slice(i, i + 4).map(async (m) => {
      const ask = (names) => get('/' + m.id + '/insights', { metric: names.join(',') });
      try { let r; const full = !skipOff; try { r = await ask(full ? [...METRICS, 'reels_skip_rate'] : METRICS); } catch (e) { if (!full || /permission|#10\b|#200\b|token|limit/i.test(String(e.message))) throw e; skipOff = true; r = await ask(METRICS); } // skip rate is new and "in development": carry on without it
        rows.push({ id: m.id, posted: Date.parse(m.timestamp) || null, info: { caption: txt(m.caption, 300), link: web(m.permalink), thumb: web(m.thumbnail_url) }, metrics: readMetrics(r.data) }); }
      catch (e) { const msg = String(e.message || e); if (/permission|#10\b|#200\b/i.test(msg)) denied = msg; else failed = msg; }
    }));
    if (rows.length) await run(env, `INSERT INTO ac_reels (media_id, client_id, posted, info, metrics, synced) SELECT json_extract(value,'$.id'), ?1, json_extract(value,'$.posted'), json_extract(value,'$.info'), json_extract(value,'$.metrics'), ?2 FROM json_each(?3) WHERE true
      ON CONFLICT(media_id) DO UPDATE SET client_id=excluded.client_id, info=excluded.info, metrics=excluded.metrics, synced=excluded.synced`, cid, now(), JSON.stringify(rows));
    return await done(denied ? 'no-permission' : failed && !rows.length ? 'error: ' + failed.slice(0, 200) : 'ok', rows.length);
  } catch (e) { return done('error: ' + String(e.message || e).slice(0, 200)); }
}
/* Cron, every 15 minutes: either one client's reel numbers (the one waiting longest, each about once a day) or the copies for the
   studio server, never both, because all the jobs of a run share the free plan's 50 database queries. When both are waiting they take turns. */
export async function academyTick(env, H) {
  await commentTick(env, H, H.alert && ((s, l) => H.alert(s, l))).catch((e) => console.warn('comment alerts', e)); // shares this timer
  if (new Date().getUTCHours() === 9) return; // the daily Instagram snapshot and clean-up run in this hour
  await init(env);
  const r = await one(env, `SELECT (SELECT note FROM ac_sync WHERE client_id='_turn') AS last, (SELECT c.client_id FROM connections c LEFT JOIN ac_sync s ON s.client_id=c.client_id
    WHERE c.platform='meta' AND (s.at IS NULL OR s.at < ?) ORDER BY COALESCE(s.at, 0) LIMIT 1) AS due`, now() - 20 * 36e5), wait = await toCopy(env);
  if (!r.due && !wait.length) return;
  const sync = r.due && (!wait.length || r.last !== 'sync');
  await mark(env, '_turn', now(), sync ? 'sync' : 'copy'); // written first, so a job that fails can't hold up the other one
  if (sync) await syncClient(env, H, r.due); else for (const c of wait.slice(0, COPIES)) await copyOne(env, H, c).catch((e) => { console.log('academy copy failed', c, e.message); return mark(env, '_copy:' + c, now() - OVERLAP, 'failed'); }); // still waiting, but behind the others
}
/* The studio server copies the docs table, not these ones. So each client, and the studio itself, gets one designer-only doc, which goes along with the rest.
   ac_sync remembers per owner ('_copy:<id>') when its copy was made and how many rows it held. An owner is waiting if something changed since, or rows were
   removed. The one copied longest ago goes first, so a busy client can't keep the others waiting. */
const COPIES = 2, OVERLAP = 5000; // a change saved within 5 s of a copy is copied once more rather than risk missing it
const mark = (env, id, at, note) => run(env, 'INSERT INTO ac_sync (client_id, at, note) VALUES (?,?,?) ON CONFLICT(client_id) DO UPDATE SET at=excluded.at, note=excluded.note', id, at, note);
async function toCopy(env) {
  const [a, b, z] = await env.DB.batch([ // D1 allows five SELECTs in one UNION
    env.DB.prepare(`SELECT c, MAX(t) AS t, SUM(n) AS n FROM (SELECT client_id AS c, updated AS t, 1 AS n FROM ac_scripts UNION ALL SELECT client_id, updated, 1 FROM ac_tests UNION ALL SELECT client_id, at, 1 FROM ac_assign
      UNION ALL SELECT substr(client_id, 7), 0, 0 FROM ac_sync WHERE substr(client_id, 1, 6)='_copy:' AND client_id != '_copy:_studio') GROUP BY c`),
    env.DB.prepare("SELECT '_studio' AS c, MAX(t) AS t, COUNT(*) AS n FROM (SELECT updated AS t FROM ac_lessons UNION ALL SELECT updated FROM ac_play UNION ALL SELECT at FROM ac_progress)"),
    env.DB.prepare("SELECT substr(client_id, 7) AS c, at, note FROM ac_sync WHERE substr(client_id, 1, 6)='_copy:'"),
  ]), made = Object.fromEntries(z.results.map((r) => [r.c, r]));
  return [...a.results, ...b.results].map((r) => ({ ...r, ...(made[r.c] || {}) })).filter((r) => (r.at == null ? r.n > 0 : r.t >= r.at || String(r.n) !== r.note)).sort((x, y) => (x.at || 0) - (y.at || 0) || (x.c < y.c ? -1 : 1)).map((r) => r.c);
}
async function copyOne(env, H, c) {
  const start = now(), names = c === '_studio' ? ['lessons', 'play', 'progress'] : ['scripts', 'tests', 'assign'];
  const got = await env.DB.batch(names.map((t) => (c === '_studio' ? env.DB.prepare(`SELECT * FROM ac_${t}`) : env.DB.prepare(`SELECT * FROM ac_${t} WHERE client_id=?`).bind(c))));
  await H.putDoc(env, 'acadcopy/' + c, { clientId: c === '_studio' ? '' : c, ...Object.fromEntries(names.map((t, i) => [t, got[i].results])) });
  await mark(env, '_copy:' + c, start - OVERLAP, String(got.reduce((n, x) => n + x.results.length, 0)));
}
/* Delete my data: everything here that belongs to one client, and their copy in docs. Answers true if there was something to remove,
   so api/erase can use one request for this and carry on in the next. The studio's own copy is written again without them. */
export async function academyErase(env, H, cid) {
  await init(env);
  const T = ['ac_scripts', 'ac_reels', 'ac_tests', 'ac_assign', 'ac_progress', 'ac_play', 'ac_sync'], [had, copy] = [await one(env, `SELECT ${T.map((t) => `(SELECT COUNT(*) FROM ${t} WHERE client_id=?1)`).join(' + ')} AS n`, cid), await H.getDoc(env, 'acadcopy/' + cid)];
  if (!(had && had.n) && !copy) return false;
  await env.DB.batch([...T.map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE client_id=?`).bind(cid)), env.DB.prepare('DELETE FROM ac_sync WHERE client_id=?').bind('_copy:' + cid)]);
  if (copy) await H.delDoc(env, 'acadcopy/' + cid);
  await copyOne(env, H, '_studio');
  return true;
}

/* ---------- requests ----------
   Admin = studio owner, team = other designers (only their assigned clients), client = their own business (and its brands). */
export async function academyRoute(req, env, url, me, H) {
  if (!me.designer && !me.clientId) return err(403, 'Not linked to a client');
  if (!me.designer && Array.isArray(me.areas) && !me.areas.includes('posts')) return err(403, 'Your account doesn’t include this part of the dashboard. Ask the main person on your team.');
  await init(env);
  const role = me.owner ? 'admin' : me.designer ? 'team' : 'client', what = url.pathname.split('/api/academy/')[1] || '', M = req.method;
  const may = (cid) => !!cid && (me.designer ? H.inScope(me, cid) : H.mine(me, cid));
  let b = {}; if (M === 'POST' || M === 'PUT') { const raw = await req.text(); if (raw.length > 200000) return err(413, 'That is too long'); b = parse(raw, null); if (!b || typeof b !== 'object') return err(400, 'Bad request'); }
  const q = (k) => url.searchParams.get(k) || '';
  const cid = idOk(b.client || q('client')) || (me.designer ? '' : me.clientId);
  const clientDoc = async (id) => { const d = await H.getDoc(env, 'clients/' + id); return d && d.data; };
  const own = async (table, id) => { const r = idOk(id) && await one(env, `SELECT * FROM ${table} WHERE id=?`, id); return r && may(r.client_id) ? r : null; };
  const stamp = me.testing ? me.by : me.email;

  if (what === 'state' && M === 'GET') { // everything one page needs
    const rows = await all(env, "SELECT path, data FROM docs WHERE col='clients' AND deleted=0");
    const clients = rows.map((r) => { const d = parse(r.data, {}); return { id: r.path.split('/')[1], name: d.client || r.path.split('/')[1], ...(me.designer ? { industry: d.industry || '' } : {}) }; }).filter((c) => may(c.id)).sort((x, y) => x.name.localeCompare(y.name));
    const lib = await library(env), prog = Object.fromEntries((await all(env, 'SELECT lesson, at FROM ac_progress WHERE who=?', stamp)).map((r) => [r.lesson, r.at]));
    const out = { role, clients, progress: prog, testing: !!me.testing, client: '' };
    if (cid) {
      if (!may(cid) || !clients.some((c) => c.id === cid)) return err(403, 'Not your client');
      const [s, r, t, a, y] = await Promise.all([all(env, 'SELECT * FROM ac_scripts WHERE client_id=? ORDER BY updated DESC LIMIT 200', cid), all(env, 'SELECT * FROM ac_reels WHERE client_id=? ORDER BY posted DESC LIMIT 100', cid), all(env, 'SELECT * FROM ac_tests WHERE client_id=? ORDER BY created DESC LIMIT 200', cid), all(env, 'SELECT lesson FROM ac_assign WHERE client_id=?', cid), one(env, 'SELECT at, note FROM ac_sync WHERE client_id=?', cid)]);
      Object.assign(out, { client: cid, scripts: s.map(outScript), reels: r.map(outReel), tests: t.map(outTest), assigned: a.map((x) => x.lesson), sync: y || null });
      if (!me.designer && out.sync && /^error/.test(out.sync.note || '')) out.sync.note = 'error';
    }
    const wins = (await all(env, "SELECT * FROM ac_play WHERE kind='win' ORDER BY updated DESC LIMIT 300")).map(outPlay).filter((w) => w.lesson && w.share && w.shareText && w.shareEs);
    const tips = {}; for (const w of wins) (tips[w.lesson] = tips[w.lesson] || []).push({ en: w.shareText, es: w.shareEs }); // only the approved wording, never whose reel it was
    if (me.designer) out.courses = lib;
    else { const got = new Set(out.assigned); out.courses = lib.map((c) => ({ ...c, lessons: c.lessons.filter((l) => l.status === 'ready' && (l.def || got.has(l.id))).map(({ id, course, title, body, practice, video, mins, change }) => ({ id, course, title, body, practice, video, mins, change })) })).filter((c) => c.lessons.length); delete out.assigned; }
    for (const c of out.courses) for (const l of c.lessons) if (tips[l.id]) l.tips = tips[l.id].slice(0, 5);
    return json(out);
  }

  if (what === 'script' && (M === 'POST' || M === 'DELETE')) {
    if (M === 'DELETE') { const r = await own('ac_scripts', q('id')); if (!r) return err(404, 'Script not found'); await run(env, 'DELETE FROM ac_scripts WHERE id=?', r.id); return json({ ok: true }); }
    const cur = b.id ? await own('ac_scripts', b.id) : null; if (b.id && !cur) return err(404, 'Script not found');
    const c = cur ? cur.client_id : cid; if (!may(c) || !(await clientDoc(c))) return err(403, 'Pick a client first');
    if (cur && b.updated && +b.updated !== cur.updated) return err(409, 'Someone else saved this script while it was open. Reload to see their version.');
    const reel = idOk(b.reel); if (reel) { const r = await one(env, 'SELECT client_id FROM ac_reels WHERE media_id=?', reel); if (!r || r.client_id !== c) return err(400, 'That reel belongs to another account'); }
    const beats = (Array.isArray(b.beats) ? b.beats : []).slice(0, 40).map((x) => ({ k: Core.beatOf(x && x.k).k, link: Core.LINKS.includes(x && x.link) ? x.link : 'And', text: txt(x && x.text, 3000), t: secs(x && x.t) || 0 }));
    const drops = (Array.isArray(b.drops) ? b.drops : []).slice(0, 60).map((x) => { const p = Core.num(x && x.pct); return { t: secs(x && x.t), pct: p === null ? null : Math.min(200, Math.max(0, Math.round(p * 10) / 10)) }; }).filter((x) => x.t !== null).sort((x, y) => x.t - y.t);
    const d = { title: txt(b.title, 120) || 'Untitled script', script: txt(b.script, 20000), length: secs(b.length) || null, beats: Core.sorted(beats), drops, by: stamp };
    const id = cur ? cur.id : newId(), t = Math.max(now(), cur ? cur.updated + 1 : 0);
    if (reel) await run(env, 'UPDATE ac_scripts SET reel_id=NULL, updated=? WHERE reel_id=? AND id!=?', t, reel, id); // a reel has one script
    if (cur) await run(env, 'UPDATE ac_scripts SET reel_id=?, data=?, updated=? WHERE id=?', reel || null, JSON.stringify(d), t, id);
    else await run(env, 'INSERT INTO ac_scripts (id, client_id, reel_id, data, created, updated) VALUES (?,?,?,?,?,?)', id, c, reel || null, JSON.stringify(d), t, t);
    return json({ ...d, id, client: c, reel, created: cur ? cur.created : t, updated: t });
  }

  if (what === 'sync' && M === 'POST') {
    if (!may(cid)) return err(403, 'Not your client');
    const s = await one(env, 'SELECT at, note FROM ac_sync WHERE client_id=?', cid);
    if (s && s.note === 'ok' && now() - s.at < 10 * 6e4) return json({ note: 'recent', reels: 0 });
    const r = await syncClient(env, H, cid); if (!me.designer && /^error/.test(r.note)) r.note = 'error'; return json(r);
  }
  if (what === 'video' && M === 'GET') { // a fresh link to play the reel beside the graph; Instagram's links expire, so it isn't stored
    const r = await one(env, 'SELECT client_id FROM ac_reels WHERE media_id=?', idOk(q('id'))); if (!r || !may(r.client_id)) return err(404, 'Reel not found');
    try { const t = await H.metaTarget(env, r.client_id); if (!t) return err(400, 'Instagram isn’t connected'); const m = await H.graph('/' + idOk(q('id')), { fields: 'media_url', access_token: t.token }, 'GET', t.base || H.GRAPH); return m.media_url ? json({ url: m.media_url }) : err(404, 'Instagram didn’t share this video. Choose the file from your device instead.'); }
    catch (e) { return err(502, 'Instagram didn’t share this video. Choose the file from your device instead.'); }
  }

  if (what === 'test' && (M === 'POST' || M === 'DELETE')) {
    if (M === 'DELETE') { const r = await own('ac_tests', q('id')); if (!r) return err(404, 'Test not found'); await env.DB.batch([env.DB.prepare('DELETE FROM ac_tests WHERE id=?').bind(r.id), env.DB.prepare("DELETE FROM ac_play WHERE id=?").bind('win-' + r.id)]); return json({ ok: true }); }
    const cur = b.id ? await own('ac_tests', b.id) : null; if (b.id && !cur) return err(404, 'Test not found');
    const c = cur ? cur.client_id : cid; if (!may(c)) return err(403, 'Not your client');
    if (cur && cur.status === 'done') return err(400, 'This test is finished');
    const old = cur ? parse(cur.data, {}) : {}, d = { change: old.change, note: 'note' in b ? txt(b.note, 500) : old.note || '', from: old.from, to: 'to' in b ? idOk(b.to) : old.to || '', by: old.by || stamp };
    if (!cur) { d.change = b.change; d.from = idOk(b.from); if (!Core.changeOf(d.change)) return err(400, 'Pick the one thing to change'); if (!d.from) return err(400, 'Pick the reel you reviewed'); }
    const S = {}; for (const k of ['from', 'to']) if (d[k]) { const r = await own('ac_scripts', d[k]); if (!r || r.client_id !== c) return err(400, 'Script not found'); S[k] = outScript(r); }
    if (d.to && d.to === d.from) return err(400, 'Pick a different reel to compare with');
    if (!cur) { const r = await one(env, "SELECT id FROM ac_tests WHERE client_id=? AND status='running'", c); if (r) return err(409, 'Finish the test you have running first. One change at a time shows what worked.'); }
    let status = 'running';
    if (b.finish) {
      if (!d.to) return err(400, 'Pick the reel where you tried it');
      const reel = async (s) => { const r = s.reel && await one(env, 'SELECT * FROM ac_reels WHERE media_id=?', s.reel); return r ? outReel(r) : null; };
      d.before = Core.measure(S.from, await reel(S.from)); d.after = Core.measure(S.to, await reel(S.to)); d.outcome = Core.compare(d.before, d.after);
      if (d.outcome.result === 'waiting') return err(400, 'There aren’t enough numbers yet. Link both scripts to their reels, or mark the drops on both.');
      d.titles = { from: S.from.title, to: S.to.title }; d.finished = now(); status = 'done';
    }
    const id = cur ? cur.id : newId(), t = now();
    if (cur) await run(env, 'UPDATE ac_tests SET data=?, status=?, updated=? WHERE id=?', JSON.stringify(d), status, t, id);
    else await run(env, 'INSERT INTO ac_tests (id, client_id, data, status, created, updated) VALUES (?,?,?,?,?,?)', id, c, JSON.stringify(d), status, t, t);
    if (status === 'done' && d.outcome.result === 'better') { // a change that helped becomes a pattern in the playbook, private until the studio words it for a lesson
      const ch = Core.changeOf(d.change), cl = (await clientDoc(c)) || {};
      await run(env, 'INSERT OR REPLACE INTO ac_play (id, kind, client_id, data, created, updated) VALUES (?,?,?,?,?,?)', 'win-' + id, 'win', c, JSON.stringify({ title: ch.n, change: d.change, why: d.note, industry: cl.industry || '', lesson: ch.lesson, before: d.before, after: d.after, gain: d.outcome.change ?? null, share: false, shareText: '', shareEs: '' }), t, t);
    }
    return json({ ...d, id, client: c, status, created: cur ? cur.created : t, updated: t });
  }

  if (what === 'progress' && M === 'POST') {
    const l = (await library(env)).flatMap((c) => c.lessons).find((x) => x.id === b.lesson); if (!l) return err(404, 'Lesson not found');
    if (!me.designer) { const ok = l.status === 'ready' && (l.def || await one(env, `SELECT 1 FROM ac_assign WHERE lesson=? AND client_id IN (${me.ids.map(() => '?').join(',')})`, l.id, ...me.ids)); if (!ok) return err(403, 'This lesson isn’t on your list'); }
    if (me.testing) return json({ preview: true });
    if (b.done) await run(env, 'INSERT OR IGNORE INTO ac_progress (who, lesson, client_id, at) VALUES (?,?,?,?)', me.email, l.id, me.designer ? null : me.clientId, now());
    else await run(env, 'DELETE FROM ac_progress WHERE who=? AND lesson=?', me.email, l.id);
    return json({ ok: true });
  }

  /* ---------- studio only from here ---------- */
  if (!me.designer) return err(403, 'Only the studio can do this');

  if (what === 'people' && M === 'GET') { // who has which lessons and what they finished
    const [a, p] = await Promise.all([all(env, 'SELECT client_id, lesson FROM ac_assign'), all(env, 'SELECT who, lesson, client_id, at FROM ac_progress ORDER BY at DESC')]);
    return json({ assign: a.filter((r) => may(r.client_id)), progress: p.filter((r) => (r.client_id ? may(r.client_id) : me.owner || r.who === me.email)) });
  }
  if (what === 'assign' && M === 'POST') {
    if (!may(cid) || !(await clientDoc(cid))) return err(403, 'Not your client');
    const ids = new Set((await library(env)).flatMap((c) => c.lessons).map((l) => l.id)), want = (Array.isArray(b.lessons) ? b.lessons : []).filter((x) => ids.has(x)).slice(0, 200); if (!want.length) return err(400, 'Which lesson?');
    await env.DB.batch(want.map((l) => b.on === false ? env.DB.prepare('DELETE FROM ac_assign WHERE client_id=? AND lesson=?').bind(cid, l) : env.DB.prepare('INSERT OR IGNORE INTO ac_assign (client_id, lesson, at, who) VALUES (?,?,?,?)').bind(cid, l, now(), me.email)));
    return json({ ok: true });
  }
  if (what === 'lesson' && (M === 'POST' || M === 'DELETE')) {
    if (!me.owner) return err(403, 'Only the studio owner can change lessons');
    if (M === 'DELETE') { const id = idOk(q('id')); if (!id) return err(400, 'Which lesson?'); const kept = COURSES.some((c) => c.lessons.some((l) => l.id === id)); // a built-in lesson goes back to its first draft
      await env.DB.batch([env.DB.prepare('DELETE FROM ac_lessons WHERE id=?').bind(id), ...(kept ? [] : [env.DB.prepare('DELETE FROM ac_assign WHERE lesson=?').bind(id), env.DB.prepare('DELETE FROM ac_progress WHERE lesson=?').bind(id)])]); return json({ ok: true }); }
    const course = COURSES.find((c) => c.id === b.course); if (!course) return err(400, 'Pick a course');
    const video = videoId(b.video); if (video === null) return err(400, 'Paste a YouTube link, for example https://youtu.be/…');
    const d = { course: course.id, title: two(b.title, 120), body: two(b.body, 12000), practice: two(b.practice, 1500), video, mins: Math.min(120, Math.max(1, Math.round(+b.mins || 3))), status: b.status === 'ready' ? 'ready' : 'draft', def: !!b.def };
    if (!d.title.en || !d.body.en) return err(400, 'A lesson needs a title and text in English');
    if (d.status === 'ready' && (!d.title.es || !d.body.es)) return err(400, 'Add the Spanish title and text before you approve it');
    const id = idOk(b.id) || 'x-' + newId(); await run(env, 'INSERT INTO ac_lessons (id, data, updated) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updated=excluded.updated', id, JSON.stringify(d), now());
    return json({ ...d, id });
  }
  if (what === 'playbook' && M === 'GET') {
    const [p, t] = await Promise.all([all(env, 'SELECT * FROM ac_play ORDER BY created DESC LIMIT 500'), all(env, "SELECT * FROM ac_tests WHERE status='done' ORDER BY updated DESC LIMIT 500")]);
    return json({ play: p.filter((r) => !r.client_id || may(r.client_id)).map(outPlay), tests: t.filter((r) => may(r.client_id)).map(outTest) });
  }
  if (what === 'play' && (M === 'POST' || M === 'DELETE')) {
    const id0 = idOk(b.id || q('id')), cur = id0 && await one(env, 'SELECT * FROM ac_play WHERE id=?', id0);
    if (id0 && (!cur || (cur.client_id && !may(cur.client_id)))) return err(404, 'Not found');
    if (M === 'DELETE') { if (!cur) return err(400, 'Which one?'); await run(env, 'DELETE FROM ac_play WHERE id=?', cur.id); return json({ ok: true }); }
    const old = cur ? parse(cur.data, {}) : {}, kind = cur ? cur.kind : 'swipe', lessons = (await library(env)).flatMap((c) => c.lessons);
    const d = { ...old, title: txt(b.title, 160) || old.title || '', why: txt(b.why, 2000), industry: txt(b.industry, 80), change: Core.changeOf(b.change) ? b.change : old.change || '', lesson: lessons.some((l) => l.id === b.lesson) ? b.lesson : '' };
    if (kind === 'swipe') Object.assign(d, { url: web(b.url), creator: txt(b.creator, 80), hook: txt(b.hook, 1000), structure: txt(b.structure, 1000), pacing: txt(b.pacing, 1000), by: old.by || me.email });
    if (kind === 'win') { if ((!!b.share !== !!old.share || (b.share && (txt(b.shareText, 400) !== old.shareText || txt(b.shareEs, 400) !== old.shareEs))) && !me.owner) return err(403, 'Only the studio owner can add a pattern to a lesson');
      d.share = !!b.share; d.shareText = txt(b.shareText, 400); d.shareEs = txt(b.shareEs, 400); if (d.share && (!d.shareText || !d.shareEs || !d.lesson)) return err(400, 'Pick a lesson and write the tip in English and Spanish'); }
    if (kind === 'swipe' && (!d.title || !d.url)) return err(400, 'Add a name and the link to the reel');
    const id = cur ? cur.id : newId(), t = now();
    if (cur) await run(env, 'UPDATE ac_play SET data=?, updated=? WHERE id=?', JSON.stringify(d), t, id); else await run(env, 'INSERT INTO ac_play (id, kind, client_id, data, created, updated) VALUES (?,?,NULL,?,?,?)', id, kind, JSON.stringify(d), t, t);
    return json({ ...d, id, kind, client: cur ? cur.client_id || '' : '', created: cur ? cur.created : t, updated: t });
  }
  return err(404, 'Not found');
}
