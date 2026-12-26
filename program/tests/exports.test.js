// Names in exports stay on one line: whatever a design's name holds, the exported .py has the same
// top-level statements as the course script's, and still compiles.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { SRC, C, cases, solve2D, design } = require('./lib.js');
const X = require(path.join(SRC, 'export.js'));
const tpl = require(path.join(SRC, 'template.js'));

const cs = cases().find(c => solve2D(c.state).res.stable);
const { tr, res } = solve2D(cs.state);
const py = name => X.exportPy(tpl, name, design(cs.state), tr, res, Object.assign({}, C.DEFAULT_MAT, cs.state.mat), cs.state.load, cs.state.opts);
// the kinds of the top-level statements, from Python's own parser
const shape = src => execFileSync('python3', ['-c', 'import ast,sys; print(",".join(type(n).__name__ for n in ast.parse(sys.stdin.read()).body))'], { input: src }).toString().trim();

test('pyName keeps names to one safe line', () => {
  assert.equal(X.pyName('Design A'), 'Design A');
  assert.equal(X.pyName('Pratt · h 70 (v2)'), 'Pratt · h 70 (v2)');
  for (const bad of ['A\nB = 1', 'A\r\nB', 'A\u2028B', 'A{x}B', 'A"B', "A'B", 'A\\B', 'A\tB'])
    assert.ok(!/[\n\r\u2028\u2029"'{}\\\t]/.test(X.pyName(bad)), JSON.stringify(bad));
  assert.equal(X.pyName(''), 'Design');
  assert.ok(X.pyName('x'.repeat(500)).length <= 80);
});

test('a name with line breaks and quotes does not change the exported script', () => {
  const clean = shape(py('Design A'));
  for (const name of ['A\nB = 1', 'A\r\n# B\nC', 'A"\nB', "A'''\nB", 'A{1}\u2028B', 'A\\\nB'])
    assert.equal(shape(py(name)), clean, JSON.stringify(name));
});

// #76: the numbers the person entered reach the course script as entered, not rounded.
const D = require('./lib.js').DEFAULT;
const pyOf = (mat, load, over) => {
  const st = Object.assign({}, D, over, { mat: Object.assign({}, D.mat, mat), load: Object.assign({}, D.load, load) });
  const s = solve2D(st);
  return X.exportPy(tpl, 'Design A', design(st), s.tr, s.res, st.mat, st.load, st.opts);
};
// the same file with odd numbers in it: solved with the defaults, because the solver isn't what is tested here
const oddPy = (mat, load) => {
  const s = solve2D(D);
  return X.exportPy(tpl, 'Design A', design(D), s.tr, s.res, Object.assign({}, D.mat, mat), Object.assign({}, D.load, load), D.opts);
};
const value = (src, name) => { const m = src.match(new RegExp('^' + name + ' *= *(\\S+)', 'm')); assert.ok(m, name + ' is in the file'); return m[1]; };

test('#76: a number with more digits is written in full', () => {
  for (const [mat, load, name, want] of [
    [{ FS: 1.25 }, {}, 'FS_req', '1.25'], [{ K: 0.65 }, {}, 'K_eff', '0.65'], [{ K: 0.85 }, {}, 'K_eff', '0.85'],
    [{ E: 3456.78 }, {}, 'E_balsa', '3456.78'], [{ rho: 163.4e-9 }, {}, 'rho_balsa', '163.4e-9'], [{ rho: 163.4 * 1e-9 }, {}, 'rho_balsa', '163.4e-9'],
    [{}, { mBook1: 1.256 }, 'm_book_SA', '1.256'], [{}, { mBook2: 0.9995 }, 'm_book_MM', '0.9995']])
    assert.equal(value(pyOf(mat, load), name), want, name + ' ' + JSON.stringify([mat, load]));
});

test('#76: the default bridge\'s numbers and joints are written as before', () => {
  const src = pyOf({}, {});
  for (const [name, want] of [['E_balsa', '3000.0'], ['rho_balsa', '160e-9'], ['FS_req', '2.0'], ['K_eff', '1.0'], ['m_book_SA', '1.50'], ['m_book_MM', '1.00']])
    assert.equal(value(src, name), want);
  assert.match(src, /density \(160 kg\/m\^3\)/);
  const rows = src.match(/^ {4}\[ *-?\d+\.\d+, +-?\d+\.\d+\],   #/gm);
  assert.equal(rows.length, solve2D(D).tr.nodes.length);
  for (const row of rows) assert.match(row, /^ {4}\[[ \d-]{5}\.\d{3}, [ \d-]{4}\.\d{3}\],   #$/);
});

test('#76: joint coordinates are within 0.000001 mm of the app\'s', () => {
  const over = { height: 17, panels: 6, topShape: 'catenary', topEnd: 10, bottom: 'parabola', curve: 8, diagLeft: ['P', 'P', 'P'], vertLeft: [true, true, true] };
  const nodes = solve2D(Object.assign({}, D, over)).tr.nodes;
  const rows = [...pyOf({}, {}, over).matchAll(/^ {4}\[ *(-?\d+\.\d+), +(-?\d+\.\d+)\],   #/gm)];
  assert.equal(rows.length, nodes.length);
  rows.forEach((r, i) => [0, 1].forEach(c => assert.ok(Math.abs(+r[c + 1] - nodes[i][c]) <= 5.01e-7, `joint ${i}: ${r[c + 1]} vs ${nodes[i][c]}`)));
  assert.ok(!/-0\.0+[,\]]/.test(rows.join('\n')), 'no minus zero');
});

test('#76: odd numbers still give a file Python can read, with the density in plain decimals', () => {
  const clean = shape(oddPy({}, {}));
  for (const v of [1e-9, 1.5e-12, 1e-120, 1e21, 1.2345e25, 1e300, 0, -0, -1.25, NaN, Infinity, undefined, '1.25', 'x'])
    for (const src of [oddPy({ E: v, FS: v, K: v }, { mBook1: v, mBook2: v }), oddPy({ rho: v }, {}), oddPy({ rho: v * 1e-9 }, {})]) {
      assert.equal(shape(src), clean, String(v));
      const rho = value(src, 'rho_balsa');
      if (/\d/.test(rho.slice(0, -3))) assert.match(rho, /^-?\d+(\.\d+)?e-9$/, String(v));
    }
  assert.equal(value(oddPy({ E: 1e-9 }, {}), 'E_balsa'), '0.000000001');
  assert.equal(value(oddPy({ E: '1.25' }, {}), 'E_balsa'), '1.25');
});

test('#76: each joint\'s share of the load is within 0.000000001 of the app\'s', () => {
  const over = { height: 53, panels: 3, ratio: 1.3, bookLen: 197, topShape: 'parabola', topEnd: 5, diagLeft: ['P'], vertLeft: [true] };
  const load = { mBook1: 4.2, mBook2: 0.88 };
  const trib = solve2D(Object.assign({}, D, over, { load: Object.assign({}, D.load, load) })).tr.trib;
  const rows = [...pyOf({}, load, over).matchAll(/^ {4}\[(\d+), 2, -P_truss \* (\d+\.\d+)\],$/gm)];
  assert.ok(trib.length > 0);
  assert.equal(rows.length, trib.length);
  rows.forEach((r, i) => { assert.equal(+r[1], trib[i].node); assert.ok(Math.abs(+r[2] - trib[i].frac) <= 1e-9, `joint ${r[1]}: ${r[2]} vs ${trib[i].frac}`); });
});
