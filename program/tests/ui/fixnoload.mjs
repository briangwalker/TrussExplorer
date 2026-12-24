// TE-B-2121 (UI-I10): 'Find the closest stable bridge' never says 'passes', 'already passes' or 'Infinity' about a bridge in which no stick
// carries a load, in 2D and in 3D. It lists only changes that give a result, and with none it says what to check.
// Also (the UI Designer's two SHOULDs on #861): a long Result wraps, so Change keeps its room, and 'Best first' shows only above a list.
//   node tests/ui/fixnoload.mjs
import { serve, browser, openPage, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve(undefined, { shell: true }), b = await browser();
const check = checker('closest stable bridge, no load: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-fixnoload-'));
const file = (name, bridge) => { const f = path.join(tmp, name + '.bridge.json'); fs.writeFileSync(f, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name, savedAt: new Date().toISOString(), bridge: Object.assign({ name, height: 60, panels: 4 }, bridge) })); return f; };
const find = async (p, f, close = true) => {
  await p.setInputFiles('#filePick', f); await p.waitForFunction(n => __dbg.S.name === n, path.basename(f, '.bridge.json'), { timeout: 10000 });
  await p.evaluate(() => document.getElementById('findStableMenu').click());
  await p.waitForFunction(() => /Tried/.test(document.getElementById('fixMsg').textContent), null, { timeout: 60000 });
  const r = await p.evaluate(close => { const o = { msg: document.getElementById('fixMsg').textContent, tbl: document.getElementById('fixTbl').textContent, rows: [...document.querySelectorAll('#fixTbl tbody tr')].filter(t => t.querySelector('[data-fix]')).map(t => [...t.children].slice(2, 4).map(c => c.textContent)), stable: __dbg.res.stable, kg: Number.isFinite(__dbg.res.capKg) }; if (close) document.getElementById('fixNo').click(); return o; }, close);
  return r;
};
const show = r => JSON.stringify(r).slice(0, 500);
const LINE = /^No stick in this bridge carries a load, so it has no result\. This looks for the closest one that passes\. Tried/;

try {
  await Promise.all(['2d', '3d'].map(async mode => {
    const p = await openPage(b, srv.url, { width: 1366, height: 900 });
    // nothing loads any of the changes either
    let r = await find(p, file('Zero' + mode, { anaMode: mode, loads: [{ type: 'point', x: 100, w: 0 }] }));
    check(`a load of weight 0, ${mode}: the bridge is stable and has no capacity (the case is real)`, r.stable && !r.kg, show(r));
    check(`...it isn't said to pass or to fail (${mode})`, LINE.test(r.msg) && !/already passes|fails a check|Infinity/.test(r.msg), r.msg);
    check(`...no change is offered, and it says what to check (${mode})`, r.rows.length === 0 && /^No small change makes this bridge pass\. Check the load in Inputs/.test(r.tbl) && !/Infinity/.test(r.tbl), r.tbl);
    check(`...and with no list it doesn't say how one is sorted (${mode})`, !/Best first/.test(r.msg), r.msg);
    // a load right over a support: a change of shape can give it a result, and then only those are offered
    r = await find(p, file('Over' + mode, { anaMode: mode, loads: [{ type: 'point', x: 0, w: 5 }], height: 50, topShape: 'parabola', topEnd: 0, topEndR: null }));
    check(`a load right over a support, ${mode}: no result either (the case is real)`, r.stable && !r.kg, show(r));
    check(`...every change offered has a capacity in kg (${mode})`, LINE.test(r.msg) && r.rows.length > 0 && r.rows.every(q => /^\d+\.\d$/.test(q[0]) && /^(passes|stable, fails a check)$/.test(q[1])), show(r));
    // a loaded bridge: as before
    r = await find(p, file('Loaded' + mode, { anaMode: mode, loads: [{ type: 'point', x: 100, w: 5 }] }));
    check(`a loaded bridge keeps today's words (${mode})`, r.kg && /^This bridge is stable but (already passes|fails a check), so this looks/.test(r.msg) && r.rows.length > 0 && r.rows.every(q => /^\d+\.\d$/.test(q[0])), show(r));
    check(`with a list, the line says how it is sorted (${mode})`, /Best first: passes, then fewest changes, then least wood\.$/.test(r.msg), r.msg);
    // unstable in 3D and nothing loads it: the long Result. Its words wrap; Change stays the widest column, and the table fits its box
    if (mode === '3d') for (const [w, h] of [[1366, 900], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h });
      await find(p, file('Loose' + w, { anaMode: '3d', loads: [{ type: 'point', x: 100, w: 0 }], d3: { topPat: ['N'], botPat: ['N'], framePat: ['N'] } }), false);
      const g = await p.evaluate(() => {
        const t = document.getElementById('fixTbl'), box = t.parentElement, w = [...t.querySelectorAll('thead th')].map(c => Math.round(c.getBoundingClientRect().width));
        const o = { words: t.querySelector('tbody td:nth-child(4)').textContent, w, table: t.scrollWidth, box: box.clientWidth }; document.getElementById('fixNo').click(); return o; });
      check(`unstable and unloaded, ${w} px wide: the long Result is there (the case is real)`, /^stable, no result \(no stick/.test(g.words), show(g));
      check(`...the Result column is not wider than Change (${w} px)`, g.w[3] <= g.w[0], show(g));
      if (w > 700) check(`...and the table fits its box (${w} px)`, g.table <= g.box, show(g));
    }
    check(`no page error (${mode})`, !p.errs.length, p.errs.join(' | ')); await p.close();
  }));
} finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} no-load closest-bridge checks pass`);
process.exit(bad ? 1 : 0);
