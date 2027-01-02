// RMA-166 (board TE-B-2376b, #221; ART-D6, UI-T8): pencil member lines on the 2D drawing. Where each stroke goes is tests/pencil.test.js;
// this suite is what the page paints: which looks, hover and click, the restless bridge, previews, where the choice is kept, the contrast.
// Run: python3 build.py && node tests/ui/pencil.mjs
import fs from 'fs';
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const check = checker('pencil: ');
const srv = await serve(undefined, { shell: true });
const b = await browser();
const NOTEBOOK = ['notebook-calc', 'notebook-calc-gen', 'notebook-calc-calc'], OTHER = ['wireframe', 'og', 'blueprint'];
const p = await openPage(b, srv.url, { width: 1366, height: 768 });
await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
const look = async (t, line) => { await p.evaluate(([t, line]) => { if (line) __dbg.S.memberLine = line; __shell.previewTheme(t); }, [t, line]); await p.waitForTimeout(700); };
const redraw = () => p.evaluate(() => TrussApp.redraw());
// what is painted in one <svg>: the strokes, and how the members' own lines stand
const ink = sel => p.evaluate(sel => {
  const d = document.querySelector(sel), g = d.querySelector('.memink'), mem = [...d.querySelectorAll('line.mem')];
  const own = g ? [...g.querySelectorAll('g[data-layer]')].map(l => ({ n: l.querySelectorAll('line').length, opacity: +l.getAttribute('opacity'), filter: l.getAttribute('filter') || '', blend: l.style.mixBlendMode })) : [];
  return { style: g && g.dataset.ink, own, mem: mem.length, clear: mem.filter(l => l.getAttribute('stroke-opacity') === '0').length, touched: mem.filter(l => l.hasAttribute('stroke-opacity')).length,
    found: own.every(l => !l.filter || d.querySelectorAll('filter' + l.filter.slice(4, -1)).length === 1), dashed: mem.filter(l => getComputedStyle(l).strokeDasharray !== 'none').length,
    under: !g || !!(g.compareDocumentPosition(mem[0]) & Node.DOCUMENT_POSITION_FOLLOWING), zero: g ? g.querySelectorAll('line[stroke="#747f89"]').length : 0 };
}, sel);
const html = () => p.evaluate(() => document.getElementById('draw').innerHTML.replace(/ data-(part|slot)="[^"]*"/g, ''));
// every element with its attributes, whatever order they were set in
const parts = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('#draw *')].map(e => [e.tagName, ...[...e.attributes].filter(q => !/^data-(part|slot)$/.test(q.name)).map(q => q.name + '=' + q.value).sort()])));

// 1. which looks, and which stroke (ART-D6, ART-O7)
check('the default is pencil', await p.evaluate(() => __dbg.S.memberLine) === 'pencil');
for (const t of NOTEBOOK) {
  await look(t, 'pencil'); let i = await ink('#draw');
  check(`${t}: three pencil passes for every member, .78, each with its own filter, under the members' own lines`, i.style === 'pencil' && i.own.length === 3 && i.own.every(l => l.n === i.mem && l.opacity === .78 && l.filter) && i.found && i.under && i.clear === i.mem, JSON.stringify(i));
  await look(t, 'pen'); await redraw(); i = await ink('#draw');
  check(`${t}: 'pen' is a band (.55, multiply) and a pen line`, i.style === 'pen' && i.own.length === 2 && i.own.every(l => l.n === i.mem) && i.own[0].opacity === .55 && i.own[0].blend === 'multiply' && i.own[1].opacity === 1 && !i.own[1].filter && i.found, JSON.stringify(i));
}
// a change of look redraws by itself, at once: nothing else has to ask for it (Black Hat on #1190)
{
  const late = await p.evaluate(async looks => { const bad = []; for (const t of looks) { __shell.previewTheme(t); await Promise.resolve(); if (!!document.querySelector('#draw .memink') !== t.startsWith('notebook')) bad.push(t); } return bad; }, ['wireframe', 'notebook-calc', 'blueprint', 'notebook-calc-gen', 'og', 'notebook-calc-calc', 'wireframe']);
  check('a change of look changes the lines at once, both ways', late.length === 0, late.join(', ')); await p.waitForTimeout(700);
}
// ART-D6's sizes are the drawing's mm: a stroke lies where TrussPencil puts it at u = 1, and a small page draws the same
{
  const at = () => p.evaluate(() => { TrussApp.redraw(); const d = document.getElementById('draw'), v = (l, n) => +l.getAttribute(n); let w = 0;
    for (const m of d.querySelectorAll('line.mem')) { const s = TrussPencil.strokes({ k: +m.dataset.k, x1: v(m, 'x1'), y1: v(m, 'y1'), x2: v(m, 'x2'), y2: v(m, 'y2'), w: v(m, 'stroke-width') }, 'pen', 1);
      [...d.querySelectorAll(`.memink line[data-m="${m.dataset.k}"]`)].forEach((l, i) => ['x1', 'y1', 'x2', 'y2'].forEach(n => { w = Math.max(w, Math.abs(v(l, n) - s[i][n])); })); }
    return { off: w, pen: d.querySelector('[data-layer="1"] line').getAttribute('stroke-width'), scale: +d.getScreenCTM().a.toFixed(2) }; });
  await look('notebook-calc', 'pen'); const a = await at(); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(700); const z = await at();
  await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(700);
  check("the sizes are in the drawing's mm, on a phone's page too: the pen is 1.7", [a, z].every(q => q.off < .001 && q.pen === '1.7') && a.scale !== z.scale, JSON.stringify([a, z]));
}
for (const t of OTHER) {
  await look(t, 'pen'); const i = await ink('#draw');
  check(`${t}: today's lines, no stroke and no attribute of one`, i.style === null && i.touched === 0 && i.mem > 0 && !/memink|747f89|<filter/.test(await html()), JSON.stringify(i));
}
await look('notebook-calc', 'pencil'); await p.evaluate(() => { __dbg.S.memberLine = { x: '"><b>' }; TrussApp.redraw(); });
check('a saved value that is neither is pencil', (await ink('#draw')).style === 'pencil');
await p.evaluate(() => { __dbg.S.memberLine = 'pencil'; TrussApp.redraw(); });

// 2. hover and click find the member; picked, it is today's solid line (ART-D2), then pencil again
{
  const at = await p.evaluate(() => { for (const l of document.querySelectorAll('#draw .mem')) { const m = l.getScreenCTM(), v = n => +l.getAttribute(n); for (const f of [.3, .4, .6, .7]) { const x = m.a * (v('x1') + (v('x2') - v('x1')) * f) + m.e, y = m.d * (v('y1') + (v('y2') - v('y1')) * f) + m.f; if (document.elementFromPoint(x, y) === l) return { k: l.dataset.k, x, y }; } } return null; });
  const one = () => p.evaluate(k => { const l = document.querySelector(`#draw .mem[data-k="${k}"]`), own = [...document.querySelectorAll(`#draw .memink line[data-m="${k}"]`)], all = document.querySelectorAll('#draw .memink line[display]').length; return { w: l.getAttribute('stroke-width'), op: l.getAttribute('stroke-opacity'), hidden: own.every(e => e.getAttribute('display') === 'none'), all, n: own.length }; }, at && at.k);
  await p.mouse.move(2, 450); await p.waitForTimeout(80); const was = await parts();
  await p.mouse.move(at.x, at.y); await p.waitForTimeout(80); const over = await one();
  check('hover: the member is its solid 5.5 line, and only its strokes are hidden', over.w === '5.5' && over.op === null && over.hidden && over.n === 3 && over.all === 3, JSON.stringify(over));
  await redraw(); const again = await one();
  check('... and a redraw keeps it so', JSON.stringify(again) === JSON.stringify(over), JSON.stringify(again));
  await p.mouse.move(2, 450); await p.evaluate(k => document.querySelector(`#draw .mem[data-k="${k}"]`).dispatchEvent(new MouseEvent('mouseleave')), at.k); await p.waitForTimeout(80);
  check('the pointer gone: the picture is exactly as before', await parts() === was);
  await p.mouse.click(at.x, at.y); await p.waitForTimeout(80);
  check('a click on a member picks it', (await one()).w === '5.5');
  await p.mouse.move(2, 450); await p.waitForTimeout(80);
}

// 3. the small view: the loaded bridge has the strokes, with its own filters; a preview is plain and dashed (UI-T8, UI-A17)
{
  await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(900);
  const shows = await p.evaluate(() => { const e = document.getElementById('pipDraw'); return !!e && !e.hasAttribute('hidden') && e.getClientRects().length > 0; });
  const i = await ink('#pipDraw');
  check('the small view draws the loaded bridge in pencil too', shows && i.style === 'pencil' && i.clear === i.mem && i.found && i.dashed === 0, JSON.stringify(i));
  check('the two pictures share no filter id', await p.evaluate(() => { const v = [...document.querySelectorAll('filter[id]')].map(f => f.id); return v.length > 3 && new Set(v).size === v.length; }));
  await p.evaluate(() => TrussPreview.preview(JSON.parse(JSON.stringify({ tr: __dbg.tr, res: __dbg.res, S: __dbg.S })), 'chart')); await p.waitForTimeout(400);
  const q = await ink('#pipDraw');
  check('a preview is in plain dashed lines, never pencil', q.style === null && q.touched === 0 && q.mem > 0 && q.dashed === q.mem && await p.evaluate(() => document.getElementById('win-pip').classList.contains('pip-prev')), JSON.stringify(q));
  await p.evaluate(() => TrussPreview.clear('chart')); await p.waitForTimeout(400);
  check('... and the loaded bridge comes back in pencil', (await ink('#pipDraw')).style === 'pencil');
  await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(700);
}

// 4. the choice is this browser's: not in a bridge file, not in the bridge code, back after a reload (UI-T8, UI_ONLY)
{
  const file = async () => { await p.evaluate(() => document.getElementById('saveBridge').click()); await p.waitForSelector('#saveModal:not([hidden])'); await p.uncheck('#saveAsDesign'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#saveGo')]); await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; })); return JSON.parse(fs.readFileSync(await d.path(), 'utf8')); };
  const a = await file(); await p.evaluate(() => { __dbg.S.memberLine = 'pen'; TrussApp.save(); }); const z = await file();
  check('neither file holds it, and the bridge code is the same', !JSON.stringify(a).includes('memberLine') && !JSON.stringify(z).includes('memberLine') && a.bridgeCode === z.bridgeCode, `${a.bridgeCode} ${z.bridgeCode}`);
  await p.evaluate(() => __shell.applyTheme('notebook-calc')); await p.reload(); await p.waitForFunction(() => window.__dbg && __dbg.res); await p.waitForTimeout(1500);
  check('a reload keeps the pen', (await ink('#draw')).style === 'pen');
}

// 5. contrast on the real pixels at 1x, the median along the members' centres against the same pixels without them (ART-C2).
for (const line of ['pencil', 'pen']) {
  await look('notebook-calc', line);
  await p.evaluate(() => { for (const id of ['showDef', 'showIds', 'showForces', 'showDims', 'showGhosts']) { const e = document.getElementById(id); if (e && e.checked) { e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); } } TrussApp.redraw(); });
  await p.mouse.move(2, 450); await p.waitForTimeout(300);
  const shot = async () => (await p.screenshot()).toString('base64'), on = await shot();
  // the members over the desk are left out: its ground isn't the paper
  const pts = await p.evaluate(() => { const o = [], m = [...document.querySelectorAll('#draw .mem')], v = (l, n) => +l.getAttribute(n), low = Math.max(...m.map(l => v(l, 'y1'))) - 1;
    m.forEach(l => { if (v(l, 'y1') > low && v(l, 'y2') > low) return; const c = l.getScreenCTM(); for (let f = .15; f < .86; f += .01) { const x = c.a * (v(l, 'x1') + (v(l, 'x2') - v(l, 'x1')) * f) + c.e, y = c.d * (v(l, 'y1') + (v(l, 'y2') - v(l, 'y1')) * f) + c.f; if (document.elementFromPoint(x, y) === l) o.push([l.getAttribute('stroke').slice(6, -1), x, y]); } }); return o; });
  await p.evaluate(() => { document.querySelector('#draw .memink').style.display = 'none'; }); const off = await shot();
  const r = await p.evaluate(async ([pts, off, pic]) => {
    const px = async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
    const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, L = (d, x, y) => { const i = 4 * (Math.floor(y) * d.width + Math.floor(x)); return .2126 * f(d.data[i]) + .7152 * f(d.data[i + 1]) + .0722 * f(d.data[i + 2]); };
    const Z = await px(off), A = await px(pic), by = {};
    pts.forEach(([c, x, y]) => { const a = L(A, x, y), z = L(Z, x, y); (by[c] = by[c] || []).push((Math.max(a, z) + .05) / (Math.min(a, z) + .05)); }); return Object.fromEntries(Object.entries(by).map(([c, v]) => [c, +v.sort((m, n) => m - n)[v.length >> 1].toFixed(2)]));
  }, [pts, off, on]);
  check(`${line}: red, blue and grey are 3 : 1 or more on the paper`, ['comp', 'tens', 'zero'].every(c => r[c] >= 3), JSON.stringify(r));
  await redraw();
}
check('no page errors', p.errs.length === 0, p.errs.join(' | '));
await b.close();

// 6. the restless bridge: on every frame of a moment the strokes lie on the moving members, and at its end the picture is the drawn one again
{
  const c = await browser({ restless: true }), ctx = await c.newContext({ viewport: { width: 1366, height: 768 } }), q = await ctx.newPage(), errs = [];
  q.on('pageerror', e => errs.push(e.message)); await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await q.addInitScript(() => localStorage.setItem('se310-truss-restless', '{"on":true}'));
  await q.goto(srv.url, { waitUntil: 'load' }); await waitRows(q); await q.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  for (const line of ['pencil', 'pen']) {
    const r = await q.evaluate(async line => {
      __dbg.S.memberLine = line; TrussApp.redraw();
      const d = document.getElementById('draw'), v = (l, n) => +l.getAttribute(n), ends = ['x1', 'y1', 'x2', 'y2'], rest = new Map(), out = { moved: 0, worst: 0, clipped: 0, style: '' };
      const end = performance.now() + 40000; let quiet = 0;
      while (performance.now() < end && quiet < 20) {
        await new Promise(f => requestAnimationFrame(f));
        const g = d.querySelector('.memink'), y0 = v(d.querySelector('circle[data-n="0"]'), 'cy') + __dbg.tr.nodes[0][1]; out.style = g.dataset.ink;
        const on = !!d.querySelector('[data-keep="books"][transform]'); if (!on) { if (out.moved) quiet++; continue; }
        out.moved++; quiet = 0;
        const box = [...g.querySelectorAll('filter')].map(f => ['x', 'y', 'width', 'height'].map(n => v(f, n)));
        for (const m of d.querySelectorAll('line.mem')) {
          // along and beside the member as it is now: each stroke must keep the place it was drawn in, by its own two joints
          const [ax, ay, bx, by] = ends.map(n => v(m, n)), L = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / L, ty = (by - ay) / L;
          const s = [...g.querySelectorAll(`line[data-m="${m.dataset.k}"]`)].map(l => [1, 2].map(i => { const x = v(l, 'x' + i) - ax, y = v(l, 'y' + i) - ay, t = x * tx + y * ty; return [t > L / 2 ? t - L : t, y * tx - x * ty]; })).flat(2);
          const was = rest.get(m); if (!was) rest.set(m, s); else s.forEach((q, i) => { out.worst = Math.max(out.worst, Math.abs(q - was[i])); });
          if (box.some(b => [1, 2].some(i => v(m, 'x' + i) < b[0] + 4 || v(m, 'x' + i) > b[0] + b[2] - 4 || v(m, 'y' + i) < b[1] + 4 || v(m, 'y' + i) > b[1] + b[3] - 4))) out.clipped++;
        }
      }
      const now = () => d.querySelector('.memink').outerHTML, a = now(); TrussApp.redraw(); out.back = a === now(); return out;
    }, line);
    check(`restless, ${line}: every stroke follows its member on every frame, inside the filters' region`, r.style === line && r.moved > 20 && r.worst < .01 && r.clipped === 0, JSON.stringify(r));
    check(`restless, ${line}: afterwards the strokes are exactly the drawn ones`, r.back);
  }
  check('restless: no page errors', errs.length === 0, errs.join(' | ')); await c.close();
}
srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad} of ${check.results.length} checks passed`);
process.exit(bad ? 1 : 0);
