// Business Hub: Sales & reach, and Financials.
// One row per sale, reach count, income or expense, in a table of its own: never in "docs", so nothing here goes out with the
// pages that load records, and the studio can't open it in the app unless the client's main person shares it.
// Amounts are whole cents. Income = every sale + other income. Expenses = what they log + the studio's invoices they've paid.
// index.js passes its own helpers in as H (json, err, getDoc, putDoc, logAct, isMain, areas).

export const CURRENCIES = ['USD', 'EUR', 'MXN', 'CAD', 'GBP', 'CUP'];
export const REACH = ['web', 'email', 'walkins', 'events', 'referrals', 'other'];
const AREA = { sale: 'sales', reach: 'sales', income: 'finance', expense: 'finance' };
const MAX_CENTS = 1e11, now = () => Date.now();

let made = false;
async function tables(env) { if (made) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS hub_money (client_id TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, label TEXT, cat TEXT, qty REAL NOT NULL DEFAULT 0, cents INTEGER NOT NULL DEFAULT 0, note TEXT, receipt TEXT, receipt_name TEXT, src TEXT, by TEXT, at INTEGER NOT NULL, PRIMARY KEY (client_id, id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS hub_money_day ON hub_money (client_id, kind, day)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS hub_money_set (client_id TEXT PRIMARY KEY, v TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS hub_money_sent (client_id TEXT NOT NULL, inv TEXT NOT NULL, n INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY (client_id, inv, n))'), // overdue reminders already sent
  ]); made = true; }

const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
export const dayOk = (d) => { if (!/^20\d\d-\d\d-\d\d$/.test(String(d))) return false; const t = new Date(d + 'T00:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === d; };
const monthOk = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(String(m));
const shift = (m, n) => { const [y, mo] = m.split('-').map(Number), d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const FILE = /^\/calendar\/m\/[A-Za-z0-9][\w.-]{5,120}$/;

/* one entry, cleaned. Answers { error } when it can't be saved */
export function cleanEntry(b) { b = b && typeof b === 'object' ? b : {}; const kind = String(b.kind || ''); if (!AREA[kind]) return { error: 'Unknown kind of entry' };
  if (!dayOk(b.day)) return { error: 'Pick a date' };
  const cents = kind === 'reach' ? 0 : Math.round(Number(b.cents)), qty = kind === 'reach' ? Math.round(Number(b.qty)) : kind === 'sale' ? Number(b.qty == null || b.qty === '' ? 1 : b.qty) : 0;
  if (!Number.isFinite(cents) || Math.abs(cents) > MAX_CENTS) return { error: 'Check the amount' };
  if (!Number.isFinite(qty) || Math.abs(qty) > 1e9) return { error: 'Check the quantity' };
  if (kind === 'reach' && qty < 1) return { error: 'Enter how many people' };
  if (kind !== 'reach' && cents === 0) return { error: 'Enter an amount' };
  if ((kind === 'income' || kind === 'expense') && cents < 0) return { error: 'Enter an amount above zero' }; // a sale can be negative: that's a refund
  const cat = kind === 'reach' ? (REACH.includes(b.cat) ? b.cat : 'other') : s(b.cat, 60);
  return { kind, day: b.day, label: s(b.label, 160), cat, qty, cents, note: s(b.note, 500), receipt: kind === 'expense' && FILE.test(String(b.receipt || '')) ? b.receipt : '', receiptName: kind === 'expense' ? s(b.receiptName, 160) : '' }; }

async function settings(env, cid) { const r = await env.DB.prepare('SELECT v FROM hub_money_set WHERE client_id=?').bind(cid).first(); let d = {}; try { d = r ? JSON.parse(r.v) : {}; } catch (e) {}
  return { currency: CURRENCIES.includes(d.currency) ? d.currency : 'USD', goals: d.goals && typeof d.goals === 'object' ? d.goals : {}, share: { sales: !!(d.share && d.share.sales), finance: !!(d.share && d.share.finance) }, remind: d.remind === true }; }
const saveSettings = (env, cid, d) => env.DB.prepare('INSERT INTO hub_money_set (client_id, v) VALUES (?1, ?2) ON CONFLICT(client_id) DO UPDATE SET v=?2').bind(cid, JSON.stringify(d)).run();

/* who may open an area. The main person always; a teammate only if it's ticked for them; the studio (also while testing as a client) only what's shared, to read */
const onTeam = (me, area) => !me.designer && !me.testing && !!me.clientId && (!Array.isArray(me.areas) || me.areas.includes(area));
const canSee = (me, area, set) => (me.designer || me.testing ? set.share[area] : onTeam(me, area));

/* the studio's invoices to this client: what they paid counts as an expense, on the day it was paid */
async function studioInvoices(env, cid, cur) { const { results } = await env.DB.prepare("SELECT path, data FROM docs WHERE col='invoices' AND deleted=0 AND client_id=?").bind(cid).all(), out = [];
  for (const r of results) { let d; try { d = JSON.parse(r.data); } catch (e) { continue; } if (d.status !== 'sent' && d.status !== 'paid') continue;
    const sub = (d.items || []).reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0), cents = Math.round(sub * (1 + (+d.tax || 0) / 100) * 100), currency = d.currency || 'USD';
    const day = String(d.status === 'paid' ? d.paidAt || d.issued || '' : d.issued || '').slice(0, 10);
    out.push({ id: r.path.slice(9), number: s(d.number, 40), day, due: String(d.due || '').slice(0, 10), cents, currency, paid: d.status === 'paid', counts: d.status === 'paid' && currency === cur && dayOk(day) }); }
  return out.sort((a, b) => b.day.localeCompare(a.day)); }

const row = (r) => ({ id: r.id, kind: r.kind, day: r.day, label: r.label || '', cat: r.cat || '', qty: r.qty, cents: r.cents, note: r.note || '', receipt: r.receipt || '', receiptName: r.receipt_name || '', by: r.by || '', imported: /^import:/.test(r.src || '') });
const LIST = 'id, kind, day, label, cat, qty, cents, note, receipt, receipt_name, src, by';

async function salesView(env, cid, m) { const from = m + '-01', to = m + '-31', pm = shift(m, -1), q = (t, ...a) => env.DB.prepare(t).bind(cid, ...a);
  const [days, months, items, reach, list, batches] = await env.DB.batch([
    q("SELECT day, SUM(cents) c, COUNT(*) n FROM hub_money WHERE client_id=? AND kind='sale' AND day BETWEEN ? AND ? GROUP BY day ORDER BY day", from, to),
    q("SELECT substr(day,1,7) m, SUM(cents) c, COUNT(*) n FROM hub_money WHERE client_id=? AND kind='sale' AND day BETWEEN ? AND ? GROUP BY m", shift(m, -11) + '-01', to),
    q("SELECT label, SUM(cents) c, SUM(qty) q FROM hub_money WHERE client_id=? AND kind='sale' AND day BETWEEN ? AND ? GROUP BY label ORDER BY c DESC LIMIT 8", from, to),
    q("SELECT substr(day,1,7) m, cat, SUM(qty) q FROM hub_money WHERE client_id=? AND kind='reach' AND day BETWEEN ? AND ? GROUP BY m, cat", pm + '-01', to),
    q(`SELECT ${LIST} FROM hub_money WHERE client_id=? AND kind IN ('sale','reach') AND day BETWEEN ? AND ? ORDER BY day DESC, at DESC, id LIMIT 201`, from, to),
    q("SELECT src, COUNT(*) n, SUM(cents) c, MIN(day) a, MAX(day) b, MAX(at) at, MAX(note) f FROM hub_money WHERE client_id=? AND src LIKE 'import:%' GROUP BY src ORDER BY at DESC LIMIT 10"),
  ]);
  const by = Object.fromEntries(months.results.map((r) => [r.m, r])), rc = (x) => Object.fromEntries(reach.results.filter((r) => r.m === x).map((r) => [r.cat, r.q]));
  return { month: m, days: days.results.map((r) => ({ day: r.day, cents: r.c, n: r.n })), months: [...Array(12)].map((_, i) => { const k = shift(m, i - 11); return { month: k, cents: by[k] ? by[k].c : 0, n: by[k] ? by[k].n : 0 }; }),
    items: items.results.map((r) => ({ label: r.label || '', cents: r.c, qty: r.q })), reach: rc(m), reachBefore: rc(pm), list: list.results.slice(0, 200).map(row), more: list.results.length > 200,
    imports: batches.results.map((r) => ({ id: r.src.slice(7), n: r.n, cents: r.c, from: r.a, to: r.b, at: r.at, file: r.f || '' })) }; }

async function financeView(env, cid, m, cur) { const y = m.slice(0, 4), q = (t, ...a) => env.DB.prepare(t).bind(cid, ...a);
  const [sums, cats, list] = await env.DB.batch([
    q("SELECT substr(day,1,7) m, kind, SUM(cents) c FROM hub_money WHERE client_id=? AND kind != 'reach' AND day BETWEEN ? AND ? GROUP BY m, kind", y + '-01-01', y + '-12-31'),
    q("SELECT cat, SUM(cents) c FROM hub_money WHERE client_id=? AND kind='expense' AND day BETWEEN ? AND ? GROUP BY cat ORDER BY c DESC", m + '-01', m + '-31'),
    q(`SELECT ${LIST} FROM hub_money WHERE client_id=? AND kind IN ('income','expense') AND day BETWEEN ? AND ? ORDER BY day DESC, at DESC, id LIMIT 501`, m + '-01', m + '-31'),
  ]);
  const inv = await studioInvoices(env, cid, cur), M = [...Array(12)].map((_, i) => ({ month: y + '-' + String(i + 1).padStart(2, '0'), sales: 0, income: 0, expense: 0, studio: 0 })), at = (k) => M[+k.slice(5, 7) - 1];
  for (const r of sums.results) at(r.m)[r.kind === 'sale' ? 'sales' : r.kind] = r.c;
  for (const v of inv) if (v.counts && v.day.startsWith(y)) at(v.day).studio += v.cents;
  return { month: m, year: y, months: M, cats: cats.results.map((r) => ({ cat: r.cat || '', cents: r.c })), list: list.results.slice(0, 500).map(row), more: list.results.length > 500, invoices: inv.filter((v) => !v.paid || v.day.startsWith(m)) }; }

/* the accountant's file. A cell that starts like a formula gets a quote in front, so a spreadsheet never runs it */
const cell = (v) => { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
export const csvOf = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
const money = (c) => (c / 100).toFixed(2);
async function exportCsv(env, cid, from, to, set, es, origin) { const q = (t) => env.DB.prepare(t).bind(cid, from, to), T = es ? { sales: 'Ventas', income: 'Ingreso', expense: 'Gasto', inv: 'Factura del estudio', head: ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Ingresos', 'Gastos', 'Moneda', 'Recibo', 'Nota'], tot: 'Total', net: 'Resultado', day: 'Ventas de ese día' } : { sales: 'Sales', income: 'Income', expense: 'Expense', inv: 'Studio invoice', head: ['Date', 'Type', 'Category', 'Description', 'Money in', 'Money out', 'Currency', 'Receipt', 'Note'], tot: 'Total', net: 'Net', day: 'Sales that day' };
  const [sales, rest] = await env.DB.batch([q("SELECT day, SUM(cents) c, COUNT(*) n FROM hub_money WHERE client_id=? AND kind='sale' AND day BETWEEN ? AND ? GROUP BY day"), q(`SELECT ${LIST} FROM hub_money WHERE client_id=? AND kind IN ('income','expense') AND day BETWEEN ? AND ?`)]);
  const L = []; let a = 0, b = 0; const put = (day, type, cat, label, inn, out, rc, note) => { a += inn || 0; b += out || 0; L.push([day, type, cat, label, inn == null ? '' : money(inn), out == null ? '' : money(out), set.currency, rc ? origin + rc : '', note || '']); };
  for (const r of sales.results) put(r.day, T.sales, '', T.day + ': ' + r.n, r.c, null);
  for (const r of rest.results) r.kind === 'income' ? put(r.day, T.income, r.cat, r.label, r.cents, null, '', r.note) : put(r.day, T.expense, r.cat, r.label, null, r.cents, r.receipt, r.note);
  for (const v of await studioInvoices(env, cid, set.currency)) if (v.counts && v.day >= from && v.day <= to) put(v.day, T.expense, T.inv, v.number, null, v.cents);
  L.sort((x, y) => x[0].localeCompare(y[0])); return csvOf([T.head, ...L, [], [T.tot, '', '', '', money(a), money(b), set.currency], [T.net, '', '', '', money(a - b), '', set.currency]]); }

/* a receipt photo also goes in Documents → Receipts. Same people as Financials; hidden from the studio unless Financials is shared */
const RCP = (cid) => 'hfiles/' + cid + '--receipts';
async function fileReceipt(env, H, me, e, set) { const p = RCP(me.clientId), cur = await H.getDoc(env, p), d = cur ? cur.data : { clientId: me.clientId, name: 'Receipts', parent: '', area: 'finance', starter: 'receipts', items: [] }, items = d.items || [];
  if (items.some((x) => x.url === e.receipt)) return; const nm = s([e.day, e.label || e.cat, e.receiptName].filter(Boolean).join(' '), 200);
  await H.putDoc(env, p, { ...d, noStudio: !set.share.finance, items: items.concat({ id: 'r' + now().toString(36) + Math.random().toString(36).slice(2, 6), name: nm, url: e.receipt, type: /\.pdf$/i.test(e.receipt) ? 'application/pdf' : 'image/' + (/\.png$/i.test(e.receipt) ? 'png' : 'jpeg'), size: 0, at: new Date().toISOString(), by: me.email || '' }).slice(-3000), updated: new Date().toISOString(), by: me.email }); }

export async function moneyRoute(req, env, url, me, act, H) {
  const cid = me.designer ? String(url.searchParams.get('client') || '') : me.clientId; if (!cid) return H.err(400, 'Which client?');
  if (me.designer && !H.inScope(me, cid)) return H.err(403, 'That client isn’t assigned to you');
  const c = await H.getDoc(env, 'clients/' + cid); if (!c) return H.err(404, 'Client not found');
  if (me.designer ? !c.data.hub : !me.hub) return H.err(403, 'Sales and Financials are part of the Business Hub add-on. Ask your designer about it.');
  await tables(env); const set = await settings(env, cid), main = H.isMain(me) && !me.testing;
  const no = (area) => H.json({ error: me.designer || me.testing ? 'This is private to the client. They can share it with the studio from this page.' : 'Your account doesn’t include this part. Ask the main person on your team.', private: true }, 403);
  const log = (act2, what) => (me.testing || me.designer ? null : H.logAct(env, cid, me.email, act2, what));

  if (req.method === 'GET') {
    const m = monthOk(url.searchParams.get('month')) ? url.searchParams.get('month') : new Date().toISOString().slice(0, 7), base = { currency: set.currency, currencies: CURRENCIES, main, canWrite: !me.designer && !me.testing };
    if (act === 'sales') return canSee(me, 'sales', set) ? H.json({ ...base, goals: set.goals, share: set.share.sales, ...(await salesView(env, cid, m)) }) : no();
    if (act === 'finance') { if (!canSee(me, 'finance', set)) return no(); const P = c.data.people || {}, adm = H.adminOf(c.data);
      const team = main ? (c.data.logins || []).map((e) => String(e).toLowerCase()).filter((e) => e !== adm).map((e) => { const a = H.teamOf(c.data, e).areas || []; return { email: e, name: (P[e] || {}).name || '', sales: a.includes('sales'), finance: a.includes('finance') }; }) : undefined;
      return H.json({ ...base, share: set.share.finance, remind: main ? set.remind : undefined, team, ...(await financeView(env, cid, m, set.currency)) }); }
    if (act === 'export') { if (!canSee(me, 'finance', set)) return no(); const from = url.searchParams.get('from'), to = url.searchParams.get('to'); if (!dayOk(from) || !dayOk(to) || from > to) return H.err(400, 'Pick the dates');
      await log('downloaded', 'the financials'); return new Response(await exportCsv(env, cid, from, to, set, url.searchParams.get('lang') === 'es', url.origin), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="financials-${from}-to-${to}.csv"`, 'cache-control': 'no-store' } }); }
    return H.err(404, 'Not found'); }

  if (req.method !== 'POST') return H.err(405, 'Not allowed');
  if (me.designer || me.testing) return H.err(403, 'Only the client’s team can change this');
  const b = await req.json().catch(() => ({}));
  if (act === 'save') { const e = cleanEntry(b); if (e.error) return H.err(400, e.error); if (!onTeam(me, AREA[e.kind])) return no();
    const id = /^[\w-]{4,60}$/.test(String(b.id || '')) ? b.id : '', old = id ? await env.DB.prepare('SELECT kind, receipt FROM hub_money WHERE client_id=? AND id=?').bind(cid, id).first() : null;
    if (id && !old) return H.err(404, 'That entry was removed. Reload the page.'); if (old && AREA[old.kind] !== AREA[e.kind]) return H.err(403, 'Not allowed');
    const key = id || 'e' + now().toString(36) + Math.random().toString(36).slice(2, 8);
    await env.DB.prepare("INSERT INTO hub_money (client_id,id,kind,day,label,cat,qty,cents,note,receipt,receipt_name,src,by,at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,'',?12,?13) ON CONFLICT(client_id,id) DO UPDATE SET kind=?3, day=?4, label=?5, cat=?6, qty=?7, cents=?8, note=?9, receipt=?10, receipt_name=?11, by=?12").bind(cid, key, e.kind, e.day, e.label, e.cat, e.qty, e.cents, e.note, e.receipt, e.receiptName, me.email || '', now()).run();
    if (e.receipt && (!old || old.receipt !== e.receipt)) await fileReceipt(env, H, me, e, set);
    await log('changed', AREA[e.kind] === 'sales' ? 'sales' : 'the financials'); return H.json({ ok: true, id: key }); }
  if (act === 'delete') { const old = await env.DB.prepare('SELECT kind FROM hub_money WHERE client_id=? AND id=?').bind(cid, String(b.id || '')).first(); if (!old) return H.json({ ok: true }); if (!onTeam(me, AREA[old.kind])) return no();
    await env.DB.prepare('DELETE FROM hub_money WHERE client_id=? AND id=?').bind(cid, String(b.id)).run(); await log('removed', AREA[old.kind] === 'sales' ? 'a sales entry' : 'a financials entry'); return H.json({ ok: true }); }
  if (act === 'import') { if (!onTeam(me, 'sales')) return no(); const batch = String(b.batch || ''); if (!/^[\w-]{6,40}$/.test(batch)) return H.err(400, 'Start the import again');
    const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 500), out = []; let bad = 0; const file = s(b.file, 120);
    for (const x of rows) { const e = cleanEntry({ ...x, kind: 'sale' }); if (e.error || !/^[\w-]{6,60}$/.test(String(x.id || ''))) { bad++; continue; } out.push([x.id, e.day, e.label, e.qty, e.cents]); }
    // the id comes from the file's own order number, so the same order is never counted twice
    const r = await env.DB.prepare("INSERT INTO hub_money (client_id,id,kind,day,label,cat,qty,cents,note,src,by,at) SELECT ?1, json_extract(value,'$[0]'), 'sale', json_extract(value,'$[1]'), json_extract(value,'$[2]'), '', json_extract(value,'$[3]'), json_extract(value,'$[4]'), ?2, ?3, ?4, ?5 FROM json_each(?6) WHERE true ON CONFLICT(client_id,id) DO NOTHING").bind(cid, file, 'import:' + batch, me.email || '', now(), JSON.stringify(out)).run();
    await log('changed', 'sales'); const added = r.meta.changes; return H.json({ ok: true, added, already: out.length - added, bad }); }
  if (act === 'undo') { if (!onTeam(me, 'sales')) return no(); const r = await env.DB.prepare('DELETE FROM hub_money WHERE client_id=? AND src=?').bind(cid, 'import:' + String(b.batch || '')).run(); await log('removed', 'a sales import'); return H.json({ ok: true, removed: r.meta.changes }); }
  if (act === 'goals') { if (!onTeam(me, 'sales')) return no(); const g = {}, n = (v) => { v = Math.round(Number(v)); return v > 0 && v <= MAX_CENTS ? v : 0; }; for (const k of ['sales', ...REACH]) { const v = n((b.goals || {})[k]); if (v) g[k] = v; }
    await saveSettings(env, cid, { ...set, goals: g }); await log('changed', 'the sales goals'); return H.json({ ok: true, goals: g }); }
  if (!main) return H.err(403, 'Only the main person on your team can change this');
  if (act === 'currency') { if (!CURRENCIES.includes(b.currency)) return H.err(400, 'Pick a currency'); await saveSettings(env, cid, { ...set, currency: b.currency }); return H.json({ ok: true }); }
  if (act === 'remind') { await saveSettings(env, cid, { ...set, remind: b.on === true }); return H.json({ ok: true, remind: b.on === true }); }
  if (act === 'share') { if (b.area !== 'sales' && b.area !== 'finance') return H.err(400, 'What?'); const on = b.on === true; await saveSettings(env, cid, { ...set, share: { ...set.share, [b.area]: on } });
    if (b.area === 'finance') { const f = await H.getDoc(env, RCP(cid)); if (f) await H.putDoc(env, RCP(cid), { ...f.data, noStudio: !on }); }
    await H.logAct(env, cid, me.email, 'changed', `${b.area === 'sales' ? 'sales' : 'financials'}: ${on ? 'shared with' : 'hidden from'} the studio`, 0); return H.json({ ok: true, share: on }); }
  if (act === 'access') { const to = String(b.email || '').trim().toLowerCase(), a = b.area; if (a !== 'sales' && a !== 'finance') return H.err(400, 'What?'); if (!(c.data.logins || []).map((e) => String(e).toLowerCase()).includes(to) || to === H.adminOf(c.data)) return H.err(400, 'They aren’t on your team');
    const has = new Set(H.teamOf(c.data, to).areas || []); b.on === true ? has.add(a) : has.delete(a); const people = { ...(c.data.people || {}) }; people[to] = { ...(people[to] || {}), areas: [...has] }; await H.putDoc(env, 'clients/' + cid, { ...c.data, people });
    await H.logAct(env, cid, me.email, 'changed', `who can open ${a === 'sales' ? 'sales' : 'the financials'}`, 0); return H.json({ ok: true }); }
  return H.err(404, 'Not found'); }

/* Export my data: the main person gets all of it; the studio only what's shared */
export async function moneyExport(env, cid, me) { await tables(env); const set = await settings(env, cid), kinds = Object.keys(AREA).filter((k) => !(me.designer || me.testing) || set.share[AREA[k]]);
  if (!kinds.length) return null; const { results } = await env.DB.prepare(`SELECT ${LIST} FROM hub_money WHERE client_id=? AND kind IN (${kinds.map(() => '?').join(',')}) ORDER BY day, id`).bind(cid, ...kinds).all();
  return { currency: set.currency, goals: set.goals, entries: results.map((r) => { const x = row(r); return { ...x, amount: r.kind === 'reach' ? undefined : money(r.cents), cents: undefined }; }) }; }
export async function moneyFiles(env, cid) { await tables(env); return (await env.DB.prepare("SELECT DISTINCT receipt r FROM hub_money WHERE client_id=? AND receipt != ''").bind(cid).all()).results.map((x) => x.r); }
export async function moneyErase(env, cid) { await tables(env); await env.DB.batch([env.DB.prepare('DELETE FROM hub_money WHERE client_id=?').bind(cid), env.DB.prepare('DELETE FROM hub_money_set WHERE client_id=?').bind(cid), env.DB.prepare('DELETE FROM hub_money_sent WHERE client_id=?').bind(cid)]); }

/* ---------- automations ---------- */
/* Boards: "when Status changes to Paid, add it to Sales" (Financials counts it too). The sale's id comes from the board and the row, so a row
   is only ever counted once. Correcting the row's amount corrects the sale; moving the row on, or deleting it, leaves the sale. */
export const saleRuleOk = (me) => onTeam(me, 'sales');
const saleRules = (B) => ((B && B.autos) || []).filter((a) => a.on && a.act === 'sale');
export function saleRulesChanged(old, B) { const key = (a) => JSON.stringify([a.id, a.col, a.value, a.amt]), had = new Set(saleRules(old).map(key)); return saleRules(B).some((a) => !had.has(key(a))); }
export function boardSaleRows(bid, old, B) { const out = { add: [], fix: [] }; if (!old) return out; const O = Object.fromEntries((old.rows || []).map((r) => [r.id, r])), seen = new Set();
  const cents = (r, col) => { const c = Math.round(Number(r && r.cells && r.cells[col]) * 100); return Number.isFinite(c) && Math.abs(c) <= MAX_CENTS ? c : 0; };
  for (const a of saleRules(B)) { if (a.when !== 'status' || !a.value || !(B.columns || []).some((c) => c.id === a.amt && c.type === 'number')) continue;
    for (const r of B.rows || []) { const id = 'b-' + String(bid).slice(-20) + '-' + r.id, c = cents(r, a.amt), was = O[r.id], before = cents(was, a.amt); if (!c || seen.has(id)) continue;
      if (r.cells[a.col] === a.value && !(was && was.cells[a.col] === a.value && before)) { seen.add(id); out.add.push([id, s(r.name, 160), c]); } // just became Paid, or was Paid and only now has an amount
      else if (before && before !== c) { seen.add(id); out.fix.push([id, c]); } } }
  return out; }
export async function boardSales(env, H, me, cid, bid, old, B, day) { const { add, fix } = boardSaleRows(bid, old, B); if (!add.length && !fix.length) return 0; await tables(env); const src = 'board:' + bid; let n = 0;
  if (add.length) n += (await env.DB.prepare("INSERT INTO hub_money (client_id,id,kind,day,label,cat,qty,cents,note,src,by,at) SELECT ?1, json_extract(value,'$[0]'), 'sale', ?2, json_extract(value,'$[1]'), '', 1, json_extract(value,'$[2]'), ?3, ?4, ?5, ?6 FROM json_each(?7) WHERE true ON CONFLICT(client_id,id) DO UPDATE SET cents=excluded.cents WHERE cents != excluded.cents").bind(cid, day, s(B.name, 80), src, me.email || '', now(), JSON.stringify(add)).run()).meta.changes;
  if (fix.length) n += (await env.DB.prepare("UPDATE hub_money SET cents=(SELECT json_extract(value,'$[1]') FROM json_each(?3) WHERE json_extract(value,'$[0]')=hub_money.id) WHERE client_id=?1 AND src=?2 AND id IN (SELECT json_extract(value,'$[0]') FROM json_each(?3))").bind(cid, src, JSON.stringify(fix)).run()).meta.changes;
  if (n) await H.logAct(env, cid, me.email, 'changed', 'sales'); return n; }

/* Studio invoices past their due date: an email to the client's main person, only if they turned it on in Financials. The day after it's due,
   then once a week, four in all. Each one is written down before it's sent, so two runs can't send it twice; if sending fails it's tried again later. */
export async function invoiceReminders(env, H, today) { await tables(env); const { results } = await env.DB.prepare('SELECT client_id, v FROM hub_money_set').all(); let sent = 0, tries = 0;
  for (const r of results) { if (tries >= 5) break; let d; try { d = JSON.parse(r.v); } catch (e) { continue; } if (d.remind !== true) continue; const cid = r.client_id;
    const c = await H.getDoc(env, 'clients/' + cid); if (!c || !H.hubOn(c.data)) continue; const to = H.adminOf(c.data); if (!to) continue;
    const late = (await studioInvoices(env, cid, 'USD')).filter((v) => !v.paid && v.cents > 0 && dayOk(v.due) && v.due < today); if (!late.length) continue;
    const had = Object.fromEntries((await env.DB.prepare('SELECT inv, COUNT(*) n, MAX(day) day FROM hub_money_sent WHERE client_id=? GROUP BY inv').bind(cid).all()).results.map((x) => [x.inv, x])), mine = [];
    for (const v of late) { const h = had[v.id], n = h ? h.n : 0; if (h && (n >= 4 || Date.parse(today) - Date.parse(h.day) < 7 * 864e5)) continue;
      const w = await env.DB.prepare('INSERT INTO hub_money_sent (client_id, inv, n, day) VALUES (?,?,?,?) ON CONFLICT DO NOTHING').bind(cid, v.id, n, today).run(); if (w.meta.changes) mine.push({ ...v, n }); }
    if (!mine.length) continue; tries++; const k = await H.getDoc(env, 'contracts/' + cid), m = reminderMail(mine, ((k && k.data.lang) || 'es') === 'es', env.PUBLIC_ORIGIN);
    try { await H.send(env, to, m.subject, m.lines, m.link); sent++; }
    catch (e) { console.log('invoice reminder failed', e.message); await env.DB.batch(mine.map((v) => env.DB.prepare('DELETE FROM hub_money_sent WHERE client_id=? AND inv=? AND n=?').bind(cid, v.id, v.n))); } }
  return sent; }
export function reminderMail(L, es, origin) { const cash = (v) => new Intl.NumberFormat(es ? 'es' : 'en-US', { style: 'currency', currency: /^[A-Z]{3}$/.test(v.currency) ? v.currency : 'USD' }).format(v.cents / 100), day = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString(es ? 'es' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), one = L.length === 1;
  return { subject: es ? (one ? `La factura ${L[0].number} está vencida` : `Tienes ${L.length} facturas vencidas`) : (one ? `Invoice ${L[0].number} is past due` : `You have ${L.length} invoices past due`),
    lines: [...L.map((v) => es ? `Factura ${v.number}: ${cash(v)}, venció el ${day(v.due)}.` : `Invoice ${v.number}: ${cash(v)}, was due ${day(v.due)}.`),
      es ? 'Si ya la pagaste, avísale al estudio para que la marque como pagada.' : 'If you’ve already paid, let the studio know so it can be marked as paid.',
      es ? 'Recibes este correo porque lo activaste en Finanzas. Puedes apagarlo ahí mismo.' : 'You get this email because you turned it on in Financials. You can turn it off there.'],
    link: origin ? { url: origin + '/calendar/documents.html#f=invoices', text: es ? 'Ver mis facturas' : 'See my invoices' } : null }; }
