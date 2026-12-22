// ===== Group select: the group of picked dots as one plain value (RMA-85; board TE-B-1959, TE-B-1940 (2b); #148, UI-C2) =====
// A group is a plain list of sweep rows (the row objects SweepState.rows() gives), each once, in the order they were picked. The caller
//   keeps it; every function returns a new list and never changes its inputs. Nothing calls this yet (the group-select row wires it in beta.4).
// inBox(pts, box) -> the rows whose dot is in the box (edges included): pts is the list the charts keep ([{ p, x, y }], tradePts or c3v.pts),
//   box is { x0, y0, x1, y1 } in the same pixels, its corners in any order.
// add(group, rows): Shift+drag with a group already there. toggle(group, row): Shift+click. invert(group, all): every row of all not in the
//   group, in all's order. clear() -> the empty group.
// size(group) -> how many rows it holds; size(group, all) counts only those still in all.
// mark(group, all, mode) -> one entry per row of all, in order: 'in', or for the rest mode: 'dim' (Dim others; also for any other value) or
//   'hide' (Hide others). When no row of all is in the group, every row is 'in', so an empty or left-over group never dims the whole chart.
// ROW IDENTITY: a row is in the group when it is the same object. The rows stay the same objects across repaints, zoom and a view reset
//   (UI-C7), and a new sweep, a loaded sweep file or a reload makes new ones, so an old group matches nothing there. The old list itself
//   keeps its rows (and their memory) until the caller drops it with clear().
// A row with noResult is never in a group (UI-I10), whichever way it comes in.
// Bad input never throws (CODE-N2): a group that isn't a list counts as empty, a bad box or pts picks nothing, and a bad row or list to add or
//   toggle leaves the group as it was. Pure: no DOM, no app state, no storage (CODE-F1).
(function (root) {
'use strict';

const can = r => r !== null && typeof r === 'object' && !r.noResult;   // a row a group may hold
const setOf = rows => { const s = new Set(); if (Array.isArray(rows)) for (const r of rows) if (can(r)) s.add(r); return s; };

function inBox(pts, box) {
  if (!Array.isArray(pts) || !box || ![box.x0, box.y0, box.x1, box.y1].every(Number.isFinite)) return [];
  const l = Math.min(box.x0, box.x1), r = Math.max(box.x0, box.x1), t = Math.min(box.y0, box.y1), b = Math.max(box.y0, box.y1), out = new Set();
  for (const q of pts) if (q && q.x >= l && q.x <= r && q.y >= t && q.y <= b && can(q.p)) out.add(q.p);   // a NaN x or y is in no box
  return [...out];
}
function add(group, rows) {
  const s = setOf(group);
  for (const r of setOf(rows)) s.add(r);
  return [...s];
}
function toggle(group, row) {
  const s = setOf(group);
  if (can(row) && !s.delete(row)) s.add(row);
  return [...s];
}
function invert(group, all) {
  const s = setOf(group);
  return [...setOf(all)].filter(r => !s.has(r));
}
const clear = () => [];
function size(group, all) {
  const s = setOf(group);
  if (all === undefined) return s.size;
  let n = 0;
  for (const r of setOf(all)) if (s.has(r)) n++;
  return n;
}
function mark(group, all, mode) {
  if (!Array.isArray(all)) return [];
  const s = setOf(group), rest = all.some(r => s.has(r)) ? (mode === 'hide' ? 'hide' : 'dim') : 'in';
  return Array.from(all, r => s.has(r) ? 'in' : rest);
}

const api = Object.freeze({ inBox, add, toggle, invert, clear, size, mark });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussGroup = api;
})(typeof window !== 'undefined' ? window : globalThis);
