// Step 7 (#214, UI-V7): 3D "Look from" Side / Top / End. One button at the view cube's bottom-right opens Side / Top / End
// downward; Top shows both bracing planes, End each cross-frame with its key, both drawn from the 3D model's own members
// (m3) in the meaning colours (UI-A18); a switch leaves no pop-up open (#408); the active view again goes back to 3D.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { serve, browser, openPage, checker, SHOTS } from './harness.mjs';

const require = createRequire(import.meta.url);
let axeSrc = null; try { axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { /* npm ci not run: the axe check says so */ }
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const rect = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }, sel);
const meets = (a, c) => !!a && !!c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
// the test's own reading of the model: which members join two top-chord joints, two bottom-chord joints, or two joints of one station
const expected = () => {
  const m = __dbg.m3, r = __dbg.r3, n = m.n, top = new Set(), bot = new Set();
  m.top.forEach(t => { top.add(t); top.add(t + n); }); m.bottom.forEach(q => { bot.add(q); bot.add(q + n); });
  m.nodes.forEach((p, i) => { if (i >= 2 * n) top.add(i); });
  const pick = s => m.elems.map((e, k) => s.has(e.i) && s.has(e.j) ? k : -1).filter(k => k >= 0);
  const col = k => { const q = r && r.stable ? r.members[k] : null; return !q ? 'var(--ink)' : q.fails ? 'var(--bad)' : Math.abs(q.F) < 0.005 ? 'var(--zero)' : q.F < 0 ? 'var(--comp)' : 'var(--tens)'; };
  return { top: pick(top), bottom: pick(bot), col: Object.fromEntries(m.elems.map((e, k) => [k, col(k)])),
    latTop: m.elems.map((e, k) => e.type === 'lat' && e.plane === 'top' ? k : -1).filter(k => k >= 0),
    latBot: m.elems.map((e, k) => e.type === 'lat' && e.plane === 'bottom' ? k : -1).filter(k => k >= 0),
    chordTop: m.elems.map((e, k) => e.side !== 'cross' && e.type === 'top' ? k : -1).filter(k => k >= 0),
    sway: m.elems.map((e, k) => e.type === 'sway' ? k : -1).filter(k => k >= 0),
    frames: m.frames.map(f => f.code) };
};
const drawn = () => {
  const ks = sel => [...document.querySelectorAll(sel + ' line[data-k]')].map(l => ({ k: +l.dataset.k, c: l.getAttribute('stroke') }));
  return { top: ks('[data-plane="top"]'), bottom: ks('[data-plane="bottom"]'),
    frames: [...document.querySelectorAll('#lookView [data-frame]')].map(f => ({ ks: ks(`[data-frame="${f.dataset.frame}"]`), cap: f.querySelector('figcaption').textContent })) };
};
const sameSet = (a, c) => a.length === c.length && [...a].sort((x, y) => x - y).every((v, i) => v === [...c].sort((x, y) => x - y)[i]);
const popupsShut = p => p.evaluate(() => ({ menu: document.getElementById('lookMenu').hidden, tip: document.getElementById('d3Tip').hidden, dim: document.getElementById('dimPop').hidden }));
try {
  for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    const tag = vp.width + 'x' + vp.height;
    const p = await openPage(b, srv.url, vp); await p.waitForTimeout(600);
    await p.evaluate(() => { const e = document.querySelector('#shellNav [data-sw="t:3"]'); if (e) e.click(); }); await p.waitForTimeout(1200);
    check(`${tag}: Truss 3D is on (the 3D model is built)`, await p.evaluate(() => __dbg.S.anaMode === '3d' && !!__dbg.m3));
    // ---- the button: at the cube's bottom-right, never over the cube; the list opens downward, under it (UI-V7)
    const cube = await rect(p, '#fsFill .navcube'), btn = await rect(p, '#lookBtn');
    check(`${tag}: Look from is one button under the view cube's bottom edge, at its right side, not over the cube`, !!btn && !!cube && btn.t >= cube.b - 8 && btn.t <= cube.b + 4 && btn.r <= cube.r + 1 && btn.r >= cube.l + 30, JSON.stringify({ cube, btn }));
    await p.focus('#lookBtn'); await p.waitForTimeout(100);
    const menu = await rect(p, '#lookMenu');
    check(`${tag}: focusing it opens Side / Top / End downward, under the button, clear of the cube`, !!menu && menu.t >= btn.b && !meets(menu, cube) && await p.evaluate(() => [...document.querySelectorAll('#lookMenu [role="menuitemradio"]')].map(e => e.textContent).join() === 'Side,Top,End'), JSON.stringify(menu));
    check(`${tag}: the button says it opens a menu and that it is open`, await p.evaluate(() => { const e = document.getElementById('lookBtn'); return e.getAttribute('aria-haspopup') === 'menu' && e.getAttribute('aria-expanded') === 'true'; }));
    // ---- keyboard: ↓ to Top, Enter picks it; Esc closes the list and gives focus back
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    check(`${tag}: ↓ walks the list (Top has focus after two)`, await p.evaluate(() => document.activeElement && document.activeElement.dataset.look === 'top'));
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    check(`${tag}: Enter picks Top`, await p.evaluate(() => __look.view === 'top' && !document.getElementById('lookView').hidden));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(`${tag}: after a pick, the list is shut and focus is back on the button`, await p.evaluate(() => document.getElementById('lookMenu').hidden && document.activeElement.id === 'lookBtn'));
    // #533 (UI-W8): Tab to Look from, ↓ to an item, then ONE Escape closes the list and puts focus on the button
    await p.evaluate(() => { document.activeElement && document.activeElement.blur(); const ids = [...document.querySelectorAll('button, [tabindex]')].filter(e => e.tabIndex >= 0 && e.getBoundingClientRect().width > 0); const i = ids.indexOf(document.getElementById('lookBtn')); (ids[i - 1] || document.body).focus(); });
    await p.keyboard.press('Tab'); await p.waitForTimeout(100);
    check(`${tag}: Tab reaches Look from and opens its list`, await p.evaluate(() => document.activeElement.id === 'lookBtn' && !document.getElementById('lookMenu').hidden));
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(50);
    check(`${tag}: ↓ puts focus on a list item`, await p.evaluate(() => !!document.activeElement.dataset.look));
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    check(`${tag}: one Escape on a list item closes the list and puts focus on Look from (#533)`, await p.evaluate(() => document.getElementById('lookMenu').hidden && document.getElementById('lookBtn').getAttribute('aria-expanded') === 'false' && document.activeElement.id === 'lookBtn'), JSON.stringify(await p.evaluate(() => ({ hidden: document.getElementById('lookMenu').hidden, act: document.activeElement.id || document.activeElement.tagName }))));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(`${tag}: Escape again on the button keeps the list shut and focus on the button`, await p.evaluate(() => document.getElementById('lookMenu').hidden && document.activeElement.id === 'lookBtn'));
    // Esc on the button itself (list open by focus) still closes it in one press
    await p.evaluate(() => document.getElementById('lookBtn').blur()); await p.focus('#lookBtn'); await p.waitForTimeout(80);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(`${tag}: Escape on the button with the list open closes it in one press`, await p.evaluate(() => document.getElementById('lookMenu').hidden && document.activeElement.id === 'lookBtn'));
    // ---- Top: both bracing planes, the model's own members, meaning colours
    let E = await p.evaluate(expected), D = await p.evaluate(drawn);
    check(`${tag}: Top draws exactly the model's top-plane members (chords, ties, lateral bracing)`, sameSet(D.top.map(x => x.k), E.top) && E.latTop.every(k => E.top.includes(k)) && E.chordTop.every(k => E.top.includes(k)), `${D.top.length} vs ${E.top.length}`);
    check(`${tag}: Top draws exactly the model's bottom-plane members`, sameSet(D.bottom.map(x => x.k), E.bottom) && E.latBot.every(k => E.bottom.includes(k)), `${D.bottom.length} vs ${E.bottom.length}`);
    check(`${tag}: no sway diagonal in Top (they are edge-on from above)`, !D.top.concat(D.bottom).some(x => E.sway.includes(x.k)));
    check(`${tag}: every member in Top has its meaning colour (UI-A18)`, D.top.concat(D.bottom).every(x => x.c === E.col[x.k]));
    check(`${tag}: Top has a colour key in words (fail is never colour only)`, await p.evaluate(() => /compression.*tension.*zero force.*✕ fails/.test(document.querySelector('#lookView [data-key="colours"]').textContent)));
    // the per-panel chips appear below; a click changes the bracing and the drawing follows
    const geo = () => p.evaluate(() => [...document.querySelectorAll('[data-plane="top"] line[data-k]')].map(l => ['x1', 'y1', 'x2', 'y2'].map(a => (+l.getAttribute(a)).toFixed(1)).join()).sort().join(';'));
    const before = await geo();
    await p.evaluate(() => document.querySelector('#lookView [data-look-chips="top"] [data-chip="topPat:0"]').click()); await p.waitForTimeout(500);
    D = await p.evaluate(drawn); E = await p.evaluate(expected);
    check(`${tag}: Top's bracing chips are below, and a click redraws Top from the new model`, sameSet(D.top.map(x => x.k), E.top) && await p.evaluate(() => __dbg.S.d3.topPat[0] === 'R') && (await geo()) !== before);
    await p.evaluate(() => document.querySelector('#lookView [data-look-chips="top"] [data-chip="topPat:0"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => { for (let i = 0; i < 2; i++) document.querySelector('#lookView [data-look-chips="top"] [data-chip="topPat:0"]').click(); }); await p.waitForTimeout(500);
    check(`${tag}: four clicks bring the chip round to where it started`, await p.evaluate(() => __dbg.S.d3.topPat[0] === 'S'), JSON.stringify(await p.evaluate(() => __dbg.S.d3.topPat)));
    // the picture sits in the free part of the stage: not under a window, the top bar or the cube
    const fig = await rect(p, '#lookView [data-plane="top"]'), under = await p.evaluate(() => ['#win-inputs', '#win-view', '#shellNav', '#win-drawing', '#fsFill .navcube', '#lookFrom'].map(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { s, l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }).filter(Boolean));
    check(`${tag}: Top sits in the free part of the stage (under no window, bar or the cube)`, !!fig && under.every(q => !meets(fig, q)), JSON.stringify(under.filter(q => meets(fig, q)).map(q => q.s)));
    if (axeSrc) {
      await p.addScriptTag({ content: axeSrc });
      const v = await p.evaluate(async () => (await axe.run(document.getElementById('lookView').parentElement, { resultTypes: ['violations'] })).violations.filter(x => ['critical', 'serious'].includes(x.impact)).map(x => `${x.id} ×${x.nodes.length}`));
      check(`${tag}: axe finds nothing critical or serious on the Top view and its control`, v.length === 0, v.join('; '));
    } else check(`${tag}: axe-core is installed (npm ci) for the axe check`, false);
    await p.screenshot({ path: path.join(SHOTS, `lookfrom-top-${vp.width}.png`) });
    // ---- End: each cross-frame with its key, the model's own members
    await p.evaluate(() => __look.set('end')); await p.waitForTimeout(300);
    E = await p.evaluate(expected); D = await p.evaluate(drawn);
    const allEnd = new Set(D.frames.flatMap(f => f.ks.map(x => x.k)));
    check(`${tag}: End shows one frame per station`, D.frames.length === E.frames.length && E.frames.length > 0, `${D.frames.length} vs ${E.frames.length}`);
    check(`${tag}: each frame carries its key (the station's code)`, D.frames.every((f, i) => new RegExp(`key\\s.*\\b${E.frames[i]}\\b`).test(f.cap)), D.frames.map(f => f.cap).join(' | '));
    check(`${tag}: End draws every sway diagonal of the model, each in its station`, E.sway.every(k => allEnd.has(k)));
    check(`${tag}: End's members join two joints of their own station only, in meaning colours`, await p.evaluate(() => { const m = __dbg.m3, F = __look.members(); return [...document.querySelectorAll('#lookView [data-frame]')].every(f => { const want = F.frames[+f.dataset.frame].members, got = [...f.querySelectorAll('line[data-k]')].map(l => +l.dataset.k); return want.length === got.length && want.every(k => got.includes(k)); }); }) && D.frames.every(f => f.ks.every(x => x.c === E.col[x.k])));
    check(`${tag}: End's chips are the cross-frame chips`, await p.evaluate(() => document.querySelectorAll('#lookView [data-look-chips="frames"] [data-chip^="framePat:"]').length > 0));
    await p.screenshot({ path: path.join(SHOTS, `lookfrom-end-${vp.width}.png`) });
    // ---- a switch leaves no pop-up open (#408): the list, the member tip, the ✎ editor
    await p.evaluate(() => { document.getElementById('lookMenu').hidden = false; document.getElementById('d3Tip').hidden = false; });
    await p.evaluate(() => __look.set('top')); await p.waitForTimeout(200);
    let shut = await popupsShut(p);
    check(`${tag}: switching End → Top leaves no pop-up open`, shut.menu && shut.tip && shut.dim, JSON.stringify(shut));
    // the active view again: back to 3D
    await p.hover('#lookBtn', { force: true }).catch(() => {}); await p.evaluate(() => document.querySelector('#lookMenu [data-look="top"]').click()); await p.waitForTimeout(300);
    shut = await popupsShut(p);
    check(`${tag}: clicking the active view (Top) again goes back to 3D, with no pop-up left`, await p.evaluate(() => __look.view === '3d' && document.getElementById('lookView').hidden) && shut.menu && shut.tip && shut.dim);
    // Side turns the camera square to the front truss; Side again goes back to the 3D view
    await p.evaluate(() => __look.set('side')); await p.waitForTimeout(500);
    const side = await p.evaluate(() => ({ yaw: __dbg.v3.yaw, pitch: __dbg.v3.pitch, hidden: document.getElementById('lookView').hidden }));
    check(`${tag}: Side looks square at the front truss on the 3D canvas`, Math.abs(side.yaw) < 1e-6 && Math.abs(side.pitch) < 1e-6 && side.hidden, JSON.stringify(side));
    await p.evaluate(() => __look.set('side')); await p.waitForTimeout(500);
    check(`${tag}: Side again goes back to the 3D view`, await p.evaluate(() => __look.view === '3d' && Math.abs(__dbg.v3.pitch - 0.42) < 1e-6));
    check(`${tag}: the view is never saved with the design`, await p.evaluate(() => !JSON.stringify(__dbg.S).includes('look')));
    // ---- the app still works: back to 2D, the side view comes back with its results
    await p.evaluate(() => { const e = document.querySelector('#shellNav [data-sw="t:2"]'); if (e) e.click(); }); await p.waitForTimeout(800);
    check(`${tag}: back in 2D the side view and its results are there`, await p.evaluate(() => __dbg.S.anaMode === '2d' && __dbg.res && __dbg.res.stable));
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.slice(0, 3).join(' | '));
    await p.close();
  }
  // ---- #1076 (WCAG 4.1.2, 2.4.6, 1.3.1): the bracing keys say their place and state in words, in Inputs and in Look from
  {
    const p = await openPage(b, srv.url, { width: 1366, height: 900 }); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('#shellNav [data-sw="t:3"]').click()); await p.waitForTimeout(1200);
    const set = (top, bot, frame) => p.evaluate(([t, o, f]) => { Object.assign(__dbg.S.d3, { topPat: t, botPat: o, framePat: f, sec: 0 }); document.getElementById('tilt3d').dispatchEvent(new Event('change')); }, [top, bot, frame]);
    await set(['S'], ['X'], ['D', 'N']); await p.waitForTimeout(400);
    const row = sel => p.evaluate(s => { const e = document.querySelector(s), g = e.closest('[role="group"]') || e; return { role: g.getAttribute('role'), name: g.getAttribute('aria-label'), keys: [...e.querySelectorAll('button')].map(k => ({ n: k.getAttribute('aria-label'), t: k.title, s: k.textContent })) }; }, sel);
    const ok = (r, name, first) => r.role === 'group' && r.name === name && r.keys.length > 0 && r.keys[0].n === first;
    const words = r => r.keys.length > 0 && r.keys.every((k, i) => k.n === k.t && k.n !== k.s && new RegExp(`^(Panel|Station) ${i + 1}: (none|single|both|one diagonal|K-brace)`).test(k.n));
    const top = await row('#d3Top'), bot = await row('#d3Bot'), fr = await row('#d3Frames');
    check('#1076 Inputs: Top plane is a named group, its first key Panel 1: single', ok(top, 'Top plane', 'Panel 1: single'), JSON.stringify(top));
    check('#1076 Inputs: Bottom plane is a named group, its first key Panel 1: both', ok(bot, 'Bottom plane', 'Panel 1: both'), JSON.stringify(bot));
    check('#1076 Inputs: Cross-frames is a named group, and the picked station says it is shown in the end view', ok(fr, 'Cross-frames', 'Station 1: one diagonal, shown in the end view') && fr.keys.slice(1).every(k => !/end view/.test(k.n)), JSON.stringify(fr));
    check("#1076 Inputs: no key's name is only its symbol, and the tooltip says the same", [top, bot, fr].every(words));
    // #1101 (WCAG 1.3.1, 2.4.6): the small keys under a row set the whole row, so they are in its group; their words stay as on screen
    const small = await p.evaluate(() => [...document.querySelectorAll('.d3in [data-pre]')].map(e => { const g = e.closest('[role="group"]'); return `${g ? g.getAttribute('aria-label') : 'no group'}: ${e.getAttribute('aria-label') || e.textContent}`; }));
    check("#1101 Inputs: each of the ten small keys is in its own row's group", small.join('|') === ['Top plane: all single', 'Top plane: all X', 'Top plane: none', 'Bottom plane: all single', 'Bottom plane: all X', 'Bottom plane: none', 'Cross-frames: ends only', 'Cross-frames: every station', 'Cross-frames: every station X', 'Cross-frames: none'].join('|'), small.join(' | '));
    const groups = await p.evaluate(() => [...document.querySelectorAll('.d3in [role="group"]')].map(e => e.getAttribute('aria-label')).join('|'));
    check('#1101 Inputs: each row is one group, said once', groups === 'Top plane|Bottom plane|Cross-frames', groups);
    // Enter goes round the five states: the name follows, the focus stays on the key
    const sel = '#d3Frames [data-chip="framePat:0"]', seen = []; await p.evaluate(s => { for (let d = document.querySelector(s).closest('details'); d; d = d.parentElement.closest('details')) d.open = true; document.querySelector(s).focus(); }, sel);
    for (let i = 0; i < 5; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(300); seen.push(await p.evaluate(s => document.activeElement === document.querySelector(s) ? document.activeElement.getAttribute('aria-label') : 'focus lost', sel)); }
    check('#1076 Inputs: Enter changes the name each time and the focus stays on the key', seen.join('|') === ['one diagonal, the other way', 'both', 'K-brace', 'none', 'one diagonal'].map(w => `Station 1: ${w}, shown in the end view`).join('|'), seen.join(' | '));
    await p.evaluate(() => __look.set('end')); await p.waitForTimeout(300);
    const end = await row('#lookView [data-look-chips="frames"]');
    check('#1076 Look from End: the same names in a named group', ok(end, 'Cross-frames', 'Station 1: one diagonal, shown in the end view') && words(end), JSON.stringify(end));
    await p.evaluate(() => __look.set('top')); await p.waitForTimeout(300);
    const lt = await row('#lookView [data-look-chips="top"]'), lb = await row('#lookView [data-look-chips="bot"]');
    check('#1076 Look from Top: the same names in two named groups', ok(lt, 'Top plane', 'Panel 1: single') && ok(lb, 'Bottom plane', 'Panel 1: both') && words(lt) && words(lb), JSON.stringify([lt, lb]));
    check('#1076: no page errors', p.errs.length === 0, p.errs.slice(0, 3).join(' | '));
    await p.close();
  }
  // ---- #776 (UI-W8, UI-V7): an open pop-up is above every window: no point of the ⓘ box or the Look from list is covered by a window or a tab
  for (const [w, h] of [[1440, 900], [1366, 768], [1024, 600]]) for (const id of ['infoBox', 'lookMenu']) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(600);
    const tag = `#776 ${w}x${h} ${id}`, opener = id === 'infoBox' ? 'infoBtn' : 'lookBtn';
    if (id === 'lookMenu') { await p.evaluate(() => document.querySelector('#shellNav [data-sw="t:3"]').click()); await p.waitForTimeout(1200); }
    const open = async () => { await p.evaluate(o => { document.getElementById(o).focus(); if (o === 'infoBtn') document.getElementById(o).click(); }, opener); await p.waitForTimeout(200); };
    const look = () => p.evaluate(([i, o]) => { const e = document.getElementById(i), r = e.getBoundingClientRect(), by = {}; let cov = 0;
      for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) { const t = document.elementFromPoint(r.left + (x + .5) * r.width / 19, r.top + (y + .5) * r.height / 19); if (!t || !e.contains(t)) { cov++; const k = t ? t.id || t.className || t.tagName : 'off the page'; by[k] = (by[k] || 0) + 1; } }
      const q = document.getElementById(o).getBoundingClientRect(); return { hidden: e.hidden, w: Math.round(r.width), cov, by, dx: Math.round(q.right - r.right), dy: Math.round(i === 'infoBox' ? q.top - r.bottom : r.top - q.bottom) }; }, [id, opener]);
    await open(); const a = await look();
    check(`${tag}: open, 0 of 361 points are covered`, !a.hidden && a.w > 50 && a.cov === 0, JSON.stringify(a));
    check(`${tag}: it sits by its button (${a.dx}, ${a.dy} px)`, Math.abs(a.dx) <= 12 && a.dy >= 0 && a.dy <= 16, JSON.stringify(a));
    if (id === 'lookMenu') {   // QA on #777: a popover's own overflow:auto must not clip the items' focus ring (WCAG 2.4.7)
      await p.keyboard.press('ArrowDown');
      const f = await p.evaluate(() => ({ on: document.activeElement.dataset.look, ov: getComputedStyle(document.getElementById('lookMenu')).overflow }));
      check(`${tag}: ↓ focuses Side and the list doesn't clip its focus ring`, f.on === 'side' && f.ov === 'visible', JSON.stringify(f));
      await p.keyboard.press('Escape'); await open();
    } else {   // UI Designer on #777: a press inside the open box never closes it, on its plain text or dragged across it (UI-W8)
      const r = await p.evaluate(() => { const q = document.getElementById('infoBox').getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; });
      for (const [fx, fy] of [[.5, .5], [.1, .15], [.9, .85]]) { await p.mouse.click(r.x + r.w * fx, r.y + r.h * fy); await p.waitForTimeout(100); check(`${tag}: a click inside it (${fx}, ${fy}) leaves it open`, !(await look()).hidden); }
      await p.mouse.move(r.x + r.w * .2, r.y + r.h * .3); await p.mouse.down(); await p.mouse.move(r.x + r.w * .8, r.y + r.h * .7, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100);
      check(`${tag}: a drag inside it leaves it open`, !(await look()).hidden);
      await p.evaluate(() => document.getElementById('runSweep').click()); await p.waitForTimeout(100);   // as the start-up sweep does, 1.2 s after load
      check(`${tag}: the app's own click on Run sweep leaves it open`, !(await look()).hidden);
    }
    if (id === 'infoBox') for (const key of ['Tab', 'Shift+Tab']) {   // QA on #777: the open box never hides the control that has focus (WCAG 2.4.11)
      await p.evaluate(() => { document.getElementById('infoBox').hidden = true; document.activeElement.blur(); }); await open(); const was = !(await look()).hidden;
      // on to the next control that takes focus (Shift+Tab from ⓘ passes <body> first, with the box open or closed)
      for (let i = 0; i < 3; i++) { await p.keyboard.press(key); await p.waitForTimeout(100); if (await p.evaluate(() => document.activeElement !== document.body)) break; }
      const f = await p.evaluate(() => { const e = document.activeElement; return { on: e.id || e.getAttribute('aria-label') || e.tagName, moved: e.id !== 'infoBtn' && e !== document.body, hidden: document.getElementById('infoBox').hidden }; });
      check(`${tag}: ${key} from ⓘ to the next control closes the box`, was && f.moved && f.hidden, JSON.stringify(f));
      await p.evaluate(() => document.activeElement.blur()); if ((await look()).hidden) await open();
    }
    await p.setViewportSize({ width: w - 60, height: h - 20 }); await p.waitForTimeout(500);
    const z = await look(); check(`${tag}: after a resize it is still by its button and uncovered, if still open`, z.hidden || (z.cov === 0 && Math.abs(z.dx - a.dx) <= 1 && Math.abs(z.dy - a.dy) <= 1), JSON.stringify(z));
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    check(`${tag}: Esc closes it (UI-W8)`, await p.evaluate(i => { const e = document.getElementById(i); return e.hidden && e.getClientRects().length === 0; }, id));
    await p.evaluate(() => document.activeElement.blur()); await open();
    check(`${tag}: it opens again, uncovered`, await look().then(r => !r.hidden && r.cov === 0));
    await p.mouse.click(w / 2 - 30, 90); await p.waitForTimeout(150);
    check(`${tag}: a click outside closes it (UI-W8)`, await p.evaluate(i => document.getElementById(i).hidden, id));
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.slice(0, 3).join(' | '));
    await p.close();
  }
  // ---- #776 (UI-W8, UI-A21, UI-I8): the ✎ value editor is above every window too, and wholly inside the page; it can still be moved
  for (const [w, h] of [[1440, 900], [1366, 768], [1024, 600]]) for (const mode of ['2D', '3D']) {
    const p = await openPage(b, srv.url, { width: w, height: h }); await p.waitForTimeout(600);
    const tag = `#776 ${w}x${h} ✎ editor ${mode}`;
    if (mode === '3D') { await p.evaluate(() => document.querySelector('#shellNav [data-sw="t:3"]').click()); await p.waitForTimeout(1200); }
    const mid = sel => p.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.getBoundingClientRect().width > 0); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    const open = async key => { const at = await mid(`.dimlab[data-var="${key}"], .d3labs [data-var="${key}"]`); if (at) await p.mouse.click(...at); await p.waitForTimeout(200); };
    const look = (id = 'dimPop') => p.evaluate(i => { const e = document.getElementById(i), r = e.getBoundingClientRect(), by = {}; let cov = 0; if (e.hidden) return { hidden: true };
      for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) { const t = document.elementFromPoint(r.left + (x + .5) * r.width / 19, r.top + (y + .5) * r.height / 19); if (!t || !e.contains(t)) { cov++; const k = t ? t.id || t.className || t.tagName : 'off the page'; by[k] = (by[k] || 0) + 1; } }
      return { hidden: false, x: r.left, y: r.top, w: r.width, cov, by, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }, id);
    const grip = async (dx, dy) => { const [x, y] = await mid('#dpGrip'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(100); };
    for (const key of ['height', mode === '2D' ? 'curve' : 'tilt3d']) {
      await open(key); const a = await look();
      check(`${tag} ${key}: open, 0 of 361 points are covered`, !a.hidden && a.w > 50 && a.cov === 0, JSON.stringify(a));
      check(`${tag} ${key}: wholly inside the page`, a.inside === true, JSON.stringify(a));
      if (!a.hidden) await p.mouse.click(...await mid('#dpClose')); await p.waitForTimeout(100);
      check(`${tag} ${key}: a click on Done closes it`, !a.hidden && (await look()).hidden);
      if (!(await look()).hidden) await p.keyboard.press('Escape');
    }
    await open('height'); const a = await look(); await grip(-150, -40); const m = await look();
    check(`${tag}: its grip moves it with the pointer`, Math.abs(m.x - a.x + 150) <= 1 && Math.abs(m.y - a.y + 40) <= 1, JSON.stringify({ a, m }));
    await p.keyboard.press('Escape'); check(`${tag}: Esc closes it (UI-W8)`, (await look()).hidden);
    await open('height'); const o = await look();
    check(`${tag}: it opens again where it was left`, !o.hidden && Math.abs(o.x - m.x) <= 1 && Math.abs(o.y - m.y) <= 1, JSON.stringify({ m, o }));
    await grip(3000, 3000); const far = await look(); check(`${tag}: its grip can't take it out of the page`, far.inside === true && far.cov === 0, JSON.stringify(far));
    if (w === 1440) {
      await p.setViewportSize({ width: 1024, height: 600 }); await p.waitForTimeout(500); const z = await look();
      check(`${tag}: after the page gets smaller it is still wholly inside and uncovered`, z.inside === true && z.cov === 0, JSON.stringify(z));
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
      // a toast's button that has focus is never under it (UI-W8, WCAG 2.4.11): it moves aside. In 2D only: the same code places it in
      // 3D, where this browser draws so slowly that the toast is gone before the move ends
      if (mode === '2D') {
        await p.fill('#dpVal', '66'); await p.keyboard.press('Tab'); await p.waitForTimeout(100);
        // the toast can move while the editor is dragged (the starter sweep's own toast goes, or its words change), so aim again if it did
        let under = false, drops = 0;
        for (; drops < 4 && !under; drops++) {
          const t = await mid('.te-toast button'), g = await mid('#dimPop'); await grip(t[0] - g[0], t[1] - g[1]);
          under = await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#dimPop'), await mid('.te-toast button'));
        }
        await p.evaluate(() => document.querySelector('.te-toast button').focus()); await p.waitForTimeout(100);
        const f = await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { on: e.className, seen: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
        check(`${tag}: moved over a toast, it leaves the toast's button free once that has focus`, under && /te-toast/.test(f.on) && f.seen, JSON.stringify({ under, drops, f }));
      }
      // the ☰ menu opens above it, as before
      await p.evaluate(() => { __dbg.S.popPos = [0.1, 0.1]; }); await p.keyboard.press('Escape'); await open('height'); await p.mouse.click(...await mid('#dockBtn')); await p.waitForTimeout(200);
      const menu = await look('dockMenu'); check(`${tag}: the ☰ menu opens above it`, menu.cov === 0 && !(await look()).hidden, JSON.stringify(menu));
      await p.mouse.click(...await mid('#dockBtn')); await p.waitForTimeout(200); check(`${tag}: and it is back on top when the menu shuts`, (await look()).cov === 0);
    }
    // the keyboard: focus that moves on to a control outside it closes it, and stays where it went (UI-W8, WCAG 2.4.11)
    if (w === 1024) for (const [from, key] of [['dpClose', 'Tab'], ['dpVal', 'Shift+Tab']]) {
      if ((await look()).hidden) await open('height');
      await p.focus('#' + from); const was = !(await look()).hidden; let f = null;
      for (let i = 0; i < 8; i++) { await p.keyboard.press(key); await p.waitForTimeout(60);
        f = await p.evaluate(() => { const e = document.activeElement, d = document.getElementById('dimPop'); return { on: e.id || e.getAttribute('aria-label') || e.tagName, tag: e.matches('.d3lab'), moved: e !== document.body && !e.contains(d) && !d.contains(e), hidden: d.hidden }; }); if (f.moved) break; }
      check(`${tag}: ${key} on to a control outside it closes it, and focus stays there`, was && f.moved && f.hidden && (mode === '2D' || key === 'Tab' || f.tag), JSON.stringify(f));
    }
    // opened by the keyboard from a 3D ✎ tag, with no scripted focus after that: Tab and Shift+Tab get into it (WCAG 2.1.1, UI-W8). The 2D
    // tags can't take focus (#900)
    if (mode === '3D' && w !== 1440) for (const key of ['height', 'width3d', 'tilt3d', 'overlap', 'panels']) for (const press of ['Enter', 'Space']) {
      if (!(await look()).hidden) await p.keyboard.press('Escape');
      await p.focus(`.d3labs [data-var="${key}"]`); await p.keyboard.press(press); await p.waitForTimeout(100);
      const at = () => p.evaluate(() => { const e = document.activeElement, d = document.getElementById('dimPop'); return { on: e.id || e.dataset.var || e.dataset.pc || e.tagName, open: !d.hidden, inside: d.contains(e), ring: e.matches(':focus-visible') }; });
      const a = await at(); await p.keyboard.press('Tab'); await p.waitForTimeout(60); const t = await at();
      await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(60); const s = await at();
      check(`${tag} ${key}: ${press} on its tag, then Tab and Shift+Tab, stays inside the open editor`, a.open && a.on === 'dpVal' && a.ring && t.open && t.inside && t.on !== 'dpVal' && s.open && s.on === 'dpVal', JSON.stringify({ a, t, s }));
    }
    if ((await look()).hidden) await open('height');
    const out = await mid('#resCard'); if (out) await p.mouse.click(...out); await p.waitForTimeout(100);
    check(`${tag}: a click outside closes it (UI-W8)`, !!out && (await look()).hidden);
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.slice(0, 3).join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`\nlookfrom: ${check.results.length - bad.length}/${check.results.length} passed`);
process.exit(bad.length ? 1 : 0);
