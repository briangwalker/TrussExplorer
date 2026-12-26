// Writes one exported .py per test case plus the JS answers, for cmp.py.
'use strict';
const fs = require('fs'), path = require('path');
const { SRC, C, DEFAULT, cases, solve2D, design } = require('./lib.js');
const X = require(path.join(SRC, 'export.js'));
const tpl = require(path.join(SRC, 'template.js'));
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const list = [];
// Numbers that need more digits than the export used to write (#76).
const mat = m => Object.assign({}, DEFAULT.mat, m), load = l => Object.assign({}, DEFAULT.load, l);
const digits = [
  { name: 'digits-FS-1.25', state: Object.assign({}, DEFAULT, { mat: mat({ FS: 1.25 }) }) },
  { name: 'digits-book-1.256', state: Object.assign({}, DEFAULT, { load: load({ mBook1: 1.256 }) }) },
  { name: 'digits-shallow-h17', state: Object.assign({}, DEFAULT, { height: 17, panels: 6, topShape: 'catenary', topEnd: 10, bottom: 'parabola', curve: 8,
    diagLeft: ['P', 'P', 'P'], vertLeft: [true, true, true] }) },
  // the joints' shares of the books: at 6 decimals one force prints 0.01 N away
  { name: 'digits-shares', state: Object.assign({}, DEFAULT, { height: 53, panels: 3, ratio: 1.3, bookLen: 197, load: load({ mBook1: 4.2, mBook2: 0.88 }),
    topShape: 'parabola', topEnd: 5, diagLeft: ['P'], vertLeft: [true] }) },
];
cases().concat(digits).forEach(cs => {
  const { tr, res } = solve2D(cs.state);
  if (!res.stable) return;
  const py = X.exportPy(tpl, cs.name, design(cs.state), tr, res, Object.assign({}, C.DEFAULT_MAT, cs.state.mat), cs.state.load, cs.state.opts);
  const f = cs.name.replace(/[^A-Za-z0-9_-]/g, '_');
  fs.writeFileSync(path.join(out, f + '.py'), py);
  list.push({ file: f, name: cs.name, F: res.members.map(m => m.F), defl: res.midDefl, mass: res.massTruss, lifted: res.lifted.length, sliding: res.activeSupports.some(s => s.sliding) });
});
fs.writeFileSync(path.join(out, 'js.json'), JSON.stringify(list));
console.log('exported', list.length);
