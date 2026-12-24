// TE-B-2113 (Graphics Designer, TE-B-280): on the black-and-white build set and the bending sheet a 40-character bridge name (the Design name
// box's own limit) stays inside the header on every page, and every page names the product by the one DOC_LINE.
//   node tests/ui/docheader.mjs
import { createRequire } from 'module';
import { browser, checker } from './harness.mjs';
const require = createRequire(import.meta.url);
const { C, design, DEFAULT } = require('../lib.js'), BD = require('../../src/builddoc.js');
const check = checker('build sheet header: ');
const st = Object.assign({}, DEFAULT, { height: 90, topShape: 'parabola', topEnd: 50, panels: 6, diagLeft: ['X', 'X', 'X'], vertLeft: [true, true, true] });
const tr = C.buildTruss(design(st)), res = C.analyze(tr, st.mat, st.load, st.opts), plan = BD.cutPlan(tr, 3.18, { stock: 240, force: k => res.members[k].F, bentTop: true });
const meta = name => ({ name, code: 'TE-7F3K9Q', b: 3.18, h: 3.18, nTruss: 2, stock: 240, kerf: 1, massNote: '', capNote: '', mat: C.DEFAULT_MAT });
const names = { ordinary: 'Final design BrianW1 height 26 option A 2', 'long words': 'Warren bridge with verticals, mahogany W', 'the widest letter': 'W'.repeat(40) };
const b = await browser(), p = await b.newPage({ viewport: { width: 1200, height: 900 } });
try {
  for (const [what, raw] of Object.entries(names)) {
    const name = raw.slice(0, 40);
    for (const [doc, html] of [['black-and-white set', BD.documentHTML(tr, res, meta(name), plan, { minimal: true })], ['bending sheet', BD.bendingSheetHTML(tr, plan, res, meta(name), { copies: 5 })]]) {
      await p.setContent(html);
      const r = await p.evaluate(({ line, name }) => [...document.querySelectorAll('section')].map(s => {
        const h = s.querySelector('.hd, .pgno'), t = h.matches('.hd') ? h.querySelector('span') : h, box = h.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(t); const q = g.getBoundingClientRect();
        return { over: +(q.right - box.right).toFixed(1), left: +(q.left - box.left).toFixed(1), named: t.textContent.includes(name.toUpperCase()), line: s.textContent.split(line).length - 1, old: /BRIAN G\. WALKER/i.test(s.textContent) };
      }), { line: BD.DOC_LINE, name });
      const bad = r.filter(q => q.over > 0.5 || q.left < -0.5 || !q.named);
      check(`${doc}, ${what}: the whole name is inside the header on all ${r.length} pages`, r.length > 1 && !bad.length, JSON.stringify(bad));
      check(`${doc}, ${what}: every page has the product line once, and not the line it replaced`, r.every(q => q.line === 1 && !q.old), JSON.stringify(r.map(q => q.line)));
    }
  }
} finally { await b.close(); }
const no = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - no}/${check.results.length} build sheet header checks pass`); process.exit(no ? 1 : 0);
