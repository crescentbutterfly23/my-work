// Opens the practice copy of the site in a browser on this computer, already planted with break-in attempts: node tests/site-serve.mjs
// /as/owner, /as/ana and /as/nobody switch who is signed in. Nothing is real, and nothing leaves this computer.
import http from 'node:http'; import { site } from './site-world.mjs';
const PORT = +process.env.PORT || 8791, w = await site('http://localhost:' + PORT), BOOM = (n) => `<img src=x onerror="parent.document.title='BROKEN INTO ${n}'">`, pg = (els) => ({ clientId: 'c-tea', name: 'Menu', w: 400, h: 500, bleed: 0, margin: 10, picks: [], rows: [], vars: [], pages: [{ id: 'pg1', bg: '#fff', els }] });
w.put('sreview/r1', { clientId: 'c-tea', status: 'sent', page: 'Home', html: '<!DOCTYPE html><html><body><section data-e="s1"><h1 data-e="t1">Tea House</h1></section></body></html>' }, 'c-tea');
const ana = await w.signIn('ana@tea.test'), owner = await w.signIn('owner@studio.test');
const r = [await w.save(ana, 'sreview/r1', { status: 'changes', edits: [{ kind: 'text', e: 't1', to: 'Hola <b>Tea</b>' + BOOM('review'), fromText: 'a', toText: 'b' }] }),
  await w.save(ana, 'catalog/cat1', pg([{ id: 'e1', type: 'text', x: 20, y: 20, w: 300, h: 60, rot: 0, size: '20pt">' + BOOM('catalog') + '<i x="', text: 'Our [b]menu[/b]' }])),
  await w.save(ana, 'posts/post1', { by: 'client', clientId: 'c-tea', status: 'Approved', title: 'Post', platforms: ['instagram'], dueAt: new Date(Date.now() + 864e5).toISOString() })];
console.log('planted:', r.map((x) => x.status).join(' '));
http.createServer(async (q, s) => { const u = new URL(q.url, w.origin), as = u.pathname.match(/^\/as\/(\w+)$/);
  if (as) { s.writeHead(302, { 'set-cookie': { owner, ana }[as[1]] ? { owner, ana }[as[1]] + '; Path=/; HttpOnly' : 'cb_s=; Path=/; Max-Age=0', location: u.searchParams.get('to') || '/signin' }); return s.end(); }
  const chunks = []; for await (const c of q) chunks.push(c); const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (!/^(host|connection|content-length|transfer-encoding)$/.test(k)) h.set(k, [].concat(v).join(', ')); h.set('cf-connecting-ip', '1.1.1.1');
  try { const a = await w.fetch(new Request(u, { method: q.method, headers: h, redirect: 'manual', body: /GET|HEAD/.test(q.method) ? undefined : Buffer.concat(chunks) })); s.statusCode = a.status; a.headers.forEach((v, k) => { if (k !== 'set-cookie') s.setHeader(k, v); }); const sc = a.headers.getSetCookie(); if (sc.length) s.setHeader('set-cookie', sc); s.end(Buffer.from(await a.arrayBuffer())); }
  catch (e) { console.log('error', u.pathname, e.message); s.statusCode = 500; s.end('error'); } }).listen(PORT, '127.0.0.1', () => console.log('practice copy on ' + w.origin));
