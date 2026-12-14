/* Tabla spreadsheet engine: brought in from Natalie's "Tabla Spreadsheet Editor" Claude artifact.
   Changes for the Studio: exports download straight from the browser (no claude.ai downloads), no Google Fonts for
   fonts named in a workbook, no example workbook (the page opens a file from Files or a new sheet), and hooks the page
   uses to save into the client's Files: window.__tabla (open, toBlob, isDirty, markClean, setName). */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const CHECK_OFF = "☐", CHECK_ON = "☑";

/* ---------- state ---------- */
let wb = null, sheetIdx = 0, fileBase = "Untitled", isExample = false, dirty = false;
let act = { r: 1, c: 1 }, anchor = { r: 1, c: 1 }, sel = { r1: 1, c1: 1, r2: 1, c2: 1 };
let undoStack = [], redoStack = [];
let editing = null; // {r,c,via}
const downloads = { save: async ({ filename, data }) => { const b = data instanceof Blob ? data : new Blob([data], { type: "text/csv;charset=utf-8" }); const u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); } };

const ws = () => wb.worksheets[sheetIdx];

/* ---------- address helpers ---------- */
function colName(c) { let s = ""; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; }
function colNum(s) { s = s.toUpperCase(); let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
const addrOf = (r, c) => colName(c) + r;

/* ---------- toast ---------- */
let toastT;
function toast(msg, ms = 2600) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }

/* ---------- value helpers ---------- */
const EPOCH = Date.UTC(1899, 11, 30);
const dateToSerial = d => (d.getTime() - EPOCH) / 86400000;
const serialToDate = n => new Date(EPOCH + Math.round(n * 86400000));
function isFormulaVal(v) { return v && typeof v === "object" && (v.formula !== undefined || v.sharedFormula !== undefined); }
function plainText(v) {
  if (v == null) return "";
  if (typeof v !== "object") return v;
  if (v instanceof Date) return v;
  if (v.richText) return v.richText.map(x => x.text).join("");
  if (v.text !== undefined) return typeof v.text === "object" && v.text.richText ? v.text.richText.map(x => x.text).join("") : v.text;
  if (v.error) return v;
  return v;
}

/* ---------- formula engine ---------- */
class XlErr { constructor(code) { this.code = code; } }
class Unsupported { constructor(what) { this.what = what; } }
const E = c => new XlErr(c);

function tokenize(src) {
  const toks = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    const s = i;
    if (/[0-9.]/.test(ch)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (m) { toks.push({ t: "num", v: parseFloat(m[0]), s, e: i + m[0].length }); i += m[0].length; continue; }
    }
    if (ch === '"') { let j = i + 1, out = ""; while (j < src.length) { if (src[j] === '"') { if (src[j + 1] === '"') { out += '"'; j += 2; continue; } break; } out += src[j++]; } toks.push({ t: "str", v: out, s, e: j + 1 }); i = j + 1; continue; }
    if (ch === "'") { let j = i + 1, out = ""; while (j < src.length) { if (src[j] === "'") { if (src[j + 1] === "'") { out += "'"; j += 2; continue; } break; } out += src[j++]; } toks.push({ t: "sheet", v: out, s, e: j + 1 }); i = j + 1; continue; }
    if (ch === "#") { const m = /^#(NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A)/i.exec(src.slice(i)); if (m) { toks.push({ t: "err", v: m[0].toUpperCase(), s, e: i + m[0].length }); i += m[0].length; continue; } }
    if (/[A-Za-z_$\\]/.test(ch)) { const m = /^[A-Za-z_$\\][A-Za-z0-9_.$\\]*/.exec(src.slice(i)); toks.push({ t: "id", v: m[0], s, e: i + m[0].length }); i += m[0].length; continue; }
    const two = src.slice(i, i + 2);
    if (["<=", ">=", "<>"].includes(two)) { toks.push({ t: "op", v: two, s, e: i + 2 }); i += 2; continue; }
    if ("+-*/^&=<>%(),;:!{}".includes(ch)) { toks.push({ t: "op", v: ch, s, e: i + 1 }); i++; continue; }
    throw new Unsupported("char " + ch);
  }
  return toks;
}
const CELLRE = /^\$?([A-Za-z]{1,3})\$?(\d+)$/;
const COLRE = /^\$?([A-Za-z]{1,3})$/;

function parse(src) {
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p], next = () => toks[p++];
  const isOp = v => toks[p] && toks[p].t === "op" && toks[p].v === v;
  const expect = v => { if (!isOp(v)) throw new Unsupported("expected " + v); p++; };
  function cmp() { let l = cat(); while (peek() && peek().t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(peek().v)) { const o = next().v; l = { t: "bin", o, l, r: cat() }; } return l; }
  function cat() { let l = add(); while (isOp("&")) { next(); l = { t: "bin", o: "&", l, r: add() }; } return l; }
  function add() { let l = mul(); while (isOp("+") || isOp("-")) { const o = next().v; l = { t: "bin", o, l, r: mul() }; } return l; }
  function mul() { let l = pow(); while (isOp("*") || isOp("/")) { const o = next().v; l = { t: "bin", o, l, r: pow() }; } return l; }
  function pow() { let l = un(); while (isOp("^")) { next(); l = { t: "bin", o: "^", l, r: un() }; } return l; }
  function un() { if (isOp("-")) { next(); return { t: "neg", x: un() }; } if (isOp("+")) { next(); return un(); } let x = prim(); while (isOp("%")) { next(); x = { t: "pct", x }; } return x; }
  function refOrRange(sheet) {
    const a = next(); if (!a || a.t !== "id" && a.t !== "num") throw new Unsupported("ref");
    const av = String(a.v);
    if (isOp(":")) {
      next(); const b = next(); const bv = String(b.v);
      let m1 = CELLRE.exec(av), m2 = CELLRE.exec(bv);
      if (m1 && m2) return { t: "range", sheet, r1: +m1[2], c1: colNum(m1[1]), r2: +m2[2], c2: colNum(m2[1]) };
      m1 = COLRE.exec(av); m2 = COLRE.exec(bv);
      if (m1 && m2) return { t: "range", sheet, r1: 1, c1: colNum(m1[1]), r2: -1, c2: colNum(m2[1]) };
      throw new Unsupported("range");
    }
    const m = CELLRE.exec(av); if (!m) throw new Unsupported("name " + av);
    return { t: "ref", sheet, r: +m[2], c: colNum(m[1]) };
  }
  function prim() {
    const k = peek(); if (!k) throw new Unsupported("eof");
    if (k.t === "num") { next(); return { t: "lit", v: k.v }; }
    if (k.t === "str") { next(); return { t: "lit", v: k.v }; }
    if (k.t === "err") { next(); return { t: "lit", v: E(k.v) }; }
    if (k.t === "sheet") { next(); expect("!"); return refOrRange(k.v); }
    if (isOp("(")) { next(); const x = cmp(); expect(")"); return x; }
    if (isOp("{")) throw new Unsupported("array");
    if (k.t === "id") {
      const nx = toks[p + 1];
      if (nx && nx.t === "op" && nx.v === "!") { next(); next(); return refOrRange(k.v); }
      if (nx && nx.t === "op" && nx.v === "(") {
        next(); next(); const args = [];
        if (!isOp(")")) { for (;;) { if (isOp(",") || isOp(";")) { args.push({ t: "lit", v: null }); } else args.push(cmp()); if (isOp(",") || isOp(";")) { next(); continue; } break; } }
        expect(")"); return { t: "fn", name: k.v.toUpperCase().replace(/^_XLFN\./, ""), args };
      }
      const up = k.v.toUpperCase();
      if (up === "TRUE" || up === "FALSE") { next(); return { t: "lit", v: up === "TRUE" }; }
      return refOrRange(null);
    }
    throw new Unsupported("token");
  }
  const ast = cmp(); if (p < toks.length) throw new Unsupported("trailing");
  return ast;
}

const astCache = new Map();
function getAst(f) { let a = astCache.get(f); if (!a) { a = parse(f); astCache.set(f, a); } return a; }

function makeEvaluator() {
  const memo = new Map(), busy = new Set();
  function sheetByName(name, cur) { if (!name) return cur; const s = wb.worksheets.find(w => w.name.toLowerCase() === name.toLowerCase()); if (!s) throw E("#REF!"); return s; }
  function cellValue(sh, r, c) {
    const cell = sh.findCell(r, c); if (!cell) return null;
    let v = cell.value;
    if (v == null) return null;
    if (v instanceof Date) return dateToSerial(v);
    if (isFormulaVal(v)) return formulaValue(sh, cell);
    if (typeof v === "object") {
      if (v.error) return E(v.error);
      v = plainText(v); if (v instanceof Date) return dateToSerial(v);
    }
    return v;
  }
  function formulaValue(sh, cell) {
    const key = sh.id + "!" + cell.address;
    if (memo.has(key)) return memo.get(key);
    if (busy.has(key)) return E("#CIRC!");
    busy.add(key);
    let out; const v = cell.value;
    const f = v.formula !== undefined ? v.formula : cell.formula;
    try { out = scalar(ev(getAst(f), sh)); }
    catch (e) {
      if (e instanceof XlErr) out = e;
      else { // unsupported: keep Excel's saved result
        const res = v.result; out = res == null ? null : res instanceof Date ? dateToSerial(res) : (typeof res === "object" && res.error) ? E(res.error) : res;
        out = { keep: true, val: out };
      }
    }
    busy.delete(key);
    const val = out && out.keep ? out.val : out;
    memo.set(key, val); if (out && out.keep) memo.set(key + "#keep", true);
    return val;
  }
  function rangeVals(n, cur) {
    const sh = sheetByName(n.sheet, cur);
    let r1 = Math.min(n.r1, n.r2 === -1 ? n.r1 : n.r2), r2 = n.r2 === -1 ? Math.max(sh.actualRowCount ? sh.rowCount : 1, 1) : Math.max(n.r1, n.r2);
    const c1 = Math.min(n.c1, n.c2), c2 = Math.max(n.c1, n.c2);
    const rows = [];
    for (let r = r1; r <= r2; r++) { const row = []; for (let c = c1; c <= c2; c++) row.push(cellValue(sh, r, c)); rows.push(row); }
    return { range: true, rows };
  }
  function ev(n, cur) {
    switch (n.t) {
      case "lit": if (n.v instanceof XlErr) throw n.v; return n.v;
      case "ref": { const v = cellValue(sheetByName(n.sheet, cur), n.r, n.c); if (v instanceof XlErr) throw v; return v; }
      case "range": return rangeVals(n, cur);
      case "neg": return -num(scalar(ev(n.x, cur)));
      case "pct": return num(scalar(ev(n.x, cur))) / 100;
      case "bin": {
        const a = scalar(ev(n.l, cur)), b = scalar(ev(n.r, cur));
        switch (n.o) {
          case "+": return num(a) + num(b);
          case "-": return num(a) - num(b);
          case "*": return num(a) * num(b);
          case "/": { const d = num(b); if (d === 0) throw E("#DIV/0!"); return num(a) / d; }
          case "^": return Math.pow(num(a), num(b));
          case "&": return str(a) + str(b);
          default: return compare(a, b, n.o);
        }
      }
      case "fn": { const fn = FN[n.name]; if (!fn) throw new Unsupported(n.name); return fn(n.args, x => ev(x, cur), cur); }
    }
    throw new Unsupported(n.t);
  }
  return { formulaValue, isKept: (sh, cell) => memo.has(sh.id + "!" + cell.address + "#keep") };
}

function scalar(v) { if (v && v.range) { if (v.rows.length === 1 && v.rows[0].length === 1) v = v.rows[0][0]; else throw E("#VALUE!"); } if (v instanceof XlErr) throw v; return v; }
function num(v) {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof XlErr) throw v;
  const s = String(v).trim().replace(/,/g, "").replace(/^\$/, "");
  if (s !== "" && !isNaN(+s)) return +s;
  if (/%$/.test(s) && !isNaN(+s.slice(0, -1))) return +s.slice(0, -1) / 100;
  throw E("#VALUE!");
}
function str(v) {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(Number(v.toPrecision(15)));
  return String(v);
}
function compare(a, b, o) {
  const rank = v => typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2;
  if (a == null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b == null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  let d;
  if (rank(a) !== rank(b)) d = rank(a) - rank(b);
  else if (typeof a === "string") { const x = a.toLowerCase(), y = b.toLowerCase(); d = x < y ? -1 : x > y ? 1 : 0; }
  else d = (a > b) - (a < b);
  return { "=": d === 0, "<>": d !== 0, "<": d < 0, ">": d > 0, "<=": d <= 0, ">=": d >= 0 }[o];
}
function flat(args, ev) {
  const out = [];
  for (const a of args) { const v = ev(a); if (v && v.range) { for (const row of v.rows) for (const x of row) out.push({ v: x, ref: true }); } else out.push({ v, ref: false }); }
  return out;
}
function nums(args, ev) {
  const out = [];
  for (const { v, ref } of flat(args, ev)) {
    if (v instanceof XlErr) throw v;
    if (typeof v === "number") out.push(v);
    else if (!ref && v != null) out.push(num(v));
  }
  return out;
}
function crit(c) {
  if (typeof c === "number" || typeof c === "boolean") return v => compare(v, c, "=");
  let s = str(c), op = "=";
  const m = /^(<=|>=|<>|=|<|>)/.exec(s); if (m) { op = m[1]; s = s.slice(m[1].length); }
  const n = s !== "" && !isNaN(+s) ? +s : null;
  if (n !== null) return v => { if (typeof v === "string" && v !== "" && !isNaN(+v)) v = +v; return typeof v === "number" ? compare(v, n, op) : op === "<>"; };
  if (op === "=" && s === "") return v => v == null || v === "";
  if (op === "<>" && s === "") return v => !(v == null || v === "");
  if ((op === "=" || op === "<>") && /[*?]/.test(s)) {
    const re = new RegExp("^" + s.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
    return v => re.test(str(v)) === (op === "=");
  }
  return v => typeof v === "string" ? compare(v, s, op) : op === "<>";
}
function rangeArg(a, ev) { const v = ev(a); if (v && v.range) return v.rows; return [[v]]; }
function lookupRows(a, ev) { return rangeArg(a, ev); }

const FN = {
  SUM: (a, ev) => nums(a, ev).reduce((x, y) => x + y, 0),
  PRODUCT: (a, ev) => nums(a, ev).reduce((x, y) => x * y, 1),
  AVERAGE: (a, ev) => { const n = nums(a, ev); if (!n.length) throw E("#DIV/0!"); return n.reduce((x, y) => x + y, 0) / n.length; },
  MIN: (a, ev) => { const n = nums(a, ev); return n.length ? Math.min(...n) : 0; },
  MAX: (a, ev) => { const n = nums(a, ev); return n.length ? Math.max(...n) : 0; },
  COUNT: (a, ev) => flat(a, ev).filter(x => typeof x.v === "number").length,
  COUNTA: (a, ev) => flat(a, ev).filter(x => x.v != null && x.v !== "").length,
  COUNTBLANK: (a, ev) => flat(a, ev).filter(x => x.v == null || x.v === "").length,
  COUNTIF: (a, ev) => { const t = crit(scalar(ev(a[1]))); return rangeArg(a[0], ev).flat().filter(t).length; },
  SUMIF: (a, ev) => { const t = crit(scalar(ev(a[1]))); const r = rangeArg(a[0], ev), s = a[2] ? rangeArg(a[2], ev) : r; let tot = 0; r.forEach((row, i) => row.forEach((v, j) => { if (t(v)) { const x = s[i] && s[i][j]; if (typeof x === "number") tot += x; } })); return tot; },
  AVERAGEIF: (a, ev) => { const t = crit(scalar(ev(a[1]))); const r = rangeArg(a[0], ev), s = a[2] ? rangeArg(a[2], ev) : r; let tot = 0, n = 0; r.forEach((row, i) => row.forEach((v, j) => { if (t(v)) { const x = s[i] && s[i][j]; if (typeof x === "number") { tot += x; n++; } } })); if (!n) throw E("#DIV/0!"); return tot / n; },
  COUNTIFS: (a, ev) => { const ranges = [], tests = []; for (let i = 0; i < a.length; i += 2) { ranges.push(rangeArg(a[i], ev)); tests.push(crit(scalar(ev(a[i + 1])))); } let n = 0; ranges[0].forEach((row, i) => row.forEach((_, j) => { if (ranges.every((r, k) => tests[k](r[i] && r[i][j]))) n++; })); return n; },
  SUMIFS: (a, ev) => { const s = rangeArg(a[0], ev), ranges = [], tests = []; for (let i = 1; i < a.length; i += 2) { ranges.push(rangeArg(a[i], ev)); tests.push(crit(scalar(ev(a[i + 1])))); } let t = 0; s.forEach((row, i) => row.forEach((x, j) => { if (typeof x === "number" && ranges.every((r, k) => tests[k](r[i] && r[i][j]))) t += x; })); return t; },
  IF: (a, ev) => { const c = scalar(ev(a[0])); const t = typeof c === "string" ? (() => { throw E("#VALUE!"); })() : !!num(c); return t ? (a[1] ? scalar(ev(a[1])) : true) : (a[2] ? scalar(ev(a[2])) : false); },
  IFERROR: (a, ev) => { try { return scalar(ev(a[0])); } catch (e) { if (e instanceof XlErr) return scalar(ev(a[1])); throw e; } },
  IFNA: (a, ev) => { try { return scalar(ev(a[0])); } catch (e) { if (e instanceof XlErr && e.code === "#N/A") return scalar(ev(a[1])); throw e; } },
  AND: (a, ev) => flat(a, ev).filter(x => x.v != null && x.v !== "").every(x => !!num(x.v)),
  OR: (a, ev) => flat(a, ev).filter(x => x.v != null && x.v !== "").some(x => !!num(x.v)),
  NOT: (a, ev) => !num(scalar(ev(a[0]))),
  ROUND: (a, ev) => { const d = a[1] ? num(scalar(ev(a[1]))) : 0, f = Math.pow(10, d), x = num(scalar(ev(a[0]))); return Math.sign(x) * Math.round(Math.abs(x) * f + 1e-9) / f; },
  ROUNDUP: (a, ev) => { const d = a[1] ? num(scalar(ev(a[1]))) : 0, f = Math.pow(10, d), x = num(scalar(ev(a[0]))); return Math.sign(x) * Math.ceil(Math.abs(x) * f - 1e-9) / f; },
  ROUNDDOWN: (a, ev) => { const d = a[1] ? num(scalar(ev(a[1]))) : 0, f = Math.pow(10, d), x = num(scalar(ev(a[0]))); return Math.sign(x) * Math.floor(Math.abs(x) * f + 1e-9) / f; },
  ABS: (a, ev) => Math.abs(num(scalar(ev(a[0])))),
  INT: (a, ev) => Math.floor(num(scalar(ev(a[0])))),
  MOD: (a, ev) => { const x = num(scalar(ev(a[0]))), y = num(scalar(ev(a[1]))); if (!y) throw E("#DIV/0!"); return x - y * Math.floor(x / y); },
  POWER: (a, ev) => Math.pow(num(scalar(ev(a[0]))), num(scalar(ev(a[1])))),
  SQRT: (a, ev) => { const x = num(scalar(ev(a[0]))); if (x < 0) throw E("#NUM!"); return Math.sqrt(x); },
  PI: () => Math.PI,
  CONCATENATE: (a, ev) => a.map(x => str(scalar(ev(x)))).join(""),
  CONCAT: (a, ev) => flat(a, ev).map(x => str(x.v)).join(""),
  TEXTJOIN: (a, ev) => { const d = str(scalar(ev(a[0]))), skip = !!num(scalar(ev(a[1]))); return flat(a.slice(2), ev).map(x => str(x.v)).filter(s => !skip || s !== "").join(d); },
  LEN: (a, ev) => str(scalar(ev(a[0]))).length,
  UPPER: (a, ev) => str(scalar(ev(a[0]))).toUpperCase(),
  LOWER: (a, ev) => str(scalar(ev(a[0]))).toLowerCase(),
  PROPER: (a, ev) => str(scalar(ev(a[0]))).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (m, p, c) => p + c.toUpperCase()),
  TRIM: (a, ev) => str(scalar(ev(a[0]))).trim().replace(/ +/g, " "),
  LEFT: (a, ev) => str(scalar(ev(a[0]))).slice(0, a[1] ? num(scalar(ev(a[1]))) : 1),
  RIGHT: (a, ev) => { const s = str(scalar(ev(a[0]))), n = a[1] ? num(scalar(ev(a[1]))) : 1; return n ? s.slice(-n) : ""; },
  MID: (a, ev) => { const s = str(scalar(ev(a[0]))), st = num(scalar(ev(a[1]))), n = num(scalar(ev(a[2]))); const i0 = st - 1 < 0 ? Math.max(s.length + st - 1, 0) : st - 1; return s.slice(i0, i0 + Math.max(n, 0)); },
  SUBSTITUTE: (a, ev) => str(scalar(ev(a[0]))).split(str(scalar(ev(a[1])))).join(str(scalar(ev(a[2])))),
  VALUE: (a, ev) => num(scalar(ev(a[0]))),
  ISBLANK: (a, ev) => { const v = ev(a[0]); const x = v && v.range ? v.rows[0][0] : v; return x == null; },
  ISNUMBER: (a, ev) => { try { return typeof scalar(ev(a[0])) === "number"; } catch (e) { if (e instanceof XlErr) return false; throw e; } },
  ISTEXT: (a, ev) => { try { return typeof scalar(ev(a[0])) === "string"; } catch (e) { if (e instanceof XlErr) return false; throw e; } },
  ISERROR: (a, ev) => { try { scalar(ev(a[0])); return false; } catch (e) { if (e instanceof XlErr) return true; throw e; } },
  TODAY: () => { const d = new Date(); return dateToSerial(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); },
  NOW: () => { const d = new Date(); return dateToSerial(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()))); },
  DATE: (a, ev) => dateToSerial(new Date(Date.UTC(num(scalar(ev(a[0]))), num(scalar(ev(a[1]))) - 1, num(scalar(ev(a[2])))))),
  YEAR: (a, ev) => serialToDate(num(scalar(ev(a[0])))).getUTCFullYear(),
  MONTH: (a, ev) => serialToDate(num(scalar(ev(a[0])))).getUTCMonth() + 1,
  DAY: (a, ev) => serialToDate(num(scalar(ev(a[0])))).getUTCDate(),
  VLOOKUP: (a, ev) => {
    const key = scalar(ev(a[0])), rows = lookupRows(a[1], ev), col = num(scalar(ev(a[2]))), approx = a[3] ? !!num(scalar(ev(a[3]))) : true;
    if (col < 1 || col > rows[0].length) throw E("#REF!");
    if (!approx) { const r = rows.find(row => compare(row[0], key, "=")); if (!r) throw E("#N/A"); return r[col - 1]; }
    let hit = null; for (const row of rows) { if (row[0] == null) continue; if (compare(row[0], key, "<=")) hit = row; else break; }
    if (!hit) throw E("#N/A"); return hit[col - 1];
  },
  HLOOKUP: (a, ev) => {
    const key = scalar(ev(a[0])), rows = lookupRows(a[1], ev), r = num(scalar(ev(a[2])));
    const j = rows[0].findIndex(v => compare(v, key, "=")); if (j < 0) throw E("#N/A"); return rows[r - 1][j];
  },
  INDEX: (a, ev) => { const rows = lookupRows(a[0], ev); let r = num(scalar(ev(a[1]))), c = a[2] ? num(scalar(ev(a[2]))) : 1; if (rows.length === 1 && !a[2]) { c = r; r = 1; } const row = rows[r - 1]; if (!row || row[c - 1] === undefined) throw E("#REF!"); return row[c - 1]; },
  MATCH: (a, ev) => { const key = scalar(ev(a[0])), list = lookupRows(a[1], ev).flat(), type = a[2] ? num(scalar(ev(a[2]))) : 1; if (type === 0) { const t = crit(typeof key === "string" ? "=" + key : key); const i = list.findIndex(t); if (i < 0) throw E("#N/A"); return i + 1; } let hit = -1; list.forEach((v, i) => { if (v != null && compare(v, key, type > 0 ? "<=" : ">=")) hit = i; }); if (hit < 0) throw E("#N/A"); return hit + 1; },
  XLOOKUP: (a, ev) => { const key = scalar(ev(a[0])), look = lookupRows(a[1], ev).flat(), ret = lookupRows(a[2], ev).flat(); const i = look.findIndex(v => compare(v, key, "=")); if (i < 0) { if (a[3]) return scalar(ev(a[3])); throw E("#N/A"); } return ret[i]; },
};

/* ---------- recalculation ---------- */
function recalc() {
  if (!wb) return;
  const evr = makeEvaluator();
  for (const sh of wb.worksheets) {
    sh.eachRow({ includeEmpty: false }, row => row.eachCell({ includeEmpty: false }, cell => {
      const v = cell.value; if (!isFormulaVal(v)) return;
      const res = evr.formulaValue(sh, cell);
      if (evr.isKept(sh, cell)) return;
      const f = v.formula !== undefined ? v.formula : cell.formula;
      let result = res instanceof XlErr ? { error: res.code === "#CIRC!" ? "#REF!" : res.code } : res;
      if (result == null) result = "";
      cell.value = { formula: f, result };
    }));
  }
}
function flattenShared() {
  for (const sh of wb.worksheets) sh.eachRow({ includeEmpty: false }, row => row.eachCell({ includeEmpty: false }, cell => {
    const v = cell.value;
    if (v && typeof v === "object" && v.sharedFormula !== undefined) { const f = cell.formula; cell.value = { formula: f, result: v.result }; }
    if (v && typeof v === "object" && v.formula !== undefined && v.shareType) { cell.value = { formula: v.formula, result: v.result }; }
  }));
}

/* ---------- number formatting ---------- */
function fmtGeneral(v) {
  if (Number.isInteger(v)) return String(v);
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-9 || a >= 1e15)) return v.toExponential(4).toUpperCase();
  return String(Number(v.toPrecision(10)));
}
function cleanFmt(f) {
  const out = []; let i = 0, buf = "";
  const push = () => { if (buf) { out.push({ lit: false, s: buf }); buf = ""; } };
  while (i < f.length) {
    const ch = f[i];
    if (ch === '"') { push(); const j = f.indexOf('"', i + 1); out.push({ lit: true, s: f.slice(i + 1, j < 0 ? f.length : j) }); i = j < 0 ? f.length : j + 1; continue; }
    if (ch === "\\") { push(); out.push({ lit: true, s: f[i + 1] || "" }); i += 2; continue; }
    if (ch === "_") { push(); out.push({ lit: true, s: " " }); i += 2; continue; }
    if (ch === "*") { i += 2; continue; }
    if (ch === "[") { const j = f.indexOf("]", i); const inner = f.slice(i + 1, j); push(); const m = /^\$([^-]*)/.exec(inner); if (m) out.push({ lit: true, s: m[1] }); i = j + 1; continue; }
    buf += ch; i++;
  }
  push(); return out;
}
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function fmtDate(d, parts) {
  let out = ""; const hasAmPm = parts.some(p => !p.lit && /AM\/PM|A\/P/i.test(p.s));
  let lastWasHour = false;
  for (const p of parts) {
    if (p.lit) { out += p.s; continue; }
    const re = /yyyy|yy|mmmmm|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|am\/pm|A\/P|./gi; let m;
    while ((m = re.exec(p.s))) {
      const t = m[0], tl = t.toLowerCase();
      const H = d.getUTCHours();
      if (tl === "yyyy") out += d.getUTCFullYear();
      else if (tl === "yy") out += String(d.getUTCFullYear()).slice(-2);
      else if (tl === "mmmmm") out += MONTHS[d.getUTCMonth()][0];
      else if (tl === "mmmm") out += MONTHS[d.getUTCMonth()];
      else if (tl === "mmm") out += MONTHS[d.getUTCMonth()].slice(0, 3);
      else if (tl === "mm" || tl === "m") { const isMin = lastWasHour || /^:?s/i.test(p.s.slice(re.lastIndex).replace(/^[^a-z]*/i, m2 => m2.includes(":") ? ":" : "")); out += isMin ? (tl === "mm" ? String(d.getUTCMinutes()).padStart(2, "0") : d.getUTCMinutes()) : (tl === "mm" ? String(d.getUTCMonth() + 1).padStart(2, "0") : d.getUTCMonth() + 1); }
      else if (tl === "dddd") out += DAYS[d.getUTCDay()];
      else if (tl === "ddd") out += DAYS[d.getUTCDay()].slice(0, 3);
      else if (tl === "dd") out += String(d.getUTCDate()).padStart(2, "0");
      else if (tl === "d") out += d.getUTCDate();
      else if (tl === "hh" || tl === "h") { let h = hasAmPm ? (H % 12 || 12) : H; out += tl === "hh" ? String(h).padStart(2, "0") : h; }
      else if (tl === "ss") out += String(d.getUTCSeconds()).padStart(2, "0");
      else if (tl === "s") out += d.getUTCSeconds();
      else if (tl === "am/pm") out += H < 12 ? "AM" : "PM";
      else if (tl === "a/p") out += H < 12 ? "A" : "P";
      else out += t;
      lastWasHour = tl === "h" || tl === "hh";
    }
  }
  return out;
}
function isDateFmt(parts) { return parts.some(p => !p.lit && /[ymdhs]/i.test(p.s.replace(/General/i, "")) && !/[0#?]/.test(p.s.replace(/[ymdhs]+/gi, ""))) ; }
function fmtNumber(v, fmt) {
  if (!fmt || /^general$/i.test(fmt) || fmt === "@") return fmtGeneral(v);
  const secs = fmt.split(";");
  let sec = secs[0], neg = false;
  if (v < 0 && secs[1] !== undefined && secs[1] !== "") { sec = secs[1]; v = -v; }
  else if (v === 0 && secs[2] !== undefined && secs[2] !== "") sec = secs[2];
  else if (v < 0) { neg = true; v = -v; }
  const parts = cleanFmt(sec);
  if (isDateFmt(parts)) return fmtDate(serialToDate(neg ? -v : v), parts);
  const raw = parts.map(p => p.lit ? "\u0000" + p.s + "\u0001" : p.s).join("");
  const m = /[0#?][0#?,.]*%?/.exec(raw.replace(/\u0000[^\u0001]*\u0001/g, s => "\u0002".repeat(s.length)));
  if (!m) return parts.map(p => p.s).join("");
  const core = raw.slice(m.index, m.index + m[0].length);
  const pre = raw.slice(0, m.index), post = raw.slice(m.index + m[0].length);
  const pct = (core + post + pre).replace(/\u0000[^\u0001]*\u0001/g, "").includes("%");
  if (pct) v *= 100;
  const dot = core.indexOf(".");
  const decPart = dot >= 0 ? core.slice(dot + 1).replace(/[^0#?]/g, "") : "";
  const minDec = (decPart.match(/0/g) || []).length, maxDec = decPart.length;
  const thousands = (dot >= 0 ? core.slice(0, dot) : core).includes(",");
  let s = v.toLocaleString("en-US", { minimumFractionDigits: minDec, maximumFractionDigits: maxDec, useGrouping: thousands });
  const intZeros = ((dot >= 0 ? core.slice(0, dot) : core).match(/0/g) || []).length;
  if (intZeros === 0 && s.startsWith("0.")) s = s.slice(1);
  const strip = x => x.replace(/\u0000([^\u0001]*)\u0001/g, "$1");
  return (neg ? "-" : "") + strip(pre) + s + strip(post.replace(/%/, pct && !core.includes("%") ? "%" : "%"));
}

/* ---------- cell display ---------- */
function displayOf(cell) {
  let v = cell ? cell.value : null;
  if (v == null) return { text: "", kind: "" };
  if (isFormulaVal(v)) v = v.result;
  if (v == null) return { text: "", kind: "" };
  if (typeof v === "object" && !(v instanceof Date)) {
    if (v.error) return { text: v.error, kind: "err" };
    if (v.hyperlink) return { text: String(plainText(v)), kind: "link", href: v.hyperlink };
    v = plainText(v);
  }
  if (v instanceof Date) { const fmt = cell.numFmt; return { text: fmt && !/^general$/i.test(fmt) ? fmtNumber(dateToSerial(v), fmt) : v.toISOString().slice(0, v.getUTCHours() || v.getUTCMinutes() ? 16 : 10).replace("T", " "), kind: "num" }; }
  if (typeof v === "number") return { text: fmtNumber(v, cell.numFmt), kind: "num" };
  if (typeof v === "boolean") return { text: v ? "TRUE" : "FALSE", kind: "bool" };
  const s = String(v);
  if (s === CHECK_OFF || s === CHECK_ON) return { text: s, kind: "check" };
  if (/^https?:\/\/\S+$/i.test(s)) return { text: s, kind: "link", href: s };
  return { text: s, kind: "text" };
}
function editTextOf(cell) {
  const v = cell ? cell.value : null;
  if (v == null) return "";
  if (isFormulaVal(v)) return "=" + (v.formula !== undefined ? v.formula : cell.formula);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") { if (v.error) return v.error; if (v.hyperlink) return String(plainText(v)); return String(plainText(v)); }
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return String(Number(v.toPrecision(15)));
  return String(v);
}
function listOptions(cell) {
  let dv; try { dv = cell && cell.dataValidation; } catch (e) { dv = null; }
  if (!dv || dv.type !== "list" || !dv.formulae || !dv.formulae[0]) return null;
  const f = String(dv.formulae[0]);
  if (f.startsWith('"')) return f.slice(1, -1).split(",").map(s => s.trim());
  try {
    const ast = parse(f.replace(/^=/, ""));
    if (ast.t === "range") { const sh = ast.sheet ? wb.worksheets.find(w => w.name === ast.sheet) : ws(); const out = []; for (let r = ast.r1; r <= ast.r2; r++) for (let c = ast.c1; c <= ast.c2; c++) { const x = displayOf(sh.findCell(r, c)).text; if (x !== "") out.push(x); } return out; }
  } catch (e) {}
  return null;
}
function isCheckList(opts) { return opts && opts.length === 2 && opts.includes(CHECK_OFF) && opts.includes(CHECK_ON); }

const INDEXED = ["000000","FFFFFF","FF0000","00FF00","0000FF","FFFF00","FF00FF","00FFFF","000000","FFFFFF","FF0000","00FF00","0000FF","FFFF00","FF00FF","00FFFF","800000","008000","000080","808000","800080","008080","C0C0C0","808080","9999FF","993366","FFFFCC","CCFFFF","660066","FF8080","0066CC","CCCCFF","000080","FF00FF","FFFF00","00FFFF","800080","800000","008080","0000FF","00CCFF","CCFFFF","CCFFCC","FFFF99","99CCFF","FF99CC","CC99FF","FFCC99","3366FF","33CCCC","99CC00","FFCC00","FF9900","FF6600","666699","969696","003366","339966","003300","333300","993300","993366","333399","333333"];
let themePalette = null;
function readTheme() {
  themePalette = ["FFFFFF","000000","E8E8E8","0E2841","156082","E97132","196B24","0F9ED5","A02B93","4EA72E","467886","96607D"];
  try {
    const xml = wb && wb._themes && (wb._themes.theme1 || Object.values(wb._themes)[0]); if (!xml) return;
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const scheme = doc.getElementsByTagNameNS("*", "clrScheme")[0]; if (!scheme) return;
    const get = n => { const el = scheme.getElementsByTagNameNS("*", n)[0]; if (!el) return null; const c = el.firstElementChild; return c ? (c.getAttribute("lastClr") || c.getAttribute("val")) : null; };
    const order = ["lt1","dk1","lt2","dk2","accent1","accent2","accent3","accent4","accent5","accent6","hlink","folHlink"];
    order.forEach((n, i) => { const v = get(n); if (v && /^[0-9A-Fa-f]{6}$/.test(v)) themePalette[i] = v.toUpperCase(); });
  } catch (e) {}
}
function applyTint(hex, tint) {
  if (!tint) return hex;
  let r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, sat = 0, l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; sat = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  let R, G, B; if (!sat) R = G = B = l; else { const q = l < .5 ? l * (1 + sat) : l + sat - l * sat, p2 = 2 * l - q; R = f(p2, q, h + 1 / 3); G = f(p2, q, h); B = f(p2, q, h - 1 / 3); }
  return [R, G, B].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function argbToCss(c) {
  if (!c) return null;
  let hex = null;
  if (c.argb && c.argb.length >= 6) hex = c.argb.length === 8 ? c.argb.slice(2) : c.argb;
  else if (c.theme !== undefined) { if (!themePalette) readTheme(); hex = themePalette[c.theme] || null; }
  else if (c.indexed !== undefined) { if (c.indexed === 64 || c.indexed === 65) return null; hex = INDEXED[c.indexed] || null; }
  if (!hex) return null;
  return "#" + applyTint(hex, c.tint);
}
function lum(hex) { const n = parseInt(hex.slice(1), 16), ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2]; }
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
function cssColorToHex(css) { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css); if (!m) return "#ffffff"; return "#" + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, "0")).join(""); }

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = s => String(s).replace(/[&<>"]/g, c => ESC[c]);

/* ---------- grid render ---------- */
let view = { rows: 60, cols: 12 };
function usedExtent(sh) {
  let maxR = 0, maxC = 0;
  sh.eachRow({ includeEmpty: false }, (row, r) => row.eachCell({ includeEmpty: false }, (cell, c) => { if (cell.value != null && cell.value !== "") { if (r > maxR) maxR = r; if (c > maxC) maxC = c; } }));
  (sh.model.merges || []).forEach(m => { const [, b] = m.split(":"); const mm = CELLRE.exec(b); if (mm) { maxR = Math.max(maxR, +mm[2]); maxC = Math.max(maxC, colNum(mm[1])); } });
  return { maxR, maxC };
}
function colWidthPx(sh, c) { const w = sh.getColumn(c).width; return w ? Math.round(w * 7 + 10) : 100; }
function mergeMap(sh) {
  const master = new Map(), covered = new Set();
  for (const m of sh.model.merges || []) {
    const [a, b] = m.split(":"); const ma = CELLRE.exec(a), mb = CELLRE.exec(b); if (!ma || !mb) continue;
    const r1 = +ma[2], c1 = colNum(ma[1]), r2 = +mb[2], c2 = colNum(mb[1]);
    master.set(r1 + "," + c1, { rs: r2 - r1 + 1, cs: c2 - c1 + 1, r2, c2 });
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) covered.add(r + "," + c);
  }
  return { master, covered };
}
function frozenRows(sh) { const v = (sh.views || [])[0]; return v && v.state === "frozen" && v.ySplit ? v.ySplit : 0; }
function frozenCols(sh) { const v = (sh.views || [])[0]; return v && v.state === "frozen" && v.xSplit ? v.xSplit : 0; }
function footerOf(sh) { const f = sh && sh._tablaFooter; return f && f.r1 >= 1 && f.r2 >= f.r1 ? f : null; }
function writeFooters() {
  try { wb.definedNames.removeAllNames("TablaFooter"); } catch (e) {}
  for (const sh of wb.worksheets) { const f = footerOf(sh); if (!f) continue; const lc = colName(Math.max(1, sh.columnCount || 1)); try { wb.definedNames.add(`'${sh.name.replace(/'/g, "''")}'!$A$${f.r1}:$${lc}$${f.r2}`, "TablaFooter"); } catch (e) {} }
}
function readFooters() {
  let ranges = [];
  try { const g = wb.definedNames.getRanges("TablaFooter"); ranges = (g && g.ranges) || []; } catch (e) {}
  for (const r of ranges) {
    const m = /^'?(.*?)'?!\$?[A-Z]+\$?(\d+):\$?[A-Z]+\$?(\d+)$/.exec(r); if (!m) continue;
    const name = m[1].replace(/''/g, "'"); const sh = wb.worksheets.find(w => w.name === name);
    if (sh) sh._tablaFooter = { r1: +m[2], r2: +m[3] };
  }
  try { wb.definedNames.removeAllNames("TablaFooter"); } catch (e) {}
}
function shiftFooter(sh, at, delta) {
  const f = footerOf(sh); if (!f) return;
  if (delta > 0) { if (at <= f.r1) { f.r1++; f.r2++; } else if (at <= f.r2) f.r2++; }
  else { if (at < f.r1) { f.r1--; f.r2--; } else if (at <= f.r2) { f.r2--; if (f.r2 < f.r1) sh._tablaFooter = null; } }
}
async function setFooter() {
  commitEdit(); const sh = ws(); const cur = footerOf(sh);
  const r1 = sel.r1, r2 = Math.min(sel.r2, sel.r1 + 9);
  if (r1 <= frozenRows(sh)) { toast("That row is already part of the header. Pick a row below it."); return; }
  await pushSnapshot("footer");
  if (cur && cur.r1 === r1 && cur.r2 === r2) { sh._tablaFooter = null; toast("Footer removed"); }
  else { sh._tablaFooter = { r1, r2 }; toast(`Row${r2 > r1 ? "s " + r1 + "–" + r2 : " " + r1} pinned to the bottom. This is kept in the saved file; Excel has no footer freeze and ignores it.`, 5000); }
  markDirty(); render();
}
async function setFreeze(rows, cols) {
  commitEdit(); await pushSnapshot("freeze");
  const sh = ws(); const old = (sh.views || [])[0] || {};
  const v = Object.assign({}, old);
  delete v.topLeftCell; delete v.activePane;
  if (rows || cols) Object.assign(v, { state: "frozen", ySplit: rows, xSplit: cols, topLeftCell: addrOf(rows + 1, cols + 1) });
  else { v.state = "normal"; delete v.xSplit; delete v.ySplit; sh._tablaFooter = null; }
  sh.views = [v]; markDirty(); render();
  toast(rows || cols ? `Frozen: ${rows ? rows + (rows === 1 ? " row" : " rows") : ""}${rows && cols ? " and " : ""}${cols ? cols + (cols === 1 ? " column" : " columns") : ""}. This is kept when you save.` : "Unfrozen");
}

function render() {
  const sh = ws(); if (!sh) return;
  const { maxR, maxC } = usedExtent(sh);
  view.rows = Math.min(Math.max(maxR + 25, 50, act.r + 5), 20000);
  view.cols = Math.min(Math.max(maxC + 3, 10, act.c + 2), 300);
  const panelHex = cssColorToHex(getComputedStyle($("gridWrap")).backgroundColor);
  const { master, covered } = mergeMap(sh);
  let h = "<colgroup><col style=\"width:46px\">";
  for (let c = 1; c <= view.cols; c++) h += `<col style="width:${colWidthPx(sh, c)}px">`;
  h += "</colgroup><thead><tr><th class=\"corner\" data-all=\"1\" title=\"Select all\"></th>";
  for (let c = 1; c <= view.cols; c++) h += `<th data-col="${c}">${colName(c)}</th>`;
  h += "</tr></thead><tbody>";
  for (let r = 1; r <= view.rows; r++) {
    const row = sh.findRow(r);
    const ht = row && row.height ? Math.max(20, Math.min(row.height * 1.333, 160)) : 0;
    h += `<tr${ht ? ` style="height:${ht}px"` : ""}><th class="rh" data-row="${r}">${r}</th>`;
    for (let c = 1; c <= view.cols; c++) {
      const key = r + "," + c;
      if (covered.has(key)) continue;
      const mg = master.get(key);
      const cell = row ? sh.findCell(r, c) : null;
      const d = displayOf(cell);
      const cls = [], st = [];
      if (d.kind === "num") cls.push("num"); else if (d.kind === "bool" || d.kind === "check") cls.push("bool"); else if (d.kind === "err") cls.push("err");
      let fillHex = null;
      if (cell) {
        const fill = cell.fill; if (fill && fill.type === "pattern" && fill.pattern === "solid") { fillHex = argbToCss(fill.fgColor); if (fillHex) st.push("background:" + fillHex); }
        const font = cell.font || {};
        if (font.bold) st.push("font-weight:700"); if (font.italic) st.push("font-style:italic");
        if (font.underline && d.kind !== "link") st.push("text-decoration:underline"); if (font.strike) st.push("text-decoration:line-through");
        if (font.size && font.size !== 11 && font.size !== 10) st.push(`font-size:${Math.max(9, Math.min(font.size * 1.25, 34))}px`);
        if (font.name) st.push(`font-family:'${font.name.replace(/['"<>]/g, "")}',var(--sans)`); // the font if this computer has it, otherwise the studio's
        let fc = argbToCss(font.color);
        const ground = fillHex || panelHex;
        if (fc && contrast(fc, ground) < 2.6) fc = null;
        if (fc) st.push("color:" + fc); else if (fillHex) st.push("color:" + (lum(fillHex) > .35 ? "#16191f" : "#f4f5f7"));
        const al = cell.alignment || {};
        if (al.horizontal === "center" || al.horizontal === "centerContinuous") st.push("text-align:center"); else if (al.horizontal === "right") st.push("text-align:right"); else if (al.horizontal === "left") st.push("text-align:left");
        if (al.vertical === "top") st.push("vertical-align:top"); else if (al.vertical === "bottom") st.push("vertical-align:bottom");
        if (al.wrapText && (mg || d.kind === "text")) cls.push("wrap");
        if (al.indent) st.push(`padding-left:${6 + al.indent * 9}px`);
      }
      const opts = cell ? listOptions(cell) : null;
      if (opts && !isCheckList(opts)) cls.push("dd");
      let inner;
      if (d.kind === "check") inner = `<span class="cb" data-toggle="1" role="checkbox" aria-checked="${d.text === CHECK_ON}">${d.text}</span>`;
      else if (d.kind === "link") inner = `<a href="${esc(d.href)}" target="_blank" rel="noopener noreferrer">${esc(d.text)}</a>`;
      else inner = esc(d.text);
      const title = d.text.length > 18 ? ` title="${esc(d.text.slice(0, 400))}"` : "";
      h += `<td data-r="${r}" data-c="${c}"${mg ? ` rowspan="${mg.rs}" colspan="${mg.cs}"` : ""}${cls.length ? ` class="${cls.join(" ")}"` : ""}${st.length ? ` style="${st.join(";")}"` : ""}${title}>${inner}</td>`;
    }
    h += "</tr>";
  }
  h += "</tbody>";
  $("grid").innerHTML = h;
  $("grid").style.width = (46 + Array.from({ length: view.cols }, (_, i) => colWidthPx(sh, i + 1)).reduce((a, b) => a + b, 0)) + "px";
  applyFrozen(sh);
  applyFooter(sh);
  paintSelection();
  renderTabs();
  updateFileLabel();
}
function applyFrozen(sh) {
  const nr = Math.min(frozenRows(sh), 50), nc = Math.min(frozenCols(sh), 20);
  if (!nr && !nc) return;
  const g = $("grid"), headRow = g.tHead.rows[0], rows = g.tBodies[0].rows;
  const left = [0, 46]; for (let c = 1; c <= nc; c++) left[c + 1] = left[c] + colWidthPx(sh, c);
  if (nc) {
    for (let c = 1; c <= nc; c++) { const th = g.querySelector(`th[data-col="${c}"]`); if (th) { th.style.position = "sticky"; th.style.left = left[c] + "px"; th.style.zIndex = 4; if (c === nc) th.classList.add("fz-edge-r"); } }
    for (const td of g.querySelectorAll("td")) {
      const c = +td.dataset.c, span = td.colSpan || 1;
      if (c > nc || c + span - 1 > nc) continue;
      td.style.position = "sticky"; td.style.left = left[c] + "px"; td.style.zIndex = 2;
      if (!td.style.background) td.style.background = "var(--panel)";
      if (c + span - 1 === nc) td.classList.add("fz-edge-r");
    }
  }
  if (nr) {
    let top = headRow.getBoundingClientRect().height;
    for (let i = 0; i < nr && i < rows.length; i++) {
      const tr = rows[i];
      for (const cell of tr.cells) {
        cell.style.position = "sticky"; cell.style.top = top + "px";
        const inFrozenCol = cell.tagName === "TH" || (cell.style.left && cell.style.left !== "");
        cell.style.zIndex = inFrozenCol ? 4 : 3;
        if (cell.tagName === "TD" && !cell.style.background) cell.style.background = "var(--panel)";
        if (i === nr - 1 || (cell.rowSpan > 1 && i + cell.rowSpan >= nr)) cell.classList.add("fz-edge-b");
      }
      top += tr.getBoundingClientRect().height;
    }
  }
}
function footerHeight() { let h = 0; for (const tr of $("grid").querySelectorAll("tr[data-foot]")) h += tr.getBoundingClientRect().height; return h; }
function applyFooter(sh) {
  const f = footerOf(sh); if (!f) return;
  const rows = $("grid").tBodies[0].rows;
  let bottom = 0;
  for (let r = Math.min(f.r2, rows.length); r >= f.r1; r--) {
    const tr = rows[r - 1]; if (!tr) continue; tr.dataset.foot = "1";
    for (const cell of tr.cells) {
      cell.style.position = "sticky"; cell.style.bottom = bottom + "px";
      const inFrozenCol = cell.tagName === "TH" || (cell.style.left && cell.style.left !== "");
      cell.style.zIndex = inFrozenCol ? 4 : 3;
      if (cell.tagName === "TD" && !cell.style.background) cell.style.background = "var(--panel)";
      if (r === f.r1) cell.classList.add("fz-edge-t");
    }
    bottom += tr.getBoundingClientRect().height;
  }
}
function tdAt(r, c) { return $("grid").querySelector(`td[data-r="${r}"][data-c="${c}"]`); }
function paintSelection() {
  const g = $("grid");
  g.querySelectorAll(".insel,.active").forEach(e => e.classList.remove("insel", "active"));
  g.querySelectorAll("th.on").forEach(e => e.classList.remove("on"));
  const multi = sel.r1 !== sel.r2 || sel.c1 !== sel.c2;
  if (multi) {
    for (const td of g.querySelectorAll("td")) { const r = +td.dataset.r, c = +td.dataset.c; if (r >= sel.r1 && r <= sel.r2 && c >= sel.c1 && c <= sel.c2) td.classList.add("insel"); }
  }
  const a = tdAt(act.r, act.c) || findMasterTd(act.r, act.c); if (a) a.classList.add("active");
  for (let c = sel.c1; c <= sel.c2; c++) { const th = g.querySelector(`th[data-col="${c}"]`); if (th) th.classList.add("on"); }
  for (let r = sel.r1; r <= sel.r2; r++) { const th = g.querySelector(`th[data-row="${r}"]`); if (th) th.classList.add("on"); }
  updateFormulaBar(); updateStatus();
}
function findMasterTd(r, c) {
  for (const m of ws().model.merges || []) { const [a, b] = m.split(":"); const ma = CELLRE.exec(a), mb = CELLRE.exec(b); if (r >= +ma[2] && r <= +mb[2] && c >= colNum(ma[1]) && c <= colNum(mb[1])) return tdAt(+ma[2], colNum(ma[1])); }
  return null;
}
function scrollIntoView(r, c) {
  const td = tdAt(r, c) || findMasterTd(r, c); if (!td) return;
  const w = $("gridWrap"), head = $("grid").tHead.rows[0].offsetHeight;
  let stickyTop = head; const fr = Math.min(frozenRows(ws()), 30); const rows = $("grid").tBodies[0].rows;
  for (let i = 0; i < fr && i < rows.length; i++) stickyTop += rows[i].offsetHeight;
  if (r > fr) {
    if (td.offsetTop - stickyTop < w.scrollTop) w.scrollTop = td.offsetTop - stickyTop;
    else { const f = footerOf(ws()); const fh = f && (r < f.r1 || r > f.r2) ? footerHeight() : 0; if (td.offsetTop + td.offsetHeight > w.scrollTop + w.clientHeight - fh) w.scrollTop = td.offsetTop + td.offsetHeight - w.clientHeight + fh; }
  }
  let stickyLeft = 46; const fc = Math.min(frozenCols(ws()), 20); for (let k = 1; k <= fc; k++) stickyLeft += colWidthPx(ws(), k);
  if (c <= fc) return;
  if (td.offsetLeft - stickyLeft < w.scrollLeft) w.scrollLeft = td.offsetLeft - stickyLeft;
  else if (td.offsetLeft + td.offsetWidth > w.scrollLeft + w.clientWidth) w.scrollLeft = td.offsetLeft + td.offsetWidth - w.clientWidth;
}
function updateFormulaBar() {
  $("addr").textContent = sel.r1 !== sel.r2 || sel.c1 !== sel.c2 ? `${addrOf(sel.r1, sel.c1)}:${addrOf(sel.r2, sel.c2)}` : addrOf(act.r, act.c);
  const cell = ws().findCell(act.r, act.c);
  if (document.activeElement !== $("fxInput")) $("fxInput").value = editTextOf(cell);
  const d = displayOf(cell);
  const ol = $("openLink"); ol.hidden = d.kind !== "link"; if (d.kind === "link") ol.dataset.href = d.href;
}
function updateStatus() {
  const sh = ws(); let sum = 0, n = 0, cnt = 0;
  const big = (sel.r2 - sel.r1 + 1) * (sel.c2 - sel.c1 + 1) > 200000;
  if (!big) for (let r = sel.r1; r <= sel.r2; r++) for (let c = sel.c1; c <= sel.c2; c++) {
    const cell = sh.findCell(r, c); if (!cell) continue; let v = cell.value; if (v == null) continue; if (isFormulaVal(v)) v = v.result;
    if (v instanceof Date) v = dateToSerial(v);
    if (v !== "" && v != null) cnt++;
    if (typeof v === "number") { sum += v; n++; }
  }
  const parts = [];
  if (cnt > 1 || n > 1) { parts.push(`Count <b>${cnt}</b>`); if (n) { parts.push(`Sum <b>${fmtGeneral(Number(sum.toPrecision(12)))}</b>`); parts.push(`Average <b>${fmtGeneral(Number((sum / n).toPrecision(10)))}</b>`); } }
  else parts.push(`<span>${dirty ? "Not saved yet" : "Saved"}</span>`);
  $("status").innerHTML = parts.join("");
}
function renderTabs() {
  const t = $("tabs"); t.innerHTML = "";
  wb.worksheets.forEach((s, i) => {
    const b = document.createElement("button"); b.className = "tab" + (i === sheetIdx ? " on" : ""); b.textContent = s.name; b.title = "Double-click to rename";
    b.onclick = () => { if (i !== sheetIdx) { commitEdit(); sheetIdx = i; setActive(1, 1); render(); } };
    b.ondblclick = () => renameSheet(i, b);
    t.appendChild(b);
  });
  $("delSheet").disabled = wb.worksheets.length < 2;
}
function updateFileLabel() {
  $("fileName").innerHTML = esc(fileBase) + (dirty ? ' <span class="dirty">● edited</span>' : "");
}

/* ---------- selection ---------- */
function setActive(r, c, extend) {
  r = Math.max(1, r); c = Math.max(1, c);
  act = { r, c };
  if (!extend) anchor = { r, c };
  sel = { r1: Math.min(anchor.r, r), c1: Math.min(anchor.c, c), r2: Math.max(anchor.r, r), c2: Math.max(anchor.c, c) };
  if (r > view.rows - 3 || c > view.cols - 1) { render(); }
  else paintSelection();
  scrollIntoView(r, c);
}

/* ---------- undo ---------- */
function snapCells(sh, cells) { return cells.map(([r, c]) => { const cell = sh.findCell(r, c); return { r, c, value: cell ? cloneVal(cell.value) : null, style: cell ? JSON.parse(JSON.stringify(cell.style || {})) : null, dv: cell ? safeDv(cell) : null }; }); }
function safeDv(cell) { try { const d = cell.dataValidation; return d ? JSON.parse(JSON.stringify(d)) : null; } catch (e) { return null; } }
function cloneVal(v) { if (v == null || typeof v !== "object") return v; if (v instanceof Date) return new Date(v); return JSON.parse(JSON.stringify(v)); }
function restoreCells(sh, snaps) { for (const s of snaps) { const cell = sh.getCell(s.r, s.c); cell.value = s.value == null ? null : (s.value && s.value.richText === undefined && typeof s.value === "string" && /^\d{4}-\d\d-\d\dT/.test(s.value) ? new Date(s.value) : s.value); if (s.style) cell.style = s.style; setDv(sh, cell, s.dv); } }
function setDv(sh, cell, dv) { try { if (dv) cell.dataValidation = dv; else if (sh.dataValidations && sh.dataValidations.model) { delete sh.dataValidations.model[cell.address]; } } catch (e) {} }
async function pushSnapshot(label) {
  writeFooters(); const buf = await wb.xlsx.writeBuffer(); try { wb.definedNames.removeAllNames("TablaFooter"); } catch (e) {}
  undoStack.push({ kind: "book", buf, sheetIdx, label }); redoStack = []; trimUndo();
}
function pushCells(cells) { undoStack.push({ kind: "cells", sheet: sheetIdx, before: snapCells(ws(), cells) }); redoStack = []; trimUndo(); }
function trimUndo() { if (undoStack.length > 80) undoStack.shift(); }
async function undoRedo(from, to) {
  commitEdit();
  const e = from.pop(); if (!e) { toast("Nothing to " + (from === undoStack ? "undo" : "redo")); return; }
  if (e.kind === "cells") {
    const sh = wb.worksheets[e.sheet]; if (!sh) return;
    to.push({ kind: "cells", sheet: e.sheet, before: snapCells(sh, e.before.map(s => [s.r, s.c])) });
    restoreCells(sh, e.before); sheetIdx = e.sheet;
    recalc(); markDirty(); render();
    const f = e.before[0]; if (f) setActive(f.r, f.c);
  } else {
    writeFooters(); const cur = await wb.xlsx.writeBuffer();
    to.push({ kind: "book", buf: cur, sheetIdx, label: e.label });
    const n = new ExcelJS.Workbook(); await n.xlsx.load(e.buf); wb = n; themePalette = null; flattenShared(); readFooters();
    sheetIdx = Math.min(e.sheetIdx, wb.worksheets.length - 1); markDirty(); render();
  }
}

/* ---------- edits ---------- */
function markDirty() { dirty = true; updateFileLabel(); }
function parseInput(text, cell) {
  if (text === "") return { value: null };
  if (text.startsWith("'")) return { value: text.slice(1) };
  if (text.startsWith("=") && text.length > 1) {
    const f = text.slice(1);
    try { parse(f); } catch (e) { if (!(e instanceof Unsupported) || /char|expected|trailing|eof|token/.test(e.what)) return { error: "That formula has a typo. Check parentheses, commas and quotes." }; }
    return { value: { formula: f, result: "" } };
  }
  const up = text.trim().toUpperCase();
  if (up === "TRUE" || up === "FALSE") return { value: up === "TRUE" };
  let t = text.trim(), fmt = null;
  if (/^-?\$-?[\d,]*\.?\d+$/.test(t)) { fmt = "$#,##0.00"; t = t.replace("$", ""); }
  if (/^-?[\d,]*\.?\d+%$/.test(t)) { const n = +t.slice(0, -1).replace(/,/g, ""); if (!isNaN(n)) return { value: n / 100, fmt: (cell && cell.numFmt) || "0%" }; }
  if (/^-?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(t) && /\d/.test(t) && !/^0\d/.test(t.replace("-", ""))) { return { value: +t.replace(/,/g, ""), fmt: fmt && !(cell && cell.numFmt && cell.numFmt !== "General") ? fmt : null }; }
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(t)) { const [y, m, d] = t.split("-").map(Number); return { value: new Date(Date.UTC(y, m - 1, d)), fmt: (cell && cell.numFmt && cell.numFmt !== "General") ? null : "yyyy-mm-dd" }; }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t)) { const [m, d, y] = t.split("/").map(Number); return { value: new Date(Date.UTC(y, m - 1, d)), fmt: (cell && cell.numFmt && cell.numFmt !== "General") ? null : "m/d/yyyy" }; }
  return { value: text };
}
function setCells(updates) {
  const sh = ws();
  pushCells(updates.map(u => [u.r, u.c]));
  for (const u of updates) {
    const cell = sh.getCell(u.r, u.c);
    if ("value" in u) { cell.value = u.value; continue; }
    const p = parseInput(u.text, cell);
    if (p.error) { undoStack.pop(); toast(p.error, 4000); return false; }
    cell.value = p.value; if (p.fmt) cell.numFmt = p.fmt;
  }
  recalc(); markDirty(); render(); return true;
}

/* in-cell editor */
function startEdit(initial, via) {
  const sh = ws(), cell = sh.findCell(act.r, act.c);
  const opts = cell ? listOptions(cell) : null;
  if (opts && initial === undefined) {
    if (isCheckList(opts)) { toggleCheck(act.r, act.c); return; }
    openDropdown(opts); return;
  }
  const td = tdAt(act.r, act.c) || findMasterTd(act.r, act.c); if (!td) return;
  const ed = $("editor");
  ed.style.left = td.offsetLeft + "px"; ed.style.top = td.offsetTop + "px";
  ed.style.width = Math.max(td.offsetWidth, 140) + "px"; ed.style.height = td.offsetHeight + "px";
  ed.value = initial !== undefined ? initial : editTextOf(cell);
  ed.hidden = false; editing = { r: act.r, c: act.c, via };
  ed.focus(); const L = ed.value.length; ed.setSelectionRange(L, L);
  $("fxInput").value = ed.value;
}
function commitEdit(move) {
  if (!editing) return;
  const { r, c } = editing; const text = $("editor").value;
  editing = null; $("editor").hidden = true;
  const before = editTextOf(ws().findCell(r, c));
  if (text !== before) setCells([{ r, c, text }]);
  $("gridWrap").focus({ preventScroll: true });
  if (move) setActive(r + move[0], c + move[1]);
}
function cancelEdit() { editing = null; $("editor").hidden = true; $("gridWrap").focus({ preventScroll: true }); updateFormulaBar(); }

function toggleCheck(r, c) {
  const cell = ws().findCell(r, c); const cur = cell ? String(plainText(cell.value) ?? "") : "";
  setCells([{ r, c, value: cur === CHECK_ON ? CHECK_OFF : CHECK_ON }]);
}
function openDropdown(opts) {
  const td = tdAt(act.r, act.c) || findMasterTd(act.r, act.c); if (!td) return;
  const m = $("ddMenu"); const cur = displayOf(ws().findCell(act.r, act.c)).text;
  m.innerHTML = opts.map((o, i) => `<button data-i="${i}" class="${o === cur ? "cur" : ""}">${esc(o) || "&nbsp;"}</button>`).join("") + `<button data-i="-1" style="color:var(--muted)">Clear</button>`;
  m.style.left = td.offsetLeft + "px"; m.style.top = (td.offsetTop + td.offsetHeight) + "px"; m.hidden = false;
  m.onclick = e => { const b = e.target.closest("button"); if (!b) return; const i = +b.dataset.i; m.hidden = true; setCells([{ r: act.r, c: act.c, value: i < 0 ? null : opts[i] }]); $("gridWrap").focus({ preventScroll: true }); };
  const first = m.querySelector(".cur") || m.querySelector("button"); first && first.focus();
}

/* ---------- structural ops ---------- */
function shiftFormula(f, fSheetName, targetName, axis, at, delta) {
  let toks; try { toks = tokenize(f); } catch (e) { return f; }
  let out = "", last = 0;
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i];
    if (k.t !== "id" || (toks[i + 1] && toks[i + 1].t === "op" && (toks[i + 1].v === "(" || toks[i + 1].v === "!"))) continue;
    const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(k.v); const mc = /^(\$?)([A-Za-z]{1,3})$/.exec(k.v);
    if (!m && !mc) continue;
    let sheet = fSheetName;
    let j = i; if (toks[j - 1] && toks[j - 1].v === ":" ) j = i - 2;
    if (toks[j - 1] && toks[j - 1].v === "!" && toks[j - 2]) sheet = toks[j - 2].v;
    if (sheet.toLowerCase() !== targetName.toLowerCase()) continue;
    const isEnd = toks[i - 1] && toks[i - 1].v === ":";
    const isStart = toks[i + 1] && toks[i + 1].v === ":";
    let rep = k.v;
    if (m) {
      let col = colNum(m[2]), row = +m[4];
      let v = axis === "row" ? row : col;
      if (delta > 0) { if (v >= at) v += delta; }
      else {
        if (v === at && !isStart && !isEnd) { rep = "#REF!"; }
        else if (v > at || (v === at && isEnd)) v -= 1;
      }
      if (rep !== "#REF!") { if (axis === "row") row = v; else col = v; rep = m[1] + colName(col) + m[3] + row; }
    } else if (mc && axis === "col") {
      let col = colNum(mc[2]); if (delta > 0) { if (col >= at) col++; } else if (col > at || (col === at && isEnd)) col--;
      rep = mc[1] + colName(col);
    }
    out += f.slice(last, k.s) + rep; last = k.e;
  }
  return out + f.slice(last);
}
function adjustAllFormulas(targetSheet, axis, at, delta) {
  for (const sh of wb.worksheets) sh.eachRow({ includeEmpty: false }, row => row.eachCell({ includeEmpty: false }, cell => {
    const v = cell.value; if (!isFormulaVal(v)) return;
    const f = v.formula !== undefined ? v.formula : cell.formula;
    const nf = shiftFormula(f, sh.name, targetSheet.name, axis, at, delta);
    if (nf !== f) cell.value = { formula: nf, result: v.result };
  }));
}
function takeMerges(sh) {
  const ms = (sh.model.merges || []).slice();
  for (const m of ms) try { sh.unMergeCells(m); } catch (e) {}
  return ms;
}
function shiftMerges(sh, ms, axis, at, delta) {
  for (const m of ms) {
    const [a, b] = m.split(":"); const ma = CELLRE.exec(a), mb = CELLRE.exec(b);
    let r1 = +ma[2], c1 = colNum(ma[1]), r2 = +mb[2], c2 = colNum(mb[1]);
    const sh1 = v => delta > 0 ? (v >= at ? v + 1 : v) : (v > at ? v - 1 : v);
    const endShift = v => delta > 0 ? (v >= at ? v + 1 : v) : (v >= at ? v - 1 : v);
    if (axis === "row") { if (delta < 0 && r1 === at && r2 === at) continue; r1 = sh1(r1); r2 = Math.max(r1, endShift(r2)); }
    else { if (delta < 0 && c1 === at && c2 === at) continue; c1 = sh1(c1); c2 = Math.max(c1, endShift(c2)); }
    if (r1 === r2 && c1 === c2) continue;
    try { sh.mergeCells(r1, c1, r2, c2); } catch (e) {}
  }
}
function shiftValidations(sh, axis, at, delta) {
  const dvm = sh.dataValidations && sh.dataValidations.model; if (!dvm) return;
  const next = {};
  for (const [k, v] of Object.entries(dvm)) {
    const m = CELLRE.exec(k);
    if (!m) { next[k] = v; continue; }
    let r = +m[2], c = colNum(m[1]); let p = axis === "row" ? r : c;
    if (delta > 0) { if (p >= at) p++; } else { if (p === at) continue; if (p > at) p--; }
    if (axis === "row") r = p; else c = p;
    next[colName(c) + r] = v;
  }
  sh.dataValidations.model = next;
}
function expandValidations(sh) {
  const dvm = sh.dataValidations && sh.dataValidations.model; if (!dvm) return;
  for (const k of Object.keys(dvm)) {
    const m = /^range:(.+)$/.exec(k) || (k.includes(":") || k.includes(" ") ? [k, k] : null); if (!m) continue;
    const v = dvm[k]; delete dvm[k];
    for (const part of m[1].split(/\s+/)) { const [a, b] = part.split(":"); const ma = CELLRE.exec(a), mb = CELLRE.exec(b || a); if (!ma || !mb) continue; for (let r = +ma[2]; r <= +mb[2]; r++) for (let c = colNum(ma[1]); c <= colNum(mb[1]); c++) dvm[colName(c) + r] = v; }
  }
}
async function insertRow(at) {
  commitEdit(); await pushSnapshot("insert row");
  const sh = ws(); const src = sh.findRow(at > 1 ? at - 1 : at);
  const ms = takeMerges(sh); sh.spliceRows(at, 0, []);
  adjustAllFormulas(sh, "row", at, 1); shiftMerges(sh, ms, "row", at, 1); shiftFooter(sh, at, 1); shiftValidations(sh, "row", at, 1);
  if (src && at > 1) {
    const above = sh.getRow(at - 1), row = sh.getRow(at);
    above.eachCell({ includeEmpty: true }, (cell, c) => {
      const n = row.getCell(c); n.style = JSON.parse(JSON.stringify(cell.style || {}));
      const opts = listOptions(cell); if (opts) { try { n.dataValidation = JSON.parse(JSON.stringify(cell.dataValidation)); } catch (e) {} if (isCheckList(opts)) n.value = CHECK_OFF; }
    });
    if (above.height) row.height = above.height;
  }
  recalc(); markDirty(); setActive(at, act.c); render();
}
async function deleteRows(r1, r2) {
  commitEdit(); await pushSnapshot("delete rows");
  const sh = ws();
  for (let r = r2; r >= r1; r--) { const ms = takeMerges(sh); sh.spliceRows(r, 1); adjustAllFormulas(sh, "row", r, -1); shiftMerges(sh, ms, "row", r, -1); shiftFooter(sh, r, -1); shiftValidations(sh, "row", r, -1); }
  recalc(); markDirty(); setActive(Math.max(1, r1), act.c); render();
}
async function insertCol(at) {
  commitEdit(); await pushSnapshot("insert column");
  const sh = ws();
  const widths = []; for (let c = 1; c <= Math.max(sh.columnCount, at) + 1; c++) widths[c] = sh.getColumn(c).width;
  const ms = takeMerges(sh); sh.spliceColumns(at, 0, []);
  for (let c = at; c < widths.length; c++) sh.getColumn(c + 1).width = widths[c];
  sh.getColumn(at).width = widths[at - 1] || widths[at] || 13;
  adjustAllFormulas(sh, "col", at, 1); shiftMerges(sh, ms, "col", at, 1); shiftValidations(sh, "col", at, 1);
  recalc(); markDirty(); setActive(act.r, at); render();
}
async function deleteCols(c1, c2) {
  commitEdit(); await pushSnapshot("delete columns");
  const sh = ws();
  for (let c = c2; c >= c1; c--) {
    const widths = []; for (let k = 1; k <= Math.max(sh.columnCount, c) + 1; k++) widths[k] = sh.getColumn(k).width;
    const ms = takeMerges(sh); sh.spliceColumns(c, 1);
    for (let k = c; k < widths.length - 1; k++) sh.getColumn(k).width = widths[k + 1];
    adjustAllFormulas(sh, "col", c, -1); shiftMerges(sh, ms, "col", c, -1); shiftValidations(sh, "col", c, -1);
  }
  recalc(); markDirty(); setActive(act.r, Math.max(1, c1)); render();
}

/* sheets */
async function addSheet() {
  commitEdit(); await pushSnapshot("add sheet");
  let n = wb.worksheets.length + 1, name; do { name = "Sheet" + n++; } while (wb.worksheets.some(s => s.name.toLowerCase() === name.toLowerCase()));
  wb.addWorksheet(name); sheetIdx = wb.worksheets.length - 1; markDirty(); setActive(1, 1); render();
}
let delArmed = null;
async function deleteSheet() {
  const b = $("delSheet");
  if (!delArmed) { b.textContent = `Delete "${ws().name}"?`; b.classList.add("warn"); delArmed = setTimeout(() => { delArmed = null; b.textContent = "Delete sheet"; b.classList.remove("warn"); }, 3500); return; }
  clearTimeout(delArmed); delArmed = null; b.textContent = "Delete sheet"; b.classList.remove("warn");
  if (wb.worksheets.length < 2) return;
  await pushSnapshot("delete sheet");
  wb.removeWorksheet(ws().id); sheetIdx = Math.max(0, sheetIdx - 1); recalc(); markDirty(); setActive(1, 1); render(); toast("Sheet deleted. Undo brings it back.");
}
function renameSheet(i, btn) {
  const inp = document.createElement("input"); inp.value = wb.worksheets[i].name; inp.setAttribute("aria-label", "Sheet name");
  btn.textContent = ""; btn.appendChild(inp); inp.focus(); inp.select();
  let done = false;
  const finish = async ok => {
    if (done) return; done = true;
    const nv = inp.value.trim().replace(/[\\/?*[\]:]/g, "").slice(0, 31);
    const old = wb.worksheets[i].name;
    if (ok && nv && nv !== old) {
      if (wb.worksheets.some((s, j) => j !== i && s.name.toLowerCase() === nv.toLowerCase())) { toast("Another sheet already has that name."); }
      else {
        await pushSnapshot("rename sheet");
        wb.worksheets[i].name = nv;
        const q = n => /^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) ? n : "'" + n.replace(/'/g, "''") + "'";
        for (const sh of wb.worksheets) sh.eachRow({ includeEmpty: false }, row => row.eachCell({ includeEmpty: false }, cell => {
          const v = cell.value; if (!isFormulaVal(v)) return;
          const f = v.formula !== undefined ? v.formula : cell.formula;
          let toks; try { toks = tokenize(f); } catch (e) { return; }
          let out = "", last = 0;
          for (let k = 0; k < toks.length; k++) { const t = toks[k]; if ((t.t === "sheet" || t.t === "id") && toks[k + 1] && toks[k + 1].v === "!" && t.v.toLowerCase() === old.toLowerCase()) { out += f.slice(last, t.s) + q(nv); last = t.e; } }
          if (last) cell.value = { formula: out + f.slice(last), result: v.result };
        }));
        markDirty();
      }
    }
    renderTabs();
  };
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); };
  inp.onblur = () => finish(true);
  inp.onclick = e => e.stopPropagation();
}

/* ---------- copy / paste ---------- */
function selectionTSV() {
  const sh = ws(), lines = [];
  for (let r = sel.r1; r <= sel.r2; r++) { const row = []; for (let c = sel.c1; c <= sel.c2; c++) { const t = displayOf(sh.findCell(r, c)).text; row.push(/[\t\n"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t); } lines.push(row.join("\t")); }
  return lines.join("\n");
}
let clip = null;
function copySel(cut) {
  const sh = ws(); const cells = [];
  for (let r = sel.r1; r <= sel.r2; r++) { const row = []; for (let c = sel.c1; c <= sel.c2; c++) row.push(editTextOf(sh.findCell(r, c))); cells.push(row); }
  const tsv = selectionTSV();
  clip = { tsv, cells, r: sel.r1, c: sel.c1, cut };
  const done = () => toast(cut ? "Cut. Paste to move." : "Copied");
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tsv).then(done, done); else done();
}
function parseTSV(text) {
  const rows = []; let row = [], cur = "", q = false;
  const delim = text.includes("\t") ? "\t" : ",";
  if (delim === "," && !text.includes("\n")) return [[text.replace(/\r?\n$/, "")]];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"' && cur === "") { q = true; continue; }
    if (ch === delim) { row.push(cur); cur = ""; continue; }
    if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; continue; }
    cur += ch;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function shiftRel(f, dr, dc) {
  let toks; try { toks = tokenize(f); } catch (e) { return f; }
  let out = "", last = 0;
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i]; if (k.t !== "id" || (toks[i + 1] && toks[i + 1].t === "op" && (toks[i + 1].v === "(" || toks[i + 1].v === "!"))) continue;
    const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(k.v); if (!m) continue;
    const c = m[1] ? colNum(m[2]) : colNum(m[2]) + dc, r = m[3] ? +m[4] : +m[4] + dr;
    out += f.slice(last, k.s) + (c < 1 || r < 1 ? "#REF!" : m[1] + colName(c) + m[3] + r); last = k.e;
  }
  return out + f.slice(last);
}
function pasteText(text) {
  let grid; let fromInternal = clip && text.replace(/\r/g, "") === clip.tsv.replace(/\r/g, "");
  if (fromInternal) grid = clip.cells.map((row, i) => row.map((t, j) => t.startsWith("=") ? "=" + shiftRel(t.slice(1), act.r - clip.r + 0 * i, act.c - clip.c + 0 * j) : t));
  else grid = parseTSV(text.replace(/\n$/, ""));
  if (!grid.length) return;
  const ups = [];
  if (grid.length === 1 && grid[0].length === 1 && (sel.r1 !== sel.r2 || sel.c1 !== sel.c2)) {
    for (let r = sel.r1; r <= sel.r2; r++) for (let c = sel.c1; c <= sel.c2; c++) { let t = grid[0][0]; if (fromInternal && clip.cells[0][0].startsWith("=")) t = "=" + shiftRel(clip.cells[0][0].slice(1), r - clip.r, c - clip.c); ups.push({ r, c, text: t }); }
  } else grid.forEach((row, i) => row.forEach((t, j) => ups.push({ r: act.r + i, c: act.c + j, text: t })));
  if (fromInternal && clip.cut) {
    const tgt = new Set(ups.map(u => u.r + "," + u.c));
    for (let i = 0; i < clip.cells.length; i++) for (let j = 0; j < clip.cells[0].length; j++) { const r = clip.r + i, c = clip.c + j; if (!tgt.has(r + "," + c)) ups.push({ r, c, value: null }); }
    clip = null;
  }
  if (setCells(ups)) { anchor = { r: act.r, c: act.c }; const er = act.r + grid.length - 1, ec = act.c + grid[0].length - 1; sel = { r1: act.r, c1: act.c, r2: Math.max(er, sel.r2), c2: Math.max(ec, sel.c2) }; paintSelection(); }
}
function clearSel() {
  const ups = []; for (let r = sel.r1; r <= sel.r2; r++) for (let c = sel.c1; c <= sel.c2; c++) { const cell = ws().findCell(r, c); if (cell && cell.value != null) ups.push({ r, c, value: null }); }
  if (ups.length) setCells(ups);
}

/* ---------- checkbox / dropdown / bold ---------- */
function selCells() { const out = []; for (let r = sel.r1; r <= sel.r2; r++) for (let c = sel.c1; c <= sel.c2; c++) out.push([r, c]); return out; }
function makeCheckboxes() {
  const sh = ws(), cells = selCells(); if (cells.length > 5000) { toast("Select fewer cells (up to 5,000)."); return; }
  pushCells(cells);
  for (const [r, c] of cells) { const cell = sh.getCell(r, c); const cur = String(plainText(cell.value) ?? ""); cell.dataValidation = { type: "list", allowBlank: true, formulae: [`"${CHECK_OFF},${CHECK_ON}"`] }; if (cur !== CHECK_ON) cell.value = CHECK_OFF; cell.alignment = Object.assign({}, cell.alignment, { horizontal: "center" }); }
  recalc(); markDirty(); render(); toast("Click a box to tick it. COUNTIF(range,\"☑\") counts ticked boxes.", 4200);
}
function openListPanel() {
  const cell = ws().findCell(act.r, act.c); const opts = cell ? listOptions(cell) : null;
  $("listInput").value = opts && !isCheckList(opts) ? opts.join(", ") : ""; $("listPanel").hidden = false; $("listInput").focus();
}
function applyList(remove) {
  const sh = ws(), cells = selCells(); if (cells.length > 5000) { toast("Select fewer cells (up to 5,000)."); return; }
  const opts = $("listInput").value.split(",").map(s => s.trim()).filter(Boolean);
  if (!remove && !opts.length) { toast("Type at least one option."); return; }
  if (!remove && opts.join(",").length > 250) { toast("Excel limits typed dropdown lists to 255 characters."); return; }
  pushCells(cells);
  for (const [r, c] of cells) { const cell = sh.getCell(r, c); if (remove) setDv(sh, cell, null); else cell.dataValidation = { type: "list", allowBlank: true, formulae: ['"' + opts.join(",") + '"'] }; }
  $("listPanel").hidden = true; markDirty(); render(); $("gridWrap").focus({ preventScroll: true });
}
function toggleBold() {
  const sh = ws(), cells = selCells(); if (cells.length > 20000) return;
  const first = sh.findCell(act.r, act.c); const on = !(first && first.font && first.font.bold);
  pushCells(cells);
  for (const [r, c] of cells) { const cell = sh.getCell(r, c); cell.font = Object.assign({}, cell.font, { bold: on }); }
  markDirty(); render();
}

/* ---------- open / save ---------- */
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const first = text.split(/\r?\n/, 1)[0];
  const delim = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"' && cur === "") { q = true; continue; }
    if (ch === delim) { row.push(cur); cur = ""; continue; }
    if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; continue; }
    cur += ch;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function csvToWorkbook(text, name) {
  const book = new ExcelJS.Workbook(); const sh = book.addWorksheet(name.slice(0, 31).replace(/[\\/?*[\]:]/g, "") || "Sheet1");
  const rows = parseCSV(text); let maxLen = [];
  rows.forEach((row, i) => row.forEach((t, j) => {
    if (t === "") return;
    const cell = sh.getCell(i + 1, j + 1);
    if (t.startsWith("=") && t.length > 1) { cell.value = { formula: t.slice(1), result: "" }; }
    else { const p = parseInput(t, null); cell.value = p.error ? t : p.value; if (p.fmt) cell.numFmt = p.fmt; }
    maxLen[j] = Math.max(maxLen[j] || 0, Math.min(t.length, 60));
  }));
  maxLen.forEach((l, j) => { sh.getColumn(j + 1).width = Math.max(8, Math.min(l + 2, 50)); });
  if (rows.length) sh.getRow(1).font = { bold: true };
  return book;
}
const JSZIP_SRC = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
const SHEETJS_SRC = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
const scriptCache = {};
function loadScript(src) {
  return scriptCache[src] || (scriptCache[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => { delete scriptCache[src]; rej(new Error("Couldn't load " + src)); }; document.head.appendChild(s); }));
}
async function stripTables(buf) {
  await loadScript(JSZIP_SRC);
  const z = await JSZip.loadAsync(buf); let found = false;
  for (const n of Object.keys(z.files)) {
    if (/^xl\/(tables|pivotTables|pivotCache|slicers|slicerCaches|timelines|timelineCaches)\//.test(n)) { z.remove(n); found = true; continue; }
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(n)) { const t = await z.file(n).async("string"); z.file(n, t.replace(/<tableParts[\s\S]*?<\/tableParts>|<tableParts[^>]*\/>/g, "")); }
    else if (/\.rels$/.test(n)) { const t = await z.file(n).async("string"); z.file(n, t.replace(/<Relationship[^>]*\/(table|pivotTable|pivotCacheDefinition|slicer|slicerCache|timeline|timelineCache)"[^>]*\/>/g, "")); }
    else if (n === "[Content_Types].xml") { const t = await z.file(n).async("string"); z.file(n, t.replace(/<Override[^>]*(tables|pivotTables|pivotCache|slicers|slicerCaches|timelines|timelineCaches)\/[^>]*\/>/g, "")); }
    else if (n === "xl/workbook.xml") { const t = await z.file(n).async("string"); z.file(n, t.replace(/<pivotCaches[\s\S]*?<\/pivotCaches>/g, "").replace(/<extLst>[\s\S]*?<\/extLst>/g, "")); }
  }
  return { buf: await z.generateAsync({ type: "arraybuffer" }), found };
}
function fromSheetJS(x) {
  const book = new ExcelJS.Workbook();
  for (const name of x.SheetNames) {
    const s = x.Sheets[name]; const sh = book.addWorksheet(name.slice(0, 31));
    for (const a of Object.keys(s)) {
      if (a[0] === "!") continue; const c = s[a]; const cell = sh.getCell(a);
      let v = c.t === "d" ? new Date(c.v) : c.t === "e" ? { error: c.w || "#N/A" } : c.t === "z" ? null : c.v;
      if (c.f) cell.value = { formula: c.f, result: v && v.error ? v : v }; else cell.value = v;
      if (c.z && c.z !== "General") cell.numFmt = String(c.z);
      if (c.l && c.l.Target && typeof v === "string") cell.value = { text: v, hyperlink: c.l.Target };
    }
    (s["!cols"] || []).forEach((col, i) => { if (col && (col.wch || col.wpx)) sh.getColumn(i + 1).width = col.wch || col.wpx / 7; });
    (s["!merges"] || []).forEach(m => { try { sh.mergeCells(m.s.r + 1, m.s.c + 1, m.e.r + 1, m.e.c + 1); } catch (e) {} });
  }
  if (!book.worksheets.length) book.addWorksheet("Sheet1");
  return book;
}
async function readWorkbook(buf, ext) {
  if (ext !== "xls") {
    try { const b = new ExcelJS.Workbook(); await b.xlsx.load(buf); return { book: b }; } catch (e) { console.warn("Full read failed", e); }
    try { const st = await stripTables(buf); const b = new ExcelJS.Workbook(); await b.xlsx.load(st.buf); return { book: b, note: "This file uses Excel tables or pivot tables. Their data, colors and formulas are all here, but the table's automatic banded styling and filter buttons can't be shown or kept when you save." }; } catch (e) { console.warn("Table-free read failed", e); }
  }
  await loadScript(SHEETJS_SRC);
  const x = XLSX.read(buf, { type: "array", cellFormula: true, cellNF: true, cellDates: true });
  return { book: fromSheetJS(x), note: ext === "xls" ? "Opened an older .xls file. Values and formulas are here, but its colors and fonts couldn't be read. Saving keeps it as .xlsx." : "This file could only be opened in basic mode. All values and formulas are here, but its colors and fonts couldn't be read." };
}
function showLoadNotice(msg, bad) { $("loadNoticeText").textContent = msg || ""; $("loadNotice").hidden = !msg; $("loadNotice").classList.toggle("bad", !!bad); }
async function openFile(file, opts = {}) {
  if (!file) return;
  const name = file.name, ext = (name.split(".").pop() || "").toLowerCase();
  if (!opts.force && dirty && !confirmLeave()) return;
  try {
    let book;
    let note = null;
    $("fileName").textContent = "Opening " + name + "…";
    if (ext === "csv" || ext === "tsv" || ext === "txt") book = csvToWorkbook(await file.text(), name.replace(/\.[^.]+$/, ""));
    else { const res = await readWorkbook(await file.arrayBuffer(), ext); book = res.book; note = res.note; }
    if (!book.worksheets.length) book.addWorksheet("Sheet1");
    wb = book; themePalette = null; flattenShared(); readFooters(); wb.worksheets.forEach(expandValidations);
    showLoadNotice(note, false);
    fileBase = name.replace(/\.[^.]+$/, ""); isExample = false; dirty = !!opts.imported; undoStack = []; redoStack = [];
    sheetIdx = Math.max(0, wb.worksheets.findIndex(s => s.state !== "hidden"));
    const sh = ws(); const v = (sh.views || [])[0];
    const startCell = v && v.activeCell && CELLRE.exec(v.activeCell);
    act = anchor = startCell ? { r: +startCell[2], c: colNum(startCell[1]) } : { r: 1, c: 1 }; sel = { r1: act.r, c1: act.c, r2: act.r, c2: act.c };
    $("gridWrap").scrollTop = 0; $("gridWrap").scrollLeft = 0;
    render(); $("gridWrap").focus({ preventScroll: true });
    if (window.cbSheetOpened) window.cbSheetOpened({ name, imported: !!opts.imported });
    toast(`Opened ${name}`);
  } catch (e) { console.error(e); if (wb) updateFileLabel(); showLoadNotice(`Couldn't open ${name}. It may be password-protected or damaged.`, true); }
}
let leaveArmed = false;
function confirmLeave() {
  if (leaveArmed) { leaveArmed = false; return true; }
  leaveArmed = true; setTimeout(() => leaveArmed = false, 6000);
  toast("You have unsaved changes. Save first, or try again to discard them.", 5500);
  return false;
}
function sheetToCSV(sh) {
  const { maxR, maxC } = usedExtent(sh); const lines = [];
  for (let r = 1; r <= maxR; r++) {
    const row = [];
    for (let c = 1; c <= maxC; c++) {
      const cell = sh.findCell(r, c); let v = cell ? cell.value : null; if (isFormulaVal(v)) v = v.result;
      let t;
      if (v == null) t = ""; else if (v instanceof Date) t = v.toISOString().slice(0, 10); else if (typeof v === "number") t = String(Number(v.toPrecision(15)));
      else if (typeof v === "object") t = v.error ? v.error : String(plainText(v)); else t = String(v);
      row.push(/[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t);
    }
    lines.push(row.join(","));
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}
async function toXlsxBlob() {
  commitEdit(); recalc();
  wb.calcProperties = Object.assign({}, wb.calcProperties, { fullCalcOnLoad: true });
  writeFooters(); const b = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); try { wb.definedNames.removeAllNames("TablaFooter"); } catch (e) {}
  return b;
}
async function save(kind) {
  commitEdit();
  try {
    let filename, data;
    if (kind === "xlsx") { data = await toXlsxBlob(); filename = fileBase + ".xlsx"; }
    else { data = sheetToCSV(ws()); filename = (wb.worksheets.length > 1 ? fileBase + " - " + ws().name : fileBase) + ".csv"; }
    await downloads.save({ filename, data });
    toast("Downloaded " + filename);
  } catch (e) { console.error(e); toast("Couldn't make the file. Try again.", 5000); }
}

/* ---------- merge ---------- */
function mergesTouching(sh, r1, c1, r2, c2) {
  return (sh.model.merges || []).filter(m => { const [a, b] = m.split(":"); const ma = CELLRE.exec(a), mb = CELLRE.exec(b); return !(+mb[2] < r1 || +ma[2] > r2 || colNum(mb[1]) < c1 || colNum(ma[1]) > c2); });
}
async function mergeSel() {
  commitEdit(); const sh = ws();
  let { r1, c1, r2, c2 } = sel;
  if (r1 === r2 && c1 === c2) { toast("Select two or more cells to merge (drag, or Shift+click)."); return; }
  if ((r2 - r1 + 1) * (c2 - c1 + 1) > 5000) { toast("That selection is too large to merge."); return; }
  for (let changed = true; changed;) { changed = false; for (const m of mergesTouching(sh, r1, c1, r2, c2)) { const [a, b] = m.split(":"); const ma = CELLRE.exec(a), mb = CELLRE.exec(b); const nr1 = Math.min(r1, +ma[2]), nc1 = Math.min(c1, colNum(ma[1])), nr2 = Math.max(r2, +mb[2]), nc2 = Math.max(c2, colNum(mb[1])); if (nr1 !== r1 || nc1 !== c1 || nr2 !== r2 || nc2 !== c2) { r1 = nr1; c1 = nc1; r2 = nr2; c2 = nc2; changed = true; } } }
  let filled = 0, firstVal = null, firstAt = null;
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const cell = sh.findCell(r, c); if (cell && cell.value != null && cell.value !== "") { filled++; if (!firstAt) { firstAt = [r, c]; firstVal = cell.value; } } }
  await pushSnapshot("merge");
  for (const m of mergesTouching(sh, r1, c1, r2, c2)) try { sh.unMergeCells(m); } catch (e) {}
  const top = sh.getCell(r1, c1);
  if (firstAt && (firstAt[0] !== r1 || firstAt[1] !== c1)) top.value = cloneVal(firstVal);
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) { const cell = sh.findCell(r, c); if (cell) cell.value = null; }
  sh.mergeCells(r1, c1, r2, c2);
  top.alignment = Object.assign({}, top.alignment, { horizontal: "center", vertical: "middle", wrapText: true });
  recalc(); markDirty(); anchor = { r: r1, c: c1 }; act = { r: r1, c: c1 }; sel = { r1, c1, r2, c2 }; render();
  toast(filled > 1 ? "Merged. Only the first value was kept (Undo brings the others back)." : "Merged");
}
async function unmergeSel() {
  commitEdit(); const sh = ws(); const ms = mergesTouching(sh, sel.r1, sel.c1, sel.r2, sel.c2);
  if (!ms.length) { toast("There are no merged cells in the selection."); return; }
  await pushSnapshot("unmerge");
  for (const m of ms) try { sh.unMergeCells(m); } catch (e) {}
  markDirty(); render(); toast(ms.length === 1 ? "Unmerged" : `Unmerged ${ms.length} areas`);
}

/* ---------- styles: copy / paste / clear ---------- */
let styleClip = null;
function copyStyle() {
  const sh = ws(); const rows = [];
  const h = Math.min(sel.r2 - sel.r1 + 1, 200), w = Math.min(sel.c2 - sel.c1 + 1, 100);
  for (let i = 0; i < h; i++) { const row = []; for (let j = 0; j < w; j++) { const cell = sh.findCell(sel.r1 + i, sel.c1 + j); row.push(cell ? JSON.parse(JSON.stringify(cell.style || {})) : {}); } rows.push(row); }
  styleClip = { rows, h, w };
  toast(h * w > 1 ? `Style copied from ${h * w} cells. Select where it goes, then right-click › Paste style.` : "Style copied. Select cells, then right-click › Paste style.", 3500);
}
function pasteStyle() {
  if (!styleClip) { toast("Copy a style first: right-click a cell › Copy style."); return; }
  const sh = ws(); const { rows, h, w } = styleClip;
  let r1 = sel.r1, c1 = sel.c1, r2 = sel.r2, c2 = sel.c2;
  if (r1 === r2 && c1 === c2) { r2 = r1 + h - 1; c2 = c1 + w - 1; }
  if ((r2 - r1 + 1) * (c2 - c1 + 1) > 20000) { toast("Select fewer cells (up to 20,000)."); return; }
  const cells = []; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) cells.push([r, c]);
  pushCells(cells);
  for (const [r, c] of cells) sh.getCell(r, c).style = JSON.parse(JSON.stringify(rows[(r - r1) % h][(c - c1) % w]));
  markDirty(); anchor = { r: r1, c: c1 }; act = { r: r1, c: c1 }; sel = { r1, c1, r2, c2 }; render(); toast("Style pasted");
}
function clearFormatting() {
  const sh = ws(), cells = selCells(); if (cells.length > 20000) return;
  pushCells(cells); for (const [r, c] of cells) { const cell = sh.findCell(r, c); if (cell) cell.style = {}; }
  markDirty(); render();
}

/* ---------- right-click menu ---------- */
const isMac = /Mac|iPhone|iPad/.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.userAgent);
const K = k => (isMac ? "⌘" : "Ctrl+") + k;
function openCtx(x, y) {
  const sh = ws(); const multi = sel.r1 !== sel.r2 || sel.c1 !== sel.c2;
  const inMerge = mergesTouching(sh, sel.r1, sel.c1, sel.r2, sel.c2).length > 0;
  const nR = sel.r2 - sel.r1 + 1, nC = sel.c2 - sel.c1 + 1;
  const items = [
    ["Cut", K("X"), () => copySel(true)],
    ["Copy", K("C"), () => copySel(false)],
    ["Paste", K("V"), () => { if (clip) pasteText(clip.tsv); else toast("To paste from another app, press " + K("V") + "."); }],
    "-",
    ["Copy style", "", copyStyle],
    [styleClip ? `Paste style${styleClip.h * styleClip.w > 1 ? ` (${styleClip.h}×${styleClip.w})` : ""}` : "Paste style", "", pasteStyle, !styleClip],
    ["Clear formatting", "", clearFormatting],
    "-",
    ["Merge cells", "", mergeSel, !multi],
    ["Unmerge cells", "", unmergeSel, !inMerge],
    ["Make checkboxes", "", makeCheckboxes],
    ["Add dropdown…", "", openListPanel],
    "-",
    ["Insert row above", "", () => insertRow(sel.r1)],
    ["Insert row below", "", () => insertRow(sel.r2 + 1)],
    [nR > 1 ? `Delete ${nR} rows` : "Delete row", "", () => $("rowDel").click()],
    ["Insert column left", "", () => insertCol(sel.c1)],
    ["Insert column right", "", () => insertCol(sel.c2 + 1)],
    [nC > 1 ? `Delete ${nC} columns` : "Delete column", "", () => $("colDel").click()],
    "-",
    ["Freeze header to here", "", () => $("frzRows").click()],
    [nR > 1 ? "Pin as footer rows" : "Pin as footer row", "", setFooter],
    ["Clear contents", "Del", clearSel],
  ];
  const m = $("ctx");
  m.innerHTML = items.map((it, i) => it === "-" ? "<hr>" : `<button role="menuitem" data-i="${i}"${it[3] ? " disabled" : ""}><span>${esc(it[0])}</span>${it[1] ? `<kbd>${esc(it[1])}</kbd>` : ""}</button>`).join("");
  m.hidden = false;
  const vw = window.innerWidth, vh = window.innerHeight, r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, vw - r.width - 8)) + "px";
  m.style.top = Math.max(8, Math.min(y, vh - r.height - 8)) + "px";
  m.onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; closeCtx(); items[+b.dataset.i][2](); };
  const first = m.querySelector("button:not(:disabled)"); first && first.focus({ preventScroll: true });
}
function closeCtx() { if (!$("ctx").hidden) { $("ctx").hidden = true; $("gridWrap").focus({ preventScroll: true }); } }
$("ctx").addEventListener("keydown", e => {
  const btns = [...$("ctx").querySelectorAll("button:not(:disabled)")]; const i = btns.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); closeCtx(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
});
$("gridWrap").addEventListener("contextmenu", e => {
  const td = e.target.closest("td"), th = e.target.closest("th");
  if (!td && !th) return;
  e.preventDefault(); if (editing) commitEdit();
  if (td) { const r = +td.dataset.r, c = +td.dataset.c; if (r < sel.r1 || r > sel.r2 || c < sel.c1 || c > sel.c2) setActive(r, c); }
  openCtx(e.clientX, e.clientY);
});
document.addEventListener("mousedown", e => { if (!e.target.closest("#ctx")) $("ctx").hidden = true; }, true);
window.addEventListener("blur", () => { $("ctx").hidden = true; });
$("gridWrap").addEventListener("scroll", () => { $("ctx").hidden = true; });

/* ---------- PDF ---------- */
const JSPDF_SRC = "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js";
const AUTOTABLE_SRC = "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js";
const PDF_MAP = { "‘": "'", "’": "'", "“": '"', "”": '"', "″": '"', "′": "'", "–": "-", "—": "-", "…": "...", "•": "-", "€": "EUR ", "→": "->", "✓": "x", "✔": "x" };
const pdfText = t => String(t).replace(/[^\x00-\xff]/g, ch => PDF_MAP[ch] !== undefined ? PDF_MAP[ch] : "?");
const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function buildPdfSheet(sh, opts) {
  const { maxR, maxC } = usedExtent(sh);
  if (!maxR || !maxC) return null;
  const { master, covered } = mergeMap(sh);
  const hdrN = Math.min(frozenRows(sh), maxR);
  const f = footerOf(sh); const foot = f && f.r1 > hdrN && f.r1 <= maxR ? f : null;
  const isEmpty = r => {
    for (let c = 1; c <= maxC; c++) { const k = r + "," + c; if (covered.has(k)) continue; const m = master.get(k); if (m && m.rs > 1) return false; const t = displayOf(sh.findCell(r, c)).text; if (t !== "" && t !== CHECK_OFF && t !== CHECK_ON) return false; }
    return true;
  };
  const keep = r => !(opts.skip && r > hdrN && !(foot && r >= foot.r1 && r <= foot.r2) && isEmpty(r));
  const kept = new Set(); for (let r = 1; r <= maxR; r++) if (keep(r)) kept.add(r);
  const buildRow = r => {
    const out = [];
    for (let c = 1; c <= maxC; c++) {
      const k = r + "," + c; if (covered.has(k)) continue;
      const m = master.get(k); const cell = sh.findCell(r, c); const d = displayOf(cell);
      const st = { textColor: [27, 34, 48], fontStyle: "normal", halign: d.kind === "num" ? "right" : (d.kind === "check" || d.kind === "bool") ? "center" : "left", valign: "middle", fontSize: 8.5, overflow: d.kind === "link" ? "ellipsize" : "linebreak" };
      let fillHex = null;
      if (cell) {
        const fill = cell.fill; if (fill && fill.type === "pattern" && fill.pattern === "solid") fillHex = argbToCss(fill.fgColor);
        if (fillHex) st.fillColor = hexRgb(fillHex);
        const font = cell.font || {};
        if (font.bold && font.italic) st.fontStyle = "bolditalic"; else if (font.bold) st.fontStyle = "bold"; else if (font.italic) st.fontStyle = "italic";
        if (font.size) st.fontSize = Math.max(6.5, Math.min(font.size * 0.8, 20));
        let fc = argbToCss(font.color); const ground = fillHex || "#ffffff";
        if (fc && contrast(fc, ground) < 2.6) fc = null;
        if (fc) st.textColor = hexRgb(fc); else if (fillHex && lum(fillHex) <= .35) st.textColor = [244, 245, 247];
        const al = cell.alignment || {};
        if (al.horizontal === "center" || al.horizontal === "centerContinuous") st.halign = "center"; else if (al.horizontal === "right") st.halign = "right"; else if (al.horizontal === "left") st.halign = "left";
        if (al.vertical === "top") st.valign = "top"; else if (al.vertical === "bottom") st.valign = "bottom";
      }
      const o = { content: d.kind === "check" ? "" : pdfText(d.text), styles: st };
      if (d.kind === "check") o._check = d.text === CHECK_ON;
      if (d.kind === "link") o._link = d.href;
      if (m) { if (m.cs > 1) o.colSpan = Math.min(m.cs, maxC - c + 1); let rs = 0; for (let x = r; x <= m.r2; x++) if (kept.has(x)) rs++; if (rs > 1) o.rowSpan = rs; }
      out.push(o);
    }
    return out;
  };
  const head = [], body = [], footRows = [];
  for (let r = 1; r <= maxR; r++) {
    if (!kept.has(r)) continue;
    const row = buildRow(r);
    if (r <= hdrN && opts.repeat) head.push(row);
    else if (foot && r >= foot.r1 && r <= foot.r2) footRows.push(row);
    else body.push(row);
  }
  const widths = []; for (let c = 1; c <= maxC; c++) widths.push(colWidthPx(sh, c));
  return { head, body, foot: footRows, widths };
}
async function exportPdf() {
  commitEdit();
  const opts = { paper: $("pdfPaper").value, orient: $("pdfOrient").value, all: $("pdfSheets").value === "all", skip: $("pdfSkip").checked, repeat: $("pdfRepeat").checked };
  $("pdfGo").disabled = true; $("pdfGo").textContent = "Building…";
  try {
    await loadScript(JSPDF_SRC); await loadScript(AUTOTABLE_SRC);
    const { jsPDF } = window.jspdf;
    recalc();
    const sheets = (opts.all ? wb.worksheets.filter(s => s.state !== "hidden") : [ws()]).map(sh => ({ sh, t: buildPdfSheet(sh, opts) })).filter(x => x.t);
    if (!sheets.length) { toast("There's nothing on this sheet to export."); return; }
    let doc = null;
    for (const { sh, t } of sheets) {
      const totalPx = t.widths.reduce((a, b) => a + b, 0);
      const orient = opts.orient === "auto" ? (totalPx > 760 ? "l" : "p") : opts.orient;
      if (!doc) doc = new jsPDF({ orientation: orient, unit: "pt", format: opts.paper });
      else doc.addPage(opts.paper, orient);
      const pageW = doc.internal.pageSize.getWidth(), margin = 30, avail = pageW - margin * 2;
      const scale = avail / totalPx;
      const columnStyles = {}; t.widths.forEach((w, i) => columnStyles[i] = { cellWidth: w * scale });
      const startPage = doc.internal.getNumberOfPages();
      doc.autoTable({
        head: t.head, body: t.body, foot: t.foot,
        theme: "plain", startY: margin, margin: { top: margin, left: margin, right: margin, bottom: margin + 10 },
        showHead: opts.repeat ? "everyPage" : "firstPage", showFoot: "lastPage",
        tableWidth: avail, columnStyles,
        styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }, lineColor: [215, 219, 226], lineWidth: 0.4, textColor: [27, 34, 48], minCellHeight: 14 },
        headStyles: { fontStyle: "normal" }, footStyles: { fontStyle: "normal" },
        didDrawCell: data => {
          const raw = data.cell.raw; if (!raw || typeof raw !== "object") return;
          const { x, y, width: w, height: h } = data.cell;
          if (raw._check !== undefined) {
            const sz = 8, bx = x + w / 2 - sz / 2, by = y + h / 2 - sz / 2;
            const col = raw.styles.textColor || [27, 34, 48];
            doc.setDrawColor(...col); doc.setLineWidth(0.8); doc.rect(bx, by, sz, sz);
            if (raw._check) { doc.setLineWidth(1.3); doc.line(bx + 1.8, by + 4.3, bx + 3.4, by + 6.2); doc.line(bx + 3.4, by + 6.2, bx + 6.6, by + 1.9); }
          }
          if (raw._link) doc.link(x, y, w, h, { url: raw._link });
        },
      });
      const endPage = doc.internal.getNumberOfPages();
      for (let pg = startPage; pg <= endPage; pg++) {
        doc.setPage(pg); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(120, 128, 140);
        const ph = doc.internal.pageSize.getHeight();
        doc.text(pdfText(sh.name), margin, ph - 16);
        doc.text(`Page ${pg - startPage + 1} of ${endPage - startPage + 1}`, pageW - margin, ph - 16, { align: "right" });
      }
    }
    const name = (!opts.all && wb.worksheets.length > 1 ? fileBase + " - " + ws().name : fileBase) + ".pdf";
    await downloads.save({ filename: name, data: doc.output("blob") });
    $("pdfPanel").hidden = true; toast("Downloaded " + name);
  } catch (e) { console.error(e); toast("Couldn't build the PDF. Check your connection and try again.", 5000); }
  finally { $("pdfGo").disabled = false; $("pdfGo").textContent = "Download PDF"; }
}

/* ---------- events ---------- */
const wrap = $("gridWrap");
let dragging = false;
wrap.addEventListener("mousedown", e => {
  if (e.target.closest("#editor") || e.target.closest("#ddMenu")) return;
  $("ddMenu").hidden = true;
  const td = e.target.closest("td"), th = e.target.closest("th");
  if (editing) commitEdit();
  if (td) {
    if (e.target.closest("a") && (e.metaKey || e.ctrlKey)) return;
    const r = +td.dataset.r, c = +td.dataset.c;
    if (e.button === 2) { if (r < sel.r1 || r > sel.r2 || c < sel.c1 || c > sel.c2) setActive(r, c); e.preventDefault(); return; }
    if (e.target.closest("[data-toggle]") && !e.shiftKey) { setActive(r, c); toggleCheck(r, c); e.preventDefault(); return; }
    setActive(r, c, e.shiftKey); dragging = true; e.preventDefault(); wrap.focus({ preventScroll: true });
  } else if (th) {
    e.preventDefault(); wrap.focus({ preventScroll: true });
    if (th.dataset.all) { anchor = { r: 1, c: 1 }; act = { r: 1, c: 1 }; sel = { r1: 1, c1: 1, r2: view.rows, c2: view.cols }; paintSelection(); return; }
    if (th.dataset.col) { const c = +th.dataset.col; if (e.shiftKey) { sel = { r1: 1, r2: view.rows, c1: Math.min(anchor.c, c), c2: Math.max(anchor.c, c) }; } else { anchor = { r: 1, c }; act = { r: 1, c }; sel = { r1: 1, c1: c, r2: view.rows, c2: c }; } paintSelection(); }
    if (th.dataset.row) { const r = +th.dataset.row; if (e.shiftKey) { sel = { c1: 1, c2: view.cols, r1: Math.min(anchor.r, r), r2: Math.max(anchor.r, r) }; } else { anchor = { r, c: 1 }; act = { r, c: 1 }; sel = { r1: r, c1: 1, r2: r, c2: view.cols }; } paintSelection(); }
  }
});
wrap.addEventListener("mouseover", e => { if (!dragging) return; const td = e.target.closest("td"); if (!td) return; const r = +td.dataset.r, c = +td.dataset.c; if (r === act.r && c === act.c) return; act = { r, c }; sel = { r1: Math.min(anchor.r, r), c1: Math.min(anchor.c, c), r2: Math.max(anchor.r, r), c2: Math.max(anchor.c, c) }; paintSelection(); });
window.addEventListener("mouseup", () => dragging = false);
wrap.addEventListener("click", e => { const a = e.target.closest("a"); if (a && !(e.metaKey || e.ctrlKey)) e.preventDefault(); });
wrap.addEventListener("dblclick", e => { const td = e.target.closest("td"); if (!td || e.target.closest("[data-toggle]")) return; startEdit(undefined, "dbl"); });

wrap.addEventListener("keydown", e => {
  if (e.target !== wrap) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key;
  if (!$("ddMenu").hidden) { if (k === "Escape") { $("ddMenu").hidden = true; e.preventDefault(); } return; }
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (moves[k]) {
    e.preventDefault(); let [dr, dc] = moves[k];
    if (mod) {
      const { maxR, maxC } = usedExtent(ws());
      let r = act.r, c = act.c;
      if (dr) r = dr > 0 ? Math.max(maxR, 1) : 1; if (dc) c = dc > 0 ? Math.max(maxC, 1) : 1;
      setActive(r, c, e.shiftKey); return;
    }
    setActive(act.r + dr, act.c + dc, e.shiftKey); return;
  }
  if (k === "Enter") { e.preventDefault(); if (e.shiftKey) setActive(act.r - 1, act.c); else startEdit(undefined, "key"); return; }
  if (k === "Tab") { e.preventDefault(); setActive(act.r, act.c + (e.shiftKey ? -1 : 1)); return; }
  if (k === "F2") { e.preventDefault(); startEdit(undefined, "key"); return; }
  if (k === "ContextMenu" || (k === "F10" && e.shiftKey)) { e.preventDefault(); const td = tdAt(act.r, act.c) || findMasterTd(act.r, act.c); const rc = td ? td.getBoundingClientRect() : { left: 80, bottom: 120 }; openCtx(rc.left + 8, rc.bottom); return; }
  if (k === "Delete" || k === "Backspace") { e.preventDefault(); clearSel(); return; }
  if (k === " " && !mod) { const cell = ws().findCell(act.r, act.c); const t = cell && displayOf(cell); if (t && t.kind === "check") { e.preventDefault(); toggleCheck(act.r, act.c); return; } }
  if (mod && k.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? undoRedo(redoStack, undoStack) : undoRedo(undoStack, redoStack); return; }
  if (mod && k.toLowerCase() === "y") { e.preventDefault(); undoRedo(redoStack, undoStack); return; }
  if (mod && k.toLowerCase() === "c") { e.preventDefault(); copySel(false); return; }
  if (mod && k.toLowerCase() === "x") { e.preventDefault(); copySel(true); return; }
  if (mod && k.toLowerCase() === "b") { e.preventDefault(); toggleBold(); return; }
  if (mod && k.toLowerCase() === "a") { e.preventDefault(); anchor = { r: 1, c: 1 }; sel = { r1: 1, c1: 1, r2: view.rows, c2: view.cols }; paintSelection(); return; }
  if (mod && k.toLowerCase() === "d") { e.preventDefault(); fillDown(); return; }
  if (!mod && !e.altKey && k.length === 1) {
    const cell = ws().findCell(act.r, act.c); const opts = cell ? listOptions(cell) : null;
    if (opts && isCheckList(opts)) { e.preventDefault(); return; }
    e.preventDefault(); startEdit(k, "type");
  }
});
function fillDown() {
  if (sel.r1 === sel.r2) return; const sh = ws(), ups = [];
  for (let c = sel.c1; c <= sel.c2; c++) { const t = editTextOf(sh.findCell(sel.r1, c)); for (let r = sel.r1 + 1; r <= sel.r2; r++) ups.push({ r, c, text: t.startsWith("=") ? "=" + shiftRel(t.slice(1), r - sel.r1, 0) : t }); }
  setCells(ups);
}
document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (window.cbSheetSave) window.cbSheetSave(); else save("xlsx"); } });
document.addEventListener("paste", e => {
  if (document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
  const t = e.clipboardData && e.clipboardData.getData("text/plain"); if (t == null) return;
  e.preventDefault(); pasteText(t);
});

const ed = $("editor");
ed.addEventListener("keydown", e => {
  e.stopPropagation();
  if (e.key === "Enter") { e.preventDefault(); commitEdit(e.shiftKey ? [-1, 0] : [1, 0]); }
  else if (e.key === "Tab") { e.preventDefault(); commitEdit(e.shiftKey ? [0, -1] : [0, 1]); }
  else if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
  else if (editing && editing.via === "type" && (e.key === "ArrowDown" || e.key === "ArrowUp") && !ed.value.startsWith("=")) { e.preventDefault(); commitEdit(e.key === "ArrowDown" ? [1, 0] : [-1, 0]); }
});
ed.addEventListener("input", () => { $("fxInput").value = ed.value; });
ed.addEventListener("blur", () => { setTimeout(() => { if (editing && document.activeElement !== ed && document.activeElement !== $("fxInput")) commitEdit(); }, 0); });

const fx = $("fxInput");
fx.addEventListener("focus", () => { if (!editing) { const cell = ws().findCell(act.r, act.c); fx.value = editTextOf(cell); editing = { r: act.r, c: act.c, via: "fx" }; ed.value = fx.value; } });
fx.addEventListener("input", () => { ed.value = fx.value; });
fx.addEventListener("keydown", e => {
  if (e.key === "Enter") { e.preventDefault(); ed.value = fx.value; commitEdit([1, 0]); }
  else if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
});
fx.addEventListener("blur", () => { setTimeout(() => { if (editing && editing.via === "fx" && document.activeElement !== ed) { ed.value = fx.value; commitEdit(); } }, 0); });

$("openLink").onclick = () => { const a = document.createElement("a"); a.href = $("openLink").dataset.href; a.target = "_blank"; a.rel = "noopener noreferrer"; document.body.appendChild(a); a.click(); a.remove(); };
$("loadNoticeClose").onclick = () => showLoadNotice(null);
$("btnOpen").onclick = () => $("fileInput").click();
$("fileInput").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) openFile(f, { imported: true }); };
$("btnXlsx").onclick = () => save("xlsx");
$("btnCsv").onclick = () => save("csv");
$("btnUndo").onclick = () => undoRedo(undoStack, redoStack);
$("btnRedo").onclick = () => undoRedo(redoStack, undoStack);
$("rowAbove").onclick = () => insertRow(sel.r1);
$("rowBelow").onclick = () => insertRow(sel.r2 + 1);
$("rowDel").onclick = () => deleteRows(sel.r1, Math.min(sel.r2, Math.max(usedExtent(ws()).maxR, sel.r1)));
$("colLeft").onclick = () => insertCol(sel.c1);
$("colRight").onclick = () => insertCol(sel.c2 + 1);
$("colDel").onclick = () => deleteCols(sel.c1, Math.min(sel.c2, Math.max(usedExtent(ws()).maxC, sel.c1)));
$("btnCheck").onclick = makeCheckboxes;
$("btnList").onclick = openListPanel;
$("btnBold").onclick = toggleBold;
$("btnClear").onclick = clearSel;
$("frzRows").onclick = () => setFreeze(act.r, frozenCols(ws()));
$("frzCols").onclick = () => setFreeze(frozenRows(ws()), act.c);
$("frzOff").onclick = () => setFreeze(0, 0);
$("frzFoot").onclick = setFooter;
$("btnMerge").onclick = mergeSel;
$("btnUnmerge").onclick = unmergeSel;
$("btnPdf").onclick = () => { $("pdfPanel").hidden = !$("pdfPanel").hidden; };
$("pdfGo").onclick = exportPdf;
$("pdfCancel").onclick = () => { $("pdfPanel").hidden = true; };
$("listApply").onclick = () => applyList(false);
$("listRemove").onclick = () => applyList(true);
$("listCancel").onclick = () => { $("listPanel").hidden = true; };
$("listInput").addEventListener("keydown", e => { if (e.key === "Enter") applyList(false); if (e.key === "Escape") $("listPanel").hidden = true; });
$("addSheet").onclick = addSheet;
$("delSheet").onclick = deleteSheet;
document.addEventListener("mousedown", e => { if (!e.target.closest("#ddMenu") && !$("ddMenu").hidden && !e.target.closest("#gridWrap")) $("ddMenu").hidden = true; });

let dragDepth = 0;
window.addEventListener("dragenter", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { dragDepth++; $("drop").hidden = false; e.preventDefault(); } });
window.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("drop").hidden = true; });
window.addEventListener("dragover", e => e.preventDefault());
window.addEventListener("drop", e => { e.preventDefault(); dragDepth = 0; $("drop").hidden = true; const f = e.dataTransfer.files[0]; if (f) openFile(f, { imported: true }); });
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => wb && render());
window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

/* ---------- boot: a blank workbook until the page opens one ---------- */
function newBook(name) {
  wb = new ExcelJS.Workbook(); wb.addWorksheet("Sheet1"); showLoadNotice(null); themePalette = null; fileBase = name || "Untitled"; isExample = false; dirty = false; undoStack = []; redoStack = []; sheetIdx = 0; act = anchor = { r: 1, c: 1 }; sel = { r1: 1, c1: 1, r2: 1, c2: 1 }; render(); wrap.focus({ preventScroll: true });
}
if (typeof ExcelJS === "undefined") $("fileName").textContent = "The spreadsheet engine didn't load. Check your connection and reload.";
else newBook("Untitled");
window.__tabla = { get wb() { return wb; }, get name() { return fileBase; }, setName(n) { fileBase = n; updateFileLabel(); }, isDirty: () => dirty, markClean() { dirty = false; updateFileLabel(); updateStatus(); }, markDirty, newBook, openFile, toXlsxBlob, recalc, render, setCells, sheetToCSV, toast };
})();
