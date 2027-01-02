// BPD-33 (TE-B-1174): every action key gets its level from ui-spec's Key levels table (UI-A22): data-level="main" or "quiet",
// none = normal. A level changes the look only (UI-T2), at most one main key in each group, the stale note's Re-run sweep is main only
// while the results are out of date, and Wireframe's two rules carry ART-S11's values. One page load; themes switch in place.
// KEYLEVELS_HTML=<file> runs it against another build (e.g. the base) to see the checks go red by name.
import { serve, browser, openPage, waitRows, checker, ROOT } from './harness.mjs';
import { readFileSync } from 'fs';
import path from 'path';

const t0 = Date.now();
const srv = await serve(process.env.KEYLEVELS_HTML || undefined, { shell: true });
const b = await browser();
const check = checker();

// the Key levels table (ui-spec 1.5.21), by the code's ids and hooks; keys whose words the table names but that have no id use their hook
const MAIN = ['#runSweep', '#rcGo', '#logDesign', '#docGo', '#saveGo', '#saveFbCopy', '#abGo', '#bigGo', '#saveBridge', '#dlPy', '#dockMenu [data-click="openDocs"]'];
const QUIET = ['#bigCancel', '#bigRestore', '#saveSweepFile', '#loadSweepFile', '#saveSweepTsweep', '#docX', '#docResetJ', '#docNo', '#saveNo', '#saveFbClose',
  '#fixNo', '#abNo', '#bigNo', '#toggleData', '#toggleData2', '#refineTgl', '#refClear', '#zoomReset', '#tradeCsv', '#sheetCsv', '#clearLog', '#c3Reset', '#resetMat',
  '#hideStats', '#loadBridge', '#copyPy', '#kbReset', '#sweepMore', '.fsbtn', '[data-pre]',
  ...['saveBridge', 'loadBridge', 'saveSweepFile', 'loadSweepFile', 'saveSweepTsweep', 'dlPy', 'copyPy', 'dlCsv'].map(k => `#dockMenu [data-click="${k}"]`)];
const NORMAL = ['#abOpen', '#bigSearch', '#docMini', '#docBendGo', '#saveFbRetry', '#abRun', '#logHere', '#saveSweep', '#findStableMenu'];
const levels = (p, sels) => p.evaluate(sels => sels.map(q => { const all = [...document.querySelectorAll(q)]; return { q, n: all.length, lv: [...new Set(all.map(e => e.dataset.level || ''))].join('|') }; }), sels);
const expectLevel = async (p, sels, want, where) => {
  for (const r of await levels(p, sels)) check(`(1) ${where}: ${r.q} is ${want || 'normal (no data-level)'} (UI-A22 Key levels)`, r.n > 0 && r.lv === want, JSON.stringify(r));
};
// at most one main key in each group: a row of keys / a note (the keys' own parent) and a dialog
const groups = p => p.evaluate(() => { const bad = []; const seen = new Set();
  document.querySelectorAll('.btn[data-level="main"]').forEach(k => { for (const g of [k.parentElement, k.closest('.modal')]) { if (!g || seen.has(g)) continue; seen.add(g);
    const n = (g.classList.contains('modal') ? g.querySelectorAll('.btn[data-level="main"]') : [...g.children].filter(c => c.matches('.btn[data-level="main"]'))).length;
    if (n > 1) bad.push((g.id || g.className || g.tagName) + ': ' + n); } });
  return bad; });
const pick = (p, id) => p.evaluate(id => { const s = document.getElementById('themeSel'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, id);
// every visible key with a level: its box with the level on, then with every data-level taken off (today's normal look), then put back
const boxes = p => p.evaluate(async () => {
  const ks = [...document.querySelectorAll('.btn[data-level]')].filter(e => e.getBoundingClientRect().width > 0 && !e.closest('[hidden]'));
  const r = () => ks.map(e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(v => +v.toFixed(2)).join(','); });
  const on = r(), lv = ks.map(e => e.dataset.level); ks.forEach(e => delete e.dataset.level); const off = r(); ks.forEach((e, i) => { e.dataset.level = lv[i]; });
  return { n: ks.length, diff: ks.map((e, i) => on[i] !== off[i] ? `${e.id || e.textContent.trim().slice(0, 20)} ${lv[i]}: ${off[i]} -> ${on[i]}` : '').filter(Boolean) };
});
const place = async (p, where) => {
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  if (where === 'analysis') await p.evaluate(() => document.querySelector('#shellNav [data-go="analysis"]').click());
  if (where === 'truss') await p.evaluate(() => { const e = document.querySelector('#shellNav [data-go="truss"]'); if (e) e.click(); });
  await p.waitForTimeout(400);
  if (where === 'truss') await p.evaluate(() => { const m = document.getElementById('sweepMore'); if (m && m.getAttribute('aria-expanded') !== 'true') m.click(); });
  if (where === 'menu') await p.evaluate(() => document.getElementById('dockBtn').click());
  await p.waitForTimeout(250);
};

try {
  const p = await openPage(b, srv.url, { width: 1366, height: 900 }); await waitRows(p); await p.waitForTimeout(300);
  // (1) the table's levels, place by place
  await place(p, 'truss');
  await expectLevel(p, MAIN, 'main', 'static keys'); await expectLevel(p, QUIET, 'quiet', 'static keys'); await expectLevel(p, NORMAL, '', 'static keys');
  await place(p, 'menu');
  await p.evaluate(() => { const r = document.getElementById('reportBugBtn'); if (r) r.click(); }); await p.waitForTimeout(300);
  await expectLevel(p, ['#bugGo'], 'main', 'Report a bug'); await expectLevel(p, ['#bugCancel', '#bugX'], 'quiet', 'Report a bug');
  await expectLevel(p, ['#reportBugBtn'], '', 'Report a bug');
  await p.evaluate(() => { const x = document.getElementById('bugCancel'); if (x) x.click(); }); await p.keyboard.press('Escape');
  // the LP output's two keys show only with ?lp=1 (UIE-64): the same levels, and no box that moves with them
  { const q = await openPage(b, srv.url + '?lp=1', { width: 1366, height: 900 }); await place(q, 'menu');
    await expectLevel(q, ['#dlLp'], 'main', '?lp=1'); await expectLevel(q, ['#dockMenu [data-click="dlLp"]'], 'quiet', '?lp=1');
    const g = await groups(q), bx = await boxes(q);
    check('(2) ?lp=1 menu: at most one main key in each group (UI-A22)', !g.length, JSON.stringify(g));
    check('(4) ?lp=1 menu: the LP row is on screen and no key\'s box moves with its level (UI-T2)', await q.isVisible('#dockMenu [data-click="dlLp"]') && bx.n > 0 && !bx.diff.length, JSON.stringify(bx.diff));
    await q.close(); }
  // keys made in JS for states a page load can't reach quickly (a pilot's end, a stopped search, an unstable bridge, the ✎ pop-up):
  // the attribute is in the template that makes them, as the row asks ("where they are made")
  const src = f => readFileSync(path.join(ROOT, 'src', 'app', f), 'utf8');
  const made = [['30-drawing.js', 'data-level="main" id="dpClose"'], ['30-drawing.js', 'data-level="main" data-findstable="1"'], ['30-drawing.js', 'data-level="quiet" data-del='],
    ['30-drawing.js', 'data-level="quiet" data-unf='], ['60-sweep.js', 'data-level="main" id="bigFull"'], ['60-sweep.js', 'data-level="quiet" id="bigDiscard"'],
    ['70-charts.js', "btn.dataset.level = 'main'"], ['70-charts.js', 'data-level="quiet" data-hideall'], ['70-charts.js', 'data-level="quiet" data-best='],
    ['70-charts.js', 'data-level="quiet" data-del="${i}" aria-label="Delete saved sweep'], ['80-view3d.js', 'data-level="quiet" data-h='],
    ['85-sweep-sheets.js', 'data-level="main" id="abDoneRun"'], ['85-sweep-sheets.js', 'data-level="quiet" id="abDoneUndo"'],
    ['95-keep-safe.js', 'data-level="main" id="ckResume"'], ['95-keep-safe.js', 'data-level="quiet" id="ckDrop"']];
  if (!process.env.KEYLEVELS_HTML) for (const [f, s] of made) check(`(1) made in ${f}: ${s}`, src(f).includes(s));
  for (const [f, id] of [['30-drawing.js', 'dpShow'], ['95-keep-safe.js', 'rerunOld'], ['50-files.js', 'useSweepSetup']]) if (!process.env.KEYLEVELS_HTML) check(`(1) made in ${f}: ${id} stays normal (no data-level)`, !new RegExp(`data-level="[a-z]+" id="${id}"`).test(src(f)));

  // (3) the stale note's Re-run sweep: main while the results are out of date, no attribute after a fresh sweep
  const stale = () => p.evaluate(() => [...document.querySelectorAll('.staleRun')].map(e => e.dataset.level || '').join('|'));
  await place(p, 'truss');
  check('(3) fresh results: no Re-run sweep has a level', /^\|?$/.test(await stale()) || (await stale()).split('|').every(x => x === ''), await stale());
  await p.evaluate(() => { const e = document.getElementById('autoRerun'); if (e && e.checked) { e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); } });
  await p.evaluate(() => { const i = [...document.querySelectorAll('#sweepRanges input, .swRow input, input[id^="sw"]')].find(x => x.type === 'number' && x.offsetParent); if (i) { i.value = String(+i.value + 1); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } });
  await p.waitForFunction(() => [...document.querySelectorAll('.staleMsg')].some(e => !e.hidden), null, { timeout: 8000 }).catch(() => {});
  const st = await stale();
  check('(3) out of date: every Re-run sweep is main (UI-A22)', st.split('|').every(x => x === 'main') && st !== '', st);
  check('(2) out of date: still at most one main key in each group', !(await groups(p)).length, JSON.stringify(await groups(p)));
  // UI Designer SHOULD (TE-B-1186): the stale Re-run sweep's box as main and as normal, per theme (it changes level live)
  const reRun = [];
  const themes = await p.$$eval('#themeSel option', o => o.map(x => x.value));
  for (const th of themes) { await pick(p, th); await p.waitForTimeout(250);
    reRun.push(th + ' ' + await p.evaluate(() => { const e = [...document.querySelectorAll('.staleRun')].find(x => x.getBoundingClientRect().width > 0); if (!e) return 'not on screen';
      const m = e.getBoundingClientRect(); delete e.dataset.level; const n = e.getBoundingClientRect(); e.dataset.level = 'main'; return `main ${m.width.toFixed(2)}x${m.height.toFixed(2)} normal ${n.width.toFixed(2)}x${n.height.toFixed(2)}`; })); }
  console.log('-- Re-run sweep box: ' + reRun.join('; '));
  check('(4) the stale Re-run sweep keeps its box as main and as normal in every theme (UI-T2)', reRun.every(s => { const m = s.match(/main (\S+) normal (\S+)/); return !m || m[1] === m[2]; }), reRun.join('; '));
  await pick(p, themes[0]);
  await p.evaluate(() => document.getElementById('runSweep').click());
  await p.waitForFunction(() => [...document.querySelectorAll('.staleMsg')].every(e => e.hidden), null, { timeout: 60000 }).catch(() => {});
  check('(3) after a fresh sweep: Re-run sweep has no data-level', (await stale()).split('|').every(x => x === ''), await stale());

  // (2) and (4): every built-in theme, light and dark, at 1366 and 1024, in the Truss place (Sweep settings open), Analysis and the ☰ menu
  for (const scheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme: scheme });
    for (const th of themes) { await pick(p, th); await p.waitForTimeout(200);
      for (const w of [1366, 1024]) { await p.setViewportSize({ width: w, height: w === 1366 ? 900 : 768 }); await p.waitForTimeout(200);
        for (const where of ['truss', 'analysis', 'menu']) { await place(p, where);
          const g = await groups(p), bx = await boxes(p), tag = `${th} ${scheme} ${w} ${where}`;
          check(`(2) ${tag}: at most one main key in each group (UI-A22)`, !g.length, JSON.stringify(g));
          check(`(4) ${tag}: no key's box moves with its level (UI-T2)`, bx.n > 0 && !bx.diff.length, JSON.stringify(bx.diff.length ? bx.diff : bx.n));
        } } } }
  await p.emulateMedia({ colorScheme: 'light' }); await p.setViewportSize({ width: 1366, height: 900 });

  // (5) Wireframe: ART-S11's values and main's contrast
  await pick(p, 'wireframe'); await place(p, 'truss');
  const look = await p.evaluate(() => { const s = q => { const e = document.querySelector(q), c = getComputedStyle(e); return { bg: c.backgroundColor, bc: c.borderTopColor, bw: c.borderTopWidth, fg: c.color, fw: c.fontWeight, sh: c.boxShadow }; };
    return { main: s('#runSweep'), quiet: s('#saveSweepFile') }; });
  const rgb = s => (s.match(/[\d.]+/g) || []).map(Number), lum = c => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, c) => { const x = lum(rgb(a)), y = lum(rgb(c)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const M = look.main, Q = look.quiet;
  check('(5) Wireframe main: strong #7a4f1c face, white words, weight 600 (ART-S11 fallback: 700 grows a key sized by its words), a 3 px #4e3210 under-edge (ART-S11)', M.bg === 'rgb(122, 79, 28)' && M.fg === 'rgb(255, 255, 255)' && M.fw === '600' && /rgb\(78, 50, 16\) 0px 3px 0px/.test(M.sh), JSON.stringify(M));
  check(`(5) Wireframe main: its words are 4.5:1 or more on its face (${ratio(M.fg, M.bg).toFixed(2)}:1)`, ratio(M.fg, M.bg) >= 4.5, JSON.stringify(M));
  check('(5) Wireframe quiet: flat, a 1 px #7f8893 outline, #1d232a words, no shadow (ART-S11)', Q.bg === 'rgba(0, 0, 0, 0)' && Q.bc === 'rgb(127, 136, 147)' && Q.bw === '1px' && Q.fg === 'rgb(29, 35, 42)' && Q.sh === 'none', JSON.stringify(Q));
  check('(5) no page errors', !p.errs.length, p.errs.join(' | '));
} catch (e) { check('keylevels ran to the end', false, e.stack || String(e)); }
console.log(`-- keylevels.mjs took ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} key level checks pass`);
process.exit(bad.length ? 1 : 0);
