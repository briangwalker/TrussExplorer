// balsaPixel 1.0, step 3 piece 1: the sweep bar (UI-A2, UI-W15, UI-W16, UI-S5, UI-S9, UI-W20)
import { serve, browser, openPage, waitRows, checker, SHOTS } from './harness.mjs';
import path from 'path';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const box = (p, q) => p.evaluate(q => { const all = [...document.querySelectorAll(q)]; const e = all.find(x => x.getBoundingClientRect().width > 0 && !x.closest('[hidden]')) || all[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, vis: r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]') }; }, q);
const hit = (a, c) => !!a && !!c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
const inside = (a, c) => !!a && !!c && a.l >= c.l - 1 && a.r <= c.r + 1 && a.t >= c.t - 1 && a.b <= c.b + 1;
const allIn = p => p.evaluate(() => { const W = document.getElementById('win-sweep'), r = W.getBoundingClientRect(); const out = [...W.querySelectorAll('button')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; }).map(e => { const q = e.getBoundingClientRect(); return { id: e.id || e.dataset.ic || e.textContent.trim().slice(0, 12), over: Math.max(r.left - q.left, q.right - r.right, r.top - q.top, q.bottom - r.bottom) }; }).filter(x => x.over > 1); return { out, state: W.dataset.state, fit: W.dataset.fit || '', w: r.width, vw: innerWidth }; });

// RMA-33 (TE-B-978): pages are opened ahead. Each page is opened exactly as before (openPage, its starter sweep, then for a theme
// step the theme set and the reload), but the next AHEAD pages open while the one before is being checked, so their starter sweeps
// (about 10 s each, most of this file's time) run beside the checks instead of before them. Every page is still its own browser
// context, used by one step only, and every step's checks and waits after the page is open are as before.
const setTheme = (p, t) => p.evaluate(t => { const s = document.getElementById('themeSel'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true })); }, t);
const fresh = (w, h) => async () => { const p = await openPage(b, srv.url, { width: w, height: h }); await waitRows(p); return p; };
const themed = (th, w, h, always) => async () => {
  const p = await openPage(b, srv.url, { width: w, height: h }); await waitRows(p); await p.waitForTimeout(300);
  if (always || th !== 'wireframe') { await setTheme(p, th); await p.waitForTimeout(300); await p.reload(); await waitRows(p); }
  return p;
};
const THEMES = ['wireframe', 'notebook-calc'], VIEWPORTS = [[1440, 900], [1366, 900], [1024, 768], [390, 844]], FITS = [[700, 800], [740, 800], [948, 800], [1100, 800]];
// the pages in the order the steps below take them; a theme-fit step takes its own page and then the fresh 1366 page it may need (q)
const plan = [
  ...VIEWPORTS.map(([w, h]) => fresh(w, h)),
  ...THEMES.flatMap(th => FITS.flatMap(([w, h]) => [themed(th, w, h, true), themed(th, 1366, 900, true)])),
  ...THEMES.flatMap(th => [740, 800].map(() => themed(th, 1366, 900, true))),
  ...THEMES.flatMap(th => [700, 740].map(() => themed(th, 1366, 900, false))),
  ...THEMES.flatMap(th => ['load', 'forced'].map(() => themed(th, 1366, 900, false))),
];
const AHEAD = 2, opening = [];
let planned = 0;
const nextPage = () => {
  const fill = () => { while (opening.length < AHEAD + 1 && planned < plan.length) { const pr = plan[planned++](); pr.catch(() => {}); opening.push(pr); } };
  fill(); const pr = opening.shift(); fill();
  if (!pr) throw new Error('sweepbar: more pages taken than planned');
  return pr;
};

try {
  // UI-W15 (#534): the bar's width is checked at 1440, 1366 and 1024; the run / pilot steps below run once, at 1366
  for (const [w, h] of VIEWPORTS) {
    const tag = `${w}x${h}`, phone = w < 700, full = w === 1366;
    const p = await nextPage(); await p.waitForTimeout(500);
    for (const place of ['truss2d', 'truss3d', 'analysis']) {
      if (place === 'truss3d') { await p.evaluate(() => { const e = document.querySelector('[data-go="3d"], #mode3d, [data-mode="3d"]'); if (e) e.click(); }); await p.waitForTimeout(300); }
      if (place === 'analysis') { await p.evaluate(() => { const e = document.querySelector('#shellNav [data-go="analysis"]'); if (e) e.click(); }); await p.waitForTimeout(600); }
      const W = await box(p, '#win-sweep'), stage = await box(p, '#stage');
      const t = `${tag} ${place}`;
      check(`${t}: the sweep bar is on screen, bottom-left (UI-A2)`, !!W && W.vis && inside(W, stage) && W.l < stage.w * 0.6 && W.b > stage.b - 24, JSON.stringify(W));
      const run = await box(p, '#win-sweep #runSweep, #win-sweep [data-ic="run"]');
      check(`${t}: Run sweep is inside the bar`, !!run && run.vis && inside(run, W), JSON.stringify([run, W]));
      if (!phone) {
        check(`${t}: the bar is 640 px at most and never wider than 40 % of the stage (UI-W15, #534)`, W.w <= 641 && W.w <= 0.4 * stage.w + 1, JSON.stringify([W, stage.w]));
        const more = await box(p, '#win-sweep #sweepMore');
        check(`${t}: Run sweep and Sweep settings stay on screen`, !!more && more.vis && inside(more, stage) && inside(run, stage), JSON.stringify([more, run]));
        check(`${t}: the bar's content is one row: its parts sit on one line`, await p.evaluate(() => { const k = [...document.querySelectorAll('#win-sweep .s-sum > *')].filter(e => e.getBoundingClientRect().width > 0); const m = k.map(e => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; }); return k.length >= 3 && Math.max(...m) - Math.min(...m) < 14; }));
        check(`${t}: Run sweep keeps one line; the count line is what ellipsises (UI-W15)`, run.h < 34, JSON.stringify(run));
        check(`${t}: every button of the bar lies inside the bar`, (await allIn(p)).out.length === 0, JSON.stringify(await allIn(p)));
        check(`${t}: the bar has no grip (UI-W20)`, await p.evaluate(() => !document.querySelector('#win-sweep .grip')));
        const pip = { l: stage.r - 360, t: stage.b - 240, r: stage.r, b: stage.b };
        check(`${t}: the bar stays out of the bottom-right PIP area (UI-W16)`, !hit(W, pip), JSON.stringify([W, pip]));
      }
      for (const q of ['#shellNav', '#resCard', '#win-drawing:not([hidden])', '#win-view:not([hidden])', '#win-inputs:not([hidden])', '.navcube, .navpad, #viewCtl, [data-part="view-control"]']) {
        const o = await box(p, q);
        if (o && o.vis && o.w > 0) check(`${t}: the bar does not overlap ${q.split(':')[0]}`, !hit(W, o), JSON.stringify([W, o]));
      }
    }
    if (full) {
      // back to Truss 2D: the words state carries the whole bar
      await p.evaluate(() => { const e = document.querySelector('#shellNav [data-go="truss"]'); if (e) e.click(); }); await p.waitForTimeout(500);
      check(`${tag}: the count line shows in the bar`, /designs|Step is 0/.test(await p.textContent('#win-sweep .s-sum #sweepCount')));
      check(`${tag}: Settings stay folded until asked`, !(await box(p, '#win-sweep .s-bd')).vis);
      await p.click('#sweepMore'); await p.waitForTimeout(200);
      check(`${tag}: Sweep settings opens the old sweep body in the same window`, (await box(p, '#win-sweep .s-bd')).vis && await p.evaluate(() => document.getElementById('win-sweep').contains(document.getElementById('bigSearch'))));
      await p.click('#sweepMore'); await p.waitForTimeout(200);
      // UI-S5: out of date stripes the bar orange; a fresh sweep clears it
      await p.evaluate(() => { const i = document.getElementById('height'); if (i) { i.value = String(+i.value + 1); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } });
      await p.waitForTimeout(400);
      // a first sweep exists only after a run: run one, then change an input
      await p.evaluate(() => { document.getElementById('runSweep').click(); }); await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 }); await p.waitForTimeout(400);
      check(`${tag}: after a sweep the bar is not striped`, await p.evaluate(() => !document.getElementById('win-sweep').classList.contains('stale')));
      // auto re-run off for this step, so the out-of-date state stays long enough to see (it would re-run a small sweep after 700 ms)
      await p.evaluate(() => { const a = document.getElementById('autoRerun'); if (a && a.checked) { a.checked = false; a.dispatchEvent(new Event('change', { bubbles: true })); } });
      // book length, not height: the default sweep sweeps height and overlap, so changing those doesn't put it out of date
      await p.evaluate(() => { const i = document.getElementById('bookLen'); i.value = String(+i.value + 2); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(900);
      check(`${tag}: UI-S5 out of date: the bar stripes orange`, await p.evaluate(() => document.getElementById('win-sweep').classList.contains('stale') && document.querySelector('.staleMsg').hidden === false));
      // UI-S9: a pilot shows its progress and Cancel in the bar
      await p.evaluate(() => { document.getElementById('bigCap').value = 1000; document.getElementById('bigCap').dispatchEvent(new Event('change', { bubbles: true })); });
      await p.evaluate(() => document.getElementById('bigSearch').click());
      await p.waitForFunction(() => !document.getElementById('bigCancel').hidden || document.getElementById('bigMsg').textContent.length > 0, null, { timeout: 20000 }).catch(() => {});
      const cancel = await box(p, '#win-sweep .s-sum #bigCancel'), msg = await box(p, '#win-sweep .s-sum #bigMsg'), pr = await box(p, '#win-sweep .s-sum .te-sweepprog');
      check(`${tag}: a running pilot shows the progress bar and Cancel in the bar`, !!cancel && !!msg && !!pr && inside(pr, await box(p, '#win-sweep')), JSON.stringify([cancel, msg, pr]));
      if (cancel && cancel.vis) { await p.evaluate(() => document.getElementById('bigCancel').click()); await p.waitForTimeout(1500); }
      await p.screenshot({ path: path.join(SHOTS, 'sweepbar-1366.png') });
    } else if (phone) {
      check(`${tag}: on a phone the bar starts as icons with ▶`, await p.evaluate(() => document.getElementById('win-sweep').dataset.state === 'I' && !!document.querySelector('#win-sweep [data-ic="run"]')));
      await p.screenshot({ path: path.join(SHOTS, 'sweepbar-390.png') });
    }
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // UI-W15 with UI-W16 (UI Designer's MUST on #538): every control of the bar lies inside the bar. Where the 40 % cap leaves less than the
  // words state needs (700-770 px with Inputs as icons), the bar opens one state smaller, icons with ▶; at 1100 (Inputs open) the same rule holds.
  // FVL MUST on #538: the same checks in a Notebook theme, whose thick bezel and 2 px button borders the fit must count (948: the words
  // used to be kept at a 379 px bar that was 5-10 px too narrow).
  // since 75a the default theme is Notebook + Calculator, so Wireframe is picked like any other theme below
  for (const th of THEMES) for (const [w, h] of FITS) {
    const tag = `${th} ${w}x${h}`;
    const p = await nextPage(), qP = nextPage();
    await p.waitForTimeout(500);
    check(`${tag}: the theme is ${th}`, await p.evaluate(() => document.getElementById('stage').dataset.theme) === th);
    const r = await allIn(p);
    check(`${tag}: every button of the sweep bar lies inside the bar (UI-W15, UI-W16)`, r.out.length === 0, JSON.stringify(r));
    const W = await box(p, '#win-sweep'), stage = await box(p, '#stage');
    check(`${tag}: the bar is 640 px at most and never wider than 40 % of the stage`, W.w <= 641 && W.w <= 0.4 * stage.w + 1, JSON.stringify([W, stage.w]));
    if (r.fit === 'I') {
      check(`${tag}: a bar that doesn't fit shows ▶ Run the sweep as an icon`, !!(await box(p, '#win-sweep [data-ic="run"]'))?.vis);
      check(`${tag}: in the fitted icons state '‹ Shrink Sweep to icons' is hidden (UI-W15 1.5.13)`, await p.evaluate(() => { const e = document.querySelector('#win-sweep .s-ph [data-step="shrink"]'); return !e || e.hidden || e.getBoundingClientRect().width === 0; }));
      // ⋯ is the person asking for the words: the bar uses the room beside the windows, every button inside it and on screen
      await p.click('#win-sweep [data-ic="grow"]'); await p.waitForTimeout(300);
      const g = await allIn(p), G = await box(p, '#win-sweep'), more = await box(p, '#win-sweep #sweepMore'), dr = await box(p, '#win-drawing:not([hidden])');
      check(`${tag}: after ⋯ the bar shows its words, every button inside it`, g.state === 'W' && g.out.length === 0 && !!more && more.vis && inside(more, stage), JSON.stringify([g, more]));
      check(`${tag}: after ⋯ the bar stays clear of Drawing`, !dr || !dr.vis || !hit(G, dr), JSON.stringify([G, dr]));
      // a wider stage gives the words back without a click (the saved state was words all along)
      await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(500);
      const k = await allIn(p);
      check(`${tag}: resized to 1366 the bar is words again, every button inside`, k.state === 'W' && k.fit === '' && k.out.length === 0, JSON.stringify(k));
      // on a fresh page at 1366 (the ⋯ choice above is kept in memory on this one)
      const q = await qP; await q.waitForTimeout(300);
      // focus follows a resize switch (UI-W15 1.5.13, QA note 1): Sweep settings -> ⋯ -> Sweep settings, Run sweep -> ▶ -> Run sweep
      for (const [from, to] of [['#sweepMore', 'grow'], ['#runSweep', 'run']]) {
        await q.focus(from); await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(500);
        const a = await q.evaluate(() => { const e = document.activeElement; return { ic: e.dataset.ic || '', id: e.id, fit: document.getElementById('win-sweep').dataset.fit }; });
        check(`${tag}: a resize to icons moves focus from ${from} to [data-ic=${to}], not <body>`, a.fit === 'I' && a.ic === to, JSON.stringify(a));
        await q.setViewportSize({ width: 1366, height: 900 }); await q.waitForTimeout(500);
        const z = await q.evaluate(() => '#' + document.activeElement.id);
        check(`${tag}: and back to words it is on ${from} again`, z === from, z);
      }
      await q.close();
      check(`${tag}: at 1366 '‹ Shrink' is back in the words state`, await p.evaluate(() => { const e = document.querySelector('#win-sweep .s-ph [data-step="shrink"]'); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; }));
    }
    else await (await qP).close();   // this width fitted without icons, so the fresh 1366 page isn't needed
    check(`${tag}: Run sweep keeps one line`, await p.evaluate(() => { const e = document.getElementById('runSweep'); const r = e.getBoundingClientRect(); return r.width === 0 || r.height < 34; }));
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // QA MUST on #538 (TE-B-714, TE-B-715): load at 1366, so Inputs opens in words, then resize to 740 / 800. If the bar has fallen to
  // icons, Enter on ⋯ must show the words with Sweep settings inside the bar and focused (Inputs goes to icons to make room, UI-W16),
  // and Enter on Sweep settings opens it. ⋯ never does nothing.
  for (const th of THEMES) for (const w of [740, 800]) {
    const tag = `${th} 1366->${w}`;
    const p = await nextPage();
    await p.waitForTimeout(400);
    check(`${tag}: the theme is ${th}`, await p.evaluate(() => document.getElementById('stage').dataset.theme) === th);
    check(`${tag}: at 1366 Inputs opens in words`, await p.evaluate(() => document.getElementById('win-inputs').dataset.state === 'W'));
    await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(500);
    const r0 = await allIn(p);
    if (r0.fit === 'I') {
      await p.focus('#win-sweep [data-ic="grow"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    }
    const g = await allIn(p), G = await box(p, '#win-sweep'), stage = await box(p, '#stage'), more = await box(p, '#win-sweep #sweepMore');
    check(`${tag}: after Enter on ⋯ the bar shows its words (was fit '${r0.fit}')`, g.state === 'W' && g.fit === '', JSON.stringify(g));
    check(`${tag}: Sweep settings is on screen and inside the bar`, !!more && more.vis && inside(more, G) && inside(more, stage), JSON.stringify([more, G]));
    check(`${tag}: every button of the bar lies inside the bar`, g.out.length === 0, JSON.stringify(g));
    if (r0.fit === 'I') check(`${tag}: focus is on Sweep settings`, await p.evaluate(() => document.activeElement && document.activeElement.id === 'sweepMore'));
    else await p.focus('#sweepMore');
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    check(`${tag}: Enter on Sweep settings opens it`, await p.evaluate(() => document.getElementById('sweepMore').getAttribute('aria-expanded') === 'true') && (await box(p, '#win-sweep .s-bd')).vis);
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // BPD-20 (TE-B-733, UI-W15 1.5.14): when the words don't fit even with Inputs as icons, ⋯ opens them as a peek over the picture
  // (UI-W17's dashed edge). With Inputs and Drawing both in words there is no room at 700 / 740 in either theme (with Drawing as icons
  // the room beside the windows always fits, so no width reaches the peek with one side window). The peek never covers the top bar,
  // the results card, the view control or the PIP reserve; Esc (focus back on ⋯), a click outside or a wider stage ends it.
  const peekInfo = p => p.evaluate(() => { const W = document.getElementById('win-sweep'), r = W.getBoundingClientRect(), a = document.activeElement; return { peek: W.classList.contains('peek'), state: W.dataset.state, fit: W.dataset.fit || '', dashed: getComputedStyle(W).borderTopStyle, l: r.left, r: r.right, t: r.top, b: r.bottom, foc: a ? (a.id || a.dataset.ic || a.tagName) : '' }; });
  for (const th of THEMES) for (const w of [700, 740]) {
    const tag = `${th} peek 1366->${w}`;
    const p = await nextPage();
    await p.waitForTimeout(400);
    if (await p.evaluate(() => document.getElementById('win-drawing').dataset.state !== 'W')) { await p.click('#win-drawing [data-step="grow"]'); await p.waitForTimeout(300); }
    check(`${tag}: Inputs and Drawing open in words at 1366`, await p.evaluate(() => document.getElementById('win-inputs').dataset.state === 'W' && document.getElementById('win-drawing').dataset.state === 'W'));
    await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(500);
    const r0 = await allIn(p);
    check(`${tag}: the bar is fitted to icons first`, r0.fit === 'I', JSON.stringify(r0));
    const openPeek = async () => { await p.focus('#win-sweep [data-ic="grow"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); return peekInfo(p); };
    let k = await openPeek();
    const stage = await box(p, '#stage'), G = await box(p, '#win-sweep'), more = await box(p, '#win-sweep #sweepMore');
    check(`${tag}: Enter on ⋯ opens the words as a peek (dashed edge)`, k.peek && k.state === 'W' && k.fit === '' && k.dashed === 'dashed', JSON.stringify(k));
    check(`${tag}: Inputs went one state smaller first (UI-W16)`, await p.evaluate(() => document.getElementById('win-inputs').dataset.state === 'I'));
    check(`${tag}: Sweep settings is inside the peek, on screen and focused`, !!more && more.vis && inside(more, G) && inside(G, stage) && k.foc === 'sweepMore', JSON.stringify([more, G, k.foc]));
    check(`${tag}: every button of the peek lies inside it`, (await allIn(p)).out.length === 0, JSON.stringify(await allIn(p)));
    const pip = { l: stage.r - 360, t: stage.b - 240, r: stage.r, b: stage.b };
    check(`${tag}: the peek stays out of the PIP reserve`, !hit(G, pip), JSON.stringify([G, pip]));
    for (const q of ['#shellNav', '#resCard', '.navcube, .navpad, #viewCtl, [data-part="view-control"]']) {
      const o = await box(p, q);
      if (o && o.vis && o.w > 0) check(`${tag}: the peek does not cover ${q.split(',')[0]}`, !hit(G, o), JSON.stringify([G, o]));
    }
    // Sweep settings opens inside the peek and still stops under the top row
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    const G2 = await box(p, '#win-sweep'), card = await box(p, '#resCard'), nav = await box(p, '#shellNav');
    check(`${tag}: with Sweep settings open the peek stays under the top bar and the results card`, (!card || !hit(G2, card)) && (!nav || !hit(G2, nav)) && inside(G2, stage), JSON.stringify([G2, card, nav]));
    await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    // the pointer leaving the peek doesn't close it (it is not a hover peek)
    await p.mouse.move(G.l + 20, G.t + 10); await p.mouse.move(w / 2, 120); await p.waitForTimeout(700);
    check(`${tag}: moving the pointer off the peek leaves it open`, (await peekInfo(p)).peek);
    // the peek keeps the bar's own Tab order: Shift+Tab from Sweep settings stays inside it, on a control on screen
    await p.focus('#sweepMore'); await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(100);
    check(`${tag}: Shift+Tab from Sweep settings stays inside the peek`, await p.evaluate(() => { const e = document.activeElement, W = document.getElementById('win-sweep'); return W.classList.contains('peek') && W.contains(e) && e.getBoundingClientRect().width > 0; }));
    await p.focus('#sweepMore');
    // Esc gives back the icons and puts focus on ⋯
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    k = await peekInfo(p);
    check(`${tag}: Esc ends the peek: icons again, focus on ⋯`, !k.peek && k.fit === 'I' && k.foc === 'grow', JSON.stringify(k));
    // a click outside the bar ends it
    k = await openPeek(); check(`${tag}: ⋯ opens the peek again`, k.peek, JSON.stringify(k));
    await p.mouse.click(Math.round(w * 0.3), 300); await p.waitForTimeout(300);
    k = await peekInfo(p);
    check(`${tag}: a click outside the bar ends the peek: icons again`, !k.peek && k.fit === 'I', JSON.stringify(k));
    // a wider stage gives the words, with no peek class, and focus stays where it was
    k = await openPeek();
    await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(500);
    k = await peekInfo(p); const g = await allIn(p);
    check(`${tag}: resized to 1366 the bar shows its words with no peek, focus still on Sweep settings`, !k.peek && k.state === 'W' && k.fit === '' && g.out.length === 0 && k.foc === 'sweepMore', JSON.stringify([k, g]));
    check(`${tag}: nothing about the peek is saved`, await p.evaluate(() => !/peek/i.test(JSON.stringify(Object.fromEntries(Object.entries(localStorage))))));
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // #532 (UI-A2, UI-W15, TE-B-774): load at 1366 with the bar in words, then narrow the window to 600, 480, 390, 360 and 320 px: the bar
  // never runs past the stage's right edge and 'Sweep settings' stays reachable (on screen, or the bar is icons / its tab, as a fresh load
  // at that width gives); back at 1366 the words come back. Then the same after ⋯ forced the words at 480 (no room even with Inputs as
  // icons, growSweep step 3): a narrower stage gives the icons back instead of pushing Sweep settings off the right edge.
  const edge = p => p.evaluate(() => { const W = document.getElementById('win-sweep'), r = W.getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect(); const bs = [...W.querySelectorAll('button')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && !e.closest('[hidden]'); }).map(e => e.getBoundingClientRect().right); const m = document.getElementById('sweepMore'), mr = m && m.getBoundingClientRect(); return { r: r.right, stR: st.right, btnR: Math.max(0, ...bs), state: W.dataset.state, fit: W.dataset.fit || '', more: !!mr && mr.width > 0 && mr.left >= st.left - 1 && mr.right <= st.right + 1 && !m.closest('[hidden]') }; });
  const narrowOk = r => r.r <= r.stR + 0.5 && r.btnR <= r.stR + 0.5 && (r.more || r.state === 'I' || r.state === 'T');
  for (const th of THEMES) for (const mode of ['load', 'forced']) {
    const p = await nextPage();
    await p.waitForTimeout(400);
    let tag = `${th} 1366 (${mode})`;
    check(`${tag}: the bar starts in words`, (await edge(p)).state === 'W');
    let widths = [600, 480, 390, 360, 320];
    if (mode === 'load') await p.focus('#sweepMore');   // focus starts inside the bar, so 'focus stays in the bar' below means something (UI Designer SHOULD on #571)
    if (mode === 'forced') {
      await p.setViewportSize({ width: 480, height: 900 }); await p.waitForTimeout(500);
      await p.focus('#win-sweep [data-ic="grow"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const f = await edge(p);
      check(`${th} 480: ⋯ shows the words, Sweep settings on screen and focused`, f.state === 'W' && f.more && await p.evaluate(() => document.activeElement.id === 'sweepMore'), JSON.stringify(f));
      check(`${th} 480: with no room even with Inputs as icons the words open as the peek (BPD-20)`, await p.evaluate(() => document.getElementById('win-sweep').classList.contains('peek')));
      widths = [390, 360, 320];
    }
    for (const w of widths) {
      await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(500);
      const r = await edge(p); tag = `${th} ${mode} -> ${w}`;
      check(`${tag}: the bar and its buttons stay inside the stage's right edge; Sweep settings on screen or the bar is icons (#532)`, narrowOk(r), JSON.stringify(r));
      // UI Designer SHOULD on #571: the old form could never fail (the bar can't contain <body>); focus must still be inside the bar
      check(`${tag}: focus stays inside the bar, not dropped to <body>`, await p.evaluate(() => { const a = document.activeElement; return !!a && a !== document.body && document.getElementById('win-sweep').contains(a); }), await p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.dataset.ic || a.tagName) : ''; }));
      if (mode === 'forced') check(`${tag}: a narrower stage closes the peek and gives the icons back (#532)`, await p.evaluate(() => { const W = document.getElementById('win-sweep'); return !W.classList.contains('peek') && (W.dataset.fit === 'I' || W.dataset.state !== 'W'); }));
    }
    if (mode === 'forced') check(`${th} forced -> 320: focus followed Sweep settings to ⋯`, await p.evaluate(() => document.activeElement.dataset.ic === 'grow'));
    await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(500);
    const z = await edge(p);
    check(`${th} ${mode} -> 1366: the words come back, Sweep settings on screen`, z.state === 'W' && z.fit === '' && z.more && narrowOk(z), JSON.stringify(z));
    check(`${th} ${mode}: the saved Sweep state is still words`, await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('se310-truss-v5') || '{}'); const w = s.shell && s.shell.w; return !w || Object.values(w).every(x => !x.sweep || x.sweep === 'W' || x.sweep === 'I'); }));
    check(`${th} ${mode}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // BPD-29 (TE-B-1083, Brian's bug TE-B-1080; UI-A2, UI-W15, UI-T2): with Sweep settings OPEN the bar row kept shrinking under the
  // window's max-height (overflow:hidden gave it no min-height), so Run sweep and Sweep settings were cut off top and bottom; worst in the
  // Calculator screen. For every theme the picker shows (OG aside: it is locked until earned), light and dark, at 1366x900, 1024x768,
  // 800x700 and 390x844, settings closed and open: each key in the bar row is whole inside the row and on top at its centre, and the
  // window's content never runs past the window (the settings body is what scrolls). Where the bar is icons (800 and 390 here) the row
  // is not shown and its icon keys are checked the same way. One page per theme, resized in place.
  {
    const rowKeys = p => p.evaluate(() => {
      const W = document.getElementById('win-sweep'), row = W.querySelector('.s-sum'), R = row.getBoundingClientRect();
      const words = R.height > 0 && getComputedStyle(row).display !== 'none';
      const box = words ? R : W.getBoundingClientRect();
      const keys = words ? ['runSweep', 'sweepMore', 'bigCancel'].map(id => document.getElementById(id)) : [...W.querySelectorAll('.s-icons button')];
      const bad = keys.filter(e => e && e.getBoundingClientRect().width > 0 && !e.closest('[hidden]')).map(e => {
        const q = e.getBoundingClientRect(), x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2, at = document.elementFromPoint(x, y);
        return { id: e.id || e.dataset.ic, t: +(q.top - box.top).toFixed(1), b: +(box.bottom - q.bottom).toFixed(1), top: !!at && (at === e || e.contains(at)) };
      }).filter(k => k.t < -0.5 || k.b < -0.5 || !k.top);
      const shown = keys.filter(e => e && e.getBoundingClientRect().width > 0).length;
      return { words, shown, bad, rowH: +R.height.toFixed(1), over: W.scrollHeight - W.clientHeight };
    });
    // BPD-30 (TE-B-1127; UI-K4, ART-S5, UI-W15): in the same pages, wherever the bar is in words (1366x900 and 1024x768), settings
    // closed and open, light and dark: Tab-focus (keyboard modality) Run sweep and Sweep settings and measure the ring on the pixels,
    // the way a11y.mjs check G does: a clip of the key plus 12 px with focus off, the same clip with focus on, and on each of the four
    // sides the furthest changed pixel outside the key's box. For the measurement only, the ring is painted one probe colour (#f0f), so a
    // dark ring on a dark bezel still reads as changed pixels; its width, offset, style and everything that clips or covers it stay the
    // theme's. Each side must reach within 1 px of outline-width + outline-offset (Notebook + Calculator 3 + 4 = 7, the others 3 + 3 = 6).
    // BPD-32 measures abOpen the same way, with the settings open.
    // RMA-102 (TE-B-2095): only the ring's own pixels count. The ring is #f0f, so a changed pixel that didn't turn pinker (red and blue up
    // against green) is something else that repainted beside the key between the two screenshots, and is left out. `any` is the same reach
    // counted the old way, over every changed pixel; it decides nothing, but shows in a red line whether something else repainted.
    // between (a function run in the page after the first screenshot) and css (added to the probe) are for the two self-checks below.
    const ring = async (p, id, { between, css = '' } = {}) => {
      await p.evaluate(css => { document.activeElement && document.activeElement.blur(); const st = document.createElement('style'); st.id = 'bpd30probe';
        st.textContent = '#stage #win-sweep button:focus-visible{outline-color:#f0f!important}' + css; document.head.appendChild(st); }, css);
      await p.waitForTimeout(80);
      const r = await p.evaluate(id => { const q = document.getElementById(id).getBoundingClientRect(); return { l: q.left, t: q.top, w: q.width, h: q.height }; }, id);
      const M = 12, clip = { x: Math.max(0, Math.floor(r.l) - M), y: Math.max(0, Math.floor(r.t) - M), width: Math.ceil(r.w) + 2 * M, height: Math.ceil(r.h) + 2 * M };
      const shot = async () => (await p.screenshot({ clip, animations: 'disabled', caret: 'hide' })).toString('base64');
      const off = await shot();
      if (between) await p.evaluate(between);
      await p.keyboard.press('Shift'); await p.evaluate(id => document.getElementById(id).focus(), id); await p.waitForTimeout(80);
      const ex = await p.evaluate(id => { const e = document.getElementById(id), cs = getComputedStyle(e); return { want: parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset), fv: e.matches(':focus-visible') }; }, id);
      const on = await shot();
      const o = await p.evaluate(async ([a, b2, r, clip]) => {
        const dec = async s => { const bm = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))], { type: 'image/png' }));
          const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return { d: x.getImageData(0, 0, bm.width, bm.height).data, w: bm.width, h: bm.height }; };
        const A = await dec(a), B = await dec(b2), L = r.l - clip.x, T = r.t - clip.y, R = L + r.w, Bo = T + r.h, o = { top: 0, bottom: 0, left: 0, right: 0 }, any = { ...o };
        const pink = (d, k) => (d[k] + d[k + 2]) / 2 - d[k + 1];
        for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) { const k = (y * A.w + x) * 4;
          if (Math.abs(A.d[k] - B.d[k]) + Math.abs(A.d[k + 1] - B.d[k + 1]) + Math.abs(A.d[k + 2] - B.d[k + 2]) < 24) continue;
          const cx = x + .5, cy = y + .5, inX = cx > L && cx < R, inY = cy > T && cy < Bo;
          for (const s of pink(B.d, k) < pink(A.d, k) + 12 ? [any] : [any, o]) {
            if (inX && cy < T) s.top = Math.max(s.top, T - y); if (inX && cy > Bo) s.bottom = Math.max(s.bottom, y + 1 - Bo);
            if (inY && cx < L) s.left = Math.max(s.left, L - x); if (inY && cx > R) s.right = Math.max(s.right, x + 1 - R); } }
        for (const s of [o, any]) for (const k in s) s[k] = +s[k].toFixed(1); return { ...o, any }; }, [off, on, r, clip]);
      await p.evaluate(() => { document.activeElement && document.activeElement.blur(); document.getElementById('bpd30probe').remove(); });
      return { ...o, ...ex, ok: ex.fv && ['top', 'bottom', 'left', 'right'].every(k => Math.abs(o[k] - ex.want) <= 1) };
    };
    // the long note still ends in an ellipsis inside the row, and the row is one line that never becomes a scroll box (UI-W15)
    const noteCut = p => p.evaluate(() => { const row = document.querySelector('#win-sweep .s-sum'), n = row.querySelector('.note'), cs = getComputedStyle(n), rs = getComputedStyle(row);
      const k = document.getElementById('runSweep').getBoundingClientRect(), R = row.getBoundingClientRect(), N = n.getBoundingClientRect();
      return { ell: cs.textOverflow === 'ellipsis' && cs.overflowX === 'hidden' && cs.whiteSpace === 'nowrap', cut: n.scrollWidth > n.clientWidth + 1, inRow: N.left >= R.left - 1 && N.right <= R.right + 1,
        oneLine: R.height < 2 * k.height, scrollBox: ['auto', 'scroll'].includes(rs.overflowY) || ['auto', 'scroll'].includes(rs.overflowX), sw: n.scrollWidth, cw: n.clientWidth }; });
    const p0 = await fresh(1366, 900)();
    const ids = await p0.evaluate(() => [...document.getElementById('themeSel').options].map(o => o.value).filter(v => v && v !== 'og')); await p0.close();
    check('BPD-29: the theme picker lists the built-in themes', ids.length >= 5, JSON.stringify(ids));
    const pages = await Promise.all(ids.map(th => themed(th, 1366, 900, true)()));
    for (let i = 0; i < ids.length; i++) {
      const th = ids[i], p = pages[i], words = [];
      for (const scheme of ['light', 'dark']) {
        await p.emulateMedia({ colorScheme: scheme });
        for (const [w, h] of [[1366, 900], [1024, 768], [800, 700], [390, 844]]) {
          await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350);
          for (const open of [false, true]) {
            if (await p.evaluate(() => document.getElementById('win-sweep').dataset.more === '1') !== open) { await p.evaluate(() => document.getElementById('sweepMore').click()); await p.waitForTimeout(250); }
            const r = await rowKeys(p); if (w >= 1024 && r.words) words.push(`${scheme} ${w} ${open}`);
            const tag = `BPD-29 ${th} ${scheme} ${w}x${h} settings ${open ? 'open' : 'closed'}`;
            check(`${tag}: every key of the bar is whole inside its row and on top (UI-A2, UI-W15, TE-B-1080)`, r.shown > 0 && r.bad.length === 0, JSON.stringify(r));
            check(`${tag}: the window's content stays inside the window (the settings body scrolls)`, r.over <= 1, JSON.stringify(r));
            if (w >= 1024 && r.words) {
              const t30 = `BPD-30 ${th} ${scheme} ${w}x${h} settings ${open ? 'open' : 'closed'}`;
              for (const id of ['runSweep', 'sweepMore']) { const g = await ring(p, id);
                check(`${t30}: ${id}'s focus ring reads whole on all four sides (UI-K4, ART-S5)`, g.ok, JSON.stringify(g)); }
              // BPD-32 (TE-B-1168; UI-K4, WCAG 2.4.11): with the settings open, their first control (abOpen) sits at the top of the settings
              // body, a scroll box; its ring must read whole there too (the Notebook looks showed 0 px of 7 at the top)
              if (open) { const g = await ring(p, 'abOpen');
                check(`BPD-32 ${th} ${scheme} ${w}x${h} settings open: abOpen's focus ring reads whole on all four sides, top included (UI-K4)`, g.ok, JSON.stringify(g)); }
              // RMA-102 (TE-B-2095): the measurement checks itself, once. (a) The bar's top edge turns green between the two screenshots: the
              // old count reads it as ring (that proves the repaint is inside the clip), and the ring still reads whole. (b) The ring is cut
              // off along the key's top edge: 0 px there, whole on the other three sides, and the check says not whole.
              if (th === 'wireframe' && scheme === 'light' && w === 1366 && open) {
                const a = await ring(p, 'sweepMore', { between: () => { document.getElementById('win-sweep').style.setProperty('border-top-color', '#0f0', 'important'); } });
                await p.evaluate(() => document.getElementById('win-sweep').style.removeProperty('border-top-color'));
                check('RMA-102 (a): the bar\'s edge repaints beside Sweep settings while its ring is measured, and the ring still reads whole', a.ok && a.any.top > a.want + 1, JSON.stringify(a));
                const c = await ring(p, 'sweepMore', { css: '#stage #win-sweep #sweepMore:focus-visible{clip-path:inset(0 -20px -20px -20px)!important}' });
                check('RMA-102 (b): a ring cut off at the top reads 0 px there and not whole', !c.ok && c.fv && c.top === 0 && ['bottom', 'left', 'right'].every(k => Math.abs(c[k] - c.want) <= 1), JSON.stringify(c));
              }
              if (w === 1024) { const n = await noteCut(p);
                check(`${t30}: the note still ends in an ellipsis inside a one-line row that is no scroll box (UI-W15)`, n.ell && n.cut && n.inRow && n.oneLine && !n.scrollBox, JSON.stringify(n)); }
            }
          }
        }
      }
      check(`BPD-29 ${th}: the bar is in words at 1366 and 1024, so the row itself is checked there`, words.length === 8, JSON.stringify(words));
      check(`BPD-29 ${th}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close();
    }
  }
  // BPD-61 (#803, TE-B-2043; UI-W6): "N designs to test" follows every sweep range as it is edited. For each range on its own, in 2D and
  // 3D: edit from, to and step the way typing does (an input event), and the count changes at once, to the same words that switching
  // sweep off and on gives. The ranges are read off the page's own boxes, so a new range with no line in EDITS is a failure here.
  {
    // k: [from, to, step], then the new from, to and step, one after the other. Each edit gives another number of values.
    const EDITS = { H: [[10, 30, 10], 0, 40, 5], T: [[10, 30, 10], 0, 40, 5], Q: [[-20, 0, 10], -30, 10, 5], D: [[-10, 10, 10], -20, 20, 5], R: [[0.8, 1, 0.1], 0.7, 1.1, 0.05],
      A: [[60, 80, 10], 50, 90, 5], O: [[20, 40, 10], 10, 50, 5], S: [[10, 30, 10], 0, 40, 5], X: [[60, 100, 20], 40, 120, 10], M: [[2, 3, 0.5], 1.5, 3.5, 0.25],
      K: [[2, 3, 1], 1, 4, 3], F: [[2, 3, 1], 1, 4, 3], Y: [[-10, 10, 10], -20, 20, 5], W: [[50, 70, 10], 40, 80, 5] };
    const p = await fresh(1366, 900)();
    await p.evaluate(() => { const a = document.getElementById('autoRerun'); if (a && a.checked) a.click(); });
    const keys = await p.evaluate(() => [...document.querySelectorAll('input')].map(e => (/^sw([A-Z])0$/.exec(e.id) || [])[1]).filter(Boolean).sort());
    check('BPD-61: every range on the page is tried here', keys.join() === Object.keys(EDITS).sort().join(), keys.join());
    // load position only counts for a point or partial load, and focused sticks only with a focused member
    await p.evaluate(() => { const e = Object.values(__dbg.tr.elems)[0]; __dbg.S.focus = [{ key: e.key, mkey: null, label: 'test member' }]; });
    for (const mode of ['2d', '3d']) {
      await p.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), mode); await p.waitForTimeout(300);
      check(`BPD-61 ${mode}: the page is in ${mode}`, await p.evaluate(() => __dbg.S.anaMode) === mode);
      for (const k of keys.filter(k => EDITS[k] && (mode === '3d' || !'YW'.includes(k)))) {
        const r = await p.evaluate(([k, [base, ...to]]) => {
          const $ = id => document.getElementById(id), sw = k => $(k === 'O' ? 'swVaryOv' : 'swOn' + k), count = () => $('sweepCount').textContent;
          const turn = (k, on) => { if (sw(k).checked !== on) sw(k).click(); };
          const type = (id, v) => { $(id).value = String(v); $(id).dispatchEvent(new Event('input', { bubbles: true })); };
          [...document.querySelectorAll('input[id^="swOn"], #swVaryOv')].forEach(e => { if (e.checked) e.click(); });
          if (k === 'X') { turn('L', true); [...document.querySelectorAll('#swLoad .chip')].forEach(c => { if (c.classList.contains('on') !== /point/i.test(c.textContent)) c.click(); }); }
          ['0', '1', 's'].forEach((e, i) => type('sw' + k + e, base[i])); turn(k, true);
          return ['0', '1', 's'].map((e, i) => { const was = count(); type('sw' + k + e, to[i]); const now = count(); sw(k).click(); sw(k).click(); return { was, now, want: count() }; });
        }, [k, EDITS[k]]);
        ['from', 'to', 'step'].forEach((n, i) => check(`BPD-61 ${mode} ${k}: editing ${n} updates the count at once (#803)`, /^[\d,.]+ designs to test/.test(r[i].now) && r[i].now === r[i].want && r[i].now !== r[i].was, JSON.stringify(r[i])));
      }
    }
    check('BPD-61: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // #766 (UI-W6, ui-spec 1.5.39): one row, no 'Sweep' title line; the window's accessible name stays 'Sweep'; the state key ends the row
  for (const [w, h] of [[1440, 900], [1024, 600]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await waitRows(p); await p.waitForTimeout(400);
    for (const th of ['notebook-calc', 'notebook-calc-calc', 'wireframe', 'blueprint']) {
      await setTheme(p, th);
      for (const place of ['truss', 'analysis']) {
        await p.evaluate(x => __shell.go(x), place); await p.waitForTimeout(400);
        const tag = `#766 ${w}x${h} ${th} ${place}`;
        const r = await p.evaluate(() => {
          const W = document.getElementById('win-sweep'), R = W.getBoundingClientRect(), vis = e => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
          const parts = [...W.querySelectorAll('.s-sum > *, .stp > button')].filter(vis).map(e => { const q = e.getBoundingClientRect(); return { id: e.id || e.dataset.step || e.className, l: q.left, r: q.right, mid: (q.top + q.bottom) / 2 }; });
          const stops = [...W.querySelectorAll('button')].filter(e => vis(e) && !e.disabled).map(e => e.id || e.dataset.step), mids = parts.map(x => x.mid);
          const words = []; const tw = document.createTreeWalker(W, NodeFilter.SHOW_TEXT); while (tw.nextNode()) { const t = tw.currentNode; if (t.data.trim() && t.parentElement.getClientRects().length) words.push(t.data.trim()); }
          return { st: W.dataset.state, tag: W.tagName, name: W.getAttribute('aria-label'), h: Math.round(R.height), spread: Math.max(...mids) - Math.min(...mids), ids: parts.map(x => x.id), stops, over: parts.some((x, i) => i && x.l < parts[i - 1].r - 1), out: parts.some(x => x.l < R.left || x.r > R.right), title: words.includes('Sweep') };
        });
        check(`${tag}: in words the bar is one row, inside the window, no part over another`, r.st === 'W' && r.h <= 62 && r.spread <= 4 && !r.over && !r.out, JSON.stringify(r));
        check(`${tag}: no 'Sweep' title is shown, and the window is still named Sweep`, !r.title && r.tag === 'SECTION' && r.name === 'Sweep', JSON.stringify(r));
        check(`${tag}: Run sweep first, then Sweep settings, then the state key, on screen and in the Tab order`, r.stops[0] === 'runSweep' && r.stops.slice(-2).join() === 'sweepMore,shrink' && r.ids.slice(-1)[0] === 'shrink', JSON.stringify(r.stops));
      }
    }
    await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(300);
    await p.focus('#win-sweep [data-step="shrink"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    const at = () => p.evaluate(() => ({ st: document.getElementById('win-sweep').dataset.state, inBar: !!document.activeElement.closest('#win-sweep') }));
    const i1 = await at(); await p.click('#win-sweep .stp [data-step="grow"]'); await p.waitForTimeout(400); const w1 = await at();
    check(`#766 ${w}x${h}: the state key gives the icons by keyboard with focus kept in the bar, and the words come back`, i1.st === 'I' && i1.inBar && w1.st === 'W' && w1.inBar, JSON.stringify({ i1, w1 }));
    check(`#766 ${w}x${h}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // TE-B-2102 (UI-W16): the bar's own fit gives icons (data-fit="I"), not a tab. Since #833 its 'Sweep' tab showed too, over Run sweep
  for (const [w, h] of [[1024, 768], [1024, 680], [1100, 700]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await waitRows(p); await p.waitForTimeout(500);
    const at = () => p.evaluate(() => {
      const W = document.getElementById('win-sweep'), T = document.querySelector('#stage .tabE[data-tab="sweep"]');
      const run = [...W.querySelectorAll('#runSweep, [data-ic="run"]')].find(e => e.getClientRects().length && e.getBoundingClientRect().width > 0), r = run && run.getBoundingClientRect();
      const over = []; if (r) for (const x of [.1, .3, .5, .7, .9]) for (const y of [.15, .5, .85]) { const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); if (!e || !run.contains(e)) over.push(e ? e.dataset.tab || e.id || e.tagName : 'none'); }
      return { fit: W.dataset.fit || '', st: W.dataset.state, tab: T.getClientRects().length > 0, run: !!r, over };
    });
    for (const place of ['truss', 'analysis', 'truss again']) {
      if (place !== 'truss') { await p.evaluate(g => __shell.go(g), place === 'analysis' ? 'analysis' : 'truss'); await p.waitForTimeout(500); }
      const a = await at();
      check(`TE-B-2102 ${w}x${h}, first visit, ${place}: nothing lies over Run sweep, and the bar has no tab beside it`, a.run && !a.over.length && !a.tab, JSON.stringify(a));
      // at 1024 wide the bar is back in words by then: there the tab was left over from an earlier fit
      if (w === 1100 && place === 'truss') check(`TE-B-2102 ${w}x${h}: the bar is in its fitted icons there, the case the tab was wrongly shown for`, a.fit === 'I', JSON.stringify(a));
    }
    // folded to its tab by the person, the tab is still there, and gives the bar back
    await p.evaluate(() => __shell.setState('sweep', 'T')); await p.waitForTimeout(300);
    const t = await at(); check(`TE-B-2102 ${w}x${h}: folded away, its tab shows`, t.st === 'T' && t.tab, JSON.stringify(t));
    check(`TE-B-2102 ${w}x${h}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const fails = check.results.filter(x => !x.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} sweep-bar checks passed`);
process.exit(fails.length ? 1 : 0);
