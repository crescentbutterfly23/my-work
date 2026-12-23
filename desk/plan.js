/* A client's plan (start date, setup payment, monthly plan) and the extras done for them, kept with the studio's private
   client notes (cinfo/<client>.plan). Nothing here is shown to the client until it's on an invoice.
   An extra or a month counts as billed when a line on one of their invoices (not a void one) carries its id. */
(() => {
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const amount = (v) => { const n = parseFloat(String(v ?? "").replace(/[^\d.,-]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".")); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const monthName = (m) => new Date(m + "-01T12:00").toLocaleDateString("en", { month: "long", year: "numeric" });
/* which invoice each thing is on: { extraId | "plan:2026-12" | "setup": invoice } */
const billed = (invoices) => { const B = {}; for (const v of invoices || []) if (v && v.status !== "void") for (const i of v.items || []) if (i && i.from) B[i.from] = v; return B; };
/* the lines still to bill for a month: setup once, the monthly plan, and every extra up to the end of that month */
function due(plan, invoices, month) { const p = plan || {}, B = billed(invoices), out = [], start = (p.start || "").slice(0, 7);
  if (amount(p.setup) > 0 && !p.setupPaid && !B.setup && start && start <= month) out.push({ desc: "Setup payment", qty: 1, price: amount(p.setup), from: "setup" });
  if (amount(p.monthly) > 0 && start && start <= month && !(p.end && p.end.slice(0, 7) < month) && !B["plan:" + month]) out.push({ desc: `${p.name || "Monthly plan"}, ${monthName(month)}`, qty: 1, price: amount(p.monthly), from: "plan:" + month });
  for (const x of p.extras || []) if (x.id && !B[x.id] && String(x.day || "").slice(0, 7) <= month) out.push({ desc: x.label, qty: 1, price: amount(x.amount), from: x.id });
  return out; }
/* H = { api, cid, info, set } */
async function show(box, note, H) {
  const { docs } = await H.api("docs?since=0&col=contracts,invoices"), K = ((docs.find((d) => d.path === "contracts/" + H.cid) || {}).data || {}).fields || {};
  const inv = docs.filter((d) => d.path.startsWith("invoices/") && d.data && d.data.clientId === H.cid).map((d) => d.data), cur = inv.map((v) => v.currency).filter(Boolean)[0] || "USD";
  const money = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(n), month = now().slice(0, 7);
  const save = async (plan) => { const fresh = await H.api("docs?since=0&col=cinfo"), was = ((fresh.docs.find((d) => d.path === "cinfo/" + H.cid) || {}).data) || H.info || {}, next = { ...was, plan }; // from the latest copy, so nothing else in the notes is overwritten
    await H.api("docs/cinfo/" + H.cid, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }); H.info = next; H.set(next); paint(); };
  const paint = (edit) => { const p = (H.info || {}).plan, B = billed(inv);
    if (!p || edit) { const v = p || { name: "", start: K.start || "", setup: amount(K.setupFee) || "", monthly: amount(K.monthlyFee) || "", includes: K.benefits || "" }; note.textContent = "";
      box.innerHTML = `<p class="note">${p ? "" : K.monthlyFee ? "Filled in from their agreement. Check it and save. " : "Write down what this client pays for. "}Only the studio sees this.</p>
        <div class="ag-row"><label>Plan name<input data-k="name" maxlength="80" value="${esc(v.name)}" placeholder="e.g. Social media, basic"></label><label>Start date<input data-k="start" type="date" value="${esc(v.start)}"></label><label>End date (optional)<input data-k="end" type="date" value="${esc(v.end || "")}"></label></div>
        <div class="ag-row"><label>Setup payment (${esc(cur)})<input data-k="setup" inputmode="decimal" value="${esc(v.setup)}"></label><label>Monthly plan (${esc(cur)})<input data-k="monthly" inputmode="decimal" value="${esc(v.monthly)}"></label></div>
        <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" data-paid style="width:18px;height:18px"${v.setupPaid ? " checked" : ""}> The setup payment is already paid or invoiced</label>
        <label>What the plan includes<input data-k="includes" maxlength="500" value="${esc(v.includes)}" placeholder="e.g. 12 posts and 4 reels a month"></label>
        <div class="acts"><button class="btn sm hot" data-sv>Save plan</button>${p ? '<button class="btn sm" data-cx>Cancel</button>' : ""}</div><p class="note" data-m aria-live="polite"></p>`;
      const m = box.querySelector("[data-m]"); if (p) box.querySelector("[data-cx]").onclick = () => paint();
      box.querySelector("[data-sv]").onclick = async (e) => { const o = { ...(p || {}), extras: (p && p.extras) || [] }; box.querySelectorAll("[data-k]").forEach((x) => o[x.dataset.k] = x.value.trim()); o.setup = amount(o.setup); o.monthly = amount(o.monthly); o.setupPaid = box.querySelector("[data-paid]").checked;
        if (!o.start) { m.textContent = "Add the start date."; return; } if (o.setup < 0 || o.monthly < 0) { m.textContent = "Check the amounts."; return; } if (o.end && o.end < o.start) { m.textContent = "The end date is before the start date."; return; }
        e.target.disabled = true; try { await save(o); } catch (x) { m.textContent = "Couldn’t save: " + x.message; e.target.disabled = false; } }; return; }
    const D = due(p, inv, month), sum = D.reduce((a, x) => a + x.price, 0), X = [...(p.extras || [])].sort((a, b) => String(b.day).localeCompare(String(a.day))), mine = X.filter((x) => String(x.day).slice(0, 7) === month || !B[x.id]), old = X.filter((x) => !mine.includes(x)), pm = B["plan:" + month];
    const row = (x) => `<div class="tm-row"><div><b>${esc(x.label)}</b><br><small>${esc(new Date(x.day + "T12:00").toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }))} · ${B[x.id] ? "on invoice " + esc(B[x.id].number) : "not invoiced yet"}</small></div><div class="tm-b"><b>${esc(money(amount(x.amount)))}</b>${B[x.id] ? "" : `<button class="btn sm" data-rm="${esc(x.id)}" aria-label="Remove ${esc(x.label)}">Remove</button>`}</div></div>`;
    note.textContent = D.length ? money(sum) + " to invoice" : "";
    box.innerHTML = `<div class="ag-st"><b>${esc(p.name || "Monthly plan")}</b> ${esc(money(amount(p.monthly)))} a month, since ${esc(new Date(p.start + "T12:00").toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" }))}${p.end ? `, until ${esc(new Date(p.end + "T12:00").toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" }))}` : ""}</div>${p.includes ? `<p class="note">${esc(p.includes)}</p>` : ""}
      <p class="note">${esc(monthName(month))}: ${pm ? "plan on invoice " + esc(pm.number) + (pm.status === "paid" ? ", paid" : pm.status === "draft" ? ", still a draft" : "") : "plan not invoiced yet"}.</p>
      ${mine.length ? `<div><b>Extras</b>${mine.map(row).join("")}</div>` : `<p class="note">No extras this month. Add work that isn’t part of the plan, so it gets billed.</p>`}
      <form class="ag-row" data-add><label>Extra<input name="label" maxlength="160" required placeholder="e.g. Menu redesign"></label><label>Amount (${esc(cur)})<input name="amount" inputmode="decimal" required></label><label>Date<input name="day" type="date" required value="${now()}"></label><button class="btn sm" style="align-self:end">Add extra</button></form>
      <div class="acts">${D.length ? `<a class="btn sm hot" href="invoices.html?client=${encodeURIComponent(H.cid)}&new=1&plan=${month}">Make an invoice for ${esc(money(sum))}</a>` : ""}<button class="btn sm" data-edit>Edit plan</button></div><p class="note" data-m aria-live="polite"></p>${old.length ? `<details><summary>Earlier extras (${old.length})</summary>${old.map(row).join("")}</details>` : ""}`;
    const m = box.querySelector("[data-m]"); box.querySelector("[data-edit]").onclick = () => paint(true);
    box.querySelectorAll("[data-rm]").forEach((b) => b.onclick = async () => { b.disabled = true; try { await save({ ...p, extras: p.extras.filter((x) => x.id !== b.dataset.rm) }); } catch (x) { b.disabled = false; m.textContent = x.message; } });
    box.querySelector("[data-add]").onsubmit = async (e) => { e.preventDefault(); const f = e.target, n = amount(f.amount.value), l = f.label.value.trim(); if (!l || !(n > 0)) { m.textContent = "Write what it was and an amount above zero."; return; } const b = f.querySelector("button"); b.disabled = true;
      try { await save({ ...p, extras: [...(p.extras || []), { id: "x" + uid(), day: f.day.value || now(), label: l, amount: n }] }); } catch (x) { b.disabled = false; m.textContent = "Couldn’t save: " + x.message; } }; };
  paint(); }
window.cbPlan = { due, billed, amount, show };
})();
