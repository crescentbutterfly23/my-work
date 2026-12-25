/* Message board thread — used by the Studio (designer) and by each client's hub.
   Messages live in the studio's database; a client only ever sees their own thread. */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ICON = {
    clip: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7L13 4.5a3.4 3.4 0 0 1 4.8 4.8l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6"/></svg>',
    send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l16-8-6 16-2-6z"/><path d="M12 14l8-10"/></svg>',
    file: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/></svg>'
  };
  const RX = {
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#e2405a"/></svg>',
    like: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.6L12.6 10H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/></svg>',
    dislike: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" style="transform:rotate(180deg)"><path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.6L12.6 10H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/></svg>',
    haha: '<b aria-hidden="true" style="font:800 11px/1 Inter,system-ui,sans-serif;letter-spacing:-.02em">HA<br>HA</b>',
    wow: '<b aria-hidden="true" style="font:900 17px/1 Inter,system-ui,sans-serif">!!</b>',
    question: '<b aria-hidden="true" style="font:900 18px/1 Inter,system-ui,sans-serif">?</b>'
  };
  const RXN = { eye: 'Saw this', heart: 'Love', like: 'Like', dislike: 'Dislike', haha: 'Ha ha', wow: 'Wow', question: 'Question' };
  const day = d => new Date(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const time = d => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const linkify = t => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
  const initials = n => String(n || '?').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
  const asset = (base, u) => !u ? '' : /^(https?:|\/|data:)/.test(u) ? u : base + u;

  /* opts: { el, api (base url of the calendar api, e.g. '../calendar/api/'), clientId, side: 'designer'|'client', names: {designer, client}, onRead } */
  /* A message sent on by WhatsApp: it opens the client's chat with the words ready and the person presses send. WhatsApp's paid
     connection isn't open to Cuba, so this is the way that works for every client. A number with no country code is read as US (10 digits) or Cuba (8). */
  const waNum = (v) => { const raw = String(v || '').trim(), d = raw.replace(/\D/g, ''); if (d.length > 15) return ''; if (raw[0] === '+' || /^53[5-7]\d{7}$/.test(d)) return d.length > 8 ? d : ''; return d.length === 10 ? '1' + d : d.length === 8 ? '53' + d : d.length > 10 ? d : ''; };
  window.cbWaLink = (m, phone, origin) => 'https://wa.me/' + waNum(phone) + '?text=' + encodeURIComponent([m.text || '', (m.files || []).length ? ((m.files.length > 1 ? m.files.length + ' files' : m.files[0].name || 'A file') + ': ' + origin + '/calendar/messages') : ''].filter(Boolean).join('\n\n'));
  window.cbThread = function (opts) {
    const { el, api, clientId, side } = opts, team = side === 'designer' && !opts.asClient, topic = opts.topic || ''; let msgs = [], seenAt = '', since = 0, timer = null, files = [], reacts = {}, replyTo = null; const unsent = {};
    const call = async (p, o) => { const r = await fetch(api + p, o); if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || 'Error ' + r.status); } return r.json(); };
    el.innerHTML = `<div class="mt-list" role="log" aria-live="polite" aria-label="Messages"><p class="mt-empty">Loading messages…</p></div>
      <form class="mt-box">${team ? '<div class="mt-mode" role="group" aria-label="Send as"><button type="button" data-mode="msg" aria-pressed="true">Message</button><button type="button" data-mode="note" aria-pressed="false">Internal note</button></div><span class="mt-nk" hidden role="group" aria-label="Kind of note"><button type="button" data-nk="note" aria-pressed="true">Note</button><button type="button" data-nk="status" aria-pressed="false">Status update</button><button type="button" data-nk="decision" aria-pressed="false">Decision</button></span>' : ''}<div class="mt-reply" hidden></div><div class="mt-files"></div><div class="mt-row">
        <label class="mt-attach" title="Attach a file">${ICON.clip}<span class="mt-sr">Attach a file</span><input type="file" multiple hidden></label>
        <textarea rows="1" maxlength="4000" placeholder="Write a message" aria-label="Message"></textarea>
        <button class="mt-send" type="submit" aria-label="Send">${ICON.send}</button></div>
        <p class="mt-st" role="status"></p></form>`;
    const rbar = el.querySelector('.mt-reply'), list = el.querySelector('.mt-list'), form = el.querySelector('form'), ta = form.querySelector('textarea'), fileIn = form.querySelector('input[type=file]'), st = form.querySelector('.mt-st'), fl = form.querySelector('.mt-files');
    const paint = () => {
      const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      let last = ''; const lm = side === 'designer' && [...msgs].reverse().find(m => !m.note && ((side === 'designer') === (m.from === 'designer')));
      let lastWho = ''; list.innerHTML = msgs.length ? msgs.map(m => {
        const d = day(m.at), head = d !== last ? `<div class="mt-day">${esc(d)}</div>` : ''; last = d;
        const mine = side === 'designer' ? m.from === 'designer' : m.from !== 'designer' && (!m.by || !opts.author || !opts.author.email || m.by === opts.author.email);
        const sk = m.from + '|' + (m.by || ''), who = !mine && !m.note && sk !== lastWho ? `<span class="mt-who">${opts.avatars ? `<i class="mt-av" aria-hidden="true">${esc(initials(whoName(m)))}</i>` : ''}${esc(whoName(m))}</span>` : ''; if (!m.note) lastWho = sk; // group chat: each new sender's name over their message
        if (m.note) return head + `<div class="mt-msg mt-note" data-id="${esc(m.id)}"><div class="mt-b"><span class="mt-nl">${esc(({ status: 'Status update', decision: 'Decision' })[m.kind] || 'Internal note')} · only the team sees this</span>${m.text ? `<p>${mention(linkify(m.text), m)}</p>` : ''}${(m.files || []).map(f => `<a class="mt-f" href="${esc(asset(opts.assetBase || '', f.url))}" target="_blank" rel="noopener">${esc(f.name)}</a>`).join('')}</div><span class="mt-meta">${esc(m.by && opts.author && m.by !== opts.author.email ? (m.byName || m.by) : 'You')} · ${esc(time(m.at))}</span></div>`;
        const q = m.reply ? msgs.find(x => x.id === m.reply) : null, rs = Object.values(reacts[m.id] || {}).filter(r => r.kind);
        return head + `<div class="mt-msg${mine ? ' me' : ''}" data-id="${esc(m.id)}">${who}<div class="mt-b" tabindex="0" aria-haspopup="menu" aria-label="Message. Double-tap, or press Enter, to react or reply">${m.reply ? `<button type="button" class="mt-q" data-go="${esc(m.reply)}"><b>${esc(q ? whoName(q) : 'Message')}</b>${esc(q ? (q.text || (q.files || []).map(f => f.name).join(', ')).slice(0, 120) : 'Earlier message')}</button>` : ''}${m.text ? `<p>${mention(linkify(m.text), m)}</p>` : ''}${m.form === 'invoice' ? `<a class="mt-form" href="/calendar/documents.html?${opts.side === 'designer' ? 'client=' + encodeURIComponent(opts.clientId) + '&' : ''}invoice=${encodeURIComponent(m.invoice || '')}#iv">${opts.side === 'designer' ? 'Open invoice' : 'View and pay'}</a>` : ''}${m.form === 'contract' || m.form === 'company' ? `<a class="mt-form" href="/calendar/documents.html${opts.side === 'designer' ? '?client=' + encodeURIComponent(opts.clientId) : ''}#${m.form === 'contract' ? 'ag' : 'co'}">${m.form === 'contract' ? (opts.side === 'designer' ? 'Open their documents' : 'Review and sign') : (opts.side === 'designer' ? 'Open their documents' : 'Add your business details')}</a>` : ''}${m.form === 'strategy' && m.pdf ? `<a class="mt-pdf" href="${esc(asset(opts.assetBase || '', m.pdf))}" target="_blank" rel="noopener">${m.preview ? `<img src="${esc(asset(opts.assetBase || '', m.preview))}" alt="First page of the strategy" loading="lazy">` : ''}<span>${ICON.file}<b>${esc(m.pdfName || 'Social media strategy.pdf')}</b><i>Open PDF ↗</i></span></a>` : ''}${m.form === 'review' && m.review ? `<a class="mt-form" href="${opts.side === 'designer' ? '/desk/builder.html?client=' + encodeURIComponent(opts.clientId) + '&review=' + encodeURIComponent(m.review) : '/calendar/review.html?id=' + encodeURIComponent(m.review)}">${opts.side === 'designer' ? 'Open in the web builder' : 'Review your website'}</a>` : ''}${m.form === 'products' || m.form === 'events' ? `<a class="mt-form" href="/calendar/${m.form}.html${opts.side === 'designer' ? '?client=' + encodeURIComponent(opts.clientId) : ''}">${m.form === 'events' ? (opts.side === 'designer' ? 'Open their events' : 'Add your events') : (opts.side === 'designer' ? 'Open their products list' : 'Add your products &amp; services')}</a>` : ''}${(m.files || []).map(f => /^image\//.test(f.type) ? `<a href="${esc(asset(opts.assetBase || '', f.url))}" target="_blank" rel="noopener"><img src="${esc(asset(opts.assetBase || '', f.url))}" alt="${esc(f.name)}" loading="lazy"></a>` : `<a class="mt-f" href="${esc(asset(opts.assetBase || '', f.url))}" download="${esc(f.name)}">${ICON.file}${esc(f.name)}</a>`).join('')}</div>
          ${rs.length ? `<span class="mt-rx">${Object.entries(rs.reduce((a, r) => (a[r.kind] = (a[r.kind] || 0) + 1, a), {})).map(([k, n]) => `<span class="mt-rxc" title="${esc(RXN[k])}">${RX[k]}${n > 1 ? `<i>${n}</i>` : ''}</span>`).join('')}</span>` : ''}<span class="mt-meta">${esc(m.from === 'designer' ? (side === 'designer' ? (!m.by || !opts.author || m.by === opts.author.email ? 'You' : (m.byName || m.by)) : (m.byName ? m.byName.split(' ')[0] : opts.names.designer)) : (mine ? 'You' : (m.byName || (m.by ? String(m.by).split('@')[0] : '') || opts.names.client) + (side === 'designer' && m.byName && opts.names.client ? ' · ' + opts.names.client : '')))} · ${esc(time(m.at))}${m.channel === 'whatsapp' ? ' · WhatsApp' : ''}</span>${m.wait ? `<span class="mt-rcpt">${m.bad ? `<b>Not sent</b> <button type="button" class="mt-again" data-again="${esc(m.id)}">Try again</button>` : 'Sending…'}</span>` : lm && m.id === lm.id ? `<span class="mt-rcpt">${seenAt && seenAt >= m.at ? `<b>Seen</b> ${esc(time(seenAt))}` : 'Delivered'}</span>` : ''}</div>`;
      }).join('') : `<p class="mt-empty">${esc(opts.empty || 'No messages yet. Say hello.')}</p>`;
      if (atBottom || !paint.once) list.scrollTop = list.scrollHeight; paint.once = true;
    };
    const whoName = (m) => m.from === 'designer' ? (side === 'designer' ? (!m.by || !opts.author || m.by === opts.author.email ? 'You' : (m.byName || m.by)) : (m.byName ? m.byName.split(' ')[0] : opts.names.designer)) : (side === 'client' && (!m.by || !opts.author || !opts.author.email || m.by === opts.author.email) ? 'You' : (m.byName || (m.by ? String(m.by).split('@')[0] : '') || opts.names.client) + (side === 'designer' && m.byName && opts.names.client ? ' · ' + opts.names.client : ''));
    const myId = () => (opts.author && opts.author.email) || (side === 'designer' ? 'designer' : 'client');
    // @mentions: everyone on the ticket still sees every message; a mention highlights it and marks it "for you"
    const people = () => { const seen = new Map(); (opts.people || []).forEach(p => p && p.name && seen.set(p.name.split(' ')[0].toLowerCase(), p));
      msgs.forEach(m => { const n = m.byName || (m.from === 'designer' && !m.by ? '' : ''); if (n && !seen.has(n.split(' ')[0].toLowerCase())) seen.set(n.split(' ')[0].toLowerCase(), { name: n, email: m.by || '' }); });
      if (opts.author && opts.author.name) seen.delete(opts.author.name.split(' ')[0].toLowerCase()); return [...seen.values()]; };
    const mention = (html, m) => { const to = m.to || []; return html.replace(/(^|[\s(])@([^\s@<>()]+@[^\s@<>()]+\.[A-Za-z]{2,}|[A-Za-zÀ-ÿ][\wÀ-ÿ'-]*)/g, (a, pre, n) => { const me = opts.author && ((opts.author.name && opts.author.name.split(' ')[0].toLowerCase() === n.toLowerCase()) || (opts.author.email && opts.author.email.toLowerCase() === n.toLowerCase())); return `${pre}<b class="mt-at${me ? ' mt-atme' : ''}">@${n}</b>`; }); };
    const meKey = side === 'client' ? 'client' : 'd_' + String((opts.author && opts.author.email) || 'designer').replace(/[^\w]/g, '_');
    const react = async (mid, kind) => { const cur = (reacts[mid] || {})[meKey], k = cur && cur.kind === kind ? '' : kind;
      reacts[mid] = { ...(reacts[mid] || {}), [meKey]: { kind: k, who: meKey } }; paint();
      try { await call('docs/mreact/' + mid + '--' + meKey, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId, msg: mid, who: meKey, name: (opts.author && opts.author.name) || '', kind: k, at: new Date().toISOString() }) }); } catch (e) { st.textContent = e.message; } };
    const setReply = (mid) => { replyTo = mid; const m = msgs.find(x => x.id === mid); if (!m) { rbar.hidden = true; return; }
      rbar.hidden = false; rbar.innerHTML = `<span><b>Replying to ${esc(whoName(m))}</b>${esc((m.text || (m.files || []).map(f => f.name).join(', ')).slice(0, 100))}</span><button type="button" aria-label="Cancel reply">×</button>`;
      rbar.querySelector('button').onclick = () => { replyTo = null; rbar.hidden = true; }; ta.focus(); };
    let menu = null;
    let phone = ''; if (team) call('docs?since=0&col=company').then(d => { const c = ((d.docs || []).find(x => x.path === 'company/' + clientId) || {}).data || {}; phone = c.whatsapp || c.phone || ''; }).catch(() => {});
    const closeMenu = () => { if (menu) { menu.remove(); menu = null; } };
    const openMenu = (bub) => { closeMenu(); const mid = bub.closest('.mt-msg').dataset.id, mine = ((reacts[mid] || {})[meKey] || {}).kind, m = msgs.find(x => x.id === mid);
      menu = document.createElement('div'); menu.className = 'mt-menu'; menu.setAttribute('role', 'menu');
      menu.innerHTML = `<div class="mt-rxbar">${Object.keys(RX).map(k => `<button type="button" role="menuitem" data-rx="${k}" aria-pressed="${mine === k}" aria-label="${RXN[k]}">${RX[k]}</button>`).join('')}</div><div class="mt-acts"><button type="button" role="menuitem" data-a="reply">Reply</button>${m && m.text ? '<button type="button" role="menuitem" data-a="copy">Copy</button>' : ''}${team && m && !m.note ? `<a role="menuitem" data-wa target="_blank" rel="noopener" href="${esc(cbWaLink(m, phone, location.origin))}">WhatsApp</a>` : ''}</div>`;
      document.body.append(menu);
      const r = bub.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; menu.style.top = (r.top - h - 8 > 8 ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px';
      const wa = menu.querySelector('[data-wa]'); if (wa) wa.onclick = () => setTimeout(closeMenu, 0);
      menu.querySelectorAll('[data-rx]').forEach(b => b.onclick = () => { react(mid, b.dataset.rx); closeMenu(); });
      menu.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { if (b.dataset.a === 'reply') setReply(mid); else if (navigator.clipboard) navigator.clipboard.writeText(m.text).catch(() => {}); closeMenu(); });
      (menu.querySelector('[aria-pressed=true]') || menu.querySelector('button')).focus();
      menu.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); bub.focus(); } });
    };
    let noteMode = false, noteKind = 'note'; const NK = { note: 'Internal note', status: 'Status update', decision: 'Decision' };
    form.querySelectorAll('[data-nk]').forEach(b => b.onclick = () => { noteKind = b.dataset.nk; form.querySelectorAll('[data-nk]').forEach(x => x.setAttribute('aria-pressed', x === b)); ta.placeholder = noteKind === 'status' ? 'Where the project stands — only your team sees this' : noteKind === 'decision' ? 'What was decided — only your team sees this' : 'Internal note — only your team sees this'; ta.focus(); });
    form.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { noteMode = b.dataset.mode === 'note'; form.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b)); form.classList.toggle('mt-noting', noteMode); const nkx = form.querySelector('.mt-nk'); if (nkx) nkx.hidden = !noteMode; ta.placeholder = noteMode ? 'Internal note — only your team sees this' : 'Write a message'; ta.focus(); });
    // a Workshop file as something to look at: a picture when it's one page, a PDF with its links when it's more. It only joins the message; Send sends it
    let making = 0; const addFiles = L => { files = files.concat(L).slice(0, 10); chips(); };
    const attachDraft = async (id) => { making++; form.querySelector('.mt-send').disabled = true; st.textContent = 'Preparing the draft…';
      try { addFiles([await cbWs.draft(id, clientId)]); st.textContent = 'Draft attached. Add a note if you like, then press Send.'; ta.focus();
      } catch (e) { st.textContent = e.message; } making--; if (!making) form.querySelector('.mt-send').disabled = false; };
    const draftMenu = async (anchor) => { if (opening) return; opening = true; closeMenu(); st.textContent = 'Opening the Workshop…'; let L = [];
      try { L = ((await (await cbWs.ws('library', { brand: clientId, cache: 'no-store' })).json()).files || []).filter(f => !f.trashedAt).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))); } catch (e) { st.textContent = e.message; return; } finally { opening = false; } closeMenu();
      st.textContent = L.length ? '' : 'Nothing in the Workshop for this client yet.'; if (!L.length) return;
      const KN = { layout: 'Layout', design: 'Design', photo: 'Photo', vector: 'Vector', web: 'Web page', video: 'Video', presentation: 'Presentation', whiteboard: 'Whiteboard', model3d: '3D', packaging: 'Packaging', typeface: 'Typeface', mold: 'Mold box' };
      menu = document.createElement('div'); menu.className = 'mt-menu mt-att'; menu.setAttribute('role', 'menu');
      menu.innerHTML = `<div class="mt-list2 mt-drafts"><p>Drafts in the Workshop</p>${L.map((f, i) => `<button data-d="${i}" role="menuitem"><i class="mt-dp" aria-hidden="true"></i><span><b data-noi18n>${esc(f.name)}</b><small>${esc(KN[f.kind] || f.kind)} · <span data-noi18n>${esc(new Date(f.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</span></small></span></button>`).join('')}</div>`;
      document.body.append(menu); const r = anchor.getBoundingClientRect(); menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, r.left)) + 'px'; menu.style.top = Math.max(8, r.top - menu.offsetHeight - 8) + 'px'; menu.querySelector('button').focus();
      menu.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); anchor.focus(); } });
      const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const f = L[+e.target.dataset.d]; cbWs.thumb({ id: f.id, key: f.id, at: f.updatedAt, kind: f.kind, file: f, name: f.name }, clientId).then(u => { if (u) e.target.querySelector('.mt-dp').style.backgroundImage = `url("${u}")`; }).catch(() => {}); }), { root: menu.firstChild });
      menu.querySelectorAll('[data-d]').forEach(b => { io.observe(b); b.onclick = () => { closeMenu(); io.disconnect(); attachDraft(L[+b.dataset.d].id); }; }); };
    // designer: the paperclip also sends forms, the agreement and invoices
    const sendForm = async (extra, text) => { const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m = { clientId, from: 'designer', text, at: new Date().toISOString(), channel: 'web', ...extra };
      if (topic) m.topic = topic; if (opts.author) { m.by = opts.author.email; if (opts.author.name) m.byName = opts.author.name; }
      await call('docs/msgs/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) }); msgs.push({ id, ...m }); paint(); list.scrollTop = list.scrollHeight; };
    const money = (n, c) => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: c || 'USD' }).format(n || 0); } catch (e) { return String(n); } };
    let opening = false; const attachMenu = async (anchor) => { if (opening) return; const was = menu && menu.classList.contains('mt-att'); closeMenu(); if (was) return; opening = true; let docs = []; try { docs = (await call('docs?since=0&col=contracts,invoices,strategy')).docs || []; } catch (e) {} opening = false; closeMenu();
      const k = (docs.find(x => x.path === 'contracts/' + clientId) || {}).data, invs = docs.filter(x => x.path.startsWith('invoices/') && x.data && x.data.clientId === clientId && x.data.status !== 'draft' && x.data.status !== 'void').map(x => ({ id: x.path.slice(9), ...x.data })).sort((a, b) => String(b.issued).localeCompare(String(a.issued))).slice(0, 5);
      const drafts = docs.filter(x => x.path.startsWith('invoices/') && x.data && x.data.clientId === clientId && x.data.status === 'draft').length;
      // every strategy made for this client, newest first; each one is dated
      const sDate = v => v.date || String(v.at || '').slice(0, 10), sName = v => 'Social media strategy — ' + (sDate(v) ? new Date(sDate(v) + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'undated');
      const strats = docs.filter(x => x.path.startsWith('strategy/') && x.data && (x.data.clientId || x.path.slice(9).split('--')[0]) === clientId && (x.data.url || x.data.html)).map(x => ({ id: x.path.slice(9), ...x.data })).sort((a, b) => sDate(b).localeCompare(sDate(a)));
      const tot = v => (v.items || []).reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0) * (1 + (+v.tax || 0) / 100);
      menu = document.createElement('div'); menu.className = 'mt-menu mt-att'; menu.setAttribute('role', 'menu');
      menu.innerHTML = `<div class="mt-list2"><button data-x="file" role="menuitem">${ICON.clip}<span><b>Photo or file</b></span></button>
        ${window.cbWs ? `<button data-x="draft" role="menuitem">${ICON.file}<span><b>Draft from the Workshop</b><small>A design, catalog, package or video in progress</small></span></button>` : ''}
        <p>Ask them to fill in</p><button data-x="products" role="menuitem"><span><b>Products &amp; services</b></span></button><button data-x="events" role="menuitem"><span><b>Events</b></span></button><button data-x="company" role="menuitem"><span><b>Business phone, email &amp; address</b></span></button>
        <p>Documents</p><button data-x="contract" role="menuitem"><span><b>Service agreement</b><small>${k && k.status === 'signed' ? 'Signed — send them the link' : k && k.status === 'sent' ? 'Waiting for their signature — send a reminder' : 'Not prepared yet — opens their client page'}</small></span></button>
        ${strats.map(v => `<button data-strat="${esc(v.id)}" role="menuitem"><span><b>${esc(sName(v))}</b><small>${v.shared ? 'Shared · sends a link to the PDF' : 'Private · sending shares it with them'}</small></span></button>`).join('')}
        ${invs.map(v => `<button data-inv="${esc(v.id)}" role="menuitem"><span><b>Invoice ${esc(v.number)}</b><small>${money(tot(v), v.currency)} · ${v.status === 'paid' ? 'Paid' : 'Due ' + esc(v.due || '')}</small></span></button>`).join('')}
        <button data-x="newinv" role="menuitem"><span><b>${drafts ? 'Invoices (' + drafts + ' draft' + (drafts > 1 ? 's' : '') + ')' : 'New invoice'}</b><small>Opens the invoice maker for this client</small></span></button></div>`;
      document.body.append(menu); const r = anchor.getBoundingClientRect(), h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, r.left)) + 'px'; menu.style.top = Math.max(8, r.top - h - 8) + 'px'; menu.querySelector('button').focus();
      menu.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); anchor.focus(); } });
      const TX = { products: 'Para crear tus materiales necesito tu lista de productos y servicios, con fotos y precios. Puedes añadirlos aquí. / Please add your products and services, with photos and prices.', events: '¿Tienes eventos próximos? Añádelos aquí para preparar las publicaciones. / Add your upcoming events here so I can prepare posts.', company: 'Para tu página web y tus materiales necesito el teléfono, email y dirección de tu negocio. / For your website and materials I need your business phone, email and address.' };
      menu.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { const x = b.dataset.x; closeMenu();
        try {
          if (x === 'file') fileIn.click(); else if (x === 'draft') await draftMenu(anchor);
          else if (TX[x]) await sendForm({ form: x }, TX[x]);
          else if (x === 'contract') { if (k && (k.status === 'sent' || k.status === 'signed')) await sendForm({ form: 'contract' }, k.status === 'signed' ? 'Aquí tienes nuestro acuerdo firmado. / Here is our signed agreement.' : 'Te recuerdo revisar y firmar nuestro acuerdo de servicios. / A reminder to review and sign our service agreement.'); else location.href = '/desk/clients.html?c=' + encodeURIComponent(clientId); }
          else if (x === 'newinv') window.open('/desk/invoices.html?client=' + encodeURIComponent(clientId) + (drafts ? '' : '&new=1'), '_blank');
        } catch (e) { st.textContent = e.message; } });
      menu.querySelectorAll('[data-strat]').forEach(b => b.onclick = async () => { const v = strats.find(i => i.id === b.dataset.strat); closeMenu();
        try { st.textContent = 'Preparing the PDF…'; let pdf = v.url && /\.pdf$/i.test(v.url) ? v.url : '';
          let preview = v.preview || ''; if (!pdf) { const r = await call('strategy/pdf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: v.id }) }); pdf = r.url; preview = r.preview || ''; }
          const cur = ((await call('docs?since=0&col=strategy')).docs || []).find(x => x.path === 'strategy/' + v.id), d = { ...((cur && cur.data) || v), clientId, url: pdf, shared: true }; delete d.id;
          await call('docs/strategy/' + v.id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
          const nm = sName(v); st.textContent = '';
          await sendForm({ form: 'strategy', strategy: v.id, pdf, preview, pdfName: nm + '.pdf' }, "Hi! Your social media strategy is ready ✦ It covers your goals, where your Instagram stands today, the plan for the next 4 weeks and how we'll measure progress. Take a look here:\nSend me any questions or changes and we'll go over it together.");
        } catch (e) { st.textContent = e.message; } });
      menu.querySelectorAll('[data-inv]').forEach(b => b.onclick = async () => { const v = invs.find(i => i.id === b.dataset.inv); closeMenu();
        try { await sendForm({ form: 'invoice', invoice: v.id }, `Factura ${v.number} por ${money(tot(v), v.currency)}${v.status === 'paid' ? ' (pagada)' : ', vence el ' + (v.due || '')}. / Invoice ${v.number} for ${money(tot(v), v.currency)}${v.status === 'paid' ? ' (paid)' : ', due ' + (v.due || '')}.`); } catch (e) { st.textContent = e.message; } });
    };
    if (team) { const lab = form.querySelector('.mt-attach'); lab.setAttribute('role', 'button'); lab.tabIndex = 0; lab.title = 'Attach a file, draft, form, agreement or invoice';
      lab.addEventListener('click', e => { if (e.target === fileIn) return; e.preventDefault(); attachMenu(lab); });
      lab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); attachMenu(lab); } }); }
    // photos arriving late push the newest message out of sight: stay at the end until the person scrolls up
    let stick = true; list.addEventListener('scroll', () => { stick = list.scrollHeight - list.scrollTop - list.clientHeight < 80; }, { passive: true });
    ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach(n => list.addEventListener(n, () => { list.dataset.held = '1'; }, { passive: true }));
    list.addEventListener('load', () => { if (stick || !list.dataset.held) list.scrollTop = list.scrollHeight; }, true);
    let pressT = 0, pressXY = null;
    // phones and iPads: double-tap a message for reactions, Reply and Copy (holding selects text in Safari)
    let lastTap = null;
    list.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') return; const b = e.target.closest('.mt-b'); if (!b || b.closest('.mt-note') || e.target.closest('a,button')) { lastTap = null; return; }
      const now = Date.now(); if (lastTap && lastTap.b === b && now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap = null; e.preventDefault(); const s = getSelection(); if (s) s.removeAllRanges(); if (navigator.vibrate) navigator.vibrate(10); openMenu(b); }
      else lastTap = { b, t: now, x: e.clientX, y: e.clientY }; });
    list.addEventListener('dblclick', e => { const b = e.target.closest('.mt-b'); if (b && !b.closest('.mt-note') && !e.target.closest('a,button')) { e.preventDefault(); const s = getSelection(); if (s) s.removeAllRanges(); openMenu(b); } });
    list.addEventListener('contextmenu', e => { const b = e.target.closest('.mt-b'); if (b && !b.closest('.mt-note')) { e.preventDefault(); openMenu(b); } });
    list.addEventListener('keydown', e => { const b = e.target.closest('.mt-b'); if (b && e.target === b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openMenu(b); } });
    list.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (!g) return; const t = list.querySelector(`.mt-msg[data-id="${CSS.escape(g.dataset.go)}"] .mt-b`); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.add('mt-flash'); setTimeout(() => t.classList.remove('mt-flash'), 1200); } });
    document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) closeMenu(); });
    const markRead = () => { const id = clientId + '-' + side + (topic ? '-' + topic : ''); call('docs/mread/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId, at: new Date().toISOString() }) }).then(() => opts.onRead && opts.onRead()).catch(() => {}); };
    const pull = async () => {
      try {
        const d = await call('docs?since=' + since + '&col=msgs,tnotes,mread,mreact'); since = d.now || since;
        const fresh = (d.docs || []).filter(x => x.path.startsWith('msgs/') && x.data && x.data.clientId === clientId && (x.data.topic || '') === topic).map(x => ({ id: x.path.split('/')[1], ...x.data }));
        if (team) fresh.push(...(d.docs || []).filter(x => x.path.startsWith('tnotes/') && x.data && x.data.clientId === clientId && (x.data.topic || '') === topic && x.data.text).map(x => ({ id: 'n:' + x.path.slice(7), note: true, ...x.data, at: x.data.at })));
        const rp = 'mread/' + clientId + '-' + (side === 'designer' ? 'client' : 'designer') + (topic ? '-' + topic : ''), rd = (d.docs || []).find(x => x.path === rp && x.data);
        const seen0 = seenAt; if (rd && String(rd.data.at || '') > seenAt) seenAt = String(rd.data.at);
        const fr = (d.docs || []).filter(x => x.path.startsWith('mreact/') && x.data && x.data.clientId === clientId);
        for (const x of fr) { const r = x.data; reacts[r.msg] = { ...(reacts[r.msg] || {}), [r.who]: r }; }
        if (fresh.length || fr.length || seenAt !== seen0) { const ids = new Set(fresh.map(x => x.id)); msgs = msgs.filter(x => !ids.has(x.id)).concat(fresh).sort((a, b) => String(a.at).localeCompare(String(b.at))); paint(); if (document.visibilityState === 'visible') markRead(); }
        else if (!paint.once) paint();
      } catch (e) { st.textContent = e.message; }
    };
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 180) + 'px'; };
    // unsent words survive switching chats, closing the page or a refresh (kept on this device until sent)
    const dk = 'cb-draft:' + side + ':' + clientId + ':' + topic, keepDraft = () => { try { ta.value.trim() ? localStorage.setItem(dk, ta.value) : localStorage.removeItem(dk); } catch (e) {} };
    try { const dv = localStorage.getItem(dk); if (dv) { ta.value = dv; setTimeout(grow, 0); } } catch (e) {}
    ta.addEventListener('input', () => { grow(); keepDraft(); suggest(); });
    const sug = document.createElement('div'); sug.className = 'mt-sug'; sug.setAttribute('role', 'listbox'); sug.hidden = true; form.prepend(sug);
    const suggest = () => { const pre = ta.value.slice(0, ta.selectionStart), w = pre.match(/(^|\s)@([\wÀ-ÿ'-]*)$/); if (!w) { sug.hidden = true; return; }
      const q = w[2].toLowerCase(), ps = people().filter(p => p.name.toLowerCase().startsWith(q) || p.name.toLowerCase().includes(' ' + q)).slice(0, 6); if (!ps.length) { sug.hidden = true; return; }
      sug.innerHTML = ps.map(p => `<button type="button" role="option" data-n="${esc(p.name.split(' ')[0])}">${esc(p.name)}</button>`).join(''); sug.hidden = false; };
    sug.addEventListener('mousedown', e => e.preventDefault());
    sug.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; const pos = ta.selectionStart, pre = ta.value.slice(0, pos).replace(/@[\wÀ-ÿ'-]*$/, '@' + b.dataset.n + ' '); ta.value = pre + ta.value.slice(pos); ta.setSelectionRange(pre.length, pre.length); sug.hidden = true; ta.focus(); keepDraft(); });
    // Enter sends on a keyboard; on a phone or iPad the return key makes a new line, like Messages and WhatsApp (send with the button)
    const touchOnly = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touchOnly) { e.preventDefault(); form.requestSubmit(); } });
    const chips = () => { fl.innerHTML = files.map((f, i) => `<span class="mt-chip">${esc(f.name)}<button type="button" data-x="${i}" aria-label="Remove ${esc(f.name)}">×</button></span>`).join(''); };
    fileIn.onchange = () => { addFiles([...fileIn.files]); fileIn.value = ''; };
    fl.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; files.splice(+b.dataset.x, 1); chips(); });
    list.addEventListener('click', e => { const b = e.target.closest('[data-again]'), go = b && unsent[b.dataset.again]; if (!go) return; e.stopPropagation(); msgs = msgs.map(x => x.id === b.dataset.again ? { ...x, bad: '' } : x); paint(); go(); }, true);
    addEventListener('beforeunload', e => { if (msgs.some(m => m.wait)) e.preventDefault(); });
    form.onsubmit = async e => {
      e.preventDefault(); if (making) return; const text = ta.value.trim(); if (!text && !files.length) return;
      const btn = form.querySelector('.mt-send'); btn.disabled = true; st.textContent = files.length ? 'Uploading…' : '';
      try {
        if (side === 'client' && opts.author && opts.author.email && !opts.author.name && window.cbAsk) { const n = ((await cbAsk('Your name, so everyone on the ticket knows who wrote this')) || '').trim(); if (n) { opts.author.name = n; try { localStorage.setItem('cb-myname', n); } catch (_) {} } }
        const up = [];
        for (const f of files) { if (f.size > 25 * 1024 * 1024) throw new Error(f.name + ' is over 25 MB.'); const q = 'kind=upload' + (side === 'designer' ? '&client=' + encodeURIComponent(clientId) : ''); const r = window.cbUploadPhoto ? await cbUploadPhoto(opts.api, f, q) : await call('upload?' + q + '&name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f }); up.push({ name: f.name, url: r.url, type: f.type || '' }); }
        const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m = { clientId, from: side, text, files: up, at: new Date().toISOString(), channel: 'web' }; if (topic) m.topic = topic; if (replyTo) m.reply = replyTo; if (opts.author && opts.author.email) { m.by = opts.author.email; if (opts.author.name) m.byName = opts.author.name; } { const at = [...text.matchAll(/(^|[\s(])@([^\s@<>()]+@[^\s@<>()]+\.[A-Za-z]{2,}|[A-Za-zÀ-ÿ][\wÀ-ÿ'-]*)/g)].map(x => x[2].toLowerCase()), to = [...new Set(people().filter(p => at.includes(p.name.split(' ')[0].toLowerCase()) || (p.email && at.includes(p.email.toLowerCase()))).map(p => p.email || p.name).concat(at.filter(x => x.includes('@'))))]; if (to.length) m.to = to; }
        if (noteMode) { const nid = 'n' + id.slice(1), n = { clientId, topic, kind: noteKind, text, files: up, at: m.at, by: (opts.author || {}).email || '', byName: (opts.author || {}).name || '' };
          await call('docs/tnotes/' + nid, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(n) }); msgs.push({ id: 'n:' + nid, note: true, ...n }); }
        else { const tell = () => { if (m.to && m.to.length) call('mention', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).then((r) => { if (r && r.sent) st.textContent = 'Emailed ' + r.sent + (r.sent > 1 ? ' people' : ' person') + ' you mentioned'; }).catch(() => {}); }, quick = !up.length, row = { id, ...m }, put = () => call('docs/msgs/' + id, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) });
        // words only: they join the conversation right away and send behind it; if that fails they stay, with a way to try again
        if (quick) { row.wait = true; msgs.push(row); replyTo = null; rbar.hidden = true; ta.value = ''; keepDraft(); grow(); paint(); list.scrollTop = list.scrollHeight; btn.disabled = false; ta.focus();
          const go = async () => { try { await put(); delete unsent[id]; msgs = msgs.map(x => x.id === id ? { id, ...m } : x); paint(); keepDraft(); tell(); return true; } catch (x) { unsent[id] = go; if (!ta.value.trim()) try { localStorage.setItem(dk, text); } catch (_) {} // still here if they close the page
            msgs = msgs.map(y => y.id === id && y.wait ? { ...y, wait: true, bad: x.message || 'Not sent' } : y); paint(); return false; } };
          await go(); return; }
        else { await put(); msgs.push(row); } tell(); } replyTo = null; rbar.hidden = true; ta.value = ''; keepDraft(); grow(); files = []; fl.innerHTML = ''; st.textContent = ''; paint(); list.scrollTop = list.scrollHeight;
      } catch (x) { st.textContent = x.message; }
      btn.disabled = false; ta.focus();
    };
    if (team && opts.draft && window.cbWs) attachDraft(opts.draft);
    pull(); timer = setInterval(() => { if (!document.hidden) pull(); }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(); });
    return { stop: () => clearInterval(timer) };
  };
  window.cbThreadCSS = `.mt-b{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;cursor:default;touch-action:manipulation}.mt-b p{-webkit-user-select:none;user-select:none}
.mt-b:focus-visible{outline:2px solid var(--accent,#161616);outline-offset:2px}.mt-flash{animation:mtf 1.2s ease}@keyframes mtf{0%,60%{box-shadow:0 0 0 3px #f2b84b}100%{box-shadow:none}}
.mt-q{all:unset;cursor:pointer;display:grid;gap:1px;font-size:13px;line-height:1.3;padding:6px 9px;border-left:3px solid currentColor;border-radius:6px;background:rgba(127,127,127,.14);opacity:.9;max-width:100%;overflow:hidden;text-overflow:ellipsis}.mt-q b{font-size:12px}
.mt-rx{display:flex;gap:4px;margin-top:-6px}.mt-msg.me .mt-rx{justify-content:flex-end}.mt-rxc{display:inline-flex;align-items:center;gap:3px;height:26px;min-width:26px;padding:0 6px;border-radius:13px;background:var(--bg,#fff);border:1px solid var(--line,#e4e4e4);color:var(--ink,#161616);justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.08)}.mt-rxc svg{width:15px;height:15px}.mt-rxc i{font:700 11px Inter,system-ui,sans-serif;font-style:normal}
.mt-menu{position:fixed;z-index:90;display:grid;gap:6px;justify-items:center;animation:mtm .14s ease}@keyframes mtm{from{opacity:0;transform:scale(.92)}}
.mt-rxbar{display:flex;gap:2px;padding:6px;border-radius:999px;background:var(--bg,#fff);border:1px solid var(--line,#e4e4e4);box-shadow:0 10px 30px rgba(0,0,0,.2)}
.mt-rxbar button{all:unset;cursor:pointer;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:var(--ink,#161616)}.mt-rxbar button svg{width:22px;height:22px}.mt-rxbar button:hover,.mt-rxbar button:focus-visible{background:var(--panel,#f4f4f4)}.mt-rxbar button[aria-pressed=true]{background:var(--ink,#161616);color:var(--bg,#fff)}
.mt-acts{display:flex;border-radius:12px;overflow:hidden;background:var(--bg,#fff);border:1px solid var(--line,#e4e4e4);box-shadow:0 10px 30px rgba(0,0,0,.16)}.mt-acts button,.mt-acts a{all:unset;cursor:pointer;padding:10px 18px;font:600 14px Inter,system-ui,sans-serif;color:var(--ink,#161616)}.mt-acts button+button,.mt-acts a{border-left:1px solid var(--line,#e4e4e4)}.mt-acts :is(button,a):is(:hover,:focus-visible){background:var(--panel,#f4f4f4)}
.mt-drafts button .mt-dp{flex:none;width:48px;height:48px;border-radius:8px;background:var(--panel,#f4f4f4) center/contain no-repeat}.mt-drafts span{min-width:0}.mt-drafts button small span{display:inline}.mt-drafts b{overflow-wrap:anywhere}.mt-att{justify-items:stretch}.mt-again{all:unset;cursor:pointer;text-decoration:underline;text-underline-offset:3px;font-weight:700;padding:6px 4px}.mt-again:focus-visible{outline:2px solid currentColor}.mt-list2{display:grid;min-width:270px;max-width:340px;max-height:70vh;overflow:auto;padding:6px;border-radius:14px;background:var(--bg,#fff);border:1px solid var(--line,#e4e4e4);box-shadow:0 14px 40px rgba(0,0,0,.22)}
.mt-list2 p{margin:8px 10px 2px;font:700 11.5px Inter,system-ui,sans-serif;color:var(--mute,#6b6b6b);text-transform:uppercase;letter-spacing:.04em}.mt-list2 button{all:unset;cursor:pointer;display:flex;gap:10px;align-items:center;padding:9px 10px;border-radius:9px;color:var(--ink,#161616);font:14px Inter,system-ui,sans-serif}.mt-list2 button:hover,.mt-list2 button:focus-visible{background:var(--panel,#f4f4f4)}.mt-list2 span{display:grid}.mt-list2 small{color:var(--mute,#6b6b6b);font-size:12.5px}.mt-list2 svg{width:18px;height:18px}
.mt-mode{display:inline-flex;margin-bottom:8px;border:1px solid var(--line,#e4e4e4);border-radius:999px;overflow:hidden}.mt-mode button{all:unset;cursor:pointer;padding:6px 14px;font:600 13px Inter,system-ui,sans-serif;color:var(--ink,#161616)}.mt-mode button[aria-pressed=true]{background:var(--ink,#161616);color:var(--bg,#fff)}.mt-mode button[data-mode=note][aria-pressed=true]{background:#f2c94c;color:#3d2e00}
.mt-nk{display:inline-flex;gap:4px;margin:0 0 8px 8px;flex-wrap:wrap}.mt-nk button{all:unset;cursor:pointer;padding:5px 11px;border-radius:999px;font:600 12.5px Inter,system-ui,sans-serif;border:1px solid #e0b24a;color:#6b5000}.mt-nk button[aria-pressed=true]{background:#f2c94c;color:#3d2e00}
.mt-noting textarea{background:#fff8dc!important;border-color:#e0b24a!important}.mt-noting .mt-send{background:#e0b24a;color:#3d2e00}
.mt-note{align-self:stretch;max-width:none;justify-items:stretch}.mt-note .mt-b{background:#fff8dc;border:1.5px dashed #e0b24a;border-radius:12px;color:#3d2e00;-webkit-user-select:text;user-select:text}.mt-note .mt-meta{justify-self:end}.mt-nl{font:700 11.5px Inter,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.04em;color:#8a6a00}
.mt-reply{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-bottom:8px;padding:8px 10px;border-left:3px solid var(--accent,#161616);background:var(--panel,#f4f4f4);border-radius:8px;font-size:13.5px}.mt-reply span{display:grid;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.mt-reply button{all:unset;cursor:pointer;font-size:20px;padding:0 6px}
.mt-pdf{display:grid;margin-top:8px;width:min(320px,100%);border-radius:12px;overflow:hidden;border:1px solid var(--line,#e4e4e4);background:var(--bg,#fff);color:var(--ink,#161616)!important;text-decoration:none}.mt-b .mt-pdf img{display:block;width:100%;max-width:none;max-height:none;height:auto;aspect-ratio:16/9;object-fit:cover;margin:0;border-radius:0}.mt-pdf span{display:flex;gap:8px;align-items:center;padding:10px 12px;font-size:13.5px;min-width:0}.mt-pdf b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mt-pdf i{font-style:normal;font-weight:700;white-space:nowrap}
.mt-form{display:inline-flex;align-items:center;gap:6px;margin-top:8px;min-height:40px;padding:8px 14px;border-radius:10px;background:var(--accent,#161616);color:#fff!important;font-weight:600;text-decoration:none}.mt-me .mt-form,.mt-msg.me .mt-form{background:#fff;color:#161616!important}

.mt-list{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;min-height:0}
.mt-day{align-self:center;font-size:12px;color:var(--mute,#6b6b6b);padding:4px 10px;margin:6px 0}
.mt-msg{display:grid;gap:3px;max-width:min(78%,560px);align-self:flex-start}.mt-msg.me{align-self:flex-end;justify-items:end}
.mt-b{background:var(--panel,#f4f4f4);border:1px solid var(--line,#e4e4e4);border-radius:16px 16px 16px 4px;padding:10px 13px;display:grid;gap:8px;overflow-wrap:anywhere}
.mt-msg.me .mt-b{background:var(--accent,#1a1a1a);color:#fff;border-color:transparent;border-radius:16px 16px 4px 16px}.mt-msg.me .mt-b a{color:#fff}
.mt-b p{margin:0;line-height:1.45}.mt-b img{max-width:240px;max-height:240px;border-radius:10px;display:block;object-fit:cover}
.mt-f{display:inline-flex;gap:6px;align-items:center;font-weight:600;font-size:14px}
.mt-sug{display:flex;flex-wrap:wrap;gap:6px;padding:6px 0}.mt-sug[hidden]{display:none}.mt-sug button{all:unset;cursor:pointer;padding:5px 10px;border-radius:999px;border:1px solid var(--line,#ddd);font-size:13px;background:#fff}.mt-sug button:hover,.mt-sug button:focus-visible{background:#f9c4d6}.mt-at{font-weight:700;color:#ba132f}.mt-atme{background:#f9c4d6;color:#161616;border-radius:4px;padding:0 3px}.mt-msg.me .mt-at:not(.mt-atme){color:inherit;text-decoration:underline;text-underline-offset:3px}.mt-who{font-size:12px;font-weight:700;color:var(--mute,#6b6b6b);margin:6px 0 -2px 4px}.mt-av{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;margin-right:7px;vertical-align:middle;background:var(--rose2,#efefef);color:var(--ink,#161616);font:700 10.5px/1 Inter,system-ui,sans-serif;font-style:normal}.mt-meta{font-size:12px;color:var(--mute,#6b6b6b)}.mt-rcpt{font-size:11.5px;color:var(--mute,#6b6b6b);margin-top:-2px}.mt-rcpt b{font-weight:600}.mt-empty{margin:auto;color:var(--mute,#6b6b6b)}
.mt-box{border-top:1px solid var(--line,#e4e4e4);padding:10px 12px}.mt-row{display:flex;gap:8px;align-items:flex-end}
.mt-box textarea{flex:1;font:inherit;color:inherit;background:var(--bg,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:10px 12px;resize:none;max-height:180px;line-height:1.4}
.mt-attach,.mt-send{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;cursor:pointer;border:1px solid var(--line,#e4e4e4);background:var(--bg,#fff);color:inherit}
.mt-send{background:var(--accent,#1a1a1a);color:#fff;border-color:transparent}.mt-send:disabled{opacity:.5}
.mt-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.mt-files{display:flex;gap:6px;flex-wrap:wrap}.mt-files:not(:empty){margin-bottom:8px}.mt-chip{display:inline-flex;gap:6px;align-items:center;font-size:13px;border:1px solid var(--line,#e4e4e4);border-radius:999px;padding:4px 6px 4px 10px}
.mt-chip button{all:unset;cursor:pointer;width:20px;height:20px;display:grid;place-items:center;border-radius:50%}
.mt-st{font-size:13px;color:#b3261e;margin:6px 0 0;min-height:0}.mt-st:empty{display:none}`;
})();
