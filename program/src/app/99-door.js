// ---------- the one door other layers use (balsaPixel's src/shell.js; the first draft of the UI module boundary, #109) ----------
window.TrussApp = Object.freeze({
  get state() { return S; }, get res() { return res; }, get noResult() { return noResultNow(); }, get rows() { return SweepState.rows(); }, get fsEl() { return fsEl; }, release: APP_RELEASE,
  hooks: HOOKS,   // setFs(key), renderKey(), renderSweep(): replace one to run code around the original
  save, toast, escH, topOn,
  // the same 2D drawing in any <svg> (#255 part A, UI-H5: the PIP and the main view share one drawing code). The picture only:
  // no listeners, no ghosts or dimension labels unless asked; never moves the main view. Redraw it after TrussApp.redraw().
  // design (UIE-19, optional): a { tr, res, S } snapshot to draw instead of the loaded design (a PIP preview, UI-H1); it is only read,
  // never stored, and S, tr and res stay as they were (UI-A11). Without it, nothing changes: the loaded design is drawn.
  drawInto(target, opts, design) { if (!(target instanceof SVGSVGElement) || target === $('draw')) throw new Error('drawInto needs an <svg> other than the main drawing'); renderDrawing(target, design || currentDesign(), opts); },
  // UIE-24 part 2 (TE-B-1910; the Architecture Lead's shape on #751): an Analysis chart drawn small into any <canvas> that isn't one of the
  // app's own (anything inside #s-track throws, as drawInto does for #draw). tab: 'trade' | 'c3' | 'curve' (part 2b: the Required-wood curve
  // through its paint-only half paintCurve in 80-view3d.js; 'hist' and 'mem' are lists, not charts: they throw). On the curve only the
  // dots that stand for a sweep design hit (a saved curve's dots have no design to load). opts { small: true } (the default): no legend, no table, no zoom,
  // no keyboard ring, short axis words. The picture only: no listeners; S, storage, tradeView, tradePts, dotKb, the legend, the table
  // and #s-track are never written, no sweep starts, and the main charts don't change by a pixel. It paints from the rows that exist.
  // Returns { tab, drawn, hit(x, y) }: drawn = dots painted; hit takes canvas CSS px and gives null or a frozen { params, design() },
  // params a copy of the row's params, design() the { tr, res, S } snapshot built from a copy (as previewDot does). Redraw it when the
  // main chart redraws (after TrussApp.redraw()).
  chartInto(canvas, tab, opts) {
    if (typeof HTMLCanvasElement === 'undefined' || !(canvas instanceof HTMLCanvasElement) || canvas.closest('#s-track')) throw new Error('chartInto needs a <canvas> that is not one of the app\'s own charts');
    const paint = { trade: paintTrade, c3: paint3, curve: paintCurve }[tab];
    if (!paint) throw new Error('chartInto: tab must be \'trade\', \'c3\' or \'curve\'');
    const r = paint(canvas, Object.assign({}, opts || {}, { small: true, ring: false, view: null, drag: null }));
    const pts = (r.pts || []).filter(q => q.p).map(q => ({ x: q.x, y: q.y, p: q.p }));
    const hit = (x, y) => {
      let best = null, bd = 8 * 8;
      pts.forEach(q => { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d <= bd) { bd = d; best = q; } });
      if (!best) return null;
      const p = best.p, params = JSON.parse(JSON.stringify(p));
      return Object.freeze({ params, design: () => designFor(rowSettings(JSON.parse(JSON.stringify(p)), S)) });
    };
    return Object.freeze({ tab, drawn: pts.length, hit });
  },
  // UIE-25 (UI-H10; the Architecture Lead's yes on #799): the bridge in 3D, drawn small into any <canvas> that isn't one of the app's own (#c3d or
  // anything inside #s-track throws). The picture only: no listeners; S, storage and the main view's camera and pixels are never written. It
  // reads the main view's direction (and Look from), never its zoom or pan. design (optional): a { tr, res, S } snapshot to draw instead of the
  // loaded bridge (a preview, UI-H1), with its own sizes; one that is unstable in 3D is drawn in ink. opts { dash: [on, off] }: the members'
  // dash. Returns { drawn, yaw, pitch, look }: drawn = members painted. Redraw it when the bridge or the main view's direction changes.
  view3dInto(canvas, opts, design) {
    if (typeof HTMLCanvasElement === 'undefined' || !(canvas instanceof HTMLCanvasElement) || canvas === $('c3d') || canvas.closest('#s-track')) throw new Error('view3dInto needs a <canvas> that is not one of the app\'s own');
    let d = null;
    if (design) {
      const q = design.res && design.res.mode3;
      d = { tr: design.tr, S: design.S, m3: q ? q.m3 : Truss3D.build3D(design.tr, d3opts(null, design.S)), r3: q ? q.r3 : null };
    }
    const p = paint3D(canvas, { small: true, dash: opts && opts.dash, design: d });
    return Object.freeze({ drawn: p ? p.segs.length : 0, yaw: v3.yaw, pitch: v3.pitch, look: look3 });
  },
  redraw() { try { renderDrawing(); } catch (e) {} try { drawTrackers(); } catch (e) {} try { if (topOn()) render3D(); } catch (e) {} try { paintResOverlay(); } catch (e) {} },
});
window.__dbg = { get sweepVersion() { return SweepState.version; }, get live() { return SweepState.live(); }, onLive: fn => SweepState.onLive(fn), get S() { return S; }, drawTrackers: () => drawTrackers(), get rows() { return SweepState.rows(); }, get res() { return res; }, load: p => loadParams(p), get ctx() { return SweepState.ctx(); }, get tr() { return tr; }, get m3() { return m3; }, get r3() { return r3; }, get v3() { return v3; } };
})();
