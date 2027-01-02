// ---------- bridge and sweep files, to share with partners (and, later, to publish)
const FILE_VER = TrussFormats.KINDS.bridge.current;   // the version written today; formats.js owns it with the upgrade steps (#149). 2 (v61): analysis model, 3D setup and build-document settings travel with the bridge; every file says which release made it
// a short code for the bridge (FNV-1a of its settings): the same in its file, its CSVs, its .py and on its printed
// documents, so a printout can be matched to the file it came from
function fingerprint(o) { const s = JSON.stringify(o); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
// the same facts as lines of text, for CSVs, the .py, the LP README and the build documents (over: { model, rules } of a sweep)
function infoLines(over) {
  const fi = fileInfo(over && over.model), r = Object.assign({}, fi.rules, over && over.rules);
  return [`SE 310 Truss Explorer ${fi.release} (solver ${fi.solver})`, `Design: ${X.pyName(S.name || 'Design')} · ${fi.model} analysis · saved ${fi.savedAt}`,
    `Rules: FS ${r.FS}, books ${r.bookKg} kg, deflection <= ${r.deflLimit} mm, overlap >= ${r.minOverlap} mm, width ${r.width} mm, envelope on outer faces`, `Bridge code: ${fi.bridgeCode}`];
}
// the rules a sweep's results were judged by (they can differ from the inputs on screen)
function sweepInfo() { const c = SweepState.ctx() || {}; return { model: /3D/.test(String(c.sheet && c.sheet.analysis)) ? '3D' : '2D', rules: Object.assign({}, c.FS != null ? { FS: +c.FS } : {}, c.bookKg != null ? { bookKg: +(+c.bookKg).toFixed(3) } : {}, c.defl != null ? { deflLimit: +c.defl } : {}, c.minOv != null ? { minOverlap: +c.minOv } : {}) }; }
// what every saved file says about how its numbers were made
function fileInfo(model) {
  // autoName (#256, docs/formats.md): the generated name the design got when it was made; it stays when the design is renamed
  return { app: 'SE 310 Truss Explorer', release: APP_RELEASE, solver: APP_VER, savedAt: stamp(), model: model || (S.anaMode === '3d' ? '3D' : '2D'), bridgeCode: fingerprint(bridgeState()), ...(TrussNames.looksGenerated(S.autoName) ? { autoName: S.autoName } : {}),
    rules: { FS: +S.mat.FS, bookKg: +(S.load.mBook1 + S.load.mBook2).toFixed(3), deflLimit: +S.opts.deflLimit, minOverlap: +S.opts.minOverlap, width: +S.opts.width, envelope: 'outer faces' } };
}
// settings that belong to this browser's screen, not to the bridge
const UI_ONLY = ['openMap', 'hideSame', 'bestN', 'expTab', 'tradeDim', 'topView', 'keys', 'showForces', 'popPos', 'migOv5', 'abSteps', 'abExt', 'anaMode', 'tab', 'wide', 'compact', 'inputsFirst', 'sideW', 'hideHelp', 'hideStats', 'history', 'baseline', 'hideG', 'showIds', 'showElems', 'showDef', 'defScale', 'showDims', 'showGhosts', 'resOnDraw', 'groupBy', 'axX', 'axY', 'colorFails', 'clickMode', 'c3', 'autoRerun', 'autoLimit', 'bigCap', 'woodBudget', 'loadTarget', 'refStep',
  'bigHours', 'c3Drag', 'dragMode', 'dragUnit', 'tradeDrag',
  'sliderLook', 'memberLine',
  'shell'];   // RMA-48: screen and run settings, so flipping one no longer changes the bridge code; sliderLook: the slider look A or B (UIE-22, ART-W6, UI-I11), never in a bridge code or file; memberLine: the Notebook looks' member lines (UI-T8), the same; shell: the window layout's own state (place, theme, windows, unlocks; RMA-108, #181)
function bridgeState() { const o = {}; Object.keys(S).forEach(k => { if (!UI_ONLY.includes(k)) o[k] = S[k]; }); if (o.autoName == null) delete o.autoName; /* #256: older designs have none, so their bridge codes stay the same */ o.anaMode = S.anaMode === '3d' ? '3d' : '2d'; return JSON.parse(JSON.stringify(o)); }
function bridgeSummary() {
  const model = S.anaMode === '3d' ? '3D' : '2D';
  return res.stable ? { model, wood: +res.wood.toFixed(1), capKg: +res.capKg.toFixed(2), deflection: +res.midDefl.toFixed(4), passes: !!res.passes, members: tr.elems.length, joints: tr.nodes.length } : { model, stable: false };
}
const stamp = () => new Date().toISOString();
$('saveBridge').addEventListener('click', async () => {
  // BPD-96 (#1046): the name first, then the file, so a new design name typed in the pop-up is in it (and in its bridge code)
  const nm = await askFileName(fileBase() + TrussFormats.KINDS.bridge.ext); if (!nm) { toast('Not saved.'); return; }   // .truss (TE-B-256)
  const doc = Object.assign({ format: 'se310-truss-bridge', version: FILE_VER }, fileInfo(), { name: S.name || 'Design', summary: bridgeSummary(), bridge: bridgeState() });
  return saveNamed(nm, JSON.stringify(doc, null, 1));
});
$('saveSweepFile').addEventListener('click', () => {
  if (!SweepState.rows().length) { toast('Run a sweep first.', true); return; }
  saveFile(fileBase() + '.sweep.json', JSON.stringify(sweepDoc()));
});
// the same sweep as a compact .tsweep (#179; docs/formats.md): the same document, written by formats.js as gzip and binary columns
function sweepDoc() {
  const sweepModel = /3D/.test(String(SweepState.ctx() && SweepState.ctx().sheet && SweepState.ctx().sheet.analysis)) ? '3D' : '2D';
  return Object.assign({ format: 'se310-truss-sweep', version: FILE_VER }, fileInfo(sweepModel), { name: (S.name || 'Design') + ' sweep',
    message: $('sweepMsg').textContent, ctx: SweepState.ctx(), sheet: SweepState.ctx() && SweepState.ctx().sheet, mode: SweepState.mode(), settings: { swOn: S.swOn, swVals: S.swVals, swSel: SW, focus: S.focus },
    bridge: bridgeState(), rows: SweepState.rows() });
}
$('saveSweepTsweep').addEventListener('click', async () => {
  if (!SweepState.rows().length) { toast('Run a sweep first.', true); return; }
  let t; try { t = await TrussFormats.toTsweep(JSON.parse(JSON.stringify(sweepDoc()))); }
  catch (e) { toast(e && e.message === 'no-gzip' ? 'This browser can\'t write .tsweep files. Use Save sweep file instead.' : 'The sweep could not be written as a .tsweep file.', true); return; }
  if (t.dupes) toast(`${t.dupes.toLocaleString()} repeated designs were saved once.`);
  saveFile(fileBase() + '.tsweep', new Blob([t.bytes], { type: 'application/gzip' }));
});
let pickFor = null, pendingSweep = null;
$('filePick').accept = TrussFormats.ACCEPT;   // .truss, .bridge.json, .sweep.json, .tsweep (TE-B-256)
$('loadBridge').addEventListener('click', () => { pickFor = 'bridge'; $('filePick').value = ''; $('filePick').click(); });
$('loadSweepFile').addEventListener('click', () => { pickFor = 'sweep'; $('filePick').value = ''; $('filePick').click(); });
// SEC-017: if a step stops on an error, before or in update(), the results say 'No result'; the error is thrown on, as update() does
function applyBridge(b) {
  try { setBridge(b); } catch (e) { update.failed = true; showNoResult(); throw e; }
  update(); if (typeof render3D === 'function') try { render3D(); } catch (e) {}
}
function setBridge(b) {
  if (b.swOn) S.swOn = Object.assign({}, S.swOn, b.swOn);
  if (b.swVals) S.swVals = Object.assign({}, b.swVals);
  if (b.focus) S.focus = b.focus.slice();
  Object.keys(b).forEach(k => { if (!UI_ONLY.includes(k) && k in DEFAULT) S[k] = b[k]; });
  ['mat', 'load', 'opts'].forEach(k => { if (b[k]) S[k] = Object.assign({}, DEFAULT[k], b[k]); });
  savedValues(S);   // SEC-021: a file is already clean (formats.js); a bridge kept in this browser comes straight here
  if (b.swSel) ['panels', 'patterns', 'verts', 'claw', 'brace', 'loadShape', 'stickGroups', 'brace3', 'choice'].forEach(g => { if (b.swSel[g]) Object.keys(SW[g]).forEach(k => { if (k in b.swSel[g]) SW[g][k] = !!b.swSel[g][k]; }); });
  if (b.swVals) SW_IDS.forEach(id => { if (b.swVals[id] != null) $(id).value = b.swVals[id]; });
  ['swPanels', 'swPatterns', 'swVerts', 'swClaw', 'swBrace', 'swLoad', 'swStick'].forEach(id => { const el = $(id); if (el) el.querySelectorAll('button').forEach(() => {}); });
  toggleChips('swPanels', SW.panels); toggleChips('swPatterns', SW.patterns, PNAME); toggleChips('swVerts', SW.verts, { all: 'All', none: 'None' });
  toggleChips('swClaw', SW.claw, { off: 'No claws', on: 'Claws' }); toggleChips('swBrace', SW.brace, { off: 'No braces', on: 'Edge braces' });
  toggleChips('swLoad', SW.loadShape, LOAD_SHAPES); toggleChips('swStick', SW.stickGroups, STICK_GROUPS);
  SWV.forEach(v => { const cb = v.k === 'O' ? $('swVaryOv') : $('swOn' + v.k); if (cb) cb.checked = swOn(v.k); });
  // the 3D setup, the build-document settings and the analysis model travel with the bridge (#154)
  if (b.d3 && typeof b.d3 === 'object') { S.d3 = Object.assign({}, S.d3, b.d3); S.d3.imperf = Object.assign({ on: false, alpha: 0.02, beta: 0.005, dir: 1 }, b.d3.imperf || {}); }
  if (b.doc && typeof b.doc === 'object') { S.doc = Object.assign({}, S.doc, b.doc); S.doc.over = Object.assign({}, b.doc.over || {}); if (!b.doc.stock240 && +b.doc.stock === 914) S.doc.stock = 240; S.doc.stock240 = true; }
  if (b.anaMode === '3d' || b.anaMode === '2d') setAnaMode(b.anaMode);   // #835: with its own view on the stage
  paintSwBlocks();
}
// SEC-017, UI-I10: what formats.js left out of a file's bridge because it was of the wrong kind, in plain words from these fixed lists,
// never the file's own words. mat, load, opts and d3 then take the app's standard values, so the same file opens the same way whatever
// bridge was open before (Architecture Lead, TE-B-2055); the build-document settings and the sweep choices on screen stay.
const PART_WORDS = { mat: 'material', load: 'load', opts: 'pass rules', d3: '3D setup' };
const NUM_WORDS = { 'mat.b': 'stick width', 'mat.h': 'stick depth', 'mat.E': 'stiffness (E)', 'mat.sigT': 'tension strength', 'mat.sigC': 'compression strength', 'mat.rho': 'density',
  'mat.FS': 'safety factor (FS)', 'mat.K': 'column factor (K)', 'load.mBook1': 'book mass 1', 'load.mBook2': 'book mass 2', 'load.g': 'gravity', 'load.nTruss': 'number of trusses',
  'opts.deflLimit': 'deflection limit', 'opts.width': 'bridge width', 'opts.minOverlap': 'minimum overlap', 'opts.tilt': 'tilt',
  height: 'height', ratio: 'taper', sideAngle: 'side angle', overall: 'overall length', bookLen: 'book length', bookWidth: 'book width', bookThick: 'book thickness', deskPanels: 'panels on each desk',
  curve: 'bottom chord curve (p)', topEnd: 'top chord ends (Δh)', botEnd: 'bottom chord ends (Δp)', tableThick: 'table thickness', braceDepth: 'edge brace depth', fricK: 'brace friction stiffness', fricMu: 'table friction (μ)',
  supportOffset: 'support distance', overlap: 'overlap onto each desk',
  'd3.tilt': '3D tilt', 'd3.sec': '3D station shown', 'd3.imperf.alpha': '3D bow', 'd3.imperf.beta': '3D sway', 'd3.imperf.dir': '3D bow direction' };
// SEC-021: the pick lists, by the names Inputs gives them
const CHOICE_WORDS = { family: 'truss family', pattern: 'diagonal pattern', vertPreset: 'verticals', topShape: 'top chord shape', bottom: 'bottom chord shape', sideLean: 'side lean', deskMode: 'how the desk panels are set',
  deskEnds: 'desk ends', bookContact: 'how the book rests', supportMode: 'supports', claw: 'claws', brace: 'edge braces', approachDiag: 'desk panel diagonal', diagMiddle: 'middle diagonal' };
// changes b (a bridge just opened): each part named in the warnings gets a fresh copy of its standard values. Returns the note, '' when nothing was left out.
// sel: where the sweep choices came from, 'bridge' or 'settings'
function leftOutNote(warnings, b, sel) {
  const has = c => (warnings || []).includes(c), and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const parts = Object.keys(PART_WORDS).filter(k => has('not-an-object:bridge.' + k)), nums = Object.keys(NUM_WORDS).filter(k => has('bad-number:bridge.' + k));
  parts.forEach(k => { b[k] = k === 'd3' ? d3Defaults() : JSON.parse(JSON.stringify(DEFAULT[k])); });
  standardValues(warnings || [], b);   // the bridge's own numbers and pick lists; mat, load and opts get theirs in setBridge()
  const picks = Object.keys(CHOICE_WORDS).filter(k => has('bad-value:bridge.' + k));
  // setBridge() rebuilds d3.imperf from the standard values, so only the other d3 numbers stay as they are on screen (Architecture Lead on #802)
  const own = nums.filter(k => k.startsWith('d3.') && !k.startsWith('d3.imperf.')), std = nums.filter(k => !own.includes(k)), out = [];
  if (parts.length) out.push(`Its ${and(parts.map(k => PART_WORDS[k]))} could not be read, so the app's standard values are used there.`);
  if (std.length) out.push(`Not a number in the file, so the app's standard value is used: ${std.map(k => NUM_WORDS[k]).join(', ')}.`);
  if (own.length) out.push(`Not a number in the file, so your own value was kept: ${own.map(k => NUM_WORDS[k]).join(', ')}.`);
  if (picks.length) out.push(`Not a choice the app has, so its standard one is used: ${picks.map(k => CHOICE_WORDS[k]).join(', ')}.`);
  if (has('bad-value:bridge.loads')) out.push(b.loads ? 'Some of its loads could not be read and were left out.' : 'Its loads could not be read, so the books are used.');
  if (has('fixed-value:bridge.load.g')) out.push("This file used a different gravity. Truss Explorer always uses 9.81 m/s², so the results can differ from the file's.");
  if (has('not-an-object:bridge.doc')) out.push('Its build-document settings could not be read, so your own were kept.');
  if ((warnings || []).some(w => w.startsWith(`not-an-object:${sel}.swSel`))) out.push('Some of its sweep choices could not be read, so your own were kept.');
  return out.map(t => ' ' + t).join('');
}
// #450 (UI-I10, WH-I9): the Name box holds 40 characters (ui.html maxlength), but a file's name came in as the file had it
// (up to the 2,000 formats.js keeps). A bridge file's name longer than 40 as the file has it (spaces count, so a padded
// name can't fill the box past 40; QA MUST on #630) is trimmed and cut to 40 here, on open, and the open note says so; a
// name of 40 or less is left exactly as it was. The design's name (bridge.name, which becomes S.name),
// the file's own name (shown in the open message) and a generated name equal to the old name are cut alike.
const NAME_MAX = 40;
function cutLongNames(doc) {
  const cut = v => { const t = v.trim(); let c = t.slice(0, NAME_MAX); if (/[\uD800-\uDBFF]$/.test(c)) c = c.slice(0, -1); return c; };
  const long = v => typeof v === 'string' && v.length > NAME_MAX;
  let any = false;
  const b = doc.bridge || {}, was = b.name;
  if (long(b.name)) { b.name = cut(b.name); any = true; if (b.autoName === was) b.autoName = b.name; }
  if (long(doc.name)) { doc.name = cut(doc.name); any = true; }
  return any;
}
// #247: a bridge saved before the outer-face rule (v61), or from v61's 300 mm starter, is a few mm too long outside to
// outside. Say so when it opens, with the number to change, instead of only "Bridge loaded." and a red FAILS.
function tooLongNote(release) {
  const sz = res2d && res2d.size; if (!sz || !tr || sz.outer.length <= 300 + 1e-6) return '';
  const over = sz.outer.length - 300, ov = Math.floor((tr.overlap - over / 2) * 10) / 10;
  const old = !/^v\d+$/.test(String(release || '')) || +String(release).slice(1) < 61;
  // the overlap is what sets the length outside the span; "Same width as span panels" has no length to type, so it says to switch
  const fix = ov < S.opts.minOverlap - 1e-6 ? ` Shortening the overlap enough would take it under the ${S.opts.minOverlap} mm minimum on each desk; the notes under the drawing list what to change.`
    : S.deskMode === 'length' ? ` To fit, set Overlap onto each desk to ${ov.toFixed(1)} mm (Inputs).`
    : ` To fit, set Panels on each desk to "Set the overlap", then Overlap onto each desk to ${ov.toFixed(1)} mm (Inputs).`;
  return ` ${old ? 'This bridge was made before the outer-face rule (v61): it' : 'It'} is ${over.toFixed(1)} mm too long, ${sz.outer.length.toFixed(1)} mm outside to outside, and the limit is 300 mm.${fix}`;
}
// UI-I10 file case (Physics F1-F5, TrussLimits.fileReport, RMA-8), behind TE_FLAGS.limitsBoxes until step 8 (#215):
// a bridge file whose values break the limits table still opens and nothing is clamped. Each bad value stays on its box
// exactly as the file had it, marked (markFile), and one note at the top of the Inputs window lists them, with the first
// fix one click away. The note goes when nothing is left to fix (F5). A good file gets nothing new (F4, rule 4i).
// Returns the summary line ('' when there is nothing to say). "No result" on the results card is the card's (step 3).
// focus() does nothing inside a closed <details>: open every closed one around the box first (QA and UI Designer MUST on #517)
function revealFocus(el) {
  for (let d = el.parentElement && el.parentElement.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) if (!d.open) d.open = true;
  el.focus();
}
// RMA-50 (#660): a file's savedAt as words for the open messages; '' when it isn't a string that Date reads as a time
// (null, missing, a number, an array, '9999-99-99'), so the message leaves 'saved ...' out instead of 1970 or Invalid Date.
// Only a FILE's savedAt comes here; the app's own stamp() is always valid.
function savedWhen(v) {
  if (typeof v !== 'string' || !v) return '';
  const t = new Date(v);
  return Number.isFinite(t.getTime()) ? t.toLocaleString() : '';
}
function fileBadNote() {
  const old = document.getElementById('fileBad'); if (old) old.remove();
  if (!limitRows || !window.TrussLimits || !TrussLimits.fileReport) return '';
  const rep = TrussLimits.fileReport(limitRows.values(), tr);
  if (!rep.noResult) return '';
  const firstBox = [];
  rep.bad.forEach(b => { const r = limitRows.rows.get(b.id); if (r) { r.box.markFile(b.msg); firstBox.push(r.el.querySelector('input')); } });
  const pane = $('inputsPane'), box = document.createElement('p');
  box.id = 'fileBad'; box.className = 'note'; box.setAttribute('role', 'status'); box.dataset.state = 'file';
  box.append(document.createTextNode('\u27c2 ' + rep.summary + (rep.geometry.length ? ' ' + rep.geometry[0].msg : '')));
  // UI-I10 '<input> <value>': each bad value as the file had it, with its units (text only; a long file value is cut short)
  if (rep.bad.length) {
    const unitOf = id => { const r = TrussLimits.rowFor && TrussLimits.rowFor(id), u = r && r.unit; return u && u !== '-' && u !== 'count' ? ' ' + u : ''; };
    const list = rep.bad.map(b => TrussLimits.labelFor(b.id) + ' ' + String(b.value).slice(0, 24) + unitOf(b.id)).join(' \u00b7 ');
    box.append(document.createElement('br'), document.createTextNode(list));
  }
  if (firstBox[0]) {
    const go = document.createElement('button'); go.type = 'button'; go.className = 'btn ghost';
    go.textContent = 'Fix ' + TrussLimits.labelFor(rep.bad[0].id); go.addEventListener('click', () => revealFocus(firstBox[0]));
    go.style.marginTop = '8px'; go.style.marginLeft = '7px';   // room for its whole focus ring: clear of the values line above and of .s-bd's clip on the left (QA SHOULD, TE-B-603/606/615)
    box.append(document.createElement('br'), go);   // on its own line, so its focus ring never paints over the note's text
  }
  pane.prepend(box);
  // F5: once every value and the shape are fixed, the note goes (the boxes clear their own marks)
  const recheck = () => { if (!document.getElementById('fileBad')) { pane.removeEventListener('change', recheck); return; }
    if (!TrussLimits.fileReport(limitRows.values(), tr).noResult) { box.remove(); pane.removeEventListener('change', recheck); } };
  pane.addEventListener('change', recheck);
  return rep.summary;
}
$('filePick').addEventListener('change', async () => {
  const f = $('filePick').files[0]; if (!f) return;
  // the size is checked before the file is read, so a huge file never fills memory (#296)
  if (TrussFormats.BRIDGE_NAME.test(f.name) && f.size > TrussFormats.LIMITS.bridgeBytes) { toast(`That bridge file is ${(f.size / 1048576).toFixed(1)} MB; a bridge file is never more than ${TrussFormats.LIMITS.bridgeBytes / 1048576} MB, so it wasn't opened.`, true); return; }   // per file kind (#296)
  if (f.size > TrussFormats.LIMITS.fileBytes) { toast(`That file is ${Math.round(f.size / 1048576)} MB, more than the ${TrussFormats.LIMITS.fileBytes / 1048576} MB the Explorer opens.`, true); return; }
  // any other name over the bridge cap: only a sweep is that big, so look at the file's head before reading all of it (TE-B-343)
  if (!TrussFormats.BRIDGE_NAME.test(f.name) && f.size > TrussFormats.LIMITS.bridgeBytes && !TrussFormats.headMayBeBig(new Uint8Array(await f.slice(0, TrussFormats.PEEK_BYTES).arrayBuffer()))) { toast(`That file is ${(f.size / 1048576).toFixed(1)} MB and isn't a sweep file; any other file over ${TrussFormats.LIMITS.bridgeBytes / 1048576} MB isn't opened.`, true); return; }
  // parse, clean, detect, upgrade to the current version and check, all in formats.js (#149; spec in docs/formats.md)
  // a .tsweep (gzip) goes through the bytes door; it comes back as the same sweep document a .sweep.json gives (#179)
  const buf = new Uint8Array(await f.arrayBuffer());
  const o = TrussFormats.isTsweepBytes(buf) ? await TrussFormats.openBytes(buf) : TrussFormats.open(new TextDecoder().decode(buf)), doc = o.doc, kind = o.kind;
  const FILE_ERR = { 'not-json': 'That file is not a bridge or sweep file (it is not valid JSON).', 'not-an-object': 'That file is not a bridge or sweep file.', 'not-truss-explorer': 'That is not a bridge or sweep file from the Truss Explorer.', 'no-bridge': 'That bridge file has no bridge in it.', 'no-rows': 'That sweep file has no results in it.', 'no-usable-rows': 'That sweep file has no usable results.', 'not-tsweep': 'That file is not a bridge or sweep file from the Truss Explorer.', 'no-gzip': 'This browser can\'t open .tsweep files. Ask for the .sweep.json instead.', 'too-big': `That file is too big to open (a bridge file over ${TrussFormats.LIMITS.bridgeBytes / 1048576} MB, a theme or material file over ${TrussFormats.LIMITS.themeBytes / 1024} KB, any file over ${TrussFormats.LIMITS.fileBytes / 1048576} MB, or a .tsweep that unzips past ${TrussFormats.LIMITS.unzipped / 1048576} MB).`, 'too-many-rows': `That sweep file holds more than ${(TrussFormats.LIMITS.rows / 1e6).toLocaleString()} million designs, more than the Explorer opens.`, 'newer-layout': 'That .tsweep file was made by a newer release with a layout this one can\'t read.', 'damaged': 'That .tsweep file is damaged and could not be opened.', 'bad-number:bridge.panels': 'That bridge file was not opened: the number of panels in it isn\'t a number.' };   // #222, TE-B-1136 (a)
  // either Open button takes either kind of file, and says which it was (#158); materials don't open here yet
  if (!o.ok) { toast(FILE_ERR[o.errors[0]] || 'That file could not be opened.', true); return; }
  // a theme file (#265): data only, already checked by formats.js; the shell checks its colour pairs and applies it, in memory only
  if (kind === 'theme') {
    const door = window.__shell && window.__shell.loadThemeFile;
    if (!door) { toast('Theme files open only in the balsaPixel layout.', true); return; }
    if (!doc.tokens || !Object.keys(doc.tokens).length) { toast('That theme file sets nothing the Explorer understands, so nothing was applied.', true); return; }
    const r = door(doc);
    if (!r.ok) {
      const e = r.errors[0], pair = e.slice(e.indexOf(':') + 1).replace('/', ' on ');
      toast(e === 'name:taken' ? 'That theme file uses a built-in theme\'s name; give it its own name.'
        : e.startsWith('opaque:') ? `That theme file was not applied: its ${pair} colour is see-through; grounds must be solid colours.`
        : e.startsWith('meaning:') ? `That theme file was not applied: its ${pair.replace(/^\w+/, w => ({ ok: 'pass', bad: 'fail', comp: 'compression', tens: 'tension', zero: 'zero-force', warn: 'warning' })[w] || w)} ground would hide a result colour.`
        : `That theme file was not applied: its ${pair} colours don't have enough contrast to read.`, true);
      return;
    }
    const shown = (typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : String(doc.id || 'Theme')).slice(0, 40);
    toast(`Theme "${shown}" applied from the file. It isn't saved: a reload goes back to the built-in theme.${o.warnings && o.warnings.some(w => w.startsWith('dropped:')) ? ' Some of its values were not understood and were left out.' : ''}`);
    return;
  }
  if (kind !== 'bridge' && kind !== 'sweep') { toast('That is not a bridge or sweep file from the Truss Explorer.', true); return; }
  const other = pickFor === 'bridge' && kind === 'sweep' ? 'That was a sweep file, so it opened as a sweep. ' : pickFor === 'sweep' && kind === 'bridge' ? 'That was a bridge file, so it opened as a bridge. ' : '';
  if (kind === 'bridge') {
    const nameCut = cutLongNames(doc);   // #450: before applyBridge, so the box, S.name, the view title and the save name all get the cut name
    const leftOut = leftOutNote(o.warnings, doc.bridge, 'bridge');   // SEC-017: before applyBridge, which it gives the standard values to
    applyBridge(doc.bridge);
    let note = '';
    if (!doc.bridge.anaMode) {
      // a file from before v61 doesn't say 2D or 3D: open it in whichever model gives the wood it was saved with
      const want = doc.summary && +doc.summary.wood, near = () => res && res.stable && Math.abs(res.wood - want) < 0.6;
      if (want > 0 && !near()) {
        const was = S.anaMode, other = was === '3d' ? '2d' : '3d';
        S.anaMode = other; update(); const hit = near(); S.anaMode = was;   // a try in the numbers only; the view changes once, if it fits (#835)
        if (hit) setAnaMode(other); update();
        if (hit) note = ` It was saved before v61, which didn't record 2D or 3D; its wood (${want.toFixed(0)} mm) matches the ${S.anaMode === '3d' ? '3D' : '2D'} analysis, so it opened in ${S.anaMode === '3d' ? '3D' : '2D'}.`;
        else note = ` It was saved before v61 and doesn't say whether it was analysed in 2D or 3D; check the switch, and compare the wood with the file's ${want.toFixed(0)} mm.`;
      }
    }
    if (o.tooNew) note += ' It was made by a newer release of the Explorer, so some settings may be ignored.';
    note += tooLongNote(doc.release);
    const warn = !!note;   // a newer-release or too-long note keeps the err toast; a file's bad values alone get the plain one (UI-A18: magenta means fail, and nothing has failed yet; UI Designer SHOULD, TE-B-611)
    if (nameCut) note += ` Its name was longer than ${NAME_MAX} characters, so it was shortened to ${NAME_MAX} characters or fewer.`;   // a problem marked, not a failure: the plain toast (UI-I10)
    note += leftOut;   // a problem marked, not a failure: the plain toast (UI-I10)
    const bad = fileBadNote();
    if (bad) note += ' ' + bad;
    $('fileMsg').textContent = `Opened ${typeof doc.name === 'string' && doc.name ? `"${doc.name}"` : f.name ? `"${f.name}"` : 'the file'}${savedWhen(doc.savedAt) ? ` (saved ${savedWhen(doc.savedAt)}${doc.release ? ` with ${doc.release}` : ''})` : doc.release ? ` (with ${doc.release})` : ''}.${note}`; toast(other + 'Bridge loaded.' + note, warn);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  // BPD-77 (SEC-024): while a run is on, a sweep file isn't opened, so a run's designs always stand beside that run's own rules. Asked here,
  // after the file has been read and before anything on the page changes; facts().busy covers the sweep, the quick look and the full search
  if (SweepState.facts().busy) { toast(TrussStrings.t('files.sweep.running'), true); return; }
  // every result row needs its numbers: rows with a missing or non-numeric one were left out by formats.js, and that is said
  let errNote = '';   // the last magenta toast this open gave, so the panels note below joins it instead of replacing it
  if (o.rowsDropped) toast(errNote = `${o.rowsDropped.toLocaleString()} of ${o.rowsIn.toLocaleString()} rows in that file were incomplete and were left out.`, true);
  if (o.tooNew) toast(errNote = 'That sweep file was made by a newer release of the Explorer, so some settings may be ignored.', true);
  // the spec's checks: the numbers or the settings were changed after saving (it still opens; sweep results are read-only)
  if (o.warnings && (o.warnings.includes('changed-data') || o.warnings.includes('changed-settings'))) toast(errNote = 'That .tsweep file was changed or damaged after it was saved' + (o.warnings.includes('changed-data') ? ' (its results)' : ' (its settings)') + ', so treat its numbers with care.', true);
  // BPD-35 (TE-B-1192, #629): formats.js left out a saved bridge's panels that isn't a number; say so, as a problem marked, not a failure (UI-I10: the plain toast)
  const panelsNote = o.warnings && o.warnings.includes('bad-number:bridge.panels') ? 'Its saved bridge\'s number of panels wasn\'t a number, so that one setting was left out.' : '';
  SweepState.set(doc.rows, { ctx: doc.ctx || SweepState.ctx(), mode: 'file', top: doc.rows.filter(r => r.passes).sort((x, y) => x.wood - y.wood || x.util - y.util).slice(0, 30) }); pendingSweep = doc; const sweepWarnings = o.warnings;
  lastSig = null;
  $('sweepMsg').textContent = `Opened the sweep ${typeof doc.name === 'string' && doc.name ? `"${doc.name}"` : f.name ? `"${f.name}"` : 'from the file'}${savedWhen(doc.savedAt) ? ` (saved ${savedWhen(doc.savedAt)})` : ''}: ${doc.rows.length.toLocaleString()} designs. ${plainText(doc.message)}${panelsNote ? ' ' + panelsNote : ''}`;
  $('sweepFileBox').hidden = false;
  $('sweepFileBox').innerHTML = `These results come from a sweep file. The inputs on the left are still your own. <button type="button" class="btn ghost sm" id="useSweepSetup">Also load its bridge and sweep settings</button>`;
  $('useSweepSetup').addEventListener('click', () => { const d = pendingSweep; if (!d) return; const br = Object.assign({}, d.bridge), leftOut = leftOutNote(sweepWarnings, br, d.settings ? 'settings' : 'bridge'); applyBridge(Object.assign(br, d.settings ? { swOn: d.settings.swOn, swVals: d.settings.swVals, swSel: d.settings.swSel, focus: d.settings.focus } : {})); lastSig = sweepSig(); checkStale(); $('sweepFileBox').hidden = true; toast('Bridge and sweep settings loaded.' + leftOut); });
  renderSweep(); drawTrackers(); paintBigMode(); checkStale();
  if (other) toast(other + `${doc.rows.length.toLocaleString()} designs loaded.` + (panelsNote ? ' ' + panelsNote : ''));
  else if (panelsNote) toast(errNote ? errNote + ' ' + panelsNote : panelsNote, !!errNote);
});
// ---------- the floating View switch and menu, and simple bridges to start again from
function closeDock() { $('dockMenu').hidden = true; $('dockBtn').setAttribute('aria-expanded', 'false'); }
$('dockBtn').addEventListener('click', ev => { ev.stopPropagation(); const m = $('dockMenu'); m.hidden = !m.hidden; $('dockBtn').setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden) { paintBackups(); paintDockChecks();
  // a person's press puts focus on the menu's first item (RMA-140, #218, WCAG 2.4.3): found each time, as shell.js puts 'Look and controls'
  // on top. Trusted clicks only: the app and its tests press ☰ by script too, and that never pulls focus into the menu
  if (ev.isTrusted) { const first = [...m.querySelectorAll('summary, button, select, input, a[href]')].find(e => !e.disabled && e.getClientRects().length); if (first) first.focus(); } } });
// a click outside the ☰ menu closes it, but only a person's click (BPD-39, TE-B-1278): the app's own .click() calls (the auto sweep's
// $('runSweep').click() 700 ms after an open, the start-up sweep at 1.2 s) bubble here too and shut a menu the person had just opened
document.addEventListener('click', ev => { if (ev.isTrusted && !ev.target.closest('#dock, #dockMenu, #dockBtn')) closeDock(); });
// Esc closes the open ☰ menu. Focus inside it would fall to <body> once it hides, so it goes back to ☰ (RMA-56, #665);
// focus anywhere else stays where it is. Not in closeDock(): Tab out of the menu keeps the focus where it went
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !$('dockMenu').hidden) { const inside = $('dockMenu').contains(document.activeElement); closeDock(); if (inside) $('dockBtn').focus(); } });
// Tab or Shift+Tab out of the open ☰ menu closes it, and focus stays where it went, so the menu never hides the control that has it
// (RMA-142, #217, UI-W8; the ✎ editor in 30-drawing.js has the same rule). A toast's own button doesn't count as outside.
// '#dockBtn', not '#dock': in the v61 layout the View switch is in #dock too, and it is outside the menu
document.addEventListener('focusin', ev => { if (!$('dockMenu').hidden && ev.target.matches(':focus-visible') && !ev.target.closest('#dockMenu, #dockBtn, .te-toast')) closeDock(); });
// a press outside the open ☰ menu closes it and does nothing else (RMA-145, #217, #234, UI-W8), as the sweep count's ▾ pop-up does in
// shell.js: caught on window at the pointer-down, before what lies under it, and the rest of that one press is eaten too. Focus inside the
// menu goes back to ☰; focus anywhere else stays. A person's press only: the app clicks its own keys by script. '#dock' is the v61
// layout's bar, whose own keys still act; the click listener above closes the menu for those
(function () {
  let eat = false;
  window.addEventListener('pointerdown', ev => {
    eat = false; if (!ev.isTrusted || $('dockMenu').hidden || ev.target.closest('#dock, #dockMenu, #dockBtn, .te-toast')) return;
    eat = true; ev.preventDefault(); ev.stopImmediatePropagation();
    const inside = $('dockMenu').contains(document.activeElement); closeDock(); if (inside) $('dockBtn').focus({ preventScroll: true, focusVisible: false });   // no ring after a press, also when a key opened the menu
  }, true);
  ['mousedown', 'mouseup', 'pointerup', 'click', 'dblclick'].forEach(k => window.addEventListener(k, ev => {
    if (!eat || !ev.isTrusted || (k === 'click' && !ev.detail)) return;   // a click made by a key still acts
    ev.preventDefault(); ev.stopImmediatePropagation(); if (k === 'click') eat = false;
  }, true));
  ['pointercancel', 'keydown'].forEach(k => window.addEventListener(k, () => { eat = false; }, true));
})();
function paintDockChecks() { $('swCompact').checked = !!S.compact; $('swHelp').checked = !S.hideHelp; }
$('swCompact').addEventListener('change', () => { if (!!S.compact !== $('swCompact').checked) $('toggleCompact').click(); });
$('swHelp').addEventListener('change', () => { if (!S.hideHelp !== $('swHelp').checked) $('toggleHelp').click(); });
$('chartDimDock').addEventListener('click', ev => { const b = ev.target.closest('[data-cd]'); if (!b) return; ev.stopPropagation(); S.tab = b.dataset.cd; S.tradeDim = b.dataset.cd; save(); paintTabs(); drawTrackers(); if (fsEl === '#trackBody') setFs('#trackBody'); });
$('viewSwitch').addEventListener('click', ev => { if (ev.target.closest('#anaSwitch') || ev.target.closest('#chartDimDock')) return; const b = ev.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
$('viewSwitch').addEventListener('keydown', ev => {
  if (ev.target.closest('#anaSwitch')) return;
  const order = ['inputs', 'both', 'bridge', 'analysis'], i = order.indexOf(fsEl === '#trackBody' ? 'analysis' : curView());
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); const v = order[Math.max(0, Math.min(3, i + (ev.key === 'ArrowRight' ? 1 : -1)))]; setView(v); $('viewSwitch').querySelector(`[data-view="${v}"]`).focus(); }
});
$('backTab').addEventListener('click', () => setView('both'));
const PRESETS = [
  { name: 'Course sample · Pratt, 4 panels, h 70', set: {} },
  { name: 'Simple Warren · 4 panels, h 40', set: { family: 'warren', panels: 4, height: 40 } },
  { name: 'Howe · 6 panels, h 50', set: { pattern: 'howe', panels: 6, height: 50 } },
  { name: 'Shallow Pratt with a sagging bottom · h 30, p −20', set: { height: 30, bottom: 'parabola', curve: -20 } },
  { name: 'Arch on the table edges · Warren, top arch, feet', set: { family: 'warren', panels: 4, height: 45, topShape: 'parabola', topEnd: 0, deskMode: 'length', overlap: 30, deskEnds: 'feet', edgeBear: true } },
];
$('presetSel').innerHTML += PRESETS.map((q, i) => `<option value="${i}">${q.name}</option>`).join('');
$('presetSel').addEventListener('change', () => {
  const q = PRESETS[+$('presetSel').value]; if (!q) return;
  const base = JSON.parse(JSON.stringify(DEFAULT));
  UI_ONLY.forEach(k => { delete base[k]; });
  const b = Object.assign(base, q.set);
  b.name = b.autoName = TrussNames.make(b);   // a preset starts a new design, so it gets a generated name too (#27)
  if ($('presetSweep').checked) Object.assign(b, { swOn: { H: true, N: true, P: true }, swVals: {} });
  // the sweep switches not named go off; ranges keep their values unless reset
  if ($('presetSweep').checked) Object.keys(S.swOn).forEach(k => { if (!(k in b.swOn)) b.swOn[k] = false; });
  S.sticks = {}; S.loads = null; S.focus = [];
  // every 3D setting the preset doesn't name goes back to a fresh page's (#281); the 2D/3D switch and the view stay as they are
  b.d3 = Object.assign(d3Defaults(), { showPlan: S.d3.showPlan, showSec: S.d3.showSec }, q.set.d3 || {});
  applyBridge(b);
  $('presetSel').value = ''; closeDock(); $('dockBtn').focus();   // the list is hidden now, so focus goes back to ☰ (RMA-54, #665); not in closeDock(): a click outside keeps its own focus
  toast(`Started from "${q.name}". Changed your mind? ☰ → Go back to an earlier bridge.`);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
$('dlLp').addEventListener('click', () => saveFile(fileBase() + '_LP_data.zip', zip(lpFiles())));

