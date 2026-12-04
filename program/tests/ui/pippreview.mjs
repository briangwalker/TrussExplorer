// BPD-36 (#620 part 1, TE-B-1232; UI-H2, UI-W10, UI-A10, UI-A11): a click on a Trade-off chart dot is a load request on the PIP preview
// channel (TrussPreview.load, src/preview.js); the app's one load listener (app/96-undo-toasts.js) puts the design on screen through the
// existing load path and shows 'Loaded design … · Undo'; Undo puts back the bridge from before the click. A 'preview' message on the
// channel changes nothing in the main view and writes no storage (the PIP draws it: list A part 2).
// Part 1a only: hover previews and keyboard focus on a dot (UI-H1, UI-K3) are not built yet; see the PR.
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const toast = p => p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden ? { text: t.textContent, undo: !!t.querySelector('[data-undo]') } : null; });
const key = p => p.evaluate(() => JSON.stringify({ family: __dbg.S.family, panels: +__dbg.S.panels, height: +__dbg.S.height, ratio: +__dbg.S.ratio, curve: +__dbg.S.curve }));
try {
  const p = await openPage(b, srv.url, { width: 1366, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await waitRows(p);
  await p.click('#shellNav [data-go="analysis"]'); await p.waitForTimeout(900);
  // every message on the channel, in order (the test listens only; it sends nothing)
  await p.evaluate(() => { window.__msgs = []; TrussPreview.on(m => window.__msgs.push({ kind: m.kind, from: m.from })); });

  // a dot whose design is not the one on screen
  const dot = await p.evaluate(() => {
    // the dots are inside the app's closure: find one by its tooltip, which names its panels and height ('… · 6 panels · h 70 · …')
    const cv = document.getElementById('tradeCanvas'), r = cv.getBoundingClientRect(), tip = document.getElementById('tradeTip'), S = __dbg.S;
    for (let y = r.top + 24; y < r.bottom - 24; y += 4) for (let x = r.left + 24; x < r.right - 24; x += 4) {
      cv.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));
      if (tip.hidden || document.elementFromPoint(x, y) !== cv) continue;   // a real click must reach the canvas
      const m = /(\d+) panels · h ([\d.]+)/.exec(tip.textContent); if (!m || !/click to load it/.test(tip.textContent)) continue;
      const panels = +m[1], height = +m[2];
      if (panels !== +S.panels || Math.abs(height - S.height) > 0.5) { cv.dispatchEvent(new MouseEvent('mouseleave')); return { x, y, panels, height }; }
    }
    return null;
  });
  check('the Trade-off chart has a dot whose design is not the one on screen', !!dot, JSON.stringify(dot));
  if (dot) {
    const before = await key(p);
    const ls0 = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));

    // UI-A10, UI-A11: a preview on the channel changes no main-view state and writes no storage
    const pv = await p.evaluate(() => { const S0 = JSON.stringify(__dbg.S); TrussPreview.preview({ tr: __dbg.tr, res: __dbg.res, S: __dbg.S }, 'chart'); TrussPreview.clear('chart'); return S0 === JSON.stringify(__dbg.S); });
    await p.waitForTimeout(300);
    const ls1 = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
    check('a preview and a clear on the channel leave __dbg.S unchanged (UI-A10)', pv);
    check('a preview and a clear on the channel write no storage: localStorage byte-identical (UI-A11)', ls0 === ls1);
    check('a preview and a clear change nothing on screen: same design', (await key(p)) === before);
    check('no toast after a preview and a clear', (await toast(p)) === null || !/^Loaded design/.test((await toast(p)).text));

    // UI-H2: the click sends load on the channel and the main view takes the design
    await p.evaluate(() => { window.__msgs = []; });
    await p.mouse.click(dot.x, dot.y); await p.waitForTimeout(700);
    const msgs = await p.evaluate(() => window.__msgs);
    check('a click on a dot sends one load on the channel, from "chart"', msgs.length === 1 && msgs[0].kind === 'load' && msgs[0].from === 'chart', JSON.stringify(msgs));
    const after = await p.evaluate(() => ({ panels: +__dbg.S.panels, height: +__dbg.S.height }));
    check('the main view holds the clicked design (panels and height)', after.panels === dot.panels && Math.abs(after.height - dot.height) < 0.51, JSON.stringify({ after, dot }));
    const t = await toast(p);
    check('the toast says "Loaded design …" and offers Undo (UI-H2, UI-W10)', !!t && /^Loaded design/.test(t.text) && t.undo, JSON.stringify(t));
    check('the channel holds no preview after a load', await p.evaluate(() => TrussPreview.current() === null));

    // Undo puts back the bridge from before the click
    await p.click('.te-toast [data-undo]'); await p.waitForTimeout(700);
    check('Undo puts back the design from before the click', (await key(p)) === before, `${await key(p)} vs ${before}`);

    // a second load, then a change by the app: Undo no longer applies (the main view no longer holds the loaded design)
    await p.mouse.click(dot.x, dot.y); await p.waitForTimeout(700);
    const t2 = await toast(p);
    check('a second click loads again with its own toast', !!t2 && /^Loaded design/.test(t2.text));
    const moved = await p.evaluate(() => { __dbg.load({ family: __dbg.S.family, panels: Math.max(2, Math.min(12, +__dbg.S.panels === 4 ? 6 : 4)), height: +__dbg.S.height, ratio: +__dbg.S.ratio, sideAngle: +__dbg.S.sideAngle, pattern: __dbg.S.pattern, vert: 'current' }); return JSON.stringify({ family: __dbg.S.family, panels: +__dbg.S.panels, height: +__dbg.S.height, ratio: +__dbg.S.ratio, curve: +__dbg.S.curve }); });
    const undo2 = await p.evaluate(() => { const fn = document.querySelector('.te-toast:not([hidden]) [data-undo]'); if (fn) fn.click(); return !!fn; });
    await p.waitForTimeout(500);
    check('once the app has changed the design since the load, that toast\'s Undo changes nothing', !undo2 || (await key(p)) === moved, `${await key(p)} vs ${moved}`);
  }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  await b.close(); srv.close();
}
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} pippreview checks passed`);
process.exit(bad ? 1 : 0);
