/* ---------- The Workshop's "back soon" page ----------
   Shown by itself whenever the Workshop can't be reached, planned or not, so nobody meets an error. It checks again every
   20 seconds and opens the Workshop, at the same address, once it answers.
   Going offline on purpose (Storage page, "Planned maintenance") adds the time it should be back and keeps the "it's down" alerts
   quiet until then. It never blocks a Workshop that is answering, and ends by itself once the Workshop has been away and is back.
   Kept in nas_state 'pause': { until, from, seen } (seen: the Workshop has gone away since it was started). */
const GRACE = 15 * 60000, LENGTHS = [15, 30, 45, 60, 120, 240];
const read = async (env) => { const r = await env.DB.prepare("SELECT v FROM nas_state WHERE k='pause'").first(); try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; } };
const write = (env, p) => (p ? env.DB.prepare("INSERT OR REPLACE INTO nas_state (k, v) VALUES ('pause', ?)").bind(JSON.stringify(p)) : env.DB.prepare("DELETE FROM nas_state WHERE k='pause'")).run();

/* the planned maintenance that is on now, or null (15 minutes over its time still counts: updates run late) */
export async function planned(env, now = Date.now()) { const p = await read(env).catch(() => null); return p && now < p.until + GRACE ? p : null; }
export async function wentAway(env, now = Date.now()) { const p = await planned(env, now); if (p && !p.seen) await write(env, { ...p, seen: now }); return p; }
export async function cameBack(env) { const p = await read(env); if (p && p.seen) await write(env, null); }

/* the answer isn't the Workshop's own: the tunnel or the container isn't there */
export const unreachable = (r) => ([502, 503, 504].includes(r.status) && !/json/i.test(r.headers.get('content-type') || '')) || (r.status >= 520 && r.status <= 530);

const json = (x, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/* studio owner only (workshopRoute checks): GET what's on, POST { minutes } to start or change it, POST { end: true } to end it */
export async function pauseRoute(req, env, now = Date.now()) {
  if (req.method === 'POST') {
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 500)) || {}; } catch (e) {}
    if (b.end) await write(env, null);
    else if (LENGTHS.includes(+b.minutes)) { const cur = await planned(env, now); await write(env, { from: cur ? cur.from : now, until: now + b.minutes * 60000, ...(cur && cur.seen ? { seen: cur.seen } : {}) }); }
    else return json({ error: 'Choose how long it will take.' }, 400);
  } else if (req.method !== 'GET') return json({ error: 'Not allowed' }, 405);
  const p = await planned(env, now);
  return json({ on: !!p, until: p ? p.until : null, from: p ? p.from : null, lengths: LENGTHS });
}

const T = {
  en: { title: 'Back soon', planned: 'The Workshop is being updated.', un: 'The Workshop can’t be reached right now.', safe: 'Your saved files are safe.', at: 'It should be back around {t}.', late: 'It’s taking a little longer than planned.', auto: 'This page checks on its own and opens the Workshop when it’s ready.', now: 'Check now', look: 'Checking…', last: 'Last checked {t}', site: 'Go to the site' },
  es: { title: 'Volvemos pronto', planned: 'Estamos actualizando el Workshop.', un: 'No se puede abrir el Workshop en este momento.', safe: 'Tus archivos guardados están a salvo.', at: 'Debería volver alrededor de las {t}.', late: 'Está tardando un poco más de lo previsto.', auto: 'Esta página revisa sola y abre el Workshop cuando esté listo.', now: 'Revisar ahora', look: 'Revisando…', last: 'Última revisión: {t}', site: 'Ir al sitio' },
};

const CSS = `:root{color-scheme:light dark;--bg:#f4ece2;--ink:#14100f;--soft:#6b5f57;--hot:#ba132f}
@media (prefers-color-scheme:dark){:root{--bg:#14100f;--ink:#f4ece2;--soft:#b9aca2;--hot:#f15b6b}}
*{box-sizing:border-box;margin:0}
body{min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:28px;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,"Segoe UI",system-ui,sans-serif;text-align:center}
main{max-width:440px}picture,img{display:block;margin:0 auto}
h1{font:400 clamp(38px,9vw,60px)/.95 "Archivo Black",Impact,sans-serif;letter-spacing:-.03em;text-transform:uppercase;margin:26px 0 16px}
p+p{margin-top:8px}.soft{color:var(--soft);font-size:14px}.back{font-weight:700}.back:empty{display:none}
.act{display:flex;gap:18px;justify-content:center;align-items:center;flex-wrap:wrap;margin:24px 0 12px}
button{font:700 13px/1 Inter,system-ui,sans-serif;padding:14px 18px;min-height:44px;background:var(--ink);color:var(--bg);border:0;border-radius:3px;cursor:pointer}button:disabled{opacity:.6}
a{color:var(--ink);min-height:44px;display:inline-flex;align-items:center}:focus-visible{outline:3px solid var(--hot);outline-offset:3px}
@media (prefers-reduced-motion:no-preference){img{animation:in .5s ease-out}@keyframes in{from{opacity:0;transform:translateY(8px)}}}`;

/* runs in the page: the person's own language choice, the clock in their time zone, and the checking */
const SCRIPT = (until) => `(()=>{const T=${JSON.stringify(T)},until=${until},$=(i)=>document.getElementById(i);let L=document.documentElement.lang;
try{const s=localStorage.getItem('cb-lang');if(s)L=s==='es'?'es':'en'}catch(e){}
const t=T[L],clock=(d)=>new Date(d).toLocaleTimeString(L,{hour:'numeric',minute:'2-digit'});
document.documentElement.lang=L;document.title='Workshop · '+t.title;document.querySelectorAll('[data-t]').forEach((e)=>{e.textContent=t[e.dataset.t]});
const when=()=>{$('when').textContent=until?(Date.now()<until?t.at.replace('{t}',clock(until)):t.late):''};when();
let busy=false;const look=async()=>{if(busy)return;busy=true;$('go').disabled=true;$('go').textContent=t.look;let up=false;
try{const r=await fetch('/workshop/_up',{cache:'no-store'});up=r.ok&&(await r.json()).up}catch(e){}
if(up){location.reload();return}
busy=false;$('go').disabled=false;$('go').textContent=t.now;$('last').textContent=t.last.replace('{t}',clock(Date.now()));when()};
$('go').onclick=look;setInterval(()=>{if(!document.hidden)look()},20000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)look()})})()`;

export async function downAnswer(req, env, url, { designer = false, icons = '' } = {}) {
  const p = await wentAway(env).catch(() => null), head = { 'cache-control': 'no-store', 'retry-after': '60' };
  const page = (req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/workshop/api/') && !/\.(?!html$)\w{2,5}$/.test(url.pathname);
  if (!page) return new Response(JSON.stringify({ error: p ? T.en.planned + ' Keep this tab open and save again when it’s back.' : T.en.un, maintenance: !!p }), { status: 503, headers: { ...head, 'content-type': 'application/json' } });
  const lang = /^\s*es\b/i.test(req.headers.get('accept-language') || '') ? 'es' : 'en', t = T[lang], why = p ? 'planned' : 'un';
  return new Response(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Workshop · ${t.title}</title>${icons}<style>${CSS}</style></head>
<body><main><picture><source srcset="/assets/workshop/app.svg" media="(prefers-color-scheme:dark)"><img src="/assets/workshop/icon.svg" width="88" height="88" alt="Workshop"></picture>
<h1 data-t="title">${t.title}</h1><p data-t="${why}">${t[why]}</p><p class="back" id="when"></p><p data-t="safe">${t.safe}</p>${designer && !p ? '\n<p class="soft">Only the studio sees this line: check that the TerraMaster is on and connected.</p>' : ''}
<div class="act"><button id="go" data-t="now">${t.now}</button><a href="/" data-t="site">${t.site}</a></div>
<p class="soft" data-t="auto">${t.auto}</p><p class="soft" id="last" aria-live="polite"></p></main>
<script>${SCRIPT(p ? +p.until : 0)}</script></body></html>`, { status: 503, headers: { ...head, 'content-type': 'text/html; charset=utf-8' } });
}

/* GET /workshop/_up: is it answering? The page above asks this. */
export async function upRoute(env) {
  let up = false, timer;
  try {
    const r = await Promise.race([env.WORKSHOP.fetch('http://workshop/health', { headers: { 'x-server-key': env.WORKSHOP_KEY } }), new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer')), 8000); })]);
    up = r.ok; await r.body?.cancel();
  } catch (e) {} finally { clearTimeout(timer); }
  await (up ? cameBack(env) : wentAway(env)).catch(() => {});
  return json({ up });
}
