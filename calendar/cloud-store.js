/* Connects the calendar app to its Cloudflare server (worker/index.js).
   Same interface the app expects (db, assets, user, mcp), backed by /api. */
window.cbCloudStore = function (meFirst) {
  let docs = {}, since = 0, me = meFirst;
  const listeners = [];
  const api = async (path, opt = {}) => {
    const r = await fetch(path, { credentials: 'same-origin', ...opt });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || ('Server error ' + r.status)); e.code = r.status === 403 ? 'invalid_argument' : 'server'; throw e; }
    return d;
  };
  const clone = x => JSON.parse(JSON.stringify(x));
  const snapCol = c => ({ metadata: { fromCache: false }, docs: Object.keys(docs).filter(p => p.split('/')[0] === c).map(p => ({ id: p.split('/')[1], data: () => clone(docs[p]) })) });
  const snapDoc = p => ({ exists: p in docs, id: p.split('/').pop(), data: () => (p in docs ? clone(docs[p]) : undefined) });
  const notify = cols => listeners.forEach(l => { if (l.kind === 'col' && cols.has(l.key)) l.fn(snapCol(l.key)); if (l.kind === 'doc' && cols.has(l.key.split('/')[0])) l.fn(snapDoc(l.key)); });

  /* Only the collections this page uses are loaded (the first time the page asks for one), not the whole database; later pulls fetch just their changes. */
  const cols = new Set(['clients', 'posts', 'settings']), loading = {};
  const colQ = () => '&col=' + [...cols].join(',');
  function need(c) { if (cols.has(c)) return loading[c] || Promise.resolve(); cols.add(c);
    return loading[c] = api('api/docs?since=0&col=' + encodeURIComponent(c)).then((r) => { for (const d of r.docs) { if (d.data === null) delete docs[d.path]; else docs[d.path] = d.data; } notify(new Set([c])); }).catch((e) => { cols.delete(c); delete loading[c]; throw e; }); }
  async function pull() {
    const r = await api('api/docs?since=' + Math.max(0, since - 2000) + colQ());
    const changed = new Set();
    for (const d of r.docs) { const [c] = d.path.split('/'); if (d.data === null) delete docs[d.path]; else docs[d.path] = d.data; changed.add(c); }
    since = r.now; if (changed.size) notify(changed);
  }
  const ready = (async () => {
    await pull();
    // First visit by the designer: load the starter account (seed.json).
    if (me.designer && !Object.keys(docs).some(p => p.startsWith('clients/'))) {
      try {
        const seed = await fetch('seed.json').then(r => r.json());
        for (const [col, items] of Object.entries(seed)) for (const [id, d] of Object.entries(items)) await api('api/docs/' + col + '/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
        await pull();
      } catch (e) { console.warn('Seed import skipped', e); }
    }
    setInterval(() => { if (!document.hidden) pull().catch(() => {}); }, 10000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull().catch(() => {}); });
  })();

  const withDue = (col, d) => { if (col === 'posts' && d && d.date) { const t = new Date(d.date); if (!isNaN(t)) d.dueAt = t.toISOString(); } return d; };
  /* A "time to post" reminder leaves a mark on the post (manual.notifiedAt) and the server sends no other while it's there.
     A post moved to after its reminder is due again, so take the mark off; remindedAt lets the posting page say it moved. */
  const remindAgain = (col, d) => { const at = col === 'posts' && d && d.manual && Date.parse(d.manual.notifiedAt); if (at && Date.parse(d.dueAt) > at + 60e3) { d.remindedAt = d.manual.notifiedAt; delete d.manual; } return d; };
  const db = {
    collection: c => ({ onSnapshot(fn, onErr) { const l = { kind: 'col', key: c, fn }; listeners.push(l); ready.then(() => need(c)).then(() => fn(snapCol(c)), e => onErr && onErr(e)); return () => listeners.splice(listeners.indexOf(l), 1); } }),
    doc: p => ({
      onSnapshot(fn, onErr) { const l = { kind: 'doc', key: p, fn }; listeners.push(l); ready.then(() => need(p.split('/')[0])).then(() => fn(snapDoc(p)), e => onErr && onErr(e)); return () => listeners.splice(listeners.indexOf(l), 1); },
      async set(d) { await ready; const col = p.split('/')[0], body = remindAgain(col, withDue(col, clone(d))); await api('api/docs/' + p, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); docs[p] = body; await pull(); },
      async delete() { await ready; await api('api/docs/' + p, { method: 'DELETE' }); delete docs[p]; notify(new Set([p.split('/')[0]])); }
    })
  };
  const assets = { async upload(f) { if (window.cbShrink) f = (await cbShrink(f)).file; return api('api/upload', { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f }); } };
  const user = { isOwner: async () => (await ready, me.designer), id: async () => (await ready, me.email), name: async () => (await ready, me.email.split('@')[0]), profiles: async () => ({}) };
  const mcp = {
    async callTool(_server, tool, args) { const r = await api('api/buffer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tool, args }) }); return { payload: r.payload }; },
    async describeTool() { return { inputSchema: { properties: { assets: { type: 'array', items: { properties: {} } } } } }; }
  };
  return { use: async n => { await ready; if (n === 'mcp') { if (!me.designer) throw new Error('designer only'); return mcp; } const s = { db, assets, user }[n]; if (!s) throw new Error(n + ' not available'); return s; } };
};
