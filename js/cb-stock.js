/* Inventory: the rules behind desk/inventory.html. What is on the shelf, how fast it goes, when it runs out, what to buy,
   and the lines for an invoice. No page code here, so tests/stock.test.mjs can check the counting.
   Everything is kept in one record, settings/inventory:
   items  { id, name, kind, unit, pack, price, charge, low, supplier, link, codes: [{ code, n }], archived }   price is for a pack, charge is for one unit
   moves  { id, at, item, t: "add" | "used" | "waste" | "count", n, note }     count holds the difference it made
   orders { id, item, packs, n, total, supplier, at, due, status: "ordered" | "received" | "cancelled", done }
   work   { rate, photo, kinds: [{ id, name, pieces, min: { cut, fold, glue, bind, other } }] }                labor: your hourly price, and minutes by kind of job */
(function (g) {
  const DAY = 864e5, id = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const KINDS = { paper: "Paper", ink: "Ink", packaging: "Packaging", other: "Other supplies" };
  const UNITS = ["sheets", "pieces", "bottles", "rolls", "feet", "grams"];
  const blank = () => ({ v: 1, items: [], moves: [], orders: [] });
  const read = (d) => ({ ...blank(), ...(d || {}), items: [...((d || {}).items || [])], moves: [...((d || {}).moves || [])], orders: [...((d || {}).orders || [])] });
  const num = (v, lo = 0, hi = 1e7) => { if (v === "" || v == null) return null; const x = +v; return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };
  const str = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const link = (v) => { v = str(v, 1000); if (!v) return ""; if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v; try { const u = new URL(v); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ""; } catch (e) { return ""; } };
  const fail = (t) => { throw new Error(t); };
  const need = (v, t, lo = 0.001) => { const x = num(v, lo); return x === null ? fail(t) : x; };

  /* ── barcodes ── */
  const clean = (v) => String(v ?? "").replace(/[^\x21-\x7e]/g, "").slice(0, 80);
  const plain = (c) => (/^\d+$/.test(c) ? c.replace(/^0+/, "") : c); // a UPC read as 12 digits or as 13 with a zero in front
  const same = (a, b) => plain(clean(a)) === plain(clean(b));
  const byCode = (d, code) => { for (const it of d.items) if (!it.archived) for (const c of it.codes || []) if (same(c.code, code)) return { item: it, n: c.n }; return null; };

  /* ── counting ── */
  const change = (m) => (m.t === "used" || m.t === "waste" ? -m.n : m.n);
  const onHand = (d, item) => Math.round(d.moves.reduce((s, m) => (m.item === item ? s + change(m) : s), 0) * 1000) / 1000;
  /* What left the shelf. A count that came up short is use nobody wrote down. */
  const outs = (d, item) => d.moves.filter((m) => m.item === item).map((m) => ({ at: +new Date(m.at), n: Math.max(0, -change(m)) })).filter((m) => m.n > 0).sort((a, b) => a.at - b.at);
  /* How fast it goes, from the last six months. What was taken last is still being used, so it only counts once the next is taken;
     when it has lasted longer than usual, the slower pace is the true one. null until there are two days of use to compare. */
  function use(d, item, now = Date.now()) {
    const L = outs(d, item).filter((m) => m.at > now - 183 * DAY && m.at <= now), days = new Map();
    for (const m of L) { const k = new Date(m.at).toDateString(); const x = days.get(k) || { at: m.at, n: 0 }; x.n += m.n; days.set(k, x); }
    const D = [...days.values()], total = D.reduce((s, x) => s + x.n, 0), last = D.length ? D[D.length - 1] : null;
    const month = L.filter((m) => m.at > now - 30 * DAY).reduce((s, m) => s + m.n, 0);
    const base = { times: D.length, month, last: last ? last.at : null, perDay: null, every: null };
    if (D.length < 2) return base;
    const span = (last.at - D[0].at) / DAY; if (span < 1) return base;
    const steady = (total - last.n) / span, since = total / ((now - D[0].at) / DAY || 1);
    return { ...base, perDay: Math.min(steady, since), every: span / (D.length - 1) };
  }
  function look(d, it, now = Date.now()) {
    const have = onHand(d, it.id), u = use(d, it.id, now), way = d.orders.filter((o) => o.item === it.id && o.status === "ordered");
    const left = u.perDay ? Math.max(0, have) / u.perDay : null;
    const low = (it.low != null && have <= it.low) || have <= 0 || (left !== null && left <= 14);
    return { have, use: u, way, low, left, out: left === null ? null : now + left * DAY, packLasts: u.perDay && it.pack ? it.pack / u.perDay : null, each: it.price != null && it.pack ? it.price / it.pack : null };
  }
  const toBuy = (d, now) => d.items.filter((i) => !i.archived).map((i) => ({ item: i, ...look(d, i, now) })).filter((x) => x.low && !x.way.length).sort((a, b) => (a.left ?? 1e9) - (b.left ?? 1e9));

  /* ── changes: each takes the newest record and gives back the next one ── */
  const find = (d, item) => d.items.find((i) => i.id === item) || fail("That item is gone.");
  const move = (item, t, n, note, at) => ({ id: id("m"), at: at || new Date().toISOString(), item, t, n, ...(note ? { note: str(note, 160) } : {}) });
  function saveItem(d, b) {
    d = read(d); const name = str(b.name, 80) || fail("Give it a name."), was = b.id ? find(d, b.id) : null;
    const codes = []; for (const c of b.codes || []) { const code = clean(c.code); if (code && !codes.some((x) => same(x.code, code))) codes.push({ code, n: num(c.n, 0.001) }); }
    for (const c of codes) { const o = byCode({ items: d.items.filter((x) => x.id !== b.id) }, c.code); if (o) fail("That barcode is already on “" + o.item.name + "”."); }
    if (str(b.link, 1000) && !link(b.link)) fail("That link doesn’t look right.");
    const it = { id: was ? was.id : id("s"), name, kind: KINDS[b.kind] ? b.kind : "other", unit: UNITS.includes(b.unit) ? b.unit : "pieces", pack: num(b.pack, 0.001), price: num(b.price), charge: num(b.charge), low: num(b.low), supplier: str(b.supplier, 80), link: link(b.link), codes };
    d.items = was ? d.items.map((x) => (x.id === it.id ? it : x)) : [...d.items, it];
    const start = was ? null : num(b.start, 0.001); if (start) d.moves.push(move(it.id, "count", start, "Already on the shelf"));
    return { d, id: it.id };
  }
  const remove = (d, item) => { d = read(d); const it = find(d, item); if (d.moves.some((m) => m.item === item) || d.orders.some((o) => o.item === item)) d.items = d.items.map((x) => (x === it ? { ...it, archived: true } : x)); else d.items = d.items.filter((x) => x !== it); return d; };
  function take(d, item, n, t = "used", note) { d = read(d); const it = find(d, item), have = onHand(d, item); n = need(n, "Say how many."); if (n > have) fail("Only " + have + " on the shelf. Count it first if that’s wrong."); d.moves.push(move(it.id, t === "waste" ? "waste" : "used", n, note)); return d; }
  function count(d, item, n) { d = read(d); find(d, item); n = num(n); if (n === null) fail("Say how many."); const by = Math.round((n - onHand(d, item)) * 1000) / 1000; if (by) d.moves.push(move(item, "count", by)); return d; }
  /* A delivery: onto the shelf, the barcode is remembered, the price paid becomes the price, and its order closes. */
  function arrive(d, item, b) {
    d = read(d); const it = { ...find(d, item) }, packs = need(b.packs ?? 1, "Say how many packs."), each = need(b.each ?? it.pack, "Say how many are in a pack."), code = clean(b.code), total = num(b.total);
    if (code) { const o = byCode(d, code); if (o && o.item.id !== item) fail("That barcode is already on “" + o.item.name + "”."); it.codes = [...(it.codes || []).filter((c) => !same(c.code, code)), { code, n: each }]; }
    if (!it.pack) it.pack = each; if (total !== null && it.pack) it.price = Math.round((total / (each * packs)) * it.pack * 100) / 100;
    d.items = d.items.map((x) => (x.id === item ? it : x));
    const o = b.order ? d.orders.find((x) => x.id === b.order && x.item === item) : null; if (b.order && (!o || o.status !== "ordered")) fail("That order is already closed.");
    if (o) d.orders = d.orders.map((x) => (x === o ? { ...o, status: "received", done: new Date().toISOString(), packs, n: each * packs, total: total ?? o.total } : x));
    d.moves.push(move(item, "add", each * packs, o ? o.supplier : it.supplier)); return d;
  }
  function order(d, item, b) {
    d = read(d); const it = find(d, item), packs = need(b.packs ?? 1, "Say how many packs."), each = need(b.each ?? it.pack, "Say how many are in a pack.");
    if (!it.pack) d.items = d.items.map((x) => (x === it ? { ...it, pack: each } : x));
    d.orders.unshift({ id: id("o"), item, packs, n: packs * each, total: num(b.total), supplier: it.supplier || "", at: new Date().toISOString(), due: /^\d{4}-\d\d-\d\d$/.test(b.due || "") ? b.due : "", status: "ordered" }); return d;
  }
  const cancel = (d, o) => { d = read(d); const x = d.orders.find((y) => y.id === o); if (!x || x.status !== "ordered") fail("That order is already closed."); d.orders = d.orders.map((y) => (y === x ? { ...x, status: "cancelled", done: new Date().toISOString() } : y)); return d; };

  /* Takes back one thing written down by mistake. A delivery that has since been used can't be taken back. */
  function undo(d, m) { d = read(d); const x = d.moves.find((y) => y.id === m) || fail("That was already undone."); d.moves = d.moves.filter((y) => y !== x); if (onHand(d, x.item) < 0) fail("Some of that has been used since. Count the shelf instead."); return d; }

  /* ── invoices ── the client sees a name, how many and your price; never what it cost you */
  const charge = (it) => it.charge ?? (it.price != null && it.pack ? Math.round((it.price / it.pack) * 100) / 100 : 0);
  const lines = (d, picks) => picks.map((p) => { const it = find(read(d), p.item); return { desc: it.name, qty: need(p.n, "Say how many of " + it.name + "."), price: num(p.price) ?? charge(it) }; });
  /* All or nothing: a shortage of one stops the lot. */
  function takeAll(d, picks, note) { d = read(d); for (const p of picks) { const have = onHand(d, p.item); if (+p.n > have) fail("Only " + have + " of " + find(d, p.item).name + " on the shelf."); d = take(d, p.item, p.n, "used", note); } return d; }

  /* ── what a job costs ── paper + ink + labor. Ink is an estimate: Epson says a 4 × 6 photo takes about 4 cents of ink on the ET-8550 (their figure;
     yours will differ), so it goes by the area printed and how much of it is covered. */
  const COVER = { light: 0.25, some: 0.6, full: 1 }, STEPS = { cut: "Cutting", fold: "Folding", glue: "Gluing", bind: "Stapling or binding", other: "Other" }, cents = (n) => Math.round(n * 100) / 100;
  const sizeOf = (name) => { const m = /(\d+(?:\.\d+)?)\s*(?:in|")?\s*[x×]\s*(\d+(?:\.\d+)?)/i.exec(String(name || "")); return m && +m[1] > 0 && +m[1] <= 60 && +m[2] > 0 && +m[2] <= 60 ? [+m[1], +m[2]] : null; };
  const areaOf = (d, picks) => picks.reduce((s, p) => { const it = d.items.find((i) => i.id === p.item), z = it && it.kind === "paper" && sizeOf(it.name); return z ? s + z[0] * z[1] * (+p.n || 0) : s; }, 0);
  const inkCost = (area, sides, cover, photo = 0.04) => cents((area * (+sides === 2 ? 2 : 1) * (COVER[cover] || 0) * photo) / 24);
  const minutes = (min) => Object.keys(STEPS).reduce((s, k) => s + (num((min || {})[k]) || 0), 0);
  const laborCost = (min, rate) => cents((minutes(min) / 60) * (num(rate) || 0));
  const work = (d) => ({ rate: null, photo: 0.04, kinds: [], ...((d || {}).work || {}) });
  /* A kind of job remembers how long each step took for how many pieces, so 500 cards start from what 250 took. */
  const minutesFor = (kind, pieces) => { const by = kind.pieces && num(pieces, 1) ? pieces / kind.pieces : 1; return Object.fromEntries(Object.keys(STEPS).map((k) => [k, kind.min[k] ? Math.round(kind.min[k] * by * 10) / 10 : null])); };
  function saveKind(d, b) { d = read(d); const w = work(d), name = str(b.name, 60) || fail("Give this kind of job a name."), min = Object.fromEntries(Object.keys(STEPS).map((k) => [k, num((b.min || {})[k])])); if (!minutes(min)) fail("Write the minutes for at least one step."); const was = w.kinds.find((k) => k.name.toLowerCase() === name.toLowerCase()), k = { id: was ? was.id : id("k"), name, pieces: num(b.pieces, 1), min }; d.work = { ...w, kinds: was ? w.kinds.map((x) => (x === was ? k : x)) : [...w.kinds, k].slice(-60) }; return d; }
  const saveRate = (d, rate) => { d = read(d); d.work = { ...work(d), rate: num(rate) }; return d; };
  /* What a job costs, line by line. Only the studio sees this. */
  function jobLines(d, j) {
    const L = j.picks.length ? lines(d, j.picks) : [], ink = num(j.ink) || 0, labor = num(j.labor) || 0;
    if (ink) L.push({ desc: j.words.ink, qty: 1, price: cents(ink) }); if (labor) L.push({ desc: j.words.labor, qty: 1, price: cents(labor) });
    if (!L.length) fail("Say what the job used or what your work costs."); return L;
  }
  /* The one line the client sees: the printed item, how many, and the final price of each. Six decimals, so 250 at $0.2994 still adds up to $74.85. */
  function clientLine(costs, name, pieces) {
    const n = Math.floor(num(pieces, 1) || 0), all = cents(costs.reduce((s, x) => s + x.qty * x.price, 0)); if (!str(name, 120)) fail("Say what you’re printing."); if (!n) fail("Say how many pieces."); if (!(all > 0)) fail("Say what the job used or what your work costs.");
    return { desc: str(name, 120), qty: n, price: Math.round((all / n) * 1e6) / 1e6 };
  }

  /* Two years of moves are kept one by one; older ones become a single starting count, so the record stays small. */
  function tidy(d, now = Date.now()) {
    const cut = now - 730 * DAY, old = d.moves.filter((m) => +new Date(m.at) < cut); if (!old.length) return d;
    const by = new Map(); for (const m of old) by.set(m.item, (by.get(m.item) || 0) + change(m));
    return { ...d, moves: [...[...by].filter(([, n]) => n).map(([item, n]) => ({ id: id("m"), at: new Date(cut).toISOString(), item, t: "add", n, note: "Before" })), ...d.moves.filter((m) => +new Date(m.at) >= cut)] };
  }

  /* ── reading a barcode from one line of a camera picture ── EAN-13, UPC-A and EAN-8, what shop packs carry.
     iPhone's browser has no reader of its own. Each digit is 4 stripes, 7 modules wide. */
  const SETS = { L: "3211 2221 2122 1411 1132 1231 1114 1312 1213 3112".split(" ").map((s) => [...s].map(Number)) }; SETS.G = SETS.L.map((s) => [...s].reverse());
  const LEAD = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(" ");
  const near = (w, i, set) => { const sum = w[i] + w[i + 1] + w[i + 2] + w[i + 3]; let best = -1, off = 1.6; set.forEach((s, k) => { let o = 0; for (let j = 0; j < 4; j++) { const e = Math.abs((w[i + j] * 7) / sum - s[j]); o += e > 0.85 ? 9 : e; } if (o < off) { off = o; best = k; } }); return best < 0 ? null : [best, off]; };
  const good = (s) => { let t = 0; for (let i = s.length - 2, k = 3; i >= 0; i--, k = 4 - k) t += s[i] * k; return (10 - (t % 10)) % 10 === +s[s.length - 1]; };
  function stripes(row) { // widths, starting with a light one; the light and dark level is judged nearby, so shadows don't matter
    const n = row.length, R = Math.max(10, n >> 4), out = []; let dark = false, at = 0;
    for (let i = 0; i < n; i++) { let lo = 255, hi = 0; for (let k = Math.max(0, i - R), e = Math.min(n - 1, i + R); k <= e; k++) { if (row[k] < lo) lo = row[k]; if (row[k] > hi) hi = row[k]; }
      const mid = (lo + hi) / 2, isDark = hi - lo > 32 && row[i] < mid; if (isDark !== dark) { const a = i ? row[i - 1] : row[i], x = i && a !== row[i] ? i - 1 + Math.min(1, Math.max(0, (mid - a) / (row[i] - a))) : i; out.push(Math.max(0.01, x - at)); at = x; dark = isDark; } }
    out.push(Math.max(0.01, n - at)); if (!dark === (out.length % 2 === 0)) out.push(0.01); return out;
  }
  function digits(w, i, half) {
    const len = half * 8 + 11; if (i + len >= w.length) return null; let sum = 0; for (let k = 0; k < len; k++) sum += w[i + k]; const u = sum / (half * 14 + 11);
    if (w[i - 1] < u * 4 || w[i + len] < u * 4) return null; const mid = i + 3 + half * 4;
    for (const k of [i, i + 1, i + 2, mid, mid + 1, mid + 2, mid + 3, mid + 4, i + len - 3, i + len - 2, i + len - 1]) if (Math.abs(w[k] / u - 1) > 0.75) return null;
    let s = "", kind = ""; for (let k = 0; k < half; k++) { const l = near(w, i + 3 + k * 4, SETS.L), h = half === 6 ? near(w, i + 3 + k * 4, SETS.G) : null, useG = h && (!l || h[1] < l[1]); if (!l && !h) return null; s += (useG ? h : l)[0]; kind += useG ? "G" : "L"; }
    for (let k = 0; k < half; k++) { const r = near(w, mid + 5 + k * 4, SETS.L); if (!r) return null; s += r[0]; }
    if (half === 6) { const f = LEAD.indexOf(kind); if (f < 0) return null; s = f + s; } if (!good(s)) return null; return half === 6 && s[0] === "0" ? s.slice(1) : s;
  }
  function scan(row) { const w = stripes(row), back = [...w].reverse(); if (back.length % 2 === 0) back.unshift(0.01); for (const L of [w, back]) for (let i = 1; i < L.length; i += 2) { const c = digits(L, i, 6) || digits(L, i, 4); if (c) return c; } return null; }

  g.cbStock = { KINDS, UNITS, read, onHand, use, look, toBuy, saveItem, remove, take, count, undo, arrive, order, cancel, lines, takeAll, charge, STEPS, sizeOf, areaOf, inkCost, minutes, laborCost, work, minutesFor, saveKind, saveRate, jobLines, clientLine, tidy, link, clean, same, byCode, scan };
})(typeof window === "undefined" ? globalThis : window);
