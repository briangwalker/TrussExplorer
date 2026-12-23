// RMA-84 (board TE-B-1952; Brian D63.4, rule 3i): the restless toy, src/toyrestless.js (TrussToyRestless).
// Runs with a short test-only idle (&toyms=600), never shipped as a setting.
// (1) Without ?toy=restless: no #toyRestless element, no event listener, no timer (a wrapper installed before load records where each
//     addEventListener / setInterval / setTimeout call came from; a call whose stack runs through the toy's own <script> lines is the
//     toy's). With the flag the same wrapper does see the toy's listeners and timer, so the count of 0 can't pass by being blind.
// (2) With the flag, light and dark: the panel and its labels; a moment changes exactly one of the four inputs to a legal value and
//     the results update (a new res).
// (3) An input the person set (a trusted change) is never changed again; after 3 trusted input changes it stops, with the reason.
// (4) After 5 counted menu or window opens (☰, a section's summary) it stops, with the reason; clicks in the panel never count.
// (5) In Analysis nothing changes under each of the three choices; 'stop for good' stops; 'pause' starts again on return to Truss.
// (6) Start again zeroes the counts, forgets the person's inputs and keeps the settings. No moment while a pop-up is open.
// (7) Reduced motion: no transform on the drawing, the inputs still change. No page errors anywhere.
// (8) QA's MUST on #770 (WCAG 2.4.11): at 1440 x 900 and 1366 x 768 no visible control you can Tab to (nor a ✎ label in the
//     drawing, which takes a click) is under the panel, open or folded, and after moments; Run sweep is the element at its own
//     centre; focus on a control under the panel moves the panel off it. Fold is a button with aria-expanded.
//     The same in Truss 3D, Analysis 2D and Analysis 3D, where the picture's canvas fills the stage: the panel is open there and
//     Unfold opens it (QA's second MUST). At 1024 x 600 Unfold opens it even with no free spot, and focus on a control it then
//     covers folds it. A look for a spot that changes nothing writes nothing. Folded, Stop now, the counts and the reason still show. Folding by itself never drops focus to <body>.
// (9) QA's SHOULDs on #770: Stop now stops for good at once (WCAG 2.2.2); the role=status line is written only when its text changes.
import fs from 'fs';
import path from 'path';
import { serve, browser, checker, waitRows, ROOT } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const MS = 600;

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').split('\n');
const first = html.findIndex(l => l.includes('===== RESTLESS TOY (RMA-84')) + 1;
let last = first; while (last < html.length && !html[last - 1].includes('})(typeof window')) last++;
check('the toy is in the built page as its own lines', first > 0 && last > first, `lines ${first}-${last}`);

// a frame from <anonymous> is Playwright's own injected script: its line numbers can fall inside the toy's range, so it never counts
const WRAP = ([lo, hi]) => {
  window.__toyAdds = 0; window.__toyTimers = 0;
  const mine = () => String(new Error().stack || '').split('\n').slice(2)
    .some(f => { const m = !f.includes('<anonymous>') && /:(\d+):\d+\)?\s*$/.exec(f); return m && +m[1] >= lo && +m[1] <= hi; });
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (...a) { if (mine()) window.__toyAdds++; return add.apply(this, a); };
  for (const k of ['setInterval', 'setTimeout', 'requestAnimationFrame']) {
    const f = window[k]; window[k] = function (...a) { if (mine()) window.__toyTimers++; return f.apply(this, a); };
  }
};
async function open(q, opt = {}) {
  const p = await b.newPage({ viewport: opt.vp || { width: 1440, height: 900 }, colorScheme: opt.dark ? 'dark' : 'light', reducedMotion: opt.reduce ? 'reduce' : 'no-preference' });
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.addInitScript(WRAP, [first, last]);
  await p.goto(srv.url + q, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
  await waitRows(p);
  await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  return p;
}
const st = p => p.evaluate(() => TrussToyRestless.state());
const ins = p => p.evaluate(() => ({ height: __dbg.S.height, panels: __dbg.S.panels, topShape: __dbg.S.topShape, bottom: __dbg.S.bottom }));
const changes = p => st(p).then(s => s.changes);
// wait until the toy has made n more changes (or the time runs out)
async function moreChanges(p, n, ms = 20 * MS + 8000) { const c0 = await changes(p); try { await p.waitForFunction(([c, n]) => TrussToyRestless.state().changes >= c + n, [c0, n], { timeout: ms }); return true; } catch (e) { return false; } }
// what is under the panel now: visible focusable controls (tabIndex >= 0) and the drawing's ✎ labels, outside the panel
const under = p => p.evaluate(() => {
  const box = document.getElementById('toyRestless'), a = box.getBoundingClientRect();
  const SEL = 'a[href], button, input, select, textarea, summary, [tabindex], #draw .dimlab';
  // the main picture's own canvas is under everything by design (named here, so a new covering canvas shows up as a failure)
  return [...document.querySelectorAll(SEL)].filter(e => !box.contains(e) && !e.matches('#c3d, #tradeCanvas, #c3Canvas') && !e.disabled && (e.tabIndex >= 0 || e.matches('#draw .dimlab')) && !e.closest('[hidden]'))
    .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top; })
    .map(e => e.id || e.getAttribute('class') || e.tagName);
});
// the same, once the panel has had its look (every 250 ms): a moment can move a ✎ label under it just as the test looks (red once
// on CI). A panel that stays over a control for 700 ms still fails.
async function clear(p) { let u; for (let i = 0; i < 8; i++) { u = await under(p); if (!u.length) return u; await p.waitForTimeout(100); } return u; }
const runFree = p => p.evaluate(() => { const r = document.getElementById('runSweep').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('#runSweep'); });
const VIEWS = [['Truss 2D', 't:2'], ['Truss 3D', 't:3'], ['Analysis 2D', 'a:2'], ['Analysis 3D', 'a:3']];
// go to a view by the top bar's own switch (called from the page, so it isn't a click the toy counts)
async function view(p, sw) { await p.evaluate(sw => document.querySelector(`[data-sw="${sw}"]`).click(), sw); await p.waitForTimeout(900); }
const panel = p => p.evaluate(() => {
  const vis = id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), t = r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === e || e.contains(t)); };
  const f = document.getElementById('toyRestlessFold');
  return { exp: f.getAttribute('aria-expanded'), name: f.textContent, body: document.getElementById('toyRestlessBody').offsetParent !== null, stop: vis('toyRestlessStop'), again: vis('toyRestlessAgain'),
    radio: vis('toyRestlessN1') && !!document.querySelector('#toyRestless input[type=radio]').offsetParent, counts: vis('toyRestlessCounts'), why: vis('toyRestlessWhy'), focus: document.activeElement && (document.activeElement.id || document.activeElement.tagName), st: TrussToyRestless.state() };
});
const isOpen = w => w.exp === 'true' && w.name === 'Fold' && w.body && w.stop && w.again && w.radio && w.counts && w.why && !w.st.folded;
const isBar = w => w.exp === 'false' && w.name === 'Unfold' && !w.body && w.stop && w.counts && w.why && w.st.folded;
const legal = (k, v) => k === 'height' ? Number.isInteger(v) && v >= 10 && v <= 120 : k === 'panels' ? Number.isInteger(v) && v >= 2 && v <= 12 : ['flat', 'parabola', 'arc', 'catenary'].includes(v);

try {
  // ---- (1) without the flag
  const off = await open('');
  await off.waitForTimeout(1500);
  const o = await off.evaluate(() => ({ el: !!document.getElementById('toyRestless'), adds: window.__toyAdds, timers: window.__toyTimers, g: typeof TrussToyRestless, on: TrussToyRestless.on, s: TrussToyRestless.state() }));
  check('no flag: no #toyRestless element', !o.el);
  check('no flag: the toy adds no event listener and starts no timer', o.adds === 0 && o.timers === 0 && !o.s.running, `listeners ${o.adds}, timers ${o.timers}`);
  check('no flag: TrussToyRestless is there and says it is off', o.g === 'object' && o.on === false);
  check('no flag: no page errors', off.errs.length === 0, off.errs.join(' | '));
  await off.close();

  // ---- (2) with the flag, light and dark: the panel, and a moment
  for (const dark of [false, true]) {
    const tag = dark ? 'dark' : 'light';
    const p = await open(`?toy=restless&toyms=${MS}`, { dark });
    const w = await p.evaluate(() => {
      const lab = id => { const i = document.getElementById(id); return i && i.labels && i.labels[0] ? i.labels[0].textContent.trim() : ''; };
      const box = document.getElementById('toyRestless'), bx = box.getBoundingClientRect();
      const ts = document.getElementById('toySearch');
      return { el: !!box, adds: window.__toyAdds, timers: window.__toyTimers, n1: lab('toyRestlessN1'), n2: lab('toyRestlessN2'),
        v1: document.getElementById('toyRestlessN1').value, v2: document.getElementById('toyRestlessN2').value,
        legend: (box.querySelector('legend') || {}).textContent, radios: [...box.querySelectorAll('input[type=radio]')].map(r => r.value + (r.checked ? '*' : '')),
        again: (document.getElementById('toyRestlessAgain') || {}).textContent, says: box.textContent.includes('It changes your current bridge'),
        ts: !!ts, keys: Object.keys(localStorage).filter(k => /toy|restless/i.test(k)) };
    });
    check(`${tag}: the panel is there with its labelled fields (3 and 5), the Analysis choices and Start again`, w.el && /inputs you set/.test(w.n1) && /menus or windows/.test(w.n2)
      && w.v1 === '3' && w.v2 === '5' && w.legend === 'In Analysis:' && w.radios.join() === 'keep*,pause,stop' && w.again === 'Start again' && w.says, JSON.stringify(w));
    check(`${tag}: the wrapper sees the toy's listeners and timer (so the no-flag 0 is real)`, w.adds > 0 && w.timers > 0, `listeners ${w.adds}, timers ${w.timers}`);
    const a = await ins(p), r0 = await p.evaluate(() => { window.__r0 = __dbg.res; return true; });
    const s0 = await st(p);
    const got = await moreChanges(p, 1);
    const s1 = await st(p), bb = await ins(p);
    const diff = Object.keys(a).filter(k => a[k] !== bb[k]);
    const resNew = await p.evaluate(() => __dbg.res !== window.__r0);
    check(`${tag}: a moment changes exactly one input, to a legal value, through the control`, got && r0 && diff.length === 1 && diff[0] === s1.last[0] && legal(diff[0], bb[diff[0]]) && bb[diff[0]] === s1.last[2],
      JSON.stringify({ got, a, bb, last: s1.last, c0: s0.changes, c1: s1.changes }));
    check(`${tag}: the results update after the change`, resNew);
    check(`${tag}: a note says what it did`, await p.evaluate(() => document.getElementById('toyRestlessNote').textContent.length > 0));
    check(`${tag}: no storage key of the toy's own`, w.keys.length === 0 && (await p.evaluate(() => Object.keys(localStorage).filter(k => /toy|restless/i.test(k)).length)) === 0);
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    if (dark) { await p.close(); continue; }

    // the wiggle is an inline transform on #draw, and it is taken off again
    await p.evaluate(() => { window.__tf = 0; new MutationObserver(() => { if (document.getElementById('draw').style.transform) window.__tf++; }).observe(document.getElementById('draw'), { attributes: true, attributeFilter: ['style'] }); });
    await moreChanges(p, 2);   // 2: the first may come from a wiggle that was already over when the watch began
    check('a moment wiggles #draw by an inline transform, then takes it off', (await p.evaluate(() => window.__tf)) > 0 && (await p.evaluate(() => document.getElementById('draw').style.transform)) === '');

    // ---- (3) the person's input is theirs; 3 inputs stop it
    await p.fill('#height', '64'); await p.keyboard.press('Tab');
    let s = await st(p);
    check('a trusted change on #height marks height as the person\'s and counts 1', s.mine.includes('height') && s.inputs === 1 && !s.stopped, JSON.stringify(s));
    await moreChanges(p, 4);
    check('the toy never changes the height the person set (4 more changes)', (await ins(p)).height === 64, JSON.stringify(await st(p)));
    await p.fill('#ratio', '1.2'); await p.keyboard.press('Tab');
    const btn = await p.evaluate(() => { const b = [...document.querySelectorAll('#bottom button')].find(x => x.getAttribute('aria-pressed') !== 'true'); return b.dataset.v; });
    await p.click(`#bottom button[data-v="${btn}"]`);
    s = await st(p);
    check('after 3 trusted input changes it stops, with the reason', s.inputs === 3 && s.stopped === 'you set 3 inputs' && s.mine.includes('bottom'), JSON.stringify(s));
    check('the panel shows the reason in words', /Stopped for good: you set 3 inputs/.test(await p.textContent('#toyRestlessWhy')));
    const c3 = s.changes; await p.waitForTimeout(MS * 5);
    check('once stopped, nothing changes', (await st(p)).changes === c3);

    // ---- (6) Start again keeps the settings
    await p.fill('#toyRestlessN2', '4'); await p.keyboard.press('Tab');
    await p.click('#toyRestlessAgain');
    s = await st(p);
    check('Start again zeroes the counts, forgets the person\'s inputs and keeps the settings', s.inputs === 0 && s.menus === 0 && s.mine.length === 0 && !s.stopped && s.maxMenus === 4 && s.maxInputs === 3, JSON.stringify(s));
    check('clicks and typing in the panel never count', s.inputs === 0 && s.menus === 0);
    check('Start again: moments come again', await moreChanges(p, 1));
    await p.fill('#toyRestlessN2', '5'); await p.keyboard.press('Tab');

    // ---- no moment while a pop-up is open
    await p.evaluate(() => { document.getElementById('saveModal').hidden = false; });
    let c = await changes(p); await p.waitForTimeout(MS * 5);
    check('no moment while a pop-up is open', (await changes(p)) === c);
    await p.evaluate(() => { document.getElementById('saveModal').hidden = true; });

    // ---- (4) 5 menus or windows stop it
    await p.click('#toyRestlessAgain');
    for (let i = 0; i < 4; i++) { await p.click('#dockBtn'); await p.waitForTimeout(120); }
    s = await st(p);
    check('☰ opens and closes count (4 of 5), not stopped yet', s.menus === 4 && !s.stopped, JSON.stringify(s));
    await p.click('#g-loads > summary'); await p.waitForTimeout(100);
    s = await st(p);
    check('a section\'s summary counts; at 5 it stops, with the reason', s.menus === 5 && s.stopped === 'you opened 5 menus or windows', JSON.stringify(s));
    await p.click('#g-loads > summary');   // open Load again for the rest
    await p.click('#toyRestlessAgain');

    // ---- (5) Analysis, under each choice
    for (const how of ['keep', 'pause', 'stop']) {
      await p.click(`#toyRestless input[value="${how}"]`); await p.click('#toyRestlessAgain');
      await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(300);
      const before = await ins(p), m0 = await st(p);
      await p.waitForTimeout(MS * 6);
      const after = await ins(p), m1 = await st(p);
      check(`Analysis, '${how}': no input changes`, JSON.stringify(before) === JSON.stringify(after) && m1.changes === m0.changes, JSON.stringify({ before, after }));
      if (how === 'keep') {
        const pip = await p.evaluate(() => { const w = document.getElementById('win-pip'); return !!w && !w.hidden && w.dataset.state === 'W'; });
        check('Analysis, \'keep\': it keeps wiggling (in the PIP\'s bridge picture when the PIP shows it)', m1.moments > m0.moments && (!pip || m1.pipWiggles > m0.pipWiggles), JSON.stringify({ pip, m0: m0.moments, m1: m1.moments, w0: m0.pipWiggles, w1: m1.pipWiggles }));
      }
      if (how === 'pause') check('Analysis, \'pause\': paused, no moments', m1.paused && m1.moments === m0.moments, JSON.stringify(m1));
      if (how === 'stop') check('Analysis, \'stop for good\': stopped, with the reason', m1.stopped === 'you went to Analysis', JSON.stringify(m1));
      await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(300);
      if (how === 'pause') check('Analysis, \'pause\': back on Truss it goes on', await moreChanges(p, 1));
      if (how === 'stop') { const c = await changes(p); await p.waitForTimeout(MS * 5); check('Analysis, \'stop for good\': back on Truss it stays stopped', (await changes(p)) === c && !!(await st(p)).stopped); }
    }
    check('no page errors (light, all steps)', p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }

  // ---- (8) where the panel sits (QA's MUST on #770), and (9) Stop now and the quiet status line
  for (const vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    const tag = `${vp.width} x ${vp.height}`;
    const p = await open(`?toy=restless&toyms=${MS}`, { vp });
    await p.waitForTimeout(600);   // the panel looks again every 250 ms while the page settles
    let u = await clear(p);
    check(`${tag}: no control is under the open panel`, u.length === 0, u.join(', '));
    check(`${tag}: Run sweep is the element at its own centre`, await runFree(p));
    await p.evaluate(() => { window.__why = 0; new MutationObserver(() => window.__why++).observe(document.getElementById('toyRestlessWhy'), { childList: true, characterData: true, subtree: true }); });
    const got = await moreChanges(p, 2); await p.waitForTimeout(600);   // the panel looks again every 250 ms
    u = await clear(p);
    check(`${tag}: after two moments, still no control under the panel`, got && u.length === 0, u.join(', '));
    check(`${tag}: the status line isn't rewritten when its text stays the same`, (await p.evaluate(() => window.__why)) === 0, String(await p.evaluate(() => window.__why)));
    // Fold
    const f0 = await p.evaluate(() => { const b = document.getElementById('toyRestlessFold'); return { tag: b.tagName, exp: b.getAttribute('aria-expanded'), ctl: b.getAttribute('aria-controls'), name: b.textContent }; });
    await p.click('#toyRestlessFold');
    const f1 = await p.evaluate(() => ({ exp: document.getElementById('toyRestlessFold').getAttribute('aria-expanded'), hid: document.getElementById('toyRestlessBody').offsetParent === null,
      h: document.getElementById('toyRestless').offsetHeight, focus: document.activeElement && document.activeElement.id, st: TrussToyRestless.state().folded }));
    u = await clear(p);
    check(`${tag}: Fold is a button with aria-expanded; it folds the panel to its short bar and keeps focus`, f0.tag === 'BUTTON' && f0.exp === 'true' && f0.ctl === 'toyRestlessBody' && f1.exp === 'false' && f1.hid && f1.h < 110 && f1.focus === 'toyRestlessFold' && f1.st, JSON.stringify({ f0, f1 }));
    check(`${tag}: no control is under the folded panel`, u.length === 0, u.join(', '));
    await p.click('#toyRestlessFold');
    u = await clear(p);
    check(`${tag}: Unfold opens it again, over no control`, (await p.evaluate(() => document.getElementById('toyRestlessFold').getAttribute('aria-expanded'))) === 'true' && u.length === 0, u.join(', '));
    // focus on a control under the panel moves the panel off it
    await p.evaluate(() => { const r = document.getElementById('runSweep').getBoundingClientRect(), b = document.getElementById('toyRestless'); b.style.left = Math.round(r.left) + 'px'; b.style.top = Math.round(r.top - 20) + 'px'; });
    await p.focus('#runSweep');
    check(`${tag}: focus on a control under the panel moves the panel off it`, (await runFree(p)) && (await clear(p)).length === 0, (await clear(p)).join(', '));
    // Stop now
    await p.click('#toyRestlessStop');
    let s = await st(p);
    const dis = await p.evaluate(() => document.getElementById('toyRestlessStop').disabled), foc = await p.evaluate(() => document.activeElement && document.activeElement.id);
    check(`${tag}: Stop now stops for good at once, with the reason, is then disabled, and focus goes on to Start again`, s.stopped === 'you pressed Stop now' && dis && foc === 'toyRestlessAgain' && /Stopped for good: you pressed Stop now/.test(await p.textContent('#toyRestlessWhy')), JSON.stringify(s));
    const c = s.changes; await p.waitForTimeout(MS * 5);
    check(`${tag}: after Stop now nothing changes`, (await st(p)).changes === c);
    await p.click('#toyRestlessAgain');
    check(`${tag}: Start again after Stop now: moments come again`, !(await p.evaluate(() => document.getElementById('toyRestlessStop').disabled)) && await moreChanges(p, 1));
    // every view: in the last three the picture's canvas fills the stage (QA's second MUST on #770)
    // on a quiet page with the starting bridge: a bridge the toy has made (2 panels, say) can put its 3D labels in the only gap, and
    // then folding is right (the 800 x 420 checks cover that case)
    const q = await open('?toy=restless&toyms=60000', { vp });
    for (const [name, sw] of VIEWS) {
      const t = `${tag}, ${name}`;
      await view(q, sw);
      let w = await panel(q); u = await clear(q);
      check(`${t}: the panel is open and all of it can be reached, over no control`, isOpen(w) && u.length === 0, JSON.stringify({ u, w }));
      await q.click('#toyRestlessFold'); await q.waitForTimeout(400);
      w = await panel(q); u = await clear(q);
      check(`${t}: folded, it stays folded and still shows Stop now, the counts and the reason, over no control`, isBar(w) && u.length === 0, JSON.stringify({ u, w }));
      await q.focus('#toyRestlessFold'); await q.keyboard.press('Enter'); await q.waitForTimeout(400);
      w = await panel(q); u = await clear(q);
      check(`${t}: Unfold by keyboard opens it, and it stays open, over no control`, isOpen(w) && w.focus === 'toyRestlessFold' && u.length === 0, JSON.stringify({ u, w }));
      await q.evaluate(() => { const r = document.getElementById('runSweep').getBoundingClientRect(), b = document.getElementById('toyRestless'); b.style.left = Math.round(r.left) + 'px'; b.style.top = Math.round(r.top - 20) + 'px'; });
      await q.focus('#runSweep');
      check(`${t}: focus on Run sweep under the panel moves the panel off it`, (await runFree(q)) && (await clear(q)).length === 0, (await clear(q)).join(', '));
    }
    check(`${tag}, every view: no page errors`, q.errs.length === 0, q.errs.join(' | '));
    await q.close();
    await p.click('#toyRestlessAgain'); await view(p, 't:3');
    check(`${tag}, Truss 3D: the toy still changes the bridge`, await moreChanges(p, 1));
    await p.click('#toyRestlessStop');
    const c2 = await changes(p); await p.waitForTimeout(MS * 5);
    check(`${tag}, Truss 3D: Stop now stops it`, (await changes(p)) === c2 && (await st(p)).stopped === 'you pressed Stop now');
    check(`${tag}: no page errors`, p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }

  // ---- (8) a cramped window: Unfold always opens it; folding by itself keeps focus
  {
    const p = await open('?toy=restless&toyms=60000', { vp: { width: 1024, height: 600 } });
    for (const [name, sw] of VIEWS) {
      const t = `1024 x 600, ${name}`;
      await view(p, sw);
      if (!(await st(p)).folded) await p.click('#toyRestlessFold');
      await p.waitForTimeout(400);
      let w = await panel(p); const u = await clear(p);
      check(`${t}: folded, Stop now, the counts and the reason show, over no control`, isBar(w) && u.length === 0, JSON.stringify({ u, w }));
      await p.click('#toyRestlessFold'); await p.waitForTimeout(700);
      w = await panel(p);
      check(`${t}: Unfold opens it and it stays open`, isOpen(w), JSON.stringify(w));
    }
    // 800 x 420 has no room for the open panel anywhere, whatever the fonts
    await p.setViewportSize({ width: 800, height: 420 }); await view(p, 't:2');
    // folded by itself, and nothing changing: no write at all to the panel (the Architecture Lead's MUST on #770)
    if (!(await st(p)).folded) await p.click('#toyRestlessFold');
    const writes = async () => { await p.evaluate(() => { window.__wr = 0; window.__mo = new MutationObserver(l => { window.__wr += l.length; }); window.__mo.observe(document.getElementById('toyRestless'), { attributes: true, childList: true, characterData: true, subtree: true }); });
      await p.waitForTimeout(2000); return p.evaluate(() => { window.__mo.disconnect(); return window.__wr; }); };
    check('800 x 420: folded, no write to the panel in 2 s when nothing changes', (await writes()) === 0, String(await p.evaluate(() => window.__wr)));
    await p.click('#toyRestlessFold'); await p.waitForTimeout(700);
    check('800 x 420: Unfold opens it with no free spot, and it stays open', (await st(p)).asked && !(await st(p)).folded, JSON.stringify(await st(p)));
    check('800 x 420: open on request, no write to the panel in 2 s when nothing changes', (await writes()) === 0, String(await p.evaluate(() => window.__wr)));
    // put it over ☰, then focus ☰: it must not stay covered
    await p.evaluate(() => { const b = document.getElementById('toyRestless'); b.style.left = '0px'; b.style.top = '0px'; });
    await p.focus('#dockBtn');
    check('800 x 420: focus on a control it covers uncovers that control', await p.evaluate(() => { const e = document.getElementById('dockBtn'), r = e.getBoundingClientRect(), a = document.getElementById('toyRestless').getBoundingClientRect();
      return document.activeElement === e && r.width > 0 && !(a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top); }), JSON.stringify(await st(p)));
    check('800 x 420: folded by itself, no write to the panel in 2 s when nothing changes', (await st(p)).autoFolded && (await writes()) === 0, String(await p.evaluate(() => window.__wr)));
    await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(900);
    check('back at 1440 x 900 it opens again by itself', isOpen(await panel(p)), JSON.stringify(await panel(p)));
    await p.focus('#toyRestlessN1');
    await p.setViewportSize({ width: 800, height: 420 }); await p.waitForTimeout(900);
    const w = await panel(p);
    check('800 x 420: it folds by itself with focus inside, and focus goes to the Fold button', isBar(w) && w.focus === 'toyRestlessFold', JSON.stringify(w));
    await p.click('#toyRestlessStop');
    check('Stop now on the folded bar stops it, and focus goes to Unfold', (await st(p)).stopped === 'you pressed Stop now' && (await panel(p)).focus === 'toyRestlessFold');
    check('cramped window: no page errors', p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }

  // ---- (9) UIE-25: the panel's text grows while it sits at the bottom of the page: it is back inside the window within a second
  {
    const p = await open('?toy=restless&toyms=60000', { vp: { width: 1440, height: 900 } });
    const r = await p.evaluate(async () => {
      const b = document.getElementById('toyRestless'), end = () => Math.round(b.getBoundingClientRect().bottom);
      b.style.top = (innerHeight - b.offsetHeight - 8) + 'px'; b.style.bottom = 'auto'; const before = end();
      document.getElementById('toyRestlessNote').textContent = 'A longer note than usual. '.repeat(8); const grown = end();
      await new Promise(f => setTimeout(f, 1000)); return { before, grown, after: end(), vh: innerHeight };
    });
    check('the panel, grown past the bottom of the page, is back inside the window within a second', r.before <= r.vh && r.grown > r.vh && r.after <= r.vh, JSON.stringify(r));
    check('grown panel: no page errors', p.errs.length === 0, p.errs.join(' | ')); await p.close();
  }

  // ---- (7) reduced motion
  const rm = await open(`?toy=restless&toyms=${MS}`, { reduce: true });
  await rm.evaluate(() => { window.__tf = 0; new MutationObserver(() => { if (document.getElementById('draw').style.transform) window.__tf++; }).observe(document.getElementById('draw'), { attributes: true, attributeFilter: ['style'] }); });
  const gotRm = await moreChanges(rm, 2);
  check('reduced motion: no transform on the drawing, and the inputs still change', gotRm && (await rm.evaluate(() => window.__tf)) === 0);
  check('reduced motion: no page errors', rm.errs.length === 0, rm.errs.join(' | '));
  await rm.close();
} catch (e) { check('toyrestless.mjs ran to the end', false, String(e && e.stack || e)); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} restless toy checks pass`);
process.exit(bad.length ? 1 : 0);
