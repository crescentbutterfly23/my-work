/* Reads a sales file (.csv) from Square, Shopify, Stripe or anything else with a date and an amount. Runs in the browser: the
   file itself is never uploaded, only the sales found in it. Used by calendar/sales.html; tests/hub-import.test.mjs checks it. */

export function parseCsv(text) { text = String(text).replace(/^\ufeff/, ''); const first = text.slice(0, (text.search(/\r?\n/) + 1 || text.length + 1) - 1), n = (c) => first.split(c).length, sep = [',', ';', '\t'].sort((a, b) => n(b) - n(a))[0];
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f.trim() === '') { q = true; f = ''; } else if (c === sep) { r.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; r.push(f); rows.push(r); r = []; f = ''; } else f += c; }
  if (f || r.length) { r.push(f); rows.push(r); }
  return rows.filter((x) => x.some((v) => v.trim())); }

/* "$1,234.50", "(12.00)", "-3", "1.234,50 €" → cents. null when it isn't an amount */
export function toCents(v) { let t = String(v == null ? '' : v).trim(); if (!t) return null; const neg = /^\(.*\)$/.test(t) || /^[^\d]*[-−]/.test(t) || /-$/.test(t); t = t.replace(/[^\d.,]/g, ''); if (!/\d/.test(t)) return null;
  const c = t.lastIndexOf(','), d = t.lastIndexOf('.'), dec = c >= 0 && d >= 0 ? (c > d ? ',' : '.') : c >= 0 ? (/,\d{3}$/.test(t) || t.indexOf(',') !== c ? '' : ',') : d >= 0 && t.indexOf('.') !== d ? '' : '.';
  t = dec === ',' ? t.replace(/\./g, '').replace(',', '.') : dec === '.' ? t.replace(/,/g, '') : t.replace(/[.,]/g, ''); const n = Math.round(parseFloat(t) * 100); return Number.isFinite(n) ? (neg ? -n : n) : null; }

const MON = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
/* order: 'mdy' or 'dmy' for dates like 04/12/2026 */
export function toDay(v, order = 'mdy') { const t = String(v == null ? '' : v).trim(); let y, m, d, x;
  if ((x = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [, y, m, d] = x;
  else if ((x = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) { y = x[3]; [m, d] = order === 'dmy' ? [x[2], x[1]] : [x[1], x[2]]; }
  else if ((x = t.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/))) { y = x[3]; m = MON[x[1].toLowerCase()]; d = x[2]; }
  else if ((x = t.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*\.?[ -](\d{4})/))) { y = x[3]; m = MON[x[2].toLowerCase()]; d = x[1]; } else return '';
  y = +y < 100 ? 2000 + +y : +y; m = +m; d = +d; const dt = new Date(Date.UTC(y, m - 1, d)); return y >= 2000 && y < 2100 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : ''; }
/* which way round are the dates? Only a day above 12 can tell; '' = the file doesn't say */
export function dateOrder(vals) { for (const v of vals) { const x = String(v).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); if (!x) continue; if (+x[1] > 12) return 'dmy'; if (+x[2] > 12) return 'mdy'; } return ''; }
export const datesUnsure = (vals) => vals.some((v) => /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(String(v).trim())) && !dateOrder(vals);

const norm = (h) => String(h).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const pick = (H, names) => { for (const n of names) { const i = H.indexOf(n); if (i >= 0) return i; } return -1; };

/* where the file is from, and which column is which (-1 = none) */
export function detect(head) { const H = head.map(norm), has = (...n) => n.every((x) => H.includes(x)), col = (...n) => pick(H, n);
  if (has('lineitem name', 'financial status')) return { from: 'shopify', map: { date: col('created at', 'paid at'), amount: col('subtotal'), item: col('lineitem name'), qty: col('lineitem quantity'), id: col('id', 'name') } };
  if (H.includes('amount refunded') || (has('id', 'amount') && H.some((h) => /^created/.test(h)))) return { from: 'stripe', map: { date: H.findIndex((h) => /^created/.test(h)), amount: col('amount'), item: col('description', 'product name'), qty: -1, id: col('id') } };
  if (H.includes('net sales') && (H.includes('transaction id') || H.includes('gross sales'))) return { from: 'square', map: { date: col('date'), amount: col('net sales'), item: col('item', 'description'), qty: col('qty', 'quantity'), id: col('transaction id') } };
  return { from: 'other', map: { date: col('date', 'fecha', 'day', 'dia', 'created at', 'order date'), amount: col('net sales', 'amount', 'total', 'monto', 'importe', 'subtotal', 'gross sales', 'price', 'precio'), item: col('item', 'product', 'producto', 'description', 'descripcion', 'name', 'nombre', 'concepto'), qty: col('qty', 'quantity', 'cantidad', 'units'), id: col('transaction id', 'order id', 'order number', 'id', 'pedido', 'order') } }; }

function hash(t) { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 13; } return (a >>> 0).toString(36).padStart(7, '0') + (b >>> 0).toString(36).padStart(7, '0'); }

/* rows (with the header first) → { sales: [{ id, day, label, qty, cents }], skipped: { unpaid, currency, unreadable, zero } }.
   Taxes and shipping are left out where the file shows them apart. The id comes from the order number and line, so the same file twice adds nothing. */
export function readSales(rows, { from, map, order, currency } = {}) { const H = rows[0].map(norm), body = rows.slice(1), out = [], sk = { unpaid: 0, currency: 0, unreadable: 0, zero: 0 }, seen = new Map(), g = (r, i) => (i >= 0 ? String(r[i] == null ? '' : r[i]).trim() : '');
  const c = (n) => H.indexOf(n), cur = H.findIndex((h) => h === 'currency' || h === 'moneda'), other = (r) => { const v = g(r, cur).toUpperCase(); return !!v && !!currency && v !== currency; };
  const add = (key, day, label, qty, cents) => { if (!cents) { sk.zero++; return; } const base = from + '|' + key, n = (seen.get(base) || 0) + 1; seen.set(base, n); out.push({ id: 'i' + hash(base + '|' + n), day, label: label.slice(0, 160), qty: Number.isFinite(qty) && qty ? qty : 1, cents }); };
  if (from === 'shopify') { const orders = new Map(), nm = c('name'); // one row per product; the order's own numbers are only on its first row
    for (const r of body) { const k = g(r, nm) || g(r, map.id); if (!orders.has(k)) orders.set(k, []); orders.get(k).push(r); }
    for (const [k, L] of orders) { const f = L[0], st = g(f, c('financial status')).toLowerCase(); if (/voided|pending|expired|authorized|unpaid/.test(st) || g(f, c('cancelled at'))) { sk.unpaid++; continue; } if (other(f)) { sk.currency++; continue; }
      const day = toDay(g(f, map.date), order), sub = toCents(g(f, map.amount)); if (!day || sub == null) { sk.unreadable++; continue; }
      const back = toCents(g(f, c('refunded amount'))) || 0, net = Math.max(0, sub - Math.max(0, back)); // refunds come off the order
      const lines = L.map((r) => ({ label: g(r, map.item), qty: parseFloat(g(r, map.qty)) || 1, w: Math.max(0, (toCents(g(r, c('lineitem price'))) || 0) * (parseFloat(g(r, map.qty)) || 1)) })), all = lines.reduce((a, x) => a + x.w, 0); let left = net;
      if (!net) { sk.zero++; continue; } lines.forEach((x, i) => { const part = i === lines.length - 1 ? left : all ? Math.round((net * x.w) / all) : 0; left -= part; if (part) add(k + '|' + i, day, x.label || k, x.qty, part); }); } // the discount is spread over the order's products
    return { sales: out, skipped: sk }; }
  for (const r of body) { if (from === 'stripe') { const st = g(r, c('status')).toLowerCase(); if ((st && !/paid|succeeded|refunded/.test(st)) || /^false$/i.test(g(r, c('captured')))) { sk.unpaid++; continue; } }
    if (other(r)) { sk.currency++; continue; } const day = toDay(g(r, map.date), order); let cents = toCents(g(r, map.amount)); if (!day || cents == null) { sk.unreadable++; continue; }
    if (from === 'stripe') cents -= Math.max(0, toCents(g(r, c('amount refunded'))) || 0);
    const label = g(r, map.item), qty = map.qty >= 0 ? parseFloat(g(r, map.qty).replace(',', '.')) : 1, id = g(r, map.id); add(id ? id + '|' + label : [day, label, cents].join('|'), day, label, qty, cents); }
  return { sales: out, skipped: sk }; }
