// ===== Truss formats: every file the Explorer saves or opens, by name and version (#149) =====
// The spec is docs/formats.md. This module is the ONE place that knows the formats:
//   open(text)    parse -> clean -> detect -> upgrade -> check, for anything that comes from outside the page
//   detect(doc)   which format and version a parsed object is
//   upgrade(doc)  a copy brought up to the current version, one step at a time (v1 -> v2 -> ...)
//   check(doc)    errors (the file can't be used) and warnings (it can, with gaps)
//   cleanData, cleanRows: the import boundary (text can never become markup; prototype keys dropped; row numbers are numbers)
// No DOM, no app state: Node tests load it directly, and build.py inlines it into the page before app.js.
// Rules: never delete an upgrade step; never rename a stored key; a newer file than we know opens with a warning.
(function (root) {
'use strict';

// ---------- the import boundary (moved here from app.js, unchanged)
const CTRL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;
const SAFE_CH = { '<': '‹', '>': '›', '"': '”', "'": '’', '`': 'ˋ' };
// key names no file or saved data may set: the ones that reach an object's prototype, and the ones JavaScript calls by itself to turn
// an object into text or a number (SEC-021)
const BAD_KEYS = Object.freeze(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON']);
const BAD_KEY = k => BAD_KEYS.includes(k);
function cleanData(x, depth) {
  depth = depth || 0;
  // text from outside is one line of plain text: control characters (line breaks, tabs ...) become spaces
  if (typeof x === 'string') return (x.length > 2000 ? x.slice(0, 2000) : x).replace(CTRL, ' ').replace(/[<>"'`]/g, c => SAFE_CH[c]);
  if (x === null || typeof x !== 'object') return x;
  if (depth > 40) return null;   // fail closed: anything nested deeper than any real file is dropped, never passed through (White Hat review, #248)
  if (ArrayBuffer.isView(x) || x instanceof ArrayBuffer) return x;
  if (Array.isArray(x)) return x.map(v => cleanData(v, depth + 1));
  const o = {}; Object.keys(x).forEach(k => { if (BAD_KEY(k)) return; o[cleanData(k, depth + 1)] = cleanData(x[k], depth + 1); });
  return o;
}
// a sweep row from a file: the numbers the tables and charts read must be numbers
const ROW_NUM = ['wood', 'capKg', 'util', 'D', 'overall', 'side', 'mass', 'height', 'panels', 'members'];
const ROW_OPT = ['curve', 'supportOffset', 'ratio', 'overlap', 'topEnd', 'botEnd', 'tilt3', 'width3'];
// every field of a row is one plain value (a number, text, true / false or empty): a list or an object is dropped from the row,
// and a row that loses one of ROW_NUM that way is left out like any other incomplete row (SEC-019)
const flatRow = r => { if (r && typeof r === 'object') for (const k in r) if (r[k] !== null && typeof r[k] === 'object') delete r[k]; return r; };
function cleanRows(rows) {
  return (Array.isArray(rows) ? rows : []).map(flatRow).filter(r => r && typeof r === 'object' && ROW_NUM.every(k => r[k] !== '' && r[k] != null && Number.isFinite(+r[k])))
    .map(r => { ROW_NUM.forEach(k => { r[k] = +r[k]; }); ROW_OPT.forEach(k => { if (r[k] != null && r[k] !== '' && Number.isFinite(+r[k])) r[k] = +r[k]; }); return r; });
}

// ---------- the formats
// names: every name this kind has ever been written under (first = the one written today). current: the version written today.
const KINDS = {
  // a bridge (truss) file is saved as .truss since 1.0.0-alpha (Brian, TE-B-256); .bridge.json files keep opening forever (rule 4i).
  // The extension never decides what a file is: detect() reads its 'format' field.
  bridge:   { names: ['se310-truss-bridge', 'truss-explorer-bridge'], current: 2, ext: '.truss', also: ['.bridge.json'] },
  sweep:    { names: ['se310-truss-sweep', 'truss-explorer-sweep'], current: 2, ext: '.sweep.json' },
  material: { names: ['truss-explorer-material'], current: 1, ext: '.material.json', draft: true },
  theme:    { names: ['truss-explorer-theme'], current: 1, ext: '.theme.json', draft: true },
  // the compact binary sweep (docs/math/sweep-file-format.md, #179): this is its header's name and schema version.
  // The magic line inside the gzip is the binary layout version, checked by the bytes reader, which refuses one it doesn't know.
  tsweep:   { names: ['truss-explorer-tsweep'], current: 1, ext: '.tsweep', binary: true },   // in the app since #179: toTsweep and openBytes below
};
const NAME_TO_KIND = {}; Object.keys(KINDS).forEach(k => KINDS[k].names.forEach(n => { NAME_TO_KIND[n] = k; }));

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
// autoName (#256): only ever a generated name '<Word> <Type> <code>' (src/names.js), never free text, because the public
// database shows it as the title. The same pattern as TrussNames.looksGenerated, kept here so formats.js stands alone.
const AUTO_NAME = /^[A-Z][a-z]{1,15} [A-Za-z]{2,15} [0-9bcdfghjkmnpqrstvwxyz]{4}$/;
const okAutoName = x => typeof x === 'string' && AUTO_NAME.test(x);
const num = x => x !== '' && x != null && Number.isFinite(+x);
// a number, or text that is one: never blank text (+' ' is 0) or an array or object (num() lets [4] through)
const numVal = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && num(x);
// #222 sweep: a sweep's embedded bridge (what 'Also load its bridge and sweep settings' applies) with a panels that isn't a finite
// number. One rule for both sweep doors: check() for a .sweep.json (RMA-39) and openBytes() for a .tsweep header (RMA-42).
const badSweepPanels = b => isObj(b) && 'panels' in b && !numVal(b.panels);
// SEC-017: the number fields inside a bridge's mat, load, opts and d3, one list for every door (a bridge file, a .sweep.json's bridge
// and a .tsweep's). Text that is a plain number becomes that number; anything else present that isn't a finite number is left out,
// so the app's own value stays, with the warning 'bad-number:bridge.<group>.<key>'. Only the type is checked: the range is limits.js's.
const BRIDGE_NUM = Object.freeze({ mat: ['b', 'h', 'E', 'sigT', 'sigC', 'rho', 'FS', 'K'], load: ['mBook1', 'mBook2', 'g', 'nTruss'],
  opts: ['deflLimit', 'width', 'minOverlap', 'tilt'], d3: ['tilt', 'sec', 'imperf.alpha', 'imperf.beta', 'imperf.dir'] });
// SEC-021: a bridge's own number fields, the same rule and the same warning ('bad-number:bridge.<key>'). panels keeps its own rule (#222).
const BRIDGE_TOP_NUM = Object.freeze(['height', 'ratio', 'sideAngle', 'overall', 'bookLen', 'bookWidth', 'bookThick', 'deskPanels', 'curve', 'topEnd', 'botEnd',
  'tableThick', 'braceDepth', 'fricK', 'fricMu', 'supportOffset', 'overlap']);
// calls fn(object, key, path) for each listed field the bridge has; a group that isn't an object is check()'s 'not-an-object'
function eachBridgeNum(b, fn) {
  if (!isObj(b)) return;
  BRIDGE_TOP_NUM.forEach(k => { if (k in b) fn(b, k, 'bridge.' + k); });
  Object.keys(BRIDGE_NUM).forEach(g => { if (isObj(b[g])) BRIDGE_NUM[g].forEach(f => {
    const p = f.split('.'), o = p.length === 2 ? b[g][p[0]] : b[g], k = p[p.length - 1];
    if (isObj(o) && k in o) fn(o, k, `bridge.${g}.${f}`);
  }); });
}
// SEC-017: a bridge's parts, and the sweep choices (swSel) a bridge or a sweep's settings carry, are objects or are left out, at every
// door, so nothing is spread or read from text, a number, a list or null. The warning 'not-an-object:<path>' names each one.
// Only a part that is there counts: one an old file never had gives no warning.
const BRIDGE_PARTS = Object.freeze(['mat', 'load', 'opts', 'd3', 'doc']);
const SEL_PARTS = Object.freeze(['panels', 'patterns', 'verts', 'claw', 'brace', 'loadShape', 'stickGroups', 'brace3', 'choice']);
// calls fn(object, key, path) for each such part that is present and not an object; doc: a bridge or sweep document
function eachBadPart(doc, fn) {
  const look = (o, k, path) => { if (k in o && !isObj(o[k])) fn(o, k, path + '.' + k); };
  const sel = (o, path) => { look(o, 'swSel', path); if (isObj(o.swSel)) SEL_PARTS.forEach(k => look(o.swSel, k, path + '.swSel')); };
  if (isObj(doc.bridge)) { BRIDGE_PARTS.forEach(k => look(doc.bridge, k, 'bridge')); sel(doc.bridge, 'bridge'); }
  if (isObj(doc.settings)) sel(doc.settings, 'settings');
}
const badParts = doc => { const out = []; eachBadPart(doc, (o, k, path) => out.push('not-an-object:' + path)); return out; };
// changes the document itself, like fixBridgeNums
const dropBadParts = doc => eachBadPart(doc, (o, k) => { delete o[k]; });
const badBridgeNums = b => { const out = []; eachBridgeNum(b, (o, k, path) => { if (!numVal(o[k])) out.push('bad-number:' + path); }); return out; };
// changes b itself, so a caller passes a copy when the original must stay as saved
const fixBridgeNums = b => eachBridgeNum(b, (o, k) => { if (numVal(o[k])) o[k] = +o[k]; else delete o[k]; });
// SEC-021: a bridge's pick lists, with every choice the app has ever written. Any other value is left out ('bad-value:bridge.<key>').
// tests/formats.test.js holds these lists against the buttons in ui.html, so a new button can't be forgotten here.
const CHORDS = Object.freeze(['flat', 'parabola', 'arc', 'catenary']), DIAGS = Object.freeze(['P', 'H', 'X', 'N']), ON_OFF = Object.freeze(['off', 'on']);
const BRIDGE_CHOICE = Object.freeze({ family: ['grid', 'warren'], pattern: ['pratt', 'howe', 'altP', 'altH', 'x', 'custom'], vertPreset: ['all', 'none', 'alt', 'custom'],
  topShape: CHORDS, bottom: CHORDS, sideLean: ['in', 'out'], deskMode: ['match', 'length'], deskEnds: ['truss', 'noEndPost', 'feet'], bookContact: ['rigid', 'spread'],
  supportMode: ['all', 'one'], claw: ON_OFF, brace: ON_OFF, approachDiag: DIAGS, diagMiddle: DIAGS });
const badChoices = b => Object.keys(BRIDGE_CHOICE).filter(k => k in b && !BRIDGE_CHOICE[k].includes(b[k]));
// SEC-020: the loads on the deck (30-drawing.js). A point has x and w; the others have a, b and w. An entry without a finite number in
// each of those, or of a type the app doesn't have, is left out; a list with none left is null, which means the books.
const LOAD_NUM = Object.freeze({ point: ['x', 'w'], uniform: ['a', 'b', 'w'], partial: ['a', 'b', 'w'], ramp: ['a', 'b', 'w'] });
const loadNums = L => isObj(L) ? (L.type == null ? LOAD_NUM.uniform : typeof L.type === 'string' && Object.keys(LOAD_NUM).includes(L.type) ? LOAD_NUM[L.type] : null) : null;
const okLoad = L => { const ks = loadNums(L); return !!ks && ks.every(k => numVal(L[k])); };
// a good list comes back as it is, the same object; anything else as a new list or null
function cleanLoads(l) {
  if (!Array.isArray(l)) return null;
  if (l.length && l.every(L => okLoad(L) && loadNums(L).every(k => typeof L[k] === 'number'))) return l;
  const out = l.filter(okLoad).map(L => { const q = Object.assign({}, L); loadNums(L).forEach(k => { q[k] = +q[k]; }); return q; });
  return out.length ? out : null;
}
// SEC-020: gravity is always this one (Physics, TE-B-2067): no input sets it, and another value would change every result unseen
const G_STD = 9.81;
// the same rules for every door and for saved data (10-state.js): what is wrong with b, as warnings; fixBridge() then puts it right, on b itself
function badBridge(b) {
  if (!isObj(b)) return [];
  const out = badBridgeNums(b);
  badChoices(b).forEach(k => out.push('bad-value:bridge.' + k));
  if (b.loads != null && !(Array.isArray(b.loads) && b.loads.every(okLoad))) out.push('bad-value:bridge.loads');
  if (isObj(b.load) && numVal(b.load.g) && +b.load.g !== G_STD) out.push('fixed-value:bridge.load.g');
  return out;
}
function fixBridge(b) {
  if (!isObj(b)) return;
  fixBridgeNums(b);
  badChoices(b).forEach(k => { delete b[k]; });
  if ('loads' in b) b.loads = cleanLoads(b.loads);
  if (isObj(b.load) && 'g' in b.load) b.load.g = G_STD;
}
// SEC-011 (RMA-41): the free-text fields of a bridge or sweep file that the app puts in an input or a message (the file's
// name, its bridge's name, which becomes the design's name, and a sweep's message). A value there that is present and not
// text can't be shown safely, so check() warns 'not-text:<key>' and open() leaves that key out. null counts as absent.
// RMA-47: the header fields the page also turns into text (the file info line, Save's header) follow the same rule. They
// default to null (upgrade(), the .tsweep writer), so a value there that isn't text becomes null rather than being left out.
const NULL_TEXT_KEYS = { bridge: ['release', 'savedAt', 'model', 'bridgeCode'], sweep: ['release', 'savedAt', 'model', 'bridgeCode', 'mode'] };
const TEXT_KEYS = { bridge: ['name', 'bridge.name'].concat(NULL_TEXT_KEYS.bridge), sweep: ['name', 'message', 'bridge.name'].concat(NULL_TEXT_KEYS.sweep) };
// RMA-47 (TE-B-1291): solver is a number in the files the app saves (APP_VER) and in the .tsweep fingerprint, so it gets a type
// rule, not the text rule: text or a finite number passes; anything else present warns 'bad-value:solver' and becomes null.
const badSolver = d => isObj(d) && d.solver != null && typeof d.solver !== 'string' && !(typeof d.solver === 'number' && Number.isFinite(d.solver));
const notText = (doc, key) => { const p = key.split('.'), o = p.length === 2 ? (isObj(doc[p[0]]) ? doc[p[0]] : null) : doc, k = p[p.length - 1]; return !!o && o[k] != null && typeof o[k] !== 'string'; };

function detect(doc) {
  if (!isObj(doc)) return { kind: null, reason: 'not-an-object' };
  const name = typeof doc.format === 'string' ? doc.format : null;
  const kind = name && NAME_TO_KIND[name];
  if (!kind) return { kind: null, name, reason: 'unknown-format' };
  // a file with a format name but no version predates versioning: treat it as version 1
  const v = num(doc.version) && +doc.version >= 1 ? Math.floor(+doc.version) : 1;
  const cur = KINDS[kind].current;
  return { kind, name, version: v, current: cur, tooNew: v > cur };
}

// ---------- upgrade steps: UP[kind][n] turns version n into n + 1. Each one is pure and never removed.
// What's not knowable from an old file stays null rather than guessed (the app infers 2D/3D for old bridges itself).
function rulesFromBridge(b) {
  if (!isObj(b)) return null;
  const mat = isObj(b.mat) ? b.mat : {}, load = isObj(b.load) ? b.load : {}, opts = isObj(b.opts) ? b.opts : {};
  const r = {};
  if (num(mat.FS)) r.FS = +mat.FS;
  if (num(load.mBook1) && num(load.mBook2)) r.bookKg = +(+load.mBook1 + +load.mBook2).toFixed(3);
  if (num(opts.deflLimit)) r.deflLimit = +opts.deflLimit;
  if (num(opts.minOverlap)) r.minOverlap = +opts.minOverlap;
  if (num(opts.width)) r.width = +opts.width;
  return Object.keys(r).length ? r : null;
}
function headerV2(d, model, rules) {
  // the v2 header (fileInfo() in app.js). release/solver/bridgeCode were not recorded before v2.
  const out = Object.assign({}, d);
  if (!('app' in out)) out.app = 'SE 310 Truss Explorer';
  if (!('release' in out)) out.release = null;
  if (!('solver' in out)) out.solver = null;
  if (!('model' in out)) out.model = model;
  if (!('bridgeCode' in out)) out.bridgeCode = null;
  if (!('rules' in out)) out.rules = rules;
  out.version = 2;
  return out;
}
const UP = {
  bridge: {
    1: d => {
      const b = isObj(d.bridge) ? d.bridge : null;
      const model = b && (b.anaMode === '3d' ? '3D' : b.anaMode === '2d' ? '2D' : null);
      const out = headerV2(d, model, rulesFromBridge(b));
      if (b) out.bridge = Object.assign({}, b);   // anaMode left out on purpose when the file didn't say (app.js infers it from the wood)
      return out;
    },
  },
  sweep: {
    1: d => {
      const ctx = isObj(d.ctx) ? d.ctx : {}, sheet = isObj(d.sheet) ? d.sheet : isObj(ctx.sheet) ? ctx.sheet : null;
      const model = sheet && /3D/.test(String(sheet.analysis)) ? '3D' : sheet && /2D/.test(String(sheet.analysis)) ? '2D' : null;
      const r = {};
      if (num(ctx.FS)) r.FS = +ctx.FS;
      if (num(ctx.bookKg)) r.bookKg = +(+ctx.bookKg).toFixed(3);
      if (num(ctx.defl)) r.deflLimit = +ctx.defl;
      if (num(ctx.minOv)) r.minOverlap = +ctx.minOv;
      const out = headerV2(d, model, Object.keys(r).length ? r : rulesFromBridge(d.bridge));
      if (sheet && !('sheet' in out)) out.sheet = sheet;   // early v1 files kept the summary sheet only inside ctx
      return out;
    },
  },
  material: {},
  theme: {},
  tsweep: {},
};

function upgrade(doc) {
  const det = detect(doc);
  if (!det.kind) return { doc, det, from: null, to: null, steps: [] };
  let d = JSON.parse(JSON.stringify(doc)), v = det.version; const steps = [];
  while (v < det.current) {
    const step = UP[det.kind][v];
    if (!step) throw new Error(`no upgrade from ${det.kind} version ${v}`);
    d = step(d); steps.push(`${v}->${v + 1}`); v++;
  }
  return { doc: d, det, from: det.version, to: Math.max(v, det.version), steps };
}

// ---------- material record (#150; Physics review on #178)
const BEHAVIOURS = ['brittle-wood', 'ductile-metal', 'polymer'];
const MAT_REQ = ['E', 'sigT', 'sigC', 'rho'], MAT_OPT = ['sigTult', 'sigCperp', 'sigPL'];
const pos = x => num(x) && +x > 0;
function checkMaterial(m, errors, warnings) {
  MAT_REQ.forEach(k => { if (!pos(m[k])) errors.push('bad-number:material.' + k); });
  MAT_OPT.forEach(k => { if (k in m && m[k] != null && !pos(m[k])) errors.push('bad-number:material.' + k); });
  if (!BEHAVIOURS.includes(m.behaviour)) errors.push('bad-value:material.behaviour');
  // sections are { b, h } (mm): square sticks today, rectangular ones later without a new version
  if (!Array.isArray(m.sizes) || !m.sizes.length || !m.sizes.every(z => isObj(z) && pos(z.b) && pos(z.h))) errors.push('bad-value:material.sizes');
  if ('estimated' in m && !(Array.isArray(m.estimated) && m.estimated.every(k => typeof k === 'string' && (MAT_REQ.includes(k) || MAT_OPT.includes(k))))) errors.push('bad-value:material.estimated');
  if ('sources' in m && !(isObj(m.sources) && Object.values(m.sources).every(v => typeof v === 'string'))) errors.push('bad-value:material.sources');
  if ('creep' in m && m.creep != null && !(isObj(m.creep) && pos(m.creep.factor))) errors.push('bad-value:material.creep');
  if ('joints' in m && !(isObj(m.joints) && Object.values(m.joints).every(meth => isObj(meth) && Object.values(meth).every(j => isObj(j)
      && ['tension', 'shear', 'slip'].every(k => !(k in j) || j[k] == null || (num(j[k]) && +j[k] >= 0)))))) errors.push('bad-value:material.joints');
  if ('variability' in m && m.variability != null) {
    const v = m.variability, nums = o => isObj(o) && Object.values(o).every(x => num(x) && +x >= 0);
    if (!isObj(v) || ('cov' in v && !nums(v.cov)) || ('low' in v && !nums(v.low)) || ('high' in v && !nums(v.high))) errors.push('bad-value:material.variability');
  }
  if (!m.source) warnings.push('no-source');
  if (m.behaviour === 'polymer' && !m.creep) warnings.push('polymer-without-creep');
}

// ---------- theme file (White Hat, board TE-B-014): a theme from outside the app is DATA ONLY.
// Tokens (colours, sizes, font names) and image file names; no CSS text, no script, no links out.
// Built-in themes listed in themes/index.json may point at a .css file because they arrive through a reviewed PR;
// formats.js never accepts one. A theme can't reach the verdict, force colours or results card (#197).
const THEME_KEYS = ['format', 'version', 'id', 'name', 'savedAt', 'tokens', 'images', 'fonts', 'notes'];
const TOKEN_NAME = /^[a-z][a-z0-9-]{0,39}$/;
// TE-B-374 (#265): a theme file may set only the shell's own tokens (the --te-* names in shell.css's Wireframe block, without the
// prefix) and never reuses a built-in theme's id. Meaning colours (comp, tens, zero, ok, bad) are not tokens, so they are refused (UI-A18).
const THEME_TOKENS = Object.freeze(['page', 'grid', 'panel', 'panel-peek', 'surface', 'surface-2', 'line', 'line-soft', 'ink', 'muted', 'strong', 'on-strong', 'ctl-bg', 'ctl-line', 'tab', 'focus', 'accent', 'accent-ink', 'hot', 'font-ui', 'font-head', 'font-mono']);
const BUILTIN_THEME_IDS = Object.freeze(['wireframe', 'og', 'blueprint', 'notebook-calc', 'notebook-calc-gen', 'notebook-calc-calc']);   // themes/index.json; the test keeps this list in step
const TOKEN_VALUE = /^(#[0-9a-fA-F]{3,8}|-?\d+(\.\d+)?(px|rem|em|%|deg)?|[A-Za-z][A-Za-z0-9 ,-]{0,59})$/;
// TE-B-388 (RMA-7, WH-T6): each token has ONE kind, and its value must match that kind (the general TOKEN_VALUE above stays as the first, hard check).
//   colour: #rgb, #rrggbb or #rrggbbaa only (no names, no rgb(): nothing to parse).  size: a number with px, em or nothing, 0 to 200.
//   font: a stack of 1 to 4 names separated by commas, EACH name from FONTS (no quotes or other characters).
// A value that is not a string, or does not match its kind, is DROPPED from the result with 'dropped:<token>', never cleaned or changed.
// A file whose tokens are all dropped gives 'empty-theme'. (Wireframe's own tokens fit these kinds; its rgba() values are written #rrggbbaa in a file.)
const THEME_KIND = Object.freeze({ page: 'colour', grid: 'colour', panel: 'colour', 'panel-peek': 'colour', surface: 'colour', 'surface-2': 'colour',
  line: 'colour', 'line-soft': 'colour', ink: 'colour', muted: 'colour', strong: 'colour', 'on-strong': 'colour', 'ctl-bg': 'colour', 'ctl-line': 'colour',
  tab: 'colour', focus: 'colour', accent: 'colour', 'accent-ink': 'colour', hot: 'colour', 'font-ui': 'font', 'font-head': 'font', 'font-mono': 'font' });
// the fonts themes/fonts hosts, the generic families, and the names Wireframe's own stacks use (shell.css)
const FONTS = Object.freeze(['Barlow Semi Condensed', 'Kalam', 'VT323', 'Barlow', 'IBM Plex Mono', 'Segoe UI', 'Arial Narrow', 'Menlo',
  'sans-serif', 'serif', 'monospace', 'system-ui', 'ui-monospace', 'cursive']);
function tokenFits(kind, v) {
  if (typeof v !== 'string') return false;
  if (kind === 'colour') return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v);
  if (kind === 'size') return /^\d{1,3}(\.\d{1,3})?(px|em)?$/.test(v) && +v.replace(/(px|em)$/, '') <= 200;
  if (kind === 'font') { const names = v.split(','); return names.length >= 1 && names.length <= 4 && names.every(n => FONTS.includes(n.replace(/^ /, ''))); }
  return false;
}
const IMAGE_FILE = /^[a-z0-9][a-z0-9_-]{0,39}\.(png|jpe?g|webp)$/;
function checkTheme(t, errors, warnings) {
  if (typeof t.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(t.id)) errors.push('bad-value:id');
  else if (BUILTIN_THEME_IDS.includes(t.id)) errors.push('bad-value:id');   // a file can't stand in for a built-in theme
  Object.keys(t).forEach(k => { if (!THEME_KEYS.includes(k)) errors.push('not-allowed:' + k); });   // css, js, script, html... are all refused
  if ('tokens' in t) {
    if (!isObj(t.tokens)) errors.push('bad-value:tokens');
    else {
      const keys = Object.keys(t.tokens); let kept = 0;
      keys.forEach(k => {
        const raw = t.tokens[k];
        if (!TOKEN_NAME.test(k) || !THEME_TOKENS.includes(k)) { errors.push('bad-token:' + k); return; }
        if (typeof raw !== 'string') { delete t.tokens[k]; warnings.push('dropped:' + k); return; }   // a list, number, object or null is never turned into text
        if (!TOKEN_VALUE.test(raw)) { errors.push('bad-token:' + k); return; }
        if (!tokenFits(THEME_KIND[k], raw)) { delete t.tokens[k]; warnings.push('dropped:' + k); return; }
        kept++;
      });
      if (keys.length && !kept && !errors.some(e => e.startsWith('bad-token:'))) warnings.push('empty-theme');
    }
  }
  if ('images' in t && !(isObj(t.images) && Object.values(t.images).every(f => typeof f === 'string' && IMAGE_FILE.test(f)))) errors.push('bad-value:images');   // no SVG: it can carry script
  if ('fonts' in t && !(Array.isArray(t.fonts) && t.fonts.every(f => typeof f === 'string' && /^[A-Za-z][A-Za-z0-9 -]{0,39}$/.test(f)))) errors.push('bad-value:fonts');   // names of fonts the site hosts, never URLs
}

// ---------- checks: errors mean the file can't be used; warnings mean it can, with gaps
// savedAs: the version the file was saved as, when doc has been upgraded (fields an old version never wrote aren't warned about)
function check(doc, savedAs) {
  const det = detect(doc), errors = [], warnings = [];
  if (!det.kind) { errors.push('not-truss-explorer'); return { ok: false, det, errors, warnings }; }
  if (det.tooNew) warnings.push('newer-version');
  if (det.kind === 'bridge') {
    if (!isObj(doc.bridge)) errors.push('no-bridge');
    else {
      const b = doc.bridge;
      // #222: a panels that isn't a finite number (text that isn't one, '', null, an array or an object) is refused: the app
      // can't clamp it and half-loads (syncArrays: 'Invalid array length'). An out-of-range or fractional number stays: the app clamps it.
      if ('panels' in b && !numVal(b.panels)) errors.push('bad-number:bridge.panels');
      else if (!('panels' in b) && (savedAs || det.version) >= 2) warnings.push('missing:bridge.panels');
      warnings.push(...badParts(doc), ...badBridge(b));
    }
  } else if (det.kind === 'sweep') {
    if (!Array.isArray(doc.rows)) errors.push('no-rows');
    if ('bridge' in doc && !isObj(doc.bridge)) warnings.push('not-an-object:bridge');
    // #222 sweep (RMA-39): the embedded bridge that 'Also load its bridge and sweep settings' applies. A panels that isn't a finite
    // number would half-load there as it did for a bridge file; the sweep's results stay usable, so it's a warning and open() drops the key.
    else if (badSweepPanels(doc.bridge)) warnings.push('bad-number:bridge.panels');
    warnings.push(...badParts(doc), ...badBridge(doc.bridge));
    if ('ctx' in doc && doc.ctx != null && !isObj(doc.ctx)) warnings.push('not-an-object:ctx');
  } else if (det.kind === 'material') {
    const m = isObj(doc.material) ? doc.material : null;
    if (!m) errors.push('no-material');
    else checkMaterial(m, errors, warnings);
  } else if (det.kind === 'theme') {
    checkTheme(doc, errors, warnings);
  } else if (det.kind === 'tsweep') {
    errors.push('binary-format');   // a .tsweep header is only valid inside its gzip, read by the bytes reader (#179)
  }
  if ((savedAs || det.version) >= 2 && (det.kind === 'bridge' || det.kind === 'sweep')) ['release', 'savedAt'].forEach(k => { if (doc[k] == null || doc[k] === '') warnings.push('missing:' + k); });   // absent or empty; any other non-text value is not-text only (RMA-47)
  if (TEXT_KEYS[det.kind]) TEXT_KEYS[det.kind].forEach(k => { if (notText(doc, k)) warnings.push('not-text:' + k); });
  if ((det.kind === 'bridge' || det.kind === 'sweep') && badSolver(doc)) warnings.push('bad-value:solver');
  if ((det.kind === 'bridge' || det.kind === 'sweep') && ((doc.autoName != null && !okAutoName(doc.autoName)) || (isObj(doc.bridge) && doc.bridge.autoName != null && !okAutoName(doc.bridge.autoName)))) warnings.push('bad-value:autoName');
  return { ok: errors.length === 0, det, errors, warnings };
}

// ---------- size limits for anything from outside, shared by every door (#296, White Hat's review of #274)
// fileBytes: the file itself, checked before it is read; unzipped: a .tsweep after gunzip; rows: sweep designs in either kind
// Set so that NO file that opens today is refused (rule 4i, the Dev Lead's review of #350): 512 MB is the longest text a
// browser can hold as one string (so a bigger .sweep.json never opened anyway) and the .tsweep unzip cap before #350;
// 8 million designs is more than 512 MB of .tsweep can hold (about 6.3 million). They stop a crafted file, not a real one.
// bridgeBytes: a bridge (truss) file is a few KB; nobody's saved bridge comes near 2 MB, so a bridge gets its own, much smaller
// cap (per file kind, #296). The name allows an early refusal before reading; the content decides after parsing.
// themeBytes, materialBytes: a theme or material file is a few hundred bytes of tokens or numbers (no images or fonts
// inside, only their names), so each gets 64 KB, checked after parsing by what the file IS (WH-I8; Black Hat, TE-B-374 (c)).
const LIMITS = Object.freeze({ fileBytes: 512 * 1024 * 1024, unzipped: 512 * 1024 * 1024, rows: 8000000, bridgeBytes: 2 * 1024 * 1024, themeBytes: 64 * 1024, materialBytes: 64 * 1024 });
// the per-kind caps: kind -> its LIMITS key (sweeps keep fileBytes and rows)
const KIND_BYTES = Object.freeze({ bridge: 'bridgeBytes', theme: 'themeBytes', material: 'materialBytes' });
// a file NAME that says bridge: refuse it before reading if it's over bridgeBytes
const BRIDGE_NAME = /\.(truss|bridge\.json)$/i;
// any other name over bridgeBytes (a bridge renamed .txt, say): before reading the whole file, look at its first PEEK_BYTES.
// Only a sweep is ever that big, and every sweep the app saves starts with its format name, or is a .tsweep (gzip: 1f 8b).
// If neither is in the head, it can't be a real sweep, so it's refused unread (White Hat's left-over on SEC-005, TE-B-343).
const PEEK_BYTES = 64 * 1024;
const SWEEP_HEAD = new RegExp('"format"\\s*:\\s*"(' + KINDS.sweep.names.join('|') + ')"');
// bytes: the first bytes of the file (Uint8Array). true = it may be a big sweep, so read it; false = refuse it unread
function headMayBeBig(bytes) {
  if (!bytes || !bytes.length) return false;
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) return true;   // gzip: a .tsweep; the bytes door caps it
  return SWEEP_HEAD.test(new TextDecoder().decode(bytes.subarray(0, PEEK_BYTES)));
}
// the size of text as UTF-8 bytes, what the file took on disk (#471: the per-kind caps count bytes, not characters, so a file
// of accents or emoji can't be several times its cap). No copy is made; a lone surrogate counts 3, as TextEncoder writes U+FFFD.
function utf8Bytes(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1; else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i++; }
    else n += 3;
  }
  return n;
}
// tests pass smaller limits through opts.limits; the app never does
const limitsOf = opts => Object.assign({}, LIMITS, opts && opts.limits);

// ---------- the one way in: text (or an already-parsed object) from a file -> a usable, current-version document
// returns { ok, kind, doc, from, to, tooNew, errors, warnings, rowsIn, rowsDropped }
function open(input, opts) {
  const L = limitsOf(opts);
  let raw = input;
  if (typeof input === 'string') { if (input.length > L.fileBytes) return { ok: false, errors: ['too-big'], warnings: [] }; try { raw = JSON.parse(input); } catch (e) { return { ok: false, errors: ['not-json'], warnings: [] }; } }
  // a bridge, theme or material file over its own cap is refused before the deep clean, whatever the file was called (the content decides)
  // in bytes (#471); a UTF-16 unit is at most 3 bytes, so text under a third of the smallest cap can't be over it and isn't counted
  if (typeof input === 'string' && input.length * 3 > Math.min(L.bridgeBytes, L.themeBytes, L.materialBytes) && isObj(raw)) {
    let k = null; try { k = detect(raw).kind; } catch (e) {}
    if (KIND_BYTES[k] && input.length * 3 > L[KIND_BYTES[k]] && utf8Bytes(input) > L[KIND_BYTES[k]]) return { ok: false, kind: k, errors: ['too-big'], warnings: [] };
  }
  const clean = cleanData(raw);
  const det = detect(clean);
  if (!det.kind) return { ok: false, det, errors: [isObj(clean) ? 'not-truss-explorer' : 'not-an-object'], warnings: [] };
  // an old file whose upgrade step can't read it (a value with no text form where the step reads text) is an error result, not a throw (RMA-44)
  let up; try { up = upgrade(clean); } catch (e) { return { ok: false, kind: det.kind, errors: ['cannot-upgrade'], warnings: [] }; }
  const c = check(up.doc, up.from);
  const res = { ok: c.ok, kind: det.kind, doc: up.doc, from: up.from, to: up.to, steps: up.steps, tooNew: det.tooNew, errors: c.errors, warnings: c.warnings };
  if (det.kind === 'sweep' && Array.isArray(up.doc.rows) && up.doc.rows.length > L.rows) return { ok: false, kind: det.kind, errors: ['too-many-rows'], warnings: [] };
  // a wrong autoName is dropped, never shown as a title (#256)
  if (up.doc.autoName != null && !okAutoName(up.doc.autoName)) delete up.doc.autoName;
  if (isObj(up.doc.bridge) && up.doc.bridge.autoName != null && !okAutoName(up.doc.bridge.autoName)) delete up.doc.bridge.autoName;
  // a sweep's bad bridge.panels is left out, so its setup applies with the panels already on screen (#222 sweep, RMA-39)
  if (det.kind === 'sweep' && c.warnings.includes('bad-number:bridge.panels')) delete up.doc.bridge.panels;
  if (det.kind === 'bridge' || det.kind === 'sweep') { dropBadParts(up.doc); fixBridge(up.doc.bridge); }   // SEC-017, SEC-020, SEC-021: check() above has already named each one left out
  // a name or message that isn't text is left out, so nothing that can't be shown reaches the page (SEC-011, RMA-41)
  // a header field that isn't text becomes null, the value it has when a file never recorded it (RMA-47)
  if (TEXT_KEYS[det.kind]) TEXT_KEYS[det.kind].forEach(k => { if (c.warnings.includes('not-text:' + k)) { if (NULL_TEXT_KEYS[det.kind].includes(k)) up.doc[k] = null; else { const p = k.split('.'); delete (p.length === 2 ? up.doc[p[0]] : up.doc)[p[p.length - 1]]; } } });
  if (c.warnings.includes('bad-value:solver')) up.doc.solver = null;
  if (det.kind === 'sweep' && Array.isArray(up.doc.rows)) {
    res.rowsIn = up.doc.rows.length; up.doc.rows = cleanRows(up.doc.rows); res.rowsDropped = res.rowsIn - up.doc.rows.length;
    if (!up.doc.rows.length) { res.ok = false; res.errors.push('no-usable-rows'); }
  }
  return res;
}

// ---------- material files (#150): SI on disk; the solver's mat object uses kg/mm³ for density
// (rho 160 kg/m³ in a file = 1.6e-7 kg/mm³ in app.js S.mat)
const KG_M3_TO_KG_MM3 = 1e-9;
// i: which of the material's sections (default the first)
function materialToMat(m, i) {
  const z = m.sizes[num(i) ? +i : 0] || m.sizes[0];
  return { b: +z.b, h: +z.h, E: +m.E, sigT: +m.sigT, sigC: +m.sigC, rho: +m.rho * KG_M3_TO_KG_MM3 };
}

// ---------- the compact binary sweep (.tsweep, #179; spec docs/math/sweep-file-format.md and docs/formats.md)
// The codec follows Math's reference (docs/math/reference/tsweep.js): gzip, a magic line, one line of JSON header,
// then 8-byte-aligned columns. toTsweep(sweepDoc) makes the bytes from the same object a .sweep.json holds;
// openBytes(bytes) is the bytes door and gives back what open() gives for a .sweep.json, so the app opens both the same way.
const TS_MAGIC = 'TRUSS-EXPLORER-SWEEP 1\n', TS_FORMAT = 'truss-explorer-tsweep', TS_MAX = 512 * 1024 * 1024;
const TS_F = { stable: 1, envOK: 2, edgeOK: 4, slipOK: 8, tableOK: 16 };
// a sweep row's results (makeRow in src/app/60-sweep.js). Every other key of a row is an input and becomes a grid dimension.
const TS_STD = { wood: 'wood', util: 'use', D: 'defl', overlap: 'overlap' };   // row key -> the spec's column
const TS_OUT = ['wood', 'util', 'D', 'overlap', 'swOv', 'supportOffset', 'edgeOK', 'overall', 'bottom', 'members', 'mass', 'capKg', 'side', 'passes', 'slipOK', 'envOK', 'topShape', 'topEnd', 'botEnd', 'refined'];
const TS_SKIP = ['idx'];   // the live Large search's own candidate number: meaningless once saved
const utf8 = s => new TextEncoder().encode(s);

// canonical JSON: sorted keys, no spaces; the same object always gives the same text (for the fingerprint)
function canon(v) {
  if (v === null || typeof v !== 'object') { if (typeof v === 'number' && !Number.isFinite(v)) return 'null'; return v === undefined ? 'null' : JSON.stringify(v); }
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
// SHA-256: the browser's own when it has one (crypto.subtle needs a secure page), else this small plain version
const SHA_K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
function sha256plain(bytes) {
  const n = bytes.length, len = ((n + 9 + 63) >> 6) << 6, m = new Uint8Array(len); m.set(bytes); m[n] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(len - 8, Math.floor(n / 2 ** 29)); dv.setUint32(len - 4, (n * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Uint32Array(64);
  const rotr = (x, r) => (x >>> r) | (x << (32 - r));
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + 4 * i);
    for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = (W[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + W[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + W[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map(x => x.toString(16).padStart(8, '0')).join('');
}
async function sha256hex(bytes) {
  const sub = typeof crypto !== 'undefined' && crypto.subtle;
  if (sub) { try { const h = await sub.digest('SHA-256', bytes); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { /* fall through */ } }
  return sha256plain(bytes);
}
// the model fingerprint: solver + everything fixed that changes a result (never the swept inputs, never the rescalable rules)
function tsModel(h) { const r = isObj(h.rules) ? h.rules : {}; return { solver: h.solver, model: h.model, base: h.base, material: h.material, width: r.width, envelope: r.envelope }; }
async function tsFingerprint(h) { return 'sha256:' + await sha256hex(utf8(canon(tsModel(h)))); }

// design numbers: mixed radix over sweep.dims, last dimension changes fastest (as candAt does)
function tsRadix(dims) { const r = []; let m = 1n; for (let k = dims.length - 1; k >= 0; k--) { r[k] = m; m *= BigInt(dims[k].values.length); } return { r, total: m }; }
function putVarint(out, v) { do { let b = Number(v & 127n); v >>= 7n; if (v) b |= 128; out.push(b); } while (v); }
function getVarint(buf, pos) {
  let v = 0n, s = 0n, b;
  do { if (pos.i >= buf.length || s > 700n) throw new Error('damaged'); b = buf[pos.i++]; v |= BigInt(b & 127) << s; s += 7n; } while (b & 128);
  return v;
}
// gzip with the platform's own streams; unzipping stops past the cap (a few-kB gzip can expand to gigabytes)
async function gz(bytes, how, max) {
  const s = new Blob([bytes]).stream().pipeThrough(how === 'c' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  if (how === 'c') return new Uint8Array(await new Response(s).arrayBuffer());
  const parts = [], rd = s.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { await rd.cancel(); throw new Error('too-big'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out;
}
const hasGzip = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
// values written as 32-bit floats come back to 7 significant digits (0.8 stays 0.8 rather than 0.800000011920929)
const f32back = v => Number.isInteger(v) || !Number.isFinite(v) ? v : +v.toPrecision(7);

// what a sweep's results were judged by: the sweep's own ctx wins over the screen's rules saved in the header
function sweepRules(doc) {
  const r = Object.assign({}, isObj(doc.rules) ? doc.rules : {}), c = isObj(doc.ctx) ? doc.ctx : {};
  if (num(c.FS)) r.FS = +c.FS; if (num(c.bookKg)) r.bookKg = +(+c.bookKg).toFixed(3);
  if (num(c.defl)) r.deflLimit = +c.defl; if (num(c.minOv)) r.minOverlap = +c.minOv;
  return r;
}

// a sweep document (the object a .sweep.json holds) -> .tsweep bytes. Returns { bytes, rows, dupes }.
async function toTsweep(doc) {
  if (!hasGzip()) throw new Error('no-gzip');
  const all = Array.isArray(doc.rows) ? doc.rows : [], out = new Set(TS_OUT), skip = new Set(TS_SKIP);
  const keys = []; { const seen = new Set(); all.forEach(r => Object.keys(r).forEach(k => { if (!seen.has(k) && !BAD_KEY(k)) { seen.add(k); keys.push(k); } })); }
  // Some results can also be swept inputs (overlap, the top and bottom end offsets...): when two rows differ only in one of
  // those, it is promoted to a grid dimension and the grid is made again, so no design is mistaken for another.
  const promoted = new Set(), RESULTS_ONLY = ['wood', 'util', 'D'];
  let extra, inputs, dims, rad, total, rows, dupes;
  for (;;) {
    // results that aren't spec columns become the app's own columns ("x.<key>"; other readers skip them, spec "Versions and safety")
    extra = []; inputs = [];
    keys.forEach(k => {
      if (skip.has(k)) return;
      if (!out.has(k) || promoted.has(k)) { inputs.push(k); return; }
      if (TS_STD[k]) return;
      const vals = all.map(r => r[k]).filter(v => v != null);
      if (vals.every(v => typeof v === 'number')) extra.push({ key: k, type: 'f32' });
      else if (vals.every(v => typeof v === 'boolean')) extra.push({ key: k, type: 'bool' });
      else { const dict = new Map(); vals.forEach(v => { const c = canon(v); if (!dict.has(c)) dict.set(c, v); }); if (dict.size <= 255) extra.push({ key: k, type: 'code', dict }); else inputs.push(k); }
    });
    // the grid: every input with the values the rows use (numbers ascending)
    dims = inputs.map(key => { const s = new Map(); all.forEach(r => { const v = r[key] === undefined ? null : r[key]; s.set(canon(v), v); });
      let values = [...s.values()]; if (values.every(v => typeof v === 'number')) values.sort((a, b) => a - b); return { key, values }; });
    const pos = dims.map(d => new Map(d.values.map((v, i) => [canon(v), i]))); ({ r: rad, total } = tsRadix(dims));
    const seen = new Map(); rows = []; dupes = 0; let more = null;
    for (let order = 0; order < all.length && !more; order++) {
      const r = all[order]; let idx = 0n; dims.forEach((d, k) => { idx += BigInt(pos[k].get(canon(r[d.key] === undefined ? null : r[d.key]))) * rad[k]; });
      const first = seen.get(idx);
      if (!first) { seen.set(idx, r); rows.push({ idx, r, order }); continue; }
      const diff = keys.filter(k => out.has(k) && !promoted.has(k) && !RESULTS_ONLY.includes(k) && canon(r[k] === undefined ? null : r[k]) !== canon(first[k] === undefined ? null : first[k]));
      if (diff.length) more = diff; else dupes++;
    }
    if (!more) break;
    more.forEach(k => promoted.add(k));
  }
  rows.sort((a, b) => (a.idx < b.idx ? -1 : a.idx > b.idx ? 1 : 0));
  const n = rows.length, cols = [];
  const f32 = (name, get) => { const a = new Float32Array(n); rows.forEach((x, i) => { const v = get(x); a[i] = typeof v === 'number' ? v : NaN; }); cols.push({ name, type: 'f32', bytes: new Uint8Array(a.buffer) }); };
  const u8 = (name, get, more) => { const a = new Uint8Array(n); rows.forEach((x, i) => { a[i] = get(x) | 0; }); cols.push(Object.assign({ name, type: 'u8', bytes: a }, more)); };
  Object.keys(TS_STD).forEach(k => f32(TS_STD[k], x => x.r[k]));
  u8('flags', x => (Number.isFinite(x.r.wood) ? TS_F.stable : 0) | (x.r.envOK !== false ? TS_F.envOK : 0) | (x.r.edgeOK !== false ? TS_F.edgeOK : 0) | (x.r.slipOK !== false ? TS_F.slipOK : 0) | TS_F.tableOK);
  u8('gov', () => 0);   // not recorded by the app's sweep yet: 0 = unknown
  extra.forEach(e => {
    if (e.type === 'f32') f32('x.' + e.key, x => x.r[e.key]);
    else if (e.type === 'bool') u8('x.' + e.key, x => x.r[e.key] == null ? 0 : x.r[e.key] ? 2 : 1, { coded: 'bool' });   // 0 absent, 1 false, 2 true
    else { const codes = new Map([...e.dict.keys()].map((c, i) => [c, i + 1])); u8('x.' + e.key, x => x.r[e.key] == null ? 0 : codes.get(canon(x.r[e.key])), { coded: 'list', values: [...e.dict.values()] }); }   // 0 absent
  });
  f32('x.order', x => x.order);   // the order the rows were in, so they come back in it
  const iv = []; let prev = 0n; rows.forEach(x => { putVarint(iv, x.idx - prev); prev = x.idx; });
  cols.push({ name: 'idx', type: 'uvarint-delta', bytes: Uint8Array.from(iv) });
  let off = 0; const layout = cols.map(c => { const o = off; off = Math.ceil((off + c.bytes.length) / 8) * 8; const d = { name: c.name, type: c.type, offset: o, length: c.bytes.length }; if (c.coded) d.coded = c.coded; if (c.values) d.values = c.values; return d; });
  const payload = new Uint8Array(off); cols.forEach((c, i) => payload.set(c.bytes, layout[i].offset));
  // header: the shared v2 names; base and material for the fingerprint; the app's own sweep fields under "explorer"
  const bridge = isObj(doc.bridge) ? doc.bridge : {}, rules = sweepRules(doc);
  const base = {}; Object.keys(bridge).forEach(k => { if (!['mat', 'name', 'swOn', 'swVals', 'swSel', 'focus'].includes(k) && !inputs.includes(k)) base[k] = bridge[k]; });
  const material = isObj(bridge.mat) ? Object.assign({}, bridge.mat) : null; if (material) delete material.FS;   // FS is a rule, outside the fingerprint
  const fail = { strength: 0, deflection: 0, envelope: 0, edge: 0, slip: 0 }; let unstable = 0;
  rows.forEach(({ r }) => { if (!Number.isFinite(r.wood)) { unstable++; return; } if (r.util > 1) fail.strength++; if (num(rules.deflLimit) && r.D > rules.deflLimit) fail.deflection++; if (r.envOK === false) fail.envelope++; if (r.edgeOK === false) fail.edge++; if (r.slipOK === false) fail.slip++; });
  const h = { format: TS_FORMAT, version: KINDS.tsweep.current, app: doc.app || 'SE 310 Truss Explorer', release: doc.release == null ? null : doc.release, solver: doc.solver == null ? null : doc.solver,
    model: doc.model || null, savedAt: doc.savedAt || null, bridgeCode: doc.bridgeCode || null, name: doc.name || 'sweep',
    sweep: { dims, total: String(total), sampling: { method: 'rows', tested: n } }, base, material, rules, checks: [], stats: { tested: n, unstable, fail },
    explorer: { message: doc.message == null ? null : doc.message, ctx: doc.ctx == null ? null : doc.ctx, sheet: doc.sheet == null ? null : doc.sheet, mode: doc.mode == null ? null : doc.mode, settings: doc.settings == null ? null : doc.settings, bridge },
    rows: n, columns: layout };
  h.fingerprint = await tsFingerprint(h);
  h.payloadSha256 = await sha256hex(payload);
  let head = TS_MAGIC + JSON.stringify(h) + '\n'; const pad = (8 - utf8(head).length % 8) % 8; head = head.slice(0, -1) + ' '.repeat(pad) + '\n';
  const hb = utf8(head), file = new Uint8Array(hb.length + payload.length); file.set(hb); file.set(payload, hb.length);
  return { bytes: await gz(file, 'c'), rows: n, dupes };
}

const isTsweepBytes = b => b && b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;   // gzip; no JSON file starts with these bytes
// the bytes door (spec "Opening a file safely"): magic line, capped unzip, column bounds, hash and fingerprint, cleanData on the header.
// Returns what open() returns for a sweep (kind 'sweep', a version-2 sweep document), plus binary: 'tsweep'.
async function openBytes(input, opts) {
  const L = limitsOf(opts), max = Math.min((opts && opts.maxUnzipped) || L.unzipped, TS_MAX);
  const fail = e => ({ ok: false, errors: [e], warnings: [] });
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length > L.fileBytes) return fail('too-big');
  if (!isTsweepBytes(bytes)) return fail('not-tsweep');
  if (!hasGzip()) return fail('no-gzip');
  let all; try { all = await gz(bytes, 'd', max); } catch (e) { return fail(e && e.message === 'too-big' ? 'too-big' : 'not-tsweep'); }
  const nl1 = all.indexOf(10); if (nl1 < 0 || nl1 > 64) return fail('not-tsweep');
  const magic = new TextDecoder().decode(all.subarray(0, nl1 + 1));
  if (magic !== TS_MAGIC) return fail(/^TRUSS-EXPLORER-SWEEP /.test(magic) ? 'newer-layout' : 'not-tsweep');
  const nl2 = all.indexOf(10, nl1 + 1); if (nl2 < 0) return fail('damaged');
  let raw; try { raw = JSON.parse(new TextDecoder().decode(all.subarray(nl1 + 1, nl2))); } catch (e) { return fail('damaged'); }
  if (!isObj(raw) || raw.format !== TS_FORMAT) return fail('not-tsweep');
  const payload = all.slice(nl2 + 1), n = raw.rows, warnings = [];
  // every column lies inside the data and holds exactly one value per row
  const SIZE = { f32: 4, u8: 1 };
  if (Number.isInteger(n) && n > L.rows) return fail('too-many-rows');
  if (!Number.isInteger(n) || n < 0 || n > payload.length || !Array.isArray(raw.columns)) return fail('damaged');
  for (const c of raw.columns) if (!isObj(c) || typeof c.name !== 'string' || !Number.isInteger(c.offset) || !Number.isInteger(c.length) || c.offset < 0 || c.length < 0 || c.offset + c.length > payload.length || (SIZE[c.type] && c.length !== n * SIZE[c.type])) return fail('damaged');
  const colOf = name => raw.columns.find(c => c.name === name);
  if (!['wood', 'use', 'defl', 'overlap', 'flags', 'idx'].every(colOf) || colOf('idx').type !== 'uvarint-delta') return fail('damaged');
  if (num(raw.version) && +raw.version > KINDS.tsweep.current) warnings.push('newer-version');
  // hash and fingerprint on the header exactly as saved (cleaning first would change the text they cover)
  if (await sha256hex(payload) !== raw.payloadSha256) warnings.push('changed-data');
  try { if (await tsFingerprint(raw) !== raw.fingerprint) warnings.push('changed-settings'); } catch (e) { warnings.push('changed-settings'); }
  const h = cleanData(raw);
  if (!h || !isObj(h.sweep) || !Array.isArray(h.sweep.dims) || !h.sweep.dims.every(d => isObj(d) && typeof d.key === 'string' && Array.isArray(d.values) && d.values.length)) return fail('damaged');
  const dims = h.sweep.dims, total = tsRadix(dims).total;
  const view = c => payload.subarray(c.offset, c.offset + c.length);
  const f32col = c => new Float32Array(payload.buffer, payload.byteOffset + c.offset, n);   // offsets are multiples of 8 in a good file
  const col = Object.create(null);   // column names come from the file: no prototype to reach (#296)
  for (const c of h.columns) {
    if (c.type === 'f32') col[c.name] = c.offset % 4 === 0 ? f32col(c) : new Float32Array(view(c).slice().buffer);
    else if (c.type === 'u8') col[c.name] = view(c);
  }
  // design numbers -> each input's value
  const idx = new Array(n);
  try { const b = view(colOf('idx')), p = { i: 0 }; let v = 0n; for (let i = 0; i < n; i++) { v += getVarint(b, p); if (v >= total) throw 0; idx[i] = v; } } catch (e) { return fail('damaged'); }
  const xcols = h.columns.filter(c => /^x\./.test(c.name) && c.name !== 'x.order' && col[c.name] && !BAD_KEY(c.name.slice(2)));
  const rows = new Array(n);
  for (let i = 0; i < n; i++) {
    const r = {}, dig = new Array(dims.length); let v = idx[i];
    for (let k = dims.length - 1; k >= 0; k--) { const L = BigInt(dims[k].values.length); dig[k] = Number(v % L); v /= L; }
    dims.forEach((d, k) => { if (!BAD_KEY(d.key)) r[d.key] = d.values[dig[k]]; });
    Object.keys(TS_STD).forEach(k => { const c = col[TS_STD[k]]; if (c) { const x = c[i]; if (!Number.isNaN(x)) r[k] = f32back(x); } });
    for (const c of xcols) {
      const k = c.name.slice(2), x = col[c.name][i];
      if (c.type === 'f32') { if (!Number.isNaN(x)) r[k] = f32back(x); }
      else if (c.coded === 'bool') { if (x) r[k] = x === 2; }
      else if (c.coded === 'list' && Array.isArray(c.values)) { if (x && x <= c.values.length) r[k] = c.values[x - 1]; }
    }
    // results the app needs that only the spec columns carry (a .tsweep made by another tool)
    const fl = col.flags[i];
    if (!('envOK' in r)) r.envOK = !!(fl & TS_F.envOK); if (!('edgeOK' in r)) r.edgeOK = !!(fl & TS_F.edgeOK); if (!('slipOK' in r)) r.slipOK = !!(fl & TS_F.slipOK);
    rows[i] = r;
  }
  const ord = col['x.order'];
  const ordered = ord ? rows.map((r, i) => [ord[i], r]).sort((a, b) => a[0] - b[0]).map(x => x[1]) : rows;
  const ex = isObj(h.explorer) ? h.explorer : {};
  const doc = { format: KINDS.sweep.names[0], version: KINDS.sweep.current, app: h.app || 'SE 310 Truss Explorer', release: h.release == null ? null : h.release, solver: h.solver == null ? null : h.solver,
    savedAt: h.savedAt || null, model: h.model || null, bridgeCode: h.bridgeCode || null, rules: isObj(h.rules) ? h.rules : null, name: h.name || 'sweep',
    message: ex.message == null ? '' : ex.message, ctx: isObj(ex.ctx) ? ex.ctx : null, sheet: isObj(ex.sheet) ? ex.sheet : null, mode: ex.mode == null ? null : ex.mode,
    settings: isObj(ex.settings) ? ex.settings : null, bridge: isObj(ex.bridge) ? ex.bridge : Object.assign({}, isObj(h.base) ? h.base : {}, isObj(h.material) ? { mat: h.material } : {}), rows: ordered };
  // #222 tsweep (RMA-42): the header's bridge never went through check(), so a bad panels half-loaded 'Also load' as it did for a
  // .sweep.json before RMA-39. The same rule: a warning, and the key left out (from a copy, so the header stays as saved).
  if (badSweepPanels(doc.bridge)) { warnings.push('bad-number:bridge.panels'); doc.bridge = Object.assign({}, doc.bridge); delete doc.bridge.panels; }
  // SEC-017: the same rules for parts and numbers as check() and open(), on copies (the header stays as saved)
  warnings.push(...badParts(doc), ...badBridge(doc.bridge));
  doc.bridge = JSON.parse(JSON.stringify(doc.bridge)); doc.settings = JSON.parse(JSON.stringify(doc.settings)); dropBadParts(doc); fixBridge(doc.bridge);
  // SEC-011 tsweep (RMA-44): the same text rule as check() and open() for a .sweep.json, from the same TEXT_KEYS list. A name,
  // message or bridge.name that is present and not text warns 'not-text:<key>' and is left out (from a copy, so the header stays
  // as saved); the file's name falls back to 'sweep' as a missing one does. null counts as absent. The header fields (RMA-47) are
  // read where the header keeps them (mode under explorer), before the doc's '|| null' defaults, and become null.
  TEXT_KEYS.sweep.forEach(k => {
    const nullKey = NULL_TEXT_KEYS.sweep.includes(k);
    if (!notText(k === 'mode' ? ex : (k === 'name' || nullKey) ? h : doc, k)) return;
    warnings.push('not-text:' + k);
    const p = k.split('.');
    if (k === 'name') doc.name = 'sweep';
    else if (nullKey) doc[k] = null;
    else if (p.length === 2) { doc[p[0]] = Object.assign({}, doc[p[0]]); delete doc[p[0]][p[1]]; }
    else delete doc[k];
  });
  // RMA-47: the same solver type rule as check(); the fingerprint above was already checked on the header as saved
  if (badSolver(h)) { warnings.push('bad-value:solver'); doc.solver = null; }
  const res = { ok: true, kind: 'sweep', binary: 'tsweep', doc, from: num(h.version) ? +h.version : 1, to: num(h.version) ? +h.version : 1, steps: [], tooNew: warnings.includes('newer-version'), errors: [], warnings, header: h };
  res.rowsIn = ordered.length; doc.rows = cleanRows(ordered); res.rowsDropped = res.rowsIn - doc.rows.length;
  if (!doc.rows.length) { res.ok = false; res.errors.push('no-usable-rows'); }
  return res;
}

const api = { utf8Bytes, THEME_TOKENS, THEME_KIND, FONTS, tokenFits, BUILTIN_THEME_IDS, KINDS, detect, upgrade, check, open, cleanData, cleanRows, ROW_NUM, ROW_OPT, BRIDGE_NUM, BRIDGE_TOP_NUM, BRIDGE_CHOICE, BRIDGE_PARTS, G_STD, numVal, badBridge, fixBridge, cleanLoads, SEL_PARTS, materialToMat, toTsweep, openBytes, isTsweepBytes, canon, sha256hex, sha256plain, LIMITS, BRIDGE_NAME, PEEK_BYTES, headMayBeBig };
// what the Open buttons offer: every kind in the app (drafts aside), the old names, and plain JSON (TE-B-256)
api.ACCEPT = [...new Set(Object.values(KINDS).filter(k => !k.draft).flatMap(k => [k.ext].concat(k.also || [])).concat(['.json', 'application/json']))].join(',');
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussFormats = api;
})(typeof window !== 'undefined' ? window : globalThis);
