// #700 (UI-H1): a dot's details box on the Analysis charts is whole and on top: no window, top bar, results card or view pad lies over any
// part of it, it doesn't cover its own dot, and on the Trade-off chart it stays beside it (40 px at most).
// By mouse on both charts, by keyboard on the Trade-off chart, at three sizes.
//   node tests/ui/tipclear.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('details box: ');
// what is wrong with the box that shows now, for a dot at x, y (page px) with e px kept free round it; null when no box shows
const judge = (p, id, x, y, e) => p.evaluate(([id, x, y, e]) => {
  const t = document.getElementById(id); if (t.hidden) return null;
  const q = t.getBoundingClientRect(), bad = new Set(); t.style.pointerEvents = 'auto';   // so elementFromPoint can see it
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
    const o = document.elementFromPoint(q.left + 1 + (q.width - 2) * i / 8, q.top + 1 + (q.height - 2) * j / 4);
    if (!o || !t.contains(o)) bad.add(o ? 'under ' + (o.closest('.s-pan, #shellNav, .tabE, .navpad')?.id || o.id || String(o.className)) : 'off the page');
  }
  t.style.pointerEvents = '';
  if (q.left < x + e && q.right > x - e && q.top < y + e && q.bottom > y - e) bad.add('over its dot');
  const far = Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom));
  if (id === 'tradeTip' && far > 40) bad.add(`${Math.round(far)} px from its dot`);
  return [...bad].join(', ');
}, [id, x, y, e]);

try {
  await Promise.all([[1366, 768], [1024, 600], [1920, 1080]].map(async ([width, height]) => {
    const p = await openPage(b, srv.url, { width, height }), size = `${width}x${height}`;
    await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 60000 });
    for (const [cd, cv, tip] of [['trade', 'tradeCanvas', 'tradeTip'], ['c3', 'c3Canvas', 'c3Tip']]) {
      const found = await p.evaluate(cd => { __shell.go('analysis'); const e = document.querySelector(`#chartDimDock [data-cd="${cd}"]`); if (e) e.click(); return !!e; }, cd);
      await p.waitForTimeout(1200);
      // point at a grid of places where the chart itself is on top; a box shows near a dot
      const pts = await p.evaluate(([cv, step]) => { const c = document.getElementById(cv), r = c.getBoundingClientRect(), out = [];
        for (let y = r.top + 10; y < r.bottom - 6; y += step) for (let x = r.left + 10; x < r.right - 6; x += step) if (document.elementFromPoint(x, y) === c) out.push([x, y]); return out; }, [cv, width > 1400 ? 40 : 28]);
      let n = 0; const wrong = [];
      for (const [x, y] of pts) {
        await p.mouse.move(x, y); const w = await judge(p, tip, x, y, 0); if (w === null) continue;
        n++; if (w) wrong.push(`${Math.round(x)},${Math.round(y)} ${w}`);
      }
      check(`${size}, ${cd}, mouse: enough dots were pointed at`, found && n >= 20, `${n} of ${pts.length} places`);
      check(`${size}, ${cd}, mouse: every box is whole, on top and off the pointer`, !wrong.length, `${wrong.length} of ${n}: ${wrong.slice(0, 3).join(' | ')}`);
      if (cd !== 'trade') continue;
      await p.mouse.move(1, height - 1); await p.focus('#' + cv); const bad = []; let k = 0;
      for (let i = 0; i < 60; i++) {
        await p.keyboard.press('ArrowRight');
        const at = await p.evaluate(cv => { const c = document.getElementById(cv), r = c.getBoundingClientRect(); return c.dataset.kbDot ? c.dataset.kbDot.split(',').map((v, i) => +v + (i ? r.top : r.left)) : null; }, cv);
        const w = at && await judge(p, tip, at[0], at[1], 8); if (w === null) continue;
        k++; if (w) bad.push(`dot ${i + 1} ${w}`);
      }
      check(`${size}, ${cd}, keyboard: every box is whole, on top and off its dot`, k >= 20 && !bad.length, `${bad.length} of ${k}: ${bad.slice(0, 3).join(' | ')}`);
    }
    check(`${size}: no page error`, !p.errs.length, p.errs.join(' | ')); await p.close();
  }));
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} details box checks pass`);
process.exit(bad.length ? 1 : 0);
