// TrussRestlessMotion (src/restlessmotion.js; RMA-87, board TE-B-2016): how one restless moment moves, pure.
// Spec: "Restless bridge: what moves, and when" (TE-B-2014), ART-M2, ART-M3, UI-M8, CODE-F1, CODE-F5, CODE-N2.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'src', 'restlessmotion.js');
const M = require(FILE);
const KEYS = ['height', 'panels', 'topShape', 'bottom'];
const SHARE = { height: .12, topShape: .35, bottom: .25, panels: .85 };
const near = (a, b, what, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a}, expected ${b}`);
// a small bridge in mm: bottom chord on the table line, one sagging joint, a top chord, and one joint out on each desk
const JOINTS = [[-20, 0], [0, 0], [50, 0], [100, -8], [150, 0], [200, 0], [220, 0], [0, 60], [50, 70], [100, 74], [150, 70], [200, 60]].map(([x, y]) => ({ x, y }));
// drawn at s units per mm with u units per screen px
const view = (q, u = 1, s = 1) => ({ u, span: 200, sx: 10 + q.x * s, sy: 300 - q.y * s, x0: 10 + 100 * s, y0: 300 });
const offset = (q, f, key, u = 1, s = 1) => { const v = view(q, u, s), p = M.move(q, f, key, v); return [p.x - v.sx, p.y - v.sy]; };
const atRest = (f, key, why) => JOINTS.forEach(q => { const v = view(q, .37, 2.7), p = M.move(q, f, key, v); assert.deepStrictEqual(p, { x: v.sx, y: v.sy }, why); });
const still = f => [f.amp, f.focus, f.lift, f.squash, f.bob, f.tag].join() === '0,0,0,0,0,1';

test("the spec's numbers through one moment, for all four inputs", () => {
  for (const key of KEYS) {
    const at = ms => M.frame(ms, key), says = (ms, want) => { const f = at(ms); for (const k of Object.keys(want)) typeof want[k] === 'number' ? near(f[k], want[k], `${key} ${ms} ms ${k}`) : assert.strictEqual(f[k], want[k], `${key} ${ms} ms ${k}`); };
    says(0, { phase: 'shake', amp: 0, focus: 0, lift: 0, squash: 0, bob: 0, tag: 1, spring: 0, changed: false, done: false, t: 0 });
    says(400, { phase: 'shake', amp: 3.5 * .9125, focus: 8.4 * .16, lift: 1.4 * .9125, squash: 0, bob: .45 * Math.sin(6.4), tag: 1 + .0288 * Math.sin(10.52) });
    says(900, { amp: 3.5 * .803125, focus: 8.4 * .81, tag: 1 + .0648 * Math.sin(23.67) });
    says(1000, { amp: 3.5 * .78125, focus: 8.4, tag: 1 + .072 * Math.sin(26.3), changed: false });
    says(1450, { phase: 'shake', amp: 3.5 * (1 - .35 * 1450 / 1600), focus: 8.4, bob: .05625 * Math.sin(23.2) });
    says(1600, { phase: 'squash', amp: 1.4, focus: 4.2, lift: .56, squash: 0, bob: 0, tag: 1, changed: false });
    says(1680, { phase: 'squash', amp: 1.4, focus: 4.2, squash: .07, spring: 0, changed: false });
    says(1760, { phase: 'change', amp: 0, focus: 4.2, lift: 0, squash: key === 'panels' ? -.06 : 0, spring: 0, bob: 0, tag: 1.25, changed: true, done: false });
    const p = 140 / 900;
    says(1900, { phase: 'change', amp: 0, focus: 4.2 * (1 - p), bob: 3.6 * (1 - p) * Math.sin(14 * p), squash: key === 'panels' ? -.06 * (1 - p) * Math.cos(9 * p) : 0,
      tag: (1 + .8 * (1 - p) * Math.exp(-6 * p) * Math.sin(14 * p)) * (1 + .25 * (1 - 1.8 * p)) });
    says(2660, { phase: 'rest', amp: 0, focus: 0, lift: 0, squash: 0, bob: 0, tag: 1, spring: 1, changed: true, done: true });
    assert.strictEqual(at(1759.999).changed, false); assert.strictEqual(at(2659.999).done, false);
    assert.strictEqual(at(700).share, SHARE[key]);
  }
});

test('the spring (ART-M2): 0 to 1, 8 % overshoot, exactly 1 at the end, no jump on the way', () => {
  let max = 0, last = 0;
  for (let ms = 1760; ms <= 2660; ms++) { const s = M.frame(ms, 'height').spring; max = Math.max(max, s); assert.ok(Math.abs(s - last) < .01, 'jump at ' + ms); last = s; }
  near(max, 1.08, 'the peak', 1e-4); assert.strictEqual(last, 1);
  near(M.frame(1900, 'height').spring, .3609455510, 'at 1900 ms, the Motion Lab\'s own springX(140 / 900)', 1e-9);
});

test("spring(p): the change's own spring by itself, 0 before the start, exactly 1 from the end on, and 1 for a bad p", () => {
  for (let ms = 1760; ms < 2660; ms += 20) assert.strictEqual(M.spring((ms - 1760) / 900), M.frame(ms, 'height').spring, String(ms));
  for (const p of [-1, -1e-9, 0]) assert.strictEqual(M.spring(p), 0);
  for (const p of [1, 1 + 1e-9, 7, NaN, Infinity, undefined, null, '.5', {}]) assert.strictEqual(M.spring(p), 1, String(p));
});

test('limits over the whole moment: nothing passes the most the spec allows', () => {
  for (const key of KEYS) for (let ms = 0; ms < 2700; ms += 3) {
    const f = M.frame(ms, key);
    assert.ok(f.amp >= 0 && f.amp <= 3.5 && f.focus >= 0 && f.focus <= 8.4 + 1e-9 && f.lift <= 1.4 && Math.abs(f.bob) <= 3.6, `${key} ${ms}`);
    assert.ok(Math.abs(f.squash) <= .07 + 1e-12 && (f.changed || Math.abs(f.tag - 1) <= .072), `${key} ${ms}`);
  }
});

test('opts: the tuning numbers (ART-O5) scale the shake; a bad one is its default', () => {
  const f = M.frame(1000, 'height', { wiggle: 100, part: 100 }); near(f.amp, 7 * .78125, 'amp'); near(f.focus, 7, 'focus');
  const none = M.frame(1000, 'height', { wiggle: 0, part: 0 }); assert.deepStrictEqual([none.amp, none.focus, none.lift], [0, 0, 0]);
  const slow = { shakeMs: 3200 };
  assert.strictEqual(M.frame(3199, 'height', slow).phase, 'shake'); assert.strictEqual(M.frame(3200, 'height', slow).phase, 'squash');
  assert.strictEqual(M.frame(3360, 'height', slow).changed, true); assert.strictEqual(M.frame(4260, 'height', slow).done, true);
  for (const bad of [null, undefined, 'x', 7, {}, { wiggle: NaN, part: -1, shakeMs: 0 }, { wiggle: '90', part: Infinity, shakeMs: 'x' }])
    assert.deepStrictEqual(M.frame(700, 'panels', bad), M.frame(700, 'panels'), JSON.stringify(bad));
});

test("the shake's bob and the tag's pulse scale with the settings, as in the Lab; the bob and the pop after the change don't", () => {
  for (const key of KEYS) for (let ms = 0; ms < 1600; ms += 25) {
    const p = ms / 1600, r = Math.min(1, 1.6 * p), t = ms / 1000, bob = .6 * (1 - p) * Math.sin(16 * t), pulse = .072 * r * Math.sin(26.3 * t);
    const now = M.frame(ms, key); near(now.bob, bob, 'bob at 50 %', 1e-15); near(now.tag, 1 + pulse, 'tag at 120 %', 1e-15);   // Brian's picks: as before
    const f = M.frame(ms, key, { wiggle: 100, part: 60 }); near(f.bob, 2 * bob, 'bob at 100 %'); near(f.tag, 1 + pulse / 2, 'tag at 60 %');
    assert.ok(M.frame(ms, key, { wiggle: 0 }).bob === 0, 'wiggle 0: no bob'); assert.strictEqual(M.frame(ms, key, { part: 0 }).tag, 1, 'part 0: no pulse');
  }
  for (let ms = 1760; ms < 2660; ms += 25) { const a = M.frame(ms, 'height'), b = M.frame(ms, 'height', { wiggle: 0, part: 0 }); assert.strictEqual(a.bob, b.bob); assert.strictEqual(a.tag, b.tag); }
});

test("move: the spec's formula, worked out by hand for one joint of each kind", () => {
  const f = M.frame(1000, 'height'), t = 1, q = { x: 50, y: 70 }, e = Math.sin(Math.PI / 4), k = .35 + .65 * e;
  let [dx, dy] = offset(q, f, 'height');
  near(dx, .35 * f.amp * e * Math.cos(15 * t + 4.2) + 8.4 * k * .12 * Math.sin(23 * t + 3.5 + 1.3), 'sideways');
  near(dy, f.amp * e * Math.sin(18 * t + 2.5) + 8.4 * k * .88 * Math.sin(27 * t + 4.5), 'up/down');
  [dx, dy] = offset({ x: 50, y: 0 }, f, 'height');   // not part of the change: the whole-bridge wiggle only
  near(dx, .35 * f.amp * e * Math.cos(15 * t), 'sideways, table line'); near(dy, f.amp * e * Math.sin(18 * t + 2.5), 'up/down, table line');
});

test('which joints shake harder: above the table line, on or below it, or all; none outside the clear span', () => {
  const calm = { wiggle: 0 };
  const hard = { height: q => q.y > .001, topShape: q => q.y > .001, bottom: q => q.y <= .001, panels: () => true };
  for (const key of KEYS) for (const q of JOINTS.concat([{ x: 90, y: .001 }, { x: 90, y: .002 }])) {
    const f = M.frame(1000, key, calm), moved = Math.hypot(...offset(q, f, key)) > 0, inside = q.x >= 0 && q.x <= 200;
    assert.strictEqual(moved, inside && hard[key](q), `${key} at ${q.x}, ${q.y}`);
  }
  for (const key of KEYS) assert.deepStrictEqual(offset(JOINTS[0], M.frame(1000, key), key), [0, 0], 'outside the span: ' + key);
});

test('squash: down onto the table line and wider, about the middle of the span; panels stretch', () => {
  const f = M.frame(1680, 'height', { wiggle: 0, part: 0 }), q = { x: 200, y: 60 };
  const [dx, dy] = offset(q, f, 'height'); near(dx, 100 * .07 * .35, 'spread'); near(dy, 60 * .07, 'down');
  near(offset({ x: 100, y: 74 }, f, 'height')[0], 0, 'the middle stays'); near(offset({ x: 40, y: 0 }, f, 'height')[1], 0, 'the table line stays');
  const [px, py] = offset(q, M.frame(1760, 'panels', { part: 0 }), 'panels'); near(px, -100 * .06 * .35, 'narrower'); near(py, -60 * .06, 'taller');
});

test('the shake is in screen px at any zoom: the most any joint moves is the same at two values of u', () => {
  for (const key of KEYS) {
    const most = (u, s) => { let m = 0; for (let ms = 0; ms < 1600; ms += 7) { const f = M.frame(ms, key); for (const q of JOINTS) m = Math.max(m, Math.hypot(...offset(q, f, key, u, s)) / u); } return m; };
    const a = most(1, 1), b = most(.31, 4); near(a, b, key, 1e-9); assert.ok(a > 4 && a < 3.5 * 1.06 + 8.4, key + ' ' + a);
  }
});

test('members that meet stay joined: one joint moves the same whichever member asks', () => {
  for (const key of KEYS) for (const ms of [400, 1000, 1680, 1900]) for (const q of JOINTS) {
    const f = M.frame(ms, key); assert.deepStrictEqual(M.move({ x: q.x, y: q.y, member: 1 }, f, key, view(q)), M.move({ y: q.y, x: q.x, member: 2 }, f, key, view(q)));
  }
});

test('rest is exact: before the start, after 2660 ms, and with reduced motion at any time', () => {
  for (const key of KEYS) {
    for (const ms of [2660, 2661, 5000, 1e9]) { const f = M.frame(ms, key); assert.ok(still(f) && f.done && f.spring === 1); atRest(f, key, `${key} ${ms}`); }
    assert.deepStrictEqual(M.frame(-50, key), M.frame(0, key));
    for (const ms of [0, 700, 1680, 1800, 3000]) { const f = M.frame(ms, key, { reduced: true }); assert.ok(still(f) && f.changed && f.done && f.spring === 1); atRest(f, key, 'reduced'); }
  }
});

test('blend: between the two shapes, past the new one on the overshoot, exact at both ends; null when the counts differ', () => {
  const a = [{ x: 0, y: 60 }, { x: 100, y: .1 }], b = [{ x: 0, y: 80 }, { x: 100, y: .3 }];
  assert.deepStrictEqual(M.blend(a, b, 0), a); assert.deepStrictEqual(M.blend(a, b, 1), b);
  near(M.blend(a, b, .5)[0].y, 70, 'half way'); near(M.blend(a, b, 1.08)[0].y, 81.6, 'not clamped');
  assert.strictEqual(M.blend(a, b.slice(1), .5), null); assert.deepStrictEqual(M.blend([], [], .5), []);
  for (const bad of [[null, b, .5], [a, undefined, .5], ['ab', 'cd', .5], [a, b, NaN], [a, b], [a, [null, b[1]], .5], [a, [{ x: 0 }, b[1]], .5]]) assert.strictEqual(M.blend(...bad), null);
});

test('settle (UI-M8): from where it was to exactly 0 in 150 ms, never further out on the way', () => {
  for (const key of KEYS) for (const ms of [100, 700, 1300, 1680, 1800, 2100]) {
    const f = M.frame(ms, key), size = g => JOINTS.map(q => Math.hypot(...offset(q, g, key)));
    const start = M.settle(f, 0); for (const k of ['t', 'amp', 'focus', 'lift', 'squash', 'bob', 'share', 'changed']) assert.strictEqual(start[k], f[k], k);
    near(start.tag, f.tag, 'tag'); near(start.spring, f.spring, 'spring'); assert.strictEqual(start.done, false);
    let last = size(f);
    for (let s = 10; s <= 150; s += 10) {
      const g = M.settle(f, s), now = size(g); now.forEach((v, i) => assert.ok(v <= last[i] + 1e-9, `${key} ${ms} + ${s}`)); last = now;
      assert.strictEqual(g.changed, f.changed);
    }
    for (const s of [150, 151, 1e6]) { const g = M.settle(f, s); assert.ok(still(g) && g.done); atRest(g, key, `${key} ${ms} + ${s}`); assert.strictEqual(g.spring, f.changed ? 1 : 0, 'the change stays, or never happens'); }
  }
});

test('bad input gives the rest shape, never NaN, never a throw (CODE-N2)', () => {
  const bads = [undefined, null, NaN, Infinity, -Infinity, 'x', '700', {}, [], true];
  for (const key of [undefined, null, '', 'width', 'toString', '__proto__', 3, {}, ['height']]) { const f = M.frame(700, key); assert.ok(still(f) && f.done && !f.changed); atRest(M.frame(700, 'height'), key, String(key)); }
  for (const ms of bads) { const f = M.frame(ms, 'height'); assert.ok(still(f) && f.done && !f.changed, String(ms)); }
  const f = M.frame(1000, 'panels'), q = JOINTS[8], v = view(q), rest = { x: v.sx, y: v.sy };
  for (const b of bads) {
    assert.deepStrictEqual(M.move(b, f, 'panels', v), rest); assert.deepStrictEqual(M.move(q, b, 'panels', v), rest); assert.deepStrictEqual(M.move(q, f, 'panels', b), { x: 0, y: 0 });
    for (const k of ['x', 'y']) assert.deepStrictEqual(M.move({ ...q, [k]: b }, f, 'panels', v), rest);
    for (const k of ['t', 'amp', 'focus', 'share', 'squash']) assert.deepStrictEqual(M.move(q, { ...f, [k]: b }, 'panels', v), rest);
    for (const k of ['u', 'span', 'x0', 'y0']) assert.deepStrictEqual(M.move(q, f, 'panels', { ...v, [k]: b }), rest);
    for (const k of ['sx', 'sy']) assert.ok(Object.values(M.move(q, f, 'panels', { ...v, [k]: b })).every(Number.isFinite));
    assert.ok(still(M.settle(b, 50)) && still(M.settle(f, b))); assert.ok(still(M.settle({ ...f, amp: b }, 50)));
  }
  for (const u of [0, -1]) { assert.deepStrictEqual(M.move(q, f, 'panels', { ...v, u }), rest); assert.deepStrictEqual(M.move(q, f, 'panels', { ...v, span: u }), rest); }
});

test('same input, same output, and the inputs stay as they were', () => {
  const freeze = o => Object.freeze(o), opts = freeze({ wiggle: 80, part: 60, shakeMs: 900 });
  for (const key of KEYS) for (const ms of [300, 950, 1500]) {
    const f = freeze(M.frame(ms, key, opts)); assert.deepStrictEqual(M.frame(ms, key, opts), f);
    const q = freeze({ x: 50, y: 70 }), v = freeze(view(q)); assert.deepStrictEqual(M.move(q, f, key, v), M.move(q, f, key, v)); assert.deepStrictEqual(M.settle(f, 60), M.settle(f, 60));
  }
  const a = freeze([freeze({ x: 1, y: 2 })]), b = freeze([freeze({ x: 3, y: 4 })]), c = M.blend(a, b, 1); assert.notStrictEqual(c[0], b[0]); assert.deepStrictEqual(M.blend(a, b, .4), M.blend(a, b, .4));
});

test('pure and standalone: no DOM, timer or storage (CODE-F5), one frozen global (CODE-F1)', () => {
  const src = fs.readFileSync(FILE, 'utf8'), code = src.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const w of ['document', 'innerHTML', 'querySelector', 'localStorage', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'performance', 'Date', 'Math.random', 'require(']) assert.ok(!code.includes(w), w);
  assert.ok(Object.isFrozen(M)); assert.deepStrictEqual(Object.keys(M), ['frame', 'move', 'blend', 'settle', 'spring']);
  const vm = require('vm'), ctx = vm.createContext({}); vm.runInContext(src, ctx);
  assert.deepStrictEqual(Object.keys(ctx), ['TrussRestlessMotion']); assert.strictEqual(ctx.TrussRestlessMotion.frame(1000, 'height').focus, M.frame(1000, 'height').focus);
});
