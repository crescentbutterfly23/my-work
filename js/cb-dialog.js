/* In-app dialogs instead of the browser's own prompt / confirm / alert boxes.
   await cbAsk("Name this block", { value: "My block", placeholder: "", ok: "Save" })  → text or null
   await cbConfirm("Delete this template?", { ok: "Delete", danger: true })            → true / false
   await cbAlert("Saved")                                                              → undefined
   Looks follow the page: Studio pages get the Studio style, client hubs their neutral style. */
(function () {
  if (window.cbAsk) return;
  const css = `.cbd{position:fixed;inset:0;margin:auto;height:fit-content;max-height:90vh;border:0;padding:0;border-radius:16px;width:min(440px,92vw);background:var(--bg,#fff);color:var(--ink,#161616);box-shadow:0 24px 70px rgba(0,0,0,.28)}
.cbd::backdrop{background:rgba(20,16,15,.45)}
.cbd form{display:grid;gap:14px;padding:22px;font:15px/1.45 Inter,system-ui,-apple-system,sans-serif}
.cbd p{margin:0;font-weight:600;font-size:16px;white-space:pre-wrap}
.cbd input{font:16px Inter,system-ui,sans-serif;padding:11px 12px;border:1.5px solid var(--line,#d8d3cc);border-radius:10px;background:var(--bg,#fff);color:inherit;width:100%;box-sizing:border-box}
.cbd input:focus{outline:2px solid var(--ink,#161616);outline-offset:1px}
.cbd .a{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
.cbd button{font:600 14.5px Inter,system-ui,sans-serif;padding:10px 18px;border-radius:999px;border:1.5px solid var(--line,#d8d3cc);background:var(--bg,#fff);color:inherit;cursor:pointer;min-height:42px}
.cbd button.p{background:var(--ink,#161616);border-color:var(--ink,#161616);color:var(--bg,#fff)}.cbd button.p.d{background:#b3261e;border-color:#b3261e;color:#fff}
html.cb-nav .cbd{border:3px solid #14100f;border-radius:0;box-shadow:6px 6px 0 #14100f;background:#fff;color:#14100f}
html.cb-nav .cbd button{border-radius:0;border:2px solid #14100f;font:700 12.5px "Space Mono",monospace;text-transform:uppercase;background:#fff;color:#14100f}
html.cb-nav .cbd button.p{background:#14100f;color:#fff}html.cb-nav .cbd button.p.d{background:#ba132f;border-color:#ba132f}
html.cb-nav .cbd input{border:2px solid #14100f;border-radius:0}`;
  let styled = false;
  const ES = /^es/.test(navigator.language || "");
  const look = window.cbDialogLook = () => { if (styled) return; const s = document.createElement("style"); s.textContent = css; document.head.append(s); styled = true; }; // a page making its own .cbd box calls this first
  function open(msg, o, kind) {
    look();
    return new Promise((done) => {
      const d = document.createElement("dialog"); d.className = "cbd";
      const f = document.createElement("form"); f.method = "dialog";
      const p = document.createElement("p"); p.textContent = msg; f.append(p);
      let inp = null;
      if (kind === "ask") { inp = document.createElement("input"); inp.value = o.value || ""; inp.placeholder = o.placeholder || ""; inp.setAttribute("aria-label", msg); f.append(inp); }
      const a = document.createElement("div"); a.className = "a";
      if (kind !== "alert") { const c = document.createElement("button"); c.type = "button"; c.textContent = o.cancel || (ES ? "Cancelar" : "Cancel"); c.onclick = () => finish(kind === "ask" ? null : false); a.append(c); }
      const ok = document.createElement("button"); ok.className = "p" + (o.danger ? " d" : ""); ok.textContent = o.ok || "OK"; a.append(ok); f.append(a); d.append(f);
      let settled = false;
      const finish = (v) => { if (settled) return; settled = true; d.close(); d.remove(); done(v); };
      f.onsubmit = (e) => { e.preventDefault(); finish(kind === "ask" ? inp.value.trim() || null : kind === "confirm" ? true : undefined); };
      d.addEventListener("cancel", (e) => { e.preventDefault(); finish(kind === "ask" ? null : kind === "confirm" ? false : undefined); });
      d.addEventListener("click", (e) => { if (e.target === d && kind !== "alert") finish(kind === "ask" ? null : false); });
      document.body.append(d); d.showModal(); (inp || ok).focus(); if (inp) inp.select();
    });
  }
  window.cbAsk = (msg, o = {}) => open(msg, o, "ask");
  window.cbConfirm = (msg, o = {}) => open(msg, o, "confirm");
  window.cbAlert = (msg, o = {}) => open(msg, o, "alert");
})();
