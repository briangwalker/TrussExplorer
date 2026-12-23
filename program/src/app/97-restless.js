// ---------- the restless bridge in Truss 2D (#144, BPD-62, board TE-B-2047; UI-M1 to M3, UI-M8, ART-M3) ----------
// HOW a moment moves is src/restlessmotion.js, WHEN one runs and what stops it is src/restlesswhen.js; both are pure. This part owns the
// clock, the dice, the events and the painting: it moves the lines renderDrawing has already drawn, and puts their exact attributes back.
// STEPS 1 AND 2 of 5: it paints in #draw only and it is OFF. Nothing on the page turns it on until the ☰ switch, the badge and the
// remembered stop are in (steps 3 to 5): a bridge that moves by itself needs a way to stop it first (WCAG 2.2.2). Off, it has no
// listener and no timer. The door is window.TrussRestless: turn(true | false), and state (restlesswhen's own frozen state, or null).
var restless = (() => {   // var: renderDrawing runs before this line does, and reads it as undefined
  const M = window.TrussRestlessMotion, W = window.TrussRestlessWhen;
  if (!M || !W) return null;
  const TICK_MS = 250, SHAKE_MS = 1600, EVAL_MS = 5000;   // EVAL_MS: before this much idle no moment can start, so nothing is worked out
  const TAG = { height: 'height', panels: 'panels', topShape: 'topEnd', bottom: 'curve' };   // the ✎ tag of each input, when it is drawn
  const POPUPS = 'dialog[open], .modal:not([hidden]), .te-pop:not([hidden]), .te-ve:not([hidden]), #dimPop:not([hidden]), #dockMenu:not([hidden]), #infoBox:not([hidden])';
  const now = () => performance.now();
  let st = null, off = null, timer = 0, raf = 0;
  let anim = null;       // the moment on screen: { key, t0, fr (its last frame), old (the shape before the change), settleAt }
  let pic = null;        // what #draw holds now, with the attributes it was drawn with
  let own = false;       // the bridge is setting its own input
  let app = false;       // the start-up sweep is setting its boxes
  let filed = false;     // a bridge or file has been opened on this visit (UI-M1)
  let dirty = false;     // the person has changed something the history may not hold yet
  let held = false, eat = false, clicking = false;   // a pointer is down; its click is to be swallowed; a person's click is being handled
  const pending = new Set();   // inputs changed while a pointer is down: one drag counts once (UI-M3)

  // ---- where the page is
  const shell = () => window.__shell || null;
  function place() { const sh = shell(); return !sh || !sh.state ? '' : sh.state.place !== 'truss' ? 'analysis' : topOn() ? 'truss3d' : 'truss2d'; }
  function blocked() {
    const sh = shell();
    return document.hidden || held || SweepState.live().kind !== 'none' || !!(sh && sh.inputsPage) || !!document.querySelector(POPUPS);
  }

  // ---- the inputs it may change, and their legal new values
  function legal(over) {
    const s = Object.assign({}, S, { diagLeft: S.diagLeft.slice(), vertLeft: S.vertLeft.slice() }, over);
    syncArrays(s);
    if (TrussLimits.checkInputs({ height: s.height, curve: s.curve, topEnd: s.topEnd, botEnd: s.botEnd, panels: s.panels, bottom: s.bottom, topShape: s.topShape, tableThick: s.tableThick }).length) return false;
    try {
      const r = C.analyze(C.buildTruss(design(null, s)), s.mat, s.load, anaOpts(null, s));
      return !!r.stable && r.envelope.length <= ((res && res.envelope) || []).length;   // never a bridge that falls down or newly leaves the envelope
    } catch (e) { return false; }
  }
  function targets(key) {
    // a value the person is still typing isn't finished, so it hasn't counted yet: leave that box alone
    const a = document.activeElement; if (a && (a.id === key || a.id === key + 'R')) return [];
    let to = [];
    if (key === 'height') to = [+S.height - 10, +S.height + 10].filter(v => v >= 40 && v <= 90);
    else if (key === 'panels') to = S.pattern === 'custom' || S.vertPreset === 'custom' ? [] : [+S.panels - 1, +S.panels + 1];   // fewer panels would cut a custom web short
    else if (key === 'topShape') to = S.topShape === 'flat' ? ['parabola', 'arc', 'catenary'] : ['flat'];
    else if (key === 'bottom') to = S.bottom !== 'flat' ? ['flat'] : +S.curve < 0 ? ['parabola', 'arc', 'catenary'] : [];   // flat or sagging, never arched
    return to.filter(v => legal({ [key]: v }));
  }
  // through the control itself, so update() runs as it does for a person
  function setKey(key, v) {
    own = true;
    try {
      if (key === 'height' || key === 'panels') setInput($(key), v);
      else { const b = $(key).querySelector(`button[data-v="${v}"]`); if (b) b.click(); }
    } finally { own = false; }
  }

  // ---- the picture
  const nodesNow = () => tr.nodes.map(n => ({ x: n[0], y: n[1] }));
  function pick() {
    const svg = $('draw'), all = sel => [...svg.querySelectorAll(sel)];
    const joint = svg.querySelector('circle[data-n]'); if (!joint) return null;
    const part = (el, names) => ({ el, was: names.map(n => [n, el.getAttribute(n)]) });
    const ends = ['x1', 'y1', 'x2', 'y2'], y0 = +joint.getAttribute('cy') + tr.nodes[+joint.dataset.n][1];
    const line = (el, k) => Object.assign(part(el, ends), { i: tr.elems[k].i, j: tr.elems[k].j });
    const p = { svg, y0, pts: nodesNow(), h: +S.height,
      lines: all('line.mem').map(l => line(l, +l.dataset.k)).concat(all('line[data-halo]').map(l => line(l, +l.dataset.halo))),
      joints: all('circle[data-n]').map(c => Object.assign(part(c, ['cx', 'cy']), { n: +c.dataset.n })), books: null, top: null, tag: null, arrow: null };
    const at = (sel) => { const el = svg.querySelector(sel); return el ? part(el, ['transform']) : null; };
    p.books = at('[data-keep="books"]'); p.top = at('[data-book="book2"]');   // a theme's one-piece books picture has no top book to bob
    p.tag = anim && at(`.dimlab[data-var="${TAG[anim.key]}"]`);
    if (p.tag) { const r = p.tag.el.querySelector('rect'), v = n => +r.getAttribute(n); p.tag.cx = v('x') + v('width') / 2; p.tag.cy = v('y') + v('height') / 2; }
    // the height arrow: the upright dimension line at x 107, from the table line up to h (dimLabels)
    const up = all('g > line').find(l => l.getAttribute('x1') === '107' && l.getAttribute('x2') === '107');
    if (up) p.arrow = [...up.parentNode.children].filter(l => Math.abs(+l.getAttribute('y2') - (y0 - p.h)) < 1e-6).map(l => Object.assign(part(l, ['y1', 'y2']), { both: l !== up }));
    // the shape to spring from: the same joints before the change. A joint with no match (a new web) starts where it belongs
    if (anim && anim.old && anim.key !== 'panels') p.from = p.pts.map((q, i) => { const o = anim.old.at[tr.keys[i]]; return o && (anim.key === 'height' || Math.abs(o.x - q.x) < 1e-6) ? o : q; });
    return p;
  }
  function put(q, vals) { q.was.forEach(([n], i) => q.el.setAttribute(n, vals[i])); }
  function restore() {   // the exact attributes it was drawn with (UI-M8: no offset left behind)
    if (!pic) return;
    [...pic.lines, ...pic.joints, ...(pic.arrow || []), pic.books, pic.top, pic.tag].forEach(q => q && q.was.forEach(([n, v]) => v === null ? q.el.removeAttribute(n) : q.el.setAttribute(n, v)));
  }
  function paint(at) {
    const f = anim.settleAt == null ? M.frame(at - anim.t0, anim.key, { shakeMs: SHAKE_MS }) : M.settle(anim.fr, at - anim.settleAt);
    if (anim.settleAt == null) anim.fr = f; else if (f.done) { finish(); return; }
    if (!pic) pic = pick();
    if (!pic) return;
    const m = pic.svg.getScreenCTM();   // read each frame: a zoom changes the viewBox without a redraw
    if (!m || !(m.a > 0)) { restore(); return; }
    const u = 1 / m.a, Y = y => pic.y0 - y, r = v => +v.toFixed(3);
    const pts = (pic.from && M.blend(pic.from, pic.pts, f.spring)) || pic.pts;
    const go = q => M.move(q, f, anim.key, { u, span: 200, sx: q.x, sy: Y(q.y), x0: 100, y0: pic.y0 });
    const to = pts.map(go);
    pic.lines.forEach(l => put(l, [r(to[l.i].x), r(to[l.i].y), r(to[l.j].x), r(to[l.j].y)]));
    pic.joints.forEach(c => put(c, [r(to[c.n].x), r(to[c.n].y)]));
    const h = pic.from ? anim.old.h + (pic.h - anim.old.h) * f.spring : pic.h;   // the deck, which the books and the arrow follow
    if (pic.books) put(pic.books, [`translate(0 ${r(pic.h - h - f.lift * u)})`]);
    if (pic.top) put(pic.top, [`translate(0 ${r(f.bob)})`]);
    if (pic.tag) put(pic.tag, [`translate(${r(pic.tag.cx)} ${r(pic.tag.cy)}) scale(${r(f.tag)}) translate(${r(-pic.tag.cx)} ${r(-pic.tag.cy)})`]);
    if (pic.arrow) { const y = r(go({ x: 107, y: h }).y); pic.arrow.forEach(l => put(l, [l.both ? y : l.was[0][1], y])); }
  }
  function finish() { restore(); anim = null; pic = null; cancelAnimationFrame(raf); raf = 0; }
  function loop() {
    raf = 0; tick();
    if (anim) paint(now());
    if (anim) raf = requestAnimationFrame(loop);
  }

  // ---- the rules' answers
  const ACT = {
    start(a) { if (a.changes && !st.reduced) { finish(); anim = { key: a.key, t0: now(), fr: null, old: null, settleAt: null }; raf = requestAnimationFrame(loop); } },   // Analysis: the PIP's, step 3
    change(a) {
      const to = targets(a.key); if (!to.length) return;
      if (dirty) { dirty = false; if (res && res.stable) backupBridge('after your changes'); }   // the person's bridge, before this one takes its place
      if (anim) { const old = {}; nodesNow().forEach((q, i) => { old[tr.keys[i]] = q; }); anim.old = { at: old, h: +S.height }; }
      setKey(a.key, to[Math.floor(Math.random() * to.length)]);
      clearTimeout(update.bk);   // UI-M2: the history doesn't log the bridge's own changes one by one
    },
    settle() { if (!anim) return; if (document.hidden) finish(); else anim.settleAt = now(); },   // hidden: no frame would come to ease it
    end() { finish(); },
    noteOff() {},   // the note is step 4
    stop() { clearInterval(timer); timer = 0; },
  };
  function send(ev) {
    if (!st) return;
    const r = W.step(st, Object.assign({ at: now() }, ev)); st = r.state;
    r.acts.forEach(a => ACT[a.type](a));
  }
  function tick() {
    if (!st || st.stopped) return;
    const P = place(), B = blocked(), look = !st.m && !B && now() - st.from >= EVAL_MS;
    send({ type: 'tick', place: P, blocked: B, free: look ? Object.keys(TAG).filter(k => !st.own.includes(k) && targets(k).length) : [], rnd: Math.random() });
  }

  // ---- the person's events. Every change that isn't the bridge's own is theirs: the ✎ box and drag set the input by an untrusted event
  const keyOf = id => { const k = String(id || '').replace(/R$/, ''); return k in TAG ? k : null; };
  function changed(id) {
    dirty = true;
    if (held) pending.add(String(id).replace(/R$/, '')); else send({ type: 'input', key: keyOf(id) });
  }
  function release() { held = false; const ids = [...pending]; pending.clear(); ids.forEach(id => send({ type: 'input', key: keyOf(id) })); }
  const onBridge = t => !!(t && t.closest && t.closest('#draw') && t.closest('.mem, [data-n], [data-halo], [data-keep="books"]'));
  const sheets = () => document.querySelectorAll('dialog[open], .modal:not([hidden])').length;
  function listen() {
    off = new AbortController();
    const on = (type, fn) => window.addEventListener(type, fn, { capture: true, passive: type === 'wheel', signal: off.signal });
    on('pointerdown', ev => {
      if (!ev.isTrusted) return;
      held = true; eat = false;
      // UI-M8: a press on the shaking bridge ends the moment and does nothing else, so its click never reaches the member
      if (st.m && onBridge(ev.target)) { eat = true; send({ type: 'bridgeClick' }); } else send({ type: 'act' });
    });
    ['pointerup', 'pointercancel'].forEach(t => on(t, ev => { if (ev.isTrusted) { release(); send({ type: 'act' }); } }));
    on('blur', ev => { if (ev.target === window) release(); });   // a press whose release the page never hears
    // scrolling comes from a wheel, a key or a press, which are all here; the page's own scrolling isn't the person's
    on('wheel', ev => { if (ev.isTrusted) send({ type: 'act' }); });
    on('keydown', ev => { if (ev.isTrusted) { eat = false; send({ type: 'act' }); } });
    on('pointermove', ev => { if (ev.isTrusted) send({ type: 'move' }); });
    on('change', ev => {
      const t = ev.target; if (own || app || !t || !t.closest) return;
      if (t.type === 'file') { filed = true; send({ type: 'quit', why: 'file' }); return; }
      if (t.id && t.closest('#inputsPane')) changed(t.id);
    });
    on('click', ev => {
      const t = ev.target; if (own || !t || !t.closest) return;
      if (ev.isTrusted) {
        if (eat) { eat = false; ev.preventDefault(); ev.stopImmediatePropagation(); return; }
        clicking = true; const n = sheets();
        const menu = !!t.closest('#dockBtn, summary, [data-step], [data-tab]');
        setTimeout(() => { clicking = false; if (menu || sheets() > n) send({ type: 'menu' }); }, 0);
      }
      // the sweep bar's ▶ and 'Re-run' press Run sweep for the person, inside their own click; the start-up sweep and the automatic re-run
      // (which follows the bridge's own changes too) press it later, by themselves
      if (clicking && t.closest('#runSweep, #bigSearch')) { send({ type: 'quit', why: 'sweep' }); return; }
      const b = t.closest('#inputsPane .seg button[data-v]'), seg = b && b.closest('.seg');
      if (seg && b.getAttribute('aria-pressed') !== 'true') changed(seg.id);
    });
    document.addEventListener('visibilitychange', tick, { signal: off.signal });
  }
  function leave() { clearInterval(timer); timer = 0; if (off) off.abort(); off = null; finish(); held = eat = clicking = false; pending.clear(); }

  // Load, and every way a whole bridge lands (a file, a preset, the history). They count even while this is off (UI-M1)
  { const lp = loadParams; loadParams = function () { filed = true; send({ type: 'quit', why: 'load' }); return lp.apply(this, arguments); }; }
  { const ab = applyBridge; applyBridge = function () { filed = true; send({ type: 'quit', why: 'file' }); return ab.apply(this, arguments); }; }
  { const ss = starterSweep; starterSweep = function () { app = true; try { return ss.apply(this, arguments); } finally { app = false; } }; }

  function turn(yes) {
    const mine = st ? st.own : [];   // never an input of theirs, also after the switch goes off and on
    leave();
    if (!yes) { if (st) send({ type: 'quit', why: 'off' }); return; }
    st = W.start({ at: now(), newUser: FIRST_VISIT && !filed, on: true, saved: null, settings: null, shakeMs: SHAKE_MS, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, own: mine });
    if (st.stopped) return;
    listen(); timer = setInterval(tick, TICK_MS);
  }
  window.TrussRestless = Object.freeze({ turn, get state() { return st; } });
  // after every redraw of #draw: the old lines are gone, so pick the new ones up and paint the same instant
  return { redrawn() { pic = null; if (anim) paint(now()); } };
})();
