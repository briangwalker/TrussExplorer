// balsaPixel 1.0, step 9 part 1 (#216; UIE-11, TE-B-736): the Analysis chart's 'no sweep yet' and 'out of date' states (UI-A14, UI-S5)
// No sweep yet: your bridge is the one dot, with an arrow and words pointing to Run sweep. Out of date: the dots fade and a banner names what changed.
// A fresh sweep clears both. 2D and 3D charts. axe on the Analysis stage. Words come from TrussStrings (chart.state.*).
import { serve, browser, checker, ROOT } from './harness.mjs';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const T = require(path.join(ROOT, 'src', 'strings.js'));
let axeSrc = null; try { axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { /* npm ci not run: the axe check says so */ }

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const runSweep = async p => {
  await p.evaluate(() => document.getElementById('runSweep').click());
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 120000 }); await p.waitForTimeout(500);
};
// book length, not height: the default sweep sweeps height and overlap, so changing those doesn't put it out of date (as in sweepbar.mjs)
const bumpBook = async p => { await p.evaluate(() => { const i = document.getElementById('bookLen'); i.value = String(+i.value + 2); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(900); };
const st = (p, id) => p.evaluate(id => {
  const cv = document.getElementById(id), el = cv.parentElement.querySelector(':scope > .chartstate'), btn = el && el.querySelector('.cs-run');
  return { kind: cv.dataset.chartState, dots: +cv.dataset.dots, alpha: +cv.dataset.dotAlpha, full: getComputedStyle(document.getElementById('stage')).getPropertyValue('--te-chart-dot').trim() === 'pixel' ? 1 : 0.7, note: el ? { cls: el.className, role: el.getAttribute('role'), live: el.getAttribute('aria-live'), text: el.querySelector('.cs-msg').textContent, btn: btn ? btn.textContent : null, vis: el.getBoundingClientRect().width > 0 } : null,
    barStale: document.getElementById('win-sweep') ? document.getElementById('win-sweep').classList.contains('stale') : null,
    lv: (lv => lv ? { role: lv.getAttribute('role'), live: lv.getAttribute('aria-live'), text: lv.textContent, n: cv.parentElement.querySelectorAll(':scope > .cs-live').length, same: lv.__mark === 1, banner: !!el && !el.hasAttribute('role') && !el.hasAttribute('aria-live') } : null)(cv.parentElement.querySelector(':scope > .cs-live')) };
}, id);
// the starter sweep fills the chart 1.2 s after a fresh load (app/95-keep-safe.js); hold it back here (test only) so the no-sweep state stays to be read
const holdStarter = `(() => { const st = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { if (ms === 1200 && typeof fn === 'function' && /runSweep/.test(String(fn))) { window.__starterHeld = true; return 0; } return st.call(window, fn, ms, ...a); }; })();`;
const axeStage = async (p, tag) => {
  if (!axeSrc) { check(`${tag}: axe-core is installed (npm ci) for the axe check`, false); return; }
  if (!(await p.evaluate(() => typeof axe !== 'undefined'))) await p.addScriptTag({ content: axeSrc });
  const v = await p.evaluate(async () => (await axe.run(document.getElementById('s-track'), { resultTypes: ['violations'] })).violations.filter(x => ['critical', 'serious'].includes(x.impact)).map(x => `${x.id} ×${x.nodes.length}: ${x.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`));
  check(`${tag}: axe finds nothing critical or serious on the Analysis stage`, v.length === 0, v.join('; '));
};

// UIE-13 (UI Designer SHOULD 1, QA SHOULD 2 on #551): the no-sweep arrow is visible end to end: both its ends, and every point along it,
// lie outside the note's box (canvas px, data-arrow 'x0,y0,x1,y1')
const arrowClear = (p, id) => p.evaluate(id => {
  const cv = document.getElementById(id), el = cv.parentElement.querySelector(':scope > .chartstate'), a = (cv.dataset.arrow || '').split(',').map(Number);
  if (!el || a.length !== 4 || a.some(v => !Number.isFinite(v))) return { ok: false, why: 'no note or no arrow', arrow: cv.dataset.arrow };
  const c = cv.getBoundingClientRect(), n = el.getBoundingClientRect(), L = n.left - c.left, R = n.right - c.left, T = n.top - c.top, B = n.bottom - c.top;
  const inside = (x, y) => x > L && x < R && y > T && y < B;
  let along = false; for (let i = 0; i <= 50; i++) if (inside(a[0] + (a[2] - a[0]) * i / 50, a[1] + (a[3] - a[1]) * i / 50)) along = true;
  return { ok: !inside(a[0], a[1]) && !inside(a[2], a[3]) && !along, ends: !inside(a[0], a[1]) && !inside(a[2], a[3]), along, arrow: a, note: [L, T, R, B].map(Math.round), canvas: [Math.round(c.width), Math.round(c.height)] };
}, id);
// #1021 (UI-S5, WCAG 4.1.3): the out-of-date note names what differs from the last sweep now. A second input is added, one put back is dropped,
// and the chart's live region gets each new sentence once: nothing for the same list, a resize, or the inputs being as they were (it empties)
const keepsUp = async (p, id, tag) => {
  const set = async (f, v) => { const was = await p.evaluate(([f, v]) => { const e = document.getElementById(f), was = e.value; e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); return was; }, [f, v]); await p.waitForTimeout(400); return was; };
  const says = (...k) => T.t('chart.state.stale').replace('{what}', k.map(x => T.t('chart.state.what' + x)).join(T.t('chart.state.and')));
  await p.evaluate(id => { const lv = document.getElementById(id).parentElement.querySelector(':scope > .cs-live'); window.__said = []; window.__saidO = new MutationObserver(() => window.__said.push(lv.textContent)); window.__saidO.observe(lv, { childList: true, characterData: true, subtree: true }); }, id);
  const got = [], step = async (what, want) => { const x = await st(p, id), said = await p.evaluate(() => window.__said.splice(0)); got.push([what, x.note ? x.note.text : null, said, (x.note ? x.note.text : null) === want[0] && JSON.stringify(said) === JSON.stringify(want[1])]); };
  const one = says('Fs'), two = [says('Fs', 'Width'), says('Width', 'Fs')], w = says('Width'), vp = p.viewportSize();
  const fs0 = await set('FS', 2.5); await step('FS changed', [one, [one]]);
  // the key in the note keeps the focus: the note is not built again
  await p.evaluate(id => document.querySelector(`#${id} ~ .chartstate .cs-run`).focus(), id);
  const w0 = await set('width', 55), now = (await st(p, id)).note, both = now && two.includes(now.text) ? now.text : two[0]; await step('width too', [both, [both]]);
  const kept = await p.evaluate(id => document.activeElement === document.querySelector(`#${id} ~ .chartstate .cs-run`), id);
  await p.evaluate(() => document.activeElement.blur());   // or the focus would pass over the chart when the note goes, and a dot be read out
  await set('width', 56); await step('width again', [both, []]);
  await p.setViewportSize({ width: vp.width - 60, height: vp.height }); await p.waitForTimeout(500); await p.setViewportSize(vp); await p.waitForTimeout(500); await step('resized', [both, []]);
  await set('FS', fs0); await step('FS put back', [w, [w]]);
  await set('width', w0); await step('all put back', [null, ['']]);
  await p.evaluate(() => window.__saidO.disconnect());
  check(`${tag}: the out-of-date note adds a second input, drops one put back, and each new sentence is read out once (#1021)`, got.every(g => g[3]) && got.length === 6, JSON.stringify(got));
  check(`${tag}: the note's key keeps the focus while its words change (#1021)`, kept);
};
try {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('the old empty-chart words (\'Run a sweep (in the Sweep section above)\') appear nowhere in the page', !html.includes('in the Sweep section above') && !html.includes("'Run a sweep to fill this chart.'"));
  check('every chart.state word is plain text in strings.js', Object.keys(T.TEXT).filter(k => k.startsWith('chart.state.')).length >= 8);

  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); await ctx.addInitScript(holdStarter);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.goto(srv.url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 }); await p.waitForTimeout(1800);
  check('fresh load: the starter sweep was held back, so the chart has no rows', await p.evaluate(() => window.__starterHeld === true && __dbg.rows.length === 0));
  // QA SHOULD 1 on #551 (UIE-13): each chart has one empty polite live region from page load; the test marks it to see it is the same one later
  const lv0 = await p.evaluate(() => ['tradeCanvas', 'c3Canvas'].map(id => { const cv = document.getElementById(id), l = cv && cv.parentElement.querySelector(':scope > .cs-live'); if (l) l.__mark = 1;
    return l ? { id, role: l.getAttribute('role'), live: l.getAttribute('aria-live'), text: l.textContent, n: cv.parentElement.querySelectorAll('[role="status"], [aria-live]').length } : { id, missing: true }; }));
  check('page load: each chart (2D, 3D) has one role=status, aria-live=polite element, empty', lv0.every(x => !x.missing && x.role === 'status' && x.live === 'polite' && x.text === '' && x.n === 1), JSON.stringify(lv0));
  await p.evaluate(() => { const a = document.getElementById('autoRerun'); if (a && a.checked) { a.checked = false; a.dispatchEvent(new Event('change', { bubbles: true })); } });
  await p.evaluate(() => { const e = document.querySelector('#shellNav [data-go="analysis"]'); if (e) e.click(); }); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="trade"]'); if (e) e.click(); }); await p.waitForTimeout(300);

  // 1. no sweep yet (2D)
  let s = await st(p, 'tradeCanvas');
  check('no sweep: the 2D chart is in its no-sweep state', s.kind === 'no-sweep', JSON.stringify(s));
  check('no sweep: your bridge is the one dot', s.dots === 1, JSON.stringify(s));
  check('no sweep: the words point to Run sweep (chart.state.noSweep)', !!s.note && s.note.vis && s.note.text === T.t('chart.state.noSweep'), JSON.stringify(s.note));
  check('no sweep: a Go to Run sweep button (the arrow\'s text twin)', !!s.note && s.note.btn === T.t('chart.state.goRun'), JSON.stringify(s.note));
  check('no sweep: the note is not a live region and the chart\'s live region stays empty', !!s.lv && s.lv.banner && s.lv.text === '' && s.lv.same, JSON.stringify(s.lv));
  let ac = await arrowClear(p, 'tradeCanvas');
  check('no sweep 1366x900: the arrow\'s two ends and its whole line are outside the note\'s box', ac.ok, JSON.stringify(ac));
  check('no sweep: the 2D chart is not blank: its axes and the dot are drawn', await p.evaluate(() => { const c = document.getElementById('tradeCanvas'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 4) if (x[i] > 0) n++; return n > 500; }));
  await p.evaluate(() => document.querySelector('#tradeCanvas ~ .chartstate .cs-run').click()); await p.waitForTimeout(200);
  check('no sweep: the button takes focus to the bar\'s Run sweep', await p.evaluate(() => { const a = document.activeElement; return !!a && (a.id === 'runSweep' || a.dataset.ic === 'run'); }), await p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.outerHTML.slice(0, 80))));
  await axeStage(p, 'no sweep 2D');
  // the note's button is drawn on the paper, not as a wood stick (ART-P2, Graphics MUST on #551): no s-b / dark, its own part, no shadow, no fill
  const look = () => p.evaluate(() => { const b = document.querySelector('#tradeCanvas ~ .chartstate .cs-run'), c = getComputedStyle(b);
    return { th: document.getElementById('stage').dataset.theme, cls: b.className, part: b.dataset.part, img: c.backgroundImage, bg: c.backgroundColor, sh: c.boxShadow, bw: c.borderTopWidth, ink: c.color === c.borderTopColor }; });
  const themes = await p.$$eval('#themeSel option', o => o.map(x => x.value));
  const was = await p.evaluate(() => document.getElementById('themeSel').value);
  for (const id of themes.filter(v => v.startsWith('notebook-calc')).concat([was])) {
    await p.evaluate(id => { const s = document.getElementById('themeSel'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, id); await p.waitForTimeout(250);
    const L = await look();
    check(`no sweep (${L.th}): Go to Run sweep is an ink outline on the paper, not a wood stick`, L.th === id && !/\bs-b\b|\bdark\b|\bbtn\b/.test(L.cls) && L.part === 'note-button' && L.img === 'none' && L.sh === 'none' && /rgba\(0, 0, 0, 0\)|transparent/.test(L.bg) && L.bw === '2px' && L.ink, JSON.stringify(L));
  }
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="c3"]'); if (e) e.click(); }); await p.waitForTimeout(400);
  s = await st(p, 'c3Canvas');
  check('3D no sweep: the words and the button point to Run sweep (chart.state.noSweep3d)', s.kind === 'no-sweep' && !!s.note && s.note.vis && s.note.text === T.t('chart.state.noSweep3d') && s.note.btn === T.t('chart.state.goRun'), JSON.stringify(s));
  ac = await arrowClear(p, 'c3Canvas');
  check('3D no sweep 1366x900: the arrow\'s two ends and its whole line are outside the note\'s box', ac.ok, JSON.stringify(ac));
  // the smallest stage (512x384, QA's size): the arrow still clear of the note, in 3D and 2D
  await p.setViewportSize({ width: 512, height: 384 }); await p.waitForTimeout(700);
  ac = await arrowClear(p, 'c3Canvas');
  check('3D no sweep 512x384: the arrow is clear of the note', ac.ok, JSON.stringify(ac));
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="trade"]'); if (e) e.click(); }); await p.waitForTimeout(400);
  ac = await arrowClear(p, 'tradeCanvas');
  check('no sweep 512x384: the arrow is clear of the note', ac.ok, JSON.stringify(ac));
  await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(500);
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="c3"]'); if (e) e.click(); }); await p.waitForTimeout(400);
  await axeStage(p, 'no sweep 3D');
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="trade"]'); if (e) e.click(); }); await p.waitForTimeout(300);

  // 2. after a sweep: dots, no banner; focus on the note's button does not fall to the page when the note goes (WCAG 2.4.3, QA MUST on #551)
  const focusOk = () => p.evaluate(() => { const a = document.activeElement; return { ok: !!a && a !== document.body && (a.id === 'runSweep' || a.dataset.ic === 'run'), at: a ? (a.id || a.tagName) : null }; });
  await p.evaluate(() => document.querySelector('#tradeCanvas ~ .chartstate .cs-run').focus());
  await runSweep(p);
  let F = await focusOk();
  check('after a sweep: focus on the note\'s button moved to Run sweep, not to the page', F.ok, JSON.stringify(F));
  s = await st(p, 'tradeCanvas');
  check('after a sweep: the chart is fresh, with many dots and no note or banner', s.kind === 'fresh' && s.dots > 1 && !s.note, JSON.stringify(s));
  check('after a sweep: full-strength dots', s.alpha === s.full, JSON.stringify(s));
  check('after a sweep: the bar is not striped', s.barStale === false);

  // 3. change an input: out of date
  await bumpBook(p);
  s = await st(p, 'tradeCanvas');
  check('out of date: the 2D chart is in its stale state', s.kind === 'stale', JSON.stringify(s));
  check('out of date: the dots are faded', s.alpha > 0 && s.alpha < 0.7, JSON.stringify(s));
  check('out of date: the banner names what changed (the book length)', !!s.note && s.note.text === T.t('chart.state.stale').replace('{what}', T.t('chart.state.whatBookLen')), JSON.stringify(s.note));
  check('out of date: the chart\'s live region from page load (the same element) carries the banner\'s words; the banner itself is no live region', !!s.note && !!s.lv && s.lv.same && s.lv.n === 1 && s.lv.role === 'status' && s.lv.live === 'polite' && s.lv.text === s.note.text && s.lv.banner, JSON.stringify(s.lv));
  check('out of date: the banner offers Run sweep', !!s.note && s.note.btn === T.t('chart.state.goRun'), JSON.stringify(s.note));
  check('out of date: the bar is striped (UI-S5)', s.barStale === true);
  await p.evaluate(() => document.querySelector('#tradeCanvas ~ .chartstate .cs-run').click()); await p.waitForTimeout(200);
  check('out of date: the banner\'s button takes focus to Run sweep', await p.evaluate(() => { const a = document.activeElement; return !!a && (a.id === 'runSweep' || a.dataset.ic === 'run'); }));
  await axeStage(p, 'out of date 2D');

  // 4. run again: cleared; focus on the banner's button moves to Run sweep when the banner goes
  await p.evaluate(() => document.querySelector('#tradeCanvas ~ .chartstate .cs-run').focus());
  await runSweep(p);
  F = await focusOk();
  check('run again: focus on the banner\'s button moved to Run sweep, not to the page', F.ok, JSON.stringify(F));
  s = await st(p, 'tradeCanvas');
  check('run again: the banner is gone and the dots are full strength', s.kind === 'fresh' && !s.note && s.alpha === s.full, JSON.stringify(s));
  check('run again: the bar is not striped', s.barStale === false);
  // TE-B-2250b: the note names the input itself where one word for its whole part sent the person to the wrong heading in Inputs. Each is changed
  // alone and put back. E and Book 1 keep their part's word.
  {
    const set = (id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id), was = e.type === 'checkbox' ? e.checked : e.value; if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); return was; }, [id, v]);
    const note = async () => { await p.waitForTimeout(300); const x = await st(p, 'tradeCanvas'); return x.note ? x.note.text : null; };
    const says = (...k) => T.t('chart.state.stale').replace('{what}', k.map(x => T.t('chart.state.what' + x)).join(T.t('chart.state.and')));
    const got = [];
    for (const [id, v, k] of [['FS', 2.5, 'Fs'], ['deflLimit', 1.5, 'DeflLimit'], ['minOverlap', 7, 'MinOverlap'], ['width', 55, 'Width'], ['crossTies', false, 'CrossTies'], ['nTruss', 3, 'SideTrusses'], ['E', 3100, 'Material'], ['mBook1', 1.6, 'Load']]) {
      const was = await set(id, v), text = await note(); got.push([id, text, text === says(k)]); await set(id, was); await p.waitForTimeout(200);
    }
    check('out of date: the note names each of the six inputs itself, and E and Book 1 as before (TE-B-2250b)', got.every(g => g[2]) && got.length === 8, JSON.stringify(got));
    // both in one step: the note is written once, when the sweep goes out of date
    const both = v => p.evaluate(v => ['FS', 'E'].map((id, i) => { const e = document.getElementById(id), was = e.value; e.value = v[i]; e.dispatchEvent(new Event('change', { bubbles: true })); return was; }), v);
    const was = await both([2.5, 3100]), two = await note();
    check('out of date: the factor of safety and E changed in one step are both named', two === says('Material', 'Fs') || two === says('Fs', 'Material'), two);
    await both(was); await p.waitForTimeout(200);
  }
  await keepsUp(p, 'tradeCanvas', '2D');

  check('run again: the chart\'s live region is empty again, the same element', !!s.lv && s.lv.same && s.lv.text === '' && s.lv.n === 1, JSON.stringify(s.lv));

  // 4b. sweeping (UIE-12b, TE-B-856; UI-S5 'Sweeping: dots appear as designs finish'): while the sweep runs the chart draws the designs
  // finished so far (SweepState.live(), #578), the banner's count moves at most once a second, the chart's one live region is set once per run
  const sampler = id => p.evaluate(id => {
    const cv = document.getElementById(id), box = cv.parentElement; window.__cs = [];
    const take = () => { const el = box.querySelector(':scope > .chartstate'), lv = box.querySelector(':scope > .cs-live'), L = __dbg.live;
      window.__cs.push({ t: performance.now(), kind: cv.dataset.chartState, dots: +cv.dataset.dots, live: L.kind, done: L.done, total: L.total, n: L.rows.length,
        msg: el ? el.querySelector('.cs-msg').textContent : null, mt: el ? +el.dataset.t : null, cls: el ? el.className : null, btn: el ? el.querySelectorAll('button').length : null,
        role: el ? el.getAttribute('role') : null, pe: el ? getComputedStyle(el).pointerEvents : null, lv: lv ? lv.textContent : null, lvSame: !!lv && lv.__mark === 1,
        nLive: box.querySelectorAll(':scope > .cs-live').length }); };
    window.__csT = setInterval(take, 40); take();
  }, id);
  const sampled = () => p.evaluate(() => { clearInterval(window.__csT); return window.__cs; });
  // the default sweep runs for some seconds, so the count has time to move
  await sampler('tradeCanvas');
  await p.evaluate(() => document.getElementById('runSweep').click());
  await p.waitForFunction(() => document.getElementById('tradeCanvas').dataset.chartState === 'sweeping', null, { timeout: 20000 }).catch(() => {});
  await axeStage(p, 'sweeping 2D');
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.live.kind === 'none', null, { timeout: 120000 }); await p.waitForTimeout(700);
  let smp = await sampled();
  const sw = smp.filter(x => x.kind === 'sweeping');
  check('sweeping: while the sweep runs the 2D chart is in its sweeping state', sw.length > 3 && sw.every(x => x.live === 'sweep'), JSON.stringify({ n: smp.length, sw: sw.length, first: smp[0], last: smp[smp.length - 1] }));
  check('sweeping: the dots grow as designs finish, never more than the designs done', sw.length > 1 && sw[sw.length - 1].dots > sw[0].dots && sw.every((x, i) => (i === 0 || x.dots >= sw[i - 1].dots) && x.dots <= x.done), JSON.stringify(sw.map(x => [x.dots, x.done]).slice(0, 12)));
  const msgs = sw.map(x => x.msg), changes = sw.filter((x, i) => i > 0 && x.msg !== sw[i - 1].msg);
  const re = new RegExp('^' + T.t('chart.state.sweeping').replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{done}', '([0-9,]+)').replace('{total}', '([0-9,]+)') + '$');
  check('sweeping: the banner reads chart.state.sweeping with done of total', msgs.every(m => re.test(m || '')), JSON.stringify(msgs.slice(0, 3)) + ' ' + re);
  check('sweeping: the banner\'s count moves during the run', changes.length >= 1, JSON.stringify([...new Set(msgs)]));
  // the times the banner's words were set (its data-t, performance.now()), so the sampler's own lag doesn't count
  const ts = [...new Set(sw.map(x => x.mt))].sort((a1, b1) => a1 - b1), gaps = ts.slice(1).map((t, i) => t - ts[i]);
  check('sweeping: the count changes no more than once a second (UI-K4)', gaps.every(g => g >= 900), JSON.stringify(gaps.map(Math.round)));
  check('sweeping: the banner has no button and is no live region; it lets clicks through to the chart (covers no control)', sw.every(x => x.btn === 0 && x.role === null && x.pe === 'none' && /cs-sweeping/.test(x.cls)), JSON.stringify(sw[0]));
  const lvSeq = smp.map(x => x.lv).filter((v, i, a) => i === 0 || v !== a[i - 1]);
  check('sweeping: the chart\'s one live region (from page load) gets chart.state.sweepingSay once in the run, then is emptied when it ends', sw.every(x => x.lv === T.t('chart.state.sweepingSay') && x.lvSame && x.nLive === 1) && lvSeq.filter(v => v === T.t('chart.state.sweepingSay')).length === 1 && smp[smp.length - 1].lv === '', JSON.stringify(lvSeq));
  s = await st(p, 'tradeCanvas');
  const nRows = await p.evaluate(() => __dbg.rows.filter(r => Number.isFinite(r.wood) && Number.isFinite(r.capKg) && !r.noResult).length);
  check('after the sweep: fresh, no banner, and the dots are the results (rows(), less the designs with no result on a result axis, UI-I10)', s.kind === 'fresh' && !s.note && s.dots === nRows && nRows > 0, JSON.stringify({ s, nRows }));
  check('after the sweep: the table of lightest designs is back', await p.evaluate(() => document.querySelectorAll('#frontTbl tbody tr').length > 0));

  // 4b2. an input changed while the sweep runs (#970, UI-S5, WCAG 4.1.3): the results belong to the old inputs, so when the run ends the chart
  // itself is out of date, with its banner, and its live region says so once
  const midRun = async id => {
    await sampler(id);
    await p.evaluate(() => document.getElementById('runSweep').click());
    await p.waitForFunction(id => document.getElementById(id).dataset.chartState === 'sweeping', id, { timeout: 20000 }).catch(() => {});
    await bumpBook(p);
    const mid = await p.evaluate(() => __dbg.live.kind);
    await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.live.kind === 'none', null, { timeout: 120000 }); await p.waitForTimeout(700);
    const says = (await sampled()).map(x => x.lv).filter((v, i, a) => i === 0 || v !== a[i - 1]), e = await st(p, id), want = T.t('chart.state.stale').replace('{what}', T.t('chart.state.whatBookLen'));
    return { mid, e, want, times: says.filter(v => v === want).length, says };
  };
  let M = await midRun('tradeCanvas');
  check('changed in mid-run: the sweep was still running when the book length changed', M.mid === 'sweep', M.mid);
  check('changed in mid-run: at the end the 2D chart is out of date, its dots faded, its banner naming the book length', M.e.kind === 'stale' && M.e.alpha < 0.7 && !!M.e.note && M.e.note.vis && M.e.note.text === M.want && M.e.barStale === true, JSON.stringify(M.e));
  check('changed in mid-run: the chart\'s live region says it once', M.times === 1 && M.e.lv.text === M.want && M.e.lv.same, JSON.stringify(M.says));
  await runSweep(p);
  s = await st(p, 'tradeCanvas');
  check('changed in mid-run, then run again: fresh, no banner', s.kind === 'fresh' && !s.note && s.lv.text === '', JSON.stringify(s));

  // 4c. the live draws' cost (#585 MUST, TE-B-933): the sweep runs on the page's thread and each live draw repaints every finished design, so they
  // are held to at most one a second and none while the chart is off screen; a sweep with the chart on screen takes at most 1.25x the time it takes
  // with the chart hidden (before the fix: 2.5x, 13 s -> 32 s for the starter sweep). Same sweep, same page, one after the other.
  const timed = async () => {
    const d0 = await p.evaluate(() => +document.getElementById('tradeCanvas').dataset.liveDraws || 0);
    const t0 = await p.evaluate(() => { document.getElementById('runSweep').click(); return performance.now(); });
    await p.waitForFunction(() => __dbg.live.kind !== 'none', null, { timeout: 10000 }).catch(() => {});
    await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.live.kind === 'none' && __dbg.rows.length > 0, null, { timeout: 120000 });
    const t1 = await p.evaluate(() => performance.now()), d1 = await p.evaluate(() => +document.getElementById('tradeCanvas').dataset.liveDraws || 0);
    await p.waitForTimeout(300); return { ms: Math.round(t1 - t0), draws: d1 - d0 };
  };
  const goView = async where => { await p.evaluate(w => { const e = document.querySelector(`#shellNav [data-go="${w}"]`); if (e) e.click(); }, where); await p.waitForTimeout(500);
    if (where === 'analysis') { await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="trade"]'); if (e) e.click(); }); await p.waitForTimeout(300); } };
  const tShown = await timed();
  check('live draws: at most one a second while the chart is on screen, and some (the dots do fill in)', tShown.draws >= 1 && tShown.draws <= Math.ceil(tShown.ms / 1000) + 1, JSON.stringify(tShown));
  await goView('truss');
  const tHidden = await timed();
  check('live draws: none while the chart is off screen (the Truss view)', tHidden.draws === 0, JSON.stringify(tHidden));
  await goView('analysis');
  const tShown2 = await timed(), best = Math.min(tShown.ms, tShown2.ms);
  check('live draws: a sweep with the chart on screen takes at most 1.25x the time with it hidden', best <= 1.25 * tHidden.ms, JSON.stringify({ shown: [tShown.ms, tShown2.ms], hidden: tHidden.ms, ratio: +(best / tHidden.ms).toFixed(2) }));
  s = await st(p, 'tradeCanvas');
  check('live draws: back on the chart after those runs, it is fresh', s.kind === 'fresh' && !s.note, JSON.stringify(s));

  // 5. the 3D chart the same, after the switch
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="c3"]'); if (e) e.click(); }); await p.waitForTimeout(500);
  s = await st(p, 'c3Canvas');
  check('3D: fresh after a sweep, dots and no banner', s.kind === 'fresh' && s.dots > 0 && !s.note, JSON.stringify(s));
  await keepsUp(p, 'c3Canvas', '3D');
  await bumpBook(p);
  s = await st(p, 'c3Canvas');
  check('3D out of date: faded dots and the banner naming the book length', s.kind === 'stale' && s.alpha < 0.8 && !!s.note && s.note.text.includes(T.t('chart.state.whatBookLen')) && !!s.lv && s.lv.same && s.lv.text === s.note.text, JSON.stringify(s));
  await axeStage(p, 'out of date 3D');
  await sampler('c3Canvas');
  await runSweep(p);
  smp = await sampled();
  const sw3 = smp.filter(x => x.kind === 'sweeping');
  check('3D sweeping: the 3D chart shows the sweeping banner and growing dots while it runs', sw3.length > 1 && sw3[sw3.length - 1].dots >= sw3[0].dots && sw3.some(x => x.dots > 0) && sw3.every(x => re.test(x.msg || '')), JSON.stringify(sw3.map(x => x.dots).slice(0, 10)));
  s = await st(p, 'c3Canvas');
  check('3D run again: cleared', s.kind === 'fresh' && !s.note, JSON.stringify(s));

  M = await midRun('c3Canvas');
  check('3D changed in mid-run: at the end the 3D chart is out of date, with its banner, said once', M.mid === 'sweep' && M.e.kind === 'stale' && !!M.e.note && M.e.note.text === M.want && M.times === 1, JSON.stringify({ mid: M.mid, e: M.e, says: M.says }));
  await runSweep(p);

  // 6. quick look (UIE-12, TE-B-737; UI-S5 'Quick look: the pilot says so'): after a pilot the banner says the chart shows only its {n} random designs
  // and offers the full search through the pilot box's own handler; the full search clears it
  await p.evaluate(() => { const e = document.querySelector('#chartDimDock [data-cd="trade"]'); if (e) e.click(); }); await p.waitForTimeout(300);
  const idle = () => p.waitForFunction(() => !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden, null, { timeout: 240000 });
  await p.evaluate(() => document.getElementById('bigSearch').click());
  await idle(); await p.waitForTimeout(500);
  s = await st(p, 'tradeCanvas');
  const pilotN = await p.evaluate(() => __dbg.rows.length);
  check('quick look: after a pilot the chart is in its quick-look state', s.kind === 'quick-look', JSON.stringify(s));
  check('quick look: the banner says it shows only the pilot\'s {n} random designs (chart.state.quickLook)', !!s.note && s.note.vis && pilotN > 0 && s.note.text === T.t('chart.state.quickLook').replace('{n}', pilotN.toLocaleString('en-US')), JSON.stringify(s.note));
  check('quick look: the chart\'s one live region (from page load) carries the banner\'s words', !!s.note && !!s.lv && s.lv.same && s.lv.n === 1 && s.lv.role === 'status' && s.lv.live === 'polite' && s.lv.text === s.note.text && s.lv.banner, JSON.stringify(s.lv));
  check('quick look: the dots are full strength (a quick look is not out of date)', s.alpha === s.full, JSON.stringify(s));
  check('quick look: the banner offers the full search (chart.state.goFull)', !!s.note && s.note.btn === T.t('chart.state.goFull'), JSON.stringify(s.note));
  // the same handler as the pilot box's 'Looks right: run the full search…' (#bigFull): both open the same full-search dialog with the same words
  // (the handler sits inside the app's closure, so the test compares what each button does rather than wrapping the function)
  const modal = () => p.evaluate(() => { const m = document.getElementById('bigModal'); return { open: !m.hidden, text: document.getElementById('bigModalText').textContent }; });
  await p.evaluate(() => document.querySelector('#tradeCanvas ~ .chartstate .cs-run').click()); await p.waitForTimeout(200);
  const mChart = await modal();
  check('quick look: the banner\'s button opens the full-search dialog', mChart.open && mChart.text.length > 0, JSON.stringify(mChart).slice(0, 200));
  await p.evaluate(() => document.getElementById('bigNo').click()); await p.waitForTimeout(150);
  const hasBigFull = await p.evaluate(() => !!document.getElementById('bigFull'));
  if (hasBigFull) {
    await p.evaluate(() => document.getElementById('bigFull').click()); await p.waitForTimeout(200);
    const mBox = await modal();
    check('quick look: the pilot box\'s own button opens the very same dialog (one handler, not a copy)', mBox.open && mBox.text === mChart.text, JSON.stringify(mBox).slice(0, 200));
  } else check('quick look: the pilot box\'s own full-search button exists to compare with', false);
  await axeStage(p, 'quick look 2D');
  await p.evaluate(() => document.getElementById('bigGo').click());
  await idle(); await p.waitForTimeout(800);
  s = await st(p, 'tradeCanvas');
  check('after the full search: no banner, the chart is fresh', s.kind === 'fresh' && !s.note, JSON.stringify(s));

  // 6b. what else clears quick look (UI Designer's SHOULD 1 on #573): an input change makes it out of date, a normal Run sweep makes it fresh
  const pilot = async () => { await p.evaluate(() => document.getElementById('bigSearch').click()); await idle(); await p.waitForTimeout(500); return st(p, 'tradeCanvas'); };
  s = await pilot();
  check('quick look again after a second pilot', s.kind === 'quick-look', JSON.stringify(s));
  await bumpBook(p);
  s = await st(p, 'tradeCanvas');
  check('quick look: an input change clears it; the chart is out of date', s.kind === 'stale' && !!s.note && /cs-stale/.test(s.note.cls), JSON.stringify(s));
  s = await pilot();
  check('quick look once more (third pilot)', s.kind === 'quick-look', JSON.stringify(s));
  await runSweep(p);
  s = await st(p, 'tradeCanvas');
  check('quick look: a normal Run sweep clears it; the chart is fresh', s.kind === 'fresh' && !s.note, JSON.stringify(s));

  // 6c. focus (UIE-12b (4), #578): Go in the full-search dialog opened from the quick-look banner: the run starts, the banner gives way to
  // 'sweeping', and focus goes to the bar's Cancel search while it runs (Run sweep is off), never to the page; after the run it is not on the page either
  s = await pilot();
  check('quick look for the focus check', s.kind === 'quick-look', JSON.stringify(s));
  await p.evaluate(() => document.querySelector('#tradeCanvas ~ .chartstate .cs-run').focus());
  await p.keyboard.press('Enter'); await p.waitForTimeout(250);
  await p.evaluate(() => document.getElementById('bigGo').focus()); await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.getElementById('tradeCanvas').dataset.chartState === 'sweeping', null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(400);
  const fRun = await p.evaluate(() => { const a = document.activeElement; return { state: document.getElementById('tradeCanvas').dataset.chartState, id: a ? (a.id || a.tagName) : null, body: a === document.body }; });
  check('Go from the quick-look banner: while the full search runs, focus is on Cancel search, not the page', fRun.state === 'sweeping' && fRun.id === 'bigCancel', JSON.stringify(fRun));
  await idle(); await p.waitForTimeout(800);
  const fEnd = await p.evaluate(() => { const a = document.activeElement; return { state: document.getElementById('tradeCanvas').dataset.chartState, id: a ? (a.id || a.tagName) : null, body: !a || a === document.body, run: !!a && (a.id === 'runSweep' || a.dataset.ic === 'run') }; });
  check('after that full search: the chart is fresh and focus moved on to Run sweep, not the page', fEnd.state === 'fresh' && !fEnd.body && fEnd.run, JSON.stringify(fEnd));

  // 7. nothing saved: no new storage key (TE-B-447)
  check('no chart-state storage key', await p.evaluate(() => !Object.keys(localStorage).some(k => /chartstate|chart\.state/i.test(k))));
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  await ctx.close();

  // 8. the banner is clear of the open windows (UIE-32, #839; UI-S5, UI-W16): its place, the three points of its key, and every point of it
  const ctx2 = await b.newContext({ viewport: { width: 1024, height: 600 } });
  const q = await ctx2.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message));
  await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await q.goto(srv.url, { waitUntil: 'load' }); await q.waitForFunction(() => window.__dbg && (__dbg.rows || []).length > 0 && !document.getElementById('runSweep').disabled, null, { timeout: 60000 }); await q.waitForTimeout(500);
  await q.evaluate(() => { const a = document.getElementById('autoRerun'); if (a && a.checked) { a.checked = false; a.dispatchEvent(new Event('change', { bubbles: true })); } document.querySelector('#shellNav [data-go="analysis"]').click(); });
  await bumpBook(q);
  const win = (id, v) => q.evaluate(([id, v]) => window.__shell.setState(id, v), [id, v]);
  const dim = d => q.evaluate(d => document.querySelector(`#chartDimDock [data-cd="${d}"]`).click(), d);
  const where = () => q.evaluate(() => {
    const cv = ['tradeCanvas', 'c3Canvas'].map(i => document.getElementById(i)).find(c => c.getClientRects().length), el = cv.parentElement.querySelector(':scope > .chartstate'); if (!el) return { kind: null };
    // a sweeping banner lets clicks through, so elementFromPoint would pass it by: for the look only, let it be hit
    const pe = el.style.pointerEvents; el.style.pointerEvents = 'auto';
    const n = el.getBoundingClientRect(), c = cv.getBoundingClientRect(), k = el.querySelector('.cs-run'), over = new Set();
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 6; j++) { const x = n.left + 5 + (n.width - 10) * i / 24, y = n.top + 5 + (n.height - 10) * j / 6, t = document.elementFromPoint(x, y); if (!t || !el.contains(t)) { const w = t && (t.closest('.s-pan, .tabE, .te-toast') || t); over.add(w ? w.id || w.className || w.tagName : 'outside'); } }
    const r = k && k.getBoundingClientRect(), key = k && [r.left + 4, r.left + r.width / 2, r.right - 4].map(x => document.elementFromPoint(x, r.top + r.height / 2) === k);
    el.style.pointerEvents = pe;
    return { kind: el.dataset.kind, id: cv.id, box: [n.left, n.top, n.right, n.bottom].map(Math.round), over: [...over], key, mid: Math.round((n.left + n.right) / 2 - (c.left + c.right) / 2), up: Math.round(c.bottom - n.bottom), own: el.style.left };
  });
  const clear = w => !!w.kind && w.over.length === 0 && (!w.key || w.key.every(Boolean));
  for (const [w, h, pip, dr] of [[1024, 600, 'W'], [1024, 768, 'W'], [1100, 700, 'T', 'W'], [600, 400, 'W']]) {   // 600 x 400: no stretch is as wide as the note, so it is made narrower
    await q.setViewportSize({ width: w, height: h }); await win('pip', pip); if (dr) await win('drawing', dr);
    for (const d of ['trade', 'c3']) {
      await dim(d); await q.waitForTimeout(700); const at = await where();
      check(`out of date ${w}x${h}, ${d === 'c3' ? '3D' : '2D'}, small view ${pip === 'W' ? 'open' : 'folded'}: the note and its whole key are clear of every window`, at.kind === 'stale' && clear(at), JSON.stringify(at));
    }
    if (dr) await win('drawing', 'I');
  }
  await q.setViewportSize({ width: 1366, height: 768 }); await win('pip', 'W'); await q.waitForTimeout(700);
  let at = await where();
  check('out of date 1366x768, small view open: nothing covers the note, so it is where it was (centred, 108 px up)', clear(at) && Math.abs(at.mid) <= 1 && at.up === 108 && at.own === '', JSON.stringify(at));
  // it only moves: the same element, focus still on its key, the live region not written again; and it goes back
  await dim('trade'); await win('pip', 'T'); await q.setViewportSize({ width: 1024, height: 768 }); await q.waitForTimeout(700);
  const before = await where();
  await q.evaluate(() => { const el = document.querySelector('#tradeCanvas ~ .chartstate'), lv = document.querySelector('#tradeCanvas ~ .cs-live'); window.__note = el; window.__said = 0; new MutationObserver(m => { window.__said += m.length; }).observe(lv, { childList: true, characterData: true, subtree: true }); el.querySelector('.cs-run').focus(); });
  await win('pip', 'W'); await q.waitForTimeout(700); at = await where();
  const kept = await q.evaluate(() => ({ same: document.querySelector('#tradeCanvas ~ .chartstate') === window.__note, focus: document.activeElement === window.__note.querySelector('.cs-run'), said: window.__said }));
  check('the small view opens over the note: the note moves clear of it', clear(at) && at.box[0] < before.box[0], JSON.stringify([before, at]));
  check('it only moved: the same note, focus still on its key, nothing read out again', kept.same && kept.focus && kept.said === 0, JSON.stringify(kept));
  await win('pip', 'T'); await q.waitForTimeout(700); at = await where();
  check('the small view folds: the note goes back to its place', JSON.stringify(at.box) === JSON.stringify(before.box) && at.own === '', JSON.stringify([before, at]));
  // a toast that is up when the note moves ends clear of it (UI-W10)
  await q.evaluate(() => window.__shell.toasts.show({ text: 'Changed h 70 → 80', undo: () => {} })); await win('pip', 'W'); await q.waitForTimeout(700);
  const tn = await q.evaluate(() => { const t = [...document.querySelectorAll('.te-toast')].find(e => !e.hidden && e.textContent.trim()), r = e => { const x = e.getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom].map(Math.round); }; return t ? { t: r(t), n: r(document.querySelector('#tradeCanvas ~ .chartstate')) } : null; });
  check('a toast that is up when the note moves ends clear of the note', !!tn && (tn.t[2] <= tn.n[0] || tn.t[0] >= tn.n[2] || tn.t[3] <= tn.n[1] || tn.t[1] >= tn.n[3]), JSON.stringify(tn));
  // every built-in theme, one size
  await q.setViewportSize({ width: 1024, height: 600 });
  const off = []; for (const id of await q.$$eval('#themeSel option', o => o.map(x => x.value))) {
    await q.evaluate(id => { const s = document.getElementById('themeSel'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, id); await q.waitForTimeout(600);
    const w = await where(); if (w.kind !== 'stale' || !clear(w)) off.push([id, w]);
  }
  check('out of date 1024x600, small view open, in every built-in theme: the note and its key are clear', off.length === 0, JSON.stringify(off));
  // the sweeping and quick-look banners have the same place
  await q.evaluate(() => document.getElementById('runSweep').click());
  await q.waitForFunction(() => document.getElementById('tradeCanvas').dataset.chartState === 'sweeping', null, { timeout: 20000 }).catch(() => {}); at = await where();
  check('sweeping 1024x600, small view open: the banner is clear', at.kind === 'sweeping' && clear(at), JSON.stringify(at));
  await q.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.live.kind === 'none', null, { timeout: 120000 }); await bumpBook(q);
  // the pilot starts with focus on the out-of-date note's key: that note goes, and one new banner comes, not two on top of each other
  await q.evaluate(() => { document.querySelector('#tradeCanvas ~ .chartstate .cs-run').focus(); document.getElementById('bigSearch').click(); });
  await q.waitForFunction(() => document.getElementById('tradeCanvas').dataset.chartState === 'quick-look', null, { timeout: 120000 }).catch(() => {}); await q.waitForTimeout(700); at = await where();
  check('quick look 1024x600, small view open: the banner and its whole key are clear', at.kind === 'quick-look' && clear(at), JSON.stringify(at));
  const n1 = await q.evaluate(() => document.querySelectorAll('#tradeCanvas ~ .chartstate').length);
  check('quick look after focus was on the out-of-date note: one banner', n1 === 1, String(n1));
  check('no page errors (the banner clear of the windows)', q.errs.length === 0, q.errs.join(' | '));
  await ctx2.close();
} finally {
  await b.close(); srv.close();
}
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} chart-state checks passed`);
process.exit(bad.length ? 1 : 0);
