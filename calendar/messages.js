/* Message board thread — used by the Studio (designer) and by each client's hub.
   Messages live in the studio's database; a client only ever sees their own thread. */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ICON = {
    clip: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7L13 4.5a3.4 3.4 0 0 1 4.8 4.8l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6"/></svg>',
    send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-2-6z"/><path d="M12 14l8-10"/></svg>',
    file: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/></svg>'
  };
  const day = d => new Date(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const time = d => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const linkify = t => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
  const asset = (base, u) => !u ? '' : /^(https?:|\/|data:)/.test(u) ? u : base + u;

  /* opts: { el, api (base url of the calendar api, e.g. '../calendar/api/'), clientId, side: 'designer'|'client', names: {designer, client}, onRead } */
  window.cbThread = function (opts) {
    const { el, api, clientId, side } = opts, topic = opts.topic || ''; let msgs = [], since = 0, timer = null, files = [];
    const call = async (p, o) => { const r = await fetch(api + p, o); if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || 'Error ' + r.status); } return r.json(); };
    el.innerHTML = `<div class="mt-list" role="log" aria-live="polite" aria-label="Messages"></div>
      <form class="mt-box"><div class="mt-files"></div><div class="mt-row">
        <label class="mt-attach" title="Attach a file">${ICON.clip}<span class="mt-sr">Attach a file</span><input type="file" multiple hidden></label>
        <textarea rows="1" maxlength="4000" placeholder="Write a message" aria-label="Message"></textarea>
        <button class="mt-send" type="submit" aria-label="Send">${ICON.send}</button></div>
        <p class="mt-st" role="status"></p></form>`;
    const list = el.querySelector('.mt-list'), form = el.querySelector('form'), ta = form.querySelector('textarea'), fileIn = form.querySelector('input[type=file]'), st = form.querySelector('.mt-st'), fl = form.querySelector('.mt-files');
    const paint = () => {
      const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      let last = '';
      list.innerHTML = msgs.length ? msgs.map(m => {
        const d = day(m.at), head = d !== last ? `<div class="mt-day">${esc(d)}</div>` : ''; last = d;
        const mine = (side === 'designer') === (m.from === 'designer');
        return head + `<div class="mt-msg${mine ? ' me' : ''}"><div class="mt-b">${m.text ? `<p>${linkify(m.text)}</p>` : ''}${m.form === 'contract' || m.form === 'company' ? `<a class="mt-form" href="/calendar/documents.html${opts.side === 'designer' ? '?client=' + encodeURIComponent(opts.clientId) : ''}#${m.form === 'contract' ? 'ag' : 'co'}">${m.form === 'contract' ? (opts.side === 'designer' ? 'Open their documents' : 'Review and sign') : (opts.side === 'designer' ? 'Open their documents' : 'Add your business details')}</a>` : ''}${m.form === 'products' || m.form === 'events' ? `<a class="mt-form" href="/calendar/${m.form}.html${opts.side === 'designer' ? '?client=' + encodeURIComponent(opts.clientId) : ''}">${m.form === 'events' ? (opts.side === 'designer' ? 'Open their events' : 'Add your events') : (opts.side === 'designer' ? 'Open their products list' : 'Add your products &amp; services')}</a>` : ''}${(m.files || []).map(f => /^image\//.test(f.type) ? `<a href="${esc(asset(opts.assetBase || '', f.url))}" target="_blank" rel="noopener"><img src="${esc(asset(opts.assetBase || '', f.url))}" alt="${esc(f.name)}" loading="lazy"></a>` : `<a class="mt-f" href="${esc(asset(opts.assetBase || '', f.url))}" download="${esc(f.name)}">${ICON.file}${esc(f.name)}</a>`).join('')}</div>
          <span class="mt-meta">${esc(m.from === 'designer' ? (side === 'designer' ? (!m.by || !opts.author || m.by === opts.author.email ? 'You' : (m.byName || m.by)) : (m.byName ? m.byName.split(' ')[0] : opts.names.designer)) : (mine ? 'You' : opts.names.client))} · ${esc(time(m.at))}${m.channel === 'whatsapp' ? ' · WhatsApp' : ''}</span></div>`;
      }).join('') : `<p class="mt-empty">${esc(opts.empty || 'No messages yet. Say hello.')}</p>`;
      if (atBottom || !paint.once) list.scrollTop = list.scrollHeight; paint.once = true;
    };
    const markRead = () => { const id = clientId + '-' + side + (topic ? '-' + topic : ''); call('docs/mread/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId, at: new Date().toISOString() }) }).then(() => opts.onRead && opts.onRead()).catch(() => {}); };
    const pull = async () => {
      try {
        const d = await call('docs?since=' + since); since = d.now || since;
        const fresh = (d.docs || []).filter(x => x.path.startsWith('msgs/') && x.data && x.data.clientId === clientId && (x.data.topic || '') === topic).map(x => ({ id: x.path.split('/')[1], ...x.data }));
        if (fresh.length) { const ids = new Set(fresh.map(x => x.id)); msgs = msgs.filter(x => !ids.has(x.id)).concat(fresh).sort((a, b) => String(a.at).localeCompare(String(b.at))); paint(); if (document.visibilityState === 'visible') markRead(); }
        else if (!paint.once) paint();
      } catch (e) { st.textContent = e.message; }
    };
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 180) + 'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    fileIn.onchange = () => { files = files.concat([...fileIn.files]).slice(0, 10); fileIn.value = ''; fl.innerHTML = files.map((f, i) => `<span class="mt-chip">${esc(f.name)}<button type="button" data-x="${i}" aria-label="Remove ${esc(f.name)}">×</button></span>`).join(''); };
    fl.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; files.splice(+b.dataset.x, 1); fileIn.onchange(); });
    form.onsubmit = async e => {
      e.preventDefault(); const text = ta.value.trim(); if (!text && !files.length) return;
      const btn = form.querySelector('.mt-send'); btn.disabled = true; st.textContent = files.length ? 'Uploading…' : '';
      try {
        const up = [];
        for (const f of files) { if (f.size > 25 * 1024 * 1024) throw new Error(f.name + ' is over 25 MB.'); const q = 'kind=upload' + (side === 'designer' ? '&client=' + encodeURIComponent(clientId) : ''); const r = window.cbUploadPhoto ? await cbUploadPhoto(opts.api, f, q) : await call('upload?' + q + '&name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f }); up.push({ name: f.name, url: r.url, type: f.type || '' }); }
        const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m = { clientId, from: side, text, files: up, at: new Date().toISOString(), channel: 'web' }; if (topic) m.topic = topic; if (side === 'designer' && opts.author) { m.by = opts.author.email; if (opts.author.name) m.byName = opts.author.name; }
        await call('docs/msgs/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) });
        msgs.push({ id, ...m }); ta.value = ''; grow(); files = []; fl.innerHTML = ''; st.textContent = ''; paint(); list.scrollTop = list.scrollHeight;
      } catch (x) { st.textContent = x.message; }
      btn.disabled = false; ta.focus();
    };
    pull(); timer = setInterval(pull, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
    return { stop: () => clearInterval(timer) };
  };
  window.cbThreadCSS = `.mt-form{display:inline-flex;align-items:center;gap:6px;margin-top:8px;min-height:40px;padding:8px 14px;border-radius:10px;background:var(--accent,#161616);color:#fff!important;font-weight:600;text-decoration:none}.mt-me .mt-form,.mt-msg.me .mt-form{background:#fff;color:#161616!important}

.mt-list{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;min-height:0}
.mt-day{align-self:center;font-size:12px;color:var(--mute,#6b6b6b);padding:4px 10px;margin:6px 0}
.mt-msg{display:grid;gap:3px;max-width:min(78%,560px);align-self:flex-start}.mt-msg.me{align-self:flex-end;justify-items:end}
.mt-b{background:var(--panel,#f4f4f4);border:1px solid var(--line,#e4e4e4);border-radius:16px 16px 16px 4px;padding:10px 13px;display:grid;gap:8px;overflow-wrap:anywhere}
.mt-msg.me .mt-b{background:var(--accent,#1a1a1a);color:#fff;border-color:transparent;border-radius:16px 16px 4px 16px}.mt-msg.me .mt-b a{color:#fff}
.mt-b p{margin:0;line-height:1.45}.mt-b img{max-width:240px;max-height:240px;border-radius:10px;display:block;object-fit:cover}
.mt-f{display:inline-flex;gap:6px;align-items:center;font-weight:600;font-size:14px}
.mt-meta{font-size:12px;color:var(--mute,#6b6b6b)}.mt-empty{margin:auto;color:var(--mute,#6b6b6b)}
.mt-box{border-top:1px solid var(--line,#e4e4e4);padding:10px 12px}.mt-row{display:flex;gap:8px;align-items:flex-end}
.mt-box textarea{flex:1;font:inherit;color:inherit;background:var(--bg,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:10px 12px;resize:none;max-height:180px;line-height:1.4}
.mt-attach,.mt-send{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;cursor:pointer;border:1px solid var(--line,#e4e4e4);background:var(--bg,#fff);color:inherit}
.mt-send{background:var(--accent,#1a1a1a);color:#fff;border-color:transparent}.mt-send:disabled{opacity:.5}
.mt-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.mt-files{display:flex;gap:6px;flex-wrap:wrap}.mt-files:not(:empty){margin-bottom:8px}.mt-chip{display:inline-flex;gap:6px;align-items:center;font-size:13px;border:1px solid var(--line,#e4e4e4);border-radius:999px;padding:4px 6px 4px 10px}
.mt-chip button{all:unset;cursor:pointer;width:20px;height:20px;display:grid;place-items:center;border-radius:50%}
.mt-st{font-size:13px;color:#b3261e;margin:6px 0 0;min-height:0}.mt-st:empty{display:none}`;
})();
