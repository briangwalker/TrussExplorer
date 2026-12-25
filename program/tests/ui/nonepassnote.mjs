// BPD-70 (#857, UI-S5): when no design in the sweep passes, the Trade-off chart says so in a note drawn on the chart. Every line of it is whole
// (inside the canvas) and clear of the top bar, the results card, the edge tabs, the view pad and the open windows, for both sets of words
// (a design fails something; no stick carries a load), at three sizes, in every built-in theme, and it moves when a window opens over it.
//   node tests/ui/nonepassnote.mjs
import { serve, browser, openPage, checker, SHOTS } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('none-pass note: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-note-'));
const zero = path.join(tmp, 'Zero.bridge.json');
fs.writeFileSync(zero, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name: 'Zero', savedAt: new Date().toISOString(), bridge: { name: 'Zero', height: 60, panels: 4, anaMode: '2d', loads: [{ type: 'point', x: 100, w: 0 }] } }));
const WORDS = {
  fails: ['--bad', 'No design in the last sweep passes every check: every dot here fails something. Try taller trusses, more panels, or turning verticals on, then run the sweep again.'],
  'no load': ['--ink', "No stick in these designs carries a load, so none has a result. Check the load in Inputs: its weight must be above 0, and it can't sit right over a support. Then run the sweep again."],
};
// keep the note's lines of the last paint of each chart: its two fonts are the only Barlow text drawn centred there
const spy = () => { const P = CanvasRenderingContext2D.prototype, f = P.fillText, c = P.clearRect; window.__note = {};
  P.clearRect = function (x, y, w, h) { if (!x && !y) { window.__note[this.canvas.id || 'small'] = []; window.__paints = (window.__paints || 0) + 1; } return c.apply(this, arguments); };
  P.fillText = function (t, x, y) { if (this.textAlign === 'center' && /Barlow/.test(this.font)) { const m = this.measureText(t);
    (window.__note[this.canvas.id || 'small'] ||= []).push({ s: String(t), color: this.fillStyle, font: this.font, l: x - m.actualBoundingBoxLeft, r: x + m.actualBoundingBoxRight, t: y - m.actualBoundingBoxAscent, b: y + m.actualBoundingBoxDescent }); } return f.apply(this, arguments); }; };
const read = p => p.evaluate(() => { const cv = document.getElementById('tradeCanvas'), c = cv.getBoundingClientRect(), st = document.getElementById('stage');
  const els = [...st.querySelectorAll('#shellNav, #navTabBox, #resCard, [id^="win-"], .tabE'), ...cv.parentElement.querySelectorAll(':scope > .navpad, :scope > .chartstate')];
  const box = els.filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.className, l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top }; }).filter(r => r.r > r.l && r.b > r.t);
  const css = v => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = getComputedStyle(cv).getPropertyValue(v).trim(); return x.fillStyle; };
  return { theme: st.dataset.theme, w: c.width, h: c.height, lines: window.__note.tradeCanvas || [], box, '--ink': css('--ink'), '--bad': css('--bad'), paints: window.__paints }; });
const judge = (n, [col, words]) => { const why = [];
  if (n.lines.map(q => q.s).join(' ') !== words) why.push('words: ' + n.lines.map(q => q.s).join(' | '));
  if (n.lines.some(q => q.color !== n[col])) why.push('colour');
  n.lines.forEach((q, i) => { if (q.l < 0 || q.t < 0 || q.r > n.w || q.b > n.h) why.push(`line ${i + 1} leaves the canvas`);
    n.box.forEach(o => { if (q.l < o.r && q.r > o.l && q.t < o.b && q.b > o.t) why.push(`line ${i + 1} under ${o.id}`); }); });
  if (n.box.length < 4) why.push('too few boxes to judge by'); return why.join('; '); };
// wait until the note is right, or say what is wrong after 5 s (a window moves, then the chart is painted again)
const settled = async (p, kind) => { let n, why; for (let i = 0; i < 25; i++) { await p.waitForTimeout(200); n = await read(p); why = judge(n, WORDS[kind]); if (!why) break; } return { n, why }; };
const idle = p => p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 60000 });

try {
  for (const [width, height] of [[1366, 768], [1024, 600], [390, 844]]) for (const kind of Object.keys(WORDS)) {
    const p = await openPage(b, srv.url, { width, height }), at = `${width}x${height}, ${kind}`; await idle(p);
    await p.evaluate(() => { __dbg.S.autoRerun = false; [['swH0', 40], ['swH1', 60], ['swHs', 10]].forEach(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); });
    if (kind === 'no load') { await p.setInputFiles('#filePick', zero); await p.waitForFunction(() => __dbg.S.name === 'Zero', null, { timeout: 10000 }); }
    const v = await p.evaluate(() => { const v = __dbg.sweepVersion; document.getElementById('runSweep').click(); return v; });
    await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled, v, { timeout: 90000 });
    if (kind === 'fails') await p.evaluate(() => { document.getElementById('rcDefl').value = 0.0001; document.getElementById('rcInputs').checked = false; document.getElementById('rcGo').click(); });
    await p.evaluate(spy); await p.evaluate(() => { __shell.go('analysis'); const e = document.querySelector('#chartDimDock [data-cd="trade"]'); if (e) e.click(); __dbg.drawTrackers(); }); await p.keyboard.press('Shift');   // a key sends the small view to its corner
    await p.evaluate(() => __shell.noteUnlock('sweep-finished'));   // OG is a built-in theme too, once it is earned (UI-T6)
    const themes = await p.$$eval('#themeSel option', o => o.map(x => x.value).filter(x => x !== 'file'));
    check(`${at}: there are built-in themes to try`, themes.length >= 6 && themes.includes('og'), themes.join(', '));
    for (const id of themes) {
      await p.evaluate(id => __shell.applyTheme(id), id); await p.waitForTimeout(300);
      const { n, why } = await settled(p, kind); check(`${at}, ${id}: every line is whole and clear`, !why && n.theme === id, why || (n.theme === id ? `${n.lines.length} lines` : 'theme ' + n.theme));
      if (id === 'notebook-calc') await p.screenshot({ path: path.join(SHOTS, `nonepassnote-${width}-${kind.replace(' ', '')}.png`) });
      if (id === 'notebook-calc' && width === 390) check(`${at}: the note wraps`, n.lines.length > 3, String(n.lines.length));
    }
    if (width === 1366 && kind === 'fails') {
      // a window laid over the note without any paint of the chart: the note moves away by itself, and then the chart rests
      const n0 = await read(p); await p.evaluate(q => { const e = document.createElement('section'); e.id = 'win-test'; e.className = 's-pan'; Object.assign(e.style, { left: q.l - 20 + 'px', top: q.t - 4 + 'px', width: q.r - q.l + 40 + 'px', height: '60px' }); document.getElementById('stage').appendChild(e); }, n0.lines[0]);
      check(`${at}: the test's window covers the note at first`, /under win-test/.test(judge(await read(p), WORDS[kind])));
      const m = await settled(p, kind); check(`${at}: a window opened over the note: it moves clear`, !m.why && m.n.box.some(o => o.id === 'win-test'), m.why);
      await p.waitForTimeout(600); const a = (await read(p)).paints; await p.waitForTimeout(1200); const z = (await read(p)).paints; check(`${at}: ...and then nothing is painted again`, a === z, `${a} to ${z}`);
      const small = await p.evaluate(() => { const c = document.createElement('canvas'); c.style.cssText = 'width:300px;height:180px'; document.getElementById('stage').appendChild(c); window.__note.small = []; TrussApp.chartInto(c, 'trade'); const t = window.__note.small; c.remove(); return { drew: c.width, t }; });
      check(`${at}: the small view's chart has no note`, small.drew > 0 && !small.t.length, JSON.stringify(small));
    }
    check(`${at}: no page error`, !p.errs.length, p.errs.join(' | ')); await p.close();
  }
} finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} none-pass note checks pass`);
process.exit(bad.length ? 1 : 0);
