// ---------- loads on the deck (replace the single book when set)
const LOAD_TYPES = { uniform: 'Uniform', partial: 'Partial uniform', ramp: 'Ramp', point: 'Point' };
const SPAN_MID = 100;   // the default span is 200 mm
function loadAdd(type) {
  if (!S.loads) S.loads = [{ type: 'uniform', a: SPAN_MID - (+S.bookLen) / 2, b: SPAN_MID + (+S.bookLen) / 2, w: 1 }];
  if (type === 'book') { S.loads = null; }
  else if (type === 'point') S.loads.push({ type, x: SPAN_MID, w: 1 });
  else S.loads.push({ type, a: 60, b: 140, w: 1, dir: 'up' });
  update();
}
function renderLoads() {
  const el = $('loadList'); if (!el) return;
  if (!S.loads) { el.innerHTML = ''; $('loadNote').textContent = `the book, ${(+S.bookLen).toFixed(0)} mm, uniform and centred (Book length above)`; return; }
  $('loadNote').textContent = 'custom loads (Book length is ignored while these are set)';
  el.innerHTML = S.loads.map((L, i) => {
    const opts = Object.keys(LOAD_TYPES).map(k => `<option value="${k}" ${L.type === k ? 'selected' : ''}>${LOAD_TYPES[k]}</option>`).join('');
    const pos = L.type === 'point'
      ? `<label class="lf">at (mm)<input type="number" step="0.5" data-i="${i}" data-k="x" value="${(+L.x).toFixed(1)}"></label>`
      : `<label class="lf">from<input type="number" step="0.5" data-i="${i}" data-k="a" value="${(+L.a).toFixed(1)}"></label><label class="lf">to<input type="number" step="0.5" data-i="${i}" data-k="b" value="${(+L.b).toFixed(1)}"></label>`;
    const dir = L.type === 'ramp' ? `<label class="lf">rises<select data-i="${i}" data-k="dir"><option value="up" ${L.dir !== 'down' ? 'selected' : ''}>toward the end</option><option value="down" ${L.dir === 'down' ? 'selected' : ''}>toward the start</option></select></label>` : '';
    return `<div class="loadrow"><select data-i="${i}" data-k="type" aria-label="Load ${i + 1} type">${opts}</select>${pos}${dir}<label class="lf">weight<input type="number" step="0.1" min="0" data-i="${i}" data-k="w" value="${(+L.w).toFixed(2)}"></label><button type="button" class="btn ghost sm" data-level="quiet" data-del="${i}" aria-label="Remove load ${i + 1}">×</button></div>`;
  }).join('');
}
$('loadList').addEventListener('change', ev => {
  const t = ev.target, i = +t.dataset.i, k = t.dataset.k; if (!S.loads || isNaN(i) || !S.loads[i]) return;
  const L = S.loads[i];
  if (k === 'type') {
    const was = L.type; L.type = t.value;
    if (L.type === 'point' && was !== 'point') { L.x = (+L.a + +L.b) / 2 || SPAN_MID; }
    if (L.type !== 'point' && was === 'point') { L.a = (+L.x) - 25; L.b = (+L.x) + 25; }
    if (L.type === 'ramp' && !L.dir) L.dir = 'up';
  } else if (k === 'dir') L.dir = t.value;
  else { const v = +t.value; if (!(v >= -50 && v <= 250) && k !== 'w') return; if (k === 'w') L.w = Math.max(0, v || 0); else L[k] = v; }
  update();
});
$('loadList').addEventListener('click', ev => { const b = ev.target.closest('[data-del]'); if (!b || !S.loads) return; S.loads.splice(+b.dataset.del, 1); if (!S.loads.length) S.loads = null; update(); });
$('addLoad').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) loadAdd(b.dataset.v); });
if (+S.bookWidth === 20.8) S.bookWidth = 209;   // the real book: 242 x 209 x 32 mm
if (+S.bookThick === 50.8) S.bookThick = 32;
$('bookWidth').addEventListener('change', () => { const v = +$('bookWidth').value; if (v > 0) { S.bookWidth = v; update(); } });
function paintInputs() {
  paintSeg('family', S.family); paintSeg('sideLean', S.sideLean);
  paintSeg('deskMode', S.deskMode); paintSeg('bottom', S.bottom); paintSeg('supportMode', S.supportMode); paintSeg('claw', S.claw); paintSeg('brace', S.brace); renderFocus(); ['tableThick', 'braceDepth', 'fricK', 'fricMu'].forEach(id => setVal(id, S[id])); setVal('bookWidth', S.bookWidth); renderLoads();
  $('curveRow').hidden = S.bottom === 'flat'; paintSeg('deskEnds', S.deskEnds); $('deskEnds').hidden = false; $('deskEnds').style.opacity = tr.deskPanels > 0 ? '' : '0.4'; $('deskEnds').querySelectorAll('button').forEach(b => { b.disabled = !(tr.deskPanels > 0); }); $('deskEnds').title = tr.deskPanels > 0 ? '' : 'Needs at least one desk panel'; setVal('minOverlap', S.opts.minOverlap); $('overlapRow').hidden = S.deskMode !== 'length';
  const k = tr.deskPanels;
  $('deskNote').textContent = k ? `${k} panel${k > 1 ? 's' : ''} of ${tr.info.deskWidth.toFixed(1)} mm on each desk · overall length ${tr.overall.toFixed(0)} mm` : `No desk panels · overall length ${tr.overall.toFixed(0)} mm (the bridge just reaches the desk edges)`;
  const so = tr.info.supportOffset;
  $('supNote').textContent = `${so.toFixed(0)} mm (x = ${(-so).toFixed(0)} and ${(200 + so).toFixed(0)} mm)`;
  setVal('swFS', S.mat.FS); $('swFSv').textContent = (+S.mat.FS).toFixed(1);
  setVal('swBook', (S.load.mBook1 + S.load.mBook2).toFixed(1)); $('swBookv').textContent = (S.load.mBook1 + S.load.mBook2).toFixed(2) + ' kg';
  paintSeg('pattern', S.pattern); paintSeg('vertPreset', S.vertPreset);
  setVal('name', S.name);
  [['height', S.height], ['topEnd', S.topEnd], ['botEnd', S.botEnd], ['panels', S.panels], ['ratio', S.ratio], ['sideAngle', S.sideAngle], ['bookLen', S.bookLen], ['curve', S.curve], ['deskPanels', S.deskPanels], ['supportOffset', S.supportOffset], ['overlap', S.overlap]].forEach(([k, v]) => { setVal(k, v); setVal(k + 'R', v); });
  const grid = S.family === 'grid';
  $('diagBox').hidden = !grid; $('vertBox').hidden = !grid; $('sideRow').hidden = !grid;
  paintSeg('topShape', S.topShape); $('topEndRow').hidden = S.topShape === 'flat'; $('topEndR').max = Math.max(1, +S.height); paintSeg('bookContact', S.bookContact); setVal('bookThick', S.bookThick);
  $('memberCount').textContent = `${tr.elems.length} members · ${tr.nodes.length} joints`;
  $('widthList').textContent = 'Panel widths: ' + tr.widths.map(w => w.toFixed(1)).join(' / ') + ' mm' + (hasApp() ? ` (the outer ${tr.deskPanels} on each side rest on the desks)` : '');
  const sa = tr.info.sideAngleActual;
  $('sideNote').textContent = grid ? (tr.warn.filter(w => /angle|lean/i.test(w)).join(' ') || (sa < 89.99 ? `Actual end-post angle ${sa.toFixed(1)}°, overall length ${tr.overall.toFixed(0)} mm.` : `Vertical end posts, overall length ${tr.overall.toFixed(0)} mm.`)) : '';
  setVal('mBook1', S.load.mBook1); setVal('mBook2', S.load.mBook2); setVal('nTruss', S.load.nTruss);
  setVal('FS', S.mat.FS); setVal('E', S.mat.E); setVal('rho', Math.round(S.mat.rho * 1e9)); setVal('sigT', S.mat.sigT); setVal('sigC', S.mat.sigC);
  setVal('bS', S.mat.b); setVal('hS', S.mat.h); setVal('width', S.opts.width); setVal('deflLimit', S.opts.deflLimit);
  $('crossTies').checked = !!S.opts.crossTies;
  $('resOnDraw').checked = !!S.resOnDraw; $('showForces').checked = !!S.showForces; paintStatsBox();
  $('showDims').checked = S.showDims !== false; $('showGhosts').checked = S.showGhosts !== false; $('edgeBear').checked = !!S.edgeBear;
  $('topEndR').min = $('botEndR').min = -Math.min(+S.tableThick || 0, 30);
  $('showIds').checked = S.showIds; $('showElems').checked = S.showElems; $('showDef').checked = S.showDef;
  $('defScale').value = S.defScale; $('defScaleV').textContent = S.defScale;
  $('tbLoad').textContent = `${(S.load.mBook1 + S.load.mBook2).toFixed(2)} kg × FS ${(+S.mat.FS).toFixed(1)}`;
  $('viewTitle').textContent = `${topOn() ? '3D bridge' : 'Side view'} · ${S.name}`;
  paintSide();
}

// ---------- drawing
// ---------- the variables on the drawing: dimension labels you can click, and the sweep ranges as dashed outlines
const fmt1 = v => (+v).toFixed(Math.abs((+v) % 1) > 1e-9 ? 1 : 0);
const GHOST = [
  { k: 'H', f: v => ({ height: v }), name: 'h', col: 'var(--g1)' },
  { k: 'T', f: v => ({ topEnd: v }), name: 'Δh', col: 'var(--g7)' },
  { k: 'Q', f: v => ({ botEnd: v }), name: 'Δp', col: 'var(--g8)' },
  { k: 'D', f: v => ({ curve: v, bottom: S.bottom === 'flat' ? 'parabola' : S.bottom }), name: 'p', col: 'var(--g2)' },
  { k: 'O', f: v => ({ deskMode: 'length', overlap: v, deskPanels: Math.max(1, +S.deskPanels || 1) }), name: 'overlap', col: 'var(--g3)' },
  { k: 'S', f: v => ({ supportOffset: v }), name: 'support', col: 'var(--g4)' },
  { k: 'R', f: v => ({ ratio: v }), name: 'taper', col: 'var(--g5)' },
  { k: 'A', f: v => ({ sideAngle: v }), name: 'side', col: 'var(--g6)' },
];
// how many legend lines sweepGhosts will write (the drawing makes room for them above the envelope)
function ghostRows() {
  if (typeof swOn !== 'function') return 0;
  let n = GHOST.filter(g => swOn(g.k)).length;
  if (swOn('N') && typeof SW !== 'undefined' && Object.keys(SW.panels).some(k => SW.panels[k])) n++;
  return n;
}
// legY: the truss height (mm) of the lowest legend line's baseline; the lines stack upward from there, step mm apart, in size mm text
function sweepGhosts(Y, legY, size, step) {
  if (typeof swOn !== 'function') return '';
  const out = [], F = 'IBM Plex Mono, monospace', nRows = ghostRows();
  if (legY == null) legY = 108; size = size || 3.8; step = step || 5;
  const legAt = r => Y(legY + step * (nRows - 1 - r));   // row 0 on top, the last row lowest
  let row = 0;
  GHOST.forEach(g => {
    if (!swOn(g.k)) return;
    const a0 = +$('sw' + g.k + '0').value, a1 = +$('sw' + g.k + '1').value;
    const ends = [Math.min(a0, a1), Math.max(a0, a1)];
    const st = Math.abs(+$('sw' + g.k + 's').value) || 0;
    if (st > 0 && (ends[1] - ends[0]) / st <= 60) for (let v = ends[0] + st; v < ends[1] - st / 2; v += st) {
      let t3; try { t3 = C.buildTruss(design(g.f(+v.toFixed(4)))); } catch (e) { continue; }
      out.push(`<g stroke="var(--muted)" stroke-width=".3" opacity=".35" fill="none" pointer-events="none">${t3.elems.filter(e => e.type === 'top' || e.type === 'bot' || e.type === 'end').map(e => { const p = t3.nodes[e.i], q = t3.nodes[e.j]; return `<line x1="${p[0]}" y1="${Y(p[1])}" x2="${q[0]}" y2="${Y(q[1])}"/>`; }).join('')}</g>`);
    }
    ends.forEach((v, j) => {
      let t2; try { t2 = C.buildTruss(design(g.f(v))); } catch (e) { return; }
      const segs = t2.elems.filter(e => e.type === 'top' || e.type === 'bot' || e.type === 'end').map(e => { const p = t2.nodes[e.i], q = t2.nodes[e.j]; return `<line x1="${p[0]}" y1="${Y(p[1])}" x2="${q[0]}" y2="${Y(q[1])}"/>`; }).join('');
      out.push(`<g stroke="${g.col}" stroke-width="${j ? 0.9 : 0.7}" stroke-dasharray="${j ? '4 2' : '1.4 1.4'}" fill="none" opacity=".9" pointer-events="none">${segs}</g>`);
    });
    out.push(`<text data-keep="legend" data-legend="${g.k}" x="${-48}" y="${legAt(row)}" font-size="${size}" fill="${g.col}" font-family="${F}">sweep ${g.name}: ${fmt1(ends[0])} (dotted) to ${fmt1(ends[1])} (dashed)${st > 0 ? `, grey every ${fmt1(st)}` : ''}</text>`);
    row++;
  });
  if (swOn('N')) { const ns = Object.keys(SW.panels).filter(k => SW.panels[k]); if (ns.length) { out.push(`<text data-keep="legend" data-legend="N" x="${-48}" y="${legAt(row)}" font-size="${size}" fill="var(--g8)" font-family="${F}">sweep panels: ${ns.join(', ')}</text>`); row++; } }
  return out.join('');
}
// what a screen reader says for a ✎ tag (UI-D1, #900): the words seen on it first (WCAG 2.5.3), the unit after the number, then what it is
const TAGNAMES = {
  height: ['mm', ', top chord height at mid-span'], topEnd: ['mm', ', top chord at the desk edges'], botEnd: ['mm', ', bottom chord at the desk edges'],
  curve: ['mm', ', bottom chord at mid-span'], overlap: ['mm', ' onto each desk'], deskPanels: ['mm', ' onto each desk, set by the panels on each desk'],
  supportOffset: ['mm', ' from the desk edge'], panels: ['', ' across the span'], ratio: ['', ', panel width, centre ÷ end'], sideAngle: ['', ', angle of the sides'],
};
function tagName(key, text) { const [unit, what] = TAGNAMES[key]; return (unit ? text.replace(/\d[\d.,]*/, n => n + ' ' + unit) : text) + what; }
// k >= 1 enlarges the labels' text and boxes together (UI-D7: Home keeps drawing text at 8 px or more on screen)
// Gives { svg, boxes }: the markup, and each tag's box { l, r, t, b } for words that must stay clear of the tags (RMA-122)
function dimLabels(Y, vx0, vx1, k) {
  const out = [], F = 'IBM Plex Mono, monospace', labs = [], boxes = [];
  k = Math.max(1, k || 1);
  const lab = (x, y, text, key, anchor) => {
    const tx = '✎ ' + text, w = (tx.length * 2.3 + 4) * k, x0 = anchor === 'end' ? x - w : anchor === 'start' ? x : x - w / 2;
    labs.push({ x0, y, w, tx, key, ax: x, ay: y - 1.2, y0: y });
  };
  const vdim = (x, y0, y1) => out.push(`<g stroke="var(--muted)" stroke-width=".35" pointer-events="none"><line x1="${x}" y1="${Y(y0)}" x2="${x}" y2="${Y(y1)}"/><line x1="${x - 2}" y1="${Y(y0)}" x2="${x + 2}" y2="${Y(y0)}"/><line x1="${x - 2}" y1="${Y(y1)}" x2="${x + 2}" y2="${Y(y1)}"/></g>`);
  const hdim = (x0, x1, y) => out.push(`<g stroke="var(--muted)" stroke-width=".35" pointer-events="none"><line x1="${x0}" y1="${Y(y)}" x2="${x1}" y2="${Y(y)}"/><line x1="${x0}" y1="${Y(y) - 2}" x2="${x0}" y2="${Y(y) + 2}"/><line x1="${x1}" y1="${Y(y) - 2}" x2="${x1}" y2="${Y(y) + 2}"/></g>`);
  const H = +S.height, mid = 100;
  vdim(mid + 7, 0, H); lab(mid + 9, Y(H / 2) + 1.5, `h ${fmt1(H)}`, 'height', 'start');
  if (S.topShape !== 'flat') { vdim(5, 0, +S.topEnd); lab(7, Y(+S.topEnd / 2) - 3, `Δh ${fmt1(S.topEnd)}`, 'topEnd', 'start'); }
  { const be = +S.botEnd || 0; if (Math.abs(be) > 1e-9) vdim(-4, 0, be); lab(-6, Y(be / 2) + (be < 0 ? 1.5 : 3), `Δp ${fmt1(be)}`, 'botEnd', 'end'); }
  if (S.bottom !== 'flat' && +S.curve) { vdim(mid - 7, 0, +S.curve); lab(mid - 9, Y(+S.curve / 2) + 1.5, `p ${fmt1(S.curve)}`, 'curve', 'end'); }
  else lab(mid - 9, Y(0) + 9, 'p 0 (flat)', 'curve', 'end');
  const ov = Math.max(0, tr.overlap), ovKey = S.deskMode === 'length' ? 'overlap' : 'deskPanels';
  if (ov > 0.01) { hdim(-ov, 0, -8); lab(-ov / 2, Y(-8) + 6.5, `overlap ${fmt1(ov)}`, ovKey); }
  else lab(-3, Y(-8) + 6.5, 'overlap 0', ovKey, 'end');
  const so = tr.info.supportOffset || 0;
  lab(-so - 3, Y(-17) + 6.5, `support ${fmt1(so)} back`, 'supportOffset', 'end');
  lab(30, Y(-57), `${S.panels} panels`, 'panels');
  lab(170, Y(-57), `taper ${(+S.ratio).toFixed(2)}`, 'ratio');
  if (S.family === 'grid') { const xs = tr.nodes.map(n => n[0]); lab(Math.min(...xs) - 3, Y(Math.max(H, 0) * 0.55), `side ${fmt1(tr.info.sideAngleActual)}°`, 'sideAngle', 'end'); }
  // push labels apart: each one moves down (then up) until it no longer overlaps one already placed
  if (vx0 != null) labs.forEach(L => { L.x0 = Math.max(vx0 + 1, Math.min(L.x0, vx1 - L.w - 1)); });
  const placed = [], hit = (A, B) => A.x0 < B.x0 + B.w + 1 && B.x0 < A.x0 + A.w + 1 && Math.abs(A.y - B.y) < 7 * k;
  labs.forEach(L => {
    for (let n = 0; n < 40 && placed.some(P => hit(L, P)); n++) L.y = L.y0 + (n % 2 ? -1 : 1) * 7 * k * Math.ceil((n + 1) / 2);
    placed.push(L);
  });
  labs.forEach(L => {
    const top = L.y - 4.4 * k, high = 6.2 * k;
    boxes.push({ l: L.x0, r: L.x0 + L.w, t: top, b: top + high });
    if (Math.abs(L.y - L.y0) > 0.5) out.push(`<line x1="${L.x0 + L.w / 2}" y1="${L.y - 1.2}" x2="${L.ax}" y2="${L.ay}" stroke="var(--accent)" stroke-width=".3" stroke-dasharray="1 .8" pointer-events="none"/>`);
    out.push(`<g class="dimlab" data-var="${L.key}" role="button" tabindex="0" aria-label="${tagName(L.key, L.tx.slice(2))}"><path class="tagring" display="none" fill="none"/><rect x="${L.x0}" y="${top}" width="${L.w}" height="${high}" rx="1.4" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width=".5"><title>Click to change ${L.tx.slice(2).split(' ')[0]}</title></rect><text pointer-events="none" x="${L.x0 + L.w / 2}" y="${L.y}" font-size="${3.9 * k}" font-weight="600" text-anchor="middle" fill="var(--accent)" font-family="${F}">${L.tx}</text></g>`);
  });
  return { svg: out.join(''), boxes };
}
const DIMVARS = {
  height: { label: 'h · top chord height at mid-span', unit: 'mm', sw: 'H' },
  topEnd: { label: 'Δh · top chord at the desk edges (0 = on the table corner, below 0 = against the inside face of the edge)', unit: 'mm', sw: 'T' },
  botEnd: { label: 'Δp · bottom chord at the desk edges (0 = on the table corner, below 0 = against the inside face of the edge)', unit: 'mm', sw: 'Q' },
  curve: { label: 'p · bottom chord at mid-span (− sag, + arch). Pick the curve shape under Bottom chord.', unit: 'mm', sw: 'D' },
  overlap: { label: 'overlap onto each desk (foot length)', unit: 'mm', sw: 'O' },
  deskPanels: { label: 'panels on each desk (the overlap follows the panel width; switch to "Set the overlap" to type it)', unit: '', sw: null },
  supportOffset: { label: 'support distance back from the desk edge', unit: 'mm', sw: 'S' },
  panels: { label: 'panels across the span', unit: '', sw: 'N', chips: true },
  ratio: { label: 'panel width taper (centre ÷ end)', unit: '', sw: 'R' },
  sideAngle: { label: 'angle of the sides (90 = vertical end posts)', unit: '°', sw: 'A' },
  width3d: { label: 'bridge width (centre of the front truss to centre of the back truss)', unit: 'mm', sw: 'W' },
  tilt3d: { label: 'tilt in y (+ leans in): each truss leans about its bottom line. The orange planes show the tilt while you edit it.', unit: '°', sw: 'Y' },
};
function swBox(k) { return k === 'O' ? $('swVaryOv') : $('swOn' + k); }
// ---------- adjust a parameter on the drawing: click its ✎ label, then drag. Up/down = value, left/right = sweep range, wheel = sweep step.
// Coordinates follow the drawing: up and right are positive.
const DRAGK = {   // how far one pixel of drag moves each kind of parameter, and the steps the wheel walks through
  mm: { px: 0.25, round: 0.1, steps: [0.1, 0.25, 0.5, 1, 2, 5, 10, 20] },
  ratio: { px: 0.005, round: 0.01, steps: [0.01, 0.02, 0.05, 0.1, 0.2] },
  deg: { px: 0.25, round: 0.5, steps: [0.5, 1, 2, 5, 10] },
  count: { px: 1 / 18, round: 1, steps: [1, 2] },
};
S.dragUnit = Object.assign({ mm: 1, ratio: 0.05, deg: 1, count: 1 }, S.dragUnit || {});
const UNIT_CHOICES = { mm: [0.1, 0.25, 0.5, 1, 2, 5, 10], ratio: [0.01, 0.02, 0.05, 0.1], deg: [0.5, 1, 2, 5], count: [1] };
const PX_PER_UNIT = 8;
const kindOf = key => key === 'ratio' ? 'ratio' : (key === 'sideAngle' || key === 'tilt3d') ? 'deg' : (key === 'panels' || key === 'deskPanels') ? 'count' : 'mm';
S.dragMode = S.dragMode || 'widen';
let adj = null;   // the parameter being adjusted
function dimFields(key) {
  const v = DIMVARS[key], sw = v.sw;
  return { inp: $(key), sw, chips: !!v.chips, on: !!(sw && swOn(sw)), f: sw && !v.chips ? $('sw' + sw + '0') : null, t: sw && !v.chips ? $('sw' + sw + '1') : null, s: sw && !v.chips ? $('sw' + sw + 's') : null };
}
function setInput(el, v, evName) { el.value = v; el.dispatchEvent(new Event(evName || 'change', { bubbles: true })); }
function popHost() { return typeof topOn === 'function' && topOn() ? $('c3d').parentElement : $('drawWrap'); }
function placePop(pop) {
  const wrap = popHost(); if (pop.parentElement !== wrap) wrap.appendChild(pop);
  if (popOnTop(pop)) { raisePop(pop); return; }
  const r = wrap.getBoundingClientRect();
  if (S.popPos) { pop.style.left = Math.max(0, Math.min(r.width - 60, S.popPos[0] * r.width)) + 'px'; pop.style.top = Math.max(0, Math.min(r.height - 40, S.popPos[1] * r.height)) + 'px'; return; }
  // default spot: over the right-hand desk, where there is usually nothing to read
  pop.style.left = Math.max(4, r.width - 270) + 'px'; pop.style.top = Math.max(4, r.height * 0.42) + 'px';
}
// #776 (UI-W8, UI-A21): in the window layout the open editor is above every window, in the browser's top layer (a manual popover, as
// liftPop() does for the ⓘ box), and wholly inside the page. It can be moved, so its place is worked out here and not taken from its CSS:
// S.popPos, still a share of the picture's box, or the default spot; then only as far from there as it has to go.
function popOnTop(pop) { return typeof pop.showPopover === 'function' && !!pop.closest('#stage'); }   // the classic page has no windows
let popRaf = 0;
function raisePop(pop) {
  cancelAnimationFrame(popRaf);
  const host = pop.parentElement, r = host.getBoundingClientRect();
  if (r.width) {
    if (!pop.hasAttribute('popover')) { pop.style.cssText = 'position:fixed;inset:auto;margin:0;max-height:calc(100vh - 8px)'; pop.setAttribute('popover', 'manual'); }
    // the open ☰ menu and the sheets stay above it, as before: while one shows, the editor waits in the picture's layer
    if (popWaits()) { if (pop.matches(':popover-open')) pop.hidePopover(); }
    else if (!pop.matches(':popover-open')) pop.showPopover();   // moving it to another host takes it out of the top layer too
    pop.style.overflow = pop.scrollHeight > pop.clientHeight ? 'auto' : 'visible';   // a page lower than the editor: it scrolls, and Done can still be reached
    const q = Array.isArray(S.popPos) && S.popPos.length === 2 && S.popPos.every(Number.isFinite) ? S.popPos : [Math.max(4, r.width - 270) / r.width, Math.max(4, r.height * 0.42) / r.height];
    fitPop(pop, r.left + q[0] * r.width, r.top + q[1] * r.height);
  }
  // follow the picture while it's open: the shell lays the page out again some time after a resize
  const at = () => { const b = host.getBoundingClientRect(), t = focusedToastBtn(); return [b.left, b.top, b.width, b.height, innerWidth, innerHeight, pop.offsetHeight, popWaits(), t ? [t.left, t.top, t.right, t.bottom] : ''].join(); };
  const was = at(), follow = () => { if (pop.hidden) return; if (at() !== was) raisePop(pop); else popRaf = requestAnimationFrame(follow); };
  popRaf = requestAnimationFrame(follow);
}
function popWaits() { return !!document.querySelector('#dockMenu:not([hidden]), .modal:not([hidden])'); }
function focusedToastBtn() { const a = document.activeElement; return a && a.closest('.te-toast') ? a.getBoundingClientRect() : null; }
// put the editor at x, y of the page, at least 4 px inside it, and never over a toast's button that has focus (UI-W8)
function fitPop(pop, x, y) {
  const M = 4, G = 8, W = document.documentElement.clientWidth, H = innerHeight, w = pop.offsetWidth, h = pop.offsetHeight, r = pop.parentElement.getBoundingClientRect();
  x = Math.max(M, Math.min(Math.max(x, r.left), W - w - M)); y = Math.max(M, Math.min(Math.max(y, r.top), H - h - M));
  const t = focusedToastBtn();
  if (t && x < t.right + G && x + w > t.left - G && y < t.bottom + G && y + h > t.top - G) {
    const free = [[x, t.top - G - h], [t.left - G - w, y], [t.right + G, y], [x, t.bottom + G]].filter(([a, b]) => a >= M && b >= M && a + w <= W - M && b + h <= H - M);
    free.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
    if (free.length) [x, y] = free[0];
  }
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function openDimPop(key) {
  const v = DIMVARS[key]; if (!v) return;
  adj = { key }; const F = dimFields(key), pop = $('dimPop');
  document.querySelectorAll('.dimlab').forEach(g => g.classList.toggle('act', g.dataset.var === key));
  pop.innerHTML = `<div class="dpgrip" id="dpGrip" title="Drag to move this box">⠿ move</div><b id="dpTitle">${v.label}</b>
    <span class="hint" style="margin:0">Drag on the drawing: <b>up/down</b> value · <b>left/right</b> sweep range · <b>wheel</b> sweep step. Tab moves between the boxes.</span>
    <label style="display:flex;gap:6px;align-items:center">value <input type="number" id="dpVal" step="any" value="${F.inp.value}" style="width:96px"> ${v.unit}</label>
    ${F.sw ? `<label class="check"><input type="checkbox" id="dpSw" ${F.on ? 'checked' : ''}> Sweep this</label>` : ''}
    ${F.f ? `<div class="trio" id="dpTrio"><label>from<input type="number" step="any" data-t="0" value="${F.f.value}"></label><label>to<input type="number" step="any" data-t="1" value="${F.t.value}"></label><label>step<input type="number" step="any" data-t="s" value="${F.s.value}"></label></div>
      <label style="font-size:12px">left/right drag <select id="dpMode"><option value="widen">widens / narrows the range</option><option value="to">moves the "to" end</option><option value="shift">shifts the whole range</option></select></label>` : ''}
    ${F.chips ? `<div class="chips" id="dpChips">${Object.keys(SW.panels).map(k => `<button type="button" class="chip${SW.panels[k] ? ' on' : ''}" aria-pressed="${!!SW.panels[k]}" data-pc="${k}">${k}</button>`).join('')}</div><span class="hint" style="margin:0">Panel counts the sweep tries. Tick "Sweep this" to use them.</span>` : ''}
    <div class="dpjoy"><div class="joy" id="dpJoy" title="Pull the knob: up/down changes the value, left/right the sweep range. Further = faster."><div class="knob" id="dpKnob"></div></div>
      <label style="font-size:12px">change by <input type="number" id="dpUnit" list="dpUnits" step="any" min="0" style="width:70px"> ${v.unit}<datalist id="dpUnits">${UNIT_CHOICES[kindOf(key)].map(u => `<option value="${u}"></option>`).join('')}</datalist></label></div>
    <div class="btns"><button type="button" class="btn ghost sm" id="dpShow">Show in the panel</button><button type="button" class="btn acc sm" data-level="main" id="dpClose">Done</button></div>`;
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-labelledby', 'dpTitle');   // named by its value, not modal (#900, WCAG 4.1.2)
  pop.hidden = false; placePop(pop);
  $('dpGrip').addEventListener('pointerdown', ev => {
    ev.preventDefault(); ev.stopPropagation();
    const g = $('dpGrip'); g.setPointerCapture(ev.pointerId);
    const r = pop.parentElement.getBoundingClientRect(), x0 = ev.clientX - pop.offsetLeft, y0 = ev.clientY - pop.offsetTop, top = popOnTop(pop);
    const mv = e => { if (top) { fitPop(pop, e.clientX - x0, e.clientY - y0); return; } pop.style.left = Math.max(0, Math.min(r.width - 60, e.clientX - x0)) + 'px'; pop.style.top = Math.max(0, Math.min(r.height - 30, e.clientY - y0)) + 'px'; };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); if (pop.hidden || !g.isConnected) return; /* closed while the grip was held: its place stays (#900) */ S.popPos = [(pop.offsetLeft - (top ? r.left : 0)) / r.width, (pop.offsetTop - (top ? r.top : 0)) / r.height]; save(); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
  });
  const kind = kindOf(key);
  $('dpUnit').value = S.dragUnit[kind];
  $('dpUnit').addEventListener('change', () => { const u = +$('dpUnit').value; if (u > 0) { S.dragUnit[kind] = kind === 'count' ? Math.max(1, Math.round(u)) : u; save(); } $('dpUnit').value = S.dragUnit[kind]; });
  if ($('dpChips')) $('dpChips').addEventListener('click', ev => {
    const b = ev.target.closest('[data-pc]'); if (!b) return;
    const src = [...$('swPanels').querySelectorAll('button')].find(x => x.textContent === b.dataset.pc); if (src) src.click();
    refreshPop();
  });
  // a number still being typed is entered as Shift+Tab leaves its box, which draws the 2D tags again, and the next stop back is one of them: it is
  // entered first, so focus lands on a tag that is still there
  $('dpVal').addEventListener('keydown', ev => { const q = $('dpVal'); if (ev.key === 'Tab' && ev.shiftKey && q.value !== q.agreed) { q.blur(); q.focus({ preventScroll: true }); } });
  joystick(key);
  if ($('dpMode')) { $('dpMode').value = S.dragMode; $('dpMode').addEventListener('change', () => { S.dragMode = $('dpMode').value; save(); }); }
  $('dpVal').inUse = F.inp; if ($('dpTrio')) $('dpTrio').querySelectorAll('input').forEach(q => { q.inUse = $('sw' + F.sw + q.dataset.t); });
  $('dpVal').addEventListener('change', () => { const q = $('dpVal'); if (backIfEmpty(q)) return; setInput(F.inp, q.value); showInUse(q); });   // 9999 for h goes in as 200, and the box says 200
  if ($('dpSw')) $('dpSw').addEventListener('change', () => { const box = swBox(F.sw); box.checked = $('dpSw').checked; box.dispatchEvent(new Event('change', { bubbles: true })); refreshPop(); renderDrawing(); });
  if ($('dpTrio')) $('dpTrio').querySelectorAll('input').forEach(q => q.addEventListener('change', () => { if (backIfEmpty(q)) return; const src = popSrc(q); setInput(src, q.value, 'input'); src.dispatchEvent(new Event('change', { bubbles: true })); showInUse(q); updateSweepCount(); renderDrawing(); }));   // 'input' saves the range and counts it, 'change' offers Undo (UI-W10)
  $('dpShow').addEventListener('click', () => {
    closeAdj(); const det = F.inp.closest('details'); if (det) det.open = true;
    const row = F.inp.closest('.row') || F.inp; row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 1600);
  });
  $('dpClose').addEventListener('click', leaveAdj);
  // Ctrl+Z / ⌘Z in one of these boxes (#739, UI-I8, UI-W10). The page writes into the box that has focus, and the browser's text undo would then
  // replay old typing on top of that (70 → 7070). So while the box shows the number it last agreed on with the bridge, the key presses the toast's
  // own Undo, if one is up, and the browser's undo and redo do nothing. While a number is half typed, the browser's own undo stays
  [$('dpVal'), ...pop.querySelectorAll('#dpTrio input')].forEach(q => {
    const agreed = () => q.value === q.agreed;
    q.addEventListener('keydown', ev => {
      const k = String(ev.key).toLowerCase(), z = k === 'z';
      if (ev.altKey || !(ev.ctrlKey || ev.metaKey) || !(z || (k === 'y' && ev.ctrlKey && !ev.metaKey)) || !agreed()) return;
      ev.preventDefault();
      const box = z && !ev.shiftKey && window.__shell && window.__shell.toasts && window.__shell.toasts.el, undo = box && !box.hidden && box.querySelector('[data-undo]');
      if (undo) undo.click();
    });
    q.addEventListener('beforeinput', ev => { if (/^history(Undo|Redo)$/.test(ev.inputType) && agreed()) ev.preventDefault(); });   // the same from the browser's own menu
  });
  $('drawWrap').classList.add('adjusting');
  refreshPop();
  // opened from a ✎ tag by the keyboard, in 2D or 3D: focus goes into the editor (UI-D1, WCAG 2.1.1). The 3D tags are drawn again next, so that
  // tag goes away with its focus; left on the page, the next Tab would land on another tag and the focusin rule below would close the editor
  const from = document.activeElement;
  if (popOnTop(pop) && from && from.matches('.d3lab:focus-visible, .dimlab:focus-visible')) $('dpVal').focus({ preventScroll: true });
}
// the editor's number boxes (#509): 'value', and the sweep's from / to / step. Each shows the number in use, which is in its box in Inputs
// (inUse, set as the editor opens: closing it with the cursor in a box sends that box's 'change' when adj is already null)
function popSrc(q) { return q.inUse || null; }
function showInUse(q) { const src = popSrc(q); if (!src) return; if (q.value !== src.value) q.value = src.value; q.agreed = q.value; }
// a box left empty holds no number: it takes back the one in use, and nothing is entered
function backIfEmpty(q) { if (q.value !== '' || !popSrc(q)) return false; showInUse(q); return true; }
// the box the cursor is in follows too, unless a number is half typed there: its text is then not the one it last agreed on with the bridge
function followBox(q) { if (document.activeElement !== q || q.value === q.agreed) showInUse(q); }
function refreshPop() {   // keep the editor's boxes in step with a drag, an Undo, an opened bridge
  if (!adj) return; const F = dimFields(adj.key);
  if ($('dpVal')) followBox($('dpVal'));
  if ($('dpChips')) $('dpChips').querySelectorAll('[data-pc]').forEach(b => { const on = !!SW.panels[b.dataset.pc]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  if ($('dpSw')) $('dpSw').checked = swOn(F.sw);
  if ($('dpTrio')) $('dpTrio').querySelectorAll('input').forEach(followBox);
}
function closeAdj() { const was = adj && adj.key; adj = null; const pop = $('dimPop'); pop.hidden = true; cancelAnimationFrame(popRaf); pop.removeAttribute('popover'); pop.style.cssText = ''; $('drawWrap').classList.remove('adjusting'); document.querySelectorAll('.dimlab.act').forEach(g => g.classList.remove('act')); if (was && typeof draw3D === 'function') draw3D(); }
// Esc and Done (#900, UI-W8): focus that was inside the editor goes back to its ✎ tag, the one on screen (2D or 3D). The tags are drawn again as it closes, and once more
// when a number still being typed is entered, so the box is left first and the tag is looked up last
function leaveAdj() {
  const a = document.activeElement, key = adj && $('dimPop').contains(a) ? adj.key : null; closeAdj();
  const tag = () => [...document.querySelectorAll(`.d3labs [data-var="${key}"], #draw .dimlab[data-var="${key}"]`)].find(t => t.getClientRects().length);
  if (!key || !tag()) return;
  a.blur(); const t = tag(); if (t) t.focus({ preventScroll: true });
}
// it is above the windows now, so it closes when the keyboard takes focus on to a control outside it (UI-W8): it never hides the control that
// has focus (WCAG 2.4.11). Its own ✎ tag, the picture and a toast don't count as outside; a mouse press has its own rule (the click listener below)
document.addEventListener('focusin', ev => {
  const t = ev.target; if (!adj || !popOnTop($('dimPop')) || !t.matches(':focus-visible')) return;
  if (t.closest('#dimPop, .te-toast, .dimlab.act, .d3lab.act') || t.contains($('dimPop')) || t === $('c3d')) return;
  closeAdj();
  if (!t.isConnected && t.matches('.d3lab')) { const b = document.querySelector(`.d3labs [data-var="${t.dataset.var}"]`); if (b) b.focus({ preventScroll: true }); }   // closing it draws the 3D tags again: focus stays on this one
});
const rnd = (v, r) => +(Math.round(v / r) * r).toFixed(4);
let dragRaf = 0;
// a drag begins with the cursor in one of the editor's boxes (#509): it leaves the box first, so a number typed there is entered, the
// drag starts from it, and the box follows the drag. A box left empty takes back the number in use, never 0.
function leavePopBox() {
  const a = document.activeElement; if (!adj || !$('dimPop').contains(a)) return;
  if (a.type === 'number') backIfEmpty(a);
  a.blur();
}
$('drawWrap').addEventListener('pointerdown', ev => {
  if (!adj || ev.button !== 0 || ev.target.closest('.dimpop') || ev.target.closest('.dimlab') || ev.target.closest('.infobtn') || ev.target.closest('.infobox') || ev.target.closest('.navpad')) return;
  leavePopBox();
  const F = dimFields(adj.key);
  adj.drag = { x: ev.clientX, y: ev.clientY, v0: +F.inp.value, f0: F.f ? +F.f.value : 0, t0: F.t ? +F.t.value : 0, on0: F.on };
  $('drawWrap').setPointerCapture(ev.pointerId); ev.preventDefault();
});
$('drawWrap').addEventListener('pointermove', ev => {
  if (!adj || !adj.drag) return;
  const d = adj.drag, F = dimFields(adj.key), unit = S.dragUnit[kindOf(adj.key)];
  let dy = d.y - ev.clientY, dx = ev.clientX - d.x;   // up and right are positive
  // lock to whichever direction moved more, so the hand does not have to go perfectly straight
  if (!d.axis && Math.abs(dx) + Math.abs(dy) > 8) d.axis = Math.abs(dy) >= Math.abs(dx) ? 'v' : 'h';
  if (d.axis === 'v') dx = 0; else if (d.axis === 'h') dy = 0; else return;
  cancelAnimationFrame(dragRaf);
  dragRaf = requestAnimationFrame(() => applyDelta(d, F, Math.trunc(dy / PX_PER_UNIT) * unit, Math.trunc(dx / PX_PER_UNIT) * unit, unit));
});
// move the value by dv and the sweep range by ds (both already whole units), starting from the values when the drag began.
// A drag back to its start (#509) puts back exactly what it started from, unrounded: the value, or the range and whether the sweep
// was on. Only a drag along one direction (d.axis) does that; the joystick sets none, and one of its two steps is always zero.
function applyDelta(d, F, dv, ds, unit) {
  {
    if (dv) { const nv = rnd(d.v0 + dv, unit); if (+F.inp.value !== nv) setInput(F.inp, nv); }
    else if (d.axis === 'v' && +F.inp.value !== d.v0) setInput(F.inp, d.v0);
    if (F.f && ds) {
      let f = d.f0, t = d.t0;
      if (!d.on0) { f = d.v0; t = d.v0; }   // starting a sweep: the range grows out of the current value
      if (S.dragMode === 'widen') { const c = d.on0 ? (d.f0 + d.t0) / 2 : d.v0, hw = Math.max(0, (d.on0 ? (d.t0 - d.f0) / 2 : 0) + ds); f = c - hw; t = c + hw; }   // each end moves one unit per unit of drag
      else if (S.dragMode === 'to') t = Math.max(f, t + ds);
      else { f += ds; t += ds; }
      f = rnd(f, unit); t = rnd(t, unit);
      const box = swBox(F.sw), want = t - f > 1e-9;
      if (box.checked !== want) { box.checked = want; box.dispatchEvent(new Event('change', { bubbles: true })); }
      if (want) { setInput(F.f, f, 'input'); setInput(F.t, t, 'input'); updateSweepCount(); }
      renderDrawing(); if (typeof draw3D === 'function') draw3D();
    } else if (F.f && d.axis === 'h') {
      const box = swBox(F.sw), was = [box.checked, +F.f.value, +F.t.value];
      if (was[0] !== d.on0) { box.checked = d.on0; box.dispatchEvent(new Event('change', { bubbles: true })); }
      if (was[0] !== d.on0 || was[1] !== d.f0 || was[2] !== d.t0) { setInput(F.f, d.f0, 'input'); setInput(F.t, d.t0, 'input'); updateSweepCount(); renderDrawing(); if (typeof draw3D === 'function') draw3D(); }
    }
    refreshPop();
  }
}
// the joystick: pull the knob; the further it goes, the faster the value (up/down) or sweep range (left/right) changes
function joystick(key) {
  const joy = $('dpJoy'), knob = $('dpKnob'); let timer = null, off = [0, 0], start = null;
  const R = 22;
  const tick = () => {
    if (!adj || adj.key !== key) return;
    const F = dimFields(key), unit = S.dragUnit[kindOf(key)];
    const ax = Math.abs(off[1]) >= Math.abs(off[0]) ? 'v' : 'h', mag = Math.max(Math.abs(off[0]), Math.abs(off[1]));
    if (mag < 5) return;
    const n = mag > 18 ? 3 : mag > 11 ? 2 : 1, sgn = ax === 'v' ? Math.sign(-off[1]) : Math.sign(off[0]);
    const base = { v0: +F.inp.value, f0: F.f ? +F.f.value : 0, t0: F.t ? +F.t.value : 0, on0: !!(F.sw && swOn(F.sw)) };
    applyDelta(base, F, ax === 'v' ? sgn * n * unit : 0, ax === 'h' ? sgn * n * unit : 0, unit);
  };
  joy.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); joy.setPointerCapture(ev.pointerId); const r = joy.getBoundingClientRect(); start = [r.left + r.width / 2, r.top + r.height / 2]; timer = setInterval(tick, 140); });
  joy.addEventListener('pointermove', ev => {
    if (!start) return;
    let x = ev.clientX - start[0], y = ev.clientY - start[1]; const L = Math.hypot(x, y); if (L > R) { x *= R / L; y *= R / L; }
    // snap the knob to the bigger direction
    if (Math.abs(y) >= Math.abs(x)) x = 0; else y = 0;
    off = [x, y]; knob.style.transform = `translate(${x}px, ${y}px)`;
  });
  const stop = () => { start = null; off = [0, 0]; knob.style.transform = ''; clearInterval(timer); timer = null; save(); };
  joy.addEventListener('pointerup', stop); joy.addEventListener('pointercancel', stop);
}
// pan the side view with the pan button (right or middle by default)
(function () {
  let pd = null;
  $('drawWrap').addEventListener('contextmenu', ev => { if (!ev.target.closest('.dimpop')) ev.preventDefault(); });
  $('drawWrap').addEventListener('mousedown', ev => {
    if (ev.target.closest('.dimpop') || ev.target.closest('.navpad') || ev.target.closest('.infobox')) return;
    if (!bridgeLive() || navMode(ev, false) !== 'pan' || (ev.button === 0 && adj)) return;
    ev.preventDefault(); ev.stopPropagation(); pd = { x: ev.clientX, y: ev.clientY, px: v2.px, py: v2.py };
  }, true);
  window.addEventListener('mousemove', ev => { if (!pd) return; const r = $('draw').getBoundingClientRect(), b = renderDrawing.base, k = (b[2] / v2.zoom) / r.width; v2.px = pd.px + (ev.clientX - pd.x) * k; v2.py = pd.py + (ev.clientY - pd.y) * k; applyV2(); });
  window.addEventListener('mouseup', () => { pd = null; });
  $('drawWrap').tabIndex = -1;
  $('drawWrap').addEventListener('keydown', ev => { if (adj || !bridgeLive()) return; const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', F6: 'home', Home: 'home' }[ev.key]; if (m) { ev.preventDefault(); nav2D(m); } });
})();
var padDraw = addNavPad($('drawWrap'), nav2D);
(function () {
  let down = null;
  $('drawWrap').addEventListener('mousedown', ev => { down = ev.button === 0 ? { x: ev.clientX, y: ev.clientY } : null; });
  $('drawWrap').addEventListener('click', ev => {
    if (!down || adj || !bridgeLive() || keys().click2d === 'none') return;
    const moved = Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 4; down = null;
    if (moved || ev.target.closest('.dimlab, .mem, .navpad, .infobtn, .infobox, .dimpop')) return;
    if (v2.zoom !== 1 || v2.px || v2.py) nav2D('home');
  });
})();
// UI-A23 (BPD-42, #673): while something is highlighted outside a text box, one click on empty picture (no member, joint, dot or
// ✎ under it) only clears the highlight: no deselect, no preview, no load, no Home, no pan. A click on a key or control, or on
// something in the picture, clears it as usual and does its own action. Each picture says what is "something" under the pointer:
// the drawing here, the charts in 70-charts.js, the 3D bridge and the curve in 80-view3d.js (hlPics.push). The press is decided on
// pointerdown, before the browser would clear the highlight itself, and every event of that one click is eaten. Only real
// pointer and mouse events are eaten (isTrusted, and a click with a press count or a pointer type), so a keyboard Enter or a
// scripted click still acts; a lost press (pointercancel, the window losing focus) or any key disarms it (BPD-43, TE-B-1509).
const hlPics = [];   // [element, ev => true when something is under the pointer]
const hlShowing = () => { const s = window.getSelection && getSelection(), a = document.activeElement;
  if (!s || !s.rangeCount || s.isCollapsed) return false;
  return !(a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' || a.isContentEditable)); };
const hlCtl = '.navpad, .navcube, .infobtn, .infobox, .dimpop, .dimlab, button, a, input, select, label, [role=button]';
hlPics.push([$('drawWrap'), ev => !!ev.target.closest('.mem, ' + hlCtl)]);
(function () {
  let eat = false;
  const fromPointer = ev => ev.isTrusted && (ev.type.startsWith('pointer') || ev.type.startsWith('mouse') || ev.detail > 0 || !!ev.pointerType);
  const stop = ev => { if (!eat || !fromPointer(ev)) return; ev.preventDefault(); ev.stopImmediatePropagation(); if (ev.type === 'click') eat = false; };
  const disarm = () => { eat = false; };
  window.addEventListener('pointercancel', disarm, true); window.addEventListener('blur', disarm); window.addEventListener('keydown', disarm, true);
  window.addEventListener('pointerdown', ev => {
    eat = false;
    if (ev.button !== 0 || !ev.isPrimary || !hlShowing()) return;
    const pic = hlPics.find(([el]) => el && el.contains(ev.target)); if (!pic || pic[1](ev)) return;
    eat = true; getSelection().removeAllRanges(); stop(ev);
  }, true);
  ['mousedown', 'pointermove', 'mousemove', 'pointerup', 'mouseup', 'click', 'dblclick'].forEach(t => window.addEventListener(t, ev => {
    if ((t === 'pointermove' || t === 'mousemove') && !ev.buttons) return; stop(ev); }, true));
})();
// a drag ends when the pointer is up, and when the system takes the pointer away (pointercancel, e.g. a touch it cancels; #509)
['pointerup', 'pointercancel'].forEach(n => $('drawWrap').addEventListener(n, ev => { if (adj && adj.drag) { adj.drag = null; try { $('drawWrap').releasePointerCapture(ev.pointerId); } catch (e) {} save(); } }));
(function () {   // the same up/down and left/right drag on the 3D bridge, while a ✎ label is open
  const cv = $('c3d');
  cv.addEventListener('pointerdown', ev => {
    if (!adj || ev.button !== 0) return;
    leavePopBox();
    const F = dimFields(adj.key);
    adj.drag = { x: ev.clientX, y: ev.clientY, v0: +F.inp.value, f0: F.f ? +F.f.value : 0, t0: F.t ? +F.t.value : 0, on0: F.on };
    cv.setPointerCapture(ev.pointerId); ev.preventDefault();
  });
  cv.addEventListener('pointermove', ev => {
    if (!adj || !adj.drag) return;
    const d = adj.drag, F = dimFields(adj.key), unit = S.dragUnit[kindOf(adj.key)];
    let dy = d.y - ev.clientY, dx = ev.clientX - d.x;
    if (!d.axis && Math.abs(dx) + Math.abs(dy) > 8) d.axis = Math.abs(dy) >= Math.abs(dx) ? 'v' : 'h';
    if (d.axis === 'v') dx = 0; else if (d.axis === 'h') dy = 0; else return;
    cancelAnimationFrame(dragRaf);
    dragRaf = requestAnimationFrame(() => applyDelta(d, F, Math.trunc(dy / PX_PER_UNIT) * unit, Math.trunc(dx / PX_PER_UNIT) * unit, unit));
  });
  ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, ev => { if (adj && adj.drag) { adj.drag = null; try { cv.releasePointerCapture(ev.pointerId); } catch (e) {} save(); } }));
})();
function bridgeLive() { return typeof fsEl !== 'undefined' && fsEl === '#sideSheet'; }   // the bridge view only moves in full screen
$('drawWrap').addEventListener('wheel', ev => {
  if (!adj) { if (!bridgeLive() || ev.target.closest('.navpad') || ev.target.closest('.infobox')) return; ev.preventDefault(); const svg = $('draw'), r = svg.getBoundingClientRect(), b = v2Box(); if (!b) return;
    // zoom around the pointer
    const vb = svg.viewBox.baseVal, fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height, z0 = v2.zoom;
    v2.zoom = Math.max(0.5, Math.min(8, v2.zoom * (wheelDir(ev) > 0 ? 1.15 : 1 / 1.15)));
    const w1 = b[2] / v2.zoom, h1 = b[3] / v2.zoom, cx = vb.x + fx * vb.width, cy = vb.y + fy * vb.height;
    v2.px = b[0] + (b[2] - w1) / 2 - (cx - fx * w1); v2.py = b[1] + (b[3] - h1) / 2 - (cy - fy * h1); void z0; applyV2(); return; }
  const F = dimFields(adj.key); if (!F.s) return;
  ev.preventDefault();
  const K = DRAGK[kindOf(adj.key)], cur = Math.abs(+F.s.value) || K.steps[0];
  let i = K.steps.findIndex(s => s >= cur - 1e-9); if (i < 0) i = K.steps.length - 1;
  i = Math.max(0, Math.min(K.steps.length - 1, i + (ev.deltaY < 0 ? 1 : -1)));
  setInput(F.s, K.steps[i], 'input'); updateSweepCount(); renderDrawing(); refreshPop();
}, { passive: false });
// #776 (UI-W8): in the window layout an open pop-up is above every window. The picture's layer sits under the windows, so no z-index
// inside it can win: while the pop-up shows it is in the browser's top layer (a manual popover), at the spot its own CSS gives it. It
// keeps its place in the DOM, so the code that opens and closes it (its hidden attribute), the theme's colours and focus don't change.
function liftPop(el) {
  if (!el || typeof el.showPopover !== 'function') return;
  let raf = 0;
  const at = () => { const r = el.parentElement.getBoundingClientRect(); return `${r.left},${r.top},${r.width},${r.height}`; };
  const place = () => {
    cancelAnimationFrame(raf); el.removeAttribute('popover'); el.style.cssText = '';
    if (el.hidden || !el.closest('#stage')) return;   // the classic page has no windows, so nothing to rise above
    const r = el.getBoundingClientRect(); if (!r.width) return;
    el.style.cssText = `position:fixed;inset:auto;left:${r.left}px;top:${r.top}px;width:${r.width}px;box-sizing:border-box;margin:0;overflow:visible;color:${getComputedStyle(el).color}`;
    el.setAttribute('popover', 'manual'); el.showPopover();
    // follow its button while it's open: the shell lays the windows out again some time after a resize
    const was = at(), follow = () => { if (at() !== was) place(); else raf = requestAnimationFrame(follow); };
    raf = requestAnimationFrame(follow);
  };
  new MutationObserver(place).observe(el, { attributes: true, attributeFilter: ['hidden'] });
}
liftPop($('infoBox'));
$('infoBox').addEventListener('mousedown', ev => ev.preventDefault());   // a press inside keeps focus where it was, so the focusin line below doesn't close the box (UI-W8)
// the box is above the windows now, so it closes when focus moves on: it never hides the control that has focus (WCAG 2.4.11)
document.addEventListener('focusin', ev => { if (!ev.target.closest('#infoBox') && !ev.target.closest('#infoBtn')) $('infoBox').hidden = true; });
$('infoBtn').addEventListener('click', ev => { ev.stopPropagation(); $('infoBox').hidden = !$('infoBox').hidden; });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { leaveAdj(); $('infoBox').hidden = true; } });
// a click outside the editor closes it. The click's own path says where it was: the top bar and a toast draw their keys again on the press, so
// the key itself may be gone from the page by now (#234)
const POP_INSIDE = '#drawWrap, #dimPop, #c3d, .d3labs, #dock, .te-toast';
document.addEventListener('click', ev => { if (adj && ev.isTrusted && !ev.composedPath().some(e => e.matches && e.matches(POP_INSIDE))) closeAdj(); if (ev.isTrusted && !ev.target.closest('.infobox') && !ev.target.closest('.infobtn')) $('infoBox').hidden = true; });   // ⓘ: only a person's click; the start-up sweep's own $('runSweep').click() bubbles here too (as BPD-39)
var v2 = { zoom: 1, px: 0, py: 0 };
// results written over the drawing (an HTML layer, so the drawing keeps its size); determinacy sits top left, clear of the view pad
// in full screen the View bar and the options bar float over the top of the bridge; the results sit just below them
function fsTopPad() {
  if (typeof fsEl === 'undefined' || fsEl !== '#sideSheet') return 0;
  const top = $('fsFill').getBoundingClientRect().top; let low = top;
  [$('dock'), $('fsBar')].forEach(el => { if (!el || el.hidden) return; const r = el.getBoundingClientRect(); if (r.height > 0) low = Math.max(low, r.bottom); });
  return Math.max(0, low - top + 4);
}
function paintResOverlay() {
  let ov = $('resOv'); if (!ov) { ov = document.createElement('div'); ov.id = 'resOv'; ov.className = 'resov'; $('drawWrap').appendChild(ov); }
  ov.style.cssText = ''; ov.hidden = !(S.resOnDraw && res && res.stable); if (ov.hidden) return;
  ov.style.setProperty('--ovtop', fsTopPad() + 'px');
  const nr = noResultNow(), need = (S.load.mBook1 + S.load.mBook2) * S.mat.FS, c = ok => nr ? 'var(--ink)' : ok ? 'var(--ok)' : 'var(--bad)';   // UI-I10: no pass or fail colour without a result
  const box = (cls, big, small, col) => `<div class="${cls}"><b style="color:${col}">${big}</b><span>${small}</span></div>`;
  const wood = box('bl', `${res.wood.toFixed(0)} mm`, 'wood used ΣL', 'var(--accent)');
  const cap = nr ? box('tc', '—', 'capacity · ' + noResultWords(nr), 'var(--ink)')   // UI-I10: never a kg while there is no result
    : box('tc', `${res.capKg.toFixed(1)} kg`, `capacity · needs ${need.toFixed(1)}`, c(res.capKg >= need - 1e-9));
  // UI-A13 (1.5.60, #860): where the windows leave Home a free part, the callouts already give the determinacy and the deflection, so only the
  // wood and the capacity are added, side by side 8 px under the callouts. The place comes from the Home box, not from where the callout is on
  // the screen now, so zoom and pan don't move them. A flex row, so a font that loads late can't push one box over the other
  // (RMA-128: while the view is zoomed or panned, it is the Home box for Inputs as it is now, not for Inputs as it was at the last fit)
  const now = homeIn !== null && homeIn !== homeInputs() ? homeNow() : { home: renderDrawing.home, svg: $('draw') };
  const home = now.home, det = home && now.svg.querySelector('[data-callout="det"] rect');
  if (det) {
    const at = k => +det.getAttribute(k), a = $('draw').getBoundingClientRect(), o = ov.getBoundingClientRect();
    ov.innerHTML = wood + cap;
    ov.style.cssText = `display:flex;align-items:flex-start;gap:8px;padding:${(at('y') + at('height') - home[1]) * home.s + a.top - o.top + 8}px 0 0 ${(at('x') - home[0]) * home.s + a.left - o.left}px`;
    [...ov.children].forEach(e => { e.style.cssText = 'position:static;transform:none;flex:none;text-align:left;background:var(--sheet)'; });
    return;
  }
  ov.innerHTML = box('tl', `${res.m + res.r} vs ${2 * res.j}`, `m + r vs 2j · ${res.det}`, 'var(--ink)')
    + cap
    + box('bc', `D ${res.midDefl.toFixed(3)} mm`, `deflection · limit ${S.opts.deflLimit}`, c(res.deflOK))
    + wood;
}
// Where Home would put the drawing with Inputs (and the state badge) as they are now, while a zoomed or panned view keeps its own older fit
// (UI-A13, UI-D7, #860): the same steps as renderDrawing() and Home, in a hidden copy of #draw. Nothing on the screen or in the page's
// own fit changes: homeIn, homeBadge and homeClear's memo are put back. Costs one more drawing, so it is asked only when homeIn is out of date.
function homeNow() {
  const was = [homeIn, homeBadge, homeClearMemo], svg = $('draw').cloneNode(false); svg.removeAttribute('id');
  svg.style.cssText += ';position:absolute;left:0;top:0;visibility:hidden;pointer-events:none'; $('drawWrap').appendChild(svg);
  try {
    homeIn = homeInputs(); homeBadge = homeBadgeBox();
    const design = currentDesign(), opts = { hl: -1, ghosts: S.showGhosts !== false, dims: S.showDims !== false, results: true, fit: true };
    let d = drawingSVG(design, opts); svg.innerHTML = d.svg; if (d.home) d = homeClear(svg, design, opts, d);
    return { home: d.home || null, svg };
  } finally { svg.remove(); [homeIn, homeBadge, homeClearMemo] = was; }
}
// ---------- UI-D7: Home frames the drawing in the part of the stage the windows leave free in their DEFAULT homes (#503)
// The free box is worked out from where the shell puts the windows by default (the Drawing window as icons on the right under the
// view control, the sweep bar at the bottom), never from where they are now: moving or folding those never refits, only Home (and a
// new render: the first view, a new bridge) does. The one window it follows is Inputs (UI-D7 1.5.15, TE-B-805, BPD-23): the shell's
// inputsMode() says W (words: today's fit), I (icons), T (its edge tab) or P (behind the full-screen Inputs page, UI-S3), and the
// shell redraws when that changes. homeIn is the mode the Home box was last fitted to: it follows the shell only while the view is at
// Home (or on Home itself, nav2D), so a zoomed or panned view (UI-V8) is left alone when Inputs changes. Nothing is saved. The top bar and the results card sit above the drawing; the view
// control doesn't move, so it is measured. A free box under 480 px wide (phone) gives null: the drawing then fits the whole stage.
var HOMEFIT = { M: 12, margin: 16, minW: 480, sweepH: 96, tab: 28 };
var homeIn = null;
// BPD-41 (UI-D7 1.5.24, Brian D30.1 b): the PIP's DEFAULT home box (bottom right, 360 x 240, viewport px), never where it is now or its state
function homePipBox() { const sh = window.__shell, b = sh && sh.pipDefault; return b && isFinite(b.l) && isFinite(b.t) ? b : null; }
// #810 (UI-D7, UI-A13): the state badge's room under the results card on a visit that has shown it (shell.js badgeHome), else null.
// Like homeIn, the drawing takes it up only while the view is at Home, so a zoomed or panned view is left alone.
var homeBadge = null;
function homeBadgeBox() { const sh = window.__shell, b = sh && sh.badgeHome; return b && isFinite(b.l) && isFinite(b.b) ? b : null; }
function homeInputs() { const sh = window.__shell; const m = sh && typeof sh.inputsMode === 'function' ? sh.inputsMode() : 'W'; return 'WITP'.includes(m) && m ? m : 'W'; }
function homeFree() {
  const stage = document.getElementById('stage'), svg = $('draw');
  if (!stage || !stage.querySelector('.s-pan[data-win="inputs"]') || !svg) return null;   // the classic layout has no windows
  if (window.__shell && window.__shell.state && window.__shell.state.place && window.__shell.state.place !== 'truss') return null;
  const sr = svg.getBoundingClientRect(); if (!(sr.width > 0 && sr.height > 0)) return null;
  const vw = innerWidth, vh = innerHeight, M = HOMEFIT.M, box = el => { const r = el && el.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : null; };
  // the default homes follow UI-W15 (ui-spec 1.5.12): Inputs up to 400 px and never over 40 % of the page, but on a stage under 1100 px
  // the side windows' default home is the icons state (52 px), so Inputs counts as icons there (#470 makes the shell open it that way)
  // Inputs as icons is its 52 px column; as its edge tab or behind the Inputs page only the 28 px tab's room is kept (UI-W15, ART-K8)
  if (homeIn === null || (v2.zoom === 1 && !v2.px && !v2.py)) homeIn = homeInputs();
  const iW = homeIn === 'I' || (homeIn === 'W' && vw < 1100) ? 52 : homeIn === 'W' ? Math.floor(Math.min(400, vw - 2 * M, vw * 0.4)) : 0;
  let l = iW ? M + iW : HOMEFIT.tab, r = vw - M - 56, t = sr.top, bt = sr.bottom;
  const pad = box(document.querySelector('#drawWrap .navpad')); if (pad) r = Math.min(r, pad.left);
  // the sweep bar's default home is its bar alone (Sweep settings closed) at the bottom. Its height is a fixed allowance, never measured,
  // so a theme with a taller bar or an open Sweep settings never moves the drawing (UI-T2: a theme changes no meaning or position).
  bt = Math.min(bt, vh - M - HOMEFIT.sweepH);
  l = Math.max(l, sr.left); r = Math.min(r, sr.right);
  if (r - l < HOMEFIT.minW || bt - t < 120) return null;
  const f = { l, t, r, b: bt, svg: sr, wide: vw >= 1024 };
  // BPD-41 (UI-D7 1.5.24, Brian D30.1 b; replaces the UIE-18 reserve from #644): the free area ignores the PIP, so Home fits as if there were
  // no PIP. The old way round the PIP's default box (stop above it, or stop left of it, the bigger fit) is kept only as the floor: Home is
  // never smaller than that alpha.12 fit (homeFit's s12). Callouts, the sweep legend, supports, books and the pile are kept off the box by homeClear.
  const pip = homePipBox();
  if (pip && pip.l < r && pip.r > l && pip.t < bt && pip.b > t)
    f.alts12 = [{ l, t, r, b: Math.min(bt, pip.t) }, { l, t, r: Math.min(r, pip.l), b: bt }].filter(a => a.r - a.l >= HOMEFIT.minW && a.b - a.t >= 120);
  return f;
}
// the viewBox (whole svg) that puts the drawing's box b = [x, y, w, h] inside the free box, centred, with the 16 px margin.
// sCap (BPD-41): a smaller scale to fit at, when sliding can't clear the PIP's box (homeClear); never below the alpha.12 fit s12.
function homeFit(b, sCap) {
  const f = homeFree(); if (!f || !b) return null;
  const m = HOMEFIT.margin, scale = a => Math.min((a.r - a.l - 2 * m) / b[2], (a.b - a.t - 2 * m) / b[3]);
  const fw = f.r - f.l - 2 * m, fh = f.b - f.t - 2 * m; if (fw <= 0 || fh <= 0) return null;
  const s0 = Math.min(fw / b[2], fh / b[3]);
  const s12 = Math.min(s0, f.alts12 && f.alts12.length ? Math.max(...f.alts12.map(scale)) : s0);
  const s = sCap > 0 ? Math.max(s12, Math.min(s0, sCap)) : s0, W = f.svg.width / s, H = f.svg.height / s;
  const cx = (f.l + f.r) / 2 - f.svg.left, cy = (f.t + f.b) / 2 - f.svg.top;
  const v = [b[0] + b[2] / 2 - cx / s, b[1] + b[3] / 2 - cy / s, W, H];
  v.s = s; v.wide = f.wide;   // screen px per mm at Home, and whether the text floors apply (stage 1024 px or wider)
  v.s0 = s0; v.s12 = s12; v.f = f; v.b = b;   // the no-PIP scale, the alpha.12 floor, the free box and the drawing's box (homeClear)
  return v;
}
// BPD-41 (UI-D7 1.5.24): what must stay off the PIP's default box, as drawn (getBBox, svg units): [data-keep] = support (the end joint and
// the desk corner under it), books, pile (8 px clear), callout, legend (not under it). Each item is kept in svg units with its px gap g.
function homeKeep(svg) {
  return [...svg.querySelectorAll('[data-keep]')].map(e => { let bb; try { bb = e.getBBox(); } catch (x) { return null; }
    return bb && (bb.width > 0 || bb.height > 0) ? { x: bb.x, y: bb.y, w: bb.width, h: bb.height, g: /^(support|books|pile)$/.test(e.dataset.keep) ? 8 : 0 } : null; }).filter(Boolean);
}
// the least slide [dx, dy] (screen px, up and/or left, the drawing staying inside the free area) that clears items off the PIP's box when the
// drawing's box b is fitted at scale s, centred in the free box f as homeFit does; null if no slide can. Pure geometry: no drawing, no DOM.
// Items wholly left of or above the box are dropped: that is safe only because the slide moves up and left and __shell.pipDefault runs to
// the window's right and bottom edges (shell.js), so nothing can sit right of or below the box (Dev Lead on #675, part 2).
function homeSlideAt(items, s, f, b, pip) {
  const m = HOMEFIT.margin, cx = (f.l + f.r) / 2, cy = (f.t + f.b) / 2, bx = b[0] + b[2] / 2, by = b[1] + b[3] / 2;
  const at = (i, k) => i[k] + (i.d ? i.d[k] * (1 / s - i.u) : 0);   // an item measured at two sizes moves with 1 / s (its floored text)
  const q = items.map(i => { const x = at(i, 'x'), y = at(i, 'y'), w = at(i, 'w'), h = at(i, 'h');
    return { r: cx + (x + w - bx) * s + i.g, b: cy + (y + h - by) * s + i.g, l: cx + (x - bx) * s - i.g, t: cy + (y - by) * s - i.g }; })
    .filter(i => i.r > pip.l && i.b > pip.t && i.l < pip.r && i.t < pip.b);   // only what the box could ever cover (sliding moves up and left)
  if (!q.length) return [0, 0];
  const maxX = Math.max(0, (f.r - f.l) / 2 - m - b[2] * s / 2), maxY = Math.max(0, (f.b - f.t) / 2 - m - b[3] * s / 2);
  let best = null;
  [0, ...q.map(i => Math.ceil(i.r - pip.l + 0.5))].filter(d => d >= 0 && d <= maxX).forEach(dx => {
    const dy = Math.max(0, ...q.filter(i => i.r - dx > pip.l).map(i => Math.ceil(i.b - pip.t + 0.5)));
    if (dy <= maxY && (!best || dx + dy < best[0] + best[1])) best = [dx, dy];
  });
  return best;
}
// the Home viewBox v moved by the least slide that clears what is drawn in svg now, or null if no slide can
function homeSlide(svg, v, pip, items) {
  const d = homeSlideAt(items || homeKeep(svg), v.s, v.f, v.b, pip); if (!d) return null; if (!d[0] && !d[1]) return v;
  return Object.assign([v[0] + d[0] / v.s, v[1] + d[1] / v.s, v[2], v[3]], { s: v.s, wide: v.wide, s0: v.s0, s12: v.s12, f: v.f, b: v.b, slid: d });
}
// the biggest scale in [lo, hi] at which a slide clears these items (bisection on the geometry alone), or lo
function homeScaleFor(items, lo, hi, f, b, pip) {
  if (homeSlideAt(items, hi, f, b, pip)) return hi;
  for (let k = 0; k < 40 && hi - lo > 1e-4 * hi; k++) { const mid = (lo + hi) / 2; if (homeSlideAt(items, mid, f, b, pip)) lo = mid; else hi = mid; }
  return lo;
}
// BPD-41: after the main drawing is in the svg at its Home fit, keep the listed things off the PIP's default box: slide at the same size,
// or else fit smaller only as far as it must, never below the alpha.12 fit. The PIP's state and place never count, so opening, folding or
// dragging it never changes Home. Speed (BPD-41 part 2): the scale is found on the geometry of what is drawn (homeScaleFor), then drawn and
// checked; text kept at its UI-D7 floor grows as the fit shrinks, so a check that fails measures again at that size (a few draws at most,
// never a bisection of draws). The last answer is kept for the same drawing, free area and box, so a redraw that changes nothing draws once.
// RMA-130 (#693): that same text makes the drawing's box taller at a smaller size, so the alpha.12 fit is lower there than on the first draw
// (h.s12), and the search follows it down. Under h.s12 nothing may be cut off by the picture's edge more than it is at h.s12: the drawing slides
// left for it (dx, screen px, inside the free area), or if there is no room for that, or no such size clears the box, Home stays at h.s12.
// RMA-132 (#693): under h.s12 it slides on, until the kept things also end 8 px left of the free area (the Drawing window's icons), as far as
// there is room, and the tables are drawn for the moved view (pan). Under HOMEMIN px, end joint to end joint, Home stays at h.s12 too.
// RMA-133 (UI-D2): wherever Home slid left, the drawing is made once more with that slide as pan, so both tables run to the picture's edges.
var HOMEMIN = 150, homeClearMemo = { key: '', cap: 0, dx: 0, pan: 0 };
function homeClear(svg, design, opts, d) {
  const pip = homePipBox(); if (!pip || !d.home) return d;
  const draw = (cap, pan) => { const e = drawingSVG(design, Object.assign({}, opts, { sCap: cap, place: d.place, pan })); svg.innerHTML = e.svg; return e; };
  const h = d.home, v = homeSlide(svg, h, pip); if (v) { if (v.slid && v.slid[0]) d = draw(opts.sCap, v.slid[0]); d.home = v; return d; }
  const key = d.svg + JSON.stringify([h.f.l, h.f.t, h.f.r, h.f.b, h.f.svg.left, h.f.svg.top, h.f.svg.width, h.f.svg.height, pip.l, pip.t, pip.r, pip.b]);
  let lo = h.s12; const lo0 = lo, tryCap = (cap, pan) => { const e = draw(cap, pan); if (!e.home) return [e, null]; const items = homeKeep(svg), w = homeSlide(svg, e.home, pip, items); if (w) e.home = w; return [e, w ? null : items]; };
  const keep = (cap, dx, pan) => { homeClearMemo = { key, cap, dx, pan }; const e = tryCap(cap, pan)[0]; if (dx) e.home[0] += dx / e.home.s; return e; };
  // how far each kept thing of the drawing e, in svg now, is past the picture's right, left, top and bottom edge (screen px)
  const past = e => { const [x, y, w, H] = e.home; return homeKeep(svg).map(i => [i.x + i.w - x - w, x - i.x, y - i.y, i.y + i.h - y - H].map(q => Math.max(0, q * e.home.s))); };
  if (homeClearMemo.key === key) return keep(homeClearMemo.cap, homeClearMemo.dx, homeClearMemo.pan);   // clear of the box or not, it was the answer
  const ends = design.tr.nodes.map(n => n[0]), span = Math.max(...ends) - Math.min(...ends);
  let cap = h.s, b = h.b, items = homeKeep(svg), e = d, prevS = h.s;
  for (let k = 0; k < 6; k++) {
    cap = Math.max(lo, Math.min(cap, homeScaleFor(items, lo, h.s, h.f, b, pip)));
    if (cap < lo0 && cap * span < HOMEMIN) break;   // cap only gets smaller from here
    const r = tryCap(cap); e = r[0];
    if (!r[1] && cap >= lo0) { if (e.home.slid && e.home.slid[0]) return keep(cap, 0, e.home.slid[0]); homeClearMemo = { key, cap, dx: 0, pan: 0 }; return e; }
    if (!r[1]) {
      const over = Math.max(...homeKeep(svg).map(i => (i.x + i.w - e.home[0]) * e.home.s)) + h.f.svg.left - (h.f.r - 8), now = past(e), was = past(tryCap(lo0)[0]), more = k => Math.ceil(Math.max(0, ...now.map((p, n) => p[k] - (was[n] ? was[n][k] : 0))) - 0.01);
      const slid = e.home.slid ? e.home.slid[0] : 0, room = (h.f.r - h.f.l) / 2 - HOMEFIT.margin - e.home.b[2] * e.home.s / 2 - slid;
      if (more(0) > room || more(1) || more(2) || more(3)) break;
      const dx = Math.max(more(0), Math.min(Math.floor(room), Math.ceil(over)));
      return keep(cap, dx, slid + dx);
    }
    lo = Math.min(lo, e.home.s12);
    if (cap <= lo) break;   // the alpha.12 fit is the floor
    // floored text grew at this size: measure again, and with two sizes measured let each item move with 1 / s, then try a hair smaller
    const u0 = 1 / prevS, u1 = 1 / e.home.s, prev = items;
    items = r[1].length === prev.length && Math.abs(u1 - u0) > 1e-9 ? r[1].map((i, n) => Object.assign({}, i, { u: u1, d: ['x', 'y', 'w', 'h'].reduce((o, k) => (o[k] = (i[k] - prev[n][k]) / (u1 - u0), o), {}) })) : r[1];
    prevS = e.home.s; b = e.home.b; cap *= 0.9995;
  }
  return keep(lo0, 0, 0);
}
// UI-D7 text floors at Home (ui-spec 1.5.12): the callouts (both lines) and the sweep legend at 10 px or more on screen, other drawing text at 8 px
var TEXTFLOOR = { result: 10, other: 8 };
function v2Box() { return renderDrawing.home || renderDrawing.base; }
// the focus ring of the ✎ tag with focus (UI-K4, #900): 3 px clear of the tag on screen, whatever the zoom. An outline won't do in an svg: it is
// measured in the drawing's units and rounded down to whole ones. shell.css draws it, 3 px wide
function tagRing() {
  const g = document.activeElement, m = g && g.matches('#draw .dimlab') && $('draw').getScreenCTM(); if (!m || !(m.a > 0)) return;
  const q = g.querySelector('rect'), [x, y, w, h] = ['x', 'y', 'width', 'height'].map(n => +q.getAttribute(n)), p = 4.5 / m.a;   // 3 px, and half the line
  g.querySelector('.tagring').setAttribute('d', `M${x - p} ${y - p}h${w + 2 * p}v${h + 2 * p}h${-w - 2 * p}z`);
}
function tagOutside(g) { const r = g.getBoundingClientRect(), b = $('draw').getBoundingClientRect(); return r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom; }
// #1127 (UI-K4, WCAG 2.4.11): what lies over the picture in the window layout, as boxes [l, t, r, b] on the page: the windows, their edge tabs, the
// top bar, the results card, and on the picture itself the view control and the plan and section views of 3D (#1144). The classic layout has no windows: none
function tagCovers() {
  return [...document.querySelectorAll('#stage > :is(.s-pan, .tabE, #shellNav, #resCard), #stage :is(.navpad, .navcube, #d3Views > div)')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0).map(r => [r.left, r.top, r.right, r.bottom]);
}
const tagHit = (q, W, g) => W.some(w => q[0] - g < w[2] && w[0] < q[2] + g && q[1] - g < w[3] && w[1] < q[3] + g);
const TAGRING = 6;   // the focus ring stands 3 px off the tag and is 3 px wide
const tagBox = g => (g.querySelector('rect') || g).getBoundingClientRect();   // the tag itself: a 2D tag's own box takes its ring in while that shows
function tagCovered(g) { const r = tagBox(g), p = TAGRING; return tagHit([r.left - p, r.top - p, r.right + p, r.bottom + p], tagCovers(), 0); }
// How far [dx, dy] (screen px) the picture moves for the ✎ tag at r so that the tag and its ring are inside lim and 8 px clear of everything over the
// picture (less where there is no such place): the least move, from the middle of the picture for a tag that is out of it. Pure geometry.
function tagMove(r, lim, W, out) {
  const p = TAGRING, w = r.right - r.left + 2 * p, h = r.bottom - r.top + 2 * p, x = r.left - p, y = r.top - p;
  const x0 = out ? (lim[0] + lim[2] - w) / 2 : x, y0 = out ? (lim[1] + lim[3] - h) / 2 : y;
  for (const g of [8, 4, 0]) {
    const at = (v0, len, lo, hi, a, b) => [v0, lo, hi - len, ...W.flatMap(q => [q[a] - g - len, q[b] + g])].filter(v => v >= lo && v <= hi - len);
    let best = null;
    at(x0, w, lim[0], lim[2], 0, 2).forEach(X => at(y0, h, lim[1], lim[3], 1, 3).forEach(Y => { const d = Math.hypot(X - x0, Y - y0); if ((!best || d < best[2]) && !tagHit([X, Y, X + w, Y + h], W, g - 0.01)) best = [X - x, Y - y, d]; }));
    if (best) return best;
  }
  return out ? [x0 - x, y0 - y] : [0, 0];
}
var tagStays = false;   // true while a redraw gives focus back to a tag the person had panned or zoomed away from, or had a window over: the picture stays where they put it (RMA-121)
$('draw').addEventListener('focusin', ev => {
  const g = ev.target; if (!g.matches('.dimlab')) return;
  // the keyboard reached a tag that zoom or pan has put outside the picture: bring it to the middle (WCAG 2.4.7); one that lies under a window
  // comes out from under it, by the least move (#1127). A press moves nothing, and neither does a tag that is in sight
  const m = $('draw').getScreenCTM(), out = tagOutside(g);
  if (!tagStays && g.matches(':focus-visible') && m && m.a > 0 && (out || tagCovered(g))) {
    const b = $('draw').getBoundingClientRect(), d = tagMove(tagBox(g), [b.left, b.top, b.right, b.bottom], tagCovers(), out);
    v2.px += d[0] / m.a; v2.py += d[1] / m.a; applyV2();
  } else tagRing();
});
window.addEventListener('resize', () => requestAnimationFrame(tagRing));
function applyV2() {
  const b = v2Box(); if (!b) return; const w = b[2] / v2.zoom, h = b[3] / v2.zoom;
  $('draw').setAttribute('viewBox', `${(b[0] + (b[2] - w) / 2 - v2.px).toFixed(2)} ${(b[1] + (b[3] - h) / 2 - v2.py).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`); tagRing();
}
function nav2D(d) {
  const b = v2Box(); if (!b) return; const w = b[2] / v2.zoom, h = b[3] / v2.zoom;
  if (d === 'home') { v2.zoom = 1; v2.px = 0; v2.py = 0; if (homeIn !== homeInputs() || homeBadge !== homeBadgeBox()) { renderDrawing(); return; } }   // UI-D7: Home fits to Inputs as it is now
  else if (d === 'in') v2.zoom = Math.min(8, v2.zoom * 1.25); else if (d === 'out') v2.zoom = Math.max(0.5, v2.zoom / 1.25);
  else if (d === 'left') v2.px += 0.15 * w; else if (d === 'right') v2.px -= 0.15 * w; else if (d === 'up') v2.py += 0.15 * h; else if (d === 'down') v2.py -= 0.15 * h;
  applyV2();
}
// ---------- the 2D drawing (#255 part A; UI-A3, UI-H5)
// drawingSVG(design, opts) builds the picture from a design alone: no element, no listeners, no shared state.
//   design = { tr, res, S }: the truss, its results and the settings the picture reads (height, tableThick, mat.b,
//            showDef/defScale/showIds/showElems/showForces). currentDesign() is the one on screen.
//   opts   = { hl: member to highlight (-1 none), ghosts: swept ranges, dims: clickable dimension labels }.
//            ghosts and dims describe the sweep and the editor on screen, so they only make sense for the current design.
//            stroke: inkFor()'s answer, the Notebook looks' pencil or pen (ART-D6). Left out: today's plain lines. Only renderDrawing() sets it.
// renderDrawing(target, design, opts) draws it into an <svg>. With no arguments it is the main view, exactly as before:
// #draw, pan and zoom (v2), the results overlay, the hover and click listeners and the dimension editor. Any other
// target (the PIP, #210) gets its own fitted viewBox and nothing else, so it never moves the main view.
function currentDesign() { return { tr, res, S }; }
// ---------- pencil member lines (RMA-166; ART-D6, UI-T8, #221): in the three Notebook looks the loaded bridge's members are painted by hand.
// src/pencil.js says where each stroke goes; the grain, the wobble and the streaks are the filters here. Today's lines (.mem) stay on top,
// transparent, so hover, click, highlight() and the restless bridge find them where they always were. The sizes are in the drawing's mm, as in
// the mock-up ART-D6 comes from (Graphics on #1190), so strokes() gets u = 1.
const INKLOOK = /^notebook-calc(-gen|-calc)?$/, INKZERO = '#747f89';   // INKZERO: zero force on Notebook paper only (ART-D6): 3 : 1 on the paper as it is on screen
let inkN = 0;
// what drawingSVG's opts.stroke needs for this <svg>, or null for today's plain lines: another look, or a design that isn't the loaded one
// (a preview stays plain and dashed, UI-T8). id keeps the filters of two pictures apart
function inkFor(svg, design) {
  const st = $('stage');
  if (!st || !INKLOOK.test(st.dataset.theme || '') || !window.TrussPencil || design.tr !== tr) return null;
  return { style: S.memberLine === 'pen' ? 'pen' : 'pencil', id: (svg.id || 'ink' + (++inkN)) + '-ink' };
}
// a change of look that puts the strokes on or takes them off draws the picture again: applyTheme() doesn't ask for that itself (Black Hat on #1190)
new MutationObserver(() => {
  const st = $('stage'), on = !!st && INKLOOK.test(st.dataset.theme || '');
  if (tr && $('draw').querySelector('.mem') && on !== !!$('draw').querySelector('.memink')) renderDrawing();
}).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-theme'] });
// one filter per layer, in the drawing's mm. First the wobble (pencil only), then the paper showing through.
// cut = [slope, offset] of the grain's alpha: where the noise is under (offset - 1) / slope the line is whole, so most of it is (UI-A17, ART-C2)
function inkFilter(id, box, seed, style) {
  const n = v => +v.toFixed(4), pencil = style === 'pencil';
  const wob = pencil ? `<feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="1" seed="${seed}" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="1.1" xChannelSelector="R" yChannelSelector="G" result="d"/>` : '';
  const freq = pencil ? [1.4, .55] : [.25, .02], cut = pencil ? [-3.4, 2.75] : [-.9, 1.25];
  return `<filter id="${id}" filterUnits="userSpaceOnUse" x="${n(box[0])}" y="${n(box[1])}" width="${n(box[2])}" height="${n(box[3])}" color-interpolation-filters="sRGB">${wob}`
    + `<feTurbulence type="fractalNoise" baseFrequency="${freq.join(' ')}" numOctaves="2" seed="${seed + 1}" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${cut[0]} ${cut[1]}" result="a"/><feComposite in="${pencil ? 'd' : 'SourceGraphic'}" in2="a" operator="in"/></filter>`;
}
// the strokes of every member, layer by layer with the opacity on the layer's group, so a joint doesn't get darker where members cross.
// mem = [{ k, x1, y1, x2, y2, w, col }] in the drawing's units; hl = the picked member, whose strokes are hidden (ART-D2)
function inkSVG(ink, mem, hl) {
  const layers = [], n = v => +v.toFixed(3);
  mem.forEach(m => window.TrussPencil.strokes(m, ink.style, 1).forEach((l, i) => {
    (layers[i] = layers[i] || { role: l.role, opacity: l.opacity, out: [] }).out.push(`<line data-m="${m.k}" x1="${n(l.x1)}" y1="${n(l.y1)}" x2="${n(l.x2)}" y2="${n(l.y2)}" stroke="${m.col === 'var(--zero)' ? INKZERO : m.col}" stroke-width="${n(l.w)}" stroke-linecap="${l.cap}"${m.k === hl ? ' display="none"' : ''}/>`);
  }));
  const box = inkBox(mem.flatMap(m => [[m.x1, m.y1], [m.x2, m.y2]]), Math.max(...mem.map(m => m.w)));
  const defs = layers.map((L, i) => L.role === 'pen' ? '' : inkFilter(`${ink.id}${i}`, box, 21 + 16 * i, ink.style)).join('');
  return `<g class="memink" data-ink="${ink.style}" fill="none" pointer-events="none" aria-hidden="true"><defs>${defs}</defs>`
    + layers.map((L, i) => `<g data-layer="${i}" opacity="${L.opacity}"${L.role === 'pen' ? '' : ` filter="url(#${ink.id}${i})"`}${L.role === 'highlighter' ? ' style="mix-blend-mode:multiply"' : ''}>${L.out.join('')}</g>`).join('') + '</g>';
}
// the filters' region [x, y, w, h] round these points, with room on each side for the band of the widest member (w, mm) and its overshoot
function inkBox(pts, w) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), p = 6 + w, x = Math.min(...xs) - p, y = Math.min(...ys) - p;
  return [x, y, Math.max(...xs) + p - x, Math.max(...ys) + p - y];
}
function renderDrawing(target, design, opts) {
  const main = !target || target === $('draw');
  const svg = target || $('draw');
  opts = Object.assign(main ? { hl: hlElem, ghosts: S.showGhosts !== false, dims: S.showDims !== false, results: true, fit: true } : { hl: -1, ghosts: false, dims: false, results: false, fit: false }, opts);
  if (opts.stroke === undefined) opts.stroke = inkFor(svg, design || currentDesign());
  let d = drawingSVG(design || currentDesign(), opts);
  if (!main) { svg.setAttribute('viewBox', d.base.join(' ')); svg.innerHTML = d.svg; return; }
  const had = document.activeElement && svg.contains(document.activeElement) ? document.activeElement.dataset.var : null;   // the ✎ tag with focus: it is drawn again
  const away = !!had && (tagOutside(document.activeElement) || tagCovered(document.activeElement));   // measured before the redraw: a tag that a new value pushes out is still brought back
  svg.innerHTML = d.svg;
  if (opts.fit && d.home) d = homeClear(svg, design || currentDesign(), opts, d);   // BPD-41: UI-D7, the PIP sits over the picture
  renderDrawing.base = d.base; renderDrawing.home = d.home || null; applyV2(); paintResOverlay();
  svg.dataset.homeFit = d.home ? JSON.stringify({ s: d.home.s, s0: d.home.s0, s12: d.home.s12 }) : '';   // read by tests/ui/pip.mjs (BPD-41)
  svg.querySelectorAll('.dimlab').forEach(g => { if (adj && g.dataset.var === adj.key) g.classList.add('act'); g.addEventListener('click', ev => { ev.stopPropagation(); openDimPop(g.dataset.var); });
    g.addEventListener('keydown', ev => { if ((ev.key !== 'Enter' && ev.key !== ' ') || ev.ctrlKey || ev.altKey || ev.metaKey) return; ev.preventDefault(); ev.stopPropagation(); if (!ev.repeat) openDimPop(g.dataset.var); });
  });
  svg.setAttribute('role', svg.querySelector('.dimlab') ? 'group' : 'img');   // an 'img' holds no controls: a screen reader may skip what is in one (WCAG 4.1.2)
  if (had) { tagStays = away; try { (svg.querySelector(`.dimlab[data-var="${had}"]`) || $('drawWrap')).focus({ preventScroll: true }); } finally { tagStays = false; } }   // a tag that is gone leaves focus on the picture, never on <body> (UI-K2)
  svg.querySelectorAll('.mem').forEach(l => {
    l.addEventListener('mouseenter', () => highlight(+l.dataset.k));
    l.addEventListener('mouseleave', () => highlight(-1));
    l.addEventListener('click', () => {
      // the member table is in Analysis > Members now (UI-S10): if it is showing, find the row there
      highlight(+l.dataset.k);
      const row = document.querySelector(`#memTbl tbody tr[data-key="${l.dataset.k}"]`);
      if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  });
  if (restless) restless.redrawn();   // 97-restless.js picks up its lines again (#144)
}
function drawingSVG(design, opts) {
  const { tr, res, S } = design;   // the design's own, never the shared ones
  const xs = tr.nodes.map(n => n[0]);
  const x0 = Math.min(-70, Math.min(...xs) - 22), x1 = Math.max(270, Math.max(...xs) + 22);
  // the sweep legend sits above the envelope's label and the books' line (UI-D7: never on the books), so the top makes room for it
  const nLeg = opts.ghosts && typeof ghostRows === 'function' ? ghostRows() : 0;
  // UI-D7 (ui-spec 1.5.12): at Home on a stage 1024 px or wider, no text is drawn under its floor in screen px (fl); the sizes depend on the
  // fit's scale and the fit on the sizes (the legend's height, the callouts' depth), so the two are settled together in a few passes
  let home = null, fl = size => size, yTop, yBot, base, legY, legS = 3.8, legD = 5, cS = 3.5, vS = 4.7, kC = 1;
  for (let pass = 0; pass < 4; pass++) {
    legY = Math.max(100 + 2.5 + 4.2, +S.height + 12 + 13 + 2.4 + fl(4.2, TEXTFLOOR.other)) + 2 + (legS - 3.8);
    yTop = Math.max(128, +S.height + 46, nLeg ? legY + legD * (nLeg - 1) + Math.max(6, legS + 2) : 0);
    yBot = opts.results ? -112 - Math.max(0, 19 * kC - 26) : -76;   // the results strip (callouts, wood pile) needs the extra floor
    base = [x0, 0, x1 - x0, yTop - yBot];
    // UI-D7: in the main view the Home box is wider than the drawing; the tables (UI-S1) still run to its edges
    const h2 = opts.fit && typeof homeFit === 'function' ? homeFit(base, opts.sCap) : null;
    const same = home && h2 && Math.abs(h2.s - home.s) < 1e-6 * home.s;
    home = h2; if (!home || !home.wide) { fl = size => size; break; }
    const sc = home.s; fl = (size, px) => Math.max(size, px / sc);
    legS = fl(3.8, TEXTFLOOR.result); legD = Math.max(5, legS * 1.32); cS = fl(3.5, TEXTFLOOR.result); vS = fl(4.7, TEXTFLOOR.result); kC = Math.max(cS / 3.5, vS / 4.7);
    if (same) break;
  }
  if (!home || !home.wide) { legY = Math.max(100 + 2.5 + 4.2, +S.height + 12 + 13 + 2.4 + 4.2) + 2; legS = 3.8; legD = 5; cS = 3.5; vS = 4.7; kC = 1; }
  const kO = fl(1, TEXTFLOOR.other / 3.8);   // the 3.8 mm member and table words: their boxes grow with them
  // (opts.pan: homeClear then slides the view left by this many screen px, and the tables run to the edges of the moved view)
  const pan = home && opts.pan ? opts.pan / home.s : 0, tx0 = home ? Math.min(x0, home[0] + pan) : x0, tx1 = home ? Math.max(x1, home[0] + home[2] + pan) : x1;
  const Y = y => yTop - y;
  const o = [];
  const MONO = 'IBM Plex Mono, monospace';
  const t = (x, y, s, size, anchor, fill) => `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${fl(size || 5, TEXTFLOOR.other)}" fill="${fill || 'var(--muted)'}" text-anchor="${anchor || 'middle'}">${s}</text>`;
  o.push(`<rect x="-50" y="${Y(100)}" width="300" height="100" fill="var(--env)" stroke="var(--envline)" stroke-dasharray="3 2.5" stroke-width=".6"/>`);
  o.push(t(-50, Y(100) - 2.5, 'allowable envelope · 100 mm above deck · 300 mm max length', 4.2, 'start'));
  o.push(`<rect x="0" y="${Y(0)}" width="200" height="50" fill="none" stroke="var(--envline)" stroke-dasharray="3 2.5" stroke-width=".5"/>`);
  o.push(t(204, Y(-50) + 5.5, '50 mm max below deck', 4.2, 'start'));
  const Tt = Math.max(0, +S.tableThick || 0), tH = Math.min(Tt, 76);
  o.push(`<rect x="${tx0}" y="${Y(0)}" width="${-tx0}" height="76" fill="var(--desk)" fill-opacity=".35"/>`);
  o.push(`<rect x="200" y="${Y(0)}" width="${tx1 - 200}" height="76" fill="var(--desk)" fill-opacity=".35"/>`);
  o.push(`<rect x="${tx0}" y="${Y(0)}" width="${-tx0}" height="${tH}" fill="var(--desk)"/>`);
  o.push(`<rect x="200" y="${Y(0)}" width="${tx1 - 200}" height="${tH}" fill="var(--desk)"/>`);
  // UI-S1 / UI-D2: the tables run to both edges of the drawing and end in break lines. ART-spec has no break-line rule yet, so this is a plain
  // 1 px double rule (non-scaling) across the table block; Graphics may replace it with a drawn break.
  [[tx0, 1], [tx1, -1]].forEach(([bx, sg], n) => o.push(`<g data-break="${n ? 'right' : 'left'}" fill="none" stroke="var(--ink)" stroke-width="1" stroke-linecap="butt" aria-hidden="true"><line vector-effect="non-scaling-stroke" x1="${bx + sg * 1}" y1="${Y(0)}" x2="${bx + sg * 1}" y2="${Y(0) + 76}"/><line vector-effect="non-scaling-stroke" x1="${bx + sg * 2.8}" y1="${Y(0)}" x2="${bx + sg * 2.8}" y2="${Y(0) + 76}"/></g>`));
  if (Tt > 0) { o.push(t(x0 + 6, Y(-Tt) + 6, `table top ${Tt.toFixed(0)} mm`, 3.8, 'start')); o.push(t(x1 - 6, Y(-Tt) + 6, `table top ${Tt.toFixed(0)} mm`, 3.8, 'end')); }
  o.push(t(x0 + 6, Y(-22), 'DESK', 5, 'start')); o.push(t(x1 - 6, Y(-22), 'DESK', 5, 'end'));
  o.push(`<g stroke="var(--muted)" stroke-width=".4"><line x1="0" y1="${Y(-64)}" x2="200" y2="${Y(-64)}"/><line x1="0" y1="${Y(-61)}" x2="0" y2="${Y(-67)}"/><line x1="200" y1="${Y(-61)}" x2="200" y2="${Y(-67)}"/></g>`);
  o.push(t(-4, Y(-64) + 6, 'clear span 200 mm', 4.4, 'end'));
  const hx = Math.min(...xs) - 12;

  const ok = res.stable;
  if (ok) res.members.forEach((m, k) => {
    if (!m.fails) return;
    const a = tr.nodes[m.i], b = tr.nodes[m.j];
    o.push(`<line x1="${a[0]}" y1="${Y(a[1])}" x2="${b[0]}" y2="${Y(b[1])}" data-halo="${k}" stroke="var(--bad)" stroke-opacity=".28" stroke-width="9" stroke-linecap="round"/>`);
  });
  const memCol = k => { const m = ok ? res.members[k] : null; return !m ? 'var(--ink)' : m.F < 0 ? 'var(--comp)' : m.F > 0 ? 'var(--tens)' : 'var(--zero)'; };
  const ink = opts.stroke;
  if (ink) o.push(inkSVG(ink, tr.elems.map((e, k) => ({ k, x1: tr.nodes[e.i][0], y1: Y(tr.nodes[e.i][1]), x2: tr.nodes[e.j][0], y2: Y(tr.nodes[e.j][1]), w: memWOf(S, e), col: memCol(k) })), opts.hl));
  tr.elems.forEach((e, k) => {
    const a = tr.nodes[e.i], b = tr.nodes[e.j], col = memCol(k), m = ok ? res.members[k] : null;
    const tip = m ? `Member ${k} (${X.TYPE_LABEL[e.type]}): ${m.F.toFixed(2)} N ${m.TC}, L ${m.L.toFixed(1)} mm, Pcr ${m.Pcr.toFixed(1)} N, use ${(m.util * 100).toFixed(0)}%` : `Member ${k}`;
    o.push(`<line data-k="${k}" class="mem" x1="${a[0]}" y1="${Y(a[1])}" x2="${b[0]}" y2="${Y(b[1])}" stroke="${col}" stroke-width="${opts.hl === k ? 5.5 : memWOf(S, e)}" stroke-linecap="round"${ink && opts.hl !== k ? ' stroke-opacity="0"' : ''} style="cursor:pointer"><title>${tip}${e.n > 1 ? ` · ${e.n} sticks` : ''}</title></line>`);
  });
  if (ok && S.showDef) {
    const sc = S.defScale;
    const g = tr.elems.map(e => {
      const a = tr.nodes[e.i], b = tr.nodes[e.j];
      return `<line x1="${a[0] + sc * res.U[2 * e.i]}" y1="${Y(a[1] + sc * res.U[2 * e.i + 1])}" x2="${b[0] + sc * res.U[2 * e.j]}" y2="${Y(b[1] + sc * res.U[2 * e.j + 1])}"/>`;
    }).join('');
    o.push(`<g stroke="var(--muted)" stroke-width=".7" stroke-dasharray="2.2 1.6" fill="none" pointer-events="none">${g}</g>`);
  }
  // books + load arrows
  const [b0, b1] = tr.bookSpan;
  const deckY = S.height;
  // UI-A13 / UI-D3: the books are drawn as books, stacked on the deck (ART-D3: cover colour, page edges, spine band); book1 under book2.
  // A theme may supply books.svg (UI-T4, ART-H5): TrussDrawPics.books = { viewBox, inner }; the built-in shapes are the fallback.
  const bkW = Math.max(6, b1 - b0), bkH = 6.5, bkBase = deckY + 12, nBk = 2;
  // TE-B-1846 (ART-H5, UI-T4): the books picture stretches to the slot ('none') so the drawn books run the full book length,
  // as the built-in shapes do; other pictures keep their shape ('meet').
  const pic = (name, x, yy, w, h, builtin, stretch) => { const P = window.TrussDrawPics && window.TrussDrawPics[name]; return P && /^[\d. -]{1,40}$/.test(String(P.viewBox)) && typeof P.inner === 'string' ? `<svg class="te-drawpic" data-pic="${name}" x="${x}" y="${yy}" width="${w}" height="${h}" viewBox="${P.viewBox}" preserveAspectRatio="${stretch ? 'none' : 'xMidYMid meet'}">${P.inner}</svg>` : `<g data-pic="${name}" data-builtin="1">${builtin}</g>`; };
  let bk = '';
  for (let n = 0; n < nBk; n++) {
    const bx = b0 + n * 2.2, bw = bkW - n * 4.4, by = Y(bkBase + (n + 1) * bkH);
    bk += `<g data-book="book${n + 1}"><rect x="${bx}" y="${by}" width="${bw}" height="${bkH}" rx=".8" fill="var(--book)" stroke="var(--tens)" stroke-width=".5"/>`
      + `<rect x="${bx + 3}" y="${by + 1.1}" width="${Math.max(1, bw - 4.5)}" height="${bkH - 2.2}" fill="var(--sheet)" stroke="var(--tens)" stroke-width=".25"/>`
      + `<rect x="${bx}" y="${by}" width="2.6" height="${bkH}" rx=".8" fill="var(--tens)" fill-opacity=".55"/></g>`;
  }
  const bkTop = Y(bkBase + nBk * bkH);
  o.push(`<g aria-hidden="true" data-keep="books">${pic('books', b0, bkTop, bkW, nBk * bkH, bk, true)}</g>`);
  o.push(t((b0 + b1) / 2, bkTop - 2.4, `books · ${(b1 - b0).toFixed(0)} mm · ${res.Ptruss.toFixed(2)} N on this truss`, 4.2, 'middle', 'var(--ink)'));
  const maxF = Math.max(...res.Fval.map(f => -f[2]), 1e-9);
  res.Fval.forEach(([n, , v]) => {
    const [x, y] = tr.nodes[n];
    const len = 2 + 5 * (-v / maxF);   // arrows end under the books (UI-A13)
    o.push(`<g stroke="var(--accent)" fill="var(--accent)" stroke-width=".8"><line x1="${x}" y1="${Y(y + 3 + len)}" x2="${x}" y2="${Y(y + 5)}"/><path d="M${x - 1.8} ${Y(y + 6.4)} L${x + 1.8} ${Y(y + 6.4)} L${x} ${Y(y + 3)} Z"/></g>`);
  });
  // supports
  const act = res.activeSupports || [];
  act.forEach(s => {
    const [x, y] = tr.nodes[s.node];
    const sgn = x < 100 ? -1 : 1;   // the table is on this side
    if (opts.fit) { const cxr = x < 100 ? 0 : 200, y0 = Math.min(Y(y), Y(0)) - 4, y1 = Math.max(Y(y), Y(0)) + 7;   // BPD-41: the joint and the desk corner under it
      o.push(`<rect data-keep="support" x="${Math.min(x, cxr) - 5}" y="${y0}" width="${Math.abs(x - cxr) + 10}" height="${y1 - y0}" fill="none" stroke="none" pointer-events="none"/>`); }
    if (s.claw) {
      o.push(`<path d="M${x} ${Y(y) + 1} h${sgn * 9} v-2.4" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round"/>`);
      o.push(t(x + sgn * 11, Y(y) + 9, `claw ${(-s.Ry).toFixed(1)} N`, 3.6, sgn < 0 ? 'end' : 'start', 'var(--accent)'));
      return;
    }
    if (s.corner) o.push(`<path d="M${x} ${Y(y) - 1} l${sgn * 4.5} -2.2 v4.4 Z" fill="var(--warn)"/>`, t(x - sgn * 6, Y(y) - 4, `${Math.abs(s.Rx).toFixed(1)} N`, 3.6, sgn < 0 ? 'start' : 'end', 'var(--warn)'));
    if (s.brace || s.abut) {
      o.push(`<path d="M${x} ${Y(y)} l${sgn * 5} -2.6 v5.2 Z" fill="var(--ink)"/>`);
      o.push(t(x - sgn * 6, Y(y) + 2, `${Math.abs(s.Rx).toFixed(1)} N`, 3.6, sgn < 0 ? 'start' : 'end', 'var(--ink)'));
      return;
    }
    if (s.pin) o.push(`<path d="M${x} ${Y(0)} l-4 6 h8 Z" fill="var(--ink)"/>`);
    else o.push(`<circle cx="${x}" cy="${Y(0) + 3.2}" r="3" fill="var(--ink)"/>`);
  });
  const tags = opts.dims ? dimLabels(Y, x0, x1, fl(3.9, TEXTFLOOR.other) / 3.9) : null;   // worked out once: 'lifts off' keeps clear of the boxes, the markup is drawn last
  // RMA-119 (#539, UI-D6): 'lifts off' stands beside its dashed circle, on the side away from the bridge. If a ✎ tag, a node number, a mark
  // or another word is there, it keeps that side and moves down to the first line that is clear (UI Designer, TE-B-2186); the tags never move.
  // RMA-122 (TE-B-2201): words that end more than 3 text heights down start with their joint's number, '10 lifts off', when the numbers show.
  if ((res.lifted || []).length) {
    const lS = fl(3.8, TEXTFLOOR.other), dS = fl(5, TEXTFLOOR.other), nS = fl(4.6, TEXTFLOOR.other);
    const word = (x, y, n, size, end) => ({ l: end ? x - 0.6 * size * n : x, r: end ? x : x + 0.6 * size * n, t: y - 0.75 * size, b: y + 0.1 * size });
    const taken = [word(x0 + 6, Y(-22), 4, dS), word(x1 - 6, Y(-22), 4, dS, true)];   // DESK, twice
    if (Tt > 0) { const n = `table top ${Tt.toFixed(0)} mm`.length; taken.push(word(x0 + 6, Y(-Tt) + 6, n, lS), word(x1 - 6, Y(-Tt) + 6, n, lS, true)); }
    if (S.showIds) tr.nodes.forEach((n, i) => { if (n[1] < Math.max(+S.height, 0) - 0.01) taken.push(word(n[0] + 3.5, Y(n[1]) + 9.5, String(i).length, nS)); });
    act.concat(res.lifted).forEach(s => { const x = tr.nodes[s.node][0]; taken.push({ l: x - 4, r: x + 4, t: Y(0), b: Y(0) + 6.4 }); });
    if (tags) taken.push(...tags.boxes);
    res.lifted.forEach(s => {
      // where the picture ends close by (a phone, the small view) the word stops at the table's break line, and goes under its circle instead
      const [x] = tr.nodes[s.node], left = x < 100, y0 = Y(0) + 4.1;
      const find = words => {
        const lW = 0.6 * lS * words.length, wx = left ? Math.max(x - 5, tx0 + 4 + lW) : Math.min(x + 5, tx1 - 4 - lW), at = y => word(wx, y, words.length, lS, left);
        let y = y0;
        for (let n = 0; n < 120 && taken.some(k => { const w = at(y); return w.l < k.r + 0.5 && w.r > k.l - 0.5 && w.t < k.b + 0.95 && w.b > k.t - 0.95; }); n++) y += 0.5;
        return { words, wx, y, box: at(y) };
      };
      let put = find('lifts off');
      if (S.showIds && put.y - y0 > 3 * lS) put = find(`${s.node} lifts off`);
      taken.push(put.box);
      o.push(`<circle cx="${x}" cy="${Y(0) + 3.2}" r="3" fill="none" stroke="var(--warn)" stroke-width=".8" stroke-dasharray="1.4 1"/>`);
      o.push(t(put.wx, put.y, put.words, 3.8, left ? 'end' : 'start', 'var(--warn)'));
    });
  }
  tr.nodes.forEach((n, i) => {
    const loose = !ok && res.loose && res.loose.includes(i);
    o.push(`<circle data-n="${i}" cx="${n[0]}" cy="${Y(n[1])}" r="${loose ? 3.2 : 1.9}" fill="${loose ? 'var(--bad)' : 'var(--sheet)'}" stroke="var(--ink)" stroke-width=".7"/>`);
    if (S.showIds) {
      const up = n[1] >= Math.max(+S.height, 0) - 0.01;
      o.push(`<text x="${n[0] + (up ? 0 : 3.5)}" y="${Y(n[1]) + (up ? -4 : 9.5)}" font-family="${MONO}" font-size="${fl(4.6, TEXTFLOOR.other)}" font-weight="500" fill="${loose ? 'var(--bad)' : 'var(--accent)'}" text-anchor="${up ? 'middle' : 'start'}">${i}</text>`);
    }
  });
  if (S.showElems) tr.elems.forEach((e, k) => {
    const a = tr.nodes[e.i], b = tr.nodes[e.j];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    o.push(`<g pointer-events="none"><rect x="${mx - 3.6 * kO}" y="${Y(my) - 3 * kO}" width="${7.2 * kO}" height="${5.6 * kO}" rx="1" fill="var(--sheet)" stroke="var(--line)" stroke-width=".3"/><text x="${mx}" y="${Y(my) + 1.5 * kO}" font-family="${MONO}" font-size="${3.8 * kO}" fill="var(--ink)" text-anchor="middle">${k}</text></g>`);
  });
  if (S.showForces && res.stable) tr.elems.forEach((e, k) => {
    const m = res.members[k]; if (!m) return; const a = tr.nodes[e.i], b = tr.nodes[e.j];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + (S.showElems ? -6 : 0), F = m.F;
    const txt = Math.abs(F) < 0.005 ? '0' : `${Math.abs(F).toFixed(1)} ${F < 0 ? 'C' : 'T'}`, wd = (txt.length * 2.5 + 2.4) * kO;
    const col = m.fails ? 'var(--bad)' : F < 0 ? 'var(--comp)' : F > 0 ? 'var(--tens)' : 'var(--zero)';
    o.push(`<g pointer-events="none"><rect x="${mx - wd / 2}" y="${Y(my) - 3.3 * kO}" width="${wd}" height="${5.6 * kO}" rx="1" fill="var(--sheet)" fill-opacity=".9" stroke="${col}" stroke-width=".3"/><text x="${mx}" y="${Y(my) + 1.2 * kO}" font-family="${MONO}" font-size="${3.9 * kO}" font-weight="600" fill="${col}" text-anchor="middle">${txt}</text></g>`);
  });
  // UI-A13 results strip (main view only): the wood pile on the floor under the bridge, and three callouts, each with a leader to where it applies.
  // The results card keeps the numbers; the words for these three live here (UI-D3, UI-D6: text never overlaps text).
  const gh = opts.ghosts ? sweepGhosts(Y, legY, legS, legD) : '';   // drawn last, as before; written here so 'fits' can stay right of the legend
  let place = null;   // BPD-41 part 3: where 'fits' and the pile went for the PIP's default box (homeClear passes it to its smaller draws)
  if (opts.results && ok) {
    const FL = -106, ink = 'var(--ink)', okc = c => c ? 'var(--ok)' : 'var(--bad)';
    o.push(`<line x1="${tx0}" y1="${Y(FL)}" x2="${tx1}" y2="${Y(FL)}" stroke="var(--line)" stroke-width=".5"/>`);
    const lowY = Math.min(...tr.nodes.map(n => n[1])), cx = (Math.min(...xs) + Math.max(...xs)) / 2, mn = tr.nodes[res.midNode] || [100, 0];
    const fitsOK = !!res.edgeOK && !(res.envelope && res.envelope.length);
    const nFit = (res.envelope ? res.envelope.length : 0) + (res.edgeOK ? 0 : 1);
    const lim = (+S.opts.deflLimit).toFixed(1), nr = noResultNow();   // UI-I10: without a result the deflection has no ✓, ✕ or colour
    const chips = [
      { k: 'det', x: -64, lab: 'determinacy', val: `${res.m + res.r} vs ${2 * res.j} · ${res.det}`, col: ink, ax: cx, ay: lowY, alt: `Determinacy: m + r = ${res.m + res.r} against 2j = ${2 * res.j}, ${res.det}` },
      { k: 'defl', x: 24, lab: `mid-span deflection · joint ${res.midNode}`, val: `${res.midDefl.toFixed(3)} mm ${nr ? '·' : res.deflOK ? '✓' : '✕'} limit ${lim}`, col: nr ? ink : okc(res.deflOK), ax: mn[0], ay: mn[1], alt: `Mid-span deflection ${res.midDefl.toFixed(3)} mm, limit ${lim} mm, ${nr ? 'no result' : res.deflOK ? 'passes' : 'fails'}` },
      { k: 'fits', x: 112, lab: 'fits the envelope and the desks', val: fitsOK ? 'fits ✓' : `✕ ${nFit} problem${nFit > 1 ? 's' : ''}, see the list`, col: okc(fitsOK), ax: Math.max(...xs), ay: Math.max(...tr.nodes.map(n => n[1])) * 0.5, alt: fitsOK ? 'Fits the allowable envelope and reaches the desks' : `Does not fit: ${nFit} problem${nFit > 1 ? 's' : ''}, listed under the results` },
    ];
    // UI-D7 text floor: both lines keep 10 px on screen at Home; the boxes grow with them (wider if the words need it, deeper by kC)
    let cx0 = -64;
    chips.forEach(c => { c.w = Math.max(84, 6 + 0.6 * Math.max(c.lab.length * cS, c.val.length * vS)); c.x = Math.max(c.x, cx0); cx0 = c.x + c.w + 4; });
    const rowTop = Y(-80), cH = 19 * kC;
    chips.forEach(c => { c.top = rowTop; });
    // BPD-41 part 3 (UI-D7 1.5.28 (1)): when 'fits' would sit under the PIP's default box, it leaves the floor row for the top right of the
    // drawing: right edge on the envelope's right end (x 250), top level with the sweep legend's first line, 4 mm or more right of the
    // legend, clear of the envelope label, the books and their label (UI-D6). If there is no such room it stays and homeClear slides or shrinks.
    // Worked out once, on the first (no-PIP scale) draw; homeClear's smaller draws get the same answer in opts.place, so it never drifts.
    const pipB = opts.fit && home && typeof homePipBox === 'function' ? homePipBox() : null;
    if (opts.fit && v2.zoom === 1 && !v2.px && !v2.py) homeBadge = homeBadgeBox();
    const under = (x, y, w, h, g, B = pipB) => { if (!B) return false; const s = home.s, L = home.f.svg.left + (x - home[0]) * s, T = home.f.svg.top + (y - home[1]) * s;
      return L - g < B.r && L + w * s + g > B.l && T - g < B.b && T + h * s + g > B.t; };
    const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
    const fc = chips[2], legTop = Y(legY + legD * Math.max(0, nLeg - 1)) - 0.7 * legS;
    const legR = Math.max(-Infinity, ...[...gh.matchAll(/data-keep="legend"[^>]*>([^<]*)</g)].map(m => -48 + 0.6 * legS * m[1].length));
    const upBox = { l: 250 - fc.w, t: legTop, r: 250, b: legTop + cH };
    const eS = fl(4.2, TEXTFLOOR.other), envLab = { l: -50, t: Y(100) - 2.5 - eS, r: -50 + 0.6 * eS * 58, b: Y(100) - 2.5 };
    const bkLabW = 0.6 * eS * `books · ${(b1 - b0).toFixed(0)} mm · ${res.Ptruss.toFixed(2)} N on this truss`.length;
    const bkBox = { l: Math.min(b0, (b0 + b1) / 2 - bkLabW / 2), t: bkTop - 2.4 - eS, r: Math.max(b0 + bkW, (b0 + b1) / 2 + bkLabW / 2), b: Y(bkBase) };
    const fitsUp = opts.place ? !!opts.place.fitsUp : !!pipB && under(fc.x, rowTop, fc.w, cH, 0) && upBox.l >= legR + 4 && upBox.t >= Y(yTop)
      && !hit(upBox, envLab) && !hit(upBox, bkBox) && !under(upBox.l, upBox.t, fc.w, cH, 0)
      && !under(upBox.l, upBox.t, fc.w, cH, 2, homeBadge);   // nor under the state badge (UI Designer's MUST on #810)
    if (fitsUp) { fc.x = upBox.l; fc.top = upBox.t; }
    const cxRow = chips.filter(c => c.top === rowTop).reduce((m, c) => Math.max(m, c.x + c.w + 4), -64);
    chips.forEach(c => {
      const w = c.w, top = c.top, h = cH, ly = top === rowTop ? top : top + h;   // a callout above its joint (fits, moved up) leads from its bottom edge
      o.push(`<g data-callout="${c.k}"${top === rowTop ? '' : ' data-moved="top-right"'}><title>${c.alt}</title>`
        + `<line x1="${c.x + w / 2}" y1="${ly}" x2="${c.ax}" y2="${Y(c.ay) + 2}" stroke="${c.col}" stroke-opacity=".6" stroke-width=".3" stroke-dasharray="1.2 1"/><circle cx="${c.ax}" cy="${Y(c.ay) + 2}" r="1" fill="${c.col}"/>`
        + `<rect data-keep="callout" x="${c.x}" y="${top}" width="${w}" height="${h}" rx="1.5" fill="var(--sheet)" stroke="${c.col}" stroke-width=".5"/>`
        + t(c.x + 3, top + 6.4 * kC, c.lab, cS, 'start') + t(c.x + 3, top + 14.4 * kC, c.val, vS, 'start', c.col) + '</g>');
    });
    // the wood pile: sticks end-on (square, end-grain ring), two twine loops; its size follows the wood used ΣL (240 mm sticks)
    // (UI-D6, UIE-18: at a smaller Home fit the floored callouts grow wider; the pile then starts just past the last one instead of under it)
    // BPD-41 part 3 (UI-D7 1.5.28 (1b)): if the pile would sit under the PIP's default box or within 8 px of it, it moves left along the
    // floor to follow the last callout still in the row (the usual 2 mm past its 4 mm gap); the pile and the callouts never swap, no callout
    // gives way. If that place doesn't clear the box either, it stays and counts in homeClear's slide / shrink. Decided once, as 'fits' is.
    const nSt = Math.max(1, Math.round((res.wood || 0) / 240)), cols = Math.max(1, Math.ceil(Math.sqrt(nSt * 1.8))), rows = Math.ceil(nSt / cols), cell = 4.2, pw = cols * cell, ph = rows * cell;
    const px0 = Math.max(208, cx0 + 2), pxL = Math.max(0, cxRow + 2);
    const pileLeft = opts.place ? !!opts.place.pileLeft : !!pipB && pxL < px0 && under(px0, Y(FL) - ph, pw, ph, 8) && !under(pxL, Y(FL) - ph, pw, ph, 8);
    const px = pileLeft ? pxL : px0;
    place = { fitsUp, pileLeft };
    let pile = '';
    for (let n = 0; n < nSt; n++) {
      const cxx = px + (n % cols) * cell, cyy = Y(FL) - ph + Math.floor(n / cols) * cell;
      pile += `<rect x="${cxx + .2}" y="${cyy + .2}" width="${cell - .4}" height="${cell - .4}" fill="var(--sheet)" stroke="var(--ink)" stroke-width=".3"/><circle cx="${cxx + cell / 2}" cy="${cyy + cell / 2}" r="${cell * 0.24}" fill="none" stroke="var(--muted)" stroke-width=".25"/>`;
    }
    pile += `<line x1="${px - .6}" y1="${Y(FL) - ph * 0.28}" x2="${px + pw + .6}" y2="${Y(FL) - ph * 0.28}" stroke="var(--accent)" stroke-width=".7"/><line x1="${px - .6}" y1="${Y(FL) - ph * 0.72}" x2="${px + pw + .6}" y2="${Y(FL) - ph * 0.72}" stroke="var(--accent)" stroke-width=".7"/>`;
    o.push(`<g data-keep="pile" data-pile="${nSt}" data-pile-w="${pw.toFixed(1)}"${pileLeft ? ' data-moved="left"' : ''}><title>Wood used: ${res.wood.toFixed(0)} mm, about ${nSt} sticks of 240 mm</title>${pic('woodpile', px, Y(FL) - ph, pw, ph, pile)}</g>`);
  }
  // swept ranges as dashed outlines, then the clickable dimension labels (main view only: they read the screen's sweep and editor)
  if (opts.ghosts) o.push(gh);
  if (tags) o.push(tags.svg);
  return { svg: o.join(''), base, home, place };
}
function memWOf(s, e) { return s.mat.b * (e.n === 4 && e.bundle === 'compact' ? 2 : e.n); }
function memW(e) { return memWOf(S, e); }
function highlight(k) {
  if (hlElem === k) return;
  hlElem = k;
  const ink = document.querySelector('#draw .memink');   // ART-D6: the picked member is its solid line, as in every look; the others are their strokes
  document.querySelectorAll('#draw .mem').forEach(l => {
    const on = +l.dataset.k === k; l.setAttribute('stroke-width', on ? 5.5 : memW(tr.elems[+l.dataset.k]));
    if (ink) { if (on) l.removeAttribute('stroke-opacity'); else l.setAttribute('stroke-opacity', 0); }
  });
  if (ink) ink.querySelectorAll('line').forEach(l => { if (+l.dataset.m === k) l.setAttribute('display', 'none'); else l.removeAttribute('display'); });
}

// ---------- wood helpers
function lengths() { return tr.elems.map(e => { const a = tr.nodes[e.i], b = tr.nodes[e.j]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }); }
function woodBreakdown() {
  const L = lengths(), by = {};
  tr.elems.forEach((e, k) => { const t = X.TYPE_LABEL[e.type]; by[t] = (by[t] || 0) + L[k] * e.n; });
  const tot = tr.elems.reduce((s, e, k) => s + L[k] * e.n, 0);
  return Object.entries(by).map(([t, v]) => `${t} ${v.toFixed(0)}`).join(' + ') + ` = <b>${tot.toFixed(0)} mm</b>`;
}
function woodTotalText() {
  const L0 = lengths(), one = tr.elems.reduce((s, e, k) => s + L0[k] * e.n, 0), ties = tr.deckNodes.length * S.opts.width;
  const A = S.mat.b * S.mat.h, g = len => (len * A * S.mat.rho * 1000).toFixed(2);
  return `${one.toFixed(0)} × ${S.load.nTruss} trusses = ${(one * S.load.nTruss).toFixed(0)} mm (M = ρ·A·ΣL = ${g(one * S.load.nTruss)} g)` +
    ` · with ${tr.deckNodes.length} cross-ties × ${S.opts.width} mm: ${(one * S.load.nTruss + ties).toFixed(0)} mm (${g(one * S.load.nTruss + ties)} g)`;
}

// ---------- stats
// the four project measurements, at the top of the page, so everyone reads the same numbers
function renderKey() { return HOOKS.renderKey(); }
function renderKeyCore() {
  const nr = noResultNow();
  if (nr && update.failed) {   // SEC-017: an update stopped on an error, so no value of the design is read here: the limits go unnumbered
    $('keyStrip').innerHTML = `<b>What Project I measures:</b> wood used ΣL (less is better) · capacity in kg of books (must reach books × FS) · mid-span deflection · fits the 300 × 100 mm envelope.
    <div class="kv"><span>This design: <b>No result</b>. ${escH(nr.summary)}</span></div>`;
    return;
  }
  const bk = S.load.mBook1 + S.load.mBook2, need = bk * S.mat.FS;
  const ok = (c, txt) => `<b class="${c ? 'ok' : 'bad'}">${txt}</b>`;
  const s = res.stable;
  if (nr) {   // UI-I10: no kg and no PASS while a value or the shape breaks the limits table (the summary is the app's own words)
    $('keyStrip').innerHTML = `<b>What Project I measures:</b> wood used ΣL (less is better) · capacity in kg of books (must reach books × FS = ${need.toFixed(1)} kg) · mid-span deflection (≤ ${S.opts.deflLimit} mm) · fits the 300 × 100 mm envelope with ≥ ${S.opts.minOverlap} mm on each desk.
    <div class="kv"><span>This design: <b>No result</b>. ${escH(nr.summary)}</span></div>`;
    return;
  }
  $('keyStrip').innerHTML = `<b>What Project I measures:</b> wood used ΣL (less is better) · capacity in kg of books (must reach books × FS = ${need.toFixed(1)} kg) · mid-span deflection (≤ ${S.opts.deflLimit} mm) · fits the 300 × 100 mm envelope with ≥ ${S.opts.minOverlap} mm on each desk.
    <div class="kv"><span>This design: wood <b>${s ? res.wood.toFixed(0) + ' mm' : '—'}</b></span>
    <span>capacity ${s ? ok(res.capKg >= need - 1e-9, res.capKg.toFixed(1) + ' kg') : ok(false, 'unstable')}</span>
    <span>deflection ${s ? ok(res.deflOK, res.midDefl.toFixed(3) + ' mm') : '—'}</span>
    <span>envelope and desks ${s ? ok(res.envelope.length === 0 && res.edgeOK, res.envelope.length === 0 && res.edgeOK ? 'OK' : 'fails') : '—'}</span>
    <span>overall ${s ? ok(res.passes, res.passes ? 'PASSES' : 'FAILS') : ok(false, 'UNSTABLE')}</span></div>`;
}
function renderStats() {
  renderKey();
  const st = $('stats'), msgs = $('msgs'), pill = $('statusPill');
  const li = [];
  tr.warn.forEach(w => li.push(['warn', w]));
  if (tr.info.bookContact === 'rigid') li.push(['info', `The top chord is curved, so the rigid book rests only on the highest joint${tr.info.touch.length > 1 ? 's' : ''} (${tr.info.touch.join(', ')}). All of its weight goes in there. An arch also pushes outward at its feet: on a table that only pushes up, a tie (the bottom chord) or the edge braces has to take that push.`]);
  if (tr.info.clawNote) li.push(['warn', tr.info.clawNote]);
  if (tr.info.braceNote) li.push(['warn', tr.info.braceNote]);
  if (res.stable) {
    const cl = res.activeSupports.filter(s => s.claw);
    if (cl.length) li.push(['info', cl.every(s => Math.abs(s.Ry) < 1e-6 * res.Ptruss)
      ? 'Claw force 0 N: nothing is trying to lift the ends, so the claws carry no load. A claw only works when the load could lift an end, for example a load out beyond a support.'
      : `The claws pull the ends down with ${cl.map(s => (-s.Ry).toFixed(2)).join(' / ')} N.`]);
    (res.released || []).forEach(r => li.push(['info', r.kind === 'claw' ? `The claw at x = ${r.x.toFixed(0)} mm would have to push up on the table, so it just hangs there.`
      : r.kind === 'slip' ? `The foot on the edge face at x = ${r.x.toFixed(0)} mm needs more friction than it has, so it slides down. While it slides, friction still holds μ × the face push (sliding friction); its foot post hangs the rest on the table corner.`
      : `The brace at x = ${r.x.toFixed(0)} mm would have to pull on the table edge, so it lets go sideways.`]));
    const br = res.activeSupports.filter(s => s.brace || s.abut);
    const cor = res.activeSupports.filter(s => s.corner);
    if (cor.length) li.push(['info', `The table edges push the ends inward with ${cor.map(s => Math.abs(s.Rx).toFixed(2)).join(' / ')} N, so the arch can't spread. Without that push the bottom chord would have to hold the ends together in tension.`]);
    if (br.length) li.push(['info', `${br.some(s => s.brace) ? 'Edge braces' : 'Feet against the edge faces'}: the table edges push in with ${br.map(s => Math.abs(s.Rx).toFixed(2)).join(' / ')} N, and friction holds ${br.map(s => s.Ry.toFixed(2)).join(' / ')} N vertically (μ ${res.mu}; friction holds rigidly until it slips, then keeps pushing back with μ × the face force while it slides). Like an arch, that sideways push lets the edges carry part of the load.`]);
    (res.slips || []).forEach(s => li.push(['bad', s.top
      ? `Joint ${s.node} sits on the table top and has to hold ${s.need.toFixed(2)} N sideways, but friction there is only μ × the downward push = ${s.have.toFixed(2)} N, so it would slide. Add a tie (bottom chord) between the feet, or let the ends bear on the table edge.`
      : `Joint ${s.node}, against the table edge, would slip: it needs ${s.need.toFixed(2)} N of friction, but μ × the face force is only ${s.have.toFixed(2)} N.`]));
  }
  if (res.lifted && res.lifted.some(s => s.pin)) li.push(['info', 'The pin would have to pull the bridge down, so it keeps only its sideways hold; the table pushes up elsewhere.']);
  if (res.lifted && res.lifted.some(s => !s.pin)) {
    const xs = res.lifted.filter(s => !s.pin).map(s => tr.nodes[s.node][0].toFixed(0)).join(' and ');
    li.push(['info', `The bridge lifts off the table at x = ${xs} mm: ${res.lifted.filter(s => !s.pin).length > 1 ? 'those rollers' : 'that roller'} would have to pull down, so ${res.lifted.filter(s => !s.pin).length > 1 ? 'they were' : 'it was'} removed and the model solved again. ${res.activeSupports.length} supports touch the table.`]);
  }
  if (!res.stable) {
    pill.innerHTML = '<span class="pill bad">Unstable</span>' + (S.anaMode === '3d' ? '<span class="mode3d">3D</span>' : '');
    if (res.unstable3D) {
      li.unshift(['bad', '<button type="button" class="btn acc sm" data-level="main" data-findstable="1">Find the closest stable bridge</button> Stable as a flat 2D truss, but unstable in 3D: with pin joints the two trusses can sway or rack sideways. In the 3D section, brace the top and bottom planes (xy) and add cross-frames (zy), at least at the ends. Or switch the analysis back to 2D.']);
      st.innerHTML = '<div class="stat"><span class="k">3D analysis</span><span class="v">—</span><span class="s">needs bracing</span></div>';
      msgs.innerHTML = li.map(([c, s]) => `<li class="${c}">${s}</li>`).join(''); return;
    }
    st.innerHTML = `<div class="stat"><span class="k">Wood used ΣL</span><span class="v">${(lengths().reduce((s, v) => s + v, 0) * S.load.nTruss).toFixed(0)} mm</span><span class="s">both side trusses</span></div>
      <div class="stat"><span class="k">D<sub>max</sub></span><span class="v">—</span></div><div class="stat"><span class="k">Capacity</span><span class="v">—</span></div>
      <div class="stat"><span class="k">Determinacy m + r vs 2j</span><span class="v">${res.m + res.r} vs ${2 * res.j}</span></div>`;
    const names = (res.loose || []).map(n => `${n} (${tr.keys[n]})`).join(', ');
    li.unshift(['bad', '<button type="button" class="btn acc sm" data-level="main" data-findstable="1">Find the closest stable bridge</button> This truss is a mechanism: the stiffness matrix cannot be solved. ' + (names ? `Joint${res.loose.length > 1 ? 's' : ''} ${names} ${res.loose.length > 1 ? 'are' : 'is'} only held by members in one straight line, so nothing stops ${res.loose.length > 1 ? 'them' : 'it'} moving sideways. Add a vertical or a diagonal there.` : 'No single joint is loose, so a whole block of the truss can swing. Usually that is two parts joined at just one joint (for example where an arch touches the top chord, which makes a hinge) or a four-sided panel with no diagonal.')]);
    msgs.innerHTML = li.map(([c, s]) => `<li class="${c}">${s}</li>`).join('');
    return;
  }
  const f = res.failing, nr = noResultNow();   // UI-I10: no PASS and no kg while the values or the shape break the limits table
  pill.innerHTML = nr ? '<span class="pill"><span aria-hidden="true">⟂</span> No result</span>' : (res.passes ? '<span class="pill ok">Passes all checks</span>' : `<span class="pill bad">Fails ${f.length ? f.length + ' member' + (f.length > 1 ? 's' : '') : 'a check'}</span>`) + (res.mode3 ? '<span class="mode3d" title="3D analysis">3D</span>' : '');
  if (res.mode3) {
    const M = res.mode3;
    li.unshift(['info', `<b>3D analysis.</b> Both trusses, the ties, ${M.bracingWood > 0 ? 'and the bracing and cross-frames' : 'and the cross-frames'} are solved together. Wood ${res.wood.toFixed(0)} mm includes ${M.bracingWood.toFixed(0)} mm of ties and bracing (2D count was ${M.wood2.toFixed(0)} mm). Each member shows the worse of its front and back copies. Deflection is the largest deck movement; the deck sways ${M.sway.toFixed(3)} mm sideways.`]);
    if (M.failBr.length) li.push(['bad', `Bracing fails: ${M.failBr.map(x => `${({ tie: 'tie', lat: 'lateral brace', sway: 'cross-frame brace' })[x.type] || x.type} ${Math.abs(x.F).toFixed(1)} N (${x.mode})`).join(', ')}. See the 3D section.`]);
  }
  const worst = res.members.reduce((a, b) => (b.util > a.util ? b : a), res.members[0]);
  const uCol = res.maxUtil >= 1 ? 'var(--bad)' : res.maxUtil >= .8 ? 'var(--warn)' : 'var(--ok)';
  const tiesLen = res.nTies * S.opts.width;
  st.innerHTML = `
    <div class="stat"><span class="k">Wood used ΣL</span><span class="v">${res.wood.toFixed(0)} mm</span><span class="s">${res.mode3 ? `3D: both trusses + ${res.mode3.bracingWood.toFixed(0)} mm ties and bracing` : `${res.totalLen.toFixed(0)} mm per truss × ${S.load.nTruss}${S.opts.crossTies ? ` + ${tiesLen.toFixed(0)} mm ties` : ''}`} · M = ${res.massTruss.toFixed(2)} g${S.opts.crossTies ? ` (${res.massTotal.toFixed(2)} g with ties)` : ''}</span></div>
    <div class="stat"><span class="k">D<sub>max</sub> mid-span</span><span class="v" style="color:${res.deflOK ? 'inherit' : 'var(--bad)'}">${res.midDefl.toFixed(3)} mm</span><span class="s">limit ${(+S.opts.deflLimit).toFixed(1)} mm</span></div>
    <div class="stat"><span class="k">Capacity</span><span class="v" style="color:${nr ? 'inherit' : uCol}">${!nr && isFinite(res.capKg) ? res.capKg.toFixed(1) + ' kg' : '—'}</span><span class="s">${nr ? 'No result. ' + escH(nr.summary) : ''}${!nr && isFinite(res.capFactor) ? res.capFactor.toFixed(1) + '× the books' : ''}${nr ? '' : ` · most-used member ${worst.k} at ${(res.maxUtil * 100).toFixed(0)}% (${worst.mode || 'no load'})`}</span></div>
    <div class="stat"><span class="k">Determinacy m + r vs 2j</span><span class="v">${res.m + res.r} vs ${2 * res.j}</span></div>`;
  if (f.length) {
    const by = {}; f.forEach(m => { (by[m.mode] = by[m.mode] || []).push(m.k); });
    Object.entries(by).forEach(([mode, ks]) => li.push(['bad', `${mode === 'buckling' ? 'Buckles' : mode === 'crushing' ? 'Crushes' : 'Breaks in tension'}: member${ks.length > 1 ? 's' : ''} ${ks.join(', ')}.`]));
  }
  if (!res.edgeOK) li.push(['bad', `Each end reaches only ${res.overlap.toFixed(0)} mm onto the desks; the edge check needs at least ${(+S.opts.minOverlap).toFixed(0)} mm, or a slightly off-centre bridge could slip into the gap. Add desk panels or lengthen the bridge.`]);
  if (!res.deflOK) li.push(['bad', `Mid-span deflection ${res.midDefl.toFixed(3)} mm is over the ${S.opts.deflLimit} mm limit.`]);
  res.envelope.forEach(e => li.push(['bad', e]));
  if (res.size) { const o = res.size.outer, c = res.size.centre, f = v => (Math.round(v * 10) / 10).toFixed(1);
    li.push(['info', `Built size, outside faces (what the limits check): width ${f(o.width)} mm (${f(c.width)} centre to centre) · height ${f(o.height)} mm above the deck${res.size.tiesOnTop ? ', ties on top' : ''} (${f(c.height)}) · ${f(o.depth)} mm below (${f(c.depth)}) · length ${f(o.length)} mm (${f(c.length)}).`]); }
  if (Math.abs(res.dmax - res.midDefl) > 1e-4 && res.dnode !== res.midNode) li.push(['info', `Largest vertical movement anywhere is ${res.dmax.toFixed(3)} mm at joint ${res.dnode}.`]);
  msgs.innerHTML = li.map(([c, s]) => `<li class="${c}">${s}</li>`).join('');
}

// ---------- table
function rowsForCsv() {
  const head = ['Elem', 'i', 'j', 'Type', 'Sticks', 'L (mm)', 'F (N)', 'T/C', 'P_cr (N)', 'Buckling?(Y/N)', 'Capacity (N)', 'Use (%)', 'Governs'];
  if (!res.stable) return [head];
  return [head].concat(res.members.map(m => [m.k, m.i, m.j, X.TYPE_LABEL[m.type], m.n + (m.n === 4 && m.bundle === 'compact' ? ' (2x2)' : ''), m.L.toFixed(1), m.F.toFixed(2), m.TC, m.Pcr.toFixed(1), m.buckles,
    (m.F > 0 ? m.capT : m.F < 0 ? m.capC : 0).toFixed(1), (m.util * 100).toFixed(0), m.mode]));
}
// the design facts to hand-check (UI-S10 4): they sit in a closed disclosure under the Members table
function factsHTML() {
  const angs = {};
  tr.elems.forEach(e => { if (e.type !== 'diag') return; const a = tr.nodes[e.i], b = tr.nodes[e.j]; angs[(Math.atan2(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0])) * 180 / Math.PI).toFixed(1)] = 1; });
  const sup = res.stable ? res.activeSupports.map(s => `${s.claw ? 'claw' : s.brace ? 'edge brace' : s.pin ? 'pin' : 'roller'} x=${tr.nodes[s.node][0].toFixed(0)}: ${s.Ry.toFixed(2)} N`).join(' · ') : '';
  const sumR = res.stable ? res.activeSupports.reduce((a, s) => a + s.Ry, 0) : 0;
  return `<dt>Design load on one truss</dt><dd>${res.Ptruss.toFixed(2)} N (W = ${res.W.toFixed(2)} N × FS ${S.mat.FS} ÷ ${S.load.nTruss})</dd>
    <dt>Book footprint</dt><dd>${(+S.bookLen).toFixed(0)} mm, x = ${tr.bookSpan[0].toFixed(0)} to ${tr.bookSpan[1].toFixed(0)} mm, over ${res.Fval.length} deck joints</dd>
    <dt>Diagonal angles</dt><dd>${Object.keys(angs).map(a => a + '°').join(', ') || 'no diagonals'}</dd>
    <dt>Side (end-post) angle</dt><dd>${tr.info.sideAngleActual.toFixed(1)}°</dd>
    <dt>Bottom chord</dt><dd>${tr.info.curve ? `${{ arc: 'circular arc', catenary: 'catenary', parabola: 'parabola' }[tr.info.shape]}, ${Math.abs(tr.info.curve).toFixed(0)} mm ${tr.info.curve < 0 ? 'below the deck (sag)' : 'above the desk (arch)'} at mid-span` : 'flat, at desk level'}</dd>
    <dt>Overlap on each desk</dt><dd>${tr.overlap.toFixed(0)} mm (edge check needs ≥ ${(+S.opts.minOverlap).toFixed(0)} mm${S.opts.minOverlap > 0 ? ` · ${(tr.overlap / S.opts.minOverlap).toFixed(2)}× the minimum` : ''})</dd>
    <dt>Panels</dt><dd>${tr.widths.length} total, ${tr.deskPanels} on each desk · overall ${tr.overall.toFixed(0)} mm</dd>
    ${sup ? `<dt>Reactions (hand-check)</dt><dd>${sup} · sum ${sumR.toFixed(2)} N</dd>` : ''}
    <dt>Wood used, one truss</dt><dd>${woodBreakdown()}</dd>
    <dt>Wood used, whole bridge</dt><dd>${woodTotalText()}</dd>`;
}
function renderTable() { const f = $('facts'); if (f) f.innerHTML = factsHTML(); }
function isFocus(k) { const e = tr.elems[k]; return !!e && S.focus.some(f => f.key === e.key || f.mkey === e.key); }
function toggleFocus(k) {
  const e = tr.elems[k]; if (!e) return;
  const i = S.focus.findIndex(f => f.key === e.key || f.mkey === e.key);
  if (i >= 0) S.focus.splice(i, 1);
  else { const m = tr.elems[e.mirror]; S.focus.push({ key: e.key, mkey: m && m !== e ? m.key : null, label: `${X.TYPE_LABEL[e.type]} ${k}${m && m !== e ? ' + ' + e.mirror : ''}` }); }
  update();
}
function renderFocus() {
  const el = $('focusChips'); if (!el) return;
  el.innerHTML = S.focus.length ? S.focus.map((f, i) => `<span class="chip on" style="display:inline-flex;gap:6px;align-items:center;padding:3px 8px">${f.label}<button type="button" class="btn ghost sm" data-level="quiet" data-unf="${i}" aria-label="Remove ${f.label} from focus" style="padding:0 6px">×</button></span>`).join('')
    : '<span class="note">None yet. Mark members with ◎ in Analysis › Members.</span>';
  el.querySelectorAll('[data-unf]').forEach(b => b.addEventListener('click', () => { S.focus.splice(+b.dataset.unf, 1); update(); }));
}
function setSticks(k, fn) {
  const e = tr.elems[k]; if (!e) return;
  const cur = { n: e.n, bundle: e.bundle };
  const nv = Object.assign({}, cur, fn(cur));
  S.sticks = Object.assign({}, S.sticks);
  [e, tr.elems[e.mirror]].forEach(m => { if (!m) return; if (nv.n === 1) delete S.sticks[m.key]; else S.sticks[m.key] = { n: nv.n, bundle: nv.bundle }; });
  update();
}
// a CSV cell that a spreadsheet would read as a formula (= + - @ ...) is kept as text; plain numbers stay numbers
// a cell a spreadsheet would read as a formula gets a leading ' (CSV injection); leading spaces and tabs are looked past,
// since some spreadsheets trim them first (Black Hat, UI Engineer, TE-B-346/359). Plain signed numbers stay numbers.
function csvSafe(v) { if (typeof v !== 'string') return v; const t = v.replace(/[\u0000-\u001F\u007F]+/g, ' '), u = t.replace(/^\s+/, ''); return /^[=+\-@]/.test(u) && !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(u) ? "'" + t : t; }
function csvOf(rows) { return rows.map(r => r.map(v => { v = csvSafe(v); return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join(',')).join('\n'); }
function csvText() { return infoLines().map(l => '# ' + l).join('\n') + '\n' + csvOf(rowsForCsv()); }

