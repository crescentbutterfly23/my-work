/* Checks for the Video Academy: node scripts/test-academy.mjs   (made-up data only, no network, no database) */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../calendar/academy-core.js';
import { COURSES } from '../worker/academy-lessons.js';
import { readMetrics } from '../worker/academy.js';
const C = globalThis.AcademyCore, keys = (b) => b.map((x) => x.k).join();
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok  ' + name); };

ok('labelled script follows its labels', () => { const b = C.splitScript('Cue: Your candle tunnels?\nBut: It is the first burn.\nHook: Give it two hours.\nTakeaway: Save this.'); assert.equal(keys(b), 'cue,but,hook,takeaway'); assert.equal(b[1].link, 'But'); assert.equal(b[0].t, 0); assert.ok(b[1].t > 0); });
ok('Spanish labels work', () => assert.equal(keys(C.splitScript('Pista: Hola vela\nPero: Se hunde\nGancho: Dos horas\nCierre: Guarda esto')), 'cue,but,hook,takeaway'));
const plain = 'Your candle tunnels after two burns. We hear it every week. Most people blame the wax. But the first burn decides everything. Let it melt to the edge once. It takes about two hours. Save this for your next candle.';
ok('plain script finds the turn and the close', () => assert.equal(keys(C.splitScript(plain)), 'cue,intro,gap,but,hook,takeaway'));
ok('Spanish turn is found, "button" is not', () => { assert.ok(keys(C.splitScript('Tu vela se hunde. Pasa mucho. Pero la primera vez decide todo. Espera dos horas. Guarda esto.')).includes('but')); assert.ok(!keys(C.splitScript('One thing. Buttons are red. They shine. Follow us.')).includes('but')); });
ok('no words are lost', () => assert.equal(C.splitScript(plain).map((b) => b.text).join(' '), plain));
ok('empty and one-line scripts', () => { assert.deepEqual(C.splitScript('  \n '), []); assert.equal(keys(C.splitScript('Just this')), 'cue'); });
ok('times fit the real length', () => { const b = C.retime(C.splitScript(plain), 20); assert.ok(b.at(-1).t < 20 && b.at(-1).t > 12); });
ok('checks: missing But, greeting, complete', () => { assert.ok(C.checks([{ k: 'cue', t: 0, text: 'Hi everyone' }]).length >= 3); assert.deepEqual(C.checks(C.splitScript(plain).map((b, i) => ({ ...b, t: [0, 3, 5, 7, 10, 15][i] }))), []); });
ok('clock in and out', () => { assert.equal(C.parseClock('1:05'), 65); assert.equal(C.parseClock('7,5'), 7.5); assert.equal(C.parseClock('abc'), null); assert.equal(C.clock(65), '1:05'); assert.equal(C.clock(7.5), '0:07.5'); });
const beats = [{ k: 'cue', t: 0, text: 'a' }, { k: 'but', t: 5, text: 'b' }, { k: 'hook', t: 10, text: 'c' }];
ok('biggest drop lands in its beat', () => { const d = C.biggestDrop({ beats, drops: [{ t: 2, pct: 90 }, { t: 6, pct: 50 }, { t: 12, pct: 45 }] }); assert.equal(d.beat.k, 'but'); assert.equal(d.size, 40); });
ok('skip rate becomes the 3-second point', () => assert.deepEqual(C.points({ length: 20 }, { metrics: { skip: 40 } }).map((p) => [p.t, p.pct]), [[0, 100], [3, 60]]));
ok('taps without numbers: only a clear winner', () => { assert.equal(C.biggestDrop({ beats, drops: [{ t: 2 }, { t: 6 }] }), null); assert.equal(C.biggestDrop({ beats, drops: [{ t: 2 }, { t: 6 }, { t: 7 }] }).beat.k, 'but'); });
const M = (avg, length, extra) => C.measure({ length, beats, drops: [] }, { metrics: { avg, ...extra } });
ok('compare: share of the video beats raw seconds', () => { assert.equal(C.compare(M(8, 60), M(8, 12)).result, 'better'); assert.equal(C.compare(M(8, 20), M(8.2, 20)).result, 'same'); assert.equal(C.compare(M(8, 20), M(5, 20)).result, 'worse'); assert.equal(C.compare(M(8, null), M(10, 20)).by, 'avg'); assert.equal(C.compare(M(null, 20), M(5, 20)).result, 'waiting'); });
ok('Instagram numbers: names, units, missing is not zero', () => { const m = readMetrics([{ name: 'ig_reels_avg_watch_time', values: [{ value: 7421 }] }, { name: 'saved', values: [{ value: 0 }] }, { name: 'views', total_value: { value: 12 } }]); assert.deepEqual(m, { avg: 7.4, saves: 0, views: 12 }); assert.ok(!('shares' in m)); });
ok('7 courses, unique ids, both languages, all drafts, no emojis', () => { assert.equal(COURSES.length, 7); const ls = COURSES.flatMap((c) => c.lessons); assert.equal(new Set(ls.map((l) => l.id)).size, ls.length); for (const l of ls) { for (const k of ['title', 'body', 'practice']) for (const g of ['en', 'es']) assert.ok(l[k][g], l.id + ' ' + k + ' ' + g); assert.ok(!l.status); assert.ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify(l))); } });
ok('every change points at a real lesson', () => { const ids = COURSES.flatMap((c) => c.lessons.map((l) => l.id)); for (const c of C.CHANGES) assert.ok(ids.includes(c.lesson), c.k); });
ok('Spanish covers beats, changes, tips and warnings', () => {
  const D = {}; globalThis.window = { cbI18n: 1 }; new Function('cbI18n', readFileSync(new URL('../calendar/academy-es.js', import.meta.url), 'utf8'))({ add: (d) => Object.assign(D, d) });
  const src = readFileSync(new URL('../calendar/academy-core.js', import.meta.url), 'utf8');
  for (const s of [...C.BEATS.flatMap((b) => [b.n, b.tip, b.link]), ...C.CHANGES.map((c) => c.n), ...[...src.matchAll(/out\.push\('([^']+)'\)/g)].map((m) => m[1])]) assert.ok(D[s], 'missing Spanish: ' + s);
});
console.log(`\n${n} checks passed`);
