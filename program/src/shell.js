// balsaPixel 1.0 shell (Full-Screen UI Spec): the theme setup (#108) and step 1, the windows and the top bar.
// Its own <script> after app.js. It reaches the app only through window.TrussApp (state, res, rows, fsEl, hooks, save, toast, escH, topOn, redraw).
// ?layout=classic keeps the v61 page (the UI tests that predate the shell use it).
(function () {
'use strict';
const A = window.TrussApp; if (!A) return;
const S = A.state, $ = id => document.getElementById(id), { save, toast, escH } = A;
const SH_CLASSIC = /(^|[?&])layout=classic(&|$)/.test(location.search.slice(1)) || S.layout === 'classic';
window.SHELL_ON = !SH_CLASSIC;
if (!SH_CLASSIC) {
  // ---------- built-in themes (build.py fills THEME_PACK from themes/index.json) ----------
  const THEME_PACK = /*THEMES*/{ files: {}, list: [] };
  const THEME_LIST = [{ id: 'wireframe', name: 'Wireframe' }, { id: 'og', name: 'OG (v61)' }].concat(THEME_PACK.list.filter(t => t.css && THEME_PACK.files[t.css]));
  // The default theme (Brian 75a, TE-B-757): a new visitor opens in Notebook + Calculator, the balsaPixel look (photo wood; generated wood
  // and the Calculator screen stay choices in the list). A saved choice still wins; OG stays locked until earned (UI-T6). Every fall-back
  // (a saved 'file' pick with no file, a locked 'og', an unknown id) lands here too. Wireframe is the base built into shell.css, so it is
  // the default only if the pack somehow lacks the Notebook theme.
  const DEFAULT_THEME = THEME_LIST.some(t => t.id === 'notebook-calc') ? 'notebook-calc' : 'wireframe';
  // ---------- THE TABLE (TE-B-364): what this tool puts in the shell, as data ----------
  // Places, windows, their default states, the icons and the edge-tab arrows. A new window, icon or tab icon is a row
  // here, not a new literal further down (the code below only reads it). Later this is the tool's half of the
  // shell / tool seam (TE-B-358): a second tool would hand the shell its own table.
  // the PIP's title is what it shows (UI-W7, 1.5.40): paintPip() keeps pipTitle in step; until it first paints, 'the small view'. No word on
  // screen, in a name or in a hint says 'PIP': that word is for the spec, the code and the issues only. Its words are in strings.js ('pip.*').
  let pipTitle = '';
  const pipT_ = (k, m) => String(window.TrussStrings.t(k)).replace(/\{([a-z]+)\}/g, (a, n) => (m && n in m ? String(m[n]) : a));
  const TABLE = {
    places: ['truss', 'analysis'],
    // id: where it lives, its title (a function, since Drawing is 'Chart key' in Analysis), its glyph, its width in W,
    // and movable (UI-W20): true only for a window you can drag; today none is, so none shows the ⋮⋮ grip. Flip it here when one moves.
    windows: {
      inputs: { home: 'left', title: () => 'Inputs', glyph: '✎', w: 400, movable: false },
      view: { home: 'top', title: () => 'View options', glyph: '◐', movable: false },
      drawing: { home: 'right', title: () => place() === 'truss' ? 'Drawing' : 'Chart key', glyph: '▤', w: 340, movable: false },
      sweep: { home: 'bottom', title: () => 'Sweep', glyph: '▶', w: 640, movable: false },
      results: { home: 'res', title: () => 'Results', glyph: 'Σ', w: 540, movable: false },
      // UIE-18 (#619 part 1; UI-W7, UI-W15, UI-W20): the PIP, the other screen live, in the bottom-right 360 x 240 reserve. It moves (⋮⋮ grip),
      // and its tab (◂ ⧉ and what it shows) is on screen in every state once the PIP has first opened (UI-H9). w x h is the reserve; the window itself is the reserve less its tab and ⓘ (layout)
      pip: { home: 'right', title: () => pipTitle || pipT_('pip.name.small'), glyph: '⧉', w: 360, h: 240, movable: true },
    },
    // each place's window states (W words, I icons, T edge tab); a phone (under 700 px) starts with the picture
    states: { truss: { inputs: 'W', view: 'W', drawing: 'I', sweep: 'W', results: 'T', pip: 'W' }, analysis: { inputs: 'T', view: 'W', drawing: 'W', sweep: 'W', results: 'T', pip: 'W' } },
    phoneStates: { truss: { inputs: 'T', view: 'I', drawing: 'T', sweep: 'I', results: 'T', pip: 'T' }, analysis: { inputs: 'T', view: 'I', drawing: 'T', sweep: 'I', results: 'T', pip: 'T' } },
    // windows built from the window piece (#356), with the arrow their edge tab shows (UI-W4 ▸ INPUTS, UI-W5 ◂ DRAWING)
    pieceArrows: { drawing: '◂ ', inputs: '▸ ' },
    // the Drawing window's toggles: checkbox id -> [icon, label] (UI-W5)
    viewIcons: { showDims: ['✎', 'Input labels'], resOnDraw: ['Σ', 'Results on the drawing'], showForces: ['F', 'Member forces'], d3ShowPlan: ['⊞', 'Plan view (3D)'], d3ShowSec: ['⊡', 'End view (3D)'],
      showGhosts: ['◌', 'Sweep ranges'], showIds: ['#', 'Node numbers'], showElems: ['№', 'Member numbers'], showDef: ['∿', 'Deformed shape'] },
    // Analysis tabs (#trackTabs data-t) -> icon in View options' I state
    tabIcons: { trade: '⋰', hist: '☰', curve: '⌒', mem: '▤' },
    sweepIcons: [{ ic: 'run', g: '▶', label: 'Run the sweep' }, { ic: 'grow', g: '⋯', label: 'Show the sweep' }],
  };
  const PLACES = TABLE.places, STATES = ['W', 'I', 'T'];
  const DEF = { place: PLACES[0], bar: 'W', hist: [], theme: DEFAULT_THEME, w: TABLE.states };
  const sh0 = S.shell && typeof S.shell === 'object' ? S.shell : {};
  if (!sh0.w && innerWidth < 700) { DEF.w = TABLE.phoneStates; DEF.bar = 'I'; }   // a phone starts with the picture
  // UI-W15 (#470): on a stage under 1100 px the side windows' default home is icons, so Inputs starts as icons there too
  // (Drawing already does). Only the defaults change: a saved layout (the person's own) wins, and a resize never moves a window.
  // BPD-19 (TE-B-701): the same in Analysis, where the right-edge window (Chart key) opened in words; Analysis' Inputs is already a tab.
  // UIE-18: there the PIP also starts as its tab (UI-W7), so the sweep bar keeps its room
  else if (!sh0.w && innerWidth < 1100) { DEF.w = JSON.parse(JSON.stringify(TABLE.states)); DEF.w.truss.inputs = 'I'; DEF.w.analysis.drawing = 'I'; DEF.w.truss.pip = 'T'; DEF.w.analysis.pip = 'T'; }
  S.shell = { place: PLACES.includes(sh0.place) ? sh0.place : DEF.place, bar: STATES.includes(sh0.bar) ? sh0.bar : DEF.bar,
    hist: Array.isArray(sh0.hist) ? sh0.hist.filter(p => PLACES.includes(p)).slice(-20) : [], theme: typeof sh0.theme === 'string' ? sh0.theme : DEF.theme, w: {},
    // UI-H9: the PIP's first times used in this browser: 0 none yet (no PIP, no tab), 1 the first time in Analysis, 2 the first return to
    // Truss too. A layout with a PIP state saved before 1.5.40 (no pip1) counts as past both
    pip1: [0, 1, 2].includes(sh0.pip1) ? sh0.pip1 : PLACES.some(p => sh0.w && sh0.w[p] && STATES.includes(sh0.w[p].pip)) ? 2 : 0,
    unlocks: window.TrussUnlocks ? window.TrussUnlocks.fresh() : null };
  // ---------- OG unlock (UI-T6, #162, #221): TrussUnlocks (src/unlocks.js) keeps the rule; the shell keeps the state in S.shell.unlocks ----------
  const UNL = window.TrussUnlocks || null;
  if (UNL) S.shell.unlocks = UNL.note(sh0.unlocks, 'none', 0);   // a clean copy of the saved state, or fresh() if it's damaged
  // This visit's use time stays in memory (useMs) and folds into S.shell.unlocks only in whole 5-minute blocks, at the unlock,
  // after a sweep and on pagehide: a quiet page then writes nothing to storage by itself (the gallery's UI-G4 guard).
  let useMs = 0, lastTick = null;
  const unlockState = () => { const u = UNL.note(S.shell.unlocks, 'none', 0); u.usedMs += useMs; return u; };
  const ogUnlocked = () => !UNL || UNL.unlocked(unlockState()).og;
  PLACES.forEach(p => { S.shell.w[p] = {}; Object.keys(DEF.w[p]).forEach(k => { const v = sh0.w && sh0.w[p] && sh0.w[p][k]; S.shell.w[p][k] = STATES.includes(v) ? v : k === 'pip' && sh0.w && innerWidth < 1100 ? 'T' : DEF.w[p][k]; }); });
  // (a layout saved before UIE-18 has no PIP state: the PIP opens as on a first visit at this stage width)
  S.wide = false; S.inputsFirst = false;   // the v61 view switch has no meaning here

  // ---------- the stage: everything on the page goes inside #stage[data-theme] ----------
  const stage = document.createElement('div'); stage.id = 'stage';
  while (document.body.firstChild) stage.appendChild(document.body.firstChild);
  document.body.appendChild(stage); document.body.classList.add('shell');
  const themeStyle = document.createElement('style'); themeStyle.id = 'themeCss'; document.head.appendChild(themeStyle);
  // the shared screen pieces (#354, docs/pieces.md): their CSS reaches only what they built (data-pc), so the rest of the shell is unchanged
  const PC = window.TrussPieces; PC.install(document);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  // references taken before anything moves
  const R = { pane: $('inputsPane'), drawopts: $('showDims').closest('.drawopts'), legend: $('drawWrap').parentElement.querySelector('.legend'),
    sweepBd: $('s-sweep').querySelector('.bd'), sweepBtns: $('sweepBtns'), sweepCount: $('sweepCount'),
    stats: $('stats'), msgs: $('msgs') };

  // ---------- the top bar ----------
  const SWP = { t2: '<svg width="84" height="36" viewBox="0 0 84 36" aria-hidden="true" style="display:block;flex:none"><rect x="1" y="4" width="82" height="28" rx="14" style="fill:var(--te-surface-2);stroke:var(--te-ctl-line)"/><rect x="3" y="6" width="40" height="24" rx="12" style="fill:var(--te-strong)"/><path d="M10 25H34M13 14H31M10 25L13 14L18 25L22 14L26 25L31 14L34 25" style="stroke:var(--te-on-strong)" stroke-width="1.3" fill="none" stroke-linejoin="round"/><g stroke="#9aa3ac" stroke-width="1.1" fill="none" stroke-linejoin="round"><path d="M51 26H68M54 17H68M51 26L54 17L59 26L62 17L68 26"/><path d="M56 22H73M59 13H73M68 17L73 13M68 26L73 22M54 17L59 13M73 13V22" opacity=".75"/></g></svg>',
    t3: '<svg width="84" height="36" viewBox="0 0 84 36" aria-hidden="true" style="display:block;flex:none"><rect x="1" y="4" width="82" height="28" rx="14" style="fill:var(--te-surface-2);stroke:var(--te-ctl-line)"/><path d="M13 25H37M16 14H34M13 25L16 14L21 25L25 14L29 25L34 14L37 25" stroke="#9aa3ac" stroke-width="1.3" fill="none" stroke-linejoin="round"/><rect x="41" y="6" width="40" height="24" rx="12" style="fill:var(--te-strong)"/><g style="stroke:var(--te-on-strong)" stroke-width="1.1" fill="none" stroke-linejoin="round"><path d="M48 26H65M51 17H65M48 26L51 17L56 26L59 17L65 26"/><path d="M53 22H70M56 13H70M65 17L70 13M65 26L70 22M51 17L56 13M70 13V22" opacity=".75"/></g></svg>',
    a2: '<svg width="84" height="36" viewBox="0 0 84 36" aria-hidden="true" style="display:block;flex:none"><rect x="1" y="4" width="82" height="28" rx="14" style="fill:var(--te-surface-2);stroke:var(--te-ctl-line)"/><rect x="3" y="6" width="40" height="24" rx="12" style="fill:var(--te-strong)"/><path d="M12 10V26H34" style="stroke:var(--te-on-strong)" stroke-width="1.3" fill="none"/><g style="fill:var(--te-on-strong)"><circle cx="17" cy="22" r="1.7"/><circle cx="21" cy="19" r="1.7"/><circle cx="25" cy="20" r="1.7"/><circle cx="28" cy="15" r="1.7"/><circle cx="31" cy="13" r="1.7"/></g><path d="M62 21V9M62 21L75 26M62 21L51 27" stroke="#9aa3ac" stroke-width="1.2" fill="none"/><g fill="#9aa3ac"><circle cx="66" cy="16" r="2.1"/><circle cx="70" cy="20" r="1.8"/><circle cx="58" cy="18" r="1.4"/><circle cx="64" cy="12" r="1.2"/><circle cx="56" cy="23" r="1.6"/></g></svg>',
    a3: '<svg width="84" height="36" viewBox="0 0 84 36" aria-hidden="true" style="display:block;flex:none"><rect x="1" y="4" width="82" height="28" rx="14" style="fill:var(--te-surface-2);stroke:var(--te-ctl-line)"/><path d="M15 10V26H37" stroke="#9aa3ac" stroke-width="1.3" fill="none"/><g fill="#9aa3ac"><circle cx="20" cy="22" r="1.7"/><circle cx="24" cy="19" r="1.7"/><circle cx="28" cy="20" r="1.7"/><circle cx="31" cy="15" r="1.7"/><circle cx="34" cy="13" r="1.7"/></g><rect x="41" y="6" width="40" height="24" rx="12" style="fill:var(--te-strong)"/><path d="M59 21V9M59 21L72 26M59 21L48 27" style="stroke:var(--te-on-strong)" stroke-width="1.2" fill="none"/><g style="fill:var(--te-on-strong)"><circle cx="63" cy="16" r="2.1"/><circle cx="67" cy="20" r="1.8"/><circle cx="55" cy="18" r="1.4"/><circle cx="61" cy="12" r="1.2"/><circle cx="53" cy="23" r="1.6"/></g></svg>' };
  const TABNAME = { trade: 'Trade-off', c3: 'Trade-off 3D', hist: 'History', curve: 'Wood curve' };
  const nav = el('nav', 'nav'); nav.setAttribute('aria-label', 'Main'); nav.id = 'shellNav';
  const menuBtn = $('dockBtn'); menuBtn.className = 'nb r'; menuBtn.setAttribute('aria-label', 'Menu'); menuBtn.title = 'Menu: files, export, sweep, look and controls, help';
  const backBtn = el('button', 'nb r', '←'); backBtn.type = 'button'; backBtn.id = 'navBack'; backBtn.setAttribute('aria-label', 'Back'); backBtn.title = 'Back to where you were';
  const vpT = el('div', 'vp'), vpA = el('div', 'vp');
  const growBar = el('button', 'nb r sm', '›'), foldBar = el('button', 'nb r sm', '‹'); growBar.type = foldBar.type = 'button'; growBar.id = 'navGrow'; foldBar.id = 'navFold';
  nav.append(menuBtn, backBtn, vpT, vpA, growBar, foldBar);
  // the top bar's tab state (UI-W1 '☰ + › Truss · 2D'): one edge tab on the stage's top edge (ART-K8, UI-W15 28 px) with ☰ first,
  // so ☰ is always visible (UI-A5). ☰ moves into the tab only in that state; in the W and I states it stays first in #shellNav.
  const barTabBox = el('div', 'tabE t'); barTabBox.id = 'navTabBox'; barTabBox.setAttribute('role', 'group'); barTabBox.setAttribute('aria-label', 'Top bar (folded)');
  const barTab = el('button', 'tablab'); barTab.type = 'button'; barTab.id = 'navTab'; barTabBox.appendChild(barTab);
  const card = el('button', 'res s-pan'); card.type = 'button'; card.id = 'resCard'; card.setAttribute('aria-expanded', 'false'); card.title = 'Results: click for the full list';
  const dockMenu = $('dockMenu'); dockMenu.classList.add('drawer', 'sheet');
  document.querySelectorAll('.modalcard').forEach(c => c.classList.add('sheet'));
  stage.append(nav, barTabBox, card, dockMenu);

  const place = () => S.shell.place;
  const sw = (which, d) => `<span class="swb">${SWP[which + (d === '3d' || d === 'c3' ? '3' : '2')]}<button type="button" style="left:0" data-sw="${which}:2" aria-label="${which === 't' ? 'Truss' : 'Analysis'} in 2D" aria-pressed="${!(d === '3d' || d === 'c3')}" title="${which === 't' ? 'Truss' : 'Analysis'} in 2D"></button><button type="button" style="right:0" data-sw="${which}:3" aria-label="${which === 't' ? 'Truss' : 'Analysis'} in 3D" aria-pressed="${d === '3d' || d === 'c3'}" title="${which === 't' ? 'Truss' : 'Analysis'} in 3D"></button></span>`;
  function passCount() { try { let n = 0; for (const r of A.rows) if (r.passes) n++; return n; } catch (e) { return 0; } }
  function paintNav() {
    const P = place(), st = S.shell.bar, words = st === 'W', tOn = P === 'truss';
    nav.hidden = st === 'T'; barTabBox.hidden = st !== 'T';
    if (st === 'T') { if (menuBtn.parentNode !== barTabBox) barTabBox.prepend(menuBtn); }
    else if (menuBtn.parentNode !== nav) nav.prepend(menuBtn);
    vpT.className = 'vp ' + (tOn ? 'on' : 'off'); vpA.className = 'vp ' + (tOn ? 'off' : 'on');
    vpT.innerHTML = (words ? `<button type="button" class="lab" data-go="truss" aria-pressed="${tOn}">Truss</button>` : '') + sw('t', S.anaMode);
    const n = passCount();
    vpA.innerHTML = (words ? `<button type="button" class="lab" data-go="analysis" aria-pressed="${!tOn}">Analysis${n ? ` <span class="badge" title="designs that pass in the sweep">${n.toLocaleString()}</span>` : ''}</button>` : '') + sw('a', S.tab === 'c3' ? 'c3' : 'trade')
      + (words ? `<button type="button" class="lab" data-go="analysis" id="navLast" title="The analysis tab you were on">${TABNAME[S.tab] || ''}</button>` : '');
    backBtn.disabled = !S.shell.hist.length;
    growBar.hidden = st === 'W'; foldBar.setAttribute('aria-label', st === 'W' ? 'Shrink the top bar to icons' : 'Shrink the top bar to a tab');
    growBar.setAttribute('aria-label', 'Grow the top bar to words and icons');
    barTab.textContent = `› ${P === 'truss' ? 'Truss' : 'Analysis'} · ${(P === 'truss' ? S.anaMode === '3d' : S.tab === 'c3') ? '3D' : '2D'}`;
    barTab.setAttribute('aria-label', 'Show the top bar');
    tagAll(); layoutSoon();
  }
  nav.addEventListener('click', ev => {
    const g = ev.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    const s = ev.target.closest('[data-sw]'); if (s) {
      const [w, d] = s.dataset.sw.split(':');
      if (w === 't') { const b = $('anaSwitch').querySelector(`[data-ana="${d}d"]`); if (b && S.anaMode !== d + 'd') b.click(); go('truss'); }
      else { const b = $('chartDimDock').querySelector(`[data-cd="${d === '3' ? 'c3' : 'trade'}"]`); go('analysis'); if (b) b.click(); }
      paintNav(); return;
    }
  });
  backBtn.addEventListener('click', () => { const p = S.shell.hist.pop(); if (p) go(p, true); });
  foldBar.addEventListener('click', () => { S.shell.bar = S.shell.bar === 'W' ? 'I' : 'T'; save(); paintNav(); });
  growBar.addEventListener('click', () => { S.shell.bar = 'W'; save(); paintNav(); });
  barTab.addEventListener('click', () => { S.shell.bar = 'I'; save(); paintNav(); });

  // ---------- results card (top centre) ----------
  function paintCard() {
    const res = A.res; if (!res) return;
    const need = (S.load.mBook1 + S.load.mBook2) * S.mat.FS, s = res.stable;
    const tag = S.anaMode === '3d' ? ' <span class="badge">3D</span>' : '';
    const nr = A.noResult;   // UI-I10: a value or the shape breaks the limits table: No result with the note's first line, no kg, no PASS
    // pill first, the summary cut to the normal card's width with an ellipsis (UI-I10, UI-W2, UI-W19: the card never grows past the
    // stage); the full line is the card's accessible name and is in the ▾ Results window (#522, UI Designer and QA MUST, TE-B-625/628)
    if (nr) { card.innerHTML = `<span class="pill"><span aria-hidden="true">⟂</span> No result</span><span class="nrsum">${A.escH(nr.summary)}</span>${tag} <span aria-hidden="true">▾</span>`; card.setAttribute('aria-label', 'No result. ' + nr.summary); tagAll(); layoutSoon(); return; }
    card.removeAttribute('aria-label');
    card.innerHTML = s
      ? `<span>Σ ${res.wood.toFixed(0)} mm · <span class="${res.capKg >= need - 1e-9 ? '' : 'bad'}">${res.capKg.toFixed(1)} ${res.capKg >= need - 1e-9 ? '≥' : '<'} ${need.toFixed(1)} kg</span> · <span class="${res.deflOK ? '' : 'bad'}">${res.midDefl.toFixed(3)} ${res.deflOK ? '≤' : '>'} ${S.opts.deflLimit} mm</span></span><span class="pill ${res.passes ? 'ok' : 'bad'}">${res.passes ? '✓ PASSES' : '✕ FAILS'}</span>${tag} <span aria-hidden="true">▾</span>`
      : `<span>no capacity: the truss is a mechanism</span><span class="pill bad">✕ UNSTABLE</span>${tag} <span aria-hidden="true">▾</span>`;
    tagAll(); layoutSoon();
  }
  card.addEventListener('click', () => { setState('results', S.shell.w[place()].results === 'W' ? 'T' : 'W'); });
  const H = A.hooks, keyCore = H.renderKey, sweepCore = H.renderSweep, fsCore = H.setFs;
  let togReady = false;   // the drawing toggles (below) follow every render once they exist
  H.renderKey = () => { keyCore(); paintCard(); if (togReady) paintToggles(); if (typeof pipSoon === 'function') pipSoon(); };
  H.renderSweep = () => { const r = sweepCore(); paintNav(); return r; };

  // ---------- windows: W (words and icons) → I (icons) → T (an edge tab) ----------
  const WIN = TABLE.windows, VIEW_ICONS = TABLE.viewIcons;   // the table above
  const wins = {}, tabs = {};
  // windows built from the window piece (#356): the piece runs their three states, edge tab and peek (mountWindow below);
  // the shell keeps each place's states (UI-A9) and their homes. The value is the arrow their tab shows (UI-W4 ▸ INPUTS, UI-W5 ◂ DRAWING).
  const PIECE = TABLE.pieceArrows;
  Object.entries(WIN).forEach(([id, w]) => {
    if (PIECE[id] != null) {
      const st = S.shell.w[place()][id];
      stage.insertAdjacentHTML('beforeend', PC.windowHTML({ id, title: w.title(), home: w.home, state: st, movable: w.movable === true }) + PC.edgeTabHTML({ id, title: w.title(), home: w.home, state: st }));
      wins[id] = $('win-' + id); tabs[id] = stage.querySelector(`.tabE[data-tab="${id}"]`); return;
    }
    const s = el('section', 's-pan'); s.dataset.win = id; s.dataset.home = w.home; s.setAttribute('aria-label', w.title()); s.id = 'win-' + id; if (w.movable === true) s.dataset.movable = '';
    s.innerHTML = `<div class="s-ph">${w.movable === true ? '<span class="grip" aria-hidden="true">⋮⋮</span>' : ''}<span class="wt"></span><span class="stp"><button type="button" class="s-ic sm" data-step="shrink"></button><button type="button" class="s-ic sm" data-step="grow"></button></span></div>`
      + (id === 'sweep' ? '<div class="s-sum"></div>' : '') + '<div class="s-bd"></div><div class="s-icons" role="toolbar"></div>';
    stage.appendChild(s); wins[id] = s;
    if (w.home !== 'res') { const t = el('button', 'tabE ' + ({ left: 'l', right: 'r', bottom: 'b', top: 't' })[w.home]); t.type = 'button'; t.dataset.tab = id; stage.appendChild(t); tabs[id] = t; }
  });
  const order = ['T', 'I', 'W'];
  // the Drawing window's states, tab and peek come from the piece; the shell keeps each place's state (UI-A9) and the layout
  // UI-W15: a window is up to its width, then its content scrolls inside it. The Drawing window's body is a one-column grid, so
  // cap that column at the window's width (minmax(0, 1fr)); the wide member table then scrolls sideways in its own box.
  wins.drawing.querySelector('.s-bd').style.gridTemplateColumns = 'minmax(0, 1fr)';
  // ---------- the PIP (UIE-18, #619 part 1; UI-W7, UI-H5, UI-W16, UI-W20, UI-K1) ----------
  // The other screen, live: on Truss it shows the Analysis chart's current design, on Analysis the Truss drawing; both are the loaded
  // design, drawn small through the app's one drawing code (TrussApp.drawInto -> renderDrawing(target, design, { plain: true }), UI-H5),
  // which gives the PIP its own viewBox and never moves the main view. Numbers only, no words (UI-W7): Σ mm and kg under the drawing.
  // Words state: the drawing at a constant height (UI-H8), whatever it shows; icons state: the numbers and ⧉; tab: ◂ ⧉ ‹what it shows›. The
  // tab is on screen in every state (UI-W7) once the PIP has first opened (UI-H9): it shows the PIP, or folds it back to the tab. Nothing in the window is a control but the tab, the
  // state keys, the ⋮⋮ grip (UI-W20: a drag moves the window; in memory only, like a peek, so nothing new is saved), and UIE-24's ▾ picker,
  // ⛶ (Analysis only) and the picture as one swap stop (Truss only), below.
  // Layer order, set once in shell.css (--te-z-*): stage < scene < PIP < windows < dialogs.
  const PIP = wins.pip, pipTab = tabs.pip;
  PIP.querySelector('.s-bd').innerHTML = '<svg class="te-pip-draw" id="pipDraw" role="img" preserveAspectRatio="xMidYMid meet"></svg><canvas class="te-pip-chart" id="pipChart" hidden></canvas><div class="te-pip-tape" id="pipTape" hidden></div><div class="te-pip-num" id="pipNum"></div>';
  { const n = el('div', 'te-pip-num te-pip-inum'); n.id = 'pipINum'; PIP.appendChild(n); }
  let pipAt = null;   // { x, y }: where the grip put the window (viewport px), or null at home
  let pipFreeBox = null;   // { l, t, r, b }: the PIP's home box while it is open, for Home's free area (UI-D7), or null
  let pipT = 0;
  // UIE-19 (#619 part 2a; UI-H1, UI-A10, UI-A11, UI-H5): the PIP is the one listener on the preview channel (TrussPreview, src/preview.js).
  // 'preview' with a { tr, res, S } snapshot -> the PIP draws THAT design, dashed and taped on, with NOT LOADED (in the tape's words, which
  // a screen reader reads, and in the drawing's name); its numbers are the preview's. 'clear' or 'load' -> back to the live other screen.
  // A preview without tr, res and S is ignored (the PIP can't draw a params-only design). A preview reads the snapshot only: the main
  // view, S, the history and storage are untouched (UI-A10, UI-A11), and the PIP keeps its size and place (UI-H8).
  let pipPrev = null;   // the snapshot the PIP previews, or null: the live other screen
  const drawable = d => !!d && typeof d === 'object' && !!d.tr && Array.isArray(d.tr.nodes) && !!d.res && typeof d.res === 'object' && !!d.S && typeof d.S === 'object';
  // UIE-24 part 2 (UI-H6; the Architecture Lead on #751): a dot in a PIP chart previews in the MAIN view, through this same listener (the
  // channel keeps exactly two on(): this one and the app's load listener). A preview from the sender 'pip' doesn't replace the PIP's picture
  // (it shows a chart): it is drawn dashed, taped and NOT LOADED into the PIP's own overlay <svg> laid over the main view, through
  // TrussApp.drawInto. Never #draw, never S, tr or res, nothing saved, no focus move (UI-A10, UI-A11). A 'clear', a 'load' or a preview
  // from another sender takes the overlay away; a stale draw is dropped by msg.version. A 'pip' load goes to the app's load listener.
  let pipOverV = 0;
  if (window.TrussPreview) window.TrussPreview.on(msg => {
    if (msg.kind === 'preview' && msg.from === 'pip') { if (!drawable(msg.design)) return; pipOverV = msg.version; pipOver(msg.design, msg.version); return; }
    pipOver(null);
    if (msg.kind === 'preview') { if (!drawable(msg.design)) return; pipPrev = msg.design; }
    else pipPrev = null;   // 'clear' and 'load' both end the preview
    pipSoon();
  });
  const over = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  over.setAttribute('class', 'te-pip-over'); over.id = 'pipOver'; over.setAttribute('role', 'img'); over.setAttribute('aria-hidden', 'true');
  over.setAttribute('preserveAspectRatio', 'xMidYMid meet'); over.style.display = 'none';
  const overTape = el('div', 'te-pip-tape te-pip-overtape'); overTape.id = 'pipOverTape'; overTape.textContent = 'NOT LOADED'; overTape.hidden = true;
  stage.appendChild(over); stage.appendChild(overTape);
  function pipOver(design, v) {
    if (!design) { if (over.style.display !== 'none') { over.style.display = 'none'; over.textContent = ''; overTape.hidden = true; } return; }
    if (v !== pipOverV) return;   // a newer message came first
    const m = $('draw'), r = m && m.getClientRects().length ? m.getBoundingClientRect() : stage.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    Object.assign(over.style, { display: 'block', left: (r.left - sr.left) + 'px', top: (r.top - sr.top) + 'px', width: r.width + 'px', height: r.height + 'px' });
    try { A.drawInto(over, { plain: true }, design); } catch (e) { pipOver(null); return; }
    overTape.hidden = false; pipTapePlace(r, sr);
  }
  // #751 MUSTs (UI Designer UI-A11, Graphics ART-C1, at 4a01299): the NOT LOADED tape must be seen, so it goes in the first free place over
  // the main drawing, top rows first, left to right: where no window, edge tab, the PIP or a control is on top (UI-W16). It never goes over
  // a window instead (that would cover its controls). The tape takes no pointer, so elementFromPoint sees what is under it.
  function pipTapePlace(r, sr) {
    const m = $('draw'), tw = overTape.offsetWidth + 8, th = overTape.offsetHeight + 8, put = (x, y) => Object.assign(overTape.style, { left: (x - sr.left) + 'px', top: (y - sr.top) + 'px' });
    const free = (x, y) => [[0, 0], [tw, 0], [0, th], [tw, th], [tw / 2, th / 2]].every(([dx, dy]) => {
      const e = document.elementFromPoint(x - 4 + dx, y - 4 + dy); return !!e && (e === stage || e === over || (m && m.contains(e)) || e === document.body); });
    const xs = [], ys = [], nx = 6, ny = 6;
    for (let i = 0; i <= ny; i++) ys.push(r.top + 12 + (r.height - th - 24) * i / ny);
    for (let i = 0; i <= nx; i++) xs.push(r.left + 12 + (r.width - tw - 24) * i / nx);
    for (const y of ys) for (const x of xs) if (free(x, y)) { put(x, y); overTape.dataset.at = 'free'; return; }
    put(r.left + 12, r.top + 12); overTape.dataset.at = 'corner';   // nowhere is free: the old corner
  }
  function pipNumbers(live) {
    if (pipPrev && !live) { const r = pipPrev.res; return r.stable && isFinite(r.wood) && isFinite(r.capKg) ? `Σ ${(+r.wood).toFixed(0)} mm · ${(+r.capKg).toFixed(1)} kg` : '✕'; }
    const r = A.res; if (A.noResult) return '⟂';
    return r && r.stable ? `Σ ${r.wood.toFixed(0)} mm · ${r.capKg.toFixed(1)} kg` : '✕';
  }
  let pipHit = null;   // the PIP chart's hit(x, y) from TrussApp.chartInto, or null when the PIP shows the bridge
  // the chart the PIP paints: the curve when the curve is what it shows (part 2b), else the Trade-off chart in the dimension S.tradeDim says
  const pipChartTab = () => pipWhat() === 'curve' ? 'curve' : S.tradeDim === 'c3' ? 'c3' : 'trade';
  // UI-H9: before the first time in Analysis there is no PIP and no tab (pip1 0); it reads as folded and nothing of it shows
  const pipGone = () => S.shell.pip1 === 0, pipState = () => pipGone() ? 'T' : S.shell.w[place()].pip;
  function paintPip() {
    const st = pipState(), open = st === 'W' || PIP.classList.contains('peek');
    // UIE-24 part 2: the PIP shows the chart small (TrussApp.chartInto) when the chart is picked and no chart preview is on; else the bridge
    const chart = PIP_CHARTS.includes(pipWhat()) && !pipPrev, cv = $('pipChart');
    const prev = !!pipPrev, tape = $('pipTape'), svg = chart ? cv : $('pipDraw'), other = chart ? $('pipDraw') : cv;
    // the hidden ATTRIBUTE (QA's MUST on #751): an <svg> has no .hidden property, so .hidden = true set only an expando and #pipDraw kept its box
    other.toggleAttribute('hidden', true); other.removeAttribute('tabindex'); other.removeAttribute('aria-label'); svg.toggleAttribute('hidden', false); if (!chart) pipHit = null;
    PIP.classList.toggle('pip-prev', prev); tape.hidden = !prev; tape.textContent = prev ? 'NOT LOADED' : '';
    // UIE-24 (UI-H8): in Truss the picture is the swap's one Tab stop, named '<what it shows>: swap with the main view'; in Analysis it is
    // a picture again (⛶ swaps there). The drawing's own words follow, so NOT LOADED still reaches a screen reader (QA, UIE-19).
    const said = pipT_(chart ? 'pip.said.chart' : prev ? 'pip.said.preview' : 'pip.said.bridge'), inT = place() === 'truss';
    svg.setAttribute('aria-label', inT ? pipT_('pip.swap.picture', { name: pipName(pipWhat()), said }) : said);
    svg.setAttribute('role', inT ? 'button' : 'img'); if (inT) svg.setAttribute('tabindex', '0'); else svg.removeAttribute('tabindex');
    PIP.classList.toggle('pip-swap', inT); pipFull.hidden = inT; paintPipPick(); paintPipNames();
    // the icons state has no drawing and no tape, so its numbers stay the loaded bridge's: a preview never looks loaded (UI-A11)
    const t = pipNumbers(); $('pipNum').textContent = t; $('pipINum').textContent = (prev ? pipNumbers(true) : t).replace(' · ', '\n');
    if (open && !PIP.hidden) {
      if (chart) pipChartPaint(cv);
      else { try { A.drawInto(svg, { plain: true }, pipPrev || undefined); } catch (e) {} }
    }
  }
  // The small chart is a full paint of every result (49 480 dots in the starter sweep, ~0.15 s), so the PIP paints it only when something it
  // shows changed (the results, the chart's own settings, the loaded design's point, the box, the theme, out of date). A change to how the
  // chart looks (2D/3D, Group by, hidden groups, fails, axes, theme) paints at once (UI-H10); while only the results or the loaded design
  // keep changing it paints at most once a second, with a last paint after they stop: typing in Inputs never waits on the PIP.
  let pipCh = { sig: '', look: '', rows: null, at: -1e9, t: 0 };
  function pipChartPaint(cv) {
    const r = A.res || {}, rows = A.rows, st = document.querySelector('.staleMsg');
    const look = JSON.stringify([S.axX, S.axY, S.groupBy, S.colorFails, S.hideG, S.tradeDim, S.c3, S.clickMode,
      cv.clientWidth, cv.clientHeight, window.devicePixelRatio, stage.dataset.theme, document.documentElement.dataset.theme, pipChartTab(), ($('curveLevels') || {}).value]);
    const sig = look + JSON.stringify([rows && rows.length, r.stable, r.wood, r.capKg, r.midDefl, r.maxUtil, r.massTotal, !!st && st.hidden]);
    if (sig === pipCh.sig && rows === pipCh.rows && pipHit) return;
    const wait = look !== pipCh.look ? 0 : pipCh.at + 1000 - performance.now();
    if (wait > 0) { clearTimeout(pipCh.t); pipCh.t = setTimeout(pipSoon, wait); return; }
    clearTimeout(pipCh.t); pipCh.at = performance.now();
    try { const out = A.chartInto(cv, pipChartTab(), { small: true }); pipHit = out.hit; cv.dataset.drawn = String(out.drawn); cv.dataset.tab = out.tab; pipCh.sig = sig; pipCh.look = look; pipCh.rows = rows; }
    catch (e) { pipHit = null; pipCh.sig = ''; }
  }
  function pipSoon() { cancelAnimationFrame(pipT); pipT = requestAnimationFrame(paintPip); }
  // UI-H10: a click or a change anywhere (Group by, a hidden group, Colour fails, 2D/3D) may change what the PIP's screen shows: look again
  // after the app's own handlers have run. The chart is painted only when something it shows changed (above).
  ['click', 'change'].forEach(k => document.addEventListener(k, () => { if (!pipGone() && !PIP.hidden) pipSoon(); }, true));
  // ---------- UIE-24 (#619, #620; UI-H8, UI-H7): the ▾ picker and the swap ----------
  // What the PIP shows is a key: 'truss' or an Analysis tab ('trade', 'hist', 'curve', 'mem', from #trackTabs). It starts as the other
  // screen (UI-W7): Analysis' current tab on Truss, Truss on Analysis. UI-H8 (1.5.40), by every route (the picture, ⛶, the top bar, ☰, ←):
  // going to what the PIP shows puts the screen just left in the PIP; going anywhere else leaves it as it is (pipFollow). ▾ picks another, never what the main view shows (one PIP at a time,
  // and the height stays as it is, UI-H8). The SWAP puts what the PIP shows in the main view through go() and the Analysis tab buttons, so
  // both views keep their own state (zoom, scroll, the focused row) as any trip does, and the PIP then shows what the main view showed.
  // Truss: no ⛶; a click on the picture, or Enter / Space on it, swaps. Analysis: ⛶ in the title row swaps; the picture is a picture.
  // UI-H7: nothing in the PIP opens another PIP, and the picker's last line says so. In memory only: nothing new is saved (RMA-35).
  // Part 2 (TE-B-1910): the chart is drawn small through TrussApp.chartInto (the Trade-off or 3D chart, as S.tradeDim says), and a dot in
  // it previews in the main view (UI-H6, above). Part 2b: the Required-wood curve too. History, Members and Inputs come when their small
  // pictures exist. On Truss the default is Analysis' current tab when the PIP can draw it, else the Trade-off chart (UI-W7).
  let pipShow = null;   // the key the PIP shows, or null before the first paint
  let pipMain = null;   // the main view's screen when the PIP last followed it: the screen just left, once the main view has moved on
  // part 2: the picker offers only what the PIP can draw (UI-A19: a name always matches its picture): Truss, the chart and (part 2b) the
  // curve. History and Members (lists) and Inputs come when their small picture is built (UI Designer on #751: no entry that shows the bridge).
  const PIP_CHARTS = ['trade', 'curve'], PIP_CAN = ['truss'].concat(PIP_CHARTS);
  const pipTabs = () => [...document.querySelectorAll('#trackTabs [data-t]')].map(b => [b.dataset.t, b.textContent.trim()]).filter(k => PIP_CAN.includes(k[0]));
  const curTab = () => (S.tab === 'c3' ? 'trade' : S.tab) || 'trade';
  const mainShows = () => place() === 'truss' ? 'truss' : curTab();
  // the screen the PIP takes: k when it can draw it, else the nearest it can (a list has no small picture yet): the chart on Truss, else Truss
  const pipCan = k => PIP_CAN.includes(k) && k !== mainShows() ? k : mainShows() === 'truss' ? 'trade' : 'truss';
  // UI-H8: called at paint time, after a whole trip (place and tab) is done, so a stop on the way is never taken for the screen just left
  function pipFollow() {
    const m = mainShows();
    if (pipShow === null) pipShow = pipCan(m === 'truss' ? curTab() : 'truss');
    else if (pipShow === m) pipShow = pipCan(pipMain);
    pipMain = m;
  }
  function pipWhat() { pipFollow(); return pipShow; }
  // UI-W7: a screen's name. The bridge says 2D because the PIP's bridge is the 2D drawing whatever the top bar says (UI-A19: a name always
  // matches its picture); its 3D picture needs a door of its own (UI-H10, asked on the pull request)
  function pipName(k) {
    if (k === 'truss') return pipT_('pip.name.bridge', { dim: '2D' });
    if (k === 'trade' || k === 'curve') return pipT_('pip.name.' + k);
    const t = pipTabs().find(x => x[0] === k); return t ? t[1] : pipT_('pip.name.small');
  }
  const pipPick = el('select', 'te-pip-pick'); pipPick.setAttribute('aria-label', pipT_('pip.pick.label')); pipPick.title = pipT_('pip.pick.label');
  const pipFull = el('button', 's-ic sm te-pip-full'); pipFull.type = 'button'; pipFull.textContent = '⛶';
  { const stp = PIP.querySelector('.s-ph .stp'); stp.parentNode.insertBefore(pipPick, stp); stp.parentNode.insertBefore(pipFull, stp); }
  function paintPipPick() {
    const m = mainShows(), w = pipWhat(), keys = PIP_CAN.filter(k => k !== m).map(k => [k, pipName(k)]);
    const sig = keys.map(k => k.join(':')).join('|') + '#' + w;
    if (pipPick.dataset.sig !== sig) {
      pipPick.textContent = '';
      keys.forEach(([k, t]) => { const o = el('option'); o.value = k; o.textContent = t; pipPick.appendChild(o); });
      const no = el('option'); no.disabled = true; no.value = ''; no.textContent = pipT_('pip.pick.none'); pipPick.appendChild(no);   // UI-H7
      pipPick.value = w; pipPick.dataset.sig = sig;
    }
  }
  // UI-W7: the title row, the edge tab and every accessible name say what the PIP shows. A preview is always the bridge (UI-H1)
  function paintPipNames() {
    const n = pipName(pipPrev ? 'truss' : pipWhat()), full = pipT_('pip.swap.full', { name: pipName(pipWhat()) });
    if (pipFull.title !== full) { pipFull.title = full; pipFull.setAttribute('aria-label', full); }
    if (n === pipTitle) return;
    pipTitle = n; nameWin('pip', pipState()); namePipTab(); if (pipState() === 'I') paintIcons('pip'); layoutSoon();   // the tab is as long as its words
  }
  function namePipTab() {
    const st = pipState(), name = WIN.pip.title();
    pipTab.textContent = pipT_('pip.tab.text', { name }); pipTab.setAttribute('aria-expanded', String(st !== 'T'));
    pipTab.setAttribute('aria-label', pipT_(st === 'T' ? 'pip.tab.show' : 'pip.tab.fold', { name })); pipTab.title = pipT_(st === 'T' ? 'pip.tab.showHint' : 'pip.tab.fold', { name });
  }
  pipPick.addEventListener('change', () => { if (pipPick.value) { pipShow = pipPick.value; pipSoon(); } });
  function pipSwap() {
    const to = pipWhat();
    if (to === 'truss') go('truss');
    else { if (place() !== 'analysis') go('analysis'); if (curTab() !== to) { const b = document.querySelector(`#trackTabs [data-t="${to}"]`); if (b) b.click(); } }
    paintPip();   // pipFollow() puts the screen just left in the PIP; go() has carried the PIP's state over (UI-H8)
    // focus stays on the swap control that the new place offers (UI-K2: never <body>)
    const f = place() === 'truss' ? ($('pipChart').hasAttribute('hidden') ? $('pipDraw') : $('pipChart')) : pipFull; if (f && !PIP.hidden) f.focus({ preventScroll: true });
  }
  pipFull.addEventListener('click', pipSwap);
  // ---------- the PIP's first times (UI-H9, 1.5.40; Brian D63.2 a) ----------
  // The first time in Analysis, and the first return to Truss, the PIP opens near the centre of the stage, waits, and slides to its corner.
  // layout() always gives it its corner box, so the corner is kept free for it; near the centre it is only shifted from there (a transform),
  // and it is a normal PIP meanwhile. It never takes focus. A press or a key outside it puts it in its corner at once, and reduced motion
  // opens it there. Each first time is saved as used when it starts (S.shell.pip1). Its saved state never changes: a PIP that is folded (the
  // default under 1100 px, UI-W15, or by the person) shows whole meanwhile, as a peek does, and is its tab or icons again in its corner.
  const PIP_WAIT = 3000, PIP_SLIDE = 600;   // ms; PIP_SLIDE is shell.css's .pip-slide time, until Graphics numbers the slide in art-spec
  let pipMid = '', pipMidT = 0;   // '' in its corner, 'c' near the centre, 's' sliding
  function pipArrive(p) {   // on every arrival at a place, before it is painted
    const n = S.shell.pip1; pipMidEnd();
    if (p === 'analysis' && n === 0) { S.shell.pip1 = 1; pipShow = 'truss'; }
    else if (p === 'truss' && n === 1) { S.shell.pip1 = 2; if (pipAt) return; }   // moved by the person: it stays where they put it
    else return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    pipMid = 'c'; PIP.classList.add('pip-mid'); if (S.shell.w[p].pip !== 'W') PIP.classList.add('peek'); pipMidT = setTimeout(pipSlide, PIP_WAIT);
  }
  function pipSlide() { pipMid = 's'; PIP.classList.add('pip-slide'); PIP.style.transform = ''; pipMidT = setTimeout(pipMidEnd, PIP_SLIDE + 50); }
  function pipMidEnd() {
    if (!pipMid) return;
    clearTimeout(pipMidT); pipMid = ''; PIP.classList.remove('pip-mid', 'pip-slide', 'peek'); PIP.style.transform = ''; layoutSoon();
    // focus the person had put inside a PIP that folds now goes to its tab or its first key, never <body> (UI-K2)
    const a = document.activeElement, st = pipState(); if (st !== 'W' && a && PIP.contains(a)) (st === 'T' ? pipTab : PIP.querySelector('[data-step="shrink"]')).focus({ preventScroll: true });
  }
  // the free place nearest the stage's centre: off every shown window, tab, the top bar, the results card and the view control (UI-W16)
  function pipCentre() {
    const r = PIP.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, G = 8, step = 16; if (!r.width || !r.height) return;
    const obs = [...stage.querySelectorAll('.s-pan, .tabE, #shellNav, #resCard, .navpad, .navcube')].filter(e => e !== PIP && !PIP.contains(e) && onScreen(e)).map(e => e.getBoundingClientRect());
    const cx = (vw - r.width) / 2, cy = (vh - r.height) / 2; let best = null, bd = Infinity;
    for (let i = -Math.ceil(cx / step); i * step <= cx; i++) for (let j = -Math.ceil(cy / step); j * step <= cy; j++) {
      const x = cx + i * step, y = cy + j * step, d = (i * i + j * j); if (d >= bd || x < G || y < G || x + r.width > vw - G || y + r.height > vh - G) continue;
      if (!obs.some(o => o.left < x + r.width + G && o.right > x - G && o.top < y + r.height + G && o.bottom > y - G)) { best = [x, y]; bd = d; }
    }
    if (!best) { pipMidEnd(); return; }   // no free place on this stage (a short one with Inputs open): in its corner at once, never over a window
    const [x, y] = best;
    PIP.style.transform = `translate(${Math.round(x - r.left)}px, ${Math.round(y - r.top)}px)`;
  }
  const pipOutside = ev => { if (pipMid && !PIP.contains(ev.target)) pipMidEnd(); };
  document.addEventListener('pointerdown', pipOutside, true); document.addEventListener('keydown', pipOutside, true);
  [$('pipDraw'), $('pipChart')].forEach(svg => {
    svg.addEventListener('click', ev => {
      // UI-H6: in a PIP chart a click on a dot loads it (the app's one load path, one Undo toast); anywhere else swaps (Truss)
      const h = pipDotAt(ev); if (h) { pipPv.p = null; clearTimeout(pipPv.t); window.TrussPreview.load(h.params, 'pip'); return; }
      if (place() === 'truss') pipSwap();
    });
    svg.addEventListener('keydown', ev => { if (place() === 'truss' && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ev.stopPropagation(); pipSwap(); } });
  });
  // UI-H6: pointing at a dot in the PIP chart previews it in the main view (sender 'pip'); off every dot, out of the chart or Esc ends it.
  // The pointer's preview waits 60 ms, as the main chart's does, so a pointer crossing many dots builds only the one it stops on.
  const pipPv = { p: null, t: 0 };
  function pipDotAt(ev) {
    if (!pipHit || !window.TrussPreview || ev.currentTarget !== $('pipChart')) return null;
    const r = ev.currentTarget.getBoundingClientRect(); return pipHit(ev.clientX - r.left, ev.clientY - r.top);
  }
  function pipUnpoint() { clearTimeout(pipPv.t); pipPv.p = null; const c = window.TrussPreview && window.TrussPreview.current(); if (c && c.from === 'pip') window.TrussPreview.clear('pip'); }
  $('pipChart').addEventListener('mousemove', ev => {
    const h = pipDotAt(ev), key = h ? JSON.stringify(h.params) : null;
    if (key === pipPv.p) return;
    clearTimeout(pipPv.t); pipPv.p = key;
    if (!h) { pipUnpoint(); return; }
    pipPv.t = setTimeout(() => { if (pipPv.p !== key) return; let d = null; try { d = h.design(); } catch (e) { d = null; } if (d && d.tr && d.res) window.TrussPreview.preview(d, 'pip'); }, 60);
  });
  $('pipChart').addEventListener('mouseleave', pipUnpoint);
  // a canvas is pixels: when the PIP's box changes size (layout, a fold, the window's resize) the chart is painted again at the new size,
  // so the picture is never stretched and the dots a pointer finds are where they are drawn
  if (typeof ResizeObserver !== 'undefined') { let sz = ''; new ResizeObserver(() => { const c = $('pipChart'), k = c.clientWidth + 'x' + c.clientHeight; if (k !== sz) { sz = k; if (!c.hidden) pipSoon(); } }).observe($('pipChart')); }
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && over.style.display !== 'none') pipUnpoint(); }, true);
  // the ⋮⋮ grip: drag the window anywhere on the stage (kept whole inside it); a double-click on the grip sends it home
  const pipGrip = PIP.querySelector('.s-ph .grip');
  if (pipGrip) {
    pipGrip.title = pipT_('pip.grip.hint');
    pipGrip.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      ev.preventDefault(); const r = PIP.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      try { pipGrip.setPointerCapture(ev.pointerId); } catch (e) {}
      const mv = e => { pipMidEnd(); pipAt = { x: e.clientX - dx, y: e.clientY - dy }; layout(); };
      const up = () => { pipGrip.removeEventListener('pointermove', mv); pipGrip.removeEventListener('pointerup', up); pipGrip.removeEventListener('pointercancel', up); };
      pipGrip.addEventListener('pointermove', mv); pipGrip.addEventListener('pointerup', up); pipGrip.addEventListener('pointercancel', up);
    });
    pipGrip.addEventListener('dblclick', () => { pipAt = null; layout(); });
  }
  const pieceWin = {};
  Object.keys(PIECE).forEach(id => { pieceWin[id] = PC.mountWindow(wins[id], tabs[id], { onState: st => { S.shell.w[place()][id] = st; save(); paintWins(); } }); });
  // ---------- the full-screen Inputs page (UI-S3 1.5.15, TE-B-805, BPD-23) ----------
  // ⤢ in the Inputs window's title row opens the page: the Inputs window covers the stage under the top bar and the results card (the top
  // bar and ☰ stay, UI-A5). ⤡ (the same control), ✕ or Esc close it, with focus back on ⤢ (UI-K2). The window keeps the state it had
  // (the page is in memory only, like a peek: nothing is saved, TE-B-447), and the drawing re-fits as UI-D7 says (inputsMode() below).
  let inPage = false;
  const pageBtn = el('button', 's-ic sm'); pageBtn.type = 'button'; pageBtn.id = 'inputsPageBtn';
  const pageX = el('button', 's-ic sm', '✕'); pageX.type = 'button'; pageX.id = 'inputsPageClose'; pageX.hidden = true;
  pageX.setAttribute('aria-label', 'Close the Inputs page'); pageX.title = 'Close the Inputs page (Esc)';
  { const stp = wins.inputs.querySelector('.s-ph .stp'); stp.parentNode.insertBefore(pageBtn, stp); stp.parentNode.appendChild(pageX); }
  function paintPageBtn() {
    pageBtn.textContent = inPage ? '⤡' : '⤢'; pageBtn.setAttribute('aria-expanded', String(inPage));
    pageBtn.setAttribute('aria-label', inPage ? 'Close the Inputs page' : 'Open the Inputs page (full screen)'); pageBtn.title = pageBtn.getAttribute('aria-label');
    pageX.hidden = !inPage;
  }
  // UI-S3 1.5.19 (QA's MUST TE-B-895, the FVL's TE-B-896, option (b)): while the page is open, what it covers is out of the way: the
  // other windows, every edge tab and the drawing with its 2D pad and How to use the drawing are hidden (visibility, so nothing reads
  // through the page's ground in Wireframe or Blueprint) and inert (so Tab and the pointer never land under the page, WCAG 2.4.11). The
  // top bar, ☰, the results card and the Inputs window stay; the full results (the card's own window) are lifted over the page so they
  // stay on top, as the card does. A class and the inert flag only, both taken off on close, so each comes back exactly as it was.
  // #fsFill holds the Analysis and Trade-off charts with their zoom keys: covered too, or F6 reached the zoom key under the page (#668)
  function coverUnder(on) {
    const under = Object.keys(wins).filter(id => id !== 'inputs' && id !== 'results').map(id => wins[id])
      .concat(Object.values(tabs), [document.getElementById('drawWrap'), document.getElementById('fsFill')]).filter(Boolean);
    under.forEach(e => { e.inert = on; e.classList.toggle('under-page', on); });
    if (wins.results) wins.results.classList.toggle('over-page', on);
  }
  function openPage() {
    if (inPage) return;
    inPage = true; wins.inputs.classList.remove('peek'); wins.inputs.classList.add('page'); coverUnder(true); paintPageBtn(); paintWins();
    watchCards(); cardRows(); rulesGround();   // step 8a: the cards' columns and Pass rules' ground (below)
    pageBtn.focus({ preventScroll: true });
  }
  function closePage(focus) {
    if (!inPage) return;
    inPage = false; wins.inputs.classList.remove('page'); coverUnder(false); paintPageBtn(); paintWins(); rulesGround();
    if (!focus) return;
    const vis = e => !!e && e.offsetWidth > 0 && !e.closest('[hidden]');
    const t = [pageBtn, tabs.inputs, menuBtn].find(vis); if (t) t.focus({ preventScroll: true });
  }
  pageBtn.addEventListener('click', ev => { ev.stopPropagation(); if (inPage) closePage(true); else openPage(); });
  pageX.addEventListener('click', ev => { ev.stopPropagation(); closePage(true); });
  // Esc closes the page from inside it (or with nothing focused); a dialog or sheet over it takes its own Esc first
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || !inPage || ev.defaultPrevented) return;
    const a = document.activeElement; if (a && a !== document.body && !wins.inputs.contains(a)) return;
    ev.preventDefault(); ev.stopPropagation(); closePage(true);
  }, true);
  paintPageBtn();
  // step 8a (#215; UI-S3 1.5.34, the UI Designer's MUST on #713 at f7fe2ec): on the page each card sits directly under the card above it
  // in its column, 12 px apart, never on a line shared across the row. The page's grid rows are 1 px and each card spans its own height
  // plus the 12 px gap (--rows); shell.css puts the four columns (Shape over Sticks and material, Geometry alone, Supports over Pass rules,
  // Load over 3D), and on 3 and 2 columns each card takes the shortest column, in reading order. The DOM order (and so Tab) never changes.
  // A card that opens, closes or rewraps is measured again (ResizeObserver); off the page --rows is unused.
  const inPane = document.getElementById('inputsPane');
  let cardObs = null;
  function cardRows() {
    if (!inPage || !inPane) return;
    for (const d of inPane.querySelectorAll(':scope > details.grp')) {
      const n = String(Math.ceil(d.getBoundingClientRect().height) + 12);
      if (d.style.getPropertyValue('--rows') !== n) d.style.setProperty('--rows', n);
    }
  }
  function watchCards() {
    if (cardObs || !inPane || typeof ResizeObserver !== 'function') return;
    cardObs = new ResizeObserver(cardRows);
    inPane.querySelectorAll(':scope > details.grp').forEach(d => cardObs.observe(d));
  }
  // Pass rules' pink on a dark card (the Graphics Designer's and QA's MUST on #713: Blueprint's card is 2.07:1; ART-K16, ART-C2, WCAG 1.4.3
  // and 1.4.11): where the course-rule pink is under 4.5:1 against the ground under the card, the card gets data-ground="dark" and its
  // 'can stop a pass' chip and its stripe strip get a white ground (5.07:1). Checked again on page open and close, on every theme change
  // and on a light/dark change. The pink itself never changes (a meaning colour, ART-K16).
  function rulesGround() {
    const g = document.getElementById('g-rules'), chip = g && g.querySelector('summary .rulechip');
    if (!chip) return;
    const rgb = s => { const m = String(s).match(/[\d.]+/g); return m && m.length >= 3 ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] != null ? +m[3] : 1 } : null; };
    const st = [];
    for (let e = g; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0) st.push(c); if (c && c.a >= 1) break; }
    const bg = st.reverse().reduce((u, c) => ({ r: c.r * c.a + u.r * (1 - c.a), g: c.g * c.a + u.g * (1 - c.a), b: c.b * c.a + u.b * (1 - c.a) }), { r: 255, g: 255, b: 255 });
    const lum = c => [c.r, c.g, c.b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    delete g.dataset.ground;
    const pink = rgb(getComputedStyle(chip).color); if (!pink) return;
    const a = lum(pink), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) g.dataset.ground = 'dark';
  }
  new MutationObserver(rulesGround).observe(stage, { attributes: true, attributeFilter: ['data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rulesGround); } catch (e) {}
  setTimeout(rulesGround, 0);
  // UI-D7: what the Home fit follows: W (words), I (icons), T (edge tab) or P (the Inputs page), for the Truss place only
  const inputsMode = () => inPage ? 'P' : S.shell.w.truss.inputs;
  let lastIn = null;
  function setState(id, v) { if (pieceWin[id]) { pieceWin[id].setState(v); return; } if (id === 'sweep' && v !== 'W') { sweepAsked = false; sweepPeek = 0; } if (id === 'pip') { if (pipGone()) S.shell.pip1 = 2; pipMidEnd(); } S.shell.w[place()][id] = v; save(); wins[id].classList.remove('peek'); paintWins(); }
  function step(id, dir) {
    const cur = S.shell.w[place()][id];
    if (id === 'results') { setState(id, dir > 0 ? 'W' : 'T'); return; }
    if (id === 'sweep' && dir > 0) sweepAsked = true;   // the person asked for the words state (see the fit rule in layout)
    setState(id, order[Math.max(0, Math.min(2, order.indexOf(cur) + dir))]);
  }
  stage.addEventListener('click', ev => {
    const b = ev.target.closest('[data-step]'); if (b) { const id = b.closest('.s-pan').dataset.win; if (!pieceWin[id]) step(id, b.dataset.step === 'grow' ? 1 : -1);
      if (id === 'pip' && S.shell.w[place()].pip === 'T') pipTab.focus({ preventScroll: true });   // folded to its tab: focus goes to the tab, never <body> (UI-K2)
      return; }
    // UIE-14 (TE-B-901; UI-K2, WCAG 2.4.3): Enter, Space or a click on any edge tab restores its window (the window piece's own tab
    // handler has already run for its windows) and focus goes to the window's Shrink key, the first title-row control, never <body>
    const t = ev.target.closest('.tabE[data-tab]');
    if (t && t.dataset.tab === 'pip') {
      if (S.shell.w[place()].pip === 'T') { setState('pip', 'W'); const k = PIP.querySelector('.s-ph [data-step="shrink"]'); if (k) k.focus({ preventScroll: true}); }
      else { setState('pip', 'T'); t.focus({ preventScroll: true }); }
      return;
    }
    if (t) { const id = t.dataset.tab; if (!pieceWin[id]) setState(id, 'W'); const k = wins[id].querySelector('.s-ph [data-step="shrink"]'); if (k) k.focus({ preventScroll: true }); return; }
    const i = ev.target.closest('.s-icons [data-ic]'); if (i) iconAct(i.closest('.s-pan').dataset.win, i.dataset.ic);
  });
  // hover a tab to peek at the window; it goes away when the pointer leaves both
  let peekT = null;
  const unpeek = id => { clearTimeout(peekT); peekT = setTimeout(() => { if (!(id === 'pip' && pipMid) && !wins[id].matches(':hover') && !(tabs[id] && tabs[id].matches(':hover'))) { wins[id].classList.remove('peek'); layout(); } }, 280); };
  Object.entries(tabs).forEach(([id, t]) => {
    if (PIECE[id] != null) return;   // the window piece peeks for itself (UI-W9, UI-W17)
    t.addEventListener('mouseenter', () => { clearTimeout(peekT); peekT = setTimeout(() => { if (S.shell.w[place()][id] === 'T') { wins[id].classList.add('peek'); layout(); } }, 220); });
    t.addEventListener('mouseleave', () => unpeek(id));
    wins[id].addEventListener('mouseleave', () => { if (wins[id].classList.contains('peek') && !(id === 'sweep' && sweepPeek) && !(id === 'pip' && pipMid)) unpeek(id); });   // the ⋯ peek stays until Esc, a click outside or room (growSweep)
    wins[id].addEventListener('mouseenter', () => { if (wins[id].classList.contains('peek')) clearTimeout(peekT); });
  });

  // icons for the I state
  function icons(id) {
    if (id === 'inputs') return [...R.pane.querySelectorAll(':scope > details.grp')].map((d, k) => { const h = d.querySelector('summary h3'); const t = h ? h.textContent.trim() : 'Section ' + (k + 1); const m = t.match(/^(\d+)/); return { ic: 'g' + k, g: d.dataset.glyph || (m ? m[1] : t[0]), label: t }; });   // step 8a: each category's own glyph
    if (id === 'drawing' && place() === 'truss') return Object.entries(VIEW_ICONS).filter(([k]) => TOGGLES.includes(k) && togShown(k)).map(([k, [g, label]]) => ({ ic: k, g, label, on: $(k).checked }));
    if (id === 'view' && place() === 'analysis') return [...document.querySelectorAll('#trackTabs [role="tab"]')].map(b => ({ ic: 't:' + b.dataset.t, g: TABLE.tabIcons[b.dataset.t] || '•', label: b.textContent.trim(), on: b.getAttribute('aria-selected') === 'true' }));
    if (id === 'sweep') return TABLE.sweepIcons.map(x => ({ ...x }));
    return [{ ic: 'grow', g: WIN[id].glyph, label: 'Show ' + WIN[id].title() }];
  }
  function paintIcons(id) {
    const box = wins[id].querySelector('.s-icons'), list = icons(id);
    box.setAttribute('aria-label', WIN[id].title() + ' (icons)');
    box.innerHTML = list.map(x => `<button type="button" class="s-ic${x.on ? ' on' : ''}" data-ic="${escH(x.ic)}" title="${escH(x.label)}" aria-label="${escH(x.label)}"${x.on != null ? ` aria-pressed="${!!x.on}"` : ''}>${escH(x.g)}</button>`).join('');
  }
  // ⋯ on a bar fitted to icons never does nothing (QA MUST on #538, TE-B-715): the bar takes the room beside the windows; if its words
  // still don't fit there, Inputs goes one state smaller, words to icons (UI-W16); if there is still no room, the words open as a peek
  // over the picture (UI-W15 1.5.14, UI-W17's dashed edge; BPD-20, TE-B-733). Then Sweep settings is on screen, inside the bar, and focused.
  function growSweep() {
    sweepAsked = true; layout();
    const st = S.shell.w[place()], I = wins.inputs;
    if (wins.sweep.dataset.fit === 'I' && st.inputs === 'W' && I.dataset.empty !== '1' && !I.classList.contains('peek')) setState('inputs', 'I');
    layout();
    if (wins.sweep.dataset.fit === 'I') { sweepPeek = innerWidth; layout(); }
    const f = $('sweepMore'); if (f) f.focus({ preventScroll: true });
  }
  function iconAct(id, ic) {
    // the bar fell to icons only because its words didn't fit (UI-W16): ⋯ is the person asking for them, so the bar may use the room it has
    if (id === 'sweep' && ic === 'grow' && wins.sweep.dataset.fit === 'I') { growSweep(); return; }
    if (ic === 'grow') { setState(id, 'W'); return; }
    if (id === 'inputs') { const d = R.pane.querySelectorAll(':scope > details.grp')[+ic.slice(1)]; setState('inputs', 'W'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); const s = d.querySelector('summary'); if (s) s.focus({ preventScroll: true }); } return; }
    if (id === 'drawing' && VIEW_ICONS[ic]) { flip(ic, !$(ic).checked); paintIcons(id); return; }
    if (id === 'view' && ic.startsWith('t:')) { const b = document.querySelector(`#trackTabs [data-t="${ic.slice(2)}"]`); if (b) b.click(); return; }
    if (id === 'sweep' && ic === 'run') { const b = $('runSweep'); if (b) b.click(); }
  }

  // ---------- the drawing toggles (UI-W5): toggle pieces that drive the app's own checkboxes ----------
  // Each checkbox keeps its id and its 'change' listeners (30-drawing.js, 80-view3d.js), hidden inside its old label;
  // the toggle piece in front of it is what people see and use. The Scale slider stays a plain input (TE-B-235).
  const TOGGLES = Object.keys(VIEW_ICONS).filter(k => $(k) && R.drawopts.contains($(k)));
  const ONLY3D = ['d3ShowPlan', 'd3ShowSec'];   // Plan view and End view change only the 3D drawing: hidden in 2D, so no toggle does nothing (UI-A8)
  const togShown = k => !ONLY3D.includes(k) || S.anaMode === '3d';
  const togBox = el('div', 'te-drawtgl'); togBox.style.cssText = 'display:grid;gap:6px;margin-bottom:8px';
  togBox.setAttribute('role', 'group'); togBox.setAttribute('aria-label', 'Show on the drawing');
  togBox.innerHTML = TOGGLES.map(k => PC.toggleHTML({ label: VIEW_ICONS[k][1], checked: $(k).checked, id: 'tg-' + k })).join('');
  R.drawopts.parentNode.insertBefore(togBox, R.drawopts);   // a page node, so fill() and restore() move it with the others
  TOGGLES.forEach(k => { const lb = $(k).closest('label'); if (lb) lb.style.display = 'none'; });
  function flip(k, v) { const c = $(k); c.checked = v; c.dispatchEvent(new Event('change', { bubbles: true })); c.dispatchEvent(new Event('input', { bubbles: true })); paintToggles(); }
  TOGGLES.forEach(k => PC.mountToggle($('tg-' + k), { onChange: v => flip(k, v) }));
  togReady = true; paintToggles();
  // the app also sets some checkboxes itself (a loaded bridge, the 3D settings): the toggles follow
  function paintToggles() { TOGGLES.forEach(k => { const row = $('tg-' + k).closest('.te-togrow'); if (row) row.hidden = !togShown(k); }); TOGGLES.forEach(k => { const t = $('tg-' + k), v = !!$(k).checked; if (t.getAttribute('aria-checked') !== String(v)) { t.setAttribute('aria-checked', String(v)); t.classList.toggle('on', v); } }); }

  // ---------- filling the windows from the v61 page ----------
  let moved = [];
  function mv(node, into) { if (!node || !into || !node.parentNode) return; const ph = document.createComment('shell'); node.parentNode.insertBefore(ph, node); into.appendChild(node); moved.push([node, ph]); }
  function restore() { moved.reverse().forEach(([n, ph]) => { if (ph.parentNode) { ph.parentNode.insertBefore(n, ph); ph.remove(); } }); moved = []; }
  function contents(id) {
    const T = place() === 'truss';
    if (id === 'inputs') return [R.pane];
    if (id === 'view') return T ? [] : [...$('fsBar').children];   // UI-W3 (#759): View options is Analysis only
    if (id === 'drawing') return T ? [togBox, R.drawopts, R.legend] : [...$('fsFoot').children];
    if (id === 'sweep') return [R.sweepBd];
    if (id === 'results') return [R.stats, R.msgs];
    return [];
  }
  // ---------- the sweep bar (UI-A2, UI-W15, UI-S5, UI-S9) ----------
  // One row, bottom-left, always on screen: Run sweep, the count line, the progress bar, Cancel while a search runs, and the Resume offer (the app
  // writes it into #bigMsg, so moving that element brings it). Every element keeps its id and its listeners: they are moved, never re-wired.
  // The rest of the sweep (the other buttons, the ranges, the tables) sits under 'Sweep settings' in the same window. The orange stripe follows
  // the app's own out-of-date banner (.staleMsg), so nothing here reads the sweep's variables.
  function fillSweepBar() {
    const W = wins.sweep, sum = W.querySelector('.s-sum'), body = W.querySelector('.s-bd');
    sum.classList.add('te-sweepbar');
    const prog = $('sweepBar') && $('sweepBar').parentNode;
    [$('runSweep'), R.sweepCount, prog, $('bigMsg'), $('bigCancel')].forEach(n => mv(n, sum));
    if (prog) prog.classList.add('te-sweepprog');
    // UI-W15: the main action keeps one line; the count line is the part that ellipsises
    if ($('runSweep')) Object.assign($('runSweep').style, { whiteSpace: 'nowrap', flex: '0 0 auto' });
    let tg = $('sweepMore'); if (!tg) { tg = el('button', 'btn ghost sm'); tg.dataset.level = 'quiet'; tg.type = 'button'; tg.id = 'sweepMore'; tg.setAttribute('aria-expanded', 'false'); tg.textContent = 'Sweep settings ▾'; tg.addEventListener('click', () => { const o = W.dataset.more !== '1'; W.dataset.more = o ? '1' : ''; tg.setAttribute('aria-expanded', String(o)); tg.textContent = o ? 'Sweep settings ▴' : 'Sweep settings ▾'; layout(); }); }
    sum.appendChild(tg);   // last, also after a later fill() (a place switch)
    // the buttons that stay in the old summary row go to the top of the body, so the bar itself stays one row
    let more = body.querySelector(':scope > .te-sweepmore'); if (!more) { more = el('div', 'te-sweepmore'); body.insertBefore(more, body.firstChild); }
    mv(R.sweepBtns, more);
    const st = document.querySelector('.staleMsg');
    if (st && !W._stale) { const paint = () => W.classList.toggle('stale', !st.hidden); W._stale = new MutationObserver(paint); W._stale.observe(st, { attributes: true, attributeFilter: ['hidden'] }); paint(); }
  }
  function fill() {
    Object.keys(WIN).forEach(id => {
      const body = wins[id].querySelector('.s-bd'), nodes = contents(id).filter(Boolean);
      nodes.forEach(n => mv(n, body));
      if (id === 'sweep') fillSweepBar();
      wins[id].dataset.empty = nodes.length || id === 'pip' ? '' : '1';   // the PIP's body is its own (above)
    });
    paintWins();
  }
  // a window's title and the names of its keys, from its title() (the PIP's changes with what it shows, paintPipNames)
  function nameWin(id, st) {
    const s = wins[id], w = WIN[id]; s.setAttribute('aria-label', w.title());
    s.querySelector('.wt').textContent = w.title();
    const right = w.home === 'right', [sh, gr] = [s.querySelector('[data-step="shrink"]'), s.querySelector('[data-step="grow"]')];
    sh.textContent = right ? '›' : '‹'; gr.textContent = right ? '‹' : '›';
    sh.setAttribute('aria-label', `${id === 'results' || st === 'I' ? 'Hide' : 'Shrink'} ${w.title()}${st === 'W' && id !== 'results' ? ' to icons' : ''}`); sh.title = sh.getAttribute('aria-label');
    gr.setAttribute('aria-label', `Grow ${w.title()} to words and icons`); gr.title = gr.getAttribute('aria-label');
  }
  function paintWins() {
    const P = place(); if (togReady) paintToggles();   // the 3D-only toggles follow the 2D/3D switch (UI-A8)
    Object.keys(WIN).forEach(id => {
      const s = wins[id], st = id === 'pip' ? pipState() : S.shell.w[P][id], w = WIN[id];
      if (id === 'view' && P === 'truss') s.dataset.empty = '1';
      const empty = s.dataset.empty === '1' || (id === 'pip' && pipGone());
      const pg = id === 'inputs' && inPage;   // the Inputs page shows the words whatever the window's state (UI-S3); the state is kept
      s.dataset.state = pg ? 'W' : st; s.hidden = empty || (!pg && PIECE[id] != null && st === 'T' && !s.classList.contains('peek'));
      nameWin(id, st);
      const gr = s.querySelector('[data-step="grow"]');
      gr.hidden = st === 'W' || id === 'results';
      if (tabs[id]) { tabs[id].hidden = empty || st !== 'T' || pg; tabs[id].textContent = (PIECE[id] || '') + w.title(); tabs[id].setAttribute('aria-label', `Show ${w.title()}`); tabs[id].title = `Show ${w.title()} (hover to peek)`; }
      if (st === 'I' && !pg) paintIcons(id);
    });
    // UI-W7: the PIP's tab is on screen in every state once it has first opened (UI-H9); it shows the PIP, or folds it back to the tab
    pipTab.hidden = pipGone(); namePipTab();
    pipSoon();
    card.setAttribute('aria-expanded', String(S.shell.w[P].results === 'W'));
    tagAll(); layout();
  }

  // ---------- fixed homes ----------
  const M = 12;   // UI-W16: every window on an edge sits 12 px in, the same as the 2D pads (UI Designer and Dev Lead SHOULD on #574)
  let lastFree = '', sweepAsked = false;   // sweepAsked: the person grew the bar themselves (in memory only, like a peek)
  // ⋯ found no room even with Inputs as icons: the words open as a peek over the picture (UI-W15 1.5.14) until Esc, a click outside the bar
  // or a stage with room for them (growSweep). In memory only, like sweepAsked: nothing is saved. Holds the stage width the peek opened at
  // (0 = no peek), so a narrower stage closes it and gives the icons back (#532, BPD-21).
  let sweepPeek = 0;
  function endSweepPeek(focusMore) {
    if (!sweepPeek) return;
    sweepPeek = 0; wins.sweep.classList.remove('peek'); layout();
    if (focusMore) { const g = wins.sweep.querySelector('.s-icons [data-ic="grow"]'); if (g) g.focus({ preventScroll: true }); }
  }
  // Esc from inside the peek, or a press anywhere outside the bar, gives back the fitted icons; Esc puts focus on ⋯ (UI-W15 1.5.14)
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && sweepPeek && wins.sweep.contains(document.activeElement)) { ev.preventDefault(); ev.stopPropagation(); endSweepPeek(true); } }, true);
  document.addEventListener('pointerdown', ev => { if (sweepPeek && !wins.sweep.contains(ev.target)) endSweepPeek(false); }, true);
  // UI-W15 with UI-W16: the narrowest the bar's words state can be with every part whole: Run sweep, the progress bar at its 60 px minimum,
  // Cancel or the Resume offer when they show, and 'Sweep settings ▾'. The count line and #bigMsg ellipsise, so they count as 0.
  // Each part counts its own border box (a Notebook button has a 2 px border that scrollWidth leaves out), and the bar adds the
  // window's own frame, read from the theme: every border and padding between #win-sweep's edge and .s-sum (Notebook's bezel is 7 px
  // a side, Wireframe's border 1 px; FVL MUST on #538).
  function sweepNeed() {
    const W = wins.sweep, sum = W.querySelector('.s-sum'), px = v => parseFloat(v) || 0;
    const side = c => px(c.borderLeftWidth) + px(c.borderRightWidth) + px(c.paddingLeft) + px(c.paddingRight);
    const k = [...sum.children].filter(e => !e.hidden && getComputedStyle(e).display !== 'none');
    const cs = getComputedStyle(sum), gap = px(cs.columnGap);
    const own = e => { const c = getComputedStyle(e); return Math.max(e.getBoundingClientRect().width, e.scrollWidth + px(c.borderLeftWidth) + px(c.borderRightWidth)) + px(c.marginLeft) + px(c.marginRight); };
    const w = k.reduce((a, e) => a + (e.classList.contains('te-sweepprog') ? (px(getComputedStyle(e).minWidth) || 60) : e.classList.contains('note') ? 0 : own(e)), 0);
    let frame = 0; for (let e = sum; e && e !== W.parentElement; e = e.parentElement) frame += side(getComputedStyle(e));
    return Math.ceil(w + gap * Math.max(0, k.length - 1) + frame + 1);   // +1: sub-pixel rounding
  }
  // #540 (UI-W19, UI-W16, UI-D6, WCAG 2.4.11): the 2D pad (arrows, ⌂, Zoom in, Zoom out) has one home: first in the right-edge stack,
  // 12 px below the top bar's band, 12 px in from the right edge (BPD-22; resdraw's Home-fit floors, which read pad.left, stay green), and never moves for
  // the Drawing window: that window and its tab start 8 px below the pad's box instead. Returns the pad's bottom (viewport px), or 0
  // when no 2D pad is on screen (3D, the 3D chart), so the Drawing window keeps its usual top.
  // BPD-22 (TE-B-794, UI-W19 in Analysis): the trade-off chart's view control has the same home in Analysis, and the Chart key
  // (wins.drawing there) and its tab start 8 px below it, as Drawing does in Truss. Both pads sit 12 px in from the stage's right edge.
  let padLeft = 0;   // the on-screen pad's left edge (viewport px) from the last placePad(), 0 when none
  function placePad(band) {
    const pad = place() === 'analysis' ? document.querySelector('#tradeCanvas') && document.getElementById('tradeCanvas').parentElement.querySelector('.navpad')
      : document.querySelector('#drawWrap .navpad');
    if (!pad) return 0;
    // placed against its host (#drawWrap or the chart box, position: relative) even while the pad is hidden, so it comes back in the
    // right place when it is shown
    const h = pad.parentElement.getBoundingClientRect();
    if (!(h.width > 0)) return 0;   // 3D, or the other place's drawing: this pad isn't on screen
    pad.style.top = Math.round(band + 12 - h.top) + 'px'; pad.style.right = Math.round(12 - (innerWidth - h.right)) + 'px';
    if (pad.hidden || !pad.getClientRects().length) return 0;
    padLeft = pad.getBoundingClientRect().left;
    return Math.ceil(band + 12 + (pad.offsetHeight || 96));
  }
  // The top of #infoBtn less 8 px (viewport px) when it is on screen and reaches left of x (the Drawing column's left edge), else the
  // stage's bottom margin.
  function infoTop(x) {
    const ib = document.getElementById('infoBtn'), vh = innerHeight;
    if (!ib || ib.hidden || !ib.getClientRects().length) return vh - M;
    const r = ib.getBoundingClientRect();
    return r.width > 0 && r.right > x && r.top < vh ? Math.floor(r.top - 8) : vh - M;
  }
  // BPD-27 (#449, UI-W19, UI-W16, UI-V7): the 3D view cube has the 2D pad's home in Truss 3D and Analysis 3D: first in the right-edge
  // stack, its box 12 px under the top bar's band (the bar or its folded tab, and the results card wherever it is) and 12 px in from the
  // right edge. Placed against its host (the 3D box, position: relative) like the pad. Look from (UI-V7) stays at the cube's bottom-right,
  // where 80-view3d.js's placeLookFrom puts it (the same sums, so its next paint leaves it there). Returns the lowest bottom of the
  // shown cube and Look from (viewport px), or 0 when no cube is on screen (2D, the 2D chart, the cube turned off).
  function placeCube(band) {
    let low = 0;
    for (const c of document.querySelectorAll('#stage .navcube')) {
      const host = c.parentElement, h = host.getBoundingClientRect();
      if (!(h.width > 0)) continue;   // the other place's 3D box, or 2D: not on screen
      c.style.top = Math.round(band + 12 - h.top) + 'px'; c.style.right = Math.round(12 - (innerWidth - h.right)) + 'px';
      if (c.hidden || !c.getClientRects().length) continue;
      let b = c.getBoundingClientRect().bottom;
      const lf = document.getElementById('lookFrom');
      if (lf && lf.parentElement === host && !lf.hidden) {
        lf.style.top = (c.offsetTop + c.offsetHeight - 6) + 'px'; lf.style.right = Math.max(4, host.clientWidth - c.offsetLeft - c.offsetWidth) + 'px';
        if (lf.getClientRects().length) b = Math.max(b, lf.getBoundingClientRect().bottom);
      }
      low = Math.max(low, Math.ceil(b));
      const l = c.getBoundingClientRect().left; padLeft = padLeft ? Math.min(padLeft, l) : l;   // View options in Truss 3D stops 8 px left of it
    }
    return low;
  }
  function layout() {
    // UI-H9 with UI-A24: a list tab fills the stage and fits itself around every window's box, so there the PIP is in its corner at once
    if (pipMid && ['hist', 'mem'].includes(mainShows())) pipMidEnd();
    const P = place(), st = S.shell.w[P], vw = innerWidth, vh = innerHeight;
    const shown = id => wins[id].dataset.empty !== '1' && (st[id] !== 'T' || wins[id].classList.contains('peek'));
    const eff = id => (st[id] === 'T' ? 'W' : st[id]);   // a peek shows the whole window
    const navR = S.shell.bar === 'T' ? barTabBox.getBoundingClientRect() : nav.getBoundingClientRect();
    const barB = Math.max(navR.bottom, 44);
    // results card: in the top row, right of the bar, centred when there is room
    // BPD-26 (#568, UI-W2, UI-W16, UI-W19, UI-S8, UI-A21): the card never runs past the stage's right edge less 12 px. When it doesn't fit
    // right of the bar (or its folded tab), it moves to the row under the top bar's band, 12 px in from the right edge, and keeps its
    // whole line; on a stage narrower than the card itself (a phone) it also lets its numbers take a second line (shell.css .res-wrap),
    // so Σ, the deflection, the pill and ▾ all stay on screen. The view control, the Drawing window, View options and Inputs start under
    // it (top0 below), as they do under the bar.
    card.classList.remove('res-wrap'); card.style.maxWidth = '';
    let cw = card.offsetWidth || 360, cl = Math.max(navR.right + 12, Math.min((vw - cw) / 2, vw - cw - 46)), cTop = 10;
    // BPD-26 (UI Designer's MUST on #607) with BPD-27 (#449): in Truss 3D and Analysis 3D the card never touches the view cube, because
    // the cube's home is under the band the card makes (placeCube below), wherever the card is
    let cardDown = navR.right + 12 + cw > vw - M;
    if (cardDown) {
      if (cw > vw - 2 * M) { card.classList.add('res-wrap'); card.style.maxWidth = (vw - 2 * M) + 'px'; cw = card.offsetWidth || vw - 2 * M; }
      cl = Math.max(M, vw - M - cw); cTop = Math.ceil(barB + 8);
    }
    card.style.left = cl + 'px'; card.style.top = cTop + 'px';
    const cardB = card.getBoundingClientRect().bottom || 46;
    // UIE-18 (UI-W7, UI-W15, UI-W16): the PIP and its tab in the bottom-right reserve (360 x 240 from the stage's corner), above ⓘ (whose box
    // is the stage's bottom 8 + 24 px): the tab on the right edge, its bottom 40 px up; the window beside it (8 px gap), the same 40 px up, at
    // most 324 x 200, so the whole PIP stays inside the reserve. Its height is the same whatever it shows (UI-H8). A window the grip moved
    // (pipAt) stays where it was put, kept whole on the stage, and no longer holds the reserve. On a phone (UI-S8), and on a stage under
    // 1100 px where the sweep bar reaches into the reserve's column, the open PIP docks above the sweep bar instead: there the bar keeps its
    // words (UI-A2, UI-W15) and the PIP takes the room over it (where the bar was at the last layout; a second layout settles it).
    if (pipMid === 'c') PIP.style.transform = '';   // measured in its corner; pipCentre() shifts it again at the end
    const PB = 40, pipSt = pipState(), pipOpen = pipSt === 'W' || PIP.classList.contains('peek'), phone = vw < 700;
    pipTab.classList.remove('pip-low');
    Object.assign(pipTab.style, { top: 'auto', bottom: PB + 'px', right: '0px', left: 'auto' });
    const tabR = pipTab.getBoundingClientRect(); let tabTop = Math.floor(tabR.height > 0 ? tabR.top : vh - PB - 96);
    const pipWw = Math.max(0, Math.min(TABLE.windows.pip.w - 36, vw - 36 - M)), pipWh = Math.max(0, Math.min(TABLE.windows.pip.h - PB, vh - PB - (Math.max(barB, cardB) + 8)));
    PIP.style.width = pipSt === 'I' && !PIP.classList.contains('peek') ? 'auto' : pipWw + 'px';
    PIP.style.height = pipOpen ? pipWh + 'px' : 'auto';
    const pipHome = pipSt !== 'T' && !pipAt && !inPage;   // the window itself holds the reserve
    const sw0 = wins.sweep.getClientRects().length ? wins.sweep.getBoundingClientRect() : null;
    const dock = !!sw0 && (phone || (vw < 1100 && sw0.right > vw - 360 - 8));
    const pipPB = dock ? Math.round(Math.max(PB, vh - sw0.top + 8)) : PB;
    const pipH = pipOpen ? Math.max(0, Math.min(pipWh, vh - pipPB - (Math.max(barB, cardB) + 8))) : (PIP.offsetHeight || 80);
    if (pipOpen) PIP.style.height = pipH + 'px';
    const pipBox = pipHome ? { l: vw - 36 - (pipSt === 'I' && !pipOpen ? (PIP.offsetWidth || 52) : pipWw), t: vh - pipPB - pipH } : null;
    let pipLeft = Math.min(vw - 28, pipBox ? pipBox.l : Infinity), pipTop = Math.min(tabTop, pipBox ? pipBox.t : Infinity);
    // UI-D7 with UI-A13 (UI Designer MUST on #644): Home's free area leaves out the PIP's home box while the PIP is open (W or I), also
    // when the grip has moved it or the Inputs page covers it (Home frames the drawing for the default homes, UI-S3); folded, only its tab, which already sits under the sweep
    // allowance. Read by 30-drawing.js homeFree() through window.__shell.pipHome; viewport px. A change here never refits by itself (only Home).
    pipFreeBox = pipSt !== 'T' ? { l: vw - 36 - (pipSt === 'I' && !pipOpen ? (PIP.offsetWidth || 52) : pipWw), t: vh - pipPB - pipH, r: vw - 36, b: vh - pipPB } : null;
    // what the sweep bar leaves free on the right for the PIP (sCap below): under 1100 px only the tab (an open PIP docks above the bar)
    let pipKeep = Math.ceil(vw - M - ((vw < 1100 ? vw - 28 : pipLeft) - 8));
    // drawing / chart key on the right edge
    const D = wins.drawing, dW = eff('drawing') === 'W' ? Math.min(WIN.drawing.w, vw - 2 * M) : 56;
    const top0 = Math.max(barB, cardB) + 8;
    // UI-W19: the 2D pad first, then the Drawing window (and its tab) 8 px below the pad's box; folding Drawing never moves the pad
    padLeft = 0; const padB = placePad(top0 - 8), cubeB = placeCube(top0 - 8);
    // inputs' width first: in Analysis 3D, View options on the right never reaches over it
    const I = wins.inputs, iW = eff('inputs') === 'W' ? Math.floor(Math.min(WIN.inputs.w, vw - 2 * M, vw * 0.4)) : 52;
    const iShown = shown('inputs') && !inPage, leftUsed = iShown ? iW + 2 * M : 0;
    // BPD-24 (#495) with BPD-27 (#449, UI-W3, Brian's 56a, TE-B-295): in Analysis 3D, View options (the ‹ › row and the four chart-type
    // buttons) and its tab sit on the right, 8 px under the cube's box, so the left edge holds Inputs alone; with the cube turned off,
    // 12 px under the top bar's band (the BPD-24 rule: never under the bar, its tab or the card)
    // BPD-49 (#697, UI-W3, UI-W16, UI-W19, UI-A24): the same on EVERY Analysis screen, 2D and 3D, the chart and every tab: View options
    // and its tab sit on the right edge, 8 px under the view control's box (the 2D pad, the cube, or the Required-wood curve's own pad,
    // which placePad doesn't place: it is only read here, never moved); with no view control on screen, 12 px under the top bar's band.
    // Truss places have no View options window (UI-W3) and keep the rule below.
    const V = wins.view, anal = P === 'analysis';
    let vTop = top0, vRB = 0;
    if (anal) {
      let vcB = Math.max(padB, cubeB);
      if (!vcB) for (const q of stage.querySelectorAll('.navpad')) if (!q.hidden && q.getClientRects().length) { const r = q.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.right > vw / 2) vcB = Math.max(vcB, Math.ceil(r.bottom)); }
      vTop = vcB ? vcB + 8 : Math.ceil(Math.max(barB, cardB) + 12);
      // never over Inputs on the left edge: its window, or its tab when Inputs is folded (a wide window wraps its rows instead)
      const iTab = !iShown && tabs.inputs && !tabs.inputs.hidden && tabs.inputs.getClientRects().length ? tabs.inputs.getBoundingClientRect() : null;
      const leftKeep = Math.max(M, leftUsed, iTab ? Math.ceil(iTab.right) + 8 : 0);
      Object.assign(V.style, { left: 'auto', right: M + 'px', top: vTop + 'px', width: 'auto', maxWidth: Math.max(0, Math.min(640, Math.floor(vw * 0.4), vw - M - leftKeep)) + 'px', maxHeight: 'none', bottom: 'auto' });   // UI-W15: 640 px, 40 % of the stage
      if (shown('view')) vRB = Math.ceil(V.getBoundingClientRect().bottom);
      if (tabs.view) { tabs.view.style.top = vTop + 'px'; tabs.view.style.left = Math.max(M, vw - M - (tabs.view.offsetWidth || 0)) + 'px'; if (!tabs.view.hidden && tabs.view.getClientRects().length) vRB = Math.max(vRB, Math.ceil(tabs.view.getBoundingClientRect().bottom)); }
    }
    // UI-W19 with BPD-27: the Drawing / Chart key window and its tab open 8 px under the lowest of the 2D pad, the cube (with Look from)
    // and, in Analysis 3D, View options
    const stackB = Math.max(padB, cubeB, vRB), dTop = stackB ? Math.max(top0, stackB + 8) : top0;
    // a folded PIP (or one the grip moved away): its tab lies on the bottom edge, just left of ⓘ (8 px gap), inside the reserve, so the
    // Drawing / Chart key window keeps its room down to ⓘ (WCAG 2.4.11, UI-W16) and the tab stays on screen; beside the open PIP it stands
    // on the right edge above ⓘ
    if (!pipBox) {
      pipTab.classList.add('pip-low');
      const tw = pipTab.offsetWidth || 90; tabTop = vh - 28;
      Object.assign(pipTab.style, { top: 'auto', right: '40px', left: 'auto', bottom: '0px' });
      pipTop = Math.min(tabTop, pipBox ? pipBox.t : Infinity); pipLeft = vw - 40 - tw; pipKeep = Math.ceil(vw - M - (pipLeft - 8));
    }
    // WCAG 2.4.11 (QA MUST on #550): with the 2D drawing on screen, the Drawing window also stops 8 px above 'How to use the drawing'
    // (#infoBtn, bottom right of the drawing) when the two share the right edge, so a short stage never hides it; the window scrolls.
    const dBot = Math.min(padB ? infoTop(vw - M - dW) : vh - M, pipTop - 8), dMax = Math.max(0, Math.min(vh - M, dBot) - dTop) + 'px';
    // a peeking Drawing window is placed by the window piece, beside its tab (UI-W17); its home is put back when the peek ends
    if (!D.classList.contains('peek')) Object.assign(D.style, { right: M + 'px', left: 'auto', top: dTop + 'px', width: dW + 'px', maxHeight: dMax, bottom: 'auto' });
    else Object.assign(D.style, { width: dW + 'px', maxHeight: dMax });
    const dShown = shown('drawing'), rightUsed = dShown ? dW + 2 * M : 0;
    // view options under the bar on the left (on every Analysis screen it is on the right, placed above)
    // BPD-22 (UI-W19, QA's 'the view control's + and − on top'): while a 2D pad (or, BPD-27, the cube) is on screen, View options also
    // stops 8 px left of it
    const vMax = Math.max(0, Math.min(vw - 2 * M - rightUsed, (padB || cubeB) && padLeft ? Math.floor(padLeft - 8 - M) : Infinity));
    if (!anal) Object.assign(V.style, { left: M + 'px', top: vTop + 'px', right: 'auto', width: 'auto', maxWidth: vMax + 'px', maxHeight: '', bottom: 'auto' });
    const vB = !anal && shown('view') ? V.getBoundingClientRect().bottom + 8 : top0;
    // inputs on the left edge, under the view options
    // UI-W15: up to 400 px and never over 40 % of the stage; the icons state is one 52 px column. A peek is placed by the piece (UI-W17).
    if (!I.classList.contains('peek')) Object.assign(I.style, { left: M + 'px', top: vB + 'px', bottom: M + 'px', width: iW + 'px', right: 'auto', maxHeight: 'none' });
    else Object.assign(I.style, { width: iW + 'px' });
    if (inPage) Object.assign(I.style, { left: M + 'px', top: top0 + 'px', bottom: M + 'px', width: (vw - 2 * M) + 'px', right: 'auto', maxHeight: 'none' });
    // sweep at the bottom, beside the inputs
    // UI-W15 (#534): the bar is up to 640 px AND never wider than 40 % of the stage; its count line ellipsises. Its floor is what the
    // words state needs (sweepNeed, measured with the theme's own frame), never past the stage's right edge (#532).
    const W = wins.sweep, sl = leftUsed || M, sCap = Math.floor(Math.min(WIN.sweep.w, vw * 0.4, vw - sl - M - Math.max(rightUsed, vw >= 1100 ? 370 : 0, pipKeep)));
    // When the cap leaves less than the words state needs, the bar opens one state smaller (UI-W16): icons, as on a phone. Only what is
    // shown changes: the person's saved state stays 'W', so a wider stage gives the words back. If the person asks for the words (⋯ or ›),
    // the bar may use the room beside the windows past the 40 % cap. Measured in the words state, in this same frame.
    let fit = '', need = 0;
    if (st.sweep === 'W' && (sweepPeek || !W.classList.contains('peek'))) {
      W.dataset.state = 'W'; need = sweepNeed();
      const room = sweepAsked ? Math.floor(vw - sl - M - Math.max(rightUsed, pipKeep)) : sCap;
      if (sweepPeek && room >= need) { sweepPeek = 0; W.classList.remove('peek'); need = sweepNeed(); }   // a wider stage: the words, no peek
      // #532 (UI-A2, UI-W15): after the stage narrows, a peek whose words no longer fit between the bar's left edge and the stage's right
      // edge closes and the icons come back, the same rule a fresh load applies at that width; the saved state stays 'W'
      if (sweepPeek && vw < sweepPeek && need > vw - sl - M) { sweepPeek = 0; W.classList.remove('peek'); }
      if (room < need && !sweepPeek) fit = 'I';
    }
    if (sweepPeek && (fit || st.sweep !== 'W')) sweepPeek = 0;
    W.classList.toggle('peek', !!sweepPeek || (st.sweep === 'T' && W.classList.contains('peek')));
    const fitWas = W.dataset.fit || '', foc = fit !== fitWas && W.contains(document.activeElement) ? document.activeElement : null;
    W.dataset.fit = fit; if (fit) W.dataset.state = 'I';
    if (fit && !fitWas) paintIcons('sweep');
    // the bar is already icons, so '‹ Shrink Sweep to icons' would do nothing you can see: hide it while the fit holds (UI-W15 1.5.13, QA note 2)
    { const sh = W.querySelector('.s-ph [data-step="shrink"]'); if (sh) sh.hidden = fit === 'I'; }
    // focus follows a resize switch between words and icons (UI-W15 1.5.13, QA note 1): Run sweep ↔ ▶, Sweep settings ↔ ⋯, and
    // anything else goes to the bar's first control, so it never drops to <body>
    if (foc && !(foc.offsetWidth > 0 && foc.getClientRects().length)) {
      const id = foc.id || '', ic = foc.dataset.ic || '';
      const pick = fit ? (id === 'runSweep' ? '[data-ic="run"]' : id === 'sweepMore' ? '[data-ic="grow"]' : '') : (ic === 'run' ? '#runSweep' : ic === 'grow' ? '#sweepMore' : '');
      const vis = e => !!e && e.offsetWidth > 0 && !e.closest('[hidden]');
      let t = pick ? W.querySelector(pick) : null;
      if (!vis(t)) t = [...W.querySelectorAll('button, summary, input, select')].find(vis);
      if (t) t.focus({ preventScroll: true });
    }
    const sW = fit || eff('sweep') !== 'W' ? 'auto' : need ? (sweepPeek ? Math.min(need, vw - sl - M) : sweepAsked ? Math.max(sCap, need) : sCap) : Math.max(sCap, Math.min(260, vw - sl - M));
    // the ⋯ peek (UI-W15 1.5.14) lies over the picture beside Inputs, at the words' own width; it never covers the top bar, the results
    // card, the view control (all at the top) or the bottom-right PIP reserve (360 x 240, UI-W7, UI-W16): when it would reach into the
    // reserve's column it sits 8 px above the reserve, and its height stops 8 px under the top row.
    let sB = M, sMax = Math.round(vh * .55);
    if (sweepPeek) { if (sl + sW > vw - 360) sB = 240 + 8; sMax = Math.max(0, Math.min(sMax, vh - sB - top0)); }
    Object.assign(W.style, { left: sl + 'px', bottom: sB + 'px', top: 'auto', width: typeof sW === 'number' ? sW + 'px' : sW, maxHeight: sMax + 'px', right: 'auto' });
    // BPD-49 update (TE-B-1807, UI-W15, UI-W16): on an Analysis screen View options ends 8 px above the sweep bar's top when the two share
    // a column, at any stage height; it keeps its place and width and its body scrolls (the window piece's .s-bd), never the bar
    if (anal && shown('view') && !V.classList.contains('peek') && W.getClientRects().length) {
      const sr = W.getBoundingClientRect(), vr = V.getBoundingClientRect();
      if (sr.left < vr.right && vr.left < sr.right && vr.bottom > sr.top - 8) V.style.maxHeight = Math.max(0, Math.floor(sr.top - 8 - vTop)) + 'px';
    }
    // BPD-49 update (QA's MUST on #728, WCAG 2.4.11): the Design history page (in #fsFill on an Analysis screen) starts 8 px under View
    // options (or its tab) on the right, so no control on it, the newest row's Load first, is ever under that window, and ends 8 px
    // above the bottom-edge windows (the sweep bar, the PIP and its tab), so a row brought into view never lands under them; it scrolls in
    // its own box. Other tabs keep their own fit (the charts, and the Members table's memFit).
    { const hp = document.querySelector('#fsFill > [data-panel="hist"]'), vEnd = anal && shown('view') ? Math.ceil(V.getBoundingClientRect().bottom) : vRB;
      const want = hp && anal && S.tab === 'hist' && vEnd ? Math.max(0, vEnd + 8) : 0;
      let low = 0;
      if (want) for (const e of [W, PIP, pipTab]) { if (!e || e.hidden || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(); if (r.height > 0 && r.top > vh * 0.4) low = Math.max(low, Math.ceil(vh - r.top + 8)); }
      // BPD-49 update 2 (TE-B-1816, UI Designer's MUST on #728, UI-A24, UI-W16): and it starts 8 px right of Inputs, its window when
      // open (any state) or its edge tab when folded, so neither ever covers Log current design, Clear history or a row's Compare box
      let lft = 0;
      if (want) {
        if (iShown && !I.classList.contains('peek') && I.getClientRects().length) lft = Math.max(lft, Math.ceil(I.getBoundingClientRect().right) + 8);
        const it = tabs.inputs;
        if (it && !it.hidden && it.getClientRects().length) { const r = it.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.left < vw / 2) lft = Math.max(lft, Math.ceil(r.right) + 8); }
      }
      const key = want + '/' + low + '/' + lft;
      for (const e of document.querySelectorAll('[data-panel="hist"]')) {
        if (e === hp && want) { if (e.dataset.vfit !== key) { e.dataset.vfit = key; Object.assign(e.style, { position: 'absolute', top: want + 'px', left: lft + 'px', right: '0px', bottom: low + 'px', width: 'auto', height: 'auto', paddingTop: '8px', paddingBottom: '8px' }); } }
        else if (e.dataset.vfit) { delete e.dataset.vfit; ['position', 'top', 'left', 'right', 'bottom', 'width', 'height', 'padding-top', 'padding-bottom'].forEach(k => e.style.removeProperty(k)); }
      }
    }
    // the PIP window: home in the reserve, or (phone) above the sweep bar, or where the grip put it
    if (pipAt) {
      const w = PIP.offsetWidth, h = PIP.offsetHeight;
      pipAt = { x: Math.max(0, Math.min(vw - w, pipAt.x)), y: Math.max(0, Math.min(vh - h, pipAt.y)) };
      Object.assign(PIP.style, { left: Math.round(pipAt.x) + 'px', top: Math.round(pipAt.y) + 'px', right: 'auto', bottom: 'auto' });
    } else {
      const sr = dock && W.getClientRects().length ? W.getBoundingClientRect() : null;
      const pb = Math.round(sr ? Math.max(PB, vh - sr.top + 8) : PB);
      Object.assign(PIP.style, { right: '36px', left: 'auto', top: 'auto', bottom: pb + 'px' });
      if (pipOpen && sr) PIP.style.height = Math.max(0, Math.min(pipWh, vh - pb - top0)) + 'px';
    }
    // the full results under the card
    const RS = wins.results;
    Object.assign(RS.style, { left: Math.max(M, Math.min(cl, vw - WIN.results.w - M)) + 'px', top: (cardB + 6) + 'px', width: Math.min(WIN.results.w, vw - 2 * M) + 'px', maxHeight: (vh - cardB - 16) + 'px', bottom: 'auto', right: 'auto' });
    // edge tabs
    if (tabs.inputs) { tabs.inputs.style.top = Math.max(vB, vh * .35) + 'px'; }
    if (tabs.drawing) { tabs.drawing.style.top = Math.max(dTop, vh * .35) + 'px'; }
    if (tabs.view && !anal) { tabs.view.style.left = (S.shell.bar === 'T' ? navR.right + 8 : M + 24) + 'px'; tabs.view.style.top = (cardDown ? top0 : barB) + 'px'; }
    if (tabs.sweep) { tabs.sweep.style.left = (leftUsed || 40) + 'px'; }
    // the picture fills the whole stage (UI-A3): only the page size changes it, never the windows
    const sig = vw + 'x' + vh;
    if (sig !== lastFree) { lastFree = sig; redrawSoon(); }
    // UI-D7 (1.5.15): Home follows Inputs. Opening, folding or restoring it, and opening or closing the Inputs page, re-fit the drawing at
    // once (30-drawing.js keeps a zoomed or panned view as it is). Only Inputs: no other window refits.
    const im = inputsMode();
    if (P === 'truss' && im !== lastIn) { const first = lastIn === null; lastIn = im; if (!first) { clearTimeout(redT); redT = setTimeout(() => A.redraw(), 0); } }
    if (pipMid === 'c') pipCentre();
    placeToasts();
  }
  // UI-W10 (#558, UIE-13): a toast never covers a control. Both toast boxes (the app's #toast and TrussSheets' .te-toast, which the Undo
  // toasts use) go to the bottom centre of the free part of the stage: the lowest band clear of every shown window, the results card,
  // the top bar, the edge tabs and every loose control (the 2D pad, How to use the drawing, a chart's note), centred in the widest gap
  // there (between the sweep bar and the right-edge stack, or above the bar when there is no gap). A long toast that fits nowhere at its
  // own width wraps to the widest gap. Placement only: nothing is saved, and the boxes keep their own look (sheets.js, ui.html).
  // a chart canvas takes the keyboard (UI-K3, tabindex 0) but is the picture under everything, not a control to keep clear of (BPD-36, #648)
  const TOAST_CTL = 'button, input, select, textarea, summary, a[href], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"]):not(canvas), .chartstate';
  function toastObstacles(skip) {
    const out = [], vw = innerWidth, vh = innerHeight;
    const vis = e => { if (!e || !e.isConnected || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return null;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null;
      return r.right > 0 && r.left < vw && r.bottom > 0 && r.top < vh ? r : null; };
    const boxes = Object.values(wins).concat(Object.values(tabs), [card, S.shell.bar === 'T' ? barTabBox : nav]).filter(Boolean);
    const shownBoxes = [];
    for (const e of boxes) { const r = vis(e); if (r) { out.push(r); shownBoxes.push([e, r]); } }
    for (const e of stage.querySelectorAll(TOAST_CTL)) {
      if (skip.some(t => t.contains(e))) continue;
      let r = vis(e); if (!r) continue;
      // a control inside a window counts only where the window shows it (a scrolled-away row is not on screen)
      const host = shownBoxes.find(([w]) => w.contains(e));
      if (host) { const h = host[1]; if (r.left >= h.left && r.right <= h.right && r.top >= h.top && r.bottom <= h.bottom) continue;
        const l = Math.max(r.left, h.left), t = Math.max(r.top, h.top), rr = Math.min(r.right, h.right), b = Math.min(r.bottom, h.bottom); if (rr <= l || b <= t) continue; r = { left: l, top: t, right: rr, bottom: b }; }
      else if (Object.values(wins).some(w => w.contains(e))) continue;   // inside a folded or empty window
      out.push(r);
    }
    return out;
  }
  // the gaps along one band [top, bottom) of the stage, left to right, each at least min px wide
  function toastGaps(obs, top, bottom, min) {
    const PAD = 6, vw = innerWidth, cut = obs.filter(r => r.top < bottom + PAD && r.bottom > top - PAD).map(r => [r.left - PAD, r.right + PAD]).sort((a, b) => a[0] - b[0]);
    const gaps = []; let x = M;
    for (const [l, r] of cut) { if (l - x >= min) gaps.push([x, l]); x = Math.max(x, r); }
    if (vw - M - x >= min) gaps.push([x, vw - M]);
    return gaps;
  }
  function placeToast(t, obs) {
    const vw = innerWidth, vh = innerHeight, cap = Math.min(560, vw - 32);
    // width: max-content keeps the toast at its own width (capped by maxWidth) wherever `left` puts it: a shrink-to-fit box
    // placed near the right edge would otherwise be squeezed to the room left of the viewport edge and wrap (FVL MUST on #579)
    Object.assign(t.style, { left: '', bottom: '', width: 'max-content', maxWidth: cap + 'px' });
    const at = (g, b, w) => { const cx = Math.round(Math.max(g[0] + w / 2, Math.min(g[1] - w / 2, (g[0] + g[1]) / 2))); Object.assign(t.style, { left: cx + 'px', bottom: b + 'px' }); t.dataset.placed = 'free'; };
    const w0 = Math.ceil(t.offsetWidth), h0 = Math.ceil(t.offsetHeight); if (!w0 || !h0) return;
    const top = 44, step = 4;
    // 1. its own size, in the lowest band that has a gap for it
    for (let b = M; vh - b - h0 >= top; b += step) {
      const g = toastGaps(obs, vh - b - h0, vh - b, w0).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
      if (g) { at(g, b, w0); return; }
    }
    // 2. wrapped to the widest gap that leaves at least 160 px, re-measured at that width
    for (let b = M; vh - b - h0 >= top; b += step) {
      const g = toastGaps(obs, vh - b - h0, vh - b, 160).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
      if (!g) continue;
      t.style.maxWidth = Math.floor(g[1] - g[0]) + 'px';
      const w = Math.ceil(t.offsetWidth), h = Math.ceil(t.offsetHeight);
      if (vh - b - h >= top && toastGaps(obs, vh - b - h, vh - b, w).some(q => q[0] <= g[0] + 1 && q[1] >= g[1] - 1)) { at(g, b, w); return; }
      t.style.maxWidth = cap + 'px';
    }
    // 3. no gap anywhere: just above the sweep bar, centred on the stage (the bar's controls stay clear)
    const sb = wins.sweep && wins.sweep.getClientRects().length ? wins.sweep.getBoundingClientRect() : null;
    Object.assign(t.style, { left: Math.round(vw / 2) + 'px', bottom: Math.round(sb ? vh - sb.top + 8 : M) + 'px' }); t.dataset.placed = 'above-bar';
  }
  // UI-W10 1.5.19 (UI Designer's MUST on #586): while the Inputs page is open the free part of the stage is the page itself, so a toast
  // sits in the page's title row, in the band between the word Inputs and ⤢, centred on the row; it is never over a box, card or switch of
  // the page. Words that don't fit the band end in an ellipsis (shell.css .in-page; only the words are cut, never the type, ART-T2), and
  // the full words stay in the box, so they stay its accessible name. Closing the page puts it back in its usual place.
  function placeToastsInPage(ts) {
    const row = wins.inputs.querySelector('.s-ph'), wt = row && row.querySelector('.wt');
    if (!row || !wt) return false;
    const tr = document.createRange(); tr.selectNodeContents(wt);   // the word itself: the title span stretches across the row
    const R = row.getBoundingClientRect(), l = tr.getBoundingClientRect().right + 8, r = pageBtn.getBoundingClientRect().left - 8, GAP = 8;
    // two toasts at once (the starter-sweep note and a change toast) share the band side by side, each shortened to its part
    const part = Math.floor((r - l - GAP * (ts.length - 1)) / ts.length);
    if (!(part >= 80)) return false;
    let x = l;
    ts.forEach(t => {
      t.classList.add('in-page');
      Object.assign(t.style, { width: 'max-content', maxWidth: part + 'px' });
      const w = Math.ceil(t.offsetWidth), h = Math.ceil(t.offsetHeight);
      // inside the row when it fits there (shell.css .in-page trims the padding so it does), else centred on it
      const top = h <= R.height ? Math.max(R.top, Math.min(R.bottom - h, R.top + (R.height - h) / 2)) : R.top + (R.height - h) / 2;
      const cx = Math.round(ts.length === 1 ? l + w / 2 + Math.max(0, (r - l - w) / 2) : x + w / 2);
      Object.assign(t.style, { left: cx + 'px', bottom: Math.round(innerHeight - top - h) + 'px' }); t.dataset.placed = 'page';
      x += w + GAP;
    });
    return true;
  }
  function placeToasts() {
    const ts = [document.getElementById('toast'), ...stage.querySelectorAll('.te-toast')].filter(t => t && !t.hidden && t.textContent.trim() !== '');
    [document.getElementById('toast'), ...stage.querySelectorAll('.te-toast')].forEach(t => { if (t) t.classList.remove('in-page'); });
    if (!ts.length) return;
    if (inPage && placeToastsInPage(ts)) return;
    const todo = ts;
    const all = [document.getElementById('toast'), ...stage.querySelectorAll('.te-toast')].filter(Boolean), obs = toastObstacles(all);
    todo.forEach(t => placeToast(t, obs));
  }
  let layT = 0, redT = 0;
  function layoutSoon() { cancelAnimationFrame(layT); layT = requestAnimationFrame(layout); }
  function redrawSoon() { clearTimeout(redT); redT = setTimeout(() => A.redraw(), 200); }
  window.addEventListener('resize', layoutSoon);
  if (window.ResizeObserver) { const ro = new ResizeObserver(layoutSoon); [wins.view, wins.sweep, card, nav].forEach(x => ro.observe(x));
    // BPD-27: a 3D box or its cube coming on screen (the 2D/3D switch, the cube turned on) places the cube at once
    document.querySelectorAll('#stage .navcube').forEach(c => { ro.observe(c); ro.observe(c.parentElement); });
    // BPD-27 fix (UI Designer's MUST on #610, UI-V7, UI-W19): Look from shown for the first time (the first switch to Truss 3D) lays out
    // again, so placeCube() sets it at the cube's bottom-right and the Drawing window opens 8 px under it
    const lfEl = document.getElementById('lookFrom'); if (lfEl) ro.observe(lfEl); }

  // ---------- places ----------
  H.setFs = key => { restore(); fsCore(key); if (key) fill(); };
  function go(p, fromBack) {
    if (!PLACES.includes(p)) return;
    const want = p === 'truss' ? '#sideSheet' : '#trackBody';
    if (p !== place()) { closePage(false); if (!fromBack) { S.shell.hist.push(place()); S.shell.hist = S.shell.hist.slice(-20); } S.shell.w[p].pip = S.shell.w[place()].pip; S.shell.place = p; pipArrive(p); save(); }   // one PIP trades places: its state goes along (UI-H8)
    if (A.fsEl !== want) H.setFs(want);
    paintNav(); paintWins();
  }

  // ---------- ☰ drawer: Look and controls ----------
  const look = el('details', 'dsec'); look.id = 'lookSec';
  look.innerHTML = `<summary class="dlab">Look and controls</summary>
    <span class="dlab" style="margin-top:6px">Theme</span>
    <div class="themerow"><select id="themeSel" aria-label="Theme"></select><span class="pill ogbadge" id="themeBadge" data-part="badge" data-slot="disp" title="The v61 look, kept as it was" hidden>OG</span></div>
    <span class="dnote" id="themeNote"></span>
    <span class="dlab" style="margin-top:6px">Sliders</span>
    <select id="sliderLookSel" aria-label="Slider look"><option value="a">A · stick in a tray</option><option value="b">B · calculator</option></select>
    <span class="dnote" id="sliderLookNote">The slider look is its own setting, not the window look. On the calculator screen the sliders are always B.</span>
    <label class="tsw"><input type="checkbox" id="swClassic"><span class="track"></span>Use the v61 page layout (reloads)</label>`;
  const kb = [...dockMenu.querySelectorAll('details.dsec')].find(d => /Keybinding|Mouse and keys/.test(d.querySelector('summary').textContent));
  if (kb) { kb.querySelector('summary').textContent = 'Mouse and keys'; look.appendChild(kb); kb.classList.add('sub'); }
  dockMenu.insertBefore(look, dockMenu.firstChild);
  // Built-in themes are reviewed CSS. A theme from a FILE is data only (tokens checked by formats.js, RMA-5/RMA-7; the pairs
  // by TrussThemeFile), never raw CSS (White Hat, TE-B-014; #197, #265). One file theme at a time, kept in memory only: it is
  // not saved, so a reload comes back on the built-in theme (nothing from a file ever reaches storage, WH-S1).
  let fileTheme = null;   // { id: 'file', name, vars: { '--te-ink': '#...' } }
  const FILE_ID = 'file';
  // OG is listed only once it's unlocked (UI-T6); the OG badge sits by the picker while OG is the look
  const themeList = () => THEME_LIST.filter(t => t.id !== 'og' || ogUnlocked());
  function paintThemeSel() {
    $('themeSel').innerHTML = themeList().map(t => `<option value="${escH(t.id)}">${escH(t.name)}</option>`).join('')
      + (fileTheme ? `<option value="${FILE_ID}">${escH(fileTheme.name)} (from a file)</option>` : '');
    $('themeSel').value = stage.dataset.theme;
    $('themeBadge').hidden = stage.dataset.theme !== 'og';
    $('themeNote').textContent = 'Themes change the look only. The meaning colours on the drawing (C red, T blue, zero grey, fails, passes) never change.'
      + (ogUnlocked() ? '' : ' The OG (v61) look unlocks after your first finished sweep, or after 20 minutes.');
  }
  // ONE theme path (Architecture Lead, TE-B-251). opts.save === false is a preview: it changes the look exactly as a pick
  // does, but leaves S.shell.theme, the saved state and #themeSel alone (the gallery, UI-G3 and UI-G4). layout() never saves.
  function applyTheme(id, opts) {
    const keep = !(opts && opts.save === false);
    let css = '';
    if (id === FILE_ID && !fileTheme) id = DEFAULT_THEME;   // a saved 'file' pick with no file loaded (a reload) falls back
    if (id === 'og' && keep && !ogUnlocked()) id = DEFAULT_THEME;   // UI-T6: OG only once it's unlocked (a saved 'og' falls back; a gallery preview may still show it, UI-G3)
    if (id !== 'wireframe' && id !== 'og' && id !== FILE_ID) { const t = THEME_LIST.find(x => x.id === id); if (t) css = THEME_PACK.files[t.css] || ''; else { id = DEFAULT_THEME; const d = THEME_LIST.find(x => x.id === id); css = d && d.css ? THEME_PACK.files[d.css] || '' : ''; } }
    themeStyle.textContent = css; stage.dataset.theme = id;
    // the theme's packed pictures (UI-T4, ART-H1 to H5; RMA-61): TrussPictures keeps them and sets or clears TrussDrawPics,
    // which the redraw below reads; pictures.css goes in one <style id="tePicCss">, empty for a theme without pictures
    // (keyed by the theme's css path, as THEME_PACK.files is: the Notebook variants share one entry; Wireframe, OG and a file theme get none)
    if (window.TrussPictures) {
      const pt = THEME_LIST.find(x => x.id === id), pk = pt && pt.css;
      window.TrussPictures.use(id, pk && THEME_PACK.pictures && Object.prototype.hasOwnProperty.call(THEME_PACK.pictures, pk) ? THEME_PACK.pictures[pk] : null);
      let pc = document.getElementById('tePicCss');
      if (!pc) { pc = document.createElement('style'); pc.id = 'tePicCss'; document.head.appendChild(pc); }
      pc.textContent = window.TrussPictures.css();
      pipSoon();   // the PIP draws through the same code: repaint it too, so it never keeps the old theme's pictures (ART-H5)
    }
    // a file theme sits on the Wireframe base: its tokens go on as inline variables (values only, set one by one, never a style string)
    for (const k of Array.from(stage.style)) if (k.startsWith('--te-')) stage.style.removeProperty(k);
    if (id === FILE_ID) for (const k of Object.keys(fileTheme.vars)) stage.style.setProperty(k, fileTheme.vars[k]);
    if (keep) { S.shell.theme = id; save(); if ($('themeSel')) { $('themeSel').value = id; $('themeBadge').hidden = id !== 'og'; } }
    tagAll(); lastFree = ''; layoutSoon();
  }
  // the shell's theme door for the gallery (CODE-F4): the built-in list, read-only, and a preview that saves nothing
  const themes = () => Object.freeze(THEME_LIST.map(t => Object.freeze({ id: t.id, name: t.name })).concat(fileTheme ? [Object.freeze({ id: FILE_ID, name: fileTheme.name + ' (from a file)', file: true })] : []));
  const previewTheme = id => applyTheme(id, { save: false });
  // the file door (#265): doc is a theme TrussFormats.open() accepted. Returns { ok, errors } ; ok applies it and picks it.
  // The pair check uses the built-in values the file doesn't set, read from the page with the file's own variables cleared.
  function loadThemeFile(doc) {
    const tokens = doc && doc.tokens && typeof doc.tokens === 'object' ? doc.tokens : {};
    // a file that sets no token would only rename Wireframe; the door refuses it itself, not only the Open button (Black Hat SEC-007 NOTE 3)
    if (!Object.keys(tokens).length) return { ok: false, errors: ['empty'], pairs: [] };
    const was = stage.dataset.theme;
    for (const k of Array.from(stage.style)) if (k.startsWith('--te-')) stage.style.removeProperty(k);
    stage.dataset.theme = FILE_ID;
    const cs = getComputedStyle(stage), defaults = {}, meaning = {};
    for (const k of Object.keys(TrussThemeFile.PAIRS.reduce((m, [a, b]) => (m[a] = m[b] = 1, m), {}))) defaults[k] = cs.getPropertyValue('--te-' + k).trim();
    // the meaning colours as the stage shows them: every theme but OG keeps ui.html's light set, and a file theme is never OG (ART-K14)
    for (const m of Object.keys(TrussThemeFile.MEANING)) meaning[m] = cs.getPropertyValue('--' + m).trim();
    stage.dataset.theme = was; if (was === FILE_ID && fileTheme) for (const k of Object.keys(fileTheme.vars)) stage.style.setProperty(k, fileTheme.vars[k]);
    const name = typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim().slice(0, 40) : String(doc.id || 'Theme');
    const r = TrussThemeFile.check(tokens, defaults, { name, builtIn: THEME_LIST.map(t => t.name).concat(['Wireframe', 'OG']) }, meaning);
    if (!r.ok) return r;
    fileTheme = { id: FILE_ID, name, vars: TrussThemeFile.vars(tokens) };
    paintThemeSel(); applyTheme(FILE_ID);
    return r;
  }
  $('themeSel').addEventListener('change', ev => applyTheme(ev.target.value));
  // the slider look (UIE-22; ART-W6, ART-O6, UI-I11): A stick in a tray (the default) or B calculator. A screen setting in S.sliderLook,
  // saved with the page (UI_ONLY: never in a bridge code or file); the Inputs sliders follow it (te-slider-look, 20-inputs.js)
  $('sliderLookSel').value = S.sliderLook === 'b' ? 'b' : 'a';
  $('sliderLookSel').addEventListener('change', ev => { S.sliderLook = ev.target.value === 'b' ? 'b' : 'a'; save(); document.dispatchEvent(new CustomEvent('te-slider-look')); });
  // ---------- toasts (UI-W10): one TrussSheets toast box for the shell and the app (step 2b's Undo toasts read it too) ----------
  const SH = window.TrussSheets || null; if (SH) SH.install(document);
  const toasts = SH ? SH.toasts(document) : { show() { return { close() {} }; }, hide() {} };
  // UI-W10 (#558): every toast is placed clear of the controls when it shows (placeToasts, above), and again on each layout()
  { const show0 = toasts.show; toasts.show = function (m) { const h = show0.call(this, m); placeToasts(); return h; }; }
  if (typeof MutationObserver !== 'undefined' && $('toast')) new MutationObserver(() => placeToasts()).observe($('toast'), { childList: true, characterData: true, subtree: true });
  // the app tells the shell about use ('tick') and finished sweeps ('sweep-finished'); the first unlock says so once
  // A tick changes S.shell.unlocks in memory only: it rides along with the next save() (every input change saves) and with
  // pagehide, so a quiet page writes nothing to storage on its own (the gallery's UI-G4 guard). A sweep or the unlock saves at once.
  const FOLD_MS = 300000;
  function foldUse(all) {   // move this visit's use time into the saved state: whole 5-minute blocks, or all of it
    const add = all ? useMs : Math.floor(useMs / FOLD_MS) * FOLD_MS; if (add <= 0) return false;
    const u = UNL.note(S.shell.unlocks, 'none', 0); u.usedMs += add; u.lastTickMs = null; S.shell.unlocks = u; useMs -= add; save(); return true;
  }
  function noteUnlock(ev) {
    if (!UNL) return false;
    if (!S.shell.unlocks || typeof S.shell.unlocks !== 'object') S.shell.unlocks = UNL.fresh();   // a damaged state reads as fresh (CODE-N2)
    const was = ogUnlocked(), now0 = Date.now();
    if (ev === 'tick') { if (lastTick !== null) useMs += Math.min(UNL.TICK_MAX_MS, Math.max(0, now0 - lastTick)); lastTick = now0; }
    else if (ev === 'sweep-finished') { S.shell.unlocks = UNL.note(S.shell.unlocks, ev, now0); save(); }
    const now = ogUnlocked();
    if (now && !was) { foldUse(true); paintThemeSel(); toasts.show({ text: 'OG (v61) look unlocked: ☰ › Look and controls › Theme', ms: 6000 }); }
    return now;
  }
  // use counts only while the page is on screen; a tick can add at most TrussUnlocks.TICK_MAX_MS, so a closed laptop adds nothing
  if (UNL) {
    noteUnlock('tick'); setInterval(() => { if (document.visibilityState === 'visible') noteUnlock('tick'); }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') noteUnlock('tick'); else foldUse(false); });
    window.addEventListener('pagehide', () => foldUse(false));
  }
  $('swClassic').addEventListener('change', ev => { if (ev.target.checked) { S.layout = 'classic'; save(); location.reload(); } });

  // ---------- the contract: data-slot / data-part, and the class names themes style ----------
  const PARTS = [['.nav', 'top-bar', 'ctl'], ['.nb', 'nav-button', 'ctl'], ['.vp', 'view-pill', 'ctl'], ['.swb', 'switch', 'ctl'], ['.s-b', 'button', 'ctl'], ['.s-ic', 'icon-button', 'ctl'],
    ['.tab', 'tab', 'ctl'], ['.seg', 'segmented', 'ctl'], ['.mrow', 'menu-row', 'ctl'], ['.tabE', 'edge-tab', 'ctl'], ['.stp', 'stepper', 'ctl'], ['g.dimlab', 'value-tag', 'ctl'],
    ['.s-pan:not(.res)', 'window', 'bg'], ['#dockMenu', 'sheet', 'bg'], ['.modalcard', 'sheet', 'bg'], ['.s-ph', 'window-title', 'bg'], ['.smut', 'label', 'bg'], ['.modal', 'scrim', 'bg'],
    ['.res', 'results', 'disp'], ['.toast', 'toast', 'disp'], ['.pill', 'badge', 'disp'], ['.badge', 'count-badge', 'disp'], ['table', 'table', 'disp'], ['#draw', 'drawing', 'disp'],
    ['#c3d', 'drawing', 'disp'], ['.progress', 'progress', 'disp']];
  const ON_Q = '.seg button, [role="tab"], [role="radio"], .s-b, .s-ic, .nb, .tab';
  function tagAll() {
    stage.querySelectorAll('.btn:not(.s-b)').forEach(b => { b.classList.add('s-b'); if (!b.classList.contains('ghost')) b.classList.add('dark'); });
    stage.querySelectorAll('[role="tab"]:not(.tab)').forEach(b => b.classList.add('tab'));
    stage.querySelectorAll('table:not(.tt)').forEach(t => t.classList.add('tt'));
    PARTS.forEach(([q, part, slot]) => stage.querySelectorAll(q).forEach(e => { if (!e.dataset.part) { e.dataset.part = part; e.dataset.slot = slot; } }));
    stage.querySelectorAll(ON_Q).forEach(e => { const on = ['aria-pressed', 'aria-checked', 'aria-selected'].some(a => e.getAttribute(a) === 'true'); if (e.hasAttribute('aria-pressed') || e.hasAttribute('aria-checked') || e.hasAttribute('aria-selected')) e.classList.toggle('on', on); });
  }
  let tagT = 0;
  new MutationObserver(ms => {
    for (const m of ms) if (m.type === 'attributes' || [...m.addedNodes].some(n => n.nodeType === 1 && !(n instanceof SVGElement && n.tagName !== 'svg'))) { cancelAnimationFrame(tagT); tagT = requestAnimationFrame(tagAll); return; }
  }).observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-checked', 'aria-selected'] });

  // ---------- the view options' icons follow their boxes; Esc no longer leaves the place ----------
  R.drawopts.addEventListener('change', () => { if (S.shell.w[place()].view === 'I') paintIcons('view'); });

  // ---------- F6 (UI-K2, UI-K1; UIE-18): window to window, in one order in every view ----------
  // F6 goes to the next window, Shift+F6 to the one before, in UI-K1's order: top bar, results card, Inputs, the picture, the view control,
  // View options, Drawing (Chart key), sweep bar, PIP, ⓘ. Each stop is the window (or its edge tab when it is folded) and focus lands on its
  // first control. Skipped: anything not on screen, and everything while a dialog, sheet or the gallery has focus (they keep their keys).
  // Taken in the capture phase, so F6 no longer runs the drawing's v61 Home view (UI-K2: Home view is Home, double-click middle or ⌂).
  const F6_Q = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea, summary, [tabindex]:not([tabindex="-1"])';
  const onScreen = e => { if (!e || !e.isConnected || e.hidden || e.closest('[hidden]') || e.closest('[inert]') || !e.getClientRects().length) return false;
    const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const c = getComputedStyle(e); return c.visibility !== 'hidden' && c.display !== 'none'; };
  const winOrTab = id => wins[id] && onScreen(wins[id]) ? wins[id] : tabs[id] && onScreen(tabs[id]) ? tabs[id] : null;
  // the 2D drawing's stop gets a name (UI-K4, BPD-44, #667); its inner svg keeps its own label. A group, so the name is one a screen reader reads
  { const dw = $('drawWrap'); if (dw && !dw.hasAttribute('aria-label')) { dw.setAttribute('role', 'group'); dw.setAttribute('aria-label', '2D drawing of the bridge'); } }
  function f6Stops() {
    const pic = ['#drawWrap', '#c3d', '#tradeCanvas'].map(q => stage.querySelector(q)).concat([...stage.querySelectorAll('#fsFill canvas')]).find(onScreen) || null;
    const ctl = [...stage.querySelectorAll('.navpad button, .navcube button')].find(onScreen) || null;
    return [S.shell.bar === 'T' ? barTabBox : nav, card, winOrTab('inputs'), pic, ctl, place() === 'analysis' ? winOrTab('view') : null, winOrTab('drawing'),
      winOrTab('sweep'), S.shell.w[place()].pip !== 'T' && onScreen(PIP) ? PIP : pipTab, $('infoBtn')].filter(onScreen);
  }
  function f6Target(stop) {
    if (stop.matches(F6_Q) || stop === $('drawWrap') || stop.tagName === 'CANVAS') return stop;
    return [...stop.querySelectorAll(F6_Q)].find(onScreen) || null;
  }
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'F6' || ev.ctrlKey || ev.altKey || ev.metaKey || ev.defaultPrevented) return;
    const a = document.activeElement;
    if (a && a.closest && a.closest('#gallery, dialog, [role="dialog"], .modal, #dockMenu, .te-sheet')) return;
    const stops = f6Stops().filter(f6Target); if (!stops.length) return;
    ev.preventDefault(); ev.stopPropagation();
    // the innermost stop that holds the focus (the 2D pad sits inside the picture); the PIP's window and its tab are one stop
    const cur = stops.findLastIndex(e => e.contains(a) || (e === PIP && pipTab.contains(a)) || (e === pipTab && PIP.contains(a)));
    const n = stops.length, next = cur < 0 ? (ev.shiftKey ? n - 1 : 0) : (cur + (ev.shiftKey ? n - 1 : 1)) % n;
    // a stop that can't take focus (e.g. a chart canvas with no tabindex, as #tradeCanvas in Analysis 2D) is passed over, so F6 never sticks
    // (UI-K1, TE-B-1337: F6 stayed on 'Show Inputs' in Analysis 2D)
    for (let k = 0, i = next; k < n; k++, i = (i + (ev.shiftKey ? n - 1 : 1)) % n) {
      const t = f6Target(stops[i]); if (!t) continue;
      t.focus({ preventScroll: true }); if (document.activeElement === t) break;
    }
  }, true);

  // ---------- start ----------
  // ---------- UI-A23: only content can be highlighted (BPD-42, #673, TE-B-1493) ----------
  // shell.css makes the app's own words unselectable and turns copyable blocks back on. Here: (1) Esc clears a highlight that is
  // outside a text box; it never stops the key, so a pop-up open at the time closes as usual (UI-W8). Ctrl+C and every other
  // browser key are left alone (UI-K5). (2) A drag that starts in a copyable block stays inside that block: its far end is held at
  // the block's edge. The click on empty picture that clears a highlight is the pictures' own (app/30-drawing.js, hlPics).
  const HL_BLOCK = '#stats, #msgs, table, .bugcard .kv, [data-copy]';
  const hlBox = e => !!e && (e.tagName === 'TEXTAREA' || e.tagName === 'INPUT' || e.isContentEditable);
  const hlSel = () => { const g = window.getSelection && getSelection(); return g && g.rangeCount && !g.isCollapsed && !hlBox(document.activeElement) ? g : null; };
  window.addEventListener('keydown', ev => { if (ev.key === 'Escape' && hlSel()) getSelection().removeAllRanges(); }, true);
  document.addEventListener('selectionchange', () => {
    const g = hlSel(); if (!g) return;
    const elOf = n => n && (n.nodeType === 1 ? n : n.parentElement), blk = elOf(g.anchorNode) && elOf(g.anchorNode).closest(HL_BLOCK);
    if (!blk || blk.contains(g.focusNode)) return;
    const fwd = !!(g.anchorNode.compareDocumentPosition(g.focusNode) & Node.DOCUMENT_POSITION_FOLLOWING), r = document.createRange(); r.selectNodeContents(blk);
    g.setBaseAndExtent(g.anchorNode, g.anchorOffset, fwd ? r.endContainer : r.startContainer, fwd ? r.endOffset : r.startOffset);
  });
  applyTheme(S.shell.theme); paintThemeSel();
  if (place() === 'analysis' && pipGone()) { pipArrive('analysis'); save(); }   // a first visit that opens in Analysis (UI-H9)
  go(place(), true);
  setTimeout(() => { paintCard(); paintNav(); lastFree = ''; layout(); }, 60);
  window.__shell = { go, setState, applyTheme, layout, get themes() { return themes(); }, previewTheme, loadThemeFile, noteUnlock, ogUnlocked, toasts, get unlockState() { return UNL ? unlockState() : null; }, get state() { return S.shell; }, inputsMode, get inputsPage() { return inPage; }, get pipAt() { return pipAt; }, get pipHome() { return pipFreeBox; },
    // BPD-41 (UI-D7 1.5.24, Brian D30.1 b): the PIP's DEFAULT home box, the bottom-right 360 x 240 reserve in viewport px, whatever the
    // PIP's state (open, icons or tab) and wherever the grip moved it. Home checks this box; it never reads where the PIP is now.
    get pipDefault() { return { l: innerWidth - WIN.pip.w, t: innerHeight - WIN.pip.h, r: innerWidth, b: innerHeight }; } };
}
})();
