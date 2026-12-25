// TrussSceneMotion (src/scenemotion.js; RMA-90, board TE-B-2042): how the Truss <-> Analysis transition moves, pure.
// Spec: "ART-M1 in detail" and ART-M2 (docs/art-spec.md 1.0.27), UI-M5, UI-M6, CODE-F1, CODE-F5, CODE-N2.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'src', 'scenemotion.js');
const M = require(FILE), { spring } = require('../src/restlessmotion.js');
const near = (a, b, what, eps = 1e-9) => assert.ok(typeof a === 'number' && Math.abs(a - b) <= eps, `${what}: ${a}, expected ${b}`);
const nearBox = (a, b, what, eps = 1e-9) => { for (const k of ['x', 'y', 'w', 'h']) near(a[k], b[k], `${what} ${k}`, eps); };
const DIRS = ['toAnalysis', 'toTruss'];
const BIG = { stage: { w: 1440, h: 900 }, bar: { x: 432, y: 800, w: 576, h: 76 }, slip: { x: 900, y: 600, w: 518, h: 270 } };
const SMALL = { stage: { w: 1024, h: 600 }, bar: { x: 200, y: 540, w: 624, h: 44 }, slip: { x: 700, y: 400, w: 300, h: 180 } };
const full = b => ({ x: 0, y: 0, w: b.stage.w, h: b.stage.h });
const pick = b => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const spt = ms => (ms / 1000 - .16) / .84;   // the spring's own time at ms of 1000
const numbers = (v, at = 'frame') => { if (typeof v === 'number') assert.ok(Number.isFinite(v), at); else if (v && typeof v === 'object') for (const k of Object.keys(v)) numbers(v[k], at + '.' + k); };

test("the spring's own numbers: landing 496 ms, peak 1.08 near 644 ms, steepest 3.41 near 298 ms, 0.38 of that at landing", () => {
  near(M.landing(1000), 496, 'landing', .5); near(spring(spt(M.landing(1000))), .985, 'X at landing', 1e-9);
  let peak = [0, 0], steep = [0, 0];
  for (let ms = 160; ms <= 1000; ms += .5) {
    const X = spring(spt(ms)), s = (spring(spt(ms) + 1e-5) - spring(spt(ms) - 1e-5)) / 2e-5;
    if (X > peak[0]) peak = [X, ms]; if (s > steep[0]) steep = [s, ms];
  }
  near(peak[0], 1.08, 'peak', 5e-4); near(peak[1], 644, 'peak at', 1); near(steep[0], 3.41, 'steepest', .005); near(steep[1], 298, 'steepest at', 1);
  for (const d of DIRS) {
    const at = ms => M.frame(ms, d, BIG);
    near(at(298).speed, 1, 'speed at 298', 1e-4); near(at(M.landing() - 1e-6).speed, .375, 'speed at landing', .006); assert.strictEqual(at(M.landing() + 1e-6).speed, 0);
    assert.strictEqual(at(495).landed, false); assert.strictEqual(at(496).landed, true); assert.strictEqual(at(160).speed, 0);
    assert.deepStrictEqual([0, 159, 161, 495, 496, 999, 1000].map(ms => at(ms).phase), ['anticipate', 'anticipate', 'spring', 'spring', 'settle', 'settle', 'rest']);
  }
});

test('both directions start and end on the exact boxes', () => {
  for (const B of [BIG, SMALL]) {
    const s = M.frame(0, 'toAnalysis', B), e = M.frame(1000, 'toAnalysis', B);
    assert.deepStrictEqual(s.bar, B.bar); assert.deepStrictEqual([s.screen, s.sheet, s.recoil, s.ghosts, s.ink, s.done], [null, null, null, [], 1, false]);
    assert.deepStrictEqual(s.top, { scale: 1, material: 'balsa' });
    assert.deepStrictEqual(e.screen, { ...full(B), shows: 'chart' }); assert.deepStrictEqual(e.sheet, { ...B.slip, tilt: -.035, lift: 0 });
    assert.deepStrictEqual([e.bar, e.recoil, e.ghosts, e.done, e.landed], [null, null, [], true, true]); assert.deepStrictEqual(e.top, { scale: 1, material: 'pixel' });
    const t = M.frame(0, 'toTruss', B), u = M.frame(1000, 'toTruss', B);
    assert.deepStrictEqual(t.sheet, { ...B.slip, tilt: -.035, lift: 0 }); assert.deepStrictEqual(t.recoil, full(B));
    assert.deepStrictEqual([t.bar, t.screen, t.ghosts, t.ink], [null, null, [], 1]); assert.deepStrictEqual(t.top, { scale: 1, material: 'pixel' });
    assert.deepStrictEqual(u.sheet, { ...full(B), tilt: 0, lift: 0 }); assert.deepStrictEqual(u.bar, B.bar);
    assert.deepStrictEqual([u.recoil, u.screen, u.ink, u.done], [null, null, 1, true]); assert.deepStrictEqual(u.top, { scale: 1, material: 'balsa' });
    for (const d of DIRS) { assert.deepStrictEqual(M.frame(-40, d, B), M.frame(0, d, B)); assert.deepStrictEqual(M.frame(1e9, d, B), M.frame(1000, d, B)); }
  }
});

test("to Analysis: the page's numbers, part by part", () => {
  const at = ms => M.frame(ms, 'toAnalysis', BIG), b = BIG.bar;
  nearBox(at(80).bar, { x: b.x - 3, y: b.y + b.h * .15, w: b.w * 1.05, h: b.h * .85 }, 'the squash at its middle');
  for (let ms = 0; ms < 160; ms += 5) near(at(ms).bar.y + at(ms).bar.h, b.y + b.h, 'the bottom edge stays');
  assert.strictEqual(at(160).bar, null); nearBox(at(160).screen, b, 'the screen starts on the bar');
  const X = spring(spt(298)), v = at(298).speed;   // plain spring, then the smear on the top and right edges only
  nearBox(M.frame(298, 'toAnalysis', BIG, { smear: 0 }).screen, { x: b.x * (1 - X), y: b.y * (1 - X), w: b.w + (1440 - b.w) * X, h: b.h + (900 - b.h) * X }, 'grow');
  const g = at(298).screen, plain = M.frame(298, 'toAnalysis', BIG, { smear: 0 }).screen;
  near(plain.y - g.y, .07 * v * 900, 'top edge'); near(g.x + g.w - plain.x - plain.w, .07 * v * 1440, 'right edge'); near(g.x, plain.x, 'left edge'); near(g.y + g.h, plain.y + plain.h, 'bottom edge');
  let first = 0; for (let ms = 160; ms <= 1000; ms++) { const c = at(ms).screen; if (c.shows === 'chart') first = first || ms; else assert.ok(!first, 'back to words at ' + ms); assert.strictEqual(c.shows === 'chart', c.w >= 864); }
  near(first, 257, 'the chart from about 257 ms', 2);
  near(at(644).screen.w - 1440, 2 * .08 * (1440 - 576) / 2, 'swings past the edges', .1);
  // the slip
  const s = BIG.slip, slip = ms => at(ms).sheet, centre = f => [f.x + f.w / 2, f.y + f.h / 2];
  assert.strictEqual(slip(455), null); near(centre(slip(456))[0], 1440 + s.w, 'starts right'); near(centre(slip(456))[1], 900 + s.h / 5, 'starts below');
  near(slip(456).tilt, -.035 + .25, 'start tilt'); near(slip(456).lift, .2, 'start lift');
  const t = (700 - 456) / 544, left = (1 - t) ** 3;
  near(centre(slip(700))[0], s.x + s.w / 2 + (1440 + s.w - s.x - s.w / 2) * left, '700 ms x'); near(slip(700).tilt, -.035 + .25 * left + .12 * (1 - t) * Math.sin(10 * t), '700 ms tilt'); near(slip(700).lift, .2 * left, '700 ms lift');
  assert.ok(at(700).ghosts.length === 0 && slip(700).w === s.w && slip(700).h === s.h);
});

test("to Truss: the page's numbers, part by part", () => {
  const at = (ms, o) => M.frame(ms, 'toTruss', BIG, o), s = BIG.slip, land = M.landing();
  const grown = (b, k) => ({ x: b.x - b.w * k / 2, y: b.y - b.h * k / 2, w: b.w * (1 + k), h: b.h * (1 + k) });
  nearBox(at(160).sheet, grown(s, .06), 'lifted'); near(at(160).sheet.tilt, -.085, 'lifted tilt'); near(at(160).sheet.lift, 1, 'lifted shadow');
  const q = Math.sin(Math.PI / 4); nearBox(at(80).sheet, grown(s, .06 * q), 'half way up'); near(at(80).sheet.tilt, -.035 - .05 * q, 'tilt'); near(at(80).sheet.lift, q, 'lift');
  const X = spring(spt(298)), v = at(298).speed, m = { x: s.x * (1 - X), y: s.y * (1 - X), w: s.w + (1440 - s.w) * X, h: s.h + (900 - s.h) * X };
  const flat = at(298, { smear: 0 }).sheet; nearBox(flat, grown(m, .06 * (1 - X)), 'fly'); near(flat.tilt, -.085 * (1 - X), 'tilt'); near(flat.lift, 1 - X, 'lift');
  const g = at(298).sheet; near(g.w - flat.w, .05 * v * 1440, 'wider'); near(g.h - flat.h, .02 * v * 900, 'taller'); near(g.x + g.w / 2, flat.x + flat.w / 2, 'about its centre'); near(g.y + g.h / 2, flat.y + flat.h / 2, 'about its centre');
  const mid = at((160 + land) / 2).recoil; nearBox(mid, { x: 21.6, y: 13.5, w: 1440 - 43.2, h: 900 - 27 }, 'recoil at its most'); nearBox(at(land - 1e-6).recoil, full(BIG), 'recoil back', 1e-3);
  assert.strictEqual(at(496).recoil, null);
  for (let ms = 0; ms < 397; ms++) assert.strictEqual(at(ms).ink, 1, `the slip keeps its pen lines at ${ms}`);   // it is the PIP's bridge until the ink starts
  assert.strictEqual(at(397).ink, 0); near(at(698.5).ink, .5, 'ink'); assert.ok(at(398).ink > 0);
  let rock = 0; for (let ms = 496; ms <= 1000; ms++) { const r = at(ms).sheet.tilt; assert.ok(r >= 0); rock = Math.max(rock, r); } near(rock * 180 / Math.PI, 1.83, 'the rock', .01);
  assert.strictEqual(at(495).bar, null);
  for (const ms of [500, 600, 750, 900]) { const j = spring((ms - land) / (1000 - land)), b = BIG.bar; nearBox(at(ms).bar, { x: b.x, y: b.y + b.h - b.h * j, w: b.w * j, h: b.h * j }, 'the bar pops from its bottom left corner'); }
});

test('no gap at any stage edge from landing on, every ms, both directions', () => {
  for (const B of [BIG, SMALL]) for (const d of DIRS) for (let ms = 496; ms <= 1000; ms++) {
    const f = M.frame(ms, d, B), g = d === 'toAnalysis' ? f.screen : f.sheet;
    assert.ok(g.x <= 0 && g.y <= 0 && g.x + g.w >= B.stage.w && g.y + g.h >= B.stage.h, `${d} ${ms}`);
  }
});

test('nothing jumps: not at 160, 456 or 496 ms, nor anywhere else, by more than one 60 Hz frame of its own speed', () => {
  const FRAME = 1000 / 60, e = 1e-6, flat = { smear: 0, ghosts: 0 };   // the smear and the ghosts stop at landing by design
  // at landing X goes from 0.985 to max(1, X) = 1: a real step, but smaller than what the piece moves in one frame at that speed
  for (const B of [BIG, SMALL]) for (const d of DIRS) for (const ms of [160, 375, 397, 456, 500, 625, M.landing()]) {
    const a = M.frame(ms - e, d, B, flat), b = M.frame(ms + e, d, B, flat), back = M.frame(ms - 1 - e, d, B, flat);
    for (const part of ['screen', 'sheet', 'recoil']) {
      if (!a[part] || !b[part]) continue;
      for (const k of ['x', 'y', 'w', 'h', 'tilt', 'lift']) if (k in b[part]) {
        const own = back[part] ? Math.abs(a[part][k] - back[part][k]) : 0;
        assert.ok(Math.abs(b[part][k] - a[part][k]) <= own * FRAME + 1e-3, `${d} ${ms} ${part}.${k}`);
      }
    }
    if (d === 'toTruss' && ms === 397) assert.deepStrictEqual([a.ink, b.ink < 1e-6], [1, true], 'the ink starts again from nothing, by design');
    else near(a.ink, b.ink, 'ink', 1e-6);
    near(a.top.scale, b.top.scale, 'top bar', 1e-6);
  }
  for (const B of [BIG, SMALL]) {
    nearBox(M.frame(160 - e, 'toAnalysis', B).bar, M.frame(160, 'toAnalysis', B).screen, 'the bar hands over to the screen', 1e-4);
    const s = M.frame(456, 'toAnalysis', B).sheet, reach = (s.w * Math.cos(s.tilt) + s.h * Math.sin(s.tilt)) / 2;
    assert.ok(s.x + s.w / 2 - reach > B.stage.w, 'the slip appears outside the stage');
    const p = M.frame(M.landing() + e, 'toTruss', B).bar; assert.ok(p.w < .01 && p.h < .01, 'the bar pops from nothing');
    for (const d of DIRS) nearBox(M.frame(1000 - e, d, B)[d === 'toAnalysis' ? 'screen' : 'sheet'], full(B), 'the end', 1e-3);
  }
});

test('ghosts: where the piece was, with the smear and tilt it had then; on the start box before the start', () => {
  for (const d of DIRS) for (const ms of [170, 257, 298, 400, 495]) {
    const f = M.frame(ms, d, BIG), ana = d === 'toAnalysis'; assert.strictEqual(f.ghosts.length, 3);
    f.ghosts.forEach((g, n) => {
      const i = n + 1, then = Math.max(160, ms - i * .06 * 840), was = M.frame(then, d, BIG)[ana ? 'screen' : 'sheet'];
      nearBox(g, was, `${d} ${ms} ghost ${i}`, 1e-6); near(g.tilt, ana ? 0 : was.tilt, 'tilt', 1e-9);
      near(g.opacity, (ana ? .22 : .25) * f.speed / i, 'opacity'); near(g.blur, (ana ? 2 : 2.5) * i * f.speed, 'blur');
    });
  }
  for (const d of DIRS) for (const ms of [0, 100, 160, 496, 700, 1000]) assert.deepStrictEqual(M.frame(ms, d, BIG).ghosts, [], `${d} ${ms}`);
});

test('opts: ghosts 0 and smear 0 turn them off; a value outside its range is its default', () => {
  for (const d of DIRS) {
    const part = d === 'toAnalysis' ? 'screen' : 'sheet', at = o => M.frame(300, d, BIG, o), now = at();
    assert.deepStrictEqual(at({ ghosts: 0 }).ghosts, []); assert.deepStrictEqual(at({ ghosts: 0 })[part], now[part]);
    assert.ok(at({ smear: 0 })[part].w < now[part].w); assert.strictEqual(at({ ghosts: 5 }).ghosts.length, 5);
    nearBox(at({ gap: .1 }).ghosts[0], M.frame(300 - 84, d, BIG)[part], 'gap', 1e-6);
    for (const bad of [null, undefined, 'x', 7, {}, { smear: -1, ghosts: -1, gap: -1 }, { smear: NaN, ghosts: 1e9, gap: 'x' }, { smear: Infinity, ghosts: 2.5, gap: 2 }, { smear: '0', ghosts: '0', gap: null, length: '500' }])
      assert.deepStrictEqual(at(bad), now, JSON.stringify(bad));
  }
});

test('length stretches everything but the dots; outside 100 to 6000 it is 1000 (UI-M6)', () => {
  for (const length of [100, 500, 2000, 6000]) {
    near(M.landing(length), M.landing(1000) * length / 1000, 'landing');
    for (const d of DIRS) for (const ms of [0, 125, 250, 375, 500, 625, 750, 1000]) assert.deepStrictEqual(M.frame(ms * length / 1000, d, BIG, { length }), M.frame(ms, d, BIG), `${d} ${length} ${ms}`);
  }
  for (const length of [99, 6001, 0, -500, NaN, Infinity, '500', null]) {
    assert.strictEqual(M.landing(length), M.landing(1000)); for (const d of DIRS) assert.deepStrictEqual(M.frame(300, d, BIG, { length }), M.frame(300, d, BIG), String(length));
  }
  for (const ms of [0, 500, 1050, 1950]) assert.strictEqual(M.dots(ms, { length: 2000 }), M.dots(ms));
});

test('dots: nothing for 150 ms, then evenly for 1800 ms', () => {
  for (const [ms, share] of [[-9, 0], [0, 0], [150, 0], [600, .25], [1050, .5], [1950, 1], [9999, 1]]) near(M.dots(ms), share, String(ms), 1e-12);
  for (const bad of [NaN, Infinity, undefined, null, '300', {}]) assert.strictEqual(M.dots(bad), 1);
  assert.strictEqual(M.dots(0, { reduced: true }), 1);
});

test('the top bar flips at half-way in both directions, thinnest there, and only between 375 and 625 ms', () => {
  for (const [d, from, to] of [['toAnalysis', 'balsa', 'pixel'], ['toTruss', 'pixel', 'balsa']]) {
    const top = ms => M.frame(ms, d, BIG).top;
    for (const ms of [0, 200, 375, 625, 900]) assert.strictEqual(top(ms).scale, 1, String(ms));
    near(top(437.5).scale, .5, 'half'); near(top(562.5).scale, .5, 'half'); assert.strictEqual(top(500).scale, .05);
    assert.strictEqual(top(499).material, from); assert.strictEqual(top(500).material, to);
  }
});

test("the small view's tab: the slip shrinks into it and grows out of it, about its own centre, its shape kept (1.0.27)", () => {
  const HOME = { x: 1080, y: 660, w: 324, h: 200 }, TAB = { x: 1200, y: 872, w: 158, h: 28 }, B = { ...BIG, slip: HOME, tab: TAB }, z = .14;
  const centre = b => [b.x + b.w / 2, b.y + b.h / 2], size = (b, k, what) => { near(b.w, 324 * k, what + ' w', 1e-9); near(b.h, 200 * k, what + ' h', 1e-9); };
  const on = (b, what) => { near(centre(b)[0], 1279, what + ' x', 1e-9); near(centre(b)[1], 886, what + ' y', 1e-9); };
  // to Truss: tab-sized at 0, full size with the lift's 6 % at 160 ms, and from there on as if the PIP had stood there
  const back = (ms, b = B) => M.frame(ms, 'toTruss', b).sheet;
  size(back(0), z, '0 ms'); on(back(0), '0 ms'); near(back(0).tilt, -.035, 'tilt'); assert.strictEqual(back(0).lift, 0);
  const q = Math.sin(Math.PI / 4); size(back(80), (z + (1 - z) * q) * (1 + .06 * q), '80 ms'); on(back(80), '80 ms');
  size(back(160), 1.06, '160 ms'); on(back(160), '160 ms'); size(back(160 - 1e-6), 1.06, 'just before 160 ms');
  const there = { ...BIG, slip: { x: 1279 - 162, y: 886 - 100, w: 324, h: 200 } };
  for (let ms = 160; ms <= 1000; ms += 7) assert.deepStrictEqual(M.frame(ms, 'toTruss', B), M.frame(ms, 'toTruss', there), String(ms));
  // to Analysis: the same path, clock and tilt; only the size differs
  const come = (ms, b = B) => M.frame(ms, 'toAnalysis', b).sheet;
  assert.strictEqual(come(455), null); size(come(456), 1, '456 ms'); size(come(653), 1 - .86 / 4, 'half way'); size(come(850), z, '850 ms'); size(come(930), z, '930 ms'); size(come(1000), z, '1000 ms'); on(come(1000), '1000 ms');
  for (let ms = 456; ms <= 1000; ms += 8) { const a = come(ms), b = come(ms, there); near(centre(a)[0], centre(b)[0], 'path x', 1e-9); near(centre(a)[1], centre(b)[1], 'path y', 1e-9); near(a.tilt, b.tilt, 'tilt'); near(a.lift, b.lift, 'lift'); near(a.w / a.h, 1.62, 'shape', 1e-9); }
  // a tab as tall as it is narrow, one bigger than the slip (never grown), another length, reduced motion
  size(back(0, { ...B, tab: { x: 1412, y: 680, w: 28, h: 180 } }), 28 / 324, 'a tall tab'); size(back(0, { ...B, tab: { x: 0, y: 0, w: 900, h: 900 } }), 1, 'a big tab');
  assert.deepStrictEqual(M.frame(1700, 'toAnalysis', B, { length: 2000 }).sheet, come(850)); size(M.frame(75, 'toAnalysis', B, { reduced: true }).sheet, z, 'reduced');
  // no tab, or a tab with no slip: as before. A tab that is there but wrong: the end state (CODE-N2)
  for (const d of DIRS) for (const ms of [0, 100, 500, 700, 1000]) {
    for (const tab of [null, undefined]) assert.deepStrictEqual(M.frame(ms, d, { ...BIG, tab }), M.frame(ms, d, BIG));
    assert.deepStrictEqual(M.frame(ms, d, { ...B, slip: null }), M.frame(ms, d, { ...BIG, slip: null }));
    for (const tab of [NaN, 'x', {}, [], 0, true, { ...TAB, w: 0 }, { ...TAB, x: NaN }]) { const f = M.frame(ms, d, { ...B, tab }); assert.ok(f.done && f.phase === 'rest'); numbers(f); }
    numbers(M.frame(ms, d, B));
  }
});

test('no slip: none comes in, and the sheet starts from the bar', () => {
  for (const slip of [null, undefined]) {
    const B = { ...BIG, slip };
    for (let ms = 0; ms <= 1000; ms += 50) { const f = M.frame(ms, 'toAnalysis', B); assert.strictEqual(f.sheet, null); assert.deepStrictEqual(f.screen, M.frame(ms, 'toAnalysis', BIG).screen); }
    assert.deepStrictEqual(pick(M.frame(0, 'toTruss', B).sheet), BIG.bar); assert.deepStrictEqual(M.frame(300, 'toTruss', B), M.frame(300, 'toTruss', { ...BIG, slip: BIG.bar }));
  }
});

test('reduced motion: the end state, cross-faded in 150 ms whatever the length', () => {
  for (const d of DIRS) for (const length of [1000, 6000]) for (const [ms, fade] of [[-5, 0], [0, 0], [75, .5], [150, 1], [900, 1]]) {
    const f = M.frame(ms, d, BIG, { reduced: true, length }), done = ms >= 150;
    assert.deepStrictEqual(f, { ...M.frame(1000, d, BIG), phase: done ? 'rest' : 'fade', fade, done });
  }
});

test('a bad time, dir or box gives the end state, never NaN, never a throw (CODE-N2)', () => {
  const bads = [undefined, null, NaN, Infinity, -Infinity, 'x', '700', {}, [], true, -1, 0, 1e308];
  for (const d of DIRS) {
    const end = M.frame(1000, d, BIG);
    for (const ms of [undefined, null, NaN, Infinity, -Infinity, 'x', '700', {}, [], true]) assert.deepStrictEqual(M.frame(ms, d, BIG), end, String(ms));
    for (const bad of bads) {
      for (const boxes of [bad, { ...BIG, stage: bad }, { ...BIG, bar: bad }, { ...BIG, stage: { w: bad, h: 900 } }, { ...BIG, bar: { ...BIG.bar, h: bad } }, { ...BIG, slip: { ...BIG.slip, w: bad } }]) for (const o of [undefined, { reduced: true }]) {
        const f = M.frame(300, d, boxes, o); assert.ok(f.done && f.phase === 'rest' && f.fade === 1 && f.ghosts.length === 0, `${d} ${String(bad)}`); numbers(f);
      }
      if (bad !== null && bad !== undefined) assert.ok(M.frame(300, d, { ...BIG, slip: bad }).done, 'a slip that is there but wrong');
    }
    const f = M.frame(300, d, { ...BIG, bar: null }); assert.deepStrictEqual(f, { ...end, bar: null }, 'the good boxes stay');
  }
  for (const dir of [undefined, null, '', 'toString', '__proto__', 3, {}, ['toTruss']]) for (const ms of [0, 300, 1000]) {
    const f = M.frame(ms, dir, BIG); assert.ok(f.done); assert.deepStrictEqual([f.bar, f.screen, f.sheet, f.recoil, f.ghosts], [null, null, null, null, []]);
  }
  for (const B of [BIG, SMALL, { ...BIG, slip: null }]) for (const d of DIRS) for (let ms = 0; ms <= 1001; ms += 3) numbers(M.frame(ms, d, B, { smear: 10, ghosts: 12, gap: 1 }));
});

test('same input, same output; the inputs stay as they were and are never handed back', () => {
  const deep = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deep(v); return Object.freeze(o); };
  const B = deep(JSON.parse(JSON.stringify(BIG))), o = deep({ length: 800, smear: .5, ghosts: 2, gap: .1 });
  for (const d of DIRS) for (const ms of [0, 50, 130, 300, 400, 700, 800]) {
    const a = M.frame(ms, d, B, o); assert.deepStrictEqual(M.frame(ms, d, B, o), a);
    for (const part of [a.bar, a.screen, a.sheet, a.recoil]) assert.ok(!part || (part !== B.bar && part !== B.slip && part !== B.stage));
  }
});

test("pure and standalone: no DOM, timer or storage (CODE-F5), one frozen global that uses restlessmotion.js's spring (CODE-F1)", () => {
  const src = fs.readFileSync(FILE, 'utf8'), code = src.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const w of ['document', 'innerHTML', 'querySelector', 'localStorage', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'performance', 'Date', 'Math.random', 'Math.exp']) assert.ok(!code.includes(w), w);
  assert.ok(Object.isFrozen(M)); assert.deepStrictEqual(Object.keys(M), ['frame', 'dots', 'landing']);
  const vm = require('vm'), ctx = vm.createContext({}); vm.runInContext(src, ctx);   // loads by itself, before the spring is there
  assert.deepStrictEqual(Object.keys(ctx), ['TrussSceneMotion']);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'restlessmotion.js'), 'utf8'), ctx);
  assert.strictEqual(JSON.stringify(ctx.TrussSceneMotion.frame(300, 'toTruss', BIG)), JSON.stringify(M.frame(300, 'toTruss', BIG)));
});
