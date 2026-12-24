/* Change prices once: a sheet of every price, a paste box for a spreadsheet, and what the change reaches before it happens.
   Used by calendar/products.js. The studio also gets the Workshop's catalogs (desk side only); a client changes their own list
   and the studio sees which catalogs to refresh.
   cbPrices({ o, items, save(id, data), done }) or cbPrices({ …, pending: true }) for prices already changed. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const AMOUNT = /^(.*?\S)[\s,;:|\u2013\u2014-]+((?:(?:desde|from)\s+)?(?:[A-Z]{0,3}[$€£]\s?)?\d[\d.,]*\s*(?:CUP|USD|MLC|EUR|[$€£])?)$/i;

  /* a pasted number takes the currency the old price was written with: "$25" and 30 make "$30" */
  function dress(now, was) { now = String(now || '').trim(); if (!/^\d[\d.,]*$/.test(now)) return now; const m = String(was || '').trim().match(/^(\D*)\d[\d.,]*(\D*)$/); return m ? m[1] + now + m[2] : now; }
  /* one row per line: name or code, then the price. Returns the rows found and the lines that matched nothing */
  function readPaste(text, list) {
    const names = new Map(), codes = new Map(), twice = new Set();
    for (const p of list) { const n = plain(p.name); if (names.has(n)) twice.add(n); names.set(n, p); if (p.sku) codes.set(plain(p.sku), p); }
    const find = (s) => { const k = plain(s); if (!k || twice.has(k)) return null; if (codes.has(k)) return codes.get(k); if (names.has(k)) return names.get(k);
      const some = k.length > 4 ? list.filter((p) => { const n = plain(p.name); return (' ' + n + ' ').includes(' ' + k + ' ') || (n.length > 4 && (' ' + k + ' ').includes(' ' + n + ' ')); }) : []; return some.length === 1 ? some[0] : null; };
    const got = new Map(), missed = [];
    for (const raw of String(text || '').split(/\r?\n/)) { const line = raw.trim(); if (!line) continue; let p = null, v = '';
      const cells = raw.split('\t').map((c) => c.trim());
      if (cells.filter(Boolean).length > 1) { let at = -1; for (let i = 0; i < cells.length && !p; i++) { p = cells[i] ? find(cells[i]) : null; if (p) at = i; }
        for (let i = cells.length - 1; i >= 0 && !v; i--) if (i !== at && /\d/.test(cells[i]) && !find(cells[i]) && !/\d\s*(ml|l|g|kg|oz|cm|mm|u)\b/i.test(cells[i])) v = cells[i]; }
      else { const m = line.match(AMOUNT); if (m) { p = find(m[1]); v = m[2]; } }
      if (p && v) got.set(p.id, dress(v, p.price)); else missed.push(line); }
    return { got, missed }; }
  const mentions = (text, c) => { const t = ' ' + plain(text) + ' ', n = plain(c.name), w = String(c.was || '').trim(); return n.length > 3 && t.includes(' ' + n + ' ') && !!w && /\d/.test(w) && String(text).includes(w); };
  const nextEdition = (sample) => { const es = /enero|febrero|marzo|abril|mayo|junio|julio|agosto|se(p)?tiembre|octubre|noviembre|diciembre/i.test(sample || ''), d = new Date(), l = es ? 'es' : 'en'; const m = d.toLocaleDateString(l, { month: 'long' }); return m[0].toUpperCase() + m.slice(1) + ' ' + d.getFullYear(); };

  const STYLE = `.pz{width:min(760px,96vw)}.pz h2{margin:0}.pz .pz-b{display:grid;gap:14px;padding:20px}.pz table{width:100%;border-collapse:collapse;font-size:14px}.pz th{text-align:left;font-size:12px;color:var(--mute,#777);font-weight:600;padding:6px 8px 6px 0}.pz td{padding:6px 8px 6px 0;border-top:1px solid var(--line,#eee);vertical-align:middle}.pz td:nth-child(2){white-space:nowrap;color:var(--mute,#777)}
.pz td input,.pz .pz-in{font:16px/1.3 Inter,system-ui,sans-serif;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:8px;background:var(--bg,#fff);color:inherit;width:100%;box-sizing:border-box}.pz tr.on td input{border-color:var(--ink,#161616);box-shadow:inset 0 0 0 1px var(--ink,#161616)}.pz .pz-in{max-width:220px;margin-top:6px}
.pz textarea{font:15px/1.5 Inter,system-ui,sans-serif;width:100%;box-sizing:border-box;min-height:92px;padding:10px 12px;border:1px solid var(--line,#ddd);border-radius:10px;background:var(--bg,#fff);color:inherit;resize:vertical}.pz details summary{cursor:pointer;font-weight:600}.pz details[open] summary{margin-bottom:8px}
.pz h3{font:700 15px/1.3 Inter,system-ui,sans-serif;margin:6px 0 4px}.pz ul{list-style:none;margin:0;padding:0;display:grid}.pz li{padding:10px 0;border-top:1px solid var(--line,#eee);display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap}.pz li>span{flex:1;min-width:180px}.pz li small,.pz .hint{display:block;color:var(--mute,#777);font-size:13px;font-weight:400}.pz li input[type=checkbox]{width:20px;height:20px;margin:1px 0 0}.pz li label{display:flex;gap:10px;flex:1;min-width:200px}
.pz .old{text-decoration:line-through;color:var(--mute,#777)}.pz a{color:inherit}@media(max-width:600px){.pz{width:100vw;max-width:100vw;max-height:100dvh;height:100dvh;border-radius:0}.pz td:first-child{width:44%}}`;

  window.cbPrices = function ({ o, items, save, done, pending }) {
    if (!document.getElementById('pz-css')) { const s = document.createElement('style'); s.id = 'pz-css'; s.textContent = STYLE; document.head.append(s); }
    const studio = o.side === 'designer', list = Object.entries(items).map(([id, p]) => ({ id, ...p })).filter((p) => p.status !== 'archived').sort((a, b) => String(a.category || '').localeCompare(String(b.category || '')) || String(a.name).localeCompare(String(b.name)));
    const d = document.createElement('dialog'); d.className = 'pr-dlg pz'; d.setAttribute('aria-label', 'Prices'); document.body.append(d);
    const now = new Map(); let busy = false;
    const close = () => { if (busy) return; d.close(); d.remove(); if (done) done(); };
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    const changes = () => list.filter((p) => now.has(p.id) && now.get(p.id).trim() !== String(p.price || '').trim()).map((p) => ({ id: p.id, name: p.name || '', was: String(p.price || '').trim(), now: now.get(p.id).trim() }));
    const get = async (p, x) => { const r = await fetch(o.api + p, { credentials: 'same-origin', ...(x || {}) }); if (!r.ok) throw new Error('Error ' + r.status); return r.json(); };
    const ws = async (p, body) => { if (!window.cbWs) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = '/js/cb-ws.js?v=5'; t.onload = ok; t.onerror = no; document.head.append(t); }); return (await cbWs.ws(p, { brand: o.clientId, method: 'POST', body: JSON.stringify(body) })).json(); };

    function sheet(note) {
      const row = (p) => `<tr data-id="${esc(p.id)}"><td data-noi18n>${esc(p.name || 'Untitled')}</td><td data-noi18n>${esc(p.price || '')}</td><td><input value="${esc(now.has(p.id) ? now.get(p.id) : p.price || '')}" maxlength="60" aria-label="New price for ${esc(p.name)}"></td></tr>`;
      d.innerHTML = `<div class="pz-b"><div><h2>Change prices</h2><span class="hint">Change them here once. You’ll see everything it reaches before anything is saved.</span></div>
        <details${note ? ' open' : ''}><summary>Paste from a spreadsheet</summary><textarea aria-label="Paste from a spreadsheet" placeholder="Name or code, then the price, one product per line"></textarea><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px"><button type="button" class="pr-btn ghost" data-fill>Fill in the prices</button><span class="hint" data-said aria-live="polite">${note || ''}</span></div></details>
        <table><thead><tr><th>Product</th><th>Now</th><th>New price</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
        <div class="pr-acts"><span class="pr-msg" data-n aria-live="polite" style="align-self:center"></span><span class="sp"></span><button type="button" class="pr-btn ghost" data-cancel>Cancel</button><button type="button" class="pr-btn" data-next>Next</button></div>`;
      const mark = () => { const c = new Set(changes().map((x) => x.id)); d.querySelectorAll('tr[data-id]').forEach((t) => t.classList.toggle('on', c.has(t.dataset.id))); d.querySelector('[data-n]').textContent = c.size === 1 ? '1 price changes' : c.size ? c.size + ' prices change' : ''; d.querySelector('[data-next]').disabled = !c.size; };
      d.querySelectorAll('tr input').forEach((i) => (i.oninput = () => { now.set(i.closest('tr').dataset.id, i.value); mark(); }));
      d.querySelector('[data-fill]').onclick = () => { const r = readPaste(d.querySelector('textarea').value, list); for (const [id, v] of r.got) { now.set(id, v); const i = [...d.querySelectorAll('tr[data-id]')].find((t) => t.dataset.id === id); if (i) i.querySelector('input').value = v; }
        d.querySelector('[data-said]').textContent = (r.got.size === 1 ? '1 product found.' : r.got.size + ' products found.') + (r.missed.length ? ' Not recognised: ' + r.missed.slice(0, 6).join(' · ') + (r.missed.length > 6 ? '…' : '') : ''); mark(); };
      d.querySelector('[data-cancel]').onclick = close; d.querySelector('[data-next]').onclick = () => reach(changes()); mark();
    }

    async function reach(ch) {
      busy = false; d.innerHTML = `<div class="pz-b"><h2>What this reaches</h2><p class="pr-msg" aria-live="polite">Looking through the pages, posts and catalogs…</p></div>`;
      let sites = [], posts = [], cat = null, bad = '';
      const looks = [get('docs?since=0&col=' + (studio ? 'sites,posts' : 'posts')).then(({ docs }) => { for (const r of docs) { const x = r.data; if (!x || x.clientId !== o.clientId) continue;
        if (r.path.startsWith('sites/')) { const t = JSON.stringify(x.blocks || []) + (x.html || ''), hit = ch.filter((c) => mentions(t.replace(/<[^>]*>/g, ' '), c)); if (hit.length) sites.push({ id: x.id || r.path.slice(6), name: x.name || 'Page', hit }); }
        else if (r.path.startsWith('posts/') && Date.parse(x.dueAt || x.date) > Date.now() && x.status !== 'Published') { const t = [x.caption, x.graphicText, x.script].filter((y) => typeof y === 'string').join(' '), hit = ch.filter((c) => mentions(t, c)); if (hit.length) posts.push({ id: x.id || r.path.slice(6), name: x.title || 'Untitled', hit }); } } }).catch(() => { bad = 'The pages and posts couldn’t be checked.'; })];
      if (studio) looks.push(ws('prices/check', { changes: ch }).then((r) => { cat = r.files || []; }).catch((e) => { cat = null; bad = (bad ? bad + ' ' : '') + 'The Workshop’s catalogs couldn’t be checked: ' + e.message; }));
      await Promise.all(looks); if (!d.isConnected) return;
      const linked = (cat || []).filter((f) => f.cards.some((c) => !c.hand && !c.same)), hand = (cat || []).filter((f) => f.cards.some((c) => c.hand)), named = (cat || []).filter((f) => !f.cards.length), dates = [...new Set(linked.flatMap((f) => f.dates))];
      const who = (h) => `<small data-noi18n>${h.map((c) => esc(c.name || c)).slice(0, 5).join(', ')}${h.length > 5 ? '…' : ''}</small>`;
      d.innerHTML = `<div class="pz-b"><h2>What this reaches</h2>
        <ul>${ch.map((c) => `<li><span data-noi18n>${esc(c.name)}</span><span data-noi18n style="flex:0 1 auto;min-width:0"><span class="old">${esc(c.was || '—')}</span> &nbsp;<b>${esc(c.now || '—')}</b></span></li>`).join('')}</ul>
        <div><h3>Changes by itself</h3><span class="hint">The product list, the order page, and product pages in the web builder.</span></div>
        ${linked.length ? `<div><h3>Catalogs in the Workshop</h3><ul>${linked.map((f) => { const n = f.cards.filter((c) => !c.hand && !c.same).length; return `<li><label><input type="checkbox" data-file="${esc(f.id)}" checked><span><b data-noi18n>${esc(f.name)}</b><small>${n === 1 ? '1 card' : n + ' cards'}</small></span></label></li>`; }).join('')}</ul><span class="hint">A version is saved first, so you can go back.</span>
          ${dates.length ? `<label style="display:block;margin-top:10px"><b>New edition</b><span class="hint">They say “${esc(dates[0])}”. Leave it empty to keep that date.</span><input class="pz-in" data-ed maxlength="40" value="${esc(nextEdition(dates[0]))}"></label>` : ''}</div>` : ''}
        ${hand.length || named.length || sites.length || posts.length ? `<div><h3>To look at yourself</h3><ul>
          ${hand.map((f) => `<li><span><b data-noi18n>${esc(f.name)}</b><small>A price typed by hand on the card, so it stays as it is</small>${who(f.cards.filter((c) => c.hand))}</span></li>`).join('')}
          ${named.map((f) => `<li><span><b data-noi18n>${esc(f.name)}</b><small>Names the product without a linked card</small>${who(f.named)}</span></li>`).join('')}
          ${sites.map((s) => `<li><span><b data-noi18n>${esc(s.name)}</b><small>The old price is typed on this web page</small>${who(s.hit)}</span></li>`).join('')}
          ${posts.map((p) => `<li><span><b data-noi18n>${esc(p.name)}</b><small>A planned post with the old price</small>${who(p.hit)}</span></li>`).join('')}</ul></div>` : ''}
        ${!studio ? '<p class="hint">Your designer sees the change and updates your catalog.</p>' : ''}
        <p class="pr-msg" data-m aria-live="polite">${esc(bad)}</p></div>
        <div class="pr-acts"><button type="button" class="pr-btn ghost" data-back>${pending ? 'Not now' : 'Back'}</button><span class="sp"></span>${pending ? '<button type="button" class="pr-btn ghost" data-skip>Mark as done</button>' : ''}<button type="button" class="pr-btn" data-go${pending && !linked.length ? ' hidden' : ''}>${pending ? 'Update the catalogs' : ch.length === 1 ? 'Change the price' : 'Change the prices'}</button></div>`;
      d.querySelector('[data-back]').onclick = () => (pending ? close() : sheet());
      const sk = d.querySelector('[data-skip]'); if (sk) sk.onclick = async () => { sk.disabled = true; try { await settle(ch.map((c) => c.id)); busy = false; close(); } catch (x) { busy = false; sk.disabled = false; d.querySelector('[data-m]').textContent = 'Couldn’t save: ' + x.message; } };
      d.querySelector('[data-go]').onclick = () => go(ch, [...d.querySelectorAll('[data-file]:checked')].map((x) => x.dataset.file), (d.querySelector('[data-ed]') || {}).value || '', cat && linked.every((f) => d.querySelector(`[data-file="${CSS.escape(f.id)}"]`).checked));
    }
    /* the catalogs are up to date with these prices */
    async function settle(ids) { for (const id of ids) { const x = { ...items[id] }; if (!('priceWas' in x)) continue; delete x.priceWas; delete x.priceAt; await save(id, x); } }

    async function go(ch, files, edition, all) {
      const b = d.querySelector('[data-go]'), m = d.querySelector('[data-m]'), back = d.querySelector('[data-back]'); busy = true; b.disabled = back.disabled = true; let n = 0;
      try { if (!pending) for (const c of ch) { m.textContent = `Saving ${++n} of ${ch.length}…`; await save(c.id, window.cbPriceNote(items[c.id], { ...items[c.id], price: c.now })); } }
      catch (x) { busy = false; b.disabled = back.disabled = false; m.textContent = `Couldn’t save ${ch[n - 1].name}: ${x.message}. The ones before it are saved; try again for the rest.`; return; }
      let out = [], err = '';
      if (files.length) { m.textContent = 'Updating the catalogs…'; try { out = (await ws('prices/apply', { changes: ch, files, edition })).files || []; } catch (x) { err = x.message; } }
      const failed = out.filter((f) => f.error), ok = out.filter((f) => !f.error);
      if (studio && all && !err && !failed.length) { try { await settle(ch.map((c) => c.id)); } catch (x) { /* the note stays; nothing is lost */ } }
      busy = false;
      d.innerHTML = `<div class="pz-b"><h2>${err || failed.length ? 'Partly done' : 'Done'}</h2><p style="margin:0">${pending ? '' : ch.length === 1 ? '1 price changed.' : ch.length + ' prices changed.'}</p>
        ${ok.length ? `<ul>${ok.map((f) => `<li><span><b data-noi18n>${esc(f.name)}</b><small>${f.cards === 1 ? '1 card updated' : f.cards + ' cards updated'}</small></span><button type="button" class="pr-btn ghost" data-pdf="${esc(f.id)}">Get the PDF</button></li>`).join('')}</ul>` : ''}
        ${failed.length ? `<p class="pr-msg">Not updated: ${failed.map((f) => esc(f.name)).join(', ')}.</p>` : ''}${err ? `<p class="pr-msg">The prices are saved, but the catalogs weren’t updated: ${esc(err)}</p>` : ''}<p class="pr-msg" data-m aria-live="polite"></p></div><div class="pr-acts"><span class="sp"></span><button type="button" class="pr-btn" data-x>Close</button></div>`;
      d.querySelector('[data-x]').onclick = close;
      d.querySelectorAll('[data-pdf]').forEach((x) => (x.onclick = async () => { const q = d.querySelector('[data-m]'); x.disabled = true; q.textContent = 'Making the PDF…'; try { const f = await cbWs.draft(x.dataset.pdf, o.clientId), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); q.textContent = ''; } catch (e) { q.textContent = e.message; } x.disabled = false; }));
    }
    d.showModal(); if (pending) reach(list.filter((p) => 'priceWas' in p).map((p) => ({ id: p.id, name: p.name || '', was: p.priceWas || '', now: String(p.price || '').trim() }))); else sheet();
    return d;
  };
  /* for tests */
  window.cbPricesRead = { readPaste, dress, mentions, nextEdition };
})();
