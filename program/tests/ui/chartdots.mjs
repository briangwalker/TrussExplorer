// ART-M6 (#211): the chart's dots as LCD cells, plotted from right to left when Analysis opens. A theme turns them on with --te-chart-dot: pixel;
// without it every chart is as before. Here the test sets the theme's names itself, on #stage.
//   node tests/ui/chartdots.mjs
import { serve, browser, openPage, waitRows, checker, SHOTS } from './harness.mjs';
import path from 'path';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('chart dots: ');
const LCD = { '--te-chart-dot': 'pixel', '--te-chart-grid': '#8f9a7c', '--te-chart-ink': '#1d2a1e', '--te-chart-font': "'VT323', monospace" };
const go = (p, sel) => p.evaluate(s => document.querySelector(s).click(), sel);
const look = (p, v) => p.evaluate(v => { const st = document.getElementById('stage').style; Object.entries(v).forEach(([k, x]) => x === null ? st.removeProperty(k) : st.setProperty(k, x)); __dbg.drawTrackers(); }, v);
// keep the whole chart, to compare each frame of the plot with
const keep = (p, id) => p.evaluate(id => { const c = document.getElementById(id); window.__full = c.getContext('2d').getImageData(0, 0, c.width, c.height); }, id);
const open = async (p, id, sel) => {   // from Truss to Analysis, reading the canvas on every frame until the plot is over
  await go(p, '[data-sw="t:2"]'); await p.waitForTimeout(400);
  return p.evaluate(async ([id, sel]) => {
    const c = document.getElementById(id), F = window.__full, out = [], t = performance.now(); document.querySelector(sel).click();
    for (;;) {
      await new Promise(r => requestAnimationFrame(r)); const ms = performance.now() - t;
      if (c.width === F.width && c.height === F.height) {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = -1, x1 = -1;
        for (let x = 0; x < c.width; x++) for (let y = 0; y < c.height; y += 1) { const i = (y * c.width + x) * 4; if (d[i] !== F.data[i] || d[i + 1] !== F.data[i + 1] || d[i + 3] !== F.data[i + 3]) { if (x0 < 0) x0 = x; x1 = x; break; } }
        out.push({ ms, x0, x1, on: c.dataset.plotting === '1' });
      }
      if (ms > 400 && c.dataset.plotting !== '1' || ms > 8000) return { out, ms, w: c.width };
    }
  }, [id, sel]);
};
try {
  for (const [dim, id, sel] of [['2D', 'tradeCanvas', '[data-sw="a:2"]'], ['3D', 'c3Canvas', '[data-sw="a:3"]']]) {
    const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p);
    await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 90000 });
    await go(p, sel); await p.waitForTimeout(900);
    const before = await p.evaluate(id => document.getElementById(id).toDataURL(), id);
    check(`${dim}: with no name set nothing plots`, await p.evaluate(id => !('plotting' in document.getElementById(id).dataset), id));
    await look(p, LCD);
    check(`${dim}: the theme's names change the chart`, before !== await p.evaluate(id => document.getElementById(id).toDataURL(), id));
    await p.screenshot({ path: path.join(SHOTS, `chartdots-${dim}.png`) });
    await keep(p, id);
    const r = await open(p, id, sel), part = r.out.filter(q => q.on), mid = part.filter(q => q.x1 >= 0);
    check(`${dim}: it plots when Analysis opens, for about 2 s`, part.length > 5 && r.ms > 1700 && r.ms < 4000, `${Math.round(r.ms)} ms, ${part.length} frames`);
    check(`${dim}: what is missing only shrinks, and its right edge moves left`, mid.length > 4 && mid.every((q, i) => !i || q.x1 <= mid[i - 1].x1) && mid[0].x1 > mid[mid.length - 1].x1 + 200, JSON.stringify([mid[0], mid[mid.length - 1]]));
    check(`${dim}: no frame shows the last visit's dots before it starts`, r.out[0].x1 >= 0 && r.out.every((q, i) => !i || q.x1 < 0 || r.out[i - 1].x1 >= 0), JSON.stringify(r.out.slice(0, 3)));
    check(`${dim}: at the end the chart is the whole chart`, r.out[r.out.length - 1].x1 === -1, JSON.stringify(r.out[r.out.length - 1]));
    // every dot can be used while it plots; a key on the chart ends it
    await go(p, '[data-sw="t:2"]'); await p.waitForTimeout(400); await go(p, sel); await p.waitForTimeout(500);
    const k = await p.evaluate(id => { const c = document.getElementById(id); return { on: c.dataset.plotting === '1', dots: +c.dataset.dots }; }, id);
    await p.evaluate(id => document.getElementById(id).focus(), id); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200);
    check(`${dim}: a key on the chart ends the plot`, k.on && k.dots > 0 && await p.evaluate(id => !('plotting' in document.getElementById(id).dataset), id), JSON.stringify(k));
    await p.keyboard.press('Escape');
    // another tab and back doesn't plot again
    await go(p, '#trackTabs [data-t="hist"]'); await p.waitForTimeout(2200); await go(p, '#trackTabs [data-t="trade"]'); await p.waitForTimeout(80);
    check(`${dim}: another tab and back shows the dots at once`, await p.evaluate(id => !('plotting' in document.getElementById(id).dataset), id));
    // reduced motion: at once
    await p.emulateMedia({ reducedMotion: 'reduce' }); await go(p, '[data-sw="t:2"]'); await p.waitForTimeout(400); await go(p, sel); await p.waitForTimeout(250);
    check(`${dim}: reduced motion: every dot at once`, await p.evaluate(id => { const c = document.getElementById(id); return !('plotting' in c.dataset) && +c.dataset.dots > 0; }, id));
    // the names away: the chart is what it was, to the pixel (the arrow key may have moved the 3D view, so that goes home first)
    if (dim === '3D') await p.evaluate(() => document.getElementById('c3Reset').click());
    await look(p, Object.fromEntries(Object.keys(LCD).map(q => [q, null]))); await p.waitForTimeout(300);
    check(`${dim}: without the names it is the old chart again, to the pixel`, before === await p.evaluate(id => document.getElementById(id).toDataURL(), id));
    check(`${dim}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  {   // with Scene transitions on, the dots wait for the landing: none shows before it, and the plot ends about 2.4 s after the scene began
    const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 90000 });
    await look(p, LCD); await p.evaluate(() => { const s = document.getElementById('swScenes'); if (!s.checked) s.click(); });
    const r = await p.evaluate(async () => {
      const t = performance.now(), c = document.getElementById('tradeCanvas'); let a = 0, end = 0; document.querySelector('[data-sw="a:2"]').click();
      while (performance.now() - t < 9000) { await new Promise(q => requestAnimationFrame(q)); const n = performance.now(); if (!a && document.querySelector('#stage .te-scene')) a = n; if (c.dataset.plotting === '1') end = n; else if (end) break; }
      return { scene: a > 0, ms: end - a, wait: TrussSceneMotion.landing(1000) };
    });
    check('with a scene, the plot counts from its landing', r.scene && r.ms > r.wait + 1700 && r.ms < r.wait + 3500, JSON.stringify(r));
    check('with a scene: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
  }
  {   // ART-W16: on the screen the needed line, its words and 'current' are in the screen's ink, passing dots are full strength, and a chart in the small view stays as it was
    const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 90000 }); await go(p, '[data-sw="a:2"]'); await p.waitForTimeout(600);
    const small = () => p.evaluate(() => { const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;left:0;top:0;width:320px;height:180px'; document.body.append(c); try { return ['trade', 'c3'].map(t => { TrussApp.chartInto(c, t); return c.toDataURL(); }); } finally { c.remove(); } });
    const was = await small(); await look(p, LCD); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const P = CanvasRenderingContext2D.prototype, t = P.fillText, f = P.fillRect, got = { words: {}, a: new Set(), dot: 0 };
      P.fillText = function (s, ...a) { if (this.canvas.id === 'tradeCanvas') got.words[String(s).split(' ')[0]] = this.fillStyle; return t.call(this, s, ...a); };
      P.fillRect = function (...a) { if (this.canvas.id === 'tradeCanvas') got.a.add(+this.globalAlpha.toFixed(2)); return f.apply(this, a); };
      try { __dbg.drawTrackers(); } finally { P.fillText = t; P.fillRect = f; } return { needed: got.words.needed, current: got.words.current, a: [...got.a].sort() };
    });
    check('the needed line\'s words and current are in the screen\'s ink', r.needed === '#1d2a1e' && r.current === '#1d2a1e', JSON.stringify(r));
    check('a passing dot is full strength, a failing one 30 %', JSON.stringify(r.a) === '[0.3,1]', JSON.stringify(r.a));
    check('a chart in the small view is the same as without the names, to the pixel', JSON.stringify(was) === JSON.stringify(await small()));
    check('the screen\'s ink: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
  }
  // one dot, read on the pixels: a 2 x 2 square of 3 px cells on the chart's own 3 px grid
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p);
  const sq = await p.evaluate(v => {
    Object.entries(v).forEach(([k, x]) => document.getElementById('stage').style.setProperty(k, x));
    const P = CanvasRenderingContext2D.prototype, f = P.fillRect, got = []; P.fillRect = function (...a) { if (this.canvas.id === 'tradeCanvas') got.push(a); return f.apply(this, a); };
    document.querySelector('[data-sw="a:2"]').click(); __dbg.drawTrackers(); P.fillRect = f; return got;
  }, LCD);
  check('each dot is a 6 px square on a grid of 3 px cells', sq.length > 100 && sq.every(([x, y, w, h]) => w === 6 && h === 6 && x % 3 === 0 && y % 3 === 0), JSON.stringify(sq.slice(0, 2)));
  await p.close();
} finally { await b.close(); srv.close(); }
const fails = check.results.filter(x => !x.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} chart dot checks passed`);
process.exit(fails.length ? 1 : 0);
