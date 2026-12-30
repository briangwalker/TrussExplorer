// BPD-36 (#620 part 1, TE-B-1232; UI-H2, UI-W10, UI-A10, UI-A11): a click on a Trade-off chart dot is a load request on the PIP preview
// channel (TrussPreview.load, src/preview.js); the app's one load listener (app/96-undo-toasts.js) puts the design on screen through the
// existing load path and shows 'Loaded design … · Undo'; Undo puts back the bridge from before the click. A 'preview' message on the
// channel changes nothing in the main view and writes no storage (the PIP draws it: list A part 2).
// Part 1b (TE-B-1284): hovering a dot, or the keyboard on a dot (UI-K3), sends TrussPreview.preview({ tr, res, S }, 'chart'), built
// from a copy of the settings (rowSettings / designFor, 60-sweep.js): S, tr/res and storage stay as they are; off the dots it clears.
// The preview equals the load: the same member count and capacity as clicking that dot. (The PIP's dashed NOT LOADED drawing is
// tested in pip.mjs, UIE-19.)
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const toast = p => p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden ? { text: t.textContent, undo: !!t.querySelector('[data-undo]') } : null; });
// where the keyboard's ring is, whether all of it is seen (the chart is the top thing at its centre and four edges), whether the
// details box keeps clear of it, and its pixels along the four axes (the ring is centred on a pixel's centre, so these are whole
// pixels): the 3 px --te-focus band (r 8, 9, 10), the ground-coloured halos inside (r 7) and outside (r 11), and the contrast between
// them (UI-K4, WCAG 1.4.11, 2.4.11)
const ringAt = p => p.evaluate(() => {
  const cv = document.getElementById('tradeCanvas'), k = (cv.dataset.kbDot || '').split(',').map(Number); if (k.length !== 2 || !k.every(Number.isFinite)) return null;
  const r = cv.getBoundingClientRect(), e = 12, tip = document.getElementById('tradeTip'), t = tip.getBoundingClientRect();
  const seen = [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]].every(([dx, dy]) => document.elementFromPoint(r.left + k[0] + dx, r.top + k[1] + dy) === cv);
  const tipOver = !tip.hidden && t.left < r.left + k[0] + e && t.right > r.left + k[0] - e && t.top < r.top + k[1] + e && t.bottom > r.top + k[1] - e;
  const dpr = cv.width / cv.clientWidth, ctx = cv.getContext('2d');
  const px = (rad, a) => { const d = ctx.getImageData(Math.floor((k[0] + Math.round(rad * Math.cos(a))) * dpr), Math.floor((k[1] + Math.round(rad * Math.sin(a))) * dpr), 1, 1).data; return [d[0], d[1], d[2]]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  let minCr = Infinity, wide = true;
  for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    const f = px(9, a), hin = px(7, a), hout = px(11, a), d2 = (c, o) => c.reduce((t, v, i) => t + (v - o[i]) ** 2, 0);
    // the band's width on the pixels: how many of r 6 to 13 are nearer the focus colour than the ground (at least half covered)
    const band = [6, 7, 8, 9, 10, 11, 12, 13].filter(r => { const c = px(r, a); return d2(c, f) < d2(c, hout); }).length;
    if (band < 3) wide = false;
    minCr = Math.min(minCr, cr(f, hin), cr(f, hout));
  }
  return { seen, tipOver, minCr: +minCr.toFixed(2), wide, label: cv.getAttribute('aria-label').slice(43, 70) };
});
async function kbWalk(p, at) {
  await p.focus('#tradeCanvas');
  const bad = [];
  for (const k of ['Home', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'End', 'ArrowLeft']) {
    await p.keyboard.press(k); await p.waitForTimeout(80);
    const r = await ringAt(p); if (!r || !r.seen || r.tipOver) bad.push({ k, r });
  }
  check(`UI-K3 at ${at}: Home, End and the arrows land only on dots that are seen, and the details box never covers the ring (QA MUST 1)`, bad.length === 0, JSON.stringify(bad.slice(0, 2)));
  const low = [];
  for (const t of await p.evaluate(() => __shell.themes.filter(t => !t.file).map(t => t.id))) {
    await p.evaluate(id => __shell.previewTheme(id), t); await p.waitForTimeout(120);
    await p.keyboard.press('Home'); await p.waitForTimeout(80);
    const r = await ringAt(p); if (!r || !r.wide || !(r.minCr >= 3)) low.push({ t, r });
  }
  await p.evaluate(() => __shell.applyTheme(__dbg.S.shell && __dbg.S.shell.theme || 'wireframe', { save: false }));
  check(`UI-K4 at ${at}: in every theme the ring is a 3 px --te-focus band with ground-coloured halos, at least 3:1 on both sides (QA MUST 2, UI Designer MUST 2)`, low.length === 0, JSON.stringify(low.slice(0, 3)));
  await p.keyboard.press('Escape'); await p.evaluate(() => document.getElementById('tradeCanvas').blur()); await p.waitForTimeout(100);
}
const toastClear = p => p.evaluate(() => {
  const t = document.querySelector('.te-toast:not([hidden])'); if (!t) return [false, 'no toast'];
  const a = t.getBoundingClientRect(), hit = n => { const c = n.getBoundingClientRect(); return c.width > 0 && a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top; };
  const notes = [...document.querySelectorAll('#stage .chartstate')].filter(n => n.getClientRects().length), over = notes.filter(hit).length;
  const btn = notes.map(n => n.querySelector('.cs-run')).find(Boolean); let press = true;
  if (btn) { const c = btn.getBoundingClientRect(), e = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); press = !!e && (e === btn || btn.contains(e)); }
  return [notes.length > 0 && over === 0 && press, JSON.stringify({ notes: notes.length, over, press, toast: [a.left, a.top, a.width].map(Math.round) })];
});
// loading one of the sweep's own dots no longer makes the chart out of date (UI-S5), so the two toast checks below first change a real
// input (the book length, not swept) without repainting: the load's own repaint then draws the note after the toast, as it did before
const quietChange = p => p.evaluate(() => { __dbg.S.bookLen = +__dbg.S.bookLen + 10; });
// RMA-103 (TE-B-2105): 15 s after the last change the page keeps its own copy of the bridge ('after your changes', updateAll() in
// 20-inputs.js). On a slow start that copy could land between a storage check's two looks and read as a write by the preview. So the
// pages that compare storage make it after 200 ms instead, long before the first look. The timer is found by its text, any other
// 15000 ms timer stays as it is, and copyMade() goes red if the app's text changes. The checks still compare the whole storage.
const copySoon = () => {
  const real = window.setTimeout; window.__copy = { set: 0, ran: 0 };
  window.setTimeout = function (f, ms, ...a) {
    if (ms !== 15000 || typeof f !== 'function' || !/after your changes/.test(String(f))) return real.call(window, f, ms, ...a);
    const n = ++window.__copy.set; return real.call(window, () => { try { f(...a); } finally { window.__copy.ran = n; } }, 200);
  };
};
const bCopySoon = { newPage: async o => { const p = await b.newPage(o); await p.addInitScript(copySoon); return p; } };
// the timer was found, and the copy for the newest change is already made
const copyMade = p => p.evaluate(() => [window.__copy.set > 0 && window.__copy.ran === window.__copy.set, JSON.stringify(window.__copy)]);
const key = p => p.evaluate(() => JSON.stringify({ family: __dbg.S.family, panels: +__dbg.S.panels, height: +__dbg.S.height, ratio: +__dbg.S.ratio, curve: +__dbg.S.curve }));
try {
  const p = await openPage(bCopySoon, srv.url, { width: 1366, height: 900 });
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
    check('the page\'s own timed copy of the bridge was found and is made before the first look at the storage (RMA-103)', ...(await copyMade(p)));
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

  // ---------- part 1b: hover and keyboard previews (UI-H1, UI-K3, UI-A10, UI-A11) ----------
  // back to a known design, then every dot whose design differs (up to 6 distinct ones), by tooltip, as above
  await p.evaluate(() => { const t = document.querySelector('.te-toast [data-undo]'); if (t) t.click(); });
  await p.waitForTimeout(600);
  const dots = await p.evaluate(() => {
    const cv = document.getElementById('tradeCanvas'), r = cv.getBoundingClientRect(), tip = document.getElementById('tradeTip'), S = __dbg.S, out = [], seen = new Set();
    for (let y = r.top + 24; y < r.bottom - 24 && out.length < 6; y += 4) for (let x = r.left + 24; x < r.right - 24 && out.length < 6; x += 4) {
      cv.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));
      if (tip.hidden || document.elementFromPoint(x, y) !== cv) continue;
      const m = /(\d+) panels · h ([\d.]+)/.exec(tip.textContent); if (!m || !/click to load it/.test(tip.textContent)) continue;
      const k = tip.textContent.split('wood')[0]; if (seen.has(k)) continue; seen.add(k);
      if (+m[1] !== +S.panels || Math.abs(+m[2] - S.height) > 0.5) out.push({ x, y, panels: +m[1], height: +m[2] });
    }
    cv.dispatchEvent(new MouseEvent('mouseleave'));
    return out;
  });
  check('part 1b: the Trade-off chart has dots to preview', dots.length >= 2, String(dots.length));
  const lsNow = () => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
  const cur = () => p.evaluate(() => { const c = TrussPreview.current(); if (!c) return null; const d = c.design || {};
    return { kind: c.kind, from: c.from, v: c.version, hasAll: !!(d.tr && d.res && d.S), members: d.tr && d.tr.elems ? d.tr.elems.length : -1, capKg: d.res ? d.res.capKg : null, panels: d.S ? +d.S.panels : null, height: d.S ? +d.S.height : null, sameS: d.S === __dbg.S }; });
  if (dots.length) {
    const d0 = dots[0], before = await key(p), S0 = await p.evaluate(() => JSON.stringify(__dbg.S)), ls0 = await lsNow();
    const tr0 = await p.evaluate(() => JSON.stringify([__dbg.tr.elems.length, __dbg.res.capKg]));
    await p.mouse.move(d0.x, d0.y); await p.waitForTimeout(400);
    const c0 = await cur();
    check('hover: the channel holds a preview from "chart" with the { tr, res, S } snapshot (UI-H1)', !!c0 && c0.kind === 'preview' && c0.from === 'chart' && c0.hasAll && !c0.sameS, JSON.stringify(c0));
    check('hover: the preview is the dot\'s design (panels and height)', !!c0 && c0.panels === d0.panels && Math.abs(c0.height - d0.height) < 0.51, JSON.stringify({ c0, d0 }));
    check('hover: __dbg.S byte-identical while previewing (UI-A10)', (await p.evaluate(() => JSON.stringify(__dbg.S))) === S0);
    check('hover: the main bridge and its result are unchanged (tr, res)', (await p.evaluate(() => JSON.stringify([__dbg.tr.elems.length, __dbg.res.capKg]))) === tr0);
    check('hover: localStorage byte-identical while previewing (UI-A11)', (await lsNow()) === ls0);
    check('hover: no toast, and the main view still holds the same design', (await key(p)) === before && !((await toast(p)) || { text: '' }).text.startsWith('Loaded design'));
    // off the dots (a corner of the plot with no dot) and out of the chart: the preview is cleared
    const empty = await p.evaluate(() => { const cv = document.getElementById('tradeCanvas'), r = cv.getBoundingClientRect(), tip = document.getElementById('tradeTip');
      for (const [x, y] of [[r.right - 6, r.top + 6], [r.left + 6, r.top + 6], [r.right - 6, r.bottom - 6], [r.left + 6, r.bottom - 6]]) { cv.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true })); if (tip.hidden && document.elementFromPoint(x, y) === cv) return { x, y }; } return null; });
    if (empty) { await p.mouse.move(empty.x, empty.y); await p.waitForTimeout(300); check('move-off: off every dot the preview is cleared', (await cur()) === null, JSON.stringify(await cur())); }
    await p.mouse.move(d0.x, d0.y); await p.waitForTimeout(400);
    await p.mouse.move(2, 2); await p.waitForTimeout(300);
    check('move-off: leaving the chart clears the preview', (await cur()) === null, JSON.stringify(await cur()));

    // the preview equals the load: for each dot, the same member count and capacity as clicking it (designFor(rowSettings(r)) vs loadParams(r))
    const diffs = [];
    for (const d of dots) {
      await p.mouse.move(2, 2); await p.waitForTimeout(150);
      await p.mouse.move(d.x, d.y); await p.waitForTimeout(350);
      const c = await cur();
      await p.mouse.click(d.x, d.y); await p.waitForTimeout(600);
      const l = await p.evaluate(() => ({ members: __dbg.tr.elems.length, capKg: __dbg.res.capKg, panels: +__dbg.S.panels }));
      if (!c || c.members !== l.members || Math.abs((c.capKg || 0) - (l.capKg || 0)) > 1e-9 || c.panels !== l.panels) diffs.push({ d, c, l });
      await p.evaluate(() => { const t = document.querySelector('.te-toast [data-undo]'); if (t) t.click(); }); await p.waitForTimeout(500);
    }
    check(`the preview equals the load: same member count, capKg and panels for ${dots.length} dots`, diffs.length === 0, JSON.stringify(diffs.slice(0, 2)));
    await p.mouse.move(2, 2); await p.waitForTimeout(200);

    // UI-K3: the chart takes the keyboard; the dot it is on is previewed and the chart says so itself (QA, TE-B-1295)
    const S1 = await p.evaluate(() => JSON.stringify(__dbg.S)), ls1 = await lsNow(), k1 = await key(p);
    check('the Trade-off chart is one Tab stop (tabindex 0)', await p.evaluate(() => document.getElementById('tradeCanvas').getAttribute('tabindex') === '0'));
    await p.focus('#tradeCanvas'); await p.keyboard.press('Home'); await p.waitForTimeout(150);
    const kA = await cur();
    check('keyboard: Home previews a dot (from "chart", with tr, res, S)', !!kA && kA.kind === 'preview' && kA.from === 'chart' && kA.hasAll, JSON.stringify(kA));
    const said = await p.evaluate(() => ({ label: document.getElementById('tradeCanvas').getAttribute('aria-label'), live: (document.getElementById('tradeCanvas').parentElement.querySelector(':scope > .cs-live') || {}).textContent || '', tip: !document.getElementById('tradeTip').hidden }));
    check('keyboard: the chart\'s name and its live line say the dot and "not loaded", and Enter loads it', /Dot \d+ of \d+/.test(said.label) && /not loaded/.test(said.label) && /Enter loads it/.test(said.label) && said.live && /not loaded/.test(said.live), JSON.stringify(said));
    check('keyboard: the dot\'s details show', said.tip);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
    const kB = await cur();
    check('keyboard: ArrowRight moves to the next dot and previews it', !!kB && kB.kind === 'preview' && kB.v > kA.v && (await p.evaluate(() => document.getElementById('tradeCanvas').getAttribute('aria-label'))) !== said.label, JSON.stringify(kB));
    await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('End'); await p.waitForTimeout(150);
    check('keyboard: arrows, Home and End leave __dbg.S and localStorage byte-identical (UI-A10, UI-A11)', (await p.evaluate(() => JSON.stringify(__dbg.S))) === S1 && (await lsNow()) === ls1 && (await key(p)) === k1);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    check('keyboard: Esc ends the preview', (await cur()) === null);
    await p.keyboard.press('Home'); await p.waitForTimeout(150);
    const kC = await cur();
    await p.evaluate(() => { window.__msgs = []; });
    await quietChange(p);
    await p.keyboard.press('Enter'); await p.waitForTimeout(700);
    const msgs = await p.evaluate(() => window.__msgs);
    const after = await p.evaluate(() => ({ panels: +__dbg.S.panels, height: +__dbg.S.height, members: __dbg.tr.elems.length }));
    check('keyboard: Enter sends one load from "chart" and the main view takes the previewed design', msgs.length === 1 && msgs[0].kind === 'load' && !!kC && after.panels === kC.panels && Math.abs(after.height - kC.height) < 0.51 && after.members === kC.members, JSON.stringify({ msgs, kC, after }));
    check('keyboard: Enter shows the "Loaded design …" toast with Undo', /^Loaded design/.test(((await toast(p)) || { text: '' }).text));
    // UI-W10 (UI Designer's MUST on #648, TE-B-1347): a load can leave the chart out of date (quietChange); its note and 'Go to Run sweep' stay clear of the toast
    check('UI-W10: after a load the toast covers no chart note, and "Go to Run sweep" can be pressed', ...(await toastClear(p)));
    await p.evaluate(() => document.getElementById('tradeCanvas').blur()); await p.waitForTimeout(150);
    check('keyboard: leaving the chart clears any preview and puts its name back', (await cur()) === null && (await p.evaluate(() => document.getElementById('tradeCanvas').getAttribute('aria-label'))) === 'Scatter of wood used against load capacity');
    check('keyboard: the chart still has one live line, and it no longer holds the dot\'s words', await p.evaluate(() => { const l = document.getElementById('tradeCanvas').parentElement.querySelectorAll('[aria-live]'); return l.length === 1 && !/not loaded/.test(l[0].textContent); }));
  }
  // ---------- #648 MUSTs (QA TE-B-1341, UI Designer TE-B-1347): the keyboard's dot is never hidden, its ring is 3 px and two-tone ----------
  await p.evaluate(() => document.getElementById('tradeCanvas').blur());
  await kbWalk(p, '1366×900');
  for (const [w, h] of [[1024, 768], [1920, 1080]]) {
    const q = await openPage(b, srv.url, { width: w, height: h }); q.on('pageerror', e => errs.push(String(e)));
    await waitRows(q); await q.click('#shellNav [data-go="analysis"]'); await q.waitForTimeout(900);
    await kbWalk(q, `${w}×${h}`);
    await q.focus('#tradeCanvas'); await q.keyboard.press('Home'); await q.waitForTimeout(150); await quietChange(q); await q.keyboard.press('Enter'); await q.waitForTimeout(800);
    check(`UI-W10 at ${w}×${h}: after a keyboard load the toast covers no chart note, and "Go to Run sweep" can be pressed`, ...(await toastClear(q)));
    await q.close();
  }
  // ---------- UIE-24 part 2 (TE-B-1910; UI-H6; the Architecture Lead on #751): a dot in the PIP's chart previews in the MAIN view through the
  // PIP's own listener (sender 'pip'), so the channel keeps EXACTLY TWO on() listeners: the PIP and the app's load listener. Counted by
  // wrapping the channel before the page's scripts run (preview.js itself is unchanged). ----------
  {
    const q = await bCopySoon.newPage({ viewport: { width: 1366, height: 768 } }); q.on('pageerror', e => errs.push(String(e)));
    await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await q.addInitScript(() => {
      window.__onCalls = 0; let api = null;
      Object.defineProperty(window, 'TrussPreview', { configurable: true, get: () => api, set: v => {
        api = new Proxy({}, { get: (t, k) => k === 'on' ? (fn => { window.__onCalls++; return v.on(fn); }) : v[k] }); } });
    });
    await q.goto(srv.url, { waitUntil: 'load' }); await q.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
    await waitRows(q); await q.waitForTimeout(600);
    check('UIE-24 part 2: the channel has exactly two on() listeners (the PIP and the app\'s load listener)', (await q.evaluate(() => window.__onCalls)) === 2, String(await q.evaluate(() => window.__onCalls)));
    await q.evaluate(() => { __shell.go('truss'); __shell.setState('pip', 'W'); }); await q.waitForTimeout(700);
    const at = await q.evaluate(() => {
      const c = document.getElementById('pipChart'), r = c.getBoundingClientRect();
      const t = document.createElement('canvas'); t.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;height:${r.height}px`; document.body.appendChild(t);
      const out = TrussApp.chartInto(t, c.dataset.tab || 'trade', { small: true });
      const solid = (x, y) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, d]) => out.hit(x + a, y + d));
      let hit = null; for (let y = 6; y < r.height - 4 && !hit; y += 2) for (let x = 6; x < r.width - 4 && !hit; x += 2) if (solid(x, y)) hit = { x, y };
      t.remove(); return hit ? { x: Math.round(r.left + hit.x), y: Math.round(r.top + hit.y), mem: out.hit(hit.x, hit.y).design().tr.elems.length } : null;
    });
    check('UIE-24 part 2: the PIP chart has a dot', !!at);
    if (at) {
      const snap = () => q.evaluate(() => ({ S: JSON.stringify(__dbg.S), ls: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])), main: document.querySelectorAll('#draw .mem').length }));
      check('UIE-24 part 2: the page\'s own timed copy of the bridge is made before the first look at the storage (RMA-103)', ...(await copyMade(q)));
      const s0 = await snap();
      await q.mouse.move(at.x, at.y); await q.waitForFunction(() => document.getElementById('pipOver').style.display !== 'none', null, { timeout: 5000 }).catch(() => {});
      const c1 = await q.evaluate(() => { const c = TrussPreview.current(), o = document.getElementById('pipOver'); return { from: c && c.from, over: o.style.display !== 'none', mem: o.querySelectorAll('.mem').length }; });
      check('UIE-24 part 2: hovering a PIP chart dot sends preview(…, \'pip\') and the overlay draws THAT design (its member count)', c1.from === 'pip' && c1.over && c1.mem === at.mem, JSON.stringify({ ...c1, want: at.mem }));
      const s1 = await snap();
      check('UIE-24 part 2: UI-A11: S and localStorage byte-identical while it previews; the main drawing untouched', s1.S === s0.S && s1.ls === s0.ls && s1.main === s0.main);
      await q.mouse.move(2, 2); await q.waitForTimeout(150);
      check('UIE-24 part 2: moving off clears the preview and the overlay', await q.evaluate(() => !TrussPreview.current() && document.getElementById('pipOver').style.display === 'none'));
      await q.mouse.click(at.x, at.y); await q.waitForTimeout(800);
      const t = await toast(q), n = await q.evaluate(() => [...document.querySelectorAll('.te-toast')].filter(e => !e.hidden && /Loaded design/.test(e.textContent)).length);
      check('UIE-24 part 2: a click on a PIP dot loads with one "Loaded design … · Undo" toast (the app\'s one load path)', !!t && /^Loaded design/.test(t.text) && t.undo && n === 1, JSON.stringify({ t, n }));
      check('UIE-24 part 2: ...and the loaded design is that dot\'s (member count)', (await q.evaluate(() => document.querySelectorAll('#draw .mem').length)) === at.mem);
      check('UIE-24 part 2: still two listeners after all that', (await q.evaluate(() => window.__onCalls)) === 2);
    }
    await q.close();
  }
  // ---------- #783 (UI-H1, UI-H2): with the bottom shape swept, every dot loads and previews the bridge it was solved as (its wood and its kg) ----------
  {
    const q = await openPage(b, srv.url, { width: 1440, height: 900 }); q.on('pageerror', e => errs.push(String(e)));
    await waitRows(q); await q.click('#shellNav [data-go="analysis"]'); await q.waitForTimeout(600);
    const SET = { bottom: 'flat', curve: -30, topShape: 'flat' };
    const sweep = async on => { await q.evaluate(([set, on]) => { Object.assign(__dbg.S, set); Object.keys(__dbg.S.swOn).forEach(k => { __dbg.S.swOn[k] = false; }); Object.assign(__dbg.S.swOn, on); document.getElementById('runSweep').click(); }, [SET, on]); await q.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 60000 }); await q.waitForTimeout(300); };
    // every row loaded from the same starting bridge. asked: the rows as a build before #783 saved them, with the p that was asked for
    const loadAll = asked => q.evaluate(([set, asked]) => {
      const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), rows = __dbg.rows.map(r => Object.assign({}, r)), bad = [];
      if (asked) rows.forEach(r => { r.curve = asked[r.idx % asked.length]; });
      const S0 = JSON.stringify(__dbg.S);
      rows.forEach(r => {
        Object.assign(__dbg.S, JSON.parse(S0), set); __dbg.load(r); const R = __dbg.res;
        if (__dbg.S.bottom !== r.c_bottom || !near(R.wood, r.wood) || !near(R.capKg, r.capKg)) bad.push([r.c_bottom, r.curve, r.wood, R.wood, r.capKg, R.capKg]);
      });
      Object.assign(__dbg.S, JSON.parse(S0), set); TrussApp.redraw();
      return { n: rows.length, shapes: [...new Set(rows.map(r => r.c_bottom))].length, bad };
    }, [SET, asked || null]);
    // the hover's own path (rowSettings / designFor), for every dot the chart draws that isn't under another one; S must not move
    const previewAll = () => q.evaluate(() => {
      const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), cv = document.createElement('canvas'); cv.style.cssText = 'position:fixed;left:0;top:0;width:600px;height:400px'; document.body.appendChild(cv);
      const S0 = JSON.stringify(__dbg.S), r = TrussApp.chartInto(cv, 'trade'), seen = new Map(), bad = [];
      for (let y = 0; y < 400; y += 2) for (let x = 0; x < 600; x += 2) { const h = r.hit(x, y); if (h && !seen.has(h.params.idx)) seen.set(h.params.idx, h); }
      seen.forEach(h => { const d = h.design(), w = h.params; if (!near(d.res.wood, w.wood) || !near(d.res.capKg, w.capKg) || d.S.bottom !== w.c_bottom) bad.push([w.c_bottom, w.curve, w.wood, d.res.wood]); });
      cv.remove(); return { n: seen.size, bad, same: S0 === JSON.stringify(__dbg.S) };
    });
    for (const [what, on, n, asked] of [['only the bottom shape swept', { c_bottom: true }, 4, [0]], ['the bottom shape and p swept', { c_bottom: true, D: true }, 28, null]]) {
      await sweep(on);
      const ask = asked || await q.evaluate(() => { const v = id => +document.getElementById(id).value, out = []; for (let x = v('swD0'); x <= v('swD1') + 1e-9; x += v('swDs')) out.push(x); return out; });
      const pv = await previewAll(), l = await loadAll(), old = await loadAll(ask);
      check(`#783, ${what}: every dot loads a bridge with its own shape, wood and kg`, l.n === n && l.shapes === 4 && l.bad.length === 0, JSON.stringify({ n: l.n, bad: l.bad.length, first: l.bad.slice(0, 2) }));
      check(`#783, ${what}: the hover preview is that same bridge, and changes nothing`, pv.n >= 3 && pv.bad.length === 0 && pv.same, JSON.stringify({ n: pv.n, same: pv.same, bad: pv.bad.length, first: pv.bad.slice(0, 2) }));
      check(`#783, ${what}: a sweep saved before the fix loads the right bridges too`, ask.length * 4 === n && old.bad.length === 0, JSON.stringify({ asked: ask, bad: old.bad.length, first: old.bad.slice(0, 2) }));
      const ps = await q.evaluate(() => __dbg.rows.filter(r => (r.c_bottom === 'flat') !== (+r.curve === 0)).length);
      check(`#783, ${what}: a row says the p it was built with: none for a flat bottom, never 0 for a curved one`, ps === 0, String(ps));
    }
    // a Flat dot leaves the p in Inputs alone, so the sweep's curved designs, which use it, stay up to date (UI-S5)
    await sweep({ c_bottom: true });
    const flat = await q.evaluate(() => { TrussPreview.load(__dbg.rows.find(r => r.c_bottom === 'flat'), 'chart'); return +__dbg.S.curve; }); await q.waitForTimeout(200);
    check('#783: loading the Flat dot keeps the p in Inputs and the sweep up to date', flat === -30 && await q.evaluate(() => document.getElementById('tradeCanvas').dataset.chartState) === 'fresh', String(flat));
    await q.close();
  }
  // ---------- UI-S5 (TE-B-2015): loading one of the sweep's own dots leaves the sweep up to date; a real change still doesn't ----------
  {
    const q = await openPage(b, srv.url, { width: 1440, height: 900 }); q.on('pageerror', e => errs.push(String(e)));
    await waitRows(q); await q.click('#shellNav [data-go="analysis"]'); await q.waitForTimeout(900);
    const state = () => q.evaluate(() => ({ kind: document.getElementById('tradeCanvas').dataset.chartState, note: !!document.querySelector('#tradeCanvas ~ .chartstate.cs-stale'), msg: !document.querySelector('.staleMsg').hidden, bar: document.getElementById('win-sweep').classList.contains('stale') }));
    const fresh = s => s.kind === 'fresh' && !s.note && !s.msg && !s.bar, stale = s => s.kind === 'stale' && s.note && s.msg && s.bar;
    const sweep = async (set, on) => { await q.evaluate(([set, on]) => { Object.assign(__dbg.S, set); Object.assign(__dbg.S.swOn, on); document.getElementById('runSweep').click(); }, [set, on]); await q.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 60000 }); await q.waitForTimeout(300); };
    // load n rows spread over the sweep, through the channel a click on a dot uses; the states seen that aren't fresh
    const loads = async (n, pick) => { const bad = []; for (let i = 0; i < n; i++) { const what = await q.evaluate(([i, n, pick]) => { const rs = __dbg.rows.filter(r => pick == null || !!r.curve === pick), r = rs[Math.floor(i * rs.length / n)]; TrussPreview.load(r, 'chart'); return { panels: r.panels, height: r.height, curve: r.curve, on: +__dbg.S.panels === r.panels }; }, [i, n, pick]); await q.waitForTimeout(150); const s = await state(); if (!what.on || !fresh(s)) bad.push({ what, s }); } return [n > 0 && bad.length === 0, JSON.stringify(bad.slice(0, 2))]; };
    check('UI-S5: the starter sweep is up to date before any click', fresh(await state()), JSON.stringify(await state()));
    check('UI-S5: loading six of its dots with a curved bottom chord keeps it up to date', ...(await loads(6, true)));
    check('UI-S5: and six with a flat one', ...(await loads(6, false)));
    await q.evaluate(() => document.querySelector('.te-toast [data-undo]').click()); await q.waitForTimeout(200);
    check('UI-S5: Undo of a load keeps it up to date too', fresh(await state()), JSON.stringify(await state()));
    // the person's own change to an input that isn't swept: out of date, also right after a load
    const was = await q.evaluate(() => +__dbg.S.bookLen);
    const book = v => q.evaluate(v => { const e = document.getElementById('bookLen'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    await book(was + 10); await q.waitForTimeout(300);
    check('UI-S5: a change of the book length after a load is out of date', stale(await state()), JSON.stringify(await state()));
    await book(was); await q.waitForTimeout(300);
    check('UI-S5: and setting it back is up to date again', fresh(await state()), JSON.stringify(await state()));
    // the settings the normal form reads still count where they change a design: a curved top's end height, the kind of bottom curve
    const redraw = set => q.evaluate(set => { Object.assign(__dbg.S, set); TrussApp.redraw(); }, set).then(() => q.waitForTimeout(150)).then(() => q.evaluate(() => document.getElementById('tradeCanvas').dataset.chartState));
    await sweep({ topShape: 'arc', topEnd: 10, bottom: 'arc', curve: -30, height: 60 }, { H: false, O: false, D: true });
    check('UI-S5: with an arc top, its end height counts', (await redraw({ topEnd: 20 })) === 'stale' && (await redraw({ topEnd: 10 })) === 'fresh');
    check('UI-S5: with the bottom curve swept, arc to parabola counts', (await redraw({ bottom: 'parabola' })) === 'stale' && (await redraw({ bottom: 'arc' })) === 'fresh');
    await sweep({ topShape: 'flat', bottom: 'parabola' }, { D: false });
    check('UI-S5: with the bottom curve not swept, its size and shape count', (await redraw({ curve: -20 })) === 'stale' && (await redraw({ curve: -30 })) === 'fresh' && (await redraw({ bottom: 'flat' })) === 'stale');
    // the bottom shape and p both swept (Architecture Lead's MUST on #781): the curved shapes at p = 0 are built with the p in Inputs,
    // so that p counts, and loading a dot that changes it is out of date. The control: a re-run with another p gives other rows
    const sig28 = () => q.evaluate(() => __dbg.rows.map(r => [r.c_bottom, +r.curve, r.wood, r.cap]).map(x => JSON.stringify(x)).sort().join('\n'));
    await sweep({ topShape: 'flat', bottom: 'flat', curve: -30 }, { N: false, P: false, D: true, c_bottom: true });
    const rows30 = await sig28(), both = await q.evaluate(() => ({ n: __dbg.rows.length, zero: __dbg.rows.filter(r => +r.curve === -30 && r.c_bottom !== 'flat').length - 3 }));   // -3: the ones asked with p = -30 itself; the rest were asked with 0 (#783)
    check('UI-S5: with the bottom shape and p both swept, the p in Inputs counts', both.zero > 0 && (await redraw({ curve: -20 })) === 'stale' && (await redraw({ curve: -30 })) === 'fresh', JSON.stringify(both));
    const arc = await q.evaluate(() => { const r = __dbg.rows.find(r => r.c_bottom === 'arc' && +r.curve === -20); if (r) TrussPreview.load(r, 'chart'); return !!r; }); await q.waitForTimeout(200);
    check('UI-S5: and loading its arc dot at p = -20 is out of date', arc && stale(await state()), JSON.stringify({ arc, s: await state() }));
    await sweep({ bottom: 'flat', curve: -20 }, {});
    check('UI-S5: as it must be: a re-run with that p gives other rows', (await sig28()) !== rows30);
    await sweep({ bottom: 'flat', curve: -30 }, { D: false, c_bottom: false });
    // 3D: the width and the tilt count only while they aren't swept
    await sweep({ anaMode: '3d', bottom: 'flat', panels: 5 }, { N: false, P: false, W: true, Y: true });
    const d3 = (o, k, v) => q.evaluate(([o, k, v]) => { __dbg.S[o][k] = v; TrussApp.redraw(); return document.getElementById('tradeCanvas').dataset.chartState; }, [o, k, v]);
    check('UI-S5: 3D, loading dots of a width and tilt sweep keeps it up to date', ...(await loads(6, null)));
    await sweep({}, { W: false, Y: false, H: true });
    const w0 = await q.evaluate(() => __dbg.S.opts.width), t0 = await q.evaluate(() => __dbg.S.d3.tilt);
    check('UI-S5: 3D, not swept, the width and the tilt count', (await d3('opts', 'width', w0 + 5)) === 'stale' && (await d3('opts', 'width', w0)) === 'fresh' && (await d3('d3', 'tilt', t0 + 5)) === 'stale' && (await d3('d3', 'tilt', t0)) === 'fresh');
    // a reload: the saved sweep comes back up to date, and a stopped large search can be resumed (its checkpoint has the same signature)
    const reload = async () => { await q.reload({ waitUntil: 'load' }); await q.waitForFunction(() => window.__dbg && __dbg.res); await waitRows(q); await q.waitForTimeout(1200); };
    await sweep({ anaMode: '2d' }, {}); await q.evaluate(() => TrussApp.save()); await q.waitForTimeout(800);
    await reload();
    check('UI-S5: after a reload the saved sweep is up to date', fresh(await state()), JSON.stringify(await state()));
    // WH-S2: a saved signature of any kind never stops the page from starting: the sweep still comes back, as out of date, and a stopped
    // large search is still offered; its Resume is refused, not run. (null isn't here: it is the app's own 'no signature', a sweep opened from a file)
    const SIGS = { 'a number': '5', 'zero': '0', 'true': 'true', 'false': 'false', 'missing': 'undefined', 'a bigint': '1n', 'an empty text': '""', 'a text': '"abc"', 'a text that is a number': '"5"', 'a text that is null': '"null"',
      'an empty list': '[]', 'a list': '[1, { d: 2 }]', 'a date': 'new Date(0)', 'bytes': 'new Uint8Array(4)', 'an empty object': '({})', 'd a text': '({ d: "x", on: { D: true } })', 'd a number': '({ d: 5 })', 'a bigint inside': '({ d: { curve: 1n } })',
      "names every object has": '({ toString: 1, valueOf: 2, d: { toString: 1, hasOwnProperty: 2 } })', 'on a text': '({ d: { bottom: "flat" }, on: "x", d3: "y", ana: "3d", opts: 7 })', 'a loop': '(() => { const o = { d: {} }; o.d.o = o; return o; })()' };
    const putSig = src => q.evaluate(src => new Promise((res, rej) => { const o = indexedDB.open('se310-truss', 1); o.onerror = () => rej(o.error); o.onsuccess = () => { const st = o.result.transaction('big', 'readwrite').objectStore('big'), g = st.get('cur');
      g.onsuccess = () => { const v = g.result, was = v.sig; v.sig = typeof src === 'string' ? (0, eval)(src) : src; st.put(v, 'cur'); if (typeof src === 'string') st.put(Object.assign({}, v, { mode: 'full' }), 'last'); const w = st.put(typeof src === 'string' ? { ver: v.ver, wv: 2, when: v.when, sig: v.sig, total: 9, n: 9, k: 1 } : null, 'ckpt'); w.onsuccess = () => res(was); }; }; }), src);
    // the saved copy's mode, to see that the app has saved a loaded large search as the current sweep
    const curMode = () => q.evaluate(() => new Promise((res, rej) => { const o = indexedDB.open('se310-truss', 1); o.onerror = () => rej(o.error); o.onsuccess = () => { const g = o.result.transaction('big').objectStore('big').get('cur'); g.onsuccess = () => res(g.result.mode); }; }));
    const goodSig = await putSig('5'), badSigs = [], again = [];
    for (const [kind, src] of Object.entries(SIGS)) {
      await putSig(src); const e0 = errs.length;
      await q.reload({ waitUntil: 'load' }); await waitRows(q); await q.waitForFunction(() => /^Restored/.test(document.getElementById('sweepMsg').textContent) && document.getElementById('ckResume'), null, { timeout: 4000 }).catch(() => {}); await q.waitForTimeout(150);
      const got = await q.evaluate(() => { const r = document.getElementById('ckResume'), out = { restored: /^Restored/.test(document.getElementById('sweepMsg').textContent), resume: !!r }; if (r) r.click(); out.refused = /have changed since that search/.test(document.getElementById('ckMsg').textContent); return out; });
      const s = await state(); if (!(got.restored && got.resume && got.refused && stale(s) && errs.length === e0)) badSigs.push({ kind, got, s, e: errs.slice(e0, e0 + 1) });
      // the same signature on the saved large search: load it, let the app save it again as the current sweep, and reload
      errs.length = e0; await q.evaluate(() => document.getElementById('bigRestore').click());
      let m = null; for (let i = 0; i < 40 && m !== 'full'; i++) { await q.waitForTimeout(100); m = await curMode(); }
      const s1 = await state(); await q.reload({ waitUntil: 'load' }); await waitRows(q); await q.waitForFunction(() => /^Restored/.test(document.getElementById('sweepMsg').textContent), null, { timeout: 4000 }).catch(() => {}); await q.waitForTimeout(150);
      const s2 = await state(); if (!(m === 'full' && stale(s1) && stale(s2) && errs.length === e0)) again.push({ kind, m, s1, s2, e: errs.slice(e0, e0 + 1) });
      await q.evaluate(() => new Promise(res => { const o = indexedDB.open('se310-truss', 1); o.onsuccess = () => { const st = o.result.transaction('big', 'readwrite').objectStore('big'), g = st.get('cur'); g.onsuccess = () => { const w = st.put(Object.assign(g.result, { mode: 'sweep' }), 'cur'); w.onsuccess = () => res(); }; }; }));
      errs.length = e0;   // reported just above, per kind
    }
    check(`WH-S2: a saved signature of ${Object.keys(SIGS).length} other kinds: each time the sweep is restored, out of date, with Resume offered but refused, and no error`, badSigs.length === 0, JSON.stringify(badSigs).slice(0, 1500));
    check('WH-S2: the same kinds on a loaded large search: out of date when it loads, and still out of date after the app has saved it again and the page is reloaded', again.length === 0, JSON.stringify(again).slice(0, 1500));
    await putSig(goodSig); await reload();
    check('WH-S2: and with its own signature back it is up to date again', fresh(await state()), JSON.stringify(await state()));
    const n = await q.evaluate(() => new Promise((res, rej) => { const o = indexedDB.open('se310-truss', 1); o.onerror = () => rej(o.error); o.onsuccess = () => { const st = o.result.transaction('big', 'readwrite').objectStore('big'), g = st.get('cur');
      g.onsuccess = () => { const v = g.result, n = +document.getElementById('sweepCount').textContent.replace(/[^0-9]/g, ''), F = () => new Float32Array(0);
        const w = st.put({ ver: v.ver, wv: 2, when: v.when, sig: v.sig, total: n, n, m: null, b: null, T: null, kpos: true, hrs: 0, k: 0, bStart: 0, ms: 0, ctx: v.ctx, idxA: new Float64Array(0), woodA: F(), capA: F(), combA: F(), flag: new Uint8Array(0), kept: [], sample: [], seen: 0, unstable: 0, passN: 0, why: { edge: 0, env: 0, defl: 0, strength: 0 }, top: [], pre: false, screened: 0 }, 'ckpt'); w.onsuccess = () => res(n); }; }; }));
    await reload();
    await q.evaluate(() => document.getElementById('ckResume').click());
    // the finished line is in sweepMsg; bigMsg's progress line also starts with 'Full search:', so it doesn't count as the end
    await q.waitForFunction(() => /Full search:/.test(document.getElementById('sweepMsg').textContent) || /have changed|stopped on an error/.test(document.getElementById('ckMsg').textContent + document.getElementById('bigMsg').textContent), null, { timeout: 60000 }).catch(() => {});
    const done = await q.evaluate(() => [document.getElementById('sweepMsg').textContent, document.getElementById('ckMsg').textContent, document.getElementById('bigMsg').textContent].map(t => t.slice(0, 90)));
    check('UI-S9: after a reload, Resume carries a stopped large search on to its end', n > 1 && /Full search:/.test(done[0]) && fresh(await state()), JSON.stringify({ n, done, s: await state() }));
    await q.close();
  }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  await b.close(); srv.close();
}
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} pippreview checks passed`);
process.exit(bad ? 1 : 0);
