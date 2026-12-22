// #759 (UI-A7, UI-W3, UI-W16): the top bar's two switches are the only 2D/3D switches. Truss 3D has no '3D bridge | 2D side view'
// and no View options window; the Trade-off chart has no 2D | 3D of its own: its form follows the top bar's Analysis 2D / 3D.
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const sw = (p, w, d) => p.evaluate(([w, d]) => { const x = document.querySelector(`[data-sw="${w}:${d}"]`); if (x) x.click(); return !!x; }, [w, d]);
const seen = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); if (!e || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }, sel);
// every button on the page whose words are a 2D/3D choice, outside the top bar, the classic dock and the Inputs window's icon
// state (its '3D' there is the 3D inputs group's icon, not a view switch)
const extraSwitches = p => p.evaluate(() => [...document.querySelectorAll('button')].filter(x => !x.closest('#shellNav, #chartDimDock, #anaSwitch, .te-bartab, .s-icons'))
  .filter(x => /^(2D|3D|3D bridge|2D side view)$/.test(x.textContent.trim())).map(x => x.textContent.trim() + '@' + (x.parentElement.id || x.parentElement.className)));
try {
  for (const [W, H] of [[1440, 900], [1024, 600]]) {
    const tag = `${W}x${H}`;
    const p = await openPage(b, srv.url, { width: W, height: H }); await waitRows(p);
    check(`${tag}: the removed switches are not in the page`, await p.evaluate(() => !document.getElementById('topViewSeg') && !document.querySelector('.tdim2')));
    check(`${tag}: no other button offers a 2D/3D choice`, (await extraSwitches(p)).length === 0, (await extraSwitches(p)).join(', '));
    // Truss 3D: the 3D bridge, no View options window
    check(`${tag}: Truss 3D is in the top bar`, await sw(p, 't', 3)); await p.waitForTimeout(500);
    check(`${tag}: Truss 3D shows the 3D bridge`, await p.evaluate(() => __dbg.S.anaMode === '3d' && document.getElementById('fsFill').contains(document.getElementById('c3d'))));
    check(`${tag}: UI-W3: Truss 3D has no View options window`, !(await seen(p, '#win-view')));
    // an old saved '2D side view' choice (S.topView '2d') no longer hides the 3D bridge
    await p.evaluate(() => { __dbg.S.topView = '2d'; });
    await sw(p, 't', 2); await p.waitForTimeout(300); await sw(p, 't', 3); await p.waitForTimeout(500);
    check(`${tag}: an old saved topView '2d' is ignored: Truss 3D still shows the 3D bridge`, await p.evaluate(() => document.getElementById('fsFill').contains(document.getElementById('c3d')) && document.getElementById('drawWrap').hidden));
    await sw(p, 't', 2); await p.waitForTimeout(400);
    check(`${tag}: Truss 2D shows the side view`, await p.evaluate(() => __dbg.S.anaMode === '2d' && document.getElementById('fsFill').contains(document.getElementById('drawWrap'))));
    check(`${tag}: Truss 2D has no View options window`, !(await seen(p, '#win-view')));
    // Analysis: the chart's form follows the top bar
    await sw(p, 'a', 3); await p.waitForTimeout(500);
    check(`${tag}: Analysis 3D gives the 3D Trade-off chart`, await p.evaluate(() => __dbg.S.tab === 'c3'));
    check(`${tag}: Analysis 3D: no 2D/3D switch besides the top bar`, (await extraSwitches(p)).length === 0, (await extraSwitches(p)).join(', '));
    await p.evaluate(() => { const t = document.querySelector('#trackTabs [data-t="hist"]'); if (t) t.click(); }); await p.waitForTimeout(200);
    await p.evaluate(() => { const t = document.querySelector('#trackTabs [data-t="trade"]'); if (t) t.click(); }); await p.waitForTimeout(300);
    check(`${tag}: the Trade-off chart tab, after History, comes back in 3D (follows Analysis 3D)`, await p.evaluate(() => __dbg.S.tab === 'c3'));
    await sw(p, 'a', 2); await p.waitForTimeout(500);
    check(`${tag}: Analysis 2D gives the flat Trade-off chart`, await p.evaluate(() => __dbg.S.tab === 'trade'));
    // #782 (WCAG 2.4.3, UI-K2): the press repaints the bar; focus stays on the button that was pressed, by Enter and by Space
    const at = () => p.evaluate(() => { const e = document.activeElement; return (e.closest('#shellNav') && (e.id || e.dataset.sw || e.dataset.go)) || e.tagName; });
    for (const key of ['Enter', 'Space']) for (const k of ['t:3', 't:2', 'a:3', 'a:2']) {
      await p.focus(`#shellNav [data-sw="${k}"]`); await p.keyboard.press(key); await p.waitForTimeout(400);
      check(`${tag}: #782: ${key} on ${k} keeps focus on it`, (await at()) === k, await at());
    }
    await p.evaluate(() => { __dbg.S.shell.bar = 'W'; TrussApp.redraw(); document.getElementById('runSweep').click(); });
    await p.focus('#shellNav [data-sw="a:2"]'); await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 60000 }); await p.waitForTimeout(300);
    check(`${tag}: #782: a sweep that ends while a view button has focus leaves it there`, (await at()) === 'a:2', await at());
    for (const [sel, want] of [['.lab[data-go="truss"]', 'truss'], ['.lab[data-go="analysis"]:not([id])', 'analysis'], ['#navLast', 'navLast']]) if (await p.$('#shellNav ' + sel)) {
      await p.focus('#shellNav ' + sel); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      check(`${tag}: #782: Enter on the word button ${want} keeps focus on it`, (await at()) === want, await at());
    }
    // a pointer press keeps the button too, without a keyboard ring
    await p.mouse.move(2, H - 2); const box = await p.evaluate(() => { const r = document.querySelector('#shellNav [data-sw="t:2"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.mouse.click(...box); await p.waitForTimeout(400);
    check(`${tag}: #782: a mouse press shows no keyboard ring`, await p.evaluate(() => !document.querySelector('#shellNav :focus-visible')), await at());
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} one-switch checks passed`);
process.exit(bad ? 1 : 0);
