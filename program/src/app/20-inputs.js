// ---------- collapsible sections + side toggle
document.querySelectorAll('details.grp[id], details.sheet[id]').forEach(d => {
  if (S.openMap && d.id in S.openMap) d.open = !!S.openMap[d.id];
  // #405: save only a toggle that changes the section. A late 'toggle' from the page opening it (the HTML's open
  // attribute, mk(), the line above) reports no change and isn't the person's choice; a click, Enter or Space always changes it.
  let was = d.open;
  d.addEventListener('toggle', () => { if (d.open !== was) { was = d.open; S.openMap[d.id] = d.open; save(); } if (d.open && d.id === 's-track') drawTrackers(); });
});
function curView() { return S.wide ? 'bridge' : S.inputsFirst ? 'inputs' : 'both'; }
function setView(v) {
  if (v === 'analysis') { setFs(fsEl === '#trackBody' ? null : '#trackBody'); paintView(); return; }   // Analysis = that section full screen (again to leave)
  if (typeof fsEl !== 'undefined' && fsEl) setFs(null);   // the switch always shows its result, so it leaves full screen
  S.wide = v === 'bridge'; S.inputsFirst = v === 'inputs';
  paintSide(); paintLayout(); save(); setTimeout(sizeName, 30);
  if (v !== 'inputs') { renderDrawing(); drawTrackers(); }
}
function paintView() {
  const an = typeof fsEl !== 'undefined' && fsEl === '#trackBody', v = an ? 'analysis' : curView(), sw = $('viewSwitch'); if (!sw) return;
  sw.dataset.v = v; sw.querySelectorAll('[data-view]').forEach(b => { const on = b.dataset.view === v; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  const t = $('backTab'); t.hidden = v === 'both';
  t.className = 'backtab ' + (v === 'bridge' ? 'l' : 'r'); t.textContent = v === 'bridge' ? '▸ Show inputs' : 'Show bridge ◂';
}
function paintSide() { $('main').classList.toggle('wide', !!S.wide); $('toggleSide').textContent = S.wide ? 'Show inputs' : 'Hide inputs'; $('toggleSide').setAttribute('aria-pressed', String(!!S.wide)); }
$('toggleSide').addEventListener('click', () => { S.wide = !S.wide; paintSide(); save(); drawTrackers(); });
// condensed layout (number boxes and buttons only) and the trade-off data / notes, hidden by default
S.sideW = +S.sideW || 0;
function paintLayout() {
  const m = $('main');
  m.classList.toggle('first', !!S.inputsFirst); m.classList.toggle('onlyin', !!S.inputsFirst);
  document.body.classList.toggle('compact', compactOn());
  // never let the drawing side get squeezed below a readable width (a saved width from a bigger screen is trimmed)
  const mw = m.getBoundingClientRect().width || window.innerWidth;
  const sw = S.sideW ? Math.max(240, Math.min(S.sideW, mw - 440)) : 0;
  if (sw && !S.inputsFirst) m.style.setProperty('--sidew', sw + 'px'); else m.style.removeProperty('--sidew');
  $('toggleFirst').textContent = S.inputsFirst ? 'Drawing first' : 'Inputs first'; $('toggleFirst').setAttribute('aria-pressed', String(!!S.inputsFirst));
  document.body.classList.toggle('nohelp', !!S.hideHelp);
  paintView();
  $('toggleHelp').textContent = S.hideHelp ? 'Show help text' : 'Hide help text'; $('toggleHelp').setAttribute('aria-pressed', String(!!S.hideHelp));
}
$('toggleFirst').addEventListener('click', () => { S.inputsFirst = !S.inputsFirst; paintLayout(); save(); renderDrawing(); drawTrackers(); });
$('toggleHelp').addEventListener('click', () => { S.hideHelp = !S.hideHelp; paintLayout(); save(); });
(() => {
  const dv = $('divider'); let drag = null;
  dv.addEventListener('mousedown', ev => { ev.preventDefault(); drag = { x: ev.clientX, w: document.querySelector('.controls').getBoundingClientRect().width }; dv.classList.add('drag'); });
  window.addEventListener('mousemove', ev => {
    if (!drag) return;
    const raw = drag.w + ev.clientX - drag.x;
    if (raw < 170) { drag = null; dv.classList.remove('drag'); S.sideW = 0; setView('bridge'); toast('Inputs folded away. Use the Inputs tab on the left, or the switch at the top, to bring them back.'); return; }
    if ($('main').getBoundingClientRect().width - raw < 440) { drag = null; dv.classList.remove('drag'); S.sideW = 0; setView('inputs'); toast('Bridge folded away. Use the Bridge tab on the right, or the switch at the top, to bring it back.'); return; }
    const w = Math.max(240, Math.min($('main').getBoundingClientRect().width - 440, raw));
    S.sideW = Math.round(w); S.inputsFirst = false; paintLayout();
  });
  window.addEventListener('mouseup', () => { if (!drag) return; drag = null; dv.classList.remove('drag'); save(); renderDrawing(); drawTrackers(); });
  dv.addEventListener('dblclick', () => { S.sideW = 0; S.inputsFirst = false; paintLayout(); save(); renderDrawing(); drawTrackers(); });
})();
function compactOn() { return !!S.compact || !!S.inputsFirst || (typeof fsEl !== 'undefined' && fsEl === 'inputs'); }
function paintModes() {
  document.body.classList.toggle('compact', compactOn()); document.body.classList.toggle('showdata', !!S.showData);
  $('toggleCompact').textContent = S.compact ? 'Full layout' : 'Condensed'; $('toggleCompact').setAttribute('aria-pressed', String(!!S.compact));
  document.querySelectorAll('.datatgl').forEach(b => { b.textContent = S.showData ? 'Hide data and notes' : 'Show data and notes'; b.setAttribute('aria-pressed', String(!!S.showData)); b.title = S.showData ? 'Hide the explanation paragraphs and data tables' : 'Show the explanation paragraphs and data tables'; });
}
$('toggleCompact').addEventListener('click', () => { S.compact = !S.compact; paintModes(); save(); drawTrackers(); });
// the same switch sits in the Analysis and the Sweep title bars; clicking it must not fold the section
(function () { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm datatgl'; b.dataset.level = 'quiet'; b.id = 'toggleData2'; $('sweepBtns').appendChild(b); })();
document.querySelectorAll('.datatgl').forEach(b => b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); S.showData = !S.showData; paintModes(); save(); drawTrackers(); }));
paintModes(); paintLayout();
window.addEventListener('resize', () => { clearTimeout(paintLayout.t); paintLayout.t = setTimeout(paintLayout, 150); });

// ---------- controls wiring
function seg(id, key) {
  $(id).addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; S[key] = b.dataset.v; update(); });
}
function paintSeg(id, val) { $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === val))); }
seg('family', 'family'); seg('sideLean', 'sideLean'); seg('pattern', 'pattern'); seg('vertPreset', 'vertPreset');
seg('deskMode', 'deskMode'); seg('deskEnds', 'deskEnds'); seg('bottom', 'bottom'); seg('supportMode', 'supportMode'); seg('claw', 'claw'); seg('brace', 'brace');
['tableThick', 'braceDepth', 'fricK', 'fricMu'].forEach(id => $(id).addEventListener('change', () => { const v = +$(id).value; if (v >= 0 && isFinite(v)) { S[id] = v; update(); } }));
function pair(base, key, num) {
  const r = $(base + 'R'), n = $(base);
  const set = v => { if (v === '' || isNaN(+v)) return; S[key] = num ? Math.round(+v) : +v; update(); };
  r.addEventListener('input', () => set(r.value));
  n.addEventListener('change', () => set(n.value));
}
pair('height', 'height'); pair('topEnd', 'topEnd'); pair('botEnd', 'botEnd');
$('edgeBear').addEventListener('change', () => { S.edgeBear = $('edgeBear').checked; update(); });
['showDims', 'showGhosts', 'resOnDraw', 'showForces'].forEach(id => $(id).addEventListener('change', () => { S[id] = $(id).checked; renderDrawing(); if (topOn()) { draw3D(); draw3Views(); } save(); }));
$('hideStats').addEventListener('click', () => {
  S.hideStats = !S.hideStats;
  if (S.hideStats && !S.resOnDraw) { S.resOnDraw = true; $('resOnDraw').checked = true; toast('Results are now shown on the drawing.'); }
  paintStatsBox(); renderDrawing(); if (topOn()) draw3D(); save();
});
function paintStatsBox() { $('stats').hidden = !!S.hideStats; $('hideStats').textContent = S.hideStats ? 'Show results ▸' : 'Hide results ▾'; } seg('topShape', 'topShape'); seg('bookContact', 'bookContact');
$('bookThick').addEventListener('change', () => { const v = +$('bookThick').value; if (v > 0) { S.bookThick = v; update(); } }); pair('panels', 'panels', true); pair('ratio', 'ratio'); pair('sideAngle', 'sideAngle'); pair('bookLen', 'bookLen'); pair('curve', 'curve'); pair('deskPanels', 'deskPanels', true); pair('supportOffset', 'supportOffset'); pair('overlap', 'overlap');
$('name').addEventListener('input', () => { S.name = $('name').value || 'Design'; renderExport(); $('viewTitle').textContent = `${topOn() ? '3D bridge' : 'Side view'} · ${S.name}`; save(); });
const MATKEYS = { E: 'E', rho: 'rho', sigT: 'sigT', sigC: 'sigC', bS: 'b', hS: 'h', FS: 'FS' };
Object.entries(MATKEYS).forEach(([id, k]) => $(id).addEventListener('change', () => {
  const v = +$(id).value; if (!(v > 0)) return; S.mat[k] = id === 'rho' ? v * 1e-9 : v; update(); }));
['mBook1', 'mBook2', 'nTruss'].forEach(id => $(id).addEventListener('change', () => { const v = +$(id).value; if (!(v >= 0)) return; S.load[id] = id === 'nTruss' ? Math.max(1, Math.round(v)) : v; update(); }));
// a number box never says one thing while the app uses another (#156): a value outside what the model can handle is
// refused, the box goes back to the value in use, and a short message says why. Course rules (the 50-75 mm width, say)
// are not limits here: they run, and the design fails visibly.
function guardNum(id, lo, hi, cur, apply, what, unit) {
  const el = $(id), raw = String(el.value).trim(), v = +raw, u = unit == null ? ' mm' : unit;
  const back = msg => { el.value = cur; toast(msg, true); };
  if (raw === '' || !Number.isFinite(v)) return back(`${what} needs a number; kept ${cur}${u}.`);
  if (v < lo || v > hi) return back(`${what} must be ${lo} to ${hi}${u}; kept ${cur}${u}.`);
  apply(v);
}
const WIDTH_LIM = [20, 120];   // the model's range for the bridge width; the course rule (50-75 mm) is checked as a pass/fail rule
$('width').addEventListener('change', () => guardNum('width', WIDTH_LIM[0], WIDTH_LIM[1], S.opts.width, v => { S.opts.width = v; setVal('width3d', v); update(); }, 'Bridge width'));
['deflLimit', 'minOverlap'].forEach(id => $(id).addEventListener('change', () => guardNum(id, 0, id === 'deflLimit' ? 50 : 200, S.opts[id], v => { S.opts[id] = v; update(); }, id === 'deflLimit' ? 'The deflection limit' : 'The minimum overlap')));

$('crossTies').addEventListener('change', () => { S.opts.crossTies = $('crossTies').checked; update(); });
$('resetMat').addEventListener('click', () => { S.mat = Object.assign({}, COURSE.mat); S.load = Object.assign({}, COURSE.load); S.opts = Object.assign({}, COURSE.opts); update(); });
['showIds', 'showElems', 'showDef'].forEach(id => $(id).addEventListener('change', () => { S[id] = $(id).checked; renderDrawing(); if (typeof draw3D === 'function') { draw3D(); draw3Views(); } save(); }));
$('defScale').addEventListener('input', () => { S.defScale = +$('defScale').value; $('defScaleV').textContent = S.defScale; renderDrawing(); if (typeof draw3D === 'function') draw3D(); save(); });

// ---------- chips
const CYCLE = ['P', 'H', 'X', 'N'];
const DNAME = { P: 'down', H: 'up', X: 'X', N: 'none' };
function diagIcon(code) {
  const l = [];
  const box = '<rect x="2" y="2" width="30" height="20" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.2"/>';
  if (code === 'P' || code === 'X') l.push('<line x1="2" y1="2" x2="32" y2="22"/>');
  if (code === 'H' || code === 'X') l.push('<line x1="2" y1="22" x2="32" y2="2"/>');
  return `<svg viewBox="0 0 34 24" aria-hidden="true">${box}<g stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${l.join('')}</g></svg>`;
}
// a chip's own press draws its group again: the chip at the same place takes the focus back, or a key press drops it to the page (#943, WCAG 2.4.3)
function redrawChips(el, draw) {
  const at = [...el.children].indexOf(document.activeElement);
  el.innerHTML = ''; draw();
  const b = at >= 0 && el.children[at]; if (b) b.focus({ preventScroll: true });
}
function chip(code, label, title, opts) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip' + (code !== 'N' ? ' on' : '') + (opts && opts.desk ? ' desk' : '');
  b.disabled = !!(opts && opts.disabled);
  b.innerHTML = diagIcon(b.disabled ? 'N' : code) + `<span>${label}</span>`;
  b.title = title;
  return b;
}
function renderDiagChips() { const el = $('diagChips'); redrawChips(el, () => fillDiagChips(el)); }
function fillDiagChips(el) {
  const merged = tr && tr.info.merged, app = hasApp();
  if (app) {
    const c = S.approachDiag;
    const b = chip(c, merged ? 'Desk: end post' : 'Desk ' + DNAME[c], merged ? 'The sloped end post already braces the panel over the desk' : 'Panel resting on the desk: ' + DNAME[c], { desk: true, disabled: merged });
    b.addEventListener('click', () => { S.approachDiag = CYCLE[(CYCLE.indexOf(c) + 1) % 4]; update(); });
    el.appendChild(b);
  }
  S.diagLeft.forEach((c, i) => {
    const dis = merged && !app && i === 0;
    const b = chip(c, `P${i + 1} ${dis ? 'end post' : DNAME[c]}`, dis ? 'The sloped end post already braces this panel' : `Span panel ${i + 1}: ${DNAME[c]}`, { disabled: dis });
    b.addEventListener('click', () => { S.pattern = 'custom'; S.diagLeft[i] = CYCLE[(CYCLE.indexOf(c) + 1) % 4]; update(); });
    el.appendChild(b);
  });
  if (S.panels % 2 === 1) {
    const c = S.diagMiddle;
    const b = chip(c, `Mid ${c === 'X' ? 'X' : 'none'}`, 'The middle panel must be symmetric on its own, so it takes X bracing or nothing');
    b.addEventListener('click', () => { S.diagMiddle = c === 'X' ? 'N' : 'X'; update(); });
    el.appendChild(b);
  }
}
function vChip(on, label, title, desk) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip' + (on ? ' on' : '') + (desk ? ' desk' : ''); b.setAttribute('aria-pressed', String(on));
  b.innerHTML = `<svg viewBox="0 0 34 24" aria-hidden="true"><line x1="2" y1="2" x2="32" y2="2" stroke="currentColor" stroke-opacity=".35"/><line x1="2" y1="22" x2="32" y2="22" stroke="currentColor" stroke-opacity=".35"/>${on ? '<line x1="17" y1="2" x2="17" y2="22" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' : '<line x1="17" y1="2" x2="17" y2="22" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3"/>'}</svg><span>${label}</span>`;
  b.title = title; return b;
}
function renderVertChips() { const el = $('vertChips'); redrawChips(el, () => fillVertChips(el)); }
function fillVertChips(el) {
  if (hasApp()) {
    if (tr.deskPanels >= 2) {
      const b0 = vChip(S.deskVert, 'Desk', 'Verticals at the other joints on the desks', true);
      b0.addEventListener('click', () => { S.vertPreset = 'custom'; S.deskVert = !S.deskVert; update(); });
      el.appendChild(b0);
    }
    const b = vChip(S.edgeVert, 'Edge', 'Vertical at the desk edge (x = 0 and 200 mm)', true);
    b.addEventListener('click', () => { S.vertPreset = 'custom'; S.edgeVert = !S.edgeVert; update(); });
    el.appendChild(b);
  }
  S.vertLeft.forEach((on, k) => {
    const p = k + 1, centre = (S.panels % 2 === 0 && p === S.panels / 2);
    const b = vChip(on, `J${p}${centre ? ' mid' : ''}`, `Vertical at span joint ${p}${centre ? ' (mid-span)' : ''}`);
    b.addEventListener('click', () => { S.vertPreset = 'custom'; S.vertLeft[k] = !on; update(); });
    el.appendChild(b);
  });
}

// ---------- main update
// Every number the saved state holds that has a row on the limits table (limits.js) is kept inside that row's range here, so a
// value from a file, an earlier visit or a backup can't come back out of range on every load (SEC-009 class; Black Hat's scan
// on #552: height 1e6 made every later load take 11-14 s). Only an out-of-range number is changed; a value that isn't a number
// is left for the defaults below. Curve and the chord ends keep their own clamps further down. [table id, owner, key, scale]
const TABLE_CLAMP = [['height', '', 'height'], ['ratio', '', 'ratio'], ['sideAngle', '', 'sideAngle'], ['deskPanels', '', 'deskPanels'],
  ['overlap', '', 'overlap'], ['supportOffset', '', 'supportOffset'], ['bookLen', '', 'bookLen'], ['bookWidth', '', 'bookWidth'], ['bookThick', '', 'bookThick'],
  ['tableThick', '', 'tableThick'], ['braceDepth', '', 'braceDepth'], ['fricMu', '', 'fricMu'], ['fricK', '', 'fricK'],
  ['mBook1', 'load', 'mBook1'], ['mBook2', 'load', 'mBook2'], ['FS', 'mat', 'FS'], ['K', 'mat', 'K'], ['E', 'mat', 'E'], ['rho', 'mat', 'rho', 1e9],
  ['sigT', 'mat', 'sigT'], ['sigC', 'mat', 'sigC'], ['bS', 'mat', 'b'], ['hS', 'mat', 'h'],
  ['width', 'opts', 'width'], ['deflLimit', 'opts', 'deflLimit'], ['minOverlap', 'opts', 'minOverlap'], ['tilt3d', 'd3', 'tilt'],
  ['docStock', 'doc', 'stock'], ['docKerf', 'doc', 'kerf'], ['docBendN', 'doc', 'bendN'],
  ['bigCap', '', 'bigCap'], ['autoLimit', '', 'autoLimit'], ['refStep', '', 'refStep'], ['woodBudget', '', 'woodBudget'], ['loadTarget', '', 'loadTarget'],
  ['abSteps', '', 'abSteps'], ['abExt', '', 'abExt']];
const numOrNull = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(+v) ? +v : null;
// With the limits boxes on (?limits=1, step 8 ahead), a file's out-of-range value is kept and marked instead (UI-I10, filebad.mjs),
// so this clamp is for the page as it ships today; step 8 must keep the same guard for that path (TE-B-762 note).
function clampToTable(s = S) {
  const L = window.TrussLimits; if (!L || !L.rowFor || !L.bound || (window.TE_FLAGS && window.TE_FLAGS.limitsBoxes)) return;
  const own = o => o ? (s[o] && typeof s[o] === 'object' ? s[o] : null) : s;
  const vals = {};
  TABLE_CLAMP.forEach(([id, o, k, sc]) => { const t = own(o), v = t ? numOrNull(t[k]) : null; if (v !== null) vals[id] = v * (sc || 1); });
  TABLE_CLAMP.forEach(([id, o, k, sc]) => {
    const t = own(o), row = L.rowFor(id), v = vals[id]; if (!t || !row || v === undefined) return;
    let lo = null, hi = null; try { lo = L.bound(row.min, vals); hi = L.bound(row.max, vals); } catch (e) {}
    if (lo !== null && hi !== null && hi < lo) hi = null;   // braceDepth with no table: only its lower end applies
    let w = v; if (lo !== null && w < lo) w = lo; if (hi !== null && w > hi) w = hi;
    if (w === v) return;
    if (row.step === 1) w = Math.min(hi !== null ? hi : Infinity, Math.max(lo !== null ? lo : -Infinity, Math.round(w)));
    vals[id] = w; t[k] = w / (sc || 1);
  });
}
// BPD-36 part 1b (TE-B-1284): update()'s clamps in one place, on a given settings object (default S), so a chart dot's preview
// (rowSettings / designFor, 60-sweep.js) gets the same limits as a load without touching S. update() calls it first, as before.
function normalize(s = S) {
  clampToTable(s);
  s.panels = Math.max(2, Math.min(12, Math.round(s.panels)));
  s.overall = Math.max(200, Math.min(300, +s.overall || 200));
  s.height = Math.max(0, +s.height || 0); const faceMax = Math.min(+s.tableThick || 0, 50); s.topEnd = Math.max(-faceMax, Math.min(s.height, +s.topEnd || 0)); s.botEnd = Math.max(-faceMax, Math.min(s.height, +s.botEnd || 0)); s.curve = Math.max(-60, Math.min(120, +s.curve || 0));
  // Trusses is a count on the limits table (1 to 4, limits.js): every path (typed, opened file, saved state, backups) passes here
  // before anything is computed or saved, so an out-of-table count can't reach the results, the drawings or the saved state
  if (!s.load || typeof s.load !== 'object') s.load = Object.assign({}, COURSE.load);
  { const n = numOrNull(s.load.nTruss); s.load.nTruss = n === null ? 2 : Math.max(1, Math.min(4, Math.round(n))); }   // under 1 is 1; 2 only for a non-number (Physics, TE-B-755)
  s.load.g = TrussFormats.G_STD; s.loads = TrussFormats.cleanLoads(s.loads);   // SEC-020: always 9.81, also when missing; every load has its numbers
  s.deskPanels = Math.max(0, Math.min(6, Math.round(+s.deskPanels || 0))); s.supportOffset = Math.max(0, Math.min(50, +s.supportOffset || 0)); s.overlap = Math.max(0, Math.min(50, +s.overlap || 0));
}
// SEC-017: if any step below stops on an error, no earlier result may stay on screen: the results show 'No result' until an update
// gets through. The error is thrown on, as before, so it is never hidden.
function update() {
  update.failed = false;
  try { updateAll(); } catch (e) { update.failed = true; showNoResult(); throw e; }
  refreshPop();   // #509: an open ✎ editor follows every change, an Undo or an opened bridge too
}
const NO_RESULT = { noResult: true, bad: [], geometry: [], result: [], warnings: [], summary: 'This design could not be worked out. Change the last input back, or open another bridge.' };
// SEC-020: a stable bridge that nothing loads has no capacity in kg, so there is no result to pass (UI-I10)
// #862: three reasons, each with the fix that works. A deck load's weight is only its share; the book masses set how much there is in all.
const NO_LOAD = {
  weight: 'Nothing loads this bridge, so it has no capacity. Give a deck load a weight above 0, or remove the deck loads to use the books.',
  books: 'Nothing loads this bridge, so it has no capacity. Give a book mass above 0.',
  desk: 'The load goes straight into the desk, so no stick carries it and there is no capacity to give. Move the load toward the middle.',
};
function noLoadNow() {
  const why = S.loads && S.loads.length && !S.loads.some(L => +L.w > 0) ? 'weight' : !(+S.load.mBook1 + +S.load.mBook2 > 0) ? 'books' : 'desk';
  return Object.assign({}, NO_RESULT, { summary: NO_LOAD[why] });
}
const noCapacity = () => !!(res && res.stable && !Number.isFinite(res.capKg));
function showNoResult() {
  const each = (...fns) => fns.forEach(f => { try { f(); } catch (e) { /* the first error is the one thrown on */ } });
  res = res2d = { stable: false, passes: false, members: [], failing: [], envelope: [], activeSupports: [], m: 0, r: 0, j: 0 };
  each(() => { $('statusPill').innerHTML = '<span class="pill"><span aria-hidden="true">⟂</span> No result</span>'; },
    () => { $('stats').innerHTML = '<div class="stat"><span class="k">Capacity</span><span class="v">—</span><span class="s">No result</span></div>'; },
    () => { $('msgs').innerHTML = `<li class="warn">${escH(NO_RESULT.summary)}</li>`; },
    () => { $('facts').innerHTML = ''; },
    () => renderKey(), () => { $('draw').innerHTML = ''; }, () => renderDrawing(), () => paintResOverlay(), () => render3D(), () => renderMembers(), () => drawTrackers());
}
function updateAll() {
  normalize(S);
  syncArrays();
  tr = C.buildTruss(design());
  res2d = C.analyze(tr, S.mat, S.load, anaOpts());
  res = S.anaMode === '3d' ? apply3D(tr, res2d, S.load, d3opts(null)) : res2d;
  if (noCapacity()) res.passes = false;   // what is kept with the design (its file, the history) never says it passes either
  clearTimeout(update.bk); update.bk = setTimeout(() => { try { if (res && res.stable) backupBridge('after your changes'); } catch (e) {} }, 15000);
  paintInputs(); if (typeof sizeName === 'function') sizeName(); renderDiagChips(); renderVertChips(); renderDrawing(); renderStats(); renderTable(); renderExport(); updateSweepCount(); renderHistory(); render3D(); if (S.tab === 'mem') renderMembers();
  if (window.TrussInputsPage && window.TrussInputsPage.on) window.TrussInputsPage.paint();   // BPD-53: the page's rule results follow every change (Undo, a sweep's Load)
  if (window.__catPicsShape) window.__catPicsShape();   // RMA-80 (#734): the Load and 3D cards' pictures follow every load
  save();
}
let res2d = null;
// a box only ever gets text (SEC-011). The box a person is in keeps what they type, and what the bridge has instead waits in el.inUse,
// for Esc (#947). With nothing half typed it follows too (#950): its text is then still the one it last agreed on with the bridge
// (el.agreed), as in the ✎ editor's boxes (followBox). The new number is selected, so that what is typed next replaces it.
function setVal(id, v) {
  const el = $(id), t = v !== null && typeof v === 'object' ? plainText(v) : v, s = t == null ? '' : String(t), on = document.activeElement === el;
  if (on && (el.value === s || (el.type === 'number' && el.value !== '' && +el.value === +s))) el.agreed = el.value;
  else if (!on || el.value === el.agreed) { el.value = t; el.agreed = el.value; if (on && el.type !== 'range') el.select(); }
  el.inUse = on ? s : null; el.entered = false;
}
// Enter or Tab in a number box ends the typing (#960, UI-I3): the box then shows the number the bridge uses. The first listener runs before
// the box's own handler: what was typed counts as agreed, so setVal() above may write over it when the bridge stops at a limit (300 → 200).
// The second runs after it: a number the handler refused (one below 0) changed nothing, so the boxes are painted from the bridge
// again. Only boxes setVal() fills have 'agreed'; a sweep range's boxes don't, and keep what was typed (emptied: see below).
// A box left empty changes nothing: the number in use comes back (el.inUse, if a bridge opened meanwhile) and no handler hears of it, for whom
// +'' would be a 0 nobody typed.
$('inputsPane').addEventListener('change', ev => {
  const el = ev.target; if (el.type !== 'number' || el.agreed == null) return;
  if (el.value === '') { el.value = el.inUse != null ? el.inUse : el.agreed; el.agreed = el.value; if (document.activeElement === el) el.select(); ev.stopImmediatePropagation(); return; }
  el.agreed = el.value; el.entered = true;
}, true);
$('inputsPane').addEventListener('change', ev => { const el = ev.target; if (!el.entered) return; el.entered = false; if (!update.failed) { paintInputs(); paint3Inputs(); } });
// Ctrl+Z / ⌘Z in one of these boxes (#974, UI-I8, UI-W10), as in the ✎ editor's boxes (#739, 30-drawing.js): while the box shows the number it
// last agreed on with the bridge, the browser's undo and redo do nothing, and right after a change in this box, with focus still in it, the key
// presses the toast's own Undo, if one is up. In the next box it doesn't: the toast is about the box before (RMA-79). While a number is half
// typed, the browser's own undo stays.
// The same in a sweep range's from, to and step boxes (BPD-86). They have no el.agreed, or the listeners above would repaint them: for them,
// typing holds the box that is being typed in and what it said before the first key (was), until the number is entered or the box is left.
// now is what the typing has made of it: a box that says something else got it from a bridge that opened meanwhile, and was starts there.
let justChanged = null, typing = null;
// Left empty, such a box puts its number back too (BPD-88, UI-I3). The typing has already told the sweep +'' = 0, so 'input' tells it the
// number again: the range and the count are what they were. No 'change' handler hears of it, so there is no toast.
$('inputsPane').addEventListener('change', ev => {
  const el = ev.target; if (el.value !== '' || !rangeBox(el) || !typing || typing.el !== el || typing.was === '') return;
  const was = typing.was; ev.stopImmediatePropagation(); typing = null;
  setInput(el, was, 'input'); if (document.activeElement === el) el.select();
}, true);
$('inputsPane').addEventListener('change', ev => { if (ev.target === document.activeElement) { justChanged = ev.target; typing = null; } });
$('inputsPane').addEventListener('focusout', () => { justChanged = typing = null; });
const rangeBox = el => /^sw[A-Z][01s]$/.test(el.id);
const boxAgrees = el => el.type === 'number' && (rangeBox(el) ? !typing || typing.el !== el || el.value === typing.was : el.agreed != null && el.value === el.agreed);
$('inputsPane').addEventListener('keydown', ev => {
  const k = String(ev.key).toLowerCase(), z = k === 'z';
  if (ev.altKey || !(ev.ctrlKey || ev.metaKey) || !(z || (k === 'y' && ev.ctrlKey && !ev.metaKey)) || !boxAgrees(ev.target)) return;
  ev.preventDefault();
  const box = z && ev.target === justChanged && !ev.shiftKey && window.__shell && window.__shell.toasts && window.__shell.toasts.el, undo = box && !box.hidden && box.querySelector('[data-undo]');
  if (undo) undo.click();
});
$('inputsPane').addEventListener('beforeinput', ev => {
  const el = ev.target;
  if (/^history(Undo|Redo)$/.test(ev.inputType)) { if (boxAgrees(el)) ev.preventDefault(); }   // the same from the browser's own menu
  else if (rangeBox(el) && (!typing || typing.el !== el || el.value !== typing.now)) typing = { el, was: el.value, now: el.value };
});
$('inputsPane').addEventListener('input', ev => { if (ev.isTrusted && typing && typing.el === ev.target) typing.now = ev.target.value; });

// ---------- step 8 ahead (TE-B-494): the number rows on the limits table, OFF until step 8 (#215) turns the flag on ----------
// ?limits=1 turns it on for the tests. The app's own boxes stay (hidden) and keep every handler above; see src/limitrows.js.
window.TE_FLAGS = Object.assign({ limitsBoxes: false }, window.TE_FLAGS);
try { if (new URLSearchParams(location.search).get('limits') === '1') window.TE_FLAGS.limitsBoxes = true; } catch (e) {}
let limitRows = null;
if (window.TE_FLAGS.limitsBoxes && window.TrussLimitRows && window.TrussInputs && window.TrussLimits && window.TrussPieces) {
  TrussInputs.install(document); TrussLimitRows.install(document);
  limitRows = TrussLimitRows.mount(document, {
    P: TrussPieces, I: TrussInputs, L: TrussLimits, pane: $('inputsPane'),
    extra: () => ({ bottom: S.bottom, topShape: S.topShape, model: S.anaMode }),
    // the course rules the limits table doesn't hold (UI-I2): allowed, marked pink, the design runs and fails
    // height (UIE-9, TE-B-577b): judged on the OUTER height, the same envelopeSize the result's 100 mm line uses (#133;
    // Math TE-B-577, Arch TE-B-580), so the box and the results switch at the same number (h 100 is 104.8 mm at the defaults, ties on top; 101.6 mm without)
    rule: (id, v) => {
      if (id === 'width') return v < 50 || v > 75 ? 'Course rule: the bridge width is 50 to 75 mm.' : null;
      if (id !== 'height') return null;
      let top = v;
      try { top = C.envelopeSize(C.buildTruss(design({ height: v })), S.mat, anaOpts()).outer.height; } catch (e) {}
      // 2 decimals when 1 would read as the limit itself (100.012 -> '100.01', not '100.0'; UI Designer SHOULD, Math NOTE on #525)
      const r1 = Math.round(top * 10) / 10, shown = r1 > 100 ? r1.toFixed(1) : (Math.round(top * 100) / 100).toFixed(2);
      return top > 100 + 1e-9 ? `Course rule: the bridge height is at most 100 mm (this one is ${shown} mm to its top face).` : null;
    },
  });
}
// UI-I10, the results card's half (TE-B-590): while the values or the shape break the limits table (a bad file, F1-F5),
// there is no result: never PASS, never a capacity in kg. Asked live, so fixing the last value (F5) brings the kg back.
// Returns fileReport's object when there is no result, else null. The limits table's part needs the flag (limitRows); an update that
// stopped and a bridge with no finite capacity give no result with the flag off too.
function noResultNow() {
  if (update.failed) return NO_RESULT;   // SEC-017
  if (noCapacity()) return noLoadNow();
  try {   // a render before the rows are mounted (limitRows not set up yet) is simply 'a result'
    if (!limitRows || !window.TrussLimits || !TrussLimits.fileReport) return null;
    const v = limitRows.values(), r = TrussLimits.fileReport(v, tr); if (r && r.noResult) return r;
    // Math's M2 (RMA-15, TE-B-627 c): no capacity when the mid-span deflection is more than the height. It reads the result the
    // card shows (res: in 3D its midDefl is the deck deflection), so the card, the key strip and the Results window agree.
    const m2 = TrussLimits.checkResult ? TrussLimits.checkResult(res, v) : [];
    return m2.length ? { bad: [], geometry: [], result: m2, warnings: r ? r.warnings : [], noResult: true, summary: m2[0].msg } : null;
  } catch (e) { return null; }
}
// UI-I10, the small words under the "—" on the drawing: only a marked value can be fixed there; for the rest the results card says what helps
const noResultWords = nr => 'no result' + (nr.bad && nr.bad.length ? ' (fix the marked values)' : '');
// a box being fixed doesn't always run update() (a refused value, a file mark cleared): repaint the card when the pane changes
if (limitRows) $('inputsPane').addEventListener('change', () => setTimeout(() => { try { renderKey(); } catch (e) {} }, 0));

// ---------- UIE-22 (#215 step 8c-1): the Inputs sliders as TrussPieces sliders, look A or B (ART-W1, ART-W3, ART-W5, ART-W6, UI-I1-I3, UI-I11) ----------
// ON by default (Dev Lead ruling on #711, TE-B-1690 amended); ?sliders=0 turns it off and leaves the app's own native ranges.
// The app's own <input type="range"> stays in its row, hidden and out of the Tab order, so update(), setVal(), Undo and the files
// work as before; each one gets a TrussPieces slider beside it. The slider's single value goes in through the number box (so a
// course rule is never clamped by the range's max, UI-I2), its ends through the sweep's from / to boxes, and ⇄ through the sweep
// switch; what the app writes into any of them is painted back on the slider. The look is S.sliderLook ('a' default, 'b'), a screen
// setting (UI_ONLY), and in the Calculator window it is always B (A never draws on an LCD, ART-W6, UI-T5).
window.TE_FLAGS.sliders = window.TE_FLAGS.sliders !== false;
try { const q = new URLSearchParams(location.search).get('sliders'); if (q === '0') window.TE_FLAGS.sliders = false; else if (q === '1') window.TE_FLAGS.sliders = true; } catch (e) {}
const SLIDE_KEYS = ['height', 'topEnd', 'curve', 'botEnd', 'panels', 'ratio', 'sideAngle', 'deskPanels', 'overlap', 'bookLen', 'supportOffset'];
// the height's slider runs to the number box's 120 so the course rule (h ≤ 100 mm, UI-I2) shows as its pink zone; Δh and Δp stop at
// the walls the app sets on their ranges (below the table face, above h: UI-I3)
const SLIDE_EXTRA = { height: { max: 120, rule: { hi: 100 }, ruleNote: 'Course rule: h ≤ 100 mm' }, topEnd: { walls: true }, botEnd: { walls: true } };
let sliders = null;
function sliderLook() { const th = document.getElementById('stage') && document.getElementById('stage').dataset.theme; return th === 'notebook-calc-calc' ? 'b' : S.sliderLook === 'b' ? 'b' : 'a'; }
function mountSliders() {
  const P = window.TrussPieces; if (!P || !P.sliderHTML || typeof DIMVARS === 'undefined') return;
  P.install(document);
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const items = new Map();
  let busy = false, queued = false;
  const swk = key => { const v = DIMVARS[key]; return v && v.sw && !v.chips && $('sw' + v.sw + '0') ? v.sw : null; };
  const fire = (el, ...evs) => evs.forEach(n => el.dispatchEvent(new Event(n, { bubbles: true })));
  const walls = (key, r) => (SLIDE_EXTRA[key] && SLIDE_EXTRA[key].walls ? { lo: +r.min, hi: +r.max } : null);
  function stateOf(key) {
    const k = swk(key), r = $(key + 'R');
    const o = { value: +S[key], swept: false, wall: walls(key, r) };
    // ⇄ is read from the switch itself, not S.swOn: a real click or Space runs the paint microtask between listeners, before the app's
    // own change handler has set S.swOn, so S.swOn still held the previous state (UI Designer and QA MUST on #711 at fbeca2b, UI-I11)
    if (k) { const cb = swBox(k); o.swept = cb ? cb.checked : swOn(k); o.from = +$('sw' + k + '0').value; o.to = +$('sw' + k + '1').value; o.sstep = +$('sw' + k + 's').value; }
    // UI-I5 (BPD-79, #131): how many of the range's values run, from the sweep planner itself, so the readout never does its own sum;
    // and the range asked, which the readout says also where the slider's end stops at a wall (UI-I1; BPD-80)
    if (o.swept) { const q = sweepAsked(k); o.count = q && { run: q.run, asked: q.asked, from: q.from, to: q.to }; }
    return o;
  }
  function onInput(key, e) {
    const k = swk(key), box = $(key);
    busy = true;
    try {
      if (e.end === 'val' || e.end === 'close') { box.value = String(e.value); fire(box, 'input', 'change'); }
      if (k && (e.end === 'from' || e.end === 'to' || e.end === 'open')) {
        if (e.end !== 'to') { const f = $('sw' + k + '0'); f.value = String(e.from); fire(f, 'input', 'change'); }
        if (e.end !== 'from') { const t = $('sw' + k + '1'); t.value = String(e.to); fire(t, 'input', 'change'); }
      }
      if (k && (e.end === 'open' || e.end === 'close')) { const cb = swBox(k); if (cb && cb.checked !== e.swept) { cb.checked = e.swept; fire(cb, 'change'); } }
    } finally { busy = false; }
    refresh();
  }
  function build(key) {
    const r = $(key + 'R'); if (!r) return;
    const old = items.get(key); if (old) { old.api.destroy(); old.el.remove(); }
    const row = r.closest('.row'), lab = r.getAttribute('aria-labelledby') ? $(r.getAttribute('aria-labelledby')) : row && row.querySelector('.lbl');
    // the slider steps as its number box does (Δh and Δp by 0.5 mm, so 12.5 reads 12.5; Physics on #711)
    const x = SLIDE_EXTRA[key] || {}, st = stateOf(key), k = swk(key);
    const min = +r.getAttribute('min'), max = x.max != null ? x.max : +r.getAttribute('max');
    const o = { key: 'in-' + key, label: (lab ? lab.textContent : key).trim(), look: sliderLook(), min, max, step: +($(key) || {}).step || +r.step || 1, value: st.value,
      rule: x.rule || null, ruleNote: x.ruleNote, wall: st.wall, wallNote: st.wall ? 'Model limit: the bridge can\'t be built past this' : null, noSweep: !k, sstep: st.sstep };
    if (st.swept) { o.from = st.from; o.to = st.to; }
    r.insertAdjacentHTML('afterend', P.sliderHTML(o));
    const el = r.nextElementSibling; el.dataset.for = key; el.style.flex = '1 1 160px';
    // the value handle takes the native range's caption by reference (RMA-57: the visible caption, no second copy) and a stable id
    const th = el.querySelector('.th[data-end="val"]');
    if (th) { th.id = key + 'Slider'; if (lab && lab.id && r.hasAttribute('aria-labelledby')) { th.setAttribute('aria-labelledby', lab.id); th.removeAttribute('aria-label'); } }
    r.hidden = true; r.tabIndex = -1; r.setAttribute('aria-hidden', 'true');
    // with the limits boxes (?limits=1) the row's box is − 70 mm +, wider than the 72 px column: the column fits it, so the slider
    // never lies under its − button (found by filebad.mjs: the pink zone took the box's click)
    const sd = r.closest('.slide'); if (sd && sd.querySelector('.te-num')) sd.style.gridTemplateColumns = 'minmax(0, 1fr) auto';
    const api = P.mountSlider(el, { unit: '', onInput: e => onInput(key, e) });
    if (st.count) api.paint(st);   // sliderHTML() doesn't know the sweep's count
    items.set(key, { el, api });
  }
  function paintAll() { queued = false; if (busy) return; for (const [key, it] of items) { try { it.api.paint(stateOf(key)); } catch (e) {} } }
  function refresh() { if (queued) return; queued = true; Promise.resolve().then(paintAll); }
  for (const key of SLIDE_KEYS) {
    build(key);
    const r = $(key + 'R'); if (!r) continue;
    // what the app writes into its own range (update(), Undo, a file) is painted on the slider
    Object.defineProperty(r, 'value', { configurable: true, get() { return proto.get.call(r); }, set(v) { proto.set.call(r, v); refresh(); } });
    new MutationObserver(refresh).observe(r, { attributes: true, attributeFilter: ['min', 'max'] });
  }
  // UI-I11 (ui-spec 1.5.33): ⇄ on from a closed block whose remembered range is missing or a single point (taper 1 → 1, side angle
  // 90 → 90, support offset 0 → 0 at start) opens the input's default range: from the single value to one sweep step above it; if
  // that passes a wall or the slider's end, from one step below it to the value. So ⇄ on never leaves A closed. Runs in the capture
  // phase, before the app's own handler reads the boxes. A file or Undo sets the switch without a change event, so it keeps its range.
  function defaultRange(key) {
    const k = swk(key), it = items.get(key); if (!k || !it) return;
    const f = $('sw' + k + '0'), t = $('sw' + k + '1'), s = +$('sw' + k + 's').value;
    if (+f.value !== +t.value || !(s > 0)) return;
    const d = it.el.dataset, v = +S[key], hiEnd = Math.min(+d.max, d.wallHi != null ? +d.wallHi : Infinity), loEnd = Math.max(+d.min, d.wallLo != null ? +d.wallLo : -Infinity);
    const r10 = x => +x.toFixed(10);
    let a = v, z = r10(v + s);
    if (z > hiEnd + 1e-9) { a = r10(v - s); z = v; if (a < loEnd - 1e-9) return; }
    f.value = String(a); fire(f, 'input', 'change'); t.value = String(z); fire(t, 'input', 'change');
  }
  document.addEventListener('change', ev => {
    const cb = ev.target; if (!cb || !cb.checked || cb.type !== 'checkbox') return;
    for (const key of SLIDE_KEYS) { const k = swk(key); if (k && swBox(k) === cb) { defaultRange(key); break; } }
  }, true);
  // the sweep boxes and switches, and the number boxes, moved by hand or by the app's events
  document.addEventListener('input', ev => { if (ev.target && /^(sw[A-Z][01s]|swOn[A-Z]|swVaryOv)$/.test(ev.target.id || '')) refresh(); }, true);
  document.addEventListener('change', () => refresh(), true);
  // and once more after the app's own handlers: the count (UI-I5) reads S.swOn and the chosen chips, which a real click or Space sets only
  // after the capture phase's paint. A pattern chip counts too: with Warren alone no design reads the side angle, so 0 of its values run.
  document.addEventListener('change', () => refresh());
  document.addEventListener('click', ev => { if (ev.composedPath().some(n => n.classList && n.classList.contains('swblock'))) refresh(); });   // the path, because a chip may be drawn again by its own click
  let was = sliderLook();
  const rebuild = () => { was = sliderLook(); for (const key of SLIDE_KEYS) build(key); };
  document.addEventListener('te-slider-look', rebuild);
  // the theme (the shell may build #stage after this runs): the Calculator screen turns every slider to B, and back
  // any theme or light/dark change also repaints, so B's value key takes its rim on a dark ground (ART-C2)
  new MutationObserver(() => { if (sliderLook() !== was) rebuild(); else refresh(); }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh); } catch (e) {}
  sliders = { items, refresh, rebuild, look: sliderLook };
}
if (window.TE_FLAGS.sliders) setTimeout(() => { try { mountSliders(); } catch (e) { console.error(e); } }, 0);

// ---------- BPD-47 (#215 step 8b-3; UI-S3, UI-I6, ART-H1 to H4): each card's category picture on the full-screen Inputs page ----------
// Under each card's title goes its theme picture, from TrussPictures.svg(id) only (the packed text that themepack.py and markupOk
// passed); null (Wireframe, Blueprint, OG, a shared theme file) means no picture and the card exactly as before. The picture is
// parsed as SVG (DOMParser, so nothing in it runs) and imported; it is role=img with its own aria-label, never a Tab stop, and a
// click on it does nothing. shell.css shows it on the page only (the Inputs window stays as it is). Hover or focus on an input
// (its box, picker or row) lights that input's parts in its card's picture (light/unlight, ART-H2); the Load picture shows one book
// per book with a mass (ART-H3), and the 3D picture shears with Tilt (ART-H4, never a rotation). A theme change puts them in again.
// BPD-53 (ui-spec 1.5.38 UI-S3, TE-B-1868): Sticks and Material are two categories, as on the design canvas's InputsFull board. The
// Material boxes, the model-values note (UI-W24), the cross-ties switch and Reset to course values leave 'Sticks and material' for
// a new 'Material' group right after it, in the Inputs window and on the page alike. Every input keeps its id and its .row.
(function splitMaterial() {
  const st = $('g-sticks'); if (!st || $('g-mat')) return;
  const h = st.querySelector('summary h3'); if (h) h.textContent = 'Sticks';
  const d = document.createElement('details'); d.className = 'grp'; d.id = 'g-mat'; d.dataset.glyph = 'ρ';
  d.open = !(S.openMap && 'g-mat' in S.openMap) || !!S.openMap['g-mat'];
  d.innerHTML = '<summary><h3>Material</h3></summary><div class="in"></div>';
  const inn = d.querySelector('.in'), stIn = st.querySelector('.in');
  const subh = [...stIn.querySelectorAll(':scope > h4.subh')].find(x => x.textContent.trim() === 'Material'); if (subh) subh.remove();
  const cross = $('crossTies') && $('crossTies').closest('label'), reset = $('resetMat');
  const resetHint = reset && reset.previousElementSibling && reset.previousElementSibling.matches('span.hint') ? reset.previousElementSibling : null;
  [$('matTwo'), $('matNote'), cross, resetHint, reset].forEach(e => e && inn.appendChild(e));
  st.after(d);
  let was = d.open;
  d.addEventListener('toggle', () => { if (d.open !== was) { was = d.open; S.openMap['g-mat'] = d.open; save(); } });
})();
(function catPics() {
  const PICS = { 'g-shape': ['shape'], 'g-geo': ['geo'], 'g-desk': ['sup'], 'g-loads': ['load'], 'g-sticks': ['sticks'], 'g-mat': ['mat'], 'g-rules': ['rules'], 'g-3d': ['d3'] };
  const TP = () => window.TrussPictures;
  const all = () => Array.from(document.querySelectorAll('#inputsPane > details.grp > .catpics > svg.te-catpic'));
  const cardOf = el => el && el.closest && el.closest('#inputsPane > details.grp');
  const picsOf = card => (card ? Array.from(card.querySelectorAll(':scope > .catpics > svg.te-catpic')) : []);
  function parse(text, fallback) {
    let doc;
    try { doc = new DOMParser().parseFromString(text, 'image/svg+xml'); } catch (e) { return null; }
    const s = doc && doc.documentElement;
    if (!s || s.localName !== 'svg' || s.namespaceURI !== 'http://www.w3.org/2000/svg' || doc.getElementsByTagName('parsererror').length) return null;
    const n = document.importNode(s, true);
    n.classList.add('te-catpic');
    n.setAttribute('role', 'img');
    if (!String(n.getAttribute('aria-label') || '').trim()) n.setAttribute('aria-label', fallback);
    n.setAttribute('focusable', 'false');
    n.removeAttribute('tabindex');
    return n;
  }
  // RMA-80 (#734): the books (ART-H3) and the tilt (ART-H4) follow the STATE (S.load.mBook1/mBook2, S.d3.tilt), and update() calls
  // shape() through window.__catPicsShape, so every load (a bridge file, History, a backup, a preset, a .tsweep's bridge) shows at once:
  // those set S and call update(), and the boxes get their values from setVal(), which sends no event. While a person types in a Book
  // or Tilt box, its 'input' event shows the box's own value before its 'change' reaches S and update().
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  function shape(ev) {
    const P = TP(); if (!P) return;
    const ld = (S && S.load) || {}, v = { mBook1: num(ld.mBook1), mBook2: num(ld.mBook2), tilt3d: num(S && S.d3 && S.d3.tilt) };
    const t = ev && ev.type === 'input' && ev.target; if (t && t.id in v) v[t.id] = num(t.value);
    const nb = (v.mBook1 > 0) + (v.mBook2 > 0);
    for (const s of all()) { if (s.getAttribute('data-cat') === 'load') P.books(s, nb); if (s.getAttribute('data-cat') === 'd3') P.tilt(s, v.tilt3d); }
  }
  window.__catPicsShape = () => shape();
  function insert() {
    const P = TP();
    document.querySelectorAll('#inputsPane > details.grp > .catpics').forEach(w => w.remove());
    if (!P) return;
    for (const gid of Object.keys(PICS)) {
      const card = $(gid), sum = card && card.querySelector(':scope > summary'); if (!sum) continue;
      const title = (sum.querySelector('h3') || sum).textContent.trim();
      const svgs = PICS[gid].map(id => { const t = P.svg(id); return t ? parse(t, title + ': a picture of this card\'s inputs') : null; }).filter(Boolean);
      if (!svgs.length) continue;
      const w = document.createElement('div'); w.className = 'catpics';
      svgs.forEach(s => w.appendChild(s));
      sum.parentNode.insertBefore(w, sum.nextSibling);
    }
    shape(); paint();
  }
  // the input a target belongs to: the nearest element (up to its card) whose id a picture part names, or one in its row.
  // BPD-51 (UI-I6 1.5.35): an input's sweep block (its ⇄ switch, its from / to / step boxes, its chips) is the .swblock that
  // 60-sweep.js puts right after the input's own row (row.after(blk); a later block for the same row goes in front of it), so
  // anything in a block takes the key of that row, the first element before it that is not a block; in its own card only.
  function keyFor(t) {
    const card = cardOf(t), pics = picsOf(card); if (!pics.length) return { card: null, key: '' };
    const has = k => !!k && pics.some(s => Array.from(s.querySelectorAll('g[data-in]')).some(g => String(g.getAttribute('data-in')).split(/\s+/).includes(k)));
    const inRow = r => { if (r.id && has(r.id)) return r.id; for (const c of r.querySelectorAll('[id]')) if (has(c.id)) return c.id; return ''; };
    for (let e = t; e && e !== card; e = e.parentElement) {
      if (e.id && has(e.id)) return { card, key: e.id };
      if (e.dataset && e.dataset.lit && has(e.dataset.lit)) return { card, key: e.dataset.lit };   // a page row without its own box (Total book mass)
      if (e.classList && e.classList.contains('row')) { const k = inRow(e); if (k) return { card, key: k }; }
      // BPD-53: the page's range pop-up (UI-I1) holds the input's from / to / step and slider; it lights that input (data-for)
      if (e.classList && e.classList.contains('pgpop') && e.dataset.for && has(e.dataset.for)) return { card, key: e.dataset.for };
      if (e.classList && e.classList.contains('swblock')) {
        let r = e.previousElementSibling; while (r && r.classList.contains('swblock')) r = r.previousElementSibling;
        return { card, key: r ? inRow(r) : '' };
      }
    }
    return { card, key: '' };
  }
  let hover = { card: null, key: '' }, focus = { card: null, key: '' };
  function paint() {
    const P = TP(); if (!P) return;
    const on = hover.key ? hover : focus;
    for (const s of all()) { if (on.key && on.card && on.card.contains(s)) P.light(s, on.key); else P.unlight(s); }
  }
  const pane = $('inputsPane');
  if (pane) {
    pane.addEventListener('mouseover', ev => { hover = keyFor(ev.target); paint(); });
    pane.addEventListener('mouseleave', () => { hover = { card: null, key: '' }; paint(); });
    pane.addEventListener('focusin', ev => { focus = keyFor(ev.target); paint(); });
    pane.addEventListener('focusout', ev => { if (!ev.relatedTarget || !pane.contains(ev.relatedTarget)) { focus = { card: null, key: '' }; paint(); } });
  }
  ['mBook1', 'mBook2', 'tilt3d'].forEach(id => { const e = $(id); if (e) { e.addEventListener('input', shape); e.addEventListener('change', shape); } });
  document.addEventListener('change', () => shape());   // an Undo sends change; a load is caught by update() (RMA-80)
  // the shell calls TrussPictures.use() inside applyTheme, before this observer's callback runs
  let was = null;
  new MutationObserver(() => { const st = document.getElementById('stage'), t = st && st.dataset.theme; if (t !== was) { was = t; insert(); } })
    .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-theme'] });
  setTimeout(() => { const st = document.getElementById('stage'); was = st && st.dataset.theme; insert(); }, 0);
})();

// ---------- BPD-53 (#215, ui-spec 1.5.38 UI-S3, UI-I1, UI-W8; TE-B-1868, Brian D53.1 b): the full-screen Inputs page as the canvas board ----------
// The page is the Inputs window's own groups as eight cards (shell.css). While the page is open each card shows ONE ROW PER INPUT and
// nothing else: label · value box (or a choice's value as text) · the range chip 'from→to · N' when swept · ⇄ (dark = swept). The rows
// BORROW the app's real controls (the number box, the picker, the ⇄ switch) and give them back exactly where they were when the page
// closes, so update(), setVal(), Undo and its toasts (96-undo-toasts.js, which listens on #inputsPane), the sweep and the files all
// keep working on the same elements. A choice's picker, and an input's from / to / step boxes with its slider (UI-I11), are borrowed
// into a pop-up only while it is open (UI-W8: Esc or a pointer-down outside closes it and does nothing else; focus goes back to its
// opener). The Inputs WINDOW is never changed: off the page nothing is borrowed. shell.js calls open() and close().
const InputsPage = (function () {
  const pane = $('inputsPane');
  const SUB = { 'g-shape': 'family and web', 'g-geo': 'mm', 'g-desk': 'desk and table', 'g-loads': 'books and safety', 'g-sticks': 'doubling up', 'g-mat': 'balsa stick', 'g-rules': 'what makes a truss pass', 'g-3d': 'two trusses' };
  const HELP = 'Hover or change an input and its part lights up. Click a category title to open it full screen.';
  const KEY = '▭ the input you\'re on, and its part in the picture · ⇄ dark = swept';
  const RULES_HELP = 'Changing a rule re-checks the last sweep instantly.';
  // Short page labels (UI-S3, the UI Designer's rule on #748, TE-B-1905): a row whose window label doesn't fit on its card line
  // shows the label's first words, the letter symbol kept, no unit and no ellipsis. The words are in strings.js as inputs.page.<id>
  // (the Dev Lead's YES on TE-B-1914); a row without a key keeps its window label. The full window label stays the label's tooltip
  // and the control's accessible name, and the Inputs window keeps its long labels.
  const SHORT = id => { const S = window.TrussStrings, k = 'inputs.page.' + id; return S && id && Object.prototype.hasOwnProperty.call(S.TEXT, k) ? S.t(k) : ''; };
  // the swept total book mass (M), as text: the boxes stay on Book 1 and Book 2 (UI Designer (a) on #748)
  const kgTotal = () => { const a = +($('mBook1') || {}).value || 0, b = +($('mBook2') || {}).value || 0; return `${+(a + b).toFixed(3)} kg`; };
  const cbOf = id => { const c = $(id); return c && c.type === 'checkbox' ? c : null; };
  const chsw = key => { const w = $('chsw_' + key); return w ? { cb: w.querySelector('input[type=checkbox]'), body: w.querySelector('.chips') } : null; };
  const swk = k => ({ cb: k === 'O' ? $('swVaryOv') : $('swOn' + k), body: () => { const b = document.querySelector(`.swblock[data-k="${k}"] .swbody > div`); return b; }, k });
  // the rows of each card, in the canvas's order. num: a number box; choice: a picker shown as its value; check: a switch; pop: an
  // editor too big for a line (the per-panel chips, the load list), shown as a short summary that opens it in a pop-up. sw: its ⇄.
  // row: the element whose hidden state hides the row (Δh, p, Δp and the overlap follow the shape, as in the window).
  const ROWS = {
    'g-shape': [
      { choice: 'family', label: 'Truss family' },
      { choice: 'topShape', label: 'Top chord', sw: () => chsw('topShape') },
      { choice: 'bottom', label: 'Bottom chord', sw: () => chsw('bottom') },
      { num: 'nTruss', label: 'Side trusses' },
      { choice: 'pattern', label: 'Diagonals', sw: () => swk('P') },
      { pop: 'diagChips', label: 'Diagonals per panel', sum: () => chipSum('diagChips') },
      { choice: 'vertPreset', label: 'Verticals', sw: () => swk('V') },
      { pop: 'vertChips', label: 'Verticals per joint', sum: () => chipSum('vertChips') }],
    'g-geo': [
      { num: 'height', sw: () => swk('H') }, { num: 'topEnd', row: 'topEndRow', sw: () => swk('T') }, { num: 'curve', row: 'curveRow', sw: () => swk('D') },
      { num: 'botEnd', row: 'botEndRow', sw: () => swk('Q') }, { num: 'panels', sw: () => swk('N') }, { num: 'ratio', sw: () => swk('R') },
      { num: 'sideAngle', sw: () => swk('A') }, { choice: 'sideLean', label: 'Side lean', row: 'sideRow', sw: () => chsw('sideLean') },
      { choice: 'deskMode', label: 'Desk panels' }, { num: 'deskPanels' }],
    'g-desk': [
      { choice: 'deskEnds', label: 'Foot style', sw: () => chsw('deskEnds') }, { num: 'overlap', row: 'overlapRow', sw: () => swk('O') },
      { choice: 'supportMode', label: 'Supports', sw: () => chsw('supportMode') }, { choice: 'claw', label: 'Claws', sw: () => swk('C') },
      { check: 'edgeBear', label: 'Ends bear on the table edge', sw: () => chsw('edgeBear') }, { choice: 'brace', label: 'Edge braces', sw: () => swk('B') },
      { num: 'supportOffset', sw: () => swk('S') }, { num: 'tableThick' }, { num: 'braceDepth' }, { num: 'fricMu', label: 'Table–balsa friction μ' }],
    'g-loads': [
      { num: 'mBook1' }, { num: 'mBook2' }, { num: 'bookLen' }, { num: 'bookWidth' }, { num: 'bookThick' },
      { choice: 'bookContact', label: 'Book on a curved top', sw: () => chsw('bookContact') },
      { pop: 'loadList', also: ['addLoad'], label: 'Loads on the deck', sum: () => ($('loadNote') || {}).textContent || '', sw: () => swk('L') },
      { label: 'Load position', sum: () => 'mid-span', sw: () => swk('X') },
      { label: 'Total book mass (M)', key: 'mTotal', lit: 'mBook1', sum: kgTotal, sw: () => swk('M') }],
    'g-sticks': [
      { label: 'By member type', sum: () => 'as set', sw: () => swk('K') },
      { pop: 'focusChips', label: 'Focused members', sum: () => chipSum('focusChips'), sw: () => swk('F') }],
    'g-mat': [{ num: 'E' }, { num: 'rho' }, { num: 'sigT' }, { num: 'sigC' }, { num: 'bS' }, { num: 'hS' }, { check: 'crossTies', label: 'Count deck cross-ties' }],
    'g-rules': [{ num: 'FS', res: 'strength' }, { num: 'deflLimit', res: 'defl' }, { num: 'minOverlap', res: 'overlap' }, { num: 'width', res: 'fits' }, { key: 'det', label: 'Determinacy', res: 'det' }],
    'g-3d': [
      { num: 'tilt3d', sw: () => ({ cb: $('swOnY'), body: () => $('swOnY').closest('.sw3row').querySelector('.trio'), k: 'Y' }) },
      { num: 'width3d', sw: () => ({ cb: $('swOnW'), body: () => $('swOnW').closest('.sw3row').querySelector('.trio'), k: 'W' }) },
      { check: 'botTies3d', label: 'Bottom ties', sw: () => ({ cb: $('swOnU') }) },
      { check: 'imperf3d', label: 'Imperfection loads' }, { num: 'impAlpha', label: 'Bow α' }, { num: 'impBeta', label: 'Sway β' },
      { choice: 'impDir', label: 'Bow direction' },
      { pop: 'd3Top', label: 'Lateral bracing', parent: true, sum: () => 'top, bottom and frames', sw: () => ({ cb: $('swOnZ'), body: () => $('swBrace3') }) }]
  };
  // A rule's check result for the current design sits at its row's right in place of a chip (UI-S3: 'A check result that belongs to
  // an input', Pass rules: ✓ 0.131, ✓ 50, ✓ fits). It reads the app's own result (res, as the results card and the callouts do):
  // strength, the safety factor this design reaches (res.capFactor, the 'x the books' the results card shows), a plain number beside
  // the factor typed on the row, with the capacity and the kg needed in its name and tooltip (UI Designer (e), TE-B-1948); deflection,
  // the mid-span sag in mm; overlap, how far each end reaches onto the desks in mm; width, whether the bridge fits its envelope (which
  // holds the 50-75 mm width check); det, the read-only Determinacy row, m + r against 2j as the drawing's callout has it (UI Designer
  // (f): last on the card, no box, chip or ⇄, so no Tab stop). ✓ passes, ✗ fails; the words say which, so the mark needs no colour
  // (WH-T2, UI-A18: no meaning colour here). A design that isn't stable shows only — (Determinacy still counts, from its numbers).
  const RES = {
    strength: r => {
      const ok = r.maxUtil <= 1 + 1e-9, f = isFinite(r.capFactor) ? (+r.capFactor).toFixed(2) : '∞';
      const books = r.load ? (+r.load.mBook1 || 0) + (+r.load.mBook2 || 0) : (+S.load.mBook1 || 0) + (+S.load.mBook2 || 0);
      const need = books * (r.mat && isFinite(+r.mat.FS) ? +r.mat.FS : +S.mat.FS), cap = isFinite(r.capKg) ? (+r.capKg).toFixed(1) + ' kg' : 'unlimited';
      return { ok, text: (ok ? '✓ ' : '✗ ') + f, name: `Safety factor reached ${f}, ${ok ? 'passes' : 'fails'}: capacity ${cap} for ${need.toFixed(1)} kg needed` };
    },
    defl: r => [!!r.deflOK, (+r.midDefl).toFixed(3), 'Mid-span deflection', ' mm'],
    overlap: r => [!!r.edgeOK, Math.max(0, +r.overlap).toFixed(0), 'Overlap on each desk', ' mm'],
    fits: r => { const n = (r.envelope || []).length; return [!n, n ? 'outside' : 'fits', 'Envelope', n ? `: ${n} check${n > 1 ? 's' : ''} fail` : ''] },
    det: r => {
      const a = r.m + r.r, b = 2 * r.j, ok = a === b;
      return { ok, text: 'm + r = 2j ' + (ok ? '✓ ' + b : `✗ ${a} vs ${b}`),
        name: ok ? `Determinacy: m plus r equals 2 j, passes, ${b} each side` : `Determinacy: m plus r is ${a}, 2 j is ${b}, ${r.det || (a > b ? 'indeterminate' : 'unstable')}, fails` };
    }
  };
  const ALWAYS = { det: r => Number.isFinite(r.m) && Number.isFinite(r.r) && Number.isFinite(r.j) };   // shown even when not stable
  function resOf(kind) {
    const r = typeof res !== 'undefined' ? res : null;
    if (!r || !RES[kind] || !(r.stable || (ALWAYS[kind] && ALWAYS[kind](r)))) return { text: '—', name: 'no result: the design is not stable' };
    const o = RES[kind](r);
    if (!Array.isArray(o)) return o;
    const [ok, v, what, unit] = o;
    return { text: (ok ? '✓ ' : '✗ ') + v, name: `${what} ${v}${unit}, ${ok ? 'passes' : 'fails'}`, ok };
  }
  let on = false, borrowed = [], rows = [], pop = null, solo = null, mo = null, opened = new Map();
  // borrow an element into host (a comment marks its place), and give everything back in reverse order
  function borrow(el, host, cls) {
    if (!el || !host) return el;
    const mark = document.createComment('bpd53'); el.parentNode.insertBefore(mark, el); host.appendChild(el);
    if (cls) el.classList.add(cls);
    borrowed.push({ el, mark, cls }); return el;
  }
  function giveBack(upTo) {
    while (borrowed.length > upTo) {
      const b = borrowed.pop();
      if (b.cls) b.el.classList.remove(b.cls);
      if (b.mark.parentNode && (b.el.isConnected || !b.el.classList.contains('te-slider'))) b.mark.parentNode.replaceChild(b.el, b.mark); else b.mark.remove();
    }
  }
  const labelOf = id => {
    const e = $(id); if (!e) return id;
    const l = e.getAttribute('aria-labelledby') && $(e.getAttribute('aria-labelledby').split(' ')[0]);
    const r = e.closest('.row'), t = (l || (r && r.querySelector('.lbl')) || {}).textContent || e.getAttribute('aria-label') || id;
    return String(t).trim();
  };
  const hintOf = id => { const e = $(id), r = e && e.closest('.row'), h = r && r.querySelector(':scope > .lab > .hint:not(.val)'); return h ? h.textContent.trim() : (e && e.title) || ''; };
  function chipSum(id) {
    const c = $(id); if (!c) return '';
    const all = [...c.querySelectorAll('button')], n = all.filter(b => b.classList.contains('on')).length;
    return all.length ? `${n} of ${all.length} set` : 'none';
  }
  // the range chip's words: from→to · N for a number range, N being how many of its values run, or 'N of M' when fewer run than were
  // asked (UI-I1 1.5.44; BPD-64, #131), both from sweepAsked(), as the pop-up's line has them; 'all N' or 'K of N' for chips (choices,
  // panels, patterns). A range sweepAsked() can't count (a step of 0, so the sweep can't start) keeps its ends and 1.
  function chipText(sw) {
    const body = sw.body; if (!body) return '';
    const trio = body.matches('.trio') ? body : body.querySelector('.trio');
    const chips = [...body.querySelectorAll('.chips > button, :scope > button.chip, :scope.chips > button')];
    if (trio && !chips.length) {
      const q = sw.k ? sweepAsked(sw.k) : null;
      if (q) return `${rnd(q.from)}→${rnd(q.to)} · ${ranOf(q)}`;
      const [f, t] = [...trio.querySelectorAll('input')].map(i => +i.value);
      return `${f}→${t} · 1`;
    }
    const cs = chips.length ? chips : [...body.querySelectorAll('button')];
    const n = cs.filter(b => b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true').length;
    return n === cs.length ? `all ${n}` : `${n} of ${cs.length}${sw.k === 'K' ? ' types' : ''}`;   // By member type: types, so it isn't read as a run count
  }
  // UI-I5 in the range pop-up (UI-I1 1.5.38; BPD-58, #131): what the range asks for and what the sweep runs of it, both read from the
  // sweep planner (sweepAsked() in 60-sweep.js). The line says 'asked 10→65 · runs 10→60 · 6 values', or '· 6 of 11 values' when some
  // don't run, and is hidden when asked and run are the same. why: the ⓘ's reasons, each with its count (words: strings.js inputs.run.*).
  const rnd = x => +(+x).toFixed(6);
  const ranOf = q => q.run === q.asked ? String(q.run) : `${q.run} of ${q.asked}`;   // the chip's and the line's one count
  const UNIT_OF = { H: 'height', D: 'curve', T: 'topEnd', Q: 'botEnd', R: 'ratio', A: 'sideAngle', O: 'overlap', S: 'supportOffset', X: 'overlap', M: 'mBook1', Y: 'tilt3d', W: 'width3d' };   // X, the load position, is in mm and has no row in limits.js
  function askedRun(sw) {
    const none = { line: '', why: [] }, q = sw && sw.k ? sweepAsked(sw.k) : null; if (!q) return none;
    const { from, to, asked, run, lo, hi } = q;
    if (run === asked && !q.moved.length && !q.repeats && q.short === null) return none;
    const row = UNIT_OF[sw.k] && window.TrussLimits ? TrussLimits.rowFor(UNIT_OF[sw.k]) : null, u = row ? { deg: '°', '-': '' }[row.unit] : '';
    const unit = v => rnd(v) + (u != null ? u : ' ' + row.unit);
    const say = (key, m) => TrussStrings.t('inputs.run.' + key).replace(/\{(n|at|to)\}/g, (x, n) => m[n]);
    const why = q.lost.map(r => say(r.why === 'unused' ? 'unused' + sw.k : r.why, { n: r.n, at: r.why === 'cap' ? r.at : unit(r.at) }))
      .concat(q.moved.map(r => say('moved' + r.why[0].toUpperCase() + r.why.slice(1), { n: r.n, at: unit(r.at) })));
    if (q.repeats) why.push(say('repeats', { n: q.repeats }));
    if (q.short !== null) why.push(say('short', { at: unit(q.short), to: unit(Math.max(from, to)) }));
    return { line: `asked ${rnd(from)}→${rnd(to)} · runs ${run ? rnd(lo) + '→' + rnd(hi) : 'none'} · ${ranOf(q)} value${asked === 1 ? '' : 's'}`, why };
  }
  // UI-I1 (1.5.38): a choice input's sweep pop-up lists its choices as CHECKBOXES (ticked = in the sweep), not as the window's toggle
  // chips. The checkboxes are the page's own; each one presses its chip in the window's sweep block, so the app's handler (SW, save,
  // the sweep count, the drawing) runs exactly as a click there does, and they follow the chips whenever the chips change (an Undo,
  // a file opened). A number with a chip list (Panels) and a number range keep their own controls.
  const chipsIn = body => [...body.querySelectorAll('button.chip, .chips > button')];
  const chipOn = c => c.classList.contains('on') || c.getAttribute('aria-pressed') === 'true';
  const choiceSet = it => !it.spec.num && !!it.sw.body && !(it.sw.body.matches('.trio') || it.sw.body.querySelector('.trio')) && chipsIn(it.sw.body).length > 0;
  function makeChecks(it, name) {   // one checkbox per choice, in the chips' order, named by its words
    const fs = el('fieldset', 'pgchecks'); fs.appendChild(el('legend', 'pgcap', 'Choices in the sweep')); fs.setAttribute('aria-label', name + ': choices in the sweep');
    chipsIn(it.sw.body).forEach((c, i) => {
      // on 'input', which runs before the pane's own paint re-reads the chips (on 'change' that paint would undo the tick first)
      const l = el('label', 'pgcheck'), cb = el('input'); cb.type = 'checkbox'; cb.checked = chipOn(c);
      cb.addEventListener('input', () => { const now = chipsIn(it.sw.body)[i]; if (now && chipOn(now) !== cb.checked) now.click(); syncChecks(); paint(); });
      l.append(cb, el('span', '', c.textContent.trim())); fs.appendChild(l);
    });
    return fs;
  }
  function syncChecks() {
    const fs = pop && pop.checks; if (!fs) return;
    const cs = chipsIn(pop.it.sw.body);
    fs.querySelectorAll('input[type=checkbox]').forEach((cb, i) => { const c = cs[i]; if (c && cb.checked !== chipOn(c)) cb.checked = chipOn(c); });
  }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function makeRow(card, host, spec) {
    const id = spec.num || spec.choice || spec.check || spec.pop || '';
    const r = el('div', 'row pgrow'); r.dataset.for = id || spec.key || spec.label; if (spec.lit) r.dataset.lit = spec.lit;
    const full = spec.label || labelOf(id), short = SHORT(id);
    const lab = el('span', 'lbl', short || full); lab.id = 'pg-' + (id || spec.key || spec.label.replace(/\W+/g, '')) + '-lab'; r.appendChild(lab);
    if (short) { lab.title = full; lab.dataset.full = full; }
    const tip = id ? hintOf(id) : ''; if (tip) r.title = tip;
    const val = el('span', 'pgval'); r.appendChild(val);
    const it = { spec, r, val, lab, card, hint: tip, full };
    if (spec.num) { const e = $(spec.num); borrow(e.closest('.te-num') || e, val); }
    else if (spec.check) { const e = $(spec.check); borrow(e, val); e.setAttribute('aria-labelledby', lab.id); it.lbd = e; }
    else if (spec.choice || spec.pop || spec.sum) {
      const b = el('button', 'pgpick'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
      if (!spec.choice && !spec.pop) { b.disabled = true; b.removeAttribute('aria-haspopup'); b.removeAttribute('aria-expanded'); }
      b.addEventListener('click', ev => { ev.stopPropagation(); if (pop && pop.opener === b) closePop(true); else openPick(it, b); });
      val.appendChild(b); it.pick = b;
    }
    const sw = spec.sw && spec.sw();
    if (sw && sw.cb) {
      if (typeof sw.body === 'function') sw.body = sw.body();   // held now: a pop-up borrows it out of its block
      it.sw = sw;
      if (sw.body) {
        const c = el('button', 'pgchip'); c.type = 'button'; c.setAttribute('aria-haspopup', 'dialog'); c.setAttribute('aria-expanded', 'false');
        c.addEventListener('click', ev => { ev.stopPropagation(); if (pop && pop.opener === c) closePop(true); else openRange(it, c); });
        r.appendChild(c); it.chip = c;
      }
      const tl = sw.cb.closest('label');
      borrow(tl || sw.cb, r, 'pg-sw');
      sw.cb.dataset.pgName = sw.cb.getAttribute('aria-label') || '';
      sw.cb.setAttribute('aria-label', 'Sweep ' + full.split(' · ')[0]);
      it.swLabel = tl;
      sw.cb.addEventListener('change', it.onSw = () => { paint(); if (sw.cb.checked && it.chip && on) openRange(it, it.chip); });
    }
    if (spec.res) { const c = el('span', 'pgres'); c.setAttribute('role', 'img'); r.appendChild(c); it.res = c; }   // in place of a chip
    if (!it.sw) r.appendChild(el('span', 'pg-swgap'));   // keeps every value in one column, left of the ⇄ column
    host.appendChild(r); return it;
  }
  // writes only what changed, and drops its own mutation records, so the observer below never loops on paint
  const setA = (e, a, v) => { if (e.getAttribute(a) !== v) e.setAttribute(a, v); };
  const setT = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  const setH = (e, v) => { if (e.hidden !== v) e.hidden = v; };
  function paint() {
    if (!on) return;
    paintRows();
    if (mo) mo.takeRecords();
  }
  function paintRun() {
    syncChecks();
    const l = pop && pop.run; if (!l) return;
    const { line, why } = askedRun(pop.it.sw), { info, list } = pop, sig = line + '\n' + why.join('\n');
    if (sig === pop.sig) return;
    pop.sig = sig; setT(l, line); setH(l, !line);
    list.textContent = ''; why.forEach(t => { const li = el('li'); li.appendChild(el('span', '', t)); list.appendChild(li); });
    if (!why.length && document.activeElement === info) { const f = pop.p.querySelector('.trio input'); if (f) f.focus({ preventScroll: true }); }   // the ⓘ goes away (an Undo): focus stays in the pop-up
    setH(info, !why.length); showWhy(pop.whyOpen && !!why.length);
  }
  // the ⓘ opens its reasons in place, under the line (as the Members help line's does); Esc closes them first, focus on the ⓘ
  function showWhy(open) {
    pop.whyOpen = open; pop.info.setAttribute('aria-expanded', String(open)); setH(pop.list, !open);
    if (pop.p.isConnected) placePop(pop.p, pop.opener);   // the line and the reasons change the pop-up's height
  }
  const choiceText = spec => { const c = $(spec.choice), p = c && (c.tagName === 'SELECT' ? c.options[c.selectedIndex] : c.querySelector('button[aria-pressed="true"]')); return p ? p.textContent.trim() : '—'; };
  function paintRows() {
    paintRun();
    for (const it of rows) {
      const { spec, r } = it;
      const src = spec.row ? $(spec.row) : null;
      setH(r, !!(src && (src.hidden || src.closest('[hidden]'))));
      if (it.pick && spec.choice) {
        setT(it.pick, choiceText(spec)); setA(it.pick, 'title', it.pick.textContent);
        setA(it.pick, 'aria-label', `${it.full}: ${it.pick.textContent}. Change`);
      } else if (it.pick) { setT(it.pick, spec.sum ? spec.sum() : ''); setA(it.pick, 'title', it.pick.textContent); setA(it.pick, 'aria-label', `${it.full}: ${it.pick.textContent}${it.pick.disabled ? '' : '. Edit'}`); }
      if (it.res) { const o = resOf(spec.res); setT(it.res, o.text); setA(it.res, 'aria-label', o.name); setA(it.res, 'title', o.name); setA(it.res, 'data-ok', o.ok == null ? '' : String(o.ok)); }
      if (it.sw) {
        const swept = !!it.sw.cb.checked; if (r.classList.contains('swept') !== swept) r.classList.toggle('swept', swept);
        if (it.chip) { setH(it.chip, !swept); const t = swept ? chipText(it.sw) : ''; setT(it.chip, t); setA(it.chip, 'aria-label', `${it.full.split(' · ')[0]} sweep range ${t}. Change`); }
      }
    }
  }
  // ---- pop-ups (UI-W8, UI-I1): one at a time, inside the card (so #inputsPane's listeners see every change), placed by its opener
  // under its row; over it when there is no room under and there is above, measured in the pane's area on screen, not in the card
  // (the UI Designer's MUST on #748: Lateral bracing's pop-up is taller than its card, so it opened past the page's end; UI-S3).
  // No room on either side (a low page, #1124): never taller than the area, scrolling inside itself; the page scrolls by what is still
  // cut off, and where it can't go that far the pop-up moves up over its row
  function placePop(p, opener) {
    const card = opener.closest('details.grp'), cr = card.getBoundingClientRect(), orr = opener.closest('.pgrow').getBoundingClientRect();
    const at = p.scrollTop; p.style.left = '8px'; p.style.right = '8px'; p.style.maxHeight = p.style.overflow = '';
    const h = p.offsetHeight, view = pane.parentElement.getBoundingClientRect(), top = cr.top + card.clientTop;
    const under = view.bottom - orr.bottom, over = orr.top - view.top;
    p.style.top = (h > under - 8 && h <= over - 4 ? orr.top - top - h - 2 : orr.bottom - top + 2) + 'px';
    if (h <= under - 8 || h <= over - 4) return;
    const box = pane.parentElement, end = () => p.getBoundingClientRect().bottom - (view.bottom - 8);
    if (h > view.height - 16) {
      p.style.maxHeight = view.height - 16 + 'px'; p.style.overflow = 'auto'; p.scrollTop = at;
      // the focus it gets as it opens (set with preventScroll) is in sight, ring and all; only that one, so a press later scrolls nothing
      if (!p.contains(document.activeElement)) p.addEventListener('focusin', ev => { p.scrollTop += Math.max(0, ev.target.getBoundingClientRect().bottom + 8 - p.getBoundingClientRect().bottom); }, { once: true });
    }
    if (end() > 0) box.scrollTop += Math.ceil(end());
    if (end() > 0) p.style.top = parseFloat(p.style.top) - end() + 'px';
  }
  function newPop(it, opener, title) {
    closePop(false);
    const p = el('div', 'pgpop'); p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', title); p.dataset.slot = 'win';
    const fid = it.spec.num || it.spec.choice || it.spec.check || it.spec.pop || it.spec.lit || it.spec.key; if (fid) p.dataset.for = fid;
    const mark = borrowed.length;
    // QA MUST on #748 (WCAG 2.4.3): the pop-up sits in the DOM right after its own row, so Tab and Shift+Tab leave it from that row
    const row = opener.closest('.pgrow'); if (row) row.after(p); else it.card.appendChild(p);
    opener.setAttribute('aria-expanded', 'true');
    pop = { p, opener, mark, it }; return p;
  }
  function openRange(it, chip) {
    const name = it.full.split(' · ')[0];
    const p = newPop(it, chip, name + ': sweep range');
    if (sliderLook() === 'b') p.classList.add('pgcalc');   // slider B is pixel art: in the Notebook looks its pop-up is a calculator (ART-P7, ART-W12)
    if (it.hint) p.appendChild(el('p', 'pghint', it.hint));
    const body = it.sw.body;
    const slider = it.spec.num && document.querySelector(`.te-slider[data-for="${it.spec.num}"]`);
    if (slider) borrow(slider, p);
    if (body && choiceSet(it)) { const fs = makeChecks(it, name); p.appendChild(fs); pop.checks = fs; }
    else if (body) borrow(body, p);
    const run = el('p', 'pgrun'); run.setAttribute('role', 'status'); run.hidden = true; pop.run = run;
    const info = el('button', 'pginfo', 'ⓘ'), list = el('ul', 'pgwhy'), line = el('div', 'pgrunline');
    info.type = 'button'; info.hidden = true; list.hidden = true; list.id = 'pgWhy'; info.setAttribute('aria-controls', list.id); info.setAttribute('aria-label', TrussStrings.t('inputs.run.info')); info.title = info.getAttribute('aria-label');
    info.addEventListener('click', () => showWhy(!pop.whyOpen));
    line.style.cssText = 'display:flex;align-items:center;gap:10px'; list.style.cssText = 'margin:0;padding:0 0 0 18px;font-size:13px';
    info.style.cssText = 'flex:none;min-width:24px;min-height:24px;padding:0;border:0;background:none;box-shadow:none;color:inherit;font:16px/1 var(--te-font-ui,sans-serif);cursor:pointer';
    line.append(run, info); p.append(line, list); pop.info = info; pop.list = list; pop.whyOpen = false; paintRun();
    placePop(p, chip);
    const f = p.querySelector('input:not([type=hidden]), button, select'); if (f) f.focus({ preventScroll: true });
  }
  function openPick(it, b) {
    const p = newPop(it, b, it.full);
    if (it.spec.choice) { p.classList.add('row'); const l = el('span', 'lbl pgcap', it.full); p.appendChild(l); borrow($(it.spec.choice), p); }
    if (it.spec.pop) { const e = $(it.spec.pop); borrow(it.spec.parent ? e.closest('.d3in') || e : e, p); (it.spec.also || []).forEach(x => borrow($(x), p)); }
    placePop(p, b);
    const f = p.querySelector('[aria-pressed="true"], select, button, input'); if (f) f.focus({ preventScroll: true });
  }
  function closePop(focus) {
    if (!pop) return;
    const { p, opener, mark } = pop; pop = null;
    giveBack(mark); p.remove(); opener.setAttribute('aria-expanded', 'false'); paint();
    if (focus && opener.isConnected) opener.focus({ preventScroll: true });
  }
  // a choice closes its pop-up once the picker's own handler has run (the value is live, with its Undo toast)
  function onPopClick(ev) {
    if (!pop || !pop.p.contains(ev.target) || !pop.it.spec.choice) return;
    if (ev.target.closest('.seg button[data-v]')) setTimeout(() => closePop(true), 0);
  }
  function onPopChange(ev) { if (pop && pop.it.spec.choice && ev.target.tagName === 'SELECT' && pop.p.contains(ev.target)) setTimeout(() => closePop(true), 0); }
  // UI-W8: a pointer-down outside the pop-up closes it and does nothing else (the click that follows is swallowed once)
  let swallow = false;
  // The one exception is the change's own toast: its Undo (UI-W10) acts on what the pop-up just changed, so it is not 'outside'.
  function onDown(ev) {
    if (!pop || pop.p.contains(ev.target) || pop.opener.contains(ev.target)) return;
    if (ev.target.closest && ev.target.closest('.te-toast, #toast')) return;
    closePop(false); swallow = true; ev.preventDefault(); ev.stopPropagation();
  }
  // QA MUST on #748 (WCAG 2.4.11): focus leaving the pop-up by Tab or Shift+Tab closes it (as a pointer-down outside does), so the
  // control that takes focus is never under it; so does focus leaving its opener for anything else (a pop-up with nothing to focus, or
  // Shift+Tab twice; the UI Designer's and QA's SHOULD). Its opener and the change's toast (UI-W10) are not 'outside'; no target = no close.
  function onFocusOut(ev) {
    if (!pop || !(pop.p.contains(ev.target) || pop.opener.contains(ev.target))) return;
    const to = ev.relatedTarget; if (!to || pop.p.contains(to) || pop.opener.contains(to)) return;
    if (to.closest && to.closest('.te-toast, #toast')) return;
    closePop(false);
  }
  // QA MUST on #748 (WCAG 2.4.11): Tab past the page's last stop leaves the document, so the focusout above has no target and closes
  // nothing. The next control that takes focus outside the pop-up, its opener and the toast closes it, wherever focus came from.
  function onFocusIn(ev) {
    const to = ev.target; if (!pop || !to || !to.closest || pop.p.contains(to) || pop.opener.contains(to)) return;
    if (to.closest('.te-toast, #toast')) return;
    closePop(false);
  }
  function onClick(ev) { if (swallow) { swallow = false; ev.preventDefault(); ev.stopPropagation(); } }
  function onKey(ev) {
    if (!on || ev.key !== 'Escape') return;
    if (pop && pop.whyOpen) { ev.preventDefault(); ev.stopPropagation(); showWhy(false); pop.info.focus({ preventScroll: true }); return; }
    if (pop) { ev.preventDefault(); ev.stopPropagation(); closePop(true); return; }
    if (solo) { ev.preventDefault(); ev.stopPropagation(); setSolo(null); }
  }
  // a category title (or its ⤢) opens that card alone, full size; again, ⤡ or Esc gives back the grid (UI-S3)
  function setSolo(card) {
    closePop(false);
    const prev = solo; solo = card;
    pane.classList.toggle('pg-solo', !!card);
    pane.querySelectorAll(':scope > details.grp').forEach(d => { d.classList.toggle('pg-alone', d === card); const x = d.querySelector(':scope > summary .pgx'); if (x) { x.textContent = d === card ? '⤡' : '⤢'; x.setAttribute('aria-label', (d === card ? 'Back to every category' : 'Open ' + d.querySelector('summary h3').textContent.trim() + ' full screen')); x.setAttribute('aria-expanded', String(d === card)); } });
    const f = (card || prev) && (card || prev).querySelector(':scope > summary'); if (f) f.focus({ preventScroll: true });
    if (fitObs) fitPics();   // at once, so the card never shows a frame with its rows off the page (not while the page is closing)
  }
  function onSummary(ev) {
    if (!on) return;
    const s = ev.target.closest('#inputsPane > details.grp > summary'); if (!s) return;
    ev.preventDefault(); const card = s.parentElement; setSolo(solo === card ? null : card);
  }
  function open() {
    if (on || !pane) return; on = true;
    pane.classList.add('pg');
    const help = el('p', 'pghelp hint', HELP); pane.insertBefore(help, pane.firstChild);
    const foot = el('p', 'pgkey', KEY); pane.appendChild(foot);
    for (const card of pane.querySelectorAll(':scope > details.grp')) {
      opened.set(card, card.open); card.open = true;
      const sum = card.querySelector(':scope > summary');
      if (SUB[card.id]) sum.insertBefore(el('span', 'pgsub', SUB[card.id]), sum.querySelector('h3').nextSibling);
      const x = el('span', 'pgx', '⤢'); x.setAttribute('aria-hidden', 'true'); sum.appendChild(x);
      const host = el('div', 'pgrows');
      const pics = card.querySelector(':scope > .catpics'); (pics || sum).after(host);
      for (const spec of ROWS[card.id] || []) { const e = spec.num || spec.choice || spec.check || spec.pop; if (e && !$(e)) continue; rows.push(makeRow(card, host, spec)); }
      if (card.id === 'g-mat' && $('matNote')) borrow($('matNote'), host);
      if (card.id === 'g-rules') host.appendChild(el('p', 'pgline hint', RULES_HELP));
    }
    mo = new MutationObserver(() => paint());
    mo.observe(pane, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'hidden', 'class'] });
    pane.addEventListener('input', paint); pane.addEventListener('change', paint);
    pane.addEventListener('click', onPopClick); pane.addEventListener('change', onPopChange);
    pane.addEventListener('click', onSummary); pane.addEventListener('focusout', onFocusOut);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('pointerdown', onDown, true); document.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    paint();
  }
  function close() {
    if (!on) return;
    closePop(false); if (solo) setSolo(null);
    on = false; if (mo) mo.disconnect(); mo = null;
    pane.removeEventListener('input', paint); pane.removeEventListener('change', paint);
    pane.removeEventListener('click', onPopClick); pane.removeEventListener('change', onPopChange); pane.removeEventListener('click', onSummary); pane.removeEventListener('focusout', onFocusOut);
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('click', onClick, true);
    window.removeEventListener('keydown', onKey, true);
    for (const it of rows) {
      if (it.sw) { it.sw.cb.removeEventListener('change', it.onSw); const n = it.sw.cb.dataset.pgName; if (n) it.sw.cb.setAttribute('aria-label', n); else it.sw.cb.removeAttribute('aria-label'); delete it.sw.cb.dataset.pgName; }
      if (it.lbd) it.lbd.removeAttribute('aria-labelledby');
    }
    giveBack(0); rows = [];
    pane.querySelectorAll('.pgrows, .pghelp, .pgkey, .pgsub, .pgx').forEach(e => e.remove());
    for (const [card, was] of opened) card.open = was; opened.clear();
    pane.classList.remove('pg');
  }
  // The picture band (the Future Vision Lead's MUST on #748; UI-S3 (2), UI-A24): each card's picture fills its band, the card's full
  // width at its own shape, so its words read. Only where that would make the four-column page taller than the stage (UI-S3: at
  // 1366 x 768 and larger the whole page fits with no scroll) does the band get shorter, by just what is over, shared by the two
  // rows of cards; the picture keeps its shape, centred in the band, every band in a row the same height. On 2 and 1 columns the
  // cards' area scrolls instead (UI-S3) and the pictures stay full size. Measured again whenever the stage or the cards change size
  // (a theme puts its pictures in again, a card opens alone).
  let fitObs = null, fitting = false;
  const PIC_FLOOR = 72;   // the band's floor in px (the FVL's MUST on #748 at cef86fd)
  function levelHeads() {   // the FVL's SHOULD on #748 at cef86fd: the title rows of a row of cards are one height, so the bands are level
    const heads = [...pane.querySelectorAll(':scope > details.grp > summary')];
    heads.forEach(h => h.style.removeProperty('min-height'));
    if (solo) return;
    const byTop = new Map();
    heads.filter(h => h.offsetHeight).forEach(h => { const k = Math.round(h.parentElement.getBoundingClientRect().top); (byTop.get(k) || byTop.set(k, []).get(k)).push(h); });
    for (const hs of byTop.values()) { const m = Math.max(...hs.map(h => h.getBoundingClientRect().height)); hs.forEach(h => { if (h.getBoundingClientRect().height < m - 0.5) h.style.minHeight = m + 'px'; }); }
  }
  function fitPics() {
    if (!on || !pane) return;
    const bd = pane.parentElement;
    pane.style.removeProperty('--pg-pic'); pane.classList.remove('pg-tight', 'pg-chipband');
    levelHeads();
    if (bd && solo) { fitSolo(bd); return; }
    if (!bd || getComputedStyle(pane).gridTemplateColumns.split(' ').filter(Boolean).length !== 4) return;
    let over = bd.scrollHeight - bd.clientHeight; if (over <= 0) return;
    // the rows give way first (the FVL's (b), TE-B-1909): an 18 px row pitch and a tighter card, then the band, never under 72 px
    pane.classList.add('pg-tight'); levelHeads();
    over = bd.scrollHeight - bd.clientHeight;
    const s = pane.querySelector(':scope > details.grp > .catpics > svg.te-catpic');
    if (over <= 0 || !s) return;
    // Pass rules' 'can stop a pass' chip takes its own line on a narrow card; when tight it sits at the band's top right instead, in
    // the room the centred picture leaves (the FVL's second way), so the bottom row's title rows are one line, not two
    pane.classList.add('pg-chipband'); levelHeads();
    const full = s.getBoundingClientRect().height;
    // the band that fits, measured with no band height set: what is over is shared by the two rows of cards
    const fitted = () => { pane.style.removeProperty('--pg-pic'); const o = bd.scrollHeight - bd.clientHeight; return o > 0 ? Math.floor(full - Math.ceil(o / 2)) : full; };
    const setPic = h => { if (h < full) pane.style.setProperty('--pg-pic', Math.max(PIC_FLOOR, h) + 'px'); else pane.style.removeProperty('--pg-pic'); };
    const fit = fitted(); setPic(fit);
    if (chipClear()) return;
    // the chip would sit on the picture: a band a little shorter clears it, or the chip goes back to its own line; the taller band wins
    let clear = Math.min(Math.floor(fit), Math.floor(full));
    for (; clear >= PIC_FLOOR; clear--) { setPic(clear); if (chipClear()) break; }
    pane.classList.remove('pg-chipband'); levelHeads();
    const own = fitted();
    if (clear >= PIC_FLOOR && clear >= own) { pane.classList.add('pg-chipband'); levelHeads(); setPic(clear); } else setPic(own);
  }
  // a card open alone (BPD-59, #792, UI-S3): its picture takes the height its rows leave. When the card is taller than the stage the
  // picture gives way first, never under the floor; then the rows tighten; only then does the cards' area scroll (a very short stage)
  function fitSolo(bd) {
    const s = solo.querySelector(':scope > .catpics > svg.te-catpic');
    const over = () => bd.scrollHeight - bd.clientHeight;
    const shrink = () => {
      pane.style.removeProperty('--pg-pic'); const o = over(); if (o <= 0 || !s) return;
      const full = s.getBoundingClientRect().height; if (full > PIC_FLOOR) pane.style.setProperty('--pg-pic', Math.max(PIC_FLOOR, Math.floor(full - o)) + 'px');
    };
    shrink();
    if (over() > 0) { pane.classList.add('pg-tight'); shrink(); }
  }
  function chipClear() {   // the chip is clear of the picture drawn in its band (300 x 120, centred: preserveAspectRatio's default)
    const g = pane.querySelector(':scope > #g-rules'), c = g && g.querySelector(':scope > summary .rulechip'), s = g && g.querySelector(':scope > .catpics > svg.te-catpic');
    if (!c || !s) return true;
    const r = s.getBoundingClientRect(), k = c.getBoundingClientRect(), w = Math.min(r.width, r.height * 2.5);
    return k.left >= r.left + (r.width + w) / 2 + 2 && k.bottom <= r.bottom;
  }
  function watchFit() {
    fitPics();
    if (fitObs || typeof ResizeObserver !== 'function') return;
    fitObs = new ResizeObserver(() => { if (fitting) return; fitting = true; requestAnimationFrame(() => { fitPics(); requestAnimationFrame(() => { fitting = false; }); }); });
    fitObs.observe(pane); if (pane.parentElement) fitObs.observe(pane.parentElement);
  }
  function unwatchFit() { if (fitObs) fitObs.disconnect(); fitObs = null; fitting = false; if (pane) { pane.style.removeProperty('--pg-pic'); pane.classList.remove('pg-tight', 'pg-chipband'); pane.querySelectorAll(':scope > details.grp > summary').forEach(h => h.style.removeProperty('min-height')); } }
  // UIE-26 (TE-B-2028; UI-H8, UI-H10): the page as it is now, as a detached read-only copy for the small view. It is built from ROWS and the
  // same words as the page's own rows; it borrows nothing, listens to nothing and changes nothing on the page. Null while the page is open.
  // Values are written as attributes, so the copy's markup alone says whether anything changed.
  function picture() {
    if (on || !pane) return null;
    const copyOf = e => { const c = e.cloneNode(true), a = [e, ...e.querySelectorAll('input')], b = [c, ...c.querySelectorAll('input')];
      a.forEach((x, i) => { if (x.tagName !== 'INPUT') return; if (x.type === 'checkbox') b[i].toggleAttribute('checked', x.checked); else b[i].setAttribute('value', x.value); }); return c; };
    const out = pane.cloneNode(false); out.classList.add('pg');
    out.appendChild(el('p', 'pghelp hint', HELP));
    for (const card of pane.querySelectorAll(':scope > details.grp')) {
      const d = card.cloneNode(false), sum = card.querySelector(':scope > summary').cloneNode(true), pics = card.querySelector(':scope > .catpics'), host = el('div', 'pgrows');
      d.open = true; if (SUB[card.id]) sum.insertBefore(el('span', 'pgsub', SUB[card.id]), sum.querySelector('h3').nextSibling);
      sum.appendChild(el('span', 'pgx', '⤢')); d.appendChild(sum);
      if (pics) { const p = pics.cloneNode(true); if (window.TrussPictures) p.querySelectorAll('svg.te-catpic').forEach(s => window.TrussPictures.unlight(s)); d.appendChild(p); }
      for (const spec of ROWS[card.id] || []) {
        const id = spec.num || spec.choice || spec.check || spec.pop, e = id && $(id); if (id && !e) continue;
        const src = spec.row ? $(spec.row) : null; if (src && (src.hidden || src.closest('[hidden]'))) continue;
        const r = el('div', 'row pgrow'), val = el('span', 'pgval'); r.dataset.for = id || spec.key || spec.label; r.append(el('span', 'lbl', SHORT(id) || spec.label || labelOf(id)), val);
        if (spec.num) val.appendChild(copyOf(e.closest('.te-num') || e)); else if (spec.check) val.appendChild(copyOf(e));
        else if (spec.choice || spec.sum) { const b = el('button', 'pgpick', spec.choice ? choiceText(spec) : spec.sum()); b.disabled = !spec.choice && !spec.pop; val.appendChild(b); }   // greyed where the page's own is (makeRow)
        const sw = spec.sw && spec.sw();
        if (sw && sw.cb) {
          const body = typeof sw.body === 'function' ? sw.body() : sw.body, k = copyOf(sw.cb.closest('label') || sw.cb); k.classList.add('pg-sw');
          if (sw.cb.checked) { r.classList.add('swept'); if (body) r.appendChild(el('button', 'pgchip', chipText({ k: sw.k, body }))); }
          r.appendChild(k);
        }
        if (spec.res) r.appendChild(el('span', 'pgres', resOf(spec.res).text));
        if (!(sw && sw.cb)) r.appendChild(el('span', 'pg-swgap'));
        host.appendChild(r);
      }
      if (card.id === 'g-mat' && $('matNote')) host.appendChild($('matNote').cloneNode(true));
      if (card.id === 'g-rules') host.appendChild(el('p', 'pgline hint', RULES_HELP));
      d.appendChild(host); out.appendChild(d);
    }
    out.appendChild(el('p', 'pgkey', KEY));
    return out;
  }
  return { picture, open() { open(); watchFit(); }, close() { unwatchFit(); close(); }, fit: fitPics, get on() { return on; }, get pop() { return pop ? pop.p : null; }, paint };
})();
window.TrussInputsPage = InputsPage;
