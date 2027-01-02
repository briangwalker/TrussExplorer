// balsaPixel 1.0: the window layout (step 1) and the theme setup (#108).
import { serve, browser, openPage, waitRows, checker, SHOTS, ringPx } from './harness.mjs';
import path from 'path';
import fs from 'fs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const rect = (p, q) => p.evaluate(q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, q);
// the icon that has the focus in a window's icons: { ic, pressed }, or { ic: null, on } when the focus is elsewhere
const iconFocus = (p, w) => p.evaluate(w => { const a = document.activeElement; return a.closest(`#win-${w} .s-icons`) ? { ic: a.dataset.ic, pressed: a.getAttribute('aria-pressed') } : { ic: null, on: a.id || a.tagName }; }, w);
const st = (p, w) => p.evaluate(w => __shell.state.w[__shell.state.place][w], w);
const visible = (p, q) => p.evaluate(q => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, q);
try {
  const p = await openPage(b, srv.url); await waitRows(p); await p.waitForTimeout(500);
  // ---------- the stage and the contract ----------
  check('the page sits inside #stage, Notebook + Calculator by default for a new visitor (75a, TE-B-757)', await p.evaluate(() => { const s = document.getElementById('stage'); return !!s && s.dataset.theme === 'notebook-calc' && document.getElementById('themeCss').textContent.length > 500 && document.body.children.length === 1; }));
  check('the v61 page is hidden (no header, no dock bar)', !(await visible(p, 'header.top')) && !(await visible(p, '.dockbar')));
  const parts = await p.evaluate(() => ['top-bar', 'nav-button', 'view-pill', 'switch', 'button', 'icon-button', 'segmented', 'edge-tab', 'stepper', 'window', 'window-title', 'results', 'toast', 'badge', 'table', 'drawing', 'sheet']
    .filter(x => !document.querySelector(`#stage [data-part="${x}"]`)));
  check('every part of the contract is tagged with data-part and data-slot', parts.length === 0, parts.join(', '));
  check('slots are only bg, ctl or disp', await p.evaluate(() => [...document.querySelectorAll('#stage [data-slot]')].every(e => ['bg', 'ctl', 'disp'].includes(e.dataset.slot))));
  check('v61 buttons carry the contract classes (.s-b, .s-b.dark)', await p.evaluate(() => !!document.querySelector('#stage .btn.s-b.dark') && !!document.querySelector('#stage .btn.ghost.s-b:not(.dark)')));
  check('picked controls carry .on (aria-pressed / aria-checked / aria-selected)', await p.evaluate(() => [...document.querySelectorAll('#stage .seg button[aria-pressed="true"]')].every(b => b.classList.contains('on')) && !!document.querySelector('#stage .seg button.on')));
  check('the 3D view cube buttons no longer use .nb (it belongs to the top bar)', await p.evaluate(() => !document.querySelector('.navcube .nb, .navpad .nb')));
  check('no two elements share an id', await p.evaluate(() => { const c = {}; document.querySelectorAll('[id]').forEach(e => { c[e.id] = (c[e.id] || 0) + 1; }); return Object.values(c).every(n => n === 1); }));

  // ---------- Truss place ----------
  check('starts in Truss: the drawing fills the screen', await p.evaluate(() => __shell.state.place === 'truss' && document.getElementById('fsFill').contains(document.getElementById('drawWrap'))));
  check('the Inputs window holds the inputs', await p.evaluate(() => document.getElementById('win-inputs').contains(document.getElementById('inputsPane'))) && await visible(p, '#win-inputs'));
  check('UI-W5: the Drawing window holds the drawing toggles and the legend', await p.evaluate(() => { const w = document.getElementById('win-drawing'); return w.contains(document.getElementById('showDims')) && w.contains(document.getElementById('tg-showDims')) && !!w.querySelector('.legend'); }));
  check('UI-W3: View options in Truss 2D has none of its own tools, so it is not on screen', await p.evaluate(() => !document.getElementById('win-view').contains(document.getElementById('showDims'))) && !(await visible(p, '#win-view')));
  check('the results card shows the verdict', /PASSES|FAILS|UNSTABLE/.test(await p.textContent('#resCard')));
  // UI-A3, UI-A4, UI-W1: the picture is the base layer. It covers the WHOLE stage; every window, the top bar and the results card too, floats over it.
  const wholeStage = () => p.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const overlaps = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const same = (a, b) => !!a && !!b && ['l', 't', 'r', 'b'].every(k => Math.abs(a[k] - b[k]) <= 1);
  const fill0 = await rect(p, '#fsFill');
  { const s0 = await wholeStage(), i = await rect(p, '#win-inputs'), bar = await rect(p, '#shellNav'), cardR = await rect(p, '#resCard');
    check('UI-A3: the drawing covers the whole stage', same(fill0, s0), JSON.stringify({ fill: fill0, stage: s0 }));
    check('UI-A3, UI-W1: the top bar and the results card float over the drawing (#382)', overlaps(bar, fill0) && overlaps(cardR, fill0) && fill0.t <= bar.t, JSON.stringify({ bar, card: cardR, fillT: fill0.t }));
    check('the 2D drawing\'s default fit starts below the top bar', await p.evaluate(() => { const d = document.getElementById('draw').getBoundingClientRect(), n = document.getElementById('shellNav').getBoundingClientRect(); return d.top >= n.bottom; }));
    check('UI-A3: the Inputs window floats over the drawing (not beside it)', fill0.l <= i.l && fill0.r >= i.r, JSON.stringify({ fillL: fill0.l, inputsL: i.l })); }
  const fillSame = async (what) => { await p.waitForTimeout(300); const f = await rect(p, '#fsFill'); check(`UI-A3: ${what} doesn't move or resize the drawing`, same(f, fill0), JSON.stringify(f)); };
  await p.screenshot({ path: path.join(SHOTS, 'shell-truss.png') });

  // three states: W → I → T, the edge tab, peek, and back
  const grps = await p.evaluate(() => document.querySelectorAll('#inputsPane > details.grp').length);
  await p.click('#win-inputs [data-step="shrink"]'); await p.waitForTimeout(250);
  await fillSame('resizing a window (Inputs to icons)');
  check('‹ shrinks Inputs to icons, one per section', await st(p, 'inputs') === 'I' && (await p.locator('#win-inputs .s-icons [data-ic]').count()) === grps && !(await visible(p, '#inputsPane')));
  check('the icons window is narrow', (await rect(p, '#win-inputs')).w <= 60);
  await p.click('#win-inputs .s-icons [data-ic="g1"]'); await p.waitForTimeout(250);
  check('an icon opens the window at its section', await st(p, 'inputs') === 'W' && await visible(p, '#inputsPane'));
  await p.click('#win-inputs [data-step="shrink"]'); await p.click('#win-inputs [data-step="shrink"]'); await p.waitForTimeout(250);
  check('‹ again leaves a tab on the left edge', await st(p, 'inputs') === 'T' && !(await visible(p, '#win-inputs')) && await visible(p, '.tabE[data-tab="inputs"]'));
  await fillSame('closing a window (Inputs to a tab)');
  await p.hover('.tabE[data-tab="inputs"]'); await p.waitForTimeout(500);
  check('hovering the tab peeks at the window', await p.evaluate(() => document.getElementById('win-inputs').classList.contains('peek')) && await visible(p, '#win-inputs'));
  await p.mouse.move(900, 500); await p.waitForTimeout(700);
  check('moving away ends the peek', !(await visible(p, '#win-inputs')));
  await p.click('.tabE[data-tab="inputs"]'); await p.waitForTimeout(250);
  check('clicking the tab brings the window back', await st(p, 'inputs') === 'W' && await visible(p, '#win-inputs'));
  // BPD-7: the Inputs window is the window piece (UI-W4, UI-A4, UI-W15)
  { const w = await rect(p, '#win-inputs'), vw = await p.evaluate(() => innerWidth);
    check('UI-W4: the Inputs window is the window piece, at home on the left edge, holding #inputsPane', await p.evaluate(() => { const w = document.getElementById('win-inputs'); return w.hasAttribute('data-pc') && w.dataset.part === 'window' && w.dataset.home === 'left' && w.getAttribute('role') === 'region' && w.contains(document.getElementById('inputsPane')); }) && w.l <= 14);
    check('UI-W15: Inputs is at most 400 px and never over 40 % of the stage', w.w <= 400 + 0.5 && w.w <= vw * 0.4 + 0.5, JSON.stringify({ w: w.w, vw }));
    check('UI-A4: one ‹ in the words state (› hidden)', await p.evaluate(() => { const w = document.getElementById('win-inputs'); return !w.querySelector('[data-step="grow"]').offsetParent && !!w.querySelector('[data-step="shrink"]').offsetParent; })); }
  await p.click('#win-inputs [data-step="shrink"]'); await p.waitForTimeout(200);
  check('UI-W15: the icons state is one 52 px column', Math.abs((await rect(p, '#win-inputs')).w - 52) <= 1, JSON.stringify(await rect(p, '#win-inputs')));
  await p.click('#win-inputs [data-step="shrink"]'); await p.waitForTimeout(250);
  { const t = await rect(p, '.tabE[data-tab="inputs"]');
    check('UI-W4: the tab reads ▸ INPUTS, on the left edge', /▸\s*inputs/i.test(await p.textContent('.tabE[data-tab="inputs"]')) && t.l <= 1, JSON.stringify(t)); }
  await fillSame('closing the Inputs window (to its tab)');
  await p.click('.tabE[data-tab="inputs"]'); await p.waitForTimeout(250);
  await fillSame('opening a window (Inputs from its tab)');
  await p.evaluate(() => { const w = document.getElementById('win-drawing'); w.style.right = '200px'; w.style.top = '300px'; });
  await fillSame('moving a window by hand (Drawing)');
  await p.evaluate(() => __shell.layout());

  // ---------- the Drawing window: built from the window piece (UI-W5, UI-A4, UI-W8, UI-W9, UI-D6, UI-A3; BPD-3) ----------
  const TG = ['showDims', 'resOnDraw', 'showForces', 'd3ShowPlan', 'd3ShowSec', 'showGhosts', 'showIds', 'showElems', 'showDef'];
  check('the Drawing window is the window piece, at home on the right edge', await p.evaluate(() => { const w = document.getElementById('win-drawing'); return w.hasAttribute('data-pc') && w.dataset.part === 'window' && w.dataset.home === 'right' && w.getAttribute('role') === 'region'; }));
  const ONLY3D = ['d3ShowPlan', 'd3ShowSec'], TG2 = TG.filter(k => !ONLY3D.includes(k));
  check('UI-A8: on a fresh page in Truss 2D, the Plan view and End view toggles are already hidden', await p.evaluate(() => document.getElementById('tg-d3ShowPlan').closest('.te-togrow').hidden && document.getElementById('tg-d3ShowSec').closest('.te-togrow').hidden && !document.getElementById('tg-showDims').closest('.te-togrow').hidden));
  check('it starts as icons in Truss, one per drawing toggle that works in 2D (BPD-9, UI-A8: no Plan view / End view icon in 2D)', await st(p, 'drawing') === 'I' && (await p.locator('#win-drawing .s-icons [data-ic]').count()) === TG2.length && (await p.locator('#win-drawing .s-icons [data-ic="d3ShowPlan"]').count()) === 0);
  { const was = await p.isChecked('#showIds'); await p.click('#win-drawing .s-icons [data-ic="showIds"]'); await p.waitForTimeout(200);
    check('an icon flips its toggle, and the toggle piece follows', (await p.isChecked('#showIds')) === !was && (await p.getAttribute('#win-drawing .s-icons [data-ic="showIds"]', 'aria-pressed')) === String(!was) && (await p.getAttribute('#tg-showIds', 'aria-checked')) === String(!was));
    await p.click('#win-drawing .s-icons [data-ic="showIds"]'); await p.waitForTimeout(150); }
  // RMA-129 (TE-B-2224, #978, WCAG 2.4.3): a switch pressed by key keeps the focus, though the icons are painted again
  for (const key of ['Space', 'Enter']) {   // the second press puts the switch back
    const was = await p.isChecked('#showIds'); await p.focus('#win-drawing .s-icons [data-ic="showIds"]'); await p.keyboard.press(key); await p.waitForTimeout(200);
    const f = await iconFocus(p, 'drawing');
    check(`UI-K2: ${key} on a Drawing icon flips it and the focus stays on it`, (await p.isChecked('#showIds')) === !was && f.ic === 'showIds' && f.pressed === String(!was), JSON.stringify(f)); }
  await p.click('#win-drawing [data-step="grow"]'); await p.waitForTimeout(300);
  { const d = await rect(p, '#win-drawing'), vw = await p.evaluate(() => innerWidth);
    check('UI-W5: › grows it to words, at the right edge', await st(p, 'drawing') === 'W' && await visible(p, '#tg-showDims') && d.r >= vw - 14 && d.l > vw / 2, JSON.stringify(d)); }
  await fillSame('opening the Drawing window');
  check('every drawing option is a toggle piece with its words (the checkbox keeps its id)', await p.evaluate(TG => TG.every(k => { const t = document.getElementById('tg-' + k), c = document.getElementById(k); return t && t.getAttribute('role') === 'switch' && t.hasAttribute('data-pc') && c && c.type === 'checkbox' && t.getAttribute('aria-checked') === String(c.checked) && t.closest('label').textContent.trim().length > 3; }), TG));
  // every toggle still switches its layer: the checkbox, the app's setting and (in 2D) the drawing all follow
  const STATE = { showDims: 'S.showDims', resOnDraw: 'S.resOnDraw', showForces: 'S.showForces', d3ShowPlan: 'S.d3.showPlan', d3ShowSec: 'S.d3.showSec', showGhosts: 'S.showGhosts', showIds: 'S.showIds', showElems: 'S.showElems', showDef: 'S.showDef' };
  for (const k of TG2) {
    const read = () => p.evaluate(([k, path]) => { const S = __dbg.S, v = path.split('.').slice(1).reduce((o, x) => o && o[x], S); return { cb: document.getElementById(k).checked, s: v !== false && v != null && v !== 0 ? !!v : false, draw: document.getElementById('draw').innerHTML.length + ':' + document.getElementById('draw').querySelectorAll('*').length + ':' + (document.getElementById('resOv') ? document.getElementById('resOv').hidden : '-') }; }, [k, STATE[k]]);   // resOnDraw's layer is the #resOv overlay
    const a = await read(); await p.click('#tg-' + k); await p.waitForTimeout(250); const b = await read();
    const ok = b.cb === !a.cb && b.s === b.cb && (ONLY3D.includes(k) || a.draw !== b.draw);
    check(`toggle ${k}: switches its layer`, ok, JSON.stringify({ a, b }));
    await p.click('#tg-' + k); await p.waitForTimeout(200);
  }
  // BPD-9: the 3D-only toggles are hidden in 2D (UI-A8), and nothing in the Drawing window sticks out past its edge (UI-W15)
  check('UI-A8: Plan view and End view (3D only) are hidden in Truss 2D', !(await visible(p, '#tg-d3ShowPlan')) && !(await visible(p, '#tg-d3ShowSec')) && await visible(p, '#tg-showDims'));
  check('UI-W15: the Drawing window\'s content stays inside it; the member table scrolls inside its own box', await p.evaluate(() => { const w = document.getElementById('win-drawing'), bd = w.querySelector('.s-bd'), R = w.getBoundingClientRect();
    const kids = [...bd.children].filter(e => e.getBoundingClientRect().width), tbl = bd.querySelector('#s-members .bd, .bd'), ok = kids.every(e => e.getBoundingClientRect().right <= R.right + 1);
    return ok && bd.scrollWidth <= bd.clientWidth + 1 && (!tbl || ['auto', 'scroll'].includes(getComputedStyle(tbl).overflowX)); }));
  check('UI-D6: no two toggle labels overlap', await p.evaluate(() => { const r = [...document.querySelectorAll('#win-drawing .te-togrow')].map(e => e.getBoundingClientRect()).filter(x => x.width); return r.every((a, i) => r.every((b, j) => i >= j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)); }));
  // UI-W8: windows aren't pop-ups, so a click on the picture leaves the Drawing window open
  await p.mouse.click(700, 700); await p.waitForTimeout(250);
  check('UI-W8: a click on the picture leaves the Drawing window open', await st(p, 'drawing') === 'W' && await visible(p, '#win-drawing'));
  await p.click('#win-drawing [data-step="shrink"]'); await p.waitForTimeout(200);
  await fillSame('resizing the Drawing window (to icons)');
  await p.click('#win-drawing [data-step="shrink"]'); await p.waitForTimeout(300);
  check('UI-W5: › again leaves the tab ◂ DRAWING on the right edge', await st(p, 'drawing') === 'T' && !(await visible(p, '#win-drawing')) && await visible(p, '.tabE[data-tab="drawing"]') && /◂\s*drawing/i.test(await p.textContent('.tabE[data-tab="drawing"]')));
  await fillSame('closing the Drawing window (to its tab)');
  await p.hover('.tabE[data-tab="drawing"]'); await p.waitForTimeout(600);
  { const w = await rect(p, '#win-drawing'), t = await rect(p, '.tabE[data-tab="drawing"]');
    check('UI-W9, UI-W17: hovering the tab peeks beside it', await p.evaluate(() => document.getElementById('win-drawing').classList.contains('peek')) && await visible(p, '#win-drawing') && w.r <= t.l - 6, JSON.stringify({ w, t })); }
  await fillSame('a peek (a window moved beside its tab)');
  await p.mouse.move(700, 700); await p.waitForTimeout(800);
  check('moving away ends the peek', !(await visible(p, '#win-drawing')));
  await p.click('.tabE[data-tab="drawing"]'); await p.waitForTimeout(300);
  check('clicking the tab brings it back in words', await st(p, 'drawing') === 'W' && await visible(p, '#win-drawing'));
  await p.click('#win-drawing [data-step="shrink"]'); await p.waitForTimeout(200);
  // results
  await p.click('#resCard'); await p.waitForTimeout(250);
  check('the results card opens the full results', await visible(p, '#win-results') && await p.evaluate(() => document.getElementById('win-results').contains(document.getElementById('stats'))));
  await p.click('#resCard'); await p.waitForTimeout(200);
  check('and closes them again', !(await visible(p, '#win-results')));
  // Esc stays put
  await p.click('#fsFill', { position: { x: 30, y: 30 } }).catch(() => {}); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  check('Esc does not leave the place', await p.evaluate(() => document.getElementById('fsFill').contains(document.getElementById('drawWrap'))));

  // ---------- 2D | 3D, Analysis, back ----------
  const inputs2d = await rect(p, '#win-inputs');
  await p.click('#shellNav [data-sw="t:3"]'); await p.waitForTimeout(1200);
  { // #759 (UI-W3): View options is Analysis only, so in Truss 3D the left edge holds Inputs alone (UI-W16), at the same home as in Truss 2D (UI-A2)
    const i = await rect(p, '#win-inputs'), wins = await p.evaluate(() => [...document.querySelectorAll('#stage [id^="win-"]')].filter(e => e.id !== 'win-inputs' && e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return { id: e.id, l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
    const hit = wins.filter(w => overlaps(i, w)).map(w => w.id), viewOn = await visible(p, '#win-view');
    check('UI-W3, UI-W16: in Truss 3D there is no View options window, and Inputs is alone on the left edge, where it is in Truss 2D, never overlapped', await visible(p, '#win-inputs') && !viewOn && !!inputs2d && Math.abs(i.l - 12) <= 1 && Math.abs(i.l - inputs2d.l) <= 1 && Math.abs(i.t - inputs2d.t) <= 1 && !hit.length, JSON.stringify({ viewOn, inputs2d, inputs3d: i, hit })); }
  { // BPD-9: in Truss 3D, Plan view and End view are back, as toggles and as icons, and they switch their layers
    const icons3 = await p.locator('#win-drawing .s-icons [data-ic]').count();
    await p.click('#win-drawing [data-step="grow"]').catch(() => {}); await p.waitForTimeout(300);
    const shown = await visible(p, '#tg-d3ShowPlan') && await visible(p, '#tg-d3ShowSec');
    const was = await p.evaluate(() => [__dbg.S.d3.showPlan !== false, document.getElementById('d3ShowPlan').checked]);
    await p.click('#tg-d3ShowPlan'); await p.waitForTimeout(250);
    const now = await p.evaluate(() => [__dbg.S.d3.showPlan !== false, document.getElementById('d3ShowPlan').checked]);
    await p.click('#tg-d3ShowPlan'); await p.waitForTimeout(200);
    check('UI-A8: in Truss 3D the Plan view and End view toggles are back and switch their layer', shown && now[0] === !was[0] && now[1] === !was[1], JSON.stringify({ shown, was, now, icons3 }));
    await p.click('#win-drawing [data-step="shrink"]').catch(() => {}); await p.waitForTimeout(250);
    check('UI-A8: and their icons are back in the icons state (one per toggle)', (await p.locator('#win-drawing .s-icons [data-ic]').count()) === TG.length); }
  check('Truss 3D: the analysis model is 3D and the 3D bridge fills the screen', await p.evaluate(() => __dbg.S.anaMode === '3d' && document.getElementById('fsFill').contains(document.getElementById('c3d'))));
  await p.click('#shellNav [data-sw="t:2"]'); await p.waitForTimeout(800);
  check('Truss 2D: back to the side view', await p.evaluate(() => __dbg.S.anaMode === '2d' && document.getElementById('fsFill').contains(document.getElementById('drawWrap'))));
  await p.click('#shellNav [data-go="analysis"]'); await p.waitForTimeout(700);
  { const f = await rect(p, '#fsFill'), s0 = await wholeStage(), c = await rect(p, '#tradeCanvas'), bar = await rect(p, '#shellNav');
    check('UI-A3: in Analysis the chart covers the whole stage and draws behind the top bar too', same(f, s0) && !!c && c.t <= bar.t && overlaps(bar, c), JSON.stringify({ fill: f, canvas: c })); }
  check('Analysis: the chart fills the screen and its controls are in View options', await p.evaluate(() => __shell.state.place === 'analysis' && document.getElementById('fsFill').contains(document.getElementById('tradeCanvas')) && document.getElementById('win-view').contains(document.getElementById('trackTabs'))));
  check('Inputs start as a tab in Analysis (each place keeps its own layout)', await st(p, 'inputs') === 'T');
  check('Analysis shows how many designs pass', /\d/.test(await p.textContent('#shellNav .vp.on .badge').catch(() => '')));
  await p.click('#shellNav [data-sw="a:3"]'); await p.waitForTimeout(700);
  check('Analysis 3D: the 3D trade-off chart', await p.evaluate(() => __dbg.S.tab === 'c3' && document.getElementById('fsFill').contains(document.getElementById('c3Canvas'))));
  await p.click('#shellNav [data-sw="a:2"]'); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(SHOTS, 'shell-analysis.png') });
  // RMA-129 (#978): the same for View options' table icons; the open table and the window's words are put back after
  { const t0 = await p.getAttribute('#trackTabs [role="tab"][aria-selected="true"]', 'data-t'), t1 = await p.getAttribute('#trackTabs [role="tab"][aria-selected="false"]', 'data-t'), v0 = await st(p, 'view');
    await p.evaluate(() => { __shell.setState('view', 'I'); }); await p.waitForTimeout(300);
    await p.focus(`#win-view .s-icons [data-ic="t:${t1}"]`); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    const f = await iconFocus(p, 'view');
    check("UI-K2: Enter on a table icon in Analysis opens that table and the focus stays on the icon", f.ic === 't:' + t1 && f.pressed === 'true' && (await p.getAttribute(`#trackTabs [data-t="${t1}"]`, 'aria-selected')) === 'true', JSON.stringify(f));
    await p.evaluate(([t, v]) => { document.querySelector(`#trackTabs [data-t="${t}"]`).click(); __shell.setState('view', v); }, [t0, v0]); await p.waitForTimeout(300); }
  await p.click('#navBack'); await p.waitForTimeout(600);
  check('← goes back to Truss', await p.evaluate(() => __shell.state.place === 'truss' && document.getElementById('fsFill').contains(document.getElementById('drawWrap'))));
  // the top bar folds too
  await p.click('#navFold'); await p.waitForTimeout(150);
  check('top bar ‹: icons only (no words)', await p.locator('#shellNav .lab').count() === 0 && await visible(p, '#shellNav .swb'));
  await p.click('#navFold'); await p.waitForTimeout(150);
  check('‹ again: a tab', !(await visible(p, '#shellNav')) && await visible(p, '#navTab'));
  // BPD-6 (UI-A5, UI-W1, UI-W15, ART-K8): ☰ stays visible in the tab, and the tab sits on the stage's top edge, 28 px thick
  { const box = await rect(p, '#navTabBox'), stg = await rect(p, '#stage');
    check('UI-A5, UI-W1: in the tab state ☰ is visible, first in the tab, still called Menu', await visible(p, '#dockBtn') && await p.evaluate(() => { const b = document.getElementById('dockBtn'), t = document.getElementById('navTabBox'); return t.firstElementChild === b && b.getAttribute('aria-label') === 'Menu' && /›\s*Truss · 2D/.test(document.getElementById('navTab').textContent); }));
    check('UI-W15, ART-K8: the tab touches the stage\'s top edge and is 28 px thick', !!box && Math.abs(box.t - stg.t) <= 1 && Math.abs(box.h - 28) <= 1, JSON.stringify(box)); }
  // BPD-92 (#1010, UI-K4, WCAG 2.5.3): the folded tab's name, as the accessibility tree has it, starts with the words it shows, in all four views
  { const got = [];
    for (const [sw, words] of [['t:3', 'Truss · 3D'], ['a:2', 'Analysis · 2D'], ['a:3', 'Analysis · 3D'], ['a:2', 'Analysis · 2D'], ['t:2', 'Truss · 2D']]) {
      await p.evaluate(s => document.querySelector(`#shellNav [data-sw="${s}"]`).click(), sw); await p.waitForTimeout(500);
      got.push({ words, shown: (await p.textContent('#navTab')).trim(), name: ((await p.locator('#navTab').ariaSnapshot()).match(/"([^"]*)"/) || [])[1] }); }
    check('UI-K4: the folded top bar\'s tab is called by the words it shows, then "show the top bar", in Truss and Analysis, 2D and 3D', got.every(g => g.shown === '› ' + g.words && g.name === g.words + ', show the top bar'), JSON.stringify(got)); }
  await p.click('#dockBtn'); await p.waitForTimeout(200);
  check('☰ in the tab still opens the menu', await visible(p, '#dockMenu'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  if (await visible(p, '#dockMenu')) { await p.click('#dockBtn'); await p.waitForTimeout(150); }
  await p.click('#navTab'); await p.waitForTimeout(150);
  check('› brings the bar back in the icons state, with ☰ first in it again', await visible(p, '#shellNav') && await p.locator('#shellNav .lab').count() === 0 && !(await visible(p, '#navTabBox')) && await p.evaluate(() => document.getElementById('shellNav').firstElementChild === document.getElementById('dockBtn')));
  await p.click('#navGrow'); await p.waitForTimeout(150);
  check('and back to words and icons', await p.locator('#shellNav .lab').count() >= 2);

  // ---------- themes ----------
  await p.click('#dockBtn'); await p.waitForTimeout(150);
  check('☰ opens the drawer, Look and controls first', await visible(p, '#dockMenu') && (await p.textContent('#dockMenu .dsec summary')).trim() === 'Look and controls');
  await p.click('#lookSec > summary');
  const opts = await p.$$eval('#themeSel option', o => o.map(x => x.value));
  check('the theme picker lists Wireframe, Blueprint and Notebook + Calculator, and not OG before it is unlocked (UI-T6, #221)', ['wireframe', 'blueprint', 'notebook-calc'].every(x => opts.includes(x)) && !opts.includes('og'), opts.join(', '));
  await p.evaluate(() => __shell.noteUnlock('sweep-finished')); await p.waitForTimeout(100);   // a finished sweep unlocks OG (tests/ui/ogunlock.mjs has the detail)
  check('after a finished sweep the picker lists OG too', await p.$$eval('#themeSel option', o => o.map(x => x.value).includes('og')));
  const meaning = () => p.evaluate(() => ['--comp', '--tens', '--zero', '--ok', '--bad'].map(v => getComputedStyle(document.querySelector('#draw')).getPropertyValue(v).trim()).join(' '));
  const m0 = await meaning();
  for (const t of ['blueprint', 'notebook-calc', 'notebook-calc-calc', 'og', 'wireframe']) {
    await p.selectOption('#themeSel', t); await p.waitForTimeout(300);
    check(`theme ${t}: applied`, await p.evaluate(t => document.getElementById('stage').dataset.theme === t, t) && (await meaning()) === m0);
    if (t !== 'wireframe' && t !== 'og') check(`theme ${t}: its CSS is on the page`, (await p.evaluate(() => document.getElementById('themeCss').textContent.length)) > 500);
    await p.screenshot({ path: path.join(SHOTS, `shell-theme-${t}.png`) });
  }
  check('meaning colours never change with the theme', true, m0);
  // BPD-4 (UI-G3, UI-G4, CODE-F4; TE-B-251): the shell's theme door previews a theme without saving anything
  await p.selectOption('#themeSel', 'blueprint'); await p.waitForTimeout(300);   // a saved pick to keep
  { const ls = () => p.evaluate(() => JSON.stringify(localStorage));
    const door = await p.evaluate(() => { const t = __shell.themes; return { ids: t.map(x => x.id), frozen: Object.isFrozen(t) && t.every(x => Object.isFrozen(x) && Object.keys(x).join() === 'id,name'), fn: typeof __shell.previewTheme }; });
    const sel = await p.$$eval('#themeSel option', o => o.map(x => x.value));
    check('__shell.themes: the built-in list (OG too), frozen, ids and names only', door.frozen && door.fn === 'function' && door.ids.join() === sel.join() && door.ids.includes('og'), JSON.stringify(door));
    // RMA-26 (TE-B-853): 'before' is taken on a settled state. The cause of the 1-in-5-to-10 failure: the test's own last input
    // change (a click that runs update(), about 12 s earlier) arms the app's 15 s backup debounce (20-inputs.js, update.bk ->
    // backupBridge('after your changes')), and on a fast run that write to se310-truss-backups lands inside the preview window.
    // The previews themselves write nothing. So wait out that debounce, then until localStorage reads the same twice 250 ms apart
    // with the blueprint pick saved. The compare below stays byte-identical over every key.
    await p.waitForTimeout(15000 + 500);
    { let a = await ls(), ok = false; for (let i = 0; i < 40 && !ok; i++) { await p.waitForTimeout(250); const b2 = await ls(); ok = b2 === a && await p.evaluate(() => __shell.state.theme === 'blueprint'); a = b2; } }
    const before = await ls(), t0 = await p.evaluate(() => Math.round(performance.now())), seen = [];
    for (const id of door.ids) { await p.evaluate(id => __shell.previewTheme(id), id); await p.waitForTimeout(250); seen.push(await p.evaluate(() => document.getElementById('stage').dataset.theme)); }
    await p.evaluate(() => __shell.previewTheme('no-such-theme')); await p.waitForTimeout(250); seen.push(await p.evaluate(() => document.getElementById('stage').dataset.theme));
    await p.waitForTimeout(500);   // layout and the redraw after it have run
    const after = await ls(), still = await p.evaluate(() => ({ sel: document.getElementById('themeSel').value, saved: __shell.state.theme }));
    check('previewTheme: the look follows every theme, an unknown id falls back to the default (Notebook + Calculator)', seen.join() === door.ids.concat('notebook-calc').join(), seen.join());
    // RMA-26 (TE-B-853): on a difference, name the keys that differ, and for se310-truss-v5 the top-level fields of S
    const lsDiff = (a, b) => { const A = JSON.parse(a), B = JSON.parse(b), keys = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(k => A[k] !== B[k]).sort();
      return keys.map(k => { if (k === 'se310-truss-backups') { let s, t; try { s = JSON.parse(A[k] ?? '[]'); t = JSON.parse(B[k] ?? '[]'); } catch (e) { return k + ' (not JSON)'; }
          return k + ' (' + s.length + ' -> ' + t.length + ' entries; newest: ' + JSON.stringify(t[0] && { why: t[0].why, when: t[0].when }) + ')'; }
        if (k !== 'se310-truss-v5') return k; let s, t; try { s = JSON.parse(A[k] ?? '{}'); t = JSON.parse(B[k] ?? '{}'); } catch (e) { return k + ' (not JSON)'; }
        return k + ' {' + [...new Set([...Object.keys(s), ...Object.keys(t)])].filter(f => JSON.stringify(s[f]) !== JSON.stringify(t[f])).sort().map(f => f + ': ' + JSON.stringify(s[f]) + ' -> ' + JSON.stringify(t[f])).join('; ').slice(0, 600) + '}'; }); };
    check('UI-G4: a preview saves nothing (localStorage byte-identical), and leaves #themeSel and the saved theme alone', before === after && still.sel === 'blueprint' && still.saved === 'blueprint', JSON.stringify({ same: before === after, differ: before === after ? [] : lsDiff(before, after), msSinceLoad: t0, still }));
    await p.selectOption('#themeSel', 'notebook-calc'); await p.waitForTimeout(300);
    check('a real pick in #themeSel still saves', await p.evaluate(() => JSON.parse(localStorage.getItem('se310-truss-v5')).shell.theme === 'notebook-calc' && document.getElementById('stage').dataset.theme === 'notebook-calc')); }
  await p.selectOption('#themeSel', 'wireframe'); await p.waitForTimeout(200);
  // ART-K6 (Wireframe strong is brown #7a4f1c) and ART-S5 (focus: 3 px accent outline, 3 px offset)
  await p.selectOption('#themeSel', 'wireframe'); await p.waitForTimeout(200);
  { const strong = await p.evaluate(() => getComputedStyle(document.getElementById('stage')).getPropertyValue('--te-strong').trim().toLowerCase());
    const ctlLine = await p.evaluate(() => getComputedStyle(document.getElementById('stage')).getPropertyValue('--te-ctl-line').trim().toLowerCase());
    check('ART-K7: Wireframe ctl-line is #7f8893 (#383)', ctlLine === '#7f8893', ctlLine);
    await p.focus('#dockBtn'); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
    const ring = await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { on: e.matches(':focus-visible'), w: s.outlineWidth, off: s.outlineOffset }; });
    check('ART-K6, ART-S5: Wireframe strong is #7a4f1c and a focused button has a 3 px outline 3 px out', strong === '#7a4f1c' && ring.on && ring.w === '3px' && ring.off === '3px', JSON.stringify({ strong, ring })); }
  await p.selectOption('#themeSel', 'notebook-calc'); await p.waitForTimeout(300);
  check('Notebook + Calculator turns the top bar to balsa', /photo-balsa|data:image/.test(await p.evaluate(() => getComputedStyle(document.querySelector('#shellNav .nb')).backgroundImage)));
  await p.selectOption('#themeSel', 'og'); await p.waitForTimeout(200);
  check('OG keeps the v61 buttons', await p.evaluate(() => { const b = document.querySelector('#dockMenu .btn.acc'); const s = getComputedStyle(b); return s.borderRadius === '4px'; }));
  // only built-in themes until the shared theme format exists (#197): no way to load raw CSS
  check('no raw CSS loading (built-in themes only)', await p.evaluate(() => !document.querySelector('#stage input[type="file"][accept*="css"]') && ![...document.querySelectorAll('#themeSel option')].some(o => o.value === 'local')));
  await p.evaluate(() => { try { localStorage.setItem('te-theme-local', '#stage{--te-strong:red}'); } catch (e) {} __shell.applyTheme('local'); });
  check('an unknown theme id falls back to the default (Notebook + Calculator), with its CSS on the page', await p.evaluate(() => document.getElementById('stage').dataset.theme === 'notebook-calc' && document.getElementById('themeCss').textContent.length > 500));
  await p.selectOption('#themeSel', 'wireframe');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);

  // ---------- saving still works from ☰ ----------
  if (await p.isHidden('#dockMenu')) await p.click('#dockBtn');
  await p.click('#dockMenu [data-click="saveBridge"]');
  const shown = await p.waitForSelector('#saveModal:not([hidden])', { timeout: 4000 }).then(() => true).catch(() => false);
  const top = shown && await p.evaluate(() => { const m = document.getElementById('saveModal'); const c = m.querySelector('.modalcard').getBoundingClientRect(); const e = document.elementFromPoint(c.left + c.width / 2, c.top + 12); return m.contains(e); });
  const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  if (shown) await p.click('#saveGo');
  const d = await dl;
  check('☰ Save bridge file: the pop-up is on top and the file downloads', top && !!d && d.suggestedFilename().endsWith('.truss'));
  await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; }));

  // ---------- it remembers ----------
  await p.click('#win-drawing [data-step="grow"]').catch(() => {}); await p.waitForTimeout(150);
  const before = await p.evaluate(() => JSON.stringify(__shell.state.w));
  await p.reload(); await p.waitForFunction(() => window.__dbg && __dbg.res && window.__shell); await p.waitForTimeout(400);
  check('window states and place survive a reload', (await p.evaluate(() => JSON.stringify(__shell.state.w))) === before);
    // #448 (UI-W20): a window the shell builds (View options, Sweep, Results) has no ⋮⋮ grip; only a movable piece shows one
  check('UI-W20: no grip on View options, Sweep or Results (#448)', await p.evaluate(() => ['view', 'sweep', 'results'].every(id => { const w = document.getElementById('win-' + id); return w && !w.querySelector('.s-ph .grip'); })));
  // BPD-8 (UI-W20): the grip is on a window if and only if it can move; today none can, so none of the five has one, in any state
  const gripless = () => p.evaluate(() => ['inputs', 'view', 'drawing', 'sweep', 'results'].every(id => { const w = document.getElementById('win-' + id); return w && !!w.querySelector('.s-ph .grip') === w.hasAttribute('data-movable') && !w.hasAttribute('data-movable'); }));
  check('UI-W20: grip iff movable; none of the five windows moves, so none has a grip (1366x900)', await gripless());
  for (const st of ['W', 'I', 'T']) { await p.evaluate(s => ['inputs', 'view', 'drawing', 'sweep', 'results'].forEach(id => __shell.setState(id, s)), st); await p.waitForTimeout(120); check('UI-W20: no grip in state ' + st, await gripless()); }
  // UIE-14 (TE-B-901; ART-S5, UI-K4: a ring is never clipped or dimmed under 3:1): the segmented buttons (.seg clips outside its box) and
  // an unpicked chip (it was opacity .55), measured on the pixels in Wireframe and Blueprint. Before the fix: .seg 0 to 1.21:1, chips 2.3 to 2.6:1.
  // The ring stays outside, on the window's ground, so .seg must not clip (checked first: a clip would fail every line below).
  { await p.keyboard.press('Escape'); await p.waitForTimeout(200);   // no menu or pop-up over the windows
    const w0 = await p.evaluate(() => ({ inputs: __shell.state.w[__shell.state.place].inputs, sweep: __shell.state.w[__shell.state.place].sweep, theme: document.getElementById('stage').dataset.theme }));
    await p.evaluate(() => { __shell.setState('inputs', 'W'); __shell.setState('sweep', 'W'); }); await p.waitForTimeout(300);
    for (const t of ['wireframe', 'blueprint']) {
      await p.evaluate(t => __shell.applyTheme(t), t); await p.waitForTimeout(300);
      check(`UIE-14 ${t}: .seg doesn't clip its buttons' rings`, await p.evaluate(() => [...document.querySelectorAll('#stage .seg')].every(x => getComputedStyle(x).overflow === 'visible')));
      const segs = [];
      for (const q of ['#family button.on', '#family button:not(.on)', '#topShape button:first-child', '#topShape button:last-child', '#bottom button:not(.on)']) segs.push(Object.assign({ q }, await ringPx(p, q)));
      check(`UIE-14 ${t}: a focused .seg button (picked and not, first and last) shows its whole ring, median 3:1 or more on the pixels`, segs.every(r => r.fv && r.n > 0 && r.med >= 3), JSON.stringify(segs));
      const chips = [];
      for (const q of ['#swPanels .chip[aria-pressed="false"]', '#swPatterns .chip[aria-pressed="false"]']) chips.push(Object.assign({ q }, await ringPx(p, q)));
      check(`UIE-14 ${t}: a focused unpicked chip's ring is drawn at full strength, median 3:1 or more on the pixels`, chips.every(r => r.fv && r.n > 0 && r.med >= 3), JSON.stringify(chips));
    }
    check('UIE-14: an unpicked chip is still dimmed (on its face, not the button) and a picked one is not', await p.evaluate(() => {
      const u = document.querySelector('#swPanels .chip[aria-pressed="false"]'), k = document.querySelector('#swPanels .chip[aria-pressed="true"]'); if (!u || !k) return false;
      const a = getComputedStyle(u), b = getComputedStyle(k); return a.opacity === '1' && b.opacity === '1' && a.color !== b.color && /color\(srgb|rgba/.test(a.color); }));
    // UI-K2, WCAG 2.4.3 (QA TE-B-895 (2)): Enter or Space on an edge tab restores the window and focus lands on its Shrink key, never <body>
    await p.evaluate(() => __shell.applyTheme('wireframe')); await p.waitForTimeout(200);
    for (const [id, key] of [['inputs', 'Enter'], ['drawing', 'Enter'], ['inputs', ' ']]) {
      const s0 = await st(p, id);
      await p.evaluate(id => __shell.setState(id, 'T'), id); await p.waitForTimeout(250);
      await p.focus(`.tabE[data-tab="${id}"]`); await p.keyboard.press(key === ' ' ? 'Space' : key);
      const at = [];
      for (const ms of [50, 250, 700]) { await p.waitForTimeout(ms); at.push(await p.evaluate(id => { const a = document.activeElement; return a === document.body ? 'body' : a.matches(`#win-${id} .s-ph [data-step="shrink"]`) ? 'shrink' : (a.id || a.className); }, id)); }
      check(`UIE-14: ${key === ' ' ? 'Space' : key} on ${id}'s edge tab restores the window and focus lands on its Shrink key, never <body>`, await st(p, id) === 'W' && at.every(x => x === 'shrink'), JSON.stringify(at));
      await p.evaluate(([id, s]) => __shell.setState(id, s), [id, s0]); await p.waitForTimeout(150);
    }
    // RMA-131 (TE-B-2234, #242; UI-K2, WCAG 2.4.3): folding or growing by key never drops the focus to <body>
    const go = async at => { await p.evaluate(a => { if (__shell.state.place !== a) document.querySelector(`#shellNav [data-go="${a}"], #shellNav [data-sw^="${a[0]}:"]`).click(); }, at); await p.waitForTimeout(500); };
    const keyTo = async (from, to, key = 'Enter') => { await p.focus(from); await p.keyboard.press(key); await p.waitForTimeout(400);
      return p.evaluate(to => { const a = document.activeElement; return { ok: a.matches(to) && a.getClientRects().length > 0 && a.matches(':focus-visible'), at: a === document.body ? 'body' : a.id || a.getAttribute('aria-label') || a.className }; }, to); };
    const place0 = await p.evaluate(() => __shell.state.place), bar0 = await p.evaluate(() => __shell.state.bar);
    for (const [id, at, step, to, words] of [['sweep', 'truss', 'shrink', '.tabE[data-tab="sweep"]', 'folded by Enter from icons, the focus goes to its edge tab'],
      ['view', 'analysis', 'shrink', '.tabE[data-tab="view"]', 'folded by Enter from icons, the focus goes to its edge tab'],
      ['inputs', 'truss', 'grow', '#win-inputs .s-ph [data-step="shrink"]', 'grown by Enter from icons to words, the focus goes to its Shrink key']]) {
      await go(at); const s0 = await st(p, id); await p.evaluate(id => __shell.setState(id, 'I'), id); await p.waitForTimeout(250);
      const r = await keyTo(`#win-${id} .s-ph [data-step="${step}"]`, to), now = await st(p, id);
      check(`UI-K2: ${id} ${words}, with its ring`, r.ok && now === (step === 'grow' ? 'W' : 'T'), JSON.stringify({ ...r, now }));
      await p.evaluate(([id, s]) => __shell.setState(id, s), [id, s0]); await p.waitForTimeout(150);
    }
    await go('truss'); if (await visible(p, '#navTab')) { await p.click('#navTab'); await p.waitForTimeout(150); } if (await visible(p, '#navGrow')) { await p.click('#navGrow'); await p.waitForTimeout(150); }
    await p.click('#navFold'); await p.waitForTimeout(150);   // the top bar as icons
    for (const [from, to, want, words] of [['#navFold', '#navTab', 'T', "folded to its tab by Enter: the focus goes to 'Show the top bar'"], ['#navTab', '#navFold', 'I', 'opened from its tab by Enter: the focus goes to its fold key'],
      ['#navGrow', '#navFold', 'W', 'grown to words by Enter: the focus goes to its fold key']]) {
      const r = await keyTo(from, to), now = await p.evaluate(() => __shell.state.bar);
      check(`UI-K2: the top bar ${words}, with its ring`, r.ok && now === want, JSON.stringify({ ...r, now })); }
    for (const k of bar0 === 'W' ? [] : bar0 === 'I' ? ['#navFold'] : ['#navFold', '#navFold']) { await p.click(k); await p.waitForTimeout(150); }
    await go(place0);
    await p.evaluate(w => { __shell.setState('inputs', w.inputs); __shell.setState('sweep', w.sweep); __shell.applyTheme(w.theme); }, w0); await p.waitForTimeout(200); }
check('no script errors', p.errs.length === 0, p.errs.slice(0, 3).join(' | '));
  await p.close();

  // ---------- UI-W15 (#470): under 1100 px of stage, Inputs starts as icons; above it, open ----------
  for (const [w, h, want] of [[1024, 768, 'I'], [1366, 900, 'W'], [1440, 900, 'W']]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await u.waitForTimeout(600);
    const s0 = await st(u, 'inputs'), r0 = await rect(u, '#win-inputs');
    check(`UI-W15 #470: at ${w}x${h} a first load opens Inputs ${want === 'I' ? 'as icons (52 px)' : 'in words'}`, s0 === want && (want === 'I' ? Math.abs(r0.w - 52) <= 1 : r0.w > 300), JSON.stringify({ s0, r0 }));
    if (want === 'I') {
      // the person opens it; a resize never moves it back, and their saved layout wins on the next load
      await u.click('#win-inputs [data-step="grow"]'); await u.waitForTimeout(250);
      await u.setViewportSize({ width: 1366, height: 900 }); await u.waitForTimeout(300); await u.setViewportSize({ width: 1024, height: 768 }); await u.waitForTimeout(300);
      check('UI-W15 #470: a resize does not move a window the person opened', await st(u, 'inputs') === 'W');
      await u.reload({ waitUntil: 'load' }); await u.waitForFunction(() => window.__shell, null, { timeout: 15000 }); await u.waitForTimeout(600);
      check('UI-W15 #470: the saved layout wins over the under-1100 default', await st(u, 'inputs') === 'W');
    }
    check(`UI-W15 #470: ${w}x${h} no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- RMA-136 (TE-B-2250, #242; UI-K2): Hide Results, and the Sweep bar opened from its edge tab where its words have no room, never drop the focus to <body> ----------
  {
    const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u); await u.waitForTimeout(500);
    const enter = async (from, to) => { await u.focus(from); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
      return u.evaluate(to => { const a = document.activeElement; return { ok: a.matches(to) && a.getClientRects().length > 0 && a.matches(':focus-visible'), at: a === document.body ? 'body' : a.id || a.getAttribute('aria-label') || a.className }; }, to); };
    await u.evaluate(() => __shell.setState('results', 'W')); await u.waitForTimeout(300);
    const r = await enter('#win-results .s-ph [data-step="shrink"]', '#resCard'), now = await st(u, 'results');
    check('UI-K2: at 1366x768 Hide Results by Enter puts the focus on the results card, with its ring', r.ok && now === 'T', JSON.stringify({ ...r, now }));
    await u.setViewportSize({ width: 820, height: 1180 }); await u.waitForTimeout(300);
    await u.evaluate(() => __shell.setState('sweep', 'T')); await u.waitForTimeout(300);
    const s = await enter('.tabE[data-tab="sweep"]', '#win-sweep .s-icons [data-ic="grow"]'), fit = await u.evaluate(() => document.getElementById('win-sweep').dataset.fit || '');
    check("UI-K2: at 820x1180 the Sweep bar opened by Enter from its edge tab, with no room for its words, puts the focus on ⋯, not on ▶, with its ring", s.ok && fit === 'I', JSON.stringify({ ...s, fit }));
    check('RMA-136: no script errors', u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- RMA-131 (TE-B-2234, #242; UI-K2): where the Sweep bar has no room for its words, one Enter on its grow key puts the focus on ⋯, never on ▶ (a held Enter would start a sweep) ----------
  {
    const u = await openPage(b, srv.url, { width: 1024, height: 768 }); await waitRows(u); await u.waitForTimeout(500);
    await u.evaluate(() => { __shell.setState('inputs', 'W'); __shell.setState('pip', 'T'); __shell.setState('sweep', 'I'); }); await u.waitForTimeout(300);
    const grow = '#win-sweep .s-ph [data-step="grow"]', shown0 = await visible(u, grow);
    await u.focus(grow); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
    const f = await iconFocus(u, 'sweep'), ring = await u.evaluate(() => document.activeElement.matches(':focus-visible')), keys = await visible(u, '#win-sweep .s-ph [data-step]:not([hidden])');
    check('UI-K2: at 1024x768 the Sweep bar grown by Enter with no room for its words puts the focus on ⋯, not on ▶, with its ring', shown0 && !keys && f.ic === 'grow' && ring, JSON.stringify({ shown0, keys, ...f, ring }));
    check('UI-K2: 1024x768 no script errors', u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- RMA-134 (TE-B-2246, #242; UI-K2, UI-W15): a window opened by Enter from its 'show' icon keeps the focus, and one press on ⋯ opens the Sweep bar's words where they had no room ----------
  {
    const u = await openPage(b, srv.url, { width: 1440, height: 900 }); await waitRows(u); await u.waitForTimeout(500);
    const enter = async id => { await u.focus(`#win-${id} .s-icons [data-ic="grow"]`); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
      return u.evaluate(id => { const a = document.activeElement; return { shrink: a.matches(`#win-${id} .s-ph [data-step="shrink"]`), more: a.id === 'sweepMore', shown: a.getClientRects().length > 0 && a.matches(':focus-visible'), fit: document.getElementById('win-sweep').dataset.fit || '', at: a === document.body ? 'body' : a.id || a.getAttribute('aria-label') || a.className }; }, id); };
    for (const id of ['pip', 'sweep']) {
      await u.evaluate(id => __shell.setState(id, 'I'), id); await u.waitForTimeout(300);
      const f = await enter(id), now = await st(u, id);
      check(`UI-K2: at 1440x900 ${id} opened by Enter from its icon puts the focus on its Shrink key, with its ring`, now === 'W' && f.shrink && f.shown, JSON.stringify({ now, ...f }));
    }
    await u.setViewportSize({ width: 1024, height: 768 }); await u.waitForTimeout(300);
    await u.evaluate(() => { __shell.setState('inputs', 'W'); __shell.setState('pip', 'T'); __shell.setState('sweep', 'I'); }); await u.waitForTimeout(300);
    const f = await enter('sweep');
    check("UI-W15: at 1024x768 one Enter on the Sweep bar's ⋯ shows its words, with the focus on Sweep settings", f.fit !== 'I' && f.more && f.shown, JSON.stringify(f));
    check('RMA-134: no script errors', u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- RMA-138 (TE-B-2263, #242; WCAG 4.1.2): every key that folds a window says it is open, every edge tab says it is closed, also while hovered; 'open' only while its pressed peek is ----------
  {
    const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u); await u.waitForTimeout(500);
    const goTo = async at => { await u.evaluate(a => { if (__shell.state.place !== a) document.querySelector(`#shellNav [data-go="${a}"], #shellNav [data-sw^="${a[0]}:"]`).click(); }, at); await u.waitForTimeout(400); };
    // the keys on screen: how many, and those whose state isn't the one agreed (the small view's own tab has its own rule, UI-H9)
    const keys = () => u.evaluate(() => { const on = q => [...document.querySelectorAll('#stage ' + q)].filter(e => e.getClientRects().length), say = (e, v) => e.getAttribute('aria-expanded') === v ? [] : [`${e.getAttribute('aria-label')}: ${e.getAttribute('aria-expanded')}, not ${v}`];
      const fold = on('.s-ph [data-step="shrink"]'), tab = on('.tabE[data-tab]:not([data-tab="pip"])'), grow = on('.s-ph [data-step="grow"]');
      return { fold: fold.length, tab: tab.length, grow: grow.length, bad: [...fold.flatMap(e => say(e, 'true')), ...tab.flatMap(e => say(e, 'false')), ...grow.flatMap(e => say(e, null))] }; });
    for (const at of ['truss', 'analysis']) {
      await goTo(at); const ids = at === 'truss' ? ['inputs', 'drawing', 'sweep', 'pip'] : ['inputs', 'drawing', 'view', 'sweep', 'pip'];
      for (const [s, words] of [['W', 'in words'], ['I', 'as icons'], ['T', 'folded']]) {
        await u.evaluate(([ids, s]) => { ids.forEach(id => __shell.setState(id, s)); __shell.setState('results', s === 'W' ? 'W' : 'T'); }, [ids, s]); await u.waitForTimeout(300);
        const k = await keys();
        check(`#242: ${at}, every window ${words}: each Shrink or Hide key says open, each edge tab closed, Grow nothing`, k.bad.length === 0 && (s === 'T' ? k.tab === ids.length - 1 : k.fold >= 3), JSON.stringify(k));
      }
      await u.evaluate(ids => ids.forEach(id => __shell.setState(id, 'W')), ids);
    }
    await goTo('truss');
    const bar = () => u.evaluate(() => [__shell.state.bar, ...['navFold', 'navTab', 'navGrow'].map(id => { const e = document.getElementById(id); return e.getClientRects().length ? String(e.getAttribute('aria-expanded')) : '-'; })].join());
    const bars = [await bar()]; for (let i = 0; i < 2; i++) { await u.click('#navFold'); await u.waitForTimeout(150); bars.push(await bar()); }
    check("#242: the top bar in words and as icons: its fold key says open; folded: 'show the top bar' says closed", bars.join(' ') === 'W,true,-,- I,true,-,null T,-,false,-', bars.join(' '));
    await u.click('#navTab'); await u.click('#navGrow'); await goTo('analysis');
    // a window with no room folds itself (data-fit): closed at rest and hovered, open while Enter's peek is, closed after Esc
    for (const [id, h] of [['drawing', 600], ['view', 480]]) {
      await u.setViewportSize({ width: 1366, height: h }); await u.mouse.move(500, 200); await u.waitForTimeout(500);
      const tab = `.tabE[data-tab="${id}"]`, look = () => u.evaluate(id => { const w = document.getElementById('win-' + id), t = document.querySelector(`.tabE[data-tab="${id}"]`); return [w.dataset.fit, t.getClientRects().length ? 'tab' : 'no tab', w.getClientRects().length ? 'open' : 'shut', t.getAttribute('aria-expanded')].join(); }, id);
      const o = [await look()]; await u.hover(tab); await u.waitForTimeout(500); o.push(await look()); await u.mouse.move(500, 200); await u.waitForTimeout(600);
      await u.focus(tab); await u.keyboard.press('Enter'); await u.waitForTimeout(300); o.push(await look()); await u.keyboard.press('Escape'); await u.waitForTimeout(300); o.push(await look());
      check(`#242: at 1366x${h} the ${id} window folds itself for lack of room: its tab says closed at rest and hovered, open while Enter's peek is, closed after Esc`, o.join(' ') === 'T,tab,shut,false T,tab,open,false T,tab,open,true T,tab,shut,false', o.join(' '));
    }
    check('RMA-138: no script errors', u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- BPD-19 (TE-B-701): UI-W15 for the Analysis side windows, and #540 (the zoom buttons are never under a window) ----------
  for (const [w, h, want] of [[1024, 768, 'I'], [1366, 900, 'W']]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await u.waitForTimeout(600);
    await u.evaluate(() => __shell.go('analysis')); await u.waitForTimeout(400);
    const s0 = await st(u, 'drawing'), r0 = await rect(u, '#win-drawing'), sIn = await st(u, 'inputs');
    check(`UI-W15 BPD-19: at ${w}x${h} a first load opens Analysis' right-edge window (Chart key) ${want === 'I' ? 'as icons' : 'in words'}, Inputs stays a tab`,
      s0 === want && sIn === 'T' && (want === 'I' ? r0.w <= 60 : r0.w > 300), JSON.stringify({ s0, sIn, r0 }));
    if (want === 'I' && s0 === 'I') {
      await u.click('#win-drawing [data-step="grow"]'); await u.waitForTimeout(250);
      await u.setViewportSize({ width: 1366, height: 900 }); await u.waitForTimeout(300); await u.setViewportSize({ width: 1024, height: 768 }); await u.waitForTimeout(300);
      check('UI-W15 BPD-19: a resize does not move the Chart key the person opened', await st(u, 'drawing') === 'W');
      await u.reload({ waitUntil: 'load' }); await u.waitForFunction(() => window.__shell, null, { timeout: 15000 }); await u.waitForTimeout(600);
      check('UI-W15 BPD-19: the saved layout wins over the under-1100 default in Analysis too', await u.evaluate(() => __shell.state.w.analysis.drawing) === 'W');
    }
    check(`UI-W15 BPD-19: ${w}x${h} no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }
  // #540: at Home, Zoom in and Zoom out are whole and on top (centre and all four corners), clear of every window, and stay so with focus
  const zoomClear = u => u.evaluate(() => {
    const out = [], wins = [...document.querySelectorAll('#stage .s-pan[data-win], #shellNav, #navTabBox, #resCard, .tabE')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0);
    for (const bt of document.querySelectorAll('#drawWrap .navpad .ncb')) {
      const r = bt.getBoundingClientRect(), pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]];
      const onTop = r.width > 0 && pts.every(([x, y]) => document.elementFromPoint(x, y) === bt);
      const inStage = r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      const under = wins.filter(e => { const q = e.getBoundingClientRect(); return q.left < r.right && r.left < q.right && q.top < r.bottom && r.top < q.bottom; }).map(e => e.id || e.className);
      bt.focus(); const fr = bt.getBoundingClientRect(), fOk = document.activeElement === bt && document.elementFromPoint(fr.left + fr.width / 2, fr.top + fr.height / 2) === bt; bt.blur();
      out.push({ d: bt.dataset.d, onTop, inStage, under, fOk });
    }
    return out;
  });
  // UI-W19 (QA, UI Designer and FVL MUSTs on #550): the pad has one home, first in the right-edge stack, and Drawing (window and tab)
  // starts 8 px below it. Sizes: 1024 and 1366, 200 % of both (512x384, 683x450), a short stage (1366x560) and a phone.
  const padBox = u => rect(u, '#drawWrap .navpad');
  const dStack = u => u.evaluate(() => {
    const pad = document.querySelector('#drawWrap .navpad').getBoundingClientRect(), D = document.getElementById('win-drawing'), t = document.querySelector('.tabE[data-tab="drawing"]');
    const vis = e => !!e && !e.hidden && e.getBoundingClientRect().width > 0, d = D.getBoundingClientRect();
    return { padB: pad.bottom, win: vis(D) && !D.classList.contains('peek') ? d.top : null, tab: vis(t) ? t.getBoundingClientRect().top : null };
  });
  // WCAG 2.4.11 (QA MUST on #550 at 97a3705): 'How to use the drawing' (#infoBtn) is on top when focused (its centre and 4 inner points),
  // and the Drawing window, while shown and sharing its column, ends at least 8 px above it
  const infoClear = u => u.evaluate(() => {
    const ib = document.getElementById('infoBtn'); ib.focus(); const q = ib.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2, k = q.width * 0.3;
    const top = document.activeElement === ib && [[cx, cy], [cx - k, cy], [cx + k, cy], [cx, cy - k], [cx, cy + k]].every(([x, y]) => document.elementFromPoint(x, y) === ib);
    const D = document.getElementById('win-drawing'), d = D.getBoundingClientRect(), shownD = !D.hidden && d.width > 0 && !D.classList.contains('peek');
    const gap = shownD && d.left < q.right && q.left < d.right ? q.top - d.bottom : null; ib.blur();
    return { top, gap, ib: [Math.round(q.top), Math.round(q.bottom)], D: shownD ? [Math.round(d.top), Math.round(d.bottom)] : null };
  });
  const sameBox = (p1, p2) => !!p1 && !!p2 && ['l', 't', 'r', 'b'].every(k => Math.abs(p1[k] - p2[k]) < 0.5);
  for (const theme of ['wireframe', 'notebook-calc']) for (const [w, h] of [[1024, 768], [1366, 900], [512, 384], [683, 450], [1366, 560], [390, 844]]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await u.waitForTimeout(600);
    if (theme !== 'wireframe') { await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(400); }
    const z = await zoomClear(u);
    check(`#540: ${theme} ${w}x${h}: Zoom in and Zoom out are whole, on top, under no window, and not hidden when focused`,
      z.length === 2 && z.every(x => x.onTop && x.inStage && !x.under.length && x.fOk), JSON.stringify(z));
    // the Drawing window as a tab, as icons and in words: the pad's box never moves, nothing covers + or -, and Drawing sits 8 px under it
    const boxes = {}, stacks = {}, clear = {}, info = {};
    for (const s2 of ['T', 'I', 'W']) {
      await u.evaluate(v => __shell.setState('drawing', v), s2); await u.mouse.move(2, h - 2); await u.waitForTimeout(350);
      boxes[s2] = await padBox(u); stacks[s2] = await dStack(u);
      const z2 = await zoomClear(u); clear[s2] = z2.length === 2 && z2.every(x => x.onTop && x.inStage && !x.under.length && x.fOk);
      info[s2] = await infoClear(u);
    }
    check(`WCAG 2.4.11: ${theme} ${w}x${h}: 'How to use the drawing' is on top when focused, and Drawing (as a tab, as icons, in words) ends 8 px above it`,
      ['T', 'I', 'W'].every(k => info[k].top && (info[k].gap === null || info[k].gap >= 7.5)), JSON.stringify(info));
    check(`UI-W19: ${theme} ${w}x${h}: the pad's box is the same with Drawing as a tab, as icons and in words`, sameBox(boxes.T, boxes.I) && sameBox(boxes.T, boxes.W), JSON.stringify(boxes));
    check(`UI-W19: ${theme} ${w}x${h}: Zoom in and Zoom out stay clear with Drawing as a tab, as icons and in words`, clear.T && clear.I && clear.W, JSON.stringify(clear));
    check(`UI-W19: ${theme} ${w}x${h}: the Drawing window and its tab start at least 8 px below the pad`,
      stacks.T.tab !== null && stacks.T.tab >= stacks.T.padB + 7.5 && ['I', 'W'].every(k => stacks[k].win !== null && stacks[k].win >= stacks[k].padB + 7.5), JSON.stringify(stacks));
    check(`#540: ${theme} ${w}x${h}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // BPD-22 (TE-B-794, UI-W19 in Analysis): the trade-off chart's view control has the pad's home there too (12 px below the top bar's
  // band, 12 px in from the right edge), it never moves for the Chart key (wins.drawing in Analysis), the Chart key and its tab start
  // at least 8 px under it, and + and − are whole and on top. The Truss pad keeps the same 12 px right inset.
  const aPad = u => u.evaluate(() => { const e = document.getElementById('tradeCanvas').parentElement.querySelector('.navpad'), r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, inset: innerWidth - r.right }; });
  const aStack = u => u.evaluate(() => {
    const pad = document.getElementById('tradeCanvas').parentElement.querySelector('.navpad').getBoundingClientRect(), D = document.getElementById('win-drawing'), t = document.querySelector('.tabE[data-tab="drawing"]');
    const vis = e => !!e && !e.hidden && e.getBoundingClientRect().width > 0, d = D.getBoundingClientRect();
    const btns = [...document.getElementById('tradeCanvas').parentElement.querySelectorAll('.navpad .ncb')].map(bt => {
      const r = bt.getBoundingClientRect(), pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]];
      return { d: bt.dataset.d, onTop: r.width > 0 && pts.every(([x, y]) => document.elementFromPoint(x, y) === bt) };
    });
    return { padB: pad.bottom, win: vis(D) && !D.classList.contains('peek') ? d.top : null, tab: vis(t) ? t.getBoundingClientRect().top : null, btns };
  });
  for (const theme of ['wireframe', 'notebook-calc']) for (const [w, h] of [[1366, 900], [1024, 768], [683, 450]]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await u.waitForTimeout(600);
    if (theme !== 'wireframe') { await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(400); }
    const tp = await padBox(u), tIn = await u.evaluate(() => innerWidth - document.querySelector('#drawWrap .navpad').getBoundingClientRect().right);
    check(`UI-W19 BPD-22: ${theme} ${w}x${h}: the Truss pad sits 12 px in from the right edge`, Math.abs(tIn - 12) < 0.5, JSON.stringify({ tIn, tp }));
    await u.evaluate(() => __shell.go('analysis')); await u.waitForTimeout(500);
    const boxes = {}, stacks = {};
    for (const s2 of ['T', 'I', 'W']) {
      await u.evaluate(v => __shell.setState('drawing', v), s2); await u.mouse.move(2, h - 2); await u.waitForTimeout(350);
      boxes[s2] = await aPad(u); stacks[s2] = await aStack(u);
    }
    const top0 = await u.evaluate(() => Math.max(document.getElementById('shellNav').getBoundingClientRect().bottom, 44, document.getElementById('resCard').getBoundingClientRect().bottom || 46) + 8);
    check(`UI-W19 BPD-22: ${theme} ${w}x${h}: Analysis' view control is 12 px below the top bar's band and 12 px in from the right edge`,
      Math.abs(boxes.T.t - (top0 - 8 + 12)) < 1 && Math.abs(boxes.T.inset - 12) < 0.5, JSON.stringify({ top0, pad: boxes.T }));
    check(`UI-W19 BPD-22: ${theme} ${w}x${h}: Analysis' view control box is the same with the Chart key as a tab, as icons and in words`, sameBox(boxes.T, boxes.I) && sameBox(boxes.T, boxes.W), JSON.stringify(boxes));
    check(`UI-W19 BPD-22: ${theme} ${w}x${h}: the Chart key and its tab start at least 8 px under the view control`,
      stacks.T.tab !== null && stacks.T.tab >= stacks.T.padB + 7.5 && ['I', 'W'].every(k => stacks[k].win !== null && stacks[k].win >= stacks[k].padB + 7.5), JSON.stringify(stacks));
    check(`UI-W19 BPD-22: ${theme} ${w}x${h}: + and − of Analysis' view control are on top with the Chart key as a tab, as icons and in words`,
      ['T', 'I', 'W'].every(k => stacks[k].btns.length === 2 && stacks[k].btns.every(x => x.onTop)), JSON.stringify(Object.fromEntries(['T', 'I', 'W'].map(k => [k, stacks[k].btns]))));
    check(`BPD-22: ${theme} ${w}x${h}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- BPD-23 (TE-B-805, UI-D7 and UI-S3 1.5.15): Home follows Inputs; the full-screen Inputs page ----------
  // The bridge's drawn box is the union of the members on screen. With Inputs in words Home is today's fit; minimized (its edge tab, and at
  // 1100 px and wider its icons too) the free box is bigger, so the bridge is drawn wider, and restoring Inputs gives today's fit back.
  // Under 1100 px today's fit already counts Inputs as icons (UI-W15, #470), so there only the edge tab and the page are bigger.
  const bridgeBox = u => u.evaluate(() => { let l = 1e9, r = -1e9, t = 1e9, bt = -1e9; document.querySelectorAll('#draw .mem').forEach(e => { const q = e.getBoundingClientRect(); if (q.width + q.height > 0) { l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top); bt = Math.max(bt, q.bottom); } }); return { l, r, w: r - l, h: bt - t, vb: document.getElementById('draw').getAttribute('viewBox') }; });
  const setIn = async (u, v) => { await u.evaluate(v => __shell.setState('inputs', v), v); await u.waitForTimeout(350); };
  for (const [w, h] of [[1366, 900], [1024, 768], [683, 450]]) for (const theme of ['wireframe', 'notebook-calc']) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await u.waitForTimeout(600);
    if (theme !== 'wireframe') { await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(400); }
    const tag = `BPD-23: ${theme} ${w}x${h}`;
    const keys0 = await u.evaluate(() => { try { return Object.keys(localStorage).sort().join(); } catch (e) { return ''; } });
    await setIn(u, 'W'); const bW = await bridgeBox(u);
    await setIn(u, 'T'); const bT = await bridgeBox(u);
    await setIn(u, 'I'); const bI = await bridgeBox(u);
    await setIn(u, 'W'); const bW2 = await bridgeBox(u);
    // where the fit is bound by the stage's height (1024x768, 683x450) the bridge can't grow: it is re-centred into the freed room instead
    const bigger = (a, c) => c.w > a.w + 4 || (c.w >= a.w - 0.5 && (a.l + a.r) / 2 - (c.l + c.r) / 2 > 4);
    check(`${tag}: UI-D7: with Inputs as its edge tab Home is the bigger fit (wider, or as wide where the height binds and moved into the freed room)`, bigger(bW, bT) && bT.vb !== bW.vb, JSON.stringify({ W: bW, T: bT }));
    if (w >= 1366) check(`${tag}: UI-D7: at 1366 with Inputs as its edge tab the bridge is drawn wider than with Inputs in words`, bT.w > bW.w + 4, JSON.stringify({ W: bW.w, T: bT.w }));
    if (w >= 1100) check(`${tag}: UI-D7: with Inputs as icons Home is the bigger fit`, bigger(bW, bI) && bI.vb !== bW.vb, JSON.stringify({ W: bW, I: bI }));
    else check(`${tag}: UI-D7: under 1100 px Inputs as icons is today's fit (UI-W15), never smaller`, bI.w >= bW.w - 1, JSON.stringify({ W: bW.w, I: bI.w }));
    check(`${tag}: UI-D7: restoring Inputs to words gives today's fit back`, bW2.vb === bW.vb && Math.abs(bW2.w - bW.w) < 0.5, JSON.stringify({ before: bW.vb, after: bW2.vb }));
    // a zoomed view is left alone when Inputs changes (UI-D7, UI-V8); Home then fits to Inputs as it is now
    const pad = d => u.evaluate(d => document.querySelector(`#drawWrap .navpad [data-d="${d}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true })), d);
    await pad('in'); await u.waitForTimeout(300);
    const z0 = await bridgeBox(u); await setIn(u, 'T'); const z1 = await bridgeBox(u);
    check(`${tag}: UI-D7: a zoomed view stays as it is when Inputs folds`, z0.vb === z1.vb && z0.vb !== bW.vb, JSON.stringify({ z0: z0.vb, z1: z1.vb }));
    await pad('home'); await u.waitForTimeout(400);
    const hT = await bridgeBox(u);
    check(`${tag}: UI-D7: Home (⌂) after that fits to Inputs as it is now (its edge tab)`, hT.vb === bT.vb, JSON.stringify({ home: hT.vb, tab: bT.vb }));
    await setIn(u, 'W');
    // UI-S3: ⤢ opens the full-screen Inputs page by key, under the top row; Esc closes it with focus back on ⤢; ⤡ and ✕ close it too
    const btn = await u.$('#inputsPageBtn');
    check(`${tag}: UI-S3: ⤢ is in the Inputs window's title row, named`, !!btn && await u.evaluate(() => { const e = document.getElementById('inputsPageBtn'); return e.textContent === '⤢' && /Inputs page/.test(e.getAttribute('aria-label')) && e.closest('.s-ph') === document.querySelector('#win-inputs .s-ph') && e.offsetWidth > 0; }));
    await u.focus('#inputsPageBtn'); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
    const pg = await u.evaluate(() => { const i = document.getElementById('win-inputs').getBoundingClientRect(), n = document.getElementById('shellNav').getBoundingClientRect(), c = document.getElementById('resCard').getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect();
      const top = document.elementFromPoint(st.width / 2, (i.top + i.bottom) / 2);
      return { page: __shell.inputsPage, mode: __shell.inputsMode(), l: i.left, r: i.right, t: i.top, b: i.bottom, sw: st.width, sh: st.height, under: i.top >= Math.max(n.bottom, c.bottom), onTop: !!top && document.getElementById('win-inputs').contains(top),
        foc: document.activeElement && document.activeElement.id, lab: document.getElementById('inputsPageBtn').textContent, saved: __shell.state.w.truss.inputs, x: !document.getElementById('inputsPageClose').hidden }; });
    check(`${tag}: UI-S3: Enter on ⤢ opens the Inputs page over the stage under the top bar and the results card`, pg.page && pg.mode === 'P' && pg.under && pg.onTop && pg.l <= 13 && pg.r >= pg.sw - 13 && pg.b >= pg.sh - 13, JSON.stringify(pg));
    check(`${tag}: UI-S3: the control is now ⤡ and has focus; ✕ is shown; the window's own state is kept (W)`, pg.lab === '⤡' && pg.foc === 'inputsPageBtn' && pg.x && pg.saved === 'W', JSON.stringify(pg));
    const bP = await bridgeBox(u);
    check(`${tag}: UI-D7: behind the Inputs page Home is the bigger fit`, bP.vb === bT.vb, JSON.stringify({ page: bP.vb, tab: bT.vb }));
    await u.keyboard.press('Tab'); await u.keyboard.press('Escape'); await u.waitForTimeout(400);
    const e1 = await u.evaluate(() => ({ page: __shell.inputsPage, foc: document.activeElement && document.activeElement.id, lab: document.getElementById('inputsPageBtn').textContent, saved: __shell.state.w.truss.inputs }));
    const bE = await bridgeBox(u);
    check(`${tag}: UI-S3: Esc closes the page, focus back on ⤢, Inputs still in words`, !e1.page && e1.foc === 'inputsPageBtn' && e1.lab === '⤢' && e1.saved === 'W', JSON.stringify(e1));
    check(`${tag}: UI-D7: closing the page re-fits to today's fit`, bE.vb === bW.vb, JSON.stringify({ after: bE.vb, words: bW.vb }));
    await u.keyboard.press('Enter'); await u.waitForTimeout(300); await u.keyboard.press('Enter'); await u.waitForTimeout(300);
    const e2 = await u.evaluate(() => ({ page: __shell.inputsPage, foc: document.activeElement && document.activeElement.id }));
    await u.keyboard.press('Enter'); await u.waitForTimeout(300); await u.focus('#inputsPageClose'); await u.keyboard.press('Enter'); await u.waitForTimeout(300);
    const e3 = await u.evaluate(() => ({ page: __shell.inputsPage, foc: document.activeElement && document.activeElement.id }));
    check(`${tag}: UI-S3: ⤡ (Enter again) and ✕ close the page too, focus back on ⤢`, !e2.page && e2.foc === 'inputsPageBtn' && !e3.page && e3.foc === 'inputsPageBtn', JSON.stringify({ e2, e3 }));
    const keys1 = await u.evaluate(() => { try { return Object.keys(localStorage).sort().join(); } catch (e) { return ''; } });
    check(`${tag}: nothing new is saved: no new storage key (TE-B-447)`, keys1 === keys0, JSON.stringify({ keys0, keys1 }));
    // UI-S3 1.5.19 (QA TE-B-895, FVL TE-B-896): while the page is open, the other windows, every edge tab and the drawing with its 2D pad
    // are hidden and inert, so no Tab stop lands under the page and nothing reads through its ground; the results card stays reachable
    await u.focus('#inputsPageBtn'); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
    const cov = await u.evaluate(() => {
      const I = document.getElementById('win-inputs'), st = document.getElementById('stage');
      const under = [...st.querySelectorAll(':scope > section.s-pan:not(#win-inputs):not(#win-results), :scope > .tabE[data-tab]')].concat([document.getElementById('drawWrap')]);
      const bad = under.filter(e => !(e.inert && getComputedStyle(e).visibility === 'hidden')).map(e => e.id || e.className);
      const r = I.getBoundingClientRect(), seen = new Set();
      for (let x = r.left + 6; x < r.right; x += 37) for (let y = r.top + 6; y < r.bottom; y += 37) {
        const s = document.elementsFromPoint(x, y), k = s.indexOf(I); if (k < 0) continue;
        s.slice(k + 1).forEach(e => { if (e === st || e === document.body || e === document.documentElement || e.id === 'fsLayer' || e.id === 'fsFill' || e.classList.contains('wrap')) return; if (getComputedStyle(e).visibility !== 'hidden') seen.add(e.id || e.className || e.tagName); });
      }
      const card = document.getElementById('resCard');
      return { bad, seen: [...seen], card: !card.inert && getComputedStyle(card).visibility !== 'hidden' };
    });
    check(`${tag}: UI-S3 1.5.19: with the page open the other windows, edge tabs and the drawing (2D pad, How to use) are hidden and inert; the results card is not`, cov.bad.length === 0 && cov.card, JSON.stringify(cov));
    check(`${tag}: UI-S3 1.5.19: nothing shows through under the page (FVL TE-B-896)`, cov.seen.length === 0, JSON.stringify(cov.seen));
    const lap = [];
    for (const k of ['Shift+Tab', 'Tab']) { await u.focus('#inputsPageBtn'); for (let i = 0; i < 24; i++) { await u.keyboard.press(k); lap.push(await u.evaluate(() => { const a = document.activeElement, I = document.getElementById('win-inputs'); if (!a || a === document.body || I.contains(a)) return ''; const q = a.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return t && I.contains(t) ? (a.id || a.getAttribute('aria-label') || a.tagName) : ''; })); } }
    const hid = lap.filter(Boolean);
    check(`${tag}: UI-K2 / WCAG 2.4.11 (QA TE-B-895): Tab and Shift+Tab from ⤡ never land on a control under the page`, hid.length === 0, JSON.stringify([...new Set(hid)]));
    // UI-W10 1.5.19 (UI Designer's MUST on #586): a change toast sits in the page's title row between Inputs and ⤢, on no control of the page
    await u.fill('#height', '80'); await u.keyboard.press('Enter'); await u.waitForTimeout(500);
    const tq = await u.evaluate(() => {
      const I = document.getElementById('win-inputs'), row = I.querySelector('.s-ph').getBoundingClientRect(), wt = document.createRange(); wt.selectNodeContents(I.querySelector('.s-ph .wt'));
      const wl = wt.getBoundingClientRect().right, bl = document.getElementById('inputsPageBtn').getBoundingClientRect().left;
      return [document.getElementById('toast'), ...document.querySelectorAll('#stage .te-toast')].filter(t => t && !t.hidden && t.textContent.trim()).map(t => {
        const q = t.getBoundingClientRect(), on = new Set();
        for (let x = q.left + 1; x < q.right; x += 5) for (let y = q.top + 1; y < q.bottom; y += 3) { const e = document.elementsFromPoint(x, y).find(e => !t.contains(e)); const c = e && e.closest('button, input, select, textarea, summary, label, [role="switch"], [tabindex]'); if (c && I.contains(c)) on.add(c.id || c.textContent.trim().slice(0, 16)); }
        return { text: t.textContent, placed: t.dataset.placed, l: Math.round(q.left), r: Math.round(q.right), t: Math.round(q.top), b: Math.round(q.bottom), inRow: q.left >= wl && q.right <= bl && q.top >= row.top - 2 && q.bottom <= row.bottom + 2, on: [...on] };
      });
    });
    const chg = tq.find(x => /Changed/.test(x.text));
    check(`${tag}: UI-W10 1.5.19: with the page open a change toast shows, in the page's title row between Inputs and ⤢, with its full words`, !!chg && chg.placed === 'page' && chg.inRow && /Changed h 70 → 80/.test(chg.text), JSON.stringify(tq));
    check(`${tag}: UI-W10 1.5.19: no toast covers a control of the page`, tq.length > 0 && tq.every(x => x.on.length === 0), JSON.stringify(tq));
    await u.focus('#inputsPageBtn'); await u.keyboard.press('Escape'); await u.waitForTimeout(400);
    const back = await u.evaluate(() => ({ page: __shell.inputsPage, inert: [...document.querySelectorAll('#stage [inert]')].map(e => e.id || e.className), under: document.querySelectorAll('#stage .under-page, #stage .over-page').length, foc: document.activeElement && document.activeElement.id,
      pad: getComputedStyle(document.querySelector('#drawWrap .navpad')).visibility, inPg: document.querySelectorAll('#stage .in-page').length }));
    check(`${tag}: UI-S3 1.5.19: closing the page brings everything back as it was (nothing inert or hidden by the page, the 2D pad shown, the toast back in its usual place), focus on ⤢`, !back.page && back.inert.length === 0 && back.under === 0 && back.pad === 'visible' && back.inPg === 0 && back.foc === 'inputsPageBtn', JSON.stringify(back));
    if (w === 1366) await u.screenshot({ path: path.join(SHOTS, `shell-inputs-page-${theme}.png`) }).catch(() => {});
    check(`${tag}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }
  // FVL MUST on #586 (c0660b8): on the Inputs page nothing runs past its group's inner edge in any built-in theme; Notebook + Calculator's
  // calc keys set the 3D bracing chips in a wider type, which used to push that whole column 12-17 px past its card at 1366.
  // A pressed calc key is drawn 2 px down and right (the theme's key style, kept): that nudge is allowed, inside the group's padding.
  for (const theme of ['notebook-calc-calc', 'notebook-calc', 'blueprint', 'wireframe']) for (const [w, h] of [[1366, 900], [1600, 900]]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await u.waitForTimeout(600);
    await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(400);
    await u.focus('#inputsPageBtn'); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
    const ov = await u.evaluate(() => { const out = [];
      for (const g of document.querySelectorAll('#inputsPane > details.grp')) { const inn = g.querySelector(':scope > .in'); if (!inn) continue;
        const r0 = inn.getBoundingClientRect(), edge = r0.right - parseFloat(getComputedStyle(inn).paddingRight);
        for (const e of inn.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && getComputedStyle(e).visibility !== 'hidden' && r.right > edge + 2.5) out.push(`${g.id} ${e.tagName}${e.id ? '#' + e.id : ''} +${Math.round(r.right - edge)}px`); } }
      return { page: __shell.inputsPage, theme: document.getElementById('stage').dataset.theme, out }; });
    check(`BPD-23: ${theme} ${w}x${h}: on the Inputs page nothing runs past its group's inner edge (FVL MUST on #586)`, ov.page && ov.theme === theme && ov.out.length === 0, JSON.stringify({ theme: ov.theme, n: ov.out.length, first: ov.out.slice(0, 4) }));
    check(`BPD-23: ${theme} ${w}x${h}: no script errors (page columns)`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- BPD-24 (#495, UI-W16, UI-W19): Analysis 3D, View options never sits under the top bar, open or folded ----------
  // The window (the ‹ › row and the four chart-type buttons) starts 12 px below the top bar's band, the bar open or folded to its
  // '☰ › Analysis · 3D' tab; nothing covers its first or last control; the folded tab never touches it; no lone ‹ tab shows under it.
  for (const theme of ['wireframe', 'notebook-calc']) for (const [w, h] of [[1366, 900], [1024, 768], [683, 450]]) for (const fold of [false, true]) {
    const tag = `BPD-24: ${theme} ${w}x${h} bar ${fold ? 'folded' : 'open'}`;
    const u = await openPage(b, srv.url, { width: w, height: h }); await waitRows(u); await u.waitForTimeout(500);
    await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(300);
    await u.evaluate(() => __shell.go('analysis')); await u.waitForTimeout(500);   // under 1100 px the bar opens as icons, with no words to click
    await u.click('#shellNav [data-sw="a:3"]'); await u.waitForTimeout(700);
    if (fold) for (let i = 0; i < 2 && await u.evaluate(() => __shell.state.bar !== 'T'); i++) { await u.click('#navFold'); await u.waitForTimeout(300); }
    await u.waitForTimeout(300);
    const m = await u.evaluate(() => {
      const box = e => { if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
      const bar = box(document.getElementById(__shell.state.bar === 'T' ? 'navTabBox' : 'shellNav')), card = box(document.getElementById('resCard')), V = document.getElementById('win-view'), v = box(V);
      const vis = e => e.offsetWidth > 0 && e.getClientRects().length && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden';
      const ctl = v ? [...V.querySelectorAll('button, select, input, summary')].filter(vis) : [];
      const hit = e => { if (!e) return false; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
      const lone = [...document.querySelectorAll('.tabE[data-tab="view"]')].filter(e => !e.hidden && e.getClientRects().length && e.getBoundingClientRect().width > 0).length;
      return { bar, card, v, st: __shell.state.bar, c3: __dbg.S.tab === 'c3', n: ctl.length, first: hit(ctl[0]), last: hit(ctl[ctl.length - 1]), lone };
    });
    const ov = (a, c) => !!a && !!c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
    const band = m.bar ? m.bar.b : 0;
    check(`${tag}: in Analysis 3D with the bar ${fold ? 'folded to its tab' : 'open'}`, m.c3 && (m.st === 'T') === fold && !!m.bar && !!m.v, JSON.stringify(m));
    check(`${tag}: UI-W16, UI-W19: View options starts at or below the top bar's band + 12 px, and touches neither the bar (or its tab) nor the results card`, !!m.v && m.v.t >= band + 12 - 0.5 && !ov(m.v, m.bar) && !ov(m.v, m.card), JSON.stringify({ band, v: m.v, card: m.card }));
    check(`${tag}: nothing covers the window's first or last control (elementFromPoint)`, m.n > 0 && m.first && m.last, JSON.stringify({ n: m.n, first: m.first, last: m.last }));
    check(`${tag}: #495 (b): no lone View options tab shows while the window is open`, m.lone === 0, JSON.stringify({ lone: m.lone }));
    // folded to its own tab: the tab too starts 12 px under the band and never touches the bar's tab or the card
    await u.evaluate(() => { const V = document.getElementById('win-view'); for (let i = 0; i < 2 && __shell.state.w.analysis.view !== 'T'; i++) { const s = V.querySelector('[data-step="shrink"]'); if (s) s.click(); } }); await u.waitForTimeout(400);
    const t = await u.evaluate(() => { const e = document.querySelector('.tabE[data-tab="view"]'), bar = document.getElementById(__shell.state.bar === 'T' ? 'navTabBox' : 'shellNav'), card = document.getElementById('resCard');
      const box = e => { if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
      return { st: __shell.state.w.analysis.view, tab: box(e), bar: box(bar), card: box(card) }; });
    check(`${tag}: View options folded to its tab: the tab starts at or below the band + 12 px and touches neither the bar nor the card`, t.st === 'T' && !!t.tab && !!t.bar && t.tab.t >= t.bar.b + 12 - 0.5 && !ov(t.tab, t.bar) && !ov(t.tab, t.card), JSON.stringify(t));
    check(`${tag}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- BPD-26 (#568, UI-W2, UI-W16, UI-W19, UI-S8, UI-A21): the results strip never runs off the stage ----------
  // At 390x844, 800x700, 900x700 and 1366x900, in both themes, in Truss and Analysis: #resCard ends at or inside the stage's right
  // edge less 12 px; Σ, the deflection, the pill and ▾ are each the card under elementFromPoint (nothing covers them, none off screen);
  // the 2D pad, the top bar and the card never overlap; the pad and the card sit under the bar's band when the card moves down.
  for (const theme of ['wireframe', 'notebook-calc']) for (const [w, h] of [[390, 844], [800, 700], [900, 700], [1366, 900]]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await waitRows(u); await u.waitForTimeout(500);
    await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(300);
    for (const P of ['truss', 'analysis']) {
      const tag = `BPD-26: ${theme} ${w}x${h} ${P}`;
      await u.evaluate(P => __shell.go(P), P); await u.waitForTimeout(600);
      const m = await u.evaluate(() => {
        const box = e => { if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
        const card = document.getElementById('resCard'), first = card.firstElementChild, kids = [...card.children];
        const at = r => { if (!r || !(r.width > 0)) return false; const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false; const t = document.elementFromPoint(x, y); return !!t && card.contains(t); };
        const sig = (() => { if (!first || first.classList.contains('pill')) return null; const g = document.createRange(), n = first.firstChild; if (!n || n.nodeType !== 3) return null; g.setStart(n, 0); g.setEnd(n, 1); return g.getBoundingClientRect(); })();
        const inner = first && !first.classList.contains('pill') ? first.querySelectorAll('span') : [], defl = inner.length > 1 ? inner[inner.length - 1].getBoundingClientRect() : null;
        const pill = card.querySelector('.pill'), arrow = kids.filter(e => e.textContent.trim() === '▾').pop();
        const pads = [...document.querySelectorAll('.navpad')].map(box).filter(Boolean);
        return { vw: innerWidth, card: box(card), bar: box(document.getElementById(__shell.state.bar === 'T' ? 'navTabBox' : 'shellNav')), pads, txt: card.textContent,
          stable: !!__dbg.res && __dbg.res.stable && !__dbg.noResult, sig: at(sig), defl: at(defl), pill: at(pill && pill.getBoundingClientRect()), arrow: at(arrow && arrow.getBoundingClientRect()), place: __shell.state.place };
      });
      const ov = (a, c) => !!a && !!c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
      check(`${tag}: in ${P} with the results card on screen`, m.place === P && !!m.card && !!m.bar, JSON.stringify({ place: m.place, card: m.card }));
      check(`${tag}: UI-W2, UI-W16: #resCard ends at or inside the stage's right edge less 12 px and starts inside it`, !!m.card && m.card.r <= m.vw - 12 + 0.5 && m.card.l >= 0, JSON.stringify({ vw: m.vw, card: m.card }));
      check(`${tag}: UI-A21: Σ wood, the deflection, the pill and ▾ are each the card under elementFromPoint`, m.pill && m.arrow && (!m.stable || (m.sig && m.defl)), JSON.stringify({ stable: m.stable, sig: m.sig, defl: m.defl, pill: m.pill, arrow: m.arrow, txt: m.txt }));
      check(`${tag}: UI-W16, UI-W19: the 2D pad, the top bar and the card never overlap`, !ov(m.card, m.bar) && m.pads.every(q => !ov(q, m.card) && !ov(q, m.bar)), JSON.stringify({ bar: m.bar, card: m.card, pads: m.pads }));
      check(`${tag}: UI-W19: the 2D pad sits 12 px under the band (the bar and the card, wherever the card is)`, m.pads.every(q => q.t >= Math.max(m.bar.b, m.card ? m.card.b : 0) + 12 - 1), JSON.stringify({ bar: m.bar, card: m.card, pads: m.pads }));
    }
    check(`BPD-26: ${theme} ${w}x${h}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- #701 (UI-W2): the results card keeps the top row: the bar's sweep count goes first, then the limits of the numbers that pass ----------
  // One page, 760 px high, Notebook + Calculator, after the starter sweep. What is hidden stays in the spoken names, and nothing flips a few px on.
  { const u = await openPage(b, srv.url, { width: 1366, height: 760 }); await waitRows(u);
    await u.evaluate(() => __shell.applyTheme('notebook-calc')); await u.waitForTimeout(400);
    const at = async w => { await u.setViewportSize({ width: w, height: 760 }); await u.waitForTimeout(200);
      return u.evaluate(() => { const c = document.getElementById('resCard'), n = document.getElementById('shellNav'), q = c.getBoundingClientRect(), r = n.getBoundingClientRect(), seen = e => e.getBoundingClientRect().width > 2;
        return { top: Math.round(q.top - r.top), clear: q.left >= r.right + 11.5 && q.right <= innerWidth - 11.5, count: [...n.querySelectorAll('.badge')].map(seen).join(), lims: [...c.querySelectorAll('.lim')].map(seen).join(), text: c.textContent }; }); };
    const said = async () => { const n = await u.locator('#shellNav').ariaSnapshot(), c = await u.locator('#resCard').ariaSnapshot(); return { count: /"Analysis [\d,]+"/.test(n), lims: /[\d.]+ ≥ [\d.]+ kg · [\d.]+ ≤ [\d.]+ mm/.test(c), c }; };
    const row = m => m.clear && Math.abs(m.top) <= 6;
    const wide = await at(1366); check('#701: 1366x760: in the top row, nothing shortened', row(wide) && wide.count === 'true' && wide.lims === 'true,true', JSON.stringify(wide));
    const m1 = await at(1000), s1 = await said(); check("#701: 1000x760: in the top row; the bar's count is out of sight and still in its name, the limits show", row(m1) && m1.count === 'false' && m1.lims === 'true,true' && s1.count && s1.lims, JSON.stringify([m1, s1]));
    const m2 = await at(940), s2 = await said(); check("#701: 940x760: in the top row; the limits are out of sight too and still in the card's name", row(m2) && m2.count === 'false' && m2.lims === 'false,false' && s2.count && s2.lims, JSON.stringify([m2, s2]));
    // the first width, going down, where each step is taken, then a few px back up, then well past the 24 px
    await at(1366); let w = 1100, m; while (w > 900 && (m = await at(w)).count === 'true') w -= 4;
    const up = await at(w + 12), far = await at(w + 40); check('#701: 12 px wider than where the count went, it stays away; 40 px wider, it is back', m.count === 'false' && up.count === 'false' && row(up) && far.count === 'true' && row(far), JSON.stringify({ w, up: up.count, far: far.count }));
    await at(940); w = 940; while (w > 800 && row(m = await at(w))) w -= 4;
    const dn = await at(w + 12), back = await at(w + 40); check('#701: under the bar the card shows its whole line and the bar its count; it goes back up only with 24 px to spare', m.top > 20 && m.lims === 'true,true' && m.count === 'true' && dn.top > 20 && row(back), JSON.stringify({ w, m, dn: dn.top, back: back.top }));
    // a number that fails keeps its sign and its limit (UI-A17)
    await at(1366); await u.evaluate(() => { const e = document.getElementById('FS'); e.value = 8; for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true })); }); await u.waitForTimeout(500); const f = await at(950);
    check('#701: 950x760 with the load failing: in the top row, that number keeps its < and its limit, the other limit is out of sight', row(f) && f.lims === 'false' && /[\d.]+ < 20\.0 kg/.test(f.text) && /FAILS/.test(f.text), JSON.stringify(f));
    check('#701: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close(); }

  // ---------- BPD-26, 3D (UI Designer's MUST on #607, TE-B-1018's 13:24 line; UI-W16, UI-W19): the moved card never touches the view cube ----------
  // Truss 3D and Analysis 3D, at 390x844, 800x700, 900x700 and 1024x768, both themes, the bar open and folded: #resCard and the shown
  // .navcube never overlap; the card still ends inside the stage less 12 px; no point of the cube's box (6 px grid) is the card under
  // elementFromPoint, and the card's pill is the card.
  for (const theme of ['wireframe', 'notebook-calc']) for (const [w, h] of [[390, 844], [800, 700], [900, 700], [1024, 768]]) for (const P of ['truss', 'analysis']) for (const fold of [false, true]) {
    const tag = `BPD-26 3D: ${theme} ${w}x${h} ${P} 3D bar ${fold ? 'folded' : 'open'}`;
    const u = await openPage(b, srv.url, { width: w, height: h }); await waitRows(u); await u.waitForTimeout(500);
    await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(300);
    await u.evaluate(P => __shell.go(P), P); await u.waitForTimeout(500);
    await u.click(`#shellNav [data-sw="${P === 'truss' ? 't' : 'a'}:3"]`); await u.waitForTimeout(P === 'truss' ? 1200 : 700);
    if (fold) for (let i = 0; i < 2 && await u.evaluate(() => __shell.state.bar !== 'T'); i++) { await u.click('#navFold'); await u.waitForTimeout(300); }
    await u.waitForTimeout(300);
    const m = await u.evaluate(() => {
      const box = e => { if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
      const card = document.getElementById('resCard'), cubeEl = [...document.querySelectorAll('#stage .navcube')].find(c => box(c)), cube = box(cubeEl);
      const pill = card.querySelector('.pill'), pr = pill && pill.getBoundingClientRect();
      const hitIn = (x, y, e) => { const t = document.elementFromPoint(x, y); return !!t && !!e && e.contains(t); };
      return { vw: innerWidth, card: box(card), cube, st: __shell.state.bar, bar: box(document.getElementById(__shell.state.bar === 'T' ? 'navTabBox' : 'shellNav')),
        pill: !!pr && pr.width > 0 && hitIn(pr.left + pr.width / 2, pr.top + pr.height / 2, card),
        // a 6 px grid over the cube's box (QA's measure on TE-B-1033): how many points are the card (the Drawing window clears the cube since BPD-27, below)
        cardOnCube: (() => { if (!cube) return -1; let n = 0; for (let x = cube.l + 3; x < cube.r; x += 6) for (let y = cube.t + 3; y < cube.b; y += 6) if (hitIn(x, y, card)) n++; return n; })() };
    });
    const ov = (a, c) => !!a && !!c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
    check(`${tag}: in 3D with the cube and the card on screen`, !!m.cube && !!m.card && (m.st === 'T') === fold, JSON.stringify(m));
    check(`${tag}: UI-W16, UI-W19: #resCard and the view cube's box never overlap`, !ov(m.card, m.cube), JSON.stringify({ card: m.card, cube: m.cube }));
    check(`${tag}: UI-W2: the card ends inside the stage less 12 px and never touches the bar`, !!m.card && m.card.r <= m.vw - 12 + 0.5 && m.card.l >= 0 && !ov(m.card, m.bar), JSON.stringify({ vw: m.vw, card: m.card, bar: m.bar }));
    check(`${tag}: elementFromPoint: no point of the cube's box is the card, and the pill is the card`, m.cardOnCube === 0 && m.pill, JSON.stringify({ cardOnCube: m.cardOnCube, pill: m.pill }));
    check(`${tag}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- BPD-27 (#449, UI-W3, UI-W16, UI-W19, UI-V7): the view cube's home in Truss 3D and Analysis 3D ----------
  // At 1366x900, 1024x768, 800x700 and 683x450, Wireframe and Notebook + Calculator, Truss 3D and Analysis 3D, the bar open and folded:
  // the cube's box starts at or below the band (the bar or its tab, and the results card) + 12 px and ends 12 px in from the right edge;
  // Look from sits at the cube's bottom-right; in Analysis 3D View options is on the right, at or below the cube's bottom + 8 px; the
  // Drawing / Chart key window (words) and its tab start at or below the lowest of those + 8 px; the bar, the card, the cube, Look from,
  // View options, Inputs (window or tab) and the Drawing window never overlap; elementFromPoint on each cube face, Look from, View options' first and last control
  // and the Drawing / Chart key's first control returns that control.
  const cubeM = u => u.evaluate(() => {
    const box = e => { if (!e || e.hidden || e.closest('[hidden]') || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
    const cubeEl = [...document.querySelectorAll('#stage .navcube')].find(c => box(c)), D = document.getElementById('win-drawing'), V = document.getElementById('win-view');
    const a3 = __shell.state.place === 'analysis' && __dbg.S.tab === 'c3';
    const vis = e => e.offsetWidth > 0 && e.getClientRects().length && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden';
    const hit = e => { if (!e) return false; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
    const vCtl = a3 && box(V) ? [...V.querySelectorAll('button, select, input, summary')].filter(vis) : [];
    // the window's first control; the Chart key in Analysis 3D holds only the key, so there its first shown item
    const dCtl = box(D) && !D.classList.contains('peek') ? [...D.querySelectorAll('.s-bd button, .s-bd select, .s-bd input, .s-bd summary, .s-bd [role="switch"]')].filter(vis) : [];
    if (box(D) && !dCtl.length) { const it = [...D.querySelectorAll('.s-bd *')].find(e => vis(e) && e.getBoundingClientRect().height > 4 && !e.children.length); if (it) dCtl.push(it); }
    const faces = cubeEl ? [...cubeEl.querySelectorAll('.face')].map(f => { const r = f.querySelector('path').getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { f: f.dataset.f, ok: !!t && t.closest('.face') === f }; }) : [];
    const lb = document.getElementById('lookBtn');
    const keyB = k => cubeEl ? box(cubeEl.querySelector('.ncb.' + k)) : null;
    return { keys: { home: keyB('home'), rl: keyB('rl'), rr: keyB('rr') }, vw: innerWidth, a3, st: __shell.state.bar, bar: box(document.getElementById(__shell.state.bar === 'T' ? 'navTabBox' : 'shellNav')), card: box(document.getElementById('resCard')),
      cube: box(cubeEl), look: __shell.state.place === 'truss' ? box(document.getElementById('lookFrom')) : null, view: a3 ? box(V) : null, vTab: a3 ? box(document.querySelector('.tabE[data-tab="view"]')) : null,
      inp: (() => { const I = document.getElementById('win-inputs'); return I.classList.contains('peek') ? null : box(I) || box(document.querySelector('.tabE[data-tab="inputs"]')); })(),
      dWin: D.classList.contains('peek') ? null : box(D), dTab: box(document.querySelector('.tabE[data-tab="drawing"]')), dState: __shell.state.w[__shell.state.place].drawing,
      faces, lookHit: __shell.state.place === 'truss' ? hit(lb) : true, vN: vCtl.length, vFirst: hit(vCtl[0]), vLast: hit(vCtl[vCtl.length - 1]), dN: dCtl.length, dFirst: hit(dCtl[0]), errs: 0 };
  });
  // CI time: all four sizes again since #591 (the 60-minute run-all) merged (BPD-28, TE-B-1063)
  for (const theme of ['wireframe', 'notebook-calc']) for (const [w, h] of [[1366, 900], [1024, 768], [800, 700], [683, 450]]) {
    const u = await openPage(b, srv.url, { width: w, height: h }); await waitRows(u); await u.waitForTimeout(500);
    await u.evaluate(t => __shell.applyTheme(t), theme); await u.waitForTimeout(300);
    for (const fold of [false, true]) for (const P of ['truss', 'analysis']) {
      const tag = `BPD-27: ${theme} ${w}x${h} ${P} 3D bar ${fold ? 'folded' : 'open'}`;
      await u.evaluate(P => __shell.go(P), P); await u.waitForTimeout(400);
      if (!(await u.evaluate(P => P === 'truss' ? __dbg.S.anaMode === '3d' : __dbg.S.tab === 'c3', P))) { await u.click(`${fold ? '#navTabBox' : '#shellNav'} [data-sw="${P === 'truss' ? 't' : 'a'}:3"]`).catch(() => {}); await u.waitForTimeout(P === 'truss' ? 1200 : 700); }
      // the UI Designer's MUST on #610: straight after the first switch to 3D, with the Drawing / Chart key left in its default state
      // (nothing re-run by hand), Look from is at the cube's bottom-right and the Drawing window or its tab starts 8 px under the stack
      if (!fold) {
        await u.mouse.move(w / 2, h / 2); await u.waitForTimeout(400);
        const f = await cubeM(u), fB = Math.max(f.cube ? f.cube.b : 0, f.look ? f.look.b : 0, f.view ? f.view.b : 0), fD = f.dWin || f.dTab;
        if (P === 'truss') check(`${tag}: first switch, Drawing in its default ${f.dState}: UI-V7: Look from sits at the cube's bottom-right`, !!f.cube && !!f.look && Math.abs(f.look.r - f.cube.r) < 1.5, JSON.stringify({ cube: f.cube, look: f.look }));
        check(`${tag}: first switch, Drawing in its default ${f.dState}: UI-W19: the ${P === 'truss' ? 'Drawing' : 'Chart key'} window or its tab starts at or below the stack + 8 px`, !!fD && fD.t >= fB + 8 - 0.5, JSON.stringify({ fB, fD, st: f.dState }));
      }
      if (fold) for (let i = 0; i < 2 && await u.evaluate(() => __shell.state.bar !== 'T'); i++) { await u.click('#navFold'); await u.waitForTimeout(300); }
      // the Drawing / Chart key as words, then as its tab; the pointer off every tab, so nothing peeks
      await u.evaluate(() => __shell.setState('drawing', 'W')); await u.mouse.move(w / 2, h / 2); await u.waitForTimeout(400);
      const m = await cubeM(u);
      await u.evaluate(() => __shell.setState('drawing', 'T')); await u.mouse.move(w / 2, h / 2); await u.waitForTimeout(400);
      const mt = await cubeM(u);
      await u.evaluate(() => __shell.setState('drawing', 'W')); await u.waitForTimeout(200);
      const ov = (a, c) => !!a && !!c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
      const band = Math.max(m.bar ? m.bar.b : 0, m.card ? m.card.b : 0), stackB = Math.max(m.cube ? m.cube.b : 0, m.look ? m.look.b : 0, m.view ? m.view.b : 0);
      const stackT = Math.max(mt.cube ? mt.cube.b : 0, mt.look ? mt.look.b : 0, mt.view ? mt.view.b : 0);
      check(`${tag}: in 3D with the cube, the bar ${fold ? 'folded to its tab' : 'open'} and the Drawing / Chart key in words`, !!m.cube && !!m.bar && (m.st === 'T') === fold && m.a3 === (P === 'analysis') && !!m.dWin && m.dState === 'W', JSON.stringify(m));
      check(`${tag}: UI-W19: the cube's box starts at or below the band + 12 px and ends 12 px in from the right edge`, !!m.cube && m.cube.t >= band + 12 - 0.5 && m.cube.t <= band + 12 + 1.5 && Math.abs(m.vw - m.cube.r - 12) < 0.6, JSON.stringify({ band, cube: m.cube, vw: m.vw }));
      // BPD-28 (the UI Designer's SHOULD 1 on #610): the cube's ⌂ / ↺ ↻ keys sit inside its box, so ↻ also ends 12 px from the edge
      const ins = k => !!m.keys[k] && !!m.cube && m.keys[k].l >= m.cube.l - 0.5 && m.keys[k].r <= m.cube.r + 0.5 && m.keys[k].t >= m.cube.t - 0.5 && m.keys[k].b <= m.cube.b + 0.5;
      check(`${tag}: BPD-28, UI-W19: the cube's ⌂ / ↺ ↻ keys sit inside its box, and ↻'s right edge is the box's right edge (12 px from the stage's edge)`, ins('home') && ins('rl') && ins('rr') && Math.abs(m.keys.rr.r - m.cube.r) < 1 && Math.abs(m.vw - m.keys.rr.r - 12) < 1, JSON.stringify({ cube: m.cube, keys: m.keys, vw: m.vw }));
      if (P === 'truss') check(`${tag}: UI-V7: Look from sits at the cube's bottom-right`, !!m.look && Math.abs(m.look.r - m.cube.r) < 1.5 && m.look.t >= m.cube.b - 8 && m.look.t <= m.cube.b, JSON.stringify({ cube: m.cube, look: m.look }));
      if (P === 'analysis') check(`${tag}: UI-W3: View options is on the right, at or below the cube's bottom + 8 px`, !!m.view && Math.abs(m.vw - m.view.r - 12) < 0.6 && m.view.t >= m.cube.b + 8 - 0.5 && !ov(m.view, m.cube), JSON.stringify({ cube: m.cube, view: m.view }));
      check(`${tag}: UI-W19: the Drawing / Chart key window starts at or below the lowest of the cube${P === 'truss' ? ', Look from' : ', View options'} + 8 px`, !!m.dWin && m.dWin.t >= stackB + 8 - 0.5, JSON.stringify({ stackB, dWin: m.dWin }));
      check(`${tag}: UI-W19: as a tab it starts there too`, mt.dState === 'T' && !!mt.dTab && mt.dTab.t >= stackT + 8 - 0.5, JSON.stringify({ stackT, dTab: mt.dTab, st: mt.dState }));
      const parts = { bar: m.bar, card: m.card, cube: m.cube, look: m.look, view: m.view, dWin: m.dWin, inputs: m.inp }, keys = Object.keys(parts).filter(k => parts[k]);
      const clash = []; keys.forEach((k, i) => keys.slice(i + 1).forEach(k2 => { if (ov(parts[k], parts[k2]) && !(k === 'cube' && k2 === 'look')) clash.push(k + '/' + k2); }));
      check(`${tag}: UI-W16: the bar, the card, the cube, Look from, View options, Inputs (window or tab) and the Drawing / Chart key window never overlap`, clash.length === 0, JSON.stringify({ clash, parts }));
      check(`${tag}: elementFromPoint: each cube face is that face${P === 'truss' ? ', and Look from is Look from' : ''}`, m.faces.length >= 1 && m.faces.every(f => f.ok) && m.lookHit, JSON.stringify({ faces: m.faces, look: m.lookHit }));
      if (P === 'analysis') check(`${tag}: elementFromPoint: View options' first and last control are on top`, m.vN > 0 && m.vFirst && m.vLast, JSON.stringify({ n: m.vN, first: m.vFirst, last: m.vLast }));
      check(`${tag}: elementFromPoint: the ${P === 'truss' ? 'Drawing' : 'Chart key'} window's first control (or, with none, its first item) is on top`, m.dN > 0 && m.dFirst, JSON.stringify({ n: m.dN, first: m.dFirst }));
    }
    // BPD-28 (QA's note, TE-B-1066, WCAG 2.4.3): a cube key pressed with Enter or Space keeps focus (the keys are no longer rebuilt on each repaint)
    for (const [k, key] of [['rr', 'Enter'], ['rl', 'Space']]) {
      await u.evaluate(k => { const c = [...document.querySelectorAll('#stage .navcube')].find(c => c.getClientRects().length && !c.closest('[hidden]')); if (c) c.querySelector('.ncb.' + k).focus(); }, k);
      await u.keyboard.press(key); await u.waitForTimeout(900);
      const f = await u.evaluate(k => { const a = document.activeElement; return { ok: !!a && a.matches('.navcube .ncb.' + k), on: a ? a.tagName + '.' + a.className : null }; }, k);
      check(`BPD-28: ${theme} ${w}x${h}: WCAG 2.4.3: the cube's ${k === 'rr' ? '↻' : '↺'} still has focus 900 ms after ${key}`, f.ok, JSON.stringify(f));
    }
    // BPD-28 (QA's note on TE-B-1061, WCAG 4.1.2): the cube's keys are named in words, not only by their glyphs
    for (const name of ['Home view', 'Turn 90° left', 'Turn 90° right'])
      check(`BPD-28: ${theme} ${w}x${h}: WCAG 4.1.2: a cube key's accessible name is '${name}'`, await u.locator('#stage .navcube').getByRole('button', { name, exact: true }).count() >= 1);
    check(`BPD-27: ${theme} ${w}x${h}: no script errors`, u.errs.length === 0, u.errs.slice(0, 2).join(' | '));
    await u.close();
  }

  // ---------- phone width: nothing runs off the screen ----------
  const q = await openPage(b, srv.url, { width: 390, height: 844 }); await q.waitForTimeout(800);
  check('UI-W20: no grip on any window at 390x844', await q.evaluate(() => ['inputs', 'view', 'drawing', 'sweep', 'results'].every(id => { const w = document.getElementById('win-' + id); return w && !w.querySelector('.s-ph .grip'); })));
  check('phone: no horizontal scroll', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await q.screenshot({ path: path.join(SHOTS, 'shell-phone.png') });
  check('phone: no script errors', q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
  await q.close();

  // ---------- #911 (UI-W9, UI-W17, UI-A24): the peek of folded Inputs ends inside the page and scrolls inside itself ----------
  for (const [w, h] of [[1366, 768], [1024, 600]]) {
    const u = await openPage(b, srv.url, { width: w, height: h });
    for (const at of ['truss', 'analysis']) {
      await u.mouse.move(w - 5, h - 5); await u.evaluate(x => { __shell.go(x); __shell.setState('inputs', 'T'); }, at); await u.waitForTimeout(500);
      await u.hover('.tabE[data-tab="inputs"]'); await u.waitForTimeout(500);
      const look = () => u.evaluate(() => { const W = document.getElementById('win-inputs'), r = W.getBoundingClientRect(), t = document.querySelector('.tabE[data-tab="inputs"]').getBoundingClientRect(), bar = document.getElementById('shellNav').getBoundingClientRect();
        return { peek: W.classList.contains('peek'), l: r.left, t: r.top, b: r.bottom, tabR: t.right, barB: bar.bottom, st: W.querySelector('.s-bd').scrollTop, page: scrollY + document.scrollingElement.scrollTop }; });
      const a = await look(), tag = `#911 ${w}x${h} ${at}`;
      check(`${tag}: the peek of Inputs ends 12 px or more above the page's bottom, below the top bar, beside its tab`, a.peek && a.b <= h - 12 + 0.5 && a.t >= a.barB && a.l >= a.tabR, JSON.stringify(a));
      await u.mouse.move(a.l + 60, a.t + 200, { steps: 4 }); await u.mouse.wheel(0, 300); await u.waitForTimeout(300);
      const z = await look();
      check(`${tag}: the wheel scrolls inside the peek, and the page stays`, z.peek && z.st > a.st + 100 && z.page === 0, JSON.stringify(z));
      await u.mouse.click(a.l + 120, a.t + 20); await u.waitForTimeout(300);
      check(`${tag}: a click on the peek keeps it open`, await st(u, 'inputs') === 'W' && !(await look()).peek);
    }
    check(`#911 ${w}x${h}: no script errors`, u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #245 (UI-W9; RMA-135): one click on a hovered peek of Sweep or View options opens the window, and it stays open ----------
  {
    const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u);   // the starter sweep keeps the page busy at first
    const peek = async (at, id) => {
      await u.mouse.move(683, 300); await u.evaluate(([x, w]) => { __shell.go(x); __shell.setState(w, 'T'); }, [at, id]); await u.waitForTimeout(500);
      await u.hover(`.tabE[data-tab="${id}"]`);
      return u.waitForFunction(w => document.getElementById('win-' + w).classList.contains('peek'), id, { timeout: 5000 }).then(() => true, () => false);
    };
    // the pointer goes back over the drawing or chart and waits longer than the peek does
    const away = async id => { await u.mouse.move(683, 300, { steps: 4 }); await u.waitForTimeout(700); return { peeked, state: await st(u, id), shown: await visible(u, `#win-${id} .s-ph`), ...await u.evaluate(w => ({ peek: document.getElementById('win-' + w).classList.contains('peek') }), id) }; };
    const open = z => z.peeked && z.state === 'W' && z.shown && !z.peek;
    let peeked = false;
    for (const [at, id] of [['truss', 'sweep'], ['analysis', 'view']]) {
      peeked = await peek(at, id); await u.mouse.down(); await u.mouse.up();   // where the pointer is: on the tab, under the peek
      const z = await away(id); check(`#245 ${at}: pointing at the ${id} tab and one click opens the window, and it stays`, open(z), JSON.stringify(z));
    }
    peeked = await peek('analysis', 'view');
    const t = await u.evaluate(() => { const e = document.querySelector('#win-view [role="tab"][aria-selected="false"]'), r = e.getBoundingClientRect(); return { t: e.dataset.t, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await u.mouse.move(t.x, t.y, { steps: 6 }); await u.mouse.click(t.x, t.y);
    const z = await away('view'); z.picked = await u.evaluate(k => document.querySelector(`#win-view [role="tab"][data-t="${k}"]`).getAttribute('aria-selected') === 'true', t.t);
    check('#245 analysis: a tab clicked inside the peek of View options is picked, and the window stays', open(z) && z.picked, JSON.stringify(z));
    // Grow in the peek hides once the window is in words: the focus goes to Shrink, never <body> (QA on #1019; UI-K2)
    for (const [at, id, how] of [['truss', 'sweep', 'a click'], ['analysis', 'view', 'Enter']]) {
      peeked = await peek(at, id); const g = u.locator(`#win-${id} .s-ph [data-step="grow"]`);
      if (how === 'Enter') { await g.focus(); await u.keyboard.press('Enter'); } else await g.click();
      const f = await u.evaluate(() => { const a = document.activeElement; return { on: a.dataset.step || a.tagName, win: a.closest('.s-pan')?.dataset.win }; });
      const z = { ...await away(id), ...f }; check(`#245 ${at}: Grow in the ${id} peek, by ${how}, opens the window with the focus on its Shrink key`, open(z) && z.on === 'shrink' && z.win === id, JSON.stringify(z));
    }
    // UIE-48 (TE-B-2269; UI-W9, UI-W17): the hovered peek opens 8 px beside its tab, never over it, and the pointer can cross the gap slowly
    for (const [at, id] of [['truss', 'sweep'], ['analysis', 'view']]) {
      peeked = await peek(at, id); await u.waitForTimeout(150);
      const g = await u.evaluate(w => { const q = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, t = document.querySelector(`.tabE[data-tab="${w}"]`), c = q(t);
        return { win: q(document.getElementById('win-' + w)), tab: c, onTop: t.contains(document.elementFromPoint((c.l + c.r) / 2, (c.t + c.b) / 2)) }; }, id);
      const gap = id === 'sweep' ? g.tab.t - g.win.b : g.tab.l - g.win.r, x = (g.tab.l + g.tab.r) / 2, y = (g.tab.t + g.tab.b) / 2;
      check(`#245 ${at}: the peek of ${id} leaves its tab on top and opens 7 to 9 px from it, inside the page`, peeked && g.onTop && gap >= 7 && gap <= 9 && g.win.l >= 0 && g.win.t >= 0 && (id === 'sweep' || Math.abs(g.win.t - g.tab.t) <= 1), JSON.stringify({ gap, ...g }));
      // from the tab's middle to 20 px inside the peek, 2 px at a time
      const [dx, dy] = id === 'sweep' ? [0, g.win.b - 20 - y] : [g.win.r - 20 - x, 0], n = Math.ceil(Math.hypot(dx, dy) / 2);
      for (let k = 1; k <= n; k++) { await u.mouse.move(x + dx * k / n, y + dy * k / n); await u.waitForTimeout(16); }
      await u.waitForTimeout(700);
      const on = await u.evaluate(w => { const W = document.getElementById('win-' + w); return { peek: W.classList.contains('peek'), over: W.matches(':hover') }; }, id);
      check(`#245 ${at}: moving slowly from the ${id} tab into its peek keeps it open`, on.peek && on.over && await st(u, id) === 'T', JSON.stringify(on));
    }
    // UIE-48 (QA on #1045; WCAG 1.4.13): the keys stand far to the right of the Sweep tab, so the way to them is slanted. Inputs folded, as QA had
    // it; a slow machine moves the mouse late, so a walk that ended closed gets two more tries (at 280 ms every one of them closes)
    await u.evaluate(() => __shell.setState('inputs', 'T'));
    for (const to of ['the middle', 'the last key']) {
      let on = {}, tries = 0;
      while (!on.peek && tries < 3) { tries++;
        peeked = await peek('truss', 'sweep'); await u.waitForTimeout(150);
        const [x, y, X, Y] = await u.evaluate(last => { const mid = e => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; }, W = document.getElementById('win-sweep');
          return [...mid(document.querySelector('.tabE[data-tab="sweep"]')), ...mid(last ? [...W.querySelectorAll('.s-ph button')].filter(k => k.getClientRects().length).pop() : W)]; }, to === 'the last key');
        const ms = Math.hypot(X - x, Y - y) / 200 * 1000, t0 = Date.now(); let k;
        while ((k = (Date.now() - t0) / ms) < 1) { await u.mouse.move(x + (X - x) * k, y + (Y - y) * k); await u.waitForTimeout(8); }
        await u.mouse.move(X, Y); await u.waitForTimeout(1200);
        on = await u.evaluate(() => { const W = document.getElementById('win-sweep'); return { peek: W.classList.contains('peek'), over: W.matches(':hover') }; });
      }
      check(`#245 truss: at 200 px/s from the Sweep tab to ${to} of its peek, the peek stays open`, peeked && on.peek && on.over, JSON.stringify({ tries, ...on }));
    }
    // each peek closes by itself: pointing at another tab before the first one's wait is over leaves only the second open, and then none
    {
      await u.mouse.move(683, 300); await u.evaluate(() => { __shell.go('analysis'); __shell.setState('view', 'T'); __shell.setState('sweep', 'T'); }); await u.waitForTimeout(1300);
      const v = await rect(u, '.tabE[data-tab="view"]'), now = () => u.evaluate(() => ['sweep', 'view'].filter(i => document.getElementById('win-' + i).classList.contains('peek')).join());
      await u.hover('.tabE[data-tab="sweep"]'); await u.waitForTimeout(500); const one = await now();
      await u.mouse.move(683, 300); await u.waitForTimeout(100); await u.mouse.move((v.l + v.r) / 2, (v.t + v.b) / 2); await u.waitForTimeout(1500); const two = await now();
      await u.mouse.move(683, 300); await u.waitForTimeout(900); const none = await now();
      check('#245 analysis: from the Sweep tab straight to the View options tab, only the second peek stays, and it closes too', one === 'sweep' && two === 'view' && none === '', JSON.stringify({ one, two, none }));
    }
    // QA's find on #245 (UI-W17, WCAG 2.4.3): while the focus is inside a hovered peek, the pointer leaving doesn't close it, and when the focus
    // leaves too, it closes. Tab goes from the peek's first key to its second, so the focus moves inside it as well
    for (const [at, id, wait] of [['truss', 'sweep', 1500], ['analysis', 'view', 900]]) {
      peeked = await peek(at, id); await u.waitForTimeout(150);
      const now = () => u.evaluate(w => { const W = document.getElementById('win-' + w), a = document.activeElement; return { peek: W.classList.contains('peek'), in: W.contains(a), on: a.tagName + (a.id ? '#' + a.id : '') }; }, id);
      await u.evaluate(w => [...document.querySelectorAll(`#win-${w} button`)].find(k => k.getClientRects().length && !k.disabled).focus({ preventScroll: true }), id);
      await u.mouse.move(683, 300); await u.waitForTimeout(wait); const held = await now();
      await u.keyboard.press('Tab'); await u.waitForTimeout(wait); const moved = await now();
      check(`#245 ${at}: with the focus inside the peek of ${id}, it stays when the pointer leaves, and the focus stays in it`, peeked && held.peek && held.in && moved.peek && moved.in, JSON.stringify({ held, moved }));
      await u.focus('#dockBtn'); await u.waitForTimeout(wait); const left = await now();
      check(`#245 ${at}: the peek of ${id} closes once the focus has left it too, and the focus stays where it went`, held.peek && !left.peek && left.on === 'BUTTON#dockBtn' && await st(u, id) === 'T', JSON.stringify(left));
    }
    // UIE-50 (TE-B-2280; UI-W9): pointing at another tab closes the first peek at once; one with the focus inside it stays (UI-W17)
    {
      const peeks = () => u.evaluate(() => [...document.querySelectorAll('.s-pan.peek')].map(e => e.dataset.win).sort().join());
      const to = async id => { await u.hover(`.tabE[data-tab="${id}"]`); await u.waitForFunction(w => document.getElementById('win-' + w).classList.contains('peek'), id, { timeout: 5000 }).catch(() => {}); return peeks(); };
      const was = await u.evaluate(() => ['truss', 'analysis'].map(x => { __shell.go(x); const i = __shell.state.w[x].inputs; __shell.setState('inputs', 'T'); return [x, i, __shell.state.w[x].drawing]; }));
      for (const [at, id] of [['truss', 'sweep'], ['analysis', 'view']]) {
        peeked = await peek(at, id); const both = await to('inputs');
        check(`#245 ${at}: from the ${id} tab straight to the Inputs tab, only Inputs' peek shows`, peeked && both === 'inputs', both);
      }
      await u.mouse.move(683, 300); await u.waitForTimeout(700); peeked = await peek('truss', 'sweep');
      await u.evaluate(() => [...document.querySelectorAll('#win-sweep button')].find(k => k.getClientRects().length && !k.disabled).focus({ preventScroll: true }));
      const kept = await to('inputs'), inside = await u.evaluate(() => document.getElementById('win-sweep').contains(document.activeElement));
      check('#245 truss: with the focus inside the peek of sweep, it stays when the Inputs tab is pointed at, and so does the focus', peeked && kept === 'inputs,sweep' && inside, JSON.stringify({ kept, inside }));
      // the first of Analysis' tabs is the chart, the one with a Chart key; the tab picked above comes back afterwards
      const pick = t => u.evaluate(t => { const q = [...document.querySelectorAll('#trackTabs [role="tab"]')], on = q.find(e => e.getAttribute('aria-selected') === 'true').dataset.t; (t ? q.find(e => e.dataset.t === t) : q[0]).click(); return on; }, t);
      await u.evaluate(() => { document.activeElement.blur(); __shell.go('analysis'); }); const tab = await pick(); await u.evaluate(() => __shell.setState('drawing', 'T')); await u.waitForTimeout(1300);
      peeked = await peek('analysis', 'view'); const d = await rect(u, '.tabE[data-tab="drawing"]');
      await u.mouse.move((d.l + d.r) / 2, (d.t + d.b) / 2); await u.waitForTimeout(150);   // not hover(): that follows a tab that moves away
      check('#245 analysis: from the View options tab to the Drawing tab, that tab stays under the pointer', peeked && await u.evaluate(() => document.querySelector('.tabE[data-tab="drawing"]').matches(':hover')));
      // UIE-51 (TE-B-2291; UI-W9, UI-W17): that peek moves no other tab, so the first closes at once and the second stays under a still pointer
      await u.mouse.move(683, 300); await u.waitForTimeout(700); const d0 = await rect(u, '.tabE[data-tab="drawing"]');
      peeked = await peek('analysis', 'view'); await u.waitForTimeout(150); const d1 = await rect(u, '.tabE[data-tab="drawing"]');
      check('#245 analysis: the hovered peek of View options leaves the Drawing tab where it was', peeked && d0.w > 0 && d1.t === d0.t && d1.l === d0.l, JSON.stringify({ d0, d1 }));
      await u.mouse.move((d1.l + d1.r) / 2, (d1.t + d1.b) / 2); await u.waitForFunction(() => document.getElementById('win-drawing').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); const on = await peeks(); await u.waitForTimeout(1200); const later = await peeks();
      check("#245 analysis: from the View options tab to the Drawing tab only Drawing's peek shows, and it stays", on === 'drawing' && later === 'drawing', JSON.stringify({ on, later }));
      // with the Drawing window open it lies over it, on a solid ground, and that window stays too
      await u.mouse.move(683, 300); await u.evaluate(() => __shell.setState('drawing', 'W')); await u.waitForTimeout(700); const w0 = await rect(u, '#win-drawing');
      peeked = await peek('analysis', 'view'); await u.waitForTimeout(150);
      const g = await u.evaluate(() => { const c = getComputedStyle(document.getElementById('win-view')); return { op: c.opacity, bg: c.backgroundColor }; }), w1 = await rect(u, '#win-drawing');
      check('#245 analysis: the hovered peek of View options leaves the open Drawing window where it was, on a solid ground', peeked && w0.w > 0 && w1.t === w0.t && w1.h === w0.h && g.op === '1' && !/rgba|\/ 0/.test(g.bg), JSON.stringify({ w0, w1, g }));
      await u.mouse.move(683, 300); await u.evaluate(() => __shell.setState('drawing', 'T'));
      // where it may lie over its own tab (UIE-49, below) it still keeps off the Drawing tab
      await u.setViewportSize({ width: 390, height: 844 }); await u.mouse.move(200, 500); await u.evaluate(() => { __shell.setState('inputs', 'W'); __shell.setState('view', 'T'); }); await u.waitForTimeout(1300);
      await u.hover('.tabE[data-tab="view"]'); await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150);
      const vw = await rect(u, '#win-view'), dt = await rect(u, '.tabE[data-tab="drawing"]');
      check('#245 390x844 analysis, Inputs in words: the peek of View options ends left of the Drawing tab, inside the page', await u.evaluate(() => document.getElementById('win-view').classList.contains('peek')) && dt.w > 0 && vw.b > dt.t && vw.r <= dt.l && vw.l >= 0, JSON.stringify({ vw, dt }));
      await u.mouse.move(200, 500); await u.setViewportSize({ width: 1366, height: 768 }); await u.waitForTimeout(700);
      // UIE-52 (TE-B-2297; UI-W17, ART-K2): nor does it move the Design history list, which it lies over on a solid ground. At 1024 x 600 the list
      // had two boxes to choose from, and the peek counted for both; the narrow one is taken only where three rows don't show in the wide one, so
      // the small view is open and the list gets copies of its first row, taken out again after
      const pip = await u.evaluate(() => { const q = __shell.state.w.analysis.pip; ['inputs', 'drawing'].forEach(w => __shell.setState(w, 'T')); __shell.setState('pip', 'W'); return q; }); await pick('hist');
      for (const [w, h] of [[1366, 768], [1024, 600]]) {
        await u.mouse.move(200, 500); await u.setViewportSize({ width: w, height: h }); await u.waitForTimeout(700);
        await u.evaluate(() => { const B = document.querySelector('#histTbl tbody'); for (let i = 0; i < 4; i++) { const c = B.rows[0].cloneNode(true); c.className = 'copy52'; c.querySelectorAll('input').forEach(e => e.remove()); B.append(c); } __shell.layout(); __shell.layout(); });
        await u.waitForTimeout(300);
        const list = '#fsFill > [data-panel="hist"]', h0 = await rect(u, list);
        await u.hover('.tabE[data-tab="view"]'); await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150);
        const h1 = await rect(u, list), v = await rect(u, '#win-view'), g = await u.evaluate(() => { const W = document.getElementById('win-view'), c = getComputedStyle(W); return { peek: W.classList.contains('peek'), op: c.opacity, bg: c.backgroundColor, rows: document.querySelectorAll('#histTbl tbody tr').length }; });
        await u.evaluate(() => document.querySelectorAll('.copy52').forEach(e => e.remove()));
        check(`#245 ${w}x${h} analysis: the hovered peek of View options leaves the Design history list where it was`, g.peek && g.rows > 4 && h0.w > 0 && ['l', 't', 'r', 'b'].every(k => h1[k] === h0[k]), JSON.stringify({ rows: g.rows, h0, h1 }));
        check(`#245 ${w}x${h} analysis: over the Design history list that peek has a solid ground`, g.peek && v.b > h1.t && v.t < h1.b && v.l < h1.r && v.r > h1.l && g.op === '1' && !/rgba|\/ 0/.test(g.bg), JSON.stringify({ v, h1, g }));
      }
      // UIE-53 (TE-B-2301, #1080; UI-W17, ART-K2): nor do the hovered peeks of the folded Sweep bar and small view, which shortened it from below
      const sweep = await u.evaluate(() => { const q = __shell.state.w.analysis.sweep; ['sweep', 'pip'].forEach(w => __shell.setState(w, 'T')); return q; });
      for (const [w, h] of [[1366, 768], [1024, 600]]) for (const [id, name] of [['sweep', 'the Sweep bar'], ['pip', 'the small view']]) {
        await u.mouse.move(200, 300); await u.setViewportSize({ width: w, height: h }); await u.waitForTimeout(1300);
        await u.evaluate(() => { const B = document.querySelector('#histTbl tbody'); for (let i = 0; i < 24; i++) { const c = B.rows[0].cloneNode(true); c.className = 'copy53'; c.querySelectorAll('input').forEach(e => e.remove()); B.append(c); } __shell.layout(); __shell.layout(); });
        await u.waitForTimeout(300);
        const list = '#fsFill > [data-panel="hist"]', h0 = await rect(u, list);
        await u.hover(`.tabE[data-tab="${id}"]`); await u.waitForFunction(id => document.getElementById('win-' + id).classList.contains('peek'), id, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150);
        const h1 = await rect(u, list), v = await rect(u, '#win-' + id), g = await u.evaluate(id => { const W = document.getElementById('win-' + id), c = getComputedStyle(W); return { peek: W.classList.contains('peek'), op: c.opacity, bg: c.backgroundColor, rows: document.querySelectorAll('#histTbl tbody tr').length }; }, id);
        await u.evaluate(() => document.querySelectorAll('.copy53').forEach(e => e.remove()));
        check(`#1080 ${w}x${h} analysis: the hovered peek of ${name} leaves the Design history list where it was`, g.peek && g.rows > 4 && h0.w > 0 && ['l', 't', 'r', 'b'].every(k => h1[k] === h0[k]), JSON.stringify({ rows: g.rows, h0, h1 }));
        check(`#1080 ${w}x${h} analysis: over the Design history list the peek of ${name} has a solid ground`, g.peek && v.b > h1.t && v.t < h1.b && v.l < h1.r && v.r > h1.l && g.op === '1' && !/rgba|\/ 0/.test(g.bg), JSON.stringify({ v, h1, g }));
      }
      // UIE-55 (TE-B-2309, #1084; UI-W17, ART-K2): nor does the Sweep bar's hovered peek move the open small view, which it lies over on a solid
      // ground. On a narrow page the small view stands on the open bar, and it took the peek for that; in Truss as in Analysis
      await u.mouse.move(200, 300); await u.waitForTimeout(1300); await u.setViewportSize({ width: 1366, height: 768 });
      const was55 = await u.evaluate(() => { const q = ['inputs', 'drawing', 'sweep', 'pip'].map(w => [w, __shell.state.w.truss[w]]); for (const x of ['truss', 'analysis']) { __shell.go(x); ['drawing', 'sweep'].forEach(w => __shell.setState(w, 'T')); ['inputs', 'pip'].forEach(w => __shell.setState(w, 'W')); } return q; });
      for (const [w, h] of [[768, 1024], [1024, 600]]) for (const at of ['truss', 'analysis']) {
        const hist = at === 'analysis', list = '#fsFill > [data-panel="hist"]';
        await u.mouse.move(w / 2, 300); await u.setViewportSize({ width: w, height: h }); await u.evaluate(x => __shell.go(x), at); await u.waitForTimeout(1300);
        if (hist) await u.evaluate(() => { const B = document.querySelector('#histTbl tbody'); for (let i = 0; i < 24; i++) { const c = B.rows[0].cloneNode(true); c.className = 'copy55'; c.querySelectorAll('input').forEach(e => e.remove()); B.append(c); } __shell.layout(); __shell.layout(); });
        await u.waitForTimeout(300);
        const p0 = await rect(u, '#win-pip'), h0 = hist && await rect(u, list);
        await u.hover('.tabE[data-tab="sweep"]'); await u.waitForFunction(() => document.getElementById('win-sweep').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150);
        const p1 = await rect(u, '#win-pip'), h1 = hist && await rect(u, list), v = await rect(u, '#win-sweep'), g = await u.evaluate(() => { const W = document.getElementById('win-sweep'), c = getComputedStyle(W); return { peek: W.classList.contains('peek'), op: c.opacity, bg: c.backgroundColor }; });
        await u.evaluate(() => document.querySelectorAll('.copy55').forEach(e => e.remove()));
        const same = (a, b) => a.w > 0 && ['l', 't', 'r', 'b'].every(k => a[k] === b[k]);
        check(`#1084 ${w}x${h} ${at}: the hovered peek of the Sweep bar leaves the open small view${hist ? ' and the Design history list' : ''} where it was`, g.peek && same(p0, p1) && (!hist || same(h0, h1)), JSON.stringify({ p0, p1, h0, h1 }));
        check(`#1084 ${w}x${h} ${at}: over the open small view that peek has a solid ground`, g.peek && v.b > p1.t && v.t < p1.b && v.l < p1.r && v.r > p1.l && g.op === '1' && !/rgba|\/ 0/.test(g.bg), JSON.stringify({ v, p1, g }));
      }
      // the small view as icons carries words too (the Graphics Designer's MUST on #1104): in Wireframe at 360 x 844 the peek shows
      // its icons, whose size no font changes, and reaches it (at 768 x 1024 its words did so only with some fonts: CI's are wider)
      await u.mouse.move(180, 250); await u.setViewportSize({ width: 360, height: 844 });
      const look55 = await u.evaluate(() => { const t = document.getElementById('stage').dataset.theme; __shell.applyTheme('wireframe'); for (const x of ['truss', 'analysis']) { __shell.go(x); __shell.setState('pip', 'I'); } return t; });
      for (const at of ['truss', 'analysis']) {
        await u.mouse.move(180, 250); await u.evaluate(x => __shell.go(x), at); await u.waitForTimeout(1300); const p0 = await rect(u, '#win-pip');
        await u.hover('.tabE[data-tab="sweep"]'); await u.waitForFunction(() => document.getElementById('win-sweep').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150);
        const p1 = await rect(u, '#win-pip'), v = await rect(u, '#win-sweep'), g = await u.evaluate(() => { const W = document.getElementById('win-sweep'), c = getComputedStyle(W); return { peek: W.classList.contains('peek'), op: c.opacity, bg: c.backgroundColor }; });
        check(`#1084 360x844 ${at}, Wireframe: the hovered peek of the Sweep bar leaves the small view as icons where it was, and has a solid ground over it`, g.peek && p0.w > 0 && ['l', 't', 'r', 'b'].every(k => p1[k] === p0[k]) && v.b > p1.t && v.t < p1.b && v.l < p1.r && v.r > p1.l && g.op === '1' && !/rgba|\/ 0/.test(g.bg), JSON.stringify({ p0, p1, v, g }));
      }
      await u.evaluate(t => __shell.applyTheme(t), look55);
      await u.mouse.move(180, 250); await u.setViewportSize({ width: 1366, height: 768 }); await u.waitForTimeout(1300);
      await u.evaluate(q => { __shell.go('truss'); q.forEach(([w, s]) => __shell.setState(w, s)); __shell.go('analysis'); }, was55);
      await u.mouse.move(200, 300); await u.waitForTimeout(1300); await u.evaluate(q => __shell.setState('sweep', q), sweep);
      await u.evaluate(q => __shell.setState('pip', q), pip);
      await u.mouse.move(200, 500); await u.setViewportSize({ width: 1366, height: 768 }); await u.waitForTimeout(700);
      await u.mouse.move(683, 300); await pick(tab); await u.evaluate(w => w.reverse().forEach(([x, i, d]) => { __shell.go(x); __shell.setState('inputs', i); __shell.setState('drawing', d); }), was); await u.waitForTimeout(700);
    }
    // UIE-58 (TE-B-2336, #1099; UI-W9, UI-W17, WCAG 1.4.13): on these two pages the Chart key's tab lies on the straight way from the View options tab
    // to its peek. Only crossing it closes nothing; resting on it still leaves its own peek alone
    {
      const were = await u.evaluate(() => { const w = __shell.state.w.analysis, q = ['inputs', 'view', 'drawing', 'sweep', 'pip'].map(x => [x, w[x]]); __shell.go('analysis'); const ts = [...document.querySelectorAll('#trackTabs [role="tab"]')], on = ts.find(e => e.getAttribute('aria-selected') === 'true').dataset.t; ts[0].click(); q.forEach(([x]) => __shell.setState(x, x === 'inputs' ? 'W' : 'T')); return { q, on }; });
      const mid = r => [(r.l + r.r) / 2, (r.t + r.b) / 2], peeks = () => u.evaluate(() => [...document.querySelectorAll('.s-pan.peek')].map(e => e.dataset.win).sort().join());
      // at 360 x 560 the Chart key is a tab for want of room (#1151), and in Notebook + Calculator that tab stands upright, off the line: so in Wireframe,
      // where it lies flat. Between two tries the pointer waits on the page's own ground, in no window, peek or tab, until no peek is left
      const look58 = await u.evaluate(() => document.getElementById('stage').dataset.theme);
      const away = async () => { const at = await u.evaluate(() => { for (let y = 60; y < innerHeight - 20; y += 20) for (let x = 20; x < innerWidth - 20; x += 20) if (!document.elementFromPoint(x, y)?.closest('.s-pan, .tabE, button, input, select, a, [role="tab"]')) return [x, y]; return [1, 1]; });
        await u.mouse.move(...at); await u.waitForFunction(() => !document.querySelector('.s-pan.peek'), null, { timeout: 5000 }).catch(() => {}); };
      await u.evaluate(() => { window.__over = 0; document.querySelector('.tabE[data-tab="drawing"]').addEventListener('mouseenter', () => window.__over++); });
      for (const [w, h] of [[360, 560], [320, 640]]) {
        await u.evaluate(t => __shell.applyTheme(t), w === 360 ? 'wireframe' : look58);
        const start = async () => { await away(); await u.setViewportSize({ width: w, height: h }); await u.waitForTimeout(1300); const t = mid(await rect(u, '.tabE[data-tab="view"]')); await u.mouse.move(...t);
          await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150); await u.evaluate(() => { window.__over = 0; }); return t; };
        for (const ms of [300, 1000]) {
          const t = await start(), had = await peeks(), to = mid(await rect(u, '#win-view')), n = Math.round(ms / 20), t0 = Date.now();
          for (let i = 1; i <= n; i++) { await u.mouse.move(t[0] + (to[0] - t[0]) * i / n, t[1] + (to[1] - t[1]) * i / n); const d = t0 + ms * i / n - Date.now(); if (d > 0) await u.waitForTimeout(d); }
          const took = Date.now() - t0; await u.waitForTimeout(1300); const over = await u.evaluate(() => window.__over), left = await peeks();
          check(`#1099 ${w}x${h} analysis: in a straight line over the Chart key's tab to the peek of View options, in about ${ms / 1000} s, the peek stays open`, had === 'view' && over > 0 && left === 'view', JSON.stringify({ had, over, left, took }));
        }
        await start(); const had = await peeks(); await u.mouse.move(...mid(await rect(u, '.tabE[data-tab="drawing"]'))); await u.waitForTimeout(1300); const left = await peeks();
        check(`#1099 ${w}x${h} analysis: resting on the Chart key's tab leaves only its own peek`, had === 'view' && left === 'drawing', JSON.stringify({ had, left }));
      }
      await u.evaluate(t => __shell.applyTheme(t), look58);
      // a press on the other tab closes the peek at once (QA's and the UI Designer's MUST on #1136): a quick click, before the 215 ms are over, and by
      // key. The window that opens has the focus, with nothing over it. A press on the peek's own tab still opens that window
      const clear = id => u.evaluate(id => { const W = document.getElementById('win-' + id), a = document.activeElement, r = W.getBoundingClientRect(), f = a.getBoundingClientRect(), on = (x, y) => W.contains(document.elementFromPoint(x, y)); let n = 0;
        for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) if (!on(r.left + r.width * i / 10, r.top + r.height * j / 10)) n++;
        return { state: W.dataset.state, focus: W.contains(a), key: on((f.left + f.right) / 2, (f.top + f.bottom) / 2), covered: n, peeks: [...document.querySelectorAll('.s-pan.peek')].map(e => e.dataset.win).join() }; }, id);
      // the Chart key opens as a window, or, where a window would show too little of it (#1151), as its own peek with the focus in it: no other peek either way
      const isClear = c => c.focus && c.key && c.covered === 0 && c.peeks === (c.state === 'T' ? 'drawing' : '');
      for (const [w, h] of [[360, 560], [320, 640]]) {
        const reset = () => u.evaluate(() => { ['view', 'drawing'].forEach(x => __shell.setState(x, 'T')); if (document.activeElement) document.activeElement.blur(); });
        const start = async () => { await reset(); await away(); await u.setViewportSize({ width: w, height: h }); await u.waitForTimeout(1300); await u.mouse.move(...mid(await rect(u, '.tabE[data-tab="view"]')));
          await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150); return peeks(); };
        for (const ms of [60, 120]) {
          const had = await start(); await u.mouse.move(...mid(await rect(u, '.tabE[data-tab="drawing"]'))); await u.waitForTimeout(ms); await u.mouse.down(); await u.mouse.up(); await u.waitForTimeout(700); const c = await clear('drawing');
          check(`#1136 ${w}x${h} analysis: a click on the Chart key's tab ${ms} ms after reaching it closes the peek of View options, and nothing lies over the Chart key`, had === 'view' && isClear(c), JSON.stringify({ had, c }));
        }
        for (const key of ['Enter', 'Space']) {
          const had = await start(); await u.evaluate(() => document.querySelector('.tabE[data-tab="drawing"]').focus({ preventScroll: true })); await u.keyboard.press(key); await u.waitForTimeout(700); const c = await clear('drawing');
          check(`#1136 ${w}x${h} analysis: ${key} on the Chart key's tab does the same while the pointer rests on the View options tab`, had === 'view' && isClear(c), JSON.stringify({ had, c }));
        }
        const had = await start(); await u.mouse.down(); await u.mouse.up(); await u.waitForTimeout(700); const c = await clear('view');
        check(`#1136 ${w}x${h} analysis: a click on the View options tab while its peek shows still opens View options`, had === 'view' && c.state !== 'T' && c.focus && c.key, JSON.stringify({ had, c }));
        await reset();
      }
      await u.mouse.move(100, 300); await u.setViewportSize({ width: 1366, height: 768 }); await u.waitForTimeout(1300);
      await u.evaluate(({ q, on }) => { q.forEach(([x, s]) => __shell.setState(x, s)); [...document.querySelectorAll('#trackTabs [role="tab"]')].find(e => e.dataset.t === on).click(); }, were); await u.waitForTimeout(300);
    }
    // UIE-49 (TE-B-2274; UI-W17): on a very narrow page with Inputs in words there is no room beside the tab: View options' peek keeps its width
    await u.setViewportSize({ width: 390, height: 844 });
    for (const inp of ['W', 'I']) {
      await u.mouse.move(200, 500); await u.evaluate(x => { __shell.go('analysis'); __shell.setState('inputs', x); __shell.setState('view', 'T'); }, inp); await u.waitForTimeout(700);
      await u.hover('.tabE[data-tab="view"]'); await u.waitForTimeout(500);
      const g = await u.evaluate(() => { const W = document.getElementById('win-view'), r = W.getBoundingClientRect(), t = document.querySelector('.tabE[data-tab="view"]').getBoundingClientRect(), ks = [...W.querySelectorAll('button')].filter(k => k.getClientRects().length);
        return { peek: W.classList.contains('peek'), w: Math.round(r.width), gap: t.left - r.right, inside: r.left >= 0 && r.right <= innerWidth, keys: ks.length, cut: ks.filter(k => { const q = k.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1 || k.scrollWidth > k.clientWidth + 1; }).length }; });
      if (inp === 'W') check('#245 390x844 analysis, Inputs in words: the peek of View options is 150 px wide or more, inside the page, with no key cut off', g.peek && g.w >= 150 && g.inside && g.keys > 0 && g.cut === 0, JSON.stringify(g));
      else check('#245 390x844 analysis, Inputs as icons: the peek of View options opens 7 to 9 px from its tab', g.peek && g.gap >= 7 && g.gap <= 9, JSON.stringify(g));
    }
    // RMA-148 (TE-B-2299, #1070; UI-W9, UI-A24): on that narrow page the peek ends inside the page too, and a wheel over it brings its last key, CSV, into sight
    { const was = await u.evaluate(() => { __shell.go('analysis'); const q = [...document.querySelectorAll('#trackTabs [role="tab"]')], on = q.find(e => e.getAttribute('aria-selected') === 'true').dataset.t; q[0].click(); return on; });
      for (const [w, h] of [[320, 640], [360, 740]]) {
        await u.setViewportSize({ width: w, height: h }); await u.mouse.move(150, h - 60); await u.evaluate(() => { __shell.setState('inputs', 'W'); __shell.setState('view', 'T'); }); await u.waitForTimeout(1300);
        await u.hover('.tabE[data-tab="view"]'); await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(300);
        const at = () => u.evaluate(() => { const W = document.getElementById('win-view'), r = W.getBoundingClientRect(), k = [...W.querySelectorAll('button')].find(e => e.textContent.trim() === 'CSV' && e.getClientRects().length), q = k && k.getBoundingClientRect();
          return { peek: W.classList.contains('peek'), t: r.top, b: r.bottom, l: r.left, r: r.right, page: innerHeight, csv: q ? [q.top, q.bottom] : null, csvIn: !!q && q.top >= r.top && q.bottom <= Math.min(r.bottom, innerHeight) && q.left >= r.left && q.right <= r.right }; });
        const g = await at();
        check(`#1070 ${w}x${h} analysis, Inputs in words: the peek of View options ends inside the page`, g.peek && g.b > g.t && g.b <= g.page, JSON.stringify(g));
        await u.mouse.move((g.l + g.r) / 2, (g.t + Math.min(g.b, g.page)) / 2, { steps: 5 });
        // each later layout() puts the window's scroll back to its top (on the base too, the open window as well), so the wheel turns again until one reading has all of it
        let z = null; for (let i = 0; i < 8 && !(z && z.peek && z.csvIn); i++) { await u.mouse.wheel(0, 2000); await u.waitForTimeout(250); z = await at(); }
        check(`#1070 ${w}x${h} analysis, Inputs in words: after a wheel over that peek CSV lies wholly inside it, and it is still open`, z.peek && z.csvIn && z.b <= z.page, JSON.stringify(z));
      }
      await u.mouse.move(200, 500); await u.evaluate(t => [...document.querySelectorAll('#trackTabs [role="tab"]')].find(e => e.dataset.t === t).click(), was); await u.waitForTimeout(500); }
    // RMA-151 (TE-B-2306, #1089, #1070; UI-A24, WCAG 2.4.11): Space on Move in the hovered peek opens the lower window with that key still in sight,
    // and the opened window keeps its scroll when the page is laid out again
    { const was = await u.evaluate(() => { __shell.go('analysis'); const q = [...document.querySelectorAll('#trackTabs [role="tab"]')], on = q.find(e => e.getAttribute('aria-selected') === 'true').dataset.t; q[0].click();
        return { on, pip: __shell.state.w.analysis.pip, drag: __dbg.S.tradeDrag }; });
      const at = () => u.evaluate(() => { const W = document.getElementById('win-view'), B = W.querySelector('.s-bd'), a = document.activeElement, q = a.getBoundingClientRect(), v = B.getBoundingClientRect();
        return { peek: W.classList.contains('peek'), state: W.dataset.state, key: a.textContent.trim(), at: Math.round(B.scrollTop), room: Math.round(v.height), end: B.scrollHeight - B.clientHeight, whole: B.contains(a) && q.height > 0 && q.top >= v.top - 1 && q.bottom <= v.bottom + 1 }; });
      for (const [w, h, pip] of [[1024, 600, 'W'], [360, 740, 'T']]) {
        await u.setViewportSize({ width: w, height: h }); await u.mouse.move(150, h - 60); await u.evaluate(p => { __shell.setState('inputs', 'W'); __shell.setState('pip', p); __shell.setState('view', 'T'); }, pip); await u.waitForTimeout(1300);
        await u.hover('.tabE[data-tab="view"]'); await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(300);
        await u.evaluate(() => [...document.querySelectorAll('#tradeDrag button')].find(e => e.textContent.trim() === 'Move').focus()); const g0 = await at();
        await u.keyboard.press('Space'); await u.waitForTimeout(600); const g = await at();
        check(`#1089 ${w}x${h} analysis: Space on Move in the hovered peek of View options opens the window with Move, which has the focus, wholly in sight`, g0.peek && g0.whole && g0.key === 'Move' && !g.peek && g.state === 'W' && g.key === 'Move' && g.whole, JSON.stringify({ g0, g }));
        // scrolled to its end by the person, then a resize event: the scroll stays
        await u.evaluate(() => { const B = document.querySelector('#win-view .s-bd'); B.scrollTop = B.scrollHeight; }); const s0 = await at();
        await u.evaluate(() => dispatchEvent(new Event('resize'))); await u.waitForTimeout(500); const s1 = await at();
        check(`#1070 ${w}x${h} analysis: the opened View options, scrolled to its end, keeps its scroll over a resize event`, s0.end > 0 && s0.at > 0 && Math.abs(s1.at - s0.at) <= 1, JSON.stringify({ s0, s1 }));
      }
      await u.mouse.move(200, 500); await u.evaluate(x => { document.querySelector(`#tradeDrag [data-v="${x.drag}"]`)?.click(); __shell.setState('view', 'T'); __shell.setState('pip', x.pip); [...document.querySelectorAll('#trackTabs [role="tab"]')].find(e => e.dataset.t === x.on).click(); }, was); await u.waitForTimeout(500); }
    // RMA-154 (TE-B-2316, #1088; UI-W16, UI-A24, WCAG 2.4.3): where the opened View options would have less than two whole rows of its keys beside the open
    // small view, the small view shows as its tab with its saved state still open. A press on either of the two tabs opens that one, with the focus in it.
    // The Chart key is folded: asked for in words on the narrow page it shows as a peek, which can move by 1 px on the next layout (on the base too)
    { const was = await u.evaluate(() => { const theme = document.getElementById('stage').dataset.theme; __shell.go('analysis'); const q = [...document.querySelectorAll('#trackTabs [role="tab"]')], on = q.find(e => e.getAttribute('aria-selected') === 'true').dataset.t; q[0].click();
        return { on, theme, w: { ...__shell.state.w.analysis } }; });
      const at = () => u.evaluate(() => { const V = document.getElementById('win-view'), B = V.querySelector('.s-bd'), v = B.getBoundingClientRect(), on = e => e.getClientRects().length > 0, a = document.activeElement, w = __shell.state.w.analysis, ends = [];
        for (const r of [...B.querySelectorAll('button, input, select')].map(k => k.getBoundingClientRect()).filter(r => r.width && r.height).sort((x, y) => x.top - y.top)) { const n = ends.length - 1; if (n >= 0 && r.top < ends[n] - 2) ends[n] = Math.max(ends[n], r.bottom); else ends.push(r.bottom); }
        return { view: on(V), pip: on(document.getElementById('win-pip')), whole: on(V) ? ends.filter(y => y + B.scrollTop <= v.bottom + 0.5).length : 0, saved: w.pip + w.view, foc: a.closest('.s-pan')?.dataset.win || a.dataset.tab || a.tagName,
          open: document.querySelector('.tabE[data-tab="pip"]').getAttribute('aria-expanded'), boxes: [...document.querySelectorAll('#stage .s-pan, #stage .tabE')].filter(on).map(e => { const r = e.getBoundingClientRect(); return [e.dataset.win || e.dataset.tab, r.left, r.top, r.right, r.bottom].map(x => +x ? Math.round(x) : x).join(' '); }).join(', ') }; });
      const press = async id => { await u.focus(`.tabE[data-tab="${id}"]`); await u.keyboard.press('Enter'); await u.waitForTimeout(350); return at(); };
      for (const look of ['wireframe', 'notebook-calc']) for (const [w, h] of [[320, 640], [768, 600], [1024, 600]]) {
        await u.setViewportSize({ width: w, height: h }); await u.mouse.move(150, h - 60);
        await u.evaluate(t => { __shell.applyTheme(t); for (const [k, v] of [['inputs', 'I'], ['drawing', 'T'], ['sweep', 'W'], ['pip', 'W'], ['view', 'W']]) __shell.setState(k, v); }, look); await u.waitForTimeout(700);
        const g = await at(), tag = `#1088 ${look} ${w}x${h} analysis`, aside = w < 400;   // at 768 x 600 two rows need about the 57 px there are (Wireframe), so the machine's fonts decide who stands aside
        check(`${tag}: the opened View options shows two whole rows of its keys or more, with the small view's saved state open`, g.view && g.whole >= 2 && g.saved === 'WW' && (!aside || (!g.pip && g.open === 'false')), JSON.stringify(g));
        await u.evaluate(() => __shell.layout()); const g2 = await at();
        check(`${tag}: a second layout changes nothing`, g2.boxes === g.boxes, JSON.stringify([g.boxes, g2.boxes]));
        if (g.pip) continue;   // both have room there
        const o = await press('pip');
        check(`${tag}: a press on the small view's tab opens it with the focus in it, and folds View options, saved`, o.pip && !o.view && o.saved === 'WT' && o.foc === 'pip' && o.open === 'true', JSON.stringify(o));
        const v = await press('view');
        check(`${tag}: a press on the View options tab turns it round, with the focus in it; the small view's saved state stays open`, v.view && !v.pip && v.saved === 'WW' && v.foc === 'view' && v.whole >= 2, JSON.stringify(v));
      }
      // Grow in its hovered peek opens it, as its tab does
      await u.setViewportSize({ width: 320, height: 640 }); await u.waitForTimeout(500); await u.evaluate(() => { __shell.setState('pip', 'W'); __shell.setState('view', 'W'); }); await u.waitForTimeout(400); await u.hover('.tabE[data-tab="pip"]'); await u.waitForFunction(() => document.getElementById('win-pip').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {});
      const pk = await at(); await u.click('#win-pip [data-step="grow"]', { timeout: 3000 }).catch(() => {}); await u.waitForTimeout(350); const gr = await at();
      check('#1088 320x640 analysis: Grow in the hovered peek of the small view that stands aside opens it and folds View options', pk.pip && pk.view && pk.saved === 'WW' && gr.pip && !gr.view && gr.saved === 'WT' && gr.foc === 'pip', JSON.stringify({ pk, gr }));
      // RMA-157 (TE-B-2328, #1088; UI-W16, UI-A24, WCAG 2.4.11): with the Sweep bar folded the small view's tab lies on its side 8 px above the Sweep tab, so
      // View options keeps its two rows; the same with the small view folded by hand. With Inputs in words its name may end in "…", never over Inputs
      const tabsAt = () => u.evaluate(() => { const q = s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return { on: r.width > 0, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, t = document.querySelector('.tabE[data-tab="pip"]');
        return { pip: q('.tabE[data-tab="pip"]'), sweep: q('.tabE[data-tab="sweep"]'), inputs: q('#win-inputs'), view: q('#win-view'), name: t.getAttribute('aria-label'), title: t.title, words: t.textContent.replace(/^\W+/, '') }; });
      await u.setViewportSize({ width: 320, height: 640 });
      for (const look of ['wireframe', 'notebook-calc', 'notebook-calc-calc']) for (const [pip, inp] of look === 'notebook-calc-calc' ? [['T', 'W']] : [['W', 'I'], ['T', 'I']]) {
        await u.mouse.move(100, 300); await u.evaluate(([t, pip, inp]) => { __shell.applyTheme(t); for (const [k, v] of [['inputs', inp], ['drawing', 'T'], ['sweep', 'T'], ['pip', pip], ['view', 'W']]) __shell.setState(k, v); }, [look, pip, inp]); await u.waitForTimeout(700);
        const g = await at(), t = await tabsAt(), tag = `#1088 ${look} 320x640 analysis, Sweep bar folded, Inputs ${inp === 'W' ? 'in words' : 'as icons'}, the small view ${pip === 'W' ? 'open' : 'folded by hand'}`;
        check(`${tag}: the opened View options shows two whole rows of its keys or more`, g.view && g.whole >= 2, JSON.stringify(g));
        check(`${tag}: the small view's tab is whole on the page, 8 px or more clear of the Sweep tab, and off Inputs and View options`, t.pip.on && t.sweep.on && t.pip.t >= 0 && t.pip.b <= 640 && t.sweep.t - t.pip.b >= 8 && t.pip.l >= t.inputs.r && t.view.b <= t.pip.t, JSON.stringify(t));
        if (inp === 'W') { check(`${tag}: the tab's spoken name and tooltip have the small view's whole name`, t.words.length > 3 && t.name.includes(t.words) && t.title.includes(t.words), JSON.stringify(t)); continue; }
        const x = (t.pip.l + t.pip.r) / 2, y = (t.pip.t + t.pip.b) / 2;
        await u.mouse.move(x, y, { steps: 4 }); await u.waitForFunction(() => document.getElementById('win-pip').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(300); const h = await at();
        const others = x => x.boxes.split(', ').filter(e => !/^pip /.test(e)).join(', '), tabOf = x => x.boxes.split(', ').filter(e => /^pip /.test(e)).pop();
        check(`${tag}: pointing at the small view's tab moves nothing`, h.pip && others(h) === others(g) && tabOf(h) === tabOf(g), JSON.stringify([g.boxes, h.boxes]));
        await u.mouse.click(x, y); await u.waitForTimeout(350); const c = await at();
        check(`${tag}: a click there, with its peek showing, opens the small view: the peek doesn't lie over its own tab`, c.pip && c.saved === 'WT', JSON.stringify([h.boxes, c]));
      }
      // RMA-158 (TE-B-2334, #1088, #962; UI-W16, UI-W17, WCAG 2.4.3, 2.4.11): with the Sweep bar as icons and no room for View options, the small view steps aside
      // only where the peek a press opens would lie over it; where it opens beside it, both stay in sight. A hovered peek moves nothing
      const over = () => u.evaluate(() => { const [a, b] = ['win-view', 'win-pip'].map(i => document.getElementById(i).getBoundingClientRect()); return a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; });
      for (const look of ['wireframe', 'notebook-calc']) {
        const set = async (w, h) => { await u.setViewportSize({ width: w, height: h }); await u.mouse.move(100, 300); await u.evaluate(t => { __shell.applyTheme(t); for (const [k, v] of [['inputs', 'I'], ['drawing', 'T'], ['sweep', 'I'], ['pip', 'W'], ['view', 'T']]) __shell.setState(k, v); }, look); await u.waitForTimeout(500); };
        const tag = `#1088 ${look} analysis, Sweep bar as icons`;
        await set(320, 640); const g = await press('view'), go = await over();
        check(`${tag}, 320x640: View options opened with Enter shows two whole rows of its keys or more, off the small view, with the focus in it`, g.view && g.whole >= 2 && !go && g.foc === 'view' && g.saved === 'WW', JSON.stringify({ g, go }));
        await u.setViewportSize({ width: 320, height: 641 }); await u.waitForTimeout(500); const n = await at(), no = await over();
        check(`${tag}: a page 1 px taller leaves View options open, off the small view, with the focus in it`, n.view && n.whole >= 2 && !no && n.foc === 'view', JSON.stringify({ n, no }));
        await u.setViewportSize({ width: 320, height: 1000 }); await u.waitForTimeout(500); const t = await at();
        check(`${tag}: on a taller page the small view is back beside View options, and the focus is where it was`, t.view && t.pip && t.foc === 'view', JSON.stringify(t));
        await u.setViewportSize({ width: 320, height: 640 }); await u.waitForTimeout(500); const r = await at();
        if (!r.view) {   // at rest as its tab there, in the looks with no room at all for it
          await u.hover('.tabE[data-tab="view"]'); await u.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(300); const h = await at();
          check(`${tag}, 320x640: pointing at the View options tab only peeks: the small view stays`, r.pip && h.view && h.pip && h.saved === 'WW', JSON.stringify([r, h])); }
        await set(844, 390); const w = await press('view'), wo = await over();
        check(`${tag}, 844x390: View options opened with Enter and the small view are both in sight, neither over the other`, w.view && w.pip && !wo && w.whole >= 2, JSON.stringify({ w, wo }));
        await u.evaluate(() => document.querySelector('#win-pip .s-ph [data-step="shrink"]').focus()); await u.setViewportSize({ width: 320, height: 640 }); await u.waitForTimeout(500); const f = await at();
        check(`${tag}: turned to 320x640 with the focus in the small view, the focus stays with it, in the window or on its tab, never on <body>`, f.foc === 'pip' && !(await over()), JSON.stringify(f));
      }
      // RMA-159 (TE-B-2338, #1098; UI-W16, UI-W17, WCAG 2.4.3, 2.4.11): on a short, narrow page with the other windows folded, no edge tab lies over the view control,
      // Inputs or another tab: Inputs in words shows as its icons there, its saved state stays words, and the words asked for open clear of every tab
      const edge = pl => u.evaluate(pl => { const on = e => e.getClientRects().length > 0, box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        const T = [...document.querySelectorAll('.tabE')].filter(on), I = document.getElementById('win-inputs'), pads = [...document.querySelectorAll('.navpad')].filter(on), keys = pads.flatMap(p => [...p.querySelectorAll('[data-d]')]), over = [], a = document.activeElement;
        T.forEach((t, i) => { const b = box(t); if (pads.some(p => hit(b, box(p)))) over.push(t.dataset.tab + ' over the view control'); if (on(I) && hit(b, box(I))) over.push(t.dataset.tab + ' over Inputs'); T.slice(i + 1).forEach(q => { if (hit(b, box(q))) over.push(t.dataset.tab + ' over ' + q.dataset.tab); }); });
        return { over, tabs: T.length, keys: keys.length, lost: keys.filter(k => { const r = box(k), e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !e || !k.contains(e); }).map(k => k.dataset.d), inputs: I.dataset.state, peek: I.classList.contains('peek'), saved: __shell.state.w[pl].inputs, foc: a.closest('.s-pan')?.dataset.win || a.dataset.tab || a.tagName,
          boxes: [...T, ...document.querySelectorAll('#stage .s-pan')].filter(on).map(e => { const r = box(e); return [e.dataset.tab || e.dataset.win, r.left, r.top, r.right, r.bottom].map(x => +x ? Math.round(x) : x).join(' '); }).join(', ') }; }, pl);
      // after a new page size the results card takes a moment to find its place, and the tabs under it move with it: read once two readings agree
      const still = async pl => { let g = await edge(pl); for (let i = 0; i < 20; i++) { await u.waitForTimeout(250); const n = await edge(pl); if (n.boxes === g.boxes) return n; g = n; } return g; };
      const truss0 = await u.evaluate(() => ({ ...__shell.state.w.truss }));
      for (const look of ['wireframe', 'notebook-calc']) for (const pl of ['truss', 'analysis']) for (const [w, h] of [[480, 320], [390, 400], [360, 440], [360, 520]]) for (const inp of ['W', 'I']) {
        await u.setViewportSize({ width: w, height: h }); await u.mouse.move(w / 2, 90);
        await u.evaluate(([t, pl, inp]) => { __shell.applyTheme(t); __shell.go(pl); for (const [k, v] of [['inputs', inp], ['drawing', 'T'], ['sweep', 'T'], ['pip', 'T'], ['view', 'T']]) __shell.setState(k, v); }, [look, pl, inp]); await u.waitForTimeout(250);
        const g = await still(pl), tag = `#1098 ${look} ${w}x${h} ${pl}, Inputs ${inp === 'W' ? 'in words' : 'as icons'}`;
        check(`${tag}: no edge tab lies over the view control, Inputs or another tab, each key of the view control gets its own click, and the saved state stays`, g.tabs >= 3 && g.keys === 7 && !g.over.length && !g.lost.length && g.saved === inp, JSON.stringify(g));
        if (inp === 'I' || h > 400) continue;
        await u.evaluate(() => __shell.layout()); const g2 = await edge(pl);
        check(`${tag}: a second layout changes nothing`, g2.boxes === g.boxes, JSON.stringify([g.boxes, g2.boxes]));
        await u.focus('#win-inputs [data-step="grow"]'); await u.keyboard.press('Enter'); const p = await still(pl);
        await u.keyboard.press('Escape'); const e = await still(pl);
        check(`${tag}: Enter on › opens the words clear of every tab, Esc gives the icons back, with the focus in Inputs both times`, p.inputs === 'W' && p.peek && !p.over.length && p.foc === 'inputs' && e.inputs === 'I' && !e.peek && e.foc === 'inputs' && e.saved === 'W', JSON.stringify({ p, e }));
      }
      await u.setViewportSize({ width: 360, height: 900 }); await u.evaluate(() => { __shell.go('truss'); __shell.setState('inputs', 'W'); }); await u.waitForTimeout(250); const tall = await still('truss');
      check('#1098 360x900 truss: on a taller page Inputs is in words again', tall.inputs === 'W' && !tall.peek && !tall.over.length, JSON.stringify(tall));
      await u.evaluate(x => { __shell.go('truss'); for (const k of ['inputs', 'drawing', 'sweep', 'pip']) __shell.setState(k, x[k]); __shell.go('analysis'); }, truss0);
      await u.mouse.move(200, 500); await u.evaluate(x => { __shell.applyTheme(x.theme); for (const k of ['inputs', 'drawing', 'sweep', 'pip', 'view']) __shell.setState(k, x.w[k]); [...document.querySelectorAll('#trackTabs [role="tab"]')].find(e => e.dataset.t === x.on).click(); }, was); await u.waitForTimeout(500); }
    // QA on #1059 (UI-W15, WCAG 2.4.7): no key in the hovered Sweep peek is cut off, so Tab stops only on keys in sight: the words at their whole
    // width where they have the room, else the icons; closed again, the bar is its folded tab as before
    for (const [w, h, as] of [[390, 844, 'I'], [560, 900, 'I'], [1024, 600, 'T'], [1366, 768, 'T']]) {
      await u.setViewportSize({ width: w, height: h }); await u.evaluate(() => { __shell.go('truss'); __shell.setState('inputs', 'I'); });
      peeked = await peek('truss', 'sweep'); await u.waitForTimeout(150);
      await u.evaluate(() => [...document.querySelectorAll('#win-sweep button')].find(k => k.getClientRects().length && !k.disabled).focus({ preventScroll: true }));
      const seen = []; let n = 0;
      for (; n < 12; n++) {
        const k = await u.evaluate(() => { const a = document.activeElement, W = document.getElementById('win-sweep'); if (!W.contains(a)) return null;
          const r = a.getBoundingClientRect(); return { key: a.id || a.dataset.ic || a.dataset.step || a.tagName, hit: [r.left + 2, r.right - 2].every(x => a.contains(document.elementFromPoint(x, (r.top + r.bottom) / 2))) }; });
        if (!k) break; seen.push(k); await u.keyboard.press('Tab');
      }
      const g = await u.evaluate(() => { const W = document.getElementById('win-sweep'); return { as: W.dataset.state, inside: W.getBoundingClientRect().right <= innerWidth }; });
      check(`#245 ${w}x${h}: every key Tab stops on in the hovered Sweep peek is in sight, as ${as === 'I' ? 'icons' : 'words'}`, peeked && n < 12 && seen.length > 1 && seen.every(k => k.hit) && g.as === as && g.inside, JSON.stringify({ ...g, seen }));
      await u.focus('#dockBtn'); await u.mouse.move(683, 300); await u.waitForTimeout(1500);
      const z = await u.evaluate(() => { const W = document.getElementById('win-sweep'), t = document.querySelector('.tabE[data-tab="sweep"]'); return { peek: W.classList.contains('peek'), as: W.dataset.state, fit: W.dataset.fit || '', shown: W.getClientRects().length > 0, tab: t.getClientRects().length > 0 }; });
      check(`#245 ${w}x${h}: closed again, the Sweep bar is its folded tab`, !z.peek && z.as === 'T' && !z.fit && !z.shown && z.tab, JSON.stringify(z));
    }
    // TE-B-2287 (UI-W15): after ⋯, words that don't fit in one line take two, Run sweep's and Sweep settings', with no key cut off; where one line
    // fits nothing changes
    for (const [w, two] of [[320, true], [390, true], [430, true], [1366, false]]) {
      await u.mouse.move(200, 300); await u.setViewportSize({ width: w, height: 844 }); await u.evaluate(() => { __shell.go('truss'); __shell.setState('inputs', 'I'); __shell.setState('sweep', 'T'); __shell.setState('sweep', 'W'); }); await u.waitForTimeout(300);
      if (two) { await u.click('#win-sweep .s-icons [data-ic="grow"]'); await u.waitForTimeout(300); }
      const g = await u.evaluate(() => { const W = document.getElementById('win-sweep'), mid = k => { const q = k.getBoundingClientRect(); return (q.top + q.bottom) / 2; }, at = q => mid(W.querySelector(q)), r = W.getBoundingClientRect();
        const ks = [...W.querySelectorAll('.s-line1 button')].filter(k => k.getClientRects().length);
        return { as: W.dataset.state, inside: r.left >= 0 && r.right <= innerWidth, on: document.activeElement.id, keys: ks.length, cut: ks.filter(k => { const q = k.getBoundingClientRect(); return ![q.left + 2, q.right - 2].every(x => k.contains(document.elementFromPoint(x, mid(k)))); }).map(k => k.id || k.dataset.step),
          first: Math.abs(at('#sweepSheetBtn') - at('#runSweep')) < 6, last: Math.abs(at('[data-step="shrink"]') - at('#sweepMore')) < 6, down: at('#sweepMore') - at('#runSweep') }; });
      check(`#245 ${w}x844: the Sweep bar's words ${two ? 'after ⋯ are two lines' : 'are one line'}, with no key cut off`, g.as === 'W' && g.inside && g.keys === 4 && !g.cut.length && g.first && g.last && (two ? g.down > 20 && g.on === 'sweepMore' : Math.abs(g.down) < 6), JSON.stringify(g));
    }
    // QA and the UI Designer on #1065 (UI-K4): while a sweep started from the keyboard runs, the focus is on the count line, and its ring is in sight in two lines too
    { await u.setViewportSize({ width: 390, height: 844 }); await u.evaluate(() => { __shell.setState('inputs', 'I'); __shell.setState('sweep', 'T'); __shell.setState('sweep', 'W'); }); await u.waitForTimeout(300);
      await u.click('#win-sweep .s-icons [data-ic="grow"]'); await u.waitForTimeout(300);
      const at = () => u.evaluate(() => { const W = document.getElementById('win-sweep'), c = document.getElementById('sweepCount'), r = c.getBoundingClientRect(), q = W.getBoundingClientRect(), s = getComputedStyle(c);
        return { two: W.dataset.two, on: document.activeElement.id, ring: c.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 3, clip: s.clipPath, w: Math.round(r.width), h: Math.round(r.height), top: c.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), inside: r.left >= q.left && r.right <= q.right && r.top >= q.top && r.bottom <= q.bottom, bar: Math.round(q.height) }; });
      const was = await at(); await u.focus('#runSweep'); await u.keyboard.press('Enter'); await u.waitForFunction(() => document.activeElement.id === 'sweepCount', null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(150);
      const g = await at(); await u.waitForFunction(() => document.activeElement.id === 'runSweep', null, { timeout: 60000 }).catch(() => {}); const end = await at();
      check('#245 390x844: a sweep started from the keyboard shows the count line and its focus ring in the two-line bar, then the focus goes back to Run sweep', was.two === '1' && g.two === '1' && g.on === 'sweepCount' && g.ring && g.clip === 'none' && g.w > 10 && g.h > 10 && g.top && g.inside && g.bar === was.bar && end.on === 'runSweep' && end.two === '1', JSON.stringify({ was, g, end })); }
    await u.setViewportSize({ width: 1366, height: 768 }); await u.evaluate(() => { __shell.setState('inputs', 'W'); __shell.go('truss'); }); await u.waitForTimeout(500);
    // where the Sweep bar's words fit only past its cap, or only with Inputs as icons, the click puts the bar where ⋯ does (UI-W15; the UI
    // Designer and the Architecture Lead on #1019)
    await u.setViewportSize({ width: 820, height: 1180 });
    const bar = () => u.evaluate(() => { const W = document.getElementById('win-sweep'), r = W.getBoundingClientRect(); return { as: W.dataset.state, peek: W.classList.contains('peek'), at: [r.left, r.top, r.width].map(Math.round).join(), inputs: __shell.state.w.truss.inputs }; });
    for (const inp of ['I', 'W']) {
      await u.mouse.move(683, 300); await u.evaluate(x => { __shell.go('truss'); __shell.setState('sweep', 'T'); __shell.setState('inputs', x); __shell.setState('sweep', 'W'); }, inp); await u.waitForTimeout(500);
      await u.click('#win-sweep .s-icons [data-ic="grow"]'); await u.waitForTimeout(500); const m = await bar();
      await u.evaluate(x => __shell.setState('inputs', x), inp); peeked = await peek('truss', 'sweep'); await u.mouse.down(); await u.mouse.up();
      const n = { ...await away('sweep'), ...await bar() };
      check(`#245 820x1180, Inputs ${inp === 'I' ? 'as icons' : 'in words'}: the clicked Sweep bar is no peek and stands where ⋯ puts it`, open(n) && n.as === 'W' && !m.peek && n.at === m.at && n.inputs === m.inputs, JSON.stringify({ n, more: m }));
    }
    // UIE-48: without the peek the tab keeps its own click: Enter gives the state that fits, the icons here, and Inputs stays
    for (const inp of ['I', 'W']) {
      await u.mouse.move(683, 300); await u.evaluate(x => { __shell.go('truss'); __shell.setState('inputs', x); __shell.setState('sweep', 'T'); }, inp); await u.waitForTimeout(700);
      await u.locator('.tabE[data-tab="sweep"]').focus(); await u.keyboard.press('Enter'); await u.waitForTimeout(500);
      const n = { ...await bar(), on: await u.evaluate(() => { const a = document.activeElement; return a.closest('#win-sweep') ? a.dataset.ic : a.tagName; }) };
      check(`#245 820x1180, Inputs ${inp === 'I' ? 'as icons' : 'in words'}: Enter on the folded Sweep tab, with no peek, gives its icons with the focus on ⋯, and Inputs stays`, n.as === 'I' && !n.peek && n.inputs === inp && n.on === 'grow', JSON.stringify(n));
    }
    check('#245: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #245 (UI-W9, WCAG 1.4.13): Esc closes a hovered peek of Sweep or View options with the pointer still ----------
  {
    const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u);
    for (const [at, id] of [['truss', 'sweep'], ['analysis', 'view']]) {
      const st = () => u.evaluate(id => { const a = document.activeElement; return { peek: document.getElementById('win-' + id).classList.contains('peek'), state: __shell.state.w[__shell.state.place][id], on: a.dataset.tab || a.id || a.tagName, menu: !document.getElementById('dockMenu').hidden }; }, id);
      const esc = async () => { await u.keyboard.press('Escape'); await u.waitForTimeout(500); return st(); };
      const peek = async () => { await u.mouse.move(683, 300); await u.waitForTimeout(500); await u.hover(`#stage [data-tab="${id}"]`); await u.waitForTimeout(500); return (await st()).peek; };
      await u.evaluate(([at, id]) => { __shell.go(at); __shell.setState(id, 'T'); document.getElementById('dockBtn').focus(); }, [at, id]); await u.waitForTimeout(500);
      const p1 = await peek(), z1 = await esc(), p2 = await peek();
      check(`#245 ${at}: Esc closes the hovered peek of ${id} under a still pointer, the focus stays, and the window stays folded`, p1 && !z1.peek && z1.on === 'dockBtn' && z1.state === 'T', JSON.stringify(z1));
      check(`#245 ${at}: pointing at the ${id} tab again opens the peek again`, p2);
      await u.evaluate(() => { document.getElementById('dockBtn').click(); document.getElementById('dockBtn').focus(); }); const m0 = await st(), m1 = await esc(), m2 = await esc();
      check(`#245 ${at}: with the menu open, the first Esc is the menu's and the next closes the peek of ${id}`, m0.peek && m0.menu && m1.peek && !m1.menu && !m2.peek, JSON.stringify([m0, m1, m2]));
      const p3 = await peek(); await u.evaluate(id => document.querySelector(`#win-${id} .s-ph [data-step="grow"]`).focus(), id); const z3 = await esc();
      check(`#245 ${at}: Esc from inside the peek of ${id} closes it, with the focus on its tab`, p3 && !z3.peek && z3.on === id, JSON.stringify(z3));
      if (id !== 'sweep') continue;
      // a number typed in Sweep settings but not entered: the first Esc gives the old one back, the next closes the peek (UI-W9, QA on #941)
      await u.evaluate(() => { __shell.setState('sweep', 'W'); document.getElementById('sweepMore').click(); __shell.setState('sweep', 'T'); }); const p4 = await peek();
      const box = u.locator('#bigCap'), was = await box.inputValue(); await box.focus(); await box.selectText(); await u.keyboard.type('7');
      const t0 = await box.inputValue(), t1 = await esc(), v1 = await box.inputValue(), t2 = await esc();
      check('#245 truss: Esc never enters a number typed in the peek of sweep: first the old one is back, then the peek closes', p4 && t0 === '7' && v1 === was && t1.peek && t1.on === 'bigCap' && !t2.peek && t2.on === 'sweep' && await box.inputValue() === was, JSON.stringify([was, t0, v1, t1, t2]));
      await u.evaluate(() => document.getElementById('sweepMore').click());
    }
    check('#245, Esc: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #1022 (BPD-94, TE-B-2256; UI-A24, WCAG 2.4.11): Truss 2D, the section of Inputs that has the focus stays in view on a shorter page ----------
  {
    const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await u.evaluate(() => { __shell.go('truss'); __shell.setState('inputs', 'W'); });
    const size = async (w, h) => { await u.setViewportSize({ width: w, height: h }); await u.waitForTimeout(500); };
    const look = () => u.evaluate(() => { const a = document.activeElement, x = document.querySelector('#win-inputs > .s-bd'), c = a.getBoundingClientRect(), v = x.getBoundingClientRect();
      return { on: a.closest('#win-inputs details.grp > summary') ? a.textContent.trim().slice(0, 10) : a.tagName, seen: c.height > 0 && c.top >= v.top - 1 && c.bottom <= v.top + x.clientHeight + 1, y: [c.top - v.top, x.clientHeight, x.scrollTop].map(Math.round), page: document.scrollingElement.scrollTop + document.getElementById('stage').scrollTop }; });
    // the heading of section 7, low in Inputs, gets the focus and is in view; then, if asked, Inputs is scrolled to its top
    const start = async away => { await size(1366, 768); await u.evaluate(() => { document.activeElement.blur(); document.querySelectorAll('#win-inputs details.grp > summary')[6].focus(); }); await u.waitForTimeout(200); const z = await look(); if (away) { await u.evaluate(() => { document.querySelector('#win-inputs > .s-bd').scrollTop = 0; }); await u.waitForTimeout(200); } return z; };
    for (const [w, h] of [[740, 360], [683, 384]]) {
      const t = `#1022 1366x768 to ${w}x${h}: `, a = await start(); await size(w, h); const z = await look();
      check(t + "the section of Inputs that has the focus is still in view, and the page doesn't scroll", a.seen && z.seen && z.on === a.on && z.page === 0, JSON.stringify([a, z]));
      const a1 = await start(true); await size(w, h); const z1 = await look();
      check(t + "one scrolled out of view first keeps the focus and isn't pulled back", a1.seen && !z1.seen && z1.on === a1.on && z1.y[2] === 0, JSON.stringify([a1, z1]));
    }
    const a2 = await start(); await u.evaluate(() => addEventListener('resize', () => { document.querySelector('#win-inputs > .s-bd').scrollTop = 0; }, { once: true })); await size(740, 360); const z2 = await look();
    check("#1022: one scrolled away in the same frame as the new size isn't pulled back either", a2.seen && !z2.seen && z2.y[2] === 0, JSON.stringify([a2, z2]));
    check('#1022: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- UIE-59 (#1134; UI-W17, UI-W8, ART-K2, WCAG 2.4.11): in Analysis on a narrow page, the Sweep bar's words asked for by a press count as a
  // window: the hovered peek of View options, Inputs or the Chart key lies above them on a solid ground, and they are still there when it closes ----------
  for (const [w, h, look] of [[390, 844, 'notebook-calc'], [360, 640, 'wireframe']]) {
    const u = await openPage(b, srv.url, { width: w, height: h }), tag = `#1134 ${w}x${h} ${look}`;
    await waitRows(u); await u.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
    const look59 = id => u.evaluate(id => {
      const W = document.getElementById('win-' + id), K = document.getElementById('win-sweep'), c = getComputedStyle(W), at = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const p = at(W), k = at(K), z = e => +getComputedStyle(e).zIndex, mid = e => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
      const keys = [...W.querySelectorAll('button,input,select,summary')].filter(e => { const r = e.getBoundingClientRect(), [x, y] = mid(e); return r.width > 2 && r.height > 2 && x > p[0] && x < p[2] && y > p[1] && y < p[3]; });
      return { peek: W.classList.contains('peek'), words: K.classList.contains('peek') && K.dataset.state === 'W', k: k.join(), over: p[0] < k[2] && k[0] < p[2] && p[1] < k[3] && k[1] < p[3], n: keys.length,
        covered: keys.filter(e => !W.contains(document.elementFromPoint(...mid(e)))).map(e => e.title || e.id || e.textContent.trim().slice(0, 20)), solid: c.opacity === '1' && !/rgba|\//.test(c.backgroundColor),
        res: z(document.getElementById('win-results')) > z(W), menu: z(document.getElementById('dockMenu')) > z(W), left: W.style.zIndex + W.style.backgroundColor + W.style.opacity };
    }, id);
    await u.evaluate(t => { __shell.applyTheme(t); __shell.state.pipFirst = 2; __shell.go('analysis'); for (const [i, s] of [['pip', 'T'], ['sweep', 'I'], ['drawing', 'T'], ['view', 'T'], ['inputs', 'T']]) __shell.setState(i, s); }, look);
    await u.waitForTimeout(400); await u.click('#win-sweep .s-icons [data-ic="grow"]'); await u.waitForTimeout(300);
    for (const [id, name] of [['view', 'View options'], ['inputs', 'Inputs'], ['drawing', 'the Chart key']]) {
      const was = await look59(id);
      // a tab may be partly under the words: point where it is free
      const to = await u.evaluate(id => { const t = document.querySelector(`.tabE[data-tab="${id}"]`), r = t.getBoundingClientRect(); for (const f of [0.5, 0.2, 0.8, 0.05, 0.95]) { const x = (r.left + r.right) / 2, y = r.top + r.height * f; if (t.contains(document.elementFromPoint(x, y))) return [x, y]; } return null; }, id);
      if (to) await u.mouse.move(...to);
      await u.waitForFunction(id => document.getElementById('win-' + id).classList.contains('peek'), id, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(200);
      const now = await look59(id);
      check(`${tag}: the hovered peek of ${name} crosses the Sweep bar's words, and the middle of each of its keys is that peek's`, was.words && now.words && now.peek && now.over && now.n > 0 && !now.covered.length, JSON.stringify({ over: now.over, n: now.n, covered: now.covered }));
      check(`${tag}: ...on a solid ground, under the results list and ☰, and the words keep their place`, now.peek && now.solid && now.res && now.menu && now.k === was.k, JSON.stringify([now.solid, now.res, now.menu, was.k, now.k]));
      await u.mouse.move(w / 2, 100); await u.waitForFunction(id => !document.getElementById('win-' + id).classList.contains('peek'), id, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(200);
      const end = await look59(id);
      check(`${tag}: when it closes, the words are still there, in the same place, and nothing of its layer or ground is left`, !end.peek && end.words && end.k === was.k && !end.left, JSON.stringify([end.peek, end.words, end.k, end.left]));
    }
    check(`${tag}: no script errors`, u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- RMA-160 (TE-B-2342, #1130; UI-W15, UI-W17, ART-K2): in Analysis on a small page the Chart key's words asked for by a press lie over no edge tab;
  // pointing at the folded Sweep bar's tab changes the place and state of no other window or tab, and its peek has a solid ground ----------
  // At 390 x 844 the fonts decide whether its title row just fits under View options: then Enter gives the window itself, not a peek (UI-W16). Both are its words.
  for (const look of ['wireframe', 'notebook-calc']) {
    const u = await openPage(b, srv.url, { width: 390, height: 844 }); await waitRows(u); await u.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
    const see = () => u.evaluate(() => {
      const box = e => { if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom].map(v => Math.round(v * 10) / 10) : null; };
      const win = i => document.getElementById('win-' + i), tab = i => document.querySelector(`.tabE[data-tab="${i}"]`), on = (a, c) => !!a && !!c && a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];
      const ids = ['inputs', 'view', 'drawing', 'pip'], D = win('drawing'), W = win('sweep'), d = box(D), q = box(W), c = getComputedStyle(W);
      return { words: !d ? '' : D.classList.contains('peek') ? 'peek' : D.dataset.state === 'W' ? 'window' : '', d, over: [...ids, 'sweep'].filter(i => on(d, box(tab(i)))), pip: box(tab('pip')), sweep: box(tab('sweep')), inside: !!d && d[0] >= 0 && d[1] >= 0 && d[2] <= innerWidth && d[3] <= innerHeight,
        peek: W.classList.contains('peek') && !!q, crosses: ids.filter(i => on(q, box(win(i)))), solid: c.opacity === '1' && !/rgba|\//.test(c.backgroundColor), all: ids.map(i => [i, win(i).dataset.state, box(win(i)), box(tab(i))].join(' ')).join(' | ') };
    });
    const rest = async () => { let g = await see(); for (let i = 0; i < 20; i++) { await u.waitForTimeout(150); const n = await see(); if (JSON.stringify(n) === JSON.stringify(g)) return n; g = n; } return { ...g, all: 'never came to rest' }; };
    const sweepPeek = on => u.waitForFunction(on => document.getElementById('win-sweep').classList.contains('peek') === on, on, { timeout: 5000 }).catch(() => {});
    for (const [w, h, inp, key] of [[390, 844, 'I', 'T'], [360, 640, 'I', 'T'], [740, 360, 'I', 'T'], [360, 640, 'W', 'T'], [390, 844, 'I', 'I']]) {
      const tag = `#1130 ${w}x${h} ${look}, Inputs ${inp === 'W' ? 'in words' : 'as icons'}`;
      await u.setViewportSize({ width: w, height: h }); await u.mouse.move(2, h * 0.3);
      await u.evaluate(([t, inp, key]) => { __shell.applyTheme(t); __shell.state.pipFirst = 2; __shell.go('analysis'); for (const [i, s] of [['pip', 'T'], ['sweep', 'T'], ['drawing', key], ['view', 'W'], ['inputs', inp]]) __shell.setState(i, s); }, [look, inp, key]); await rest();
      if (key === 'T') { await u.focus('.tabE[data-tab="drawing"]'); await u.keyboard.press('Enter'); }
      const was = await rest();
      if (key === 'T') check(`${tag}: the Chart key's words, opened with Enter, lie over no edge tab and inside the page`, (was.words === 'peek' || (was.words === 'window' && w === 390)) && !!was.pip && !!was.sweep && !was.over.length && was.inside, JSON.stringify(was));
      await u.mouse.move((was.sweep[0] + was.sweep[2]) / 2, (was.sweep[1] + was.sweep[3]) / 2); await sweepPeek(true); const now = await rest();
      check(`${tag}${key === 'I' ? ', the Chart key as its keys' : ''}: pointing at the Sweep tab moves, folds and opens no other window or tab`, now.peek && now.all === was.all, now.peek ? was.all + ' -> ' + now.all : 'no peek');
      check(`${tag}${key === 'I' ? ', the Chart key as its keys' : ''}: ...and its peek has a solid ground over the windows it crosses`, now.peek && (now.crosses.length ? now.solid : w !== 390), JSON.stringify([now.crosses, now.solid]));
      await u.mouse.move(2, h * 0.3); await sweepPeek(false); const end = await rest();
      if (end.peek || end.all !== was.all) check(`${tag}: when the peek closes everything is where it was`, false, end.all);
    }
    // the UI Designer's MUST on #1147 (UI-W15, WCAG 2.4.11): Tab never leaves the focus on a control wholly under those words: they give way, the focus stays
    const at = () => u.evaluate(() => {
      const a = document.activeElement, D = document.getElementById('win-drawing'), peek = D.classList.contains('peek'), q = a.getBoundingClientRect(), d = D.getBoundingClientRect(), r = [q.left, q.top, q.right, q.bottom];
      for (let n = a.parentElement; n && n.id !== 'stage'; n = n.parentElement) if (getComputedStyle(n).overflowY !== 'visible') { const c = n.getBoundingClientRect(); r[0] = Math.max(r[0], c.left); r[1] = Math.max(r[1], c.top); r[2] = Math.min(r[2], c.right); r[3] = Math.min(r[3], c.bottom); }
      return { on: a.id || a.getAttribute('aria-label') || a.textContent.trim().slice(0, 30) || a.tagName, body: a === document.body, shown: q.width > 0 && q.height > 0, peek, inside: D.contains(a), tab: !!document.querySelector('.tabE[data-tab="drawing"]').getClientRects().length,
        under: peek && !D.contains(a) && a !== document.body && r[0] < r[2] && r[1] < r[3] && r[0] >= d.left - 1 && r[2] <= d.right + 1 && r[1] >= d.top - 1 && r[3] <= d.bottom + 1 };
    });
    for (const [w, h] of [[390, 844], [360, 640], [740, 360]]) for (const key of ['Tab', 'Shift+Tab']) {
      await u.setViewportSize({ width: w, height: h }); await u.mouse.move(2, h * 0.3); await u.keyboard.press('Escape');
      await u.evaluate(t => { __shell.applyTheme(t); __shell.go('analysis'); for (const [i, s] of [['pip', 'T'], ['sweep', 'T'], ['drawing', 'T'], ['view', 'W'], ['inputs', 'W']]) __shell.setState(i, s); __shell.setState('drawing', 'W'); }, look); await rest();
      const t = '.tabE[data-tab="drawing"]'; if (await u.evaluate(t => !!document.querySelector(t).getClientRects().length, t)) { await u.focus(t); await u.keyboard.press('Enter'); } await rest();
      const o = await at(), hid = []; let gave = null, z = null, n = 0;
      if (o.peek) for (; n < 150 && !gave; n++) { await u.keyboard.press(key); await u.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); z = await at(); if (z.under) hid.push(z.on); if (!z.peek) gave = z; }
      const e = gave && (await u.waitForTimeout(300), await at());
      check(`#1130 ${w}x${h} ${look}, Inputs in words, ${key} from the Chart key's words: the focus is never wholly under them; where they give way, it stays where it went`,
        (o.peek || w === 390) && !hid.length && (!gave || (!gave.body && gave.shown && !gave.inside && e.on === gave.on && !e.body && e.tab)), JSON.stringify({ o, n, hid: hid.slice(0, 6), gave, e }));
    }
    check(`#1130 ${look}: no script errors`, u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #1143, #1151 (UI-W15, UI-W16, UI-K4, WCAG 2.4.7): in Analysis, Enter on the Chart key's tab never opens it as little more than its title row, nor past the
  // page's edge: it is a window with room for a row of its keys, or a peek with its words. It lies over no other window's tab, and Hide all shows its whole ring ----------
  for (const look of ['wireframe', 'notebook-calc']) {
    const u = await openPage(b, srv.url, { width: 390, height: 868 }); await waitRows(u); await u.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
    const see = () => u.evaluate(() => {
      const box = e => { if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(v => Math.round(v * 10) / 10); };
      const D = document.getElementById('win-drawing'), d = box(D), a = document.activeElement, bd = D.querySelector('.s-bd'), c = box(bd), q = box(a);
      return { d, peek: D.classList.contains('peek'), room: bd.clientHeight, focus: D.contains(a), inside: !!d && d[0] >= 0 && d[1] >= 0 && d[2] <= innerWidth && d[3] <= innerHeight,
        over: ['inputs', 'view', 'pip', 'sweep'].filter(i => { const t = box(document.querySelector(`.tabE[data-tab="${i}"]`)); return d && t && d[0] < t[2] && t[0] < d[2] && d[1] < t[3] && t[1] < d[3]; }),
        key: bd.contains(a) ? a.textContent.trim() : '', ring: !!c && !!q && q[1] - c[1] >= 5.9 && c[3] - q[3] >= 5.9 };
    });
    for (const [w, h, inp, view, sw] of [[390, 852, 'I', 'W', 'T'], [390, 868, 'I', 'W', 'T'], [390, 884, 'I', 'W', 'T'], [360, 560, 'I', 'T', 'T'], [700, 360, 'W', 'W', 'I'], [740, 360, 'W', 'W', 'I'], [800, 360, 'W', 'W', 'I'], [667, 375, 'W', 'T', 'I']]) {
      const tag = `#1143, #1151 ${w}x${h} ${look}, Inputs ${inp === 'W' ? 'in words' : 'as icons'}`;
      await u.setViewportSize({ width: w, height: h }); await u.mouse.move(2, h * 0.3); await u.keyboard.press('Escape');
      await u.evaluate(([t, inp, view, sw]) => { __shell.applyTheme(t); __shell.go('analysis'); for (const [i, s] of [['pip', 'T'], ['sweep', sw], ['drawing', 'T'], ['view', view], ['inputs', inp]]) __shell.setState(i, s); }, [look, inp, view, sw]); await u.waitForTimeout(250);
      await u.focus('.tabE[data-tab="drawing"]'); await u.keyboard.press('Enter'); await u.waitForTimeout(300); const g = await see();
      check(`${tag}: Enter on the Chart key's tab opens it on the page, over no other window's tab, with room for a row of its keys and the focus in it`, g.focus && g.inside && !g.over.length && g.room >= 44, JSON.stringify(g));
      await u.evaluate(() => dispatchEvent(new Event('resize'))); await u.waitForTimeout(200);   // the keys are drawn again: the answer stays the same
      let z = g; for (let i = 0; i < 8 && z.focus && z.key !== 'Hide all'; i++) { await u.keyboard.press('Tab'); z = await see(); }
      check(`${tag}: Tab to Hide all shows its whole ring`, z.key === 'Hide all' && z.ring, JSON.stringify(z));
      if (g.peek) { await u.keyboard.press('Escape'); await u.waitForTimeout(200);
        check(`${tag}: Esc gives its tab back, with the focus on it, also after a resize`, await u.evaluate(() => !document.getElementById('win-drawing').getClientRects().length && document.activeElement === document.querySelector('.tabE[data-tab="drawing"]'))); }
    }
    // Truss on a phone, the small view open: there is no width left beside it, so the Drawing window's words lie over it, on the page and on a solid ground
    await u.setViewportSize({ width: 360, height: 560 }); await u.keyboard.press('Escape');
    await u.evaluate(() => { __shell.go('truss'); for (const [i, s] of [['pip', 'W'], ['sweep', 'T'], ['drawing', 'T'], ['inputs', 'I']]) __shell.setState(i, s); }); await u.waitForTimeout(250);
    await u.focus('.tabE[data-tab="drawing"]'); await u.keyboard.press('Enter'); await u.waitForTimeout(300); const t = await see(), solid = await u.evaluate(() => document.getElementById('win-drawing').dataset.solid === '1');
    check(`#1143, #1151 360x560 ${look}, Truss, the small view open: Enter on the Drawing tab opens its words on the page, over no other window's tab, on a solid ground`, t.focus && t.peek && t.inside && !t.over.length && t.room >= 44 && solid, JSON.stringify([t, solid]));
    check(`#1143, #1151 ${look}: no script errors`, u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- the peek of Inputs after the page is widened (Black Hat on #923), with focus in it, and Esc (QA on #923; UI-W9, UI-W17) ----------
  {
    const u = await openPage(b, srv.url, { width: 640, height: 712 }), T = '.tabE[data-tab="inputs"]';
    const look = () => u.evaluate(() => { const W = document.getElementById('win-inputs'), r = W.getBoundingClientRect(); return { peek: W.classList.contains('peek'), t: r.top, b: r.bottom, barB: document.getElementById('shellNav').getBoundingClientRect().bottom, inW: W.contains(document.activeElement), tab: document.activeElement.dataset.tab || '' }; });
    const fits = z => z.peek && z.b <= 712 - 12 + 0.5 && z.t >= z.barB;
    await u.evaluate(() => __shell.setState('inputs', 'T')); await u.mouse.move(600, 400); await u.waitForTimeout(400); await u.hover(T); await u.waitForTimeout(500);
    const z0 = await look(); await u.setViewportSize({ width: 1219, height: 712 }); await u.waitForTimeout(500);
    const z1 = await look(); await u.mouse.move(900, 500); await u.waitForTimeout(600); await u.hover(T); await u.waitForTimeout(500);
    const z2 = await look();
    check('peek of Inputs, 640 to 1219 px wide: it ends 12 px or more above the page\'s bottom, below the top bar, before, after, and opened again', fits(z0) && fits(z1) && fits(z2), JSON.stringify([z0, z1, z2]));
    await u.evaluate(() => [...document.querySelectorAll('#win-inputs .s-bd :is(input,button)')].find(e => e.getClientRects().length).focus()); await u.mouse.move(900, 500); await u.waitForTimeout(700);
    const z3 = await look(); await u.keyboard.press('Escape'); await u.waitForTimeout(100); const z4 = await look();
    check('peek of Inputs: it stays while focus is in it; Esc closes it and focus goes to its tab', z3.peek && z3.inW && !z4.peek && z4.tab === 'inputs' && await st(u, 'inputs') === 'T', JSON.stringify([z3, z4]));
    // QA's MUST on #941: Esc never applies a number that is typed but not entered
    const val = () => u.evaluate(() => [document.getElementById('height').value, __dbg.S.height].join('|')), h0 = await val(), got = [];
    for (const n of ['85', '500']) {
      await u.mouse.move(900, 500); await u.waitForTimeout(500); await u.hover(T); await u.waitForTimeout(450); await u.focus('#height'); await u.keyboard.press('Control+a'); await u.keyboard.type(n);
      await u.keyboard.press('Escape'); const a = await look(); got.push(await val(), a.peek && a.inW); await u.keyboard.press('Escape'); await u.waitForTimeout(100); const z = await look(); got.push(await val(), !z.peek && z.tab === 'inputs');
    }
    check('peek of Inputs: 85 or 500 typed in h, Esc gives the old number back, the next Esc closes the peek, and h never changes', got.length === 8 && got.every(x => x === true || x === h0), JSON.stringify([h0, got]));
    // #947 (Black Hat on #941): a bridge with h 57 opens while 85 is half typed, or in the box just before the typing; Esc gives the number in use
    const use = () => u.evaluate(() => [document.getElementById('height').value, document.getElementById('heightR').value, __dbg.S.height].join('|')), file = new URL('../Partner_test.bridge.json', import.meta.url).pathname;
    for (const first of [false, true]) {
      await u.evaluate(() => { document.activeElement.blur(); const h = document.getElementById('height'); h.value = '70'; h.dispatchEvent(new Event('change', { bubbles: true })); }); await u.mouse.move(900, 500); await u.waitForTimeout(500); await u.hover(T); await u.waitForTimeout(450); await u.focus('#height');
      const open = async () => { await u.evaluate(() => { document.getElementById('filePick').value = ''; }); await u.setInputFiles('#filePick', file); await u.waitForTimeout(800); }, type = async () => { await u.keyboard.press('Control+a'); await u.keyboard.type('85'); };
      if (first) { await open(); await type(); } else { await type(); await open(); }
      const o0 = await use(), i0 = await look(); await u.keyboard.press('Escape'); const o1 = await use(), i1 = await look(); await u.keyboard.press('Escape'); await u.waitForTimeout(100); const o2 = await use(), i2 = await look();
      check(`#947 peek of Inputs: a bridge opened ${first ? 'just before' : 'while'} 85 is typed in h: Esc gives its h, 57, and the next Esc closes the peek and changes nothing`, o0 === '85|57|57' && i0.peek && i0.inW && o1 === '57|57|57' && i1.peek && i1.inW && o2 === '57|57|57' && !i2.peek && i2.tab === 'inputs', JSON.stringify([o0, o1, o2, i0, i1, i2]));
    }
    await u.evaluate(() => document.activeElement.blur()); await u.mouse.move(900, 500); await u.waitForTimeout(500); await u.evaluate(() => { document.getElementById('infoBox').hidden = false; }); await u.hover(T); await u.waitForTimeout(450);
    const e0 = await look(); await u.keyboard.press('Escape'); const e1 = await look(), shut = await u.evaluate(() => document.getElementById('infoBox').hidden); await u.keyboard.press('Escape'); const e2 = await look();
    check('peek of Inputs with a pop-up open: the first Esc closes the pop-up only, the second the peek', e0.peek && e1.peek && shut && !e2.peek, JSON.stringify([e0.peek, e1.peek, shut, e2.peek]));
    check('peek of Inputs, widened: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // RMA-141 (#218, ART-S5, WCAG 1.4.11): the imperfection boxes and the bracing sets don't count now (loads off, 2D), but they still work, so
  // their rings aren't faded with the group. bow and sway aren't measured here: other pixels change with them, so their base reads about 1
  { const u = await openPage(b, srv.url); await waitRows(u);
    await u.evaluate(() => { __shell.applyTheme('wireframe'); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }); await u.waitForTimeout(500);
    const at = () => u.evaluate(() => ({ theme: document.getElementById('stage').dataset.theme, imperf: document.getElementById('imperf3d').checked, ana: __dbg.S.anaMode, op: ['imperfVals', 'brace3Sweep'].map(id => getComputedStyle(document.getElementById(id)).opacity).join() }));
    const a0 = await at(), rings = [];
    for (const q of ['#impDir', '#swOnZ']) rings.push(Object.assign({ q }, await ringPx(u, q)));
    check('RMA-141: Wireframe, Truss 2D, Imperfection loads off, as the checks below need', a0.theme === 'wireframe' && !a0.imperf && a0.ana === '2d', JSON.stringify(a0));
    for (const r of rings) check(`RMA-141: ${r.q}'s ring is 3:1 or more on the pixels while its group doesn't count`, r.fv && r.settled && r.n > 0 && r.med >= 3, JSON.stringify(r));
    const seen = [a0];
    for (let i = 0; i < 2; i++) { await u.evaluate(() => document.getElementById('imperf3d').click()); await u.waitForTimeout(300); seen.push(await at()); }
    for (const m of ['3d', '2d']) { await u.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), m); await u.waitForFunction(m => __dbg.S.anaMode === m, m); await u.waitForTimeout(300); seen.push(await at()); }
    check('RMA-141: Imperfection loads on and off, then 3D and back: neither group fades', seen.map(x => x.imperf + x.ana).join() === 'false2d,true2d,false2d,false3d,false2d' && seen.every(x => x.op === '1,1'), JSON.stringify(seen));
    check('RMA-141: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // RMA-143 (#218, ART-S5, ART-K17, WCAG 1.4.11): Inputs' boxes, lists and tick boxes have the 3 px --te-focus ring, not ui.html's 2 px --accent one.
  // The two fields measured in the generated wood were 2.57 to 2.93 before; swOnQ is an unticked Sweep key, whose own ring colour has to win
  // 'settled' isn't asked here: on a slow machine the wood's grain is now and then drawn a few pixels 1 to 3 levels off after a blur, and stays so (CI on
  // #1062, and red on bd12b75). So only pixels that change by 24 levels or more count (n24, med24; RMA-147): a tick box's ring is 166 to 192 of them, a
  // 2 px ring 128 or fewer, and wood painted late far more
  { const u = await openPage(b, srv.url); await waitRows(u);
    const look = async th => { await u.evaluate(th => { __shell.applyTheme(th); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }, th); await u.waitForTimeout(500); };
    for (const [th, q] of [['notebook-calc-gen', '#imperf3d'], ['notebook-calc-gen', '#swOnZ'], ['notebook-calc-calc', '#swOnQ']]) { await look(th);
      const r = await ringPx(u, q), s = await u.evaluate(q => ({ on: document.getElementById('stage').dataset.theme, ticked: document.querySelector(q).checked }), q);
      check(`RMA-143: ${th}: ${q}'s ring is 3:1 or more on the pixels`, s.on === th && !s.ticked && r.fv && r.n24 >= 150 && r.n24 <= 260 && r.med24 >= 3, JSON.stringify([s, r])); }
    await u.evaluate(() => __shell.noteUnlock('sweep-finished'));   // OG
    const out = {};
    for (const th of await u.$$eval('#themeSel option', o => o.map(x => x.value).filter(Boolean))) { await look(th); await u.keyboard.press('Shift');
      out[th] = await u.evaluate(() => { const e = document.querySelector('#inputsPane #height'); e.focus(); const c = getComputedStyle(e); return { on: document.getElementById('stage').dataset.theme, type: e.type, fv: e.matches(':focus-visible'), w: c.outlineWidth, st: c.outlineStyle, off: c.outlineOffset }; }); }
    check("RMA-143: a number box's ring is 3 px wide and 3 px out in every theme", Object.keys(out).length >= 6 && Object.entries(out).every(([th, o]) => o.on === th && o.type === 'number' && o.fv && o.w === '3px' && o.off === '3px' && o.st === (th.startsWith('notebook-calc') ? 'dashed' : 'solid')), JSON.stringify(out));
    check('RMA-143: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // RMA-146 (#218, ART-S5, WCAG 1.4.11): the ring on the 3D bracing keys shows all the way round. The keys right below ('ends only', 'all single' ...)
  // covered its lower side, and the wood looks' 4 px put it on the next key's edge: 231 pixels at 2.47 on the first one here before. No 'settled' on wood,
  // and only pixels that change by 24 levels or more there (n24, med24): CI once counted 147 more, most likely faint wood grain (467 at 2.13, here 320 at 4.89)
  { const u = await openPage(b, srv.url); await waitRows(u);
    const look = async th => { await u.evaluate(th => { __shell.applyTheme(th); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }, th); await u.waitForTimeout(500); };
    const key = q => u.evaluate(q => { const e = document.querySelector(q); return { on: document.getElementById('stage').dataset.theme, picked: !!e && e.classList.contains('sel') }; }, q);
    await look('notebook-calc-gen'); const q1 = '#d3Frames button:nth-of-type(2)', r1 = await ringPx(u, q1), k1 = await key(q1);
    check("RMA-146: notebook-calc-gen: the second Cross-frames key's ring is 3:1 or more, and none of it is covered", k1.on === 'notebook-calc-gen' && !k1.picked && r1.fv && r1.n24 >= 280 && r1.med24 >= 3, JSON.stringify([k1, r1]));
    await look('blueprint'); const q2 = '#d3Frames button.sel', r2 = await ringPx(u, q2), k2 = await key(q2);
    check("RMA-146: blueprint: the picked Cross-frames key's ring is 3:1 or more", k2.on === 'blueprint' && k2.picked && r2.fv && r2.n > 0 && r2.med >= 3, JSON.stringify([k2, r2]));
    check('RMA-146: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // RMA-147 (#664, ART-S5, WCAG 1.4.11): on the calculator screen a folded window's edge tab has a dark bezel, and its ring was the dark brown one, half on
  // it (1.69 to 1.82). It is cream and wholly on the bezel now: 356 pixels or more; a 2 px ring gives 280 or fewer on three of the five. n24 and med24, as above
  { const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u);
    const IDS = ['inputs', 'view', 'drawing', 'sweep', 'pip'];
    await u.evaluate(() => { __shell.applyTheme('notebook-calc-calc'); document.querySelector('#shellNav [data-sw="a:2"]').click(); }); await u.waitForTimeout(900);
    await u.evaluate(ids => ids.forEach(id => __shell.setState(id, 'T')), IDS); await u.waitForTimeout(500);
    const at = await u.evaluate(ids => ({ on: document.getElementById('stage').dataset.theme, place: __shell.state.place, folded: ids.filter(id => __shell.state.w[__shell.state.place][id] === 'T').length }), IDS), out = {};
    for (const id of IDS) out[id] = await ringPx(u, `.tabE[data-tab="${id}"]`);
    check("RMA-147: notebook-calc-calc, Analysis 2D: every folded window's edge tab has a ring of 3:1 or more, 3 px wide", at.on === 'notebook-calc-calc' && at.place === 'analysis' && at.folded === 5 && Object.values(out).every(r => r.fv && r.n24 >= 300 && r.med24 >= 3), JSON.stringify([at, out]));
    check('RMA-147: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // RMA-149 (#1077, UI-K4, ART-S5, WCAG 2.4.7): on a narrow page Inputs scrolls sideways, and a 3D bracing key reached by Tab or Shift+Tab was partly past its
  // edge. It is wholly inside now, with 6 px clear on both sides for the ring; a mouse press on a partly hidden key scrolls nothing
  for (const [w, h] of [[390, 844], [320, 640]]) { const u = await openPage(b, srv.url, { width: w, height: h }); await waitRows(u);
    await u.evaluate(() => { __shell.applyTheme('wireframe'); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }); await u.waitForTimeout(500);
    const KEYS = '#d3Top button, #d3Bot button, #d3Frames button', all = await u.evaluate(q => document.querySelectorAll(q).length, KEYS);
    // Tab through the keys from the first one with Inputs scrolled to its left end, or Shift+Tab from the last at its right end: each key's place in the list, and its room to Inputs' left and right edge
    const walk = async (key, from) => { await u.evaluate(([q, from]) => { const k = [...document.querySelectorAll(q)]; document.getElementById('inputsPane').scrollLeft = from ? 9999 : 0; k.at(from).focus({ preventScroll: true }); }, [KEYS, from]);
      const out = []; for (let i = 0; i < 80; i++) { await u.keyboard.press(key); await u.waitForTimeout(30);
        const s = await u.evaluate(q => { const P = document.getElementById('inputsPane'), a = document.activeElement, k = [...document.querySelectorAll(q)].indexOf(a), c = a.getBoundingClientRect(), l = P.getBoundingClientRect().left + P.clientLeft;
          return { k, l: Math.round(c.left - l), r: Math.round(l + P.clientWidth - c.right) }; }, KEYS);
        if (s.k >= 0) out.push(s); if (s.k === (from ? 0 : all - 1)) break; } return out; };
    for (const [key, from] of [['Tab', 0], ['Shift+Tab', -1]]) { const o = await walk(key, from), cut = o.filter(s => s.l < 6 || s.r < 6);
      check(`RMA-149: ${w} x ${h}, ${key}: each 3D bracing key is wholly inside Inputs, 6 px clear on both sides`, all > 6 && new Set(o.map(s => s.k)).size === all - 1 && cut.length === 0, JSON.stringify({ all, stops: o.length, cut })); }
    // the last Cross-frames key that is cut by the right edge (at least 4 px of it in view), pressed on the part in view
    const at = await u.evaluate(() => { document.activeElement.blur(); const P = document.getElementById('inputsPane'); P.scrollLeft = 0; const ks = [...document.querySelectorAll('#d3Frames button')]; ks[0].scrollIntoView({ block: 'center', inline: 'nearest' });
      const R = P.getBoundingClientRect().left + P.clientLeft + P.clientWidth; for (let x = 0; x <= P.scrollWidth - P.clientWidth; x++) { P.scrollLeft = x; const k = ks.findIndex(e => { const c = e.getBoundingClientRect(); return c.left <= R - 8 && c.right >= R + 4; });
        if (k >= 0) { const c = ks[k].getBoundingClientRect(); return { k, left: P.scrollLeft, x: c.left + 4, y: c.top + c.height / 2, name: ks[k].textContent }; } } return null; });
    if (at) { await u.mouse.click(at.x, at.y); await u.waitForTimeout(300); }
    const now = await u.evaluate(k => ({ left: document.getElementById('inputsPane').scrollLeft, name: (document.querySelectorAll('#d3Frames button')[k] || {}).textContent }), at ? at.k : 0);
    check(`RMA-149: ${w} x ${h}: a mouse press on a partly hidden bracing key works and scrolls nothing`, !!at && now.name !== at.name && now.left === at.left, JSON.stringify({ at, now }));
    check(`RMA-149: ${w} x ${h}: no script errors`, u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // RMA-152 (#1092, #1077, UI-K4, ART-S5): Tab and Shift+Tab leave room for the ring above and below too; a click on a whole key near the edge, or a tap on a
  // box that is partly past the side edge, scrolls nothing
  { const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u);
    await u.evaluate(() => { __shell.applyTheme('wireframe'); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }); await u.waitForTimeout(500);
    // from the pane's first (or last) control, one key at a time until the focus leaves the pane: each stop's room to the top and bottom edge of the window's body, which scrolls up and down
    for (const [key, end] of [['Tab', 0], ['Shift+Tab', -1]]) {
      await u.evaluate(end => { const P = document.querySelector('#win-inputs > .s-bd'); P.scrollTop = end ? P.scrollHeight : 0;
        [...document.getElementById('inputsPane').querySelectorAll('button, input, select, summary, textarea, a[href]')].filter(e => !e.disabled && e.tabIndex >= 0 && e.getClientRects().length).at(end).focus({ preventScroll: true }); }, end);
      const o = []; for (let i = 0; i < 400; i++) { await u.keyboard.press(key); await u.waitForTimeout(20);
        const s = await u.evaluate(() => { const P = document.querySelector('#win-inputs > .s-bd'), I = document.getElementById('inputsPane'), a = document.activeElement; if (!I.contains(a) || a === I) return null; const c = a.getBoundingClientRect(), t = P.getBoundingClientRect().top + P.clientTop;
          return { on: a.id || a.textContent.trim().slice(0, 20) || a.tagName, t: Math.round((c.top - t) * 10) / 10, b: Math.round((t + P.clientHeight - c.bottom) * 10) / 10 }; });
        if (!s) break; o.push(s); }
      const cut = o.filter(s => s.t < 6 || s.b < 6);
      check(`RMA-152: 1366 x 768, ${key}: each control in Inputs has 6 px clear above and below it`, o.length > 100 && o.length < 400 && cut.length === 0, JSON.stringify({ stops: o.length, cut: cut.length, first: cut.slice(0, 5) })); }
    // a Cross-frames key wholly in view, its bottom 3 px above the pane's
    const at = await u.evaluate(() => { document.activeElement.blur(); const P = document.querySelector('#win-inputs > .s-bd'), k = document.querySelector('#d3Frames button'), low = () => P.getBoundingClientRect().top + P.clientTop + P.clientHeight - k.getBoundingClientRect().bottom;
      P.scrollTop += Math.round(3 - low()); const c = k.getBoundingClientRect(); return { top: P.scrollTop, low: low(), x: c.left + c.width / 2, y: c.top + c.height / 2, name: k.textContent }; });
    await u.mouse.click(at.x, at.y); await u.waitForTimeout(300);
    const now = await u.evaluate(() => ({ top: document.querySelector('#win-inputs > .s-bd').scrollTop, name: document.querySelector('#d3Frames button').textContent, foc: document.activeElement === document.querySelector('#d3Frames button') }));
    check('RMA-152: a click on a bracing key 3 px from the bottom edge of Inputs works, keeps the focus and scrolls nothing', at.low >= 2 && at.low <= 4 && now.name !== at.name && now.foc && now.top === at.top, JSON.stringify({ at, now }));
    // the same key reached by Tab, then scrolled out of view: Enter works and brings it back, as before
    await u.evaluate(() => document.querySelector('#d3Frames button').focus({ preventScroll: true })); await u.keyboard.press('Tab');
    const was = await u.evaluate(() => { const P = document.querySelector('#win-inputs > .s-bd'), a = document.activeElement; P.scrollTop -= 700; return { chip: a.dataset.chip, name: a.textContent, out: a.getBoundingClientRect().top > P.getBoundingClientRect().bottom }; });
    await u.keyboard.press('Enter'); await u.waitForTimeout(300);
    const is = await u.evaluate(() => { const P = document.querySelector('#win-inputs > .s-bd'), a = document.activeElement, c = a.getBoundingClientRect(), t = P.getBoundingClientRect().top; return { chip: a.dataset.chip, name: a.textContent, t: Math.round(c.top - t), b: Math.round(t + P.clientHeight - c.bottom) }; });
    check('RMA-152: Enter on a bracing key that was scrolled out of view works and brings it back into view', was.out && was.chip === 'framePat:1' && is.chip === was.chip && is.name !== was.name && is.t >= 0 && is.b >= 0, JSON.stringify({ was, is }));
    // and a click on it, 3 px from the bottom edge, still scrolls nothing: a key that Tab reached keeps :focus-visible when it is clicked
    const at2 = await u.evaluate(() => { const P = document.querySelector('#win-inputs > .s-bd'), k = document.activeElement, low = () => P.getBoundingClientRect().top + P.clientTop + P.clientHeight - k.getBoundingClientRect().bottom;
      P.scrollTop += Math.round(3 - low()); const c = k.getBoundingClientRect(); return { top: P.scrollTop, low: low(), x: c.left + c.width / 2, y: c.top + c.height / 2, name: k.textContent }; });
    await u.mouse.click(at2.x, at2.y); await u.waitForTimeout(300);
    const now2 = await u.evaluate(() => ({ top: document.querySelector('#win-inputs > .s-bd').scrollTop, name: document.activeElement.textContent, chip: document.activeElement.dataset.chip }));
    check('RMA-152: a click on a key that Tab reached, 3 px from the bottom edge, scrolls nothing either', at2.low >= 2 && at2.low <= 4 && now2.chip === 'framePat:1' && now2.name !== at2.name && now2.top === at2.top, JSON.stringify({ at2, now2 }));
    check('RMA-152: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }
  { const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), u = await openPage({ newPage: () => c.newPage() }, srv.url); await waitRows(u);
    await u.evaluate(() => { __shell.applyTheme('wireframe'); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }); await u.waitForTimeout(500);
    // the first number box that the right edge can cut with 12 px or more of it in view, in the middle of the pane's height
    const at = await u.evaluate(() => { const P = document.getElementById('inputsPane'), l = P.getBoundingClientRect().left + P.clientLeft, r = l + P.clientWidth;
      for (const e of P.querySelectorAll('input[type="number"]')) { if (e.disabled || !e.getClientRects().length) continue; e.scrollIntoView({ block: 'center', inline: 'nearest' });
        for (let x = 0; x <= P.scrollWidth - P.clientWidth; x += 4) { P.scrollLeft = x; const c = e.getBoundingClientRect(), px = Math.max(c.left, l) + 6, py = c.top + c.height / 2;
          if (c.left > l && c.left <= r - 12 && c.right >= r + 8 && document.elementFromPoint(px, py) === e) return { id: e.id, left: P.scrollLeft, x: px, y: py, past: Math.round(c.right - r) }; } } return null; });
    if (at) { await u.touchscreen.tap(at.x, at.y); await u.waitForTimeout(300); }
    const now = await u.evaluate(() => ({ left: document.getElementById('inputsPane').scrollLeft, on: document.activeElement.id }));
    check('RMA-152: 390 x 844, touch: a tap on a box partly past the side edge of Inputs puts the focus in it and scrolls nothing', !!at && now.on === at.id && now.left === at.left, JSON.stringify({ at, now }));
    check('RMA-152: touch: no script errors', u.errs.length === 0, u.errs.join(' | ')); await c.close();
  }

  // RMA-156 (#1111, UI-K4, ART-S5): in Inputs the key with the keyboard focus lies above the next one, so the right side of its ring shows; before, the next key covered it.
  // 'right' is the share of the key's right edge with a pixel that changed by 24 levels or more within 8 px of it, unfocused against focused. In Wireframe the
  // 3 px between Parabola and its ring show the panel, not the picked Flat beside it ('gap': the share of rows where the 2nd pixel left of Parabola went from Flat's colour to the panel's,
  // give or take 48, as the panel is 94 % opaque). The Notebook ring is dashed, so there 'right' is 0.7, not 1
  { const u = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(u);
    const edge = async (q, pick = '') => {
      await u.mouse.move(2, 450);
      const at = () => u.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, q);
      await u.evaluate(q => { document.activeElement.blur(); document.querySelector(q).scrollIntoView({ block: 'center', inline: 'nearest' }); }, q); await u.waitForTimeout(120);
      const box = await at(), x = Math.floor(box[0]) - 10, y = Math.floor(box[1]) - 10, clip = { x, y, width: Math.ceil(box[2]) + 20, height: Math.ceil(box[3]) + 20 }, off = await u.screenshot({ clip });
      await u.keyboard.press('Shift'); const fv = await u.evaluate(q => { const e = document.querySelector(q); e.focus({ preventScroll: true }); return e.matches(':focus-visible'); }, q); await u.waitForTimeout(120);
      const now = await at(), on = await u.screenshot({ clip });
      const r = await u.evaluate(async ([a, b, k, pick]) => {
        const px = async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
        const A = await px(a), B = await px(b), rgb = (D, x, y) => [...D.data.slice((y * D.width + x) * 4, (y * D.width + x) * 4 + 3)], far = (m, n) => m.reduce((t, v, i) => t + Math.abs(v - n[i]), 0);
        const css = v => { const c = document.createElement('canvas'), g = c.getContext('2d'); g.fillStyle = v; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
        const l = Math.round(k[0]), r = Math.round(k[0] + k[2]), t = Math.round(k[1]) + 6, e = Math.round(k[1] + k[3]) - 6; let right = 0, gap = 0;
        const flat = pick && css(getComputedStyle(document.querySelector(pick)).backgroundColor), pan = css(getComputedStyle(document.getElementById('stage')).getPropertyValue('--te-panel'));
        for (let y = t; y < e; y++) { for (let d = 0; d < 8; d++) if (far(rgb(A, r + d, y), rgb(B, r + d, y)) >= 24) { right++; break; }
          if (pick && far(rgb(A, l - 2, y), flat) < 24 && far(rgb(B, l - 2, y), pan) < 48) gap++; }
        return { right: +(right / (e - t)).toFixed(2), gap: +(gap / (e - t)).toFixed(2) }; }, [off.toString('base64'), on.toString('base64'), [box[0] - x, box[1] - y, box[2], box[3]], pick]);
      return { q, fv, same: box.join() === now.join(), ...r }; };
    for (const th of ['wireframe', 'notebook-calc']) {
      await u.evaluate(th => { __shell.applyTheme(th); __shell.setState('inputs', 'W'); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); }, th); await u.waitForTimeout(500);
      const o = []; for (const q of ['#topShape [data-v="flat"]', '#pattern [data-v="pratt"]', '#addLoad [data-v="uniform"]']) o.push(await edge(q));
      check(`RMA-156: ${th}: with the focus from the keyboard on Flat, Pratt and + Uniform, the right side of the ring shows`, o.every(r => r.fv && r.right >= 0.5), JSON.stringify(o));
      check(`RMA-156: ${th}: and the key keeps its place and size`, o.every(r => r.same), JSON.stringify(o.map(r => r.same)));
      if (th === 'wireframe') { const g = await edge('#topShape [data-v="parabola"]', '#topShape [data-v="flat"]'), on = await u.evaluate(() => document.querySelector('#topShape [data-v="flat"]').classList.contains('on'));
        check('RMA-156: wireframe: beside the picked Flat, the gap between Parabola and its ring shows the panel', on && g.fv && g.same && g.gap >= 0.9, JSON.stringify({ on, ...g })); } }
    check('RMA-156: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // #1006 (ART-S5, UI-K4, WCAG 1.4.11): the top bar folded to its tab: the ring on ☰ and on 'Show the top bar' reads in every theme, OG too
  // Only pixels that change by 24 levels or more count (n24, med24; RMA-147), so faint wood grain doesn't; n and med are printed to compare
  { const u = await openPage(b, srv.url); await u.waitForTimeout(500);
    await u.evaluate(() => { __shell.noteUnlock('sweep-finished'); while (__shell.state.bar !== 'T') document.getElementById('navFold').click(); });
    const out = {};
    for (const th of await u.$$eval('#themeSel option', o => o.map(x => x.value).filter(Boolean))) {
      await u.evaluate(v => { const e = document.getElementById('themeSel'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, th); await u.waitForTimeout(400);
      const r = [await ringPx(u, '#dockBtn'), await ringPx(u, '#navTab')]; out[th] = { on: await u.evaluate(() => document.getElementById('stage').dataset.theme), n: r.map(x => x.n), med: r.map(x => x.med), n24: r.map(x => x.n24), med24: r.map(x => x.med24), settled: r.map(x => x.settled) };
    }
    check("#1006: the folded top bar's keys: each ring is 3:1 or more on the pixels, in every theme", Object.keys(out).length >= 6 && Object.entries(out).every(([th, o]) => o.on === th && o.n24.every(n => n >= 150) && o.med24.every(m => m >= 3)), JSON.stringify(out));
    check('#1006: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #218 (UI-K1, WCAG 2.4.3; RMA-139): Tab goes top bar, results card, Inputs, the picture, the sweep bar, in every view, and Shift+Tab back ----------
  { const u = await openPage(b, srv.url, { width: 1024, height: 768 }); await waitRows(u); await u.waitForTimeout(500);
    const WANT = ['bar', 'card', 'inputs', 'picture', 'sweep'];
    // the part each stop is in, one entry per run of stops in the same part; the parts UI-K1 puts elsewhere (Drawing, View options, PIP) are left out
    const walk = async key => { const out = []; for (let i = 0; i < 200; i++) { await u.keyboard.press(key);
      const g = await u.evaluate(() => { const a = document.activeElement; if (!a || a === document.body || a.id === 'tabFrom') return 'end';
        return [['bar', '#shellNav, #navTabBox'], ['card', '#resCard'], ['inputs', '#win-inputs, .tabE[data-tab="inputs"]'], ['picture', '#fsLayer'], ['sweep', '#win-sweep, .tabE[data-tab="sweep"]']].filter(([, q]) => a.closest(q)).map(x => x[0])[0] || ''; });
      if (g === 'end') break; if (g && out[out.length - 1] !== g) out.push(g); if (g === WANT[key === 'Tab' ? 4 : 0]) break; } return out; };
    const from = (sel, end) => u.evaluate(([sel, end]) => { const old = document.getElementById('tabFrom'); if (old) old.remove(); const s = document.createElement('span'); s.id = 'tabFrom'; s.tabIndex = -1; const at = document.querySelector(sel); if (end) at.append(s); else at.prepend(s); s.focus({ preventScroll: true }); }, [sel, end]);
    for (const [name, sw, place, mode] of [['Truss 2D', 't:2', 'truss', '2d'], ['Truss 3D', 't:3', 'truss', '3d'], ['Analysis 2D', 'a:2', 'analysis', '']]) {
      await u.evaluate(q => document.querySelector(`#shellNav [data-sw="${q}"]`).click(), sw); await u.waitForTimeout(900);
      const there = await u.evaluate(([place, mode]) => __shell.state.place === place && (mode ? __dbg.S.anaMode === mode : __dbg.S.tab !== 'c3'), [place, mode]);
      await from('#stage', false); const fwd = await walk('Tab');
      check(`#218 UI-K1, ${name}: Tab from the top goes top bar, results card, Inputs, picture, sweep bar`, there && fwd.join() === WANT.join(), JSON.stringify({ there, fwd }));
      await from('#win-sweep', true); const back = await walk('Shift+Tab');
      check(`#218 UI-K1, ${name}: Shift+Tab goes back the same way`, there && back.join() === [...WANT].reverse().join(), JSON.stringify(back));
      await u.evaluate(() => { document.getElementById('tabFrom').remove(); __shell.setState('pip', 'W'); }); await u.waitForTimeout(500);   // at this size it starts as its tab
      const top = await u.evaluate(() => { const r = document.getElementById('win-pip').getBoundingClientRect(), e = r.width ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null; return e ? (e.closest('#win-pip') ? 'pip' : e.id || e.className || e.tagName) : 'none'; });
      check(`#218, ${name}: the small view still lies over the picture`, top === 'pip', String(top));
    }
    check('#218: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #1074 (UI-W6, ART-W7, UI-S9; RMA-153): as icons the Sweep bar shows the number of designs beside ▶ ----------
  { const u = await openPage(b, srv.url, { width: 1366, height: 768 }), $e = (f, a) => u.evaluate(f, a);
    const idle = () => u.waitForFunction(() => __dbg.rows.length > 0 && !document.getElementById('runSweep').disabled, null, { timeout: 90000 });
    const set = (id, v) => $e(([id, v]) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); }, [id, v]);
    const look = () => $e(() => { const W = document.getElementById('win-sweep'), kids = [...W.querySelectorAll('.s-icons > *')], c = W.querySelector('.te-swn'), W0 = W.getBoundingClientRect(), r = kids.map(e => e.getBoundingClientRect()), line = document.getElementById('sweepCount').textContent.trim();
      return { state: W.dataset.state, n: c ? c.textContent : '', want: (/^[\d,]+/.exec(line) || [''])[0], name: !!c && c.getAttribute('role') === 'img' && c.getAttribute('aria-label') === line && c.title === line, order: kids.map(e => e.dataset.ic || (e === c ? 'n' : '?')).join(' '),
        row: r.every((q, i) => q.width > 0 && q.left >= W0.left && q.right <= W0.right && q.top >= W0.top && q.bottom <= W0.bottom && (!i || q.left >= r[i - 1].right)), top: !!c && (() => { const q = c.getBoundingClientRect(); return c.scrollWidth <= Math.ceil(q.width) && c === document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); })() }; });
    await idle(); await $e(() => __shell.setState('sweep', 'I'));
    for (const [w, h] of [[1366, 768], [390, 844]]) {
      await u.setViewportSize({ width: w, height: h }); await u.waitForTimeout(300); const s = await look();
      check(`#1074, ${w} x ${h}: as icons the number of designs stands whole between ▶ and ⋯, inside the bar, and its name is the count line`, s.state === 'I' && s.n !== '' && s.n === s.want && s.order === 'run n grow' && s.row && s.top && s.name, JSON.stringify(s));
    }
    await u.setViewportSize({ width: 1366, height: 768 }); await u.waitForTimeout(200);
    const px = []; for (const [t, want] of [['wireframe', '13px 600'], ['blueprint', '13px 600'], ['notebook-calc', '16px 400'], ['notebook-calc-calc', '16px 400'], ['notebook-calc-gen', '16px 400']]) { const got = await $e(t => { __shell.applyTheme(t, { save: false }); const e = document.querySelector('#win-sweep .te-swn'), c = e && getComputedStyle(e); return c ? c.fontSize + ' ' + c.fontWeight : ''; }, t); if (got !== want) px.push([t, got]); }
    check('#1074: the number is 13 px, and 16 px in its own weight on the calculator screens (ART-T2)', px.length === 0, JSON.stringify(px)); await $e(() => __shell.applyTheme(__shell.state.theme, { save: false })); await u.waitForTimeout(200);
    // the number follows the count line in place, so a press on ⋯ isn't lost; a step of 0 has no number
    const was = await $e(() => ({ to: document.getElementById('swH1').value, step: document.getElementById('swHs').value, n: document.querySelector('#win-sweep .te-swn')?.textContent }));
    await $e(() => { window.__g = document.querySelector('#win-sweep .s-icons [data-ic="grow"]'); }); await set('swH1', +was.to + 10); await u.waitForTimeout(100);
    let s = await look(); const same = await $e(() => __g.isConnected);
    check('#1074: a changed range changes the number, and the keys beside it stay the same elements', s.n !== was.n && s.n !== '' && s.n === s.want && s.name && same, JSON.stringify({ s, was, same }));
    await set('swHs', 0); await u.waitForTimeout(100); const none = await look(); await set('swHs', was.step); await set('swH1', was.to); await u.waitForTimeout(100); s = await look();
    check('#1074: a step of 0 takes the number away, and a good step gives it back', none.n === '' && none.order === 'run grow' && s.n === was.n && s.order === 'run n grow', JSON.stringify({ none, s }));
    // a very large sweep: a short number, so the bar stays off its neighbours on a phone; the whole one is in the name
    await u.setViewportSize({ width: 360, height: 640 }); await $e(() => { window.__t = document.getElementById('sweepCount').textContent; document.getElementById('sweepCount').textContent = '9,234,567 designs to test'; }); await u.waitForTimeout(200); s = await look();
    const clear = await $e(() => { const a = document.getElementById('win-sweep').getBoundingClientRect(); return ['#win-pip', '.tabE[data-tab="pip"]'].every(q => { const e = document.querySelector(q), r = e && e.getBoundingClientRect(); return !r || !r.width || r.left >= a.right || r.right <= a.left || r.top >= a.bottom || r.bottom <= a.top; }); });
    check('#1074, 360 x 640: from 1 million designs on the number is short, its name has the whole one, and the small view stays clear', s.n === '9.2M' && s.name && s.row && s.top && clear, JSON.stringify({ s, clear }));
    await $e(() => { document.getElementById('sweepCount').textContent = __t; }); await u.setViewportSize({ width: 1366, height: 768 }); await u.waitForTimeout(200);
    // a stopped large search on offer: ▮▶ has the number's place (UI-S9); the app shows and hides #ckKey itself, tried whole in the #1067 checks
    await $e(() => { document.getElementById('ckKey').hidden = false; }); await u.waitForTimeout(100); const offer = await look(); await $e(() => { document.getElementById('ckKey').hidden = true; }); await u.waitForTimeout(100); s = await look();
    check('#1074: while Resume is offered ▮▶ has the number\'s place, and the number is back when the offer steps aside', offer.n === '' && offer.order === 'run resume grow' && s.n === was.n && s.order === 'run n grow', JSON.stringify({ offer, s }));
    check('#1074: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- #1067 (UI-S9, UI-K4, WCAG 2.4.7; BPD-97): after a reload, the offer to resume a stopped large search can be seen and pressed ----------
  { const u = await openPage(b, srv.url, { width: 1366, height: 768 }), $e = (f, a) => u.evaluate(f, a);
    const idle = () => u.waitForFunction(() => __dbg.rows.length > 0 && !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden, null, { timeout: 90000 });
    // a saved place, put in by script from the kept sweep's own signature: k of n designs, in a form a real search can carry on from
    const place = (k, n, more = {}) => $e(([k, n, more]) => new Promise(res => { const o = indexedDB.open('se310-truss', 1); o.onsuccess = () => { const st = o.result.transaction('big', 'readwrite').objectStore('big'), g = st.get('cur'); g.onsuccess = () => {
      const v = g.result, F = () => new Float32Array(0), w = st.put({ ver: v.ver, wv: 2, when: v.when, sig: v.sig, total: n, n, m: null, b: null, T: null, kpos: true, hrs: 0, k, bStart: 0, ms: 0, ctx: v.ctx, idxA: new Float64Array(0), woodA: F(), capA: F(), combA: F(), flag: new Uint8Array(0), kept: [], sample: [], seen: 0, unstable: 0, passN: 0, why: { edge: 0, env: 0, defl: 0, strength: 0 }, top: [], pre: false, screened: 0, ...more }, 'ckpt');
      w.onsuccess = () => { o.result.close(); res(); }; }; }; }), [k, n, more]);
    const back = async (offer = true) => { await u.reload({ waitUntil: 'load' }); await idle(); if (offer) await u.waitForFunction(() => { const k = document.getElementById('ckKey'); return !!k && !k.hidden; }, null, { timeout: 5000 }).catch(() => {}); await u.waitForTimeout(400); };
    const look = () => $e(() => { const W = document.getElementById('win-sweep'), q = i => document.getElementById(i), on = e => !!e && e.getClientRects().length > 0, S = W.querySelector('.s-sum').getBoundingClientRect(), k = q('ckKey'), r = k && k.getBoundingClientRect(), c = q('sweepCount').getBoundingClientRect(), W0 = W.getBoundingClientRect();
      return { at: document.activeElement.id || document.activeElement.dataset.ic || document.activeElement.tagName, key: on(k) ? k.textContent : '', name: k ? k.getAttribute('aria-label') : '', whole: on(k) && r.left >= S.left && r.right <= S.right && k.scrollWidth <= k.clientWidth && k.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), count: c.width > 20, prog: on(W.querySelector('.te-sweepprog')), more: W.dataset.more === '1',
        msg: q('ckMsg') && on(q('ckMsg')) ? q('ckMsg').textContent : '', seen: q('ckMsg') && on(q('ckMsg')) ? (() => { const m = q('ckMsg').getBoundingClientRect(); return m.top >= W0.top && m.bottom <= W0.bottom && m.width > 60; })() : false, bar: [W.dataset.state, W.dataset.two, Math.round(W0.width), Math.round(W0.height)].join() }; });
    const rest = async () => { const a = [(await look()).bar]; for (let i = 0; i < 3; i++) { await $e(() => __shell.layout()); a.push((await look()).bar); } return a; };
    await idle(); await u.waitForTimeout(1500);   // the app keeps the starter sweep in the browser first
    const n = await $e(() => +document.getElementById('sweepCount').textContent.replace(/[^0-9]/g, '')), k11 = Math.ceil(n * 0.11);
    await place(k11, n); await back();
    let s = await look(), ring = await ringPx(u, '#ckKey');
    check('#1067, 1366 x 768: Resume 11 % stands whole in the count line\'s place, with its ring, and the empty progress bar is gone', s.key === 'Resume 11 %' && s.whole && !s.count && !s.prog && ring.n >= 100 && ring.med >= 3, JSON.stringify({ s, ring }));
    check('#1067: its spoken name starts with the words and gives the count', s.name === `Resume 11 %, ${k11.toLocaleString('en-US')} of ${n.toLocaleString('en-US')} designs done`, s.name);
    { const a = await rest(); check('#1067: the bar is the same after three more layouts', new Set(a).size === 1, a.join(' | ')); }
    await u.click('#sweepMore'); s = await look();
    check('#1067: at the top of Sweep settings the whole sentence, with Resume it and Discard', /^A large search stopped at [\d,]+ of [\d,]+ designs \(.+\)\.$/.test(s.msg) && s.seen && await visible(u, '#ckResume') && await visible(u, '#ckDrop'), JSON.stringify(s));
    await u.click('#sweepMore');
    // folded, and as icons
    { const f = await $e(() => { __shell.setState('sweep', 'T'); const t = document.querySelector('.tabE[data-tab="sweep"]'), a = [t.textContent, t.getAttribute('aria-label')]; __shell.setState('sweep', 'I'); a.push([...document.querySelectorAll('#win-sweep .s-icons [data-ic]')].map(e => e.textContent + '|' + e.getAttribute('aria-label')).join(' ')); return a; });
      check('#1067: folded, the tab\'s spoken name says so; as icons ▮▶ stands right after ▶', /Sweep/.test(f[0]) && !/resume/i.test(f[0]) && /large search can be resumed/.test(f[1]) && /^▶\|Run the sweep ▮▶\|Resume 11 %, .* designs done ⋯\|/.test(f[2]), JSON.stringify(f)); }
    // a changed input, from the icons: nothing starts, the bar shows its words and the reason
    const h = await $e(() => { const e = document.getElementById('swH1'), was = e.value; e.value = +was + 10; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); return was; });
    await u.focus('#win-sweep .s-icons [data-ic="resume"]'); await u.keyboard.press('Enter'); await u.waitForTimeout(300); s = await look();
    const said = await $e(() => document.getElementById('bigLive').textContent);
    check('#1067: with a changed input nothing starts: the reason is in sight and read out, and the focus is on the key', /have changed since that search/.test(s.msg) && s.seen && s.more && s.at === 'ckKey' && s.whole && /have changed since that search/.test(said) && await visible(u, '#ckDrop') && !(await $e(() => document.getElementById('runSweep').disabled)), JSON.stringify({ s, said }));
    // the inputs back: Run sweep first (the offer steps aside and comes back), then a real resumed search, both from the keyboard
    await $e(v => { const e = document.getElementById('swH1'); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); }, h);
    await u.focus('#runSweep'); await u.keyboard.press('Enter'); await u.waitForTimeout(30); const run = await look(); await idle(); await u.waitForTimeout(200); s = await look();
    check('#1067: while a sweep runs the count line and the progress bar are back; afterwards the offer is', !run.key && run.count && run.prog && run.at === 'sweepCount' && s.key === 'Resume 11 %' && s.at === 'runSweep', JSON.stringify({ run, s }));
    await $e(() => { document.getElementById('sweepMsg').textContent = ''; });
    await u.focus('#ckKey'); await u.keyboard.press('Enter'); await u.waitForTimeout(30); const res = await look();
    await u.waitForFunction(() => /^Full search:/.test(document.getElementById('sweepMsg').textContent), null, { timeout: 90000 }).catch(() => {}); await idle(); await u.waitForTimeout(500); s = await look();
    const msg = await u.textContent('#sweepMsg');
    check('#1067: Resume carries the search on to its end; the focus waits on the count line, then goes to Run sweep, and the offer is gone', res.at === 'sweepCount' && !res.key && msg.startsWith(`Full search: ${n.toLocaleString('en-US')} designs`) && !s.key && s.count && s.at === 'runSweep', JSON.stringify({ res, s, msg: msg.slice(0, 60) }));
    // Discard; and a page 390 px wide
    await u.setViewportSize({ width: 390, height: 844 }); await place(k11, n); await back();
    await $e(() => { __shell.setState('sweep', 'W'); const g = document.querySelector('#win-sweep .s-icons [data-ic="grow"]'); if (g && g.getClientRects().length) g.click(); }); await u.waitForTimeout(300);
    s = await look(); ring = await ringPx(u, '#ckKey'); const a = await rest();
    check('#1067, 390 x 844: after ⋯ the key is whole, with its ring, and the bar stays the same', s.key === 'Resume 11 %' && s.whole && ring.n >= 100 && ring.med >= 3 && new Set(a).size === 1, JSON.stringify({ s, ring, a }));
    await u.click('#sweepMore'); await u.waitForTimeout(200); s = await look(); await u.focus('#ckDrop'); await u.keyboard.press('Enter'); await u.waitForTimeout(200); const gone = await look();
    check('#1067, 390 x 844: the sentence is in sight there; Discard ends the offer with the focus on Sweep settings', s.seen && !gone.key && !gone.msg && gone.prog && gone.at === 'sweepMore', JSON.stringify({ s, gone }));
    await back(false); check('#1067: and it is gone after a reload too', !(await look()).key);
    // what the browser's storage holds may be anything: it goes in as text, and what isn't a number makes no offer
    const odd = []; for (const [kind, k, more, offer] of [['a when with HTML', 5, { when: '<img src=x onerror="window.__x=1">' }, true], ['a when that is a bigint', 5, { when: 1n }, true], ['a k with HTML', '<img src=x onerror="window.__x=1">', {}, false], ['no k', undefined, {}, false], ['a k below 0', -1, {}, false]]) {
      await place(k, n, more); await back(offer); const g = await $e(() => ({ on: !document.getElementById('ckBox').hidden, t: document.getElementById('ckMsg').textContent, el: document.getElementById('ckMsg').children.length, x: window.__x })), key = await $e(() => document.getElementById('ckKey').textContent);
      if (g.on !== offer || g.el || g.x || (offer && (key !== 'Resume' || !/designs\.$/.test(g.t)))) odd.push({ kind, g, key }); }
    check('#1067: a saved place of any kind is shown as text or not offered; under 1 % the key says only Resume', odd.length === 0, JSON.stringify(odd));
    check('#1067: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
    // the v61 layout has no bar: the sentence and its two keys show in the sweep section, without the bar's key
    const v = await openPage(b, srv.url + '?layout=classic', { width: 1366, height: 768 }); await v.waitForFunction(() => __dbg.rows.length > 0 && !document.getElementById('runSweep').disabled, null, { timeout: 90000 });
    await v.evaluate(() => new Promise(res => { const o = indexedDB.open('se310-truss', 1); o.onsuccess = () => { const w = o.result.transaction('big', 'readwrite').objectStore('big').put({ ver: 1, wv: 2, when: new Date().toISOString(), sig: '"x"', total: 9000, n: 9000, k: 1000 }, 'ckpt'); w.onsuccess = () => res(); }; }));
    await v.reload({ waitUntil: 'load' }); await v.waitForSelector('#ckResume', { timeout: 15000 }).catch(() => {}); await v.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 90000 });
    const c1 = [await visible(v, '#ckMsg'), await visible(v, '#ckResume'), await visible(v, '#ckDrop'), !(await visible(v, '#ckKey'))]; await v.click('#ckResume'); const why = await v.textContent('#ckMsg'); await v.click('#ckDrop');
    check('#1067, ?layout=classic: the sentence, Resume it and Discard show there; a refusal says why; Discard takes them away', c1.every(Boolean) && /have changed/.test(why) && !(await visible(v, '#ckBox')) && v.errs.length === 0, JSON.stringify({ c1, why, e: v.errs })); await v.close();
  }

  // ---------- BPD-99 (#1081; UI-W15, UI-A24, ART-K2, WCAG 2.4.11): on a phone held sideways the Sweep bar's words, asked for by a press, have height enough to use ----------
  {
    const u = await openPage(b, srv.url, { width: 740, height: 360 }); await waitRows(u);
    await u.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 90000 });
    const look = () => u.evaluate(() => { const box = e => { if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; };
      const W = document.getElementById('win-sweep'), w = W.getBoundingClientRect(), over = r => r && w.left < r[2] && r[0] < w.right && w.top < r[3] && r[1] < w.bottom, a = document.activeElement, bd = W.querySelector('.s-bd');
      const ks = [...W.querySelectorAll('.s-line1 button')].filter(k => k.getClientRects().length).map(k => k.getBoundingClientRect());
      return { as: W.dataset.state, peek: W.classList.contains('peek'), bar: box(W), keys: ks.length, cut: ks.filter(k => k.top < w.top || k.bottom > w.bottom || k.left < w.left || k.right > w.right).length, room: bd.getClientRects().length ? bd.clientHeight : 0, scrolls: bd.scrollHeight > bd.clientHeight && getComputedStyle(bd).overflowY === 'auto',
        top: Math.round(Math.max(...['#resCard', '#dockBar'].map(q => box(document.querySelector(q))).filter(Boolean).map(r => r[3]))), pads: [...document.querySelectorAll('.navpad')].map(box).filter(over).length,
        pip: box(document.getElementById('win-pip')), solid: !/rgba|\/ 0?\./.test(getComputedStyle(W).backgroundColor) && getComputedStyle(W).opacity === '1', on: a.id || a.dataset.ic || a.tagName }; });
    const set = async (w, h, pip, inp = 'I') => { await u.mouse.move(5, 5); await u.setViewportSize({ width: w, height: h }); await u.evaluate(([pip, inp]) => { __shell.go('analysis'); __shell.setState('drawing', 'W'); __shell.setState('inputs', inp); __shell.setState('pip', pip); __shell.setState('sweep', 'T'); __shell.setState('sweep', 'W');
      if (document.getElementById('win-sweep').dataset.more === '1') document.getElementById('sweepMore').click(); }, [pip, inp]); await u.waitForTimeout(400); };   // the Chart key open, so the words have no room beside it
    const ask = async () => { await u.click('#win-sweep .s-icons [data-ic="grow"]'); await u.waitForTimeout(300); };
    for (const [w, h] of [[740, 360], [667, 375]]) for (const pip of ['W', 'T']) {
      await set(w, h, pip); const a = await look(); await ask(); const c = await look(); await u.click('#sweepMore'); await u.waitForTimeout(300); const d = await look();
      const tag = `#1081 ${w}x${h}, the small view ${pip === 'W' ? 'open' : 'folded'}`;
      check(`${tag}: after ⋯ and Sweep settings every key lies inside the bar's frame, and the settings have 100 px or more and scroll`, a.as === 'I' && c.peek && c.keys === 4 && !c.cut && d.peek && d.keys === 4 && !d.cut && d.room >= 100 && d.scrolls, JSON.stringify({ c, d }));
      check(`${tag}: the bar ends below the top row, clear of the view control, on a solid ground, and the small view stays as it was`, d.bar[1] >= d.top + 8 && d.bar[3] <= h && !d.pads && d.solid && JSON.stringify(a.pip) === JSON.stringify(d.pip), JSON.stringify({ a, d }));
      await u.focus('#sweepMore'); await u.keyboard.press('Escape'); await u.waitForTimeout(300); const e = await look();
      check(`${tag}: Esc gives the icons back, with the focus on ⋯`, e.as === 'I' && !e.peek && e.on === 'grow' && JSON.stringify(a.pip) === JSON.stringify(e.pip), JSON.stringify(e));
    }
    // the keyboard: whatever has the focus is never under the bar; it gives way
    await set(740, 360, 'W'); await ask(); await u.click('#sweepMore'); await u.waitForTimeout(300);
    { const under = () => u.evaluate(() => { const a = document.activeElement, W = document.getElementById('win-sweep'); if (a === document.body || W.contains(a)) return ''; const r = a.getBoundingClientRect(), w = W.getBoundingClientRect(); return W.classList.contains('peek') && r.left < w.right && w.left < r.right && r.top < w.bottom && w.top < r.bottom ? a.id || a.className || a.tagName : ''; });
      const hid = []; let gone = 0; await u.focus('#sweepMore');
      for (let i = 0; i < 80 && !gone; i++) { await u.keyboard.press('Tab'); await u.waitForTimeout(30); const x = await under(); if (x) hid.push(x); if (!(await look()).peek) gone = i + 1; }
      const z = await look(); check('#1081 740x360: when Tab takes the focus out of the bar onto something it covers, the bar gives way and the focus stays there', gone > 0 && !hid.length && z.as === 'I' && z.on !== 'BODY', JSON.stringify({ gone, hid, z })); }
    // a taller page gives back the icons; with 120 px or more free the bar opens above the small view's corner, as before
    await set(740, 360, 'W'); await ask(); await u.setViewportSize({ width: 740, height: 700 }); await u.waitForTimeout(400);
    { const z = await look(); check('#1081: a page that gets taller gives the icons back, with the focus on ⋯', z.as === 'I' && !z.peek && z.on === 'grow', JSON.stringify(z)); }
    await set(740, 700, 'T'); await ask();
    { const z = await look(); check('#1081 740x700: with room above the small view\'s corner the bar still opens there, 8 px clear of it', z.peek && z.bar[3] === 700 - 248 && !z.cut, JSON.stringify(z)); }
    await set(1024, 600, 'T', 'W'); await ask();
    { const z = await look(); check('#1081 1024x600: the bar still opens in its own place on the bottom edge, no peek', z.as === 'W' && !z.peek && z.bar[0] === 76 && z.bar[3] === 588 && !z.cut, JSON.stringify(z)); }
    check('#1081: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- BPD-100 (#1107; UI-W15, UI-A24, WCAG 2.4.11, 2.4.3): on a taller page too, Tab never puts the focus under the Sweep bar's opened words ----------
  {
    const u = await openPage(b, srv.url, { width: 390, height: 844 }); await waitRows(u);
    await u.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 90000 });
    const open = async place => { await u.mouse.move(5, 5); await u.evaluate(place => { __shell.go(place); __shell.setState('drawing', 'W'); __shell.setState('inputs', 'I'); __shell.setState('pip', 'T'); __shell.setState('sweep', 'T'); __shell.setState('sweep', 'W');
      if (document.getElementById('win-sweep').dataset.more === '1') document.getElementById('sweepMore').click(); }, place); await u.waitForTimeout(400);
      await u.click('#win-sweep .s-icons [data-ic="grow"]'); await u.waitForTimeout(300); await u.click('#sweepMore'); await u.waitForTimeout(300); await u.focus('#sweepMore'); };
    const at = () => u.evaluate(() => { const a = document.activeElement, W = document.getElementById('win-sweep'), r = a.getBoundingClientRect(), w = W.getBoundingClientRect(), peek = W.classList.contains('peek');
      return { on: a.id || a.getAttribute('aria-label') || a.textContent.trim().slice(0, 30) || a.tagName, body: a === document.body, shown: r.width > 0 && r.height > 0, peek, as: W.dataset.state,
        whole: peek && !W.contains(a) && a !== document.body && r.left >= w.left - 1 && r.right <= w.right + 1 && r.top >= w.top - 1 && r.bottom <= w.bottom + 1 }; });
    for (const place of ['truss', 'analysis']) for (const key of ['Tab', 'Shift+Tab']) {
      await open(place); const o = await at(), hid = []; let gone = 0, z = null;
      for (let i = 0; i < 80 && !gone; i++) { await u.keyboard.press(key); await u.waitForTimeout(30); z = await at(); if (z.whole) hid.push(z.on); if (!z.peek) gone = i + 1; }
      const tag = `#1107 390x844, ${place}, Sweep settings open, ${key}`;
      check(`${tag}: no control with the focus is wholly under the bar; the bar gives way to its icons`, o.peek && !hid.length && gone > 0 && z.as === 'I', JSON.stringify({ o, gone, hid: hid.slice(0, 5), z }));
      await u.waitForTimeout(500); const e = await at();
      check(`${tag}: the focus stays on a control that shows, never on the page`, gone > 0 && !z.body && !e.body && e.shown, JSON.stringify({ z, e }));
    }
    for (const [place, pic] of [['truss', '#draw'], ['analysis', '#tradeCanvas']]) { await open(place); await u.focus(pic); await u.waitForTimeout(300);
      const z = await at(); check(`#1107 390x844, ${place}: with the focus on the picture itself the bar stays open`, z.peek && z.as === 'W' && '#' + z.on === pic, JSON.stringify(z)); }
    // a dialog opened from the bar lies over it: the bar stays, so closing the dialog gives the focus back to its key
    await open('truss'); await u.focus('#abOpen'); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
    { const shown = await visible(u, '#abModal'), d = await at(); await u.keyboard.press('Escape'); await u.waitForTimeout(400); const z = await at();
      check('#1107: a dialog opened from the bar leaves it open, and Esc gives the focus back to the key that opened it', shown && d.peek && !(await visible(u, '#abModal')) && z.peek && z.on === 'abOpen', JSON.stringify({ shown, d, z })); }
    check('#1107: no script errors', u.errs.length === 0, u.errs.join(' | ')); await u.close();
  }

  // ---------- ?layout=classic keeps the v61 page ----------
  const c = await openPage(b, srv.url + '?layout=classic');
  check('?layout=classic: the v61 page, no #stage', await c.evaluate(() => !document.getElementById('stage') && !window.SHELL_ON) && await visible(c, 'header.top'));
  await c.close();
} finally {
  await b.close(); srv.close();
}
const fails = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} shell checks passed`);
process.exit(fails.length ? 1 : 0);
