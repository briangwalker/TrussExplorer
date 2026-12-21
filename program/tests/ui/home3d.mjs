// #758 (UI-D7, UI-S2): Truss 3D's first view and ⌂ Home fit the bridge into the free part of the stage, as 2D's Home does: right of
// Inputs, under the top bar and the results card, left of the view cube, above the sweep bar's allowance. The sweep legend sits inside it.
// Analysis and a zoomed or panned view are left alone.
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
try {
  for (const [W, H] of [[1440, 900], [1024, 600]]) {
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
