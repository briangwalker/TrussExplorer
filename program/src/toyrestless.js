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
//  - THE PANEL, a small fixed box: stop after N inputs you set (3), stop after N menus or windows (5), the live counts, the reason
//    it stopped, what it does in Analysis (keep wiggling in the picture but change nothing, the default; pause until you come back;
//    stop for good), Stop now (stops for good at once, WCAG 2.2.2), and Start again (zeroes the counts, forgets which inputs were the
//    person's, keeps the settings). A Fold button (aria-expanded) folds it to a short bar that keeps Stop now, the counts and the
//    reason it stopped.
//  - WHERE IT SITS (QA's MUST on #770, WCAG 2.4.11): never over a visible control you can Tab to, nor over the toy search's box. It
//    takes a free spot over no app window, else any that covers no control (the drawing's ✎ labels count as controls: they take a
//    click); among those, the one that hides the least of the bridge, then the nearest the bottom left. The
//    main picture's canvas (3D bridge, charts) fills the stage under everything, so it isn't a control to keep clear of. With no
//    free spot at all it folds itself and places the bar. Unfold always opens it: with no free spot, where it covers the fewest
//    controls, until focus lands on one of those, which folds it again. It looks again every 250 ms, on resize, and at once when
//    focus lands on a control it covers.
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
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';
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
// Stop now is disabled once stopped, so focus goes on to Start again (folded: to Unfold) instead of dropping to <body>
function stopNow() { if (st.stopped) return; stop('you pressed Stop now'); const a = $(folded ? 'toyRestlessFold' : 'toyRestlessAgain'); if (a) a.focus(); }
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
// text is written only when it changes, so the role=status line isn't read again on every moment (QA's SHOULD 2 on #770)
const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
function paint() {
  const c = $('toyRestlessCounts'), r = $('toyRestlessWhy'); if (!c) return;
  setText(c, `Inputs you set: ${st.inputs} of ${st.maxInputs} · Menus or windows: ${st.menus} of ${st.maxMenus}`);
  setText(r, st.stopped ? `Stopped for good: ${st.stopped}.` : st.paused ? 'Paused until you come back from Analysis.' : 'Restless.');
  const s = $('toyRestlessStop'); if (s) s.disabled = !!st.stopped;
}

// ---- where the panel sits: over no control (QA's MUST on #770)
let folded = false, autoFolded = false, asked = false, openH = 0;
// asked: the person unfolded it where no spot is free. openH: its height when open, so a folded panel looks for room for the open one
// without unfolding (a look that changes nothing writes nothing: the Architecture Lead's MUST on #770)
const hits = (a, r) => a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top;
function bridgeBox() {   // the bridge itself: the members' box
  let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
  for (const m of root.document.querySelectorAll('#draw line.mem')) { const r = m.getBoundingClientRect(); L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom); }
  return R > L && B > T ? { left: L, top: T, right: R, bottom: B } : null;
}
const RING = 4;   // room for a control's focus ring (2 px outline plus its offset)
const grow = r => ({ left: r.left - RING, top: r.top - RING, right: r.right + RING, bottom: r.bottom + RING });
// the main picture fills the stage. It takes the keyboard, but it is the picture under everything, not a control to keep clear of;
// counting it left no free spot at all in Truss 3D and Analysis (QA on #770). By id: a small canvas that is a control still counts.
const mainPicture = e => ['c3d', 'tradeCanvas', 'c3Canvas'].includes(e.id);
function obstacles(box, windows) {
  const doc = root.document, out = [];
  for (const e of doc.querySelectorAll(FOCUSABLE)) {
    if (box.contains(e) || e.disabled || e.tabIndex < 0 || mainPicture(e) || e.closest('[hidden], [inert]')) continue;
    const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0) out.push(grow(r));
  }
  // the drawing's ✎ dimension labels take a click (they open the value editor), so a pointer needs them too
  for (const e of doc.querySelectorAll('#draw .dimlab')) { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0) out.push(grow(r)); }
  const ts = $('toySearch'); if (ts) out.push(ts.getBoundingClientRect());
  if (windows) for (const w of doc.querySelectorAll('[id^="win-"]')) {
    if (w.hidden || w.offsetParent === null) continue;
    const r = w.getBoundingClientRect(); if (r.width > 0 && r.height > 0) out.push(r);
  }
  return out;
}
function covering(box) {   // the controls (and the toy search) the panel is over now
  const a = box.getBoundingClientRect();
  return obstacles(box, false).filter(r => hits(a, r));
}
// first a spot over no app window, else one over no control; among those, the one that hides the least of the bridge, then the
// nearest the bottom left
function bestSpot(box, h) { return spot(box, true, h) || spot(box, false, h); }
function spot(box, windows, h = box.offsetHeight) {
  const W = root.innerWidth, H = root.innerHeight, w = box.offsetWidth, M = 8, G = 8;
  if (w + 2 * M > W || h + 2 * M > H) return null;
  const obs = obstacles(box, windows), br = bridgeBox(); let best = null, bd = Infinity;
  for (let y = M; y + h <= H - M; y += G) for (let x = M; x + w <= W - M; x += G) {
    const a = { left: x, top: y, right: x + w, bottom: y + h };
    if (obs.some(r => hits(a, r))) continue;
    const ov = br ? Math.max(0, Math.min(a.right, br.right) - Math.max(a.left, br.left)) * Math.max(0, Math.min(a.bottom, br.bottom) - Math.max(a.top, br.top)) : 0;
    const d = ov * 1e4 + x * x + (H - M - h - y) * (H - M - h - y);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  return best;
}
// no free spot: the one over the fewest controls, and never over the control that has focus if that can be helped
function leastCover(box) {
  const W = root.innerWidth, H = root.innerHeight, w = box.offsetWidth, h = box.offsetHeight, M = 8, G = 8;
  const obs = obstacles(box, false), act = root.document.activeElement;
  const foc = act && act !== root.document.body && !box.contains(act) ? act.getBoundingClientRect() : null;
  const keep = foc && !mainPicture(act) ? foc : null; let best = [M, M], bd = Infinity;
  for (let y = M; y + h <= H - M; y += G) for (let x = M; x + w <= W - M; x += G) {
    const a = { left: x, top: y, right: x + w, bottom: y + h };
    const d = obs.filter(r => hits(a, r)).length + (keep && hits(a, keep) ? 1e4 : 0);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  return best;
}
function setFold(f) {
  const body = $('toyRestlessBody'), btn = $('toyRestlessFold'); if (!body || !btn) return;
  if (f && body.contains(root.document.activeElement)) btn.focus();   // it may fold by itself: focus never drops to <body>
  folded = f; body.hidden = f; body.style.display = f ? 'none' : 'flex'; btn.setAttribute('aria-expanded', String(!f)); btn.textContent = f ? 'Unfold' : 'Fold';
}
function placePanel() {
  const box = $('toyRestless'); if (!box) return;
  const at = p => { const l = p[0] + 'px', t = p[1] + 'px'; if (box.style.left !== l || box.style.top !== t) { box.style.left = l; box.style.top = t; box.style.bottom = 'auto'; } };
  if (!folded) openH = box.offsetHeight;
  if (!folded || autoFolded) {   // open if there is room (the person's own Fold is kept)
    const p = bestSpot(box, openH);
    if (p) { if (folded) setFold(false); autoFolded = asked = false; at(p); return; }
    if (asked) { at(leastCover(box)); return; }
    if (!folded) setFold(true);
    autoFolded = true;
  }
  at(bestSpot(box) || leastCover(box));
}
function checkPlace() {
  const box = $('toyRestless'); if (!box) return;
  // with no room for the open panel, one opened on request stays put, and a folded one moves only if it covers something
  if ((asked || autoFolded) && bestSpot(box, asked ? undefined : openH)) { placePanel(); return; }
  // its text can grow after it was placed (the counts, the reason, the note): never leave it running off the page
  if (box.getBoundingClientRect().bottom > root.innerHeight || (!asked && covering(box).length)) placePanel();
}
function mount() {
  const doc = root.document;
  if ($('toyRestless')) return;
  const box = doc.createElement('section'); box.id = 'toyRestless'; box.setAttribute('aria-labelledby', 'toyRestlessH');
  // placed by placePanel() once it is in the page: over no control and never over the toy search's box
  box.setAttribute('style', 'position:fixed;left:300px;bottom:12px;z-index:2147483000;width:330px;box-sizing:border-box;max-height:calc(100vh - 16px);overflow:auto;padding:8px;background:#fff;color:#1d232a;'
    + 'border:1px solid #7f8893;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.2);font:13px/1.35 system-ui,sans-serif;display:flex;flex-direction:column;gap:4px');
  const row = 'display:flex;align-items:center;justify-content:space-between;gap:6px';
  const num = 'width:4.2em;padding:2px 4px;font:inherit';
  const btn = 'padding:3px 10px;font:inherit;background:#f2f4f6;color:inherit;border:1px solid #7f8893;border-radius:4px;cursor:pointer';
  box.innerHTML = `<div style="${row}"><h2 id="toyRestlessH" style="margin:0 auto 0 0;font-size:14px">Restless (toy)</h2>`
    + `<button type="button" id="toyRestlessStop" style="${btn};padding:1px 8px">Stop now</button>`
    + `<button type="button" id="toyRestlessFold" aria-expanded="true" aria-controls="toyRestlessBody" style="${btn};padding:1px 8px">Fold</button></div>`
    + '<p id="toyRestlessCounts" style="margin:0"></p>'
    + '<p id="toyRestlessWhy" role="status" style="margin:0;font-weight:600"></p>'
    + '<div id="toyRestlessBody" style="display:flex;flex-direction:column;gap:4px">'
    + '<p style="margin:0;color:#4a525c">It changes your current bridge, which the page saves as usual.</p>'
    + `<label style="${row}" for="toyRestlessN1">Stop after N inputs you set<input type="number" id="toyRestlessN1" min="1" max="99" step="1" value="${st.maxInputs}" style="${num}"></label>`
    + `<label style="${row}" for="toyRestlessN2">Stop after N menus or windows<input type="number" id="toyRestlessN2" min="1" max="99" step="1" value="${st.maxMenus}" style="${num}"></label>`
    + '<fieldset style="margin:0;padding:0 6px 3px;border:1px solid #d5dae0;border-radius:4px"><legend>In Analysis:</legend>'
    + ANALYSIS.map(([v, say]) => `<label style="display:block"><input type="radio" name="toyRestlessAna" value="${v}"${v === st.inAnalysis ? ' checked' : ''}> ${say}</label>`).join('')
    + '</fieldset>'
    // the note sits beside the button, not on its own line: the open panel must fit the free spot in Truss 3D at 1366 x 768 (352 px since
    // #773) in a wide system font too, or it folds by itself (TE-B-1984: 328 px in Inter, 363 px in DejaVu Sans, red on CI)
    + `<div style="display:flex;align-items:center;gap:8px"><button type="button" id="toyRestlessAgain" style="${btn};flex:none;padding:1px 8px">Start again</button>`
    + '<p id="toyRestlessNote" aria-live="polite" style="margin:0;min-height:1.35em;font-style:italic"></p></div>'
    + '</div>';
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
  $('toyRestlessStop').addEventListener('click', stopNow);
  $('toyRestlessFold').addEventListener('click', () => { autoFolded = false; asked = folded; setFold(!folded); placePanel(); });
  paint();   // the counts and the reason first, so it is placed at its real height
  placePanel();
  root.addEventListener('resize', placePanel);
  doc.addEventListener('focusin', ev => {   // focus on a control the panel covers: move the panel at once (WCAG 2.4.11)
    const t = ev.target; if (!t || inPanel(t) || !t.getBoundingClientRect) return;
    const r = t.getBoundingClientRect();
    if (!mainPicture(t) && hits(box.getBoundingClientRect(), r)) { asked = false; placePanel(); }
  });
  root.setInterval(checkPlace, 250);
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
    last: st.last.slice(), running: !!tick, times: Object.assign({}, T), folded, autoFolded, asked }),
});
if (flagged()) {
  if (root.document.readyState === 'complete') mount(); else root.addEventListener('load', mount, { once: true });
}
})(typeof window !== 'undefined' ? window : globalThis);
