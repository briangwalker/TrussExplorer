// Columns that are the same in every row stay readable (#642, WCAG 1.4.3, ART-C1; RMA-93, TE-B-2063): Design history (#histTbl)
// and the sweep's Best results (#sweepTbl), window layout at 1366 x 768, every theme but OG, light and dark.
//  (1) every .samecol cell and header is 4.5 : 1 or more against what is really behind it, opacity counted. Measured on pixels:
//      one picture with each cell's own text colour laid over its own background, one with the text taken away; a cell's number is its worst pixel
//      (these cells hold plain text; one that ever holds another element reads 0, so this test gets looked at again)
//  (2) the header still ends in ' =', and 'Hide same columns' still hides them
//  (3) OG (frozen, ART-K15) and the v61 layout keep opacity .5
//  (4) a value that repeats the row above (td.dit; RMA-95, TE-B-2077): 4.5 : 1 or more by the same measure, in another colour than a
//      plain cell's; a repeated better or worse difference (.pos, .neg) keeps its meaning colour, and is measured by itself; OG and the v61 layout keep opacity .4
//  (5) Design history's rows have their own grounds, so the page grid doesn't show behind the text (ART-W14; RMA-98, TE-B-2084): surface
//      and surface-2 in turn under a surface-2 header, and the Base row keeps its own; none in OG or the v61 layout
//   node tests/ui/samecol.mjs
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';

const b = await browser();
const check = checker('same columns: ');
const BKEY = 'se310-truss-backups', TABLES = ['histTbl', 'sweepTbl'];
const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const theme = async (p, t) => { await p.evaluate(t => __shell.applyTheme(t), t); await p.waitForTimeout(400); return p.evaluate(() => document.getElementById('stage').dataset.theme); };

// six entries made from the app's own first backup: another name, height and wood, everything else the same. The fourth's wood
// repeats the third's (more than the first's: a repeated 'worse'), and the sixth's the fifth's (less: a repeated 'better')
const WOOD = [10, 20, 30, 30, -10, -10];
async function seed(p) {
  await p.waitForFunction(k => !!localStorage.getItem(k), BKEY, { timeout: 10000 });
  await p.evaluate(([k, wood]) => {
    const one = JSON.parse(localStorage.getItem(k))[0];
    localStorage.setItem(k, JSON.stringify(wood.map((w, i) => {
      const q = JSON.parse(JSON.stringify(one)); q.name = 'Entry ' + 'ABCDEF'[i]; q.why = 'test'; q.bridge.height = 40 + i; q.sum.wood += w;
      q.when = new Date(Date.UTC(2026, 11, 1, 12 - i)).toISOString(); return q;
    })));
  }, [BKEY, WOOD]);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
  await waitRows(p);
}
async function openTable(p, id) {
  if (id === 'histTbl') await p.evaluate(() => document.querySelector('#trackTabs [data-t="hist"]').click());
  else if (!(await p.isVisible('#sweepTbl'))) await p.evaluate(() => [...document.querySelectorAll('#win-sweep button')].find(x => /Sweep settings/.test(x.textContent)).click());
  await p.waitForSelector(`#${id} th.samecol`, { state: 'visible', timeout: 10000 });
}

// the app logs copies of its own ('when the page opened', and one a while after a change), which draws Design history again; a
// table drawn again while it was measured has lost its cells, so measure it once more
async function contrast(p, sel) {
  for (let k = 0; ; k++) { const r = await measure(p, sel); if (r.whole || k === 4) return r.out; }
}
// the worst pixel's contrast in each cell that matches sel: [{ t: its words, r: ratio }]
async function measure(p, sel) {
  await p.evaluate(sel => {
    const s = document.createElement('style'); s.id = 'scTest';
    s.textContent = `*, *::before, *::after { transition: none !important; animation: none !important; }
      html[data-sc] .scCell { -webkit-text-fill-color: transparent !important; }
      html[data-sc="ink"] .scCell { box-shadow: inset 0 0 0 999px currentColor !important; }`;   // over the cell's own background, so a see-through colour mixes with it
    document.head.appendChild(s);
    window.__sc = [...document.querySelectorAll(sel)].filter(c => c.getBoundingClientRect().width > 0); __sc.forEach(c => c.classList.add('scCell'));
  }, sel);
  const n = await p.evaluate(() => __sc.length), out = Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (out[i]) continue;
    // bring this cell into view, then measure every cell that is wholly on screen with nothing over it
    await p.evaluate(i => __sc[i].scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }), i); await frames(p);
    const at = await p.evaluate(() => __sc.map((c, k) => {
      const r = c.getBoundingClientRect(), x0 = r.left + 2, y0 = r.top + 2, x1 = r.right - 2, y1 = r.bottom - 2;
      const own = [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return e && c.contains(e); });
      return own ? { k, plain: !c.children.length, t: c.textContent.trim().slice(0, 24), x: Math.ceil(x0), y: Math.ceil(y0), w: Math.floor(x1) - Math.ceil(x0), h: Math.floor(y1) - Math.ceil(y0) } : null;
    }).filter(Boolean));
    const shot = async kind => { await p.evaluate(k => { document.documentElement.dataset.sc = k; }, kind); await frames(p); return (await p.screenshot()).toString('base64'); };
    const ink = await shot('ink'), ground = await shot('ground');
    await p.evaluate(() => { delete document.documentElement.dataset.sc; });
    const got = await p.evaluate(async ([ink, ground, at]) => {
      const px = async s => { const im = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))])), c = new OffscreenCanvas(im.width, im.height).getContext('2d'); c.drawImage(im, 0, 0); return c; };
      const f = x => { x /= 255; return x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }, lum = (d, i) => .2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2]);
      const A = await px(ink), B = await px(ground);
      return at.map(q => {
        const a = A.getImageData(q.x, q.y, q.w, q.h).data, g = B.getImageData(q.x, q.y, q.w, q.h).data; let r = 99;
        for (let i = 0; i < a.length; i += 4) { const x = lum(a, i), y = lum(g, i); r = Math.min(r, (Math.max(x, y) + .05) / (Math.min(x, y) + .05)); }
        return { k: q.k, t: q.t, r: q.plain ? Math.floor(r * 100) / 100 : 0 };
      });
    }, [ink, ground, at]);
    got.forEach(q => { out[q.k] = out[q.k] || q; });
    if (!out[i]) out[i] = { k: i, t: 'never wholly in view: ' + await p.evaluate(i => __sc[i].textContent.trim().slice(0, 24), i), r: 0 };   // not measured is a failure
  }
  const whole = await p.evaluate(() => { __sc.forEach(c => c.classList.remove('scCell')); document.getElementById('scTest').remove(); return __sc.every(c => c.isConnected); });
  return { out, whole };
}
const opacities = (p, id, cls = '.samecol') => p.$$eval(`#${id} ${cls}`, l => [...new Set(l.map(c => getComputedStyle(c).opacity))].join());
// the text colours of the repeats and of the plain cells, and for Δ cells (.pos, .neg) the repeats' against the others'
const colours = (p, id) => p.evaluate(id => {
  const of = sel => [...new Set([...document.querySelectorAll(`#${id} tbody ${sel}`)].map(c => getComputedStyle(c).color))].join(' ');
  return { dit: of('td.dit:not(.pos, .neg)'), plain: of('td:not(.dit, .samecol, .pos, .neg)'), pos: [of('td.pos.dit'), of('td.pos:not(.dit)')], neg: [of('td.neg.dit'), of('td.neg:not(.dit)')] };
}, id);
// Design history's grounds: the header row's, each body row's, the Base row's cells' and the other cells', and the theme's own three
const CLEAR = 'rgba(0, 0, 0, 0)';
const grounds = p => p.evaluate(() => {
  const tb = document.getElementById('histTbl'), bg = e => getComputedStyle(e).backgroundColor, uniq = l => [...new Set([...l].map(bg))];
  const own = v => { const d = document.createElement('div'); d.style.background = `var(${v})`; tb.parentElement.appendChild(d); const c = bg(d); d.remove(); return c; };
  return { head: bg(tb.tHead.rows[0]), body: [...tb.tBodies[0].rows].map(bg), base: uniq(tb.querySelectorAll('tr.base td')), cells: uniq(tb.querySelectorAll('tbody tr:not(.base) td')),
    sheet: own('--sheet'), soft: own('--soft'), accentSoft: own('--accent-soft') };
});

try {
  const srv = await serve(undefined, { shell: true });
  await Promise.all(['light', 'dark'].map(async scheme => {
    const p = await openPage(b, srv.url, { width: 1366, height: 768 });
    await p.emulateMedia({ colorScheme: scheme }); await waitRows(p); await seed(p);
    // past the small view's first times (UI-H9): on a first visit it lies over the table for a few seconds (White Hat, #820)
    await p.evaluate(() => { __shell.state.pipFirst = 2; __shell.go('analysis'); }); await p.waitForTimeout(400);
    const themes = (await p.$$eval('#themeSel option', o => o.map(x => x.value))).filter(t => t !== 'og');
    check(`${scheme}: there are themes to check`, themes.length > 1, themes.join(', '));
    for (const id of TABLES) {
      await openTable(p, id);
      for (const t of themes) {
        const on = await theme(p, t), all = await contrast(p, `#${id} .samecol`), low = all.filter(c => c.r < 4.5);
        check(`${scheme}, ${t}, #${id}: every same-value cell and header is 4.5 : 1 or more`, on === t && all.length > 3 && !low.length,
          `${all.length} cells, lowest ${Math.min(...all.map(c => c.r))}` + (low.length ? `, ${low.length} under: ${low.slice(0, 4).map(c => `${c.t} ${c.r}`).join(' | ')}` : ''));
      }
      for (const t of themes) {
        const on = await theme(p, t), all = await contrast(p, `#${id} td.dit:not(.pos, .neg)`), low = all.filter(c => c.r < 4.5), c = await colours(p, id);
        check(`${scheme}, ${t}, #${id}: every value that repeats the row above is 4.5 : 1 or more`, on === t && all.length > 0 && !low.length,
          `${all.length} cells, lowest ${Math.min(...all.map(c => c.r))}` + (low.length ? `, ${low.length} under: ${low.slice(0, 4).map(c => `${c.t} ${c.r}`).join(' | ')}` : ''));
        check(`${scheme}, ${t}, #${id}: a repeat has one colour, and a plain cell another`, c.dit && c.plain && !c.dit.includes(') ') && !c.plain.includes(c.dit), `${c.dit} / ${c.plain}`);
        if (id !== 'histTbl') continue;
        check(`${scheme}, ${t}: a repeated better or worse difference keeps its colour`, [c.pos, c.neg].every(([d, o]) => d && d === o), `better ${c.pos.join(' / ')}, worse ${c.neg.join(' / ')}`);
        const d = await contrast(p, '#histTbl td.dit:is(.pos, .neg)'), dl = d.filter(c => c.r < 4.5);
        check(`${scheme}, ${t}: a repeated better or worse difference is 4.5 : 1 or more`, d.length > 1 && !dl.length, d.map(c => `${c.t} ${c.r}`).join(' | '));
        const g = await grounds(p);
        check(`${scheme}, ${t}: neighbouring rows of Design history have different grounds, surface and surface-2 in turn, under a surface-2 header`, g.body.length > 3
          && g.sheet !== g.soft && g.head === g.soft && g.body.every((c, i) => c === (i % 2 ? g.soft : g.sheet)), `header ${g.head}, rows ${g.body.join(' ')}`);
        // Blueprint's own file clears every table cell's ground (themes/blueprint.css), so there the Base row has only its row's, as before
        check(`${scheme}, ${t}: the Base row keeps its own ground, the other cells have none over their row's`, g.base.length === 1 && g.base[0] === (t === 'blueprint' ? CLEAR : g.accentSoft) && g.cells.join() === CLEAR, `Base ${g.base.join(' ')}, others ${g.cells.join(' ')}`);
      }
      const marks = await p.$$eval(`#${id} th.samecol`, l => l.map(c => getComputedStyle(c, '::after').content));
      check(`${scheme}, #${id}: every same-value header ends in ' ='`, marks.length > 0 && marks.every(m => m === '" ="'), marks.join());
    }
    // (2) the switch hides them in both tables, and shows them again
    const shown = () => p.evaluate(ids => ids.map(id => [...document.querySelectorAll(`#${id} .samecol`)].filter(c => getComputedStyle(c).display !== 'none').length), TABLES);
    const flip = () => p.evaluate(() => document.getElementById('sameTgl2').click());
    const n0 = await shown(); await flip(); const n1 = await shown(); await flip(); const n2 = await shown();
    check(`${scheme}: 'Hide same columns' hides them, and shows them again`, n0.every(n => n > 0) && n1.every(n => n === 0) && n2.join() === n0.join(), `${n0} > ${n1} > ${n2}`);
    // (3) OG keeps the old look
    await p.evaluate(() => __shell.noteUnlock('sweep-finished'));
    const on = await theme(p, 'og'), op = [await opacities(p, 'histTbl'), await opacities(p, 'sweepTbl')];
    check(`${scheme}, OG: the same-value cells keep opacity .5 (ART-K15)`, on === 'og' && op.every(o => o === '0.5'), `${on}: ${op.join(' / ')}`);
    const od = [await opacities(p, 'histTbl', 'td.dit'), await opacities(p, 'sweepTbl', 'td.dit')];
    check(`${scheme}, OG: the repeats keep opacity .4 (ART-K15)`, on === 'og' && od.every(o => o === '0.4'), od.join(' / '));
    const og = await grounds(p);
    check(`${scheme}, OG: Design history's rows have no ground of their own (ART-K15)`, on === 'og' && og.body.length > 3 && [og.head, ...og.body].every(c => c === CLEAR), [og.head, ...og.body].join(' '));
    check(`${scheme}: no page errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }));
  srv.close();

  const old = await serve(), p = await openPage(b, old.url, { width: 1366, height: 768 });
  await waitRows(p); await seed(p);
  const op = [await opacities(p, 'histTbl'), await opacities(p, 'sweepTbl')];
  check('v61 layout: the same-value cells keep opacity .5', op.every(o => o === '0.5'), op.join(' / '));
  const od = [await opacities(p, 'histTbl', 'td.dit'), await opacities(p, 'sweepTbl', 'td.dit')];
  check('v61 layout: the repeats keep opacity .4', od.every(o => o === '0.4'), od.join(' / '));
  const g = await grounds(p);
  check("v61 layout: Design history's rows have no ground of their own", g.body.length > 3 && [g.head, ...g.body].every(c => c === CLEAR), [g.head, ...g.body].join(' '));
  check('v61 layout: no page errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  old.close();
} finally { await b.close(); }
const fails = check.results.filter(x => !x.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} same-column checks passed`);
process.exit(fails.length ? 1 : 0);
