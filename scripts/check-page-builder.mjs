// Checks for the Page Builder's cover math and SVG text import. Run: node scripts/check-page-builder.mjs
import assert from 'node:assert/strict';
import '../js/cb-book.js';
import '../js/cb-svgtext.js';
const B = globalThis.cbBook, T = globalThis.cbSvgText; let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const near = (a, b, t = .011) => assert.ok(Math.abs(a - b) <= t, `${a} is not ${b}`);
const inch = (x) => x * 72;

ok('spine: 48 pages on 60 lb, 80 lb cover = 24 sheets x .0045 + 2 x .009 = 0.126 in', () => near(B.spine({ cal: .0045, ccal: .009 }, 48), inch(.126)));
ok('spine: 200 pages on 70 lb, 100 lb cover = 0.542 in', () => near(B.spine({ cal: .0052, ccal: .011 }, 200), inch(.542)));
ok('spine: odd page count rounds up to a whole sheet', () => assert.equal(B.spine({ cal: .0045, ccal: .009 }, 47), B.spine({ cal: .0045, ccal: .009 }, 48)));
ok('spine: cover on the same paper as the inside', () => near(B.spine({ cal: .005, ccal: -1 }, 100), inch(.26)));
ok('spine: every paper gets thicker with more pages', () => B.STOCKS.forEach(([, cal]) => assert.ok(B.spine({ cal, ccal: .009 }, 100) > B.spine({ cal, ccal: .009 }, 50))));
ok('stapled: never a spine, asks for a multiple of 4, warns when thick', () => { const c = B.check({ bind: 'saddle', cal: .006 }, 70); assert.equal(c.w, 0); assert.equal(c.design, false); assert.equal(c.needPages, 72); assert.equal(c.tooThickToStaple, true); assert.equal(B.check({ bind: 'saddle' }, 32).needPages, 0); });
ok('thin glued book: no spine design; very thin: do not glue', () => { const t = B.check({ cal: .0045, ccal: .009 }, 40), v = B.check({ cal: .0045, ccal: .009 }, 16); assert.equal(t.design, false); assert.equal(t.tooThinToGlue, false); assert.equal(v.tooThinToGlue, true); });
ok('fewest pages for a designed spine is the exact turning point', () => B.STOCKS.forEach(([, cal]) => { const cv = { cal, ccal: .009 }, p = B.pagesForDesign(cv); assert.equal(B.check(cv, p).design, true); assert.equal(B.check(cv, p - 2).design, false); }));
ok('spine changes: front moves, spine title stays centred, wrap stretches, back stays', () => {
  const W = 400, back = { x: 40, w: 100, h: 20 }, front = { x: 460, w: 100, h: 20 }, title = { x: 210, w: 400, h: 12, rot: 90 }, wrap = { x: -9, w: 838, h: 600 };
  B.shift([back, front, title, wrap], W, 20, 30); assert.equal(back.x, 40); assert.equal(front.x, 470); assert.equal(title.x + title.w / 2, W + 15); assert.deepEqual([wrap.x, wrap.w], [-9, 848]); });
ok('spine there and back again puts everything where it was', () => { const L = () => [{ x: 40, w: 100, h: 20 }, { x: 460, w: 100, h: 20 }, { x: 210, w: 400, h: 12, rot: 90, spine: 1 }, { x: -9, w: 838, h: 600 }], a = L(); B.shift(a, 400, 20, 0); B.shift(a, 400, 0, 20); assert.deepEqual(a, L()); });
ok('page size change keeps front, spine and back in place', () => { const f = { x: 420, w: 400, y: 0, h: 10 }, t = { x: 210, w: 400, h: 12, y: 0, rot: 90 }; B.rescale([f, t], 400, 20, .5, .5); assert.equal(f.x, 220); assert.equal(f.w, 200); assert.equal(t.x + t.w / 2, 210); });

const lines = (a, step = 14, x0 = 50, per = 5) => a.map((t, i) => ({ t, x0, x1: x0 + t.length * per, y0: 100 + i * step, y1: 112 + i * step }));
ok('text: wrapped lines become one paragraph', () => { const p = T.paragraph(lines(['The quick brown fox jumped over', 'the sleeping dog and then went', 'home for dinner.'])); assert.equal(p.text, 'The quick brown fox jumped over the sleeping dog and then went home for dinner.'); assert.equal(p.step, 14); });
ok('text: a short line ends its paragraph', () => assert.equal(T.paragraph(lines(['The quick brown fox jumped over', 'the dog.', 'Another paragraph starts right here'])).text, 'The quick brown fox jumped over the dog.\nAnother paragraph starts right here'));
ok('text: lists and short headline lines keep their breaks', () => { assert.equal(T.paragraph(lines(['- A long first item that fills it', '- Another long item that fills it'])).text.split('\n').length, 2); assert.equal(T.paragraph(lines(['Summer', 'Collection'])).text, 'Summer\nCollection'); });
ok('text: a gap between paragraphs becomes an empty line, and does not change the line spacing', () => { const L = lines(['The quick brown fox jumped over', 'the sleeping dog and then went', 'home for dinner with everybody', 'The next paragraph is also long']); L[3].y0 += 14; L[3].y1 += 14; const p = T.paragraph(L); assert.equal(p.step, 14); assert.equal(p.text.split('\n\n').length, 2); });
ok('text: justified', () => { const L = lines(['The quick brown fox jumped over', 'the sleeping dog and then went', 'home for dinner and dessert at', 'last.']); L.slice(0, 3).forEach((l) => { l.x1 = 205; }); assert.equal(T.paragraph(L).justify, true); });
ok('fonts: Illustrator names', () => { assert.deepEqual(T.font('"Montserrat-BoldItalic", Montserrat'), { family: 'Montserrat', weight: 700, italic: true }); assert.equal(T.font('PlayfairDisplay-Regular').family, 'Playfair Display'); assert.deepEqual(T.font('Inter, sans-serif'), { family: 'Inter' }); });
ok('photos: same name whatever the folder, case, accents or ending', () => { const k = T.nameKey('Cafe\u0301 Latte 01'); for (const u of ['../Links/caf%C3%A9-latte_01.JPG', 'file:///Users/a/Caf\u00e9 Latte 01.png', 'C:\\Links\\CAF\u00c9 LATTE 01.tif']) assert.equal(T.nameKey(u), k); assert.equal(T.nameKey('100% cotton.jpg'), '100cotton'); assert.notEqual(T.nameKey('logo.v2.png'), T.nameKey('logo.v3.png')); });
ok('photos: linked from a computer or already online', () => { for (const u of ['a.jpg', '../a.jpg', '/Users/x/a.jpg', 'file:///a.jpg']) assert.equal(T.isLinked(u), true); for (const u of ['data:image/png;base64,x', 'https://x.test/a.jpg', '/calendar/m/a.jpg', '#a']) assert.equal(T.isLinked(u), false); });
console.log(`${n} checks passed`);
