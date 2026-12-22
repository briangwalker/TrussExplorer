// ===== Pencil member lines: where each stroke of a member goes (RMA-86; board TE-B-2009; #221, ART-D6, UI-T8) =====
// strokes(m, style, u, opts) -> the lines to paint for one member, back to front: [{ x1, y1, x2, y2, w, cap, opacity, role }].
//   m = { k, x1, y1, x2, y2, w }: the member's index, its ends and today's width, in the drawing's units.
//   u = drawing units per screen px: ART-D6 gives its offsets in px, and the drawing is in mm.
//   style 'pencil' (stroke D): three passes (role 'pass') side by side across the line, each a little narrower than today's line.
//     opts.twoPass true = the agreed fallback of two passes (TE-B-1242 2b). Off unless asked for.
//   style 'pen' (stroke C): a wide highlighter band (role 'highlighter') that runs past both ends and slips a little sideways, then a
//     thin ruled pen line (role 'pen') exactly on the member.
//   any other style: today's plain line (role 'plain'); u isn't used.
// PAINTING: line i of every member belongs to one layer. Paint layer by layer, with the opacity on the layer's group, not on each line,
//   so the joints, where members cross, don't get darker (the mock-up TE-B-1229 does this).
// The small shifts come from k alone, so a redraw never shimmers, and swapping a member's ends moves nothing.
// Every line is unbroken end to end (UI-A17). No colour in here: the caller keeps the meaning hues (UI-A18). The wobble, the grain and
//   streak masks, multiply and the line for hit-testing are the caller's too.
// A zero-length member, or a bad or missing number, gives [], never NaN and never a throw (CODE-N2). Pure: no DOM, no app state (CODE-F5).
(function (root) {
'use strict';

const PASSES = [-.75, .1, .8], TWO_PASSES = [-.4, .4], PASS_SHIFT = .15, PASS_W = .82, PASS_OPACITY = .78;    // px, px, px, x today's width
const BAND_W = 1.75, BAND_OPACITY = .55, BAND_SLIP = .8, BAND_PAST = [2, 4], PEN_W = 1.7;                     // x today's width, -, px, px, px
const num = v => typeof v === 'number' && isFinite(v);
const part = n => { const v = n * .6180339887498949; return v - Math.floor(v); };   // 0 to 1, spread evenly: no two members near each other match
const shift = (k, i, max) => max * (2 * part(4 * k + i) - 1);                       // the member's own shift number i, within -max to max

function strokes(m, style, u, opts) {
  const q = m && typeof m === 'object' ? m : {};
  if (!Number.isSafeInteger(q.k) || ![q.x1, q.y1, q.x2, q.y2, q.w].every(num) || !(q.w > 0)) return [];
  const swap = q.x1 > q.x2 || (q.x1 === q.x2 && q.y1 > q.y2);   // the same way round whichever end comes first
  const [ax, ay, bx, by] = swap ? [q.x2, q.y2, q.x1, q.y1] : [q.x1, q.y1, q.x2, q.y2], L = Math.hypot(bx - ax, by - ay);
  if (!num(L) || !(L > 0)) return [];
  const ux = (bx - ax) / L, uy = (by - ay) / L;
  // a line beside the member: side px across it, and past px beyond each end
  const line = (side, past0, past1, w, cap, opacity, role) => ({
    x1: ax - uy * side * u - ux * past0 * u, y1: ay + ux * side * u - uy * past0 * u,
    x2: bx - uy * side * u + ux * past1 * u, y2: by + ux * side * u + uy * past1 * u, w, cap, opacity, role });
  if (style !== 'pencil' && style !== 'pen') return [{ x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2, w: q.w, cap: 'round', opacity: 1, role: 'plain' }];
  if (!num(u) || !(u > 0)) return [];
  let out;
  if (style === 'pencil') {
    const passes = opts && opts.twoPass === true ? TWO_PASSES : PASSES;
    out = passes.map((o, i) => line(o + shift(q.k, i, PASS_SHIFT), 0, 0, PASS_W * q.w, 'round', PASS_OPACITY, 'pass'));
  } else {
    const [lo, hi] = BAND_PAST, past = i => lo + (hi - lo) * part(4 * q.k + i);
    out = [line(shift(q.k, 0, BAND_SLIP), past(1), past(2), BAND_W * q.w, 'butt', BAND_OPACITY, 'highlighter'),
      line(0, 0, 0, PEN_W * u, 'butt', 1, 'pen')];
  }
  return out.every(l => [l.x1, l.y1, l.x2, l.y2, l.w].every(num)) ? out : [];
}

const api = Object.freeze({ strokes });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussPencil = api;
})(typeof window !== 'undefined' ? window : globalThis);
