#!/usr/bin/env node
/* Give a post's slides editable layers in the Workshop (so "Edit post" opens layers, not a flat picture).
   Each slide's source HTML (1080×1350 page) goes through the Workshop's own Claude Design importer
   (js/cb-claudedesign.js) in a headless browser, is saved as a hidden Workshop design for that post,
   and the post's media item is linked to it (media[i].design). A carousel's slides share one file:
   it opens with every slide as a page, and Save to post updates them all.

   node scripts/layers.mjs <postId> <slide1.html> [<slide2.html> …]     slide N → media[N-1]
   node scripts/layers.mjs <postId> 3=<slide.html>                      only media[2]

   Needs Playwright with Chromium, and the Studio key (see studio.mjs). Background textures that CSS draws
   (repeating gradients) don't survive the import, so a page can name a picture for the background with
   <meta name="cb-bg" content="/calendar/m/…">; text, boxes, pictures and the accent colours do. */
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';

if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, ['--no-warnings', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(r.status ?? 1);
}
const KEY = process.env.STUDIO_API_KEY, ORIGIN = (process.env.STUDIO_ORIGIN || 'https://my-work.crescentbutterfly23.workers.dev').replace(/\/$/, '');
const api = async (path, opt = {}) => { const r = await fetch(ORIGIN + '/calendar/api/' + path, { ...opt, headers: { ...(KEY ? { 'x-studio-key': KEY } : {}), ...(opt.headers || {}) } });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${r.status} ${d.error || ''}`.trim()); return d; };
const put = (path, body) => api('docs/' + path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const [postId, ...args] = process.argv.slice(2);
if (!postId || !args.length) { console.log((await readFile(fileURLToPath(import.meta.url), 'utf8')).split('*/')[0]); process.exit(1); }
const slides = args.map((a, n) => { const m = /^(\d+)=(.+)$/.exec(a); return m ? { i: +m[1] - 1, file: m[2] } : { i: n, file: a }; });

const importer = resolve(dirname(fileURLToPath(import.meta.url)), '../js/cb-claudedesign.js');
const HOST = `<!doctype html><meta charset=utf-8><body><script>
var T={boxes:[]},dirty=false,cid='';const SIZES=[["1080x1350",""],["1080x1080",""],["1080x1920",""],["1200x630",""]];
let _n=0;function uid(){return 'b'+(++_n).toString(36)+Math.random().toString(36).slice(2,6)}
async function loadImg(){return null} async function api(){throw new Error('This slide has a picture: upload it first and use its /calendar/m/ address')}
function render(){} function paintBoxes(){} function paintProps(){}
</script><script>${await readFile(importer, 'utf8')}</script>`;

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), pg = await browser.newPage(); pg.on('dialog', (d) => d.accept());
const { docs } = await api('docs?since=0&col=posts'), doc = docs.find((d) => d.path === 'posts/' + postId);
if (!doc) throw new Error('No post ' + postId);
const p = doc.data;
try {
  for (const s of slides) {
    if (!(p.media || [])[s.i]) { console.log(`media ${s.i + 1}: the post has no slide there, skipped`); continue; }
    const html = await readFile(s.file, 'utf8'), bg = (/<meta name="cb-bg" content="([^"]+)"/.exec(html) || [])[1] || '';
    await pg.setContent(HOST);
    const lay = await pg.evaluate(async (h) => { T = { id: 'x', w: 1080, h: 1350, fill: '#ffffff', bg: '', boxes: [] };
      await cbClaudeDesignImport(new File([h], 'slide.html', { type: 'text/html' })); return { w: T.w, h: T.h, fill: T.fill, boxes: T.boxes, layouts: T.layouts || {}, groups: T.groups || {} }; }, html);
    const id = 'tm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    await put('tmpl/' + id, { id, name: (p.title || 'Post').slice(0, 34) + ' · ' + (s.i + 1), desc: 'Made by Claude for a calendar post', ...lay, bg, photoLayer: 'under',
      on: false, clientId: p.clientId, by: 'designer', target: { col: 'posts', id: postId, i: s.i, name: p.title || '' },
      ...((p.media || []).length > 1 ? { carousel: { group: 'post-' + postId, name: p.title || 'Carousel', slide: s.i } } : {}) }); // one file, one page per slide
    p.media[s.i] = { ...p.media[s.i], design: id };
    console.log(`media ${s.i + 1}: ${lay.boxes.length} layers → ${id}`);
  }
  await put('posts/' + postId, p); console.log('Linked. "Edit post" in the calendar now opens these as layers.');
} finally { await browser.close(); }
