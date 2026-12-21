// ===== RESTLESS TOY (RMA-84, board TE-B-1952; Brian D63.4, rule 3i): the bridge that won't sit still, and WHEN IT STOPS =====
// A THROWAWAY TOY, not the feature (UI-M3 stays as written until Brian's verdict). It lets Brian judge the restless idea and,
// above all, its stopping rules, before the full build (about 5 builder days, TE-B-1947).
// It does nothing at all unless the page URL has ?toy=restless: no element, no listener, no timer. With the flag, after load:
//  - MOMENTS: after about 6 s with no pointer, key or wheel from the person, on Truss, the bridge drawing (#draw) wiggles by an inline
//    CSS transform for about 1.6 s (reduced motion: no transform), then ONE input changes to a legal value: height (#height, within its
//    min/max/step), panels (#panels), the top chord (#topShape) or the bottom chord (#bottom). It changes the control the way a click
//    or keystroke would (set the value and dispatch input/change, or click the segment button), so the app runs its own update; it
//    never writes S. A plain note says what it did for 3 s. The next moment comes after 4 s more at the soonest. No moment while a
//    sweep runs, while a pop-up, sheet or dialog is open, or while the page is hidden.
//  - FIXED RULES: it never changes an input the person has set (a trusted input or change event on that control, or a trusted click
//    on one of its segment buttons, marks it theirs until Start again); it never changes any input while Analysis is open.
//  - THE PANEL, a small fixed box beside the toy search's box (never over it): stop after N inputs you set (3), stop after N menus or
//    windows (5), the live counts, the reason it stopped, what it does in Analysis (keep wiggling in the picture but change nothing,
//    the default; pause until you come back; stop for good), and Start again (zeroes the counts, forgets which inputs were the
//    person's, keeps the settings).
//  - WHAT COUNTS (measured on the tip, listed in the PR): inputs you set = trusted 'change' events inside #inputsPane plus trusted
//    clicks on its segment buttons (.seg button: the segments are buttons, so they fire no change); a slider drag counts once, at
//    its change. Menus or windows = trusted clicks on ☰ (#dockBtn), on a <details> summary, on a window's shrink/grow keys
//    ([data-step]) or edge tab ([data-tab]), and a trusted click after which a sheet, dialog or modal is open that wasn't before.
//    Clicks and typing in the toy's own panel never count.
// NOTHING SAVED: no storage key of its own; the settings live in memory. The app saves the bridge after each change, as it does for
// any input; the panel says so in one line. It reads no file and makes no request.
// Test only: &toyms=N shortens the idle to N ms (the gap and the wiggle shrink with it). It is never shown as a setting.
(function (root) {
'use strict';

const flagged = () => { try { return new URLSearchParams(root.location.search).get('toy') === 'restless'; } catch (e) { return false; } };
const testMs = () => { try { const v = +new URLSearchParams(root.location.search).get('toyms'); return v >= 50 && v <= 60000 ? v : 0; } catch (e) { return 0; } };

// the four inputs the toy may change: key -> the controls that set it (the first is the one the toy changes)
const KEYS = Object.freeze({ height: ['height', 'heightR'], panels: ['panels', 'panelsR'], topShape: ['topShape'], bottom: ['bottom'] });
const SEGS = { topShape: 'top chord', bottom: 'bottom chord' };
const WORD = { flat: 'flat', parabola: 'a parabola', arc: 'an arc', catenary: 'a catenary' };
const ANALYSIS = Object.freeze([
  ['keep', 'keep wiggling in the picture, change nothing'],
  ['pause', 'pause until you come back'],
  ['stop', 'stop for good'],
]);

const T = (() => { const m = testMs(); return m ? { idle: m, gap: Math.round(m * 2 / 3), wiggle: Math.min(1600, Math.round(m / 3)) } : { idle: 6000, gap: 4000, wiggle: 1600 }; })();
const NOTE_MS = 3000;

const st = {
  maxInputs: 3, maxMenus: 5, inAnalysis: 'keep',
  inputs: 0, menus: 0, mine: new Set(), stopped: '', paused: false,
  moments: 0, changes: 0, pipWiggles: 0, last: [],   // last: what the latest moment changed, [key, from, to]
  lastAct: 0, nextAt: 0, busy: false,
};
let tick = 0, noteT = 0;
const $ = id => root.document.getElementById(id);
const now = () => Date.now();
const place = () => { const s = root.__shell && root.__shell.state; return s && s.place || 'truss'; };
const reduced = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const inPanel = t => !!(t && t.closest && t.closest('#toyRestless'));
const shown = el => !!el && !el.disabled && el.offsetParent !== null;

// ---- what blocks a moment
function sweeping() {
  try { const l = root.__dbg && root.__dbg.live; if (l && l.kind && l.kind !== 'none') return true; } catch (e) {}
  const b = $('runSweep'); return !!(b && b.disabled);
}
function popupOpen() {
  const d = root.document;
  return !!d.querySelector('dialog[open], .modal:not([hidden]), .te-pop:not([hidden]), .te-ve:not([hidden])');
}
function sheetsOpen() { return [...root.document.querySelectorAll('dialog[open], .modal:not([hidden])')].length; }

// ---- the person's own events
function keyOf(t) {
  if (!t || !t.closest) return null;
  for (const k of Object.keys(KEYS)) for (const id of KEYS[k]) { const el = $(id); if (el && (el === t || el.contains(t))) return k; }
  return null;
}
function onInput(ev) {
  if (!ev.isTrusted || inPanel(ev.target)) return;
  const k = keyOf(ev.target); if (k) st.mine.add(k);
}
function onChange(ev) {
  if (!ev.isTrusted || inPanel(ev.target)) return;
  const pane = $('inputsPane'); if (!pane || !pane.contains(ev.target)) return;
  const k = keyOf(ev.target); if (k) st.mine.add(k);
  countInput();
}
function onClick(ev) {
  if (!ev.isTrusted || inPanel(ev.target)) return;
  const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
  const pane = $('inputsPane');
  const segBtn = t.closest('.seg button');
  if (segBtn && pane && pane.contains(segBtn)) { const k = keyOf(segBtn); if (k) st.mine.add(k); countInput(); return; }
  if (t.closest('#dockBtn, summary, [data-step], [data-tab]')) { countMenu(); return; }
  // a click that opens a sheet, dialog or modal (looked at once the click has done its work)
  const before = sheetsOpen();
  setTimeout(() => { if (sheetsOpen() > before) countMenu(); }, 0);
}
function onActivity(ev) { if (ev.isTrusted) st.lastAct = now(); }

function countInput() { if (st.stopped) return; st.inputs++; if (st.inputs >= st.maxInputs) stop(`you set ${st.inputs} input${st.inputs === 1 ? '' : 's'}`); paint(); }
function countMenu() { if (st.stopped) return; st.menus++; if (st.menus >= st.maxMenus) stop(`you opened ${st.menus} menu${st.menus === 1 ? '' : 's'} or window${st.menus === 1 ? '' : 's'}`); paint(); }
function stop(why) { st.stopped = why; unwiggle(); paint(); }
function startAgain() {
  st.inputs = 0; st.menus = 0; st.mine.clear(); st.stopped = ''; st.paused = false; st.lastAct = now(); st.nextAt = 0; note('');
  paint();
}

// ---- the wiggle
let wig = null;   // { el, prev, raf }
function wiggle(el, ms) {
  unwiggle();
  if (!el || reduced()) return;
  const t0 = performance.now(), prev = el.style.transform;
  const step = t => {
    const k = (t - t0) / ms; if (k >= 1 || !wig) { unwiggle(); return; }
    const a = Math.sin(k * Math.PI * 8) * (1 - k);
    el.style.transform = `translate(${(a * 3).toFixed(2)}px, ${(Math.abs(a) * -2).toFixed(2)}px) rotate(${(a * 0.6).toFixed(3)}deg)`;
    wig.raf = root.requestAnimationFrame(step);
  };
  wig = { el, prev, raf: root.requestAnimationFrame(step) };
}
function unwiggle() { if (!wig) return; const w = wig; wig = null; root.cancelAnimationFrame(w.raf); w.el.style.transform = w.prev; }

// ---- one change, through the control
function legalNumber(el, cur, up) {
  const min = isFinite(+el.min) && el.min !== '' ? +el.min : -Infinity, max = isFinite(+el.max) && el.max !== '' ? +el.max : Infinity;
  const step = +el.step > 0 ? +el.step : 1, base = isFinite(min) ? min : 0;
  return { min, max, step, fit: v => { v = base + Math.round((v - base) / step) * step; return Math.min(max, Math.max(min, +v.toFixed(6))); } };
}
function planNumber(key) {
  const el = $(KEYS[key][0]); if (!shown(el)) return null;
  const cur = +el.value; if (!isFinite(cur)) return null;
  const L = legalNumber(el);
  const lo = key === 'height' ? Math.max(L.min, 10) : L.min;   // a bridge of height 0 isn't a bridge (limits.js: 10 to 200 mm)
  let up = Math.random() < 0.5;
  const by = key === 'height' ? 5 + Math.floor(Math.random() * 3) * 5 : 1;
  let to = L.fit(cur + (up ? by : -by));
  if (to > L.max || to < lo || to === cur) { up = !up; to = L.fit(cur + (up ? by : -by)); }
  if (to > L.max || to < lo || to === cur) return null;
  const say = key === 'height' ? (to > cur ? 'ooh, taller!' : 'hmm, a bit lower.') : (to > cur ? 'one more panel!' : 'one panel fewer.');
  return { key, from: cur, to, say, go: () => { el.value = String(to); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
}
function planSeg(key) {
  const seg = $(KEYS[key][0]); if (!seg || seg.offsetParent === null) return null;
  const btns = [...seg.querySelectorAll('button[data-v]')].filter(b => !b.disabled && b.offsetParent !== null);
  const cur = (btns.find(b => b.getAttribute('aria-pressed') === 'true') || {}).dataset;
  const others = btns.filter(b => b.getAttribute('aria-pressed') !== 'true'); if (!others.length) return null;
  const b = others[Math.floor(Math.random() * others.length)];
  return { key, from: cur ? cur.v : null, to: b.dataset.v, say: `the ${SEGS[key]} is ${WORD[b.dataset.v] || b.dataset.v} now!`, go: () => b.click() };
}
function plan() {
  const keys = Object.keys(KEYS).filter(k => !st.mine.has(k));
  for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
  for (const k of keys) { const p = SEGS[k] ? planSeg(k) : planNumber(k); if (p) return p; }
  return null;
}

function note(text) {
  const n = $('toyRestlessNote'); if (!n) return;
  clearTimeout(noteT); n.textContent = text;
  if (text) noteT = setTimeout(() => { n.textContent = ''; }, NOTE_MS);
}

// ---- the clock
function blocked() { return root.document.hidden || sweeping() || popupOpen(); }
function pipShowsBridge() {
  const w = $('win-pip'), svg = $('pipDraw');
  return !!(w && svg && !w.hidden && w.dataset.state === 'W' && !w.classList.contains('pip-prev') && svg.getBoundingClientRect().width > 0);
}
function moment() {
  st.busy = true;
  const inAna = place() !== 'truss';
  if (inAna) {   // 'keep': wiggle the PIP's bridge picture only, change nothing
    st.moments++;
    if (pipShowsBridge()) { wiggle($('pipDraw'), T.wiggle); st.pipWiggles++; }
    setTimeout(() => { st.busy = false; st.nextAt = now() + T.gap; paint(); }, T.wiggle);
    return;
  }
  st.moments++;
  wiggle($('draw'), T.wiggle);
  setTimeout(() => {
    unwiggle(); st.busy = false; st.nextAt = now() + T.gap;
    // the rules are checked again at the change itself: nothing the person did during the wiggle is overruled
    if (st.stopped || place() !== 'truss' || blocked()) { paint(); return; }
    const p = plan();
    if (p) { st.last = [p.key, p.from, p.to]; st.changes++; p.go(); note(p.say); }
    paint();
  }, T.wiggle);
}
function onTick() {
  const P = place();
  if (P !== 'truss' && !st.stopped) {
    if (st.inAnalysis === 'stop') { stop('you went to Analysis'); return; }
    if (st.inAnalysis === 'pause') { if (!st.paused) { st.paused = true; unwiggle(); paint(); } return; }
  }
  if (P === 'truss' && st.paused) { st.paused = false; st.lastAct = Math.max(st.lastAct, now() - T.idle + T.gap); paint(); }
  if (st.stopped || st.busy || st.paused) return;
  const t = now();
  if (t - st.lastAct < T.idle || t < st.nextAt || blocked()) return;
  moment();
}

// ---- the panel
function paint() {
  const c = $('toyRestlessCounts'), r = $('toyRestlessWhy'); if (!c) return;
  c.textContent = `Inputs you set: ${st.inputs} of ${st.maxInputs} · Menus or windows: ${st.menus} of ${st.maxMenus}`;
  r.textContent = st.stopped ? `Stopped for good: ${st.stopped}.` : st.paused ? 'Paused until you come back from Analysis.' : 'Restless.';
}
function mount() {
  const doc = root.document;
  if ($('toyRestless')) return;
  const box = doc.createElement('section'); box.id = 'toyRestless'; box.setAttribute('aria-labelledby', 'toyRestlessH');
  // beside the toy search's box (left 12 px, 250 px wide plus padding), never over it
  box.setAttribute('style', 'position:fixed;left:300px;bottom:12px;z-index:2147483000;width:280px;padding:8px;background:#fff;color:#1d232a;'
    + 'border:1px solid #7f8893;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.2);font:13px/1.35 system-ui,sans-serif;display:flex;flex-direction:column;gap:5px');
  const row = 'display:flex;align-items:center;justify-content:space-between;gap:6px';
  const num = 'width:4.2em;padding:2px 4px;font:inherit';
  box.innerHTML = '<h2 id="toyRestlessH" style="margin:0;font-size:14px">Restless (toy)</h2>'
    + '<p style="margin:0;color:#4a525c">It changes your current bridge, which the page saves as usual.</p>'
    + `<label style="${row}" for="toyRestlessN1">Stop after N inputs you set<input type="number" id="toyRestlessN1" min="1" max="99" step="1" value="${st.maxInputs}" style="${num}"></label>`
    + `<label style="${row}" for="toyRestlessN2">Stop after N menus or windows<input type="number" id="toyRestlessN2" min="1" max="99" step="1" value="${st.maxMenus}" style="${num}"></label>`
    + '<p id="toyRestlessCounts" style="margin:0"></p>'
    + '<p id="toyRestlessWhy" role="status" style="margin:0;font-weight:600"></p>'
    + '<p id="toyRestlessNote" aria-live="polite" style="margin:0;min-height:1.35em;font-style:italic"></p>'
    + '<fieldset style="margin:0;padding:4px 6px;border:1px solid #d5dae0;border-radius:4px"><legend>In Analysis:</legend>'
    + ANALYSIS.map(([v, say]) => `<label style="display:block"><input type="radio" name="toyRestlessAna" value="${v}"${v === st.inAnalysis ? ' checked' : ''}> ${say}</label>`).join('')
    + '</fieldset>'
    + '<button type="button" id="toyRestlessAgain" style="align-self:flex-start;padding:3px 10px;font:inherit;background:#f2f4f6;color:inherit;border:1px solid #7f8893;border-radius:4px;cursor:pointer">Start again</button>';
  doc.body.appendChild(box);
  const setN = (id, key) => $(id).addEventListener('change', () => {
    const v = Math.round(+$(id).value); if (!(v >= 1 && v <= 99)) { $(id).value = String(st[key]); return; }
    st[key] = v;
    if (!st.stopped && key === 'maxInputs' && st.inputs >= v) stop(`you set ${st.inputs} inputs`);
    if (!st.stopped && key === 'maxMenus' && st.menus >= v) stop(`you opened ${st.menus} menus or windows`);
    paint();
  });
  setN('toyRestlessN1', 'maxInputs'); setN('toyRestlessN2', 'maxMenus');
  box.addEventListener('change', ev => { if (ev.target && ev.target.name === 'toyRestlessAna') { st.inAnalysis = ev.target.value; onTick(); paint(); } });
  $('toyRestlessAgain').addEventListener('click', startAgain);
  doc.addEventListener('input', onInput, true);
  doc.addEventListener('change', onChange, true);
  doc.addEventListener('click', onClick, true);
  ['pointerdown', 'keydown', 'wheel'].forEach(e => doc.addEventListener(e, onActivity, { capture: true, passive: true }));
  st.lastAct = now();
  tick = root.setInterval(onTick, Math.max(50, Math.min(250, Math.round(T.idle / 8))));
  paint();
}

root.TrussToyRestless = Object.freeze({
  get on() { return flagged(); },
  keys: Object.keys(KEYS),
  // a read-only copy for the test and the curious; nothing here changes the toy
  state: () => ({ maxInputs: st.maxInputs, maxMenus: st.maxMenus, inAnalysis: st.inAnalysis, inputs: st.inputs, menus: st.menus,
    mine: [...st.mine], stopped: st.stopped, paused: st.paused, moments: st.moments, changes: st.changes, pipWiggles: st.pipWiggles,
    last: st.last.slice(), running: !!tick, times: Object.assign({}, T) }),
});
if (flagged()) {
  if (root.document.readyState === 'complete') mount(); else root.addEventListener('load', mount, { once: true });
}
})(typeof window !== 'undefined' ? window : globalThis);
