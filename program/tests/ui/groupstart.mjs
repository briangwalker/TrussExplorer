// BPD-57 (#767, TE-B-1958; UI-C10): the Analysis charts start coloured. With no Group by picked, Group by starts at panels; a sweep with one
// panels value starts at the first swept input, in Inputs order, with 2 to 8 values; none has: 'nothing'. It is worked out again after each
// sweep until the person picks something; from then on their choice, 'nothing' included, is saved and kept.
import { serve, browser, checker } from './harness.mjs';

const KEY = 'se310-truss-v5';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
// note every colour the charts fill with, so 'coloured by group' is read from what was drawn, not from the setting
const spyFill = `(() => { const P = CanvasRenderingContext2D.prototype, d = Object.getOwnPropertyDescriptor(P, 'fillStyle'); window.__fills = {};
  Object.defineProperty(P, 'fillStyle', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); const id = this.canvas.id; if (id) (window.__fills[id] = window.__fills[id] || new Set()).add(String(v)); } }); })();`;
const ready = async p => { await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 }); };
const rowsIn = async p => { await p.waitForFunction(() => __dbg.rows.length > 0 && !document.getElementById('runSweep').disabled, null, { timeout: 120000 }); await p.waitForTimeout(400); };
const open = async (scheme = 'light', seed = null) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme }); await ctx.addInitScript(spyFill);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.goto(srv.url, { waitUntil: 'load' }); await ready(p);
  if (seed) {   // an older save: this page's own state with the Group by of the time, and no flag; no saved sweep to restore
    await p.evaluate(([k, g]) => { const o = JSON.parse(JSON.stringify(__dbg.S)); delete o.c3.groupPicked; if (g === null) delete o.groupBy; else o.groupBy = g;
      localStorage.setItem(k, JSON.stringify(o)); }, [KEY, seed.groupBy]);
    await p.reload({ waitUntil: 'load' }); await ready(p);
  }
  return p;
};
const chart = async (p, cd) => {
  await p.evaluate(() => { const e = document.querySelector('#shellNav [data-go="analysis"]'); if (e) e.click(); });
  await p.evaluate(cd => document.querySelector(`#chartDimDock [data-cd="${cd}"]`).click(), cd); await p.waitForTimeout(300);
};
const sweep = async p => { await p.evaluate(() => document.getElementById('runSweep').click()); await p.waitForTimeout(100); await rowsIn(p); };
const setSw = (p, id, on) => p.evaluate(([id, on]) => { const c = document.getElementById(id); if (c.checked !== on) { c.checked = on; c.dispatchEvent(new Event('change', { bubbles: true })); } }, [id, on]);
const setVal = (p, o) => p.evaluate(o => Object.keys(o).forEach(id => { const e = document.getElementById(id); e.value = o[id]; e.dispatchEvent(new Event('input', { bubbles: true })); }), o);
// what is on the chart now: the box, its words, the key's groups and which group colours the canvas was filled with
const look = (p, cv, lg) => p.evaluate(([cv, lg]) => {
  window.__fills = {}; __dbg.drawTrackers();
  const cs = getComputedStyle(document.getElementById('stage')), g = [1, 2, 3, 4, 5, 6, 7, 8].map(i => cs.getPropertyValue('--g' + i).trim()), sel = document.getElementById('groupBy');
  return { S: __dbg.S.groupBy, box: sel.value, word: sel.selectedOptions[0].textContent, key: [...document.querySelectorAll('#' + lg + ' [data-g]')].map(e => e.dataset.g),
    // only passing dots take their group's colour (fails are grey), so expect one colour per group with a passing design
    pass: new Set(__dbg.rows.filter(r => r.passes).map(r => sel.value === 'overlap' ? Math.round(r.overlap) : r[sel.value])).size, colours: g.filter(c => window.__fills[cv] && window.__fills[cv].has(c)).length };
}, [cv, lg]);
// 'none' draws every passing dot in the one accent colour (which may also be a group colour)
const is = (L, g, n) => L.S === g && L.box === g && (g === 'none' ? L.key.length === 0 && L.colours <= 1 : L.key.length === n && L.pass > 1 && L.colours === L.pass);
const saved = p => p.evaluate(k => { const o = JSON.parse(localStorage.getItem(k)); return { groupBy: o.groupBy, picked: (o.c3 || {}).groupPicked }; }, KEY);

try {
  for (const scheme of ['light', 'dark']) {
    const p = await open(scheme);
    check(`${scheme}: fresh profile, before the first sweep: the box reads panels`, await p.evaluate(() => document.getElementById('groupBy').value === 'panels'));
    await rowsIn(p);
    const nP = await p.evaluate(() => new Set(__dbg.rows.map(r => r.panels)).size);
    for (const [cd, cv, lg] of [['trade', 'tradeCanvas', 'tradeLegend'], ['c3', 'c3Canvas', 'c3Legend']]) {
      await chart(p, cd); const L = await look(p, cv, lg);
      check(`${scheme}: fresh profile, default sweep, ${cd === 'c3' ? '3D' : '2D'}: dots coloured by panels, the key shows the ${nP} groups, the box reads panels`, nP > 1 && is(L, 'panels', nP) && L.word === 'panels' && L.key.every(k => /panels$/.test(k)), JSON.stringify(L));
    }
    check(`${scheme}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.context().close();
  }

  // the fallback, worked out again after each sweep
  const p = await open(); await rowsIn(p); await chart(p, 'trade');
  const order = await p.evaluate(() => {   // Inputs order, read off the page: each group choice's own sweep switch
    const SWK = { pattern: 'P', height: 'H', topEnd: 'T', curve: 'D', botEnd: 'Q', panels: 'N', ratio: 'R', sideAngle: 'A', claw: 'C', brace: 'B', supportOffset: 'S', bookKg: 'M', loadShape: 'L', loadX: 'X', tilt3: 'Y', width3: 'W', ties3: 'U', brace3: 'Z' };
    const el = g => g === 'overlap' ? document.getElementById('swVaryOv') : g.startsWith('c_') ? document.getElementById('chsw_' + g.slice(2)) : document.getElementById('swOn' + SWK[g]);
    const gs = [...document.getElementById('groupBy').options].map(o => o.value).filter(v => v !== 'none');
    return { missing: gs.filter(g => !el(g)), gs: gs.filter(el).sort((x, y) => el(x).compareDocumentPosition(el(y)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1) };
  });
  const src = (await p.content()).match(/const GROUP_ORDER = \[([^\]]*)\]/);
  const list = src ? src[1].match(/'([^']+)'/g).map(s => s.slice(1, -1)) : [];
  check('GROUP_ORDER is every Group by choice but panels, in the Inputs window\'s order', order.missing.length === 0 && JSON.stringify(list) === JSON.stringify(order.gs.filter(g => g !== 'panels')), JSON.stringify({ list, page: order }));

  await setSw(p, 'swOnN', false); await setVal(p, { swH0: 20, swH1: 100, swHs: 5 }); await sweep(p);   // height: 17 values
  let L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('one panels value: the first swept input with 2 to 8 values is pattern', is(L, 'pattern', 4), JSON.stringify(L));
  await setSw(p, 'swOnP', false); await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('then no pattern either: height has 17 values, so it is passed over for the curve (7)', is(L, 'curve', 7), JSON.stringify(L));
  await setSw(p, 'swOnD', false); await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('then no curve either: overlap (5)', is(L, 'overlap', 5), JSON.stringify(L));
  await setSw(p, 'swVaryOv', false); await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('only height, 17 values: nothing has 2 to 8, so the chart is uncoloured', is(L, 'none') && L.word === 'nothing', JSON.stringify(L));
  await setVal(p, { swHs: 20 }); await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('height with 5 values: grouped by height', is(L, 'height', 5), JSON.stringify(L));
  await p.waitForTimeout(1500);   // the app saves a sweep 0.8 s after it is drawn
  await p.reload({ waitUntil: 'load' }); await ready(p); await rowsIn(p); await chart(p, 'trade'); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('a reload restores the sweep and its worked-out group', is(L, 'height', 5), JSON.stringify(L));
  await setSw(p, 'swOnN', true); await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('panels swept again after that reload: back to panels (a worked-out start never counts as picked)', L.S === 'panels' && L.box === 'panels' && L.key.length > 1 && L.pass > 1 && L.colours === L.pass, JSON.stringify(L));

  // the person picks 'nothing' (real keys, so a trusted change): kept over a reload and a new sweep
  await p.focus('#groupBy'); await p.keyboard.press('Home'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  L = await look(p, 'tradeCanvas', 'tradeLegend'); let s = await saved(p);
  check('the person picks nothing: uncoloured, and saved as picked', is(L, 'none') && s.groupBy === 'none' && s.picked === 1, JSON.stringify({ L, s }));
  await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('nothing picked, a new sweep: stays nothing', is(L, 'none'), JSON.stringify(L));
  await p.reload({ waitUntil: 'load' }); await ready(p); await rowsIn(p); await chart(p, 'trade'); await sweep(p); L = await look(p, 'tradeCanvas', 'tradeLegend');
  check('nothing picked, a reload and a new sweep: stays nothing', is(L, 'none'), JSON.stringify(L));
  // the flag is a screen setting: the bridge the app writes out (its own backups use the same bridgeState as files and codes) has none of it
  await p.waitForTimeout(700);
  const bk = await p.evaluate(() => localStorage.getItem('se310-truss-backups') || '');
  check('the flag and Group by are not in the saved-out bridge', bk.length > 100 && !/groupPicked|groupBy|"c3"/.test(bk), `${bk.length} characters`);
  check('fallback and picks: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.context().close();

  // saves from before this change
  for (const [was, want, why] of [['pattern', 'pattern', 'counts as picked'], ['none', 'panels', 'was only the default, so it counts as not picked'], [null, 'panels', 'has no Group by at all, so nothing was picked']]) {
    const q = await open('light', { groupBy: was }); await rowsIn(q); await chart(q, 'trade'); await sweep(q);
    L = await look(q, 'tradeCanvas', 'tradeLegend'); s = await q.evaluate(() => __dbg.S.c3.groupPicked);
    check(`an old save with ${was === null ? 'no Group by' : `'${was}'`} ${why}: ${want}`, L.S === want && L.box === want && L.key.length > 1 && L.pass > 1 && L.colours === L.pass && s === (was === 'pattern' ? 1 : 0), JSON.stringify({ L, picked: s }));
    check(`an old save with ${was === null ? 'no Group by' : `'${was}'`}: no script errors`, q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
    await q.context().close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} group start checks passed`);
process.exit(bad ? 1 : 0);
