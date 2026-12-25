// SEC-020 (TE-B-2090, UI-I10): a design in which no stick carries a load has no finite capacity, so it has no result, and no sweep counts it as
// passing: the normal sweep, 'Sweep between two bridges', Re-check, the large search (pilot, 3D stage, full run), and a sweep saved in
// this browser by an older version when it is opened again or resumed. A sweep whose designs are loaded says and counts what it did before.
//   node tests/ui/sweepnoload.mjs
import { serve, browser, openPage, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('sweep, no load: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-noload-'));
const file = (name, w, more) => { const f = path.join(tmp, name + '.bridge.json'); fs.writeFileSync(f, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name, savedAt: new Date().toISOString(),
  bridge: Object.assign({ name, height: 60, panels: 4, anaMode: '2d', loads: [{ type: 'point', x: 100, w }] }, more) })); return f; };
const VIEW = { width: 1366, height: 900 };
const idle = p => p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 60000 });
const open = async (p, f) => { await p.setInputFiles('#filePick', f); await p.waitForFunction(n => __dbg.S.name === n, path.basename(f, '.bridge.json'), { timeout: 10000 }); };
// the two 'none pass' notes: the words the Trade-off chart draws (with their colour), and the one in Sweep settings
const notes = p => p.evaluate(() => { const P = CanvasRenderingContext2D.prototype, f = P.fillText, out = []; P.fillText = function (t) { if (this.canvas.id === 'tradeCanvas') out.push([String(t), this.fillStyle]); return f.apply(this, arguments); };
  // the charts are drawn only while they are on screen (TE-B-2108), so read the note in Analysis
  const at = __shell.state.place || 'truss'; try { __shell.go('analysis'); out.length = 0; __dbg.drawTrackers(); } finally { P.fillText = f; __shell.go(at); }
  const css = v => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.getElementById('tradeCanvas')).getPropertyValue(v).trim(); return c.fillStyle; };
  const rgb = v => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.getElementById('nonePass').after(e); const c = getComputedStyle(e).color; e.remove(); return c; };
  const np = document.getElementById('nonePass'); return { chart: out.filter(e => /design|stick|weight must|run the sweep again/.test(e[0])), ink: css('--ink'), bad: css('--bad'), shown: !np.hidden, text: np.textContent, noload: np.classList.contains('noload'), color: getComputedStyle(np).color, edge: getComputedStyle(np).borderLeftColor, badRGB: rgb('--bad') }; });
const NOLOAD = "No stick in these designs carries a load, so none has a result. Check the load in Inputs: its weight must be above 0, and it can't sit right over a support. Then run the sweep again.";
const noloadNotes = n => n.shown && n.text === NOLOAD && n.noload && n.color !== n.badRGB && n.edge !== n.badRGB && n.chart.map(e => e[0]).join(' ') === NOLOAD && n.chart.every(e => e[1] === n.ink);
const failNotes = n => n.shown && /^No design in this range passes every check\. Try taller trusses/.test(n.text) && !n.noload && /^No design in the last sweep passes every check: every dot here fails something\. Try taller trusses/.test(n.chart.map(e => e[0]).join(' ')) && n.chart.every(e => e[1] === n.bad);
// a small sweep: heights 40 to 60 mm, 10 mm apart
const small = p => p.evaluate(() => { __dbg.S.autoRerun = false; [['swH0', 40], ['swH1', 60], ['swHs', 10]].forEach(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); });
const seen = p => p.evaluate(() => { const R = __dbg.rows; return { n: R.length, pass: R.filter(r => r.passes).length, kg: R.filter(r => Number.isFinite(r.capKg)).length, load: R.filter(r => r.noResult === 'load').length, no: R.filter(r => r.noResult).length,
  msg: document.getElementById('sweepMsg').textContent, top: document.querySelectorAll('#sweepTbl button[data-k]').length, box: document.getElementById('bigBox').textContent.replace(/\s+/g, ' ') }; });
const run = async (p, press = () => document.getElementById('runSweep').click()) => { const v = await p.evaluate(() => __dbg.sweepVersion); await p.evaluate(press); await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled, v, { timeout: 90000 }); await p.waitForTimeout(150); return seen(p); };
const none = r => r.n > 0 && r.pass === 0 && r.kg === 0 && r.load === r.n && r.top === 0;
const words = r => new RegExp(`\\b0 of [\\d,]+ pass · 0 fail a check · ${r.n.toLocaleString('en-US')} no result \\(no stick carries a load\\) · `).test(r.msg) && !/break the limits|Infinity|NaN|NONE PASS|Breakdown|Most common/.test(r.msg);
const show = r => JSON.stringify(Object.assign({}, r, { box: r.box.slice(0, 200) }));
// the sweep kept in this browser: read it, or put it back changed
const idb = (p, key, val) => p.evaluate(([key, val]) => new Promise((res, rej) => { const o = indexedDB.open('se310-truss', 1); o.onerror = () => rej(o.error); o.onsuccess = () => {
  const tx = o.result.transaction('big', 'readwrite'), s = tx.objectStore('big'); if (val) s.put(val, key); const q = s.get(key); tx.oncomplete = () => { o.result.close(); res(q.result); }; tx.onerror = () => rej(tx.error); }; }), [key, val]);
// what an older version kept: the same rows, each one passing
const older = v => { const old = r => { const q = Object.assign({}, r, { passes: true }); delete q.noResult; return q; }; return Object.assign({}, v, { rows: v.rows.map(old), top: v.rows.slice(0, 30).map(old), msg: `${v.rows.length} of ${v.rows.length} pass` }); };

try {
  for (const mode of ['2d', '3d']) {
    const p = await openPage(b, srv.url, VIEW); await idle(p);
    await open(p, file('Zero' + mode, 0, { anaMode: mode })); await small(p);
    let r = await run(p); check(`Run sweep, ${mode}: no design passes, none has a kg, and none is in the list of the best`, none(r), show(r));
    check(`...and the line counts them as no result, not as a fail (${mode})`, words(r), r.msg);
    { const n = await notes(p); check(`...and both 'none pass' notes say why in ink, and not that the designs fail (${mode})`, noloadNotes(n), JSON.stringify(n)); }
    // Re-check, with rules that any design would meet
    await p.evaluate(() => { [['rcFS', 1], ['rcBook', 0.01], ['rcDefl', 100], ['rcOv', 0]].forEach(([id, v]) => { document.getElementById(id).value = v; }); document.getElementById('rcInputs').checked = false; });
    r = await run(p, () => document.getElementById('rcGo').click()); check(`Re-check the pass rules, ${mode}: still none`, none(r) && /: 0 pass\./.test(r.msg), show(r));
    // the large search: the pilot (in 3D its second stage too), then the full run
    await p.evaluate(() => document.getElementById('bigSearch').click()); await p.waitForSelector('#bigFull', { state: 'attached', timeout: 90000 }); r = await seen(p);
    check(`the pilot, ${mode}: none, counted as no result`, none(r) && /\b0 pass · 0 fail a check · [\d,]+ no result \(no stick carries a load\)/.test(r.box) && !/Breakdown/.test(r.box), show(r));
    r = await run(p, () => { document.getElementById('bigFull').click(); const h = document.getElementById('bigHrs'); h.value = '0'; h.dispatchEvent(new Event('change')); document.getElementById('bigGo').click(); });
    check(`the full search, ${mode}: none, counted as no result`, none(r) && /^Full search: .* 0 pass · 0 fail a check · [\d,]+ no result \(no stick carries a load\)/.test(r.msg) && !/Breakdown/.test(r.msg), show(r));
    check(`no page error (${mode})`, !p.errs.length, p.errs.join(' | '));
    if (mode === '2d') {
      // what an older version kept in this browser: the current sweep, the last large search, and a large search that was stopped
      await p.waitForTimeout(1000); const last = await idb(p, 'last'); await idb(p, 'cur', older(await idb(p, 'cur'))); await idb(p, 'last', older(last));
      const row = older(last).rows[0];
      await idb(p, 'ckpt', { ver: 35, wv: 2, when: new Date().toISOString(), sig: last.sig, total: last.rows.length, n: last.rows.length, k: 1, top: [row], sample: [row], passN: 1 });
      await p.reload({ waitUntil: 'load' }); await idle(p); await p.waitForSelector('#ckResume', { state: 'attached', timeout: 10000 }); r = await seen(p);
      check('a sweep an older version kept, after a reload: none passes, and its old count is not shown', none(r) && /Restored/.test(r.msg) && /Some of its designs have no result, because no stick carries a load/.test(r.msg) && !/\d of \d+ pass/.test(r.msg), show(r));
      await p.evaluate(() => document.getElementById('ckResume').click()); await p.waitForTimeout(300);
      check('a stopped large search with such counts does not carry on', await p.evaluate(() => /no stick carries a load, so it can't carry on/.test(document.getElementById('bigMsg').textContent) && !document.getElementById('runSweep').disabled), await p.textContent('#bigMsg'));
      r = await run(p, () => document.getElementById('bigRestore').click());
      check('the last large search an older version kept: none passes, and its old count is not shown', none(r) && /Loaded the large search/.test(r.msg) && /Some of its designs have no result, because no stick carries a load/.test(r.msg) && !/\d of \d+ pass/.test(r.msg), show(r));
      check('no page error after the reload', !p.errs.length, p.errs.join(' | '));
    }
    await p.close();
  }
  // Sweep between two bridges: the one on screen, and one from a file
  {
    const p = await openPage(b, srv.url, VIEW); await idle(p); await open(p, file('ZeroA', 0)); await p.evaluate(() => { __dbg.S.autoRerun = false; document.getElementById('abOpen').click(); });
    await p.evaluate(() => { const e = document.getElementById('abSrcB'); e.value = 'file'; });
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.evaluate(() => document.getElementById('abSrcB').dispatchEvent(new Event('change', { bubbles: true })))]);
    await fc.setFiles(file('ZeroB', 0, Object.assign(await p.evaluate(() => JSON.parse(JSON.stringify(__dbg.S))), { name: 'ZeroB', height: 80 })));   // a whole bridge: only the height differs
    await p.waitForFunction(() => !document.getElementById('abRun').disabled, null, { timeout: 10000 });
    const r = await run(p, () => document.getElementById('abRun').click()); check('Sweep between two bridges: none passes, counted as no result', none(r) && words(r), show(r)); check('no page error there', !p.errs.length, p.errs.join(' | ')); await p.close();
  }
  // both book masses 0 and no other load (#836)
  {
    const p = await openPage(b, srv.url, VIEW); await idle(p); await open(p, file('NoBooks', 0, { loads: null, load: { mBook1: 0, mBook2: 0, g: 9.81, nTruss: 2 } })); await small(p); let r = await run(p);
    check('both book masses 0: none passes, counted as no result', none(r) && words(r), show(r));
    await p.evaluate(() => { document.getElementById('rcBook').value = 2.5; document.getElementById('rcInputs').checked = false; }); r = await run(p, () => document.getElementById('rcGo').click());
    check('...also after Re-check with a book mass', none(r) && !p.errs.length, show(r) + p.errs.join(' | ')); await p.close();
  }
  // with the limits on, a design they refuse keeps its rule, and nothing without a capacity passes
  {
    const p = await openPage(b, srv.url + '?limits=1', VIEW); await idle(p); await open(p, file('ZeroL', 0)); await small(p); const r = await run(p);
    check('limits on: none passes, every row has no result', r.pass === 0 && r.top === 0 && r.no === r.n && r.load > 0 && !p.errs.length, show(r)); await p.close();
  }
  // a damaged kept sweep: the page starts with a sweep, and says that something was left out
  {
    const cx = await b.newContext({ viewport: VIEW }), at = { newPage: () => cx.newPage() }, p = await openPage(at, srv.url); await idle(p); await open(p, file('Kept', 5)); await small(p); await run(p); await p.waitForTimeout(1000);
    const good = await idb(p, 'cur'), N = good.rows.length, damaged = { 'the best rows are a text': { top: 'x' }, 'the best rows are a number': { top: 7 }, 'an empty best row': { top: [null, ...good.top] }, 'an empty row and a text': { rows: [null, 'x', ...good.rows] }, 'the rows are a text': { rows: 'abc' }, 'the rows are not a list': { rows: { length: 3 } } };
    for (const [what, d] of Object.entries(damaged)) {
      await idb(p, 'cur', Object.assign({}, good, d)); const q = await openPage(at, srv.url); const ok = await idle(q).then(() => true, () => false);
      const r = await q.evaluate(() => ({ n: __dbg.rows.length, whole: Array.isArray(__dbg.rows) && __dbg.rows.every(r => r && typeof r === 'object'), pass: __dbg.rows.filter(r => r && r.passes).length, msg: document.getElementById('sweepMsg').textContent.slice(0, 40), toast: document.getElementById('toast').textContent }));
      const gone = 'rows' in d && !Array.isArray(d.rows);
      check(`a damaged kept sweep, ${what}: ${gone ? 'a new sweep' : 'its designs'} and a word about it`, ok && !q.errs.length && r.whole && r.pass > 0 && (gone ? !/Restored/.test(r.msg) : r.n === N && /Restored/.test(r.msg)) && /sweep kept in this browser couldn't be read, so it was left out/.test(r.toast), JSON.stringify(r) + q.errs.join(' | ')); await q.close();
    }
    await idb(p, 'cur', good); await idb(p, 'last', Object.assign({}, good, { rows: 'abc', top: 7 })); const v0 = await p.evaluate(() => __dbg.rows.length); await p.evaluate(() => document.getElementById('bigRestore').click()); await p.waitForTimeout(400);
    check('a damaged large search: the sweep on screen stays, and a word about it', v0 === N && await p.evaluate(n => __dbg.rows.length === n && /couldn't be read/.test(document.getElementById('toast').textContent), N) && !p.errs.length, p.errs.join(' | ')); await cx.close();
  }
  // loaded designs: the words and the counts as before
  {
    const p = await openPage(b, srv.url, VIEW); await idle(p); await open(p, file('One', 5)); await small(p); const r = await run(p);
    check('a sweep whose designs are loaded: passes and fails as before, no no-result count', r.pass > 0 && r.top > 0 && r.no === 0 && r.kg === r.n && !/no result/i.test(r.msg), show(r)); check('no page error there either', !p.errs.length, p.errs.join(' | ')); await p.close();
  }
  // both kinds in one sweep: a load right over a support when the top chord ends at 0, carried by the others (Math, #852)
  {
    const p = await openPage(b, srv.url, VIEW); await idle(p);
    await open(p, file('Mixed', 5, { loads: [{ type: 'point', x: 0, w: 5 }], height: 50, topShape: 'parabola', topEnd: 0, topEndR: null, opts: { minOverlap: 200 } })); await small(p);
    let r = await run(p); const res = r.n - r.load;
    check('some designs loaded and some not, all failing the overlap: only the loaded ones fail', r.pass === 0 && r.load > 0 && res > 0 && r.kg === res && r.msg.includes(`${res.toLocaleString('en-US')} fail a check · ${r.load.toLocaleString('en-US')} no result (no stick carries a load)`) && /^NONE PASS\. .*Breakdown/.test(r.msg), show(r));
    { const n = await notes(p); check("...and there both notes keep today's words, in the fail colour", failNotes(n), JSON.stringify(n)); }
    // the same sweep as an older version kept it: every row a fail, no row marked
    await p.waitForTimeout(1000); const v = await idb(p, 'cur'), plain = q => { const o = Object.assign({}, q); delete o.noResult; return o; };
    const kept = v.rows.map(plain), all = +r.msg.match(/of ([\d,]+) pass/)[1].replace(/,/g, '');   // all: the unstable ones too
    await idb(p, 'cur', Object.assign({}, v, { rows: kept, top: [], msg: `0 of ${r.n} pass · ${r.n} fail a check` }));
    await idb(p, 'ckpt', { ver: 35, wv: 2, when: new Date().toISOString(), sig: v.sig, total: all, n: all, k: 1, top: [], sample: kept, passN: 0 });
    await p.reload({ waitUntil: 'load' }); await idle(p); await p.waitForSelector('#ckResume', { state: 'attached', timeout: 10000 }); const q = await seen(p);
    check('...as an older version kept it: every design with no result is counted, also one that failed another check', q.load === r.load && q.pass === 0 && q.msg.includes(`${r.load.toLocaleString('en-US')} of its designs have no result`) && !/fail a check/.test(q.msg), show(q));
    await p.evaluate(() => document.getElementById('ckResume').click()); await p.waitForTimeout(300);
    const big = await p.textContent('#bigMsg'); check('...and a stopped large search with such rows, none passing, does not carry on', /no stick carries a load, so it can't carry on/.test(big) && await p.evaluate(() => !document.getElementById('runSweep').disabled), big);
    check('no page error in the mixed sweep', !p.errs.length, p.errs.join(' | ')); await p.close();
  }
} finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} no-load sweep checks pass`);
process.exit(bad.length ? 1 : 0);
