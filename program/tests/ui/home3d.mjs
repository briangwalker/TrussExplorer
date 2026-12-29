// #758 (UI-D7, UI-S2): Truss 3D's first view and ⌂ Home fit the bridge into the free part of the stage, as 2D's Home does: right of
// Inputs, under the top bar and the results card, left of the view cube, above the sweep bar's allowance. The sweep legend sits inside it.
// Analysis and a zoomed or panned view are left alone.
// #774 (UI-D7): the books too are inside the free box at Home, at heights 30, 70, 80 and 100, so they never run behind the results card.
// #771 (UI-D7, the PIP part): the supports, the desk corner under them, the books and the result callouts keep off the PIP's default box, at the
// same Home whether the PIP is open or folded.
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const sw = (p, d) => p.evaluate(d => { const x = document.querySelector(`[data-sw="t:${d}"]`); if (x) x.click(); return !!x; }, d);
// the free box (viewport px), every real joint's place on screen, and the windows it must stay clear of
const look = p => p.evaluate(() => {
  const v3 = __dbg.v3, m3 = __dbg.m3, cv = document.getElementById('c3d'), cr = cv.getBoundingClientRect(), F = v3.free;
  const R = el => { const r = el && el.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
  const pts = m3.nodes.map((n, i) => m3.ghost && m3.ghost.has(i) ? null : v3.proj(...n)).filter(Boolean).map(q => [q[0] + cr.left, q[1] + cr.top]);
  return { F: F && !F.whole ? { l: F.l + cr.left, t: F.t + cr.top, r: F.r + cr.left, b: F.b + cr.top } : null, pts,
    inputs: R(document.querySelector('.s-pan[data-win="inputs"]')), nav: R(document.getElementById('shellNav')), res: R(document.getElementById('resCard')),
    cube: R(cv.parentElement.querySelector('.navcube')), vh: innerHeight, zoom: v3.zoom };
});
const inside = (pts, F) => pts.filter(([x, y]) => x < F.l - 0.5 || x > F.r + 0.5 || y < F.t - 0.5 || y > F.b + 0.5).length;
// #771: what must not sit under the PIP's default box (viewport px): each support's dot with its desk corner, and the books' edges, 8 px clear
const under = p => p.evaluate(() => {
  const v3 = __dbg.v3, m3 = __dbg.m3, S = __dbg.S, cr = document.getElementById('c3d').getBoundingClientRect(), P = __shell.pipDefault, G = 8;
  const at = (x, y, z) => { const q = v3.proj(x, y, z); return [q[0] + cr.left, q[1] + cr.top]; };
  const sup = [], bk = [], nodes = m3.supports.filter(s => !s.ghost).map(s => m3.nodes[s.node]);
  nodes.forEach(n => { const q = at(...n); sup.push([q[0] + 2.6, q[1] + 6.6], at(n[0] < 100 ? 0 : 200, n[1], 0)); });
  const [b0, b1] = __dbg.tr.bookSpan, w = (+S.bookWidth || 209) / 2, z0 = Math.max(...m3.deck.map(d => m3.nodes[d][2])), z1 = z0 + Math.min(+S.bookThick || 32, 80);
  const c = [b0, b1].flatMap(x => [-w, w].flatMap(y => [z0, z1].map(z => [x, y, z])));
  c.forEach((a, i) => c.forEach((b, j) => { if (j > i && a.filter((v, k) => v !== b[k]).length === 1) for (let k = 0; k <= 40; k++) bk.push(at(...a.map((v, n) => v + (b[n] - v) * k / 40))); }));
  const hit = L => L.filter(([x, y]) => x > P.l - G + 0.5 && y > P.t - G + 0.5).length;
  const all = [...sup, ...bk, ...m3.nodes.filter((n, i) => !(m3.ghost && m3.ghost.has(i))).map(n => at(...n))], ext = i => Math.max(...all.map(q => q[i])) - Math.min(...all.map(q => q[i]));
  const F = v3.free, out = Math.max(...all.flatMap(([x, y]) => [F.l + cr.left - x, x - F.r - cr.left, F.t + cr.top - y, y - F.b - cr.top]));   // #774: how far (px) the drawing runs out of the free box
  return { out: +out.toFixed(1), ext: [ext(0) / v3.homeClear.s, ext(1) / v3.homeClear.s], sup: hit(sup), books: hit(bk), nSup: sup.length, nBk: bk.length, view: [...at(0, 0, 0), ...at(200, 0, 0)].map(v => +v.toFixed(2)), s: v3.homeClear.s, res: v3.resAt, F: v3.free, P };
});
const pipSt = (p, to) => p.evaluate(to => { __shell.setState('pip', to); return __shell.state.w[__shell.state.place].pip; }, to);
// UI-D7's floor (the UI Designer's ruling on #773): the fit of the REAL drawing, books included, left of or above the PIP's box (20 px of allowance for the dots and the gap)
// #774: and never more than fits the free box itself, whole
const floor = (u, s0) => Math.min(s0, (u.F.r - u.F.l - 20) / u.ext[0], (u.F.b - u.F.t - 20) / u.ext[1], Math.max((u.F.pip.l - u.F.l - 20) / u.ext[0], (u.F.pip.t - u.F.t - 20) / u.ext[1]));
const setH = (p, h) => p.evaluate(h => { const el = document.getElementById('height'); el.value = String(h); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, h);
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.5);
try {
  for (const [W, H] of [[1440, 900], [1366, 768], [1280, 720], [1024, 768], [1024, 600]]) {
    const tag = `${W}x${H}`;
    const p = await openPage(b, srv.url, { width: W, height: H }); await waitRows(p);
    check(`${tag}: the 3D switch is in the top bar`, await sw(p, 3)); await p.waitForTimeout(600);
    const a = await look(p);
    check(`${tag}: Truss 3D has a free box to fit into`, !!a.F, JSON.stringify(a.F));
    if (a.F) {
      check(`${tag}: every joint of the first 3D view is inside the free box`, inside(a.pts, a.F) === 0, `${inside(a.pts, a.F)} of ${a.pts.length} outside ${JSON.stringify(a.F)}`);
      if (W >= 1100 && a.inputs) check(`${tag}: the free box starts right of the Inputs window`, a.F.l >= a.inputs.r - 0.5, `${a.F.l} vs ${a.inputs.r}`);
      check(`${tag}: the free box is under the top bar and the results card`, (!a.nav || a.F.t >= a.nav.b) && (!a.res || a.F.t >= a.res.b), JSON.stringify({ F: a.F.t, nav: a.nav && a.nav.b, res: a.res && a.res.b }));
      check(`${tag}: the free box is left of the view cube`, !a.cube || a.F.r <= a.cube.l + 0.5, `${a.F.r} vs ${a.cube && a.cube.l}`);
      check(`${tag}: the free box stops above the sweep bar's allowance`, a.F.b <= a.vh - 12 - 96 + 0.5, `${a.F.b}`);
    }
    // #771 (UI-D7, the PIP part)
    const u = await under(p), s0 = Math.min((u.F.r - u.F.l) / 330, (u.F.b - u.F.t) / 210), lo = floor(u, s0);
    check(`${tag}: no support (or its desk corner) is within 8 px of the PIP's default box`, u.nSup >= 8 && u.sup === 0, JSON.stringify(u));
    check(`${tag}: the books are 8 px clear of the PIP's default box`, u.nBk > 400 && u.books === 0, `${u.books} of ${u.nBk}`);
    check(`${tag}: Home's size is between the real drawing's fit with the box left out and the no-PIP fit`, u.s <= s0 + 1e-6 && u.s >= lo - 1e-6, JSON.stringify({ s: u.s, s0, lo }));
    check(`${tag}: the whole drawing, books included, is inside the free box (#774)`, u.out <= 0.5, `${u.out} px out`);
    if (W === 1440) check(`${tag}: nothing is near the corner, so the size is the no-PIP size`, Math.abs(u.s / s0 - 1) < 0.01, `${u.s} vs ${s0}`);
    check(`${tag}: the results the box would cover are at the top right`, u.res === 'top', u.res);
    for (const to of ['T', 'W', 'I']) { const now = await pipSt(p, to); await p.waitForTimeout(350); const q = await under(p);
      check(`${tag}: the PIP as ${to} gives the same Home`, now === to && near(q.view, u.view), JSON.stringify({ now, a: u.view, b: q.view })); }
    // the UI Designer's MUST on #773: tall bridges (the starter sweep goes to 100 mm) keep clear too, never back to the full size with a support under the PIP
    const h0 = await p.evaluate(() => __dbg.S.height);
    for (const h of [30, 70, 80, 100]) {
      await setH(p, h); await p.waitForTimeout(400);
      const q = await under(p), hs = await p.evaluate(() => __dbg.S.height), f = floor(q, s0);
      check(`${tag}: at height ${h} no support (or its desk corner) is within 8 px of the PIP's default box`, hs === h && q.nSup >= 8 && q.sup === 0, JSON.stringify({ hs, sup: q.sup, s: q.s }));
      check(`${tag}: at height ${h} the books are 8 px clear of the PIP's default box`, q.nBk > 400 && q.books === 0, `${q.books} of ${q.nBk}`);
      check(`${tag}: at height ${h} the whole drawing, books included, is inside the free box (#774)`, q.out <= 0.5, `${q.out} px out`);
      check(`${tag}: at height ${h} Home is no smaller than the real drawing's fit with the box left out`, q.s <= s0 + 1e-6 && q.s >= f - 1e-6, JSON.stringify({ s: q.s, s0, f }));
    }
    await setH(p, h0); await p.waitForTimeout(400);
    check(`${tag}: back at the starter height, Home is what it was`, near((await under(p)).view, u.view));
    // a zoomed and panned view isn't refitted, and Home (the key on the focused picture, UI-K2) brings back the same fit. The orbit
    // keys work while the bridge is live; free3d makes it live for the test, as the lock button does
    await p.evaluate(() => { __dbg.S.free3d = true; document.getElementById('c3d').focus(); });
    for (const k of ['+', '+', '+', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowDown']) await p.keyboard.press(k);
    await p.waitForTimeout(200);
    const z = await look(p);
    if (a.F) check(`${tag}: a zoomed and panned view isn't pulled back into the box`, z.zoom > 1.4 && inside(z.pts, a.F) > 0, `zoom ${z.zoom}`);
    await p.keyboard.press('Home'); await p.waitForTimeout(500);
    const c = await look(p);
    if (a.F) check(`${tag}: Home puts the bridge back inside the same free box`, c.zoom === 1 && !!c.F && inside(c.pts, c.F) === 0 && Math.abs(c.F.l - a.F.l) < 1 && Math.abs(c.F.t - a.F.t) < 1, JSON.stringify({ zoom: c.zoom, F: c.F }));
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} Truss 3D Home checks passed`);
process.exit(bad ? 1 : 0);
