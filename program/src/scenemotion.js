// ===== The Truss <-> Analysis transition's motion: how it moves, as one pure unit (RMA-90, board TE-B-2042; #143, ART-M1, ART-M2, UI-M5) =====
// Numbers: "ART-M1 in detail" in docs/art-spec.md 1.0.27. It only says HOW the parts move; painting, the click or key that skips
// to the end and the off switch are the caller's (UI-M5, UI-M6). The caller passes the time and the boxes in; nothing passed in is changed.
//
// frame(ms, dir, boxes, opts) -> one instant, ms after the start. dir = 'toAnalysis' | 'toTruss'.
//   boxes = { stage: { w, h }, bar: { x, y, w, h }, slip: { x, y, w, h } or null, tab: { x, y, w, h } or null }: px from the stage's top left corner, y down, as on screen.
//     slip null = neither the PIP nor its tab is on screen: no slip comes in. toTruss wants the PIP's home box then; with null the sheet starts on the bar.
//     tab = the PIP's tab, when only that is on screen. slip is the PIP's home box then, for its size only: the slip shrinks into the tab, or grows out of it.
//   opts = { length 1000 (ms, 100 to 6000), smear 1 (0 to 10), ghosts 3 (0 to 12), gap 0.06 (0 to 1), reduced false }; one outside its range is its default.
//   Every box is { x, y, w, h } BEFORE its tilt; a tilt is in rad, clockwise above 0, about the box's own centre. A part that isn't drawn now is null.
//   { phase: 'anticipate' | 'spring' | 'settle' | 'rest' | 'fade',
//     bar     the sweep bar: squashes (toAnalysis), pops back (toTruss)
//     screen  toAnalysis: the growing calculator screen, with shows: 'words' (the sweep line's) | 'chart' (the empty chart)
//     sheet   toAnalysis: the paper slip coming in; toTruss: the slip that becomes the sheet. With tilt, and lift (its shadow: 0 = lying, 1 = fully lifted)
//     recoil  toTruss: the calculator behind the sheet, pushed in and back
//     ghosts  [{ x, y, w, h, tilt, opacity, blur (px) }], nearest first, painted behind the moving piece
//     ink     how much of each pen line is drawn, 0 to 1. toTruss: 1 until 397 of 1000 ms (the slip keeps the PIP's bridge), then again from 0
//     top     the top bar: { scale (of its height, about its middle), material: 'balsa' | 'pixel' }
//     speed   0 to 1, 0 from landing on
//     fade    reduced motion only: how far the cross-fade is, 0 to 1 (1 in every other phase)
//     landed  from here on fill the stage behind the piece (toAnalysis: the bezel's dark colour; toTruss: the same paper)
//     done }
// dots(msSinceLanding, opts) -> the share of the chart dots plotted, 0 to 1: a dot shows once its place across the plot (0 left, 1 right)
//   is at least 1 - share. Its own clock (150 + 1800 ms), whatever the length; opts.reduced gives 1.
// landing(length) -> when the piece lands, in ms after the start.
// Reduced motion (UI-M6): the end state, with fade going 0 to 1 over 150 ms.
// A bad time, dir or box gives the end state, never NaN and never a throw (CODE-N2). A box that can't be used is null there; with a bad dir there is
// no end to show, so every part is null. No DOM, no app state, no timer (CODE-F5). The spring is restlessmotion.js's, read at the first call (CODE-F1).
(function (root) {
'use strict';

const A = .16, SLIP = .456, INK = .397, HIT = .985;   // shares of the length: anticipation's end, the slip's start, the ink's start; X at landing
const SMALL = .394;                                   // toAnalysis: the share of the length in which the slip shrinks to its tab, from SLIP on (tab-sized at 850 ms)
const REST = -.035, LIFTED = -.085;                   // rad: the slip's tilt lying down, and at the top of its lift
const DOT_WAIT = 150, DOT_MS = 1800, FADE_MS = 150, BIG = 1e6;   // BIG: a coordinate past this isn't a place on a screen

const spring = p => (typeof module !== 'undefined' && module.exports ? require('./restlessmotion.js') : root.TrussRestlessMotion).spring(p);
const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' ? v : {};
const unit = v => Math.max(0, Math.min(1, v));
const within = (v, lo, hi, d) => num(v) && v >= lo && v <= hi ? v : d;
const lengthOf = v => within(v, 100, 6000, 1000);
const mix = (a, b, x) => x === 1 ? b : a + (b - a) * x;   // exactly b at 1, whatever the float rounding
const mixBox = (a, b, x) => ({ x: mix(a.x, b.x, x), y: mix(a.y, b.y, x), w: mix(a.w, b.w, x), h: mix(a.h, b.h, x) });
const about = (b, w, h) => ({ x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h });   // the same centre, another size
const box = v => { const b = obj(v); return [b.x, b.y, b.w, b.h].every(n => num(n) && Math.abs(n) <= BIG) && b.w > 0 && b.h > 0 ? { x: b.x, y: b.y, w: b.w, h: b.h } : null; };

// the PIP's tab: how far the slip shrinks to fit inside it, and the slip's box at full size about the tab's centre
const fit = (slip, tab) => Math.min(1, tab.w / slip.w, tab.h / slip.h);
const onTab = (slip, tab) => ({ x: tab.x + (tab.w - slip.w) / 2, y: tab.y + (tab.h - slip.h) / 2, w: slip.w, h: slip.h });
const scaled = (b, k) => k === 1 ? { x: b.x, y: b.y, w: b.w, h: b.h } : about(b, b.w * k, b.h * k);   // exactly b at 1

// from the spring itself, once: its slope, its steepest slope (3.41), and where it first reaches HIT (p = 0.40; 496 ms of 1000)
const slope = p => (spring(p + 1e-5) - spring(p - 1e-5)) / 2e-5;
let known = null;
function facts() {
  if (known) return known;
  let steep = 0, lo = 0, hi = 0;
  for (let i = 1; i <= 4000; i++) steep = Math.max(steep, slope(i / 8000));
  while (spring(hi) < HIT) hi += .001;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (spring(m) < HIT) lo = m; else hi = m; }
  return known = { steep, land: A + (1 - A) * hi };
}
const speedAt = p => p <= 0 ? 0 : unit(slope(p) / facts().steep);
const landing = length => facts().land * lengthOf(length);

// never inside the stage's edges, so nothing shows behind a landed piece
function cover(b, s) {
  const x = Math.min(0, b.x), y = Math.min(0, b.y);
  return { x, y, w: Math.max(s.w, b.x + b.w) - x, h: Math.max(s.h, b.y + b.h) - y };
}

// the moving piece before landing, at spring time p. A ghost is this same piece at an earlier p, with the smear and tilt it had then.
function screenAt(p, bar, stage, smear) {
  const b = mixBox(bar, stage, spring(p)), v = speedAt(p) * smear * .07, up = v * stage.h;
  return { x: b.x, y: b.y - up, w: b.w + v * stage.w, h: b.h + up, tilt: 0 };
}
function sheetAt(p, slip, stage, smear) {
  const X = spring(p), b = mixBox(slip, stage, X), big = 1 + .06 * (1 - X), v = speedAt(p) * smear;
  return Object.assign(about(b, b.w * big + .05 * v * stage.w, b.h * big + .02 * v * stage.h), { tilt: LIFTED * (1 - X) });
}

function end(dir, bar, slip, stage, z) {
  const f = { phase: 'rest', bar: null, screen: null, sheet: null, recoil: null, ghosts: [], ink: 1,
    top: { scale: 1, material: dir === 'toAnalysis' ? 'pixel' : 'balsa' }, speed: 0, fade: 1, landed: true, done: true };
  if (dir === 'toAnalysis') {
    f.screen = stage && Object.assign({}, stage, { shows: 'chart' });
    f.sheet = slip && Object.assign(scaled(slip, z), { tilt: REST, lift: 0 });
  } else if (dir === 'toTruss') {
    f.bar = bar; f.sheet = stage && Object.assign({}, stage, { tilt: 0, lift: 0 });
  }
  return f;
}

function frame(ms, dir, boxes, opts) {
  const b = obj(boxes), o = obj(opts), s = obj(b.stage);
  const stage = box({ x: 0, y: 0, w: s.w, h: s.h }), bar = box(b.bar), home = box(b.slip), tab = box(b.tab), none = v => v === null || v === undefined;
  const slip = home && tab ? onTab(home, tab) : home, z = home && tab ? fit(home, tab) : 1;   // z: the slip's scale at its tab
  const f = end(dir, bar, slip, stage, z), ana = dir === 'toAnalysis';
  if (!num(ms) || !(ana || dir === 'toTruss') || !stage || !bar || !(slip || none(b.slip)) || !(tab || none(b.tab))) return f;
  if (o.reduced) return ms >= FADE_MS ? f : Object.assign(f, { phase: 'fade', fade: Math.max(0, ms) / FADE_MS, done: false });

  const k = Math.max(0, ms) / lengthOf(o.length), land = facts().land;
  if (k >= 1) return f;
  const smear = within(o.smear, 0, 10, 1), gap = within(o.gap, 0, 1, .06), count = Number.isInteger(o.ghosts) ? within(o.ghosts, 0, 12, 3) : 3;
  const p = (k - A) / (1 - A), landed = k >= land, X = landed ? Math.max(1, spring(p)) : spring(p), v = landed ? 0 : speedAt(p);
  const from = slip || bar;   // toTruss: where the sheet starts
  Object.assign(f, { phase: k < A ? 'anticipate' : landed ? 'settle' : 'spring', speed: v, landed, done: false,
    top: { scale: Math.max(.05, Math.min(1, Math.abs(k - .5) * 8)), material: ana === (k >= .5) ? 'pixel' : 'balsa' } });

  if (v > 0) for (let i = 1; i <= count; i++) {
    const q = Math.max(0, p - i * gap), g = ana ? screenAt(q, bar, stage, smear) : sheetAt(q, from, stage, smear);
    f.ghosts.push(Object.assign(g, { opacity: (ana ? .22 : .25) * v / i, blur: (ana ? 2 : 2.5) * i * v }));
  }

  if (ana) {
    f.screen = f.sheet = null;
    if (k < A) {
      const q = Math.sin(Math.PI * k / A), h = bar.h * (1 - .15 * q);
      f.bar = { x: bar.x - 3 * q, y: bar.y + bar.h - h, w: bar.w * (1 + .05 * q), h };
      if (k === 0) f.bar = bar;
    } else {
      f.bar = null;
      const g = landed ? cover(mixBox(bar, stage, X), stage) : screenAt(p, bar, stage, smear);
      f.screen = { x: g.x, y: g.y, w: g.w, h: g.h, shows: g.w < .6 * stage.w ? 'words' : 'chart' };
    }
    if (slip && k >= SLIP) {
      const t = (k - SLIP) / (1 - SLIP), left = Math.pow(1 - t, 3);   // left = 1 - e, the share of the way still to go
      const at = { x: slip.x + (stage.w + slip.w / 2 - slip.x) * left, y: slip.y + (stage.h + slip.h * .2 - (slip.y + slip.h / 2)) * left, w: slip.w, h: slip.h };
      f.sheet = Object.assign(scaled(at, 1 + (z - 1) * Math.pow(unit((k - SLIP) / SMALL), 2)), { tilt: REST + .25 * left + .12 * (1 - t) * Math.sin(10 * t), lift: .2 * left });
    }
    return f;
  }

  f.bar = null; f.recoil = landed ? null : stage; f.ink = k < INK ? 1 : unit((k - INK) / (1 - INK));
  if (k < A) {
    const q = Math.sin(Math.PI * k / (2 * A));
    f.sheet = Object.assign(scaled(from, (z + (1 - z) * q) * (1 + .06 * q)), { tilt: REST + (LIFTED - REST) * q, lift: q });
  } else if (!landed) {
    f.sheet = Object.assign(sheetAt(p, from, stage, smear), { lift: 1 - X });
    const q = .015 * Math.sin(Math.PI * (k - A) / (land - A));
    f.recoil = about(stage, stage.w * (1 - 2 * q), stage.h * (1 - 2 * q));
  } else {
    f.sheet = Object.assign(cover(mixBox(from, stage, X), stage), { tilt: .4 * (X - 1), lift: 0 });
    const j = spring((k - land) / (1 - land));
    f.bar = { x: bar.x, y: bar.y + bar.h * (1 - j), w: bar.w * j, h: bar.h * j };
  }
  return f;
}

function dots(msSinceLanding, opts) {
  return obj(opts).reduced || !num(msSinceLanding) ? 1 : unit((msSinceLanding - DOT_WAIT) / DOT_MS);
}

const api = Object.freeze({ frame, dots, landing });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussSceneMotion = api;
})(typeof window !== 'undefined' ? window : globalThis);
