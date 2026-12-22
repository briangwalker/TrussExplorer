// ===== 'What do these share?': rank the inputs a group of sweep rows has in common (RMA-83; board TE-B-1943, TE-B-1940 (2); #148, UI-C3) =====
// rank(group, all, dims) -> [{ dim, score, groupValues, allValues }], best first. group and all are lists of sweep rows (plain objects,
//   as SweepState.rows() gives them); dims is the list of input keys to rank, passed in by the caller (the app passes GROUP_DIMS from
//   60-sweep.js), so this file imports nothing. Group select's panel only paints the list; nothing calls it yet (the group-select row
//   wires it in beta.4).
// THE MEASURE (the Math Consultant's, on #765; it replaced Shannon entropy, which scores a small random group high by chance, more so on
//   a dim with many values): score = 1 - M_group / M_all, clamped to 0..1, where M is the mean difference over all pairs of different rows.
//   The difference is |a - b| when every value of the dim in all is a number; otherwise (any string, boolean or null in all) it is 0 for
//   the same value and 1 for two different ones. all decides which, never the group, so group's rows should come from all.
//   1 means the whole group shares one value of something that varies in the sweep; about 0 means the group is as mixed as the sweep (a
//   random group's expected M is M_all), and more mixed is clamped to 0. Values close together score higher than values far apart.
//   On purpose: a group split between both ends of a numeric dim (say heights 10 and 100) scores 0; groupValues still shows the two values.
//   A group of one row scores 1 on every dim. A dim with one value in the whole sweep (M_all = 0) is left out.
// Values: a finite number is compared after rounding to 1e-6; a string or a boolean as it is; a missing key, null, NaN, an infinity or
//   any other kind of value counts as null. groupValues and allValues are the distinct values with their counts, [{ value, count }],
//   sorted numbers (ascending), then strings, then false, true, then null, so the panel can say 'all panels = 6' or 'height 60-80 of 40-120'.
// Order: score high to low; equal scores keep the order of dims. A dim that isn't a string, or repeats an earlier one, is skipped.
// An empty group or an empty all (or one that isn't a list) gives []. Pure: no DOM, no app state, no storage; the inputs aren't changed.
(function (root) {
'use strict';

const ROUND = 1e6;   // numbers are compared after rounding to 1e-6
const keyOf = v => typeof v === 'number' ? (Number.isInteger(v) ? v || 0 : isFinite(v) ? (Math.round(v * ROUND) / ROUND) || 0 : null)   // || 0: -0 counts as 0
  : typeof v === 'string' || typeof v === 'boolean' ? v : null;
const KIND = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : typeof v === 'boolean' ? 2 : 3;
const cmp = (a, b) => KIND(a.value) - KIND(b.value) || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0);

// distinct values with counts, sorted, for every dim at once: one pass over the rows, each row's dims read together (row by row is
// several times faster than dim by dim over 100 000 objects). One Map lookup per cell, and none while a dim repeats the raw value of
// the row before (a sweep's rows come in runs). Map keys keep 1 and '1' apart; NaN never gets here.
function countAll(rows, dims) {
  const D = dims.length, maps = [], vals = [], cnt = [], lastRaw = new Array(D), lastJ = new Array(D).fill(-1);
  for (let d = 0; d < D; d++) { maps.push(new Map()); vals.push([]); cnt.push([]); }
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], ok = r !== null && typeof r === 'object';
    for (let d = 0; d < D; d++) {
      const raw = ok ? r[dims[d]] : null;   // a missing key reads undefined: null
      if (lastJ[d] >= 0 && raw === lastRaw[d]) { cnt[d][lastJ[d]]++; continue; }
      const v = keyOf(raw);
      let j = maps[d].get(v);
      if (j === undefined) { j = vals[d].length; maps[d].set(v, j); vals[d].push(v); cnt[d].push(0); }
      cnt[d][j]++; lastRaw[d] = raw; lastJ[d] = j;
    }
  }
  return vals.map((vs, d) => vs.map((value, j) => ({ value, count: cnt[d][j] })).sort(cmp));
}

// mean difference between two different rows, from a sorted count list: |a - b| when num, else 0 (same value) or 1 (different). One pass:
// each value is paired with the n rows before it, whose values add up to sx.
function spread(list, num) {
  let sum = 0, n = 0, sx = 0;
  for (const { value, count } of list) {
    sum += num ? count * (value * n - sx) : count * n;
    n += count; if (num) sx += count * value;
  }
  return n < 2 ? 0 : sum / (n * (n - 1) / 2);
}

function rank(group, all, dims) {
  if (!Array.isArray(group) || !Array.isArray(all) || !Array.isArray(dims) || !group.length || !all.length) return [];
  const seen = new Set(), use = [];
  for (const dim of dims) if (typeof dim === 'string' && !seen.has(dim)) { seen.add(dim); use.push(dim); }
  const allC = countAll(all, use), keep = use.map((_, d) => allC[d].length >= 2);   // one value in the whole sweep: M_all = 0, left out
  const kept = use.filter((_, d) => keep[d]), groupC = countAll(group, kept), out = [];
  let k = 0;
  use.forEach((dim, d) => {
    if (!keep[d]) return;
    const allValues = allC[d], groupValues = groupC[k++];
    const num = allValues.every(v => typeof v.value === 'number');   // from all, never from the group
    const mAll = spread(allValues, num), mGroup = groupValues.length < 2 ? 0 : spread(groupValues, num);
    out.push({ dim, score: Math.min(1, Math.max(0, 1 - mGroup / mAll)), groupValues, allValues, i: out.length });
  });
  out.sort((a, b) => b.score - a.score || a.i - b.i);
  return out.map(({ dim, score, groupValues, allValues }) => ({ dim, score, groupValues, allValues }));
}

const api = Object.freeze({ rank });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussShare = api;
})(typeof window !== 'undefined' ? window : globalThis);
