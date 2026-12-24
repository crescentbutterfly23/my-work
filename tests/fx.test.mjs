// The twenty touches (js/cb-fx.js): every one has its rules, and none of them can hide anything by itself.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const src = readFileSync(new URL('../js/cb-fx.js', import.meta.url), 'utf8'), window = { cbFxManual: true }; vm.runInNewContext(src, { window, document: { documentElement: { lang: 'en' } }, matchMedia: () => ({ matches: false }), console });
const F = window.cbFx;
test('twenty, each named, explained and styled', () => { assert.equal(F.list.length, 20); for (const x of F.list) { assert.ok(x.label && x.hint && F.css[x.id], x.id); if (x.asks) assert.ok(x.en && x.es, x.id); } });
test('a page without the script shows everything', () => { for (const [id, css] of Object.entries(F.css)) for (const [, sel, body] of css.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/opacity:0(?!\.)/.test(body)) assert.match(sel, /\.fx-/, id + ': ' + sel); });
test('the builder adds the script to pages that use one', () => assert.match(readFileSync(new URL('../desk/builder.html', import.meta.url), 'utf8'), /data-cb-fx=\/\.test\(h\)/));
