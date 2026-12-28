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
// #509 (RMA-117): a sweep range is one input: its two ends and its sweep switch. A typed range names the input it belongs to
// ("Changed h sweep from 10 → 20"), and one drag of a range gives one toast ("Changed h sweep 10 to 100 → 15 to 105", or
// "off → 63 to 77" when it turned the sweep on), whose Undo puts back both ends and the switch.
// #509 (RMA-120): the wheel over the drawing walks the sweep's step. One roll is one change: when it rests, one toast ("Changed h sweep
// step 1.25 → 5"). Turned in mid-drag, the drag's own toast tells the step too, on release or when the wheel rests, whichever is later.
// #980 (UIE-40, UI-W10, WCAG 4.1.3): an Undo is spoken, not shown. #undoLive, a hidden live region that is in the page from the start, says
// once what is back ("Undone: h is 70 again"), with the input's whole name also where the toast cuts it.
// UIE-41 (#980): a sweep without an input of its own (total book mass, load position, the two stick sweeps) names its boxes by the sweep
// ("Changed total book mass sweep from 1.5 → 1.6"), and a drop-down list is told by its label and its choices ("bow direction bow out → bow in").
// UIE-43 (#980): the switch on an input's own row names the sweep, not the input ("Changed h sweep on → off"); one whose label says it itself
// ("Sweep load shape") keeps its label. undoSay() lets the toasts made elsewhere (the Members tab, 'Loaded design' below) speak through #undoLive too.
let undoSay = () => {}, closeMemToast = null;   // closeMemToast: closes the Members tab's latest toast, if it is still up (memUndoable(), 93-members.js)
(() => {
  const pane = $('inputsPane'); if (!pane) return;
  const last = new Map();          // control id -> last value seen (as a string)
  let undoing = false;             // an Undo in flight: its own change gets no toast
  const live = document.createElement('span'); live.id = 'undoLive'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
  live.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0';   // as #bigLive
  document.body.appendChild(live);
  const SAID_MS = 4000; let saidT = 0;
  const say = words => { clearTimeout(saidT); live.textContent = words; if (words) saidT = setTimeout(() => say(''), SAID_MS); };
  undoSay = say;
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
  const ranges = new Map();        // an input's id -> { k, was }: its sweep range as it was when the pointer that moved it went down
  const steps = new Map();         // a sweep's letter -> { box, was }: its step as it was when the wheel began to turn
  const REST_MS = 400;             // no notch for this long: the wheel rests
  let wheel = false, rolling = false, rollRaf = 0, rollT = 0;   // wheel: a real wheel event is being handled now
  document.addEventListener('wheel', ev => { if (!ev.isTrusted || !ready()) return; wheel = true; setTimeout(() => { wheel = false; }, 0); }, { capture: true, passive: true });
  const rest = () => { cancelAnimationFrame(rollRaf); clearTimeout(rollT); rolling = false; };
  let settleRaf = 0;
  // a drag's last step can still wait for its frame when the pointer goes up. This callback is asked for before the step's own (the
  // document hears the move first), so in that frame the step is known to be the drag's; a click in between isn't
  let late = false, lateRaf = 0;
  const dragging = () => down.size > 0 || late;
  document.addEventListener('pointermove', ev => { if (!ev.isTrusted || !down.size) return; cancelAnimationFrame(lateRaf); lateRaf = requestAnimationFrame(() => { late = !down.size; }); }, true);
  document.addEventListener('pointerdown', ev => {
    if (!ev.isTrusted) return;
    if (ev.isPrimary) down.clear();   // a first finger or a new mouse press: any older one is over, even if its end never came
    settle(true);
    if (ready()) down.add(ev.pointerId);
  }, true);
  const lift = ev => {
    if (!ev.isTrusted || !down.delete(ev.pointerId) || down.size) return;
    // the drag's last step is already waiting for the next frame when the pointer goes up; this one runs right after it
    cancelAnimationFrame(settleRaf); settleRaf = requestAnimationFrame(() => settle());
  };
  document.addEventListener('pointerup', lift, true); document.addEventListener('pointercancel', lift, true);
  document.addEventListener('pointermove', ev => { if (down.size && ev.buttons === 0) lift(ev); }, true);   // its end was never sent here
  document.addEventListener('keydown', ev => { if (ev.isTrusted) settle(true); }, true);   // a key right after the drag, or in mid-roll, finds its toast up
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
  // whole: the name as it is spoken, never cut (#980)
  function nameOf(el, whole) {
    const o = el.id === 'swVaryOv' ? 'O' : (/^swOn([A-Z])$/.exec(el.id) || [])[1], own = o && inputOf(o);   // a sweep's switch: on its input's row, or in the 3D ranges
    if (own || (o && el.closest('.swchip'))) return `${ownName(own ? $(own) : el, whole)} sweep`;
    const m = /^sw([A-Z])([01s])$/.exec(el.id), key = m && inputOf(m[1]);   // a range's from / to / step box: its input's name first (#509)
    const v = m && !key && SWV.find(x => x.k === m[1]);   // no such input: the sweep's own name (60-sweep.js), without its unit or note
    return key || v ? `${key ? ownName($(key), whole) : cut(bare(v.name), whole)} sweep ${{ 0: 'from', 1: 'to', s: 'step' }[m[2]]}` : ownName(el, whole);
  }
  const bare = t => t.replace(/ *\([^()]*\)$/, ''), cut = (t, whole) => whole || t.length <= 28 ? t : t.slice(0, 27) + '…';
  // a label's words, without the choices of a list that stands inside it
  const labelText = l => { const c = l.cloneNode(true); c.querySelectorAll('select').forEach(x => x.remove()); return c.textContent; };
  // a value as the person reads it: a list's choice, not the value behind it
  const word = (el, v) => { const o = el.tagName === 'SELECT' && [...el.options].find(x => x.value === v); return o ? o.textContent.trim() : v; };
  // the input a sweep letter belongs to, when it has a from / to range the drawing can drag (DIMVARS, 30-drawing.js)
  const inputOf = k => Object.keys(DIMVARS).find(key => DIMVARS[key].sw === k && !DIMVARS[key].chips && $(key) && $('sw' + k + '0'));
  function ownName(el, whole) {
    const row = el.closest('.row'), lbl = row && row.querySelector('.lbl');
    let t = lbl ? lbl.textContent : '';
    if (!t) { const l = el.id && pane.querySelector(`label[for="${el.id}"]`); t = l ? labelText(l) : (el.getAttribute('aria-label') || el.closest('label') && labelText(el.closest('label')) || el.id); }
    t = String(t).trim().split(' · ')[0].trim();
    if (whole) return bare(t);   // spoken without the unit or note that ends the label: "Brace depth below the top"
    return cut(t);
  }
  // #993 (BPD-89, WCAG 1.3.1, 2.4.6): a range's boxes say only "from", "to" or "step" on screen, and nine switches only "sweep". Their
  // spoken names say the input too, in the toast's whole words ("h sweep from"); the word on screen stays part of the name (WCAG 2.5.3).
  pane.querySelectorAll('input').forEach(el => {
    if (/^sw[A-Z][01s]$/.test(el.id) || (el.type === 'checkbox' && el.closest('label') && labelText(el.closest('label')).trim() === 'sweep')) el.setAttribute('aria-label', nameOf(el, true));
  });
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
  // the pointer is up and the wheel rests: tell what they changed, in one toast (#509). now: a new press or key doesn't wait for the wheel
  function settle(now) {
    if (down.size) return;
    cancelAnimationFrame(settleRaf); cancelAnimationFrame(lateRaf); late = false;
    if (rolling && !now) return;   // rest() comes, and settles
    rest();
    const moved = [...ranges].map(([key, r]) => ({ key, ...r, now: rangeNow(r.k) })).filter(r => !sameRange(r.was, r.now)); ranges.clear();
    // one press can move the input's value too (the joystick up, then sideways; a slider's end pushed past the other): the same toast tells both
    moved.forEach(r => { const h = held.get(r.key); if (h && !same(h.was, val(h.box))) { r.value = h; held.delete(r.key); } });
    const rolled = [...steps].map(([k, s]) => ({ k, ...s, now: val(s.box) })).filter(s => !same(s.was, s.now)); steps.clear();
    const alone = rolled.filter(s => {   // the step goes with its input's range or value when the same press moved one
      const r = moved.find(m => m.k === s.k), key = inputOf(s.k), h = key && held.get(key);
      if (r) r.step = s; else if (h && !same(h.was, val(h.box))) { held.delete(key); tellValueStep(h, s); } else return true;
      return false;
    });
    const all = [...held.values()]; held.clear();
    all.forEach(({ box, name, was }) => { const now = val(box); if (!same(was, now)) tell(box, name, was, now); });
    moved.forEach(tellRange);
    alone.forEach(s => tell(s.box, nameOf(s.box), s.was, s.now));
  }
  // the wheel wrote a step box (30-drawing.js sends 'input' only): keep the step it began at, and tell it when the wheel rests
  pane.addEventListener('input', ev => {
    const el = ev.target, m = !ev.isTrusted && !undoing && wheel && isBox(el) && /^sw([A-Z])s$/.exec(el.id); if (!m || !last.has(el.id)) return;
    if (!steps.has(m[1])) steps.set(m[1], { box: el, was: last.get(el.id) });
    last.set(el.id, val(el));
    if (shown && !shown.still()) { const s = shown; shown = null; s.close(); }
    // the time is counted from the frame after this notch's redraw, which can be slow: a notch that waits behind it still belongs to the roll
    rest(); rolling = true; rollRaf = requestAnimationFrame(() => { rollT = setTimeout(() => { rolling = false; settle(); }, REST_MS); });
  });
  const put = (box, x) => { setInput(box, x, 'input'); box.dispatchEvent(new Event('change', { bubbles: true })); };
  function tellValueStep(h, s) {   // one press moved the value, and the wheel its sweep's step
    const v = val(h.box);
    show(`${h.name} ${h.was} → ${v} and its sweep step`, s.was, s.now, () => { undoing = true; try { put(s.box, s.was); put(h.box, h.was); } finally { undoing = false; } },
      () => same(val(h.box), v) && same(val(s.box), s.now), `${nameOf(h.box, true)} is ${h.was} again, and its sweep step ${s.was}`);
  }
  // a sweep range: its two ends and whether it is swept
  const rangeNow = k => ({ from: val($('sw' + k + '0')), to: val($('sw' + k + '1')), on: swBox(k).checked });
  const sameRange = (a, b) => a.on === b.on && (!a.on || (same(a.from, b.from) && same(a.to, b.to)));   // off is off, whatever its boxes hold
  // a script moved a range's end or its switch while the pointer is down: keep how the range was, and tell it in settle()
  function rangeStep(ev) {
    const el = ev.target; if (ev.isTrusted || undoing || !dragging() || !isBox(el)) return false;
    const m = /^sw(?:On)?([A-Z])[01]?$/.exec(el.id), k = el.id === 'swVaryOv' ? 'O' : m && m[1], key = k && inputOf(k);
    if (!key) return false;
    const box = swBox(k), ids = ['sw' + k + '0', 'sw' + k + '1', box.id];
    if (!ranges.has(key) && ids.every(id => last.has(id))) ranges.set(key, { k, was: { from: last.get(ids[0]), to: last.get(ids[1]), on: last.get(ids[2]) === 'on' } });
    last.set(el.id, val(el));
    if (shown && !shown.still()) { const s = shown; shown = null; s.close(); }
    return true;
  }
  pane.addEventListener('input', rangeStep);   // the ✎ editor's drag writes the two ends with 'input' only
  function tellRange({ key, k, was, now, value, step }) {
    const f = $('sw' + k + '0'), t = $('sw' + k + '1'), sw = swBox(k), inp = $(key), v = val(inp);
    const words = r => r.on ? `${r.from} to ${r.to}` : 'off';
    const one = !value && was.on && now.on && (same(was.from, now.from) ? t : same(was.to, now.to) ? f : null);   // one end only: as a typed one
    const back = value ? `${ownName(inp, true)} is ${value.was} again, and its sweep ${words(was)}${step ? `, step ${step.was}` : ''}`
      : `${one ? `${nameOf(one, true)} is ${was[one === t ? 'to' : 'from']}` : `${ownName(inp, true)} sweep is ${words(was)}`} again${step ? `, and its step ${step.was}` : ''}`;
    show(one ? nameOf(one) : value ? `${ownName(inp)} ${value.was} → ${v} and its sweep` : `${ownName(inp)} sweep`, one ? was[one === t ? 'to' : 'from'] : words(was), one ? val(one) : words(now), () => {
      undoing = true;
      try {
        if (sw.checked !== was.on) { sw.checked = was.on; sw.dispatchEvent(new Event('change', { bubbles: true })); }   // first: turned on, a range of one point opens (20-inputs.js)
        put(f, was.from); put(t, was.to);
        if (step) put(step.box, step.was);
        if (value) put(value.box, value.was);
      } finally { undoing = false; }
    }, () => sameRange(rangeNow(k), now) && (!value || same(val(inp), v)) && (!step || same(val(step.box), step.now)), back, step ? `, step ${step.was} → ${step.now}` : '');
  }
  // back: what the Undo puts back, in words, spoken once it has (#980)
  function show(name, from, to, undo, still, back, more = '') {
    const T = sh(); if (!T) return;
    say('');
    // Undo acts only while the box still shows what this change made it; else the app has set it since, and it closes
    const text = `Changed ${name} ${from} → ${to}${more}`;
    const h = T.show({ text, undo: () => { const s = shown; shown = null; if (s !== me || !still()) return; undo(); if (!still()) say(`Undone: ${back}`); } });   // an Undo that changed nothing says nothing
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
    held.clear(); ranges.clear(); steps.clear(); rest();   // what a drag or the wheel changed before it landed was the older bridge's (#501, #509)
    say('');
    if (shown) { const s = shown; shown = null; s.close(); }
    if (closeMemToast) { const c = closeMemToast; closeMemToast = null; c(); }   // UIE-44: its Undo would put the older bridge's sticks on this one (#501)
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
    const el = ev.target; if (!isBox(el) || rangeStep(ev)) return;
    const box = boxFor(el), id = box.id, now = val(box);
    const was = last.has(id) ? last.get(id) : (el !== box ? last.get(el.id) : undefined);
    last.set(id, now); if (el !== box) last.set(el.id, val(el));
    if (undoing || was === undefined || was === now) return;
    if (!ev.isTrusted && dragging()) {   // a step of a drag (#509): keep where it started; an open toast it makes untrue closes
      if (!held.has(id)) held.set(id, { box, name: nameOf(box), was });
      if (shown && !shown.still()) { const s = shown; shown = null; s.close(); }
      return;
    }
    if (byPerson(ev)) tell(box, nameOf(box), was, now);
  });
  // a box's change toast; its Undo puts the old value back through the box itself
  function tell(box, name, was, now) {
    show(name, word(box, was), word(box, now), () => {
      undoing = true;
      try {
        if (box.type === 'checkbox') { box.checked = was === 'on'; box.dispatchEvent(new Event('change', { bubbles: true })); }
        else { setInput(box, was, 'input'); box.dispatchEvent(new Event('change', { bubbles: true })); }   // a sweep range saves and counts on 'input'; the order a real edit has
      } finally { undoing = false; }
    }, () => same(val(box), now), `${nameOf(box, true)} is ${word(box, was)} again`);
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
    setTimeout(() => { if (b.getAttribute('aria-pressed') !== 'true') return; show(name, prev.textContent.trim(), b.textContent.trim(), () => { undoing = true; try { prev.click(); } finally { undoing = false; } }, () => b.isConnected && b.getAttribute('aria-pressed') === 'true', `${name} is ${prev.textContent.trim()} again`); }, 0);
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
    T.show({ text: name ? `Loaded design ${name}` : 'Loaded design', undo: () => {
      if (JSON.stringify(snap()) !== after) return;
      applyBridge(before, 'before undoing a design loaded from the chart');   // clears #undoLive as any bridge that lands does, so the words come after it
      if (JSON.stringify(snap()) !== after) undoSay('Undone: your bridge from before is back');
    } });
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
