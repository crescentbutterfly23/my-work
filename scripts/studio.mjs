#!/usr/bin/env node
/* Upload straight to the Studio (Cloudflare), never through GitHub.
   Needs the Studio key: either STUDIO_API_KEY in the environment (the same value saved with `wrangler secret put STUDIO_API_KEY`),
   or, in a Claude cloud environment, a Network secret for the Studio host with header x-studio-key (the key never reaches the session).
   Optional STUDIO_ORIGIN (default: the workers.dev address).

   node scripts/studio.mjs me                          check the key works
   node scripts/studio.mjs upload <file> [<file>…]     upload files, prints each /calendar/m/… address
   node scripts/studio.mjs post <post.json>            save a post (always as Draft unless the file says otherwise)
   node scripts/studio.mjs put <col/id> <data.json>    save insights, strategy, cplan, pnotes, htag or vproj
   node scripts/studio.mjs get <col>[,<col>]           list docs in those collections (JSON)
   node scripts/studio.mjs design <export.html|.zip> [clientId]
                                                       send a Claude Design export to the Workshop: prints a link that
                                                       opens it as a new template, every piece its own editable layer

   post.json: { "clientId": "c-…", "title": "…", "caption": "…", "date": "2026-12-12T09:00",
                "platforms": ["instagram"], "fmt": "post|story|reel",
                "media": ["./clip.mp4", "/calendar/m/…"] }  local paths in media are uploaded first. */
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

// Behind a proxy (Claude cloud sessions), Node's fetch must be told to use it, or the Network secret never gets added.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, ['--no-warnings', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(r.status ?? 1);
}
import { basename, extname, resolve, dirname } from 'node:path';

const KEY = process.env.STUDIO_API_KEY, ORIGIN = (process.env.STUDIO_ORIGIN || 'https://my-work.crescentbutterfly23.workers.dev').replace(/\/$/, '');
// No local key: requests go out without the header and a Network secret adds it on the way (Claude cloud environments).
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };

async function api(path, opt = {}) {
  const r = await fetch(ORIGIN + '/calendar/api/' + path, { ...opt, headers: { ...(KEY ? { 'x-studio-key': KEY } : {}), ...(opt.headers || {}) } });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = { raw: t.slice(0, 300) }; }
  if (r.status === 401 && !KEY) throw new Error('401: no Studio key. Set STUDIO_API_KEY, or add a Network secret for this host with header x-studio-key.');
  if (!r.ok) throw new Error(`${r.status} ${d.error || d.raw || ''}`.trim());
  return d;
}
async function upload(file) {
  const ext = extname(file).toLowerCase(), type = TYPES[ext];
  if (!type) throw new Error(`${basename(file)}: convert ${ext || 'this file'} first (JPEG, PNG, WebP, MP4, MOV, PDF…); HEIC/PSD/AI don't show in browsers`);
  const d = await api('upload?name=' + encodeURIComponent(basename(file)), { method: 'POST', headers: { 'content-type': type }, body: await readFile(file) });
  const url = d.url || d.path || (d.key && '/calendar/m/' + d.key);
  if (!url) throw new Error('Upload answered without an address: ' + JSON.stringify(d).slice(0, 200));
  return { url, type, name: basename(file), kind: type.startsWith('video/') ? 'video' : 'image' };
}
const json = async (f) => JSON.parse(await readFile(f, 'utf8'));
const id = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const [cmd, a, b] = process.argv.slice(2);
try {
  if (cmd === 'me') { const m = await api('me'); console.log(m.api ? 'Key works: signed in as the Studio key.' : JSON.stringify(m)); }
  else if (cmd === 'upload') { for (const f of process.argv.slice(3)) console.log((await upload(f)).url); }
  else if (cmd === 'design') {
    // Claude Design's Export (Standalone HTML or .zip), e.g. after "Handoff to Claude Code". HTML is stored as plain text, never served as a page.
    if (!a || !/\.(html?|zip)$/i.test(a)) throw new Error('Use: design <export.html|export.zip> [clientId]');
    const zip = /\.zip$/i.test(a), d = await api('upload?nodrive=1&name=' + encodeURIComponent(basename(a)), { method: 'POST', headers: { 'content-type': zip ? 'application/zip' : 'text/plain' }, body: await readFile(a) });
    const url = d.url || d.path || (d.key && '/calendar/m/' + d.key); if (!url) throw new Error('Upload answered without an address');
    console.log(`Sent. Open this to bring it in as layers:\n${ORIGIN}/desk/templates.html?${b ? 'client=' + encodeURIComponent(b) + '&' : ''}claude=${encodeURIComponent(url)}`);
  }
  else if (cmd === 'get') { console.log(JSON.stringify((await api('docs?since=0&col=' + encodeURIComponent(a))).docs, null, 1)); }
  else if (cmd === 'put') {
    if (!/^\w+\/[\w.-]+$/.test(a || '') || !b) throw new Error('Use: put <col/id> <data.json>');
    console.log(JSON.stringify(await api('docs/' + a, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await json(b)) })));
  } else if (cmd === 'post') {
    const p = await json(a), base = dirname(resolve(a));
    if (!p.clientId) throw new Error('post.json needs a clientId (run: get clients)');
    p.media = await Promise.all((p.media || []).map(async (m) => typeof m === 'string' && !m.startsWith('/calendar/m/') && !/^https?:/.test(m) ? upload(resolve(base, m)) : typeof m === 'string' ? { url: m, kind: /\.(mp4|mov|webm|m4v)$/i.test(m) ? 'video' : 'image' } : m));
    p.status = p.status || 'Draft'; p.id = p.id || id(); p.by = p.by || 'studio';
    await api('docs/posts/' + p.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) });
    console.log(`Saved posts/${p.id} as ${p.status}. Open the calendar to check it.`);
  } else { console.log(await readFile(new URL(import.meta.url), 'utf8').then((s) => s.split('*/')[0])); }
} catch (e) { console.error('Studio:', e.message); process.exit(1); }
