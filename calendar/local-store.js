/* Local stand-in for the Claude artifact runtime, so the Content Calendar
   runs on GitHub Pages. Everything is kept in this browser (IndexedDB):
   nothing is shared between devices, and nothing is sent anywhere.
   First visit loads seed.json (the Crescent Butterfly test client).
   Add ?client to the address to preview the client view. */
(function () {
  const DBN = 'cb-calendar', ST = 'docs';
  const idb = new Promise((ok, no) => {
    const r = indexedDB.open(DBN, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const tx = async (mode, fn) => { const d = await idb; return new Promise((ok, no) => { const t = d.transaction(ST, mode), s = t.objectStore(ST); const r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); };
  const all = () => tx('readonly', s => s.getAll()).then(() => null);

  let docs = {}; // path -> data
  const listeners = []; // {kind:'col'|'doc', key, fn}
  const snapCol = c => ({ metadata: { fromCache: false }, docs: Object.keys(docs).filter(p => p.split('/')[0] === c && p.split('/').length === 2).map(p => ({ id: p.split('/')[1], data: () => JSON.parse(JSON.stringify(docs[p])) })) });
  const snapDoc = p => ({ exists: p in docs, id: p.split('/').pop(), data: () => (p in docs ? JSON.parse(JSON.stringify(docs[p])) : undefined) });
  const notify = path => listeners.forEach(l => { if (l.kind === 'col' && path.split('/')[0] === l.key) l.fn(snapCol(l.key)); if (l.kind === 'doc' && path === l.key) l.fn(snapDoc(l.key)); });

  const ready = (async () => {
    const keys = await tx('readonly', s => s.getAllKeys());
    const vals = await tx('readonly', s => s.getAll());
    (keys || []).forEach((k, i) => docs[k] = vals[i]);
    if (!Object.keys(docs).length) {
      const seed = await fetch('seed.json').then(r => r.json());
      for (const [col, items] of Object.entries(seed)) for (const [id, d] of Object.entries(items)) docs[col + '/' + id] = d;
      await tx('readwrite', s => { for (const [k, v] of Object.entries(docs)) s.put(v, k); });
    }
  })();

  const db = {
    collection: c => ({ onSnapshot(fn) { const l = { kind: 'col', key: c, fn }; listeners.push(l); ready.then(() => fn(snapCol(c))); return () => listeners.splice(listeners.indexOf(l), 1); } }),
    doc: p => ({
      onSnapshot(fn) { const l = { kind: 'doc', key: p, fn }; listeners.push(l); ready.then(() => fn(snapDoc(p))); return () => listeners.splice(listeners.indexOf(l), 1); },
      async set(d) { await ready; docs[p] = JSON.parse(JSON.stringify(d)); await tx('readwrite', s => s.put(docs[p], p)); notify(p); },
      async delete() { await ready; delete docs[p]; await tx('readwrite', s => s.delete(p)); notify(p); }
    })
  };
  const read = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(f); });
  const assets = { async upload(f) { const url = await read(f); return { id: 'local-' + Date.now().toString(36), url, contentType: f.type }; } };
  const isClient = new URLSearchParams(location.search).has('client');
  const user = { isOwner: async () => !isClient, id: async () => (isClient ? 'client' : 'designer'), name: async () => (isClient ? 'Client' : 'Natalie'), profiles: async () => ({}) };

  window.claude = { use: async n => ({ db, assets, user })[n] || Promise.reject(new Error(n + ' is only available in the Claude version')) };
  window.cbResetCalendar = async () => { await tx('readwrite', s => s.clear()); location.reload(); };
})();
