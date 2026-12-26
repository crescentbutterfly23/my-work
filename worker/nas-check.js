/* ---------- Is the copy on the studio's server (TerraMaster) complete? ----------
   nasSync sends what changed. This goes over everything already sent, a little every 15 minutes (the Free plan's limits), so a
   full pass takes about a day: each record is compared with the server's, then each file by its fingerprint.
   What the server is missing is sent again from Cloudflare. A file kept only on the server can't be sent again: it's listed on
   the Storage page and the studio gets one alert. Nothing is ever deleted, on either side. */
import { morningCheck } from './posting-check.js';
import { sendWaiting } from './comment-alerts.js';
import { watch } from './watch.js';
const DOCS = 15, FILES = 20, FRESH = 30 * 60000; // changed in the last 30 minutes: the normal copy may not have run yet

/* where nasSync's bookmark goes after a batch. Never past a minute ago: a record dated ahead (typed straight into the database),
   or one still being saved while the copy runs, would otherwise make it skip everything saved in between. */
export const nextCursor = (lastUpdated, began) => Math.min(lastUpdated, began - 60000);

const sameData = (raw, theirs) => { const t = JSON.stringify(theirs); return raw === t || JSON.stringify(JSON.parse(raw)) === t; };

export async function nasCheck(env, H, now = Date.now()) {
  await morningCheck(env, H, now).catch((e) => console.warn('posting check', e)); // shares this timer; it doesn't need the server
  await sendWaiting(env, H).catch((e) => console.warn('comment alerts', e));
  await watch(env, H, now).catch((e) => console.warn('watchdog', e));
  if (!env.SERVER || !env.SERVER_KEY) return null;
  const row = await env.DB.prepare("SELECT v FROM nas_state WHERE k='check'").first(), s = row ? JSON.parse(row.v) : {};
  const run = s.run || { phase: 'docs', after: '', from: now, docs: 0, files: 0, fixed: [], lost: [] };
  const health = await H.nas(env, '/health').catch(() => null); if (!health || !health.ok) return null; // off: carry on from here next time
  await health.body?.cancel();
  if (run.phase === 'docs') await docs(env, H, run, now); else if (await files(env, H, run)) {
    const last = { from: run.from, at: now, docs: run.docs, files: run.files, fixed: run.fixed, lost: run.lost }, known = new Set((s.last && s.last.lost) || []);
    await save(env, { last }); const fresh = run.lost.filter((x) => !known.has(x));
    if (fresh.length) await H.alert('A file on the studio server needs a look', [`The backup check found ${fresh.length === 1 ? '1 file' : fresh.length + ' files'} missing or damaged on the TerraMaster, with no copy on Cloudflare to repair ${fresh.length === 1 ? 'it' : 'them'}.`, 'The Storage page lists which. If the TerraMaster has a backup or a recycle bin, look there first.']);
    return last; }
  await save(env, { ...s, run }); return run;
}
const save = (env, v) => env.DB.prepare("INSERT OR REPLACE INTO nas_state (k, v) VALUES ('check', ?)").bind(JSON.stringify(v)).run();

async function docs(env, H, run, now) {
  const { results } = await env.DB.prepare("SELECT path, col, client_id, data, updated, deleted FROM docs WHERE path > ? AND path != 'settings/_vapid' ORDER BY path LIMIT " + DOCS).bind(run.after).all();
  const send = [];
  await Promise.all(results.map(async (d) => { run.docs++;
    if (d.updated > now - FRESH && d.updated <= now) return;
    const r = await H.nas(env, '/docs/' + d.path.split('/').map(encodeURIComponent).join('/'));
    if (r.status !== 404 && !r.ok) throw new Error('server ' + r.status + ' for a record');
    const t = r.ok ? await r.json() : (await r.body?.cancel(), null);
    if (t && t.updated > d.updated) return; // the server has a newer one (it's written first when a collection lives there)
    if (!t || t.updated < d.updated || !!t.deleted !== !!d.deleted || (!d.deleted && !sameData(d.data, t.data))) send.push(d); }));
  if (send.length) { const r = await H.nas(env, '/docs/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ docs: send.map((d) => ({ ...d, data: d.deleted ? null : JSON.parse(d.data) })) }) });
    if (!r.ok) throw new Error('server ' + r.status + ' saving records'); await r.body?.cancel(); run.fixed.push(...send.map((d) => d.path)); }
  if (results.length < DOCS) { run.phase = 'files'; run.after = ''; } else run.after = results[results.length - 1].path;
}

async function files(env, H, run) { // answers true when the last file is done
  const { results } = await env.DB.prepare(`SELECT f.key, f.size, f.cloud, s.sha FROM (
      SELECT m.key, m.size, 1 cloud FROM media m JOIN nas_media n ON n.key = m.key WHERE m.part = 0
      UNION ALL SELECT o.key, o.size, 0 FROM nas_only o WHERE NOT EXISTS (SELECT 1 FROM media m WHERE m.key = o.key AND m.part = 0)
    ) f LEFT JOIN media_sum s ON s.key = f.key WHERE f.key > ? ORDER BY f.key LIMIT ` + FILES).bind(run.after).all();
  const again = [], learn = [];
  await Promise.all(results.map(async (f) => {
    const r = await H.nas(env, '/media/' + encodeURIComponent(f.key) + '/sum'), j = await r.json().catch(() => ({}));
    if (!r.ok && !(r.status === 404 && j.code === 'no-file')) throw new Error('server ' + r.status + ' for a file'); // off, or older than 1.6
    run.files++;
    if (r.ok && j.size === f.size && (!f.sha || f.sha === j.sha256)) { if (!f.sha) learn.push(env.DB.prepare('INSERT OR IGNORE INTO media_sum (key, sha) VALUES (?,?)').bind(f.key, j.sha256)); return; }
    if (f.cloud) { again.push(env.DB.prepare('DELETE FROM nas_media WHERE key=?').bind(f.key)); run.fixed.push(f.key); } // only the "already sent" mark: the next copy sends the file again
    else run.lost.push(f.key); }));
  if (again.length + learn.length) await env.DB.batch([...again, ...learn]);
  if (results.length) run.after = results[results.length - 1].key;
  return results.length < FILES;
}
