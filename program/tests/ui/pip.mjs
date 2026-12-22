// UIE-18 (#619 part 1, TE-B-1231): the PIP window in the bottom-right reserve.
// UI-W7 (its tab, ◂ ⧉ and what it shows, always on screen once it has first opened, three states, the other screen live, numbers only), UI-H5 (one drawing code: the PIP draws
// through TrussApp.drawInto -> renderDrawing and never moves the main view), UI-W16 (the 360 x 240 reserve: the PIP sits inside it and
// nothing else covers it), UI-W20 (the ⋮⋮ grip on the PIP, which moves; on no other window), UI-K1 / UI-K2 (F6 reaches it), UI-H8 (a
// constant height when its content changes).
// Run: python3 build.py && node tests/ui/pip.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const check = checker();
const srv = await serve(undefined, { shell: true });
const b = await browser();
const SIZES = [[1366, 900], [1024, 768], [390, 844]];

// every box on the stage that is on screen, with its name (the PIP's own window and tab are returned apart)
const measure = () => {
  const vw = innerWidth, vh = innerHeight;
  const box = e => { if (!e || e.hidden || e.closest('[hidden]') || !e.getClientRects().length) return null; const c = getComputedStyle(e);
    if (c.display === 'none' || c.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
  const pipW = box(document.getElementById('win-pip')), pipT = box(document.querySelector('.tabE[data-tab="pip"]'));
  const others = [];
  document.querySelectorAll('#stage .s-pan:not(#win-pip), #stage .tabE:not([data-tab="pip"]), #stage #shellNav, #stage #navTabBox, #stage #resCard, #stage .navpad, #stage .navcube, #infoBtn')
    .forEach(e => { const r = box(e); if (r) others.push({ name: e.id || e.className, ...r }); });
  return { vw, vh, pipW, pipT, others, sweep: box(document.getElementById('win-sweep')), state: __shell.state.w[__shell.state.place].pip, place: __shell.state.place };
};
const ov = (a, c) => !!a && !!c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
const inside = (a, c) => !!a && a.l >= c.l - 0.5 && a.r <= c.r + 0.5 && a.t >= c.t - 0.5 && a.b <= c.b + 0.5;
const settle = p => p.waitForTimeout(350);
// UI-H9: a fresh profile has no PIP on Truss until the first time in Analysis. The checks of the PIP in its corner start past the first times,
// as a returning person does, with the PIP in the state this stage width gives it
const past = async p => { await p.evaluate(() => __shell.setState('pip', __shell.state.w[__shell.state.place].pip)); await settle(p); };

for (const [w, h] of SIZES) {
  const tag0 = `${w}x${h}`;
  const p = await openPage(b, srv.url, { width: w, height: h });
  await settle(p);
  for (const view of ['Truss 2D', 'Truss 3D', 'Analysis']) {
    if (view === 'Truss 3D') { await p.evaluate(() => { const s = document.querySelector('[data-sw="t:3"]'); if (s) s.click(); }); }
    if (view === 'Analysis') { await p.evaluate(() => { const s = document.querySelector('[data-sw="t:2"]'); if (s) s.click(); __shell.go('analysis'); }); }
    await settle(p);
    const tag = `${tag0} ${view}`;
    // open the PIP so its window is measured too (a phone and a stage under 1100 px start with the tab only)
    for (const st of ['W', 'T']) {
      await p.evaluate(s => __shell.setState('pip', s), st); await settle(p);
      const m = await p.evaluate(measure);
      const res = { l: m.vw - 360, t: m.vh - 240, r: m.vw, b: m.vh }, stage = { l: 0, t: 0, r: m.vw, b: m.vh };
      check(`${tag} [${st}]: UI-W7: the ◂ ⧉ PIP tab is on screen`, !!m.pipT && inside(m.pipT, stage), JSON.stringify(m.pipT));
      check(`${tag} [${st}]: UI-W16: the tab sits inside the bottom-right reserve`, inside(m.pipT, res), JSON.stringify({ tab: m.pipT, res }));
      if (st === 'W') {
        // UI-S8: on a phone, and under 1100 px where the sweep bar reaches into the reserve's column, the PIP docks above the sweep bar;
        // everywhere else it sits inside the reserve
        const docked = !!m.pipW && !!m.sweep && m.vw < 1100 && inside(m.pipW, stage) && m.pipW.b <= m.sweep.t - 8 + 0.5;
        check(`${tag} [W]: the PIP window is shown inside the reserve, or (under 1100 px) docked 8 px above the sweep bar`, !!m.pipW && (inside(m.pipW, res) || docked), JSON.stringify({ pip: m.pipW, res, sweep: m.sweep }));
        if (m.vw >= 1100) check(`${tag} [W]: at 1100 px and wider it is in the reserve`, inside(m.pipW, res), JSON.stringify({ pip: m.pipW, res }));
        check(`${tag} [W]: the window and its tab never overlap`, !ov(m.pipW, m.pipT), JSON.stringify({ pip: m.pipW, tab: m.pipT }));
      } else check(`${tag} [T]: folded, only the tab shows`, !m.pipW, JSON.stringify(m.pipW));
      const hit = m.others.filter(o => ov(o, m.pipT) || ov(o, m.pipW) || (m.vw >= 700 && st === 'W' && ov(o, { l: m.pipW.l, t: m.pipW.t, r: m.vw, b: m.pipW.b })));
      check(`${tag} [${st}]: UI-W16: nothing else covers the PIP or its tab`, hit.length === 0, JSON.stringify(hit));
    }
  }
  check(`${tag0}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- the states, the drawing, the main view, the height, the grip, F6 (1366 x 900) ----------
{
  const p = await openPage(b, srv.url, { width: 1366, height: 900 });
  await settle(p);
  // UIE-24 part 2: on Truss the PIP shows the other screen, the chart (drawn in a <canvas>); the bridge drawing in the PIP is checked on Analysis
  await past(p); await p.evaluate(() => __shell.go('analysis')); await settle(p);
  const pipInfo = () => p.evaluate(() => {
    const W = document.getElementById('win-pip'), svg = document.getElementById('pipDraw');
    const r = W.getBoundingClientRect();
    return { state: W.dataset.state, hidden: W.hidden || !W.getClientRects().length, h: Math.round(r.height), w: Math.round(r.width),
      mem: svg ? svg.querySelectorAll('.mem').length : -1, mainMem: document.querySelectorAll('#draw .mem').length,
      nodes: __dbg.tr && __dbg.tr.elems ? __dbg.tr.elems.length : null, vb: svg && svg.getAttribute('viewBox'), num: document.getElementById('pipNum').textContent,
      inum: document.getElementById('pipINum'), main: document.getElementById('draw').getAttribute('viewBox') };
  });
  await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
  let i = await pipInfo();
  check('W: the PIP shows a drawing of the loaded design (same member count as the main view)', i.mem > 0 && i.mem === i.mainMem, JSON.stringify({ pip: i.mem, main: i.mainMem }));
  if (i.nodes != null) check('W: ...and as the loaded truss (__dbg.tr)', i.mem === i.nodes, JSON.stringify({ pip: i.mem, tr: i.nodes }));
  check('W: the numbers line is numbers only (Σ mm · kg), no words', /^Σ \d+ mm · [\d.]+ kg$/.test(i.num), i.num);
  const word = await p.evaluate(() => { const W = document.getElementById('win-pip'); const t = [...W.querySelectorAll('.s-bd *')].filter(e => !e.closest('svg')).map(e => e.textContent).join(' ');
    return /[A-Za-z]{3,}/.test(t.replace(/\b(mm|kg)\b/g, '')) ? t : ''; });
  check('W: UI-W7: no words in the PIP\'s body outside the drawing', word === '', word);
  // the main view's viewBox never changes when the PIP draws (UI-H5: drawInto gives the PIP its own viewBox)
  const vb0 = i.main;
  await p.evaluate(() => { __shell.setState('pip', 'T'); __shell.setState('pip', 'W'); TrussApp.drawInto(document.getElementById('pipDraw'), { plain: true }); }); await settle(p);
  i = await pipInfo();
  check('UI-H5: the main drawing\'s viewBox is the same after the PIP draws', i.main === vb0, JSON.stringify({ before: vb0, after: i.main }));
  check('UI-H5: the PIP has its own viewBox', !!i.vb && i.vb !== i.main, JSON.stringify({ pip: i.vb, main: i.main }));
  // a constant height when the content changes: on Truss, on Analysis (the other screen), and after another design loads
  const hT = i.h, iA = i;
  await p.evaluate(() => __shell.go('truss')); await settle(p);
  const iT = await pipInfo();
  await p.evaluate(() => __shell.go('analysis')); await settle(p);
  await p.evaluate(() => { const s = __dbg.S; __dbg.load({ ...JSON.parse(JSON.stringify(s)), panels: (+s.panels || 4) === 6 ? 4 : 6 }); }); await settle(p);
  const iL = await pipInfo();
  check('UI-H8: the PIP keeps its height on Truss, on Analysis and after the design changes', hT > 0 && iT.h === hT && iL.h === hT && !iT.hidden, JSON.stringify({ truss: iT.h, analysis: hT, loaded: iL.h }));
  check('the PIP follows a new design live (member count = the main view\'s)', iL.mem > 0 && iL.mem === iL.mainMem, JSON.stringify({ pip: iL.mem, main: iL.mainMem }));
  check('in Analysis the PIP shows the Truss drawing (members drawn)', iA.mem > 0, String(iA.mem));

  // the three states with the keys: W -> I (numbers, no drawing) -> T (tab only, focus on the tab) -> tab -> W (focus on Shrink)
  await p.click('#win-pip [data-step="shrink"]'); await settle(p);
  const sI = await p.evaluate(() => { const W = document.getElementById('win-pip'); const n = document.getElementById('pipINum'); const bd = W.querySelector('.s-bd');
    return { st: W.dataset.state, shown: !!W.getClientRects().length, num: n.getClientRects().length > 0 && /Σ \d+ mm/.test(n.textContent), body: getComputedStyle(bd).display }; });
  check('I: Shrink gives the icons state: numbers only, no drawing', sI.st === 'I' && sI.shown && sI.num && sI.body === 'none', JSON.stringify(sI));
  await p.click('#win-pip [data-step="shrink"]'); await settle(p);
  const sT = await p.evaluate(() => ({ st: document.getElementById('win-pip').dataset.state, shown: !!document.getElementById('win-pip').getClientRects().length,
    tab: !!document.querySelector('.tabE[data-tab="pip"]').getClientRects().length, foc: document.activeElement && document.activeElement.dataset.tab, exp: document.querySelector('.tabE[data-tab="pip"]').getAttribute('aria-expanded') }));
  check('T: Hide folds it to the tab, focus on the tab (never <body>)', sT.st === 'T' && !sT.shown && sT.tab && sT.foc === 'pip' && sT.exp === 'false', JSON.stringify(sT));
  await p.keyboard.press('Enter'); await settle(p);
  const sW = await p.evaluate(() => ({ st: document.getElementById('win-pip').dataset.state, foc: document.activeElement && document.activeElement.dataset.step, tab: !!document.querySelector('.tabE[data-tab="pip"]').getClientRects().length,
    exp: document.querySelector('.tabE[data-tab="pip"]').getAttribute('aria-expanded'), saved: JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /truss/i.test(k)) || 'null') || '{}') }));
  check('the tab (Enter) opens the words state, focus on Shrink, and the tab stays', sW.st === 'W' && sW.foc === 'shrink' && sW.tab && sW.exp === 'true', JSON.stringify({ st: sW.st, foc: sW.foc, tab: sW.tab, exp: sW.exp }));
  await p.click('.tabE[data-tab="pip"]'); await settle(p);
  check('a click on the tab while the PIP is open folds it back', await p.evaluate(() => document.getElementById('win-pip').dataset.state === 'T'));
  await p.click('.tabE[data-tab="pip"]'); await settle(p);
  check('the tab\'s name says what it does', await p.evaluate(() => /^(Show Your bridge 2D|Fold Your bridge 2D to its tab)$/.test(document.querySelector('.tabE[data-tab="pip"]').getAttribute('aria-label'))));

  // UI-W20: the grip shows on the PIP (it moves) and on no other window
  const grips = await p.evaluate(() => [...document.querySelectorAll('#stage .s-pan .s-ph .grip')].filter(g => g.getClientRects().length).map(g => g.closest('.s-pan').id));
  check('UI-W20: the ⋮⋮ grip shows on the PIP and on no other window', grips.length === 1 && grips[0] === 'win-pip', JSON.stringify(grips));
  const g = await p.evaluate(() => { const r = document.querySelector('#win-pip .grip').getBoundingClientRect(); const w = document.getElementById('win-pip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: w.left, t: w.top }; });
  await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x - 300, g.y - 200, { steps: 5 }); await p.mouse.up(); await settle(p);
  const moved = await p.evaluate(() => { const w = document.getElementById('win-pip').getBoundingClientRect(); return { l: w.left, t: w.top, r: w.right, b: w.bottom, vw: innerWidth, vh: innerHeight }; });
  check('UI-W20: dragging the grip moves the PIP, kept on the stage', Math.abs(moved.l - (g.l - 300)) <= 2 && Math.abs(moved.t - (g.t - 200)) <= 2 && moved.l >= 0 && moved.r <= moved.vw && moved.b <= moved.vh, JSON.stringify({ from: g, to: moved }));
  await p.dblclick('#win-pip .grip'); await settle(p);
  check('a double-click on the grip sends it home', await p.evaluate(() => __shell.pipAt === null && Math.abs(document.getElementById('win-pip').getBoundingClientRect().right - (innerWidth - 36)) <= 1));

  // UI-K1 / UI-K2: F6 reaches the PIP, in order after the sweep bar and before ⓘ, and Shift+F6 comes back; F6 never moves the main view (on Truss)
  await p.evaluate(() => __shell.go('truss')); await settle(p);
  const vbF = await p.evaluate(() => document.getElementById('draw').getAttribute('viewBox'));
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  const seen = [];
  for (let k = 0; k < 14; k++) {
    await p.keyboard.press('F6');
    seen.push(await p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return 'body';
      return a.closest('#win-pip') || (a.dataset && a.dataset.tab === 'pip') ? 'pip' : a.closest('#win-sweep') ? 'sweep' : a.id === 'infoBtn' ? 'info' : a.closest('#shellNav, #navTabBox') ? 'bar' : a.closest('.s-pan') ? a.closest('.s-pan').id : a.id || a.tagName; }));
  }
  const iP = seen.indexOf('pip');
  check('UI-K1: F6 reaches the PIP', iP >= 0, seen.join(' > '));
  check('UI-K1: ...after the sweep bar and before ⓘ', iP > 0 && seen[iP - 1] === 'sweep' && seen[iP + 1] === 'info', seen.join(' > '));
  check('UI-K2: F6 never lands on <body> and wraps back to the top bar', !seen.includes('body') && seen.indexOf('bar') === 0 && seen.lastIndexOf('bar') > 0, seen.join(' > '));
  await p.evaluate(() => document.querySelector('#win-pip [data-step="shrink"]').focus());
  await p.keyboard.press('Shift+F6');
  check('Shift+F6 from the PIP goes back to the sweep bar', await p.evaluate(() => !!document.activeElement.closest('#win-sweep')));
  check('UI-K2: F6 no longer runs the drawing\'s Home view (the main viewBox is unchanged)', await p.evaluate(v => document.getElementById('draw').getAttribute('viewBox') === v, vbF));
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- UI-D7 with UI-A13 (UI Designer MUST on #644 at 26e4f2c): Home leaves the open PIP's box out of its free area ----------
// At 1100 px and wider the PIP opens in words by default, so the first view and Home (⌂) put the three result callouts and the wood pile
// clear of it. Folded, only its tab is kept free. Also ART-T2 (Graphics MUST on #644): the PIP's numbers are 13 px or more in every theme.
{
  const clear = () => {
    const W = document.getElementById('win-pip'), pr = W.getClientRects().length ? W.getBoundingClientRect() : null;
    const T = document.querySelector('.tabE[data-tab="pip"]'), tr = T && T.getClientRects().length ? T.getBoundingClientRect() : null;
    const items = [...document.querySelectorAll('#draw [data-callout] rect, #draw [data-pile]')].map(e => { const r = e.getBoundingClientRect(); return { k: e.closest('[data-callout]') ? 'callout ' + e.closest('[data-callout]').dataset.callout : 'pile', l: r.left, t: r.top, r: r.right, b: r.bottom }; }).filter(r => r.r > r.l);
    const hit = (a, c) => !!c && a.l < c.right - 0.5 && c.left < a.r - 0.5 && a.t < c.bottom - 0.5 && c.top < a.b - 0.5;
    return { n: items.length, onPip: items.filter(i => hit(i, pr)).map(i => i.k), onTab: items.filter(i => hit(i, tr)).map(i => i.k), state: W.dataset.state, vb: document.getElementById('draw').getAttribute('viewBox') };
  };
  for (const [w, h] of [[1366, 900], [1440, 900], [1280, 800]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await past(p); await p.waitForTimeout(400);
    const tag = `UI-D7 ${w}x${h}`;
    let c = await p.evaluate(clear);
    check(`${tag}: the PIP opens in words by default`, c.state === 'W', c.state);
    check(`${tag}: first view: the three callouts and the pile are drawn`, c.n >= 4, String(c.n));
    check(`${tag}: first view: no callout and not the pile under the open PIP`, c.onPip.length === 0 && c.onTab.length === 0, JSON.stringify(c));
    // zoom away, then ⌂ (the 2D pad's Home, or the Home key): the same fit, clear of the PIP
    await p.evaluate(() => { const d = document.getElementById('drawWrap'); d.focus(); });
    await p.keyboard.press('+'); await p.keyboard.press('Home'); await settle(p);
    const c2 = await p.evaluate(clear);
    check(`${tag}: Home (⌂) gives the same fit, clear of the PIP`, c2.onPip.length === 0 && c2.vb === c.vb, JSON.stringify({ first: c.vb, home: c2.vb, on: c2.onPip }));
    // folded: Home leaves out only its tab, so the fit is at least as big; opened again, Home is clear of it again
    await p.evaluate(() => __shell.setState('pip', 'T')); await settle(p);
    await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('Home'); await settle(p);
    const cT = await p.evaluate(clear);
    check(`${tag}: folded: Home keeps the callouts and the pile off the PIP's tab`, cT.onTab.length === 0, JSON.stringify(cT));
    await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
    await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('Home'); await settle(p);
    const cW = await p.evaluate(clear);
    check(`${tag}: opened again, Home is clear of the PIP again`, cW.onPip.length === 0 && cW.vb === c.vb, JSON.stringify({ first: c.vb, now: cW.vb, on: cW.onPip }));
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
  // ART-T2: UI text 13 px or more; the PIP's numbers line (W) and its I-state lines, in every built-in theme
  const p = await openPage(b, srv.url, { width: 1366, height: 900 }); await settle(p);
  const ids = await p.evaluate(() => (__shell.themes || []).map(t => t.id || t).filter(x => typeof x === 'string'));
  for (const id of ids.length ? ids : ['wireframe']) {
    await p.evaluate(t => __shell.applyTheme(t), id); await settle(p);
    const fs = {};
    for (const st of ['W', 'I']) { await p.evaluate(s => __shell.setState('pip', s), st); await settle(p);
      fs[st] = await p.evaluate(s => parseFloat(getComputedStyle(document.getElementById(s === 'W' ? 'pipNum' : 'pipINum')).fontSize), st); }
    check(`ART-T2 ${id}: the PIP's numbers are 13 px or more (W ${fs.W}, I ${fs.I})`, fs.W >= 13 && fs.I >= 13, JSON.stringify(fs));
  }
  check('ART-T2: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- BPD-41 (UI-D7 1.5.24, Brian D30.1 b, TE-B-1429): the PIP sits over the picture; Home doesn't shrink for it ----------
// Home fits as if there were no PIP, then keeps the supports, books and wood pile (8 px) and the callouts and sweep legend off the PIP's
// DEFAULT box (bottom right 360 x 240, whatever its state): it slides up or left at the same size, or fits smaller only as far as it must,
// never below the alpha.12 fit. Folding, opening or dragging the PIP never changes the view. 1920 x 800 is the case where nothing is near
// the corner, so Home must equal the no-PIP scale (red on the base, where the open PIP's box was left out of the free area).
{
  const meas = () => {
    const sv = document.getElementById('draw'), r = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal, vw = innerWidth, vh = innerHeight;
    const box = { l: vw - 360, t: vh - 240, r: vw, b: vh }, fit = JSON.parse(sv.dataset.homeFit || 'null');
    const items = [...sv.querySelectorAll('[data-callout] rect, [data-pile], [data-book], [data-legend], [data-keep]')].map(e => { const q = e.getBoundingClientRect();
      const k = e.dataset.keep || (e.closest('[data-callout]') ? 'callout' : e.dataset.pile ? 'pile' : e.dataset.book ? 'books' : 'legend');
      return { k, l: q.left, t: q.top, r: q.right, b: q.bottom }; }).filter(q => q.r > q.l || q.b > q.t);
    const g = k => /^(support|books|pile)$/.test(k) ? 8 : 0, near = (i, G) => i.l - G < box.r && i.r + G > box.l && i.t - G < box.b && i.b + G > box.t;
    return { vis: r.width > 0, s: vb.width ? r.width / vb.width : 0, vb: sv.getAttribute('viewBox'), fit, n: items.length,
      on: items.filter(i => near(i, g(i.k))).map(i => i.k), near: items.filter(i => near(i, 8)).map(i => i.k),
      c3: (c => c ? c.width + 'x' + c.height + ':' + JSON.stringify(__dbg.v3 ? ['yaw', 'pitch', 'zoom', 'px', 'py'].map(k => __dbg.v3[k]) : null) : '')(document.getElementById('c3d')) };   // the 3D camera, not what the pointer hovers
  };
  // refit as Home does when Inputs changes state (Home itself keeps the view it has): Inputs to icons and back, at Home
  const refit = async p => { await p.evaluate(() => { const m = __shell.inputsMode(); __shell.setState('inputs', m === 'I' ? 'W' : 'I'); }); await settle(p);
    await p.evaluate(() => { __shell.setState('inputs', __shell.inputsMode() === 'I' ? 'W' : 'I'); }); await settle(p); };
  const home = async p => { await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('+'); await p.keyboard.press('Home'); await settle(p); };
  let equalSeen = false;
  for (const [w, h] of [[1366, 768], [1024, 768], [1920, 800]]) {
    for (const view of ['Truss 2D', 'Truss 3D']) {
      const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(700);
      const tag = `BPD-41 ${w}x${h} ${view}`;
      if (view === 'Truss 3D') { await p.evaluate(() => { const s = document.querySelector('[data-sw="t:3"]'); if (s) s.click(); }); await settle(p); }
      await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p); await home(p);
      const a = await p.evaluate(meas);
      if (view === 'Truss 2D') {
        check(`${tag}: the drawing, its callouts and the pile are measured`, a.vis && a.n >= 6 && !!a.fit, JSON.stringify({ n: a.n, fit: a.fit }));
        check(`${tag}: no support, books, wood pile, callout or sweep legend on the PIP's default box`, a.on.length === 0, JSON.stringify(a.on));
        check(`${tag}: Home is never smaller than the alpha.12 fit`, a.fit && a.s >= a.fit.s12 * (1 - 1e-3), JSON.stringify({ s: a.s, fit: a.fit }));
        // the no-PIP scale: the same page with no PIP box at all
        await p.evaluate(() => { window.__bpd41 = Object.getOwnPropertyDescriptor(__shell, 'pipDefault'); Object.defineProperty(__shell, 'pipDefault', { configurable: true, get: () => null }); });
        await refit(p); const n = await p.evaluate(meas);
        await p.evaluate(() => Object.defineProperty(__shell, 'pipDefault', window.__bpd41)); await refit(p);
        const back = await p.evaluate(meas);
        check(`${tag}: Home with the PIP box is the same after the no-PIP look`, back.vb === a.vb, JSON.stringify({ a: a.vb, back: back.vb }));
        // part 2 (the kept answer): redrawing another drawing and back gives the same Home, whether it is worked out again or kept
        const tog = () => p.evaluate(() => { const e = document.getElementById('showDims'); e.checked = !e.checked; e.dispatchEvent(new Event('change')); });
        await tog(); await settle(p); const off = await p.evaluate(meas); await tog(); await settle(p); const on1 = await p.evaluate(meas);
        await tog(); await settle(p); await tog(); await settle(p); const on2 = await p.evaluate(meas);
        check(`${tag}: dimensions off: still nothing on the PIP's default box, never below the alpha.12 fit`, off.on.length === 0 && off.fit && off.s >= off.fit.s12 * (1 - 1e-3), JSON.stringify({ on: off.on, s: off.s, fit: off.fit }));
        check(`${tag}: dimensions off and on again: the same Home, twice`, on1.vb === a.vb && on2.vb === a.vb, JSON.stringify({ a: a.vb, on1: on1.vb, on2: on2.vb }));
        if (n.near.length === 0) { equalSeen = true;
          check(`${tag}: nothing near the corner: Home's scale equals the no-PIP scale (within 1 %)`, Math.abs(a.s / n.s - 1) < 0.01, JSON.stringify({ s: a.s, noPip: n.s })); }
        else check(`${tag}: something is near the corner (${n.near.join(', ')}): never bigger than the no-PIP fit`, a.s <= n.s * 1.001, JSON.stringify({ s: a.s, noPip: n.s }));
      }
      // folding, opening and dragging the PIP never change the view (2D viewBox, 3D canvas and view)
      for (const st of ['T', 'I', 'W']) { await p.evaluate(s => __shell.setState('pip', s), st); await settle(p);
        const m = await p.evaluate(meas); check(`${tag}: PIP to ${st}: the view is unchanged`, m.vb === a.vb && m.c3 === a.c3, JSON.stringify({ was: [a.vb, a.c3], now: [m.vb, m.c3] })); }
      const gp = await p.evaluate(() => { const r = document.querySelector('#win-pip .grip'); if (!r || !r.getClientRects().length) return null; const q = r.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
      if (gp) { await p.mouse.move(gp.x, gp.y); await p.mouse.down(); await p.mouse.move(gp.x - 250, gp.y - 150, { steps: 6 }); await p.mouse.up(); await settle(p);
        const m = await p.evaluate(meas); check(`${tag}: dragging the PIP: the view is unchanged`, m.vb === a.vb && m.c3 === a.c3, JSON.stringify({ was: [a.vb, a.c3], now: [m.vb, m.c3] }));
        await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('Home'); await settle(p);
        const m2 = await p.evaluate(meas); check(`${tag}: Home after a drag: the same fit (only the default box counts)`, m2.vb === a.vb, JSON.stringify({ was: a.vb, now: m2.vb })); }
      check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
      await p.close();
    }
  }
  check('BPD-41: a size with nothing near the corner was tested (the equal-scale case)', equalSeen);
}
// ---------- BPD-41 part 3 (UI-D7 1.5.28 (1), (1b), TE-B-1492): 'fits' goes top right, the pile follows the floor row ----------
// Truss 2D, starter bridge, PIP open. At 1366 x 768 and 1024 x 768 'fits' and the pile are near the PIP's default box: 'fits' moves to the
// top right (right edge on the envelope's right end, top level with the sweep legend's first line, 4 mm or more right of the legend), the
// pile follows the deflection callout (it stays on the floor, never swaps with it), nothing is on the box, and Home's scale equals the
// no-PIP scale within 1 % (red on 9161566, where both stayed and Home shrank to 1.763 px/mm). At 1920 x 800 'fits' stays in the row.
{
  const look = () => {
    const sv = document.getElementById('draw'), r = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal, vw = innerWidth, vh = innerHeight;
    const box = { l: vw - 360, t: vh - 240, r: vw, b: vh }, q = e => { if (!e) return null; const c = e.getBoundingClientRect(); return { l: c.left, t: c.top, r: c.right, b: c.bottom }; };
    const s = vb.width ? r.width / vb.width : 0, rect = k => q(sv.querySelector(`[data-callout="${k}"] rect`));
    const legs = [...sv.querySelectorAll('[data-legend]')].map(q), envR = q(sv.querySelector('rect[stroke-dasharray="3 2.5"]'));
    const near = (i, G) => !!i && i.l - G < box.r && i.r + G > box.l && i.t - G < box.b && i.b + G > box.t;
    const pile = q(sv.querySelector('[data-pile]')), fits = rect('fits'), defl = rect('defl'), det = rect('det');
    return { s, vb: sv.getAttribute('viewBox'), fits, defl, det, pile, legs, envR, books: q(sv.querySelector('[data-keep="books"]')),
      fitsMoved: !!sv.querySelector('[data-callout="fits"][data-moved]'), pileMoved: !!sv.querySelector('[data-pile][data-moved]'),
      on: [['fits', fits, 0], ['defl', defl, 0], ['det', det, 0], ['pile', pile, 8], ...legs.map(l => ['legend', l, 0])].filter(([, i, g]) => near(i, g)).map(([k]) => k) };
  };
  const home = async p => { await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('+'); await p.keyboard.press('Home'); await settle(p); };
  for (const [w, h, moves] of [[1366, 768, true], [1024, 768, true], [1920, 800, false]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(700);
    // a layout test of the built-in pile: measured in Wireframe (RMA-61); the Notebook pile's fit comes with Graphics' art/ PR
    await p.evaluate(() => __shell.applyTheme('wireframe')); await p.waitForTimeout(300);
    const tag = `BPD-41 part 3 ${w}x${h} Truss 2D`;
    await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p); await home(p);
    const a = await p.evaluate(look);
    check(`${tag}: the three callouts and the pile are drawn`, !!(a.fits && a.defl && a.det && a.pile), JSON.stringify(a));
    if (moves) {
      const mm = a.s, legR = a.legs.length ? Math.max(...a.legs.map(l => l.r)) : -Infinity, legT = a.legs.length ? Math.min(...a.legs.map(l => l.t)) : null;
      check(`${tag}: UI-D7 (1): 'fits' leaves the floor row for the top right (above the row, right edge on the envelope's right end)`,
        a.fitsMoved && a.fits.b < a.defl.t && Math.abs(a.fits.r - a.envR.r) <= 1.5, JSON.stringify({ fits: a.fits, defl: a.defl, env: a.envR }));
      check(`${tag}: UI-D7 (1): 'fits' is 4 mm or more right of the sweep legend, its top level with the legend's first line`,
        a.fits.l >= legR + 4 * mm - 1 && (legT === null || Math.abs(a.fits.t - legT) <= 0.25 * (a.legs[0].b - a.legs[0].t) + 1), JSON.stringify({ fits: a.fits, legR, legT, mm }));
      check(`${tag}: UI-D6: 'fits' moved up is clear of the books`, !(a.fits.l < a.books.r && a.fits.r > a.books.l && a.fits.t < a.books.b && a.fits.b > a.books.t), JSON.stringify({ fits: a.fits, books: a.books }));
      check(`${tag}: UI-D7 (1b): the pile moves left and follows the deflection callout on the floor (2 mm past its gap, never swapped)`,
        a.pileMoved && a.pile.l > a.defl.r && a.pile.l - a.defl.r <= 7 * mm && a.pile.b > a.defl.t, JSON.stringify({ pile: a.pile, defl: a.defl, mm }));
      check(`${tag}: determinacy and deflection keep their places and order in the floor row`, a.det.r < a.defl.l && Math.abs(a.det.t - a.defl.t) < 0.5, JSON.stringify({ det: a.det, defl: a.defl }));
    } else {
      check(`${tag}: nothing near the corner: 'fits' stays in the floor row`, !a.fitsMoved && Math.abs(a.fits.t - a.defl.t) < 0.5, JSON.stringify({ fits: a.fits, defl: a.defl }));
    }
    check(`${tag}: no callout, legend or pile (8 px) on the PIP's default box`, a.on.length === 0, JSON.stringify(a.on));
    // the no-PIP scale, then the PIP box back: Home's scale equals it within 1 %, and Home is the same view again (never drifts)
    const refit = async () => { await p.evaluate(() => { const m = __shell.inputsMode(); __shell.setState('inputs', m === 'I' ? 'W' : 'I'); }); await settle(p);
      await p.evaluate(() => { __shell.setState('inputs', __shell.inputsMode() === 'I' ? 'W' : 'I'); }); await settle(p); };
    await p.evaluate(() => { window.__bpd41c = Object.getOwnPropertyDescriptor(__shell, 'pipDefault'); Object.defineProperty(__shell, 'pipDefault', { configurable: true, get: () => null }); });
    await refit(); const n = await p.evaluate(look);
    await p.evaluate(() => Object.defineProperty(__shell, 'pipDefault', window.__bpd41c)); await refit();
    const back = await p.evaluate(look);
    if (moves) check(`${tag}: Home's scale with the PIP equals the no-PIP scale (within 1 %)`, Math.abs(a.s / n.s - 1) < 0.01, JSON.stringify({ s: a.s, noPip: n.s }));
    check(`${tag}: no PIP box: 'fits' and the pile stay in the row`, !n.fitsMoved && !n.pileMoved, JSON.stringify({ fits: n.fitsMoved, pile: n.pileMoved }));
    check(`${tag}: Home with the PIP box again: the same view, 'fits' and the pile in the same places (FVL TE-B-1454)`, back.vb === a.vb && JSON.stringify([back.fits, back.pile]) === JSON.stringify([a.fits, a.pile]), JSON.stringify({ a: [a.vb, a.fits, a.pile], back: [back.vb, back.fits, back.pile] }));
    await home(p); const again = await p.evaluate(look);
    check(`${tag}: Home twice: the same view and places`, again.vb === a.vb && JSON.stringify([again.fits, again.pile]) === JSON.stringify([a.fits, a.pile]), JSON.stringify({ a: a.vb, again: again.vb }));
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}

// ---------- a layout saved before UIE-18 (no PIP state) still opens, with the PIP as on a first visit ----------
{
  const p = await openPage(b, srv.url, { width: 1366, height: 900 });
  const key = await p.evaluate(() => Object.keys(localStorage).find(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.shell && v.shell.w; } catch (e) { return false; } }));
  if (key) {
    await p.evaluate(k => { const v = JSON.parse(localStorage.getItem(k)); delete v.shell.w.truss.pip; delete v.shell.w.analysis.pip; localStorage.setItem(k, JSON.stringify(v)); }, key);
    await p.reload(); await p.waitForFunction(() => window.__shell && window.__dbg && window.__dbg.res); await settle(p);
    const st = await p.evaluate(() => [__shell.state.w.truss.pip, __shell.state.w.analysis.pip]);
    check('an older saved layout gets the PIP\'s default state', st[0] === 'W' && st[1] === 'W', JSON.stringify(st));
  } else check('an older saved layout gets the PIP\'s default state (no saved layout found to edit)', false, 'no key');
  check('no page errors after the reload', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- UIE-19 (#619 part 2a; UI-H1, UI-A10, UI-A11, UI-H5): the PIP listens to the preview channel TrussPreview ----------
// A preview of another design draws THAT design in the PIP, dashed and taped, NOT LOADED; nothing in the main view, S or storage changes;
// clear and load put the live drawing back; a preview without tr / res / S is ignored with no page error. The PIP keeps its size and place.
{
  const p = await openPage(b, srv.url, { width: 1366, height: 900 }); await settle(p);
  await p.evaluate(() => __shell.go('analysis')); await settle(p);   // UIE-24 part 2: the PIP shows the bridge here (on Truss it shows the chart)
  await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
  // a snapshot of a different design (another panel count), taken through the app's own load, then the first design loaded back
  const snapN = await p.evaluate(() => {
    const s0 = JSON.parse(JSON.stringify(__dbg.S)), n0 = +s0.panels || 4;
    __dbg.load({ ...JSON.parse(JSON.stringify(s0)), panels: n0 === 6 ? 4 : 6 });
    window.__snap = { tr: __dbg.tr, res: __dbg.res, S: JSON.parse(JSON.stringify(__dbg.S)) };
    const n = window.__snap.tr.elems.length;
    __dbg.load(s0);
    return { n, live: __dbg.tr.elems.length };
  }); await settle(p);
  check('UIE-19 setup: the snapshot is a different design (another member count)', snapN.n > 0 && snapN.n !== snapN.live, JSON.stringify(snapN));
  const look = () => p.evaluate(() => {
    const W = document.getElementById('win-pip'), svg = document.getElementById('pipDraw'), tape = document.getElementById('pipTape'), r = W.getBoundingClientRect();
    const mem = [...svg.querySelectorAll('.mem')];
    return { mem: mem.length, dashed: mem.length > 0 && mem.every(m => getComputedStyle(m).strokeDasharray !== 'none'), prev: W.classList.contains('pip-prev'),
      tape: !!tape && !tape.hidden && tape.getClientRects().length > 0 ? tape.textContent : '', label: svg.getAttribute('aria-label'),
      num: document.getElementById('pipNum').textContent, inum: document.getElementById('pipINum').textContent, box: [r.left, r.top, r.width, r.height].map(Math.round),
      S: JSON.stringify(__dbg.S), ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])), main: document.getElementById('draw').getAttribute('viewBox'),
      mainMem: document.querySelectorAll('#draw .mem').length, tabs: [...document.querySelectorAll('#win-pip [tabindex], #win-pip a, #win-pip button, #win-pip input')].filter(e => e.tabIndex >= 0).length };
  });
  const before = await look();
  check('UIE-19: before any preview the PIP is solid, no tape', !before.prev && !before.dashed && before.tape === '' && before.mem === before.mainMem, JSON.stringify({ prev: before.prev, dashed: before.dashed, tape: before.tape }));
  await p.evaluate(() => TrussPreview.preview(window.__snap, 'test')); await settle(p);
  const pv = await look();
  check('UI-H1: a preview draws THAT design in the PIP (member count = the snapshot\'s)', pv.mem === snapN.n && pv.mem !== pv.mainMem, JSON.stringify({ pip: pv.mem, snap: snapN.n, main: pv.mainMem }));
  check('UI-H1 / UI-A11: the preview is dashed, taped and says NOT LOADED', pv.prev && pv.dashed && pv.tape === 'NOT LOADED', JSON.stringify({ prev: pv.prev, dashed: pv.dashed, tape: pv.tape }));
  check('QA: NOT LOADED reaches a screen reader (the drawing\'s name and the tape\'s words)', /NOT LOADED/.test(pv.label) && pv.tape === 'NOT LOADED', pv.label);
  check('QA: a preview adds no tab stop to the PIP', pv.tabs === before.tabs, JSON.stringify({ before: before.tabs, now: pv.tabs }));
  check('UI-A10 / UI-A11: a preview changes nothing: __dbg.S byte-identical', pv.S === before.S);
  check('UI-A11: ...and localStorage byte-identical (nothing saved)', pv.ls === before.ls);
  check('UI-H5: ...and the main view\'s viewBox and drawing unchanged', pv.main === before.main && pv.mainMem === before.mainMem, JSON.stringify({ before: before.main, now: pv.main }));
  check('UI-H8: the PIP keeps its size and place while previewing', JSON.stringify(pv.box) === JSON.stringify(before.box), JSON.stringify({ before: before.box, now: pv.box }));
  check('UI-W7: the numbers line stays numbers only during a preview', /^(Σ \d+ mm · [\d.]+ kg|✕)$/.test(pv.num), pv.num);
  check('UI-A11: the icons-state numbers stay the loaded bridge\'s during a preview', pv.inum === before.inum, JSON.stringify({ before: before.inum, now: pv.inum }));
  await p.evaluate(() => TrussPreview.clear('test')); await settle(p);
  const cl = await look();
  check('UI-H1: clear puts the live drawing back (solid, no tape, the loaded member count)', !cl.prev && !cl.dashed && cl.tape === '' && cl.mem === cl.mainMem && /loaded bridge/.test(cl.label), JSON.stringify({ prev: cl.prev, tape: cl.tape, mem: cl.mem, main: cl.mainMem }));
  check('UIE-19: after a preview and a clear, S and storage are still byte-identical', cl.S === before.S && cl.ls === before.ls);
  await p.evaluate(() => TrussPreview.preview(window.__snap, 'test')); await settle(p);
  const pv2 = await look();
  await p.evaluate(() => TrussPreview.load(window.__snap, 'test')); await settle(p);
  const ld = await look();
  check('UIE-19: load also ends the preview: back to the live drawing', pv2.prev && !ld.prev && ld.tape === '' && ld.mem === ld.mainMem, JSON.stringify({ was: pv2.prev, now: ld.prev, mem: ld.mem, main: ld.mainMem }));
  // a preview the PIP can't draw (no tr, or a params-only design) is ignored, with no page error
  await p.evaluate(() => { TrussPreview.preview({ res: {}, S: {} }, 'test'); TrussPreview.preview({ panels: 5 }, 'test'); TrussPreview.preview({ tr: {}, res: {}, S: {} }, 'test'); }); await settle(p);
  const ig = await look();
  check('UIE-19: a preview without tr / res / S is ignored (still the live drawing)', !ig.prev && ig.tape === '' && ig.mem === ig.mainMem, JSON.stringify({ prev: ig.prev, tape: ig.tape }));
  // folded to the tab, a preview draws nothing and opening the PIP shows it; a clear while folded leaves it live
  await p.evaluate(() => __shell.setState('pip', 'T')); await settle(p);
  await p.evaluate(() => TrussPreview.preview(window.__snap, 'test')); await settle(p);
  await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
  const op = await look();
  check('UIE-19: a preview sent while the PIP is folded shows when it opens', op.prev && op.mem === snapN.n && op.tape === 'NOT LOADED', JSON.stringify({ prev: op.prev, mem: op.mem }));
  await p.evaluate(() => TrussPreview.clear('test')); await settle(p);
  check('UIE-19: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- UI-K1 / UI-K2 in Analysis 2D (UI Designer HOLD TE-B-1337, QA HOLD TE-B-1342 on the alpha.12 gate 1a15d6e) ----------
// The 2D chart (#tradeCanvas) is the picture stop there; it takes no focus, so F6 stuck on 'Show Inputs'. A full round both ways now.
for (const [w, h] of [[1366, 900], [390, 844]]) {
  const p = await openPage(b, srv.url, { width: w, height: h });
  await settle(p);
  await p.evaluate(() => { const s = document.querySelector('[data-sw="t:2"]'); if (s) s.click(); __shell.go('analysis'); }); await settle(p);
  const where = () => { const a = document.activeElement; if (!a || a === document.body) return 'body';
    return a.closest('#win-pip') || (a.dataset && a.dataset.tab === 'pip') ? 'pip' : a.closest('#win-sweep') ? 'sweep' : a.id === 'infoBtn' ? 'info' : a.closest('#shellNav, #navTabBox') ? 'bar' : a.closest('#resCard') ? 'card' : a.closest('.s-pan, .tabE') ? (a.closest('.s-pan') || a.closest('.tabE')).id || 'tab:' + a.closest('.tabE').dataset.tab : a.closest('.navpad, .navcube') ? 'ctl' : a.id || a.tagName; };
  for (const dir of ['F6', 'Shift+F6']) {
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    const seen = [];
    for (let k = 0; k < 16; k++) { await p.keyboard.press(dir); seen.push(await p.evaluate(where)); }
    const tag = `${w}x${h} Analysis 2D ${dir}`;
    check(`${tag}: never lands on <body>`, !seen.includes('body'), seen.join(' > '));
    check(`${tag}: never stays put (each press moves to a new stop)`, seen.every((s, i) => i === 0 || s !== seen[i - 1]), seen.join(' > '));
    // ⓘ belongs to the drawing and isn't on screen in Analysis 2D, so the round ends at the PIP
    check(`${tag}: goes all the way round (the top bar, the Inputs, the view control, the sweep bar and the PIP are all reached)`, ['bar', 'card', 'tab:inputs', 'ctl', 'sweep', 'pip'].every(s => seen.includes(s)), seen.join(' > '));
  }
  check(`${w}x${h} Analysis 2D F6: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- UI-S3 1.5.19 with the Inputs page open in Analysis 2D (the Trade-off chart) and Analysis 3D (Chaos Tester HOLD TE-B-1378, #668, on eed7ac0) ----------
// F6 reached the chart's 'Zoom in (+)' key under the page: the chart host (#fsFill) wasn't in the covered set. Nothing under the page now.
for (const [w, h] of [[1366, 900], [800, 700]]) {
  for (const view of ['Analysis 2D', 'Analysis 3D']) {
    const p = await openPage(b, srv.url, { width: w, height: h });
    await settle(p);
    await p.evaluate(() => { const s = document.querySelector('[data-sw="t:2"]'); if (s) s.click(); __shell.go('analysis'); }); await settle(p);
    if (view === 'Analysis 3D') { await p.evaluate(() => { const s = document.querySelector('[data-sw="a:3"]'); if (s) s.click(); }); await settle(p); }
    const opened = await p.evaluate(() => { if (__shell.state.w.analysis.inputs !== 'W') __shell.setState('inputs', 'W');
      const btn = document.getElementById('inputsPageBtn'); if (btn && btn.offsetWidth > 0) btn.click(); return __shell.inputsPage; });
    await settle(p);
    const tag = `${w}x${h} ${view} Inputs page`;
    check(`${tag}: the page is open`, opened === true, String(opened));
    const under = () => { const a = document.activeElement; if (!a || a === document.body) return 'body';
      const pg = document.getElementById('win-inputs');
      if (a.closest('[inert], .under-page')) return 'UNDER:' + (a.id || a.className || a.tagName);
      if (pg.contains(a)) return 'page'; if (a.closest('#shellNav, #navTabBox')) return 'bar'; if (a.closest('#resCard')) return 'card';
      const r = a.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return t && (t === a || a.contains(t)) ? 'top:' + (a.id || a.className || a.tagName) : 'UNDER:' + (a.id || a.className || a.tagName); };
    for (const dir of ['F6', 'Shift+F6']) {
      const seen = [];
      for (let k = 0; k < 20; k++) { await p.keyboard.press(dir); seen.push(await p.evaluate(under)); }
      check(`${tag} ${dir} x20: focus never lands under the page`, !seen.some(s => s.startsWith('UNDER') || s === 'body'), [...new Set(seen)].join(' > '));
      check(`${tag} ${dir} x20: never stays put`, seen.every((s, i) => i === 0 || s !== seen[i - 1] || s === 'page'), seen.slice(0, 8).join(' > '));
      check(`${tag} ${dir}: reaches the page, the top bar and the results card`, ['page', 'bar', 'card'].every(s => seen.includes(s)), [...new Set(seen)].join(' > '));
    }
    await p.keyboard.press('Escape'); await settle(p);
    check(`${tag}: closing the page gives the chart back (not inert, seen)`, await p.evaluate(() => { const f = document.getElementById('fsFill'); return !__shell.inputsPage && !f.inert && !f.classList.contains('under-page'); }));
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}

// ---------- UIE-24 (#619, #620; UI-H8, UI-H7): the ▾ picker and the swap. Part 2 (TE-B-1910): the PIP draws the chart small through
// TrussApp.chartInto; the picker offers only what the PIP can draw (Truss and the chart; UI-A19: a name always matches its picture) ----------
for (const [w, h] of [[1366, 768], [1024, 600]]) {
  for (const d of ['2D', '3D']) {
    const p = await openPage(b, srv.url, { width: w, height: h });
    await settle(p);
    if (d === '3D') { await p.evaluate(() => { const s = document.querySelector('[data-sw="t:3"]'); if (s) s.click(); }); await settle(p); }
    await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
    const tag = `${w}x${h} ${d} UIE-24`;
    const st = () => p.evaluate(() => {
      const W = document.getElementById('win-pip'), pick = W.querySelector('.te-pip-pick'), full = W.querySelector('.te-pip-full');
      const vis = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
      const svg = [document.getElementById('pipChart'), document.getElementById('pipDraw')].find(vis) || document.getElementById('pipDraw');
      const a = document.activeElement;
      return { place: __shell.state.place, tab: __dbg.S.tab, h: Math.round(W.getBoundingClientRect().height), title: W.querySelector('.s-ph .wt').textContent,
        opts: pick ? [...pick.options].map(o => ({ v: o.value, t: o.textContent, off: o.disabled })) : null, val: pick && pick.value, pickVis: vis(pick), fullVis: vis(full),
        pic: svg.id, role: svg.getAttribute('role'), tabi: svg.getAttribute('tabindex'), name: svg.getAttribute('aria-label'), vb: document.getElementById('draw').getAttribute('viewBox'),
        focus: a === document.body ? 'body' : (a.id === 'pipChart' || a.id === 'pipDraw') ? 'picture' : a === full ? 'full' : (a.id || a.className || a.tagName),
        ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])) };
    });
    const t0 = await st();
    check(`${tag} Truss: no ⛶ (UI-H8)`, t0.place === 'truss' && !t0.fullVis, JSON.stringify(t0));
    check(`${tag} Truss: the picture is one Tab stop named '<what it shows>: swap with the main view'`, t0.role === 'button' && t0.tabi === '0' && /^[^:]+: swap with the main view/.test(t0.name), t0.name);
    check(`${tag} Truss: the PIP shows the other screen by default (the chart), drawn as the chart (a <canvas>)`, t0.val === 'trade' && t0.pic === 'pipChart' && t0.title === 'Trade-off chart', JSON.stringify({ val: t0.val, pic: t0.pic, title: t0.title }));
    check(`${tag} ▾ lists only what the PIP can draw, never what the main view shows (no entry whose picture doesn't match its name)`, t0.pickVis && !!t0.opts && !t0.opts.some(o => o.v === 'truss') && t0.opts.filter(o => !o.off).map(o => o.v).join() === 'trade,curve', JSON.stringify(t0.opts));
    check(`${tag} UI-H7: no PIP inside the PIP, and the PIP says so`, !t0.opts.some(o => /^pip$/i.test(o.v)) && t0.opts.some(o => o.off && o.t === 'Not in the small view'), JSON.stringify(t0.opts));
    check(`${tag} picking saves nothing (in memory only)`, (await st()).ls === t0.ls);
    // swap from Truss: Enter on the picture (the chart)
    await p.evaluate(() => document.getElementById('pipChart').focus()); await p.keyboard.press('Enter'); await settle(p);
    const a1 = await st();
    check(`${tag} Enter on the picture swaps: the main view shows the chart, the PIP shows Truss`, a1.place === 'analysis' && (a1.tab === 'trade' || a1.tab === 'c3') && a1.val === 'truss' && a1.pic === 'pipDraw', JSON.stringify({ place: a1.place, tab: a1.tab, val: a1.val, pic: a1.pic }));
    check(`${tag} Analysis: ⛶ is there and the picture is a picture again`, a1.fullVis && a1.role === 'img' && a1.tabi === null, JSON.stringify({ full: a1.fullVis, role: a1.role, tabi: a1.tabi }));
    check(`${tag} after the swap focus is on ⛶, never <body>`, a1.focus === 'full', a1.focus);
    check(`${tag} the swap keeps the PIP's height`, a1.h === t0.h, JSON.stringify({ h0: t0.h, now: a1.h }));
    await p.evaluate(() => document.getElementById('pipDraw').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await settle(p);
    check(`${tag} Analysis: a click on the picture does not swap`, (await st()).place === 'analysis');
    // Analysis on Design history: the ▾ offers Truss and the chart
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="hist"]').click()); await settle(p);
    const ah = await st();
    check(`${tag} Analysis (Design history): ▾ offers Truss, the chart and the curve`, ah.opts.filter(o => !o.off).map(o => o.v).join() === 'truss,trade,curve', JSON.stringify(ah.opts));
    const hs = [];
    for (const k of ['trade', 'curve', 'truss']) {
      await p.evaluate(k => { const s = document.querySelector('#win-pip .te-pip-pick'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, k); await settle(p);
      const s = await st(); hs.push([k, s.h, s.title, s.pic]);
    }
    check(`${tag} UI-H8: each choice keeps the PIP's height, and the picture matches the name`, hs.every(x => x[1] === t0.h) && hs[0][3] === 'pipChart' && hs[1][3] === 'pipChart' && hs[2][3] === 'pipDraw', JSON.stringify({ h0: t0.h, hs }));
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="trade"]').click()); await settle(p);
    await p.evaluate(() => document.querySelector('#win-pip .te-pip-full').click()); await settle(p);
    const t1 = await st();
    check(`${tag} ⛶ swaps back: Truss in the main view, the PIP shows the chart`, t1.place === 'truss' && t1.val === 'trade' && t1.pic === 'pipChart', JSON.stringify({ place: t1.place, val: t1.val, pic: t1.pic }));
    check(`${tag} the swap kept the Truss view's zoom (viewBox)`, t1.vb === t0.vb, JSON.stringify({ before: t0.vb, now: t1.vb }));
    check(`${tag} after the swap back focus is on the picture`, t1.focus === 'picture', t1.focus);
    await p.evaluate(() => { const c = document.getElementById('pipChart'), r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + 2, clientY: r.top + 2 })); }); await settle(p);
    const a2 = await st();
    check(`${tag} Truss: a click on the picture off every dot swaps too`, a2.place === 'analysis', JSON.stringify({ place: a2.place, tab: a2.tab }));
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}

// ---------- UIE-24 part 2 (TE-B-1910; UI-H6, UI-H5): the PIP chart, after a sweep. The chart is painted through TrussApp.chartInto (the main
// chart's own paint-only half): its dots are the main chart's; a dot under the pointer previews in the MAIN view (the PIP's overlay, dashed,
// taped NOT LOADED) and S and storage stay byte-identical; moving off or Esc clears it; a click loads with one toast ----------
for (const [w, h] of [[1366, 768], [1024, 600]]) {
  for (const d of ['2D', '3D']) {
    const p = await openPage(b, srv.url, { width: w, height: h });
    await settle(p);
    const tag = `${w}x${h} ${d} UIE-24 part 2`;
    // a small sweep (the app's own Run sweep), then back to Truss with the PIP open
    await p.evaluate(() => { __shell.go('analysis'); });
    await p.evaluate(() => document.getElementById('runSweep').click());
    await p.waitForFunction(() => __dbg.rows.length > 0 && __dbg.live.kind === 'none', null, { timeout: 120000 });
    if (d === '3D') { await p.evaluate(() => document.querySelector('#chartDimDock [data-cd="c3"]').click()); await settle(p); }
    await p.evaluate(() => { __shell.go('truss'); __shell.setState('pip', 'W'); }); await settle(p); await settle(p);
    const info = await p.evaluate(() => { const c = document.getElementById('pipChart'); return { vis: !c.hidden && c.getClientRects().length > 0, drawn: +c.dataset.drawn || 0, tab: c.dataset.tab, w: c.width, main: +document.getElementById(__dbg.S.tradeDim === 'c3' ? 'c3Canvas' : 'tradeCanvas').dataset.dots || 0 }; });
    check(`${tag}: the PIP chart is drawn, with dots (${info.drawn}), as the ${d} chart`, info.vis && info.drawn > 0 && info.tab === (d === '3D' ? 'c3' : 'trade'), JSON.stringify(info));
    // #751 MUSTs (QA, UI Designer, Graphics at 4a01299): the hidden bridge picture has no box and no role while the chart shows (an <svg> needs
    // the hidden ATTRIBUTE; .hidden only set an expando), and the chart gets the PIP body's whole height (UI-H8)
    const hb = await p.evaluate(() => { const s = document.getElementById('pipDraw'), c = document.getElementById('pipChart'), bd = document.querySelector('#win-pip > .s-bd');
      return { attr: s.hasAttribute('hidden'), disp: getComputedStyle(s).display, rects: s.getClientRects().length, ch: Math.round(c.getBoundingClientRect().height), bh: Math.round(bd.clientHeight), nh: Math.round(document.getElementById('pipNum').getBoundingClientRect().height) }; });
    check(`${tag}: #751: #pipDraw is hidden (attribute set, computed display:none, no box) while the chart shows`, hb.attr && hb.disp === 'none' && hb.rects === 0, JSON.stringify(hb));
    check(`${tag}: #751 UI-H8: the small chart takes the PIP body's whole height but its numbers line (${hb.ch} of ${hb.bh} - ${hb.nh} px)`, hb.ch >= hb.bh - hb.nh - 16 && hb.ch > 100, JSON.stringify(hb));
    // find a dot through the door's own hit test, on a fresh canvas the same size as the PIP's
    const at = await p.evaluate(() => {
      const c = document.getElementById('pipChart'), r = c.getBoundingClientRect();
      const t = document.createElement('canvas'); t.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;height:${r.height}px`; document.body.appendChild(t);
      const out = TrussApp.chartInto(t, c.dataset.tab, { small: true });
      // a point well inside a dot's reach (every point 3 px around it hits too), so the pointer's whole-pixel rounding can't miss it
      const solid = (x, y) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, c]) => out.hit(x + a, y + c));
      let hit = null; for (let y = 6; y < r.height - 4 && !hit; y += 2) for (let x = 6; x < r.width - 4 && !hit; x += 2) if (solid(x, y)) hit = { x, y };
      t.remove(); return hit ? { x: Math.round(r.left + hit.x), y: Math.round(r.top + hit.y) } : null;
    });
    check(`${tag}: the PIP chart has a dot to point at`, !!at);
    if (at) {
      await p.waitForTimeout(800);   // let the end of the sweep settle (its own saves) before the byte-identical snapshot
      const before = await p.evaluate(() => ({ S: JSON.stringify(__dbg.S), ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])), vb: document.getElementById('draw').getAttribute('viewBox') }));
      await p.mouse.move(at.x, at.y);
      await p.waitForFunction(() => document.getElementById('pipOver').style.display !== 'none', null, { timeout: 5000 }).catch(() => {});
      const ov1 = await p.evaluate(() => { const o = document.getElementById('pipOver'), t = document.getElementById('pipOverTape'); return { shown: o.style.display !== 'none', mem: o.querySelectorAll('.mem').length, tape: !t.hidden && t.textContent, from: (TrussPreview.current() || {}).from }; });
      check(`${tag}: UI-H6: pointing at a PIP dot previews it in the main view (overlay drawn, taped NOT LOADED, sender 'pip')`, ov1.shown && ov1.mem > 0 && ov1.tape === 'NOT LOADED' && ov1.from === 'pip', JSON.stringify(ov1));
      const tp1 = await p.evaluate(() => (() => { const t = document.getElementById('pipOverTape'), I = document.getElementById('win-inputs'), r = t.getBoundingClientRect(); t.style.pointerEvents = 'auto';
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); t.style.pointerEvents = '';
        return { top: top === t, at: t.dataset.at, inputs: !!I && !I.hidden && I.getClientRects().length > 0, under: top && top !== t ? (top.id || top.className || top.tagName) : '' }; })());
      check(`${tag}: #751 UI-A11: the NOT LOADED tape is the top element at its own centre, with Inputs open (never under a window)`, tp1.top && tp1.inputs && tp1.at === 'free', JSON.stringify(tp1));
      const mid = await p.evaluate(() => ({ S: JSON.stringify(__dbg.S), ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])), vb: document.getElementById('draw').getAttribute('viewBox') }));
      check(`${tag}: UI-A11: the preview changes nothing: S, storage and the main drawing's view byte-identical`, mid.S === before.S && mid.ls === before.ls && mid.vb === before.vb);
      check(`${tag}: the PIP still shows the chart while it previews`, await p.evaluate(() => !document.getElementById('pipChart').hidden));
      await p.keyboard.press('Escape'); await p.waitForTimeout(100);
      check(`${tag}: Esc clears the preview`, await p.evaluate(() => document.getElementById('pipOver').style.display === 'none' && !TrussPreview.current()));
      await p.mouse.move(at.x + 1, at.y);
      await p.waitForFunction(() => document.getElementById('pipOver').style.display !== 'none', null, { timeout: 5000 }).catch(() => {});
      await p.mouse.move(2, 2); await p.waitForTimeout(150);
      check(`${tag}: moving off the chart clears it`, await p.evaluate(() => document.getElementById('pipOver').style.display === 'none' && !TrussPreview.current()));
      const t0 = await p.evaluate(() => document.querySelectorAll('.te-toast, [data-toast]').length);
      await p.mouse.click(at.x, at.y); await settle(p);
      const af = await p.evaluate(() => ({ place: __shell.state.place, S: JSON.stringify(__dbg.S), toasts: [...document.querySelectorAll('#stage [role="status"], #stage .toast, #stage [data-toast]')].filter(e => /Loaded design/.test(e.textContent)).length, over: document.getElementById('pipOver').style.display }));
      check(`${tag}: a click on a PIP dot loads it (S changes), stays in Truss, one 'Loaded design' toast, no overlay`, af.place === 'truss' && af.S !== before.S && af.toasts === 1 && af.over === 'none', JSON.stringify({ place: af.place, toasts: af.toasts, over: af.over, t0 }));
    }
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}

// ---------- UIE-24 part 2b (TE-B-1910, TE-B-1913; UI-H8, UI-H6, UI-W7): the Required-wood curve drawn small in the PIP through
// TrussApp.chartInto(…, 'curve') (paintCurve, the curve's paint-only half); its dots preview in the main view as the chart's do ----------
for (const [w, h] of [[1366, 768], [1024, 600]]) {
  const p = await openPage(b, srv.url, { width: w, height: h });
  await settle(p);
  const tag = `${w}x${h} UIE-24 part 2b`;
  // before any sweep: chartInto('curve') paints (the curve's own empty words), hits nothing; the door still refuses the app's own canvas
  const pre = await p.evaluate(() => {
    const t = document.createElement('canvas'); t.style.cssText = 'position:fixed;left:0;top:0;width:240px;height:150px'; document.body.appendChild(t);
    let o = null, e1 = '', e2 = ''; try { o = TrussApp.chartInto(t, 'curve', { small: true }); } catch (e) { e1 = e.message; }
    try { TrussApp.chartInto(document.getElementById('curveCanvas'), 'curve'); } catch (e) { e2 = e.message; }
    let e3 = ''; try { TrussApp.chartInto(t, 'hist'); } catch (e) { e3 = e.message; }
    t.remove(); return { drawn: o && o.drawn, tab: o && o.tab, hit: o ? o.hit(120, 75) : 'x', e1, e2, e3 };
  });
  check(`${tag}: before a sweep chartInto('curve') draws with no dot to hit; the app's own curve canvas and 'hist' throw`, pre.tab === 'curve' && pre.drawn === 0 && pre.hit === null && !pre.e1 && !!pre.e2 && !!pre.e3, JSON.stringify(pre));
  await p.evaluate(() => { __shell.go('analysis'); });
  await p.evaluate(() => document.getElementById('runSweep').click());
  await p.waitForFunction(() => __dbg.rows.length > 0 && __dbg.live.kind === 'none', null, { timeout: 120000 });
  // Analysis on the curve, then Truss: the PIP shows the other screen, the curve (UI-W7)
  await p.evaluate(() => document.querySelector('#trackTabs [data-t="curve"]').click()); await settle(p);
  await p.evaluate(() => { __shell.go('truss'); __shell.setState('pip', 'T'); }); await settle(p); await settle(p);
  const mainCurve = await p.evaluate(() => document.getElementById('curveCanvas').toDataURL());
  await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p); await settle(p);
  const info = await p.evaluate(() => { const c = document.getElementById('pipChart'), pk = document.querySelector('#win-pip .te-pip-pick'); return { vis: !c.hidden && c.getClientRects().length > 0, drawn: +c.dataset.drawn || 0, tab: c.dataset.tab, val: pk.value, title: document.querySelector('#win-pip .s-ph .wt').textContent, name: c.getAttribute('aria-label') }; });
  check(`${tag}: on Truss with Analysis on the curve, the PIP shows the curve, drawn small with dots (${info.drawn}), named as such`, info.vis && info.tab === 'curve' && info.drawn > 0 && info.val === 'curve' && info.title === 'Required wood' && /swap with the main view/.test(info.name || ''), JSON.stringify(info));
  check(`${tag}: drawing the curve small didn't touch the main curve canvas`, await p.evaluate(() => document.getElementById('curveCanvas').toDataURL()) === mainCurve);
  // a curve dot through the door's own hit test, then the pointer previews it in the main view, a click loads it
  const at = await p.evaluate(() => {
    const c = document.getElementById('pipChart'), r = c.getBoundingClientRect();
    const t = document.createElement('canvas'); t.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;height:${r.height}px`; document.body.appendChild(t);
    const out = TrussApp.chartInto(t, 'curve', { small: true });
    const solid = (x, y) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, c]) => out.hit(x + a, y + c));
    let hit = null; for (let y = 4; y < r.height - 4 && !hit; y += 1) for (let x = 4; x < r.width - 4 && !hit; x += 1) if (solid(x, y)) hit = { x, y };
    t.remove(); return hit ? { x: Math.round(r.left + hit.x), y: Math.round(r.top + hit.y) } : null;
  });
  check(`${tag}: the PIP curve has a dot to point at`, !!at);
  if (at) {
    await p.waitForTimeout(800);
    const before = await p.evaluate(() => ({ S: JSON.stringify(__dbg.S), ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])) }));
    await p.mouse.move(at.x, at.y);
    await p.waitForFunction(() => document.getElementById('pipOver').style.display !== 'none', null, { timeout: 5000 }).catch(() => {});
    const ov = await p.evaluate(() => { const o = document.getElementById('pipOver'), t = document.getElementById('pipOverTape'); return { shown: o.style.display !== 'none', mem: o.querySelectorAll('.mem').length, tape: !t.hidden && t.textContent, from: (TrussPreview.current() || {}).from }; });
    check(`${tag}: UI-H6: pointing at a PIP curve dot previews it in the main view (taped NOT LOADED, sender 'pip')`, ov.shown && ov.mem > 0 && ov.tape === 'NOT LOADED' && ov.from === 'pip', JSON.stringify(ov));
    const mid = await p.evaluate(() => ({ S: JSON.stringify(__dbg.S), ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])) }));
    check(`${tag}: UI-A11: the curve preview changes nothing (S and storage byte-identical)`, mid.S === before.S && mid.ls === before.ls);
    const tp2 = await p.evaluate(() => (() => { const t = document.getElementById('pipOverTape'), I = document.getElementById('win-inputs'), r = t.getBoundingClientRect(); t.style.pointerEvents = 'auto';
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); t.style.pointerEvents = '';
        return { top: top === t, at: t.dataset.at, inputs: !!I && !I.hidden && I.getClientRects().length > 0, under: top && top !== t ? (top.id || top.className || top.tagName) : '' }; })());
    check(`${tag}: #751 UI-A11: the curve preview's NOT LOADED tape is the top element at its own centre (never under a window)`, tp2.top && tp2.at === 'free', JSON.stringify(tp2));
    await p.mouse.move(2, 2); await p.waitForTimeout(150);
    check(`${tag}: moving off the PIP curve clears the preview`, await p.evaluate(() => document.getElementById('pipOver').style.display === 'none' && !TrussPreview.current()));
    await p.mouse.click(at.x, at.y); await settle(p);
    const af = await p.evaluate(() => ({ place: __shell.state.place, S: JSON.stringify(__dbg.S), over: document.getElementById('pipOver').style.display }));
    check(`${tag}: a click on a PIP curve dot loads it and stays in Truss`, af.place === 'truss' && af.S !== before.S && af.over === 'none', JSON.stringify({ place: af.place, over: af.over }));
  }
  // the swap from Truss: the main view shows the curve; the PIP shows Truss
  await p.evaluate(() => document.getElementById('pipChart').focus()); await p.keyboard.press('Enter'); await settle(p);
  const sw = await p.evaluate(() => ({ place: __shell.state.place, tab: __dbg.S.tab, val: document.querySelector('#win-pip .te-pip-pick').value, draw: !document.getElementById('pipDraw').hasAttribute('hidden') && getComputedStyle(document.getElementById('pipDraw')).display !== 'none' }));
  check(`${tag}: Enter on the PIP curve swaps: Analysis on the curve, the PIP shows Truss`, sw.place === 'analysis' && sw.tab === 'curve' && sw.val === 'truss' && sw.draw, JSON.stringify(sw));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

// ---------- UIE-25 (#768; UI-W7, UI-H8, UI-H9, UI-H10; ui-spec 1.5.40): the title, the swap by every route, the first times, always matching ----------
const pipNow = p => p.evaluate(() => {
  const W = document.getElementById('win-pip'), T = document.querySelector('.tabE[data-tab="pip"]'), r = W.getBoundingClientRect(), a = document.activeElement;
  const on = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  return { place: __shell.state.place, main: __shell.state.place === 'truss' ? 'truss' : __dbg.S.tab === 'c3' ? 'trade' : __dbg.S.tab, val: W.querySelector('.te-pip-pick').value, title: W.querySelector('.wt').textContent, name: W.getAttribute('aria-label'),
    tab: T.textContent, pip: on(W), tabOn: on(T), first: __shell.state.pip1, state: __shell.state.w[__shell.state.place].pip, dx: Math.round(innerWidth - 36 - r.right), dy: Math.round(innerHeight - 40 - r.bottom),
    cx: Math.round((r.left + r.right - innerWidth) / 2), cy: Math.round((r.top + r.bottom - innerHeight) / 2), focusIn: W.contains(a) || a === T, body: a === document.body };
});
const corner = s => s.pip && s.dx === 0 && s.dy === 0;
// UI-W7: 'PIP' in any text, name, hint or option on the page (the gallery, a page for the team, is not open here)
const pipWords = p => p.evaluate(() => {
  const re = /\bPIP\b|picture[ -]in[ -]picture/i, out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const e = w.currentNode.parentElement; if (!/^(SCRIPT|STYLE)$/.test(e.tagName) && re.test(w.currentNode.data)) out.push(w.currentNode.data.trim().slice(0, 60)); }
  document.querySelectorAll('*').forEach(e => ['aria-label', 'title', 'aria-description', 'alt', 'placeholder'].forEach(k => { const v = e.getAttribute(k); if (v && re.test(v)) out.push(k + '=' + v.slice(0, 60)); }));
  return out;
});
const pick = (p, k) => p.evaluate(k => { const s = document.querySelector('#win-pip .te-pip-pick'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, k);
const NAMES = { truss: 'Your bridge 2D', trade: 'Trade-off chart', curve: 'Required wood' };
for (const [w, h] of [[1440, 900], [1024, 600]]) for (const scheme of ['light', 'dark']) {
  const tag = `UIE-25 ${w}x${h} ${scheme}`;
  const p = await openPage(b, srv.url, { width: w, height: h }); await p.emulateMedia({ colorScheme: scheme }); await past(p);
  await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
  // UI-W7: each choice, in both places: the title row, the window's name and the tab say what it shows, whole (not cut), and nothing says PIP
  for (const [pl, keys] of [['truss', ['trade', 'curve']], ['analysis', ['truss', 'curve']]]) {
    await p.evaluate(x => __shell.go(x), pl); await settle(p);
    for (const k of keys) {
      await pick(p, k); await settle(p);
      const s = await pipNow(p), bad = await pipWords(p), cut = await p.evaluate(() => { const t = document.querySelector('#win-pip .wt'); return t.scrollWidth > t.clientWidth + 1; });
      check(`${tag} UI-W7 ${pl}, ▾ ${k}: the title, the window's name and the tab say '${NAMES[k]}', whole`, s.title === NAMES[k] && s.name === NAMES[k] && s.tab === '◂ ⧉ ' + NAMES[k] && !cut, JSON.stringify({ ...s, cut }));
      check(`${tag} UI-W7 ${pl}, ▾ ${k}: no 'PIP' in the text, names, hints or options`, bad.length === 0, bad.join(' | '));
    }
  }
  const ax = await p.locator('#stage').ariaSnapshot();
  check(`${tag} UI-W7: no 'PIP' in the accessibility tree`, !/\bPIP\b/i.test(ax) && /Your bridge 2D|Required wood/.test(ax));
  // UI-H8: each route to what the PIP shows puts the screen just left in it. It never shows the main view's screen
  const routes = { 'its picture (Truss)': ['truss', () => p.evaluate(() => { document.getElementById('pipChart').focus(); }).then(() => p.keyboard.press('Enter'))], '⛶ (Analysis)': ['analysis', () => p.focus('#win-pip .te-pip-full').then(() => p.keyboard.press('Enter'))],
    'the top bar, to Analysis': ['truss', () => p.click('#shellNav .lab[data-go="analysis"]')], 'the top bar, to Truss': ['analysis', () => p.click('#shellNav .lab[data-go="truss"]')],
    'the top bar\'s Analysis in 3D': ['truss', () => p.click('[data-sw="a:3"]')], 'the top bar\'s Truss in 3D': ['analysis', () => p.click('[data-sw="t:3"]')], '← Back': ['analysis', () => p.click('#navBack')] };
  for (const [nm, [from, act]] of Object.entries(routes)) {
    await p.evaluate(() => { __shell.go('analysis'); document.querySelector('#trackTabs [data-t="trade"]').click(); }); await settle(p);
    await p.evaluate(() => __shell.go('truss')); await settle(p); await pick(p, 'trade'); await settle(p);
    if (from === 'analysis') { await p.evaluate(() => __shell.go('analysis')); await settle(p); }
    const a = await pipNow(p); await act(); await settle(p); const z = await pipNow(p);
    check(`${tag} UI-H8 by ${nm}: the main view takes what the PIP showed, the PIP takes the screen just left`, a.place === from && a.val !== a.main && z.main === a.val && z.val === a.main && z.state === a.state, JSON.stringify({ was: [a.main, a.val], now: [z.main, z.val] }));
  }
  // going anywhere else leaves it as it is: the PIP on the curve, Truss -> Analysis on the chart -> its tabs -> Truss
  await p.evaluate(() => __shell.go('truss')); await settle(p); await pick(p, 'curve'); await settle(p);
  const seen = [];
  for (const f of [() => __shell.go('analysis'), () => document.querySelector('#trackTabs [data-t="mem"]').click(), () => document.querySelector('#trackTabs [data-t="trade"]').click(), () => __shell.go('truss')]) { await p.evaluate(f); await settle(p); const s = await pipNow(p); seen.push(s.main + ':' + s.val); }
  check(`${tag} UI-H8: going to a screen the PIP doesn't show leaves the PIP as it is`, seen.join() === 'trade:curve,mem:curve,trade:curve,truss:curve', seen.join());
  await p.evaluate(() => __shell.go('analysis')); await settle(p); await p.evaluate(() => document.querySelector('#trackTabs [data-t="curve"]').click()); await settle(p);
  const tb = await pipNow(p);
  check(`${tag} UI-H8 by an Analysis tab: the curve in the main view, the chart just left in the PIP`, tb.main === 'curve' && tb.val === 'trade', JSON.stringify([tb.main, tb.val]));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}
// UI-H9: the first times, in a fresh profile
for (const [w, h] of [[1440, 900], [1024, 600]]) {
  const tag = `UIE-25 UI-H9 ${w}x${h}`, wide = w >= 1100, home = s => wide ? corner(s) && s.tabOn : !s.pip && s.tabOn && s.state === 'T';
  // near the centre: nearer to it than to the corner, and never over another window or the view control
  const near = s => s.pip && Math.hypot(s.cx, s.cy) < Math.hypot(s.dx, s.dy);
  const over = p => p.evaluate(() => { const r = document.getElementById('win-pip').getBoundingClientRect(); return [...document.querySelectorAll('#stage .s-pan:not(#win-pip), #stage .tabE, #shellNav, #resCard, #stage .navpad')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.left < r.right && r.left < q.right && q.top < r.bottom && r.top < q.bottom; }).map(e => e.id || e.className); });
  const p = await openPage(b, srv.url, { width: w, height: h }); await settle(p);
  const s0 = await pipNow(p);
  check(`${tag} (1): a first visit on Truss has no PIP and no tab`, !s0.pip && !s0.tabOn && s0.first === 0, JSON.stringify(s0));
  const f6 = []; for (let k = 0; k < 12; k++) { await p.keyboard.press('F6'); f6.push((await pipNow(p)).focusIn); }
  check(`${tag} (1): F6 never lands on it`, !f6.includes(true));
  await p.click('#shellNav .lab[data-go="analysis"]'); await settle(p);
  const a0 = await pipNow(p), o0 = await over(p);
  check(`${tag} (2): the first time in Analysis it opens near the centre, showing Your bridge, focus not moved to it`, near(a0) && a0.val === 'truss' && a0.title === 'Your bridge 2D' && !a0.focusIn, JSON.stringify(a0));
  check(`${tag} (2): near the centre it covers no window, tab or view control`, o0.length === 0, o0.join());
  await p.waitForFunction(() => document.getElementById('win-pip').classList.contains('pip-slide'), null, { timeout: 6000 }).catch(() => {});
  const tr = await p.evaluate(() => getComputedStyle(document.getElementById('win-pip')).transition); await p.waitForTimeout(1000);
  const a1 = await pipNow(p);
  check(`${tag} (2): after a few seconds it slides (600 ms ease-out) and is home: ${wide ? 'in its corner' : 'its tab, the default under 1100 px'}`, /transform 0\.6s ease-out/.test(tr) && home(a1) && !a1.focusIn, JSON.stringify({ tr, a1 }));
  await p.click('#shellNav .lab[data-go="truss"]'); await settle(p);
  const t0 = await pipNow(p);
  check(`${tag} (3): the first return to Truss does the same with the Analysis screen just left`, near(t0) && t0.val === 'trade' && t0.first === 2 && !t0.focusIn, JSON.stringify(t0));
  await p.waitForTimeout(4000); const t1 = await pipNow(p);
  check(`${tag} (3): and goes home`, home(t1) && !t1.focusIn, JSON.stringify(t1));
  await p.click('#shellNav .lab[data-go="analysis"]'); await settle(p); const a2 = await pipNow(p);
  check(`${tag} (4): after that it starts in its corner, in the state it was left in`, home(a2), JSON.stringify(a2));
  await p.reload(); await p.waitForFunction(() => window.__shell && window.__dbg && window.__dbg.res); await settle(p);
  check(`${tag} (4): and after a reload`, home(await pipNow(p)) && (await pipNow(p)).first === 2);
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
  // a press or a key outside sends it home at once; inside it does not
  for (const how of ['press', 'key']) {
    const q = await openPage(b, srv.url, { width: w, height: h }); await settle(q);
    await q.click('#shellNav .lab[data-go="analysis"]'); await settle(q);
    const box = await q.evaluate(() => { const r = document.getElementById('pipNum').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await q.mouse.move(...box); await q.mouse.down(); await q.mouse.up(); await q.waitForTimeout(100);
    check(`${tag}: a press inside the PIP leaves it near the centre`, near(await pipNow(q)));
    if (how === 'press') { await q.mouse.move(w / 2, h - 4); await q.mouse.down(); } else await q.keyboard.press('Shift');
    await q.waitForTimeout(100); const s = await pipNow(q);
    check(`${tag}: a ${how} outside sends it home at once, focus not moved to it`, home(s) && !s.focusIn, JSON.stringify(s));
    await q.mouse.up(); await q.close();
  }
  // focus the person put inside a PIP that folds in its corner is never dropped to <body> (UI-K2)
  if (!wide) {
    const q = await openPage(b, srv.url, { width: w, height: h }); await settle(q); await q.evaluate(() => __shell.go('analysis')); await settle(q);
    await q.focus('#win-pip .te-pip-full'); await q.waitForTimeout(4200);
    check(`${tag} UI-K2: folding with focus inside puts focus on the tab`, await q.evaluate(() => document.activeElement.dataset.tab === 'pip')); await q.close();
  }
  // a list tab fills the stage: the PIP is home at once there, so the Members list is never fitted around it (UI-A24)
  { const q = await openPage(b, srv.url, { width: w, height: h }); await settle(q); await q.evaluate(() => { __shell.go('analysis'); document.querySelector('#trackTabs [data-t="mem"]').click(); }); await settle(q);
    check(`${tag} UI-A24: on Members it is home at once`, home(await pipNow(q)), JSON.stringify(await pipNow(q))); await q.close(); }
  // with Inputs open on a short stage nothing near the centre is free: home at once, never over View options (UI-W16)
  if (!wide) { const q = await openPage(b, srv.url, { width: w, height: h }); await settle(q); await q.evaluate(() => { __shell.go('analysis'); __shell.setState('inputs', 'W'); }); await settle(q);
    const s = await pipNow(q), o = s.pip ? await over(q) : []; check(`${tag} UI-W16: no free place: home at once, over no window`, home(s) && o.length === 0, JSON.stringify({ s, o })); await q.close(); }
  // reduced motion opens it at home, never near the centre
  { const q = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }); await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' })); await q.goto(srv.url); await q.waitForFunction(() => window.__dbg && window.__dbg.res); await settle(q);
    await q.evaluate(() => __shell.go('analysis')); await q.waitForTimeout(100); const s = await pipNow(q); await q.evaluate(() => __shell.go('truss')); await q.waitForTimeout(100); const t = await pipNow(q);
    check(`${tag}: with reduced motion both first times open at home`, home(s) && home(t) && t.first === 2, JSON.stringify([s, t])); await q.close(); }
  // a layout saved before 1.5.40 (a PIP state, no pip1) counts as past both
  { const q = await openPage(b, srv.url, { width: w, height: h }); await settle(q); await past(q);
    const old = await q.evaluate(() => { const k = Object.keys(localStorage).find(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.shell && v.shell.w; } catch (e) { return false; } }); if (!k) return false; const v = JSON.parse(localStorage.getItem(k)); delete v.shell.pip1; localStorage.setItem(k, JSON.stringify(v)); return true; });
    await q.reload(); await q.waitForFunction(() => window.__shell && window.__dbg && window.__dbg.res); await settle(q);
    const s = await pipNow(q); await q.evaluate(() => __shell.go('analysis')); await settle(q); const t = await pipNow(q);
    check(`${tag}: a PIP state saved before 1.5.40 skips both first times`, old && s.first === 2 && home(s) && home(t), JSON.stringify({ old, s, t })); await q.close(); }
}
// UI-H10: what changes how the chart looks shows in the PIP at once (well inside the once-a-second paint for new results), both ways
{
  const p = await openPage(b, srv.url, { width: 1440, height: 900 }); await past(p);
  await p.evaluate(() => { __shell.go('analysis'); document.getElementById('runSweep').click(); });
  await p.waitForFunction(() => __dbg.rows.length > 0 && __dbg.live.kind === 'none', null, { timeout: 120000 });
  await p.evaluate(() => document.querySelector('#trackTabs [data-t="curve"]').click()); await settle(p); await pick(p, 'trade'); await p.waitForTimeout(1500);
  const pic = () => p.evaluate(() => document.getElementById('pipChart').toDataURL());
  const change = async (name, f) => { const was = await pic(); await p.evaluate(f); await p.waitForTimeout(400); check(`UIE-25 UI-H10: ${name} shows in the PIP's chart at once`, (await pic()) !== was); };
  await change('Group by', () => { const g = document.getElementById('groupBy'); g.value = g.value === 'panels' ? 'height' : 'panels'; g.dispatchEvent(new Event('change', { bubbles: true })); });
  await change('Group by, changed again at once', () => { const g = document.getElementById('groupBy'); g.value = 'pattern'; g.dispatchEvent(new Event('change', { bubbles: true })); });
  await change('a theme change', () => __shell.applyTheme('blueprint'));
  await p.evaluate(() => { document.querySelector('#trackTabs [data-t="trade"]').click(); }); await settle(p); await p.evaluate(() => document.querySelector('#chartDimDock [data-cd="c3"]').click()); await p.evaluate(() => __shell.go('truss')); await settle(p); await pick(p, 'trade'); await settle(p);
  const d3 = await p.evaluate(() => document.getElementById('pipChart').dataset.tab); await p.evaluate(() => document.querySelector('[data-cd="trade"]').click()); await p.waitForTimeout(400);
  const d2 = await p.evaluate(() => document.getElementById('pipChart').dataset.tab);
  check('UIE-25 UI-H10: the chart is 3D in the PIP while Analysis is in 3D, and 2D again at once', d3 === 'c3' && d2 === 'trade', JSON.stringify({ d3, d2 }));
  check('UIE-25 UI-H10: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}

await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} PIP checks passed`);
process.exit(bad.length ? 1 : 0);
