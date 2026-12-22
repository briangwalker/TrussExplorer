// TrussPencil (src/pencil.js; RMA-86, board TE-B-2009): where the pencil and pen strokes of a member go. Spec: ART-D6, UI-T8, UI-A17, CODE-F1, CODE-F5, CODE-N2.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'src', 'pencil.js');
const P = require(FILE);

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''}: ${a} is not ${b}`);
const US = [1, .27];   // drawing units per screen px
const MEMBERS = {
  level: { k: 4, x1: 0, y1: 50, x2: 40, y2: 50, w: 3 },
  upright: { k: 5, x1: 20, y1: 10, x2: 20, y2: 60, w: 2.2 },
  sloped: { k: 6, x1: 10, y1: 60, x2: 40, y2: 20, w: 4 },
  falling: { k: 7, x1: 10, y1: 20, x2: 40, y2: 60, w: 4 },
};
const swapped = m => ({ ...m, x1: m.x2, y1: m.y2, x2: m.x1, y2: m.y1 });
// a line as measured against its member, in px: how far across it each end is, and how far past each end it runs
function against(l, m, u) {
  const flip = m.x1 > m.x2 || (m.x1 === m.x2 && m.y1 > m.y2), [a, b] = flip ? [[m.x2, m.y2], [m.x1, m.y1]] : [[m.x1, m.y1], [m.x2, m.y2]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const along = (x, y) => (x - a[0]) * t[0] + (y - a[1]) * t[1], across = (x, y) => (y - a[1]) * t[0] - (x - a[0]) * t[1];
  return { s1: across(l.x1, l.y1) / u, s2: across(l.x2, l.y2) / u, past1: -along(l.x1, l.y1) / u, past2: (along(l.x2, l.y2) - L) / u };
}

test('pencil: three passes at -0.75, +0.1 and +0.8 px, each within 0.15 px, 0.82 x the width, round, .78', () => {
  for (const u of US) for (const [name, m] of Object.entries(MEMBERS)) {
    const s = P.strokes(m, 'pencil', u);
    assert.strictEqual(s.length, 3, name);
    s.forEach((l, i) => {
      const g = against(l, m, u);
      near(g.s1, g.s2, name + ' stays parallel to its member'); near(g.past1, 0, name + ' start'); near(g.past2, 0, name + ' end');
      assert.ok(Math.abs(g.s1 - [-.75, .1, .8][i]) <= .15 + 1e-9, `${name} pass ${i} at ${g.s1} px`);
      near(l.w, .82 * m.w); assert.deepStrictEqual([l.cap, l.opacity, l.role], ['round', .78, 'pass']);
    });
  }
});

test('the two-pass fallback is off unless asked for by name: -0.4 and +0.4 px', () => {
  const m = MEMBERS.sloped;
  for (const o of [undefined, null, {}, { twoPass: false }, { twoPass: 'yes' }, 'twoPass', 2]) assert.strictEqual(P.strokes(m, 'pencil', 1, o).length, 3);
  for (const u of US) {
    const s = P.strokes(m, 'pencil', u, { twoPass: true });
    assert.strictEqual(s.length, 2);
    s.forEach((l, i) => { assert.ok(Math.abs(against(l, m, u).s1 - [-.4, .4][i]) <= .15 + 1e-9); near(l.w, .82 * m.w); assert.strictEqual(l.opacity, .78); });
  }
});

test('pen: the highlighter first, 1.75 x the width, .55, 2 to 4 px past each end, slipped within 0.8 px; then a 1.7 px pen line on the member', () => {
  for (const u of US) for (const [name, m] of Object.entries(MEMBERS)) {
    const s = P.strokes(m, 'pen', u);
    assert.deepStrictEqual(s.map(l => l.role), ['highlighter', 'pen'], 'back to front');
    const h = against(s[0], m, u), p = against(s[1], m, u);
    near(s[0].w, 1.75 * m.w); assert.strictEqual(s[0].opacity, .55); near(h.s1, h.s2, name);
    assert.ok(Math.abs(h.s1) <= .8 + 1e-9, name + ' slip ' + h.s1);
    for (const e of [h.past1, h.past2]) assert.ok(e >= 2 - 1e-9 && e <= 4 + 1e-9, name + ' past ' + e);
    near(s[1].w, 1.7 * u); assert.deepStrictEqual([s[1].cap, s[1].opacity], ['butt', 1]);
    for (const v of Object.values(p)) near(v, 0, name + ' the pen is on the member');
  }
});

test('the shifts stay in their limits, and use them, over 3,000 members', () => {
  const lo = {}, hi = {}, see = (n, v) => { lo[n] = Math.min(lo[n] ?? v, v); hi[n] = Math.max(hi[n] ?? v, v); };
  for (let k = 0; k < 3000; k++) {
    const m = { ...MEMBERS.level, k };
    P.strokes(m, 'pencil', 1).forEach((l, i) => see('pass' + i, against(l, m, 1).s1 - [-.75, .1, .8][i]));
    const h = against(P.strokes(m, 'pen', 1)[0], m, 1); see('slip', h.s1); see('past1', h.past1); see('past2', h.past2);
  }
  for (const [n, a, b] of [['pass0', -.15, .15], ['pass1', -.15, .15], ['pass2', -.15, .15], ['slip', -.8, .8], ['past1', 2, 4], ['past2', 2, 4]]) {
    assert.ok(lo[n] >= a - 1e-9 && hi[n] <= b + 1e-9, `${n}: ${lo[n]} to ${hi[n]}`);
    assert.ok(lo[n] < a + .05 * (b - a) && hi[n] > b - .05 * (b - a), `${n} uses its range: ${lo[n]} to ${hi[n]}`);
  }
});

test('swapping a member\'s ends covers the same places', () => {
  for (const u of US) for (const m of Object.values(MEMBERS)) for (const style of ['pencil', 'pen'])
    assert.deepStrictEqual(P.strokes(swapped(m), style, u), P.strokes(m, style, u));
});

test('the same input gives the same lines; members next to each other differ, and so do any two of 60', () => {
  const at = (k, style) => JSON.stringify(P.strokes({ ...MEMBERS.sloped, k }, style, .3));
  for (const style of ['pencil', 'pen']) {
    for (let k = 0; k < 60; k++) assert.strictEqual(at(k, style), at(k, style));
    assert.strictEqual(new Set(Array.from({ length: 60 }, (_, k) => at(k, style))).size, 60, style);
    for (let k = 0; k < 60; k++) {   // not just in the last decimals
      const [a, b] = [k, k + 1].map(j => against(P.strokes({ ...MEMBERS.level, k: j }, style, 1)[0], MEMBERS.level, 1).s1);
      assert.ok(Math.abs(a - b) > .03, `${style}: members ${k} and ${k + 1} are ${Math.abs(a - b)} px apart`);
    }
  }
});

test('any other style is today\'s plain line, ends in the order given, and needs no u', () => {
  const m = swapped(MEMBERS.sloped), plain = [{ x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, w: m.w, cap: 'round', opacity: 1, role: 'plain' }];
  for (const style of ['plain', undefined, null, '', 'Pencil', 7, {}, '__proto__']) for (const u of [1, undefined, NaN]) assert.deepStrictEqual(P.strokes(m, style, u), plain);
});

test('no line is dashed or broken (UI-A17), and none carries a colour (UI-A18)', () => {
  for (const style of ['pencil', 'pen', 'plain']) for (const l of P.strokes(MEMBERS.level, style, 1))
    assert.deepStrictEqual(Object.keys(l), ['x1', 'y1', 'x2', 'y2', 'w', 'cap', 'opacity', 'role']);
});

test('a zero-length member, a bad number or a missing field gives [], never a throw (CODE-N2)', () => {
  const m = MEMBERS.sloped;
  for (const style of ['pencil', 'pen', 'plain']) {
    assert.deepStrictEqual(P.strokes({ ...m, x2: m.x1, y2: m.y1 }, style, 1), []);
    for (const bad of [undefined, null, 'x', 3, [], {}]) assert.deepStrictEqual(P.strokes(bad, style, 1), []);
    for (const f of ['k', 'x1', 'y1', 'x2', 'y2', 'w']) for (const v of [undefined, null, NaN, Infinity, '3', {}]) assert.deepStrictEqual(P.strokes({ ...m, [f]: v }, style, 1), [], f + ' ' + v);
    for (const w of [0, -2]) assert.deepStrictEqual(P.strokes({ ...m, w }, style, 1), []);
    assert.deepStrictEqual(P.strokes({ ...m, k: 1.5 }, style, 1), []);
    assert.deepStrictEqual(P.strokes({ ...m, x1: -1.7e308, x2: 1.7e308 }, style, 1), [], 'a length past the largest number');
  }
  for (const style of ['pencil', 'pen']) for (const u of [undefined, null, NaN, 0, -1, Infinity, '1']) assert.deepStrictEqual(P.strokes(m, style, u), [], 'u ' + u);
  assert.deepStrictEqual(P.strokes(m, 'pen', 1.7e308), [], 'a pen line past the largest number');
});

test('the inputs are left as they were, and each call returns new lines', () => {
  const m = Object.freeze({ ...MEMBERS.sloped }), o = Object.freeze({ twoPass: true });
  for (const style of ['pencil', 'pen', 'plain']) { const a = P.strokes(m, style, 1, o), b = P.strokes(m, style, 1, o); assert.notStrictEqual(a, b); assert.notStrictEqual(a[0], b[0]); }
  assert.deepStrictEqual(m, MEMBERS.sloped);
});

test('pure and standalone: no DOM, timers or dice (CODE-F5), one frozen global (CODE-F1)', () => {
  const src = fs.readFileSync(FILE, 'utf8'), code = src.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const w of ['document', 'innerHTML', 'localStorage', 'setTimeout', 'performance', 'Date', 'Math.random', 'require(']) assert.ok(!code.includes(w), w);
  assert.ok(Object.isFrozen(P)); assert.deepStrictEqual(Object.keys(P), ['strokes']);
  const ctx = require('vm').createContext({}); require('vm').runInContext(src, ctx);
  assert.deepStrictEqual(Object.keys(ctx), ['TrussPencil']); assert.ok(Object.isFrozen(ctx.TrussPencil));
});
