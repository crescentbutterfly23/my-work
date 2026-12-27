/* ---------- The watchdog's second look ----------
   Every 15 minutes the site asks the studio's server (TerraMaster) if it's there; two misses in a row count as down and send an alert.
   This runs between those checks (about 10 minutes after each one) and adds two things:
   · a missed check is tried again a few times. If the server answers, the miss is taken back: the Studio says Live again, and the next miss counts as a first one;
   · the Workshop (its own program on the same machine) is checked too, with an alert when it stops and another when it's back.
   The Workshop's state is kept in nas_state 'workshop' and copied into the health record, which the sidebar, the Storage page and
   the phone notification already read. The usual check writes that record afresh each time, so a small database rule (KEEP) puts
   the Workshop's part back whenever it does. Nothing here can stop the other checks: a failure is only logged. */
import { cameBack, planned, wentAway } from './downtime.js';
const TRIES = 3, WAIT = 4000, LIMIT = 8000, SOON = 5 * 60000, ROUND = 13 * 60000; // ROUND: the latest check, never the one before it
const KEEP = ['INSERT', 'UPDATE'].map((on) => `CREATE TRIGGER IF NOT EXISTS nas_keep_workshop_${on.toLowerCase()} AFTER ${on} ON nas_state WHEN NEW.k='health' AND json_extract(NEW.v,'$.workshop') IS NULL AND EXISTS (SELECT 1 FROM nas_state WHERE k='workshop')
  BEGIN UPDATE nas_state SET v=json_set(v,'$.workshop',json((SELECT v FROM nas_state WHERE k='workshop'))) WHERE k='health'; END`);
const pause = (H, ms) => (H.pause ? H.pause(ms) : new Promise((r) => setTimeout(r, ms)));
const within = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer')), LIMIT); })]).finally(() => clearTimeout(t)); };
const answers = async (ask) => { try { const r = await within(ask()); await r.body?.cancel(); return r.ok; } catch (e) { return false; } };
const again = async (H, ask, n = TRIES) => { for (let i = 0; i < n; i++) { if (i) await pause(H, WAIT); if (await answers(ask)) return true; } return false; };
const read = async (env, k) => { const r = await env.DB.prepare('SELECT v FROM nas_state WHERE k=?').bind(k).first(); return r ? JSON.parse(r.v) : null; };

export async function watch(env, H, now = Date.now()) {
  if (!env.SERVER || !env.SERVER_KEY) return null;
  await env.DB.batch(KEEP.map((s) => env.DB.prepare(s))).catch((e) => console.warn('watchdog rule', e));
  const up = await again(H, () => H.nas(env, '/health')), healed = up && await takeBack(env, H, now);
  const ws = env.WORKSHOP && env.WORKSHOP_KEY ? await workshop(env, H, up, now) : null;
  return { up, healed, workshop: ws };
}

/* take back a first miss from the latest check (if that check is still running, wait for it). When the server only answers some minutes later, the week's record keeps the miss: it wasn't there at that moment. A second miss in a row is left alone: that one has been told, and its "it's back" follows from the next good check. */
async function takeBack(env, H, now) {
  let h = await read(env, 'health'); if (!h) return false;
  for (let i = 0; i < 4 && !(h.checked >= now - ROUND); i++) { await pause(H, WAIT); h = await read(env, 'health'); }
  if (h.ok || h.down || h.fails !== 1 || !(h.checked >= now - ROUND)) return false;
  await env.DB.batch([
    env.DB.prepare("UPDATE nas_state SET v=json_set(json_remove(v,'$.error'),'$.ok',json('true'),'$.fails',0,'$.lastOk',?1,'$.checked',?1) WHERE k='health' AND json_extract(v,'$.checked')=?2 AND json_extract(v,'$.fails')=1").bind(Date.now(), h.checked),
    env.DB.prepare(`UPDATE nas_state SET v=json_set(v,'$.fails',0${h.checked >= now - SOON ? ",'$.hist[#-1][1]',1" : ''}) WHERE k='watch' AND json_extract(v,'$.fails')=1 AND NOT json_extract(v,'$.down') AND json_extract(v,'$.hist[#-1][1]')=0`)]);
  return true;
}

async function workshop(env, H, serverUp, now) {
  const w = (await read(env, 'workshop')) || { fails: 0, down: false };
  // the whole machine is off: that has its own alert, so the Workshop isn't counted against
  if (!serverUp) { await keep(env, w); return w; }
  const ok = await again(H, () => env.WORKSHOP.fetch('http://workshop/health', { headers: { 'x-server-key': env.WORKSHOP_KEY } })), t = Date.now();
  if (ok) await cameBack(env).catch(() => {});
  else if (await planned(env)) { await wentAway(env).catch(() => {}); w.ok = false; w.checked = t; await keep(env, w); return w; } // offline on purpose: nothing to tell
  let tell = null; w.ok = ok; w.checked = t;
  if (ok) { if (w.down) { w.lastOutage = { from: w.downSince, to: t }; tell = ['The Workshop is back', ['It answers again. Reload any Workshop tab that was open.']]; }
    w.fails = 0; w.down = false; w.downSince = null; w.lastOk = t; }
  else { w.fails = (w.fails || 0) + 1;
    if (w.fails >= 2 && !w.down && w.lastOk) { w.down = true; w.downSince = w.lastOk; // only once it has been seen working
      tell = ['The Workshop is down', ['The TerraMaster is on, but the Workshop hasn’t answered two checks in a row.', 'To start it again: TerraMaster, Container Manager, Containers, workshop, Restart. The rest of the Studio keeps working.']]; } }
  await keep(env, w); if (tell) await H.alert(...tell); return w;
}
const keep = (env, w) => { const v = JSON.stringify(w); return env.DB.batch([env.DB.prepare("INSERT OR REPLACE INTO nas_state (k, v) VALUES ('workshop', ?)").bind(v),
  env.DB.prepare("UPDATE nas_state SET v=json_set(v,'$.workshop',json(?)) WHERE k='health'").bind(v)]); };
