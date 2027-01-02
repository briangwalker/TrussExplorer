// UIE-18 (#619 part 1, TE-B-1231): the PIP window in the bottom-right reserve.
// UI-W7 (the ◂ ⧉ ‹what it shows› tab always on screen, three states, the other screen live, numbers only), UI-H5 (one drawing code: the PIP draws
// through TrussApp.drawInto -> renderDrawing and never moves the main view), UI-W16 (the 360 x 240 reserve: the PIP sits inside it and
// nothing else covers it), UI-W20 (the ⋮⋮ grip on the PIP, which moves; on no other window), UI-K1 / UI-K2 (F6 reaches it), UI-H8 (a
// constant height when its content changes).
// Run: python3 build.py && node tests/ui/pip.mjs
import { serve, browser, openPage, checker, waitRows } from './harness.mjs';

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
// UIE-28: the storage keys that differ between two snapshots (JSON of [key, value] pairs). se310-truss-backups is left out: the app copies the
// design there on a timer about 15 s after a change (update() in the app), so it can land between any two snapshots (#819). Every other key counts.
const lsDiff = (a, c) => { const A = new Map(JSON.parse(a)), C = new Map(JSON.parse(c)); return [...new Set([...A.keys(), ...C.keys()])].filter(k => k !== 'se310-truss-backups' && A.get(k) !== C.get(k)); };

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
      check(`${tag} [${st}]: UI-W7: the ◂ ⧉ ‹what it shows› tab is on screen`, !!m.pipT && inside(m.pipT, stage), JSON.stringify(m.pipT));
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
  await p.evaluate(() => __shell.go('analysis')); await settle(p);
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
  check('the tab\'s name says what it does', await p.evaluate(() => /^(Show .+|Fold .+ to its tab)$/.test(document.querySelector('.tabE[data-tab="pip"]').getAttribute('aria-label'))));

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
  // QA on #218 (UI-K2, UI-V6): no hint names F6 for the home view, and in Truss 3D the Home key does what the hints now say
  const hints = await p.evaluate(() => [...document.querySelectorAll('[title], .hint, .dnote')].flatMap(e => [e.title, e.matches('.hint, .dnote') ? e.textContent : '']).filter(t => /home view/i.test(t)));
  check('UI-K2: the hints for the home view name the Home key, never F6', hints.filter(t => /Home key/.test(t)).length >= 4 && !hints.some(t => /F6/.test(t)), JSON.stringify(hints.map(t => t.slice(-90))));
  await p.evaluate(() => document.querySelector('#shellNav [data-ana="3d"], #anaSwitch [data-ana="3d"]').click()); await settle(p);
  await p.evaluate(() => document.getElementById('c3d').focus());
  await p.keyboard.press('+'); const zIn = await p.evaluate(() => __v3.zoom);
  await p.keyboard.press('Home'); await settle(p); const zHome = await p.evaluate(() => __v3.zoom);
  check('UI-K2: in Truss 3D the Home key goes back to the home view after a zoom', zIn > 1.1 && zHome === 1, JSON.stringify({ zIn, zHome }));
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
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(700);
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

// ---------- RMA-130 (#693, UI-D7 (3)): a short window with Inputs in words: Home shrinks as far as it must, and cuts nothing off for it ----------
// Truss 2D, starter bridge, PIP open. The text kept at 10 px makes the drawing taller at a smaller size, so the alpha.12 fit is lower there than
// at the size the search starts from. Red on def3b63 at x 600: Home stopped at 0.959 px/mm with two callouts and the pile on the box. At
// 1100 x 560 the smaller fit alone would push 'fits' out of the window, so Home also slides left (the pile is cut off there, as it was).
{
  const look = () => {
    const sv = document.getElementById('draw'), r = sv.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, out = { on: [], cut: [], edge: [] };
    sv.querySelectorAll('[data-keep]').forEach(e => { const q = e.getBoundingClientRect(), c = e.closest('[data-callout]'), k = c ? c.dataset.callout : e.dataset.keep, g = /^(support|books|pile)$/.test(k) ? 8 : 0;
      if (q.right + g > vw - 360 && q.bottom + g > vh - 240) out.on.push(k);
      if (q.left < -1 || q.top < -1 || q.right > vw + 1 || q.bottom > vh + 1) out.cut.push(k);
      if (q.left < r.left - 1 || q.top < r.top - 1 || q.right > r.right + 1 || q.bottom > r.bottom + 1) out.edge.push(k); });
    return { ...out, n: sv.querySelectorAll('[data-callout] [data-keep], [data-pile]').length, s: r.width / sv.viewBox.baseVal.width, fit: JSON.parse(sv.dataset.homeFit || 'null'), inputs: __shell.inputsMode() };
  };
  for (const [w, h] of [[1150, 600], [1200, 600], [1100, 560]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(700);
    await p.evaluate(() => { __shell.applyTheme('wireframe'); __shell.setState('pip', 'W'); }); await settle(p);
    await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('+'); await p.keyboard.press('Home'); await settle(p);
    const a = await p.evaluate(look), tag = `RMA-130 ${w}x${h} Truss 2D`, info = JSON.stringify(a);
    check(`${tag}: Inputs in words, the three callouts and the pile are drawn, Home not under the alpha.12 fit`, a.inputs === 'W' && a.n === 4 && a.fit && a.s >= a.fit.s12 * (1 - 1e-3), info);
    if (h === 600) {
      check(`${tag}: no support, books, callout, legend or pile on the PIP's default box`, a.on.length === 0, info);
      check(`${tag}: each of them is whole in the window and in the picture (within 1 px)`, !a.cut.length && !a.edge.length, info);
    } else check(`${tag}: nothing but the pile is cut off by the window's edge`, a.cut.every(k => k === 'pile'), info);
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}

// ---------- RMA-132 (#693, UI-D7 (2) and (3)): there, Home also slides clear of the Drawing window's icons, and never shrinks the bridge under 150 px ----------
// Truss 2D, starter bridge, PIP open. Red on ccc7736: 'fits' and the pile lay partly under the icons at both 600 px sizes, at 1100 the pile was cut
// off and the right desk ended short of the picture's edge; at 1100 x 520 the bridge was 123 px wide, end joint to end joint.
{
  const look = () => {
    const sv = document.getElementById('draw'), r = sv.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, k = sv.getScreenCTM().a, xs = __dbg.tr.nodes.map(n => n[0]);
    const D = document.getElementById('win-drawing').getBoundingClientRect(), I = document.getElementById('win-inputs').getBoundingClientRect(), out = { box: [], icons: [], cut: [] };
    const kept = [...sv.querySelectorAll('[data-callout] [data-keep], [data-pile]')];
    kept.forEach(e => { const q = e.getBoundingClientRect(), c = e.closest('[data-callout]'), n = c ? c.dataset.callout : 'pile', g = c ? 0 : 8;
      if (q.right + g > vw - 360 && q.bottom + g > vh - 240) out.box.push(n);
      if (q.right > D.left && q.left < D.right && q.bottom > D.top && q.top < D.bottom) out.icons.push(n);
      if (q.left < I.right || q.top < 0 || q.right > vw || q.bottom > vh) out.cut.push(n); });
    return { ...out, n: kept.length, icW: Math.round(D.width), s: k, w: Math.round((Math.max(...xs) - Math.min(...xs)) * k), desk: Math.round(r.right - sv.querySelector('[data-break="right"]').getBoundingClientRect().right), fit: JSON.parse(sv.dataset.homeFit || 'null') };
  };
  for (const [w, h] of [[1100, 600], [1200, 600], [1100, 520]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(700);
    await p.evaluate(() => { __shell.applyTheme('wireframe'); __shell.setState('pip', 'W'); }); await settle(p);
    await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('+'); await p.keyboard.press('Home'); await settle(p);
    const a = await p.evaluate(look), tag = `RMA-132 ${w}x${h} Truss 2D`, info = JSON.stringify(a);
    if (h === 600) {
      check(`${tag}: the three callouts and the pile are whole, right of Inputs, off the PIP's default box and off the Drawing window's icons`, a.n === 4 && a.icW > 0 && a.icW < 100 && !a.box.length && !a.icons.length && !a.cut.length, info);
      check(`${tag}: the right desk runs to the picture's right edge (within 4 px)`, Math.abs(a.desk) <= 4, info);
    } else check(`${tag}: clearing the box would take the bridge under 150 px, so Home stays at the first draw's alpha.12 fit (178 px, as before RMA-130)`, Math.abs(a.w - 178) <= 2, info);
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}

// ---------- RMA-133 (#693, UI-D2, UI-D7): when Home slides left, both desks still run to the picture's edges ----------
// Truss 2D, starter bridge, PIP open. Red on e7f7ca1: the right desk ended 149 px (1100 x 600, Inputs as icons) and 61 px (1920 x 1080, in words)
// short, the left one as far outside the picture. At 1555 x 820 Home shrinks a little and then slides. The view is the one e7f7ca1 had.
{
  const look = () => {
    const sv = document.getElementById('draw'), r = sv.getBoundingClientRect(), k = sv.getScreenCTM().a, F = JSON.parse(sv.dataset.homeFit || 'null'), at = n => sv.querySelector(`[data-break="${n}"]`).getBoundingClientRect();
    return { left: Math.round(at('left').left - r.left), right: Math.round(r.right - at('right').right), s: k, fit: F, x0: Math.round(sv.getScreenCTM().e * 10) / 10, inputs: __shell.inputsMode() };
  };
  for (const [w, h, inp, s, x0] of [[1100, 600, 'I', 1.4457, 248.4], [1920, 1080, 'W', 3.607, 707.3], [1555, 820, 'W', 2.4911, 603.4]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(700);
    await p.evaluate(i => { __shell.applyTheme('wireframe'); __shell.setState('pip', 'W'); __shell.setState('inputs', i); }, inp); await settle(p);
    await p.evaluate(() => document.getElementById('drawWrap').focus()); await p.keyboard.press('+'); await p.keyboard.press('Home'); await settle(p);
    const a = await p.evaluate(look), tag = `RMA-133 ${w}x${h} Truss 2D`, info = JSON.stringify(a);
    check(`${tag}: both desks run to the picture's edges (within 4 px)`, Math.abs(a.left) <= 4 && Math.abs(a.right) <= 4, info);
    check(`${tag}: the view is the one it was (${s} px/mm, the left table's edge at x ${x0})`, a.inputs === inp && Math.abs(a.s - s) <= 0.01 * s && Math.abs(a.x0 - x0) <= 3, info);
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
    check(`${tag} ▾ lists only what the PIP can draw, never what the main view shows (no entry whose picture doesn't match its name)`, t0.pickVis && !!t0.opts && !t0.opts.some(o => o.v === 'truss') && t0.opts.filter(o => !o.off).map(o => o.v).join() === 'inputs,trade,curve', JSON.stringify(t0.opts));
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
    check(`${tag} Analysis (Design history): ▾ offers Truss, Inputs, the chart and the curve`, ah.opts.filter(o => !o.off).map(o => o.v).join() === 'truss,inputs,trade,curve', JSON.stringify(ah.opts));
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
      check(`${tag}: UI-A11: the preview changes nothing: S, storage and the main drawing's view byte-identical`, mid.S === before.S && lsDiff(before.ls, mid.ls).length === 0 && mid.vb === before.vb, JSON.stringify({ S: mid.S === before.S, view: mid.vb === before.vb, keysChanged: lsDiff(before.ls, mid.ls) }));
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
    check(`${tag}: UI-A11: the curve preview changes nothing (S and storage byte-identical)`, mid.S === before.S && lsDiff(before.ls, mid.ls).length === 0, JSON.stringify({ S: mid.S === before.S, keysChanged: lsDiff(before.ls, mid.ls) }));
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

// ---------- UIE-25 (#768, TE-B-1957; UI-W7's title, UI-H8 by every route, UI-H9 the first times, UI-H10) ----------
// A fresh profile each time (openPage opens a new context), so the first times are real.
const now25 = p => p.evaluate(() => {
  const W = document.getElementById('win-pip'), T = document.querySelector('.tabE[data-tab="pip"]'), vis = e => !!e && !e.hidden && e.getClientRects().length > 0;
  const r = W.getBoundingClientRect(), a = document.activeElement;
  return { place: __shell.state.place, tab: __dbg.S.tab, first: __shell.state.pipFirst, mid: __shell.pipMid, win: vis(W), tabOn: vis(T), st: W.dataset.state,
    title: W.querySelector('.s-ph .wt').textContent, name: W.getAttribute('aria-label'), tabText: T.textContent, tabName: T.getAttribute('aria-label'), val: W.querySelector('.te-pip-pick').value,
    over: vis(W) ? [...document.querySelectorAll('#stage .s-pan:not(#win-pip), #stage .tabE:not([data-tab="pip"])')].filter(vis).filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map(e => e.id || e.dataset.tab) : [],
    cut: (t => t.scrollWidth > t.clientWidth + 1)(W.querySelector('.s-ph .wt')),
    cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), right: Math.round(r.right), vw: innerWidth, vh: innerHeight, slide: W.classList.contains('pip-slide'),
    inPip: W.contains(a) || a === T, main: __shell.state.place === 'truss' ? 'truss' : (__dbg.S.tab === 'c3' ? 'trade' : __dbg.S.tab) };
});
// near the centre: the stage's middle point is inside it or within 100 px, and no window or tab covers it (UI-W16)
const centred = n => n.win && n.mid && Math.abs(n.cx - n.vw / 2) <= 262 && Math.abs(n.cy - n.vh / 2) <= 200 && n.over.length === 0;
// home: under 1100 px its corner state is the tab (UIE-18, UI-W15)
const cornered = n => !n.mid && n.tabOn && (n.vw < 1100 ? !n.win && n.st === 'T' : n.win && n.right === n.vw - 36);
const words25 = p => p.evaluate(() => {   // every word a person can see or a screen reader can read on the stage
  const out = []; document.querySelectorAll('#stage *').forEach(e => {
    if (e.closest('script, style')) return;
    for (const k of ['aria-label', 'title', 'alt', 'placeholder', 'aria-description', 'aria-roledescription']) { const v = e.getAttribute(k); if (v) out.push(v); }
    for (const c of e.childNodes) if (c.nodeType === 3 && c.nodeValue.trim()) out.push(c.nodeValue.trim());
  }); return out.filter(t => /\bPIP\b|picture[ -]in[ -]picture/i.test(t)); });
const click25 = (p, q) => p.evaluate(q => document.querySelector(q).click(), q);
await Promise.all([[1440, 900], [1024, 600]].flatMap(([w, h]) => ['light', 'dark'].map(async scheme => {
  const p = await openPage(b, srv.url, { width: w, height: h }); await p.emulateMedia({ colorScheme: scheme }); await settle(p);
  const tag = `${w}x${h} ${scheme} UIE-25`;
  let n = await now25(p);
  check(`${tag} UI-H9 (1): a first visit on Truss has no PIP and no tab`, n.place === 'truss' && !n.win && !n.tabOn && n.first === 0, JSON.stringify(n));
  // the first time in Analysis, by the real button
  await p.click('#shellNav .lab[data-go="analysis"]'); await settle(p); n = await now25(p);
  check(`${tag} UI-H9 (2): the first time in Analysis it opens near the centre, showing Your bridge`, centred(n) && n.title === 'Your bridge 2D' && n.first === 1, JSON.stringify(n));
  check(`${tag} UI-H9: it doesn't take focus`, !n.inPip);
  await p.waitForFunction(() => document.getElementById('win-pip').classList.contains('pip-slide'), null, { timeout: 8000 }).catch(() => {});
  check(`${tag} UI-H9: after a few seconds it slides`, (await now25(p)).slide);
  await p.waitForTimeout(900); n = await now25(p);
  check(`${tag} UI-H9: ...to its corner, still without focus`, cornered(n) && !n.slide && !n.inPip, JSON.stringify(n));
  // the first return to Truss, from the curve
  await click25(p, '#trackTabs [data-t="curve"]'); await settle(p);
  await p.click('#shellNav .lab[data-go="truss"]'); await settle(p); n = await now25(p);
  check(`${tag} UI-H9 (3): the first return to Truss opens it near the centre with the Analysis screen just left`, centred(n) && n.title === 'Required wood' && n.first === 2 && !n.inPip, JSON.stringify(n));
  await p.mouse.click(w / 2, 4); await p.waitForTimeout(60); n = await now25(p);
  check(`${tag} UI-H9: a pointer-down outside sends it to its corner at once, no slide`, cornered(n) && !n.slide, JSON.stringify(n));
  await click25(p, '#shellNav .lab[data-go="analysis"]'); await settle(p); n = await now25(p);
  check(`${tag} UI-H9 (4): after that it starts in its corner`, cornered(n), JSON.stringify(n));
  await p.reload(); await p.waitForFunction(() => window.__shell && window.__dbg && window.__dbg.res); await settle(p); n = await now25(p);
  check(`${tag} UI-H9: remembered after a reload`, n.first === 2 && cornered(n), JSON.stringify(n));
  // UI-W7: names, and no 'PIP' in any word, in each place, for each ▾ choice, folded and as icons
  const NAMES = { truss: 'Your bridge 2D', inputs: 'Inputs', trade: 'Trade-off chart', curve: 'Required wood' }, bad = [], wrong = [];
  for (const go of ['truss', 'trade', 'hist', 'curve', 'mem']) {
    await p.evaluate(g => { __shell.go(g === 'truss' ? 'truss' : 'analysis'); if (g !== 'truss') document.querySelector(`#trackTabs [data-t="${g}"]`).click(); __shell.setState('pip', 'W'); }, go); await settle(p);
    for (const k of await p.evaluate(() => [...document.querySelector('.te-pip-pick').options].filter(o => !o.disabled).map(o => o.value))) {
      await p.evaluate(k => { const s = document.querySelector('.te-pip-pick'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, k); await p.waitForTimeout(80);
      for (const st of ['W', 'I', 'T']) {
        await p.evaluate(s => __shell.setState('pip', s), st); await p.waitForTimeout(60);
        n = await now25(p); bad.push(...await words25(p));
        if (n.val !== k || n.title !== NAMES[k] || n.name !== NAMES[k] || n.tabText !== '◂ ⧉ ' + NAMES[k] || !n.tabName.includes(NAMES[k]) || (st === 'W' && n.cut)) wrong.push([go, k, st, n.title, n.name, n.tabText, n.tabName]);
      }
      await p.evaluate(() => __shell.setState('pip', 'W'));
    }
  }
  check(`${tag} UI-W7: no 'PIP' in the text or the names, in every place, ▾ choice and state`, bad.length === 0, JSON.stringify([...new Set(bad)]));
  check(`${tag} UI-W7: the title (not cut off), the tab and the accessible names say what it shows`, wrong.length === 0, JSON.stringify(wrong.slice(0, 4)));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
})));
// UI-H8: every route. From Truss with the chart small, going to the chart puts Truss there, and back; going elsewhere leaves it as it is
{
  const p = await openPage(b, srv.url, { width: 1440, height: 900 }); await settle(p);
  const pick = async k => { await p.evaluate(k => { const s = document.querySelector('.te-pip-pick'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, k); await settle(p); };
  await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
  const same = []; const at = async () => { const n = await now25(p); if (n.main === n.val) same.push([n.main, n.val]); return n; };
  const ROUTES = {   // [to the chart, back to Truss]
    'the picture and ⛶': ['#pipChart', '.te-pip-full'], 'the top bar\'s words': ['#shellNav .lab[data-go="analysis"]', '#shellNav .lab[data-go="truss"]'],
    'the top bar\'s 2D switch': ['#shellNav [data-sw="a:2"]', '#shellNav [data-sw="t:2"]'], 'the top bar\'s 3D switch': ['#shellNav [data-sw="a:3"]', '#shellNav [data-sw="t:2"]'],
  };
  for (const [name, [to, back]] of Object.entries(ROUTES)) {
    await click25(p, to); await settle(p); const a = await at();
    await click25(p, back); await settle(p); const c = await at();
    check(`UI-H8 by ${name}: to the chart, the PIP takes Truss; back, it takes the chart`, a.main === 'trade' && a.val === 'truss' && c.main === 'truss' && c.val === 'trade', JSON.stringify([a.main, a.val, c.main, c.val]));
  }
  // one press that goes to a place and then a tab is one move: Analysis was on the curve, the chart is in the PIP, the switch goes to the chart
  await p.evaluate(() => { __shell.go('analysis'); document.querySelector('#trackTabs [data-t="curve"]').click(); }); await settle(p); await at();
  await p.evaluate(() => __shell.go('truss')); await settle(p); await pick('trade');
  await click25(p, '#shellNav [data-sw="a:2"]'); await settle(p); let n = await at();
  check('UI-H8: the switch from Truss straight to the chart leaves Truss in the PIP, not the tab it passed', n.main === 'trade' && n.val === 'truss', JSON.stringify([n.main, n.val]));
  // going somewhere the PIP doesn't show leaves it as it is; going to what it shows takes the screen just left
  await click25(p, '#trackTabs [data-t="hist"]'); await settle(p); n = await at();
  check('UI-H8: going elsewhere leaves the PIP as it is', n.main === 'hist' && n.val === 'truss', JSON.stringify([n.main, n.val]));
  await click25(p, '#trackTabs [data-t="trade"]'); await settle(p); await pick('curve');
  await click25(p, '#trackTabs [data-t="curve"]'); await settle(p); n = await at();
  check('UI-H8: a tab the PIP shows swaps too (the PIP takes the chart)', n.main === 'curve' && n.val === 'trade', JSON.stringify([n.main, n.val]));
  check('UI-H8: the PIP never showed the main view\'s screen', same.length === 0, JSON.stringify(same));
  // UI-H10: the chart in the PIP follows the 2D / 3D switch, Group by and the theme at once
  await click25(p, '#runSweep'); await p.waitForFunction(() => __dbg.rows.length > 0 && __dbg.live.kind === 'none', null, { timeout: 120000 });
  await pick('trade'); await p.waitForTimeout(1200);
  const pic = () => p.evaluate(() => { const c = document.getElementById('pipChart'); return { tab: c.dataset.tab, px: c.toDataURL() }; });
  let q = await pic();
  const step = async (what, f, arg) => { await p.evaluate(f, arg); await p.waitForTimeout(700); const z = await pic(); check(`UI-H10: ${what} shows in the PIP at once`, z.px !== q.px, z.tab); q = z; await p.waitForTimeout(500); return z; };
  const gb = await p.evaluate(() => { const s = document.getElementById('groupBy'); return s ? { now: s.value, all: [...s.options].map(o => o.value) } : null; });
  check('UI-H10 setup: Group by is there', !!gb, JSON.stringify(gb));
  if (gb) await step('a Group by change', v => { const s = document.getElementById('groupBy'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, gb.all.find(v => v !== gb.now && v !== 'none') || 'none');
  await step('a theme change', () => __shell.applyTheme('wireframe'));
  await p.evaluate(() => __shell.go('truss')); await settle(p); await pick('trade'); await p.waitForTimeout(1200); q = await pic();
  check('UI-H10: the chart\'s 2D is what the PIP shows', q.tab === 'trade', q.tab);
  const z = await step('the chart\'s 3D switch', () => document.querySelector('#chartDimDock [data-cd="c3"]').click());
  check('UI-H10: ...as the 3D chart', z.tab === 'c3', z.tab);
  check('UI-H8, UI-H10: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}
// UI-H9: a key outside, a key inside, the grip, reduced motion, a layout saved before 1.5.40, a damaged value
{
  const open = async o => { const p = await openPage(b, srv.url, { width: 1440, height: 900 }); if (o) await p.emulateMedia(o); await settle(p); return p; };
  let p = await open();
  await click25(p, '#shellNav .lab[data-go="analysis"]'); await settle(p);
  await p.evaluate(() => document.querySelector('#win-pip .te-pip-pick').focus()); await p.keyboard.press('Shift'); await p.waitForTimeout(60);
  check('UI-H9: a key inside it leaves it near the centre', centred(await now25(p)));
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Shift'); await p.waitForTimeout(60);
  let n = await now25(p);
  check('UI-H9: a key outside it sends it to its corner at once', cornered(n) && !n.slide, JSON.stringify(n));
  await p.evaluate(() => __shell.go('truss')); await settle(p);
  const g = await p.evaluate(() => { const r = document.querySelector('#win-pip .grip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x + 60, g.y + 40, { steps: 3 }); await p.mouse.up(); const a = await now25(p);
  await p.waitForTimeout(5200); n = await now25(p);
  check('UI-H9 with UI-W20: a PIP the person moved from the centre stays where they put it', !n.mid && n.cx === a.cx && n.cy === a.cy, JSON.stringify([a, n]));
  check('UI-H9: no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  p = await openPage(b, srv.url, { width: 1024, height: 600 }); await settle(p);   // the same where its corner state is the tab
  await click25(p, '#shellNav .lab[data-go="analysis"]'); await settle(p);
  const g2 = await p.evaluate(() => { const r = document.querySelector('#win-pip .grip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(g2.x, g2.y); await p.mouse.down(); await p.mouse.move(g2.x - 50, g2.y + 20, { steps: 3 }); await p.mouse.up(); await settle(p); n = await now25(p);
  check('UI-H9 with UI-W20: dragged from the centre under 1100 px it stays open where it was put', n.win && !n.mid && n.st === 'W', JSON.stringify(n));
  check('UI-H9 1024x600: no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  // under 1100 px going home folds it to its tab: never while focus is inside it, and focus is never left on <body> (WCAG 2.4.3, QA on #799)
  p = await openPage(b, srv.url, { width: 1024, height: 600 }); await settle(p);
  const foc = () => p.evaluate(() => { const a = document.activeElement; return a === document.body ? 'body' : a.id || a.dataset.tab || a.className; });
  await p.click('#shellNav .lab[data-go="analysis"]'); await settle(p);
  const exp25 = () => p.evaluate(() => document.querySelector('.tabE[data-tab="pip"]').getAttribute('aria-expanded'));
  await p.click('#win-pip .te-pip-pick'); await p.keyboard.press('Escape'); await p.waitForTimeout(5200); n = await now25(p); let fa = await foc();
  check('UI-H9 1024x600: its tab says open while it is open near the centre', n.mid && await exp25() === 'true', await exp25());
  check('UI-H9 1024x600: it stays open past its time while focus is on its picker', centred(n) && fa.includes('te-pip-pick'), JSON.stringify([fa, n]));
  await p.evaluate(() => document.querySelector('#shellNav .lab[data-go="analysis"]').focus()); await p.waitForTimeout(5400); n = await now25(p);
  check('UI-H9 1024x600: ...and goes home once focus has left it', cornered(n), JSON.stringify(n));
  check('UI-H9 1024x600: ...and its tab says closed again', await exp25() === 'false', await exp25());
  await p.click('#shellNav .lab[data-go="truss"]'); await settle(p);   // the first return to Truss: focus comes in while it slides
  await p.waitForFunction(() => document.getElementById('win-pip').classList.contains('pip-slide'), null, { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => document.querySelector('#win-pip .te-pip-pick').focus()); await p.waitForTimeout(1000); n = await now25(p); fa = await foc();
  check('UI-H9 1024x600: folded with focus inside it, focus goes to its tab', cornered(n) && fa === 'pip', JSON.stringify([fa, n]));
  // a swap from near the centre to a place where it is a tab
  await p.evaluate(() => { __shell.state.pipFirst = 1; __shell.go('analysis'); __shell.go('truss'); }); await settle(p); const n0 = await now25(p);
  await p.evaluate(() => document.querySelector('#win-pip [role="button"][tabindex="0"]').focus()); await p.keyboard.press('Enter'); await settle(p); n = await now25(p); fa = await foc();
  check('UI-H8, UI-H9 1024x600: a swap that ends with it folded puts focus on its tab', n0.mid && n.place === 'analysis' && cornered(n) && fa === 'pip', JSON.stringify([fa, n0, n]));
  check('UI-H9 1024x600 focus: no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  // what is under it is laid out for its corner from the start: the Members table doesn't move when it goes home
  p = await open();
  await p.evaluate(() => { __shell.go('analysis'); document.querySelector('#trackTabs [data-t="mem"]').click(); }); await p.waitForTimeout(700);
  const tbl = () => p.evaluate(() => { const r = document.getElementById('memWrap').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); });
  const m0 = await tbl(), c0 = await now25(p); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Shift'); await settle(p); await settle(p);
  const m1 = await tbl(); n = await now25(p);
  check('UI-H9: the Members table keeps its place when it goes from the centre to its corner', c0.mid && cornered(n) && m0 === m1, JSON.stringify([m0, m1]));
  check('UI-H9 Members: no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  // no clear place near the centre (Inputs open beside View options, 1024 x 600): straight to its corner, never over a window or a control
  p = await openPage(b, srv.url, { width: 1024, height: 600 }); await settle(p);
  for (const t of ['trade', 'hist']) {
    await p.evaluate(t => { __shell.state.pipFirst = 0; __shell.go('truss'); __shell.go('analysis'); document.querySelector(`#trackTabs [data-t="${t}"]`).click(); }, t); await settle(p);
    const c = await now25(p); await p.evaluate(() => __shell.setState('inputs', 'W')); await settle(p); n = await now25(p);
    check(`UI-H9, UI-W16 1024x600 ${t}: it is in a clear place, or straight in its corner when there is none`, [c, n].every(q => q.mid ? centred(q) : cornered(q)) && (t !== 'trade' || cornered(n)), JSON.stringify([c, n]));
    await p.evaluate(() => __shell.setState('inputs', 'T')); await settle(p);
  }
  check('UI-H9, UI-W16 1024x600: no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  p = await open({ reducedMotion: 'reduce' });
  await click25(p, '#shellNav .lab[data-go="analysis"]'); await settle(p); n = await now25(p);
  check('UI-H9: with reduced motion it opens straight in its corner', cornered(n) && n.first === 1 && n.title === 'Your bridge 2D', JSON.stringify(n));
  await click25(p, '#shellNav .lab[data-go="truss"]'); await settle(p); n = await now25(p);
  check('UI-H9: ...on the first return to Truss too', cornered(n) && n.first === 2, JSON.stringify(n));
  for (const [what, v, want] of [['a PIP state saved before 1.5.40 (no pipFirst) counts as past both', undefined, 2], ['a damaged pipFirst with a saved PIP state counts as past both', 'x', 2]]) {
    await p.evaluate(v => { const k = Object.keys(localStorage).find(k => { try { return !!JSON.parse(localStorage.getItem(k)).shell.w; } catch (e) { return false; } }), o = JSON.parse(localStorage.getItem(k));
      o.shell.place = 'truss'; if (v === undefined) delete o.shell.pipFirst; else o.shell.pipFirst = v; window.__k = [k, JSON.stringify(o)]; window.addEventListener('pagehide', () => localStorage.setItem(...window.__k)); }, v);
    await p.reload(); await p.waitForFunction(() => window.__shell && window.__dbg && window.__dbg.res); await settle(p); n = await now25(p);
    check(`UI-H9: ${what}`, n.first === want && cornered(n), JSON.stringify(n));
  }
  check('UI-H9: no page errors after the reloads', p.errs.length === 0, p.errs.join(' | ')); await p.close();
}

// UI-H10, the bridge in 3D (TrussApp.view3dInto, the Architecture Lead's and the UI Designer's answers on #799)
await Promise.all([[1440, 900], [1024, 600]].map(async ([w, h]) => {
  const p = await openPage(b, srv.url, { width: w, height: h }); await settle(p);
  const tag = `${w}x${h} UI-H10 3D`;
  await p.evaluate(() => { __shell.state.pipFirst = 2; document.querySelector('[data-sw="t:3"]').click(); __shell.go('analysis'); __shell.setState('pip', 'W'); }); await settle(p);
  const now = () => p.evaluate(() => { const vis = id => { const e = document.getElementById(id); return !e.hasAttribute('hidden') && e.getClientRects().length > 0; }, c = document.getElementById('pipView3'), W = document.getElementById('win-pip'), a = document.activeElement;
    return { v3: vis('pipView3'), d: vis('pipDraw'), ch: vis('pipChart'), drawn: +c.dataset.drawn, n: __dbg.m3.elems.length, title: W.querySelector('.wt').textContent, name: W.getAttribute('aria-label'), tab: document.querySelector('.tabE[data-tab="pip"]').textContent,
      opt: [...W.querySelector('.te-pip-pick').options].map(o => o.textContent), cut: W.querySelector('.wt').scrollWidth > W.querySelector('.wt').clientWidth + 1, focus: a && a.id, px: c.toDataURL(), h: Math.round(W.getBoundingClientRect().height), tape: !document.getElementById('pipTape').hidden }; });
  const a = await now();
  check(`${tag}: with the top bar on 3D the small view paints the 3D bridge, every member`, a.v3 && !a.d && !a.ch && a.drawn === a.n && a.n > 0, JSON.stringify([a.v3, a.d, a.ch, a.drawn, a.n]));
  check(`${tag}: the title, name, tab and list say 3D (UI-A19), not cut off`, a.title === 'Your bridge 3D' && a.name === a.title && a.tab === '◂ ⧉ Your bridge 3D' && a.opt.includes('Your bridge 3D') && !a.opt.includes('Your bridge 2D') && !a.cut, JSON.stringify([a.title, a.name, a.tab, a.opt, a.cut]));
  // the door: a picture only, the main view's direction but never its zoom or pan, Look from Top and End, its own canvases refused
  const d = await p.evaluate(() => {
    const v = __dbg.v3, c = document.createElement('canvas'); c.style.cssText = 'position:absolute;left:0;top:0;width:340px;height:180px'; document.body.appendChild(c);
    const pic = (design, o) => { const r = TrussApp.view3dInto(c, o, design); return [c.toDataURL(), r]; };
    const state = () => JSON.stringify([__dbg.S, Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]), v, document.getElementById('c3d').toDataURL()]);
    const s0 = state(), keep = Object.keys(v).map(k => v[k]), home = pic()[0], same = state() === s0 && Object.keys(v).every((k, i) => v[k] === keep[i]);
    const o = { yaw: v.yaw, zoom: v.zoom, px: v.px }; v.zoom = 2.5; v.px = 80; const zoomed = pic()[0]; v.zoom = o.zoom; v.px = o.px; v.yaw = 0.7; const turned = pic()[0]; v.yaw = o.yaw;
    __look.set('top'); const top = pic(); __look.set('end'); const end = pic(); __look.set('end');
    const throws = x => { try { TrussApp.view3dInto(x); return false; } catch (e) { return true; } };
    // a preview: its own model and sizes; one that is unstable in 3D (no mode3) is drawn, not thrown
    const S0 = JSON.parse(JSON.stringify(__dbg.S)); __dbg.load({ ...S0, panels: +S0.panels === 6 ? 4 : 6 });
    const snap = window.__snap3 = { tr: __dbg.tr, res: __dbg.res, S: JSON.parse(JSON.stringify(__dbg.S)) }; __dbg.load(S0);
    const s1 = state(), pv = pic(snap), dash = pic(snap, { dash: [7, 5] })[0], book = pic({ ...snap, S: { ...snap.S, bookWidth: 60 } })[0];
    let un = null; try { un = pic({ ...snap, res: { ...snap.res, stable: false, mode3: undefined } }); } catch (e) { un = String(e); }
    const pure = state() === s1, r = { same, pure, zoomed: zoomed === home, turned: turned !== home, top: top[0] !== home && top[1].look === 'top', end: end[0] !== home && end[0] !== top[0] && end[1].look === 'end', main: throws(document.getElementById('c3d')), track: throws(document.querySelector('#s-track canvas')), svg: throws(document.getElementById('pipDraw')),
      pv: pv[1].drawn, want: snap.res.mode3 && snap.res.mode3.m3.elems.length, live: __dbg.m3.elems.length, dash: dash !== pv[0], book: book !== pv[0], un: Array.isArray(un) ? un[1].drawn : un, ink: Array.isArray(un) && un[0] !== pv[0] };
    c.remove(); return r;
  });
  check(`${tag}: drawing it changes nothing: S, storage, every camera field, the main view's pixels; with a preview too`, d.same && d.pure, JSON.stringify([d.same, d.pure]));
  check(`${tag}: it turns with the main view, and ignores its zoom and pan`, d.turned && d.zoomed, JSON.stringify([d.turned, d.zoomed]));
  check(`${tag}: Look from Top and End are drawn from above and from the end`, d.top && d.end, JSON.stringify([d.top, d.end]));
  check(`${tag}: the app's own canvases and an <svg> are refused`, d.main && d.track && d.svg, JSON.stringify([d.main, d.track, d.svg]));
  check(`${tag}: a preview is drawn from its own model and sizes, dashed when asked`, d.pv === d.want && d.pv !== d.live && d.dash && d.book, JSON.stringify(d));
  check(`${tag}: a preview that is unstable in 3D is drawn in ink, not thrown`, d.un === d.want && d.ink, JSON.stringify([d.un, d.want, d.ink]));
  await settle(p);
  // a preview through the channel, in Truss: 3D, taped, and it turns while the main view is dragged
  await p.evaluate(() => { __shell.go('truss'); __shell.setState('pip', 'W'); }); await settle(p); await p.evaluate(() => TrussPreview.preview(window.__snap3, 'test')); await settle(p);
  const q0 = await now(); check(`${tag}: a preview in Truss 3D shows as 3D, NOT LOADED, at the same height`, q0.v3 && q0.tape && q0.drawn === d.want && q0.title === 'Your bridge 3D' && q0.h === a.h, JSON.stringify([q0.v3, q0.tape, q0.drawn, q0.title, q0.h, a.h]));
  const at = await p.evaluate(() => { const c = document.getElementById('c3d'); for (let y = innerHeight * 0.3; y < innerHeight * 0.8; y += 20) for (let x = innerWidth * 0.3; x < innerWidth * 0.8; x += 20) if (document.elementFromPoint(x, y) === c) return { x, y }; return null; });
  const y0 = await p.evaluate(() => __dbg.v3.yaw);
  if (at) { await p.mouse.move(at.x, at.y); await p.mouse.down(); await p.mouse.move(at.x + 60, at.y + 10, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(600); }
  const y1 = await p.evaluate(() => __dbg.v3.yaw), q1 = await now();
  check(`${tag}: a preview turns with the main view as it is dragged`, !!at && y1 !== y0 && q1.px !== q0.px, JSON.stringify([at, y0, y1, q1.px !== q0.px]));
  await p.evaluate(() => TrussPreview.clear('test')); await settle(p);
  // the swap keeps focus on the picture; back to 2D the name and the picture follow
  await p.evaluate(() => { const c = document.getElementById('pipChart'); c.focus(); }); await p.keyboard.press('Enter'); await settle(p); const s1 = await now();
  check(`${tag}: Enter on the chart swaps: the small view shows the bridge in 3D`, s1.v3 && s1.title === 'Your bridge 3D', JSON.stringify([s1.v3, s1.title]));
  await p.evaluate(() => { document.querySelector('[data-sw="t:2"]').click(); __shell.go('analysis'); }); await settle(p); const s2 = await now();
  check(`${tag}: with the top bar back on 2D it is the 2D drawing, and says so`, s2.d && !s2.v3 && s2.title === 'Your bridge 2D', JSON.stringify([s2.d, s2.v3, s2.title]));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}));

// ---------- UIE-26 (TE-B-2028): #818, and the tab's name while the small view is near the centre (QA on #799) ----------
await Promise.all([[1024, 600], [1440, 900]].map(async ([w, h]) => {
  for (const t of ['trade', 'c3', 'curve', 'hist', 'mem']) {
    const p = await openPage(b, srv.url, { width: w, height: h }), tag = `${w}x${h} Analysis ${t}, the small view open`;
    await p.evaluate(t => { __shell.go('analysis'); __shell.setState('pip', 'T'); const e = document.querySelector(t === 'c3' ? '[data-sw="a:3"]' : `#trackTabs [data-t="${t}"]`); if (e) e.click(); }, t);
    await settle(p);
    const view = () => p.evaluate(() => { const r = document.getElementById('win-view').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round).join(); }), v0 = await view();
    await p.focus('.tabE[data-tab="pip"]'); await p.keyboard.press('Enter'); await settle(p);
    const m = await p.evaluate(() => { const W = document.getElementById('win-pip'), on = e => { const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!x && W.contains(x); };
      return { title: on(W.querySelector('.s-ph .wt')), keys: [...W.querySelectorAll('.s-ph :is(button, select)')].filter(e => e.getClientRects().length).map(on), pic: [...W.querySelectorAll('.s-bd > *')].filter(e => e.getClientRects().length).map(on) }; });
    check(`${tag}: #818: its title, its keys and its picture are on top (UI-W16)`, m.title && m.keys.length >= 3 && m.keys.concat(m.pic).every(Boolean), JSON.stringify(m));
    if (t === 'trade') {   // the Chart key has no room under View options at 1024 x 600: its tab instead (UIE-28), and back when the small view folds
      const key = () => p.evaluate(() => { const s = q => { const e = document.querySelector(q); return e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible'; }; return (s('#win-drawing') ? 'window' : '') + (s('.tabE[data-tab="drawing"]') ? 'tab' : ''); }), k1 = await key();
      await p.evaluate(() => __shell.setState('pip', 'T')); await settle(p); const k2 = await key();
      check(`${tag}: the Chart key gives way only where it has no room, and comes back`, k1 === (w === 1024 ? 'tab' : 'window') && k2 === 'window', k1 + ' > ' + k2);
      await p.evaluate(() => __shell.setState('pip', 'W')); await settle(p);
    }
    if (w === 1440) check(`${tag}: View options doesn't move`, await view() === v0, v0 + ' > ' + await view());
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
}));
{
  const p = await openPage(b, srv.url, { width: 1024, height: 768 });
  const tab = () => p.evaluate(() => { const t = document.querySelector('.tabE[data-tab="pip"]'); return { name: t.getAttribute('aria-label'), open: t.getAttribute('aria-expanded'), st: __shell.state.w.analysis.pip, shown: document.getElementById('win-pip').getClientRects().length > 0, mid: __shell.pipMid }; });
  await p.evaluate(() => { __shell.setState('drawing', 'T'); __shell.state.pipFirst = 0; __shell.go('analysis'); }); await settle(p);
  const a = await tab();
  check('near the centre at 1024x768 the tab says Fold, and that it is open (QA on #799)', a.mid && a.shown && a.st === 'T' && a.open === 'true' && a.name.startsWith('Fold '), JSON.stringify(a));
  await p.focus('.tabE[data-tab="pip"]'); await p.keyboard.press('Enter'); await settle(p);
  const c = await tab();
  check('Enter on it does fold it, and the name says Show', !c.shown && c.st === 'T' && c.open === 'false' && c.name.startsWith('Show '), JSON.stringify(c));
  await p.keyboard.press('Enter'); await settle(p);
  const d = await tab();
  check('Enter again opens it', d.shown && d.st === 'W' && d.name.startsWith('Fold '), JSON.stringify(d));
  await p.close();
}

// ---------- UIE-26 (TE-B-2028; UI-H8, UI-H10, UI-S3): Inputs in the ▾ picker, the full-screen page drawn small ----------
// The picture comes from TrussInputsPage.picture() (20-inputs.js).
await Promise.all([[1440, 900, 'light'], [1024, 600, 'dark']].map(async ([w, h, scheme]) => {
  const p = await openPage(b, srv.url, { width: w, height: h }), tag = `${w}x${h} ${scheme} small Inputs`;
  await p.emulateMedia({ colorScheme: scheme });
  await p.evaluate(() => { __shell.setState('pip', 'W'); __shell.setState('inputs', 'W'); }); await settle(p);
  const list = () => p.evaluate(() => [...document.querySelectorAll('.te-pip-pick option:not([disabled])')].map(o => o.value).join());
  check(`${tag}: the picker on Truss`, await list() === 'inputs,trade,curve', await list());
  const store = () => p.evaluate(() => localStorage.getItem('se310-truss-v5')), s0 = await store();
  await p.selectOption('.te-pip-pick', 'inputs'); await settle(p);
  check(`${tag}: picking saves nothing`, await store() === s0);
  const pic = () => p.evaluate(() => { const o = document.getElementById('pipInputs'), r = o.shadowRoot, st = r.firstElementChild, row = id => [...r.querySelectorAll('.pgrow')].find(x => x.querySelector('#' + id)), b1 = o.getBoundingClientRect(), b2 = st.getBoundingClientRect();
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
    return { cards: r.querySelectorAll('details.grp').length, rows: r.querySelectorAll('.pgrow').length, height: r.querySelector('#height').getAttribute('value'), swept: row('height').classList.contains('swept'), chip: (row('height').querySelector('.pgchip') || {}).textContent || '',
      theme: st.dataset.theme, bg: getComputedStyle(r.querySelector('details.grp')).backgroundColor, dup: ids.filter((x, i) => ids.indexOf(x) !== i), inert: st.inert, fits: b2.left >= b1.left - 1 && b2.right <= b1.right + 1 && b2.top >= b1.top - 1 && b2.bottom <= b1.bottom + 1,
      stops: [...document.querySelectorAll('#win-pip .s-bd [tabindex="0"]')].length, name: o.getAttribute('aria-label'), h: document.getElementById('win-pip').offsetHeight, title: document.querySelector('#win-pip .wt').textContent }; });
  const a = await pic();
  check(`${tag}: eight cards, whole, fitted to the box`, a.cards === 8 && a.rows > 40 && a.fits, JSON.stringify(a));
  check(`${tag}: no id twice in the page, the picture is inert, one Tab stop named by what it shows`, !a.dup.length && a.inert && a.stops === 1 && a.name.startsWith('Inputs: swap with the main view') && a.title === 'Inputs', JSON.stringify(a));
  const inside = await p.evaluate(() => { const r = document.getElementById('pipInputs').shadowRoot, f = [...r.querySelectorAll('button, input, summary, select, a, [tabindex]')]; f.forEach(e => e.focus()); return { n: f.length, got: r.activeElement ? r.activeElement.tagName : '' }; });
  check(`${tag}: nothing in the picture takes focus`, inside.n > 40 && inside.got === '', JSON.stringify(inside));
  // a change in the Inputs window shows at once: while typing, a ⇄, the theme
  await p.evaluate(() => { const e = document.getElementById('height'); e.value = '64'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await settle(p);
  check(`${tag}: a value shows while it is typed`, (await pic()).height === '64', JSON.stringify(await pic()));
  await p.evaluate(() => document.getElementById('height').dispatchEvent(new Event('change', { bubbles: true }))); await settle(p);
  await p.evaluate(() => document.getElementById('swOnH').click()); await settle(p);
  const c = await pic(); check(`${tag}: a ⇄ shows, with its range chip`, c.height === '64' && c.swept !== a.swept && !!c.chip === c.swept, JSON.stringify(c));
  await p.evaluate(t => __shell.applyTheme(t), a.theme === 'blueprint' ? 'wireframe' : 'blueprint'); await settle(p);
  const d = await pic(); check(`${tag}: a theme change shows, the height stays`, d.theme !== a.theme && d.bg !== a.bg && d.h === a.h, JSON.stringify(d));
  // the copy is the page: the same rows, labels, values and check results
  const words = where => p.evaluate(where => { const root = where === 'pic' ? document.getElementById('pipInputs').shadowRoot : document.getElementById('inputsPane');
    return [...root.querySelectorAll('.pgrow:not([hidden])')].map(r => [r.querySelector('.lbl').textContent, ...[...r.querySelectorAll('.pgval input')].map(i => i.type === 'checkbox' ? i.checked : i.value), ...[...r.querySelectorAll('.pgpick, .pgchip:not([hidden]), .pgres')].map(e => e.textContent), r.classList.contains('swept')].join(' · ')); }, where);
  const wPic = await words('pic');
  // the swap, by mouse and by keyboard, and back
  for (const how of ['click', 'Enter']) {
    if (how === 'click') await p.click('#pipInputs'); else { await p.focus('#pipInputs'); await p.keyboard.press('Enter'); }
    await settle(p);
    const q = await p.evaluate(() => ({ page: __shell.inputsPage, in: document.getElementById('win-inputs').contains(document.activeElement), title: document.querySelector('#win-pip .wt').textContent, keys: [...document.querySelectorAll('.te-pip-pick option:not([disabled])')].map(o => o.value).join() }));
    check(`${tag}: the swap by ${how} opens the page, focus in it; the small view has the bridge and doesn't offer Inputs`, q.page && q.in && q.title.startsWith('Your bridge') && !q.keys.includes('inputs'), JSON.stringify(q));
    if (how === 'click') { const wPage = await words('page'); check(`${tag}: the picture's rows are the page's rows`, wPic.length === wPage.length && wPic.every((x, i) => x === wPage[i]), JSON.stringify(wPic.map((x, i) => [x, wPage[i]]).filter(([x, y]) => x !== y))); }
    if (how === 'click') await p.click('#inputsPageClose'); else await p.keyboard.press('Escape');
    await settle(p);
    const z = await p.evaluate(() => ({ page: __shell.inputsPage, f: document.activeElement.id, title: document.querySelector('#win-pip .wt').textContent }));
    check(`${tag}: closing the page swaps back, focus on the picture (UI-K2)`, !z.page && z.f === 'pipInputs' && z.title === 'Inputs', JSON.stringify(z));
  }
  // Analysis: ⛶ swaps, and the picture is a picture
  await p.evaluate(() => { __shell.go('analysis'); __shell.setState('pip', 'W'); }); await settle(p);
  check(`${tag}: the picker in Analysis`, await list() === 'truss,inputs,curve', await list());
  await p.selectOption('.te-pip-pick', 'inputs'); await settle(p);
  await p.click('#pipInputs'); await settle(p);
  check(`${tag}: in Analysis a click on the picture does nothing`, !(await p.evaluate(() => __shell.inputsPage)));
  await p.focus('.te-pip-full'); await p.keyboard.press('Enter'); await settle(p);
  const e1 = await p.evaluate(() => __shell.inputsPage); await p.keyboard.press('Escape'); await settle(p);
  const e2 = await p.evaluate(() => ({ page: __shell.inputsPage, on: document.activeElement.classList.contains('te-pip-full'), place: __shell.state.place }));
  check(`${tag}: ⛶ opens the page, Esc gives Analysis back with focus on ⛶`, e1 && !e2.page && e2.on && e2.place === 'analysis', JSON.stringify([e1, e2]));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}));

// The Architecture Lead's check (#819, TE-B-2075): picture() builds its rows beside the page's makeRow() and paintRows(), not through them,
// so a new kind of row added to one could be missed in the other. The copy and the open page, compared row by row, in two states.
await Promise.all(['as it starts', '3D, every sweep switch on'].map(async state => {
  const p = await openPage(b, srv.url, { width: 1440, height: 900 }), tag = `the Inputs picture is the page, ${state}`;
  const on = await p.evaluate(all => {
    if (all) document.querySelector('[data-sw="t:3"]').click();
    const cbs = () => [...document.querySelectorAll('#inputsPane input[type="checkbox"][id^="swOn"]')];
    if (all) cbs().forEach(c => { if (!c.checked) c.click(); });
    return { on: cbs().filter(c => c.checked).length, of: cbs().length, d3: __dbg.S.anaMode === '3d' };
  }, state !== 'as it starts'); await settle(p);
  if (state !== 'as it starts') check(`${tag}: the state is set`, on.d3 && on.of > 15 && on.on === on.of, JSON.stringify(on));
  // a line per heading, row, note and help line; a row hidden on the page isn't in the copy
  const lines = open => p.evaluate(open => {
    const root = open ? document.getElementById('inputsPane') : TrussInputsPage.picture(), out = [], t = e => e ? e.textContent.trim() : '-';
    for (const c of root.querySelectorAll(':scope > details.grp')) {
      out.push('# ' + t(c.querySelector('summary h3')) + ' · ' + t(c.querySelector('summary .pgsub')));
      for (const r of c.querySelectorAll('.pgrow')) {
        if (r.hidden) continue;
        out.push([t(r.querySelector('.lbl')), ...[...r.querySelectorAll('.pgval input')].map(i => i.type === 'checkbox' ? 'tick ' + i.checked : i.value),
          'pick ' + t(r.querySelector('.pgpick')), 'chip ' + t(r.querySelector('.pgchip:not([hidden])')), 'result ' + t(r.querySelector('.pgres')),
          'switch ' + (r.querySelector('.pg-sw') ? r.querySelector('.pg-sw').matches('input') ? r.querySelector('.pg-sw').checked : r.querySelector('.pg-sw input').checked : '-'), r.classList.contains('swept') ? 'swept' : ''].join(' · '));
      }
    }
    return out;
  }, open);
  const copy = await lines(false);
  await p.click('#inputsPageBtn'); await settle(p);
  const page = await lines(true), diff = [];
  for (let i = 0; i < Math.max(copy.length, page.length); i++) if (copy[i] !== page[i]) diff.push([copy[i], page[i]]);
  check(`${tag}: the same headings, labels, values, choices, chips, results and switches`, page.length > 50 && diff.length === 0, `${copy.length} and ${page.length} lines; ` + JSON.stringify(diff.slice(0, 4)));
  check(`${tag}: no copy while the page is open`, await p.evaluate(() => TrussInputsPage.picture() === null));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}));

// ---------- UIE-28 (TE-B-2086; UI-W16, UI-K2, WCAG 2.4.3): with no room the Chart key opens as its tab, and the two tabs stack ----------
const KEY = () => { const box = q => { const e = document.querySelector(q); if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const T = document.querySelector('.tabE[data-tab="drawing"]'), t = box('.tabE[data-tab="drawing"]'), a = document.activeElement;
  // on top at its middle and near both ends, and its words fit in it
  const top = !!t && [[.5, .5], [.1, .5], [.9, .5], [.5, .15], [.5, .85]].every(([x, y]) => document.elementFromPoint(t.l + (t.r - t.l) * x, t.t + (t.b - t.t) * y) === T);
  return { key: box('#win-drawing'), tab: t, top, whole: !!t && T.scrollWidth <= T.clientWidth + 1 && T.scrollHeight <= T.clientHeight + 1 && t.l >= 0 && t.r <= innerWidth + .5 && t.t >= 0 && t.b <= innerHeight + .5,
    pip: box('#win-pip'), pipTab: box('.tabE[data-tab="pip"]'), view: box('#win-view'), viewTab: box('.tabE[data-tab="view"]'), viewBody: document.querySelector('#win-view .s-bd').clientHeight, sweep: box('#win-sweep'), bar: box('#shellNav'), card: box('#resCard'), pad: box('#tradeCanvas ~ .navpad'),
    peek: document.getElementById('win-drawing').classList.contains('peek'), saved: __shell.state.w[__shell.state.place].drawing, body: a === document.body, onTab: a === T, inKey: document.getElementById('win-drawing').contains(a) }; };
const gap8 = (a, c) => !a || !c || a.r <= c.l - 7.5 || c.r <= a.l - 7.5 || a.b <= c.t - 7.5 || c.b <= a.t - 7.5;
await Promise.all([[1024, 600, 'notebook-calc'], [1024, 600, 'notebook-calc-calc'], [1024, 600, 'og'], [1024, 600, 'wireframe'], [1180, 600, 'blueprint'], [1440, 900, 'notebook-calc']].map(async ([w, h, theme]) => {
  const p = await openPage(b, srv.url, { width: w, height: h }), short = h === 600;
  await p.evaluate(t => { __shell.applyTheme(t); __shell.go('analysis'); __shell.setState('pip', 'W'); }, theme); await settle(p);
  for (const t of ['trade', 'c3', 'curve']) for (const saved of ['I', 'W', 'T']) {
    const tag = `UIE-28 ${w}x${h} ${theme} ${t}, the key saved as ${saved}`;
    await p.evaluate(([t, s]) => { document.querySelector(t === 'c3' ? '[data-sw="a:3"]' : `#trackTabs [data-t="${t}"]`).click(); __shell.setState('drawing', s); }, [t, saved]); await settle(p);
    if (short && saved === 'W') { await p.mouse.click(300, 90); await settle(p); }   // asking for the words there opens the peek (checked below): a press outside ends it
    const m = await p.evaluate(KEY), want = short || saved === 'T';
    check(`${tag}: ${want ? 'its tab is on screen, whole and on top (UI-W16)' : 'the window has its room, no tab'}`, want ? !!m.tab && m.whole && m.top && !m.key : !!m.key && !m.tab, JSON.stringify(m));
    if (want) check(`${tag}: the tab is 8 px clear of the small view, its tab and View options`, [m.pip, m.pipTab, m.view, m.viewTab].every(q => gap8(m.tab, q)), JSON.stringify(m));
    check(`${tag}: View options is clear of the small view with at least a row of it showing, and the saved state stays`, !ov(m.view, m.pip) && !!m.view && m.viewBody >= 40 && m.saved === saved, JSON.stringify(m));
  }
  check(`UIE-28 ${w}x${h} ${theme}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}));
{
  const p = await openPage(b, srv.url, { width: 1440, height: 900 }), tag = 'UIE-28 the Chart key, 1440x900 to 1024x600', K = () => p.evaluate(KEY), at = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await settle(p); };
  await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });   // the key grows when the starter sweep ends: measure it after
  await p.evaluate(() => { __shell.go('analysis'); __shell.setState('pip', 'W'); }); await settle(p);
  const m0 = await K();
  await p.focus('#win-drawing [data-step="shrink"]'); await at(1024, 600); let m = await K();
  check(`${tag}: focus on its Shrink button goes to its tab, not the page body (UI-K2)`, !!m.tab && m.onTab && !m.body, JSON.stringify(m));
  await at(1440, 900); m = await K();
  check(`${tag}: ...and back in the key when the window has room again, the key where it was`, m.inKey && !m.tab && JSON.stringify(m.key) === JSON.stringify(m0.key), JSON.stringify([m0, m]));
  await at(1024, 600); await p.keyboard.press('Enter'); await settle(p); m = await K();
  const inStage = !!m.key && m.key.l >= 0 && m.key.r <= 1024 && m.key.b <= 600;
  check(`${tag}: Enter on the tab opens the words as a peek, focus in it, covering no other window, tab or bar (UI-W15)`, m.peek && inStage && m.key.b - m.key.t > 100 && m.inKey && [m.pip, m.pipTab, m.view, m.sweep, m.bar, m.card, m.pad, m.tab].every(q => !ov(m.key, q)), JSON.stringify(m));
  await p.keyboard.press('Escape'); await settle(p); m = await K();
  check(`${tag}: Esc closes it, focus on the tab`, !m.key && m.onTab, JSON.stringify(m));
  await p.hover('.tabE[data-tab="drawing"]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600); m = await K();
  check(`${tag}: pointing at the tab peeks too, clear of the other windows (UI-W9)`, m.peek && !!m.key && [m.pip, m.pipTab, m.view, m.sweep, m.tab].every(q => !ov(m.key, q)), JSON.stringify(m));
  await p.mouse.move(300, 90); await p.waitForTimeout(700); m = await K();
  check(`${tag}: ...and closes when the pointer leaves (UI-W17)`, !m.key && !m.peek && !!m.tab, JSON.stringify(m));
  await p.click('.tabE[data-tab="drawing"]', { timeout: 3000 }).catch(() => {}); await p.mouse.move(300, 90); await p.waitForTimeout(900); m = await K();
  check(`${tag}: pressed open, it stays when the pointer leaves`, m.peek && !!m.key, JSON.stringify(m));
  await p.mouse.click(300, 90); await settle(p); m = await K();
  check(`${tag}: a press outside closes it`, !m.key && !!m.tab, JSON.stringify(m));
  await p.focus('.tabE[data-tab="drawing"]'); await p.evaluate(() => __shell.setState('pip', 'T')); await settle(p); m = await K();
  check(`${tag}: folding the small view gives the key its room back, with the focus its tab had`, !!m.key && !m.tab && m.inKey && m.key.b - m.key.t > 60, JSON.stringify(m));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}
// ---------- #658 (UI-W16, UI-W7): on a small, short window (a phone on its side) nothing lies on the small view's tab, open or folded ----------
await Promise.all([[844, 390, 'notebook-calc'], [700, 360, 'notebook-calc'], [667, 375, 'wireframe'], [956, 440, 'notebook-calc']].map(async ([w, h, theme]) => {
  const p = await openPage(b, srv.url, { width: w, height: h });
  await p.evaluate(t => { __shell.applyTheme(t); __shell.state.pipFirst = 2; }, theme);
  for (const pl of ['truss', 'analysis']) for (const v of ['W', 'T']) {
    await p.evaluate(([a, s]) => { __shell.go(a); __shell.setState('drawing', 'W'); __shell.setState('pip', s); }, [pl, v]); await p.mouse.move(3, h - 3); await settle(p);
    const tag = `#658 ${w}x${h} ${theme} ${pl}, the small view ${v === 'W' ? 'open' : 'folded'}`, m = await p.evaluate(KEY);
    const under = await p.evaluate(() => { const T = document.querySelector('.tabE[data-tab="pip"]'), r = T.getBoundingClientRect(), o = [];
      for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const e = document.elementFromPoint(r.left + r.width * i / 10, r.top + r.height * j / 10); if (!T.contains(e)) o.push(e ? e.className || e.id || e.tagName : 'none'); } return r.width > 0 ? o : ['no tab']; });
    check(`${tag}: its tab is on top at all 81 points looked at (UI-W7)`, under.length === 0, JSON.stringify([...new Set(under)]));
    check(`${tag}: the Drawing or Chart key tab, where it shows, is whole, on top and 8 px clear of it (UI-W16)`, !m.tab || (m.whole && m.top && gap8(m.tab, m.pipTab)), JSON.stringify([m.tab, m.pipTab]));
    if (v === 'W') {   // in Analysis too since #962
      const cut = await p.evaluate(() => [...document.querySelectorAll('#win-pip .s-ph :is(select, button)')].filter(e => e.getClientRects().length).map(k => { const r = k.getBoundingClientRect(); let n = 0;
        for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const e = document.elementFromPoint(r.left + r.width * i / 10, r.top + r.height * j / 10); if (!e || !k.contains(e)) n++; } return [k.getAttribute('aria-label') || k.className, n]; }));
      check(`${tag}: nothing lies on the keys in its title row (UI-W16)`, cut.length >= 2 && cut.every(c => c[1] === 0), JSON.stringify(cut));
    }
    await p.click('.tabE[data-tab="pip"]', { timeout: 3000 }).catch(() => {}); await settle(p);
    check(`${tag}: a click on it ${v === 'W' ? 'folds' : 'opens'} the small view`, await p.evaluate(() => __shell.state.w[__shell.state.place].pip) === (v === 'W' ? 'T' : 'W'));
  }
  check(`#658 ${w}x${h} ${theme}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}));
// ---------- RMA-161 (TE-B-2343, #1109; UI-W16, WCAG 2.4.11): on a phone held sideways the open small view stands left of the view control, clear of
// the edge tabs and of Inputs, so each key of the view control can be clicked and is in sight with the focus ----------
await Promise.all(['wireframe', 'notebook-calc'].map(async look => {
  const p = await openPage(b, srv.url, { width: 740, height: 360 }); await waitRows(p, 120000); await p.evaluate(() => { __shell.state.pipFirst = 2; });
  const see = pl => p.evaluate(pl => {
    const on = e => !!e && e.getClientRects().length > 0, B = e => e.getBoundingClientRect(), hit = (a, c) => a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5;
    const P = document.getElementById('win-pip'), I = document.getElementById('win-inputs'), T = [...document.querySelectorAll('.tabE')].filter(on), pads = [...document.querySelectorAll('.navpad')].filter(on), keys = pads.flatMap(q => [...q.querySelectorAll('[data-d]')]);
    const q = on(P) ? B(P) : null, title = q && B(P.querySelector('.s-ph')), h = __shell.pipHome;
    return { pip: !!q, size: q && [Math.round(q.width), Math.round(q.height)], keys: keys.length, lost: keys.filter(k => { const r = B(k), e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !e || !k.contains(e); }).map(k => k.dataset.d),
      pad: !!q && pads.some(k => hit(q, B(k))), tabs: q ? T.filter(t => hit(q, B(t))).map(t => t.dataset.tab) : [], title: q ? T.filter(t => hit(title, B(t))).map(t => t.dataset.tab) : [], inputs: I.dataset.state, over: !!q && on(I) && hit(q, B(I)), peek: I.classList.contains('peek'),
      inTabs: on(I) ? T.filter(t => hit(B(I), B(t))).map(t => t.dataset.tab) : [], saved: __shell.state.w[pl].inputs + __shell.state.w[pl].pip, home: !!q && !!h && Math.abs(h.l - q.left) < 1.5 && Math.abs(h.r - q.right) < 1.5,
      boxes: [...T, ...document.querySelectorAll('#stage .s-pan')].filter(on).map(e => { const r = B(e); return [e.dataset.tab || e.dataset.win || e.id, r.left, r.top, r.right, r.bottom].map(x => +x ? Math.round(x) : x).join(' '); }).join(', ') };
  }, pl);
  const still = async pl => { let g = await see(pl); for (let i = 0; i < 20; i++) { await p.waitForTimeout(150); const n = await see(pl); if (n.boxes === g.boxes) return n; g = n; } return { ...g, boxes: 'never came to rest' }; };
  const set = async (w, h, pl, inp) => { await p.setViewportSize({ width: w, height: h }); await p.mouse.move(w / 2, 3);
    await p.evaluate(([t, pl, inp]) => { __shell.applyTheme(t); __shell.go(pl); for (const [k, v] of [['inputs', inp], ['drawing', 'T'], ['view', 'T'], ['sweep', 'T'], ['pip', 'W']]) __shell.setState(k, v); }, [look, pl, inp]); return still(pl); };
  for (const [w, h] of [[740, 360], [667, 375], [844, 390], [568, 320]]) for (const pl of ['truss', 'analysis']) for (const inp of w === 568 ? ['W'] : ['W', 'I']) {
    const g = await set(w, h, pl, inp), tag = `#1109 ${look} ${w}x${h} ${pl}, Inputs ${inp === 'W' ? 'in words' : 'as icons'}, the small view open`;
    check(`${tag}: each key of the view control gets its own click, and the small view lies over neither it nor Inputs; the saved states stay`, g.pip && g.keys === 7 && !g.lost.length && !g.pad && !g.over && !g.inTabs.length && g.saved === inp + 'W' && g.size[0] === 324, JSON.stringify(g));
    check(`${tag}: no edge tab lies on ${w === 568 ? 'its title row' : 'it'}`, g.pip && !(w === 568 ? g.title : g.tabs).length, JSON.stringify(g));
    if (inp === 'I') continue;
    await p.evaluate(() => __shell.layout()); const g2 = await see(pl);
    check(`${tag}: a second layout changes nothing, and Home's free area knows its new place`, g2.boxes === g.boxes && g2.home, JSON.stringify([g.boxes, g2.boxes, g2.home]));
  }
  // by keyboard: Zoom in and Zoom out are in sight with the focus; Inputs' words, asked for there, open clear of every tab and of the small view
  await set(740, 360, 'analysis', 'W');
  const foc = []; for (const d of ['in', 'out']) foc.push(await p.evaluate(d => { const k = [...document.querySelectorAll(`.navpad [data-d="${d}"]`)].find(e => e.getClientRects().length); k.focus(); const r = k.getBoundingClientRect(), m = [[2, 2], [r.width - 2, 2], [2, r.height - 2], [r.width - 2, r.height - 2], [r.width / 2, r.height / 2]]; return document.activeElement === k && m.every(([x, y]) => { const e = document.elementFromPoint(r.left + x, r.top + y); return !document.getElementById('win-pip').contains(e); }); }, d));
  check(`#1109 ${look} 740x360: Zoom in and Zoom out are in sight when they have the focus`, foc.every(Boolean), JSON.stringify(foc));
  await set(667, 375, 'analysis', 'W'); await p.focus('#win-inputs [data-step="grow"]'); await p.keyboard.press('Enter'); const w1 = await still('analysis'); await p.keyboard.press('Escape'); const w2 = await still('analysis');
  check(`#1109 ${look} 667x375: › opens Inputs' words over no tab and beside the small view, and Esc gives the icons back`, w1.peek && w1.inputs === 'W' && !w1.over && !w1.inTabs.length && w2.inputs === 'I' && !w2.peek && w2.saved === 'WW', JSON.stringify([w1, w2]));
  // a taller page gives the small view its corner and Inputs its words back
  await p.setViewportSize({ width: 844, height: 700 }); const t = await still('analysis');
  check(`#1109 ${look} 844x700: on a taller page Inputs is in words and the small view is in its corner again`, t.pip && t.inputs === 'W' && !t.peek && await p.evaluate(() => Math.round(innerWidth - document.getElementById('win-pip').getBoundingClientRect().right) === 36), JSON.stringify(t));
  // the peeks of View options cross it now: on a solid ground, and over no tab (UI-W17, ART-K2)
  await set(740, 360, 'analysis', 'I'); const vp = () => p.evaluate(() => { const V = document.getElementById('win-view'), B = e => e.getBoundingClientRect(), v = B(V), c = getComputedStyle(V), on = q => q.getClientRects().length > 0 && B(q).left < v.right && v.left < B(q).right && B(q).top < v.bottom && v.top < B(q).bottom;
    return { peek: V.classList.contains('peek') && v.width > 0, over: [...document.querySelectorAll('#stage .s-pan')].filter(q => q !== V && on(q)).map(q => q.dataset.win || q.id), tabs: [...document.querySelectorAll('.tabE')].filter(on).map(q => q.dataset.tab), solid: c.opacity === '1' && !/rgba|\//.test(c.backgroundColor) }; });
  await p.hover('.tabE[data-tab="view"]'); await p.waitForFunction(() => document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await still('analysis'); const v1 = await vp();
  await p.mouse.move(370, 3); await p.waitForFunction(() => !document.getElementById('win-view').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await p.focus('.tabE[data-tab="view"]'); await p.keyboard.press('Enter'); await still('analysis'); const v2 = await vp();
  check(`#1109 ${look} 740x360: View options' peek, pointed at and pressed, lies over no tab, and on a solid ground over the windows it crosses`, [v1, v2].every(v => v.peek && !v.tabs.length && (!v.over.length || v.solid)) && v1.over.length > 0, JSON.stringify([v1, v2]));
  // the Architecture Lead's MUST on #1159 (UI-W15): with Inputs folded, words asked for by a press lie over no edge tab, Inputs' own included
  for (const [w, h] of [[740, 360], [667, 375]]) for (const [pl, id] of [['truss', 'drawing'], ['analysis', 'drawing'], ['analysis', 'view']]) {
    await p.keyboard.press('Escape'); await set(w, h, pl, 'T'); if (id === 'drawing') { await p.evaluate(() => __shell.setState('drawing', 'W')); await still(pl); }
    await p.focus(`.tabE[data-tab="${id}"]`); await p.keyboard.press('Enter'); await still(pl);
    const o = await p.evaluate(id => { const e = document.getElementById('win-' + id), d = e.getBoundingClientRect(), on = [...document.querySelectorAll('.tabE')].filter(t => { const r = t.getBoundingClientRect(); return t.getClientRects().length > 0 && r.width > 0 && d.left < r.right && r.left < d.right && d.top < r.bottom && r.top < d.bottom; }).map(t => t.dataset.tab);
      return { open: d.width > 0, peek: e.classList.contains('peek'), box: [d.left, d.top, d.right, d.bottom].map(Math.round), on, inputs: document.querySelector('.tabE[data-tab="inputs"]').getClientRects().length > 0 }; }, id);
    check(`#1109 ${look} ${w}x${h} ${pl}, Inputs folded: the words of ${id === 'view' ? 'View options' : pl === 'truss' ? 'Drawing' : 'the Chart key'}, opened with Enter, lie over no edge tab and inside the page`, o.open && o.peek && o.inputs && !o.on.length && o.box[0] >= 36 && o.box[2] <= w && o.box[3] <= h, JSON.stringify(o));
  }
  // the UI Designer on #1159: View options' peek lies over the small view as soon as one of its controls would be cut off sideways beside it
  for (const [w, h] of [[667, 375], [740, 360], [844, 390]]) for (const inp of ['I', 'T']) {
    await p.keyboard.press('Escape'); await set(w, h, 'analysis', inp); await p.focus('.tabE[data-tab="view"]'); await p.keyboard.press('Enter'); await still('analysis');
    const c = await p.evaluate(() => { const B = document.querySelector('#win-view .s-bd'), q = B.getBoundingClientRect(), all = [...B.querySelectorAll('button, input, select')].filter(e => e.getClientRects().length);
      return { n: all.length, cut: all.filter(e => { const r = e.getBoundingClientRect(); return r.left < q.left - 1 || r.right > q.left + B.clientWidth + 1; }).map(e => e.id || e.textContent.slice(0, 20)), body: [B.clientWidth, B.scrollWidth] }; }), v = await vp();
    check(`#1109 ${look} ${w}x${h}, Inputs ${inp === 'T' ? 'folded' : 'as icons'}: none of View options' controls is cut off sideways in its pressed peek, which lies over no tab`, v.peek && c.n > 3 && !c.cut.length && !v.tabs.length && (!v.over.length || v.solid), JSON.stringify([c, v]));
  }
  check(`#1109 ${look}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}));

// ---------- RMA-161 (#1109, the UI Designer on #1159; UI-S5, UI-W16, WCAG 2.4.11): where the chart's 'out of date' note finds no clear place beside the open small
// view, the small view shows as its tab until the note goes; never while the sweep runs again by itself, or it would blink at every change ----------
{
  const p = await openPage(b, srv.url, { width: 600, height: 400 }); await waitRows(p, 120000); await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
  const idle = () => p.waitForFunction(() => __dbg.live.kind === 'none' && document.querySelector('.staleMsg').hidden && !document.querySelector('#fsFill .chartstate'), null, { timeout: 30000 }).catch(() => {});
  await p.evaluate(() => { const a = document.getElementById('autoRerun'); if (a.checked) a.click(); __shell.state.pipFirst = 2; __shell.go('analysis'); for (const [id, v] of [['swH0', 40], ['swH1', 60], ['swHs', 10], ['autoLimit', 5000]]) { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); }
    for (const [i, v] of [['inputs', 'I'], ['drawing', 'T'], ['view', 'T'], ['sweep', 'T'], ['pip', 'W']]) __shell.setState(i, v); document.getElementById('runSweep').click(); }); await idle();
  // every change of what shows, as it happens: the note's kind, the small view as its window or its tab, and whether it lies over the note's key
  const rec = () => p.evaluate(() => { window.__L = []; clearInterval(window.__iv); let last = ''; const f = () => { const e = [...document.querySelectorAll('#fsFill .chartstate')].find(x => x.getClientRects().length), P = document.getElementById('win-pip'), on = P.getClientRects().length > 0, k = e && e.querySelector('.cs-run');
    const over = !!k && on && (() => { const r = k.getBoundingClientRect(), z = P.getBoundingClientRect(); return r.left < z.right && z.left < r.right && r.top < z.bottom && z.top < r.bottom; })(), s = [e ? e.dataset.kind : 'none', on ? 'open' : 'tab', over ? 'over' : 'clear', k ? k.tabIndex : 0].join(' '); if (s !== last) { __L.push(s); last = s; } }; window.__iv = setInterval(f, 15); f(); });
  const seen = () => p.evaluate(() => __L), bump = d => p.evaluate(d => { const i = document.getElementById('bookLen'); i.value = String(+i.value + d); ['input', 'change'].forEach(t => i.dispatchEvent(new Event(t, { bubbles: true }))); }, d);
  const auto = on => p.evaluate(on => { const a = document.getElementById('autoRerun'); if (a.checked !== on) a.click(); }, on), saved = () => p.evaluate(() => __shell.state.w.analysis.pip);
  const turns = l => l.map(x => x.split(' ')[1]).filter((v, i, a) => v !== a[i - 1]).join(' ');
  for (const [w, h, look] of [[600, 400, 'notebook-calc'], [667, 375, 'wireframe']]) {
    const t = `#1109 ${look} ${w}x${h}, the 'out of date' note`; await p.setViewportSize({ width: w, height: h }); await p.evaluate(t => __shell.applyTheme(t), look); await p.waitForTimeout(700);
    await auto(true); await idle(); await rec(); for (let i = 0; i < 5; i++) { await bump(2); await p.waitForTimeout(2000); } await idle(); const a = await seen();
    check(`${t}: with automatic re-run on, five changes never fold the small view, and Tab skips the note's key while it is covered`, turns(a) === 'open' && a.some(x => x.startsWith('stale')) && a.every(x => !x.includes('over') || x.endsWith('-1')), JSON.stringify(a));
    await auto(false); await rec(); for (let i = 0; i < 3; i++) { await bump(2); await p.waitForTimeout(700); } await p.evaluate(() => document.getElementById('runSweep').click()); await p.waitForTimeout(400); await idle(); await p.waitForTimeout(300); const o = await seen();
    check(`${t}: with it off, the small view folds once, comes back once when the sweep has run, and never shows over the key; its saved state stays open`, turns(o) === 'open tab open' && o.every(x => !x.includes('over')) && await saved() === 'W', JSON.stringify(o));
    await rec(); await bump(2); await p.waitForTimeout(700); await p.focus('.tabE[data-tab="pip"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(500); const q = await seen();
    await bump(-2); await p.waitForTimeout(700); const g = await seen(); await rec(); await bump(2); await p.waitForTimeout(700); const z = await seen(); await bump(-2); await p.waitForTimeout(700);
    check(`${t}: a press on its tab opens it over the note and it stays; when the note has gone, the next one folds it again`, turns(q) === 'open tab open' && /^stale open over -1$/.test(q[q.length - 1]) && /^none open/.test(g[g.length - 1]) && turns(z) === 'open tab', JSON.stringify([q, g, z]));
  }
  check("#1109, the note: no page errors", p.errs.length === 0, p.errs.join(' | ')); await p.close();
}

// ---------- #962 (UI-W16, UI-W15, UI-K2): with less height than its title row, View options shows as its tab in Analysis, and comes back with room ----------
await Promise.all([[844, 390, 'notebook-calc', 'W'], [700, 360, 'wireframe', 'W'], [932, 430, 'notebook-calc', 'W'], [956, 440, 'wireframe', 'W'], [500, 300, 'notebook-calc', 'T']].map(async ([w, h, theme, small]) => {
  const p = await openPage(b, srv.url, { width: w, height: h }), tag = `#962 ${w}x${h} ${theme}`;
  await p.evaluate(([t, s]) => { __shell.applyTheme(t); __shell.state.pipFirst = 2; __shell.go('analysis'); __shell.state.w.analysis.view = 'W'; __shell.setState('pip', s); }, [theme, small]); await p.mouse.move(3, h - 3); await settle(p);
  const look = () => p.evaluate(() => { const box = q => { const e = document.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const T = document.querySelector('.tabE[data-tab="view"]'), t = box('.tabE[data-tab="view"]'), V = document.getElementById('win-view'), a = document.activeElement; let on = 0;
    if (t) for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) if (document.elementFromPoint(t.l + (t.r - t.l) * i / 10, t.t + (t.b - t.t) * j / 10) === T) on++;
    return { view: box('#win-view'), tab: t, on, words: !!t && T.scrollWidth <= T.clientWidth + 1, pip: box('#win-pip'), pipHead: box('#win-pip .s-ph'), pipTab: box('.tabE[data-tab="pip"]'), keyTab: box('.tabE[data-tab="drawing"]'), pad: box('#tradeCanvas ~ .navpad'), card: box('#resCard'), bar: box('#shellNav'),
      saved: __shell.state.w.analysis.view, peek: V.classList.contains('peek'), inView: V.contains(a), onTab: a === T, vw: innerWidth, vh: innerHeight,
      solid: getComputedStyle(V).opacity === '1' && !/rgba|\//.test(getComputedStyle(V).backgroundColor), cut: (B => { const q = B.getBoundingClientRect(); return [...B.querySelectorAll('button, input, select')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < q.left - 1 || r.right > q.left + B.clientWidth + 1); }).length; })(V.querySelector('.s-bd')) }; });
  let m = await look();
  check(`${tag}: View options shows as its tab, whole and on top; its saved state stays (UI-W16)`, !m.view && !!m.tab && m.on === 81 && m.words && m.tab.l >= 0 && m.saved === 'W', JSON.stringify(m));
  check(`${tag}: that tab is clear of the small view's keys and tab, the Chart key's tab, the view control, the results and the top bar`, !!m.tab && [m.pipHead, m.pipTab, m.keyTab, m.card, m.bar].every(q => gap8(m.tab, q)) && !ov(m.tab, m.pad), JSON.stringify(m));
  await p.focus('.tabE[data-tab="view"]'); await p.keyboard.press('Enter'); await settle(p); m = await look();
  check(`${tag}: Enter on it opens the window as a peek, inside the page, with the focus in it, clear of the view control, the results and the top bar, and ${w === 700 ? 'over the small view on a solid ground, as its controls do not fit beside it' : 'of the small view'} (UI-W15)`,
    m.peek && !!m.view && m.inView && m.view.b - m.view.t > 40 && m.view.l >= 0 && m.view.r <= m.vw && m.view.b <= m.vh && [m.pipTab, m.pad, m.card, m.bar].every(q => !ov(m.view, q))
      && !m.cut && (w === 700 ? ov(m.view, m.pip) && m.solid : !ov(m.view, m.pip)), JSON.stringify(m));
  await p.keyboard.press('Escape'); await settle(p); m = await look();
  check(`${tag}: Esc closes it, focus on the tab`, !m.view && !m.peek && m.onTab, JSON.stringify(m));
  await p.click('.tabE[data-tab="view"]', { timeout: 3000 }).catch(() => {}); await p.mouse.move(3, h - 3); await p.waitForTimeout(700); m = await look();
  check(`${tag}: pressed open, it stays when the pointer leaves`, m.peek && !!m.view, JSON.stringify(m));
  await p.focus('.tabE[data-tab="view"]'); await p.evaluate(s => { if (s === 'W') __shell.setState('pip', 'T'); }, small); if (small === 'T') await p.setViewportSize({ width: 1024, height: 768 }); await settle(p); m = await look();
  check(`${tag}: with room again the window is back, with the focus its tab had (UI-K2)`, !!m.view && !m.tab && !m.peek && m.inView && m.view.b - m.view.t > 40, JSON.stringify(m));
  await p.evaluate(() => __shell.setState('view', 'T')); await settle(p); m = await look();
  check(`${tag}: folded by the person, it stays its tab`, !m.view && !!m.tab && m.saved === 'T', JSON.stringify(m));
  check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}));
{   // the Architecture Lead's SHOULD on #819: a browser that refuses the picture's style sheet loses only that picture
  const p = await openPage(b, srv.url, { width: 1440, height: 900 });
  await p.evaluate(() => { __shell.setState('pip', 'W'); window.CSSStyleSheet = class { constructor() { throw new Error('refused'); } }; }); await settle(p);
  await p.selectOption('.te-pip-pick', 'inputs'); await settle(p);
  const inp = await p.evaluate(() => document.querySelector('#win-pip .wt').textContent);
  await p.selectOption('.te-pip-pick', 'trade'); await settle(p);
  const c = await p.evaluate(() => ({ title: document.querySelector('#win-pip .wt').textContent, shown: !document.getElementById('pipChart').hidden }));
  check('UIE-28: a refused style sheet for the Inputs picture throws no page error, and the next picture is drawn', p.errs.length === 0 && inp === 'Inputs' && c.shown && c.title !== 'Inputs', JSON.stringify([inp, c, p.errs]));
  await p.close();
}

// UIE-28 (Graphics 1 and 2 on #819): in every theme, light and dark, the copy's pass-rules card has the page's ground, and its pickers are greyed as the page's
await Promise.all(['light', 'dark'].map(async scheme => {
  const p = await openPage(b, srv.url, { width: 1440, height: 900 });
  await p.emulateMedia({ colorScheme: scheme }); await p.evaluate(() => __shell.setState('pip', 'W'));
  const look = open => p.evaluate(open => { const r = open ? document.getElementById('inputsPane') : document.getElementById('pipInputs').shadowRoot, g = r.querySelector('#g-rules'), c = getComputedStyle(g.querySelector('.rulechip'));
    return JSON.stringify({ ground: g.dataset.ground || '', chip: c.backgroundColor, ink: c.color, stripe: getComputedStyle(g, '::before').backgroundImage,
      picks: [...r.querySelectorAll('.pgrow:not([hidden]) .pgpick')].map(e => [e.closest('.pgrow').querySelector('.lbl').textContent, e.disabled, getComputedStyle(e).color].join(' ')) }); }, open);
  const themes = await p.evaluate(() => __shell.themes.map(t => t.id || t));
  await p.selectOption('.te-pip-pick', 'inputs');
  for (const t of themes) {
    await p.evaluate(t => __shell.applyTheme(t), t); await settle(p); const copy = await look(false);
    await p.evaluate(() => document.getElementById('inputsPageBtn').click()); await settle(p); const page = await look(true);
    check(`UIE-28 ${t} ${scheme}: the small Inputs picture has the page's pass-rules ground and greyed pickers`, copy === page && / true /.test(page), copy + ' / ' + page);
    await p.keyboard.press('Escape'); await settle(p);
  }
  check(`UIE-28 ${scheme}: every theme looked at (${themes.length}), no page errors`, themes.length >= 6 && p.errs.length === 0, p.errs.join(' | '));
  // a light/dark change by the system alone repaints it
  await p.evaluate(() => __shell.applyTheme('og')); await p.emulateMedia({ colorScheme: scheme === 'dark' ? 'light' : 'dark' }); await settle(p); const copy = await look(false);
  await p.evaluate(() => document.getElementById('inputsPageBtn').click()); await settle(p);
  check(`UIE-28 og, ${scheme} changed while it shows: the same`, copy === await look(true), copy);
  await p.close();
}));

// RMA-115 (#659, UI-W16, UI-W20): dragged past a corner of the page, the PIP stops below the top bar with its grip on top, so it can always be
// moved again and sent home by a double-click; beside folded Inputs' tab on the left edge, not under it; under the full-screen Inputs page.
await Promise.all([[1366, 768], [1024, 600]].map(async ([w, h]) => {
  const p = await openPage(b, srv.url, { width: w, height: h }), at = `#659 ${w} x ${h}`;
  await p.evaluate(() => { __shell.go('truss'); __shell.setState('pip', 'W'); }); await p.waitForTimeout(300);
  const look = () => p.evaluate(() => { const G = document.querySelector('#win-pip .grip'), r = G.getBoundingClientRect(), W = document.getElementById('win-pip'), P = W.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
    return { x, y, free: r.width > 0 && e === G, hit: e && (e.id || e.className), t: P.top, inside: P.left >= 0 && P.right <= innerWidth && P.bottom <= innerHeight, bar: document.getElementById('shellNav').getBoundingClientRect().bottom, home: __shell.pipAt === null && W.style.zIndex === '' }; });
  const drag = async (x, y) => { const g = await look(); await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(x, y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100); return look(); };
  // an edge tab (the PIP's own, or a folded window's), tried at points 3 px in from its edges (its round corners left out): how many of them it is on top at
  const onTop = id => p.evaluate(id => { const T = document.querySelector(`.tabE[data-tab="${id}"]`), r = T.getBoundingClientRect(); let on = 0, of = 0;
    if (r.width > 0) for (const fx of [0, .25, .5, .75, 1]) for (const fy of [0, .25, .5, .75, 1]) { if (fx % 1 === 0 && fy % 1 === 0) continue; of++; if (T.contains(document.elementFromPoint(r.left + 3 + fx * (r.width - 6), r.top + 3 + fy * (r.height - 6)))) on++; }
    return { on, of, r: [r.left, r.top, r.width, r.height].map(Math.round) }; }, id);
  const whole = async (what, id) => { const o = await onTop(id); check(`${at}, ${what} is on top, all of it (UI-W7)`, o.on === o.of && o.of > 0, JSON.stringify(o)); };
  // a corner that fails is put right by a reload, so the next one is still tried
  const home = async () => { const g = await look(); if (g.free) { await p.mouse.dblclick(g.x, g.y); await p.waitForTimeout(100); if ((await look()).home) return true; }
    await p.reload(); await p.waitForFunction(() => window.__shell && window.__dbg && __dbg.res); await p.evaluate(() => { __shell.go('truss'); __shell.setState('pip', 'W'); }); await p.waitForTimeout(300); return false; };
  for (const [name, x, y] of [['top left', -200, -200], ['top right', w + 200, -200], ['bottom left', -200, h + 200], ['bottom right', w + 200, h + 200]]) {
    const o = await drag(x, y);
    check(`${at}, ${name}: the grip is on top, the PIP whole and below the top bar`, o.free && o.inside && o.t >= o.bar, JSON.stringify(o));
    if (name === 'bottom right') await whole(`${name}: its own edge tab`, 'pip');
    check(`${at}, ${name}: a double-click on the grip sends it home`, await home());
  }
  await drag(w + 200, h * .75);
  await whole('right edge, low down: its own edge tab', 'pip');
  await home();
  await p.evaluate(() => __shell.setState('inputs', 'T')); await p.waitForTimeout(200);
  const ty = await p.evaluate(() => { const r = document.querySelector('.tabE[data-tab="inputs"]').getBoundingClientRect(); return r.top + r.height / 2; });
  const t = await drag(-200, ty);
  check(`${at}: beside folded Inputs' tab the grip is still free`, t.free && t.inside, JSON.stringify(t));
  await p.evaluate(() => __shell.setState('inputs', 'W')); await p.waitForTimeout(200);
  await p.evaluate(() => document.getElementById('inputsPageBtn').click()); await p.waitForTimeout(300);
  check(`${at}: the full-screen Inputs page covers a moved PIP`, await p.evaluate(() => { const r = document.getElementById('win-pip').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('#win-inputs'); }));
  // moved over a folded window's edge tab, the PIP lies under it: Sweep, and in Analysis View options
  await p.reload(); await p.waitForFunction(() => window.__shell && window.__dbg && __dbg.res);
  for (const [pl, id] of [['truss', 'sweep'], ['analysis', 'view']]) {
    await p.evaluate(([pl, id]) => { __shell.go(pl); __shell.setState('pip', 'W'); __shell.setState(id, 'T'); }, [pl, id]); await p.waitForTimeout(300);
    const r = await p.evaluate(id => { const r = document.querySelector(`.tabE[data-tab="${id}"]`).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, id);
    await drag(r[0] - 5, r[1] - 5);   // beside the tab, not on it: a mouse resting on the tab peeks its window over it (UI-W9)
    const over = await p.evaluate(r => { const P = document.getElementById('win-pip').getBoundingClientRect(); return P.left < r[2] && r[0] < P.right && P.top < r[3] && r[1] < P.bottom; }, r);
    check(`${at}, ${pl}: the PIP is moved over the folded ${id} tab`, over);
    await whole(`${pl}, the PIP over it: the folded ${id} tab`, id);
  }
  check(`${at}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}));

// UIE-54 (TE-B-2305, #1086; UI-W9, UI-W17, UI-K2, WCAG 1.4.13, 2.4.3): Esc closes the small view's hovered peek, and it stays while the focus is in it
for (const pl of ['truss', 'analysis']) {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }), at = `#1086 1366x768 ${pl}`, T = '.tabE[data-tab="pip"]';
  await p.evaluate(x => { __shell.state.pipFirst = 2; __shell.go(x); __shell.setState('pip', 'T'); }, pl); await settle(p);
  const look = () => p.evaluate(() => { const W = document.getElementById('win-pip'), a = document.activeElement;
    return { peek: W.classList.contains('peek') && W.getClientRects().length > 0, foc: W.contains(a) ? 'in' : a === document.body ? 'body' : a.dataset.tab || a.id, st: __shell.state.w[__shell.state.place].pip }; });
  const away = async () => { await p.mouse.move(683, 300, { steps: 3 }); await p.waitForTimeout(700); };
  const peek = async () => { await away(); await p.hover(T); await p.waitForFunction(() => document.getElementById('win-pip').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); return look(); };
  const goIn = async () => { await p.focus(T); await p.keyboard.press('Shift+Tab'); return look(); };
  await p.evaluate(() => document.activeElement.blur());
  let a = await peek(); await p.keyboard.press('Escape'); await p.waitForTimeout(400); let c = await look();
  check(`${at}: Esc closes the small view's hovered peek with the pointer still on its tab, and the focus stays on the page (UI-W9)`, a.peek && a.foc === 'body' && !c.peek && c.foc === 'body' && c.st === 'T', JSON.stringify([a, c]));
  a = await peek(); let i = await goIn(); await p.keyboard.press('Escape'); await p.waitForTimeout(400); c = await look();
  check(`${at}: Esc from inside it closes it, with the focus on its tab (UI-K2)`, a.peek && i.foc === 'in' && !c.peek && c.foc === 'pip' && c.st === 'T', JSON.stringify([a, i, c]));
  a = await peek(); i = await goIn(); await away(); c = await look();
  check(`${at}: with the focus inside, it stays after the pointer leaves (UI-W17)`, a.peek && i.foc === 'in' && c.peek && c.foc === 'in', JSON.stringify([a, i, c]));
  await p.focus('#dockBtn'); await p.waitForTimeout(700); const o = await look();
  check(`${at}: ...and closes after the focus leaves, which stays where it went`, c.peek && c.foc === 'in' && !o.peek && o.foc === 'dockBtn', JSON.stringify([c, o]));
  // the place changes while the focus is in the peek: where the small view is open, it is no peek any more
  await p.evaluate(x => { const o = x === 'truss' ? 'analysis' : 'truss'; __shell.go(o); __shell.setState('pip', 'W'); __shell.go(x); }, pl); a = await peek(); i = await goIn(); await away();
  await p.evaluate(x => __shell.go(x === 'truss' ? 'analysis' : 'truss'), pl); await p.waitForTimeout(700);
  c = await p.evaluate(() => { const W = document.getElementById('win-pip'); return { peek: W.classList.contains('peek'), shown: W.getClientRects().length > 0 }; });
  check(`${at}: in the other place, where the small view is open, it doesn't keep the peek's look`, a.peek && i.foc === 'in' && c.shown && !c.peek, JSON.stringify([a, i, c]));
  check(`${at}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}
// BPD-98 (#1085, UI-W16): on a phone the folded small view's tab never lies over the Sweep tab: with no room beside it, it stands on its side on
// the right edge, and the right edge's own tabs and View options keep clear of it there.
await Promise.all([[390, 844, 'T', 'T'], [360, 560, 'W', 'T'], [360, 560, 'I', 'T'], [480, 320, 'T', 'T']].map(async ([w, h, view, key]) => {
  const p = await openPage(b, srv.url, { width: w, height: h });
  for (const pl of ['truss', 'analysis']) {
    const at = `#1085 ${w} x ${h} ${pl}, Inputs in words${pl === 'analysis' && view !== 'T' ? `, View options ${view}` : ''}`;
    await p.evaluate(([pl, view, key]) => { __shell.go(pl); for (const [id, s] of [['inputs', 'W'], ['sweep', 'T'], ['pip', 'T'], ['view', view], ['drawing', key]]) __shell.setState(id, s); }, [pl, view, key]);
    await settle(p);
    const m = await p.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return { id: e.id || 'tab-' + e.dataset.tab, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, on = e => !e.closest('[hidden]') && e.getClientRects().length > 0;
      return { tabs: [...document.querySelectorAll('#stage .tabE')].filter(on).map(box), wins: ['inputs', 'view'].map(i => document.getElementById('win-' + i)).filter(e => on(e) && !e.classList.contains('peek')).map(box) };
    });
    const all = [...m.tabs, ...m.wins], stage = { l: 0, t: 0, r: w, b: h };
    const hit = m.tabs.flatMap((a, i) => all.slice(i + 1).filter(c => ov(a, c)).map(c => `${a.id} x ${c.id}`));
    check(`${at}: no edge tab lies over another, or over a window`, ['tab-sweep', 'tab-pip'].every(i => m.tabs.some(t => t.id === i)) && hit.length === 0, hit.join(', '));
    check(`${at}: every edge tab is whole on the page`, m.tabs.every(t => inside(t, stage)), JSON.stringify(m.tabs.filter(t => !inside(t, stage))));
    const s = m.tabs.find(t => t.id === 'tab-sweep');
    await p.mouse.click((s.l + s.r) / 2, (s.t + s.b) / 2); await settle(p);
    const st = await p.evaluate(() => { const o = __shell.state.w[__shell.state.place]; return { sweep: o.sweep, pip: o.pip }; });
    check(`${at}: a click on the middle of the Sweep tab opens the Sweep bar`, st.sweep !== 'T' && st.pip === 'T', JSON.stringify(st));
    await p.mouse.move(w / 2, h / 2);
  }
  check(`#1085 ${w} x ${h}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
  await p.close();
}));

// #1115 (UI-W17, UI-W15, ART-K2, WCAG 2.4.11): in Analysis on a small page the Chart key's words asked for by a press count as a window: the small view's
// hovered peek lies above them, and they are still there when it closes. Over a window or that peek they have a solid ground; the open results list stays on top
for (const [w, h] of [[390, 844], [360, 640], [740, 360]]) {
  const p = await openPage(b, srv.url, { width: w, height: h }), at = `#1115 ${w}x${h}`;
  await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  await p.evaluate(() => { __shell.state.pipFirst = 2; __shell.go('analysis'); for (const [i, s] of [['pip', 'T'], ['sweep', 'T'], ['drawing', 'T'], ['view', 'W'], ['inputs', 'W']]) __shell.setState(i, s); });
  await settle(p); await p.click('.tabE[data-tab="drawing"]'); await p.mouse.move(2, h * 0.3); await p.waitForTimeout(700);
  const look = () => p.evaluate(() => {
    const box = e => { if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
    const on = (a, c) => !!a && !!c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b, D = document.getElementById('win-drawing'), P = document.getElementById('win-pip'), R = document.getElementById('win-results');
    const solid = e => { const c = getComputedStyle(e); return c.opacity === '1' && !/rgba|\//.test(c.backgroundColor); }, d = box(D), q = box(P), z = e => +getComputedStyle(e).zIndex;
    const keys = [...P.querySelectorAll('.s-ph button')].filter(box), hit = e => { const r = box(e); return e.contains(document.elementFromPoint((r.l + r.r) / 2, (r.t + r.b) / 2)); };
    return { words: D.classList.contains('peek') && !!d, at: JSON.stringify(d), crosses: ['inputs', 'view', 'sweep'].some(i => on(d, box(document.getElementById('win-' + i)))), solid: solid(D),
      peek: P.classList.contains('peek') && !!q, over: on(d, q), keys: keys.length, covered: keys.filter(e => !hit(e)).map(e => e.title || e.textContent), res: z(R) > z(P) };
  });
  const was = await look();
  // its tab may be partly under the words (360 x 640): point where it is free
  const to = await p.evaluate(() => { const t = document.querySelector('.tabE[data-tab="pip"]'), r = t.getBoundingClientRect(); for (const f of [0.5, 0.8, 0.95]) { const x = r.left + r.width * f, y = (r.top + r.bottom) / 2; if (t.contains(document.elementFromPoint(x, y))) return [x, y]; } return null; });
  if (to) await p.mouse.move(...to);
  await p.waitForFunction(() => document.getElementById('win-pip').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await settle(p);
  const now = await look();
  check(`${at}: the Chart key's words lie over a window, on a solid ground`, was.words && was.crosses && was.solid, JSON.stringify(was));
  check(`${at}: the small view's hovered peek crosses the words, and the middle of each of its keys is that key`, now.words && now.peek && now.over && now.keys > 0 && !now.covered.length, JSON.stringify([now.over, now.keys, now.covered]));
  check(`${at}: ...the words keep their place and their solid ground, and the results list's layer stays above the peek`, now.at === was.at && now.solid && now.res, JSON.stringify([was.at, now.at, now.solid, now.res]));
  await p.mouse.move(2, h * 0.3); await p.waitForFunction(() => !document.getElementById('win-pip').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await settle(p);
  const end = await look(); check(`${at}: when the peek closes, the words are still there`, !end.peek && end.words && end.at === was.at, JSON.stringify(end));
  await p.keyboard.press('Escape'); await settle(p);
  const g = await p.evaluate(() => { const D = document.getElementById('win-drawing'); return [D.classList.contains('peek'), D.style.backgroundColor, D.style.opacity]; });
  check(`${at}: Esc closes the words, and nothing of the solid ground is left`, !g[0] && !g[1] && !g[2], JSON.stringify(g));
  check(`${at}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}

// UIE-56 (TE-B-2313, #1093; UI-W17, ART-K2, WCAG 2.4.11): the small view's hovered peek lies above every window it crosses, on a solid ground, and moves
// none of them; it lies over no other window's tab, and the open results list stays above it (UI-W8)
for (const [w, h, pl] of [[1024, 600, 'truss'], [1024, 600, 'analysis'], [740, 360, 'analysis']]) {
  const p = await openPage(b, srv.url, { width: w, height: h }), at = `#1093 ${w}x${h} ${pl}`;
  await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });   // the Chart key grows when the starter sweep ends: measure after
  await p.evaluate(x => { __shell.state.pipFirst = 2; __shell.go(x); __shell.setState('pip', 'T'); __shell.setState('sweep', 'T'); __shell.setState('drawing', innerHeight < 600 ? 'T' : 'W'); }, pl);
  await p.mouse.move(w / 2, h * 0.4); await p.waitForTimeout(700);
  const look = () => p.evaluate(() => {
    const P = document.getElementById('win-pip'), box = e => { if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
    const pb = box(P), over = a => !!a && a.l < pb.r && pb.l < a.r && a.t < pb.b && pb.t < a.b, cs = getComputedStyle(P);
    const others = [...document.querySelectorAll('#stage .s-pan:not(#win-pip)')].map(box), tabs = [...document.querySelectorAll('#stage .tabE:not([data-tab="pip"])')].filter(e => box(e));
    const keys = [...P.querySelectorAll('.s-ph button')].filter(e => box(e)), hit = e => { const r = box(e); return e.contains(document.elementFromPoint((r.l + r.r) / 2, (r.t + r.b) / 2)); };
    return { peek: P.classList.contains('peek') && !!pb, crosses: !!pb && others.some(over), keys: keys.length, covered: keys.filter(e => !hit(e)).map(e => e.title || e.textContent),
      solid: cs.opacity === '1' && !/rgba|\//.test(cs.backgroundColor), ground: cs.backgroundColor, tabs: pb ? tabs.filter(e => over(box(e))).map(e => e.dataset.tab) : [],
      boxes: JSON.stringify(['#win-view', '#win-drawing', '.tabE[data-tab="view"]', '.tabE[data-tab="drawing"]'].map(q => box(document.querySelector(q)))) }; });
  const was = await look(); await p.hover('.tabE[data-tab="pip"]');
  await p.waitForFunction(() => document.getElementById('win-pip').classList.contains('peek'), null, { timeout: 5000 }).catch(() => {}); await settle(p);
  const now = await look();
  if (h === 600) {
    check(`${at}: the hovered peek crosses an open window, and the middle of each of its keys is that key`, now.peek && now.crosses && now.keys > 0 && !now.covered.length, JSON.stringify([now.crosses, now.keys, now.covered]));
    check(`${at}: ...on a solid ground (ART-K2)`, now.peek && now.crosses && now.solid, now.ground);
  }
  check(`${at}: View options, Drawing and their tabs stay where they were`, now.peek && now.boxes === was.boxes, was.boxes + ' ' + now.boxes);
  check(`${at}: it lies over no other window's tab`, now.peek && !now.tabs.length, JSON.stringify(now.tabs));
  check(`${at}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.close();
}

await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} PIP checks passed`);
process.exit(bad.length ? 1 : 0);
