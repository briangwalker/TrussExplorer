// ===== The Truss <-> Analysis transition, painted: the layer, its clock and its end (UIE-27, board TE-B-2073; #143, ART-M1, UI-M5, UI-M6) =====
// src/scenemotion.js says how everything moves; this file puts it on screen. The shell says when: only a press on the top bar's switches
// that changes the place, and only while Scene transitions is on.
// Two looks. THE FULL SCENE (1000 ms) in the three Notebook + Calculator looks: to Analysis the sweep bar grows into the calculator's screen
// (with a sweep bar or its tab on screen to grow from); to Truss the small view's slip grows into the sheet and its bridge is inked again.
// THE PLAIN FADE (150 ms) everywhere else: reduced motion, every other theme, from the Inputs page.
//
// HOW. The place changes at once and the scene is a picture of the place just left, on top of it: no pointer, no focus, hidden from
// screen readers. So nothing waits on it, and the press or key that ends it early also does its own job (UI-M5).
//   create({ stage, before, nav, bar, home, app, motion }) -> { take(from, covered), play(leaving), end(), running }
//     stage = #stage; before = the small view, which the layer goes under (stage < scene < PIP < windows); nav = the top bar; bar() = the sweep
//     bar or its tab, whichever is on screen, or null; home() = the small view's home box { x, y, w, h }, for when it is closed; app = TrussApp; motion = TrussSceneMotion.
//     With only the small view's tab on screen the slip shrinks into the tab, and on the way back it grows out of it (ART-M1).
//   take(from, covered): call it BEFORE the place changes. from = 'truss' | 'analysis'. Gives { layer, bar, slip, gone }: the picture on screen now, as an
//     element that isn't on the page yet, and for the full scene what it grows from: the sweep bar's box, picture and words, or the slip's box and
//     pictures (both null: the plain fade). gone = the windows that leave with it, as a copy, or null.
//     covered = something lies over the picture (the Inputs page): then it is the bare page, as for a list.
//   play(leaving): call it after the place has changed. Ends a scene that is still running first.
//   end(): the end state at once. Safe to call at any time.
// In the full scene the new place's windows, tabs and small view wait, see-through but there: they still take a press or a key, and one ends the
// scene. The windows that leave fade out over the first 160 ms, as a copy, both ways (the Graphics and UI Designers on #848). In Truss 3D the value tags on the
// bridge and Look from go with them. On the way back these, the view control and the ⓘ come in with the windows, as a copy too: the real ones lie under the layer. That and the top bar's flip are paused animations (Element.animate), so no element's own style or class changes and nothing is left.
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
const REDRAWN = 30;      // ms: setFs() (src/app/90-controls.js) redraws the bridge this long after a move, so the way back is built after that
const OUT = 160;         // ms: the windows that leave fade while the sweep bar squashes or the slip lifts (ART-M1's anticipation)
const LIE = 160;         // ms: the slip's tilt comes in over its lift, because the real small view it starts from lies straight
const PALE = .3;         // how strong the bridge on the slip is once it has lifted, to Truss 2D: a dark one sweeping over the page flashes (ART-M1, WCAG 2.3.1)
const UNSEEN = .001;     // not 0: the shell places a message (UI-W10) clear of every window it can see, and it reads 0 as not there
const LAST = .95;        // the way back: the picture lies where the real page is, so only its last 50 ms fade, once it has stopped rocking (a longer fade shows two)
const WORDS_MAX = 2;     // the sweep line's words grow with the screen, up to twice their size (a folded bar would make them giant)
// what lies on the picture and belongs to the windows (ART-M1): the view control (2D's round pad, 3D's cube), the ⓘ, and Truss 3D's value tags and Look from
const TAGS = ':is(#drawWrap, #fsFill) :is(.navpad, .navcube, .infobtn, .d3labs, .lookfrom)';
const DROP = ['id', 'name', 'for', 'title', 'tabindex', 'role', 'aria-label', 'aria-live', 'aria-controls', 'data-go', 'data-sw', 'data-ic', 'data-win', 'data-tab', 'data-act'];

// left out of a copy's styles: those with a plain twin (inset-inline-start = left), which would win over it, and how a row shares its room out,
// because every part of the copy gets its measured width instead
const SKIP = /(^|-)(inline|block)(-|$)|^flex-(grow|shrink|basis)$/;

function create({ stage, before, nav, bar, home, app, motion }) {
  const doc = stage.ownerDocument, win = doc.defaultView;
  // while a scene is on: { layer, bar, slip (both null = the plain fade), gone, ms (the scene's own time), last (the last frame's time), t0 (the press), frames,
  // raf, waits (the animations that hold the new windows back), and once the new place is laid out boxes, parts, flip and tags (the copy of TAGS, as they come in) }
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
  // the 2D bridge exactly as it is on screen. Drawn again (TrussApp.drawInto) it isn't the same on a small stage, where the main view gives its
  // words more room (UI-D7). Without ids, so none is there twice, and without what makes a part a control
  function copyDrawing(d) {
    const s = doc.createElementNS(NS, 'svg'); s.append(...[...d.childNodes].map(n => n.cloneNode(true)));
    s.querySelectorAll('*').forEach(e => DROP.forEach(a => e.removeAttribute(a)));
    ['viewBox', 'preserveAspectRatio'].forEach(a => { if (d.hasAttribute(a)) s.setAttribute(a, d.getAttribute(a)); });
    return lay(s, d.getBoundingClientRect());
  }
  // a still copy of a small piece of the page (the sweep bar, the top bar). Its ids and what the app finds it by are left out, so nothing takes
  // it for the real one; the styles that hung on them are written in, by comparing the copy with the piece on the page.
  function copyPiece(e) {
    const c = e.cloneNode(true), from = [e, ...e.querySelectorAll('*')], to = [c, ...c.querySelectorAll('*')], on = from.map(shown);
    to.forEach((x, i) => { DROP.forEach(a => x.removeAttribute(a)); if (i && !on[i]) x.remove(); else if (i) x.style.setProperty('flex', 'none', 'important'); });
    stage.append(c);
    try {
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
    } finally { c.remove(); }   // never left on the page, whatever happens
    Object.assign(c.style, { position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0' });
    return c;
  }
  // the sweep bar as it is on screen: its box, its picture, and the sweep line's words with where they start in it
  function takeBar() {
    const e = bar(); if (!e || !shown(e)) return null;
    const box = boxOf(e), w = e.querySelector('#sweepCount'), on = w && shown(w);
    return { box, pic: copyPiece(e), words: on ? w.textContent.trim() : '', at: on ? boxOf(w).x - box.x : 0 };
  }
  // the windows, tabs, view control, ⓘ and Truss 3D's value tags and Look from that leave with the picture, to fade as one, without the piece the scene grows from (own)
  const takeGone = own => copyAll([...stage.children].filter(e => e !== own && e.matches('.s-pan:not(.res), .tabE')).concat(...stage.querySelectorAll(TAGS)).filter(shown));
  // pieces of the page as one still copy: { host, late }, late = what is scrolled, or null. There is too much in them to write every style in (copyPiece), so
  // the copy goes in a shadow root with the page's own styles: ids and names there are its own, and nothing on the page can find them. Around each
  // piece stand its parents by name only, without a box, so the same rules reach it and it lies where it lay.
  function copyAll(pieces) {
    const host = div('te-scene-gone'); if (!host.attachShadow) return null;
    if (!pieces.length) return null;
    const root = host.attachShadow({ mode: 'open' }), extra = doc.createElement('style'), twins = new Map(), late = [];
    extra.textContent = '*{animation:none!important;transition:none!important;pointer-events:none!important}';
    root.append(...[...doc.querySelectorAll('style')].map(e => { const k = doc.createElement('style'); k.textContent = e.textContent; if (e.media) k.media = e.media; return k; }), extra);
    const around = e => {   // the copy's own parent
      if (!e) return root;
      if (!twins.has(e)) {
        const k = doc.createElement(e.localName); if (e.id) k.id = e.id; k.className = e.className;
        Object.assign(k.dataset, e.dataset); k.style.setProperty('display', 'contents', 'important'); twins.set(e, k); around(e.parentElement).append(k);
      }
      return twins.get(e);
    };
    pieces.forEach(e => {
      const c = e.cloneNode(true), from = [e, ...e.querySelectorAll('*')], to = [c, ...c.querySelectorAll('*')];
      from.forEach((x, i) => {   // what a clone leaves out: values, canvases and how far a list is scrolled
        const k = to[i];
        if (/^(input|select|textarea)$/.test(x.localName) && x.type !== 'file') { if (x.value !== k.value) k.value = x.value; if (x.checked !== k.checked) k.checked = x.checked; }
        else if (x.localName === 'canvas' && x.width && x.height) k.getContext('2d').drawImage(x, 0, 0);
        if (x.scrollTop || x.scrollLeft) late.push([k, x.scrollLeft, x.scrollTop]);
      });
      around(e.parentElement).append(c);
    });
    return { host, late };
  }
  function take(from, covered) {
    end();   // its waiting windows would be copied see-through
    const layer = div('te-scene'); layer.setAttribute('aria-hidden', 'true'); layer.inert = true;
    if (covered) return { layer, bar: null, slip: null };
    let b = null, slip = null, gone = null;
    if (full()) try { if (from === 'truss') b = takeBar(); else slip = takeSlip(); } catch (e) { b = slip = null; }
    try {
      const d = doc.getElementById('draw');
      const pics = from === 'truss' && d && shown(d) ? [copyDrawing(d)] : [...stage.querySelectorAll('#c3d, #fsFill canvas')].filter(shown).map(copyCanvas);
      if (slip) { slip.back = div('te-scene-back', ...pics.filter(Boolean)); layer.append(slip.back, slip.sheet); } else layer.append(...pics.filter(Boolean));
    } catch (e) { layer.textContent = ''; slip = null; }
    // on the way back they lie over the picture left behind and under the slip
    if (b || slip) try { gone = takeGone(b ? bar() : before); if (gone) { if (slip) slip.back.after(gone.host); else layer.append(gone.host); } } catch (e) { gone = null; }
    return { layer, bar: b, slip, gone };
  }

  // ---------- the full scene, Truss to Analysis ----------
  const place = (e, b, more) => Object.assign(e.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }, more);
  // where the small view is laid out, whatever its slide from the stage's centre (UI-H9) still shows: the scene lands where it will be
  const homeOf = e => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight });
  // the small view's tab, when only that is on screen: its box, else null
  const tabBox = () => { const t = stage.querySelector('.tabE[data-tab="pip"]'); return t && shown(t) && !shown(before) ? boxOf(t) : null; };
  const see = (e, on) => { e.style.display = on ? '' : 'none'; };
  // the slip: paper of the small view's size, with the picture the small view shows, where it shows it, so it doesn't move at the end
  function makeSlip(tabbed) {
    const slip = div('te-scene-slip');
    if (tabbed) { try { slip.append(bridge()); } catch (e) { slip.textContent = ''; } return slip; }
    const box = boxOf(before), pic = ['#pipDraw', '#pipView3'].map(q => before.querySelector(q)).find(e => e && shown(e));
    if (pic) try {
      let c = null;
      if (pic.tagName === 'CANVAS') c = copyCanvas(pic);
      else { c = doc.createElementNS(NS, 'svg'); app.drawInto(c, { plain: true }); if (pic.hasAttribute('preserveAspectRatio')) c.setAttribute('preserveAspectRatio', pic.getAttribute('preserveAspectRatio')); }
      if (c) { const p = boxOf(pic); c.style.position = 'absolute'; place(c, { x: p.x - box.x, y: p.y - box.y, w: p.w, h: p.h }); slip.append(c); }
    } catch (e) { slip.textContent = ''; }
    return slip;
  }
  // the bridge on a slip whose small view is closed. In shares of the slip, so it shrinks and grows with it
  function bridge() {
    const c = doc.createElementNS(NS, 'svg'); app.drawInto(c, { plain: true }); c.removeAttribute('style');
    Object.assign(c.style, { position: 'absolute', left: '6%', top: '6%', width: '88%', height: '88%' });
    return c;
  }
  // called once the new place is laid out: the boxes, and every part at rest and unseen
  function build() {
    Object.assign(run.bar.pic.style, { left: '0', top: '0' });   // from here on its box moves it
    const b = run.bar, tab = tabBox(), slip = tab ? home() : shown(before) ? homeOf(before) : null, words = div('te-scene-words', b.words), plot = div('te-scene-plot');
    run.boxes = { stage: { w: stage.clientWidth, h: stage.clientHeight }, bar: b.box, slip, tab };
    const chart = [...stage.querySelectorAll('#fsFill canvas')].find(shown);
    const p = run.parts = { ground: div('te-scene-ground'), ghosts: [0, 1, 2].map(() => div('te-scene-ghost')), bar: div('te-scene-bar', b.pic),
      screen: div('te-scene-screen', words, plot), words, plot: chart && chart.id !== 'c3Canvas' ? plot : null, slip: slip && makeSlip(!!tab), top: null };
    if (!p.plot) plot.remove();   // a list or the 3D chart has no flat axes: the screen stays empty
    const all = [p.ground, ...p.ghosts, p.bar, p.screen]; if (p.slip) all.push(p.slip);
    p.top = makeTop(); if (p.top) all.push(p.top);
    all.forEach(e => see(e, false)); run.layer.append(...all);
  }
  // the top bar flips as a copy, and the real one stays full height, see-through: a press on a bar 2 px thin would miss it
  function makeTop() {
    if (!shown(nav)) return null;
    try { const n = boxOf(nav), top = div('te-scene-top', copyPiece(nav)); place(top, n); run.flip = hold(nav, [{}, { opacity: UNSEEN }]); return top; } catch (e) { return null; }
  }
  function paintTop(top, f) {
    if (!top) return;
    const turning = f.top.scale < 1; see(top, turning); run.flip.at(turning ? 1 : 0); top.style.transform = `scaleY(${f.top.scale})`;
  }
  const paintGhosts = (list, f) => list.forEach((e, i) => { const g = f.ghosts[i]; see(e, !!g); if (g) place(e, g, { opacity: String(g.opacity), filter: `blur(${g.blur}px)`, transform: `rotate(${g.tilt}rad)` }); });
  // a paused animation, moved by hand: at(0) = its first keyframe, at(1) = its second
  function hold(e, frames) {
    const a = e.animate(frames, { duration: 1000, fill: 'both' }); a.pause();
    return { of: e, at: x => { a.currentTime = x * 1000; }, off: () => a.cancel() };
  }
  function paintGone(ms) {
    if (run.gone) { see(run.gone.host, ms < OUT); run.gone.host.style.opacity = String(Math.max(0, 1 - ms / OUT)); }
  }
  function paintFull(ms) {
    const f = motion.frame(ms, 'toAnalysis', run.boxes, { length: LENGTH }), p = run.parts, b = run.bar;
    see(p.ground, f.landed);
    paintGone(ms);
    paintGhosts(p.ghosts, f);
    see(p.bar, !!f.bar);
    if (f.bar) p.bar.style.transform = `translate(${f.bar.x}px,${f.bar.y}px) scale(${f.bar.w / b.box.w},${f.bar.h / b.box.h})`;
    see(p.screen, !!f.screen);
    if (f.screen) {
      const grown = f.screen.w / b.box.w, words = f.screen.shows === 'words';
      place(p.screen, f.screen); see(p.words, words); if (p.plot) see(p.plot, !words);
      if (words) Object.assign(p.words.style, { left: b.at * grown + 'px', transform: `translateY(-50%) scale(${Math.min(WORDS_MAX, grown)})` });
    }
    if (p.slip) { see(p.slip, !!f.sheet); if (f.sheet) { place(p.slip, f.sheet, { transform: `rotate(${f.sheet.tilt}rad)` }); p.slip.style.setProperty('--lift', String(f.sheet.lift)); } }
    paintTop(p.top, f);
    const over = Math.max(0, (ms / LENGTH - HAND) / (1 - HAND));
    run.layer.style.opacity = String(1 - over); run.waits.forEach(w => w.at(Math.min(1, over)));
    return f.done;
  }

  // ---------- the full scene, Analysis to Truss ----------
  // the slip as it leaves: its box, its tab's box if it grows out of that, and the sheet it becomes, with the small view's bridge on it. With neither the
  // small view nor its tab on screen it starts from its home (ART-M1). Every part sits in shares of the sheet, so the bridge grows with it and keeps its shape.
  function takeSlip() {
    const on = shown(before), box = on ? boxOf(before) : home(), tab = tabBox();
    if (!box || !(box.w > 0 && box.h > 0)) return null;
    const pic = on && ['#pipDraw', '#pipView3'].map(q => before.querySelector(q)).find(e => e && shown(e)), sheet = div('te-scene-sheet', div('te-scene-plain'));
    let c = null, at = null;
    if (pic) { const p = boxOf(pic); at = { x: p.x - box.x, y: p.y - box.y, w: p.w, h: p.h }; }
    if (pic && pic.tagName === 'CANVAS') c = copyCanvas(pic);
    else if (pic) { c = doc.createElementNS(NS, 'svg'); app.drawInto(c, { plain: true }); }
    else sheet.append(c = bridge());
    if (c && at) { c.removeAttribute('style'); Object.assign(c.style, { position: 'absolute', objectFit: 'contain', left: 100 * at.x / box.w + '%', top: 100 * at.y / box.h + '%', width: 100 * at.w / box.w + '%', height: 100 * at.h / box.h + '%' }); sheet.append(c); }
    // tab-sized from the first picture on, also while the page is awaited
    place(sheet, tab ? motion.frame(0, 'toTruss', { stage: { w: stage.clientWidth, h: stage.clientHeight }, bar: box, slip: box, tab }).sheet : box);
    return { box, tab, sheet, pic: c, back: null };
  }
  // the pen: each solid line gets its own length as 1 and is dashed by --ink, so all of them draw at once, each from its start to its end. What
  // no pen draws in one stroke (words, fills, dashed lines, the theme's pictures) comes in with the ink instead.
  function penLines(svg) {
    const whole = [...svg.querySelectorAll('.te-drawpic, .dimlab, text')].filter(e => !e.parentElement.closest('.te-drawpic, .dimlab'));
    const fade = (e, k, v) => e.style.setProperty(k, `calc(${v} * var(--ink))`, 'important'), todo = [];
    whole.forEach(e => todo.push([e, 'whole', win.getComputedStyle(e).opacity]));
    svg.querySelectorAll('line, path, polyline, polygon, circle, ellipse, rect').forEach(e => {
      if (e.closest('.te-drawpic, .dimlab')) return;
      const s = win.getComputedStyle(e), line = s.stroke !== 'none', solid = line && s.strokeDasharray === 'none';
      todo.push([e, solid ? 'pen' : 'whole', solid ? s.fillOpacity : s.opacity]);
    });
    todo.forEach(([e, how, v]) => {
      if (how === 'whole') { fade(e, 'opacity', v); return; }
      e.setAttribute('pathLength', '1'); fade(e, 'fill-opacity', v);
      e.style.setProperty('stroke-dasharray', '1 2', 'important'); e.style.setProperty('stroke-dashoffset', 'calc(1px * (1 - var(--ink)))', 'important');
    });
  }
  // called once the new place is laid out and its bridge redrawn
  function buildBack() {
    const { sheet, box, tab } = run.slip, w = stage.clientWidth, h = stage.clientHeight, page = div('te-scene-page'), real = bar();
    const c3 = doc.getElementById('c3d'), flat = doc.getElementById('draw'), solid = !!(c3 && shown(c3));
    const p = run.parts = { ghosts: [0, 1, 2].map(() => div('te-scene-ghost te-scene-paper')), page, ink: null, pop: null, at: { x: 0, y: h - 1, w: 1, h: 1 }, top: null };
    place(page, { x: 0, y: 0, w, h });
    // in 3D the sheet flies in with the whole picture on it, and nothing is inked (TE-B-2074)
    if (solid) { const c = copyCanvas(c3); if (c) page.append(c); if (run.slip.pic) run.slip.pic.remove(); }
    see(page, solid); sheet.append(page);
    if (real && shown(real)) { p.at = boxOf(real); const c = copyPiece(real); c.style.setProperty('opacity', '1', 'important'); p.pop = div('te-scene-bar', c); 
      // the real bar takes over from its copy as it fades in with the other windows, at the copy's size, so there are never two
      run.real = run.waits.find(a => a.of === real) || null;
      if (run.real && win.getComputedStyle(real).transform === 'none') run.waits.push(run.size = hold(real, [{ scale: '.9', transformOrigin: '0 100%' }, { scale: '1.1', transformOrigin: '0 100%' }])); }
    p.top = makeTop();
    run.boxes = { stage: { w, h }, bar: p.at, slip: box, tab };
    sheet.before(...p.ghosts); const over = [p.pop, p.top].filter(Boolean); run.layer.append(...over);
    if (!solid) p.flat = flat;
    p.solid = solid ? c3 : null;
    // the real tags, view control and ⓘ wait like the windows; under the layer they show only as it fades, so that each and its copy together are as clear as a window
    tagsOf().forEach(e => run.waits.push(hold(e, [{ opacity: UNSEEN }, {}])));
    [...p.ghosts, ...over].forEach(e => see(e, false));
  }
  // the page's picture is the real one, and keeps up with it: the app fits the bridge again once or twice after a move, when its windows have
  // settled. The bridge is copied again only when it was drawn again or its box or view changed; the 3D canvas is copied each frame, which costs next to nothing.
  function freshPage(p) {
    if (p.solid) { const c = p.page.firstChild; if (c && p.solid.width && p.solid.height) { if (c.width !== p.solid.width || c.height !== p.solid.height) { c.width = p.solid.width; c.height = p.solid.height; } const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(p.solid, 0, 0); } return; }
    if (!p.flat || !shown(p.flat)) return;
    const r = p.flat.getBoundingClientRect(), sig = [r.left, r.top, r.width, r.height].join(), first = p.flat.firstChild;
    if (sig === p.sig && first === p.first && p.flat.getAttribute('viewBox') === p.view) return;
    p.sig = sig; p.first = first; p.view = p.flat.getAttribute('viewBox'); if (p.ink) p.ink.remove();
    see(p.page, true); p.ink = copyDrawing(p.flat); p.page.append(p.ink); penLines(p.ink);   // seen, so that its styles can be read
  }
  // the view control, the ⓘ and Truss 3D's value tags and Look from, on this side of the layer: copied when they start to show, and again whenever the app has moved or changed them
  const tagsOf = () => [...stage.querySelectorAll(TAGS)].filter(shown);
  function paintTags(over) {
    if (!(over > 0)) return;
    const real = tagsOf(), sig = real.map(e => e.outerHTML).join();
    if (!run.tags || run.tags.sig !== sig) { if (run.tags) run.tags.host.remove(); run.tags = Object.assign(copyAll(real) || { host: div('te-scene-gone') }, { sig }); run.slip.sheet.after(run.tags.host); }
    run.tags.host.style.opacity = String(over);
  }
  function paintBack(ms) {
    const f = motion.frame(ms, 'toTruss', run.boxes, { length: LENGTH }), p = run.parts, s = f.sheet, { w, h } = run.boxes.stage, { sheet, box, pic, back } = run.slip;
    freshPage(p); paintGone(ms);
    // behind it the calculator gives a little; from landing on the layer's own paper is there instead, so nothing shows at the sheet's corners
    see(back, !!f.recoil); if (f.recoil) back.style.transform = `translate(${f.recoil.x}px,${f.recoil.y}px) scale(${f.recoil.w / w},${f.recoil.h / h})`;
    paintGhosts(p.ghosts, f);
    place(sheet, s, { transform: `rotate(${s.tilt * Math.min(1, ms / LIE)}rad)` }); sheet.style.setProperty('--lift', String(s.lift));
    // the slip is plain; the stage's own paper comes through as it grows into the sheet
    sheet.firstChild.style.opacity = String(Math.max(0, Math.min(1, (w - s.w) / Math.max(1, w - box.w))));
    p.page.style.transform = `scale(${s.w / w},${s.h / h})`;
    if (p.ink) { const inking = f.ink < 1 || f.landed; see(p.page, inking && f.ink > 0); if (pic) { see(pic, !inking); pic.style.opacity = String(1 - (1 - PALE) * Math.sin(Math.PI / 2 * Math.min(1, ms / LIE))); } p.ink.style.setProperty('--ink', String(f.ink)); }
    const over = Math.min(1, Math.max(0, (ms / LENGTH - HAND) / (1 - HAND)));
    if (p.pop) { see(p.pop, !!f.bar && f.bar.w > 0 && !(run.real && over > 0)); if (f.bar) p.pop.style.transform = `translate(${f.bar.x}px,${f.bar.y}px) scale(${f.bar.w / p.at.w},${f.bar.h / p.at.h})`; }
    paintTop(p.top, f); paintTags(over);
    run.layer.style.opacity = String(Math.min(1, Math.max(0, (1 - ms / LENGTH) / (1 - LAST)))); run.waits.forEach(a => a.at(over));
    if (run.real && over > 0) run.real.at(1);
    if (run.size) run.size.at(f.bar && over > 0 ? Math.max(0, Math.min(1, (f.bar.w / p.at.w - .9) / .2)) : .5);
    return f.done;
  }

  function end() {
    if (!run) return;
    const r = run; run = null;
    win.cancelAnimationFrame(r.raf); win.clearTimeout(r.timer); r.layer.remove(); [...r.waits, r.flip].forEach(a => a && a.off());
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
    if (!run.ready) { if (now - run.t0 > WALL) end(); else run.raf = win.requestAnimationFrame(tick); return; }
    if (run.last !== null) run.ms += Math.max(0, Math.min(STEP, now - run.last));
    if (run.frames++ > 0) run.last = now;   // the first frame is the one that paints the new place
    let done = now - run.t0 > WALL;
    if (!done && !run.bar && !run.slip) done = paintFade(run.ms);
    // the full scene is built in the second frame, after the new place's own layout; a part that can't be painted ends the scene, never the page
    else if (!done && run.frames > 1) try { if (!run.parts) (run.bar ? build : buildBack)(); done = (run.bar ? paintFull : paintBack)(run.ms); } catch (e) { done = true; }
    if (done) { end(); return; }
    run.raf = win.requestAnimationFrame(tick);
  }
  function play(leaving) {
    end();
    if (!leaving || doc.hidden) return;
    const { layer, bar: b, slip, gone } = leaving;
    // known before anything is put on the page, so that end() takes everything away again if a step here throws
    run = { layer, bar: b, slip, gone, tags: null, ready: !slip, timer: 0, real: null, size: null, waits: [], ms: 0, last: null, t0: win.performance.now(), frames: 0, raf: 0 };
    try { start(); } catch (e) { end(); }
  }
  function start() {
    const { layer, bar: b, slip, gone } = run;
    layer.style.opacity = '1'; if (b) { place(b.pic, { x: b.box.x, y: b.box.y, w: b.box.w, h: b.box.h }); layer.append(b.pic); } stage.insertBefore(layer, before);
    if (gone) gone.late.forEach(([e, x, y]) => { e.scrollLeft = x; e.scrollTop = y; });   // only on the page can it scroll
    if (b || slip) [...stage.children].filter(e => e.matches('.s-pan:not(.res), .tabE')).forEach(e => run.waits.push(hold(e, [{ opacity: UNSEEN }, {}])));
    // UI-M5: a click or key ends it. Capture, and nothing is stopped, so the same press goes on to what it was meant for
    ['pointerdown', 'keydown', 'resize'].forEach(k => win.addEventListener(k, end, true));
    doc.addEventListener('visibilitychange', end, true);
    // set after the app's own timer of the same length, so it runs right after it
    if (slip) { const mine = run; mine.timer = win.setTimeout(() => { mine.ready = true; }, REDRAWN); }
    run.raf = win.requestAnimationFrame(tick);
  }
  return Object.freeze({ take, play, end, get running() { return !!run; } });
}

const api = Object.freeze({ create });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussScenePaint = api;
})(typeof window !== 'undefined' ? window : globalThis);
