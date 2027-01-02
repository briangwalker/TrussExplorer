// ---------- trackers
// the chart's colours come from the stage when there is one (#393): a light stage keeps light ink and meaning colours
// in dark mode; the classic page (no #stage) reads the page's own
function cssv(v) { return getComputedStyle(document.getElementById('stage') || document.documentElement).getPropertyValue(v).trim(); }
$('trackTabs').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-t]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); $('s-track').open = true;   // a tab in the header must not fold the section
  S.tab = b.dataset.t === 'trade' && S.tradeDim === 'c3' ? 'c3' : b.dataset.t; save(); paintTabs(); drawTrackers(); if (fsEl === '#trackBody') setFs('#trackBody');
});
// #759 (UI-A7): the Trade-off chart has no 2D | 3D of its own; its form follows Analysis 2D / 3D (#chartDimDock, the top bar's switch)
function paintTabs() {
  document.querySelectorAll('#trackTabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === S.tab || (b.dataset.t === 'trade' && S.tab === 'c3'))));
  document.querySelectorAll('#chartDimDock [data-cd]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.cd === (S.tab === 'c3' ? 'c3' : (S.tab === 'trade' ? 'trade' : (S.tradeDim || 'trade'))))));
  document.querySelectorAll('#s-track [data-panel]').forEach(p => { p.hidden = p.dataset.panel !== S.tab; });
}
// The marks of an axis from lo to hi, about n of them. Always a short list, whatever the range (BPD-69): the end margin follows the step, there are
// never more than n + 2, and a mark that isn't a number or reads the same as the last one (a step too small for the numbers) is left out.
function niceTicks(lo, hi, n) {
  const span = hi - lo || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) || mag * 10;
  const out = [], end = hi + Math.min(1e-9, step * 1e-6);
  for (let v = Math.ceil(lo / step) * step, i = 0; i < n + 2 && v <= end; v += step, i++) { const t = +v.toFixed(6); if (Number.isFinite(t) && t !== out[out.length - 1]) out.push(t); }
  return out;
}
function setupCanvas(cv) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 600, h = cv.clientHeight || 320;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
// The chart's own look (ART-M6, #211), set by a theme on #stage; without these the chart is as it always was. --te-chart-grid, --te-chart-ink
// (the numbers and words of the axes), --te-chart-font (a family, or a size and a family), --te-chart-dot: round | pixel. pixel = the dots are
// LCD cells, and they plot from right to left when Analysis opens: --te-dot is a dot's size (2 to 12 px, 6), --lcd-pixel one cell's (2 to 8 px, 3).
// A chart in the small view (small) stays as it was, on its window's own ground (ART-W16).
function chartLook(small) {
  if (small) return { pixel: false, cell: 1, n: 1, grid: cssv('--line'), ink: '', font: '' };
  const num = (v, lo, hi, d) => { const n = parseFloat(cssv(v)); return n >= lo && n <= hi ? n : d; }, font = cssv('--te-chart-font');
  const cell = num('--lcd-pixel', 2, 8, 3), dpr = window.devicePixelRatio || 1;   // a cell is whole device pixels, so its edges are crisp
  return { pixel: cssv('--te-chart-dot') === 'pixel', cell: Math.max(1, Math.round(cell * dpr)) / dpr, n: Math.max(1, Math.round(num('--te-dot', 2, 12, 6) / cell)),
    grid: cssv('--te-chart-grid') || cssv('--line'), ink: cssv('--te-chart-ink'), font: !font ? '' : /^[\d.]+px\s/.test(font) ? font : '16px ' + font };
}
const CHART_PATCH = '#f6f8ec';   // as on the calculator's results card
// one dot in LCD cells, on the screen's own grid of cells: n x n of them for a design, the outline of that square for a ring, a plus of five cells
// for a refined design, and for no result (ART-C7) a base of three cells with an upright on its middle
function cellDot(ctx, L, x, y, kind) {
  const c = L.cell, at = (v, n) => Math.round(v / c - n / 2) * c;
  if (kind === 'refined') { const a = at(x, 3), b = at(y, 3); ctx.beginPath(); ctx.rect(a + c, b, c, c); ctx.rect(a, b + c, 3 * c, c); ctx.rect(a + c, b + 2 * c, c, c); ctx.fill(); return; }
  if (kind === 'none') { const a = at(x, 3), b = at(y, 3); ctx.beginPath(); ctx.rect(a + c, b, c, 2 * c); ctx.rect(a, b + 2 * c, 3 * c, c); ctx.fill(); return; }
  const a = at(x, L.n), b = at(y, L.n), d = L.n * c;
  if (kind === 'ring') { ctx.strokeRect(a + 0.5, b + 0.5, d - 1, d - 1); return; }
  ctx.fillRect(a, b, d, d);
}
function axes(ctx, w, h, xr, yr, xl, yl, pad) {
  const P = pad || { l: 58, r: 14, t: 12, b: 40 };
  const X = v => P.l + (v - xr[0]) / (xr[1] - xr[0]) * (w - P.l - P.r);
  const Y = v => h - P.b - (v - yr[0]) / (yr[1] - yr[0]) * (h - P.t - P.b);
  const L = chartLook(pad === SMALL_P);
  ctx.font = L.font || '11px IBM Plex Mono, monospace'; ctx.lineWidth = 1;
  ctx.strokeStyle = L.grid; ctx.fillStyle = L.ink || cssv('--muted');
  niceTicks(xr[0], xr[1], 6).forEach(v => { const x = X(v); ctx.beginPath(); ctx.moveTo(x, P.t); ctx.lineTo(x, h - P.b); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(String(v), x, h - P.b + 14); });
  niceTicks(yr[0], yr[1], 5).forEach(v => { const y = Y(v); ctx.beginPath(); ctx.moveTo(P.l, y); ctx.lineTo(w - P.r, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(String(v), P.l - 6, y + 4); });
  ctx.fillStyle = L.ink || cssv('--ink'); ctx.textAlign = 'center'; ctx.fillText(xl, P.l + (w - P.l - P.r) / 2, h - 6);
  ctx.save(); ctx.translate(13, P.t + (h - P.t - P.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yl, 0, 0); ctx.restore();
  return { X, Y, P };
}
const GLABEL = { ...Object.fromEntries(CHOICES.map(ch => ['c_' + ch.key, k => k == null ? ch.name + ' as set' : ch.opts[k] || k])), ties3: k => k == null ? 'bottom ties as set' : (k ? 'with bottom ties' : 'no bottom ties'), tilt3: k => k == null ? 'tilt as set' : k + '°', width3: k => k == null ? 'width as set' : k + ' mm', brace3: k => k == null ? 'no bracing set (2D)' : ((BRACE_SETS[k] || {}).name || k),
  overlap: v => `overlap ${(+v).toFixed(0)} mm`, curve: v => +v === 0 ? 'flat' : (v < 0 ? `sag ${-v} mm` : `arch ${v} mm`),
  height: v => `h ${v} mm`, panels: v => `${v} panels`, pattern: v => PNAME[v] || v,
  supportOffset: v => `support ${(+v).toFixed(0)} mm back`, sideAngle: v => `side ${v}°`, ratio: v => `taper ${(+v).toFixed(2)}`,
  topEnd: v => `Δh ${v} mm`, botEnd: v => `Δp ${v} mm`, claw: v => v === 'on' ? 'claws' : 'no claws', brace: v => v === 'on' ? 'edge braces' : 'no braces',
  loadShape: v => LOAD_SHAPES[v] || v, loadX: v => v == null || v === 'null' ? 'spread / mid-span' : `load at ${v} mm`, bookKg: v => v == null || v === 'null' ? 'books as set' : `books ${v} kg`,
};
// a design that slips off the table is not a usable result (TE-066); older rows without slipOK count as not slipping
const okRow = r => r.envOK && r.edgeOK !== false && r.slipOK !== false;
// frontier candidates also pass the deflection check (capacity itself is strength only)
const frontOK = r => okRow(r) && (!(r.D > 0) || !SweepState.ctx() || r.D <= SweepState.ctx().defl);
// RMA-21 (TE-B-705, UI-I10): a design the limits refuse (?limits=1: the sweep gives it noResult, its first rule) has no
// result, so it is never on a best-trade line, never a 'Least wood' or 'Strongest' pick and never shows a kg. Without the
// flag only a design in which no stick carries a load has noResult ('load', SEC-020); any other sweep's charts, tables and texts are as before.
const hasResult = r => !r.noResult;
const noResText = r => r.noResult === 'error' ? 'no result (the limits check failed)' : r.noResult === 'load' ? 'no result (no stick carries a load)' : `no result (breaks the limits: ${r.noResult})`;
function gcolor(i) { return cssv('--g' + ((i % 8) + 1)); }
function groupsOf(rows) {
  const g = S.groupBy || 'none';
  if (g === 'none') return [{ label: 'this sweep', rows }];
  const m = new Map();
  rows.forEach(r => { const key = groupKey(g, r); if (!m.has(key)) m.set(key, []); m.get(key).push(r); });
  return [...m.entries()].sort((a, b) => (typeof a[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]))))
    .map(([k, rr]) => ({ label: (GLABEL[g] || String)(k), rows: rr }));
}
function frontier(rows, yOf) {
  yOf = yOf || (r => r.capKg);
  // !r.noResult is hasResult(r), written out: tests/sampler.test.js loads frontier() on its own
  const s = rows.filter(r => !r.noResult && isFinite(yOf(r)) && frontOK(r)).slice().sort((a, b) => a.wood - b.wood || yOf(b) - yOf(a));
  const f = []; let best = -Infinity;
  s.forEach(r => { if (yOf(r) > best + 1e-9) { f.push(r); best = yOf(r); } });
  return f;
}
// load multiple (of the factored design load) a design survives on strength AND deflection
const combined = r => Math.min(r.util > 0 ? 1 / r.util : Infinity, r.D > 0 ? SweepState.ctx().defl / r.D : Infinity);

// ---------- saved sweeps (kept in this browser only)
const SKEY = 'se310-truss-saved';
let saved = [];
try { saved = cleanData(JSON.parse(localStorage.getItem(SKEY) || '[]')) || []; if (!Array.isArray(saved)) saved = []; } catch (e) { saved = []; }
function persistSaved() { try { localStorage.setItem(SKEY, JSON.stringify(saved)); return true; } catch (e) { return false; } }
function renderSaved() {
  const el = $('savedList'); el.innerHTML = '';
  saved.forEach((sv, i) => {
    const wrap = document.createElement('span'); wrap.className = 'chip on'; wrap.style.display = 'inline-flex'; wrap.style.gap = '6px'; wrap.style.alignItems = 'center'; wrap.style.padding = '4px 8px';
    wrap.innerHTML = `<label class="check" style="font-size:12px"><input type="checkbox" ${sv.show !== false ? 'checked' : ''} data-sv="${i}"> <span class="swatch" style="background:${gcolor(i + 3)};opacity:.6"></span>${escH(sv.name)}</label><span class="note" style="font-size:11px">FS ${sv.FS} · ${sv.bookKg.toFixed(2)} kg</span><button type="button" class="btn ghost sm" data-level="quiet" data-del="${i}" aria-label="Delete saved sweep ${sv.name}" style="padding:0 6px">×</button>`;
    el.appendChild(wrap);
  });
  el.querySelectorAll('input[data-sv]').forEach(c => c.addEventListener('change', () => { saved[+c.dataset.sv].show = c.checked; persistSaved(); drawTrackers(); }));
  el.querySelectorAll('button[data-del]').forEach(b => b.addEventListener('click', () => { saved.splice(+b.dataset.del, 1); persistSaved(); renderSaved(); drawTrackers(); }));
}
$('saveSweep').addEventListener('click', () => {
  if (!SweepState.rows().length) { $('saveMsg').textContent = 'Run a sweep first.'; return; }
  const name = cleanData(($('cmpName').value || `FS ${SweepState.ctx().FS} · ${(+SweepState.ctx().bookKg || 0).toFixed(1)} kg`).slice(0, 40));
  const trade = frontier(SweepState.rows()).map(r => ({ wood: r.wood, capKg: r.capKg, label: summaryOf(r) }));
  const cf = frontier(SweepState.rows(), combined).map(r => ({ wood: r.wood, cf: combined(r), label: summaryOf(r) }));
  saved.push({ name, FS: SweepState.ctx().FS, bookKg: SweepState.ctx().bookKg, trade, cf, show: true });
  if (saved.length > 12) saved.shift();
  $('saveMsg').textContent = persistSaved() ? `Saved "${name}" in this browser.` : `Saved "${name}" for this visit only (this browser blocks storage).`;
  $('cmpName').value = ''; renderSaved(); drawTrackers();
});
// BPD-57 (#767, UI-C10): until the person picks something in Group by, the charts start coloured. Panels, unless the sweep has only one
// panels value; then the first swept input, in Inputs order, that makes 2 to 8 groups; none has: 'none' (one colour).
// GROUP_ORDER is Inputs order (the sections' and rows' order in the Inputs window); tests/ui/groupstart.mjs holds it to the page.
// Each has its name in the sweep's own list (dimLabel, 85-sweep-sheets.js): pattern and side angle share one, load shape and position too.
const GROUP_ORDER = ['c_topShape', 'c_bottom', 'pattern', 'height', 'topEnd', 'curve', 'botEnd', 'ratio', 'sideAngle', 'c_deskEnds', 'overlap', 'c_supportMode', 'claw', 'c_edgeBear', 'brace',
  'supportOffset', 'bookKg', 'loadShape', 'loadX', 'tilt3', 'width3', 'ties3', 'brace3'];
const GROUP_DIM = { pattern: 'pv', sideAngle: 'pv', loadShape: 'lx', loadX: 'lx' };
const groupKey = (g, r) => g === 'overlap' || g === 'supportOffset' ? Math.round(r[g]) : r[g];
function groupStartOf(rows, sheet) {
  rows = rows.filter(r => !r.refined);   // zooming in around one design adds rows, not a new sweep
  const count = g => { const s = new Set(); for (const r of rows) { s.add(groupKey(g, r)); if (s.size > 8) break; } return s.size; };   // groups g makes, counted no further than 9
  if (!rows.length || count('panels') > 1) return 'panels';
  // rows also carry values that only follow from another input, so ask the sweep's data sheet what was swept (an old file may have none)
  const names = sheet && Array.isArray(sheet.rows) ? new Set(sheetRows(sheet).map(q => q.name)) : null;
  const swept = g => !names || names.has(dimLabel(GROUP_DIM[g] || g));
  return GROUP_ORDER.find(g => { if (!swept(g)) return false; const n = count(g); return n >= 2 && n <= 8; }) || 'none';
}
function groupStart() {
  if (S.c3.groupPicked) return;
  S.groupBy = groupStartOf(SweepState.rows(), (SweepState.ctx() || {}).sheet); $('groupBy').value = S.groupBy;
}
groupStart(); SweepState.on(groupStart);   // before the first sweep, then after each one (run, restored or opened from a file)
$('groupBy').value = S.groupBy || 'none';
$('groupBy').addEventListener('change', ev => { S.groupBy = $('groupBy').value; if (ev.isTrusted) S.c3.groupPicked = 1; save(); drawTrackers(); });
renderSaved();

let tradePts = null, curvePts = null;
// UIE-27 (TE-B-2108): while no chart, Members table or history has a place on screen (Truss, in the window layout), only the drawing is left out:
// it held the way back to Truss still. What was left out is drawn in the frame that shows one again, before that frame is painted
// (a ResizeObserver runs after layout and before paint), unless nothing it shows has changed since it was last drawn.
const trackPics = () => [$('tradeCanvas'), $('c3Canvas'), $('curveCanvas'), $('memPanel'), document.querySelector('[data-panel="hist"]')].filter(Boolean);
const trackSig = () => { const st = document.getElementById('stage'); return JSON.stringify([SweepState.version, SweepState.live().kind === 'none' ? 0 : performance.now(), saved.map(q => [q.name, q.show]), Object.assign({}, S, { shell: 0 }), st && st.dataset.theme, document.documentElement.dataset.theme, innerWidth, innerHeight, trackPics().map(e => e.width)]); };
let trackDrawn = '', trackLeft = false;
const trackSeen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
  if (!trackLeft || !trackPics().some(e => e.getClientRects().length)) return;
  trackSeen.disconnect(); trackLeft = false; if (trackSig() !== trackDrawn) drawTrackers();
});
function drawTrackers() {
  queueSweepSave(); try { paintSheet(); } catch (e) {}
  paintTabs();
  if (!$('s-track').open) return;
  if (trackSeen && !trackPics().some(e => e.getClientRects().length)) { if (!trackLeft) { trackLeft = true; trackPics().forEach(e => trackSeen.observe(e)); } return; }
  if (S.tab === 'trade') drawTrade(); else if (S.tab === 'curve') drawCurve(); else if (S.tab === 'c3') draw3(); else if (S.tab === 'mem') renderMembers(); else renderHistory();
  paintAllHidden();
  trackDrawn = trackSig();   // after the drawing, which sets the canvas's size
}
// a clear notice on the chart when every group is switched off, so an empty chart is not mistaken for one still loading
function paintAllHidden() {
  [['tradeCanvas', 'tradeLegend'], ['c3Canvas', 'c3Legend'], ['curveCanvas', 'curveLegend']].forEach(([cid, lid]) => {
    const box = $(cid).parentElement; let n = box.querySelector('.allhid');
    const gs = $(lid).querySelectorAll('[data-g]'), off = $(lid).querySelectorAll('[data-g].off');
    const all = gs.length > 0 && off.length === gs.length;
    if (!all) { if (n) n.remove(); return; }
    if (!n) {
      n = document.createElement('div'); n.className = 'allhid';
      n.innerHTML = '<b>All groups are hidden</b><span>Every group in the legend is switched off, so nothing is drawn.</span><button type="button" class="btn sm" data-showall="1">Show all groups</button>';
      n.querySelector('button').addEventListener('click', () => { Object.keys(S.hideG).forEach(k => { if (k.startsWith((S.groupBy || 'none') + '|')) delete S.hideG[k]; }); save(); drawTrackers(); });
      box.appendChild(n);
    }
  });
}
function emptyCanvas(cv, msg) {
  const { ctx, w, h } = setupCanvas(cv);
  ctx.clearRect(0, 0, w, h);
  if (msg) { ctx.fillStyle = cssv('--muted'); ctx.font = '13px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(msg, w / 2, h / 2); }
  return { ctx, w, h };
}
// ---------- the chart's data states (UI-A14, UI-S5; UIE-11, TE-B-736): 'no-sweep' (your bridge is the one dot, an arrow to Run sweep),
// 'stale' (the sweep bar's own out-of-date fact, SweepState.facts().stale: dots fade, a banner names what changed) and 'fresh'.
// Words come from TrussStrings ('chart.state.*'), set as text. Nothing is saved (TE-B-447). The canvas carries data-chart-state and data-dot-alpha for tests.
const csT = (k, m) => String(TrussStrings.t(k)).replace(/\{([a-z]+)\}/g, (a, n) => (m && n in m ? String(m[n]) : a));
const CS_TOP = { ana: 'analysis', d3: 'd3', pat: 'pattern', vp: 'verticals', mat: 'material', load: 'load', opts: 'options', on: 'ranges', vals: 'ranges', sel: 'ranges', focus: 'focus' };
const CS_D = { height: 'height', panels: 'panels', overall: 'length', ratio: 'taper', curve: 'curve', bottom: 'curve', overlap: 'overlap', bookLen: 'bookLen', loads: 'load',
  family: 'pattern', diagLeft: 'members', diagMiddle: 'members', vertLeft: 'members', approachDiag: 'members', edgeVert: 'members', deskVert: 'members',
  topShape: 'top', topEnd: 'top', botEnd: 'botEnd', sideAngle: 'sides', sideLean: 'sides', deskMode: 'supports', deskPanels: 'supports', deskEnds: 'supports', supportMode: 'supports', edgeBear: 'supports' };
// the inputs in mat, load and opts that Inputs shows under another heading than their part's one word (TE-B-2250b, the UI Designer's words)
const CS_PART = { mat: { FS: 'fs' }, load: { nTruss: 'sideTrusses' }, opts: { deflLimit: 'deflLimit', minOverlap: 'minOverlap', width: 'width', crossTies: 'crossTies' } };
// what changed since the last sweep, in words: the parts of the sweep's own signature (sweepSig, app/60-sweep.js) that differ, read only
function chartStaleWhat() {
  let a, b; try { a = JSON.parse(lastSig); b = JSON.parse(sweepSig()); } catch (e) { return csT('chart.state.whatInputs'); }
  if (!a || !b) return csT('chart.state.whatInputs');
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y), out = [], word = (map, k, other) => Object.hasOwn(map, k) ? map[k] : other;
  const add = k => { const w = csT('chart.state.what' + k.charAt(0).toUpperCase() + k.slice(1)); if (!out.includes(w)) out.push(w); };
  const da = a.d || {}, db = b.d || {};
  Object.keys(Object.assign({}, da, db)).forEach(f => { if (!same(da[f], db[f])) add(word(CS_D, f, 'bridge')); });
  Object.keys(Object.assign({}, a, b)).forEach(k => {
    if (k === 'd' || same(a[k], b[k])) return;
    const all = word(CS_TOP, k, 'inputs'), own = Object.hasOwn(CS_PART, k) && a[k] && b[k] ? CS_PART[k] : null;   // load is null while it is swept: then the one word
    if (!own) return add(all);
    Object.keys(Object.assign({}, a[k], b[k])).forEach(f => { if (!same(a[k][f], b[k][f])) add(word(own, f, all)); });
  });
  if (!out.length) return csT('chart.state.whatInputs');
  const list = out.length > 3 ? out.slice(0, 3).concat([csT('chart.state.whatMore')]) : out;
  return list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + csT('chart.state.and') + list[list.length - 1];
}
// UIE-12 (TE-B-737): 'quick-look' after a pilot, the bar's own pilot-done fact (facts().mode 'pilot', not out of date, nothing running):
// the chart shows only the pilot's random designs and offers the full search
// UIE-12b (TE-B-856, UI-S5 'Sweeping: dots appear as designs finish'): while a sweep, a pilot or the full search runs
// (SweepState.live(), #578) the chart draws the designs finished so far; it comes first, so a run started from any state shows them
function chartStateOf(cv) {
  if (SweepState.live().kind !== 'none') return 'sweeping';
  if (!SweepState.rows().length && !(cv.id === 'tradeCanvas' && shownSaved().length)) return 'no-sweep';
  const f = SweepState.facts(), idle = !f.busy && !f.running;
  if (f.stale === true && idle) return 'stale';
  return f.mode === 'pilot' && idle && SweepState.rows().length ? 'quick-look' : 'fresh';
}
// the quick-look banner's button: the full-search handler the pilot box's own 'Looks right: run the full search…' calls (app/60-sweep.js), not a copy
function chartRunFull() { if (typeof openBigModal === 'function') openBigModal(); }
// the bar's Run sweep as it shows now (words or its ▶ icon, UI-W15)
function focusRunSweep() {
  const vis = e => e && e.getClientRects().length && !e.closest('[hidden]');
  const b = [...document.querySelectorAll('#runSweep, #win-sweep [data-ic="run"]')].find(vis) || $('runSweep');
  if (b) { b.scrollIntoView({ block: 'nearest' }); b.focus(); }
}
// an arrow on the canvas from (x0, y0) toward the bottom-left corner of the chart, where the sweep bar and its Run sweep sit (UI-A2)
function csArrow(ctx, x0, y0, x1, y1) {
  const a = Math.atan2(y1 - y0, x1 - x0), L = 9;
  ctx.save(); ctx.strokeStyle = cssv('--accent'); ctx.fillStyle = cssv('--accent'); ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * L * 0.8, y1 - Math.sin(a) * L * 0.8); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - L * Math.cos(a - 0.45), y1 - L * Math.sin(a - 0.45)); ctx.lineTo(x1 - L * Math.cos(a + 0.45), y1 - L * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// UIE-13 (UI Designer's SHOULD 1 and QA's SHOULD 2 on #551): the arrow stays visible end to end. When the straight line from (x0, y0) to
// Run sweep's corner would pass under the chart's note, it starts just outside the note's corner that faces the target instead, so no part
// of it is hidden. Canvas px. The ends are kept on the canvas (data-arrow) for the tests.
function csArrowAround(cv, ctx, x0, y0, x1, y1) {
  const el = cv.parentElement && cv.parentElement.querySelector(':scope > .chartstate'), c = cv.getBoundingClientRect();
  const n = el && el.getClientRects().length ? el.getBoundingClientRect() : null, G = 8;
  if (n && n.width > 0) {
    const L = n.left - c.left - G, R = n.right - c.left + G, T = n.top - c.top - G, B = n.bottom - c.top + G;
    const hits = (ax, ay, bx, by) => { for (let i = 0; i <= 40; i++) { const x = ax + (bx - ax) * i / 40, y = ay + (by - ay) * i / 40; if (x > L && x < R && y > T && y < B) return true; } return false; };
    if (hits(x0, y0, x1, y1)) {
      // the target is below-left of the note (the usual case): from the note's bottom-left corner; left only: from its left side;
      // below only: from under its bottom edge. Each start is outside the note and the line moves away from it.
      if (x1 < L && y1 > B) { x0 = L; y0 = B; } else if (x1 < L) { x0 = L; y0 = Math.max(T, Math.min(B, y1)); } else if (y1 > B) { x0 = Math.max(L, Math.min(R, x1)); y0 = B; }
    }
  }
  csArrow(ctx, x0, y0, x1, y1); cv.dataset.arrow = [x0, y0, x1, y1].map(v => Math.round(v)).join(',');
}
// QA's SHOULD 1 on #551 (UIE-13): one polite live region per chart, in the page from load and empty; a banner (out of date, quick look)
// only sets its words, so a screen reader hears each episode once and no region is made or dropped per episode. Visually hidden: the
// banner shows the same words.
function csLive(cv) {
  const box = cv && cv.parentElement; if (!box) return null;
  let lv = box.querySelector(':scope > .cs-live');
  if (!lv) {
    lv = document.createElement('p'); lv.className = 'cs-live'; lv.setAttribute('role', 'status'); lv.setAttribute('aria-live', 'polite');
    lv.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0';
    box.appendChild(lv);
  }
  return lv;
}
['tradeCanvas', 'c3Canvas'].forEach(id => csLive($(id)));
// the state painter: the note (no sweep yet) or the banner (out of date) over the chart, built once per state and changed only when its words change,
// so a screen reader hears the banner once (through the chart's one live region, csLive), not on every redraw
// BPD-36 1b (UI-K3): while the keyboard is on one of this chart's dots, the live line holds the dot's words
function kbOn(cv) { return typeof dotKb !== 'undefined' && !!dotKb && dotKb.cv === cv; }
function paintChartState(cv, kind) {
  cv.dataset.chartState = kind;
  // UIE-12b focus: a banner that went while a run was on left focus on the chart or on Cancel search (below); when the run ends, and
  // focus is still there (Cancel search hides with the run) or has fallen to the page, it goes on to Run sweep
  if (kind !== 'sweeping' && cv.dataset.focusHold) {
    delete cv.dataset.focusHold;
    const held = () => { const a = document.activeElement, c = $('bigCancel'); return !a || a === cv || a === document.body || (a === c && (c.hidden || !c.getClientRects().length)); };
    // the run's own end (Cancel search hiding, Run sweep switching back on) may come a moment after this paint: look again shortly after
    if (held() || document.activeElement === $('bigCancel')) [0, 150, 500].forEach(ms => setTimeout(() => { if (held()) focusRunSweep(); }, ms));
  }
  const box = cv.parentElement; let el = box.querySelector(':scope > .chartstate');
  if (el && el.dataset.kind !== kind) {
    // focus never falls back to the page when the note or banner goes away (WCAG 2.4.3, UI-W15): it moves to the bar's Run sweep,
    // held on the chart for one tick while a just-finished sweep is still switching Run sweep back on
    const had = el.contains(document.activeElement); el.remove(); el = null;
    if (had) {
      if (!cv.hasAttribute('tabindex')) cv.setAttribute('tabindex', '-1');
      cv.focus({ preventScroll: true });
      el = box.querySelector(':scope > .chartstate');   // focusing the chart paints it, and that paint has built the new banner already: one, not two
      // a run is on (the 'sweeping' state, e.g. Go in the full-search dialog from the quick-look banner, #578): Run sweep is switched off,
      // so focus goes to the bar's Cancel search when it shows, else it stays on the chart until the run ends (focusHold, above)
      setTimeout(() => {
        if (document.activeElement !== cv && document.activeElement !== document.body) return;
        if (kind !== 'sweeping') { focusRunSweep(); return; }
        const c = $('bigCancel');
        if (c && !c.hidden && c.getClientRects().length) c.focus(); else if (document.activeElement !== cv) cv.focus({ preventScroll: true });
        cv.dataset.focusHold = '1';
      }, 0);
    }
  }
  const lv = csLive(cv);
  if (kind === 'fresh') { if (lv && lv.textContent && !kbOn(cv)) lv.textContent = ''; return; }
  const quick = kind === 'quick-look', swp = kind === 'sweeping';
  if (swp) { paintSweeping(cv, box, el, lv); return; }
  const msg = kind === 'stale' ? csT('chart.state.stale', { what: chartStaleWhat() }) : quick ? csT('chart.state.quickLook', { n: SweepState.rows().length.toLocaleString('en-US') })
    : csT(cv.id === 'c3Canvas' ? 'chart.state.noSweep3d' : 'chart.state.noSweep');
  if (!el) {
    el = document.createElement('div'); el.className = 'chartstate ' + (kind === 'stale' ? 'cs-stale' : quick ? 'cs-quick' : 'cs-nosweep'); el.dataset.kind = kind;
    const p = document.createElement('p'); p.className = 'cs-msg';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cs-run'; btn.dataset.level = 'main'; btn.dataset.part = 'note-button'; btn.dataset.slot = 'ctl'; btn.textContent = csT(quick ? 'chart.state.goFull' : 'chart.state.goRun');
    btn.addEventListener('click', quick ? chartRunFull : focusRunSweep);
    el.append(p, btn); box.appendChild(el);
  }
  if (el.dataset.msg !== msg) el.querySelector('.cs-msg').textContent = msg;
  el.dataset.msg = msg;
  // the chart's one live region (csLive) reads the banner's words; the no-sweep note is not a status and leaves it empty
  const say = kind === 'stale' || quick ? msg : '';
  if (lv && lv.textContent !== say && !kbOn(cv)) lv.textContent = say;
  stateClear.on(cv);
}
// UIE-32 (#839, UI-S5, UI-W16): in the window layout the out-of-date, quick-look and sweeping banners have one fixed place (shell.css), and
// the windows lie over the chart. Where something would cover the banner (noteBoxes), it moves sideways, as little as it can; only when it
// fits nowhere at its own width is it made narrower, so its words wrap and it grows upward. Where nothing covers it, or no place is clear,
// it keeps shell.css's place. Only its style changes: it is never built again, so focus stays on its key and nothing is read out twice.
const stateClear = (() => {
  const GAP = 8, MIN = 140, seen = new Map(); let timer = 0;   // 140: the key's words on one line, and the banner's padding
  const noteOf = cv => { const el = cv.parentElement.querySelector(':scope > .chartstate'); return el && el.dataset.kind !== 'no-sweep' && el.closest('.fsfill') ? el : null; };
  const sig = (cv, over) => over ? [cv.clientWidth, cv.clientHeight].concat(over.flatMap(q => [q.l, q.t, q.r, q.b])).map(Math.round).join() : '';
  const set = (el, l, w) => Object.assign(el.style, l === null ? { left: '', width: '', maxWidth: '', transform: '' } : { left: l + 'px', width: w + 'px', maxWidth: 'none', transform: 'none' });
  function place(cv, el, over) {
    const c = cv.getBoundingClientRect(), x0 = c.left - el.parentElement.getBoundingClientRect().left;   // the canvas's px (noteBoxes) to the box's
    const at = () => { const r = el.getBoundingClientRect(); return { l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top }; };
    const hit = n => over.some(q => q.l < n.r && q.r > n.l && q.t < n.b && q.b > n.t);
    // the free stretches [left, right] beside everything that reaches into the band [t, b]
    const free = (t, b) => {
      const out = []; let x = GAP;
      over.filter(q => q.t < b + GAP && q.b > t - GAP).sort((p, q) => p.l - q.l).forEach(q => { if (q.l - GAP > x) out.push([x, q.l - GAP]); x = Math.max(x, q.r + GAP); });
      if (c.width - GAP > x) out.push([x, c.width - GAP]);
      return out;
    };
    set(el, null); const n = at(); if (!hit(n)) return;
    const w = Math.ceil(n.r - n.l), spot = g => Math.max(g[0], Math.min(g[1] - w, n.l));
    const wide = free(n.t, n.b).filter(g => g[1] - g[0] >= w).sort((p, q) => Math.abs(spot(p) - n.l) - Math.abs(spot(q) - n.l))[0];
    if (wide) { set(el, Math.floor(spot(wide)) + x0, w); return; }
    // narrower: the widest stretch first; being taller it may reach something higher up, so what is left of that stretch is tried after it
    const todo = free(n.t, n.b);
    for (let i = 0; todo.length && i < 12; i++) {
      const g = todo.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0])).shift(), l = Math.ceil(g[0]), gw = Math.min(w, Math.floor(g[1]) - l); if (gw < MIN) break;
      set(el, l + x0, gw); const m = at();
      if (m.t >= 0 && !hit(m)) return;
      free(m.t, m.b).forEach(q => { const a = Math.max(q[0], g[0]), b = Math.min(q[1], g[1]); if (b - a < g[1] - g[0] - 1) todo.push([a, b]); });
    }
    set(el, null);
  }
  function run(cv, el, force) {
    const over = noteBoxes(cv, true), now = sig(cv, over); if (!over || (!force && now === seen.get(cv))) return;
    const was = el.getBoundingClientRect(); seen.set(cv, now); place(cv, el, over);
    // a toast keeps clear of the banner (UI-W10), but is placed only when the stage is laid out: if the banner moved, lay it out again
    const is = el.getBoundingClientRect(), sh = window.__shell;
    if ((Math.abs(is.left - was.left) > 1 || Math.abs(is.top - was.top) > 1 || Math.abs(is.width - was.width) > 1) && sh && sh.layout
      && [...document.querySelectorAll('#stage .te-toast')].some(t => !t.hidden && t.textContent.trim() !== '')) sh.layout();
  }
  // a window can open, fold or move without the chart being painted again: while a banner is up, look every 250 ms (as noteWatch does)
  const tick = () => { timer = 0; let up = false; seen.forEach((v, cv) => { const el = noteOf(cv); if (!el) { seen.delete(cv); return; } up = true; if (!document.hidden) run(cv, el); }); if (up) arm(); };
  const arm = () => { if (!timer) timer = setTimeout(tick, 250); };
  return { on(cv) { const el = noteOf(cv); if (!el) return; if (!seen.has(cv)) seen.set(cv, ''); run(cv, el, true); arm(); } };
})();
// UIE-12b: the 'sweeping' banner, no button (nothing to press while it runs; Cancel search stays in the bar). Its count moves at most once
// a second (UI-K4); the chart's one live region (csLive) gets its own words once per run, read politely, never the moving count.
const fmtN = v => (+v || 0).toLocaleString('en-US');
function paintSweeping(cv, box, el, lv) {
  const L = SweepState.live(), now = performance.now();
  if (!el) {
    el = document.createElement('div'); el.className = 'chartstate cs-sweeping'; el.dataset.kind = 'sweeping';
    const p = document.createElement('p'); p.className = 'cs-msg'; el.append(p); box.appendChild(el); el.dataset.t = '-1e9';
  }
  if (now - +el.dataset.t >= 1000 || el.dataset.run !== L.kind) {
    const msg = csT('chart.state.sweeping', { done: fmtN(L.done), total: fmtN(L.total) });
    if (el.dataset.msg !== msg) { el.querySelector('.cs-msg').textContent = msg; el.dataset.msg = msg; el.dataset.t = String(now); }
    el.dataset.run = L.kind;
  }
  const say = csT('chart.state.sweepingSay');
  if (lv && lv.textContent !== say && !kbOn(cv)) lv.textContent = say;
  stateClear.on(cv);
}
// redraw the chart on screen as designs finish. The sweep runs on this same thread and a draw repaints every finished design, so the live
// draws are held to a budget (#585 MUST, TE-B-933): at most one a second, and never closer than nine times the last draw's own cost apart,
// so they take at most a tenth of the run's time; none at all while the chart is off screen (section folded, another tab, scrolled away,
// page hidden). A check every 250 ms while a run is on does the drawing (onLive steps only start it), and it gives the last redraw when a
// run stops without new results (a cancel, an error). Nothing kept: the rows are read on each draw. cv.dataset.liveDraws counts them (tests).
const chartLive = (() => {
  let last = -1e9, cost = 0, watch = 0;
  const cvOf = () => $(S.tab === 'c3' ? 'c3Canvas' : 'tradeCanvas');
  const shown = () => {
    if (!$('s-track').open || (S.tab !== 'trade' && S.tab !== 'c3') || document.hidden) return false;
    const cv = cvOf(); if (!cv) return false; const r = cv.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  };
  const draw = cv => { const t0 = performance.now(); if (S.tab === 'trade') drawTrade(); else draw3(); last = performance.now(); cost = last - t0; cv.dataset.liveDraws = String((+cv.dataset.liveDraws || 0) + 1); };
  const tick = () => {
    watch = 0; const on = SweepState.live().kind !== 'none', cv = cvOf(), vis = shown();
    // the run is over: one last redraw if the chart on screen still shows 'sweeping' (the normal SweepState.on redraw covers the rest)
    if (!on) { if (vis && cv && cv.dataset.chartState === 'sweeping') draw(cv); return; }
    if (vis && performance.now() - last >= Math.max(1000, 9 * cost)) draw(cv);
    arm();
  };
  const arm = () => { if (!watch) watch = setTimeout(tick, 250); };
  return { step: arm };
})();
SweepState.onLive(chartLive.step);
// out of date follows the sweep's own banner (.staleMsg, toggled by checkStale): redraw the chart on screen when it flips, as the bar does (shell.js)
(function () {
  const st = document.querySelector('.staleMsg'); if (!st || typeof MutationObserver === 'undefined') return;
  new MutationObserver(recs => {
    if (!$('s-track').open) return;
    if (recs.some(r => r.type === 'attributes')) { if (S.tab === 'trade') drawTrade(); else if (S.tab === 'c3') draw3(); return; }
    // still out of date (checkStale wrote only the banner's words): the note names what differs now, so a second input is added and one put
    // back is dropped (#1021, UI-S5). Only the note is painted, not the dots, and the same list writes and reads out nothing
    const cv = S.tab === 'trade' ? $('tradeCanvas') : S.tab === 'c3' ? $('c3Canvas') : null;
    if (cv && cv.dataset.chartState === 'stale' && chartStateOf(cv) === 'stale') paintChartState(cv, 'stale');
  }).observe(st, { attributes: true, attributeFilter: ['hidden'], characterData: true, subtree: true });
})();
function groupTip(g) {
  const rows = g.rows || [], pass = rows.filter(r => r.passes && hasResult(r));
  if (!rows.length) return '';
  const lw = pass.length ? pass.reduce((p, q) => q.wood < p.wood ? q : p) : null, sc = pass.length ? pass.reduce((p, q) => q.capKg > p.capKg ? q : p) : null;
  return `${g.label}: ${rows.length.toLocaleString()} designs in this sweep, ${pass.length.toLocaleString()} pass (${Math.round(100 * pass.length / rows.length)}%)` +
    (lw ? `. Least wood that passes: ${lw.wood.toFixed(0)} mm (${lw.capKg.toFixed(1)} kg). Strongest: ${sc.capKg.toFixed(1)} kg (${sc.wood.toFixed(0)} mm).` : '. None pass.') + ' Click to hide or show.';
}
function legendHTML(items) {
  const anyOff = items.some(it => it.off);
  const nG = items.filter(it => it.g != null).length;
  if ((S.groupBy || 'none') === 'none') return items.map(it => `<span><span class="swatch" style="background:${it.color}"></span>${escH(it.label)}</span>`).join('') + '<span class="lghint">To hide some kinds of design, pick "Group by" above (pattern, panels…), then click a group here to hide or show it.</span>';
  return items.map(it => `<span${it.g != null ? ` class="lg${it.off ? ' off' : ''}" data-g="${String(it.g).replace(/"/g, '&quot;')}" title="${String(it.tip || `Click to ${it.off ? 'show' : 'hide'} this group`).replace(/"/g, '&quot;')}"` : ''}><span class="swatch" style="background:${it.color};${it.dash ? 'opacity:.6;outline:1px dashed ' + it.color + ';outline-offset:1px' : ''}"></span>${escH(it.label)}</span>`).join('')
    + (anyOff ? '<button type="button" class="btn ghost sm" data-showall="1">Show all groups</button>' : '') + (nG > 3 ? '<button type="button" class="btn ghost sm" data-level="quiet" data-hideall="1">Hide all</button>' : '') + (nG > 1 && !anyOff ? '<span class="lghint">Click a group to hide or show it. "Hide all", then click the few you want, to compare a handful.</span>' : '');
}
S.hideG = S.hideG || {};
const hidKey = lab => (S.groupBy || 'none') + '|' + lab;
const isHid = lab => !!S.hideG[hidKey(lab)];
['tradeLegend', 'c3Legend', 'curveLegend'].forEach(id => $(id).addEventListener('click', ev => {
  if (ev.target.closest('[data-nr]')) { if (S.hideG[NR_KEY]) delete S.hideG[NR_KEY]; else S.hideG[NR_KEY] = 1; save(); drawTrackers(); return; }   // RMA-25
  if (ev.target.closest('[data-hideall]')) { $(id).querySelectorAll('[data-g]').forEach(s => { S.hideG[hidKey(s.dataset.g)] = 1; }); save(); drawTrackers(); return; }
  if (ev.target.closest('[data-showall]')) { Object.keys(S.hideG).forEach(k => { if (k.startsWith((S.groupBy || 'none') + '|')) delete S.hideG[k]; }); save(); drawTrackers(); return; }
  const s = ev.target.closest('[data-g]'); if (!s) return;
  const k = hidKey(s.dataset.g); if (S.hideG[k]) delete S.hideG[k]; else S.hideG[k] = 1; save(); drawTrackers();
}));
const shownSaved = () => saved.map((sv, i) => Object.assign({ i }, sv)).filter(sv => sv.show !== false);
function line(ctx, pts, color, width, dash) {
  if (!pts.length) return;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.beginPath();
  pts.forEach(([x, y], i) => { i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.restore();
}
// ---------- trade-off chart: pick the axes, zoom by dragging, colour failing designs, export, refine around a design
const AXES = {
  wood: ['wood used ΣL (mm, whole bridge)', r => r.wood], mass: ['bridge mass (g)', r => r.mass], capKg: ['capacity (kg of books)', r => r.capKg],
  D: ['mid-span deflection (mm)', r => r.D], util: ['highest member use at the design load', r => r.util], comb: ['load multiple (strength and deflection)', r => combined(r)],
  height: ['height (mm)', r => +r.height], topEnd: ['arch end height Δh (mm)', r => +r.topEnd || 0], botEnd: ['bottom end height Δp (mm)', r => +r.botEnd || 0], panels: ['panels', r => +r.panels], overlap: ['overlap on each desk (mm)', r => r.overlap], curve: ['bottom-chord curve (mm)', r => +r.curve || 0],
  supportOffset: ['support distance from the edge (mm)', r => +r.supportOffset || 0], overall: ['overall length (mm)', r => r.overall], members: ['members', r => r.members],
  tilt3: ['3D tilt (°)', r => r.tilt3 == null ? +S.d3.tilt : +r.tilt3], width3: ['3D bridge width (mm)', r => r.width3 == null ? +S.opts.width : +r.width3],
  loadX: ['load position (mm)', r => r.loadX == null ? SPAN_MID : +r.loadX], bookKg: ['book mass (kg)', r => r.bookKg == null ? (SweepState.ctx() ? SweepState.ctx().bookKg : S.load.mBook1 + S.load.mBook2) : +r.bookKg],
};
// RMA-24 (TE-B-825): the AXES keys whose value comes from the analysis. A design the limits refuse has no result, so its
// tooltip shows '—' on each of them; the geometry axes, wood and mass stay as they are. Flag off, no row has noResult.
const RESULT_AXES = ['capKg', 'D', 'util', 'comb'];
// RMA-25 (TE-B-836, UI-I10 ui-spec 1.5.16, ART-C7): where a refused design's dot goes. A chart with a result axis on x, y or
// (3D) z leaves it out and its count line says how many ('312 no result, not drawn (no capacity)'). A chart whose axes are all
// inputs, wood or mass draws it as the no-result mark: two plain ink strokes in the dot's box (a base, an upright from its
// middle), never a glyph, never the pass dot, the fail ring or a group colour; one key entry '⟂ no result (n)' hides and
// shows the marks, shown by default. Group select and 'What do these share?' (UI-C2, UI-C3, #148) aren't built yet; the
// frontier already leaves refused rows out. Flag off no row has noResult: no mark, no key entry, no count line.
const RES_WORD = { capKg: 'capacity', D: 'deflection', util: 'member use', comb: 'load multiple' };
const NR_KEY = 'noresult';   // its S.hideG key: no '|', so it never meets a group's hidKey and 'Show all groups' leaves it
const nrHidden = () => !!S.hideG[NR_KEY];
function nrMark(ctx, x, y, d) {
  const s = Math.max(1.5, d / 4), b = y + d / 2 - s / 2;
  ctx.lineWidth = s; ctx.lineCap = 'butt'; ctx.beginPath();
  ctx.moveTo(x - d / 2, b); ctx.lineTo(x + d / 2, b); ctx.moveTo(x, b); ctx.lineTo(x, y - d / 2); ctx.stroke();
}
const orList = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1] : a.join('');
const nrLeftOut = (n, keys) => n ? `<span class="nrcount">${n.toLocaleString()} no result, not drawn (no ${orList([...new Set(keys.filter(k => RESULT_AXES.includes(k)).map(k => RES_WORD[k]))])})</span>` : '';
const nrEntry = n => n ? `<span class="lg${nrHidden() ? ' off' : ''}" data-nr="1" title="Designs the limits refuse, or in which no stick carries a load, have no result. Click to ${nrHidden() ? 'show' : 'hide'} them."><svg class="nrmark" width="10" height="10" viewBox="0 0 6 6" role="img" aria-label="⟂" style="margin-right:4px;vertical-align:-1px"><path d="M0 5.25H6M3 5.25V0" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>no result (${n.toLocaleString()})</span>` : '';
function nrCount(cv, drawn, left) {
  if (drawn) cv.dataset.noRes = String(drawn); else cv.removeAttribute('data-no-res');
  if (left) cv.dataset.noResLeft = String(left); else cv.removeAttribute('data-no-res-left');
}
S.axX = AXES[S.axX] ? S.axX : 'wood'; S.axY = AXES[S.axY] ? S.axY : 'capKg';
S.colorFails = !!S.colorFails; S.clickMode = S.clickMode || 'load'; S.refStep = +S.refStep || 0.5;
let tradeView = null, dragBox = null;
const AXSHORT = { wood: 'Wood ΣL (mm)', mass: 'Mass (g)', capKg: 'Capacity (kg)', D: 'Deflection (mm)', util: 'Max member use', comb: 'Load multiple', height: 'h (mm)', topEnd: 'Δh (mm)', botEnd: 'Δp (mm)', panels: 'Panels', overlap: 'Overlap (mm)', curve: 'Curve p (mm)', supportOffset: 'Support offset (mm)', overall: 'Length (mm)', members: 'Members', loadX: 'Load position (mm)', bookKg: 'Book mass (kg)', tilt3: '3D tilt (°)', width3: '3D width (mm)' };
const axOpt = k => `<option value="${k}" title="${AXES[k][0]}">${AXSHORT[k] || AXES[k][0]}</option>`;
['axX', 'axY'].forEach(id => {
  $(id).innerHTML = Object.keys(AXES).map(axOpt).join('');
  $(id).value = S[id];
  $(id).addEventListener('change', () => { S[id] = $(id).value; tradeView = null; save(); drawTrackers(); });
});
$('colorFails').checked = S.colorFails;
$('colorFails').addEventListener('change', () => { S.colorFails = $('colorFails').checked; save(); drawTrackers(); });
$('clickMode').value = S.clickMode;
function paintRefine() { $('refineTgl').setAttribute('aria-pressed', String(S.clickMode === 'refine')); $('refineTgl').textContent = S.clickMode === 'refine' ? '＋ Adding designs on click: on' : '＋ Add designs on click'; }
$('refineTgl').addEventListener('click', () => { S.clickMode = S.clickMode === 'refine' ? 'load' : 'refine'; $('clickMode').value = S.clickMode; save(); paintClickMode(); paintRefine(); toast(S.clickMode === 'refine' ? 'Click a dot to add designs around it. Clicks no longer move the view.' : 'Clicks load designs again.'); });
paintRefine();
$('clickMode').addEventListener('change', () => { S.clickMode = $('clickMode').value; save(); paintClickMode(); });
$('refStep').value = S.refStep;
$('refStep').addEventListener('change', () => { const v = +$('refStep').value; if (v > 0 && v <= 20) { S.refStep = v; save(); } else $('refStep').value = S.refStep; });
function paintClickMode() { $('refRow').hidden = S.clickMode !== 'refine'; }
paintClickMode();
$('zoomReset').addEventListener('click', () => { tradeView = null; drawTrackers(); });
$('tradeCsv').addEventListener('click', () => {
  if (!SweepState.rows().length) { toast('Run a sweep first.', true); return; }
  const cols = ['idx', 'family', 'pattern', 'panels', 'height', 'curve', 'bottom', 'overlap', 'supportOffset', 'ratio', 'sideAngle', 'vert', 'claw', 'brace', 'loadShape', 'loadX', 'bookKg', 'topEnd', 'botEnd'];
  const extra = [...new Set(SweepState.rows().flatMap(r => Object.keys(r).filter(k => /^st_|^fc_/.test(k))))];
  const outc = ['wood', 'mass', 'D', 'util', 'capKg', 'passes', 'edgeOK', 'envOK', 'refined'];
  const all = cols.concat(extra, outc);
  const esc = v => v == null ? '' : (typeof v === 'number' ? (Number.isFinite(v) ? +v.toPrecision(8) : '') : csvSafe(String(v)).replace(/[",\n]/g, ' '));
  const csv = infoLines(sweepInfo()).map(l => '# ' + l).concat([all.join(',')], SweepState.rows().map(r => all.map(k => esc(r[k])).join(','))).join('\n');
  saveFile(fileBase() + '_tradeoff.csv', csv);
});
// the loaded bridge as a chart point (the 'current' ring, and the one dot before a sweep)
function curPoint() { return res.stable ? Object.assign({ wood: res.wood, capKg: res.capKg, D: res.midDefl, util: res.maxUtil, mass: res.massTotal, overall: tr.overall, members: tr.elems.length, overlap: tr.overlap }, design()) : null; }
// UIE-24 part 2 (TE-B-1910; the Architecture Lead's door on #751): the Trade-off chart's PAINT-ONLY half. It paints the chart into cv
// and returns what it drew; it writes no S, storage, tradeView, tradePts, dotKb, legend, table or #s-track DOM, and adds no listener.
// drawTrade() below is the main chart: it keeps its side effects (state note, zoom reset, legend, table, best picks) around this half,
// so the main canvas is pixel-identical to before the split. opts.small (TrussApp.chartInto, the PIP): no zoom (always the full
// extent), no keyboard ring, no drag box, no arrow, no words on the chart but short axis names; tighter margins.
// #751 MUST (Graphics, ART-C1): the small charts show tick numbers only, no axis titles (the ▾ names the chart), so the plot gets the
// picture's height and no word is cut or drawn over a number
const SMALL_P = { l: 40, r: 8, t: 8, b: 20 };
// BPD-70 (#857, UI-S5): the 'no design passes' note is drawn on the chart, and the shell's windows lie over the chart. So it goes in the free part.
// noteBoxes: what lies over this chart now (windows, top bar, results card, edge tabs, the view pad, the chart's own notices), in the
// canvas's px; null while the chart has no place on screen.
function noteBoxes(cv, noState) {   // noState: without the chart's own state banner (stateClear places it by these)
  if (!cv.getClientRects().length) return null;
  const c = cv.getBoundingClientRect(), st = cv.closest('#stage');
  const els = [...cv.parentElement.querySelectorAll(':scope > .navpad, :scope > .allhid' + (noState ? '' : ', :scope > .chartstate'))].concat(st ? [...st.querySelectorAll('.s-pan, .tabE, #shellNav')] : []);
  return els.filter(e => !e.contains(cv) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => e.getBoundingClientRect())
    .filter(r => r.width > 0 && r.height > 0 && r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom)
    .map(r => ({ l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top }));
}
// noteTop: the note belongs on the chart, under the top row (UI-S5, BPD-71): the lower edge of the top bar or the results card, whichever is
// lower, in the canvas's px. Beside the card it would read as part of the results.
function noteTop(cv) {
  const c = cv.getBoundingClientRect(), row = [$('shellNav'), $('resCard')].filter(e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  return Math.max(0, ...row.map(e => e.getBoundingClientRect().bottom - c.top));
}
// The note's lines ({ s, font, x, y }) for its parts (the first one in bold): in the free place where the note ends highest up, wrapped to that
// place's width (a line more counts as two lines lower, so it wraps only when it must), as near to x = mid as it goes. It starts below `under` (noteTop); only when nothing below fits may it go higher. With no free place, or no boxes to go by, it stays at the top of the plot as before.
function placeNote(ctx, parts, boxes, P, mid, under = 0) {
  const FONT = i => i ? '13px Barlow, sans-serif' : '600 14px Barlow, sans-serif', LH = 18, UP = 14, DOWN = 5, GAP = 8, MIN = 100;   // 100: at 320 x 568 the free column beside View options is 104 px (BPD-71)
  const len = (t, i) => { ctx.font = FONT(i); return ctx.measureText(t).width; };
  const wrap = max => parts.flatMap((t, i) => {
    const out = []; let cur = '';
    t.split(' ').forEach(word => { const next = cur ? cur + ' ' + word : word; if (cur && len(next, i) > max) { out.push(cur); cur = word; } else cur = next; });
    return out.concat(cur).map(s => ({ s, font: FONT(i), w: len(s, i) }));
  });
  const set = (lines, x, top) => lines.map((q, k) => ({ s: q.s, font: q.font, x, y: top + UP + LH * k }));
  if (!boxes) return set(wrap(Infinity), mid, P.t + 30);
  const full = Math.ceil(Math.max(...parts.map(len))), memo = {}, at = w => memo[w] || (memo[w] = wrap(w));
  const lefts = [P.l].concat(boxes.map(q => q.r + GAP)).filter(x => x >= P.l), rights = [P.r].concat(boxes.map(q => q.l - GAP)).filter(x => x <= P.r);
  let best = null;
  for (const from of [Math.max(P.t, under + GAP), P.t]) if (!best) for (const t of [from].concat(boxes.map(q => q.b + GAP).filter(t => t > from))) for (const l of lefts) for (const r of rights) {
    if (r - l < MIN) continue;
    const lines = at(Math.min(full, Math.floor(r - l))), W = Math.max(...lines.map(q => q.w)), b = t + UP + LH * (lines.length - 1) + DOWN;
    if (W > r - l || b > P.b) continue;
    const x = Math.max(l + W / 2, Math.min(r - W / 2, mid)), off = Math.abs(x - mid), cost = b + 2 * LH * (lines.length - parts.length);
    if (best && (cost > best.cost || (cost === best.cost && off >= best.off))) continue;
    if (boxes.some(q => q.l < x + W / 2 + GAP && q.r > x - W / 2 - GAP && q.t < b + GAP && q.b > t - GAP)) continue;
    best = { cost, off, x, t, lines };
  }
  return best ? set(best.lines, best.x, best.t) : set(at(Math.floor(P.r - P.l)), (P.l + P.r) / 2, P.t + 30);
}
// A window can open, fold or move without the chart being painted again. While the note is on the chart, look every 250 ms, and once what lies
// over the chart has changed and come to rest, paint the chart again. Nothing runs once the note is gone.
const noteWatch = (() => {
  let cv = null, drawn = '', seen = '', timer = 0;
  const sig = b => b.map(q => [q.l, q.t, q.r, q.b].map(Math.round).join()).join(';');
  const tick = () => {
    timer = 0; if (!cv || !SweepState.rows().length) { cv = null; return; }
    const b = document.hidden ? null : noteBoxes(cv), now = b ? sig(b) : seen, rest = now === seen; seen = now;
    if (b && rest && now !== drawn) drawTrade();
    arm();
  };
  const arm = () => { if (cv && !timer) timer = setTimeout(tick, 250); };
  return { on(c, b) { if (c.id !== 'tradeCanvas') return; cv = c; drawn = seen = b ? sig(b) : 'off'; arm(); }, off(c) { if (c === cv) cv = null; } };
})();
// ART-M6, "Dots" in art-spec: when Analysis opens, LCD dots plot from right to left: nothing for 150 ms, then evenly for 1800 ms
// (TrussSceneMotion.dots), counted from the scene's landing when a scene plays. The axes, the needed line and your bridge's mark are there from
// the start. Only the picture waits: every dot can be pointed at, clicked and reached by key at once, and a key on the chart ends the plot.
// Two paints, never one per frame: the chart without its dots (bare) and the whole chart; each frame shows more of the second, by whole cells.
// cv.dataset.plotting is there while it runs (tests). Reduced motion, or round dots: nothing here runs.
const chartPlot = (() => {
  let t0 = 0, raf = 0, bare = null, run = null, landed = true;   // landed: the clock already counts from a scene's landing
  const M = window.TrussSceneMotion, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const copy = cv => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; };
  const stop = () => { cancelAnimationFrame(raf); if (run) delete run.cv.dataset.plotting; run = bare = null; };
  function open() {   // Analysis opens (setFsCore, 90-controls.js)
    stop(); landed = false; t0 = M && chartLook().pixel && !still() ? performance.now() : 0; if (!t0) return;
    // the last visit's dots would show until the first paint: take them off, and make sure that paint comes
    ['tradeCanvas', 'c3Canvas'].forEach(id => { const cv = $(id); cv.width = cv.width; }); trackDrawn = '';
  }
  const over = cv => still() || kbOn(cv) || M.dots(performance.now() - t0) >= 1;
  // before the whole chart is painted: paint(true) paints it without its dots
  function before(cv, paint) { stop(); if (!t0) return; if (over(cv)) { t0 = 0; return; } paint(); bare = copy(cv); }
  // after: left and width of the plot, in CSS px
  function after(cv, left, width) {
    if (!bare) return;
    run = { cv, bare, full: copy(cv), left, width, k: cv.width / (cv.clientWidth || cv.width) || 1, cell: chartLook().cell, at: -1 }; cv.dataset.plotting = '1'; frame();
  }
  function frame() {
    const r = run; if (!r) return;
    if (!landed && document.querySelector('#stage .te-scene')) { landed = true; t0 = performance.now() + M.landing(1000); }   // a scene's layer comes a few frames after the chart's first paint
    const end = over(r.cv), ctx = r.cv.getContext('2d'), W = r.full.width, H = r.full.height;
    if (r.cv.width !== W || r.cv.height !== H) { stop(); return; }   // painted or sized by someone else meanwhile
    const x = end ? 0 : Math.round(Math.ceil((r.left + (1 - M.dots(performance.now() - t0)) * r.width) / r.cell) * r.cell * r.k);
    if (x !== r.at) {
      r.at = x; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
      if (x > 0) ctx.drawImage(r.bare, 0, 0, Math.min(x, W), H, 0, 0, Math.min(x, W), H);
      if (x < W) ctx.drawImage(r.full, x, 0, W - x, H, x, 0, W - x, H);
      ctx.restore();
    }
    if (end) { stop(); t0 = 0; return; }
    raf = requestAnimationFrame(frame);
  }
  return { open, before, after };
})();
function paintTrade(cv, opts) {
  const o = opts || {}, small = !!o.small;
  const sv = shownSaved();
  const kind = o.kind || chartStateOf(cv), fade = kind === 'stale' ? 0.35 : 1;
  // 'sweeping': the designs the run has finished so far (read only, never kept); otherwise the last results
  const swp = kind === 'sweeping', ROWS = swp ? SweepState.live().rows : SweepState.rows();
  const axl = k => small ? '' : AXES[k][0];   // small: tick numbers only (SMALL_P, #751, ART-C1)
  if (kind === 'no-sweep') {
    // UI-A14: never a blank chart: your bridge as its one dot at its own point on the chosen axes, and an arrow toward Run sweep
    const [, fx0] = AXES[S.axX], [, fy0] = AXES[S.axY], xl0 = axl(S.axX), yl0 = axl(S.axY), me = curPoint();
    const ok = me && Number.isFinite(fx0(me)) && Number.isFinite(fy0(me));
    const around = v => { const d = Math.abs(v) || 1; return [v >= 0 ? Math.max(0, v - 0.6 * d) : v - 0.6 * d, v + 0.6 * d]; };
    const { ctx, w, h } = emptyCanvas(cv);
    const A = axes(ctx, w, h, ok ? around(fx0(me)) : [0, 1], ok ? around(fy0(me)) : [0, 1], xl0, yl0, small ? SMALL_P : undefined);
    const x = ok ? A.X(fx0(me)) : w / 2, y = ok ? A.Y(fy0(me)) : h / 2;
    if (ok) {
      ctx.fillStyle = cssv('--tens'); ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = cssv('--tens'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
      if (!small) { ctx.fillStyle = cssv('--ink'); ctx.font = '600 13px Barlow, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(csT('chart.state.yourBridge'), x + 14, y + 4); }
    }
    if (!small) csArrowAround(cv, ctx, x - 12, y + 12, A.P.l + 10, h - A.P.b - 10);
    return { kind, swp, A, ctx, w, h, dots: ok ? 1 : 0, pts: [] };
  }
  const [, fx] = AXES[S.axX], [, fy] = AXES[S.axY], xl = axl(S.axX), yl = axl(S.axY);
  const classic = S.axX === 'wood' && S.axY === 'capKg';
  // RMA-25: a result axis on x or y leaves refused designs out (counted below); on an inputs-only chart they get the mark
  const resAx = RESULT_AXES.includes(S.axX) || RESULT_AXES.includes(S.axY);
  const nrLeft = resAx ? ROWS.filter(r => r.noResult).length : 0;
  const pts = ROWS.filter(r => Number.isFinite(fx(r)) && Number.isFinite(fy(r)) && !(resAx && r.noResult));
  const groups = groupsOf(pts);
  const need = SweepState.ctx() ? SweepState.ctx().bookKg * SweepState.ctx().FS : (S.load.mBook1 + S.load.mBook2) * S.mat.FS;
  const cur = curPoint();
  let xr, yr;
  const view = small ? null : o.view;
  if (view) { xr = view.x; yr = view.y; }
  else {
    const xs = pts.map(fx), ys = pts.map(fy);
    if (classic) { ys.push(need); sv.forEach(s => s.trade.forEach(q => { xs.push(q.wood); ys.push(q.capKg); })); }
    if (cur && Number.isFinite(fx(cur)) && Number.isFinite(fy(cur))) { xs.push(fx(cur)); ys.push(fy(cur)); }
    const pad = (lo, hi, z) => { const d = (hi - lo) || Math.abs(hi) || 1; return [z && lo >= 0 ? 0 : lo - 0.04 * d, hi + 0.05 * d]; };
    // the first moments of a run may have no finished design and no bridge point yet: a plain 0 to 1 frame until they come
    xr = xs.length ? pad(minOf(xs), maxOf(xs), false) : [0, 1]; yr = ys.length ? pad(minOf(ys), maxOf(ys), S.axY === 'capKg') : [0, 1];
  }
  const { ctx, w, h } = setupCanvas(cv); ctx.clearRect(0, 0, w, h);
  const A = axes(ctx, w, h, xr, yr, xl, yl, small ? SMALL_P : undefined);
  const L = chartLook(small), bare = !!o.bare;   // bare: the axes, the needed line and the note only, for the plot from right to left
  ctx.save(); ctx.beginPath(); ctx.rect(A.P.l, A.P.t, w - A.P.l - A.P.r, h - A.P.t - A.P.b); ctx.clip();
  if (classic) {
    const c = L.ink || cssv('--warn'); ctx.setLineDash([5, 4]); ctx.strokeStyle = c; if (L.ink) ctx.lineWidth = 2;   // the screen's own ink reads on it, --warn doesn't (ART-W16)
    ctx.beginPath(); ctx.moveTo(A.P.l, A.Y(need)); ctx.lineTo(w - A.P.r, A.Y(need)); ctx.stroke(); ctx.setLineDash([]);
    if (!small) { ctx.fillStyle = c; ctx.textAlign = 'left'; ctx.fillText(`needed ${need.toFixed(1)} kg (books × FS)`, A.P.l + 4, A.Y(need) - 5); }
  }
  const drawn = [];
  const leg = [];
  // the colours read once per paint, not once per dot (the same values: a paint can't change the theme half way)
  const C_ACC = cssv('--accent'), C_INK = cssv('--ink'), C_ZERO = cssv('--zero'), C_TENS = cssv('--tens'), C_BAD = cssv('--bad');
  const tipOf = g => small ? '' : groupTip(g);   // the legend's tips are the main chart's (the small chart has no legend)
  const hiddenRows = new Set(); groups.forEach(g => { if (isHid(g.label)) g.rows.forEach(r => hiddenRows.add(r)); });
  const nrShown = [];
  if (!bare) groups.forEach((g, gi) => {
    const col = S.groupBy === 'none' ? C_ACC : gcolor(gi);
    if (isHid(g.label)) { leg.push({ color: S.groupBy === 'none' ? C_INK : col, label: g.label, g: g.label, off: true, tip: tipOf(g) }); return; }
    g.rows.forEach(q => {
      const x = A.X(fx(q)), y = A.Y(fy(q));
      if (x < A.P.l - 4 || x > w - A.P.r + 4 || y < A.P.t - 4 || y > h - A.P.b + 4) return;
      if (q.noResult) { if (!nrHidden()) nrShown.push({ p: q, x, y }); return; }   // RMA-25: drawn on top below, its own mark
      drawn.push({ p: q, x, y });
      if (q.refined) return;   // drawn on top below
      if (L.pixel) {
        const ring = !q.passes && S.colorFails; ctx.globalAlpha = (q.passes ? 1 : ring ? 0.45 : 0.3) * fade; ctx.lineWidth = 1;   // a cell is on or off: a design that passes is full strength (ART-W16)
        if (ring) ctx.strokeStyle = col; else ctx.fillStyle = q.passes ? col : C_ZERO;
        cellDot(ctx, L, x, y, ring ? 'ring' : 'dot');
      } else if (q.passes) { ctx.fillStyle = col; ctx.globalAlpha = 0.7 * fade; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
      else if (S.colorFails) { ctx.strokeStyle = col; ctx.globalAlpha = 0.45 * fade; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.stroke(); }
      else { ctx.fillStyle = C_ZERO; ctx.globalAlpha = 0.3 * fade; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
    });
    ctx.globalAlpha = fade;   // out of date: the frontier fades with the dots (UI-S5)
    if (classic) line(ctx, frontier(g.rows).map(q => [A.X(q.wood), A.Y(q.capKg)]), S.groupBy === 'none' ? C_INK : col, 1.8);
    ctx.globalAlpha = 1;
    leg.push({ color: S.groupBy === 'none' ? C_INK : col, label: g.label, g: g.label, tip: tipOf(g) });
  });
  // refined designs: small diamonds on top
  if (!bare) pts.filter(q => q.refined && !q.noResult && !hiddenRows.has(q)).forEach(q => {
    const x = A.X(fx(q)), y = A.Y(fy(q));
    ctx.fillStyle = q.passes ? C_TENS : C_BAD; ctx.globalAlpha = (L.pixel && q.passes ? 1 : 0.9) * fade;
    if (L.pixel) { cellDot(ctx, L, x, y, 'refined'); return; }
    ctx.beginPath(); ctx.moveTo(x, y - 3.4); ctx.lineTo(x + 3.4, y); ctx.lineTo(x, y + 3.4); ctx.lineTo(x - 3.4, y); ctx.closePath(); ctx.fill();
  });
  // RMA-25 (ART-C7): the no-result marks, plain ink, on top of the dots
  if (nrShown.length) { ctx.strokeStyle = ctx.fillStyle = cssv('--ink'); ctx.globalAlpha = fade; nrShown.forEach(q => { if (L.pixel) cellDot(ctx, L, q.x, q.y, 'none'); else nrMark(ctx, q.x, q.y, 6); drawn.push(q); }); }
  ctx.globalAlpha = 1;
  if (classic && !bare) sv.forEach(s => { const col = gcolor(s.i + 3); line(ctx, s.trade.map(q => [A.X(q.wood), A.Y(q.capKg)]), col, 1.6, [6, 4]); leg.push({ color: col, label: `saved: ${s.name}`, dash: true }); });
  if (cur && Number.isFinite(fx(cur)) && Number.isFinite(fy(cur))) { const cx = A.X(fx(cur)), cy = A.Y(fy(cur)); ctx.strokeStyle = cssv('--tens'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.stroke(); if (!small) { ctx.fillStyle = L.ink || cssv('--tens'); ctx.textAlign = 'left'; ctx.fillText('current', cx + 9, cy + 4); } }
  const drag = small ? null : o.drag;
  if (drag) { ctx.strokeStyle = cssv('--ink'); ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.strokeRect(Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0)); ctx.setLineDash([]); }
  ctx.restore();
  if (!small && !swp && SweepState.rows().length && !SweepState.rows().some(r => r.passes)) {
    const noLoad = allUnloaded(SweepState.rows());   // nothing failed: the theme's ink, and what does help (UI-I10, UI-A18)
    const parts = noLoad ? NO_LOAD_NOTE : ['No design in the last sweep passes every check: every dot here fails something.', 'Try taller trusses, more panels, or turning verticals on, then run the sweep again.'];
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = cssv(noLoad ? '--ink' : '--bad');
    const boxes = noteBoxes(cv);
    const lines = placeNote(ctx, parts, boxes, { l: A.P.l + 4, t: A.P.t, r: w - A.P.r - 4, b: h - A.P.b }, w / 2, boxes ? noteTop(cv) : 0), each = f => lines.forEach(q => { ctx.font = q.font; f(q); });
    // BPD-71 (ART-C1): the words read over the dots: first the chart's ground around every line (2 px each side of the letters), then the words
    // on a theme's own screen, words in --bad get the results card's pale patch behind them: the screen is too dark for that colour (ART-W16, ART-C1)
    if (L.ink && !noLoad) { const f = ctx.fillStyle; ctx.fillStyle = CHART_PATCH; each(q => { const t = ctx.measureText(q.s).width / 2 + 5, z = parseFloat(/([\d.]+)px/.exec(q.font)[1]); ctx.fillRect(q.x - t, q.y - z - 1, 2 * t, z * 1.35 + 3); }); ctx.fillStyle = f; }
    ctx.strokeStyle = L.ink && !noLoad ? CHART_PATCH : chartGround(cv); ctx.lineWidth = 4; ctx.lineJoin = 'round';
    each(q => ctx.strokeText(q.s, q.x, q.y)); each(q => ctx.fillText(q.s, q.x, q.y));
    ctx.restore(); noteWatch.on(cv, boxes);
  } else if (!small) noteWatch.off(cv);
  if (!small && o.ring) paintDotRing(cv, drawn);   // BPD-36 part 1b (UI-K3): the keyboard's dot. After the note, whose ground would wipe it out (BPD-71)
  return { kind, swp, A, ctx, w, h, xr, yr, dots: pts.length, pts: drawn, all: pts, groups, leg, nrShown, nrLeft, resAx, classic, sv };
}
function drawTrade() {
  const cv = $('tradeCanvas');
  const kind = chartStateOf(cv), fade = kind === 'stale' ? 0.35 : 1;
  paintChartState(cv, kind); cv.dataset.dotAlpha = String(+((chartLook().pixel ? 1 : 0.7) * fade).toFixed(3));
  if (kind === 'no-sweep') {
    const r = paintTrade(cv, { kind });
    cv.dataset.dots = String(r.dots); nrCount(cv, 0, 0);
    $('frontTbl').innerHTML = ''; $('tradeLegend').innerHTML = ''; tradePts = null; renderBest(); return;
  }
  // new sweep results (or a switch between 2D and 3D results): drop the old zoom so the new cloud is all in view
  if (drawTrade.ref !== SweepState.rows() || drawTrade.len !== SweepState.rows().length) { if (drawTrade.ref !== undefined && !SweepState.rows().some(q => q.refined)) tradeView = null; drawTrade.ref = SweepState.rows(); drawTrade.len = SweepState.rows().length; }
  const how = { kind, view: tradeView, drag: dragBox, ring: true };
  chartPlot.before(cv, () => paintTrade(cv, Object.assign({}, how, { bare: true, ring: false })));
  const r = paintTrade(cv, how);
  chartPlot.after(cv, r.A.P.l, r.w - r.A.P.l - r.A.P.r);
  tradePts = r.pts; cv.dataset.dots = String(r.dots);
  const { swp, A, groups, leg, nrShown, nrLeft, resAx, classic, sv } = r, pts = r.all;
  drawTrade.A = A; drawTrade.ranges = { xr: r.xr, yr: r.yr };
  $('tradeLegend').innerHTML = legendHTML(leg) + `<span>${S.colorFails ? 'Rings fail a check' : 'Grey dots fail a check'}</span>` + (pts.some(q => q.refined) ? '<span>◆ refined designs (blue pass, red fail)</span>' : '') + (classic ? '' : '<span>Best-trade lines show only on wood vs capacity</span>')
    + nrEntry(resAx ? 0 : pts.filter(q => q.noResult).length) + nrLeftOut(nrLeft, [S.axX, S.axY]);
  nrCount(cv, nrShown.length, nrLeft);
  $('zoomReset').disabled = !tradeView;
  // while it runs the table and the best picks wait for the results (redrawn when the run is over), so a draw stays light
  if (swp) return;
  // table: per group, the lightest passing design and the wood cost of extra load along its best-trade line
  let t = `<thead><tr><th class="l">${S.groupBy === 'none' ? 'Sweep' : 'Group'}</th><th class="l">Lightest passing design</th><th>Wood (mm)</th><th>Capacity (kg)</th><th>Wood per +1% load (next ≥10% step)</th><th></th></tr></thead><tbody>`;
  const best = [];
  groups.forEach((g, gi) => {
    const pass = g.rows.filter(r => r.passes && hasResult(r)).sort((x, y) => x.wood - y.wood)[0];
    const f = frontier(g.rows);
    let slope = '—';
    if (pass) {
      const p1 = f.filter(r => r.capKg >= pass.capKg * 1.1).sort((x, y) => x.wood - y.wood)[0];
      if (p1) slope = ((p1.wood - pass.wood) / ((p1.capKg - pass.capKg) / pass.capKg * 100)).toFixed(1) + ' mm';
    }
    best.push(pass);
    t += `<tr><td class="l"><span class="swatch" style="background:${S.groupBy === 'none' ? cssv('--ink') : gcolor(gi)}"></span>${g.label}</td><td class="l">${pass ? summaryOf(pass) : 'none pass'}</td><td>${pass ? pass.wood.toFixed(0) : '—'}</td><td>${pass ? pass.capKg.toFixed(1) : '—'}</td><td>${slope}</td><td>${pass ? `<button type="button" class="btn ghost sm" data-f="${gi}">Load</button>` : ''}</td></tr>`;
  });
  sv.forEach(s => { const pass = s.cf.filter(q => q.cf >= 1).sort((x, y) => x.wood - y.wood)[0]; t += `<tr><td class="l"><span class="swatch" style="background:${gcolor(s.i + 3)};opacity:.6"></span>saved: ${s.name}</td><td class="l">${pass ? pass.label : 'none pass'}</td><td>${pass ? pass.wood.toFixed(0) : '—'}</td><td>—</td><td>—</td><td></td></tr>`; });
  $('frontTbl').innerHTML = t + '</tbody>';
  $('frontTbl').querySelectorAll('button[data-f]').forEach(b => b.addEventListener('click', () => loadParams(best[+b.dataset.f])));
  renderBest();
}
// BPD-36 (#620 part 1; UI-H2): a click on a Trade-off or 3D chart dot is a load request on the PIP preview channel (TrussPreview,
// src/preview.js): the dots only send. The app's one load listener (96-undo-toasts.js) puts the design on screen through the
// existing load path (loadParams) and shows the 'Loaded design … · Undo' toast. Without the channel the dot loads as before.
function loadDot(p) {
  if (dotPv) { clearTimeout(dotPv.t); dotPv.p = p; }   // part 1b: the dot just loaded is not previewed again while the pointer stays on it
  if (typeof TrussPreview !== 'undefined' && TrussPreview.load) TrussPreview.load(p, 'chart'); else loadParams(p);
}
// BPD-36 part 1b (#620; UI-H1, UI-A10, UI-A11; TE-B-1284): a dot under the pointer, or the dot the keyboard is on (UI-K3), is
// previewed: TrussPreview.preview({ tr, res, S }, 'chart'), the design built from a copy (rowSettings / designFor, 60-sweep.js),
// so S, tr, res and storage are never touched. The PIP draws it dashed and taped, NOT LOADED (UI-H1, the UI Engineer's listener).
// Off every dot, or out of the chart, the chart's preview is cleared. The pointer's preview waits 60 ms, so a pointer sweeping
// across many dots builds only the one it stops on.
var dotPv = { p: null, t: 0 };
function previewDot(p, now) {
  if (typeof TrussPreview === 'undefined' || typeof TrussPreview.preview !== 'function') return;
  if (p === dotPv.p) return;
  clearTimeout(dotPv.t); dotPv.p = p;
  if (!p) { const c = TrussPreview.current(); if (c && c.from === 'chart') TrussPreview.clear('chart'); return; }
  const go = () => {
    if (dotPv.p !== p) return;
    let d = null; try { d = designFor(rowSettings(p, S)); } catch (e) { d = null; }
    if (d && d.tr && d.res) TrussPreview.preview(d, 'chart');
  };
  if (now) go(); else dotPv.t = setTimeout(go, 60);
}
// UI-K3: the Trade-off and 3D charts take the keyboard. Tab reaches the chart; arrows move between its dots (left and right by
// the dot's place across the chart, up and down to the nearest dot above or below), Home and End go to the ends. The dot the
// keyboard is on gets a ring and its details, and is previewed; Enter does what a click does (loads it, or adds designs around
// it while adding is on); Esc ends the preview. The chart says it itself (QA, TE-B-1295): its name and its own live line carry
// the dot's details and 'previewed, not loaded', since the PIP's change of name isn't announced. Mouse focus previews nothing.
var dotKb = { cv: null, p: null };
// UI-K4 (UI Designer's and QA's MUSTs on #648, TE-B-1341, TE-B-1347): the ring is a 3 px --te-focus stroke between two 1.5 px halos
// in the chart's own ground colour, so it reaches 3:1 on what it is drawn on: on the paper and on the dots around it alike.
const DOT_RING = { r: 9, w: 3, halo: 1.5 };
function chartGround(cv) {
  for (let e = cv; e && e.nodeType === 1; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) return c;
  }
  return cssv('--te-page') || cssv('--paper') || '#fff';
}
function paintDotRing(cv, pts) {
  if (!dotKb || dotKb.cv !== cv || !dotKb.p || !pts) return;
  const q = pts.find(o => o.p === dotKb.p); if (!q) return;
  const ctx = cv.getContext('2d'), dpr = cv.width / (cv.clientWidth || cv.width) || 1, R = DOT_RING;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.setLineDash([]);
  // centred on a device pixel's centre (at most half a pixel from the dot), so the band and the halos land on whole pixels, crisp
  const x = (Math.floor(q.x * dpr) + 0.5) / dpr, y = (Math.floor(q.y * dpr) + 0.5) / dpr;
  ctx.strokeStyle = chartGround(cv); ctx.lineWidth = R.w + 2 * R.halo;
  ctx.beginPath(); ctx.arc(x, y, R.r, 0, 7); ctx.stroke();
  ctx.strokeStyle = cssv('--te-focus') || cssv('--accent') || cssv('--ink'); ctx.lineWidth = R.w;
  ctx.beginPath(); ctx.arc(x, y, R.r, 0, 7); ctx.stroke(); ctx.restore();
  cv.dataset.kbDot = `${x},${y}`;   // for the tests: the ring's centre, in the canvas's CSS px
}
// QA MUST 1 / UI Designer (UI-K3, WCAG 2.4.11): the keyboard goes only to dots a person can see. A dot counts as seen when its
// whole ring (centre and four edges) is on screen and the chart itself is the top thing there: not under a window, the results
// card, the sweep bar or a chart note. The details box is not part of this (it moves out of the ring's way, below).
function dotSeen(cv, q) {
  const r = cv.getBoundingClientRect(), e = DOT_RING.r + DOT_RING.w / 2 + DOT_RING.halo + 1;
  return [[0, 0], [e, 0], [-e, 0], [0, e], [0, -e]].every(([dx, dy]) => {
    const x = r.left + q.x + dx, y = r.top + q.y + dy;
    return x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y) === cv;
  });
}
// the nearest place on the chart where a ring would be seen, in the canvas's px (null if there is none)
function freeSpot(cv, from, box) {
  const W = cv.clientWidth, H = cv.clientHeight, b = box || { l: 16, t: 16, r: 16, b: 16 };
  let best = null, bd = Infinity;
  for (let y = b.t + 12; y <= H - b.b - 12; y += 16) for (let x = b.l + 12; x <= W - b.r - 12; x += 16) {
    const d = (x - from.x) ** 2 + (y - from.y) ** 2; if (d >= bd) continue;
    if (dotSeen(cv, { x, y })) { bd = d; best = { x, y }; }
  }
  return best;
}
// #700 (UI-H1): the shell's windows lie over the chart, and over its details box. Where the box would go under one (noteBoxes), or within e px
// of its dot, it moves to the clear place on the chart nearest its dot, and of those the one nearest where it was. The 3D chart's box is parked
// away from the points on purpose, so there it only moves the shortest way. False, and nothing moves, when there is no clear place.
function tipFree(tip, cv, q, e) {
  const GAP = 6, W = cv.clientWidth, H = cv.clientHeight, tw = tip.offsetWidth, th = tip.offsetHeight, l0 = parseFloat(tip.style.left) || 0, t0 = parseFloat(tip.style.top) || 0;
  const over = (noteBoxes(cv) || []).concat({ l: q.x - e, t: q.y - e, r: q.x + e, b: q.y + e });
  const clear = (l, t) => l >= 0 && t >= 0 && l + tw <= W && t + th <= H && !over.some(o => l < o.r && l + tw > o.l && t < o.b && t + th > o.t);
  if (clear(l0, t0)) return true;
  const ls = [l0, 0, W - tw].concat(over.flatMap(o => [o.r + GAP, o.l - GAP - tw])), ts = [t0, 0, H - th].concat(over.flatMap(o => [o.b + GAP, o.t - GAP - th]));
  const far = (l, t) => cv.id === 'c3Canvas' ? 0 : Math.round(Math.hypot(Math.max(l - q.x, 0, q.x - l - tw), Math.max(t - q.y, 0, q.y - t - th)));
  let best = null, bf = Infinity, bd = Infinity;
  ls.forEach(l => ts.forEach(t => { const f = far(l, t), d = Math.abs(l - l0) + Math.abs(t - t0); if ((f < bf || f === bf && d < bd) && clear(l, t)) { bf = f; bd = d; best = [l, t]; } }));
  if (best) { tip.style.left = best[0] + 'px'; tip.style.top = best[1] + 'px'; }
  return !!best;
}
// UI Designer MUST 2 / QA: the details box never covers the ring. Where it would, it moves to the first of: left of the dot,
// below it, above it, then the chart's corners, that keeps clear of the ring and stays on the chart.
function tipClear(tip, cv, q) {
  if (!tip || tip.hidden) return;
  const e = DOT_RING.r + DOT_RING.w / 2 + DOT_RING.halo + 2, W = cv.clientWidth, H = cv.clientHeight, tw = tip.offsetWidth, th = tip.offsetHeight;
  if (tipFree(tip, cv, q, e)) return;
  const hit = (l, t) => l < q.x + e && l + tw > q.x - e && t < q.y + e && t + th > q.y - e;
  const l0 = parseFloat(tip.style.left) || 0, t0 = parseFloat(tip.style.top) || 0;
  if (!hit(l0, t0)) return;
  const tries = [[q.x - e - 4 - tw, q.y - th / 2], [q.x - tw / 2, q.y + e + 4], [q.x - tw / 2, q.y - e - 4 - th], [8, 8], [W - tw - 8, 8], [8, H - th - 8], [W - tw - 8, H - th - 8]]
    .map(([l, t]) => [Math.max(0, Math.min(W - tw, l)), Math.max(0, Math.min(H - th, t))]);
  const ok = tries.find(([l, t]) => !hit(l, t));
  if (ok) { tip.style.left = ok[0] + 'px'; tip.style.top = ok[1] + 'px'; }
}
function dotKeys(cv, getPts, redraw, tip, tipHtml, pan) {
  const base = cv.getAttribute('aria-label') || 'Chart';
  cv.setAttribute('tabindex', '0');
  // the chart's one live line (csLive, the same one its state banner uses): the dot's words while the keyboard is on a dot,
  // and its own words back when the keyboard leaves
  const lv = csLive(cv);
  const plain = html => { const d = document.createElement('div'); d.innerHTML = html.replace(/<br>/g, '. '); return d.textContent; };
  const actOf = p => (cv.id === 'tradeCanvas' && S.clickMode === 'refine' && !p.refined) ? 'Enter adds designs around it' : 'Enter loads it';
  const show = (q, all) => {
    dotKb.cv = cv; dotKb.p = q.p; redraw();
    const at = (getPts() || []).find(o => o.p === q.p) || q;
    showTip(tip, cv, { q: at }, tipHtml(q.p, actOf(q.p).toLowerCase())); tipClear(tip, cv, at);
    const i = all.indexOf(q) + 1, words = `Dot ${i} of ${all.length}: ${plain(tipHtml(q.p, null))}. Previewed in the small window, not loaded. ${actOf(q.p)}.`.replace(/ · \./, '.').replace(/\.\s*\./g, '.');
    cv.setAttribute('aria-label', `${base}. ${words}`); if (lv) lv.textContent = words;
    previewDot(q.p, true);
  };
  const leave = () => {
    if (dotKb.cv !== cv) return;
    dotKb.cv = null; dotKb.p = null; tip.hidden = true; delete cv.dataset.kbDot; cv.setAttribute('aria-label', base); if (lv) lv.textContent = '';
    previewDot(null); redraw();
  };
  const every = () => (getPts() || []).filter(q => q && q.p).slice().sort((a, b) => a.x - b.x || a.y - b.y);
  // the keyboard goes only to dots a person can see (dotSeen). A sweep can have tens of thousands of dots, so they are checked
  // lazily, in the order the key walks them, and the first one seen is the one it lands on. 'Dot i of n' keeps its place in the
  // whole cloud. If no dot can be seen at all, the chart pans so its first dot sits at the nearest free place (UI Designer, TE-B-1347).
  const firstSeen = (list, from, step) => { for (let i = from; i >= 0 && i < list.length; i += step) if (dotSeen(cv, list[i])) return list[i]; return null; };
  const panToFirst = all => {
    if (!pan || !all.length) return null;
    const A = cv.id === 'tradeCanvas' && drawTrade.A, spot = freeSpot(cv, all[0], A ? { l: A.P.l, t: A.P.t, r: A.P.r, b: A.P.b } : null); if (!spot) return null;
    const p0 = all[0].p; pan(spot.x - all[0].x, spot.y - all[0].y);
    return every().find(q => q.p === p0) || null;
  };
  const start = all => firstSeen(all, 0, 1) || panToFirst(all);
  cv.addEventListener('focus', () => { if (!cv.matches(':focus-visible')) return; const all = every(); if (!all.length) return;
    const was = all.find(q => q.p === dotKb.p), q = was && dotSeen(cv, was) ? was : start(all); if (!q) return; const now = every(); show(now.find(o => o.p === q.p) || q, now); });
  cv.addEventListener('blur', leave);
  cv.addEventListener('keydown', ev => {
    let all = every(); if (!all.length) return;
    const cur = dotKb.cv === cv ? all.find(q => q.p === dotKb.p) : null;
    let nx = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      const st = ev.key === 'ArrowRight' ? 1 : -1;
      nx = cur ? firstSeen(all, all.indexOf(cur) + st, st) || cur : start(all);
    }
    else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      if (!cur) nx = start(all);
      else {
        const up = ev.key === 'ArrowUp';
        const c = all.filter(q => { const dy = q.y - cur.y; return up ? dy < -0.5 : dy > 0.5; }).map(q => [(q.y - cur.y) ** 2 + 4 * (q.x - cur.x) ** 2, q]).sort((a, b) => a[0] - b[0]);
        nx = (c.find(([, q]) => dotSeen(cv, q)) || [0, cur])[1];
      }
    }
    else if (ev.key === 'Home') nx = start(all);
    else if (ev.key === 'End') nx = firstSeen(all, all.length - 1, -1) || start(all);
    else if (ev.key === 'Enter' && cur) { ev.preventDefault(); if (cv.id === 'tradeCanvas' && S.clickMode === 'refine' && !cur.p.refined) refineAround(cur.p); else loadDot(cur.p); return; }
    else if (ev.key === 'Escape' && cur) { ev.preventDefault(); leave(); return; }
    if (!nx) return;
    ev.preventDefault(); all = every(); show(all.find(q => q.p === nx.p) || nx, all);
  });
}
function nearest(pts, ev, cv) {
  if (!pts) return null;
  const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
  let bestQ = null, bd = 144;
  pts.forEach(q => { const d = (q.x - mx) ** 2 + (q.y - my) ** 2; if (d < bd) { bd = d; bestQ = q; } });
  return bestQ ? { q: bestQ, mx, my } : null;
}
function showTip(tip, cv, n, html) {
  if (!n) { tip.hidden = true; return; }
  tip.innerHTML = html; tip.hidden = false;
  const w = cv.clientWidth;
  if (cv.id === 'c3Canvas') {
    // the 3D chart: park the details in the bottom corner on the far side from the pointer, so they never sit over the points
    const h = cv.clientHeight, left = n.q.x > w / 2;
    tip.style.left = (left ? 8 : w - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(0, h - tip.offsetHeight - 8) + 'px';
  } else { tip.style.left = Math.min(n.q.x + 12, w - tip.offsetWidth - 4) + 'px'; tip.style.top = Math.max(0, n.q.y - 40) + 'px'; }
  tipFree(tip, cv, n.q, 8);
}
// strongest bridge for a wood budget, and the least wood for a book load (both from the designs in the last sweep)
function renderBest() {
  const el = $('bestOut'); if (!el) return;
  if (!SweepState.rows().length) { el.innerHTML = ''; return; }
  const budget = +$('woodBudget').value, target = +$('loadTarget').value, FS = SweepState.ctx() ? SweepState.ctx().FS : S.mat.FS, bk = SweepState.ctx() ? SweepState.ctx().bookKg : S.load.mBook1 + S.load.mBook2;
  const ok = r => okRow(r) && hasResult(r) && Number.isFinite(r.capKg);
  let strong = null, light = null;
  if (budget > 0) SweepState.rows().forEach(r => { if (ok(r) && r.passes && r.wood <= budget && (!strong || r.capKg > strong.capKg)) strong = r; });
  if (target > 0) SweepState.rows().forEach(r => {
    if (!ok(r) || r.capKg < target * FS - 1e-9) return;
    const dAt = r.D * target / (r.bookKg != null ? r.bookKg : bk);   // deflection scales with the load
    if (dAt > S.opts.deflLimit) return;
    if (!light || r.wood < light.wood) light = r;
  });
  const rowHtml = (r, i) => r ? `${summaryOf(r)} · wood ${r.wood.toFixed(0)} mm · capacity ${r.capKg.toFixed(1)} kg <button type="button" class="btn ghost sm" data-level="quiet" data-best="${i}">Load</button>` : 'none in this sweep';
  el.innerHTML = `<div><b>Strongest within ${budget > 0 ? budget.toFixed(0) + ' mm' : '—'} of wood:</b> ${budget > 0 ? rowHtml(strong, 0) : 'enter a budget'}</div>
    <div><b>Least wood that carries ${target > 0 ? target + ' kg' : '—'} of books (× FS ${FS}):</b> ${target > 0 ? rowHtml(light, 1) : 'enter a load'}</div>`;
  const pick = [strong, light];
  el.querySelectorAll('[data-best]').forEach(b => b.addEventListener('click', () => loadParams(pick[+b.dataset.best])));
}
['woodBudget', 'loadTarget'].forEach(id => { $(id).value = S[id] || ''; $(id).addEventListener('change', () => { S[id] = +$(id).value || ''; save(); renderBest(); }); });
// designs a little either side of a clicked one, in fractions of a mm
function refineAround(r) {
  if (sweepBusy) return;
  // the line under the button is hidden in the window layout, so a toast says it too (UI-W10)
  const say = t => { $('refMsg').textContent = t; toast(t); };
  const step = S.refStep, k = 2;   // two steps each way: 5 values per variable
  const vars = [];
  if (swOn('H') || !['D', 'O', 'S'].some(swOn)) vars.push(['height', 0, 100]);
  // with the bottom shape swept, a flat bottom has no p: varying it only builds the same bridge again (#783's row p, makeRow)
  const shaped = r.c_bottom != null, flat = r.c_bottom === 'flat';
  if (!flat && (swOn('D') || (!swOn('H') && !['O', 'S'].some(swOn) && r.curve))) vars.push(['curve', -50, 100]);
  if (r.swOv) vars.push(['overlap', 0, 50]);
  if (swOn('S')) vars.push(['supportOffset', 0, 50]);
  // nothing to vary: a flat bottom with p swept, or overlap switched on after the sweep ran (the switches are read as they are now)
  if (!vars.length) { say(flat && swOn('D') ? "Nothing to add: this design's bottom is flat, so it has no p to change." : 'Nothing to add: the sweep settings changed since this design was made. Run the sweep again first.'); return; }
  let per = 2 * k + 1;
  while (Math.pow(per, vars.length) > 3000 && per > 3) per -= 2;
  const half = (per - 1) / 2;
  const base = Object.assign({}, r, { overlap: r.swOv ? r.overlap : null, refined: false });
  let list = [base];
  vars.forEach(([f, lo, hi]) => {
    const nx = [];
    list.forEach(c => { for (let j = -half; j <= half; j++) { const v = +(+c[f] + j * step).toFixed(4); if (v < lo - 1e-9 || v > hi + 1e-9) continue; nx.push(Object.assign({}, c, { [f]: v })); } });
    list = nx;
  });
  list = list.filter(c => vars.some(([f]) => Math.abs(c[f] - base[f]) > 1e-9));
  if (shaped && vars.some(([f]) => f === 'curve')) list = list.filter(c => c.curve);   // a curved shape asked with p = 0 takes the p in Inputs (choiceOver): not a design near this one
  // what else tells two designs apart: every swept choice and stick count too, so refining a Flat dot doesn't hide the Arc one at the same sizes
  const more = c => Object.keys(c).filter(f => /^(c|st|fc)_/.test(f)).sort().map(f => f + '=' + c[f]).join('|');
  const keyOf = c => vars.map(([f]) => c[f]).join('|') + '|' + [c.panels, c.pattern, c.vert, c.claw, c.brace, c.loadShape, c.loadX, c.bookKg, c.ratio, c.sideAngle, c.width3, c.tilt3, c.ties3, c.brace3].join('|') + '|' + more(c);
  const have = new Set(SweepState.rows().filter(q => q.refined).map(keyOf));
  const fresh = list.filter(c => !have.has(keyOf(c)));
  const batch = [];
  fresh.forEach(c => { const { t2, r2 } = evalCandidate(c); if (!r2.stable) return; const row = makeRow(c, t2, r2); row.refined = true; batch.push(row); });
  SweepState.add(batch); const added = batch.length;   // one change for the whole batch (listeners fire once)
  // zoom to the new designs
  const [, fx] = AXES[S.axX], [, fy] = AXES[S.axY];
  const near = SweepState.rows().filter(q => q.refined || q === r).map(q => [fx(q), fy(q)]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (near.length > 1) {
    const xs = near.map(q => q[0]), ys = near.map(q => q[1]);
    const dx = (maxOf(xs) - minOf(xs)) || 1, dy = (maxOf(ys) - minOf(ys)) || 1;
    tradeView = { x: [minOf(xs) - 0.3 * dx, maxOf(xs) + 0.3 * dx], y: [minOf(ys) - 0.3 * dy, maxOf(ys) + 0.3 * dy] };
  }
  const NAME = { height: 'h', curve: 'p', overlap: 'overlap', supportOffset: 'support from edge' };   // the names Inputs shows, not the code's (UI Designer's SHOULD on #816)
  say(added ? `Added ${added} design${added === 1 ? '' : 's'} within ±${(half * step).toFixed(2)} mm (${vars.map(v => NAME[v[0]]).join(', ')}) in ${step} mm steps. Blue diamonds pass. Click one to load it.`
    : fresh.length ? 'Nothing to add around this design: the ones near it are unstable.' : 'Nothing new to add around this design.');
  drawTrackers();
}
S.tradeDrag = S.tradeDrag || 'box'; S.c3Drag = S.c3Drag || 'rot';
function paintChartDrag() { paintSeg('tradeDrag', S.tradeDrag); $('tradeCanvas').style.cursor = S.tradeDrag === 'pan' ? 'grab' : 'crosshair'; }
$('tradeDrag').addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (!b) return; S.tradeDrag = b.dataset.v; save(); paintChartDrag(); });

paintChartDrag();
$('tradeCanvas').addEventListener('contextmenu', ev => ev.preventDefault());
// UI-A23 (BPD-42): a dot under the pointer is 'something'; a click on empty chart with a highlight showing only clears it (30-drawing.js)
hlPics.push([$('tradeCanvas'), ev => !!nearest(tradePts, ev, $('tradeCanvas'))], [$('c3Canvas'), ev => !!nearest(c3v.pts, ev, $('c3Canvas'))]);
var padTrade = addNavPad($('tradeCanvas').parentElement, d => {
  if (!drawTrade.A) return; const R = drawTrade.ranges, wx = R.xr[1] - R.xr[0], wy = R.yr[1] - R.yr[0];
  if (d === 'home') { tradeView = null; drawTrade(); return; }
  const f = d === 'in' ? 1 / 1.25 : d === 'out' ? 1.25 : 1, cx = (R.xr[0] + R.xr[1]) / 2, cy = (R.yr[0] + R.yr[1]) / 2;
  const sx = d === 'left' ? -0.15 * wx : d === 'right' ? 0.15 * wx : 0, sy = d === 'up' ? 0.15 * wy : d === 'down' ? -0.15 * wy : 0;
  tradeView = { x: [cx - wx * f / 2 + sx, cx + wx * f / 2 + sx], y: [cy - wy * f / 2 + sy, cy + wy * f / 2 + sy] }; drawTrade();
});
let panT = null;   // moving the trade-off chart around
const tradeInv = (px, py) => { const A = drawTrade.A, R = drawTrade.ranges, W = $('tradeCanvas').clientWidth, H = $('tradeCanvas').clientHeight;
  return [R.xr[0] + (px - A.P.l) / (W - A.P.r - A.P.l) * (R.xr[1] - R.xr[0]), R.yr[0] + (H - A.P.b - py) / (H - A.P.b - A.P.t) * (R.yr[1] - R.yr[0])]; };
$('tradeCanvas').addEventListener('mousedown', ev => {
  const r = $('tradeCanvas').getBoundingClientRect();
  if ((S.tradeDrag === 'pan' || navMode(ev, false) === 'pan') && drawTrade.A) { panT = { x: ev.clientX, y: ev.clientY, R: JSON.parse(JSON.stringify(drawTrade.ranges)), moved: false }; $('tradeCanvas').style.cursor = 'grabbing'; return; }
  dragBox = { x0: ev.clientX - r.left, y0: ev.clientY - r.top, x1: ev.clientX - r.left, y1: ev.clientY - r.top, moved: false };
});
window.addEventListener('mousemove', ev => {
  if (!panT) return;
  const A = drawTrade.A, W = $('tradeCanvas').clientWidth, H = $('tradeCanvas').clientHeight, R = panT.R;
  const dx = (ev.clientX - panT.x) / (W - A.P.l - A.P.r) * (R.xr[1] - R.xr[0]), dy = (ev.clientY - panT.y) / (H - A.P.t - A.P.b) * (R.yr[1] - R.yr[0]);
  if (Math.abs(ev.clientX - panT.x) + Math.abs(ev.clientY - panT.y) > 3) panT.moved = true;
  tradeView = { x: [R.xr[0] - dx, R.xr[1] - dx], y: [R.yr[0] + dy, R.yr[1] + dy] }; $('tradeTip').hidden = true; previewDot(null); drawTrade();
});
$('tradeCanvas').addEventListener('wheel', ev => {
  if (!drawTrade.A) return; ev.preventDefault();
  const r = $('tradeCanvas').getBoundingClientRect(), [cx, cy] = tradeInv(ev.clientX - r.left, ev.clientY - r.top), R = drawTrade.ranges, f = wheelDir(ev) > 0 ? 1 / 1.15 : 1.15;
  tradeView = { x: [cx - (cx - R.xr[0]) * f, cx + (R.xr[1] - cx) * f], y: [cy - (cy - R.yr[0]) * f, cy + (R.yr[1] - cy) * f] }; drawTrade();
}, { passive: false });
$('tradeCanvas').addEventListener('mousemove', ev => {
  if (panT) return;
  if (dragBox) { const r = $('tradeCanvas').getBoundingClientRect(); dragBox.x1 = ev.clientX - r.left; dragBox.y1 = ev.clientY - r.top; if (Math.abs(dragBox.x1 - dragBox.x0) + Math.abs(dragBox.y1 - dragBox.y0) > 6) { dragBox.moved = true; $('tradeTip').hidden = true; previewDot(null); drawTrade(); return; } }
  const n = nearest(tradePts, ev, $('tradeCanvas'));
  showTip($('tradeTip'), $('tradeCanvas'), n, n ? tradeTipHtml(n.q.p) : '');
  previewDot(n ? n.q.p : null);   // BPD-36 part 1b (UI-H1): hovering a dot previews it in the PIP; off a dot clears
});
function tradeTipHtml(p, act) {
  if (act === undefined) act = S.clickMode === 'refine' && !p.refined ? 'click to add designs around it' : 'click to load it';   // null: no action line
  return `${summaryOf(p)}<br>wood ${p.wood.toFixed(0)} mm · ${hasResult(p) ? `capacity ${p.capKg.toFixed(1)} kg · ${p.passes ? 'passes' : 'fails a check'}` : noResText(p)}${p.refined ? ' · refined' : ''}${act ? `<br><i>${act}</i>` : ''}`;
}
window.addEventListener('mouseup', ev => {
  if (panT) { const moved = panT.moved; panT = null; paintChartDrag(); if (moved || ev.target !== $('tradeCanvas')) return; const n = nearest(tradePts, ev, $('tradeCanvas')); if (n) { if (S.clickMode === 'refine' && !n.q.p.refined) refineAround(n.q.p); else loadDot(n.q.p); } return; }
  if (!dragBox) return;
  const b = dragBox; dragBox = null;
  if (b.moved && drawTrade.A) {
    const A = drawTrade.A, R = drawTrade.ranges, W = $('tradeCanvas').clientWidth, H = $('tradeCanvas').clientHeight;
    const inv = (px, lo, hi, p0, p1) => lo + (px - p0) / (p1 - p0) * (hi - lo);
    const xa = [b.x0, b.x1].map(px => inv(px, R.xr[0], R.xr[1], A.P.l, W - A.P.r)).sort((p, q) => p - q);
    const ya = [b.y0, b.y1].map(py => inv(py, R.yr[0], R.yr[1], H - A.P.b, A.P.t)).sort((p, q) => p - q);
    if (Math.abs(b.x1 - b.x0) > 8 && Math.abs(b.y1 - b.y0) > 8) tradeView = { x: xa, y: ya };
    drawTrade(); return;
  }
  if (ev.target !== $('tradeCanvas')) return;
  const n = nearest(tradePts, ev, $('tradeCanvas'));
  if (!n) { if (S.clickMode !== 'refine' && keys().click2d !== 'none' && tradeView) { tradeView = null; drawTrade(); } return; }
  if (S.clickMode === 'refine' && !n.q.p.refined) refineAround(n.q.p); else loadDot(n.q.p);
});
$('tradeCanvas').addEventListener('mouseleave', () => { $('tradeTip').hidden = true; if (!dotKb.cv) previewDot(null); });
$('refClear').addEventListener('click', () => { SweepState.set(SweepState.rows().filter(q => !q.refined)); $('refMsg').textContent = ''; tradeView = null; drawTrackers(); });

// ---------- 3D chart: three chosen axes, orthographic view, drag to rotate
S.c3 = Object.assign({ x: 'wood', y: 'height', z: 'capKg', fails: false }, S.c3 || {});
const c3v = { yaw: -0.7, pitch: 0.45, zoom: 1, px: 0, py: 0, pts: null, drag: null };
[['c3X', 'x'], ['c3Y', 'y'], ['c3Z', 'z']].forEach(([id, k]) => {
  $(id).innerHTML = Object.keys(AXES).map(axOpt).join('');
  $(id).value = AXES[S.c3[k]] ? S.c3[k] : 'wood';
  $(id).addEventListener('change', () => { S.c3[k] = $(id).value; save(); draw3(); });
});
$('c3Fails').checked = !!S.c3.fails;
$('c3Fails').addEventListener('change', () => { S.c3.fails = $('c3Fails').checked; save(); draw3(); });
$('c3Reset').addEventListener('click', () => { c3v.yaw = -0.7; c3v.pitch = 0.45; c3v.zoom = 1; c3v.px = 0; c3v.py = 0; draw3(); });
// the scale that fits the box with its labels (x, y to 1.25, z to 1.12: the axis names sit just outside) into a W x H area, seen from the home view
function c3fit(W, H) {
  const cy = Math.cos(-0.7), sy = Math.sin(-0.7), cp = Math.cos(0.45), sp = Math.sin(0.45);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  [-1.25, 1.25].forEach(X => [-1.25, 1.25].forEach(Y => [-1.12, 1.12].forEach(Z => {
    const xr = X * cy - Y * sy, yr = X * sy + Y * cy, u = xr, v = yr * sp + Z * cp;
    x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); })));
  return Math.max(10, Math.min(W / (x1 - x0), H / (y1 - y0)));
}
// UIE-24 part 2 (TE-B-1910): the 3D chart's PAINT-ONLY half, as paintTrade above: paints into cv, returns its dots (far ones first),
// writes no S, c3v, legend or #s-track DOM. opts.view is the orbit ({ yaw, pitch, zoom, px, py }); opts.small (the PIP) always uses
// the home view (no zoom), no ring, no words on the chart but short axis names.
const C3_HOME = Object.freeze({ yaw: -0.7, pitch: 0.45, zoom: 1, px: 0, py: 0 });
function paint3(cv, opts) {
  const o = opts || {}, small = !!o.small, V = small || !o.view ? C3_HOME : o.view;
  const kind = o.kind || chartStateOf(cv), fade = kind === 'stale' ? 0.35 : 1;
  const swp = kind === 'sweeping', ROWS = swp ? SweepState.live().rows : SweepState.rows();
  const axl = k => small ? (AXSHORT[k] || AXES[k][0]) : AXES[k][0];
  if (kind === 'no-sweep') {
    // UI-A14 in 3D: no axes to place your bridge on yet, so the words (the note over the chart) and the arrow toward Run sweep
    const { ctx, w, h } = emptyCanvas(cv); if (!small) csArrowAround(cv, ctx, w / 2 - 40, h / 2 + 40, 40, h - 40);
    return { kind, swp, pts: null, dots: 0, nrDrawn: 0, nrLeft: 0, rows: [] };
  }
  const fx = AXES[S.c3.x][1], fy = AXES[S.c3.y][1], fz = AXES[S.c3.z][1];
  // RMA-25: a result axis on x, y or z leaves refused designs out (counted in the key); on an inputs-only chart they are drawn
  // with their own mark whether or not failing designs are shown: no result is never a fail (UI-I10)
  const res3 = [S.c3.x, S.c3.y, S.c3.z].some(k => RESULT_AXES.includes(k));
  const nrLeft = res3 ? ROWS.filter(r => r.noResult).length : 0;
  const rows = ROWS.filter(r => (r.noResult ? !res3 : (S.c3.fails || r.passes)) && [fx(r), fy(r), fz(r)].every(Number.isFinite));
  const { ctx, w, h } = setupCanvas(cv); ctx.clearRect(0, 0, w, h);
  if (!rows.length) { if (!swp && !small) { ctx.fillStyle = cssv('--muted'); ctx.textAlign = 'center'; ctx.font = '13px Barlow, sans-serif'; ctx.fillText('No designs to show (tick "Show failing designs"?)', w / 2, h / 2); } return { kind, swp, pts: null, dots: 0, nrDrawn: 0, nrLeft, rows }; }
  const rng = f => { const v = rows.map(f); let lo = minOf(v), hi = maxOf(v); if (hi - lo < 1e-9) { lo -= 1; hi += 1; } return [lo, hi]; };
  const R = [rng(fx), rng(fy), rng(fz)];
  const norm = (v, [lo, hi]) => (v - lo) / (hi - lo) * 2 - 1;
  const cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), cp = Math.cos(V.pitch), sp = Math.sin(V.pitch);
  // world: x right, y into the page, z up. Rotate about z (yaw), then tilt (pitch). The box (with room for its labels) is fitted to the canvas.
  const rot = (X, Y, Z) => { const x1 = X * cy - Y * sy, y1 = X * sy + Y * cy; return [x1, y1 * sp + Z * cp, y1 * cp - Z * sp]; };
  // #409 (TE-B-313): the default view fills the free part of the picture. The box and its labels, seen from the home
  // view, are fitted to the canvas less the top bar and the bottom tabs when the chart is the full-screen picture
  // (UI-A3); turning it may push a corner off the edge, and Reset view brings the fit back. It refits on every draw,
  // so a resize or new results refit too (UI-C7).
  const fs = !!cv.closest('#fsFill'), mT = fs ? 66 : small ? 6 : 10, mB = fs ? 40 : small ? 8 : 20, mX = fs ? 24 : small ? 6 : 10;
  const sc = c3fit(w - 2 * mX, h - mT - mB) * V.zoom;
  const ox = w / 2 + V.px, oy = mT + (h - mT - mB) / 2 + V.py;
  const proj = (X, Y, Z) => { const q = rot(X, Y, Z); return [ox + sc * q[0], oy - sc * q[1], q[2]]; };
  // box and axes
  const L = chartLook(small);
  ctx.strokeStyle = L.grid; ctx.lineWidth = 1;
  const corners = [-1, 1];
  const edges = [];
  corners.forEach(a => corners.forEach(b => { edges.push([[-1, a, b], [1, a, b]]); edges.push([[a, -1, b], [a, 1, b]]); edges.push([[a, b, -1], [a, b, 1]]); }));
  edges.forEach(([p0, p1]) => { const q0 = proj(...p0), q1 = proj(...p1); ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke(); });
  ctx.font = L.font || (small ? '10px IBM Plex Mono, monospace' : '11px IBM Plex Mono, monospace'); ctx.fillStyle = L.ink || cssv('--ink');
  const lab = (p, s, al) => { const q = proj(...p); ctx.textAlign = al || 'center'; ctx.fillText(s, q[0], q[1]); };
  const fmt = v => Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
  lab([0, -1.25, -1.1], axl(S.c3.x)); if (!small) { lab([-1, -1.12, -1.08], fmt(R[0][0])); lab([1, -1.12, -1.08], fmt(R[0][1])); }
  lab([1.3, 0, -1.1], axl(S.c3.y)); if (!small) { lab([1.12, -1, -1.08], fmt(R[1][0])); lab([1.12, 1, -1.08], fmt(R[1][1])); }
  lab([-1.1, -1.1, 1.12], axl(S.c3.z), 'left'); if (!small) { lab([-1.12, -1.1, -1], fmt(R[2][0]), 'right'); lab([-1.12, -1.1, 1], fmt(R[2][1]), 'right'); }
  // points, far ones first
  const groups = groupsOf(rows), colOf = new Map();
  groups.forEach((g, gi) => { if (!isHid(g.label)) { const col = S.groupBy === 'none' ? cssv('--accent') : gcolor(gi); g.rows.forEach(r => colOf.set(r, col)); } });
  const P = rows.filter(r => colOf.has(r) && !(r.noResult && nrHidden())).map(r => { const q = proj(norm(fx(r), R[0]), norm(fy(r), R[1]), norm(fz(r), R[2])); return { p: r, x: q[0], y: q[1], d: q[2] }; }).sort((a1, b1) => b1.d - a1.d);
  const C_INK = cssv('--ink'), C_ZERO = cssv('--zero');   // read once per paint, not once per dot (the same values)
  if (!o.bare) P.forEach(q => {
    if (L.pixel) {
      const none = q.p.noResult; ctx.globalAlpha = (none || q.p.passes ? 1 : 0.35) * fade; ctx.fillStyle = none ? C_INK : q.p.passes ? colOf.get(q.p) : C_ZERO;
      cellDot(ctx, L, q.x, q.y, none ? 'none' : q.p.refined ? 'refined' : 'dot'); return;
    }
    if (q.p.noResult) { ctx.globalAlpha = fade; ctx.strokeStyle = C_INK; nrMark(ctx, q.x, q.y, 6); return; }   // RMA-25 (ART-C7)
    ctx.globalAlpha = (q.p.passes ? 0.8 : 0.35) * fade; ctx.fillStyle = q.p.passes ? colOf.get(q.p) : C_ZERO; ctx.beginPath(); ctx.arc(q.x, q.y, q.p.refined ? 3.4 : 2.6, 0, 7); ctx.fill(); });
  ctx.globalAlpha = 1;
  return { kind, swp, pts: P, dots: P.length, nrDrawn: P.filter(q => q.p.noResult).length, nrLeft, rows, groups };
}
function draw3() {
  const cv = $('c3Canvas');
  const kind = chartStateOf(cv), fade = kind === 'stale' ? 0.35 : 1;
  paintChartState(cv, kind); cv.dataset.dotAlpha = String(+((chartLook().pixel ? 1 : 0.8) * fade).toFixed(3));
  if (kind === 'no-sweep') { paint3(cv, { kind }); cv.dataset.dots = '0'; nrCount(cv, 0, 0); c3v.pts = null; $('c3Legend').innerHTML = ''; return; }
  if (draw3.ref !== SweepState.rows()) { if (draw3.ref !== undefined) { c3v.px = 0; c3v.py = 0; c3v.zoom = 1; } draw3.ref = SweepState.rows(); }
  chartPlot.before(cv, () => paint3(cv, { kind, view: c3v, bare: true }));
  const r = paint3(cv, { kind, view: c3v });
  if (!r.pts) { cv.dataset.dots = '0'; nrCount(cv, 0, r.nrLeft); c3v.pts = null; return; }
  const P = r.pts, rows = r.rows, groups = r.groups, nrLeft = r.nrLeft;
  cv.dataset.dots = String(P.length);
  nrCount(cv, r.nrDrawn, nrLeft);
  c3v.pts = P; if (c3v.cube) c3v.cube();
  paintDotRing(cv, P);   // BPD-36 part 1b (UI-K3): the keyboard's dot
  if (P.length) { const xs = P.map(q => q.x), x0 = minOf(xs); chartPlot.after(cv, x0 - 6, maxOf(xs) - x0 + 12); }
  $('c3Legend').innerHTML = legendHTML(groups.map((g, gi) => ({ color: S.groupBy === 'none' ? cssv('--accent') : gcolor(gi), label: g.label, g: g.label, off: isHid(g.label), tip: groupTip(g) }))) + (S.c3.fails ? '<span>Grey points fail a check</span>' : '<span>Passing designs only</span>') + `<span>${rows.length.toLocaleString()} designs</span>`
    + nrEntry(rows.filter(r => r.noResult).length) + nrLeftOut(nrLeft, [S.c3.x, S.c3.y, S.c3.z]);
}
attachOrbit($('c3Canvas'), c3v, () => { $('c3Tip').hidden = true; if (!dotKb.cv) previewDot(null); draw3(); }, { home: { yaw: -0.7, pitch: 0.45 },
  click: ev => { const n = nearest(c3v.pts, ev, $('c3Canvas')); if (n) loadDot(n.q.p); } });
$('c3Canvas').addEventListener('mousemove', ev => {
  if (c3v.drag) return;
  const n = nearest(c3v.pts, ev, $('c3Canvas'));
  showTip($('c3Tip'), $('c3Canvas'), n, n ? c3TipHtml(n.q.p) : '');
  previewDot(n ? n.q.p : null);   // BPD-36 part 1b (UI-H1)
});
function c3TipHtml(p, act) {
  const f = k => { const v = AXES[S.c3[k]][1](p); return Number.isFinite(v) && (!RESULT_AXES.includes(S.c3[k]) || hasResult(p)) ? (+v.toFixed(2)).toString() : '—'; };
  return `${summaryOf(p)}<br>${AXES[S.c3.x][0]}: ${f('x')}<br>${AXES[S.c3.y][0]}: ${f('y')}<br>${AXES[S.c3.z][0]}: ${f('z')}<br>${hasResult(p) ? (p.passes ? 'passes' : 'fails a check') : noResText(p)}${act === null ? '' : ` · ${act || 'click to load'}`}`;
}
$('c3Canvas').addEventListener('mouseleave', () => { $('c3Tip').hidden = true; if (!dotKb.cv) previewDot(null); });
dotKeys($('c3Canvas'), () => c3v.pts, draw3, $('c3Tip'), (p, act) => c3TipHtml(p, act), (dx, dy) => { c3v.px = (c3v.px || 0) + dx; c3v.py = (c3v.py || 0) + dy; draw3(); });
dotKeys($('tradeCanvas'), () => tradePts, drawTrade, $('tradeTip'), (p, act) => tradeTipHtml(p, act), (dx, dy) => {
  const A = drawTrade.A, R = drawTrade.ranges, cv = $('tradeCanvas'); if (!A || !R) return;
  const ux = dx / (cv.clientWidth - A.P.l - A.P.r) * (R.xr[1] - R.xr[0]), uy = dy / (cv.clientHeight - A.P.t - A.P.b) * (R.yr[1] - R.yr[0]);
  tradeView = { x: [R.xr[0] - ux, R.xr[1] - ux], y: [R.yr[0] + uy, R.yr[1] + uy] }; drawTrade();
});

