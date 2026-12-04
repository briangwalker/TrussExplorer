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
  redraw() { try { renderDrawing(); } catch (e) {} try { drawTrackers(); } catch (e) {} try { if (topOn()) render3D(); } catch (e) {} try { paintResOverlay(); } catch (e) {} },
});
window.__dbg = { get sweepVersion() { return SweepState.version; }, get live() { return SweepState.live(); }, onLive: fn => SweepState.onLive(fn), get S() { return S; }, drawTrackers: () => drawTrackers(), get rows() { return SweepState.rows(); }, get res() { return res; }, load: p => loadParams(p), get ctx() { return SweepState.ctx(); }, get tr() { return tr; }, get m3() { return m3; }, get r3() { return r3; }, get v3() { return v3; } };
})();
