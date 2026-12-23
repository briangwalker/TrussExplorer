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
const open = async (scheme = 'light', seed = null, viewport = { width: 1440, height: 900 }) => {
  const ctx = await b.newContext({ viewport, colorScheme: scheme }); await ctx.addInitScript(spyFill);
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
  // BPD-60 (#794, UI-W11): folded to icons, the Chart key shows one swatch per group: the open key's order, colours and names, whole and
  // on the page, following Group by, a hidden group and a new sweep at once
  const fold = q => q.evaluate(() => {
    const D = document.getElementById('win-drawing'), box = D.querySelector('.s-icons'), dr = D.getBoundingClientRect();
    const norm = c => { const i = document.createElement('i'); i.style.background = c; return i.style.background; };
    const lg = [...D.querySelectorAll('.s-bd .legend .swatch')].map(e => ({ n: e.parentElement.textContent.trim(), c: norm(e.style.background), off: e.parentElement.classList.contains('off') }));
    const hit = (x, y, e) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
    const sw = [...box.querySelectorAll('.te-keysw')].map(e => { const r = e.getBoundingClientRect(), i = e.firstElementChild;
      return { n: e.getAttribute('aria-label'), tip: e.title, c: norm(i.style.background), off: e.getAttribute('aria-pressed') === 'false', tag: e.tagName, w: r.width, h: r.height,
        whole: r.left >= dr.left && r.right <= dr.right && r.top >= dr.top && r.bottom <= dr.bottom && [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]].every(([x, y]) => hit(x, y, e)) }; });
    const over = ['#win-sweep', '#win-view', '#win-inputs', '#win-pip', '#resCard', '.tabE:not([hidden])'].flatMap(k => [...document.querySelectorAll(k)]).filter(e => e.getClientRects().length).filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < dr.right - .5 && r.right > dr.left + .5 && r.top < dr.bottom - .5 && r.bottom > dr.top + .5; }).map(e => e.id || e.dataset.tab);
    return { state: D.dataset.state, lg, sw, over, box: [dr.left, dr.top, dr.right, dr.bottom].map(Math.round), on: dr.left >= 0 && dr.top >= 0 && dr.right <= innerWidth && dr.bottom <= innerHeight, icons: box.children.length };
  });
  const same = F => F.state === 'I' && F.lg.length > 0 && F.sw.length === F.lg.length && F.icons === F.lg.length && F.lg.every((g, i) => g.n === F.sw[i].n && g.n === F.sw[i].tip && g.c === F.sw[i].c && g.off === F.sw[i].off);
  const whole = F => F.on && F.sw.length > 0 && F.over.length === 0 && F.sw.every(s => s.whole && s.w >= 24 && s.h >= 24);
  const small = async (scheme, theme) => {   // opened at that size, as a new person there has it (the PIP as its tab, UI-W15)
    const q = await open(scheme, null, { width: 1024, height: 600 }); await rowsIn(q);
    await q.evaluate(t => __shell.applyTheme(t), theme); await q.waitForTimeout(300); return q;
  };
  // the 3 px ring (UI-K4), on the pixels: the swatch focused against not focused. Per side: how many whole px of it show just outside the
  // swatch (a px counts when focus changed 30 % of the side's straight middle, as Notebook's ring is dashed), and if it reaches another swatch or leaves the key
  const ring = async (q, n) => {
    await q.focus('#win-drawing [data-step="grow"]'); await q.keyboard.press('Tab');   // real keys, so the ring is the keyboard's
    for (let i = 1; i < n; i++) await q.keyboard.press('Tab');
    await q.waitForTimeout(150);
    const g = await q.evaluate(n => { const all = [...document.querySelectorAll('#win-drawing .te-keysw')], e = all[n - 1], c = getComputedStyle(e), r = e.getBoundingClientRect(), o = parseFloat(c.outlineOffset) + parseFloat(c.outlineWidth), k = document.querySelector('#win-drawing .s-icons').getBoundingClientRect();
      return { on: document.activeElement === e && e.matches(':focus-visible'), w: parseFloat(c.outlineWidth), x: r.left, y: r.top, s: r.width,
        over: all.filter(t => t !== e).map(t => t.getBoundingClientRect()).filter(t => t.left < r.right + o - .1 && t.right > r.left - o + .1 && t.top < r.bottom + o - .1 && t.bottom > r.top - o + .1).length,
        inside: r.left - o >= k.left - .1 && r.right + o <= k.right + .1 && r.top - o >= k.top - .1 && r.bottom + o <= k.bottom + .1 }; }, n);
    const m = 8, X = Math.round(g.x), Y = Math.round(g.y), clip = { x: X - m, y: Y - m, width: 24 + 2 * m, height: 24 + 2 * m };
    const A = await q.screenshot({ clip }); await q.evaluate(() => document.activeElement.blur()); await q.waitForTimeout(150); const B = await q.screenshot({ clip });
    g.px = await q.evaluate(async ([a, b, m]) => {
      const read = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
      const P = await read(a), Q = await read(b), W = P.width, E = W - m, diff = (x, y) => { const k = (y * W + x) * 4; return Math.abs(P.data[k] - Q.data[k]) + Math.abs(P.data[k + 1] - Q.data[k + 1]) + Math.abs(P.data[k + 2] - Q.data[k + 2]) > 60; };
      const side = at => { let n = 0; for (let d = 0; d < m; d++) { let c = 0; for (let t = m + 6; t < E - 6; t++) if (diff(...at(d, t))) c++; if (c >= .3 * (E - m - 12)) n++; } return n; };
      return { top: side((d, t) => [t, m - 1 - d]), left: side((d, t) => [m - 1 - d, t]), right: side((d, t) => [E + d, t]), bottom: side((d, t) => [t, E + d]) };
    }, [A.toString('base64'), B.toString('base64'), m]);
    return g;
  };
  const ringOk = g => g.on && g.w === 3 && g.over === 0 && g.inside && Object.values(g.px).every(n => n === 3);
  const foldKey = q => q.evaluate(() => __shell.setState('drawing', 'I'));
  for (const scheme of ['light', 'dark']) for (const theme of ['wireframe', 'blueprint', 'notebook-calc']) {
    const q = await small(scheme, theme);
    for (const cd of ['trade', 'c3']) {
      const tag = `BPD-60: ${scheme}, ${theme}, 1024x600, ${cd === 'c3' ? '3D' : '2D'}`;
      await chart(q, cd); await foldKey(q); await q.waitForTimeout(300);
      let F = await fold(q);
      check(`${tag}: the folded key's swatches have the open key's count, order, colours and names`, same(F) && F.sw.length > 1 && F.sw.every(s => s.tag === 'BUTTON'), JSON.stringify(F));
      check(`${tag}: every swatch is whole, on top and at least 24 px, and the key covers no other window or tab`, whole(F), JSON.stringify(F));
      await q.focus('#win-drawing [data-step="grow"]'); await q.keyboard.press('Enter'); await q.waitForTimeout(300);
      const W = await q.evaluate(() => ({ st: document.getElementById('win-drawing').dataset.state, lg: document.querySelector('#win-drawing .legend').getClientRects().length > 0 }));
      await q.focus('#win-drawing [data-step="shrink"]'); await q.keyboard.press('Enter'); await q.waitForTimeout(300);
      F = await fold(q); const f = await q.evaluate(() => !!document.activeElement.closest('#win-drawing'));
      check(`${tag}: grow and fold work by keyboard, and folding keeps focus in the key`, W.st === 'W' && W.lg && same(F) && whole(F) && f, JSON.stringify({ W, F, f }));
    }
    { const R = [await ring(q, 1), await ring(q, 2)];
      check(`BPD-60: ${scheme}, ${theme}: the first and second swatch show the whole 3 px focus ring, clear of the other swatches`, R.every(ringOk), JSON.stringify(R)); }
    check(`BPD-60: ${scheme}, ${theme}: no script errors`, q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
    await q.context().close();
  }
  {
    const q = await small('light', 'notebook-calc'); await chart(q, 'trade'); await foldKey(q); await q.waitForTimeout(300);
    // a swatch is the key's own switch: by keyboard, focus stays on it, and the folded key shows the hidden group at once
    await q.focus('#win-drawing .te-keysw:nth-child(2)'); await q.keyboard.press('Space'); await q.waitForTimeout(300);
    let F = await fold(q); const f = await q.evaluate(() => [...document.querySelectorAll('#win-drawing .te-keysw')].indexOf(document.activeElement));
    check('BPD-60: Space on the second swatch hides that group: it is marked hidden and not pressed, the others stay, focus stays on it', same(F) && F.sw.filter(s => s.off).length === 1 && F.sw[1].off && f === 1, JSON.stringify({ F, f }));
    await q.keyboard.press('Space'); await q.waitForTimeout(300); F = await fold(q);
    check('BPD-60: Space again shows it', same(F) && F.sw.every(s => !s.off), JSON.stringify(F));
    await q.evaluate(() => document.querySelector('#tradeLegend [data-hideall]').click()); await q.waitForTimeout(200); F = await fold(q);
    check('BPD-60: groups hidden from the open key show as hidden in the folded one', same(F) && F.sw.every(s => s.off), JSON.stringify(F));
    await q.evaluate(() => document.querySelector('#tradeLegend [data-showall]').click()); await q.waitForTimeout(200);
    // a new Group by, by real keys; then nothing
    await q.selectOption('#groupBy', 'pattern'); await q.waitForTimeout(300); F = await fold(q);
    check('BPD-60: Group by pattern: the swatches are the patterns at once', same(F) && F.sw.length === 4 && whole(F), JSON.stringify(F));
    await q.selectOption('#groupBy', 'none'); await q.waitForTimeout(300); F = await fold(q);
    check('BPD-60: Group by nothing: the one swatch the open key has, a named picture', same(F) && F.sw.length === 1 && F.sw[0].tag === 'SPAN' && whole(F), JSON.stringify(F));
    // more groups than one row holds: they wrap, and none is lost
    await q.focus('#groupBy'); await q.keyboard.type('height'); await q.keyboard.press('Enter'); await q.waitForTimeout(300);   // real keys, so it counts as picked
    await setVal(q, { swH0: 20, swH1: 100, swHs: 5 }); await sweep(q); F = await fold(q);
    check('BPD-60: a new sweep with 17 heights: 17 swatches at once, wrapped and all whole', same(F) && F.sw.length === 17 && whole(F), JSON.stringify(F));
    for (const t of ['notebook-calc', 'wireframe']) { await q.evaluate(t => __shell.applyTheme(t), t); await q.waitForTimeout(300);
      const R = [await ring(q, 2), await ring(q, 9), await ring(q, 17)];
      check(`BPD-60: 17 swatches in ${t}: the ring is whole beside a swatch, above a row and on the last one`, R.every(ringOk), JSON.stringify(R)); }
    await q.evaluate(() => __shell.applyTheme('notebook-calc')); await q.waitForTimeout(300);
    for (const [w, h] of [[800, 600], [1366, 768], [1440, 900]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(500); F = await fold(q);
      check(`BPD-60: 17 swatches at ${w}x${h}: the same groups, and the key covers no other window or tab`, same(F) && F.on && F.over.length === 0, JSON.stringify(F)); }
    check('BPD-60: changes: no script errors', q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
    await q.context().close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} group start checks passed`);
process.exit(bad ? 1 : 0);
