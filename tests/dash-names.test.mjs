// The client dashboard once stopped loading over one undefined word in the greeting. The greeting is run here with a post on its way.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const src = fs.readFileSync(new URL('../calendar/dash.js', import.meta.url), 'utf8');
test('the greeting works with a post coming up', () => { const i = src.indexOf('${upcoming[0]?` <span>'); assert.ok(i > 0); const cond = src.slice(i).match(/\$\{(new Date\(due\(upcoming\[0\]\)\)<=[^?]+)\?/); assert.ok(cond, 'compares dates'); for (const [d, want] of [['2020-01-01T00:00:00Z', true], ['2090-01-01T00:00:00Z', false]]) assert.equal(new Function('upcoming', 'due', 'return ' + cond[1])([{ d }], (p) => p.d), want); });
