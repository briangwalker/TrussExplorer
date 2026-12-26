// ---------- step 2b (#399, UI-W10): after an input change, a toast says what changed and offers Undo ----------
// One listener on the inputs pane. It remembers each control's last value and, on a change, shows the shell's toast
// ("Changed h 70 → 80 · Undo"); Undo puts the old value back through the control itself, so every handler runs as if
// the person had typed it. Only the balsaPixel shell has toasts (window.__shell, set up after app.js); the v61 layout
// is unchanged. Nothing here reads files or storage.
// Only a PERSON's change makes a toast (UI-W10, #502): start-up, restore, open and the app's own sets change values
// without one, and announce nothing. A change counts as the person's when its event is trusted (typed, clicked,
// dragged) or when it follows the person's own click or key within a second (a screen piece writing the value for
// them, as the ✎ editor and the limits-table boxes do). Any other change only moves the baseline, so a later Undo
// puts back the value the person really started from, never an older bridge's (#501).
// #501 (BPD-25): the app also sets boxes WITHOUT a change event (Open, a restore, an Undo while a sweep runs). So the
// baseline is read again from the screen at every one of the person's own clicks and keys, before that gesture can change
// anything, and a toast whose box the app has changed since is closed: its Undo would put back an older bridge's value.
// UI-W10: when a whole bridge lands (applyBridge) the baseline is read again and an open change toast closes at once.
// #510 (BPD-25): a click or key counts only once start-up has finished (the starter sweep has set its boxes, or a sweep
// is already on screen), so a click or key while the page loads never makes the start-up set the person's.
// #509 (RMA-106): a drag with the ✎ value editor (on the drawing, in Truss 3D or its joystick) writes the box at every step.
// While the person's pointer is down those writes are one change, however long it takes: each box's first value is kept, and
// one toast comes when the pointer is up (or cancelled), from the first value to the last; none if they are the same.
(() => {
  const pane = $('inputsPane'); if (!pane) return;
  const last = new Map();          // control id -> last value seen (as a string)
  let undoing = false;             // an Undo in flight: its own change gets no toast
  const GESTURE_MS = 1000;         // a synthetic change this soon after the person's own click or key is theirs
  let gestureAt = -Infinity;
  // start-up is finished once the starter sweep has run (95-keep-safe.js calls it when no sweep was restored) or once a
  // sweep is on screen (restored or run); the wrapper only notes that starterSweep returned and changes nothing it does
  let started = false;
  if (typeof starterSweep === 'function') {
    const first = starterSweep;
    starterSweep = function () { try { return first.apply(this, arguments); } finally { started = true; } };
  }
  const ready = () => started || (started = !!(typeof SweepState !== 'undefined' && SweepState.rows().length));
  let shown = null;                // the last change toast: { still(), close() }
  const down = new Set();          // the person's pointers that are down now (#509)
  const held = new Map();          // control id -> { box, name, was }: changed by a script while a pointer is down, not told yet
  let settleRaf = 0;
  document.addEventListener('pointerdown', ev => {
    if (!ev.isTrusted) return;
    if (ev.isPrimary) down.clear();   // a first finger or a new mouse press: any older one is over, even if its end never came
    settle();
    if (ready()) down.add(ev.pointerId);
  }, true);
  const lift = ev => {
    if (!ev.isTrusted || !down.delete(ev.pointerId) || down.size) return;
    // the drag's last step is already waiting for the next frame when the pointer goes up; this one runs right after it
    cancelAnimationFrame(settleRaf); settleRaf = requestAnimationFrame(settle);
  };
  document.addEventListener('pointerup', lift, true); document.addEventListener('pointercancel', lift, true);
  document.addEventListener('pointermove', ev => { if (down.size && ev.buttons === 0) lift(ev); }, true);   // its end was never sent here
  document.addEventListener('keydown', ev => { if (ev.isTrusted) settle(); }, true);   // a key right after the drag finds its toast up
  ['pointerdown', 'pointerup', 'keydown', 'keyup', 'touchstart', 'touchend', 'input'].forEach(n =>
    document.addEventListener(n, ev => {
      if (!ev.isTrusted || !ready()) return;
      if (n === 'pointerdown' || n === 'keydown' || n === 'touchstart') rebase();
      gestureAt = performance.now();
    }, true));
  const byPerson = ev => ev.isTrusted || performance.now() - gestureAt < GESTURE_MS;
  const sh = () => (window.__shell && window.__shell.toasts) || null;
  const isBox = el => el && el.matches && el.matches('input[type="number"], input[type="range"], input[type="checkbox"], select') && el.id && el.type !== 'file';
  const val = el => el.type === 'checkbox' ? (el.checked ? 'on' : 'off') : String(el.value);
  const same = (a, b) => a === b || (a !== '' && b !== '' && !isNaN(+a) && !isNaN(+b) && +a === +b);   // '72.0' is 72
  // the words: the row's label up to its " · " (h, L, Books …), else the control's own label or aria-label
  function nameOf(el) {
    const row = el.closest('.row'), lbl = row && row.querySelector('.lbl');
    let t = lbl ? lbl.textContent : '';
    if (!t) { const l = el.id && pane.querySelector(`label[for="${el.id}"]`); t = l ? l.textContent : (el.getAttribute('aria-label') || el.closest('label') && el.closest('label').textContent || el.id); }
    t = String(t).trim().split(' · ')[0].trim();
    return t.length > 28 ? t.slice(0, 27) + '…' : t;
  }
  const seen = el => { if (isBox(el)) last.set(el.id, val(el)); };
  pane.querySelectorAll('input, select').forEach(seen);
  // a range and its number box are one input (pair in 20-inputs.js): the range's id ends in R and the box has the base id
  const boxFor = el => (el.type === 'range' && /R$/.test(el.id) && $(el.id.slice(0, -1))) || el;
  // the baseline is what a control holds when the person reaches it: a value set meanwhile by Open, a restore or the app
  // itself (no toast for those) is read fresh here, so "Changed h 70 → 72" names the value they saw (#501)
  pane.addEventListener('focusin', ev => { const el = ev.target; if (!isBox(el)) return; seen(el); const box = boxFor(el); if (box !== el) seen(box); });
  // what the person sees is the baseline (#501): every box except the one being edited (and its range or number twin,
  // which follows it while a range is dragged) is read again; a toast whose box no longer shows its 'to' value is closed
  function rebase() {
    const a = document.activeElement, skip = new Set();
    if (isBox(a)) { skip.add(a.id); const box = boxFor(a); skip.add(box.id); if ($(a.id + 'R')) skip.add(a.id + 'R'); }
    pane.querySelectorAll('input, select').forEach(el => { if (!skip.has(el.id)) seen(el); });
    if (shown && !shown.still()) { const s = shown; shown = null; s.close(); }
  }
  // the pointer is up: tell what changed while it was down, in one toast (#509)
  function settle() {
    if (down.size) return;
    cancelAnimationFrame(settleRaf);
    const all = [...held.values()]; held.clear();
    all.forEach(({ box, name, was }) => { const now = val(box); if (!same(was, now)) tell(box, name, was, now); });
  }
  function show(name, from, to, undo, still) {
    const T = sh(); if (!T) return;
    // Undo acts only while the box still shows what this change made it; else the app has set it since, and it closes
    const text = `Changed ${name} ${from} → ${to}`;
    const h = T.show({ text, undo: () => { const s = shown; shown = null; if (s === me && still()) undo(); } });
    // close only this toast: never one another piece of the app has shown since, or one that has already faded
    const mine = () => { const e = T.el, t = e && !e.hidden && e.querySelector('.te-toast-t'); return !!t && t.textContent === text; };
    const me = { still, close: () => { if (mine() && h && h.close) h.close(); } };
    shown = me;
  }
  // UI-W10 (UI Designer's MUST on #609): opening a bridge, a file or a preset starts a new Undo baseline, and an open change
  // toast closes as the opened bridge lands, with no click or key needed. Every way the app puts a whole bridge on screen
  // (Open, a preset, a restore, the history, the closest stable bridge) goes through applyBridge (50-files.js, already
  // wrapped by 95-keep-safe.js); this wrapper only acts after it returns and changes nothing it does.
  function landed() {
    pane.querySelectorAll('input, select').forEach(seen);   // the whole bridge is the app's: every box, the focused one too
    held.clear();   // what a drag changed before it landed was the older bridge's (#501, #509)
    if (shown) { const s = shown; shown = null; s.close(); }
  }
  if (typeof applyBridge === 'function') {
    const ab = applyBridge;
    applyBridge = function () { try { return ab.apply(this, arguments); } finally { landed(); } };
  }
  // BPD-36 (UI-H2, UI-W10): a design loaded from a chart dot or a Load button (loadParams, 60-sweep.js) is a whole bridge too:
  // the same new baseline, and an open change toast closes as it lands. This wrapper changes nothing loadParams does.
  if (typeof loadParams === 'function') {
    const lp = loadParams;
    loadParams = function () { try { return lp.apply(this, arguments); } finally { landed(); } };
  }
  pane.addEventListener('change', ev => {
    const el = ev.target; if (!isBox(el)) return;
    const box = boxFor(el), id = box.id, now = val(box);
    const was = last.has(id) ? last.get(id) : (el !== box ? last.get(el.id) : undefined);
    last.set(id, now); if (el !== box) last.set(el.id, val(el));
    if (undoing || was === undefined || was === now) return;
    if (!ev.isTrusted && down.size) {   // a step of a drag (#509): keep where it started; an open toast it makes untrue closes
      if (!held.has(id)) held.set(id, { box, name: nameOf(box), was });
      if (shown && !shown.still()) { const s = shown; shown = null; s.close(); }
      return;
    }
    if (byPerson(ev)) tell(box, nameOf(box), was, now);
  });
  // a box's change toast; its Undo puts the old value back through the box itself
  function tell(box, name, was, now) {
    show(name, was, now, () => {
      undoing = true;
      try {
        if (box.type === 'checkbox') { box.checked = was === 'on'; box.dispatchEvent(new Event('change', { bubbles: true })); }
        else { setInput(box, was, 'input'); box.dispatchEvent(new Event('change', { bubbles: true })); }   // a sweep range saves and counts on 'input'; the order a real edit has
      } finally { undoing = false; }
    }, () => same(val(box), now));
  }
  // segmented pickers (family, pattern, bottom …): the pressed button is the value
  pane.addEventListener('click', ev => {   // capture: read the pressed button before the picker's own handler repaints it
    const b = ev.target.closest && ev.target.closest('.seg button[data-v]'); if (!b || undoing || !byPerson(ev)) return;
    const seg = b.closest('.seg'); if (!seg || !seg.id) return;
    const prev = [...seg.querySelectorAll('button[data-v]')].find(x => x.getAttribute('aria-pressed') === 'true' && x !== b);
    if (!prev || prev.dataset.v === b.dataset.v) return;
    const row = seg.closest('.row'), lbl = row && row.querySelector('.lbl');
    const name = (lbl ? lbl.textContent : seg.getAttribute('aria-label') || seg.id).trim().split(' · ')[0].trim();
    // after the click's own handler has repainted the pressed state
    setTimeout(() => { if (b.getAttribute('aria-pressed') !== 'true') return; show(name, prev.textContent.trim(), b.textContent.trim(), () => { undoing = true; try { prev.click(); } finally { undoing = false; } }, () => b.isConnected && b.getAttribute('aria-pressed') === 'true'); }, 0);
  }, true);
})();
// ---------- BPD-36 (#620 part 1; UI-H2, UI-W10): the app's one load listener on the PIP preview channel (TrussPreview) ----------
// A chart dot (70-charts.js) sends TrussPreview.load(params, 'chart'). Here the design goes on screen through the existing load path
// (loadParams), and the toast says 'Loaded design <summary>' with Undo. Undo puts back the bridge from just before the load
// (snapBridge / applyBridge, the history's own path), and only while the main view still holds the loaded design; once anything
// has changed it since, Undo does nothing (as a change toast's Undo). 'preview' and 'clear' are the PIP's to draw (list A / part 2):
// this listener never reads them, so a preview changes no main-view state and saves nothing (UI-A10, UI-A11).
(() => {
  if (typeof TrussPreview === 'undefined' || typeof TrussPreview.on !== 'function' || typeof loadParams !== 'function') return;
  const sh = () => (window.__shell && window.__shell.toasts) || null;
  const snap = () => { try { return typeof snapBridge === 'function' ? snapBridge() : null; } catch (e) { return null; } };
  TrussPreview.on(msg => {
    if (!msg || msg.kind !== 'load' || !msg.design) return;
    const d = msg.design, before = snap();
    loadParams(d);
    const T = sh(); if (!T || !before) return;
    const after = JSON.stringify(snap());
    let name = ''; try { name = summaryOf(d); } catch (e) { name = ''; }
    T.show({ text: name ? `Loaded design ${name}` : 'Loaded design', undo: () => { if (JSON.stringify(snap()) === after) applyBridge(before, 'before undoing a design loaded from the chart'); } });
    keepClearOfNotes();
  });
  // UI-W10 (UI Designer's MUST on #648, TE-B-1347): the load makes the charts out of date, and their note ('Out of date … · Go to
  // Run sweep') is drawn after the toast was placed. The shell already counts a chart's note as something a toast keeps clear of
  // (.chartstate), so while the toast is up, a note that appears or changes lays the stage out again and the toast moves clear of it.
  let mo = null, moT = 0;
  function keepClearOfNotes() {
    const stage = document.getElementById('stage'), sh = window.__shell;
    if (!stage || !sh || typeof sh.layout !== 'function' || typeof MutationObserver === 'undefined') return;
    const up = () => [...stage.querySelectorAll('.te-toast')].some(t => !t.hidden && t.textContent.trim() !== '');
    const stop = () => { if (mo) mo.disconnect(); mo = null; clearTimeout(moT); };
    stop();
    mo = new MutationObserver(ms => {
      if (!up()) { stop(); return; }
      const note = n => n.nodeType === 1 && (n.classList.contains('chartstate') || (n.closest && n.closest('.chartstate')));
      if (ms.some(m => note(m.target) || [...m.addedNodes].some(note))) sh.layout();
    });
    mo.observe(stage, { childList: true, subtree: true, characterData: true });
    moT = setTimeout(stop, 15000);   // a toast is gone well before this
  }
})();
