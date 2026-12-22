/* Video Academy + Script Lab pages. Used by calendar/learn.html (clients) and desk/academy.html (studio).
   cbAcademy({ el, side: 'studio' | 'client', client })   server: worker/academy.js   rules: academy-core.js
   Words are written in English; academy-es.js has the Spanish. Anything a person typed is marked data-noi18n. */
(function () {
  const C = AcademyCore, API = '/calendar/api/academy/';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (s) => (window.cbI18n ? cbI18n.t(s) : s), ES = () => !!window.cbI18n && cbI18n.lang === 'es';
  const L = (v) => (v && ((ES() && v.es) || v.en)) || '';
  const own = (s) => `<span data-noi18n>${esc(s)}</span>`;
  const day = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const big = (n) => (n == null ? null : Number(n).toLocaleString());
  const opt = (v, n, cur, mine) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}${mine ? ' data-noi18n' : ''}>${esc(n)}</option>`;
  async function api(path, o) {
    const r = await fetch(API + path, o && o.body ? { ...o, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o.body) } : o);
    const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong. Try again.'), { status: r.status }); return d;
  }
  const post = (p, body) => api(p, { method: 'POST', body }), del = (p, id) => api(p + '?id=' + encodeURIComponent(id), { method: 'DELETE' });
  const sure = (m, ok) => (window.cbConfirm ? cbConfirm(T(m), { ok: T(ok || 'Delete'), danger: true }) : Promise.resolve(confirm(m)));

  window.cbAcademy = async function ({ el, side, client }) {
    const studio = side === 'studio', $ = (s, r = el) => r.querySelector(s), $$ = (s, r = el) => [...r.querySelectorAll(s)];
    let S = null, cid = client || '', cur = null, dirty = false, saving = null, timer = 0, stopPlayer = null, people = null, book = null;
    const TABS = studio ? [['lab', 'Script Lab'], ['tests', 'Tests'], ['courses', 'Courses'], ['playbook', 'Playbook']] : [['courses', 'Lessons'], ['lab', 'Script Lab'], ['tests', 'Tests']];
    el.classList.add('ac');
    el.innerHTML = `<div class="ac-top"><nav class="ac-tabs" aria-label="Sections">${TABS.map(([k, n]) => `<a href="#${k}" data-tab="${k}">${n}</a>`).join('')}</nav><label class="ac-who" hidden>Client <select data-who></select></label></div><div class="ac-msg" role="status" aria-live="polite" hidden></div><div data-body><p class="ac-mute">Loading…</p></div>`;
    const body = $('[data-body]'), msgEl = $('.ac-msg'); let msgT;
    const say = (m, bad) => { msgEl.textContent = T(m); msgEl.classList.toggle('bad', !!bad); msgEl.hidden = !m; clearTimeout(msgT); if (m) msgT = setTimeout(() => { msgEl.hidden = true; }, bad ? 9000 : 4000); };
    const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { say(e.message, true); } };
    /* one click listener for every [data-a] button: the handlers for the open view */
    let acts = {}; body.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && acts[b.dataset.a]) guard(acts[b.dataset.a])(b, e); });

    const lessons = () => S.courses.flatMap((c) => c.lessons), scriptOf = (id) => (S.scripts || []).find((s) => s.id === id), reelOf = (id) => (S.reels || []).find((r) => r.id === id);
    const running = () => (S.tests || []).find((t) => t.status === 'running');
    const nameOf = (id) => ((S.clients || []).find((c) => c.id === id) || {}).name || '';
    async function load() {
      S = await api('state' + (cid ? '?client=' + encodeURIComponent(cid) : '')); if (S.client) cid = S.client;
      const who = $('.ac-who'), sel = $('[data-who]'); who.hidden = !(S.clients.length > 1 || (studio && S.clients.length));
      sel.innerHTML = (studio && !cid ? opt('', T('Choose a client'), '') : '') + S.clients.map((c) => opt(c.id, c.name, cid, true)).join('');
    }
    $('[data-who]').onchange = guard(async (e) => { const v = e.target.value; await flush(); cid = v; const u = new URL(location); u.searchParams.set('client', cid); history.replaceState(0, '', u); cur = null; await load(); if (/^#lab\//.test(location.hash)) location.hash = '#lab'; else route(); });

    function route() {
      if (stopPlayer) { stopPlayer(); stopPlayer = null; }
      const [tab0, id] = location.hash.slice(1).split('/'), tab = TABS.some((t) => t[0] === tab0) ? tab0 : TABS[0][0]; acts = {};
      $$('[data-tab]').forEach((a) => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      if ((tab === 'lab' || tab === 'tests') && !cid) { body.innerHTML = '<p class="ac-mute">Choose a client above to see their scripts and reels.</p>'; return; }
      ({ lab: () => (id ? labOne(id) : labList()), tests: testsView, courses: () => (id ? lessonView(id) : coursesView()), playbook: () => playbookView(id) })[tab]();
    }
    addEventListener('hashchange', guard(async () => { await flush(); route(); scrollTo(0, 0); }));
    addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

    /* ---------- Script Lab: list ---------- */
    const noteText = () => { const n = S.sync && S.sync.note; if (!n) return 'Reel numbers haven’t been fetched yet.'; if (n === 'not-connected') return 'Instagram isn’t connected for this account. Connect it in Settings to see reel numbers.';
      if (n === 'no-permission') return 'Instagram didn’t allow reading insights. Reconnect it in Settings and approve insights.'; if (/^error/.test(n)) return 'Instagram couldn’t be reached last time. Try again in a while.'; return ''; };
    function labList() {
      const free = S.reels.filter((r) => !S.scripts.some((s) => s.reel === r.id)), n = noteText();
      body.innerHTML = `<section class="ac-card"><h2>New script</h2><p class="ac-mute">Paste a script. It’s split into beats with start times, and you can change everything after.</p>
          <label class="ac-f">Name<input data-n maxlength="120" placeholder="Reel about…"></label><label class="ac-f">Script<textarea data-s rows="6" placeholder="Paste or write your script here"></textarea></label>
          <button class="ac-b pri" data-a="make">Split into beats</button></section>
        <section><h2>Scripts</h2>${S.scripts.length ? `<div class="ac-list">${S.scripts.map((s) => { const r = reelOf(s.reel); return `<a class="ac-item" href="#lab/${s.id}">${thumb(r)}<span class="t"><b data-noi18n>${esc(s.title)}</b><small>${r ? `<span>Linked to a reel</span> · ${esc(day(r.posted))}` : '<span>No reel linked yet</span>'}</small></span></a>`; }).join('')}</div>` : '<p class="ac-mute">No scripts yet.</p>'}</section>
        <section><div class="ac-row"><h2>Reels from Instagram</h2><button class="ac-b" data-a="sync">Refresh numbers</button></div>${n ? `<p class="ac-mute">${n}</p>` : `<p class="ac-mute"><span>Last refreshed</span> ${esc(day(S.sync.at))}. <span>Instagram’s numbers can be up to 48 hours late.</span></p>`}
          ${S.reels.length ? `<div class="ac-list">${(free.length ? free : []).slice(0, 30).map((r) => `<div class="ac-item">${thumb(r)}<span class="t"><b data-noi18n>${esc(r.caption || day(r.posted))}</b><small>${esc(day(r.posted))}${r.metrics.views != null ? ` · ${big(r.metrics.views)} <span>views</span>` : ''}</small></span><button class="ac-b sm" data-a="from" data-id="${esc(r.id)}">Add its script</button></div>`).join('') || '<p class="ac-mute">Every reel has a script.</p>'}</div>` : ''}</section>`;
      wireThumbs();
      const create = async (d) => { const s = await post('script', { client: cid, ...d }); S.scripts.unshift(s); location.hash = '#lab/' + s.id; };
      acts = {
        make: async () => { const text = $('[data-s]').value.trim(); if (!text) return say('Paste a script first', true); await create({ title: $('[data-n]').value.trim() || text.split(/\s+/).slice(0, 6).join(' '), script: text, beats: C.splitScript(text) }); },
        from: async (b) => { const r = reelOf(b.dataset.id); await create({ title: (r.caption || day(r.posted)).split('\n')[0].slice(0, 80), script: '', beats: [], reel: r.id }); },
        sync: async (b) => { b.disabled = true; b.textContent = T('Refreshing…'); try { const r = await post('sync', { client: cid }); await load(); route(); say(r.note === 'recent' ? 'Already refreshed a few minutes ago' : r.note === 'ok' ? 'Numbers refreshed' : noteText(), r.note !== 'ok' && r.note !== 'recent'); } finally { b.disabled = false; } },
      };
    }
    const thumb = (r) => (r && r.thumb ? `<img class="ac-th" src="${esc(r.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="ac-th" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M10 9l5 3-5 3z"/></svg></span>');
    const wireThumbs = () => $$('img.ac-th').forEach((i) => { i.onerror = () => { i.style.visibility = 'hidden'; }; }); // Instagram's picture links expire

    /* ---------- saving: by itself, one save at a time ---------- */
    function changed() { dirty = true; mark('Saving…'); clearTimeout(timer); timer = setTimeout(() => flush().catch(() => {}), 900); }
    const mark = (m, bad) => { const s = $('[data-st]'); if (s) { s.textContent = T(m); s.classList.toggle('bad', !!bad); } };
    async function flush() {
      clearTimeout(timer); if (saving) await saving.catch(() => {}); if (!dirty || !cur) return; dirty = false; const s = cur;
      saving = post('script', { client: s.client, id: s.id, updated: s.updated, title: s.title, script: s.script, length: s.length, beats: s.beats, drops: s.drops, reel: s.reel });
      try { const r = await saving; s.updated = r.updated; if (s.reel) S.scripts.forEach((x) => { if (x !== s && x.reel === s.reel) x.reel = ''; }); mark(dirty ? 'Saving…' : 'Saved'); }
      catch (e) { dirty = e.status !== 409 && e.status !== 404; mark('Not saved', true); say(e.message, true); throw e; } finally { saving = null; }
    }

    /* ---------- Script Lab: one script ---------- */
    function labOne(id) {
      cur = scriptOf(id); if (!cur) { body.innerHTML = '<p class="ac-mute">This script isn’t here anymore.</p><p><a class="ac-b" href="#lab">All scripts</a></p>'; return; }
      const s = cur, t = running(), offer = t && !t.to && t.from !== s.id;
      body.innerHTML = `<div class="ac-row"><a class="ac-back" href="#lab">All scripts</a><span class="ac-mute" data-st role="status"></span></div>
        ${offer ? `<div class="ac-note"><span><span>You’re testing one change:</span> <b>${C.changeOf(t.change).n}</b>. <span>Is this the reel where you try it?</span></span><button class="ac-b sm" data-a="useTest">Yes, compare this one</button></div>` : ''}
        <section class="ac-card"><div class="ac-g3"><label class="ac-f wide">Name<input data-k="title" maxlength="120" value="${esc(s.title)}"></label>
          <label class="ac-f">Length of the video<input data-k="length" inputmode="decimal" placeholder="0:30" value="${s.length ? C.clock(s.length) : ''}"></label>
          <label class="ac-f">Reel on Instagram<select data-k="reel">${opt('', T('Not posted or not linked'), s.reel)}${S.reels.map((r) => opt(r.id, day(r.posted) + ' · ' + (r.caption || '').split('\n')[0].slice(0, 50), s.reel, true)).join('')}</select></label></div>
          <details${s.beats.length ? '' : ' open'}><summary>Full script</summary><textarea data-k="script" rows="7" aria-label="Full script" placeholder="Paste or write your script here">${esc(s.script)}</textarea><button class="ac-b" data-a="split">Split into beats</button></details></section>
        <section><div class="ac-row"><h2>Beats</h2><div class="ac-acts"><button class="ac-b sm" data-a="times">Estimate times</button><button class="ac-b sm" data-a="add">Add a beat</button></div></div><div data-beats></div><div data-checks></div></section>
        <section class="ac-card"><h2>Where people left</h2><div data-tiles></div><div data-graph></div>
          <p class="ac-mute">Instagram doesn’t share its watch graph with other tools. Open the reel’s insights in the Instagram app, play the video here and tap when the graph drops.</p>
          <div class="ac-play"><div data-media></div><div class="ac-acts">${s.reel ? '<button class="ac-b" data-a="ig">Load from Instagram</button>' : ''}<label class="ac-b">Choose the video file<input type="file" accept="video/*" data-file class="ac-vh"></label></div>
            <p class="ac-mute">The file stays on this device. With no video, the button below starts a timer you can follow along with.</p>
            <div class="ac-tap"><button class="ac-b" data-a="play">Start</button><output data-now>0:00</output><button class="ac-b pri big" data-a="tap">It drops here</button></div></div>
          <div data-drops></div></section>
        <section class="ac-card" data-next></section>
        <p><button class="ac-b del" data-a="rm">Delete this script</button></p>`;

      const beats = () => { $('[data-beats]').innerHTML = s.beats.map((b, i) => { const d = C.beatOf(b.k); return `<div class="ac-beat" data-i="${i}"><div class="h"><span class="n">${i + 1}</span><label>Beat<select data-b="k">${C.BEATS.map((x) => opt(x.k, T(x.n), b.k)).join('')}</select></label><label>Link<select data-b="link">${C.LINKS.map((x) => opt(x, T(x), b.link)).join('')}</select></label><label>Starts at<input data-b="t" inputmode="decimal" value="${C.clock(b.t)}"></label><button class="ac-x" data-a="cut" data-i="${i}" aria-label="Remove this beat" title="Remove this beat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
          <textarea data-b="text" rows="2" aria-label="Words in this beat">${esc(b.text)}</textarea><small class="ac-mute">${d.tip}</small></div>`; }).join('') || '<p class="ac-mute">No beats yet. Paste the script above and split it, or add beats one by one.</p>'; };
      const checks = () => { const c = C.checks(s.beats); $('[data-checks]').innerHTML = s.beats.length ? `<div class="ac-chk"><p><span>Spoken time, about</span> <b>${C.clock(C.speakTime(s.beats))}</b></p>${c.length ? `<ul>${c.map((x) => `<li>${x}</li>`).join('')}</ul>` : '<p>The structure looks complete.</p>'}</div>` : ''; };
      const tiles = () => { const r = reelOf(s.reel), m = (r && r.metrics) || {}, na = `<span class="na">${T('Not available')}</span>`, share = m.avg != null && s.length ? Math.round(m.avg / s.length * 100) : null;
        $('[data-tiles]').innerHTML = r ? `<dl class="ac-tiles">${[['Views', big(m.views)], ['Average watch time', m.avg != null ? C.clock(m.avg) + (share != null ? ` <small>${share}%</small>` : '') : null], ['Saves', big(m.saves)], ['Shares', big(m.shares)], ['Left in the first 3 seconds', m.skip != null ? Math.round(m.skip * 10) / 10 + '%' : null]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v ?? na}</dd></div>`).join('')}</dl>` : '<p class="ac-mute">Link this script to its reel to see views, watch time, saves and shares.</p>'; };
      const drops = () => { $('[data-drops]').innerHTML = s.drops.length ? `<table class="ac-tb"><caption>Drops you marked. Add the percentage shown in Instagram to draw the line.</caption><thead><tr><th scope="col">Time</th><th scope="col">Still watching</th><th scope="col">Beat</th><th></th></tr></thead><tbody>${s.drops.map((d, i) => { const b = C.beatAt(s.beats, d.t); return `<tr data-d="${i}"><td><input data-p="t" inputmode="decimal" aria-label="Time" value="${C.clock(d.t)}"></td><td><span class="pc"><input data-p="pct" inputmode="decimal" aria-label="Still watching, percent" value="${d.pct ?? ''}">%</span></td><td>${b ? T(C.beatOf(b.k).n) : ''}</td><td><button class="ac-x" data-a="undrop" data-i="${i}" aria-label="Remove this drop" title="Remove this drop"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></td></tr>`; }).join('')}</tbody></table>` : ''; };
      const graph = () => drawGraph($('[data-graph]'), s, reelOf(s.reel));
      const next = () => { const d = C.biggestDrop(s, reelOf(s.reel)), run = running(), sug = d && d.beat ? (C.CHANGES.find((c) => c.beat === d.beat.k) || {}).k : '', les = lessons().find((l) => l.id === (C.changeOf(sug) || {}).lesson);
        $('[data-next]').innerHTML = `<h2>Test one thing next post</h2>${d && d.beat ? `<p><span>The biggest drop is in</span> <b>${C.beatOf(d.beat.k).n}</b> (${C.clock(d.t)}). ${les ? `<a href="#courses/${les.id}">Open the lesson about this</a>` : ''}</p>` : ''}
          ${run ? `<p class="ac-mute"><span>You already have a test running:</span> <b>${C.changeOf(run.change).n}</b>. <a href="#tests">See your tests</a></p>` : `<p class="ac-mute">Pick one change for the next reel and keep the rest the same. Then you’ll know what helped.</p><label class="ac-f">The one change<select data-ch>${C.CHANGES.map((c) => opt(c.k, T(c.n), sug)).join('')}</select></label><label class="ac-f">How will you change it?<input data-note maxlength="500" placeholder="Start with the finished cake"></label><button class="ac-b pri" data-a="startTest">Start this test</button>`}`; };
      const refresh = () => { checks(); tiles(); graph(); next(); };
      beats(); drops(); refresh();
      const ro = new ResizeObserver(() => { const g = $('[data-graph]'); if (g && +g.dataset.w !== g.clientWidth) graph(); }); ro.observe($('[data-graph]'));

      /* the video, or a plain timer */
      let vid = null, t0 = 0, held = 0, tick = 0, objUrl = '';
      const at = () => (vid ? vid.currentTime : held + (t0 ? (performance.now() - t0) / 1000 : 0)), playing = () => (vid ? !vid.paused : !!t0);
      const paint = () => { const o = $('[data-now]'), p = $('[data-a=play]'); if (!o) return; o.textContent = C.clock(Math.floor(at() * 10) / 10); p.textContent = T(playing() ? 'Pause' : 'Start'); if (!vid && t0 && s.length && at() >= s.length) { held = 0; t0 = 0; p.textContent = T('Start'); } };
      tick = setInterval(paint, 100);
      const setVideo = (src) => { if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = ''; } if (/^blob:/.test(src)) objUrl = src; t0 = held = 0; $('[data-media]').innerHTML = '<video controls playsinline preload="metadata"></video>'; vid = $('[data-media] video'); vid.src = src;
        vid.onloadedmetadata = () => { if (Number.isFinite(vid.duration) && !s.length) { s.length = Math.round(vid.duration * 10) / 10; $('[data-k=length]').value = C.clock(s.length); changed(); refresh(); } }; vid.onerror = () => { vid = null; $('[data-media]').innerHTML = ''; say('This video couldn’t be played here', true); }; };
      stopPlayer = () => { clearInterval(tick); ro.disconnect(); if (objUrl) URL.revokeObjectURL(objUrl); };
      $('[data-file]').onchange = (e) => { const f = e.target.files[0]; if (f) setVideo(URL.createObjectURL(f)); };

      $$('[data-k]').forEach((x) => { x.oninput = () => { const k = x.dataset.k; if (k === 'length') { const v = C.parseClock(x.value); x.setAttribute('aria-invalid', x.value.trim() && v === null ? 'true' : 'false'); if (x.value.trim() && v === null) return; s.length = v || null; } else s[k] = x.value; changed(); if (k === 'length' || k === 'reel') refresh(); }; });
      $('[data-beats]').addEventListener('input', (e) => { const f = e.target.dataset.b; if (!f) return; const b = s.beats[+e.target.closest('[data-i]').dataset.i]; if (f === 't') { const v = C.parseClock(e.target.value); e.target.setAttribute('aria-invalid', v === null ? 'true' : 'false'); if (v === null) return; b.t = v; } else b[f] = e.target.value; if (f === 'k') b.link = C.beatOf(b.k).link; changed(); refresh(); if (f !== 'text') drops(); });
      $('[data-beats]').addEventListener('change', (e) => { if (['t', 'k'].includes(e.target.dataset.b)) { s.beats = C.sorted(s.beats); beats(); refresh(); drops(); } });
      $('[data-drops]').addEventListener('change', (e) => { const f = e.target.dataset.p; if (!f) return; const d = s.drops[+e.target.closest('[data-d]').dataset.d]; if (f === 't') { const v = C.parseClock(e.target.value); if (v !== null) d.t = v; } else { const v = C.num(e.target.value.replace('%', '').replace(',', '.')); d.pct = v === null ? null : Math.min(200, Math.max(0, v)); } s.drops.sort((a, b) => a.t - b.t); changed(); drops(); graph(); next(); });
      acts = {
        split: async () => { if (!s.script.trim()) return say('Paste a script first', true); if (s.beats.some((b) => b.text) && !(await sure('Replace the beats you have with a new split?', 'Replace'))) return; s.beats = C.splitScript(s.script); if (s.length) s.beats = C.retime(s.beats, s.length); changed(); beats(); drops(); refresh(); },
        times: () => { s.beats = C.retime(s.beats, s.length); changed(); beats(); drops(); refresh(); },
        add: () => { const last = s.beats[s.beats.length - 1], k = C.BEATS[Math.min(C.BEATS.length - 1, last ? C.BEATS.findIndex((b) => b.k === last.k) + 1 : 0)]; s.beats.push({ k: k.k, link: k.link, text: '', t: last ? Math.round((last.t + 3) * 10) / 10 : 0 }); changed(); beats(); refresh(); const ta = $$('[data-b=text]').pop(); if (ta) ta.focus(); },
        cut: (b) => { s.beats.splice(+b.dataset.i, 1); changed(); beats(); drops(); refresh(); },
        play: () => { if (vid) { if (vid.paused) vid.play(); else vid.pause(); } else if (t0) { held = at(); t0 = 0; } else t0 = performance.now(); paint(); },
        tap: () => { const v = Math.round(at() * 10) / 10; if (!v) return say('Press Start first, then tap when the graph drops', true); s.drops.push({ t: v, pct: null }); s.drops.sort((a, b) => a.t - b.t); changed(); drops(); graph(); next(); },
        undrop: (b) => { s.drops.splice(+b.dataset.i, 1); changed(); drops(); graph(); next(); },
        ig: async (b) => { b.disabled = true; try { setVideo((await api('video?id=' + encodeURIComponent(s.reel))).url); } finally { b.disabled = false; } },
        startTest: async () => { await flush(); const r = await post('test', { client: cid, from: s.id, change: $('[data-ch]').value, note: $('[data-note]').value }); S.tests.unshift(r); location.hash = '#tests'; },
        useTest: async () => { await flush(); Object.assign(t, await post('test', { id: t.id, to: s.id })); location.hash = '#tests'; },
        rm: async () => { if (!(await sure('Delete this script and its marks? This can’t be undone.'))) return; clearTimeout(timer); if (saving) await saving.catch(() => {}); dirty = false; await del('script', s.id); S.scripts = S.scripts.filter((x) => x !== s); cur = null; location.hash = '#lab'; },
      };
    }

    /* The line: one series, so no legend. Bands are the script's beats; the one with the biggest drop is tinted and named. */
    function drawGraph(box, s, reel) {
      const W = Math.max(280, box.clientWidth || 640), H = 250, l = 38, r = 8, top = 30, bot = 24; box.dataset.w = box.clientWidth;
      const pts = C.points(s, reel), avg = C.num(reel && reel.metrics && reel.metrics.avg), D = C.biggestDrop(s, reel), bs = s.beats;
      const end = s.length || Math.max(5, ...bs.map((b) => b.t + 3), ...s.drops.map((d) => d.t + 1), avg || 0), X = (t) => l + Math.min(1, t / end) * (W - l - r), ymax = Math.max(100, ...pts.map((p) => p.pct)), Y = (p) => top + (1 - p / ymax) * (H - top - bot);
      if (!bs.length && !pts.length && !s.drops.length) { box.innerHTML = ''; return; }
      const hot = D && D.beat, bands = bs.map((b, i) => { const x = X(b.t), w = Math.max(0, X(i + 1 < bs.length ? bs[i + 1].t : end) - x), n = T(C.beatOf(b.k).n), fits = w > n.length * 6.6 + 8, h = b === hot; return `<rect x="${x}" y="${top}" width="${Math.max(0, w - 2)}" height="${H - top - bot}" class="bd${h ? ' hot' : ''}"/>${w > 12 ? `<text x="${x + 4}" y="${top - 9}" class="bl${h ? ' hot' : ''}">${esc(fits ? n : i + 1)}</text>` : ''}`; }).join('');
      const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((x) => end / x <= W / 60) || 900; let ax = ''; for (let t = 0; t <= end; t += step) ax += `<text x="${X(t)}" y="${H - 6}" class="ax" text-anchor="${!t ? 'start' : X(t) > W - 16 ? 'end' : 'middle'}">${C.clock(t)}</text>`;
      const line = pts.length > 1 ? `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + X(p.t) + ' ' + Y(p.pct)).join('')}" class="ln"/>` : '';
      const sum = D && D.beat ? `${T('Biggest drop')}: ${T(C.beatOf(D.beat.k).n)}, ${C.clock(D.t)}${D.size ? `, −${D.size}%` : ''}` : '';
      box.innerHTML = `<figure class="ac-fig">${sum ? `<p class="ac-hot">${esc(sum)}</p>` : ''}<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T('Viewers still watching, with the script’s beats behind') + (sum ? '. ' + sum : ''))}">${bands}
        ${[0, 50, 100].map((p) => `<line x1="${l}" x2="${W - r}" y1="${Y(p)}" y2="${Y(p)}" class="gr"/><text x="${l - 6}" y="${Y(p) + 4}" class="ax" text-anchor="end">${p}%</text>`).join('')}${ax}
        ${s.drops.filter((d) => d.pct === null).map((d) => `<line x1="${X(d.t)}" x2="${X(d.t)}" y1="${top}" y2="${H - bot}" class="mk"/>`).join('')}
        ${avg != null && avg <= end ? `<line x1="${X(avg)}" x2="${X(avg)}" y1="${top}" y2="${H - bot}" class="av"/><text x="${X(avg) + (X(avg) > W * .6 ? -5 : 5)}" y="${H - bot - 7}" class="ax" text-anchor="${X(avg) > W * .6 ? 'end' : 'start'}">${esc(T('Average'))} ${C.clock(avg)}</text>` : ''}
        ${line}${pts.map((p) => `<circle cx="${X(p.t)}" cy="${Y(p.pct)}" r="4.5" class="pt${p.src === 'tap' ? '' : ' api'}"/>`).join('')}<line class="cx" y1="${top}" y2="${H - bot}" visibility="hidden"/></svg><div class="ac-tip" hidden></div>
        <figcaption class="ac-mute">${T(pts.length ? 'The line joins only the points we know: the ones you marked and Instagram’s 3-second skip rate.' : 'Mark the drops to draw the line.')}</figcaption></figure>`;
      const svg = $('svg', box), tip = $('.ac-tip', box), cx = $('.cx', box);
      svg.onpointermove = (e) => { const R = svg.getBoundingClientRect(), t = Math.max(0, Math.min(end, (e.clientX - R.left - l) / (W - l - r) * end)), b = C.beatAt(bs, t), p = pts.filter((q) => Math.abs(X(q.t) - X(t)) < 14).sort((a, z) => Math.abs(a.t - t) - Math.abs(z.t - t))[0], tt = p ? p.t : t;
        cx.setAttribute('x1', X(tt)); cx.setAttribute('x2', X(tt)); cx.setAttribute('visibility', 'visible'); tip.hidden = false; tip.innerHTML = `<b>${p ? Math.round(p.pct * 10) / 10 + '% ' + esc(T('still watching')) : C.clock(tt)}</b>${p ? `<span>${C.clock(tt)}</span>` : ''}${b ? `<span>${esc(T(C.beatOf(b.k).n))}</span><span data-noi18n class="q">${esc(b.text.slice(0, 90))}</span>` : ''}`;
        tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, X(tt) + 10 + tip.offsetWidth > W ? X(tt) - tip.offsetWidth - 10 : X(tt) + 10)) + 'px'; };
      svg.onpointerleave = () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); };
    }

    /* ---------- tests ---------- */
    const RES = { better: 'Better', same: 'About the same', worse: 'Worse' };
    const cells = (m) => [m.avg != null ? C.clock(m.avg) + (m.pct != null ? ` (${m.pct}%)` : '') : '–', m.skip != null ? Math.round(m.skip * 10) / 10 + '%' : '–', m.drop ? C.clock(m.drop.t) + (m.drop.beat ? ' · ' + T(C.beatOf(m.drop.beat).n) : '') + (m.drop.size ? ` · −${m.drop.size}%` : '') : '–'];
    const cmp = (a, b, na, nb) => `<div class="ac-scroll"><table class="ac-tb"><thead><tr><td></td><th scope="col">Average watch time</th><th scope="col">Left in the first 3 seconds</th><th scope="col">Biggest drop</th></tr></thead><tbody>${[[na, a], [nb, b]].map(([n, m]) => `<tr><th scope="row" data-noi18n>${esc(n)}</th>${cells(m).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    function testsView() {
      const t = running(), done = S.tests.filter((x) => x.status === 'done'); let live = '';
      if (t) { const a = scriptOf(t.from), b = scriptOf(t.to), ra = a && reelOf(a.reel), rb = b && reelOf(b.reel), ma = a && C.measure(a, ra), mb = b && C.measure(b, rb), o = ma && mb ? C.compare(ma, mb) : null, early = rb && Date.now() - rb.posted < 3 * 864e5;
        live = `<section class="ac-card"><h2>Running now</h2><p class="ac-big">${C.changeOf(t.change).n}</p>${t.note ? `<p data-noi18n>${esc(t.note)}</p>` : ''}<p class="ac-mute"><span>Chosen after</span> ${own(a ? a.title : '–')}</p>
          <label class="ac-f">The reel where you tried it<select data-to>${opt('', T('Not made yet'), t.to)}${S.scripts.filter((s) => s.id !== t.from).map((s) => opt(s.id, s.title, t.to, true)).join('')}</select></label>
          ${o ? cmp(ma, mb, a.title, b.title) + (o.result === 'waiting' ? '<p class="ac-mute">There aren’t enough numbers yet. Link both scripts to their reels, or mark the drops on both.</p>' : `<p><span>So far:</span> ${pill(o)}</p>${early ? '<p class="ac-mute">This reel is less than 3 days old. Its numbers will still change.</p>' : ''}`) : '<p class="ac-mute">Once the next reel has a script here, choose it above to compare.</p>'}
          <div class="ac-acts">${o && o.result !== 'waiting' ? '<button class="ac-b pri" data-a="finish">Finish and keep the result</button>' : ''}<button class="ac-b del" data-a="drop" data-id="${t.id}">Cancel this test</button></div></section>`; }
      body.innerHTML = (live || '<section class="ac-card"><h2>Test one thing next post</h2><p class="ac-mute">Open a script whose reel is posted, look at where people left, and pick the one thing to change next time.</p><a class="ac-b pri" href="#lab">Open Script Lab</a></section>')
        + `<section><h2>History</h2>${done.length ? done.map((x) => `<article class="ac-card"><div class="ac-row"><h3>${C.changeOf(x.change).n}</h3>${pill(x.outcome)}</div>${x.note ? `<p data-noi18n>${esc(x.note)}</p>` : ''}${cmp(x.before, x.after, x.titles.from, x.titles.to)}<div class="ac-row"><small class="ac-mute">${esc(day(x.finished))}</small>${studio ? `<button class="ac-b sm del" data-a="drop" data-id="${x.id}">Delete</button>` : ''}</div></article>`).join('') + '<p class="ac-mute">Two reels are never identical, so treat one result as a hint. If it works again, trust it more.</p>' : '<p class="ac-mute">No finished tests yet.</p>'}</section>`;
      const to = $('[data-to]'); if (to) to.onchange = guard(async () => { Object.assign(t, await post('test', { id: t.id, to: to.value })); route(); });
      acts = {
        finish: async () => { Object.assign(t, await post('test', { id: t.id, finish: true })); book = null; route(); say(t.outcome.result === 'better' ? 'It helped. Saved as a proven pattern.' : 'Result saved'); },
        drop: async (b) => { if (!(await sure('Delete this test? This can’t be undone.'))) return; await del('test', b.dataset.id); S.tests = S.tests.filter((x) => x.id !== b.dataset.id); book = null; route(); },
      };
    }
    const pill = (o) => `<span class="ac-pill ${o.result}">${ICON[o.result]}<span>${RES[o.result]}</span>${o.change != null ? ` ${o.change > 0 ? '+' : ''}${o.change}%` : ''}</span>`;
    const ICON = { better: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', worse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>', same: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg>' };

    /* ---------- lessons ---------- */
    const rich = (s) => String(s || '').trim().split(/\n{2,}/).map((p) => { let out = '', li = [], tx = []; const end = () => { if (tx.length) out += `<p>${tx.map(esc).join('<br>')}</p>`; if (li.length) out += `<ul>${li.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`; li = []; tx = []; };
      for (const l of p.split('\n')) { if (/^## /.test(l)) { end(); out += `<h3>${esc(l.slice(3))}</h3>`; } else if (/^- /.test(l)) { if (tx.length) end(); li.push(l.slice(2)); } else { if (li.length) end(); tx.push(l); } } end(); return out; }).join('');
    const mins = (n) => `${n} min`;
    async function getPeople(f) { if (!people || f) people = await api('people'); return people; }
    const coursesView = guard(async () => {
      if (studio) await getPeople(); if (!/^#?(courses)?$/.test(location.hash) && location.hash !== '#courses') return;
      const all = lessons(), done = all.filter((l) => S.progress[l.id]).length, as = new Set(S.assigned || []), admin = S.role === 'admin';
      const mineP = studio && cid ? people.progress.filter((p) => p.client_id === cid) : [], got = all.filter((l) => l.def || as.has(l.id));
      body.innerHTML = `${all.length ? `<section class="ac-card"><div class="ac-row"><b><span>Your progress</span>: ${done} / ${all.length}</b></div><div class="ac-bar" role="progressbar" aria-label="Your progress" aria-valuemin="0" aria-valuemax="${all.length}" aria-valuenow="${done}"><i style="width:${done / all.length * 100}%"></i></div></section>` : '<p class="ac-mute">No lessons yet. Your designer will add them here.</p>'}
        ${studio && cid ? `<section class="ac-card"><h2>${own(nameOf(cid))}</h2><p>Lessons they can open: ${got.filter((l) => l.status === 'ready').length}${got.some((l) => l.status !== 'ready') ? `, ${got.filter((l) => l.status !== 'ready').length} assigned but still a draft (hidden from them)` : ''}.</p>
          ${mineP.length ? `<ul class="ac-ul">${[...new Set(mineP.map((p) => p.who))].map((w) => `<li>${esc(w)}: ${mineP.filter((p) => p.who === w).length} finished, last on ${esc(day(Math.max(...mineP.filter((p) => p.who === w).map((p) => p.at))))}</li>`).join('')}</ul>` : '<p class="ac-mute">Nobody there has finished a lesson yet.</p>'}</section>` : ''}
        ${studio && admin && people.progress.some((p) => !p.client_id && !(p.who in {})) ? `<details class="ac-card"><summary>Studio team progress</summary><ul class="ac-ul">${[...new Set(people.progress.filter((p) => !p.client_id).map((p) => p.who))].map((w) => `<li>${esc(w)}: ${people.progress.filter((p) => !p.client_id && p.who === w).length} / ${all.length}</li>`).join('')}</ul></details>` : ''}
        ${S.courses.map((c, n) => `<section class="ac-course"><div class="ac-row"><div><h2><span data-noi18n>${n + 1}. ${esc(L(c.title))}</span></h2><p class="ac-mute" data-noi18n>${esc(L(c.about))}</p></div>${studio ? `<div class="ac-acts">${cid ? `<button class="ac-b sm" data-a="giveAll" data-c="${c.id}">Assign course</button>` : ''}${admin ? `<button class="ac-b sm" data-a="new" data-c="${c.id}">Add a lesson</button>` : ''}</div>` : ''}</div>
          <div class="ac-list">${c.lessons.map((l) => `<div class="ac-item"><a class="t" href="#courses/${l.id}"><b data-noi18n>${esc(L(l.title))}</b><small>${mins(l.mins)}${l.video ? ' · <span>Video</span>' : ''}${S.progress[l.id] ? ' · <span>Finished</span>' : ''}</small></a>${studio ? `<span class="ac-pill ${l.status === 'ready' ? 'better' : ''}">${l.status === 'ready' ? 'Approved' : 'Draft'}</span>${l.def ? '<span class="ac-pill">Every client</span>' : cid ? `<label class="ac-ck"><input type="checkbox" data-give="${l.id}"${as.has(l.id) ? ' checked' : ''}> Assigned</label>` : ''}` : S.progress[l.id] ? `<span class="ac-pill better">${CHECK}<span>Finished</span></span>` : ''}</div>`).join('')}</div></section>`).join('')}`;
      const give = async (ids, on) => { await post('assign', { client: cid, lessons: ids, on }); const set = new Set(S.assigned); ids.forEach((i) => (on ? set.add(i) : set.delete(i))); S.assigned = [...set]; await coursesView(); say('Saved'); };
      $$('[data-give]').forEach((x) => { x.onchange = guard(() => give([x.dataset.give], x.checked).catch((e) => { x.checked = !x.checked; throw e; })); });
      acts = { giveAll: (b) => give(S.courses.find((c) => c.id === b.dataset.c).lessons.filter((l) => !l.def).map((l) => l.id), true), new: (b) => editLesson({ course: b.dataset.c, title: {}, body: {}, practice: {}, mins: 3, status: 'draft' }) };
    });
    const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    function lessonView(id) {
      const all = lessons(), i = all.findIndex((l) => l.id === id), l = all[i]; if (!l) { body.innerHTML = '<p class="ac-mute">This lesson isn’t here anymore.</p><p><a class="ac-b" href="#courses">All lessons</a></p>'; return; }
      const nx = all[i + 1], fin = !!S.progress[id];
      body.innerHTML = `<div class="ac-row"><a class="ac-back" href="#courses">All lessons</a>${studio ? `<span class="ac-acts"><span class="ac-pill ${l.status === 'ready' ? 'better' : ''}">${l.status === 'ready' ? 'Approved' : 'Draft'}</span>${S.role === 'admin' ? '<button class="ac-b sm" data-a="edit">Edit</button>' : ''}</span>` : ''}</div>
        <article class="ac-lesson"><h1 data-noi18n>${esc(L(l.title))}</h1>${l.video ? `<button class="ac-vid" data-a="vid" aria-label="Play the video"><img src="https://i.ytimg.com/vi/${esc(l.video)}/hqdefault.jpg" alt="" referrerpolicy="no-referrer"><span><svg viewBox="0 0 24 24"><path d="M8 5l12 7-12 7z"/></svg></span></button>` : ''}
          <div data-noi18n>${rich(L(l.body))}</div>${l.tips ? `<div class="ac-note col"><b>What we’ve learned from real reels</b><ul>${l.tips.map((t) => `<li data-noi18n>${esc(L(t))}</li>`).join('')}</ul></div>` : ''}
          ${L(l.practice) ? `<div class="ac-card"><h2>Practice</h2><p data-noi18n>${esc(L(l.practice))}</p><a class="ac-b" href="#lab">Open Script Lab</a></div>` : ''}
          <div class="ac-acts"><button class="ac-b ${fin ? '' : 'pri'}" data-a="done">${fin ? 'Mark as not finished' : 'I’ve finished this lesson'}</button>${nx ? `<a class="ac-b" href="#courses/${nx.id}">Next lesson</a>` : ''}</div></article>`;
      acts = {
        vid: (b) => { const f = document.createElement('iframe'); f.className = 'ac-vid'; f.src = `https://www.youtube-nocookie.com/embed/${l.video}?autoplay=1&rel=0&playsinline=1`; f.title = L(l.title); f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin'; b.replaceWith(f); },
        done: async () => { const r = await post('progress', { lesson: id, done: !fin }); if (r.preview) return say('Preview only: nothing was saved'); if (fin) delete S.progress[id]; else S.progress[id] = Date.now(); people = null; route(); },
        edit: () => editLesson(l),
      };
    }
    /* studio owner: write, approve and share a lesson */
    function editLesson(l) {
      const d = document.createElement('dialog'); d.className = 'ac ac-dlg'; const f = (k, lg, n, rows) => `<label class="ac-f">${n}${rows ? `<textarea name="${k}.${lg}" rows="${rows}">${esc((l[k] || {})[lg])}</textarea>` : `<input name="${k}.${lg}" type="text" value="${esc((l[k] || {})[lg])}">`}</label>`;
      d.innerHTML = `<form method="dialog"><h2>${l.id ? 'Edit lesson' : 'New lesson'}</h2><p class="ac-mute">Leave an empty line between paragraphs. Start a line with “- ” for a list or “## ” for a small heading.</p>
        <div class="ac-g2">${f('title', 'en', 'Title (English)')}${f('title', 'es', 'Title (Spanish)')}${f('body', 'en', 'Lesson (English)', 14)}${f('body', 'es', 'Lesson (Spanish)', 14)}${f('practice', 'en', 'Practice (English)', 3)}${f('practice', 'es', 'Practice (Spanish)', 3)}</div>
        <div class="ac-g2"><label class="ac-f">Video (unlisted YouTube link)<input name="video" type="text" value="${esc(l.video ? 'https://youtu.be/' + l.video : '')}" placeholder="https://youtu.be/…"></label><label class="ac-f">Minutes<input name="mins" type="number" min="1" max="120" value="${esc(l.mins)}"></label></div>
        <label class="ac-ck"><input type="checkbox" name="ready"${l.status === 'ready' ? ' checked' : ''}> Approved: clients can see it once it’s assigned</label><label class="ac-ck"><input type="checkbox" name="def"${l.def ? ' checked' : ''}> Give it to every client by default</label>
        <p class="ac-err" role="alert"></p><div class="ac-acts"><button class="ac-b pri" value="save">Save lesson</button><button class="ac-b" value="no" formnovalidate>Cancel</button>${l.id ? `<button class="ac-b del" value="rm">${l.builtin ? 'Go back to the first draft' : 'Delete lesson'}</button>` : ''}</div></form>`;
      document.body.append(d); d.showModal(); d.onclose = () => d.remove();
      $('form', d).onsubmit = async (e) => { e.preventDefault(); const v = (e.submitter || {}).value || 'save', q = e.target.elements, g = (k) => ({ en: q[k + '.en'].value, es: q[k + '.es'].value }); if (v === 'no') return d.close();
        try { if (v === 'rm') { if (!(await sure(l.builtin ? 'Remove your edits and go back to the first draft?' : 'Delete this lesson and everyone’s progress on it?', l.builtin ? 'Go back' : 'Delete'))) return; await del('lesson', l.id); } else await post('lesson', { id: l.id, course: l.course, title: g('title'), body: g('body'), practice: g('practice'), video: q.video.value, mins: q.mins.value, status: q.ready.checked ? 'ready' : 'draft', def: q.def.checked });
          d.close(); await load(); route(); say('Saved'); } catch (x) { $('.ac-err', d).textContent = x.message; } };
    }

    /* ---------- playbook (studio only) ---------- */
    const playbookView = guard(async (sub) => {
      if (!book) book = await api('playbook'); if (!location.hash.startsWith('#playbook')) return; const v = ['wins', 'review'].includes(sub) ? sub : 'swipe', list = book.play.filter((p) => p.kind === (v === 'wins' ? 'win' : 'swipe')), inds = [...new Set([...S.clients.map((c) => c.industry), ...book.play.map((p) => p.industry)].filter(Boolean))].sort();
      const head = `<nav class="ac-sub" aria-label="Playbook">${[['swipe', 'Swipe file'], ['wins', 'Our wins'], ['review', 'Monthly review']].map(([k, n]) => `<a href="#playbook/${k}"${k === v ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
      const sel = (n, k, cur2) => `<label class="ac-f">${n}<select name="${k}">${opt('', 'None', cur2)}${k === 'lesson' ? lessons().map((l) => opt(l.id, l.title.en, cur2)).join('') : C.CHANGES.map((c) => opt(c.k, c.n, cur2)).join('')}</select></label>`;
      if (v === 'review') return review(head);
      const fields = (p) => `<div class="ac-g2"><label class="ac-f">Name<input name="title" required value="${esc(p.title)}"></label>${v === 'swipe' ? `<label class="ac-f">Link to the reel<input name="url" type="url" required value="${esc(p.url)}" placeholder="https://www.instagram.com/reel/…"></label><label class="ac-f">Creator<input name="creator" value="${esc(p.creator)}"></label>` : ''}<label class="ac-f">Industry<input name="industry" list="acInd" value="${esc(p.industry)}"></label>${v === 'swipe' ? `<label class="ac-f">Hook<textarea name="hook" rows="2" placeholder="What stops you in the first seconds?">${esc(p.hook)}</textarea></label><label class="ac-f">Structure<textarea name="structure" rows="2" placeholder="Where is the But? What pays off?">${esc(p.structure)}</textarea></label><label class="ac-f">Pacing<textarea name="pacing" rows="2" placeholder="Cuts, length, pauses">${esc(p.pacing)}</textarea></label>${sel('What it teaches', 'change', p.change)}` : ''}<label class="ac-f">Why it works<textarea name="why" rows="2">${esc(p.why)}</textarea></label>${sel('Goes with lesson', 'lesson', p.lesson)}</div>`;
      const card = (p) => `<article class="ac-card" data-p="${p.id}"><div class="ac-row"><h3>${esc(p.title)}</h3><span class="ac-acts">${p.gain != null ? `<span class="ac-pill better">${ICON.better} +${p.gain}% watch time</span>` : ''}${p.share ? '<span class="ac-pill">In the lesson</span>' : ''}</span></div><p class="ac-mute">${[p.creator, p.client ? nameOf(p.client) : '', p.industry, day(p.created)].filter(Boolean).map(esc).join(' · ')}</p>
        ${[['Hook', p.hook], ['Structure', p.structure], ['Pacing', p.pacing], ['Why', p.why]].filter((x) => x[1]).map(([k, t]) => `<p><b>${k}:</b> ${esc(t)}</p>`).join('')}${p.url ? `<p><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Watch the reel</a></p>` : ''}
        <details><summary>Edit</summary><form data-save="${p.id}">${fields(p)}${v === 'wins' ? `<label class="ac-f">Tip clients will read in the lesson (English, no client names)<textarea name="shareText" rows="2" maxlength="400">${esc(p.shareText)}</textarea></label><label class="ac-f">The same tip in Spanish<textarea name="shareEs" rows="2" maxlength="400" lang="es">${esc(p.shareEs)}</textarea></label><label class="ac-ck"><input type="checkbox" name="share"${p.share ? ' checked' : ''}${S.role === 'admin' ? '' : ' disabled'}> Show this tip in the lesson</label>` : ''}<div class="ac-acts"><button class="ac-b pri">Save</button><button type="button" class="ac-b del" data-a="rmPlay" data-id="${p.id}">Delete</button></div></form></details></article>`;
      body.innerHTML = head + `<datalist id="acInd">${inds.map((i) => `<option value="${esc(i)}">`).join('')}</datalist>` + (v === 'swipe' ? `<details class="ac-card"${list.length ? '' : ' open'}><summary>Save a reel that works</summary><form data-save="">${fields({})}<button class="ac-b pri">Add to the swipe file</button></form></details>` : '<p class="ac-mute">Every finished test that helped is saved here by itself. Write it as a tip to add it to a lesson.</p>')
        + (inds.length > 1 && list.length > 1 ? `<label class="ac-f nar">Show<select data-ind>${opt('', 'Every industry', '')}${inds.map((i) => opt(i, i, '')).join('')}</select></label>` : '') + `<div data-cards>${list.map(card).join('') || (v === 'swipe' ? '' : '<p class="ac-mute">No wins yet. They appear when a test ends with a better result.</p>')}</div>`;
      const ind = $('[data-ind]'); if (ind) ind.onchange = () => $$('[data-p]').forEach((c) => { c.hidden = !!ind.value && book.play.find((p) => p.id === c.dataset.p).industry !== ind.value; });
      $$('[data-save]').forEach((f) => { f.onsubmit = guard(async (e) => { e.preventDefault(); const o = Object.fromEntries(new FormData(f)); if (f.dataset.save) o.id = f.dataset.save; o.share = !!(f.elements.share && f.elements.share.checked); await post('play', o); book = null; await load(); route(); say('Saved'); }); });
      acts = { rmPlay: async (b) => { if (!(await sure('Delete this from the playbook?'))) return; await del('play', b.dataset.id); book = null; route(); } };
    });
    function review(head) {
      const key = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }, by = {}; for (const t of book.tests) (by[key(t.finished || t.updated)] = by[key(t.finished || t.updated)] || []).push(t); const months = Object.keys(by).sort().reverse();
      body.innerHTML = head + (months.length ? `<label class="ac-f nar">Month<select data-m>${months.map((m) => opt(m, new Date(m + '-15T12:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), months[0])).join('')}</select></label><div data-r></div>` : '<p class="ac-mute">Nothing to review yet. Finished tests from every client show up here, grouped by industry.</p>'); if (!months.length) return;
      const draw = () => { const ts = by[$('[data-m]').value], g = {}, indOf = (t) => (S.clients.find((c) => c.id === t.client) || {}).industry || 'No industry set'; for (const t of ts) { const i = indOf(t), c = ((g[i] = g[i] || {})[t.change] = g[i][t.change] || { n: 0, up: 0, gain: [] }); c.n++; if (t.outcome.result === 'better') { c.up++; if (t.outcome.change != null) c.gain.push(t.outcome.change); } }
        $('[data-r]').innerHTML = `<p><b>${ts.filter((t) => t.outcome.result === 'better').length} of ${ts.length}</b> tests helped, across ${new Set(ts.map((t) => t.client)).size} client${new Set(ts.map((t) => t.client)).size === 1 ? '' : 's'}.</p>${Object.keys(g).sort().map((i) => `<section class="ac-card"><h2>${esc(i)}</h2><div class="ac-scroll"><table class="ac-tb"><thead><tr><th scope="col">Change</th><th scope="col">Tried</th><th scope="col">Helped</th><th scope="col">Average gain</th></tr></thead><tbody>${Object.entries(g[i]).sort((a, b) => b[1].up / b[1].n - a[1].up / a[1].n || b[1].n - a[1].n).map(([k, c]) => `<tr><th scope="row">${C.changeOf(k).n}</th><td>${c.n}</td><td>${c.up}</td><td>${c.gain.length ? '+' + Math.round(c.gain.reduce((a, b) => a + b, 0) / c.gain.length) + '%' : '–'}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}<p class="ac-mute">Small numbers are hints, not rules. Look for the same change helping more than once.</p>`; };
      $('[data-m]').onchange = draw; draw();
    }

    try { await load(); route(); } catch (e) { body.innerHTML = `<p class="ac-mute">${esc(T(e.message))}</p>`; }
    return { state: () => S };
  };
})();
