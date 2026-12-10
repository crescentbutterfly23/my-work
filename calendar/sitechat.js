/* Website chats: messages visitors send from the chat button on a client's website.
   cbSiteChats({ el, api: 'api/', clientId, side: 'client' | 'designer' }) */
(function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const css = `.sc{display:grid;gap:10px}.sc-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;padding:12px 14px;border:1px solid var(--line,#e6e6e4);border-radius:12px;cursor:pointer;background:var(--bg,#fff);text-align:left;font:inherit;color:inherit;width:100%}
.sc-row b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sc-row small{color:var(--mute,#6b6b6b);grid-column:1/-1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sc-row .dot{width:9px;height:9px;border-radius:50%;background:#d93636;align-self:center}
.sc-th{border:1px solid var(--line,#e6e6e4);border-radius:14px;overflow:hidden}.sc-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line,#e6e6e4);flex-wrap:wrap}
.sc-l{max-height:50vh;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:var(--panel,#f6f6f5)}.sc-m{max-width:85%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:14.5px}
.sc-m.v{background:var(--bg,#fff);border:1px solid var(--line,#e6e6e4);align-self:flex-start}.sc-m.t{background:var(--ink,#161616);color:var(--bg,#fff);align-self:flex-end}.sc-m small{display:block;opacity:.65;font-size:11px;margin-top:2px}
.sc-f{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line,#e6e6e4)}.sc-f textarea{flex:1;font:16px Inter,system-ui,sans-serif;border:1.5px solid var(--line,#e6e6e4);border-radius:10px;padding:9px 10px;resize:vertical;min-height:44px;background:var(--bg,#fff);color:inherit}
.sc-b{font:600 14px Inter,system-ui,sans-serif;padding:9px 14px;border-radius:999px;border:1.5px solid var(--line,#e6e6e4);background:var(--bg,#fff);color:inherit;cursor:pointer}.sc-b.p{background:var(--ink,#161616);color:var(--bg,#fff);border-color:var(--ink,#161616)}.sc-e{color:var(--mute,#6b6b6b);font-size:14px;margin:0}`;
  window.cbSiteChats = function (o) {
    if (!document.getElementById("sc-css")) { const s = document.createElement("style"); s.id = "sc-css"; s.textContent = css; document.head.append(s); }
    const api = o.api || "api/", el = o.el; let all = {}, open = null, timer = 0;
    const get = async () => { const d = await (await fetch(api + "docs?since=0&col=chats")).json(); all = {}; for (const r of d.docs) if (r.data && r.path.startsWith("chats/") && r.data.clientId === o.clientId) all[r.path.split("/")[1]] = r.data; };
    const who = (c) => c.name || c.email || "Website visitor";
    const when = (s) => s ? new Date(s).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
    const last = (c) => (c.msgs || [])[(c.msgs || []).length - 1] || {};
    function list() {
      const ids = Object.keys(all).sort((a, b) => String(last(all[b]).at).localeCompare(String(last(all[a]).at)));
      el.innerHTML = `<div class="sc">${ids.length ? ids.map((id) => { const c = all[id], l = last(c); return `<button class="sc-row" data-id="${esc(id)}"><b>${esc(who(c))}${c.closed ? " · closed" : ""}</b>${c.unread ? '<span class="dot" aria-label="New"></span>' : `<span style="font-size:12px;color:var(--mute,#6b6b6b)">${esc(when(l.at))}</span>`}<small>${l.from === "team" ? "You: " : ""}${esc(l.text || "")}</small></button>`; }).join("")
        : `<p class="sc-e">${o.side === "designer" ? "No website chats yet. Add the Support chat block to their site in the web builder and messages from visitors will show up here." : "No website chats yet. When someone writes from the chat button on your website, it shows up here so you can answer."}</p>`}</div>`;
      el.querySelectorAll(".sc-row").forEach((b) => b.onclick = () => thread(b.dataset.id));
    }
    async function save(id, c, text, closed) { const msgs = [...(c.msgs || [])]; if (text) msgs.push({ from: "team", text, at: new Date().toISOString() });
      const body = o.side === "designer" ? { ...c, msgs, unread: false, closed: !!closed } : { msgs, closed: !!closed };
      const r = await fetch(api + "docs/chats/" + id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Couldn’t send"); }
    function thread(id) {
      open = id; const c = all[id]; if (!c) return list();
      el.innerHTML = `<div class="sc-th"><div class="sc-hd"><button class="sc-b" data-back>← All chats</button><span><b>${esc(who(c))}</b>${c.email ? ` · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ""}</span><button class="sc-b" data-close>${c.closed ? "Reopen" : "Mark done"}</button></div>
        ${c.page ? `<p class="sc-e" style="padding:6px 14px">From ${esc(c.page)}</p>` : ""}<div class="sc-l">${(c.msgs || []).map((m) => `<div class="sc-m ${m.from === "team" ? "t" : "v"}">${esc(m.text)}<small>${esc(when(m.at))}</small></div>`).join("")}</div>
        <form class="sc-f"><textarea name="t" rows="2" placeholder="Write a reply — it shows up in their chat box on the website" required></textarea><button class="sc-b p">Send</button></form><p class="sc-e" style="padding:0 14px 10px">They see replies while the chat is open on their screen${c.email ? "; if they’ve left, you can also email them" : ""}.</p></div>`;
      const L = el.querySelector(".sc-l"); L.scrollTop = L.scrollHeight;
      el.querySelector("[data-back]").onclick = () => { open = null; list(); };
      el.querySelector("[data-close]").onclick = async () => { await save(id, c, "", !c.closed); await get(); thread(id); };
      const f = el.querySelector("form"); f.onsubmit = async (e) => { e.preventDefault(); const b = f.querySelector("button"); b.disabled = true; try { await save(id, c, f.t.value.trim(), false); await get(); thread(id); } catch (x) { b.disabled = false; (await cbAlert(x.message)); } };
      if (c.unread) save(id, c, "", c.closed).catch(() => {});
    }
    get().then(list).catch(() => { el.innerHTML = '<p class="sc-e">Couldn’t load website chats.</p>'; });
    clearInterval(timer); timer = setInterval(async () => { if (document.hidden) return; const f = el.querySelector(".sc-f textarea"); if (f && f.value) return; try { await get(); open ? thread(open) : list(); } catch (e) {} }, 15000);
  };
})();
