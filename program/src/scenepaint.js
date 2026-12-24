// ===== The Truss <-> Analysis transition, painted: the layer, its clock and its end (UIE-27, board TE-B-2073; #143, ART-M1, UI-M5, UI-M6) =====
// src/scenemotion.js says how everything moves; this file puts it on screen. The shell says when: only a press on the top bar's switches
// that changes the place, and only while Scene transitions is on.
// Two looks. THE FULL SCENE (1000 ms), so far Truss to Analysis only (step 2; the way back is step 3): the three Notebook + Calculator looks,
// with a sweep bar or its tab on screen to grow from. THE PLAIN FADE (150 ms) everywhere else: reduced motion, every other theme, the way back,
// from the Inputs page.
//
// HOW. The place changes at once and the scene is a picture of the place just left, on top of it: no pointer, no focus, hidden from
// screen readers. So nothing waits on it, and the press or key that ends it early also does its own job (UI-M5).
//   create({ stage, before, nav, bar, app, motion }) -> { take(from, covered), play(leaving), end(), running }
//     stage = #stage; before = the small view, which the layer goes under (stage < scene < PIP < windows); nav = the top bar; bar() = the sweep
//     bar or its tab, whichever is on screen, or null; app = TrussApp; motion = TrussSceneMotion.
//   take(from, covered): call it BEFORE the place changes. from = 'truss' | 'analysis'. Gives { layer, bar }: the picture on screen now, as an
//     element that isn't on the page yet, and for the full scene the sweep bar's box, picture and words (else null: the plain fade).
//     covered = something lies over the picture (the Inputs page): then it is the bare page, as for a list.
//   play(leaving): call it after the place has changed. Ends a scene that is still running first.
//   end(): the end state at once. Safe to call at any time.
// In the full scene the new place's windows, tabs and small view wait, see-through but there: they still take a press or a key, and one ends the
// scene. That and the top bar's flip are paused animations (Element.animate), so no element's own style or class changes and nothing is left.
// It never touches the app's own drawings, S or storage. A picture that can't be drawn is left out, never a throw (CODE-N3).
(function (root) {
'use strict';

const NS = 'http://www.w3.org/2000/svg';
// THE CLOCK. Going back to Truss, the page is still busy for about a third of a second after the press (the charts and the small view redraw
// themselves). A clock that ran through that would skip most of the scene. So it starts at the second frame, once the new place has been
// painted under the layer, and one frame moves it on by STEP ms at most: a long frame holds the scene still instead of skipping it.
// WALL ms after the press it ends whatever happens, so a very slow page is never left with the layer on.
const STEP = 50, WALL = 3000;
const LENGTH = 1000;     // ms (ART-M8)
const HAND = .85;        // the share of the scene where it starts to give way to the real page: Analysis lies on the page's paper, not on the
                         // calculator's screen, and the real small view lies straight, so without this both would jump at the end
const WORDS_MAX = 2;     // the sweep line's words grow with the screen, up to twice their size (a folded bar would make them giant)
const DROP = ['id', 'name', 'for', 'title', 'tabindex', 'role', 'aria-label', 'aria-live', 'aria-controls', 'data-go', 'data-sw', 'data-ic', 'data-win', 'data-tab', 'data-act'];

// left out of a copy's styles: those with a plain twin (inset-inline-start = left), which would win over it, and how a row shares its room out,
// because every part of the copy gets its measured width instead
const SKIP = /(^|-)(inline|block)(-|$)|^flex-(grow|shrink|basis)$/;

function create({ stage, before, nav, bar, app, motion }) {
  const doc = stage.ownerDocument, win = doc.defaultView;
  // while a scene is on: { layer, bar (null = the plain fade), ms (the scene's own time), last (the last frame's time), t0 (the press), frames,
  // raf, waits (the animations that hold the new windows back), and once the new place is laid out boxes, parts and flip }
  let run = null;
  const full = () => /^notebook-calc/.test(stage.dataset.theme || '') && typeof stage.animate === 'function' && !win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const div = (cls, ...kids) => { const e = doc.createElement('div'); e.className = cls; e.append(...kids); return e; };
  const boxOf = e => { const r = e.getBoundingClientRect(), s = stage.getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; };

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
  // a still copy of a small piece of the page (the sweep bar, the top bar). Its ids and what the app finds it by are left out, so nothing takes
  // it for the real one; the styles that hung on them are written in, by comparing the copy with the piece on the page.
  function copyPiece(e) {
    const c = e.cloneNode(true), from = [e, ...e.querySelectorAll('*')], to = [c, ...c.querySelectorAll('*')], on = from.map(shown);
    to.forEach((x, i) => { DROP.forEach(a => x.removeAttribute(a)); if (i && !on[i]) x.remove(); else if (i) x.style.setProperty('flex', 'none', 'important'); });
    stage.append(c);
    // again until nothing differs: a style written on one element can change what its children take from it. Written over the theme's !important rules
    for (let again = true, n = 0; again && n < 3; n++) {
      const diffs = to.map((x, i) => {
        if (!on[i]) return [];
        const a = win.getComputedStyle(from[i]), b = win.getComputedStyle(x);
        return Array.from(a).filter(k => !SKIP.test(k)).map(k => [k, a.getPropertyValue(k)]).filter(([k, v]) => v !== b.getPropertyValue(k));
      });
      again = diffs.some(d => d.length);
      diffs.forEach((d, i) => d.forEach(([k, v]) => to[i].style.setProperty(k, v, 'important')));
    }
    c.remove();
    Object.assign(c.style, { position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0' });
    return c;
  }
  // the sweep bar as it is on screen: its box, its picture, and the sweep line's words with where they start in it
  function takeBar() {
    const e = bar(); if (!e || !shown(e)) return null;
    const box = boxOf(e), w = e.querySelector('#sweepCount'), on = w && shown(w);
    return { box, pic: copyPiece(e), words: on ? w.textContent.trim() : '', at: on ? boxOf(w).x - box.x : 0 };
  }
  function take(from, covered) {
    end();   // its waiting windows would be copied see-through
    const layer = div('te-scene'); layer.setAttribute('aria-hidden', 'true'); layer.inert = true;
    if (covered) return { layer, bar: null };
    let b = null;
    if (from === 'truss' && full()) try { b = takeBar(); } catch (e) { b = null; }
    try {
      const d = doc.getElementById('draw');
      const pics = from === 'truss' && d && shown(d) ? [copyDrawing(d)] : [...stage.querySelectorAll('#c3d, #fsFill canvas')].filter(shown).map(copyCanvas);
      layer.append(...pics.filter(Boolean));
    } catch (e) { layer.textContent = ''; }
    return { layer, bar: b };
  }

  // ---------- the full scene, Truss to Analysis ----------
  const place = (e, b, more) => Object.assign(e.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }, more);
  // where the small view is laid out, whatever its slide from the stage's centre (UI-H9) still shows: the scene lands where it will be
  const homeOf = e => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight });
  const see = (e, on) => { e.style.display = on ? '' : 'none'; };
  // the slip: paper of the small view's size, with the picture the small view shows, where it shows it, so it doesn't move at the end
  function makeSlip() {
    const box = boxOf(before);
    const slip = div('te-scene-slip'), pic = ['#pipDraw', '#pipView3'].map(q => before.querySelector(q)).find(e => e && shown(e));
    if (pic) try {
      let c = null;
      if (pic.tagName === 'CANVAS') c = copyCanvas(pic);
      else { c = doc.createElementNS(NS, 'svg'); app.drawInto(c, { plain: true }); if (pic.hasAttribute('preserveAspectRatio')) c.setAttribute('preserveAspectRatio', pic.getAttribute('preserveAspectRatio')); }
      if (c) { const p = boxOf(pic); c.style.position = 'absolute'; place(c, { x: p.x - box.x, y: p.y - box.y, w: p.w, h: p.h }); slip.append(c); }
    } catch (e) { slip.textContent = ''; }
    return slip;
  }
  // called once the new place is laid out: the boxes, and every part at rest and unseen
  function build() {
    Object.assign(run.bar.pic.style, { left: '0', top: '0' });   // from here on its box moves it
    const b = run.bar, slip = shown(before) ? homeOf(before) : null, words = div('te-scene-words', b.words), plot = div('te-scene-plot');
    run.boxes = { stage: { w: stage.clientWidth, h: stage.clientHeight }, bar: b.box, slip };
    const chart = [...stage.querySelectorAll('#fsFill canvas')].find(shown);
    const p = run.parts = { ground: div('te-scene-ground'), ghosts: [0, 1, 2].map(() => div('te-scene-ghost')), bar: div('te-scene-bar', b.pic),
      screen: div('te-scene-screen', words, plot), words, plot: chart && chart.id !== 'c3Canvas' ? plot : null, slip: slip && makeSlip(), top: null };
    if (!p.plot) plot.remove();   // a list or the 3D chart has no flat axes: the screen stays empty
    const all = [p.ground, ...p.ghosts, p.bar, p.screen]; if (p.slip) all.push(p.slip);
    // the top bar flips as a copy, and the real one stays full height, see-through: a press on a bar 2 px thin would miss it
    if (shown(nav)) try {
      const n = boxOf(nav); p.top = div('te-scene-top', copyPiece(nav)); place(p.top, n); all.push(p.top);
      run.flip = hold(nav, [{}, { opacity: 0 }]);
    } catch (e) { p.top = null; }
    all.forEach(e => see(e, false)); run.layer.append(...all);
  }
  // a paused animation, moved by hand: at(0) = its first keyframe, at(1) = its second
  function hold(e, frames) {
    const a = e.animate(frames, { duration: 1000, fill: 'both' }); a.pause();
    return { at: x => { a.currentTime = x * 1000; }, off: () => a.cancel() };
  }
  function paintFull(ms) {
    const f = motion.frame(ms, 'toAnalysis', run.boxes, { length: LENGTH }), p = run.parts, b = run.bar;
    see(p.ground, f.landed);
    p.ghosts.forEach((e, i) => { const g = f.ghosts[i]; see(e, !!g); if (g) place(e, g, { opacity: String(g.opacity), filter: `blur(${g.blur}px)` }); });
    see(p.bar, !!f.bar);
    if (f.bar) p.bar.style.transform = `translate(${f.bar.x}px,${f.bar.y}px) scale(${f.bar.w / b.box.w},${f.bar.h / b.box.h})`;
    see(p.screen, !!f.screen);
    if (f.screen) {
      const grown = f.screen.w / b.box.w, words = f.screen.shows === 'words';
      place(p.screen, f.screen); see(p.words, words); if (p.plot) see(p.plot, !words);
      if (words) Object.assign(p.words.style, { left: b.at * grown + 'px', transform: `translateY(-50%) scale(${Math.min(WORDS_MAX, grown)})` });
    }
    if (p.slip) { see(p.slip, !!f.sheet); if (f.sheet) { place(p.slip, f.sheet, { transform: `rotate(${f.sheet.tilt}rad)` }); p.slip.style.setProperty('--lift', String(f.sheet.lift)); } }
    if (p.top) { const turning = f.top.scale < 1; see(p.top, turning); run.flip.at(turning ? 1 : 0); p.top.style.transform = `scaleY(${f.top.scale})`; }
    const over = Math.max(0, (ms / LENGTH - HAND) / (1 - HAND));
    run.layer.style.opacity = String(1 - over); run.waits.forEach(w => w.at(Math.min(1, over)));
    return f.done;
  }

  function end() {
    if (!run) return;
    const r = run; run = null;
    win.cancelAnimationFrame(r.raf); r.layer.remove(); [...r.waits, r.flip].forEach(a => a && a.off());
    ['pointerdown', 'keydown', 'resize'].forEach(k => win.removeEventListener(k, end, true));
    doc.removeEventListener('visibilitychange', end, true);
  }
  function paintFade(ms) {
    const w = stage.clientWidth, h = stage.clientHeight, all = { x: 0, y: 0, w, h };
    const f = motion.frame(ms, 'toTruss', { stage: { w, h }, bar: all, slip: null }, { reduced: true });   // the fade has no boxes and no direction
    run.layer.style.opacity = String(1 - f.fade);
    return f.done;
  }
  function tick(now) {
    if (!run) return;
    if (run.last !== null) run.ms += Math.max(0, Math.min(STEP, now - run.last));
    if (run.frames++ > 0) run.last = now;   // the first frame is the one that paints the new place
    let done = now - run.t0 > WALL;
    if (!done && !run.bar) done = paintFade(run.ms);
    // the full scene is built in the second frame, after the new place's own layout; a part that can't be painted ends the scene, never the page
    else if (!done && run.frames > 1) try { if (!run.parts) build(); done = paintFull(run.ms); } catch (e) { done = true; }
    if (done) { end(); return; }
    run.raf = win.requestAnimationFrame(tick);
  }
  function play(leaving) {
    end();
    if (!leaving || doc.hidden) return;
    const { layer, bar: b } = leaving;
    layer.style.opacity = '1'; if (b) { place(b.pic, { x: b.box.x, y: b.box.y, w: b.box.w, h: b.box.h }); layer.append(b.pic); } stage.insertBefore(layer, before);
    run = { layer, bar: b, waits: b ? [...stage.children].filter(e => e.matches('.s-pan:not(.res), .tabE')).map(e => hold(e, [{ opacity: 0 }, {}])) : [], ms: 0, last: null, t0: win.performance.now(), frames: 0, raf: 0 };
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
