(function () {
'use strict';
const C = TrussCore, X = TrussExport;
const $ = id => document.getElementById(id);
// The calls another layer may wrap (balsaPixel's window layout does). Code here calls setFs, renderKey and renderSweep, which go through these.
const HOOKS = { setFs: k => setFsCore(k), renderKey: () => renderKeyCore(), renderSweep: () => renderSweepCore() };
// ---------- left panel: the seven UI-S3 categories (step 8a, #215): Shape · Geometry · Supports · Load · Sticks and material · Pass rules · 3D.
// The same groups in the Inputs window (newspaper columns, UI-I9) and on the full-screen Inputs page (cards, UI-S3; shell.css). The ids
// g-shape, g-desk (Supports), g-loads (Load) and g-3d are the old three groups' ids, so a saved open/closed map (S.openMap) still applies
// to the section that took over that job; g-geo, g-sticks and g-rules are new. Every input keeps its id, row and label (the S keys that
// the category pictures' data-in groups use, ART-H2). No "1 ·" numbering (UI-S3); data-glyph is the group's icon in the icons state.
(function regroup() {
  const inn = id => $(id).querySelector('.in');
  const mk = (id, title, glyph) => { const d = document.createElement('details'); d.className = 'grp'; d.id = id; d.open = true; d.dataset.glyph = glyph; d.innerHTML = `<summary><h3>${title}</h3></summary><div class="in"></div>`; return d; };
  const sub = (box, t, id) => { const h = document.createElement('h4'); h.className = 'subh'; h.textContent = t; if (id) h.id = id; box.appendChild(h); return h; };
  const row = id => $(id).closest('.row');
  const div = (cls, id) => { const d = document.createElement('div'); d.className = cls; if (id) d.id = id; return d; };
  const put = (to, ...els) => els.forEach(e => e && to.appendChild(e));
  const moveAll = (from, to) => [...from.children].forEach(ch => to.appendChild(ch));
  const G = [mk('g-shape', 'Shape', '△'), mk('g-geo', 'Geometry', '↕'), mk('g-desk', 'Supports', '⊥'), mk('g-loads', 'Load', '▤'),
    mk('g-sticks', 'Sticks and material', '▮'), mk('g-rules', 'Pass rules', '✓')];
  const first = $('g-design'); G.forEach(g => first.parentNode.insertBefore(g, first));
  const [SH, GE, SU, LO, ST, RU] = G.map(g => g.querySelector('.in'));
  // Pass rules: course-rule pink, 'can stop a pass' (UI-S3, UI-A18: the pink never alone, always with its name)
  { const chip = document.createElement('span'); chip.className = 'rulechip'; chip.textContent = 'can stop a pass'; G[5].querySelector('summary').appendChild(chip); }
  const geoIn = inn('g-geom'), loadIn = inn('loadGrp');
  // the bottom chord's shape buttons go to Shape (with their caption, so toasts and sweeps still name them); its sag rows to Geometry
  const botRow = row('bottom'), botShape = div('row', 'bottomRow');
  put(botShape, botRow.querySelector(':scope > .lab'), $('bottom'));
  // the desk-panel row's foot style, overlap and note go to Supports; its panel count stays in Geometry
  const deskRow = row('deskMode'), foot = deskRow.querySelector(':scope > span.lbl');
  // 1 · Shape
  put(SH, row('name'), row('family'));
  sub(SH, 'Chords');
  put(SH, $('topRow'), botShape, row('nTruss'));
  const box = (id, title, from) => { const b = div('', id); sub(b, title); moveAll(inn(from), b); SH.appendChild(b); };
  box('diagBox', 'Diagonals', 'diagGrp'); box('vertBox', 'Verticals', 'vertGrp');
  // 2 · Geometry
  put(GE, row('height'), $('topEndRow'), $('curveRow'), $('botEndRow'), row('panels'), row('ratio'), $('sideRow'));
  put(GE, deskRow);
  botRow.remove();
  // 3 · Supports (the foot on the desk, then supports, claws and edge braces)
  const footRow = div('row', 'footRow'); put(footRow, foot, $('deskEnds'), $('overlapRow'), $('deskNote')); SU.appendChild(footRow);
  if (foot) foot.style.marginTop = '0';
  sub(SU, 'Supports, claws and edge braces');
  moveAll(inn('supGrp'), SU);
  // 4 · Load: the two books, then the book's size and how it rests, then the load list (the rest of the old Geometry group)
  const books = div('two'); put(books, row('mBook1'), row('mBook2')); LO.appendChild(books);
  put(LO, first.querySelector('.in > .hint'));
  moveAll(geoIn, LO);
  // 6 · Pass rules (built before 5 takes the rest of the old material group)
  const hint = document.createElement('span'); hint.className = 'hint';
  hint.textContent = 'A design passes only if it meets every one of these. Fixed by the project rules: overall length at most 300 mm, at most 100 mm above the deck and 50 mm below it, bridge width 50 to 75 mm.';
  const two = div('two', 'limitsTwo'); ['FS', 'deflLimit', 'minOverlap', 'width'].forEach(id => two.appendChild(row(id)));
  put(RU, hint, two);
  // 5 · Sticks and material
  const sticks = div('', 'stickBox'); sub(sticks, 'Sticks (doubling up)'); moveAll(inn('stickGrp'), sticks); ST.appendChild(sticks);
  sub(ST, 'Material');
  const mat = div('two', 'matTwo'); ['E', 'rho', 'sigT', 'sigC', 'bS', 'hS'].forEach(id => mat.appendChild(row(id))); ST.appendChild(mat);
  // BPD-48 (#215 step 8c-2; UI-W24 place 3, ART-W15): the model-values note, plain text right under the Material boxes, always shown
  // (not a hint: ☰ › Show help text off doesn't hide it), not focusable, muted UI type (.smut). The words are UI-W24's, exactly.
  const MODEL_NOTE = "Balsa model values. Changing them doesn't make the results a real design.";
  const note = document.createElement('p'); note.className = 'smut matnote'; note.id = 'matNote'; note.textContent = MODEL_NOTE; ST.appendChild(note);
  const oldTwo = loadIn.querySelector(':scope > .two'); if (oldTwo && !oldTwo.children.length) oldTwo.remove();
  moveAll(loadIn, ST);
  ['g-design', 'g-geom', 'supGrp', 'diagGrp', 'vertGrp', 'stickGrp', 'loadGrp'].forEach(id => $(id).remove());
})();
const COURSE = { mat: Object.assign({}, C.DEFAULT_MAT), load: { mBook1: 1.5, mBook2: 1.0, g: TrussFormats.G_STD, nTruss: 2 }, opts: { deflLimit: 2.0, width: 60, crossTies: true, minOverlap: 5, tieJoint: 'ontop' } };
// NEVER rename this key: everyone's saved work lives under it. When the saved format changes, convert old data on load instead.
const KEY = 'se310-truss-v5';
const APP_VER = 35;   // bumped whenever the solver or the saved data changes
// the product name shown in the tab and the classic header comes from ONE string, BuildDoc.PRODUCT_NAME (TE-B-280)
document.title = BuildDoc.PRODUCT_NAME; { const an = document.getElementById('appName'); if (an) an.textContent = BuildDoc.PRODUCT_NAME; }
const APP_RELEASE = '1.0.0-beta.2';   // SemVer pre-release (board TE-B-017); a version only, never the product name (TE-B-246: the product is 'balsaPixel: Truss Explorer'); written into every file the app saves (main is the stable v6x line)

// The starter bridge fits the 300 mm envelope measured on the outer faces (#185, Brian 2026-10-28): 48.4 mm on each desk
// gives 296.8 mm between end joints and 299.98 mm outside (half a stick, 1.59 mm, shorter at each end than v61's 300 mm).
const DEFAULT = {
  name: 'Design A', autoName: null, family: 'grid', height: 70, panels: 4, ratio: 1, sideAngle: 90, sideLean: 'in',
  overall: 296.8, bookLen: 242, loads: null, bookWidth: 209, bookThick: 32, approachDiag: 'P', edgeVert: true, deskVert: true, deskMode: 'length', deskPanels: 1,
  bottom: 'flat', curve: -30, deskEnds: 'truss', supportMode: 'all', topShape: 'flat', topEnd: 0, botEnd: 0, edgeBear: false, showDims: true, showGhosts: true, bookContact: 'rigid', claw: 'off', brace: 'off', tableThick: 30, braceDepth: 20, fricK: 2, fricMu: 0.4, supportOffset: 0, overlap: 48.4, sticks: {}, groupBy: 'none',
  pattern: 'pratt', diagLeft: ['P', 'P'], diagMiddle: 'X', vertPreset: 'all', vertLeft: [true, true],
  mat: Object.assign({}, COURSE.mat), load: Object.assign({}, COURSE.load), opts: Object.assign({}, COURSE.opts),
  showIds: true, showElems: false, showDef: true, defScale: 20, wide: false, openMap: {}, tab: 'trade',
  history: [], baseline: 0,
};
// Everything that comes from outside this page (an opened file, or data an earlier visit stored) is cleaned before
// the app uses it: text can never become markup, and keys that would reach an object's prototype are dropped.
// Typed arrays and BigInts (large-search checkpoints) pass through unchanged.
const { cleanData, cleanRows } = TrussFormats;   // the import boundary lives in formats.js with the file formats (#149)
let S = JSON.parse(JSON.stringify(DEFAULT));
var FIRST_VISIT = true;
try { const saved = cleanData(JSON.parse(localStorage.getItem(KEY) || 'null')); if (saved && saved.panels) { S = Object.assign(S, saved); FIRST_VISIT = false; } } catch (e) {}
// RMA-51 (#624): the saved fields the code reads as an object or a list and that break the page when saved as another kind
// (a damaged or hand-edited save, or one from a later version): [kind, null allowed]. 'object' is a plain object, not a list.
// A wrong kind gets DEFAULT's value (a copy), or is dropped when DEFAULT has none, so the code that fills it in does so.
// A right-kind value passes as it is; what is inside it is not checked here (#560 and update() do the numbers).
const SAVED_KINDS = { openMap: ['object'], mat: ['object'], diagLeft: ['array'], vertLeft: ['array'], loads: ['array', true],
  keys: ['object'], hideG: ['object'], swVals: ['object'], load: ['object'], opts: ['object'], d3: ['object'] };
function savedKinds(s) {
  Object.keys(SAVED_KINDS).forEach(k => {
    if (!(k in s)) return;
    const [kind, nullOk] = SAVED_KINDS[k], v = s[k];
    if (v === null ? nullOk : kind === 'array' ? Array.isArray(v) : typeof v === 'object' && !Array.isArray(v)) return;
    if (k in DEFAULT) s[k] = JSON.parse(JSON.stringify(DEFAULT[k])); else delete s[k];
  });
}
savedKinds(S);
// SEC-020, SEC-021: the values inside a save (or a bridge kept in this browser, setBridge) follow the rules of a file's bridge: a number is a
// number, a pick list holds one of its choices, a load has its numbers. What fails gets DEFAULT's value, so the page always starts.
function savedValues(s) {
  // RMA-101 (UI-I10): a number the save doesn't have gets DEFAULT's value, as in setBridge. Only tieJoint waits: an older save may keep it in doc (below).
  const { tieJoint, ...opts } = DEFAULT.opts;
  s.mat = Object.assign({}, DEFAULT.mat, s.mat); s.load = Object.assign({}, DEFAULT.load, s.load); s.opts = Object.assign({}, opts, s.opts);
  const bad = TrussFormats.badBridge(s);
  TrussFormats.fixBridge(s);
  standardValues(bad, s);
  if (!TrussFormats.numVal(s.panels)) s.panels = DEFAULT.panels;
}
// gives s DEFAULT's value for each field these warnings name (formats.js); d3 isn't in DEFAULT: 80-view3d.js fills it in
function standardValues(codes, s) {
  codes.forEach(c => {
    const m = /^bad-(?:number|value):bridge\.(\w+)(?:\.(\w+))?$/.exec(c); if (!m || m[1] === 'loads' || m[1] === 'panels' || !(m[1] in DEFAULT)) return;
    if (!m[2]) s[m[1]] = DEFAULT[m[1]];
    else if (s[m[1]] && m[2] in DEFAULT[m[1]]) s[m[1]][m[2]] = DEFAULT[m[1]][m[2]];
  });
}
savedValues(S);
// BPD-108 (UI-S6): the Required-wood chart is gone. A page that was left on it opens on the trade-off chart, in the form it had (2D or 3D).
if (S.tab === 'curve') S.tab = S.tradeDim === 'c3' ? 'c3' : 'trade';
// BPD-57 (#767, UI-C10): has the person picked a Group by? 1 = yes, keep it; 0 = no, the charts work out a start (groupStart, 70-charts.js).
// It sits in S.c3, the charts' own saved settings, because that is already saved in this browser and never in a bridge code or file (UI_ONLY,
// 50-files.js). A save from before this change has no flag: there 'none' was only the default, so it counts as not picked, and any other
// choice as picked.
if (!S.c3 || typeof S.c3 !== 'object' || Array.isArray(S.c3)) S.c3 = {};
if (S.c3.groupPicked == null) S.c3.groupPicked = (S.groupBy || 'none') === 'none' ? 0 : 1;
if (FIRST_VISIT) S.name = S.autoName = TrussNames.make(S);   // a new design gets a generated name, e.g. "Maple Pratt k3f9" (#27); it can be renamed
if (!S.migOv5) { if (S.opts && +S.opts.minOverlap === 20) S.opts.minOverlap = 5; S.migOv5 = true; }
// v61: the envelope is checked on the built bridge's outer faces (#133), and how the ties are joined belongs to the bridge
S.opts = Object.assign({ tieJoint: (S.doc && S.doc.tieJoint) || 'ontop' }, S.opts || {});
delete S.opts.envMeasure;   // v61: the envelope is always measured on the outer faces
// the options every 2D analysis gets: the bridge's own, plus the tilt (3D only) and whether ties sit on the top chords
// BPD-36 part 1b (TE-B-1284): anaOpts, syncArrays and design take an optional settings object (default S), so a chart dot's
// preview can be built from a copy (rowSettings / designFor, 60-sweep.js) without touching S. With no argument nothing changes.
function anaOpts(extra, s = S) {
  const o = Object.assign({}, s.opts, extra || {});
  if (o.tilt == null) o.tilt = s.anaMode === '3d' ? (+s.d3.tilt || 0) : 0;
  o.tiesOnTop = (s.anaMode === '3d' || !!o.crossTies) && o.tieJoint !== 'between';
  return o;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

let tr = null, res = null, hlElem = -1;
const hasApp = () => (tr ? tr.deskPanels : S.deskPanels) > 0;

// ---------- state helpers
function half() { return Math.floor(S.panels / 2); }
function syncArrays(s = S) {
  const h = Math.floor(s.panels / 2);
  if (s.pattern !== 'custom') s.diagLeft = C.patternLeft(s.pattern, h);
  while (s.diagLeft.length < h) s.diagLeft.push('P');
  s.diagLeft.length = h;
  if (s.vertPreset === 'all') s.vertLeft = Array(h).fill(true);
  else if (s.vertPreset === 'none') s.vertLeft = Array(h).fill(false);
  else if (s.vertPreset === 'alt') s.vertLeft = Array.from({ length: h }, (_, k) => k % 2 === 1);
  while (s.vertLeft.length < h) s.vertLeft.push(true);
  s.vertLeft.length = h;
  if (s.vertPreset === 'all') { s.edgeVert = true; s.deskVert = true; } else if (s.vertPreset === 'none') { s.edgeVert = false; s.deskVert = false; }
}
function design(over, s = S) {
  return Object.assign({ family: s.family, span: 200, overall: +s.overall, height: +s.height, panels: +s.panels, ratio: +s.ratio,
    diagLeft: s.diagLeft.slice(), diagMiddle: s.diagMiddle, vertLeft: s.vertLeft.slice(), approachDiag: s.approachDiag, edgeVert: s.edgeVert, deskVert: s.deskVert,
    deskMode: s.deskMode, deskPanels: +s.deskPanels, overlap: +s.overlap, bottom: s.bottom, curve: +s.curve, deskEnds: s.deskEnds, supportMode: s.supportMode, topShape: s.topShape, topEnd: +s.topEnd, botEnd: +s.botEnd, edgeBear: !!s.edgeBear, bookContact: s.bookContact, claw: s.claw === 'on', brace: s.brace === 'on', tableThick: +s.tableThick, braceDepth: +s.braceDepth, fricK: +s.fricK, fricMu: +s.fricMu, supportOffset: +s.supportOffset, sticks: s.sticks,
    sideAngle: +s.sideAngle, sideLean: s.sideLean, deck: 'top', bookLen: +s.bookLen, loads: s.loads ? s.loads.map(L => Object.assign({}, L)) : null }, over || {});
}
const PNAME = { pratt: 'Pratt', howe: 'Howe', altP: 'Alt ↘↗', altH: 'Alt ↗↘', x: 'X', warren: 'Warren', custom: 'Custom' };
function summaryOf(p) {
  const fam = p.family === 'warren' ? 'Warren' : PNAME[p.pattern] || 'Custom';
  let s = `${fam} · ${p.panels} panels · h ${(+p.height).toFixed(+p.height % 1 ? 1 : 0)}`;
  if (p.topShape && p.topShape !== 'flat') s += ` · ${p.topShape} top Δh ${(+p.topEnd).toFixed(+p.topEnd % 1 ? 1 : 0)}`;
  if (+p.botEnd) s += ` · Δp ${(+p.botEnd).toFixed(+p.botEnd % 1 ? 1 : 0)}`;
  if (p.curve) s += ` · ${p.bottom || 'parabola'} ${p.curve < 0 ? 'sag' : 'arch'} ${Math.abs(+p.curve).toFixed(0)}`;
  if (p.overall) s += ` · L ${(+p.overall).toFixed(0)}`;
  if (p.supportOffset > 0) s += ` · support ${(+p.supportOffset).toFixed(0)} mm back`;
  if (Math.abs(p.ratio - 1) > 1e-6) s += ` · taper ${(+p.ratio).toFixed(2)}`;
  if (p.family !== 'warren' && p.sideAngle < 89.9) s += ` · side ${(+p.sideAngle).toFixed(0)}°`;
  if (p.family !== 'warren' && p.vert === 'none') s += ' · no verticals';
  return s;
}
// smallest and largest of a list by a loop: Math.min(...list) overflows the call stack past about 125,000 values,
// which a big sweep has (TE-B-379; the same rule as sweepstore's range, #223). Empty gives Infinity / -Infinity, as Math.min() does.
function minOf(a) { let m = Infinity; for (let i = 0; i < a.length; i++) if (a[i] < m) m = a[i]; return m; }
function maxOf(a) { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }
