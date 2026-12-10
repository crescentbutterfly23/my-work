/* Events: launches, tastings, sales, pop-ups, workshops… one list per client, like products & services.
   Each event: title, type, date, start/end time, place (or online link), tickets/booking link, entry price,
   description and photos (flyers, venue, past editions). Clients add and edit their own; past events stay
   in a "Past" tab; archiving hides one without losing it.
   cbEvents({ el, api, clientId, side: 'designer' | 'client', assetBase }) — uses cbProductsCSS for its look. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => { u = String(u || ''); return /^(https:\/\/|\/calendar\/m\/|\/m\/|media\/|data:image\/)/.test(u) ? u : ''; };
  const TYPES = ['Launch', 'Sale', 'Tasting', 'Pop-up', 'Workshop', 'Party', 'Talk', 'Other'];
  const today = () => new Date().toISOString().slice(0, 10);
  const when = (e) => { if (!e.date) return 'Date to be set'; const d = new Date(e.date + 'T12:00'); const ds = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
    const t = (x) => { if (!x) return ''; const [h, m] = x.split(':').map(Number); const z = new Date(2000, 0, 1, h, m); return z.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
    return ds + (e.start ? ' · ' + t(e.start) + (e.end ? '–' + t(e.end) : '') : ''); };

  window.cbEvents = function (o) {
    const api = (p, x) => fetch(o.api + p, { credentials: 'same-origin', ...(x || {}) }).then(async (r) => { if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || 'Error ' + r.status); } return r.json(); });
    const asset = (u) => { u = safe(u); return !u ? '' : /^https?:|^data:|^\//.test(u) ? u : (o.assetBase || '') + u; };
    let items = {}, tab = 'up';
    const el = o.el; el.classList.add('pr');
    const load = async () => { const d = await api('docs?since=0&col=events'); items = {}; for (const r of d.docs) if (r.path.startsWith('events/') && r.data && r.data.clientId === o.clientId) items[r.path.slice(7)] = r.data; paint(); };
    const live = () => Object.entries(items).map(([id, d]) => ({ id, ...d })).filter((e) => e.status !== 'archived');
    const isPast = (e) => e.date && (e.dateEnd || e.date) < today();

    function paint() {
      const L0 = live(), up = L0.filter((e) => !isPast(e)), past = L0.filter(isPast), arch = Object.values(items).length - L0.length;
      const L = tab === 'up' ? up.sort((a, b) => String(a.date || '9').localeCompare(String(b.date || '9'))) : tab === 'past' ? past.sort((a, b) => String(b.date).localeCompare(String(a.date))) : Object.entries(items).map(([id, d]) => ({ id, ...d })).filter((e) => e.status === 'archived');
      el.innerHTML = `<div class="pr-top"><div class="pr-f" role="group" aria-label="Show">${[['up', `Coming up (${up.length})`], ['past', `Past (${past.length})`], ...(arch ? [['arch', `Archived (${arch})`]] : [])].map(([k, t]) => `<button type="button" class="pr-chip" data-t="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div><span class="grow"></span>${o.extraButtons || ''}<button type="button" class="pr-btn" data-new>+ Add event</button></div>
      ${L.length ? `<div class="pr-list">${L.map((e) => { const ph = (e.photos || [])[0]; return `<button type="button" class="pr-it" data-id="${esc(e.id)}"><span class="pr-ph">${ph && asset(ph.url) ? `<img src="${esc(asset(ph.url))}" alt="" loading="lazy">` : esc(e.type || 'Event')}</span><span class="pr-bd"><b>${esc(e.title || 'Untitled event')}</b><span class="pr-meta"><span class="pr-price">${esc(when(e))}</span></span><span class="pr-meta"><span class="pr-tag">${esc(e.type || 'Event')}</span>${e.place ? `<span>${esc(e.place)}</span>` : e.online ? '<span>Online</span>' : ''}${e.price ? `<span>${esc(e.price)}</span>` : ''}</span>${e.description ? `<span class="pr-desc">${esc(e.description)}</span>` : ''}</span></button>`; }).join('')}</div>`
        : `<div class="pr-empty">${tab === 'up' ? (o.side === 'client' ? 'No upcoming events. Add launches, sales, tastings or pop-ups so your designer can promote them in time.' : 'No upcoming events. Add them yourself, or ask the client to.') : tab === 'past' ? 'No past events.' : 'Nothing archived.'}</div>`}`;
      el.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; paint(); });
      el.querySelector('[data-new]').onclick = () => edit(null);
      el.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => edit(b.dataset.id));
      if (o.onPaint) o.onPaint(el);
      if (o.onCount) o.onCount(up.length);
    }

    function edit(id) {
      const cur = id ? items[id] : { type: 'Launch', photos: [], status: 'active' };
      let photos = (cur.photos || []).slice();
      const d = document.createElement('dialog'); d.className = 'pr-dlg';
      d.innerHTML = `<form class="pr-form" method="dialog"><h2>${id ? 'Edit event' : 'Add event'}</h2>
        <label>Name<input name="title" required maxlength="140" value="${esc(cur.title)}" autocomplete="off" placeholder="e.g. El Jardín launch night"></label>
        <div class="row"><label>Type<select name="type">${TYPES.map((t) => `<option${(cur.type || 'Launch') === t ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Entry <span class="hint">Free, $10, invitation only…</span><input name="price" maxlength="60" value="${esc(cur.price)}"></label></div>
        <div class="row"><label>Date<input name="date" type="date" value="${esc(cur.date)}"></label><label>Ends <span class="hint">if it runs several days</span><input name="dateEnd" type="date" value="${esc(cur.dateEnd)}"></label></div>
        <div class="row"><label>Starts<input name="start" type="time" value="${esc(cur.start)}"></label><label>Ends<input name="end" type="time" value="${esc(cur.end)}"></label></div>
        <label>Place <span class="hint">Venue and address</span><input name="place" maxlength="200" value="${esc(cur.place)}"></label>
        <div class="row"><label>Tickets / booking link<input name="link" type="url" maxlength="300" placeholder="https://" value="${esc(cur.link)}"></label>
        <label>Online link <span class="hint">if it's online</span><input name="online" type="url" maxlength="300" placeholder="https://" value="${esc(cur.online)}"></label></div>
        <label>Description <span class="hint">What happens, who it's for, anything to bring</span><textarea name="description" maxlength="3000">${esc(cur.description)}</textarea></label>
        <div><b style="font-size:13px">Photos</b> <span class="hint" style="font-size:12.5px;color:var(--mute,#777)">flyers, the venue, products featured, past editions. Drag to reorder; the first is the cover.</span><div class="pr-photos" id="ph"></div></div>
        ${o.side === 'designer' ? `<label>Notes for you <span class="hint">only you see this</span><textarea name="notes" maxlength="2000" style="min-height:60px">${esc(cur.notes)}</textarea></label>` : ''}
        <p class="pr-msg" aria-live="polite"></p></form>
        <div class="pr-acts">${id ? `<button type="button" class="pr-btn dang" data-arch>${cur.status === 'archived' ? 'Restore' : 'Archive'}</button>` : ''}<span class="sp"></span><button type="button" class="pr-btn ghost" data-cancel>Cancel</button><button type="button" class="pr-btn" data-save>Save</button></div>`;
      document.body.append(d); d.showModal();
      const f = d.querySelector('form'), msg = d.querySelector('.pr-msg');
      const paintPh = () => {
        const box = d.querySelector('#ph');
        box.innerHTML = photos.map((p, i) => `<figure><img src="${esc(asset(p.url))}" alt=""><button type="button" data-rm="${i}" aria-label="Remove photo">×</button></figure>`).join('') + `<label class="pr-add">+ Photo<input type="file" accept="image/*" multiple hidden></label>`;
        box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { photos.splice(+b.dataset.rm, 1); paintPh(); });
        box.querySelectorAll('figure').forEach((fg, i) => { fg.draggable = true; fg.title = i ? 'Drag to reorder · double-tap to make it the cover' : 'Cover photo';
          fg.ondragstart = (e) => e.dataTransfer.setData('text/plain', String(i)); fg.ondragover = (e) => e.preventDefault();
          fg.ondrop = (e) => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); const [p] = photos.splice(from, 1); photos.splice(i, 0, p); paintPh(); };
          fg.ondblclick = () => { if (!i) return; const [p] = photos.splice(i, 1); photos.unshift(p); paintPh(); }; });
        box.querySelector('input').onchange = async (e) => {
          const fs = [...e.target.files];
          for (const [n, file] of fs.entries()) {
            msg.textContent = `Uploading ${n + 1} of ${fs.length}…`;
            try { const q = 'kind=event' + (o.side === 'designer' ? '&client=' + encodeURIComponent(o.clientId) : ''); const r = window.cbUploadPhoto ? await cbUploadPhoto(o.api, file, q) : await api('upload?' + q + '&name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'content-type': file.type || 'image/jpeg' }, body: file }); photos.push({ url: r.url, name: file.name }); } catch (x) { msg.textContent = 'Couldn’t upload ' + file.name + ': ' + x.message; continue; }
          }
          msg.textContent = ''; paintPh();
        };
      };
      paintPh();
      const close = () => { d.close(); d.remove(); };
      d.querySelector('[data-cancel]').onclick = close;
      d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
      const save = async (extra) => {
        if (!f.title.value.trim()) { f.title.focus(); msg.textContent = 'Give it a name.'; return; }
        const fd = new FormData(f), data = { ...cur, clientId: o.clientId, photos, updated: new Date().toISOString(), ...extra };
        for (const k of ['title', 'type', 'price', 'date', 'dateEnd', 'start', 'end', 'place', 'link', 'online', 'description', 'notes']) if (fd.has(k)) data[k] = String(fd.get(k) || '').trim();
        for (const k of ['link', 'online']) if (data[k] && !/^https:\/\//.test(data[k])) data[k] = 'https://' + data[k].replace(/^\w+:\/\//, '');
        const eid = id || 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        msg.textContent = 'Saving…';
        try { await api('docs/events/' + eid, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); items[eid] = data; close(); paint(); }
        catch (x) { msg.textContent = 'Couldn’t save: ' + x.message; }
      };
      d.querySelector('[data-save]').onclick = () => save({});
      const ar = d.querySelector('[data-arch]'); if (ar) ar.onclick = () => save({ status: cur.status === 'archived' ? 'active' : 'archived' });
    }

    load().catch((x) => { el.innerHTML = `<div class="pr-empty">Couldn’t load events: ${esc(x.message)}</div>`; });
    return { reload: load };
  };
})();
