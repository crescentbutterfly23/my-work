/* Task board columns, shared by the Studio task board (desk/tasks.html) and the client's requests board (calendar/requests.html).
   One doc per client: tcols/<clientId> = { clientId, columns: [{ id, name, type, labels? }], cells: { <ticket>: { <column>: value } } }.
   Designers and the client both add, rename, retype and delete columns; deletes sit in a "..." menu and always ask first. No emojis. */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const COLORS = ['#9aa0a6', '#f2a541', '#5b8def', '#d9534f', '#3aa76d', '#a05cc7', '#2bb3b1', '#14110f'];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const DOTS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
  const css = `.tc-h{display:inline-flex;gap:4px;align-items:center}.tc-mn{position:relative;display:inline-block}.tc-mn>button{all:unset;cursor:pointer;width:22px;height:22px;display:grid;place-items:center;border-radius:5px;color:var(--ink-2,#6b5f57)}.tc-mn>button:hover{background:#f4ece2}
.tc-pop{position:absolute;right:0;top:26px;z-index:30;background:#fff;border:2px solid var(--ink,#14110f);box-shadow:3px 3px 0 var(--ink,#14110f);min-width:150px;display:grid;text-transform:none;letter-spacing:0}.tc-pop button{all:unset;cursor:pointer;padding:8px 12px;font:500 14px Inter,system-ui,sans-serif;color:var(--ink,#14110f)}.tc-pop button:hover{background:#f4ece2}.tc-pop button.hot{color:var(--crimson,#b3261e)}
.tc-add{all:unset;cursor:pointer;font:700 11px "Space Mono",monospace;text-transform:uppercase;padding:3px 8px;border:1.5px dashed var(--ink-2,#6b5f57);white-space:nowrap}
.tc-c{font:14px Inter,system-ui,sans-serif;padding:4px 6px;border:1px solid var(--line,#e5ddd3);background:#fff;max-width:160px}.tc-c[type=number]{width:90px}.tc-c[type=checkbox]{width:18px;height:18px}
dialog.tc-d{border:3px solid var(--ink,#14110f);box-shadow:5px 5px 0 var(--ink,#14110f);padding:18px;max-width:420px;width:92vw}dialog.tc-d h3{margin:0 0 12px;font:700 18px Inter,system-ui,sans-serif;text-transform:none;letter-spacing:0}
dialog.tc-d label{display:grid;gap:4px;margin:0 0 10px;font:600 13px Inter,system-ui,sans-serif}dialog.tc-d input,dialog.tc-d select,dialog.tc-d textarea{font:14px Inter,system-ui,sans-serif;padding:7px 9px;border:2px solid var(--ink,#14110f)}dialog.tc-d .r{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}`;
  const TYPES = [['text', 'Text'], ['number', 'Number'], ['date', 'Date'], ['status', 'Status'], ['check', 'Checkbox']];
  window.cbTcols = function (o) { // o: { get: () => doc, save: async (doc) => void, ask: (msg, opts) => Promise<bool>, onChange: () => void }
    if (!document.getElementById('tc-css')) { const s = document.createElement('style'); s.id = 'tc-css'; s.textContent = css; document.head.append(s); }
    const doc = () => { const d = o.get() || {}; return { columns: Array.isArray(d.columns) ? d.columns : [], cells: d.cells && typeof d.cells === 'object' ? d.cells : {} }; };
    const commit = async (d) => { try { await o.save(d); } catch (e) { (window.cbAlert || alert)(e.message || 'Couldn’t save'); } o.onChange && o.onChange(); };
    function edit(col) { return new Promise((res) => {
      const d = document.createElement('dialog'); d.className = 'tc-d'; const c = col || { name: '', type: 'text' };
      d.innerHTML = `<form method="dialog"><h3>${col ? 'Edit column' : 'New column'}</h3><label>Name<input name="n" maxlength="60" required value="${esc(c.name)}"></label>
        <label>Type<select name="t">${TYPES.map(([v, l]) => `<option value="${v}"${c.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="lb"${c.type === 'status' ? '' : ' hidden'}>Labels, one per line<textarea name="l" rows="4">${esc((c.labels || []).map((x) => x.name).join('\n') || 'Not started\nWorking on it\nDone')}</textarea></label>
        ${col && col.type !== 'text' ? '<p style="font:13px Inter,system-ui,sans-serif;color:var(--ink-2,#6b5f57);margin:0">Changing the type clears values that don’t fit the new type.</p>' : ''}
        <div class="r"><button class="btn sm" value="no" formnovalidate>Cancel</button><button class="btn sm" value="ok">${col ? 'Save' : 'Add column'}</button></div></form>`;
      document.body.append(d); const f = d.querySelector('form'); f.t.onchange = () => { d.querySelector('.lb').hidden = f.t.value !== 'status'; };
      d.onclose = () => { const ok = d.returnValue === 'ok' && f.n.value.trim(); d.remove(); if (!ok) return res(null);
        const old = (c.labels || []), labels = f.t.value === 'status' ? f.l.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 20).map((n, i) => { const was = old.find((x) => x.name === n); return { id: was ? was.id : 'l' + uid(), name: n.slice(0, 40), color: was ? was.color : COLORS[i % COLORS.length] }; }) : undefined;
        res({ id: c.id || 'c' + uid(), name: f.n.value.trim().slice(0, 60), type: f.t.value, ...(labels ? { labels } : {}) }); };
      d.showModal(); f.n.focus(); }); }
    const fits = (c, v) => c.type === 'number' ? v !== '' && isFinite(+v) : c.type === 'date' ? /^\d{4}-\d{2}-\d{2}$/.test(v || '') : c.type === 'status' ? (c.labels || []).some((l) => l.id === v) : c.type === 'check' ? typeof v === 'boolean' : typeof v === 'string';
    async function add() { const c = await edit(null); if (!c) return; const d = doc(); d.columns = [...d.columns, c].slice(0, 20); await commit(d); }
    async function change(id) { const d = doc(), i = d.columns.findIndex((x) => x.id === id); if (i < 0) return; const n = await edit(d.columns[i]); if (!n) return;
      const was = d.columns[i]; d.columns[i] = n; if (n.type !== was.type || n.type === 'status') for (const k in d.cells) if (d.cells[k] && id in d.cells[k] && !fits(n, d.cells[k][id])) delete d.cells[k][id]; await commit(d); }
    async function remove(id) { const d = doc(), c = d.columns.find((x) => x.id === id); if (!c) return;
      if (!(await o.ask(`Delete the column “${c.name}”? Everything in it is removed too, for you and your ${o.side === 'client' ? 'designer' : 'client'}.`, { ok: 'Delete', danger: true }))) return;
      d.columns = d.columns.filter((x) => x.id !== id); for (const k in d.cells) if (d.cells[k]) delete d.cells[k][id]; await commit(d); }
    async function move(id, dir) { const d = doc(), i = d.columns.findIndex((x) => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= d.columns.length) return; [d.columns[i], d.columns[j]] = [d.columns[j], d.columns[i]]; await commit(d); }
    async function set(tp, id, v) { const d = doc(); d.cells = { ...d.cells, [tp]: { ...(d.cells[tp] || {}), [id]: v } }; if (v === '' || v === false) delete d.cells[tp][id]; await commit(d); }
    const th = () => doc().columns.map((c, i, a) => `<th><span class="tc-h">${esc(c.name)}<span class="tc-mn"><button type="button" aria-label="Column options for ${esc(c.name)}" aria-haspopup="true" data-tcm="${esc(c.id)}" data-first="${i === 0}" data-last="${i === a.length - 1}">${DOTS}</button></span></span></th>`).join('');
    const addTh = () => '<th><button type="button" class="tc-add" data-tcadd>Add column</button></th>';
    const td = (tp) => { const cells = doc().cells[tp] || {}; return doc().columns.map((c) => { const v = cells[c.id], a = `class="tc-c" data-tc="${esc(tp)}|${esc(c.id)}" aria-label="${esc(c.name)}"`;
      return '<td>' + (c.type === 'status' ? `<select ${a}><option value=""></option>${(c.labels || []).map((l) => `<option value="${esc(l.id)}"${v === l.id ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select>`
        : c.type === 'check' ? `<input type="checkbox" ${a}${v === true ? ' checked' : ''}>` : `<input type="${c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'}" ${a} value="${esc(v ?? '')}" maxlength="500">`) + '</td>'; }).join(''); };
    const tdAdd = () => '<td></td>';
    function closeMenus() { document.querySelectorAll('.tc-pop').forEach((p) => p.remove()); }
    document.addEventListener('click', closeMenus);
    function bind(root) {
      root.querySelectorAll('[data-tcadd]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); add(); });
      root.querySelectorAll('[data-tcm]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const had = b.parentNode.querySelector('.tc-pop'); closeMenus(); if (had) return; const id = b.dataset.tcm, p = document.createElement('div'); p.className = 'tc-pop'; p.setAttribute('role', 'menu');
        const items = [['Rename or change type', () => change(id)]]; if (b.dataset.first !== 'true') items.push(['Move left', () => move(id, -1)]); if (b.dataset.last !== 'true') items.push(['Move right', () => move(id, 1)]); items.push(['Delete column', () => remove(id), true]);
        for (const [l, fn, hot] of items) { const it = document.createElement('button'); it.type = 'button'; it.setAttribute('role', 'menuitem'); it.textContent = l; if (hot) it.className = 'hot'; it.onclick = (ev) => { ev.stopPropagation(); closeMenus(); fn(); }; p.append(it); }
        b.parentNode.append(p); });
      root.querySelectorAll('[data-tc]').forEach((x) => { x.onclick = (e) => e.stopPropagation(); x.onchange = () => { const [tp, id] = x.dataset.tc.split('|'); set(tp, id, x.type === 'checkbox' ? x.checked : x.value.trim()); }; });
    }
    return { th, addTh, td, tdAdd, bind, count: () => doc().columns.length };
  };
})();
