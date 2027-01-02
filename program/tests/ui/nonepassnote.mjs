// BPD-70 (#857, UI-S5): when no design in the sweep passes, the Trade-off chart says so in a note drawn on the chart. Every line of it is whole
// (inside the canvas) and clear of the top bar, the results card, the edge tabs, the view pad and the open windows, for both sets of words
// (a design fails something; no stick carries a load), at five sizes, in every built-in theme, and it moves when a window opens over it.
// BPD-71 (ART-C1): at 320 x 568 too, and the dots never lie right behind the letters. It sits under the top row, never beside the results card.
// The keyboard's ring (UI-K3, WCAG 2.4.7) is whole on a dot behind the note: it lies over the words, never under their ground.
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
  // what lies behind a line's letters when they are drawn: every pixel of a letter or within 1 CSS px of one, against the chart's ground
  const rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  // where a theme gives the chart a screen of its own (--te-chart-ink), words in --bad stand on the results card's pale patch (ART-W16)
  const patched = (cv, col) => { const v = getComputedStyle(cv), x = document.createElement('canvas').getContext('2d'); x.fillStyle = v.getPropertyValue('--bad').trim(); return !!v.getPropertyValue('--te-chart-ink').trim() && x.fillStyle === col; };
  const groundOf = cv => { for (let e = cv; e; e = e.parentElement) { const q = rgb(getComputedStyle(e).backgroundColor); if (q[3]) return q; } return [255, 255, 255, 255]; };
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  window.__ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p); return (hi + 0.05) / (lo + 0.05); };
  const behind = (g, x0, y0, w, h, draw) => { const cv = g.canvas, d = cv.width / cv.clientWidth, X = Math.max(0, Math.floor(x0 * d) - 3), Y = Math.max(0, Math.floor(y0 * d) - 3), W = Math.ceil(w * d) + 6, H = Math.ceil(h * d) + 6;
    const a = g.getImageData(X, Y, W, H).data; draw(); const z = g.getImageData(X, Y, W, H).data, k = Math.ceil(d), G = patched(cv, g.fillStyle) ? rgb('#f6f8ec') : groundOf(cv), on = new Uint8Array(W * H); let all = 0, off = 0;
    for (let i = 0; i < W * H; i++) if ([0, 1, 2, 3].some(c => a[4 * i + c] !== z[4 * i + c])) for (let v = -k; v <= k; v++) for (let u = Math.abs(v) - k; u <= k - Math.abs(v); u++) { const xx = i % W + u, yy = (i / W | 0) + v; if (xx >= 0 && yy >= 0 && xx < W && yy < H) on[yy * W + xx] = 1; }
    // an empty pixel shows the ground itself; a drawn one must be the ground's colour (3 of 255 for rounding)
    for (let i = 0; i < W * H; i++) if (on[i]) { all++; if (a[4 * i + 3] && [0, 1, 2].some(c => Math.abs(a[4 * i + c] * a[4 * i + 3] / 255 + G[c] * (1 - a[4 * i + 3] / 255) - G[c]) > 3)) off++; }
    return { all, off, ratio: window.__ratio(rgb(g.fillStyle), G) }; };
  P.fillText = function (t, x, y) { if (this.textAlign === 'center' && /Barlow/.test(this.font)) { const m = this.measureText(t);
    if (window.__pixels && this.canvas.id === 'tradeCanvas') { const q = behind(this, x - m.actualBoundingBoxLeft, y - m.actualBoundingBoxAscent, m.width, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, () => f.apply(this, arguments)); (window.__behind ||= []).push(q); }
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
// The keyboard goes to a dot, then the chart is dragged until that dot is behind the middle of the note's first line, so its ring crosses the words at
// every size. How much of the ring is there: 120 points along the middle of its band, against the theme's focus colour. Then the chart goes back.
const ringOver = p => p.evaluate(() => { const cv = document.getElementById('tradeCanvas'), S = __dbg.S, was = S.tradeDrag, c = cv.getBoundingClientRect(), spot = () => (cv.dataset.kbDot || '').split(',').map(Number);
  cv.focus(); cv.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
  const from = spot(), q = window.__note.tradeCanvas[0]; if (from.length < 2 || !q) return { off: 'no dot or no note', on: 0 };
  const to = [(q.l + q.r) / 2, (q.t + q.b) / 2], ev = (t, el, [x, y]) => el.dispatchEvent(new MouseEvent(t, { clientX: c.left + x, clientY: c.top + y, bubbles: true }));
  S.tradeDrag = 'pan'; ev('mousedown', cv, from); ev('mousemove', window, to); ev('mouseup', window, to); S.tradeDrag = was;
  const at = spot(), n = window.__note.tradeCanvas[0], g = cv.getContext('2d'), d = cv.width / cv.clientWidth, v = getComputedStyle(cv), x = document.createElement('canvas').getContext('2d');
  x.fillStyle = v.getPropertyValue('--te-focus').trim() || v.getPropertyValue('--accent').trim(); x.fillRect(0, 0, 1, 1); const F = x.getImageData(0, 0, 1, 1).data; let on = 0;
  for (let i = 0; i < 120; i++) { const a = i * Math.PI / 60, z = g.getImageData(Math.floor((at[0] + 9 * Math.cos(a)) * d), Math.floor((at[1] + 9 * Math.sin(a)) * d), 1, 1).data; if ([0, 1, 2, 3].every(k => Math.abs(z[k] - F[k]) <= 3)) on++; }
  return { on, off: Math.hypot(at[0] - (n.l + n.r) / 2, at[1] - (n.t + n.b) / 2) }; });
const ringBack = p => p.evaluate(() => { document.getElementById('tradeCanvas').blur(); document.querySelector('#tradeCanvas ~ .navpad [data-d="home"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const idle = p => p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 60000 });

try {
  for (const [width, height] of [[1857, 960], [1366, 768], [1024, 600], [390, 844], [320, 568]]) for (const kind of Object.keys(WORDS)) {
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
      // under the top row (UI-S5): below the lower edge of the top bar or the results card, whichever is lower, and near the middle where there is room
      const row = n.box.filter(o => o.id === 'shellNav' || o.id === 'resCard'), low = Math.max(...row.map(o => o.b)), top = Math.min(...n.lines.map(q => q.t));
      check(`${at}, ${id}: the note is under the top bar and the results card`, row.length === 2 && top >= low, `note from ${top.toFixed(0)}, top row to ${low.toFixed(0)} px`);
      if (width === 1857) { const mid = (Math.min(...n.lines.map(q => q.l)) + Math.max(...n.lines.map(q => q.r))) / 2; check(`${at}, ${id}: ...and in the middle of the chart`, Math.abs(mid - n.w / 2) <= 2, `${(mid - n.w / 2).toFixed(0)} px off`); }
      // the words read over the dots (ART-C1): only the chart's ground lies behind them. Blueprint's own fail colour on its ground is #241.
      // 0.2 %: at a few sharp corners the 2 px outline ends inside a pixel, which keeps a trace of the dot under it
      const q = await p.evaluate(() => { window.__behind = []; window.__pixels = true; __dbg.drawTrackers(); window.__pixels = false; const b = window.__behind; return { n: b.length, all: b.reduce((s, x) => s + x.all, 0), off: b.reduce((s, x) => s + x.off, 0), ratio: Math.min(...b.map(x => x.ratio)) }; });
      check(`${at}, ${id}: only the chart's ground is behind the words`, q.n >= 2 && q.all > 1000 && q.off <= 0.002 * q.all, `${q.off} of ${q.all} px differ`);
      if (id !== 'blueprint' || kind !== 'fails') check(`${at}, ${id}: the words are at least 4.5 : 1 on it`, q.ratio >= 4.5, q.ratio.toFixed(2));
      // 'no load' has no dots: nothing in that sweep has a result
      if (kind === 'fails') {
        const k = await ringOver(p); check(`${at}, ${id}: the keyboard's ring is whole on a dot behind the note`, k.off < 2 && k.on === 120, `${k.on} of 120 points, ${typeof k.off === 'number' ? k.off.toFixed(1) + ' px from the middle of the first line' : k.off}`);
        if (id === 'notebook-calc') await p.screenshot({ path: path.join(SHOTS, `nonepassnote-ring-${width}.png`) });
        await ringBack(p);
      }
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
