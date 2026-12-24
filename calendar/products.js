/* Products & services: one shared list per client, used in the Studio (client page) and in the client's hub.
   Each item: product or service, name, category, price, description, options (sizes, flavours, packages…),
   photos and a link. Clients can add and edit their own; archiving hides an item without losing it.
   cbProducts({ el, api, clientId, side: 'designer' | 'client', assetBase }) */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => { u = String(u || ''); return /^(https:\/\/|\/calendar\/m\/|\/m\/|media\/|data:image\/)/.test(u) ? u : ''; };
  const KIND = { product: 'Product', service: 'Service' };

  window.cbProductsCSS = `
.pr{display:grid;gap:14px}.pr [hidden]{display:none!important}
.pr-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pr-top .pr-f{display:flex;gap:4px;flex-wrap:wrap}.pr-top .grow{flex:1}
.pr-chip{min-height:34px;padding:4px 12px;border-radius:999px;border:1px solid var(--line,#ddd);background:transparent;color:inherit;font:600 13px/1 Inter,system-ui,sans-serif;cursor:pointer}
.pr-chip[aria-pressed="true"]{background:var(--ink,#161616);color:var(--bg,#fff);border-color:var(--ink,#161616)}
.pr-btn{min-height:40px;padding:8px 16px;border-radius:10px;border:1px solid var(--ink,#161616);background:var(--ink,#161616);color:var(--bg,#fff);font:600 14px/1 Inter,system-ui,sans-serif;cursor:pointer}
.pr-btn.ghost{background:transparent;color:inherit;border-color:var(--line,#ddd)}.pr-btn.dang{background:transparent;color:#b3261e;border-color:#e6b3b0}
.pr-chg{padding:10px 14px;border-radius:12px;background:var(--panel,#f4f4f2);font-size:14px;justify-content:space-between}
.pr-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.pr-it{all:unset;cursor:pointer;display:grid;grid-template-rows:auto 1fr;border:1px solid var(--line,#ddd);border-radius:14px;overflow:hidden;background:var(--bg,#fff)}
.pr-it:hover,.pr-it:focus-visible{border-color:var(--ink,#161616);outline:none}
.pr-rib{position:absolute;top:6px;left:6px;z-index:1;max-width:calc(100% - 12px);padding:3px 8px;border-radius:999px;background:var(--ink,#161616);color:var(--bg,#fff);font:700 11px/1.2 Inter,system-ui,sans-serif;font-style:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pr-ph{position:relative;aspect-ratio:4/3;overflow:hidden;min-height:0;background:var(--panel,#f4f4f2);display:grid;place-items:center;color:var(--mute,#777);font-size:13px}.pr-ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:8px;display:block}
.pr-bd{padding:10px 12px 12px;display:grid;gap:3px;align-content:start}
.pr-bd b{font-size:15px;line-height:1.3}.pr-meta{display:flex;gap:6px;flex-wrap:wrap;align-items:center;color:var(--mute,#777);font-size:12.5px}
.pr-price{font-weight:700;color:var(--ink,#161616);font-size:14px}.pr-tag{font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--panel,#f2f2f0)}
.pr-desc{color:var(--mute,#777);font-size:13px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pr-empty{padding:26px 16px;border:1px dashed var(--line,#ddd);border-radius:14px;text-align:center;color:var(--mute,#777)}
.pr-dlg{border:0;border-radius:18px;padding:0;width:min(560px,94vw);max-height:92vh;color:var(--ink,#161616);background:var(--bg,#fff);box-shadow:0 20px 60px rgba(0,0,0,.3)}
.pr-dlg::backdrop{background:rgba(0,0,0,.45)}
.pr-form{display:grid;gap:12px;padding:20px}.pr-form h2{margin:0;font:700 20px/1.2 Inter,system-ui,sans-serif}
.pr-form label{display:grid;gap:5px;font-size:13px;font-weight:600}.pr-form .row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pr-form input,.pr-form textarea,.pr-form select{font:16px/1.4 Inter,system-ui,sans-serif;padding:10px 12px;border:1px solid var(--line,#ddd);border-radius:10px;background:var(--bg,#fff);color:inherit;width:100%;box-sizing:border-box}
.pr-form textarea{min-height:90px;resize:vertical}.pr-form .hint{font-weight:400;color:var(--mute,#777);font-size:12.5px}
.pr-seg{display:flex;gap:6px}.pr-seg label{all:unset}.pr-seg input{position:absolute;opacity:0}.pr-seg span{display:inline-block;padding:8px 14px;border-radius:999px;border:1px solid var(--line,#ddd);font:600 14px Inter,system-ui,sans-serif;cursor:pointer}
.pr-seg input:checked+span{background:var(--ink,#161616);color:var(--bg,#fff);border-color:var(--ink,#161616)}.pr-seg input:focus-visible+span{outline:2px solid var(--accent,#ba132f);outline-offset:2px}
.pr-photos{display:flex;gap:8px;flex-wrap:wrap}.pr-photos figure:first-child{outline:2px solid var(--ink,#161616);outline-offset:2px}.pr-photos figure{cursor:grab;margin:0;position:relative;width:76px;height:76px;border-radius:10px;overflow:hidden;background:var(--panel,#eee)}
.pr-photos img{width:100%;height:100%;object-fit:cover}.pr-photos figure.cut{background:repeating-conic-gradient(#e6e6e6 0 25%,#fff 0 50%) 0 0/12px 12px}.pr-photos figure.cut img{object-fit:contain}.pr-pw{display:grid;gap:4px;align-content:start;width:108px}.pr-photos .pr-pw figure{width:108px;height:108px}.pr-pt button{flex:1}.pr-pt{display:flex;gap:3px}.pr-pt button,.pr-seg button{font:600 11px Inter,system-ui,sans-serif;padding:3px 6px;border:1px solid var(--line,#ddd);border-radius:6px;background:#fff;color:inherit;cursor:pointer;white-space:nowrap}.pr-seg{display:flex}.pr-seg button{flex:1;border-radius:0}.pr-seg button:first-child{border-radius:6px 0 0 6px}.pr-seg button:last-child{border-radius:0 6px 6px 0;border-left:0}.pr-seg button[aria-pressed=true]{background:var(--ink,#161616);color:#fff;border-color:var(--ink,#161616)}.pr-photos figure>button{position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;cursor:pointer;font:700 14px/1 Inter,sans-serif}
.pr-add{width:76px;height:76px;border-radius:10px;border:1px dashed var(--line,#bbb);display:grid;place-items:center;cursor:pointer;font-size:12px;color:var(--mute,#777);text-align:center}
.pr-acts{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;padding:14px 20px;border-top:1px solid var(--line,#eee);position:sticky;bottom:0;background:var(--bg,#fff)}.pr-acts .sp{flex:1}
.pr-msg{font-size:13px;color:var(--mute,#777)}
@media(max-width:600px){.pr-form .row{grid-template-columns:1fr}.pr-list{grid-template-columns:1fr 1fr;gap:10px}}`;

  /* a changed price remembers what the catalogs still say, until they are updated (calendar/prices.js) */
  window.cbPriceNote = function (was, next) {
    const a = String((was || {}).price || '').trim(), b = String(next.price || '').trim(); if (!was || a === b) return next;
    const first = 'priceWas' in was ? was.priceWas : a; if (first === b) { delete next.priceWas; delete next.priceAt; } else { next.priceWas = first; next.priceAt = new Date().toISOString(); }
    return next; };

  window.cbProducts = function (o) {
    const api = (p, x) => fetch(o.api + p, { credentials: 'same-origin', ...(x || {}) }).then(async (r) => { if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || 'Error ' + r.status); } return r.json(); });
    const asset = (u) => { u = safe(u); return !u ? '' : /^https?:|^data:|^\//.test(u) ? u : (o.assetBase || '') + u; };
    let items = {}, filter = 'all', showArch = false;
    const el = o.el; el.classList.add('pr');

    const load = async () => { const d = await api('docs?since=0&col=products'); items = {}; for (const r of d.docs) if (r.col === 'products' || r.path.startsWith('products/')) { if (r.data && r.data.clientId === o.clientId) items[r.path.slice(9)] = r.data; } paint(); };
    const list = () => Object.entries(items).map(([id, d]) => ({ id, ...d })).filter((p) => (showArch ? p.status === 'archived' : p.status !== 'archived') && (filter === 'all' || p.kind === filter)).sort((a, b) => String(a.category || '').localeCompare(String(b.category || '')) || String(a.name).localeCompare(String(b.name)));

    function paint() {
      const all = Object.values(items).filter((p) => p.status !== 'archived'), np = all.filter((p) => p.kind !== 'service').length, ns = all.length - np, arch = Object.values(items).length - all.length;
      const L = list(), changed = all.filter((p) => 'priceWas' in p).length;
      el.innerHTML = `<div class="pr-top"><div class="pr-f" role="group" aria-label="Show">${[['all', `All (${all.length})`], ['product', `Products (${np})`], ['service', `Services (${ns})`]].map(([k, t]) => `<button type="button" class="pr-chip" data-f="${k}" aria-pressed="${filter === k && !showArch}">${t}</button>`).join('')}${arch ? `<button type="button" class="pr-chip" data-arch aria-pressed="${showArch}">Archived (${arch})</button>` : ''}</div><span class="grow"></span>${o.extraButtons || ''}${o.side === 'designer' && np && !showArch ? '<button type="button" class="pr-btn ghost" data-pcheck>Photo check</button>' : ''}${all.length && !showArch ? '<button type="button" class="pr-btn ghost" data-prices>Change prices</button>' : ''}<button type="button" class="pr-btn" data-new>+ Add</button></div>${changed && o.side === 'designer' ? `<div class="pr-top pr-chg"><span>${changed === 1 ? '1 price changed since the catalogs were updated.' : changed + ' prices changed since the catalogs were updated.'}</span><button type="button" class="pr-btn ghost" data-pending>See what to update</button></div>` : ''}
      ${L.length ? `<div class="pr-list">${L.map((p) => { const ph = (p.photos || [])[0]; return `<button type="button" class="pr-it" data-id="${esc(p.id)}"><span class="pr-ph">${p.ribbon ? `<i class="pr-rib">${esc(p.ribbon)}</i>` : ''}${ph && asset(ph.url) ? `<img src="${esc(asset(ph.url))}" alt="" loading="lazy">` : esc(KIND[p.kind] || 'Product')}</span><span class="pr-bd"><b>${esc(p.name || 'Untitled')}</b><span class="pr-meta">${p.price ? `<span class="pr-price">${esc(p.price)}</span>` : ''}<span class="pr-tag">${esc(KIND[p.kind] || 'Product')}</span>${p.category ? `<span>${esc(p.category)}</span>` : ''}</span>${p.description ? `<span class="pr-desc">${esc(p.description)}</span>` : ''}</span></button>`; }).join('')}</div>`
        : `<div class="pr-empty">${showArch ? 'Nothing archived.' : o.side === 'client' ? 'Nothing here yet. Add your products and services so your designer has everything to create with.' : 'No products or services yet. Add them yourself, or ask the client to fill them in.'}</div>`}`;
      el.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filter = b.dataset.f; showArch = false; paint(); });
      const ab = el.querySelector('[data-arch]'); if (ab) ab.onclick = () => { showArch = !showArch; paint(); };
      el.querySelector('[data-new]').onclick = () => edit(null);
      const pc = el.querySelector('[data-pcheck]'); if (pc) pc.onclick = checkPhotos;
      const pz = el.querySelector('[data-prices]'), pn = el.querySelector('[data-pending]'); if (pz) pz.onclick = () => prices(false); if (pn) pn.onclick = () => prices(true);
      el.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => edit(b.dataset.id));
      if (o.onPaint) o.onPaint(el);
      if (o.onCount) o.onCount(all.length);
    }

    // which photos aren't ready for a catalog (calendar/photo-check.js)
    async function checkPhotos() {
      if (!window.cbPhotoCheck) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = '/calendar/photo-check.js?v=5'; t.onload = ok; t.onerror = () => { t.remove(); no(new Error('Photo check couldn’t open. Try again.')); }; document.head.append(t); }).catch((e) => (window.cbAlert || alert)(e.message));
      if (!window.cbPhotoCheck) return; const q = 'kind=product&client=' + encodeURIComponent(o.clientId);
      cbPhotoCheck({ items: Object.entries(items).filter(([, p]) => p.kind !== 'service' && p.status !== 'archived').map(([id, p]) => ({ id, name: p.name, photos: p.photos || [] })).sort((a, b) => String(a.name).localeCompare(String(b.name))), asset, open: edit,
        upload: async (f) => (window.cbUploadPhoto ? await cbUploadPhoto(o.api, f, q) : await api('upload?' + q + '&name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': f.type }, body: f })).url,
        save: async (id, photos) => { const data = { ...items[id], photos, updated: new Date().toISOString() }; await api('docs/products/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); items[id] = data; paint(); if (o.onSaved) o.onSaved(id, data); } });
    }

    // every price in one sheet, and what a change reaches (calendar/prices.js)
    async function prices(pending) {
      if (!window.cbPrices) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = '/calendar/prices.js?v=1'; t.onload = ok; t.onerror = () => { t.remove(); no(new Error('The price sheet couldn’t open. Try again.')); }; document.head.append(t); }).catch((e) => (window.cbAlert || alert)(e.message));
      if (window.cbPrices) cbPrices({ o, items, pending, done: paint, save: async (id, x) => { const data = { ...x, updated: new Date().toISOString() }; await api('docs/products/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); items[id] = data; if (o.onSaved) o.onSaved(id, data); } });
    }

    function edit(id) {
      const cur = id ? items[id] : { kind: filter === 'service' ? 'service' : 'product', photos: [], status: 'active' };
      let photos = (cur.photos || []).slice();
      const d = document.createElement('dialog'); d.className = 'pr-dlg';
      d.innerHTML = `<form class="pr-form" method="dialog"><h2>${id ? 'Edit' : 'Add'} ${cur.kind === 'service' ? 'service' : 'product'}</h2>
        <div class="pr-seg" role="radiogroup" aria-label="Type">${Object.entries(KIND).map(([k, t]) => `<label><input type="radio" name="kind" value="${k}"${(cur.kind || 'product') === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <label>Name<input name="name" required maxlength="140" value="${esc(cur.name)}" autocomplete="off"></label>
        <div class="row"><label>Category <span class="hint">e.g. Perfumes, Cleaning, Packages</span><input name="category" maxlength="80" value="${esc(cur.category)}"></label>
        <label>Price <span class="hint">as you'd show it: $25, from $40, 1.200 CUP</span><input name="price" maxlength="60" value="${esc(cur.price)}"></label></div>
        <label>Description <span class="hint">What it is, what makes it special</span><textarea name="description" maxlength="3000">${esc(cur.description)}</textarea></label>
        <label>Options <span class="hint">Sizes, scents, flavours, what's included…</span><textarea name="options" maxlength="2000" style="min-height:60px">${esc(cur.options)}</textarea></label>
        <div class="row"><label>Link <span class="hint">Shop page, menu, booking</span><input name="link" type="url" maxlength="300" placeholder="https://" value="${esc(cur.link)}"></label>
        <label>Ribbon <span class="hint">optional · a short label shown on the product</span><input name="ribbon" maxlength="40" value="${esc(cur.ribbon)}" placeholder="e.g. Down to our last batch"></label>
        <label>Code / SKU <span class="hint">optional</span><input name="sku" maxlength="60" value="${esc(cur.sku)}"></label></div>
        <div><b style="font-size:13px">Photos</b> <span class="hint" style="font-size:12.5px;color:var(--mute,#777)">as many as you like: angles, close-ups, packaging, in use. Drag to reorder; the first is the cover.</span><div class="pr-photos" id="ph"></div></div>
        ${o.side === 'designer' ? `<label>Notes for you <span class="hint">only you see this</span><textarea name="notes" maxlength="2000" style="min-height:60px">${esc(cur.notes)}</textarea></label>` : ''}
        <p class="pr-msg" aria-live="polite"></p></form>
        <div class="pr-acts">${id ? `<button type="button" class="pr-btn dang" data-arch>${cur.status === 'archived' ? 'Restore' : 'Archive'}</button>` : ''}<span class="sp"></span><button type="button" class="pr-btn ghost" data-cancel>Cancel</button><button type="button" class="pr-btn" data-save>Save</button></div>`;
      document.body.append(d); d.showModal();
      const f = d.querySelector('form'), msg = d.querySelector('.pr-msg');
      const paintPh = () => {
        const box = d.querySelector('#ph');
        box.innerHTML = photos.map((p, i) => `<div class="pr-pw"><figure${p.noBg && p.url === p.noBg ? ' class="cut"' : ''}><img src="${esc(asset(p.url))}" alt=""><button type="button" data-rm="${i}" aria-label="Remove photo">×</button></figure><div class="pr-pt"><button type="button" data-crop="${i}" title="Crop this photo">Crop</button><button type="button" data-rb="${i}" title="Remove the background (keeps a copy with it)">${p.noBg ? 'Redo cut-out' : 'Remove bg'}</button></div>${p.noBg ? `<div class="pr-seg" role="group" aria-label="Which version to use"><button type="button" data-use="${i}" data-v="bg" aria-pressed="${p.url !== p.noBg}">With bg</button><button type="button" data-use="${i}" data-v="cut" aria-pressed="${p.url === p.noBg}">No bg</button></div>` : ''}</div>`).join('') + `<label class="pr-add">+ Photo<input type="file" accept="image/*" multiple hidden></label>`;
        const upq = () => 'kind=product' + (o.side === 'designer' ? '&client=' + encodeURIComponent(o.clientId) : '');
        const up = async (file) => (window.cbUploadPhoto ? await cbUploadPhoto(o.api, file, upq()) : await api('upload?' + upq() + '&name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'content-type': file.type || 'image/jpeg' }, body: file })).url;
        const tools = () => Promise.all(['/js/cb-croprect.js', '/js/cb-bgremove.js?v=4'].map((src) => document.querySelector(`script[src="${src}"]`) ? 0 : new Promise((r) => { const t = document.createElement('script'); t.src = src; t.onload = t.onerror = r; document.head.append(t); })));
        box.querySelectorAll('[data-use]').forEach((b) => b.onclick = () => { const p = photos[+b.dataset.use]; p.url = b.dataset.v === 'cut' ? p.noBg : (p.withBg || p.url); paintPh(); msg.textContent = 'Save to keep this choice.'; });
        box.querySelectorAll('[data-rb]').forEach((b) => b.onclick = async () => { await tools(); const p = photos[+b.dataset.rb], base = p.withBg || p.url, out = await cbRemoveBg(asset(base), p.name || 'photo'); if (!out) return;
          msg.textContent = 'Uploading the cut-out…'; try { const u = await up(out); p.withBg = base; p.noBg = u; p.url = u; msg.textContent = 'Background removed. The photo with background is kept: switch with “With bg / No bg”. Save to keep it.'; paintPh(); } catch (x) { msg.textContent = 'Couldn’t upload: ' + x.message; } });
        box.querySelectorAll('[data-crop]').forEach((b) => b.onclick = async () => { await tools(); const p = photos[+b.dataset.crop], K = await cbCropRect(asset(p.url)); if (!K || (K.w > .999 && K.h > .999)) return;
          msg.textContent = 'Cropping…'; try { const one = async (u) => { const f = await cbCropFile(asset(u), K, p.name); if (!f) throw new Error('That photo can’t be cropped here'); return up(f); };
            p.orig = p.orig || { url: p.url, withBg: p.withBg, noBg: p.noBg }; const usingCut = p.noBg && p.url === p.noBg;
            if (p.withBg) p.withBg = await one(p.withBg); if (p.noBg) p.noBg = await one(p.noBg); p.url = p.noBg || p.withBg ? (usingCut ? p.noBg : p.withBg) : await one(p.url);
            msg.textContent = 'Cropped. Save to keep it.'; paintPh(); } catch (x) { msg.textContent = 'Couldn’t crop: ' + x.message; } });
        box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { photos.splice(+b.dataset.rm, 1); paintPh(); });
        box.querySelectorAll('figure').forEach((fg, i) => { fg.draggable = true; fg.title = i ? 'Drag to reorder · double-tap to make it the cover' : 'Cover photo';
          fg.ondragstart = (e) => e.dataTransfer.setData('text/plain', String(i)); fg.ondragover = (e) => e.preventDefault();
          fg.ondrop = (e) => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); const [p] = photos.splice(from, 1); photos.splice(i, 0, p); paintPh(); };
          fg.ondblclick = () => { if (!i) return; const [p] = photos.splice(i, 1); photos.unshift(p); paintPh(); }; });
        box.querySelector('input').onchange = async (e) => {
          const fs = [...e.target.files]; for (const [n, file] of fs.entries()) {
            msg.textContent = `Uploading ${n + 1} of ${fs.length}…`;
            try { const q = 'kind=product' + (o.side === 'designer' ? '&client=' + encodeURIComponent(o.clientId) : ''); const r = window.cbUploadPhoto ? await cbUploadPhoto(o.api, file, q) : await api('upload?' + q + '&name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'content-type': file.type || 'image/jpeg' }, body: file }); photos.push({ url: r.url, name: file.name }); } catch (x) { msg.textContent = 'Couldn’t upload ' + file.name + ': ' + x.message; continue; }
          }
          msg.textContent = ''; paintPh();
        };
      };
      paintPh();
      const close = () => { d.close(); d.remove(); };
      d.querySelector('[data-cancel]').onclick = close;
      d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
      const save = async (extra) => {
        if (!f.name.value.trim()) { f.name.focus(); msg.textContent = 'Give it a name.'; return; }
        const fd = new FormData(f), data = { ...cur, clientId: o.clientId, kind: fd.get('kind') === 'service' ? 'service' : 'product', photos, updated: new Date().toISOString(), ...extra };
        for (const k of ['name', 'category', 'price', 'description', 'options', 'link', 'sku', 'ribbon', 'notes']) if (fd.has(k)) data[k] = String(fd.get(k) || '').trim();
        if (data.link && !/^https:\/\//.test(data.link)) data.link = 'https://' + data.link.replace(/^\w+:\/\//, '');
        window.cbPriceNote(id ? cur : null, data);
        const pid = id || 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        msg.textContent = 'Saving…';
        try { await api('docs/products/' + pid, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); items[pid] = data; close(); paint(); if (o.onSaved) o.onSaved(pid, data); }
        catch (x) { msg.textContent = 'Couldn’t save: ' + x.message; }
      };
      d.querySelector('[data-save]').onclick = () => save({});
      const ar = d.querySelector('[data-arch]'); if (ar) ar.onclick = () => save({ status: cur.status === 'archived' ? 'active' : 'archived' });
    }

    if (!o.noList) load().catch((x) => { el.innerHTML = `<div class="pr-empty">Couldn’t load products: ${esc(x.message)}</div>`; });
    return { reload: load, edit };
  };
})();
