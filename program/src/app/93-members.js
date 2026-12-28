// ---------- the Members tab in Analysis (#416, TE-B-332; UI-S6, UI-W21, UI-H4)
// The last tab of the Analysis tab row. The table is the UI Engineer's TrussMembersView on the shared table piece,
// fed by TrussMembers.rows(tr, res) (the same res as the CSV); Copy table and Download CSV give the app's own csvText(),
// "# " header lines and all, so the file is the same as the Drawing window's. Hovering or picking a row lights the
// member in the drawing (highlight); a row picked stays picked across redraws.
let memMount = null, memPicked = null;
// the screen's view of the table, per viewer (UI-S6 1.5.5/1.5.7): All columns on or off, and the Use sort's direction.
// Its own small key, not the app state, so saved bridge files never change (rule 4i); a blocked storage just forgets.
const MEM_VIEW_KEY = 'te-members-view';
let memView = { all: false, dir: 'descending' };
let memWhole = false;
let memHelpFold = false, memHelpOpen = false;   // BPD-50: the help line folded to its first sentence + ⓘ on a short height; ⓘ opened by the viewer   // 3D only: the Whole bridge (3D) table is showing (UI-S10 5); not kept between visits, the side truss is the default
// BPD-50 (TE-B-1826, QA MUST 7753985322): Design facts (hand-check) as the person left it. The person's toggle wins: it is drawn
// open again after a re-draw, and the short-height step never closes it while this is true (the tab scrolls instead, step 3)
let memFactsOpen = false;
try { const v = JSON.parse(localStorage.getItem(MEM_VIEW_KEY) || 'null'); if (v && typeof v === 'object') memView = { all: v.all === true, dir: v.dir === 'ascending' ? 'ascending' : 'descending' }; } catch (e) {}
function memViewSave() { try { localStorage.setItem(MEM_VIEW_KEY, JSON.stringify(memView)); } catch (e) {} }
// UI-S10: the Members tab sets sticks and focus. Each change is a design change: the results update (update()), a toast says what
// changed with Undo (UI-W10), and the sweep is marked out of date by the app's own check (UI-S5). Undo puts the two lists back.
// back: what the Undo puts back, in words, for a screen reader (#980; undoSay(), 96-undo-toasts.js); an Undo that changes nothing says nothing.
function memUndoable(text, change, back) {
  const before = { sticks: JSON.parse(JSON.stringify(S.sticks || {})), focus: JSON.parse(JSON.stringify(S.focus || [])) };
  change();
  const T = window.__shell && window.__shell.toasts;
  undoSay('');
  const lists = () => JSON.stringify([S.sticks || {}, S.focus || []]);
  if (!T) return;
  const h = T.show({ text, undo: () => { const now = lists(); S.sticks = before.sticks; S.focus = before.focus; update(); if (lists() !== now) undoSay(`Undone: ${back} again`); } });
  // UIE-44 (#501, UI-W10): landed() closes this toast when a whole bridge lands. Its own words element is its mark: off the page once another toast shows or this one has gone
  const words = T.el && T.el.querySelector('.te-toast-t');
  closeMemToast = () => { if (words && words.isConnected && h && h.close) h.close(); };
}
const memHas = e => `has ${e.n} stick${e.n === 1 ? '' : 's'}${e.n === 4 ? (e.bundle === 'compact' ? ', 2×2' : ', row') : ''}`;
function memStep(k, d) {
  const e = tr.elems[k]; if (!e) return; const n0 = e.n, n1 = Math.max(1, Math.min(4, n0 + d)); if (n1 === n0) return;
  memUndoable(`Member ${k}: ${n0} → ${n1} stick${n1 === 1 ? '' : 's'}`, () => setSticks(k, c => ({ n: Math.max(1, Math.min(4, c.n + d)) })), `member ${k} ${memHas(e)}`);
}
function memBundle(k) {
  const e = tr.elems[k]; if (!e || e.n !== 4) return; const to = e.bundle === 'compact' ? 'row' : '2×2';
  memUndoable(`Member ${k}: 4 sticks, ${to}`, () => setSticks(k, c => ({ bundle: c.bundle === 'compact' ? 'row' : 'compact' })), `member ${k} ${memHas(e)}`);
}
function memFocusToggle(k) {
  const on = isFocus(k);
  memUndoable(`Member ${k}: ${on ? 'out of' : 'in'} the sweep's focus list`, () => toggleFocus(k), `member ${k} is ${on ? 'in' : 'out of'} the sweep's focus list`);
}
function memResetSticks() {
  if (!Object.keys(S.sticks || {}).length) return;
  memUndoable('All members set to 1 stick', () => { S.sticks = {}; update(); }, 'every member has its earlier sticks');
}
function renderMembers() {
  const box = $('memPanel'), P = window.TrussPieces, V = window.TrussMembersView;
  if (!box || !P || !V || box.hidden) return;
  P.install(document); V.install(document);
  const editing = memMount ? memMount.editing : null;
  const rows = TrussMembers.rows(tr, res);
  // BPD-67 (TE-B-2088, WCAG 2.4.3): each table's box keeps its own scroll, by its id; one that isn't on screen has none to keep
  const scr = ['memWrap', 'tbl3Wrap'].map($).filter(x => x && x.getClientRects().length > 0).map(x => ({ id: x.id, x: x.scrollLeft, y: x.scrollTop, tt: !!x.querySelector('table.tt') }));
  if (memMount) { memMount.destroy(); memMount = null; }
  // a redraw while a cell has focus keeps focus on the same member and column (Chaos Tester TE-B-462); the switch and the
  // sort button keep theirs through their own handlers below
  const fCell = box.contains(document.activeElement) ? document.activeElement.closest('#memTbl tbody :is(td,th)') : null;
  const focusKey = fCell ? fCell.parentElement.dataset.key : null, focusCol = fCell ? [...fCell.parentElement.children].indexOf(fCell) : 0;
  // RMA-73 (#729, WCAG 2.4.3, UI-K3): a re-draw while a control that isn't a cell has focus (the All columns switch, a toolbar
  // button, Side truss / Whole bridge, or −, +, 2×2, ◎ in a row whose cell isn't being edited) puts focus back on the same
  // control: same data-act (or id), same row. One that is gone or disabled falls back to its row's cell (the rule above), or,
  // in the toolbar, to the All columns switch; never to <body>
  const fEl = box.contains(document.activeElement) ? document.activeElement : null;
  const fRow = fEl && fEl.closest('#memTbl tbody tr[data-key]');
  // RMA-76 (TE-B-1854, QA TE-B-1847): three more controls with no data-act are found again by a stable key: the Design facts
  // summary, the table's sort button (by its column) and the help line's ⓘ; one that is gone or hidden falls back as above.
  // BPD-67: and the Whole bridge table's own box, a Tab stop because it scrolls
  const fSel = fEl && !editing ? (fEl.matches('#memPanel .mv-facts > summary') ? '.mv-facts > summary'
    : fEl.matches('#memTbl .te-sort') ? `#memTbl .te-sort[data-sort="${CSS.escape(fEl.dataset.sort || '')}"]`
    : fEl.id === 'memHelpBtn' ? '#memHelpBtn' : fEl.id === 'tbl3Wrap' ? '#tbl3Wrap' : null) : null;
  const fCtl = fEl && !editing && (fSel || fEl.id === 'memAll' || fEl.matches('[data-act]')) ? { sel: fSel, id: fEl.id === 'memAll' ? 'memAll' : null, act: fEl.dataset.act || null, key: fRow ? fRow.dataset.key : null } : null;
  // the person's own toggle (if its 'toggle' event has not run yet): memFit never opens Design facts and closes it only while
  // memFactsOpen is false, so an open state that differs from memFactsOpen is the person's
  const oldFacts = box.querySelector('.mv-facts'); if (oldFacts && oldFacts.open !== memFactsOpen) memFactsOpen = oldFacts.open;
  const is3 = S.anaMode === '3d', whole = is3 && memWhole; tbl3Show = whole;
  // BPD-65 (#752, UI-A24): the read-only Whole bridge table has no sticks help line, so its ⓘ sits beside the two table buttons, where it takes
  // no height of its own. Same ids and data-fold as the Side truss line, so the same css and fold steps serve both; .hint: Compact view hides it
  const info3 = `<span class="hint mv-help" id="memHelp"${memHelpFold ? ' data-fold' : ''}><button type="button" class="mv-info" id="memHelpBtn" style="margin:0;min-width:24px;min-height:24px" aria-expanded="${memHelpOpen}" aria-controls="memNote tbl3Note" aria-label="More help on forces and member names">ⓘ</button></span>`;
  const which = `<div class="mv-tools" data-pc role="group" aria-label="Which table"${whole ? ' style="margin:0"' : ''}>${P.buttonHTML({ kind: 'chip', label: 'Side truss (2D)', act: 'mem-side', pressed: !whole })}${P.buttonHTML({ kind: 'chip', label: 'Whole bridge (3D)', act: 'mem-whole', pressed: whole })}</div>`;
  const pick = !is3 ? '' : whole ? `<div class="mv-tools">${which}${info3}</div>` : which;
  box.innerHTML = V.toolbarHTML(P, { all: memView.all, switchId: 'memAll' }) + pick
    // BPD-50 (UI-A24, UI-A19): the help line's first sentence stays; the rest sits in its own span that a short height folds behind ⓘ (memFit)
    + (whole ? '' : `<p class="hint mv-help" id="memHelp" style="margin:0 0 8px"${memHelpFold ? ' data-fold' : ''}>Sticks: use − and + to double up a member (its mirror twin changes with it).<span class="mv-more" id="memHelpMore"> Area, stiffness, tension and crushing capacity grow with the stick count. Buckling grows n× for sticks glued in a row; at 4 sticks you can pick a 2×2 bundle instead (16× one stick). ◎ marks a member for the sweep's focus list. Tap a member in the drawing to find its row.</span> <button type="button" class="mv-info" id="memHelpBtn" aria-expanded="${memHelpOpen}" aria-controls="memHelpMore memNote" aria-label="More help on sticks and forces">ⓘ</button></p>`)
    // BPD-50 (UI-A24): every fixed part (Design facts, the note) sits ABOVE the list, so the list is last and takes all the height left
    // down to the bottom-edge windows; the DOM order is the reading and Tab order, so nothing is moved by CSS alone
    + `<details class="mv-facts" style="margin:0 0 8px"${memFactsOpen ? ' open' : ''}><summary>Design facts (hand-check)</summary><dl class="kv" id="facts" style="margin:8px 0 0"></dl></details>`
    // BPD-63 (#752, UI-A24 1.5.44): the note is a hint too: on a short height it folds with the help line, behind the same ⓘ (memNoteFold). BPD-65: the Whole bridge table's own note (tbl3Note) too
    + `<p class="note" id="memNote" style="margin:0 0 8px"${memHelpFold && !memHelpOpen ? ' hidden' : ''}>Forces are under the factored design load (FS already applied), so a member is fine while its use stays under 100%. Use = |F| ÷ the smaller of Euler P<sub>cr</sub> and crushing capacity σ<sub>c</sub>A in compression, or F ÷ σ<sub>t</sub>A in tension. The course script only reports buckling; the crushing and tension checks are extra. The project rules ask you to hand-check member forces, so try a joint or two by hand before you trust this.</p>`
    + `<div id="tbl3Box" hidden><p class="hint" id="tbl3Note" style="margin:0 0 8px"${memHelpFold && !memHelpOpen ? ' hidden' : ''}></p><div class="tablewrap" id="tbl3Wrap" role="region" aria-label="Whole bridge members" style="max-height:420px;overflow:auto"><table id="tbl3"></table></div></div>`
    + `<div class="tablewrap" id="memWrap"${whole ? ' hidden' : ''}>${V.tableHTML(P, rows, { typeLabel: X.TYPE_LABEL, id: 'memTbl', lit: memPicked, all: memView.all, dir: memView.dir, edit: true, isFocus })}</div>`;
  renderTable(); renderTable3();
  // BPD-67: the shell gives a new table its look (class tt) a frame later, and its rows and header change height with it. A table that
  // had it gets it back now, so memFit measures the real rows, needs no second fit, and nothing moves the list afterwards
  for (const k of scr) if (k.tt) { const x = $(k.id).querySelector('table'); if (x) x.classList.add('tt'); }
  const sw = $('memAll'); if (sw) P.mountToggle(sw, { onChange: on => { memView.all = !!on; memViewSave(); renderMembers(); const s2 = $('memAll'); if (s2) s2.focus(); } });
  const tbl = $('memTbl');
  if (tbl && tbl.tagName === 'TABLE') memMount = P.mountTable(tbl, {
    onHover: k => highlight(k == null ? (memPicked == null ? -1 : +memPicked) : +k),
    onPick: k => { memPicked = k; highlight(k == null ? -1 : +k); },
    onCellKey: e => {   // the Sticks cell being edited (UI-S10): ← → or − + change the count, Space toggles row / 2×2
      if (e.key === 'ArrowRight' || e.key === '+' || e.key === '=') { memStep(+e.row, 1); return true; }
      if (e.key === 'ArrowLeft' || e.key === '-') { memStep(+e.row, -1); return true; }
      if (e.key === ' ') { memBundle(+e.row); return true; }
      return false;
    },
    onSort: () => { memView.dir = memView.dir === 'descending' ? 'ascending' : 'descending'; memViewSave(); renderMembers(); const b = document.querySelector('#memTbl .te-sort'); if (b) b.focus(); },
  });
  const usable = x => !!x && !x.disabled && !x.hidden && x.getClientRects().length > 0;
  const fNew = !fCtl ? null : fCtl.sel ? box.querySelector(fCtl.sel) : fCtl.id ? $(fCtl.id) : box.querySelector((fCtl.key != null ? `#memTbl tbody tr[data-key="${CSS.escape(fCtl.key)}"] ` : '') + `[data-act="${CSS.escape(fCtl.act)}"]`);
  if (memMount && editing) memMount.focusKey(editing.key, { col: editing.col, focus: true, edit: editing.edit });
  else if (usable(fNew)) fNew.focus({ preventScroll: true });
  else if (memMount && focusKey != null) memMount.focusKey(focusKey, { col: focusCol, focus: true });
  else if (fCtl && usable($('memAll'))) $('memAll').focus({ preventScroll: true });
  if (memMount && memPicked != null && rows.some(r => String(r.k) === String(memPicked))) memMount.light(memPicked);
  memFit();
  // BPD-67: only now do the new boxes have their height, so only now can they scroll as far as the old ones did (or to the new end, if
  // the list got shorter). A control inside that has focus is then kept in view, as memFit does (fitKeep)
  for (const k of scr) { const w = $(k.id); if (w && w.getClientRects().length) fitKeep(box, w, { w: k.y, l: k.x, b: box.scrollTop }); }
  // RMA-76: memFit may unfold the help line and so hide the ⓘ focus was just put back on: then the All columns switch, never <body>
  if (fCtl && fCtl.sel && fNew === document.activeElement && !usable(fNew) && usable($('memAll'))) $('memAll').focus({ preventScroll: true });
}
// As the full-screen picture (UI-A3), the table sits in the free part of the screen: clear of the top bar, the windows
// and the edge tabs floating over it (the next step stays visible, UI-A21), and it scrolls inside itself.
// BPD-50 (#698, UI-A24, UI-S6): the list is the base layer, laid out in the part of the stage the windows leave free. memFree() takes
// every window, edge tab, the top bar and the results strip on the stage (8 px clear of each, and of the stage's edges) and picks the
// clear box at least MEM_MIN_W wide (or 85 % of a narrower stage, halving down to 120 px when nothing that wide is clear) with the most room for rows (height² × width, width counted up to MEM_FULL_W, about what the
// table's columns use). With Inputs as its tab that is UI-A24's box: from the tab to
// 8 px left of the right-edge stack (View options, the PIP and their tabs), from under the top band down to 8 px above the Sweep bar.
// With Inputs open beside a wide View options it is the box between them that still reads (e.g. under View options, left of the PIP).
// Only #memWrap (or the 3D Whole bridge table) scrolls; the page never does. A short height (fewer than 3 rows) first folds the help
// line to its first sentence + ⓘ and the note with it, then closes Design facts (only if the person did not open it: TE-B-1826); if 3 rows still don't
// fit, the whole tab scrolls inside #memPanel.
const MEM_MIN_W = 480, MEM_FULL_W = 1000, MEM_EDGE_H = 0.8, MEM_EDGE_MIN = 400;
// every window, edge tab, the top bar and the results strip on the stage, each grown by 8 px (the clearance); tab: a right-edge tab; inp: the Inputs window or its tab
function memObs(W) {
  const st = document.getElementById('stage'), obs = [];
  if (st) for (const e of st.children) {
    if (getComputedStyle(e).position !== 'absolute') continue; const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
    obs.push({ l: q.left - 8, t: q.top - 8, r: q.right + 8, b: q.bottom + 8, tab: q.right >= W - 1 && q.width <= 40, inp: e.id === 'win-inputs' || e.dataset.tab === 'inputs' });
  }
  return obs;
}
function memFree(H, W, minW = Math.min(MEM_MIN_W, Math.floor(W * 0.85))) {
  const obs = memObs(W);
  const uniq = a => [...new Set(a)];
  const Ls = uniq([8, ...obs.map(o => o.r)]).filter(v => v < W - 8), Rs = uniq([W - 8, ...obs.map(o => o.l)]).filter(v => v > 8);
  const Ts = uniq([8, ...obs.map(o => o.b)]).filter(v => v < H - 8);
  // BPD-55 (#753, UI-A24): the list starts at the Inputs window or its tab. Beside a wide PIP tab the box right of the Sweep bar won by
  // 1 or 2 % and the list started mid-stage. So the best box from that edge is taken (the wider one when two tie), unless it is less
  // than MEM_EDGE_H of the best box's height, or too short for the fixed parts and 3 rows (MEM_EDGE_MIN) while the best box is taller:
  // that is Sweep settings open beside it (0.55 to 0.71 of the height; the bar alone leaves 0.89 or more)
  const edge = Math.max(0, ...obs.filter(o => o.inp).map(o => o.r));
  let best = null, side = null;
  for (const l of Ls) for (const r of Rs) {
    if (r - l < minW) continue;
    const cols = obs.filter(o => o.l < r && o.r > l);   // what stands in this column of the stage
    for (const t of Ts) {
      if (cols.some(o => o.t <= t && o.b > t)) continue;   // the top is inside something
      let b = H - 8; for (const o of cols) if (o.t >= t && o.t < b) b = o.t;   // down to the nearest thing below it in the column
      const h = b - t; if (h <= 0) continue;
      const sc = h * h * Math.min(r - l, MEM_FULL_W);   // rows count most; width counts up to what the table can use
      if (!best || sc > best.sc + 0.5) best = { l, t, r, b, sc };
      if (l === edge && (!side || sc > side.sc + 0.5 || (sc > side.sc - 0.5 && r - l > side.r - side.l))) side = { l, t, r, b, sc };
    }
  }
  const sh = side ? side.b - side.t : 0, bh = best ? best.b - best.t : 0;
  if (side && sh >= MEM_EDGE_H * bh && (sh >= MEM_EDGE_MIN || sh >= bh)) best = side;
  if (!best && minW > 120) return memFree(H, W, Math.max(120, Math.floor(minW / 2)));   // a narrow stage (phone): a narrower box
  return best ? { t: best.t, r: W - best.r, b: H - best.b, l: best.l } : { t: 8, r: 8, b: 8, l: 8 };
}
// BPD-54 (TE-B-1899, UI-A24 1.5.38, Brian D53.2 a): the table's own box at the whole width. The fixed parts stay in the free box
// (left of the right-edge stack); the table (header row and scroller) runs from the free box's left edge (the Inputs window or its
// tab) to 8 px from the stage's right edge, or 8 px left of a right-edge tab beside it. It starts 8 px under the lower of the fixed
// parts (top = where they end) and of every window over its width (View options, the view control, Drawing), and ends 8 px above
// the nearest window under it over that width (the Sweep bar, the PIP, the key). Returns the box in viewport px.
function memWide(H, W, l, top) {
  const obs = memObs(W);
  const fit = r => {
    const cols = obs.filter(o => o.l < r && o.r > l && !(o.tab && o.l >= r - 1));
    let t = top, moved = true;
    while (moved) { moved = false; for (const o of cols) if (o.t <= t && o.b > t) { t = o.b; moved = true; } }   // below what it would start inside
    let b = H - 8; for (const o of cols) if (o.t >= t && o.t < b) b = o.t;
    return { l, t, r, b };
  };
  let box = fit(W - 8);
  // a right-edge tab beside the table's rows: the table ends 8 px left of it instead of stopping above it
  const tabs = obs.filter(o => o.tab && o.t < box.b && o.b > box.t);
  if (tabs.length) box = fit(Math.min(...tabs.map(o => o.l)));
  return box;
}
// rows of the list that fit in its scroller now (header row and caption excluded)
function memRowsFit(w) {
  const tb = w.querySelector('tbody tr'); if (!tb) return Infinity;
  const head = w.querySelector('thead'), cap = w.querySelector('caption'), rh = tb.getBoundingClientRect().height || 1;
  const fixed = (head ? head.getBoundingClientRect().height : 0) + (cap ? cap.getBoundingClientRect().height : 0);
  return Math.floor((w.clientHeight - fixed + 1) / rh);
}
// BPD-63 (#752, UI-A24 1.5.44): the note above the table shows and folds with the help line. It is hidden only while that line is folded,
// its ⓘ is closed and the ⓘ is on screen to open it: Compact view hides the ⓘ, so there the note stays.
// BPD-65: in the 3D Whole bridge table the ⓘ folds and opens the note and that table's own help line (tbl3Note)
function memNoteFold() {
  const help = $('memHelp'), btn = $('memHelpBtn');
  const off = !!help && help.hasAttribute('data-fold') && !memHelpOpen && !!btn && btn.getClientRects().length > 0;
  for (const x of [$('memNote'), $('tbl3Note')]) if (x && x.hidden !== off) x.hidden = off;
}
function memFit() {
  const box = $('memPanel'); if (!box || box.hidden) return;
  const t3 = $('tbl3Box'), whole = !!t3 && !t3.hidden, w = whole ? $('tbl3Wrap') : $('memWrap'); if (!w) return;
  if (!box.closest('#fsFill')) { [box, $('memWrap'), $('tbl3Wrap'), t3].forEach(x => { if (x) ['style', 'data-fit'].forEach(a => x.removeAttribute(a)); }); if ($('tbl3Wrap')) $('tbl3Wrap').style.cssText = 'max-height:420px;overflow:auto'; return; }
  const H = innerHeight, W = innerWidth;
  const e = memFree(H, W);
  // TE-B-1833 (QA MUST #731 7758828268): the body observer runs memFit on every style / hidden / data-state change outside #memPanel
  // (a sweep, a window folding, the menus hiding on a click). (1) When nothing memFit reads has changed since its last fit (the free
  // box, the window size, the table, Design facts, the ⓘ, and the css it left on the box and the list), it writes nothing. (2) When it
  // does lay out again, it first puts the non-short box back to measure, and that clamps the scroll of #memPanel and the list: both
  // are kept across it, and focus inside #memPanel is brought back into view (fitKeep below).
  const facts0 = box.querySelector('.mv-facts');
  const obsKey = memObs(W).map(o => [o.l, o.t, o.r, o.b].map(Math.round).join(':')).join('|');   // BPD-54: the wide box reads every window
  const fitKey = () => [H, W, e.t, e.r, e.b, e.l, obsKey, whole, facts0 ? facts0.open : '', memHelpOpen, box.scrollHeight, w.scrollHeight, w.clientHeight].join();
  const last = memFit.last;
  if (last && last.w === w && box.getAttribute('data-fit') === last.bs && w.getAttribute('data-fit') === last.ws && last.k === fitKey()) return;
  const keep = { b: box.scrollTop, w: w.scrollTop, l: w.scrollLeft };
  const set = (x, css) => { if (x && x.getAttribute('data-fit') !== css) { x.setAttribute('data-fit', css); x.style.cssText = css; } };
  // the box itself is the free box less 8 px (its margin), with 8 px of padding for focus rings: so when the short-height case
  // scrolls the box, nothing it holds is ever drawn under a window or the top bar (an overflow clips at the padding box)
  const px = v => Math.max(0, Math.round(v - 8));
  // the list's scroll-padding keeps a row (or cell) that focus moves to clear of the pinned header row, and 8 px in (WCAG 2.4.11, UI-W23)
  const hd = w.querySelector('thead'), sp = `scroll-padding:${Math.ceil(hd ? hd.getBoundingClientRect().height : 0) + 8}px 8px 8px`;
  const bs = `display:flex;flex-direction:column;box-sizing:border-box;height:calc(100% - ${px(e.t) + px(e.b)}px);overflow:hidden;margin:${px(e.t)}px ${px(e.r)}px ${px(e.b)}px ${px(e.l)}px;padding:8px`, ws = `flex:1 1 auto;min-height:0;overflow:auto;${sp}`;
  memUnwiden(box);   // BPD-54: what an earlier wide fit left comes off before anything is measured
  set(box, bs); set(w, ws);
  if (t3) set(t3, whole ? 'display:flex;flex-direction:column;flex:1 1 auto;min-height:0' : '');
  // UI-A24 short height: the help line and the note fold first (one ⓘ opens both), then Design facts closes, then the tab scrolls inside #memPanel.
  // TE-B-1826: Design facts closes only for the layout's own sake, never against the person's toggle (memFactsOpen): opened by
  // the person, it stays open and a short height goes straight to step 3
  const help = $('memHelp'), facts = box.querySelector('.mv-facts');
  // measured (TE-B-1826): a click anywhere makes the shell hide its menus (infoBox, dockMenu, lookMenu), so the observer below runs
  // memFit in the next frame, before the details' own 'toggle' event; take the person's toggle here too (memFit never opens it)
  if (facts && facts.open !== memFactsOpen) memFactsOpen = facts.open;
  if (help && help.hasAttribute('data-fold')) { help.removeAttribute('data-fold'); memHelpFold = false; }
  memNoteFold();   // unfolded, to measure
  if (memRowsFit(w) < 3 && help) { help.setAttribute('data-fold', ''); memHelpFold = true; memNoteFold(); }
  if (memRowsFit(w) < 3 && facts && facts.open && !memFactsOpen) facts.open = false;
  if (memRowsFit(w) < 3) {
    const tb = w.querySelector('tbody tr'), head = w.querySelector('thead'), cap = w.querySelector('caption');
    const need = Math.ceil((head ? head.getBoundingClientRect().height : 0) + (cap ? cap.getBoundingClientRect().height : 0) + 3 * (tb ? tb.getBoundingClientRect().height : 36) + (w.offsetHeight - w.clientHeight));
    // the tab scrolls as a whole: its box ends 8 px above the bottom-edge windows too (no bottom padding to scroll rows into)
    set(box, bs.replace('overflow:hidden', 'overflow:auto;scroll-padding:8px') + `;padding-bottom:0;margin-bottom:${px(e.b) + 8}px;height:calc(100% - ${px(e.t) + px(e.b) + 8}px)`);
    set(w, `flex:0 0 auto;height:${need}px;overflow:auto;${sp}`);
    box.dataset.short = '1';
  } else delete box.dataset.short;
  memWiden(box, w, t3, whole, e, H, W, bs, px);
  fitKeep(box, w, keep);
  memFit.last = { w, bs: box.getAttribute('data-fit'), ws: w.getAttribute('data-fit'), k: fitKey() };
}
// BPD-54: lay the table out at the whole width (memWide) when that shows at least as many rows as the free box; else (a tall
// right-edge stack on a short window) the free box stays, as before 1.5.38. Never in the short-height case (the tab scrolls there).
// The box grows to the wide box's right and bottom; each fixed part keeps the free box's right edge by its own margin, and the table
// (the list, or the 3D Whole bridge box) moves down by a top margin to start under the windows over its width.
function memUnwiden(box) {
  for (const x of box.children) { if (x.style.marginRight) x.style.marginRight = ''; if (x.style.marginTop && (x.id === 'memWrap' || x.id === 'tbl3Box')) { x.style.marginTop = ''; if (x.hasAttribute('data-fit')) x.setAttribute('data-fit', x.style.cssText); } }
  delete box.dataset.wide; delete box.dataset.rows;
}
function memWiden(box, w, t3, whole, e, H, W, bs, px) {
  const tb = whole ? t3 : w, fixed = [...box.children].filter(x => x !== w && x !== t3 && !x.hidden);
  if (box.dataset.short) return;
  const n0 = memRowsFit(w), top0 = tb.getBoundingClientRect().top;
  if (n0 === Infinity) return;
  const k = memWide(H, W, e.l, Math.round(top0)), fr = W - e.r;
  if (k.r - fr < 1) return;   // no wider than the free box (nothing at the right to reach past)
  box.style.marginRight = px(W - k.r) + 'px'; box.style.marginBottom = px(H - k.b) + 'px';
  box.style.height = `calc(100% - ${px(e.t) + px(H - k.b)}px)`;
  fixed.forEach(x => { x.style.marginRight = Math.round(k.r - fr) + 'px'; });
  tb.style.marginTop = Math.max(0, Math.round(k.t - tb.getBoundingClientRect().top)) + 'px';
  const n1 = memRowsFit(w); box.dataset.rows = n0 + '/' + n1;   // rows in the free box / in the wide box, as measured (the tests read it)
  if (n1 >= n0) {
    box.dataset.wide = '1'; box.setAttribute('data-fit', box.style.cssText); if (tb.hasAttribute('data-fit')) tb.setAttribute('data-fit', tb.style.cssText); return;
  }
  box.style.cssText = bs; box.setAttribute('data-fit', bs); memUnwiden(box);   // fewer rows than the free box: the free box, as before 1.5.38
}
// TE-B-1833 (2): the scroll of #memPanel (short state) and of the list as they were before memFit laid out again (the browser clamps
// what no longer fits), then the focused element inside #memPanel back into view: in the list first, under its pinned header
// (scroll-padding), then in #memPanel. Only these two scroll; the page never does (no scrollIntoView, which scrolls every ancestor).
function fitKeep(box, w, keep) {
  w.scrollTop = keep.w; w.scrollLeft = keep.l; if (box.dataset.short) box.scrollTop = keep.b;
  const a = document.activeElement; if (!a || a === box || !box.contains(a)) return;
  const cs = getComputedStyle(a), ring = Math.max(0, (parseFloat(cs.outlineWidth) || 0) + (parseFloat(cs.outlineOffset) || 0));
  const near = (c, x) => {   // scroll c the least that shows the focused element (its ring included) inside c's scroll-padding
    const s = getComputedStyle(c), q = c.getBoundingClientRect(), r = a.getBoundingClientRect();
    const pad = k => parseFloat(s['scrollPadding' + k]) || 0;
    if (x) {
      const l = q.left + c.clientLeft + pad('Left'), rr = q.left + c.clientLeft + c.clientWidth - pad('Right');
      if (r.left - ring < l) c.scrollLeft -= l - (r.left - ring); else if (r.right + ring > rr) c.scrollLeft += Math.min(r.right + ring - rr, r.left - ring - l);
    }
    const t = q.top + c.clientTop + pad('Top'), b = q.top + c.clientTop + c.clientHeight - pad('Bottom');
    if (r.top - ring < t) c.scrollTop -= t - (r.top - ring); else if (r.bottom + ring > b) c.scrollTop += Math.min(r.bottom + ring - b, r.top - ring - t);
  };
  // BPD-67 (TE-B-2101): the list's box itself needs no such help; a control in the pinned header is in view at any height, so only sideways
  if (a !== w && w.contains(a)) { const y0 = w.scrollTop; near(w, true); if (a.closest('thead')) w.scrollTop = y0; }
  if (box.dataset.short) near(box, false);
}
window.addEventListener('resize', () => { clearTimeout(memFit.t); memFit.t = setTimeout(memFit, 120); });
// a window opened, folded or moved changes the free part of the screen
new MutationObserver(recs => { const box = $('memPanel'); if (!box || box.hidden || recs.every(x => box.contains(x.target))) return; cancelAnimationFrame(memFit.f); memFit.f = requestAnimationFrame(memFit); })
  .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-state', 'style', 'hidden'] });
// TE-B-1826: the person opens or closes Design facts (a click or Enter on its summary). A 'toggle' that matches memFactsOpen is
// the page's own (the markup drawn open, or memFit closing it while memFactsOpen is false); any other is the person's. Fit again
// at once: closing gives the room back to the list, opening on a short height makes the tab scroll (step 3).
$('memPanel').addEventListener('toggle', ev => {
  const f = ev.target; if (!f.classList || !f.classList.contains('mv-facts') || f.open === memFactsOpen) return;
  memFactsOpen = f.open; memFit();
}, true);
$('memPanel').addEventListener('click', ev => {
  const hb = ev.target.closest('#memHelpBtn');   // BPD-50: the folded help line's ⓘ (not a data-act key: it changes no design)
  if (hb) { memHelpOpen = !memHelpOpen; hb.setAttribute('aria-expanded', String(memHelpOpen)); memFit(); return; }
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const row = b.closest('tr'), k = row ? +row.dataset.key : null;
  if (b.dataset.act === 'mem-less') memStep(k, -1);
  else if (b.dataset.act === 'mem-more') memStep(k, 1);
  else if (b.dataset.act === 'mem-bundle') memBundle(k);
  else if (b.dataset.act === 'mem-focus') memFocusToggle(k);
  else if (b.dataset.act === 'mem-reset') memResetSticks();
  else if (b.dataset.act === 'mem-whole' || b.dataset.act === 'mem-side') { memWhole = b.dataset.act === 'mem-whole'; renderMembers(); const nb = document.querySelector(`#memPanel [data-act="${b.dataset.act}"]`); if (nb) nb.focus(); }
  else if (b.dataset.act === 'members-copy') copy(S.anaMode === '3d' && memWhole ? csv3Text() : csvText(), 'Copied the table as CSV.');
  else if (b.dataset.act === 'members-csv') S.anaMode === '3d' && memWhole ? saveFile(fileBase() + '_members_3d.csv', csv3Text()) : saveFile(fileBase() + '_members.csv', csvText());
});
