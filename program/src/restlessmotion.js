// ===== The restless bridge's motion: how one moment moves (RMA-87, board TE-B-2016; #144, ART-M2, ART-M3, UI-M8) =====
// Numbers: the spec "Restless bridge: what moves, and when" (creative A2, TE-B-2014), read from the Motion Lab's own code.
// It only says HOW the bridge moves. When a moment runs, what stops it and the painting are the caller's (UI-M1 to UI-M3).
// One moment = shake (shakeMs, 1600), squash (160 ms), change (900 ms), then exact rest. The caller passes the time in.
//
// frame(ms, key, opts) -> one instant of a moment, ms after its start. key = 'height' | 'panels' | 'topShape' | 'bottom'.
//   opts: wiggle 50 and part 120 (percent; 100 = 7 px), shakeMs 1600, reduced false (reduced motion: the change, and no movement).
//   { phase: 'shake' | 'squash' | 'change' | 'settle' | 'rest', t (seconds since the start),
//     amp, focus, lift (screen px: whole bridge, changing part, both books), share (the changing part's sideways share, 0 to 1),
//     squash (0 to 1 of the height; below 0 is a stretch), bob (mm, the top book), tag (the ✎ tag's size, 1 = at rest),
//     bob above 0 moves the top book DOWN; lift above 0 moves both books UP,
//     spring (0 = the old shape, 1 = the new one; it passes 1), changed (set the input when this turns true), done }
// move(pt, frame, key, view) -> { x, y }, the joint as drawn. pt = { x, y } in mm (y up, 0 at the table line).
//   view = { u: drawing units per screen px, span: 200 (mm), sx, sy: the joint as drawn at rest (y down),
//     x0: the drawn middle of the span, y0: the drawn table line }. Draw each member between its two moved joints.
// blend(from, to, spring) -> the joints { x, y } between two lists in the same order, or null when they can't be paired
//   (another count): show the new shape at once.
// settle(frame, msSince) -> the frame msSince ms after an interruption (UI-M8): every offset eases from where it was to exactly 0 in 150 ms.
//   A change already made stays, and its shape eases to the new one; one not yet made never happens.
// spring(p) -> ART-M2's spring by itself, for other motions (scenemotion.js): 0 at p <= 0, exactly 1 at p >= 1, and 1 for a bad p.
// A bad key, time or field gives the rest shape, never NaN and never a throw (CODE-N2). Pure: no DOM, no app state, no timer (CODE-F5).
(function (root) {
'use strict';

const PX = 7, SQUASH_MS = 160, CHANGE_MS = 900, SETTLE_MS = 150;   // PX: screen px at 100 %
const EDGE = 1e-3;   // mm: a joint this close to the table line counts as on it
// which joints belong to the part about to change (by their height y in mm), and its sideways share
const PARTS = {
  height: { share: .12, has: y => y > EDGE },
  topShape: { share: .35, has: y => y > EDGE },
  bottom: { share: .25, has: y => y <= EDGE },
  panels: { share: .85, has: () => true },
};
const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' ? v : {};
const partOf = key => typeof key === 'string' && Object.prototype.hasOwnProperty.call(PARTS, key) ? PARTS[key] : null;
const smooth = q => q * q * (3 - 2 * q);

const still = (share, changed) => ({ phase: 'rest', t: 0, amp: 0, focus: 0, lift: 0, share, squash: 0, bob: 0, tag: 1, spring: changed ? 1 : 0, changed, done: true });

// ART-M2: a damped step response, 8 % overshoot, stiffness 7, with a smoothstep tail over the last 8 % so it lands exactly on 1
const OS = Math.log(.08), ZETA = -OS / Math.sqrt(Math.PI * Math.PI + OS * OS), W = 7, ROOT = Math.sqrt(1 - ZETA * ZETA);
function springAt(p) {
  const x = 1 - Math.exp(-ZETA * W * p) * (Math.cos(W * ROOT * p) + ZETA / ROOT * Math.sin(W * ROOT * p));
  return x + (1 - x) * smooth(Math.max(0, Math.min(1, (p - .92) / .08)));
}
const spring = p => !num(p) || p >= 1 ? 1 : p <= 0 ? 0 : springAt(p);

function frame(ms, key, opts) {
  const part = partOf(key), o = obj(opts);
  if (!part || !num(ms)) return still(part ? part.share : 0, false);
  if (o.reduced) return still(part.share, true);
  const pct = (v, d) => num(v) && v >= 0 ? v : d;
  const wiggle = pct(o.wiggle, 50), pulse = pct(o.part, 120), A = PX * wiggle / 100, F = PX * pulse / 100;
  const shakeMs = num(o.shakeMs) && o.shakeMs > 0 ? o.shakeMs : 1600;
  ms = Math.max(0, ms);
  const t = ms / 1000, f = Object.assign(still(part.share, false), { t, done: false });
  if (ms < shakeMs) {
    const p = ms / shakeMs, r = Math.min(1, 1.6 * p);
    f.phase = 'shake';
    f.amp = A * Math.min(1, 4 * p) * (1 - .35 * p); f.focus = F * r * r;
    f.tag = 1 + .072 * (pulse / 120) * r * Math.sin(26.3 * t); f.bob = .6 * (wiggle / 50) * (1 - p) * Math.sin(16 * t);
  } else if (ms < shakeMs + SQUASH_MS) {
    f.phase = 'squash';
    f.amp = .4 * A; f.focus = .5 * F; f.squash = .07 * Math.sin(Math.PI * (ms - shakeMs) / SQUASH_MS);
  } else if (ms < shakeMs + SQUASH_MS + CHANGE_MS) {
    const p = (ms - shakeMs - SQUASH_MS) / CHANGE_MS;
    f.phase = 'change'; f.changed = true;
    f.focus = .5 * F * (1 - p); f.spring = springAt(p); f.bob = 3.6 * (1 - p) * Math.sin(14 * p);
    if (key === 'panels') f.squash = -.06 * (1 - p) * Math.cos(9 * p);   // a new web can't morph: it stretches and rings out
    f.tag = (1 + .8 * (1 - p) * Math.exp(-6 * p) * Math.sin(14 * p)) * (1 + .25 * Math.max(0, 1 - 1.8 * p));
  } else return Object.assign(still(part.share, true), { t });
  f.lift = .4 * f.amp;
  return f;
}

function move(pt, fr, key, view) {
  const q = obj(pt), f = obj(fr), v = obj(view), part = partOf(key);
  const rest = { x: num(v.sx) ? v.sx : 0, y: num(v.sy) ? v.sy : 0 };
  if (!part || ![q.x, q.y, f.t, f.amp, f.focus, f.share, f.squash, v.u, v.span, v.sx, v.sy, v.x0, v.y0].every(num) || !(v.u > 0) || !(v.span > 0)) return rest;
  let { x, y } = rest;
  if (f.squash) { x += (v.sx - v.x0) * f.squash * .35; y = v.y0 - (v.y0 - v.sy) * (1 - f.squash); }
  if ((f.amp || f.focus) && q.x >= 0 && q.x <= v.span) {
    const e = Math.sin(Math.PI * q.x / v.span), t = f.t;
    let dx = .35 * f.amp * e * Math.cos(15 * t + .06 * q.y), dy = f.amp * e * Math.sin(18 * t + .05 * q.x);
    if (f.focus && part.has(q.y)) {
      const k = f.focus * (.35 + .65 * e);
      dx += k * f.share * Math.sin(23 * t + .07 * q.x + 1.3); dy += k * (1 - f.share) * Math.sin(27 * t + .09 * q.x);
    }
    x += dx * v.u; y += dy * v.u;
  }
  return num(x) && num(y) ? { x, y } : rest;
}

function blend(from, to, spring) {
  if (!Array.isArray(from) || !Array.isArray(to) || from.length !== to.length || !num(spring)) return null;
  const out = [], at = (a, b) => spring === 1 ? b : a + (b - a) * spring;   // exactly the new shape at 1, whatever the float rounding
  for (let i = 0; i < to.length; i++) {
    const a = obj(from[i]), b = obj(to[i]);
    if (![a.x, a.y, b.x, b.y].every(num)) return null;
    out.push({ x: at(a.x, b.x), y: at(a.y, b.y) });
  }
  return out;
}

function settle(fr, msSince) {
  const f = obj(fr), changed = f.changed === true, share = num(f.share) ? f.share : 0;
  if (!num(msSince) || msSince >= SETTLE_MS || ![f.t, f.amp, f.focus, f.lift, f.squash, f.bob, f.tag, f.spring].every(num)) return still(share, changed);
  const k = 1 - smooth(Math.max(0, msSince) / SETTLE_MS);   // t stays where it was, so each joint goes straight home
  return { phase: 'settle', t: f.t, amp: f.amp * k, focus: f.focus * k, lift: f.lift * k, share, squash: f.squash * k, bob: f.bob * k,
    tag: 1 + (f.tag - 1) * k, spring: changed ? 1 + (f.spring - 1) * k : 0, changed, done: false };
}

const api = Object.freeze({ frame, move, blend, settle, spring });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussRestlessMotion = api;
})(typeof window !== 'undefined' ? window : globalThis);
