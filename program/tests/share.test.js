// TrussShare (src/share.js; RMA-83, board TE-B-1943): 'What do these share?' as one pure unit. Spec: UI-C3 (#148), CODE-F1, CODE-N2.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '..', 'src');
const S = require(path.join(SRC, 'share.js'));

// a small sweep: height 3 values x panels 3 values x pattern 2, bookKg constant
const ALL = [];
for (const height of [40, 60, 80]) for (const panels of [4, 6, 8]) for (const pattern of ['pratt', 'warren']) ALL.push({ height, panels, pattern, bookKg: 2 });
const DIMS = ['height', 'panels', 'pattern', 'bookKg'];
const byDim = list => Object.fromEntries(list.map(r => [r.dim, r]));

test('a dim that is constant in all is left out', () => {
  const out = S.rank(ALL.slice(0, 5), ALL, DIMS);
  assert.ok(!out.some(r => r.dim === 'bookKg'), 'bookKg has one value in the sweep');
  assert.deepStrictEqual(out.map(r => r.dim).sort(), ['height', 'panels', 'pattern']);
});

test('a group that shares one value of a dim scores 1 on it', () => {
  const g = ALL.filter(r => r.panels === 6);
  const d = byDim(S.rank(g, ALL, DIMS));
  assert.strictEqual(d.panels.score, 1);
  assert.deepStrictEqual(d.panels.groupValues, [{ value: 6, count: 6 }]);
  assert.deepStrictEqual(d.panels.allValues, [{ value: 4, count: 6 }, { value: 6, count: 6 }, { value: 8, count: 6 }]);
  assert.strictEqual(S.rank(g, ALL, DIMS)[0].dim, 'panels');
});

test('group = all scores 0 on every dim', () => {
  const out = S.rank(ALL, ALL, DIMS);
  assert.strictEqual(out.length, 3);
  for (const r of out) assert.strictEqual(r.score, 0, r.dim);
  assert.deepStrictEqual(out.map(r => r.dim), ['height', 'panels', 'pattern'], 'all tied: the order of dims');
});

test('ordering: best first; equal scores keep the order of dims', () => {
  const g = ALL.filter(r => r.height === 80 && r.pattern === 'warren');   // shares height and pattern, mixed panels
  const out = S.rank(g, ALL, DIMS);
  assert.deepStrictEqual(out.map(r => [r.dim, r.score]), [['height', 1], ['pattern', 1], ['panels', 0]]);
  assert.deepStrictEqual(S.rank(g, ALL, ['pattern', 'panels', 'height']).map(r => r.dim), ['pattern', 'height', 'panels'], 'tie order follows dims');
  // a part share is between 0 and 1: two of three heights
  const two = byDim(S.rank(ALL.filter(r => r.height !== 40), ALL, DIMS)).height.score;
  assert.ok(two > 0 && two < 1, String(two));
  assert.ok(Math.abs(two - 37 / 88) < 1e-12, 'mean pairwise difference: 1 - (120 / 11) / (320 / 17) = 37/88');
});

test('numbers: neighbouring values score higher than the same number of spread-out ones; both ends score 0', () => {
  const all = Array.from({ length: 73 }, (_, i) => ({ h: 10 + i * 1.25 }));   // 73 heights, 10 to 100
  const score = g => S.rank(g, all, ['h'])[0].score;
  const near = score(all.slice(20, 29)), far = score(all.filter((_, i) => i % 9 === 0));   // nine heights each
  assert.ok(near > 0.8 && near < 1, 'nine neighbours: ' + near);
  assert.strictEqual(far, 0, 'nine heights across the whole sweep');
  const ends = S.rank([all[0], all[0], all[72], all[72]], all, ['h'])[0];
  assert.strictEqual(ends.score, 0, 'split between both ends: 0 on purpose');
  assert.deepStrictEqual(ends.groupValues, [{ value: 10, count: 2 }, { value: 100, count: 2 }]);
});

test('a string or a null anywhere in all: same / not same, however far apart the numbers are', () => {
  for (const odd of [null, 'auto', true]) {
    const all = [{ x: 1 }, { x: 2 }, { x: 100 }, { x: odd }];   // 6 pairs, all different: M_all = 1
    const score = g => S.rank(g, all, ['x'])[0].score;
    // three rows, one of the three pairs the same: M_group = 2/3, for near and far numbers alike; the group itself is all numbers
    for (const g of [[1, 1, 2], [1, 1, 100]]) assert.ok(Math.abs(score(g.map(x => ({ x }))) - 1 / 3) < 1e-12, String(odd) + ' ' + g);
    assert.strictEqual(score([{ x: 1 }, { x: 2 }]), 0, 'two different values');
    assert.strictEqual(score([{ x: odd }, { x: odd }]), 1, 'the odd value shared');
  }
});

test('a group more mixed than the sweep is clamped to 0', () => {
  const all = [{ a: 1 }, { a: 1 }, { a: 1 }, { a: 2 }];
  const out = S.rank([{ a: 1 }, { a: 2 }], all, ['a']);
  assert.strictEqual(out[0].score, 0);
});

test('a missing key counts as the value null, sorted last', () => {
  const all = [{ x: 1 }, { x: 2 }, {}, { x: null }, null];
  const d = byDim(S.rank([{}, { x: null }], all, ['x']));
  assert.deepStrictEqual(d.x.allValues, [{ value: 1, count: 1 }, { value: 2, count: 1 }, { value: null, count: 3 }]);
  assert.deepStrictEqual(d.x.groupValues, [{ value: null, count: 2 }]);
  assert.strictEqual(d.x.score, 1);
  // NaN, infinities and objects count as null too
  assert.deepStrictEqual(byDim(S.rank([{ x: NaN }], [{ x: NaN }, { x: Infinity }, { x: {} }, { x: 3 }], ['x'])).x.allValues,
    [{ value: 3, count: 1 }, { value: null, count: 3 }]);
});

test('numbers are compared after rounding to 1e-6; 1 and "1" stay apart; values sort numbers, strings, booleans, null', () => {
  const all = [{ h: 0.1 + 0.2 }, { h: 0.3 }, { h: 0.3000001 }, { h: 0.300001 }, { h: -0 }, { h: 0 }];
  assert.deepStrictEqual(byDim(S.rank(all, all, ['h'])).h.allValues, [{ value: 0, count: 2 }, { value: 0.3, count: 3 }, { value: 0.300001, count: 1 }]);
  const mix = [{ k: true }, { k: 'b' }, { k: 2 }, { k: '1' }, { k: 1 }, { k: false }, {}];
  assert.deepStrictEqual(byDim(S.rank(mix, mix, ['k'])).k.allValues.map(v => v.value), [1, 2, '1', 'b', false, true, null]);
});

test('empty inputs give []; bad dims are skipped', () => {
  assert.deepStrictEqual(S.rank([], ALL, DIMS), []);
  assert.deepStrictEqual(S.rank(ALL, [], DIMS), []);
  assert.deepStrictEqual(S.rank(ALL, ALL, []), []);
  assert.deepStrictEqual(S.rank(null, ALL, DIMS), []);
  assert.deepStrictEqual(S.rank(ALL, undefined, DIMS), []);
  assert.deepStrictEqual(S.rank(ALL, ALL, 'height'), []);
  assert.deepStrictEqual(S.rank(ALL.slice(0, 2), ALL, ['height', 7, null, 'height']).map(r => r.dim), ['height'], 'non-string and repeated dims skipped');
});

test('the input arrays are not changed', () => {
  const all = JSON.parse(JSON.stringify(ALL)), g = all.filter(r => r.panels === 4), dims = DIMS.slice();
  const before = JSON.stringify([g, all, dims]);
  S.rank(g, all, dims);
  assert.strictEqual(JSON.stringify([g, all, dims]), before);
  assert.deepStrictEqual(all, ALL);
});

test('the API is one frozen object, no DOM, no storage, no require', () => {
  assert.ok(Object.isFrozen(S)); assert.deepStrictEqual(Object.keys(S), ['rank']);
  const src = fs.readFileSync(path.join(SRC, 'share.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  for (const bad of ['document', 'localStorage', 'indexedDB', 'fetch(', 'require(', 'eval(', 'Function(', 'S.']) assert.ok(!src.includes(bad), bad);
});

// The limit is a ratio, not milliseconds: a fixed 200 ms failed on a slow or busy machine (TE-B-2022). The yardstick does the least any
// ranking must do, on the same rows in the same run: read every cell once and count it in a Map. rank() takes about as long.
test('100 000 rows x 20 dims ranks in under twice the time of one plain count of the same cells', () => {
  const dims = Array.from({ length: 20 }, (_, j) => 'd' + j);
  const all = [];
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 100000; i++) { const r = {}; dims.forEach((d, j) => { r[d] = j % 3 === 0 ? ['a', 'b', 'c', 'd'][Math.floor(rnd() * 4)] : Math.floor(rnd() * (2 + j)) * 10; }); all.push(r); }
  const group = all.filter(r => r.d1 === 0);
  const count = () => {
    const maps = dims.map(() => new Map());
    for (const rows of [all, group]) for (const r of rows) for (let j = 0; j < dims.length; j++) { const v = r[dims[j]]; maps[j].set(v, (maps[j].get(v) || 0) + 1); }
    return maps;
  };
  const ms = f => { const t = process.hrtime.bigint(); f(); return Number(process.hrtime.bigint() - t) / 1e6; };
  S.rank(group, all, dims); count();   // warm up
  let best = Infinity, yard = Infinity;
  for (let k = 0; k < 5; k++) { best = Math.min(best, ms(() => S.rank(group, all, dims))); yard = Math.min(yard, ms(count)); }   // in turn, so a busy moment hits both
  console.log(`# share.rank 100000 rows x 20 dims (group ${group.length}): ${best.toFixed(1)} ms, plain count ${yard.toFixed(1)} ms, ratio ${(best / yard).toFixed(2)}`);
  assert.ok(best < 2 * yard, `${best.toFixed(1)} ms against ${yard.toFixed(1)} ms for a plain count`);
  assert.strictEqual(S.rank(group, all, dims)[0].dim, 'd1');
});
