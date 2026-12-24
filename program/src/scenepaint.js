// ===== The Truss <-> Analysis transition, painted: the layer, its clock and its end (UIE-27, board TE-B-2073; #143, ART-M1, UI-M5, UI-M6) =====
// src/scenemotion.js says how everything moves; this file puts it on screen. The shell says when: only a press on the top bar's switches
// that changes the place, and only while Scene transitions is on.
// Built so far: step 1, the plain fade, in every theme (150 ms: frame()'s fade). Notebook + Calculator's full scene is steps 2 and 3.
//
// HOW. The place changes at once and the scene is a picture of the place just left, on top of it: no pointer, no focus, hidden from
// screen readers. So nothing waits on it, and the press or key that ends it early also does its own job (UI-M5).
//   create({ stage, before, app, motion }) -> { take(from, covered), play(leaving), end(), running }
//     stage = #stage; before = the element the layer goes under (the small view: stage < scene < PIP < windows); app = TrussApp;
//     motion = TrussSceneMotion.
//   take(from, covered): call it BEFORE the place changes. from = 'truss' | 'analysis'. Gives the picture on screen now, as an element that
//     isn't on the page yet. covered = something lies over the picture (the Inputs page): then it is the bare page, as for a list.
//   play(leaving): call it after the place has changed. Ends a scene that is still running first.
//   end(): the end state at once. Safe to call at any time.
// It never touches the app's own drawings, S or storage. A picture that can't be drawn is left out, never a throw (CODE-N3).
(function (root) {
'use strict';

const NS = 'http://www.w3.org/2000/svg';
// THE CLOCK. Going back to Truss, the page is still busy for about a third of a second after the press (the charts and the small view redraw
// themselves). A clock that ran through that would skip most of the scene. So it starts at the second frame, once the new place has been
// painted under the layer, and one frame moves it on by STEP ms at most: a long frame holds the scene still instead of skipping it.
// WALL ms after the press it ends whatever happens, so a very slow page is never left with the layer on.
const STEP = 50, WALL = 3000;

function create({ stage, before, app, motion }) {
  const doc = stage.ownerDocument, win = doc.defaultView;
  let run = null;   // while a scene is on: { layer, ms (the scene's own time), last (the last frame's time), t0 (the press), frames, raf }

  const shown = e => e.getClientRects().length > 0;
  // the picture lies where the one it copies lies, in the stage's own px
  function lay(e, r) {
    const s = stage.getBoundingClientRect();
    Object.assign(e.style, { position: 'absolute', left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    return e;
  }
  function copyCanvas(c) {
    const r = c.getBoundingClientRect(), k = doc.createElement('canvas');
    if (!c.width || !c.height) return null;
    k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0);
    return lay(k, r);
  }
  // the 2D bridge is drawn again, never cloned: a clone would repeat any id in #draw. Drawn with what
  // the main view shows (sweep ranges, ✎ tags, results), in its box and viewBox, it lies on the one it copies to a fifth of a px
  function copyDrawing(d) {
    const s = doc.createElementNS(NS, 'svg');
    app.drawInto(s, { ghosts: app.state.showGhosts !== false, dims: app.state.showDims !== false, results: true });
    ['viewBox', 'preserveAspectRatio'].forEach(a => { if (d.hasAttribute(a)) s.setAttribute(a, d.getAttribute(a)); });
    return lay(s, d.getBoundingClientRect());
  }
  function take(from, covered) {
    const layer = doc.createElement('div'); layer.className = 'te-scene'; layer.setAttribute('aria-hidden', 'true');
    if (covered) return layer;
    try {
      const d = doc.getElementById('draw');
      const pics = from === 'truss' && d && shown(d) ? [copyDrawing(d)] : [...stage.querySelectorAll('#c3d, #fsFill canvas')].filter(shown).map(copyCanvas);
      layer.append(...pics.filter(Boolean));
    } catch (e) { layer.textContent = ''; }
    return layer;
  }

  function end() {
    if (!run) return;
    const r = run; run = null;
    win.cancelAnimationFrame(r.raf); r.layer.remove();
    ['pointerdown', 'keydown', 'resize'].forEach(k => win.removeEventListener(k, end, true));
    doc.removeEventListener('visibilitychange', end, true);
  }
  function paint(ms) {
    const w = stage.clientWidth, h = stage.clientHeight, all = { x: 0, y: 0, w, h };
    const f = motion.frame(ms, 'toTruss', { stage: { w, h }, bar: all, slip: null }, { reduced: true });   // the fade has no boxes and no direction
    run.layer.style.opacity = String(1 - f.fade);
    return f.done;
  }
  function tick(now) {
    if (!run) return;
    if (run.last !== null) run.ms += Math.max(0, Math.min(STEP, now - run.last));
    if (run.frames++ > 0) run.last = now;   // the first frame is the one that paints the new place
    if (now - run.t0 > WALL || paint(run.ms)) { end(); return; }
    run.raf = win.requestAnimationFrame(tick);
  }
  function play(leaving) {
    end();
    if (!leaving || doc.hidden) return;
    leaving.style.opacity = '1'; stage.insertBefore(leaving, before);
    run = { layer: leaving, ms: 0, last: null, t0: win.performance.now(), frames: 0, raf: 0 };
    // UI-M5: a click or key ends it. Capture, and nothing is stopped, so the same press goes on to what it was meant for
    ['pointerdown', 'keydown', 'resize'].forEach(k => win.addEventListener(k, end, true));
    doc.addEventListener('visibilitychange', end, true);
    run.raf = win.requestAnimationFrame(tick);
  }
  return Object.freeze({ take, play, end, get running() { return !!run; } });
}

const api = Object.freeze({ create });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussScenePaint = api;
})(typeof window !== 'undefined' ? window : globalThis);
