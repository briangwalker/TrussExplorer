// TrussGroup (src/group.js; RMA-85, board TE-B-1959): group select's group as one pure unit. Spec: UI-C2, UI-C7, UI-I10 (#148), CODE-F1, CODE-N2.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '..', 'src');
const G = require(path.join(SRC, 'group.js'));

// ten rows on a line, 10 px apart; row 4 has no result
const rows = () => Array.from({ length: 10 }, (_, i) => i === 4 ? { id: i, noResult: 'G5' } : { id: i });
const ptsOf = all => all.map((p, i) => ({ p, x: i * 10, y: 50 }));
const ids = g => g.map(r => r.id);
const same = (a, b, msg) => { assert.strictEqual(a.length, b.length, msg); a.forEach((r, i) => assert.strictEqual(r, b[i], msg)); };   // the same objects

test('inBox: corners in any order, edges included, nothing outside', () => {
  const all = rows(), pts = ptsOf(all);
  for (const box of [{ x0: 10, y0: 40, x1: 30, y1: 60 }, { x0: 30, y0: 60, x1: 10, y1: 40 }, { x0: 30, y0: 40, x1: 10, y1: 60 }, { x0: 10, y0: 60, x1: 30, y1: 40 }])
    same(G.inBox(pts, box), [all[1], all[2], all[3]], JSON.stringify(box));
  same(G.inBox(pts, { x0: 10, y0: 50, x1: 10, y1: 50 }), [all[1]], 'a box with no area on a dot');
  assert.deepStrictEqual(G.inBox(pts, { x0: 10.01, y0: 40, x1: 19.99, y1: 60 }), [], 'just inside the edges: none');
  assert.deepStrictEqual(G.inBox(pts, { x0: 0, y0: 50.01, x1: 90, y1: 60 }), [], 'y counts too');
});

test('a noResult row is never picked by inBox, add, toggle or invert (UI-I10)', () => {
  const all = rows(), bad = all[4], box = { x0: 0, y0: 0, x1: 100, y1: 100 };
  assert.deepStrictEqual(ids(G.inBox(ptsOf(all), box)), [0, 1, 2, 3, 5, 6, 7, 8, 9]);
  assert.deepStrictEqual(ids(G.add([all[0]], all)), [0, 1, 2, 3, 5, 6, 7, 8, 9]);
  same(G.toggle([all[0]], bad), [all[0]]);
  assert.deepStrictEqual(ids(G.invert([all[0]], all)), [1, 2, 3, 5, 6, 7, 8, 9]);
  assert.deepStrictEqual(ids(G.invert([], all)), [0, 1, 2, 3, 5, 6, 7, 8, 9]);
  const late = { id: 99 }, g = G.add([], [late]); late.noResult = 'M2';   // refused after it was picked
  assert.strictEqual(G.size(g), 0);
  assert.deepStrictEqual(G.add(g, []), []);
});

test('add keeps the group, adds the new rows once each; toggle adds then removes', () => {
  const all = rows(), g = G.add(G.clear(), [all[1], all[2]]);
  const more = G.add(g, [all[2], all[3], all[3]]);
  same(more, [all[1], all[2], all[3]]);
  same(G.toggle(more, all[3]), g, 'add then toggle off gives the first group');
  same(G.toggle(G.toggle(g, all[7]), all[7]), g);
  same(G.toggle(g, all[1]), [all[2]]);
  assert.deepStrictEqual(G.toggle(g, { id: 1 }), [all[1], all[2], { id: 1 }], 'an equal but different object is another row');
});

test('invert twice gives the group back', () => {
  const all = rows(), g = [all[1], all[5], all[9]];
  same(G.invert(G.invert(g, all), all), g);
  const mixed = [all[9], all[1]];
  assert.deepStrictEqual(new Set(G.invert(G.invert(mixed, all), all)), new Set(mixed), 'the same rows, in the order of all');
  assert.deepStrictEqual(G.invert(G.invert([], all), all), []);
});

test('mark: one entry per row in order, for both modes and for an empty group', () => {
  const all = rows().slice(0, 5), g = [all[1], all[3]];
  assert.deepStrictEqual(G.mark(g, all, 'dim'), ['dim', 'in', 'dim', 'in', 'dim']);
  assert.deepStrictEqual(G.mark(g, all, 'hide'), ['hide', 'in', 'hide', 'in', 'hide']);
  assert.deepStrictEqual(G.mark(g, all, 'other'), G.mark(g, all, 'dim'), 'an unknown mode dims');
  assert.deepStrictEqual(G.mark(G.clear(), all, 'hide'), Array(5).fill('in'));
  assert.deepStrictEqual(G.mark(g, [], 'dim'), []);
});

test('row identity: a new sweep (new objects, equal values) leaves the old group matching nothing', () => {
  const all = rows(), g = [all[1], all[2]], fresh = rows();
  assert.deepStrictEqual(G.mark(g, fresh, 'hide'), Array(10).fill('in'), 'nothing is hidden');
  assert.strictEqual(G.size(g), 2);
  assert.strictEqual(G.size(g, fresh), 0);
  assert.strictEqual(G.size(g, all.slice().reverse()), 2, 'the same objects in another order or list still count');
  assert.strictEqual(G.size(g, all.filter(r => r !== all[2])), 1, 'a row taken out of the sweep');
});

test('clear and size', () => {
  assert.deepStrictEqual(G.clear(), []);
  assert.notStrictEqual(G.clear(), G.clear(), 'a new list each time');
  assert.strictEqual(G.size(G.clear()), 0);
});

test('bad input gives the empty group (or leaves the group as it was), never a throw', () => {
  const all = rows(), pts = ptsOf(all), box = { x0: 0, y0: 0, x1: 100, y1: 100 }, g = [all[1]];
  const junk = [undefined, null, 7, NaN, 'abc', true, {}, () => 1];
  for (const j of junk) {
    assert.deepStrictEqual(G.inBox(j, box), []);
    assert.deepStrictEqual(G.inBox(pts, j), []);
    assert.deepStrictEqual(G.add(j, j), []);
    assert.deepStrictEqual(G.invert(j, j), []);
    assert.deepStrictEqual(G.mark(g, j, 'dim'), []);
    assert.strictEqual(G.size(j), 0);
    same(G.add(g, j), g);
    same(G.add(j, g), g);
    assert.deepStrictEqual(G.mark(j, all, 'hide'), Array(10).fill('in'));
  }
  for (const j of [undefined, null, 7, NaN, 'abc', true]) { same(G.toggle(g, j), g); assert.deepStrictEqual(G.toggle(j, j), []); }
  for (const k of ['x0', 'y0', 'x1', 'y1']) for (const v of [NaN, Infinity, '5', undefined]) assert.deepStrictEqual(G.inBox(pts, { ...box, [k]: v }), [], k + ' ' + v);
  assert.deepStrictEqual(G.inBox([null, 7, {}, { p: all[0], x: NaN, y: 5 }, { p: null, x: 5, y: 5 }, { p: all[1], x: 5, y: 5 }], box), [all[1]]);
  assert.deepStrictEqual(G.add([null, 3, all[0]], [undefined, 'x', all[1]]), [all[0], all[1]]);
});

test('the inputs are not changed, and every result is a new list', () => {
  const all = rows(), pts = ptsOf(all), g = [all[1], all[2]], box = { x0: 30, y0: 60, x1: 10, y1: 40 };
  const before = structuredClone([all, pts, g, box]);
  [all, pts, g, box].forEach(Object.freeze); all.forEach(Object.freeze); pts.forEach(Object.freeze);
  const outs = [G.inBox(pts, box), G.add(g, all), G.add(g, []), G.toggle(g, all[1]), G.toggle(g, all[8]), G.toggle(g, null), G.invert(g, all), G.mark(g, all, 'dim')];
  G.size(g, all);
  assert.deepStrictEqual([all, pts, g, box], before);
  for (const o of outs) assert.ok(o !== g && o !== all && !Object.isFrozen(o));
});

test('the API is one frozen object, no DOM, no storage, no require', () => {
  assert.ok(Object.isFrozen(G));
  assert.deepStrictEqual(Object.keys(G), ['inBox', 'add', 'toggle', 'invert', 'clear', 'size', 'mark']);
  const src = fs.readFileSync(path.join(SRC, 'group.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  for (const bad of ['document', 'localStorage', 'indexedDB', 'fetch(', 'require(', 'eval(', 'Function(', 'S.']) assert.ok(!src.includes(bad), bad);
});

test('100 000 points in a box in under 50 ms', () => {
  const pts = Array.from({ length: 100000 }, (_, i) => ({ p: { id: i }, x: i % 1000, y: Math.floor(i / 1000) }));
  const box = { x0: 900, y0: 90, x1: 100, y1: 10 };
  G.inBox(pts, box);   // warm up
  let best = Infinity, got = null;
  for (let k = 0; k < 3; k++) { const t = process.hrtime.bigint(); got = G.inBox(pts, box); best = Math.min(best, Number(process.hrtime.bigint() - t) / 1e6); }
  console.log(`# group.inBox 100000 points (${got.length} in the box): ${best.toFixed(1)} ms`);
  assert.strictEqual(got.length, 801 * 81);
  assert.ok(best < 50, best + ' ms');
});
