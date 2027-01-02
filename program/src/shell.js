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
  // UIE-25 (UI-W7): the PIP's title is what it shows now; paintPip keeps it (below). No 'PIP' in any words people see.
  const TXT = window.TrussStrings.t, pipNow = { title: TXT('pip.name.any') };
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
      // and its ◂ ⧉ ‹what it shows› tab is on screen in every state once it has first opened (UI-H9). w x h is the reserve; the window itself is the reserve less its tab and ⓘ (layout)
      pip: { home: 'right', title: () => pipNow.title, glyph: '⧉', w: 360, h: 240, movable: true },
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
    sweepIcons: [{ ic: 'run', g: '▶', label: 'Run the sweep' }, { ic: 'resume', g: '▮▶' }, { ic: 'grow', g: '⋯', label: 'Show the sweep' }],
  };
  const PLACES = TABLE.places, STATES = ['W', 'I', 'T'];
  const DEF = { place: PLACES[0], bar: 'W', hist: [], theme: DEFAULT_THEME, w: TABLE.states };
  const sh0 = S.shell && typeof S.shell === 'object' ? S.shell : {};
  if (!sh0.w && innerWidth < 700) { DEF.w = TABLE.phoneStates; DEF.bar = 'I'; }   // a phone starts with the picture
  // UI-W15 (#470): on a stage under 1100 px the side windows' default home is icons, so Inputs starts as icons there too
  // (Drawing already does). Only the defaults change: a saved layout (the person's own) wins, and a resize never moves a window.
  // BPD-19 (TE-B-701): the same in Analysis, where the right-edge window (Chart key) opened in words; Analysis' Inputs is already a tab.
  // UIE-18: there the PIP also starts as its tab (the ◂ ⧉ PIP tab is always on screen, UI-W7), so the sweep bar keeps its room
  else if (!sh0.w && innerWidth < 1100) { DEF.w = JSON.parse(JSON.stringify(TABLE.states)); DEF.w.truss.inputs = 'I'; DEF.w.analysis.drawing = 'I'; DEF.w.truss.pip = 'T'; DEF.w.analysis.pip = 'T'; }
  S.shell = { place: PLACES.includes(sh0.place) ? sh0.place : DEF.place, bar: STATES.includes(sh0.bar) ? sh0.bar : DEF.bar,
    hist: Array.isArray(sh0.hist) ? sh0.hist.filter(p => PLACES.includes(p)).slice(-20) : [], theme: typeof sh0.theme === 'string' ? sh0.theme : DEF.theme, w: {},
    unlocks: window.TrussUnlocks ? window.TrussUnlocks.fresh() : null };
  if (typeof sh0.scenes === 'boolean') S.shell.scenes = sh0.scenes;   // Scene transitions (UI-M6): kept only once the person has used the switch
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
  // UIE-25 (UI-H9): which of the PIP's first times are past, saved with the layout: 0 none (no PIP and no tab yet), 1 the first time in
  // Analysis, 2 the first return to Truss too. A saved PIP state from before 1.5.40 (no pipFirst) counts as past both.
  S.shell.pipFirst = [0, 1, 2].includes(sh0.pipFirst) ? sh0.pipFirst : sh0.w && PLACES.some(p => sh0.w[p] && STATES.includes(sh0.w[p].pip)) ? 2 : 0;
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
  // ---------- the restless bridge's badge, note and switch (BPD-62, #144; UI-M4, UI-M2, UI-M6). What it does and when is app/97-restless.js ----------
  // The badge is the state badge's restless form (UI-A11, UI-M4), under the results card on Truss: 'Restless bridge · That's my bridge ✓',
  // and '✓ LOADED' once that is pressed. The rest of UI-A11's badge isn't built yet, so in every other state there is none.
  const RB = window.TrussRestless || null; let rbNow = { running: false, note: null }, rbKept = false, noteT = 0, badgeW = 0, badgeBox = null;   // badgeW, badgeBox: its widest form's width and place on this visit
  const badge = el('div', 'te-state'); badge.id = 'stateBadge'; badge.hidden = true;
  const badgeT = el('span', 'te-state-t'), badgeB = el('button', 'btn sm', TXT('restless.badge.mine')); badgeT.setAttribute('role', 'status'); badgeB.type = 'button'; badgeB.id = 'myBridge'; badge.append(badgeT, badgeB);
  const noteEl = el('div', 'te-rnote'); noteEl.id = 'restlessNote'; noteEl.setAttribute('role', 'status');
  const noteT1 = el('span'), noteT2 = el('span', 'te-vh'); noteT1.setAttribute('aria-hidden', 'true'); noteEl.append(noteT1, noteT2);
  const rbRow = el('label', 'tsw'), rbSw = el('input'); rbSw.type = 'checkbox'; rbSw.id = 'swRestless'; rbRow.append(rbSw, el('span', 'track'), TXT('restless.menu.switch'));
  if (RB && $('swHelp')) $('swHelp').closest('label').after(rbRow);
  stage.append(nav, barTabBox, card, badge, noteEl, dockMenu);
  // Scene transitions (UIE-27, #143; UI-M5, UI-M6): the switch in ☰ › View and display. src/scenepaint.js paints them; the top bar's click plays them.
  // They come to everyone in beta.4 (Brian D76.2 a): until then none plays by itself, but the switch turns them on for anyone. The beta.4
  // pull request makes this true. tests/ui/scene.mjs checks the page as it ships.
  const SCENES_BY_ITSELF = false, scenesOn = () => typeof S.shell.scenes === 'boolean' ? S.shell.scenes : SCENES_BY_ITSELF;
  const scRow = el('label', 'tsw'), scSw = el('input'); scSw.type = 'checkbox'; scSw.id = 'swScenes'; scSw.checked = scenesOn(); scRow.append(scSw, el('span', 'track'), TXT('scene.menu.switch'));
  if ($('swHelp')) (rbRow.isConnected ? rbRow : $('swHelp').closest('label')).after(scRow);
  scSw.addEventListener('change', () => { S.shell.scenes = scSw.checked; if (!scSw.checked && scene) scene.end(); save(); });
  let scene = null;   // made once the small view is there: the scene lies right under it
  function paintBadge() {
    const run = rbNow.running, on = place() === 'truss' && !inPage && (run || rbKept), had = badge.contains(document.activeElement);
    const t = run ? TXT('restless.badge.on') : TXT('restless.badge.loaded'); if (badgeT.textContent !== t) badgeT.textContent = t;
    badgeB.hidden = !run; badge.hidden = !on;
    if (had && !(on && run)) card.focus({ preventScroll: true });   // the key that had focus is gone (UI-K2: never <body>)
  }
  // the note, by the ✎ tag of what changed, clear of every window, control and other tag where there is room. It takes no pointer and no focus.
  function paintNote(n) {
    clearTimeout(noteT);
    if (!n) { noteEl.classList.remove('on'); noteT = setTimeout(() => { noteT1.textContent = noteT2.textContent = ''; }, 300); return; }
    noteT1.textContent = n.text; noteT2.textContent = ' ' + n.said;
    const tag = document.querySelector(`#draw .dimlab[data-var="${n.tag}"]`), b = tag || document.querySelector('#draw .mem') || $('draw'), r = b.getBoundingClientRect();
    const w = noteEl.offsetWidth, h = noteEl.offsetHeight, cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, G = 12;
    const obs = toastObstacles([]).concat([...document.querySelectorAll('#draw .dimlab, #draw [data-callout] rect')].filter(g => g !== tag).map(g => g.getBoundingClientRect()));   // the result callouts too (BPD-68)
    const fit = ([x, y]) => [Math.max(M, Math.min(innerWidth - M - w, x)), Math.max(M, Math.min(innerHeight - M - h, y))];
    const spots = [[cx - w / 2, r.top - G - h], [cx - w / 2, r.bottom + G], [r.right + G, cy - h / 2], [r.left - G - w, cy - h / 2]].map(fit);
    const [x, y] = spots.find(([x, y]) => !obs.some(q => x < q.right && x + w > q.left && y < q.bottom && y + h > q.top)) || spots[0];
    Object.assign(noteEl.style, { left: Math.round(x) + 'px', top: Math.round(y) + 'px' }); noteEl.classList.add('on');
  }
  badgeB.addEventListener('click', () => { rbKept = true; RB.mine(); });
  rbSw.addEventListener('change', () => { rbKept = false; RB.turn(rbSw.checked); });


  const place = () => S.shell.place;
  const sw = (which, d) => `<span class="swb">${SWP[which + (d === '3d' || d === 'c3' ? '3' : '2')]}<button type="button" style="left:0" data-sw="${which}:2" aria-label="${which === 't' ? 'Truss' : 'Analysis'} in 2D" aria-pressed="${!(d === '3d' || d === 'c3')}" title="${which === 't' ? 'Truss' : 'Analysis'} in 2D"></button><button type="button" style="right:0" data-sw="${which}:3" aria-label="${which === 't' ? 'Truss' : 'Analysis'} in 3D" aria-pressed="${d === '3d' || d === 'c3'}" title="${which === 't' ? 'Truss' : 'Analysis'} in 3D"></button></span>`;
  function passCount() { try { let n = 0; for (const r of A.rows) if (r.passes) n++; return n; } catch (e) { return 0; } }
  let navAna = null;   // the 2D/3D mode the bar was last painted for (#835)
  function paintNav() {
    navAna = S.anaMode;
    const P = place(), st = S.shell.bar, words = st === 'W', tOn = P === 'truss';
    // the innerHTML below replaces the view buttons: the one that had focus gets it back (#782, UI-K2, WCAG 2.4.3)
    const had = vpT.contains(document.activeElement) || vpA.contains(document.activeElement) ? document.activeElement : null;
    const same = had && (had.id ? '#' + had.id : had.dataset.sw ? `[data-sw="${had.dataset.sw}"]` : `[data-go="${had.dataset.go}"]`);
    nav.hidden = st === 'T'; barTabBox.hidden = st !== 'T';
    if (st === 'T') { if (menuBtn.parentNode !== barTabBox) barTabBox.prepend(menuBtn); }
    else if (menuBtn.parentNode !== nav) nav.prepend(menuBtn);
    vpT.className = 'vp ' + (tOn ? 'on' : 'off'); vpA.className = 'vp ' + (tOn ? 'off' : 'on');
    vpT.innerHTML = (words ? `<button type="button" class="lab" data-go="truss" aria-pressed="${tOn}">Truss</button>` : '') + sw('t', S.anaMode);
    const n = passCount();
    vpA.innerHTML = (words ? `<button type="button" class="lab" data-go="analysis" aria-pressed="${!tOn}">Analysis${n ? ` <span class="badge" title="designs that pass in the sweep">${n.toLocaleString()}</span>` : ''}</button>` : '') + sw('a', S.tab === 'c3' ? 'c3' : 'trade')
      + (words ? `<button type="button" class="lab" data-go="analysis" id="navLast" title="The analysis tab you were on">${TABNAME[S.tab] || ''}</button>` : '');
    if (same) { const e = nav.querySelector(same); if (e) e.focus({ preventScroll: true }); }
    backBtn.disabled = !S.shell.hist.length;
    growBar.hidden = st === 'W'; foldBar.setAttribute('aria-label', st === 'W' ? 'Shrink the top bar to icons' : 'Shrink the top bar to a tab');
    growBar.setAttribute('aria-label', 'Grow the top bar to words and icons');
    barTab.textContent = `› ${P === 'truss' ? 'Truss' : 'Analysis'} · ${(P === 'truss' ? S.anaMode === '3d' : S.tab === 'c3') ? '3D' : '2D'}`;
    barTab.setAttribute('aria-label', barTab.textContent.slice(2) + ', show the top bar');   // the words shown, without the ›, then what it does (#1010, WCAG 2.5.3)
    foldBar.setAttribute('aria-expanded', 'true'); barTab.setAttribute('aria-expanded', 'false');   // each is there only in that state (#242, WCAG 4.1.2)
    tagAll(); layoutSoon();
  }
  // UI-M5: a scene plays from here only, and only when the place changes: never from go() itself, which the small view's swap and ← call too.
  // The leaving picture is taken before anything changes.
  nav.addEventListener('click', ev => {
    const g = ev.target.closest('[data-go]'), s = ev.target.closest('[data-sw]'), was = place(), to = g ? g.dataset.go : s ? (s.dataset.sw[0] === 't' ? 'truss' : 'analysis') : was;
    const leaving = scene && scenesOn() && to !== was ? scene.take(was, inPage) : null;
    navGo(g, s); if (leaving) scene.play(leaving);
  });
  function navGo(g, s) {
    if (g) { go(g.dataset.go); return; }
    if (s) {
      const [w, d] = s.dataset.sw.split(':');
      if (w === 't') { const b = $('anaSwitch').querySelector(`[data-ana="${d}d"]`); if (b && S.anaMode !== d + 'd') b.click(); go('truss'); }
      else { const b = $('chartDimDock').querySelector(`[data-cd="${d === '3' ? 'c3' : 'trade'}"]`); go('analysis'); if (b) b.click(); }
      paintNav(); return;
    }
  }
  backBtn.addEventListener('click', () => { const p = S.shell.hist.pop(); if (p) go(p, true); });
  // the pressed key is gone when the bar folds to its tab, opens from it or grows to words: focus goes to the key that undoes the step (UI-K2: never <body>; #242)
  foldBar.addEventListener('click', () => { S.shell.bar = S.shell.bar === 'W' ? 'I' : 'T'; save(); paintNav(); if (S.shell.bar === 'T') barTab.focus({ preventScroll: true }); });
  growBar.addEventListener('click', () => { S.shell.bar = 'W'; save(); paintNav(); foldBar.focus({ preventScroll: true }); });
  barTab.addEventListener('click', () => { S.shell.bar = 'I'; save(); paintNav(); foldBar.focus({ preventScroll: true }); });

  // ---------- results card (top centre) ----------
  function paintCard() {
    const res = A.res; if (!res) return;
    const tag = S.anaMode === '3d' ? ' <span class="badge">3D</span>' : '';
    const nr = A.noResult;   // UI-I10: a value or the shape breaks the limits table: No result with the note's first line, no kg, no PASS
    // pill first, the summary cut to the normal card's width with an ellipsis (UI-I10, UI-W2, UI-W19: the card never grows past the
    // stage); the full line is the card's accessible name and is in the ▾ Results window (#522, UI Designer and QA MUST, TE-B-625/628)
    if (nr) { card.innerHTML = `<span class="pill"><span aria-hidden="true">⟂</span> No result</span><span class="nrsum">${A.escH(nr.summary)}</span>${tag} <span aria-hidden="true">▾</span>`; card.setAttribute('aria-label', 'No result. ' + nr.summary); tagAll(); layoutSoon(); return; }
    const need = (S.load.mBook1 + S.load.mBook2) * S.mat.FS, s = res.stable;   // after 'No result', which reads no value of the design (SEC-017)
    card.removeAttribute('aria-label');
    const lim = t => `<span class="lim">${t}</span>`;   // the limit of a number that passes: what fitTop() may hide; one that fails keeps its limit (UI-W2, UI-A17)
    card.innerHTML = s
      ? `<span>Σ ${res.wood.toFixed(0)} mm · <span class="${res.capKg >= need - 1e-9 ? '' : 'bad'}">${res.capKg.toFixed(1)} ${res.capKg >= need - 1e-9 ? lim('≥ ' + need.toFixed(1)) : '< ' + need.toFixed(1)} kg</span> · <span class="${res.deflOK ? '' : 'bad'}">${res.midDefl.toFixed(3)} ${res.deflOK ? lim('≤ ' + S.opts.deflLimit) : '> ' + S.opts.deflLimit} mm</span></span><span class="pill ${res.passes ? 'ok' : 'bad'}">${res.passes ? '✓ PASSES' : '✕ FAILS'}</span>${tag} <span aria-hidden="true">▾</span>`
      : `<span>no capacity: the truss is a mechanism</span><span class="pill bad">✕ UNSTABLE</span>${tag} <span aria-hidden="true">▾</span>`;
    tagAll(); layoutSoon();
  }
  card.addEventListener('click', () => { setState('results', S.shell.w[place()].results === 'W' ? 'T' : 'W'); });
  const H = A.hooks, keyCore = H.renderKey, sweepCore = H.renderSweep, fsCore = H.setFs;
  let togReady = false;   // the drawing toggles (below) follow every render once they exist
  // #835 (UI-A7): the mode changed with no press on the bar (a file, a kept copy): its Truss key follows. In Analysis only that key is
  // painted, in place: a whole paintNav() would also rename the last button after the open tab, and Members has no name there yet.
  function litTruss() {
    if (place() === 'truss') { paintNav(); return; }
    navAna = S.anaMode; const k = navAna === '3d' ? '3' : '2', box = vpT.querySelector('.swb'); if (!box) return;
    box.querySelector('svg').outerHTML = SWP['t' + k];
    box.querySelectorAll('[data-sw]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sw === 't:' + k)));
  }
  H.renderKey = () => { try { keyCore(); } finally { paintCard(); } if (navAna && navAna !== S.anaMode) litTruss(); if (togReady) paintToggles(); if (typeof pipSoon === 'function') pipSoon(); };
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
    const ph = `<div class="s-ph">${w.movable === true ? '<span class="grip" aria-hidden="true">⋮⋮</span>' : ''}<span class="wt"></span><span class="stp"><button type="button" class="s-ic sm" data-step="shrink"></button><button type="button" class="s-ic sm" data-step="grow"></button></span></div>`;
    // UI-W6: the sweep bar is one row, with no title line: its parts, then the state keys at the row's right end (also last in the Tab order)
    s.innerHTML = (id === 'sweep' ? `<div class="s-line1"><div class="s-sum"></div>${ph}</div>` : ph) + '<div class="s-bd"></div><div class="s-icons" role="toolbar"></div>';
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
  // Words state: the drawing at a constant height (UI-H8), whatever it shows; icons state: the numbers and ⧉; tab: ◂ ⧉ ‹what it shows›. The tab is
  // on screen in every state (UI-W7): it shows the PIP, or folds it back to the tab. Nothing in the window is a control but the tab, the
  // state keys, the ⋮⋮ grip (UI-W20: a drag moves the window; in memory only, like a peek, so nothing new is saved), and UIE-24's ▾ picker,
  // ⛶ (Analysis only) and the picture as one swap stop (Truss only), below.
  // Layer order, set once in shell.css (--te-z-*): stage < scene < PIP < windows < dialogs.
  const PIP = wins.pip, pipTab = tabs.pip;
  if (window.TrussScenePaint) scene = window.TrussScenePaint.create({ stage, before: PIP, nav, bar: () => [wins.sweep, tabs.sweep].find(e => e && e.getClientRects().length) || null, home: pipHomeBox, app: A, motion: window.TrussSceneMotion });
  // the open small view's box in its corner, in the stage's px: where it would be while it is closed (layout() places the real one)
  function pipHomeBox() { const w = Math.min(TABLE.windows.pip.w - 36, innerWidth - 48), h = Math.min(TABLE.windows.pip.h - 40, innerHeight - 100); return { x: innerWidth - 36 - w, y: innerHeight - 40 - h, w, h }; }
  let inPage = false;   // the full-screen Inputs page is open (below)
  PIP.querySelector('.s-bd').innerHTML = '<svg class="te-pip-draw" id="pipDraw" role="img" aria-label="The loaded bridge, drawn small" preserveAspectRatio="xMidYMid meet"></svg><canvas class="te-pip-view3" id="pipView3" hidden></canvas><canvas class="te-pip-chart" id="pipChart" hidden></canvas><div class="te-pip-inputs" id="pipInputs" hidden></div><div class="te-pip-tape" id="pipTape" hidden></div><div class="te-pip-num" id="pipNum"></div>';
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
  // UI-H10: the bridge is drawn in 3D when the top bar's Truss switch says 3D (a preview: when that design was worked out in 3D)
  const pipIs3 = () => (pipPrev ? pipPrev.S : S).anaMode === '3d';
  // the picture's element now: the chart's canvas, the 3D bridge's canvas, the 2D drawing's <svg> or the Inputs page's box
  const pipPics = () => [$('pipDraw'), $('pipView3'), $('pipChart'), $('pipInputs')], pipPic = () => pipPics().find(e => !e.hasAttribute('hidden')) || $('pipDraw');
  function paintPip() {
    pipFollow();
    const st = pipS(), open = st === 'W' || PIP.classList.contains('peek');
    // UIE-24 part 2: the PIP shows the chart small (TrussApp.chartInto) when the chart is picked and no chart preview is on; else the bridge
    const chart = PIP_CHARTS.includes(pipWhat()) && !pipPrev, cv = $('pipChart'), inp = pipWhat() === 'inputs' && !pipPrev;
    const prev = !!pipPrev, tape = $('pipTape'), in3 = !chart && !inp && pipIs3(), svg = chart ? cv : inp ? $('pipInputs') : in3 ? $('pipView3') : $('pipDraw');
    // the hidden ATTRIBUTE (QA's MUST on #751): an <svg> has no .hidden property, so .hidden = true set only an expando and #pipDraw kept its box
    const had = pipPics().includes(document.activeElement) && document.activeElement !== svg;
    pipPics().filter(e => e !== svg).forEach(e => { e.toggleAttribute('hidden', true); e.removeAttribute('tabindex'); e.removeAttribute('aria-label'); }); svg.toggleAttribute('hidden', false); if (!chart) pipHit = null;
    PIP.classList.toggle('pip-prev', prev); tape.hidden = !prev; tape.textContent = prev ? 'NOT LOADED' : '';
    // UIE-24 (UI-H8): in Truss the picture is the swap's one Tab stop, named '<what it shows>: swap with the main view'; in Analysis it is
    // a picture again (⛶ swaps there). The drawing's own words follow, so NOT LOADED still reaches a screen reader (QA, UIE-19).
    const said = chart ? 'The chart, drawn small: point at a dot to preview it in the main view, click it to load it' : inp ? TXT('pip.said.inputs') : prev ? 'A preview, NOT LOADED, drawn small' : 'The loaded bridge, drawn small', inT = place() === 'truss';
    svg.setAttribute('aria-label', inT ? `${pipSay('pip.swap.label', pipName(pipWhat()))}. ${said}` : said);
    svg.setAttribute('role', inT ? 'button' : 'img'); if (inT) svg.setAttribute('tabindex', '0'); else svg.removeAttribute('tabindex');
    if (had && inT) svg.focus({ preventScroll: true });   // the picture changed its element under the focus (UI-K2: never <body>)
    PIP.classList.toggle('pip-swap', inT); pipFull.hidden = inT; paintPipPick(); paintPipTitle();
    // the icons state has no drawing and no tape, so its numbers stay the loaded bridge's: a preview never looks loaded (UI-A11)
    const t = pipNumbers(); $('pipNum').textContent = t; $('pipINum').textContent = (prev ? pipNumbers(true) : t).replace(' · ', '\n');
    if (open && !PIP.hidden) {
      if (chart) pipChartPaint(cv);
      else if (inp) { try { pipInputsPaint(svg); } catch (e) {} }
      else if (in3) { try { svg.dataset.drawn = String(A.view3dInto(svg, { dash: prev ? [7, 5] : null }, pipPrev || undefined).drawn); } catch (e) { svg.dataset.drawn = '0'; } }
      else { try { A.drawInto(svg, { plain: true }, pipPrev || undefined); } catch (e) {} if (RB && !pipPrev) RB.pipDrawn(); }
    }
  }
  // The small chart is a full paint of every result (49 480 dots in the starter sweep, ~0.15 s), so the PIP paints it only when something it
  // shows changed (the results, the chart's own settings, the loaded design's point, the box, the theme, out of date), and at most once a
  // second while things keep changing, with a last paint after the changes stop: typing in Inputs never waits on the PIP.
  let pipCh = { sig: '', rows: null, at: -1e9, t: 0 };
  function pipChartPaint(cv) {
    const r = A.res || {}, rows = A.rows, st = document.querySelector('.staleMsg');
    const sig = JSON.stringify([rows && rows.length, S.axX, S.axY, S.groupBy, S.colorFails, S.hideG, S.tradeDim, S.c3, S.clickMode, r.stable, r.wood, r.capKg, r.midDefl, r.maxUtil, r.massTotal,
      cv.clientWidth, cv.clientHeight, window.devicePixelRatio, stage.dataset.theme, document.documentElement.dataset.theme, !!st && st.hidden, pipChartTab(),
      ($('curveLevels') || {}).value]);
    if (sig === pipCh.sig && rows === pipCh.rows && pipHit) return;
    const wait = pipCh.at + 1000 - performance.now();
    if (wait > 0) { clearTimeout(pipCh.t); pipCh.t = setTimeout(pipSoon, wait); return; }
    clearTimeout(pipCh.t); pipCh.at = performance.now();
    try { const out = A.chartInto(cv, pipChartTab(), { small: true }); pipHit = out.hit; cv.dataset.drawn = String(out.drawn); cv.dataset.tab = out.tab; pipCh.sig = sig; pipCh.rows = rows; }
    catch (e) { pipHit = null; pipCh.sig = ''; }
  }
  // ---------- UIE-26 (TE-B-2028; UI-H8, UI-H10, UI-S3): the full-screen Inputs page, small ----------
  // The picture is a read-only copy of the page's eight cards, scaled to the box. TrussInputsPage.picture() (20-inputs.js) makes it from the page's
  // own row list and words, so there is no second list here to drift; without that door Inputs isn't offered (UI-A19). It hangs in a shadow
  // tree: its ids are not the page's ids, and the page's own CSS, theme included, is adopted there, so it is drawn by the same rules.
  // It is inert: no press, no focus; the box around it is the one stop.
  let pipCss = { key: null, sheet: null }, pipInSig = '';
  function pipSheet() {
    const all = [...document.querySelectorAll('style')], key = [all.length, themeStyle.textContent, ($('tePicCss') || {}).textContent].join('|');
    if (pipCss.key === key) return pipCss.sheet;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(all.map(x => x.textContent).join('\n') + `
      #stage{position:absolute!important;inset:auto!important;left:0!important;top:0!important;overflow:visible!important;background:none!important;transform-origin:0 0}
      #stage .s-pan[data-win="inputs"].page{position:static!important;border:0!important;box-shadow:none!important;background:none!important}
      #stage .s-pan[data-win="inputs"].page>.s-bd{overflow:visible!important;max-height:none!important}`);
    pipCss = { key, sheet }; return sheet;
  }
  function pipInputsPaint(host) {
    let copy = null; try { copy = window.TrussInputsPage.picture(); } catch (e) { console.error(e); }
    if (!copy) return;
    const sheet = pipSheet(), w = innerWidth - 2 * M;
    const sig = [copy.outerHTML, stage.className, stage.dataset.theme, stage.style.cssText, document.documentElement.dataset.theme, matchMedia('(prefers-color-scheme: dark)').matches, w, innerHeight, host.clientWidth, host.clientHeight].join('|');
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    if (sig === pipInSig && root.adoptedStyleSheets[0] === sheet) return;
    root.adoptedStyleSheets = [sheet];
    const st = el('div', stage.className), win = el('section', 's-pan page'), bd = el('div', 's-bd');
    st.id = 'stage'; st.dataset.theme = stage.dataset.theme; st.style.cssText = stage.style.cssText; st.style.width = w + 'px'; st.inert = true; st.setAttribute('aria-hidden', 'true');
    win.dataset.win = 'inputs'; win.dataset.state = 'W'; bd.appendChild(copy); win.appendChild(bd); st.appendChild(win); tagIn(st); root.replaceChildren(st); rulesGround(root.getElementById('g-rules'));
    const k = Math.min(host.clientWidth / w, host.clientHeight / Math.max(1, st.offsetHeight));
    st.style.transform = `translate(${(host.clientWidth - w * k) / 2}px, ${(host.clientHeight - st.offsetHeight * k) / 2}px) scale(${k})`;
    pipInSig = sig;
  }
  function pipSoon() { cancelAnimationFrame(pipT); pipT = requestAnimationFrame(paintPip); }
  // ---------- UIE-24 (#619, #620; UI-H8, UI-H7): the ▾ picker and the swap ----------
  // What the PIP shows is a key: 'truss' or an Analysis tab ('trade', 'hist', 'curve', 'mem', from #trackTabs). By default it is the other
  // screen (UI-W7): Analysis' current tab on Truss, Truss on Analysis. ▾ picks another, never what the main view shows (one PIP at a time,
  // and the height stays as it is, UI-H8). The SWAP puts what the PIP shows in the main view through go() and the Analysis tab buttons, so
  // both views keep their own state (zoom, scroll, the focused row) as any trip does, and the PIP then shows what the main view showed.
  // Truss: no ⛶; a click on the picture, or Enter / Space on it, swaps. Analysis: ⛶ in the title row swaps; the picture is a picture.
  // UI-H7: nothing in the PIP opens another PIP, and the picker's last line says so. In memory only: nothing new is saved (RMA-35).
  // Part 2 (TE-B-1910): the chart is drawn small through TrussApp.chartInto (the Trade-off or 3D chart, as S.tradeDim says), and a dot in
  // it previews in the main view (UI-H6, above). Part 2b: the Required-wood curve too. History and Members come when their small
  // pictures exist; Inputs is UIE-26, above. On Truss the default is Analysis' current tab when the PIP can draw it, else the Trade-off chart (UI-W7).
  let pipPage = false;   // the Inputs page was opened by the small view's swap
  let pipShow = null;   // the picked key, or null: the other screen
  // part 2: the picker offers only what the PIP can draw (UI-A19: a name always matches its picture): Truss, the chart and (part 2b) the
  // curve. History and Members (lists) come when their small picture is built (UI Designer on #751: no entry that shows the bridge).
  const PIP_CHARTS = ['trade', 'curve'];
  const pipCan = () => ['truss'].concat(window.TrussInputsPage && typeof window.TrussInputsPage.picture === 'function' ? ['inputs'] : [], PIP_CHARTS);
  const curTab = () => (S.tab === 'c3' ? 'trade' : S.tab) || 'trade';
  const mainShows = () => inPage ? 'inputs' : place() === 'truss' ? 'truss' : curTab();
  const pipOther = m => m === 'truss' ? (PIP_CHARTS.includes(curTab()) ? curTab() : 'trade') : 'truss';   // the other screen
  function pipWhat() { const m = mainShows(); return pipShow && pipShow !== m && pipCan().includes(pipShow) ? pipShow : pipOther(m); }
  // UIE-25 (UI-H8, 'it swaps by every route'): whatever moved the main view (the picture, ⛶, the top bar, ☰, a tab), when it now shows what the
  // PIP showed, the PIP takes the screen just left (or, when the PIP can't draw that one yet, the other screen); any other move leaves
  // the PIP as it is. Read once a frame (paintPip), so a press that goes to a place and then a tab counts as one move.
  let pipMain = mainShows();   // the screen the main view showed when the PIP last looked
  function pipFollow() {
    const now = mainShows(); if (!pipShow) pipShow = pipOther(pipMain);
    if (now === pipMain) return;
    if (pipShow === now) pipShow = pipCan().includes(pipMain) ? pipMain : pipOther(now);
    pipMain = now;
  }
  const pipSay = (key, what) => TXT(key).replace('{what}', () => what);
  // UI-W7: the name of what the PIP shows. The bridge says 2D or 3D, as its picture is drawn (UI-A19, UI-H10)
  const pipName = k => TXT(!pipCan().includes(k) ? 'pip.name.any' : k === 'truss' && pipIs3() ? 'pip.name.truss3' : 'pip.name.' + k);
  const pipPick = el('select', 'te-pip-pick'); pipPick.setAttribute('aria-label', TXT('pip.picker.label')); pipPick.title = TXT('pip.picker.label');
  const pipFull = el('button', 's-ic sm te-pip-full'); pipFull.type = 'button'; pipFull.textContent = '⛶';
  { const stp = PIP.querySelector('.s-ph .stp'); stp.parentNode.insertBefore(pipPick, stp); stp.parentNode.insertBefore(pipFull, stp); }
  function paintPipPick() {
    const m = mainShows(), w = pipWhat(), keys = pipCan().filter(k => k !== m).map(k => [k, pipName(k)]);
    const sig = keys.map(k => k.join(':')).join('|') + '#' + w;
    if (pipPick.dataset.sig !== sig) {
      pipPick.textContent = '';
      keys.forEach(([k, t]) => { const o = el('option'); o.value = k; o.textContent = t; pipPick.appendChild(o); });
      const no = el('option'); no.disabled = true; no.value = ''; no.textContent = TXT('pip.picker.inside'); pipPick.appendChild(no);   // UI-H7
      pipPick.value = w; pipPick.dataset.sig = sig;
    }
    const sw = pipSay('pip.swap.label', pipName(w)); if (pipFull.title !== sw) { pipFull.title = sw; pipFull.setAttribute('aria-label', sw); }
  }
  // UI-W7: the title row, the edge tab and every accessible name say what the PIP shows now (a preview is a bridge, whatever was picked)
  function paintPipTitle() {
    const t = pipName(pipPrev ? 'truss' : pipWhat()); if (t === pipNow.title) return;
    pipNow.title = t; namePip(); if (S.shell.w[place()].pip === 'I') paintIcons('pip');
    layoutSoon();   // the tab's length follows its words
  }
  // its tab says open while it shows near the centre or slides home too, where its own state is the tab (UI-H9, WCAG 4.1.2; QA on #799)
  function pipTabOpen() {
    const shut = pipS() === 'T' && !pipAway(), t = pipNow.title;
    pipTab.setAttribute('aria-expanded', String(!shut));
    pipTab.setAttribute('aria-label', pipSay(shut ? 'pip.tab.show' : 'pip.tab.fold', t)); pipTab.title = pipSay(shut ? 'pip.tab.peek' : 'pip.tab.fold', t);
  }
  function namePip() {
    const t = pipNow.title, st = S.shell.w[place()].pip, sh = PIP.querySelector('[data-step="shrink"]'), gr = PIP.querySelector('[data-step="grow"]');
    PIP.setAttribute('aria-label', t); PIP.querySelector('.s-ph .wt').textContent = t;
    sh.title = st === 'I' ? `Hide ${t}` : `Shrink ${t} to icons`; sh.setAttribute('aria-label', sh.title);
    gr.title = `Grow ${t} to words and icons`; gr.setAttribute('aria-label', gr.title);
    pipTab.textContent = '◂ ⧉ ' + t; pipTabOpen();
  }
  pipPick.addEventListener('change', () => { if (pipPick.value) { pipShow = pipPick.value; pipSoon(); } });
  function pipSwap() {
    const was = mainShows(), to = pipWhat(), ps = S.shell.w[place()].pip;
    // Inputs: the full-screen page opens over this place, and the small view takes the screen just left. The page hides every other window
    // (UI-S3); closing it is the swap back (pipFollow), with focus on the swap control again (closePage)
    if (to === 'inputs') { pipShow = was; openPage(); pipMain = mainShows(); pipPage = true; return; }
    if (to === 'truss') go('truss');
    else { if (place() !== 'analysis') go('analysis'); if (curTab() !== to) { const b = document.querySelector(`#trackTabs [data-t="${to}"]`); if (b) b.click(); } }
    // the PIP stays as it was (each place keeps its own window states, but a swap is one PIP trading places, UI-H8)
    if (S.shell.w[place()].pip !== ps) setState('pip', ps);
    pipShow = was; pipMain = mainShows(); paintPip();
    // focus stays on the swap control that the new place offers (UI-K2: never <body>)
    const f = place() === 'truss' ? pipPic() : pipFull; if (f && !PIP.hidden) f.focus({ preventScroll: true }); pipTabFocus(true);
  }
  // ---------- UIE-25 (UI-H9): the first times, once each per browser ----------
  // A first visit on Truss has no PIP and no tab (its corner stays free, so nothing moves when it comes). The first time in Analysis it opens
  // near the centre of the stage (the nearest place no window covers, UI-W16) with the bridge, and the first return to Truss with the Analysis
  // screen just left; after PIP_STAY it slides to its corner (shell.css .pip-slide). A pointer-down or key outside it, or any change of state or place, sends it
  // there at once, with no slide. Under 1100 px its corner state is the tab (UI-W15, UIE-18), so there it shows as a peek that folds to the
  // tab once it is home. It never takes focus. Reduced motion: straight to the corner. Only S.shell.pipFirst is saved.
  const PIP_STAY = 4000;
  let pipMid = false, pipMidT = 0, pipFolds = false;
  // What lies under it is laid out for its corner from the start (the Members list and History read the stage's boxes): while it is away,
  // .pip-away takes it out of those sums (position: fixed) and this empty box holds its corner, so nothing moves when it goes home.
  const pipHold = el('div', 'te-pip-hold'); pipHold.id = 'pipHold'; pipHold.setAttribute('aria-hidden', 'true'); pipHold.hidden = true; stage.appendChild(pipHold);
  let pipCede = '';   // not '' while the open small view stands aside, as its tab, for View options (#1088); in memory only
  // RMA-161 (#1109, UI-S5, UI-W16): and while the chart's note (out of date, quick look, sweeping) has no clear place beside it. noteAsk: the person opened it over the note
  let noteCede = '', noteAsk = false;
  const pipS = () => (pipCede || noteCede) && place() === 'analysis' ? 'T' : S.shell.w[place()].pip;
  const pipAway = () => pipMid || PIP.classList.contains('pip-slide');
  const pipGone = () => S.shell.pipFirst === 0;   // never opened yet
  const pipStill = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function pipFirstTime(p, left) {
    const first = p === 'analysis' ? S.shell.pipFirst === 0 : S.shell.pipFirst === 1 && left;
    if (!first) return;
    S.shell.pipFirst = p === 'analysis' ? 1 : 2; save();
    pipAt = null; pipMain = mainShows(); pipShow = pipOther(pipMain);
    if (pipStill()) return;
    pipSpot = null; pipMid = true; if (S.shell.w[p].pip !== 'W') PIP.classList.add('peek'); pipStay();
  }
  // Where home is the tab, going home folds it: not while focus is inside it (looked at again after each PIP_STAY; WCAG 2.4.3, QA on #799).
  // If it folds with focus inside anyway (focus came in during the slide, no clear place is left, a swap), focus goes to its tab, never <body>.
  const pipIn = () => PIP.contains(document.activeElement);
  function pipStay() { clearTimeout(pipMidT); pipMidT = setTimeout(() => { if (PIP.classList.contains('peek') && pipIn()) pipStay(); else pipToCorner(true); }, PIP_STAY); }
  function pipTabFocus(had) { if (had && !PIP.getClientRects().length && !pipTab.hidden) pipTab.focus({ preventScroll: true }); }
  function pipToCorner(slide) {
    if (!pipMid) return;
    const a = PIP.getBoundingClientRect(); pipMid = false; clearTimeout(pipMidT); PIP.classList.toggle('pip-slide', !!slide); if (!slide) PIP.classList.remove('peek'); PIP.style.transition = 'none'; layout();
    if (!slide) { PIP.style.transition = ''; return; }
    const z = PIP.getBoundingClientRect();
    PIP.style.transform = `translate(${a.left - z.left}px, ${a.top - z.top}px)`; void PIP.offsetWidth;   // still at the centre, then let go
    PIP.style.transition = ''; PIP.style.transform = ''; pipMidT = setTimeout(pipSlid, 700);
  }
  function pipSlid() { if (!PIP.classList.contains('pip-slide')) return; const had = pipIn(); clearTimeout(pipMidT); PIP.classList.remove('pip-slide', 'peek'); layout(); pipTabFocus(had); }
  // The place nearest the stage's centre, under the top band, that covers no window, edge tab, control or chart note (8 px clear; what a
  // toast keeps clear of, UI-W16, UI-W10), or null when there is none: then it goes straight to its corner. It stays put while it is clear.
  let pipSpot = null;
  function pipCentre(top) {
    const w = PIP.offsetWidth, h = PIP.offsetHeight, vw = innerWidth, vh = innerHeight, cx = (vw - w) / 2, cy = Math.max(top, (vh - h) / 2);
    const obs = toastObstacles([PIP, over, overTape]);
    const clear = (x, y) => x >= 8 && x + w <= vw - 8 && y >= top && y + h <= vh - 8 && !obs.some(q => x < q.right + 7.5 && x + w > q.left - 7.5 && y < q.bottom + 7.5 && y + h > q.top - 7.5);
    if (pipSpot && clear(pipSpot.x, pipSpot.y)) return pipSpot;
    const xs = [cx].concat(...obs.map(q => [q.left - 8 - w, q.right + 8])), ys = [cy, top].concat(...obs.map(q => [q.top - 8 - h, q.bottom + 8]));
    pipSpot = null; let d0 = Math.hypot(vw, vh) / 4;   // farther than this isn't near the centre
    for (const x of xs) for (const y of ys) { const d = Math.hypot(x - cx, y - cy); if (d < d0 && clear(x, y)) { d0 = d; pipSpot = { x, y }; } }
    return pipSpot;
  }
  PIP.addEventListener('transitionend', ev => { if (ev.target === PIP && ev.propertyName === 'transform') pipSlid(); });
  ['pointerdown', 'keydown'].forEach(k => document.addEventListener(k, ev => {
    if (PIP.contains(ev.target)) return;
    pipFolds = (k === 'pointerdown' || ev.key === 'Enter' || ev.key === ' ') && pipTab.contains(ev.target) && pipAway() && pipS() === 'T';   // its tab says 'Fold' then, so this press folds it and doesn't open it again
    pipToCorner(false); pipSlid();
  }, true));
  // UIE-25 (UI-H10, UI-H8): a press or a pick anywhere (a tab, the 2D / 3D switch, Group by, a group hidden in the key) can change the screen
  // the PIP shows, and the app has no call for each. So look again after it, once a frame; the chart repaints only if its signature changed.
  ['click', 'change'].forEach(k => document.addEventListener(k, () => pipSoon(), true));
  document.addEventListener('input', () => { if (pipWhat() === 'inputs') pipSoon(); }, true);   // a value shows while it is typed
  // UI-H10: a preview of a 3D bridge turns with the main 3D view. A drag, the view cube, a key and their short glides turn it, so the picture is
  // painted once a frame while one goes on and for 400 ms after; never otherwise.
  let pipTurnTo = 0, pipTurnF = 0;
  function pipTurn() {
    if (!pipPrev || !pipIs3() || place() !== 'truss') return;
    pipTurnTo = performance.now() + 400; if (pipTurnF) return;
    const step = () => { paintPip(); pipTurnF = performance.now() < pipTurnTo ? requestAnimationFrame(step) : 0; };
    pipTurnF = requestAnimationFrame(step);
  }
  document.addEventListener('pointermove', ev => { if (ev.buttons) pipTurn(); }, { capture: true, passive: true });
  ['click', 'dblclick', 'keydown'].forEach(k => document.addEventListener(k, pipTurn, true));
  pipFull.addEventListener('click', pipSwap);
  pipPics().forEach(svg => {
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
  if (typeof ResizeObserver !== 'undefined') { const sz = {}, ro = new ResizeObserver(l => l.forEach(({ target: c }) => { const k = c.clientWidth + 'x' + c.clientHeight; if (k !== sz[c.id]) { sz[c.id] = k; if (!c.hidden) pipSoon(); } })); ro.observe($('pipChart')); ro.observe($('pipView3')); ro.observe($('pipInputs')); }
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && over.style.display !== 'none') pipUnpoint(); }, true);
  // the ⋮⋮ grip: drag the window anywhere on the stage (kept whole inside it); a double-click on the grip sends it home
  const pipGrip = PIP.querySelector('.s-ph .grip');
  if (pipGrip) {
    pipGrip.title = TXT('pip.grip.title');
    pipGrip.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      ev.preventDefault(); const r = PIP.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      try { pipGrip.setPointerCapture(ev.pointerId); } catch (e) {}
      const mv = e => { if (pipMid) setState('pip', 'W'); pipAt = { x: e.clientX - dx, y: e.clientY - dy }; layout(); };
      const up = () => { pipGrip.removeEventListener('pointermove', mv); pipGrip.removeEventListener('pointerup', up); pipGrip.removeEventListener('pointercancel', up); };
      pipGrip.addEventListener('pointermove', mv); pipGrip.addEventListener('pointerup', up); pipGrip.addEventListener('pointercancel', up);
    });
    pipGrip.addEventListener('dblclick', () => { pipAt = null; layout(); });
  }
  const pieceWin = {};
  const popOpen = () => ['dimPop', 'infoBox', 'dockMenu'].some(x => $(x) && !$(x).hidden);   // a pop-up that takes Esc before a peek does (UI-W9)
  Object.keys(PIECE).forEach(id => { pieceWin[id] = PC.mountWindow(wins[id], tabs[id], { peekPad: id === 'inputs' ? 12 : 0, held: () => (id === 'drawing' && !!keyPeek) || (id === 'inputs' && inPeek), popOpen, onState: st => { S.shell.w[place()][id] = st; save(); if (id === 'drawing') keyPeek = st === 'W' ? place() : ''; if (id === 'inputs') inPeek = st === 'W' && (inPeek || inAsk); paintWins(); } }); });
  // ---------- the full-screen Inputs page (UI-S3 1.5.15, TE-B-805, BPD-23) ----------
  // ⤢ in the Inputs window's title row opens the page: the Inputs window covers the stage under the top bar and the results card (the top
  // bar and ☰ stay, UI-A5). ⤡ (the same control), ✕ or Esc close it, with focus back on ⤢ (UI-K2). The window keeps the state it had
  // (the page is in memory only, like a peek: nothing is saved, TE-B-447), and the drawing re-fits as UI-D7 says (inputsMode() below).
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
    inPage = true; wins.inputs.classList.remove('peek'); wins.inputs.classList.add('page'); coverUnder(true);
    if (window.TrussInputsPage) window.TrussInputsPage.open();   // BPD-53: one row per input on the eight cards (20-inputs.js)
    paintPageBtn(); paintWins(); pageGround();   // Pass rules' ground (below)
    pageBtn.focus({ preventScroll: true });
  }
  function closePage(focus) {
    if (!inPage) return;
    if (window.TrussInputsPage) window.TrussInputsPage.close();   // BPD-53: every borrowed control back in the Inputs window
    inPage = false; wins.inputs.classList.remove('page'); coverUnder(false); paintPageBtn(); paintWins(); pageGround();
    const swapped = pipPage; pipPage = false;
    if (!focus) return;
    if (swapped) { paintPip(); const f = place() === 'truss' ? pipPic() : pipFull, g = onScreen(f) ? f : pipTab; if (onScreen(g)) { g.focus({ preventScroll: true }); return; } }   // UI-K2: back on the control that swapped
    const vis = e => !!e && e.offsetWidth > 0 && !e.closest('[hidden]');
    const t = [pageBtn, inFit && wins.inputs.querySelector('.s-ph [data-step="grow"]'), tabs.inputs, menuBtn].find(vis); if (t) t.focus({ preventScroll: true });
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
  // BPD-53 (UI-S3 1.5.38): the page's eight cards sit in the canvas board's two rows of four, every card in a row the same height
  // (shell.css); step 8a's masonry columns (cardRows, 1.5.34) are gone with the seven-card layout.
  // Pass rules' pink on a dark card (the Graphics Designer's and QA's MUST on #713: Blueprint's card is 2.07:1; ART-K16, ART-C2, WCAG 1.4.3
  // and 1.4.11): where the course-rule pink is under 4.5:1 against the ground under the card, the card gets data-ground="dark" and its
  // 'can stop a pass' chip and its stripe strip get a white ground (5.07:1). Checked again on page open and close, on every theme change
  // and on a light/dark change. The pink itself never changes (a meaning colour, ART-K16).
  // The small Inputs picture's copy of the card is worked out the same way, on its own ground (UIE-28, Graphics on #819)
  function rulesGround(g) {
    const chip = g && g.querySelector('summary .rulechip');
    if (!chip) return;
    const rgb = s => { const m = String(s).match(/[\d.]+/g); return m && m.length >= 3 ? { r: +m[0], g: +m[1], b: +m[2], a: m[3] != null ? +m[3] : 1 } : null; };
    const st = [];
    for (let e = g; e; e = e.parentElement || e.getRootNode().host) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0) st.push(c); if (c && c.a >= 1) break; }
    const bg = st.reverse().reduce((u, c) => ({ r: c.r * c.a + u.r * (1 - c.a), g: c.g * c.a + u.g * (1 - c.a), b: c.b * c.a + u.b * (1 - c.a) }), { r: 255, g: 255, b: 255 });
    const lum = c => [c.r, c.g, c.b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    delete g.dataset.ground;
    const pink = rgb(getComputedStyle(chip).color); if (!pink) return;
    const a = lum(pink), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) g.dataset.ground = 'dark';
  }
  const pageGround = () => rulesGround(document.getElementById('g-rules'));
  new MutationObserver(pageGround).observe(stage, { attributes: true, attributeFilter: ['data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { pageGround(); pipSoon(); }); } catch (e) {}
  setTimeout(pageGround, 0);
  // UI-D7: what the Home fit follows: W (words), I (icons), T (edge tab) or P (the Inputs page), for the Truss place only
  const inputsMode = () => inPage ? 'P' : S.shell.w.truss.inputs;
  let lastIn = null;
  function setState(id, v) { if (pieceWin[id]) { pieceWin[id].setState(v); return; } if (id === 'sweep' && v !== 'W') { sweepAsked = false; sweepPeek = 0; } if (id === 'pip') { if (v !== 'W') noteAsk = false; pipToCorner(false); if (pipGone()) S.shell.pipFirst = 2; } if (id === 'view') viewPeek = v === 'W' ? place() : ''; S.shell.w[place()][id] = v; save(); wins[id].classList.remove('peek'); paintWins(); }
  // opens the small view. Where only one of the two has room, View options folds to its tab, and that is saved too: the person's own change (#1088)
  function pipOpen() { noteAsk = !!theNote(); noteCede = ''; setState('pip', 'W'); if (pipCede) setState('view', 'T'); }
  function step(id, dir) {
    const cur = S.shell.w[place()][id];
    if (id === 'results') { setState(id, dir > 0 ? 'W' : 'T'); return; }
    if (id === 'pip' && (pipCede || noteCede)) { if (dir > 0) pipOpen(); else setState(id, 'T'); return; }   // in its peek while it stands aside (#1088): Grow opens it, as its tab does; Shrink folds it
    if (id === 'sweep' && dir > 0) sweepAsked = true;   // the person asked for the words state (see the fit rule in layout)
    setState(id, order[Math.max(0, Math.min(2, order.indexOf(cur) + dir))]);
  }
  stage.addEventListener('click', ev => {
    const b = ev.target.closest('[data-step]'); if (b) { const id = b.closest('.s-pan').dataset.win;
      if (!pieceWin[id]) step(id, b.dataset.step === 'grow' ? 1 : -1);   // a window piece has already taken the step itself
      if (id === 'results') card.focus({ preventScroll: true });   // Hide Results: focus goes to the results card, the key that opens them again, never <body> (UI-K2; #242)
      // the pressed key hides when its window can't grow further: focus goes to the key beside it, or, when the Sweep bar has no room for its
      // words and hides both, to its ⋯ (never ▶, where a held Enter would start a sweep), never <body> (UI-K2; #242)
      const k = b.hidden && (b.parentElement.querySelector('[data-step]:not([hidden])') || wins[id].querySelector('.s-icons [data-ic="grow"]')); if (k) k.focus({ preventScroll: true });
      if (!pieceWin[id] && tabs[id] && S.shell.w[place()][id] === 'T') tabs[id].focus({ preventScroll: true });   // folded to its tab: focus goes to the tab, never <body> (UI-K2)
      return; }
    // UIE-14 (TE-B-901; UI-K2, WCAG 2.4.3): Enter, Space or a click on any edge tab restores its window (the window piece's own tab
    // handler has already run for its windows) and focus goes to the window's Shrink key, the first title-row control, never <body>
    const t = ev.target.closest('.tabE[data-tab]');
    if (t && t.dataset.tab === 'pip') {
      if (pipFolds) { pipFolds = false; t.focus({ preventScroll: true }); return; }
      if (pipS() === 'T') { pipOpen(); const k = PIP.querySelector('.s-ph [data-step="shrink"]'); if (k) k.focus({ preventScroll: true}); }
      else { setState('pip', 'T'); t.focus({ preventScroll: true }); }
      return;
    }
    // (the Sweep bar shows as icons where its words have no room, so its Shrink key is hidden: then to its ⋯, never ▶; #242)
    // UIE-48 (#245, UI-W9): a mouse click on the Sweep tab while its hovered peek shows asks for the words, as a click in the peek does
    if (t) { const id = t.dataset.tab, ask = id === 'sweep' && ev.detail > 0 && wins.sweep.classList.contains('peek'); if (ask) { sweepAsked = true; sweepPeek = innerWidth; } if (!pieceWin[id]) setState(id, 'W'); if (ask && sweepPeek && inputsYields()) setState('inputs', 'I'); let k = wins[id].querySelector(`.s-ph [data-step="${id === 'inputs' && inFit ? 'grow' : 'shrink'}"]`); if (!k || !k.getClientRects().length) k = wins[id].querySelector('.s-icons [data-ic="grow"]') || k; if (k) k.focus({ preventScroll: true }); return; }
    const i = ev.target.closest('.s-icons [data-ic]'); if (i) iconAct(i.closest('.s-pan').dataset.win, i.dataset.ic);
  });
  // hover a tab to peek at the window; it goes away when the pointer leaves both
  let peekT = null;
  let swTabW = 0;   // the Sweep tab's last width, for when it is hidden (BPD-98)
  // each window has its own close timer: pointing at another tab meanwhile must not leave the first peek open. 1000 ms for the Sweep bar, whose keys
  // stand far to the right of its tab, 400 ms for the others (UI-W17, WCAG 1.4.13). While the focus is inside the peek it stays,
  // and the wait starts when the focus leaves (UI-W17, #245, #1086), as pieces.js does for the other windows
  // peekAsked: this peek isn't a hovered one. It was asked for by a press, or it is the small view open or in its first times near the centre (UI-H9)
  const peekAsked = id => id === 'sweep' ? !!sweepPeek : id === 'pip' ? pipAway() || pipS() !== 'T' : !!viewPeek;
  const unpeek = id => { clearTimeout(peekT); clearTimeout(unpeek[id]); unpeek[id] = setTimeout(() => { if (!wins[id].matches(':hover') && !(tabs[id] && tabs[id].matches(':hover')) && !(id === 'pip' && pipAway()) && !(wins[id].contains(document.activeElement) && !(id === 'pip' && peekAsked(id)))) { wins[id].classList.remove('peek'); layout(); } }, id === 'sweep' ? 1000 : 400); };
  Object.entries(tabs).forEach(([id, t]) => {
    if (PIECE[id] != null) return;   // the window piece peeks for itself (UI-W9, UI-W17)
    t.addEventListener('mouseenter', () => { if (escStill) return; clearTimeout(peekT); peekT = setTimeout(() => { if (S.shell.w[place()][id] === 'T' || wins[id].dataset.state === 'T') { wins[id].classList.add('peek'); layout(); } }, 220); });   // dataset 'T' too: View options with no room (#962)
    t.addEventListener('mouseleave', () => unpeek(id));
    wins[id].addEventListener('mouseleave', () => { if (wins[id].classList.contains('peek') && !(id === 'sweep' && sweepPeek) && !(id === 'pip' && pipAway())) unpeek(id); });   // the ⋯ peek stays until Esc, a click outside or room (growSweep)
    wins[id].addEventListener('mouseenter', () => { if (wins[id].classList.contains('peek')) clearTimeout(peekT); });
    wins[id].addEventListener('focusout', ev => { if (wins[id].classList.contains('peek') && !peekAsked(id) && !wins[id].contains(ev.relatedTarget)) unpeek(id); });
    // UI-W9 (#245): a click anywhere on a hovered peek keeps the window open, and what was clicked still does its job. Capture, because the
    // Analysis tabs stop the click on its way up. Shrink and Grow stop here: Shrink can lie right under the pointer and folded it again
    if (id !== 'pip') wins[id].addEventListener('click', ev => {
      if (!wins[id].classList.contains('peek') || (id === 'sweep' ? sweepPeek : viewPeek)) return;
      const b = ev.target.closest('.s-ph [data-step]'); if (b) ev.stopPropagation();
      // the bar goes where ⋯ puts it (growSweep, UI-W15): past its cap, then Inputs to its icons, and only then the words as a peek.
      // layout() clears sweepPeek as soon as there is room
      if (id === 'sweep') { sweepAsked = true; sweepPeek = innerWidth; }
      setState(id, 'W');
      if (id === 'sweep' && sweepPeek && inputsYields()) setState('inputs', 'I');
      const k = b && b.hidden && b.parentElement.querySelector('[data-step]:not([hidden])'); if (k) k.focus({ preventScroll: true });   // Grow hides in words: focus goes to Shrink, never <body> (UI-K2)
    }, true);
  });
  // UIE-50 (#245, UI-W9): one hovered peek at a time: pointing at another tab closes the peek of these two at once, not after its wait. One that
  // was asked for by a press stays (sweepPeek, viewPeek), and so does one with the focus inside it (UI-W17)
  Object.entries(tabs).forEach(([at, t]) => t.addEventListener('mouseenter', () => ['sweep', 'view'].forEach(id => {
    const W = wins[id]; if (id === at || !W.classList.contains('peek') || (id === 'sweep' ? sweepPeek : viewPeek) || W.contains(document.activeElement)) return;
    W.classList.remove('peek'); layout();
  })));
  // #245 (UI-W9, WCAG 1.4.13): Esc closes a hovered peek of these three as well (the small view's: #1086), without moving the pointer, by pieces.js's rules: from inside it or
  // its tab, focus goes to the tab; with focus anywhere else, what has it hears Esc first, an open pop-up takes the key, and the focus stays. A
  // number typed but not entered is never applied: the first Esc gives the one in use back, the next closes the peek
  let escStill = false;   // closed by Esc, and the pointer hasn't moved since: the tab that comes up under a still pointer doesn't peek again
  document.addEventListener('mousemove', ev => { if (ev.movementX || ev.movementY) escStill = false; }, true);
  ['sweep', 'view', 'pip'].forEach(id => {
    const W = wins[id], T = tabs[id], hovered = () => W.classList.contains('peek') && !peekAsked(id);
    const shut = () => { const had = W.contains(document.activeElement); clearTimeout(peekT); escStill = true; W.classList.remove('peek'); layout(); if (had) T.focus({ preventScroll: true }); };
    let typed = null, back = null, mine = false;
    W.addEventListener('beforeinput', ev => { const b = ev.target; if (b.matches('input,textarea') && (!typed || typed.box !== b)) typed = { box: b, was: b.value }; });
    ['change', 'focusout'].forEach(e => W.addEventListener(e, () => { typed = null; }));
    document.addEventListener('keydown', ev => {
      back = null; mine = false; if (ev.key !== 'Escape' || ev.isComposing || ev.defaultPrevented || !hovered()) return;
      const a = document.activeElement;
      if (typed && typed.box === a) { const was = a.inUse != null ? a.inUse : typed.was; if (a.value !== was) { back = { box: a, was }; typed = null; mine = true; return; } }
      if (W.contains(a) || a === T) { ev.preventDefault(); ev.stopPropagation(); shut(); return; }
      mine = !popOpen();   // asked now: the pop-up may close before the key comes back up
    }, true);
    document.addEventListener('keydown', ev => {
      if (!mine || ev.defaultPrevented || !hovered()) return;
      ev.preventDefault(); if (back) { back.box.value = back.was; back.box.dispatchEvent(new Event('input', { bubbles: true })); back = null; } else shut();
    });
  });

  // icons for the I state
  function icons(id) {
    if (id === 'inputs') return [...R.pane.querySelectorAll(':scope > details.grp')].map((d, k) => { const h = d.querySelector('summary h3'); const t = h ? h.textContent.trim() : 'Section ' + (k + 1); const m = t.match(/^(\d+)/); return { ic: 'g' + k, g: d.dataset.glyph || (m ? m[1] : t[0]), label: t }; });   // step 8a: each category's own glyph
    if (id === 'drawing' && place() === 'truss') return Object.entries(VIEW_ICONS).filter(([k]) => TOGGLES.includes(k) && togShown(k)).map(([k, [g, label]]) => ({ ic: k, g, label, on: $(k).checked }));
    if (id === 'view' && place() === 'analysis') return [...document.querySelectorAll('#trackTabs [role="tab"]')].map(b => ({ ic: 't:' + b.dataset.t, g: TABLE.tabIcons[b.dataset.t] || '•', label: b.textContent.trim(), on: b.getAttribute('aria-selected') === 'true' }));
    if (id === 'sweep') { const n = sweepN(); return TABLE.sweepIcons.flatMap(x => x.ic !== 'resume' ? [x] : canResume() ? [{ label: $('ckKey').title, ...x }] : n ? [{ ic: 'count', g: n, label: R.sweepCount.textContent.trim(), text: true }] : []); }   // ▮▶ only while a stopped search is on offer, else the number of designs in its place (UI-W6, ART-W7, UI-S9; RMA-153)
    return [{ ic: 'grow', g: WIN[id].glyph, label: 'Show ' + WIN[id].title() }];
  }
  function paintIcons(id) {
    if (id === 'drawing' && place() === 'analysis' && paintKey()) return;
    const box = wins[id].querySelector('.s-icons'), list = icons(id), at = box.contains(document.activeElement) ? document.activeElement.dataset.ic : null;
    box.setAttribute('aria-label', WIN[id].title() + ' (icons)');
    box.innerHTML = list.map(x => x.text ? `<span class="te-swn" role="img" title="${escH(x.label)}" aria-label="${escH(x.label)}">${escH(x.g)}</span>` : `<button type="button" class="s-ic${x.on ? ' on' : ''}" data-ic="${escH(x.ic)}" title="${escH(x.label)}" aria-label="${escH(x.label)}"${x.on != null ? ` aria-pressed="${!!x.on}"` : ''}>${escH(x.g)}</button>`).join('');
    if (at != null) { const f = [...box.children].find(e => e.dataset.ic === (at === 'resume' && !canResume() ? 'run' : at)); if (f) f.focus({ preventScroll: true }); }   // a repaint keeps the focus (UI-K2, WCAG 2.4.3; RMA-129, #978)
  }
  // BPD-60 (#794, UI-W11): folded, the Chart key shows one swatch per group, read off the open key's own legend: its order, colours, names
  // and hidden groups. A group's swatch is a toggle that presses that group in the key; a swatch the key can't switch (Group by nothing, a
  // saved sweep's line) is a named picture. Returns how many it shows; 0 (no legend yet) leaves the ▤ icon.
  const keyItems = () => [...wins.drawing.querySelectorAll('.s-bd .legend .swatch')].map(sw => ({ sw, it: sw.parentElement, name: sw.parentElement.textContent.trim() }));
  function paintKey() {
    const box = wins.drawing.querySelector('.s-icons'), list = keyItems();
    if (!list.length) return 0;
    const at = [...box.children].indexOf(document.activeElement);
    box.setAttribute('aria-label', WIN.drawing.title() + ' (icons)');
    box.replaceChildren(...list.map(({ sw, it, name }, k) => {
      const tog = it.dataset.g != null, e = el(tog ? 'button' : 'span', 'te-keysw'), c = el('i'), off = it.classList.contains('off');
      if (tog) { e.type = 'button'; e.dataset.ic = 'k' + k; e.setAttribute('aria-pressed', String(!off)); } else e.setAttribute('role', 'img');
      e.title = name; e.setAttribute('aria-label', name);
      c.style.background = sw.style.background; if (sw.style.outlineStyle === 'dashed') e.classList.add('dash');
      e.appendChild(c); return e;
    }));
    if (at >= 0) { const f = box.children[Math.min(at, list.length - 1)]; if (f.focus) f.focus({ preventScroll: true }); }   // a repaint keeps the focus (UI-K2)
    return list.length;
  }
  // the app rewrites the legend for a new Group by, a hidden group, a new sweep or new colours: the folded key follows at once
  { const mo = new MutationObserver(() => { if (place() === 'analysis' && S.shell.w.analysis.drawing === 'I') { paintIcons('drawing'); layout(); } });
    ['tradeLegend', 'c3Legend', 'curveLegend'].forEach(id => { if ($(id)) mo.observe($(id), { childList: true }); }); }
  // ⋯ on a bar fitted to icons never does nothing (QA MUST on #538, TE-B-715): the bar takes the room beside the windows; if its words
  // still don't fit there, Inputs goes one state smaller, words to icons (UI-W16); if there is still no room, the words open as a peek
  // over the picture (UI-W15 1.5.14, UI-W17's dashed edge; BPD-20, TE-B-733). Then Sweep settings is on screen, inside the bar, and focused.
  const inputsYields = () => S.shell.w[place()].inputs === 'W' && !inFit && wins.inputs.dataset.empty !== '1' && !wins.inputs.classList.contains('peek');   // Inputs is open in words, so it can go to its icons
  function growSweep() {
    sweepAsked = true; layout();
    if (wins.sweep.dataset.fit === 'I' && inputsYields()) setState('inputs', 'I');
    layout();
    if (wins.sweep.dataset.fit === 'I') { sweepPeek = innerWidth; layout(); }
    const f = $('sweepMore'); if (f) f.focus({ preventScroll: true });
  }
  // UI-S9 (#1067, BPD-97): the offer to resume a stopped large search is on: the app shows its key (95-keep-safe.js)
  // the number the count line starts with, as it is written there in any language; none for 'Step is 0 for ...' (UI-W6, #1074). From 1 million on
  // a short form, 9.2M, so that the bar never grows over its neighbours: the whole number is in the title and the spoken name
  const sweepN = () => { const t = (/^\p{Nd}(?:[^\p{L}]*\p{Nd})?/u.exec(R.sweepCount.textContent.trim()) || [''])[0], d = t.replace(/\D/g, '');
    return d.length > 6 ? new Intl.NumberFormat(undefined, { notation: d.length > 15 ? 'scientific' : 'compact', maximumFractionDigits: 1 }).format(+d) : t; };
  const canResume = () => !!$('ckKey') && !$('ckKey').hidden;
  // that search can't carry on: the bar shows its words, Sweep settings is open and at its top, where the reason is, and the focus stays on the key
  // that was pressed (from the icons: on the words' own key)
  function showResume() {
    const W = wins.sweep, at = document.activeElement;
    if (S.shell.w[place()].sweep !== 'W') { sweepAsked = true; setState('sweep', 'W'); }
    if (W.dataset.fit === 'I') growSweep();
    if (W.dataset.more !== '1') $('sweepMore').click();
    W.querySelector('.s-bd').scrollTop = 0;
    const f = at && W.contains(at) && at.getClientRects().length ? at : $('ckKey'); f.focus({ preventScroll: true });
  }
  function iconAct(id, ic) {
    // the bar fell to icons only because its words didn't fit (UI-W16): ⋯ is the person asking for them, so the bar may use the room it has
    if (id === 'sweep' && ic === 'grow' && wins.sweep.dataset.fit === 'I') { growSweep(); return; }
    // focus goes to the opened window's Shrink key, never <body>; a Sweep bar whose words found no room gets them on this press too (UI-K2, UI-W15; #242)
    if (ic === 'grow') { setState(id, 'W'); if (id === 'sweep' && wins.sweep.dataset.fit === 'I') { growSweep(); return; } const k = wins[id].querySelector('.s-ph [data-step="shrink"]'); if (k) k.focus({ preventScroll: true }); return; }
    if (id === 'inputs') { const d = R.pane.querySelectorAll(':scope > details.grp')[+ic.slice(1)]; setState('inputs', 'W'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); const s = d.querySelector('summary'); if (s) s.focus({ preventScroll: true }); } return; }
    if (id === 'drawing' && VIEW_ICONS[ic]) { flip(ic, !$(ic).checked); paintIcons(id); return; }
    if (id === 'drawing' && ic[0] === 'k') { const k = keyItems()[+ic.slice(1)]; if (k) k.it.click(); return; }   // the key's own switch (BPD-60)
    if (id === 'view' && ic.startsWith('t:')) { const b = document.querySelector(`#trackTabs [data-t="${ic.slice(2)}"]`); if (b) b.click(); return; }
    if (id === 'sweep' && ic === 'resume') { $('ckKey').click(); return; }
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
  // BPD-72 (#217; UI-W6, UI-W8): the ▾ at the count line opens one pop-up over the bar with the sweep data sheet and 'Re-check the pass
  // rules', the page's own two sections, moved in as the bar's other parts are. It lives inside the sweep window, so a press in it is a press
  // in the bar (its ⋯ peek stays), and shows in the browser's top layer (popover, as ⓘ does in 30-drawing.js), above every window.
  let sheetP = null;
  function sheetPop() {
    if (sheetP) return sheetP;
    const W = wins.sweep, btn = el('button', 'btn ghost sm te-sheetbtn', '▾'), pop = el('div', 'te-sheetpop'), name = TXT('sweepsheet.pop.name');
    btn.type = 'button'; btn.id = 'sweepSheetBtn'; btn.dataset.level = 'quiet'; btn.title = name; btn.setAttribute('aria-label', name);
    btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'sweepSheetPop');
    pop.id = 'sweepSheetPop'; pop.tabIndex = -1; pop.setAttribute('popover', 'manual'); pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', name);
    W.appendChild(pop);
    let open = false, first = true, eat = 0;
    const seen = e => !!e && e.getClientRects().length > 0, toastOf = e => e.closest && e.closest('.te-toast, #toast');
    // 8 px above the bar, under the top bar and the results card, clear of the windows and tabs beside it. Where they leave less than
    // 300 px it takes the stage's width and lies over them
    function place() {
      if (!open) return;
      if (!seen(btn)) { close(true); return; }   // the bar went to its icons or its tab
      const vw = innerWidth, vh = innerHeight, b = W.getBoundingClientRect(), box = e => e.getBoundingClientRect();
      let top = Math.max(...[S.shell.bar === 'T' ? barTabBox : nav, card].filter(seen).map(e => box(e).bottom), 0) + 8, end = b.top - 8;
      // a very small page (400 % zoom, #906): under 200 px there, it starts at the page's top margin, and if that isn't enough it also ends at the bottom one
      if (end - top < 200) { top = M; if (end - top < 200) end = vh - M; }
      let l = Math.max(M, b.left), r = vw - M;
      for (const e of Object.values(wins).concat(Object.values(tabs))) {
        if (!e || e === W || e === tabs.sweep || !seen(e)) continue;
        const q = box(e); if (q.bottom <= top || q.top >= end) continue;
        if ((q.left + q.right) / 2 < vw / 2 && q.left <= l) l = Math.max(l, q.right + 8); else r = Math.min(r, q.left - 8);
      }
      if (r - l < 300) { l = M; r = vw - M; }
      Object.assign(pop.style, { left: Math.round(l) + 'px', bottom: Math.round(vh - end) + 'px', width: Math.floor(Math.min(720, r - l)) + 'px', maxHeight: Math.max(0, Math.floor(end - top)) + 'px' });
    }
    // back: focus that was in it goes to the ▾, or to the bar's first control when the ▾ isn't on screen, never <body> (UI-K2)
    function close(back) {
      if (!open) return false;
      const had = pop.contains(document.activeElement); open = false;
      pop.hidePopover(); btn.setAttribute('aria-expanded', 'false'); btn.textContent = '▾';
      if (back && had) { const t = seen(btn) ? btn : [...W.querySelectorAll('button')].find(seen); if (t) t.focus({ preventScroll: true }); }
      return true;
    }
    function show() {
      if (first) { first = false; ['sheetBox', 'rulesBox'].forEach(id => { $(id).open = true; }); }   // both parts open the first time; then as the person leaves them
      open = true; pop.showPopover(); btn.setAttribute('aria-expanded', 'true'); btn.textContent = '▴';
      place(); pop.scrollTop = 0; /* from its top: a re-check scrolls it to its answer (85-sweep-sheets.js) */ pop.focus({ preventScroll: true });
    }
    btn.addEventListener('click', () => { if (open) close(true); else show(); });
    // Download the sheet asks for a file name in a dialog, which this pop-up would lie over: it closes first, with focus on the ▾, so the dialog
    // gives the focus back there
    pop.addEventListener('click', ev => { if (ev.target.closest('#sheetCsv')) { close(false); btn.focus({ preventScroll: true }); } }, true);
    // UI-W8: a press outside closes it and does nothing else: caught on window, before any other listener, and its click is eaten too
    window.addEventListener('pointerdown', ev => {
      eat = 0; if (!open || pop.contains(ev.target) || btn.contains(ev.target) || toastOf(ev.target)) return;
      eat = 1; ev.preventDefault(); ev.stopImmediatePropagation(); close(true);
    }, true);
    ['mousedown', 'mouseup', 'pointerup', 'click', 'dblclick'].forEach(k => window.addEventListener(k, ev => {
      if (!eat || !ev.isTrusted || (k === 'click' && !ev.detail)) return;   // Enter's own click still acts
      ev.preventDefault(); ev.stopImmediatePropagation(); if (k === 'click') eat = 0;
    }, true));
    window.addEventListener('pointercancel', () => { eat = 0; }, true);
    window.addEventListener('keydown', ev => {
      eat = 0; if (!open || ev.key !== 'Escape' || !(pop.contains(document.activeElement) || btn === document.activeElement || document.activeElement === document.body)) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); if (document.activeElement === document.body) pop.focus({ preventScroll: true }); close(true);
    }, true);
    // focus moving on closes it too, and leaves the focus where it went. A toast isn't outside, but its button is never under the pop-up
    document.addEventListener('focusin', ev => {
      if (!open || pop.contains(ev.target) || btn.contains(ev.target)) return;
      if (toastOf(ev.target)) { const a = ev.target.getBoundingClientRect(), b = pop.getBoundingClientRect(); if (a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom) return; }
      close(false);
    }, true);
    new MutationObserver(place).observe(W, { attributes: true, attributeFilter: ['style', 'class', 'data-state', 'data-fit', 'hidden'] });
    window.addEventListener('resize', () => requestAnimationFrame(() => requestAnimationFrame(place)));
    return (sheetP = { btn, pop, close });
  }
  // ---------- the sweep bar (UI-A2, UI-W15, UI-S5, UI-S9) ----------
  // One row, bottom-left, always on screen: Run sweep, the count line, the progress bar and Cancel while a search runs. After a reload with a stopped
  // large search the app shows #ckKey, which stands in the count line's place, and #ckBox at the top of Sweep settings (#1067, BPD-97). Every element keeps its id and its listeners: they are moved, never re-wired.
  // The rest of the sweep (the other buttons, the ranges, the tables) sits under 'Sweep settings' in the same window. The orange stripe follows
  // the app's own out-of-date banner (.staleMsg), so nothing here reads the sweep's variables.
  function fillSweepBar() {
    const sheetWas = sheetPop().close(false);   // a place switch moves its two parts out and in again
    const W = wins.sweep, sum = W.querySelector('.s-sum'), body = W.querySelector('.s-bd');
    sum.classList.add('te-sweepbar');
    const prog = $('sweepBar') && $('sweepBar').parentNode;
    mv($('runSweep'), sum); mv($('ckKey'), sum); mv(R.sweepCount, sum); sum.appendChild(sheetPop().btn);   // the count line's own ▾ (UI-W6), right after it
    [prog, $('bigMsg'), $('bigCancel')].forEach(n => mv(n, sum));
    ['sheetBox', 'rulesBox'].forEach(id => mv($(id), sheetPop().pop));
    if (prog) prog.classList.add('te-sweepprog');
    // UI-W15: the main action keeps one line; the count line is the part that ellipsises
    if ($('runSweep')) Object.assign($('runSweep').style, { whiteSpace: 'nowrap', flex: '0 0 auto' });
    let tg = $('sweepMore'); if (!tg) { tg = el('button', 'btn ghost sm'); tg.dataset.level = 'quiet'; tg.type = 'button'; tg.id = 'sweepMore'; tg.setAttribute('aria-expanded', 'false'); tg.textContent = 'Sweep settings ▾'; tg.addEventListener('click', () => { const o = W.dataset.more !== '1'; W.dataset.more = o ? '1' : ''; tg.setAttribute('aria-expanded', String(o)); tg.textContent = o ? 'Sweep settings ▴' : 'Sweep settings ▾'; layout(); }); }
    sum.appendChild(tg);   // last, also after a later fill() (a place switch)
    const at = document.activeElement; if (sheetWas && (at === document.body || !at.getClientRects().length)) sheetPop().btn.focus({ preventScroll: true });   // the pop-up was open: focus stays on the bar (UI-K2)
    // the buttons that stay in the old summary row go to the top of the body, so the bar itself stays one row
    let more = body.querySelector(':scope > .te-sweepmore'); if (!more) { more = el('div', 'te-sweepmore'); body.insertBefore(more, body.firstChild); }
    mv(R.sweepBtns, more);
    mv($('ckBox'), body); body.insertBefore($('ckBox'), more);
    const ck = $('ckKey'), offer = () => { W.classList.toggle('resume', canResume()); };
    if (!W._ck) { W._ck = new MutationObserver(() => { offer(); paintWins(); if (W.dataset.fit === 'I') paintIcons('sweep'); }); W._ck.observe(ck, { attributes: true, attributeFilter: ['hidden', 'title'] }); }
    offer();
    // as icons the number follows the count line, in place: a repaint between mouse down and up would lose a press on the keys beside it (#1074)
    if (!W._n) { W._n = new MutationObserver(() => {
      if (W.dataset.state !== 'I') return;
      const e = W.querySelector('.te-swn'), n = canResume() ? '' : sweepN(); if (!e && !n) return;
      if (!e || !n) { paintIcons('sweep'); layout(); return; }
      const was = e.textContent; e.textContent = n; e.title = R.sweepCount.textContent.trim(); e.setAttribute('aria-label', e.title); if (was.length !== n.length) layout();
    }); W._n.observe(R.sweepCount, { childList: true, characterData: true, subtree: true }); }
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
  function paintWins() {
    paintBadge();
    const P = place(); if (togReady) paintToggles();   // the 3D-only toggles follow the 2D/3D switch (UI-A8)
    Object.keys(WIN).forEach(id => {
      const s = wins[id], st = id === 'pip' ? pipS() : S.shell.w[P][id], w = WIN[id];
      if (id === 'view' && P === 'truss') s.dataset.empty = '1';
      const empty = s.dataset.empty === '1';
      const pg = id === 'inputs' && inPage;   // the Inputs page shows the words whatever the window's state (UI-S3); the state is kept
      s.dataset.state = pg ? 'W' : st; s.hidden = empty || (!pg && PIECE[id] != null && st === 'T' && !s.classList.contains('peek')); s.setAttribute('aria-label', w.title());
      s.querySelector('.wt').textContent = w.title();
      const right = w.home === 'right', [sh, gr] = [s.querySelector('[data-step="shrink"]'), s.querySelector('[data-step="grow"]')];
      sh.textContent = right ? '›' : '‹'; gr.textContent = right ? '‹' : '›';
      sh.setAttribute('aria-label', `${id === 'results' || st === 'I' ? 'Hide' : 'Shrink'} ${w.title()}${st === 'W' && id !== 'results' ? ' to icons' : ''}`); sh.title = sh.getAttribute('aria-label');
      gr.setAttribute('aria-label', `Grow ${w.title()} to words and icons`); gr.title = gr.getAttribute('aria-label');
      gr.hidden = st === 'W' || id === 'results';
      sh.setAttribute('aria-expanded', 'true');   // the key that folds a window is there only while the window is, as words or icons (#242, WCAG 4.1.2). Grow says nothing: its name does; the edge tabs are set in layout()
      if (tabs[id]) { tabs[id].hidden = empty || (st !== 'T' && s.dataset.fit !== 'T') || pg; tabs[id].textContent = (PIECE[id] || '') + w.title(); tabs[id].setAttribute('aria-label', `Show ${w.title()}${id === 'sweep' && canResume() ? ', a large search can be resumed' : ''}`); tabs[id].title = `Show ${w.title()} (hover to peek)`; }
      if (st === 'I' && !pg) paintIcons(id);
    });
    // UI-W7: the ◂ ⧉ ‹what it shows› tab is on screen in every state; it shows the PIP, or folds it back to the tab. UI-H9: neither is
    // there before the PIP has first opened
    namePip(); pipTab.hidden = pipGone(); if (pipGone()) PIP.hidden = true;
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
  // BPD-99 (#1081, UI-W15): on a page too low for that peek above the small view's corner (less than LOW_PEEK px free there) it stands at the
  // bottom of the page and may lie over the small view or its tab. sweepLow: it does now. sweepRest: where the bar was before that peek (null:
  // folded), which the open small view goes on docking to, so the peek never moves it. In memory only
  const LOW_PEEK = 120;
  let sweepLow = false, sweepRest = null;
  function endSweepPeek(focusMore) {
    if (!sweepPeek) return;
    sweepPeek = 0; wins.sweep.classList.remove('peek'); layout();
    if (focusMore) { const g = wins.sweep.querySelector('.s-icons [data-ic="grow"]'); if (g) g.focus({ preventScroll: true }); }
  }
  // Esc from inside the peek, or a press anywhere outside the bar, gives back the fitted icons; Esc puts focus on ⋯ (UI-W15 1.5.14)
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && sweepPeek && wins.sweep.contains(document.activeElement)) { ev.preventDefault(); ev.stopPropagation(); endSweepPeek(true); } }, true);
  document.addEventListener('pointerdown', ev => { if (sweepPeek && !wins.sweep.contains(ev.target)) endSweepPeek(false); }, true);
  // BPD-99 (WCAG 2.4.11): on that low page the bar gives way when the focus goes to something it covers, so the focus is never hidden
  document.addEventListener('focusin', ev => {
    const W = wins.sweep; if (!sweepLow || W.contains(ev.target)) return;
    const a = W.getBoundingClientRect(), b = ev.target.getBoundingClientRect();
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) endSweepPeek(false);
  });
  // ---------- UIE-28 (TE-B-2086; UI-W16, UI-W15, UI-K2, WCAG 2.4.3): the Drawing window / Chart key with no room ----------
  // Where the right-edge stack leaves it less than its title row, it opens as its edge tab (layout() below, data-fit). Only what is shown
  // changes: the saved state stays, so a taller stage or a folded small view gives the window back. Asking for it there (its tab) never does
  // nothing: the words open as a peek until Esc, a press outside it, or room for the window.
  let keyPeek = '';   // the place whose peek was asked for by a press, or '' (in memory only, like sweepPeek)
  let viewPeek = '';   // the same for View options in Analysis (#962)
  function endKeyPeek() {
    if (!keyPeek) return;
    keyPeek = ''; wins.drawing.classList.remove('peek'); layout();   // focus inside it goes to its tab (layout)
  }
  // RMA-160 (#1130, UI-W15, WCAG 2.4.11): those words give way when the focus goes to a control that lies wholly under them; the focus stays where it
  // went. Looked at in the next frame, because the browser scrolls the control into view after focusin. Only the part its scrollers show counts
  document.addEventListener('focusin', () => { if (keyPeek) requestAnimationFrame(() => {
    const D = wins.drawing, e = document.activeElement; if (!keyPeek || !e || e === document.body || D.contains(e) || !e.getClientRects().length) return;
    const d = D.getBoundingClientRect(), q = e.getBoundingClientRect(), r = { l: Math.max(0, q.left), t: Math.max(0, q.top), r: Math.min(innerWidth, q.right), b: Math.min(innerHeight, q.bottom) };
    for (let n = e.parentElement; n && n !== stage; n = n.parentElement) if (getComputedStyle(n).overflowY !== 'visible') { const c = n.getBoundingClientRect(); r.l = Math.max(r.l, c.left); r.t = Math.max(r.t, c.top); r.r = Math.min(r.r, c.right); r.b = Math.min(r.b, c.bottom); }
    if (r.l < r.r && r.t < r.b && r.l >= d.left - 1 && r.r <= d.right + 1 && r.t >= d.top - 1 && r.b <= d.bottom + 1 && D.contains(document.elementFromPoint((r.l + r.r) / 2, (r.t + r.b) / 2))) endKeyPeek();
  }); });
  function endViewPeek() {
    if (!viewPeek) return;
    viewPeek = ''; wins.view.classList.remove('peek'); layout();
  }
  // ---------- UIE-42 (TE-B-2229; UI-W15 1.5.63 and 1.5.64, UI-A24): Inputs in words beside the open small view, on Design history ----------
  // Where the two would leave the list no room for a Load key (layout() below), Inputs shows as its icons. Only what is shown changes: the
  // saved state stays words. Asked for there (› or an icon; a press on its tab gives the icons), the words open as a peek over the list until
  // Esc, a press outside it, or room for them. In memory only
  let inFit = '', inTry = '';   // the stage and windows (fitKey) Inputs is fitted to its icons for, or ''; and the ones the words were last tried in
  let inPeek = false, inAsk = false;   // the words were asked for; a press inside the window is being handled
  wins.inputs.addEventListener('click', ev => { inAsk = !inHov || !!ev.target.closest('[data-step="grow"]'); setTimeout(() => { inAsk = false; }, 0); }, true);
  const fitKey = () => { const w = S.shell.w[place()]; return place() === 'analysis' && S.tab === 'hist' && w.inputs === 'W' && pipS() === 'W' && !pipAt && !inPage ? [innerWidth, innerHeight, S.shell.bar, stage.dataset.theme, w.view, w.drawing, w.sweep].join() : lowKey() || sideKey(); };
  // RMA-159 (#1098, UI-W16): the same for the folded small view beside the folded Sweep bar, on every place, where Inputs in words leaves the small view's tab
  // no clear place on a short, narrow page (layout() below)
  const lowKey = () => { const w = S.shell.w[place()]; return w.inputs === 'W' && w.sweep === 'T' && (pipS() === 'T' || pipAt) && !inPage ? ['low', place(), innerWidth, innerHeight, S.shell.bar, stage.dataset.theme, w.view, w.drawing].join() : ''; };
  // RMA-161 (#1109, UI-W16): and for the open small view where it stands left of the view control (a phone held sideways), on every place
  const sideKey = () => { const w = S.shell.w[place()]; return w.inputs === 'W' && pipS() === 'W' && !pipAt && !inPage ? ['side', place(), innerWidth, innerHeight, S.shell.bar, stage.dataset.theme, place() === 'analysis' ? [S.tab, S.tradeDim] : S.anaMode, w.view, w.drawing, w.sweep].join() : ''; };
  // draws Inputs as fitted (its icons, or the peek) or, on = false, as its saved state again
  function fitInputs(on) {
    const I = wins.inputs, st = S.shell.w[place()].inputs, W = on ? inPeek : st === 'W', first = on && !I.dataset.fit;
    I.dataset.fit = on ? 'I' : ''; if (!inPage) I.dataset.state = on ? (W ? 'W' : 'I') : st;
    I.classList.toggle('peek', on && W); I.style.backgroundColor = on && W ? 'rgb(from var(--te-panel) r g b / 1)' : ''; I.style.opacity = on && W ? '1' : '';   // it lies over words: a solid ground (UI-W17, ART-K2)
    I.hidden = I.dataset.empty === '1' || (!on && st === 'T' && !inPage);
    I.querySelector('.s-ph [data-step="shrink"]').hidden = on && !W; I.querySelector('.s-ph [data-step="grow"]').hidden = W;
    if (first) paintIcons('inputs');
  }
  // UIE-46 (TE-B-2244, UI-W15 1.5.65, UI-W9): where a click on its tab would give those icons (inWould, from layout() below), pointing at the tab
  // peeks at them too, never at the words. The window piece still opens, places and closes the peek; only what it shows changes, and the saved
  // state stays the tab. A click keeps the icons; on › it asks for the words (inAsk above)
  let inWould = false, inHov = false, tabLost = false;   // tabLost: the piece, closing the peek of icons, hid the tab that had the focus
  tabs.inputs.addEventListener('blur', () => { tabLost = inHov && tabs.inputs.hidden; });
  function hovInputs() {
    const I = wins.inputs, st = S.shell.w[place()].inputs, on = inWould && !inPage && st === 'T' && I.classList.contains('peek');
    if (!on && !inHov) return;
    const first = on && !inHov, had = !on && st === 'T' && (tabLost || I.contains(document.activeElement)), empty = I.dataset.empty === '1';
    inHov = on; tabLost = false; if (!inPage) I.dataset.state = on ? 'I' : st;
    I.style.backgroundColor = on ? 'rgb(from var(--te-panel) r g b / 1)' : ''; I.style.opacity = on ? '1' : '';   // over the list's words, as the pressed peek
    I.querySelector('.s-ph [data-step="shrink"]').hidden = on; I.querySelector('.s-ph [data-step="grow"]').hidden = !on && st === 'W';
    if (on) { I.style.width = '52px'; if (first) paintIcons('inputs'); return; }
    I.hidden = empty || (st === 'T' && !inPage && !I.classList.contains('peek')); tabs.inputs.hidden = empty || st !== 'T' || inPage;
    if (had && (I.hidden || !document.activeElement.getClientRects().length)) tabs.inputs.focus({ preventScroll: true });   // the focus was on the tab, or in the peek and Esc closed it: the piece's own try came while the tab was hidden. Or on an icon, and a new page size gave the peek its words (UIE-47)
    layoutSoon();   // its words' width again
  }
  new MutationObserver(hovInputs).observe(wins.inputs, { attributes: true, attributeFilter: ['class'] });
  // UI-K2, WCAG 2.4.3: the focus follows a switch between words and icons: a section and its icon, else the window's own key
  let inFoc = null;   // the control in Inputs that has the focus, or lost it only because it was hidden (Chromium then drops it to the page)
  wins.inputs.addEventListener('focusin', ev => { inFoc = ev.target; });
  // RMA-149 (#1077, UI-K4, ART-S5, WCAG 2.4.7): on a narrow page Inputs scrolls sideways, and Chromium leaves a key that is partly in view where it is. A
  // control that takes the focus from the keyboard is brought in with 8 px on each side, room for its ring; one wider than the room shows its left end. A
  // press moves nothing: some keys are made again after a click and focused then, so ':focus-visible' is asked too. A key press ends inPress as well, for a
  // right click whose release went to the browser's own menu
  let inPress = false;
  document.addEventListener('pointerdown', () => { inPress = true; }, true);
  ['mouseup', 'pointercancel', 'keydown'].forEach(t => document.addEventListener(t, () => { inPress = false; }, true));
  R.pane.addEventListener('focusin', ev => {
    const P = R.pane; if (inPress || P.scrollWidth <= P.clientWidth + 1 || !ev.target.matches(':focus-visible')) return;
    const q = ev.target.getBoundingClientRect(), l = P.getBoundingClientRect().left + P.clientLeft + 8, r = l + P.clientWidth - 16;
    if (q.left < l || q.width > r - l) P.scrollLeft += q.left - l; else if (q.right > r) P.scrollLeft += q.right - r;
  });
  wins.inputs.addEventListener('focusout', ev => { if (ev.relatedTarget || ev.target.getClientRects().length) inFoc = null; });
  function fitFocus() {
    const I = wins.inputs, a = document.activeElement, f = a && a !== document.body ? a : inFoc; if (!f || !I.contains(f) || f.getClientRects().length) return;
    const secs = [...R.pane.querySelectorAll(':scope > details.grp')], k = f.dataset.ic ? +f.dataset.ic.slice(1) : secs.findIndex(d => d.contains(f)), words = I.dataset.state === 'W';
    const t = [k < 0 ? null : words ? secs[k] && secs[k].querySelector('summary') : I.querySelector(`.s-icons [data-ic="g${k}"]`), ...I.querySelectorAll('.s-ph [data-step]'), tabs.inputs].find(e => e && e.getClientRects().length);
    if (t) { t.focus({ preventScroll: true }); fitView(t); }
  }
  // UIE-45 (WCAG 2.4.11): and it is in view: the box in Inputs' window that holds it scrolls as little as it takes, nothing else does
  function fitView(t) {
    let x = t.parentElement; while (x && x !== stage && !(x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY))) x = x.parentElement;
    if (!x || !wins.inputs.contains(x)) return;
    const c = t.getBoundingClientRect(), v = x.getBoundingClientRect(), up = c.top - 8 - v.top, dn = c.bottom + 8 - v.top - x.clientHeight;
    if (up < 0) x.scrollTop += Math.floor(up); else if (dn > 0) x.scrollTop += Math.ceil(dn);
  }
  // BPD-94 (TE-B-2256, #1022, UI-A24, WCAG 2.4.11): a control in Inputs' words that was in view stays in view when the page gets a new size; one the
  // person had scrolled out of view stays where it is. In view or not is noted as the person moves the focus or scrolls, only while the page has the
  // size layout() last ran at: by the time layout() runs, the window has already shrunk
  const inBox = wins.inputs.querySelector('.s-bd'), inSize = () => innerWidth + 'x' + innerHeight;
  let inSeen = { size: '', on: null, ok: false, top: 0, y: 0 };
  const inLook = () => { const f = document.activeElement, on = inBox.contains(f) && f.getClientRects().length ? f : null, c = on && on.getBoundingClientRect(), y = on ? c.top - inBox.getBoundingClientRect().top : 0;
    return { size: inSize(), on, ok: !!on && y >= -1 && y + c.height <= inBox.clientHeight + 1, top: inBox.scrollTop, y }; };
  const inNote = () => { if (inSeen.size === inSize()) inSeen = inLook(); };
  wins.inputs.addEventListener('focusin', inNote); inBox.addEventListener('scroll', inNote, { passive: true });
  function fitSeen() {
    const was = inSeen, now = inLook(); if (was.size === now.size) return;
    // scrolled by the person in the same frame as the new size: the control moved by about as much as the box scrolled (new line breaks alone don't do that)
    const d = now.top - was.top, moved = Math.abs(d) > 40 && Math.abs(now.y - was.y + d) < Math.abs(d) / 2;
    if (was.ok && now.on && now.on === was.on && !now.ok && !moved) fitView(now.on);
    inSeen = inLook();
  }
  function endInPeek() { if (inPeek) { inPeek = false; layout(); } }
  // a number typed but not entered is never applied by Esc: the first Esc gives the old one back, the next closes the peek (as pieces.js does)
  let typedIn = null, backIn = null;
  wins.inputs.addEventListener('beforeinput', ev => { const b = ev.target; if (b.matches('input,textarea') && (!typedIn || typedIn.box !== b)) typedIn = { box: b, was: b.value }; });
  ['change', 'focusout'].forEach(e => wins.inputs.addEventListener(e, () => { typedIn = null; }));
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || !backIn || ev.defaultPrevented) return;
    ev.preventDefault(); backIn.box.value = backIn.was; backIn.box.dispatchEvent(new Event('input', { bubbles: true })); backIn = null;
  });
  const escTyped = () => {
    const a = document.activeElement, t = typedIn; backIn = null; if (!t || t.box !== a) return false;
    const was = a.inUse != null ? a.inUse : t.was; if (a.value === was) return false;
    backIn = { box: a, was }; typedIn = null; return true;
  };
  const FITPEEK = [['drawing', () => keyPeek, endKeyPeek], ['view', () => viewPeek, endViewPeek], ['inputs', () => inPeek && !!inFit, endInPeek]];
  FITPEEK.forEach(([id, on, end]) => {
    const inIt = n => wins[id].contains(n) || tabs[id].contains(n);
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && on() && inIt(document.activeElement) && !(id === 'inputs' && escTyped())) { ev.preventDefault(); ev.stopPropagation(); end(); } }, true);
    // with the focus anywhere else, what has it hears Esc first, then an open pop-up; else the peek closes and the focus stays (UI-W9, WCAG 2.4.11), as in pieces.js
    let mine = false;
    document.addEventListener('keydown', ev => { mine = ev.key === 'Escape' && !ev.isComposing && on() && !inIt(document.activeElement) && !popOpen(); }, true);
    document.addEventListener('keydown', ev => { if (mine && !ev.defaultPrevented && on()) { ev.preventDefault(); end(); } });
    document.addEventListener('pointerdown', ev => { if (on() && !inIt(ev.target)) end(); }, true);
  });
  // a peek that was pressed open stays when the pointer leaves it; the window piece closes only the hovered ones (UI-W9)
  stage.addEventListener('mouseleave', ev => { if ((keyPeek && (ev.target === wins.drawing || ev.target === tabs.drawing)) || (viewPeek && (ev.target === wins.view || ev.target === tabs.view)) || (inPeek && (ev.target === wins.inputs || ev.target === tabs.inputs))) ev.stopPropagation(); }, true);
  // Beside the tab there is no room for that peek (that is why it is a tab), so it sits left of View options, the small view and the tab,
  // lined up with the tab's top as far as the stage allows, above the sweep bar where they share a column.
  // #962: View options' own peek the same way, left of the view control too.
  function placeKeyPeek() { placeFitPeek('drawing'); groundKeyPeek(); }
  // #1115 (UI-W17, ART-K2): where the peek of Drawing or the Chart key lies over another window, or over the Design history list, it has a solid
  // ground, so nothing shows through. Its observer (below) calls this too, so it goes when the peek does; it writes only what changes
  function groundKeyPeek() {
    const D = wins.drawing, box = e => e && e.getClientRects().length ? e.getBoundingClientRect() : null, d = D.classList.contains('peek') && box(D);
    const over = !!d && [...Object.values(wins).filter(w => w !== D), S.shell.place === 'analysis' && S.tab === 'hist' && document.querySelector('#fsFill > [data-panel="hist"]')]
      .some(e => { const r = box(e); return r && d.left < r.right && r.left < d.right && d.top < r.bottom && r.top < d.bottom; });
    if ((D.dataset.solid === '1') === over) return;
    D.dataset.solid = over ? '1' : ''; D.style.backgroundColor = over ? 'rgb(from var(--te-panel) r g b / 1)' : ''; D.style.opacity = over ? '1' : '';
  }
  function placeViewPeek() { placeFitPeek('view'); }
  // UIE-59 (#1134, UI-W17, ART-K2, WCAG 2.4.11): a window's words asked for by a press count as a window, so while they show, a hovered peek of another
  // window takes the layer above theirs (79), on a solid ground where it lies over them; an open results list goes one up again (UI-W8). The small
  // view's peek has its own (#1115, in layout), and the ground of Drawing or the Chart key is groundKeyPeek()'s. It writes only what changes
  let resZ = '';   // the results list's layer over the small view's peek, from layout()
  function layerPeeks() {
    const put = (e, k, v) => { if (e.style[k] !== v) e.style[k] = v; }, box = e => e.getClientRects().length ? e.getBoundingClientRect() : null;
    const four = [['drawing', keyPeek], ['view', viewPeek], ['inputs', inPeek], ['sweep', sweepPeek]].map(([id, on]) => [wins[id], on]).filter(([W]) => W.classList.contains('peek'));
    const asked = four.filter(([, on]) => on).map(([W]) => box(W)).filter(Boolean), hov = asked.length ? four.filter(([, on]) => !on).map(([W]) => W) : [];
    ['drawing', 'view', 'inputs', 'sweep'].forEach(id => put(wins[id], 'zIndex', hov.includes(wins[id]) ? '80' : ''));
    put(wins.results, 'zIndex', hov.length ? '81' : resZ);
    for (const W of [wins.view, wins.inputs, wins.sweep]) {
      // RMA-160 (#1130): the folded Sweep bar's hovered peek moves no window, so it may lie over any of them: solid there too, words asked for or not
      const bar = W === wins.sweep && !sweepPeek && S.shell.w[place()].sweep === 'T' && W.classList.contains('peek');
      const p = (bar || hov.includes(W)) && box(W), over = !!p && (bar ? Object.values(wins).filter(q => q !== W).map(box).filter(Boolean) : asked).some(r => p.left < r.right && r.left < p.right && p.top < r.bottom && r.top < p.bottom);
      if (over) { if (W.style.opacity !== '1') { W.style.backgroundColor = 'rgb(from var(--te-panel) r g b / 1)'; W.style.opacity = '1'; if (W === wins.inputs) W.dataset.solid = '1'; } }
      // layout() takes it off the other two; Inputs' peek opens and closes without one, and its icons and its own words keep theirs
      else if (W.dataset.solid) { W.dataset.solid = ''; if (!inHov && !inPeek) { W.style.backgroundColor = ''; W.style.opacity = ''; } }
    }
  }
  // RMA-161 (#1109, the UI Designer on #1159): the narrowest View options can be with none of its controls cut off sideways, frame and scroll bar included. Asked of its
  // body alone: placeFitPeek()'s observer watches the window's own style
  function viewNeed() {
    const V = wins.view, B = V.querySelector('.s-bd'), w = B.style.width, frame = V.offsetWidth - B.offsetWidth; B.style.width = 'min-content';
    const n = 2 * B.offsetWidth - B.clientWidth; B.style.width = w; return Math.max(144, Math.ceil(n + frame));
  }
  function placeFitPeek(id) {
    const D = wins[id], T = tabs[id], vw = innerWidth, W = id === 'view' ? Math.floor(Math.min(640, Math.max(vw * 0.4, 280), vw - 2 * M)) : Math.min(WIN.drawing.w, vw - 2 * M);
    if (!D.classList.contains('peek') || !(D.dataset.fit || T.classList.contains('tab-low'))) return;
    const box = e => e && e.getClientRects().length ? e.getBoundingClientRect() : null;
    const pv = pipAt || (pipS() === 'T' && !pipAway()) ? null : PIP;   // UIE-56 (UI-W17): the small view's hovered peek moves nothing, this peek included
    // RMA-160 (#1130, UI-W15, UI-W17): 8 px clear of the small view's own tab: left of it where it stands upright, above it where it lies flat; and above the
    // Sweep tab. Only the Sweep bar at rest counts, never its hovered peek. One place, written once: the observer below watches style.
    // #1143: Drawing's and the Chart key's stand left of View options' tab too, where that window is folded
    const pt = box(tabs.pip), flat = !!pt && tabs.pip.classList.contains('pip-low');
    const edge = list => Math.min(vw - M, ...list.map(box).concat(id === 'view' && padLeft ? { left: padLeft, right: vw } : null).filter(r => r && r.right > vw / 2).map(r => r.left - 8));
    const keep = [id === 'drawing' ? tabs.view : null, T, flat ? null : tabs.pip]; let x = edge([id === 'view' ? null : wins.view, pv, ...keep]);
    // RMA-161 (UI-W15, the Architecture Lead's MUST on #1159): and 8 px clear of folded Inputs' tab on the left edge
    const it = box(tabs.inputs), lo = it && it.left < vw / 2 ? Math.ceil(it.right) + 8 : M;
    if (x - lo < (id === 'view' ? viewNeed() : 144)) x = edge(keep);   // no width left beside an open window (the small view on a phone): it lies over that window, on its solid ground, and still over no tab
    const w = Math.min(W, x - lo), left = Math.round(Math.max(lo, x - w)), top0 = Math.ceil(Math.max(44, ...[S.shell.bar === 'T' ? barTabBox : nav, card].map(e => e.getBoundingClientRect().bottom)) + 8);
    const sr = S.shell.w[place()].sweep === 'T' && !sweepPeek ? null : box(wins.sweep), over = q => !!q && q.left < left + w + 8 && q.right > left - 8;
    const bot = Math.min(sr && sr.left < left + w && sr.right > left ? sr.top - 8 : innerHeight - M, ...[flat ? pt : null, box(tabs.sweep)].filter(over).map(q => q.top - 8));
    const put = o => Object.entries(o).forEach(([k, v]) => { if (D.style[k] !== v) D.style[k] = v; });
    if (id === 'view') put({ maxWidth: w + 'px' });   // layout()'s 40 % of the page is for the window in its column; on a page under 700 px it would cut this peek narrower than its controls
    put({ width: w + 'px', maxHeight: Math.max(0, Math.floor(bot - top0)) + 'px', left: 'auto', right: (vw - left - w) + 'px', bottom: 'auto' });
    put({ top: Math.round(Math.max(top0, Math.min(T.getBoundingClientRect().top, bot - D.offsetHeight))) + 'px' });
  }
  // the window piece places a hovered peek beside its tab by itself: put it where it fits
  new MutationObserver(placeKeyPeek).observe(wins.drawing, { attributes: true, attributeFilter: ['class', 'style'] });
  new MutationObserver(placeViewPeek).observe(wins.view, { attributes: true, attributeFilter: ['class', 'style'] });
  // UIE-59: the window piece opens, places and closes the hovered peeks of Drawing and Inputs without a layout()
  { const mo = new MutationObserver(layerPeeks); [wins.drawing, wins.inputs].forEach(W => mo.observe(W, { attributes: true, attributeFilter: ['class', 'style'] })); }
  // UI-W15 with UI-W16: the narrowest the bar's words state can be with every part whole: Run sweep, the progress bar at its 60 px minimum,
  // Cancel or the Resume key when they show, and 'Sweep settings ▾'. The count line and #bigMsg ellipsise, so they count as 0.
  // Each part counts its own border box (a Notebook button has a 2 px border that scrollWidth leaves out), and the bar adds the
  // window's own frame, read from the theme: every border and padding between #win-sweep's edge and .s-sum (Notebook's bezel is 7 px
  // a side, Wireframe's border 1 px; FVL MUST on #538).
  // 'Sweep settings ▾' stands at the right end by margin-left:auto, which reads as the row's free room, so it isn't counted: with no progress bar
  // to take that room the bar asked for more each time and flipped between words and icons (#1067, BPD-97).
  function sweepNeed() {
    const W = wins.sweep, sum = W.querySelector('.s-sum'), px = v => parseFloat(v) || 0;
    const side = c => px(c.borderLeftWidth) + px(c.borderRightWidth) + px(c.paddingLeft) + px(c.paddingRight);
    const k = [...sum.children].filter(e => { const c = getComputedStyle(e); return !e.hidden && c.display !== 'none' && c.position !== 'absolute'; });   // absolute: the count line while Resume stands in its place
    const cs = getComputedStyle(sum), gap = px(cs.columnGap);
    const own = e => { const c = getComputedStyle(e); return Math.max(e.getBoundingClientRect().width, e.scrollWidth + px(c.borderLeftWidth) + px(c.borderRightWidth)) + (e.id === 'sweepMore' ? 0 : px(c.marginLeft)) + px(c.marginRight); };
    const w = k.reduce((a, e) => a + (e.classList.contains('te-sweepprog') ? (px(getComputedStyle(e).minWidth) || 60) : e.classList.contains('note') ? 0 : own(e)), 0);
    let frame = 0; for (let e = sum; e && e !== W.parentElement; e = e.parentElement) frame += side(getComputedStyle(e));
    const keys = W.querySelector('.s-ph'); frame += own(keys);   // the state keys share the row (UI-W6)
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
  // UIE-37 (TE-B-2197, #918, UI-A24): lays Design history out in the first of its boxes (the full width, then the narrower one) that shows 3
  // whole rows, or all of a shorter list. Where neither does, the help text folds behind the ⓘ beside the keys and both are tried again; where 3
  // still don't fit, or the person opens the folded text, the list keeps the height of 3 rows and the whole tab scrolls inside itself.
  // The rows are measured, so it holds in every theme. It writes nothing while neither the boxes nor the table have changed
  const histTb = $('histTbl'), histInfo = $('histHelpBtn'), histText = $('histHelp'), histKeys = histInfo.parentElement;
  // UIE-38 (TE-B-2210, WCAG 1.3.2): opened behind the ⓘ, the text comes after the keys in the page as it does on screen; else before them
  const histUnder = on => { if ((histKeys.nextElementSibling === histText) !== on) histKeys[on ? 'after' : 'before'](histText); };
  // UIE-45 (TE-B-2241, UI-A24, UI-W23, WCAG 2.4.11): was the control in the list that has the focus in view when the person last moved the focus or
  // scrolled? By the time histFit() runs, a turned phone or a zoom has already narrowed the list, so it can't tell that from the page
  const histWrap = histTb.parentElement, histHp = histWrap.closest('[data-panel]'), histSize = () => innerWidth + 'x' + innerHeight, histPos = () => [histHp.scrollTop, histWrap.scrollTop, histWrap.scrollLeft];
  let histWas = false, histSet = { size: '', pos: [0, 0, 0], at: [0, 0, 0] };   // that, where it holds for, and the page size histFit() last ran at
  // where the control stands in each box, for the same three places
  const histAt = f => { const a = histHp.getBoundingClientRect(), b = histWrap.getBoundingClientRect(), c = f.getBoundingClientRect(); return [b.top - a.top, c.top - b.top, c.left - b.left]; };
  // the person scrolled since, in the same frame as the new size (no scroll event yet): then the control moved on the screen by about as much as the place
  // changed. The browser changes a place itself as rows wrap anew, to keep them where they are, then it didn't, or to a box's end, as it grows
  const histMoved = f => { const n = histPos(), y = histAt(f); return n.some((v, i) => { const x = i ? histWrap : histHp, end = i === 2 ? x.scrollWidth - x.clientWidth : x.scrollHeight - x.clientHeight, d = v - histSet.pos[i]; return Math.abs(d) > 40 && !(d < 0 && v >= end - 1) && Math.abs(y[i] - histSet.at[i] + d) < Math.abs(d) / 2; }); };
  // wholly in the list's visible part, below its pinned header row, with room px to spare on each side (its focus ring)
  const histSeen = (f, room) => { const c = f.getBoundingClientRect(), head = histTb.tHead ? histTb.tHead.offsetHeight : 0; return [[histHp, 0], [histWrap, head]].every(([x, h]) => { const v = x.getBoundingClientRect(), l = v.left + x.clientLeft, t = v.top + x.clientTop;
    return c.top - room >= t + h - 1 && c.bottom + room <= t + x.clientHeight + 1 && c.left - room >= l - 1 && c.right + room <= l + x.clientWidth + 1; }); };
  const histNote = ev => {
    const f = document.activeElement; if (!histWrap.contains(f)) return;
    // not the person: the page has a new size that the list isn't fitted to yet, or histFit() scrolled it
    if (histHp.dataset.vfit && (histSize() !== histSet.size || (ev.type === 'scroll' && histPos().join() === histSet.pos.join()))) return;
    histWas = histSeen(f, 0); histSet.pos = histPos(); histSet.at = histAt(f);
  };
  histWrap.addEventListener('focusin', histNote); [histWrap, histHp].forEach(e => e.addEventListener('scroll', histNote, { passive: true }));
  function histFit(hp, boxes) {
    const wrap = histWrap, open = histInfo.getAttribute('aria-expanded') === 'true';
    const key = () => JSON.stringify([boxes, open, stage.dataset.theme, histTb.offsetWidth, histTb.offsetHeight, histSize()]);
    if (hp.dataset.vfit === key()) return;
    const f = document.activeElement, at = [hp.scrollTop, wrap.scrollTop, wrap.scrollLeft];
    const follow = wrap.contains(f) && ((histWas && !histMoved(f)) || histSeen(f, 0));
    const rows = [...histTb.rows].filter(r => r.parentElement.tagName === 'TBODY').slice(0, 3), end = r => r.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top - wrap.clientTop + wrap.scrollTop;
    const put = (b, help) => {
      Object.assign(hp.style, { position: 'absolute', top: b.top + 'px', left: b.left + 'px', right: b.right + 'px', bottom: b.bottom + 'px', width: 'auto', height: 'auto', paddingTop: '8px', paddingBottom: '8px' });
      hp.dataset.help = help; return rows.filter(r => end(r) <= wrap.clientHeight + 1).length;
    };
    hp.dataset.vfit = '1'; delete hp.dataset.short; wrap.style.height = '';
    let best = null;
    for (const help of ['', 'fold']) for (const b of boxes) {
      if (best && best.n >= rows.length) break;
      const n = put(b, help), h = n ? 0 : hp.clientHeight;   // no row in either: the taller box
      if (!best || n > best.n || (n === best.n && h > best.h)) best = { b, help, n, h };
    }
    const fold = best.help === 'fold' || best.n < rows.length; histUnder(fold && open);
    if (put(best.b, !fold ? '' : open ? 'open' : 'fold') < rows.length) { wrap.style.height = Math.ceil(end(rows[rows.length - 1]) + wrap.offsetHeight - wrap.clientHeight) + 8 + 'px'; hp.dataset.short = '1'; }
    // a control brought into view stops clear of the pinned header row, however many lines its words take (WCAG 2.4.11)
    wrap.style.scrollPaddingTop = (histTb.tHead ? histTb.tHead.offsetHeight : 0) + 8 + 'px';
    histInfo.hidden = !fold; if (!fold && f === histInfo) $('logDesign').focus({ preventScroll: true });
    [hp.scrollTop, wrap.scrollTop, wrap.scrollLeft] = at;
    if (follow && !histSeen(f, 7)) f.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    hp.dataset.vfit = key(); histSet = { size: histSize(), pos: histPos(), at: wrap.contains(f) ? histAt(f) : [0, 0, 0] };
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (histTb.closest('[data-vfit]')) layoutSoon(); }).observe(histTb);   // drawn again with taller, shorter, more or fewer rows
  // UIE-38 (TE-B-2210): in a very low tab the text would open below the visible part, so its first line is scrolled into view, as little as it
  // takes and inside the tab only; closing brings the ⓘ back into view the same way. The focus stays where it is
  const histHelp = on => {
    histInfo.setAttribute('aria-expanded', String(on)); layout();
    const hp = histInfo.closest('[data-panel]'), g = document.createRange(); g.selectNodeContents(histText);
    const r = on ? g.getClientRects()[0] : histInfo.getBoundingClientRect(), v = hp.getBoundingClientRect(); if (!r) return;
    if (r.bottom > v.bottom) hp.scrollTop += Math.ceil(r.bottom - v.bottom); else if (r.top < v.top) hp.scrollTop -= Math.ceil(v.top - r.top);
  };
  histInfo.addEventListener('click', () => histHelp(histInfo.getAttribute('aria-expanded') !== 'true'));
  histTb.closest('[data-panel="hist"]').addEventListener('keydown', ev => {   // Esc closes the opened text first
    if (ev.key !== 'Escape' || histInfo.hidden || histInfo.getAttribute('aria-expanded') !== 'true') return;
    ev.preventDefault(); ev.stopPropagation(); histHelp(false); histInfo.focus();
  });
  // UI-W2 (#701): the results card keeps the top row. When the row gets tight, first the bar's sweep count goes (step 1), then the limits of
  // the numbers that pass (2), and only then the card goes under the bar (3), where both show again. An earlier step comes back only with 24 px
  // to spare, so a few px never make the card jump. Hidden from sight only (.top-short in shell.css): the spoken names keep the count and the limits
  let topStep = 0;
  function fitTop(vw) {
    const was = topStep, bar = S.shell.bar === 'T' ? barTabBox : nav; let navR, cw;
    const show = step => {
      nav.classList.toggle('top-short', step === 1 || step === 2); card.classList.toggle('top-short', step === 2);
      navR = bar.getBoundingClientRect(); cw = card.offsetWidth || 360;
    };
    for (topStep = 0; topStep < 3; topStep++) { show(topStep); if (navR.right + 12 + cw <= vw - M - (topStep < was ? 24 : 0)) break; }
    if (topStep === 3) show(3);
    return { navR, cw, down: topStep === 3 };
  }
  // noRoom === true: this frame's first pass found less height for View options than its title row (#962), so this pass shows its tab
  let histPip = null, histAgain = 0;   // the small view's top when the Design history list was fitted, and the extra passes since it last held
  // RMA-151 (TE-B-2306, #1089, #1070; UI-A24, WCAG 2.4.11): layoutAll() takes View options' height limit away while it measures, which puts its scroll
  // back to the top, and the window a press opens is lower than its peek. So on the same place the scroll is put back afterwards, and a control that had
  // the focus in sight before is in sight after, with 5 px for its ring. One the person had scrolled out of sight stays there
  let vAtPlace = '', layDeep = 0;
  // #1088 (UI-W16): where the opened View options has less than two whole rows of its keys beside the open small view, the small view shows as its
  // tab, if that gives View options its two rows (else it stays: pipKept). Measured with the small view in its place; the answer holds while
  // nothing it was measured for has changed (cedeKey), as inFit does. Its saved state stays open
  const cedeKey = () => { const w = S.shell.w[place()]; return place() === 'analysis' && w.view === 'W' && w.pip === 'W' && !pipAt && !inPage && !pipAway() ? [innerWidth, innerHeight, S.shell.bar, stage.dataset.theme, S.tab, S.tradeDim, w.inputs, w.drawing, w.sweep].join() : ''; };
  // RMA-158 (TE-B-2334, #962): with no room for View options at all, a press on its tab opens its words as a peek. The small view steps aside only where
  // that peek would lie over it; beside it both stay in sight. A hovered peek moves nothing (UI-W17). cedeAsk: it stands aside for such a press
  let pipKept = '', cedeAsk = false;
  const peekOver = () => { const a = wins.view.getBoundingClientRect(), b = PIP.getBoundingClientRect(); return viewPeek === place() && a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };
  const viewShort = () => {
    const V = wins.view, B = V.querySelector('.s-bd'); if (V.dataset.empty === '1' || !cedeKey()) return false;
    if (V.dataset.fit === 'T') return peekOver();   // no room at all
    const v = B.getBoundingClientRect(), up = B.scrollTop, rows = [];
    for (const q of [...B.querySelectorAll('button, input, select')].map(k => k.getBoundingClientRect()).filter(q => q.width > 0 && q.height > 0).sort((a, b) => a.top - b.top)) { const z = rows[rows.length - 1]; if (z && q.top < z.b - 2) z.b = Math.max(z.b, q.bottom); else rows.push({ b: q.bottom }); }
    return rows.length > 0 && rows[Math.min(1, rows.length - 1)].b + up > v.bottom + 0.5;
  };
  function pipRepaint() { PIP.dataset.state = pipS(); PIP.querySelector('[data-step="grow"]').hidden = pipS() === 'W'; namePip(); pipSoon(); }
  function stepAside(foc) {
    if (pipCede || noteCede || !viewShort() || pipKept === cedeKey()) return;
    layDeep++; try {
      layoutAll(); if (!viewShort()) { layoutSoon(); return; }   // the small view docks to where the Sweep bar was: once more, settled
      const had = PIP.contains(foc), asked = viewPeek; pipCede = cedeKey(); PIP.classList.remove('peek'); pipRepaint(); layoutAll(); layoutAll();
      if (wins.view.dataset.fit === 'T' || viewShort()) { pipKept = pipCede; pipCede = ''; pipRepaint(); viewPeek = asked; layoutAll(); layoutAll(); if (had && foc.getClientRects().length) foc.focus({ preventScroll: true }); return; }
      cedeAsk = !!asked;
      if (had) pipTab.focus({ preventScroll: true }); else if (foc && foc !== document.activeElement && foc.getClientRects && foc.getClientRects().length) foc.focus({ preventScroll: true });
    } finally { layDeep--; }
  }
  // RMA-161 (#1109, the UI Designer on #1159; UI-S5, UI-W16, WCAG 2.4.11): where the chart's note finds no clear place beside the open small view, the small view
  // shows as its tab until the note goes or the page changes (noteKey); its saved state stays open. The chart places the note itself (stateClear in
  // 70-charts.js), so it is asked to, and then looked at. Not while the focus is in the small view, nor while the sweep runs again by itself, or it would
  // blink at every change, nor for a peek, which closes again. While the small view lies over the note's key, Tab skips that key
  const theNote = () => place() === 'analysis' ? [...document.querySelectorAll('#fsFill .chartstate')].find(e => e.dataset.kind !== 'no-sweep' && e.getClientRects().length) : null;
  const noteKey = () => { const w = S.shell.w[place()]; return place() === 'analysis' && w.pip === 'W' && !pipAt && !inPage && !pipAway() && !pipGone() ? [innerWidth, innerHeight, S.shell.bar, stage.dataset.theme, S.tab, S.tradeDim, w.inputs, w.view, w.drawing, w.sweep].join() : ''; };
  const underPip = e => { const a = e && e.getClientRects().length && e.getBoundingClientRect(), b = PIP.getClientRects().length && PIP.getBoundingClientRect(); return !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };
  function noteAside() {
    const n = theNote(), k = n ? noteKey() : '', soon = !!A.hooks.autoComing && A.hooks.autoComing(); if (!n) noteAsk = false;
    if (noteCede) { if (noteCede === k && !soon) return; noteCede = ''; pipRepaint(); layoutAll(); layoutAll(); }
    if (k && !soon && !noteAsk && !pipCede && !stage.querySelector('.s-pan.peek') && !PIP.contains(document.activeElement) && underPip(n)) {
      A.redraw(); if (underPip(theNote())) { noteCede = k; PIP.classList.remove('peek'); pipRepaint(); layoutAll(); layoutAll(); }
    }
    const b = n && n.querySelector('.cs-run'); if (!b) return;
    if (underPip(b)) b.tabIndex = -1; else if (b.tabIndex < 0) b.removeAttribute('tabindex');
  }
  function noteLook() { if (layDeep) return; layDeep++; try { noteAside(); } finally { layDeep--; } }
  // it comes, goes and moves without a layout()
  new MutationObserver(ms => { if (ms.some(m => m.type === 'attributes' ? m.target.classList.contains('chartstate') : [...m.addedNodes, ...m.removedNodes].some(e => e.classList && e.classList.contains('chartstate')))) { const was = noteCede; noteLook(); if (was && !noteCede) layoutSoon(); } })
    .observe($('fsFill'), { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  PIP.addEventListener('focusout', () => requestAnimationFrame(noteLook));
  function layout(noRoom, wasPeek, foc0) {
    const B = wins.view.querySelector('.s-bd'), P = place(), at = P === vAtPlace ? B.scrollTop : 0; vAtPlace = P;
    const f = document.activeElement, inB = f !== B && B.contains(f);
    const off = () => {   // how far to scroll for the focused control to be whole, 0 where it is; one taller than the room shows its top
      const q = f.getBoundingClientRect(), v = B.getBoundingClientRect(); if (!v.height || !q.height || (q.top > v.top - 1 && q.bottom < v.bottom + 1)) return 0;
      const m = Math.max(0, Math.min(5, (v.height - q.height) / 2)); return q.top < v.top || q.height > v.height ? q.top - m - v.top : q.bottom + m - v.bottom;
    };
    const seen = inB && !off();
    // RMA-158: View options was asked for by a press: this one, or the one the small view stood aside for before the page changed. It stays asked for
    // until the layout has settled (the small view docks to where the Sweep bar was at the last one), so it never folds under the person's hands
    const asked = !layDeep && !!cedeKey() && (pipCede ? cedeAsk && pipCede !== cedeKey() : viewPeek === P);
    if (asked) viewPeek = P;
    layDeep++; try { layoutAll(noRoom, wasPeek, foc0); if (asked && !viewPeek) { viewPeek = P; layoutAll(); } } finally { layDeep--; }
    if (!layDeep) { stepAside(f); noteLook(); }
    if (at && B.scrollTop !== at) B.scrollTop = at;
    if (!seen) return;
    const keep = () => { const d = off(); if (d) B.scrollTop += d; }; keep();
    // the press can change the key's own words right after this (＋ Add designs on click), which makes it taller: once more before the picture, unless someone scrolled
    const now = B.scrollTop; requestAnimationFrame(() => { if (document.activeElement === f && Math.abs(B.scrollTop - now) < 1) keep(); });
  }
  function layoutAll(noRoom, wasPeek, foc0) {
    if (pipCede && pipCede !== cedeKey()) { pipCede = ''; pipRepaint(); }
    const P = place(), st = S.shell.w[P], vw = innerWidth, vh = innerHeight;
    const shown = id => wins[id].dataset.empty !== '1' && (st[id] !== 'T' || wins[id].classList.contains('peek'));
    const eff = id => (st[id] === 'T' ? 'W' : st[id]);   // a peek shows the whole window
    // UIE-42: fitted to its icons, Inputs stays so while nothing it was measured for has changed; else it is measured in words again (below)
    const inWas = !!inFit || !!wins.inputs.dataset.fit; if (inFit && inFit !== fitKey()) inFit = '';
    hovInputs(); if (inFit || wins.inputs.dataset.fit) fitInputs(!!inFit);
    if (inFit && wins.sweep.dataset.fit) wins.sweep.dataset.state = 'I';   // paintWins() shows its words until it is fitted again (below): the small view would dock to that width
    card.classList.remove('res-wrap'); card.style.maxWidth = '';
    const topRow = fitTop(vw), navR = topRow.navR, cardDown = topRow.down;
    const barB = Math.max(navR.bottom, 44);
    // results card: in the top row, right of the bar, centred when there is room
    // BPD-26 (#568, UI-W2, UI-W16, UI-W19, UI-S8, UI-A21): the card never runs past the stage's right edge less 12 px. When its short form
    // doesn't fit right of the bar (or its folded tab) either (fitTop above, #701), it moves to the row under the top bar's band, 12 px in from the right edge, and keeps its
    // whole line; on a stage narrower than the card itself (a phone) it also lets its numbers take a second line (shell.css .res-wrap),
    // so Σ, the deflection, the pill and ▾ all stay on screen. The view control, the Drawing window, View options and Inputs start under
    // it (top0 below), as they do under the bar.
    let cw = topRow.cw, cl = Math.max(navR.right + 12, Math.min((vw - cw) / 2, vw - cw - 46)), cTop = 10;
    // BPD-26 (UI Designer's MUST on #607) with BPD-27 (#449): in Truss 3D and Analysis 3D the card never touches the view cube, because
    // the cube's home is under the band the card makes (placeCube below), wherever the card is
    if (cardDown) {
      if (cw > vw - 2 * M) { card.classList.add('res-wrap'); card.style.maxWidth = (vw - 2 * M) + 'px'; cw = card.offsetWidth || vw - 2 * M; }
      cl = Math.max(M, vw - M - cw); cTop = Math.ceil(barB + 8);
    }
    card.style.left = cl + 'px'; card.style.top = cTop + 'px';
    let cardB = card.getBoundingClientRect().bottom || 46, badgeB_ = 0;
    // BPD-62 (UI-A11, UI-W16): the state badge sits 6 px under the card, centred on it. Where the windows of either edge could reach it, it
    // counts as part of the card's band, so they start under it; else nothing moves for it
    if (!badge.hidden) {
      if (rbNow.running) badgeW = badge.offsetWidth;
      const bw = badge.offsetWidth, bl = Math.max(M, Math.min(vw - M - bw, cl + (cw - bw) / 2));
      badge.style.left = Math.round(bl) + 'px'; badge.style.top = Math.ceil(cardB + 6) + 'px'; badgeB_ = badge.getBoundingClientRect().bottom;
      if (cardDown || bl < Math.min(WIN.inputs.w, vw * 0.4) + 2 * M || bl + bw > vw - 200) cardB = badgeB_;
    }
    // UI-D7 with UI-A13 (UI Designer's MUST on #810): once the badge has been up, the room of its widest form stays taken for the whole visit,
    // whatever it says or whether it is still there, so 'fits' never goes under it and the drawing never re-fits when it changes or goes.
    // Read by 30-drawing.js through __shell.badgeHome; viewport px. It moves only with the card's row or the page size; in one place it only
    // ever grows, so a card a digit wider or narrower can't move the drawing to and fro. A new room redraws.
    // BPD-68: when the starter sweep ends, the bar's Analysis gets its count. The count alone never sends the card to its second row (fitTop: it is
    // the first thing to go), so no room is kept for that and the bridge doesn't shrink in front of a new visitor.
    if (badgeW) {
      const now = card.getBoundingClientRect();
      const l = Math.max(M, Math.min(vw - M - badgeW, cl + (cw - badgeW) / 2)), t = Math.ceil(now.bottom + 6), at = vw + 'x' + vh + 'x' + t, o = badgeBox && badgeBox.at === at ? badgeBox : null;
      if (!o || l < o.l || l + badgeW > o.r) {
        badgeBox = { at, l: Math.min(l, o ? o.l : l), t, r: Math.max(l + badgeW, o ? o.r : 0), b: t + 34 };
        clearTimeout(redT); redT = setTimeout(() => A.redraw(), 0);
      }
    }
    // UIE-18 (UI-W7, UI-W15, UI-W16): the PIP and its tab in the bottom-right reserve (360 x 240 from the stage's corner), above ⓘ (whose box
    // is the stage's bottom 8 + 24 px): the tab on the right edge, its bottom 40 px up; the window beside it (8 px gap), the same 40 px up, at
    // most 324 x 200, so the whole PIP stays inside the reserve. Its height is the same whatever it shows (UI-H8). A window the grip moved
    // (pipAt) stays where it was put, kept whole on the stage, and no longer holds the reserve. On a phone (UI-S8), and on a stage under
    // 1100 px where the sweep bar reaches into the reserve's column, the open PIP docks above the sweep bar instead: there the bar keeps its
    // words (UI-A2, UI-W15) and the PIP takes the room over it (where the bar was at the last layout; a second layout settles it).
    const PB = 40, pipSt = pipS(), pipOpen = pipSt === 'W' || PIP.classList.contains('peek'), phone = vw < 700;
    pipTab.classList.remove('pip-low');
    Object.assign(pipTab.style, { top: 'auto', bottom: PB + 'px', right: '0px', left: 'auto', maxWidth: '', overflow: '', textOverflow: '', whiteSpace: '' });
    const tabR = pipTab.getBoundingClientRect(); let tabTop = Math.floor(tabR.height > 0 ? tabR.top : vh - PB - 96);
    const pipWw = Math.max(0, Math.min(TABLE.windows.pip.w - 36, vw - 36 - M)), pipWh = Math.max(0, Math.min(TABLE.windows.pip.h - PB, vh - PB - (Math.max(barB, cardB) + 8)));
    PIP.style.width = pipSt === 'I' && !PIP.classList.contains('peek') ? 'auto' : pipWw + 'px';
    PIP.style.height = pipOpen ? pipWh + 'px' : 'auto';
    const pipHome = pipSt !== 'T' && !pipAt && !inPage;   // the window itself holds the reserve
    // UIE-55 (#1084, UI-W17): the bar's hovered peek is not the bar: the open small view stays, and the peek lies over it (solid ground, below)
    const swHov = st.sweep === 'T' && wins.sweep.classList.contains('peek') && !sweepPeek;
    let sw0 = !swHov && wins.sweep.getClientRects().length ? wins.sweep.getBoundingClientRect() : null;
    // BPD-99 (UI-W15): the words asked for on a low page move nothing about the small view: it docks to where the bar was before them
    const lowPage = vh - (TABLE.windows.pip.h + 8) - (Math.max(barB, cardB) + 8) < LOW_PEEK;
    if (sweepPeek && lowPage) sw0 = sweepRest && { top: vh - sweepRest.up, right: sweepRest.right };
    else sweepRest = sw0 && !(st.sweep === 'T' && wins.sweep.classList.contains('peek')) ? { up: vh - sw0.top, right: sw0.right } : null;
    let dock = !!sw0 && (phone || (vw < 1100 && sw0.right > vw - 360 - 8)), pipPB, pipH;
    const pipDock = () => { pipPB = dock ? Math.round(Math.max(PB, vh - sw0.top + 8)) : PB; pipH = pipOpen ? Math.max(0, Math.min(pipWh, vh - pipPB - (Math.max(barB, cardB) + 8))) : (PIP.offsetHeight || 80); };
    pipDock();
    const top0 = Math.max(barB, cardB) + 8;
    // UI-W19: the 2D pad first, then the Drawing window (and its tab) 8 px below the pad's box; folding Drawing never moves the pad
    padLeft = 0; const padB = placePad(top0 - 8), cubeB = placeCube(top0 - 8);
    // the view control on the screen: its bottom, left edge and (a pad that is only read here) top. The Required-wood curve has a pad of its own
    let vcB = Math.max(padB, cubeB), vcL = vcB ? padLeft : 0, vcT = 0;
    if (!vcB && P === 'analysis') for (const q of stage.querySelectorAll('.navpad')) if (!q.hidden && q.getClientRects().length) { const r = q.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.right > vw / 2) { vcB = Math.max(vcB, Math.ceil(r.bottom)); vcL = vcL ? Math.min(vcL, r.left) : r.left; vcT = r.top; } }
    // RMA-161 (#1109, UI-W16, WCAG 2.4.11): where the open small view can't stand clear under the view control, it stands left of it, 8 px clear, at the same
    // size and height; 8 px left of an edge tab that would still lie on it (pipPush() below). pipR: how far its right edge is from the page's. Beside it
    // the right edge's column belongs to the other tabs, so its own tab lies flat on the bottom edge, as when it is folded. Before its first time it isn't on the page, so nothing makes room for it
    const pipSide = pipHome && pipOpen && !pipGone() && vcB > 0 && vh - pipPB - pipH < vcB + 8 && vcL - 8 - pipWw >= 52 + 2 * M;
    let pipR = pipSide ? Math.ceil(vw - vcL + 8) : 36;
    if (pipSide && sw0 && !dock) { dock = true; pipDock(); }   // further left it shares a column with the Sweep bar: above it, as on a phone
    if (pipOpen) PIP.style.height = pipH + 'px';
    const pipBox = pipHome ? { l: vw - pipR - (pipSt === 'I' && !pipOpen ? (PIP.offsetWidth || 52) : pipWw), t: vh - pipPB - pipH } : null, pipCol = !!pipBox && !pipSide;   // pipCol: it holds the right edge's column
    let pipLeft = Math.min(vw - 28, pipBox ? pipBox.l : Infinity), pipTop = Math.min(tabTop, pipBox ? pipBox.t : Infinity);
    // UI-D7 with UI-A13 (UI Designer MUST on #644): Home's free area leaves out the PIP's home box while the PIP is open (W or I), also
    // when the grip has moved it or the Inputs page covers it (Home frames the drawing for the default homes, UI-S3); folded, only its tab, which already sits under the sweep
    // allowance. Read by 30-drawing.js homeFree() through window.__shell.pipHome; viewport px. A change here never refits by itself (only Home).
    const pipFree = () => { pipFreeBox = pipSt !== 'T' ? { l: vw - pipR - (pipSt === 'I' && !pipOpen ? (PIP.offsetWidth || 52) : pipWw), t: vh - pipPB - pipH, r: vw - pipR, b: vh - pipPB } : null; }; pipFree();
    // what the sweep bar leaves free on the right for the PIP (sCap below): under 1100 px only the tab (an open PIP docks above the bar)
    let pipKeep = Math.ceil(vw - M - ((vw < 1100 ? vw - 28 : pipLeft) - 8));
    // drawing / chart key on the right edge
    const D = wins.drawing, dW = eff('drawing') === 'W' ? Math.min(WIN.drawing.w, vw - 2 * M) : 56;
    // measured in its own state; the fit (no room: its tab) is worked out again below
    const dT = tabs.drawing, dEmpty = D.dataset.empty === '1', dFitWas = D.dataset.fit === 'T', dFoc = document.activeElement;
    if (dFitWas) { D.dataset.state = st.drawing; D.hidden = dEmpty; }
    // inputs' width first: in Analysis 3D, View options on the right never reaches over it
    const I = wins.inputs, iWords = Math.floor(Math.min(WIN.inputs.w, vw - 2 * M, vw * 0.4)), iW = eff('inputs') === 'W' && !inFit && !inHov ? iWords : 52;
    const iShown = shown('inputs') && !inPage && !inHov, leftUsed = iShown ? iW + 2 * M : 0;
    // a folded PIP (or one the grip moved away): its tab lies on the bottom edge, just left of ⓘ (8 px gap), inside the reserve, so the
    // Drawing / Chart key window keeps its room down to ⓘ (WCAG 2.4.11, UI-W16) and the tab stays on screen; beside the open PIP it stands
    // on the right edge above ⓘ
    let pipUp = false;
    if (!pipCol) {
      pipTab.classList.add('pip-low');
      const tw = pipTab.offsetWidth || 90; tabTop = vh - 28;
      Object.assign(pipTab.style, { top: 'auto', right: '40px', left: 'auto', bottom: '0px' });
      pipTop = Math.min(tabTop, pipBox ? pipBox.t : Infinity); pipLeft = vw - 40 - tw;
      // BPD-98 (#1085, UI-W16): with no room for it beside the folded Sweep bar's tab (a phone, Inputs in words), it stands on its side on the
      // right edge, as beside the open small view. Placed before the right edge's windows and tabs, which keep clear of it (tabTop)
      if (st.sweep === 'T' && tabs.sweep && pipLeft < (leftUsed || 40) + (swTabW = tabs.sweep.offsetWidth || swTabW) + 8) {
        // RMA-157 (#1088, UI-W16): with View options open it lies on its side instead, 8 px above the Sweep tab, so View options keeps two whole rows. A name
        // too long for the room beside Inputs ends in "…" (the tooltip and the spoken name stay whole)
        pipUp = true; pipTab.classList.remove('pip-low'); Object.assign(pipTab.style, { right: '0px', bottom: PB + 'px' });
        const cB = Math.max(padB, cubeB, ...[...stage.querySelectorAll('.navpad')].filter(q => !q.hidden && q.getClientRects().length).map(q => q.getBoundingClientRect()).filter(r => r.right > vw / 2).map(r => r.bottom));
        // RMA-159 (#1098): and where it would lie over the view control with Inputs as its icons already, so Inputs can't make room
        const flat = (P === 'analysis' && st.view === 'W' && wins.view.dataset.empty !== '1') || (iW === 52 && cB > 0 && pipTab.getBoundingClientRect().top < cB + 8);
        if (flat) { pipTab.classList.add('pip-low'); Object.assign(pipTab.style, { right: '0px', bottom: Math.ceil(vh - tabs.sweep.getBoundingClientRect().top + 8) + 'px', maxWidth: vw - leftUsed + 8 + 'px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }); }
        const r = pipTab.getBoundingClientRect(); pipTop = tabTop = Math.floor(r.top); pipLeft = Math.floor(r.left);
      }
      pipKeep = Math.ceil(vw - M - (pipLeft - 8));
    }
    // BPD-24 (#495) with BPD-27 (#449, UI-W3, Brian's 56a, TE-B-295): in Analysis 3D, View options (the ‹ › row and the four chart-type
    // buttons) and its tab sit on the right, 8 px under the cube's box, so the left edge holds Inputs alone; with the cube turned off,
    // 12 px under the top bar's band (the BPD-24 rule: never under the bar, its tab or the card)
    // BPD-49 (#697, UI-W3, UI-W16, UI-W19, UI-A24): the same on EVERY Analysis screen, 2D and 3D, the chart and every tab: View options
    // and its tab sit on the right edge, 8 px under the view control's box (the 2D pad, the cube, or the Required-wood curve's own pad,
    // which placePad doesn't place: it is only read here, never moved); with no view control on screen, 12 px under the top bar's band.
    // Truss places have no View options window (UI-W3) and keep the rule below.
    const V = wins.view, anal = P === 'analysis';
    // #962 (UI-W16): with less height than its title row (as icons: its keys), View options shows as its tab, as the Chart key does. It is
    // measured in its own state first; vCap() below caps its height, and says when that leaves it no room. Only what is shown changes
    const vT = tabs.view, vEmpty = V.dataset.empty === '1', vFitWas = V.dataset.fit === 'T', vFit = noRoom === true, vFoc = vFit ? foc0 : document.activeElement, vTabOn = !!vT && !vEmpty && (vFit || st.view === 'T'), vPeek = vFitWas && V.classList.contains('peek');   // vPeek: a peek at it stays through both passes
    if (vFitWas && !vFit) { V.dataset.state = st.view; V.hidden = vEmpty || (st.view === 'T' && !V.classList.contains('peek')); if (st.view === 'I') paintIcons('view'); }
    let vNeed = 0;
    if (anal && !vFit && !vEmpty && st.view !== 'T') {
      const ph = V.querySelector('.s-ph'), k = ph.querySelector('[data-step="shrink"]'), c = getComputedStyle(ph);
      vNeed = st.view === 'W' ? ph.offsetHeight : k.offsetHeight + parseFloat(c.paddingTop) + parseFloat(c.paddingBottom);
    }
    const vCap = px => { V.style.maxHeight = Math.max(0, Math.floor(px)) + 'px'; return px < vNeed; };
    V.dataset.fit = vFit ? 'T' : '';
    if (!vFit) { if (vFitWas) V.classList.remove('peek'); }
    else { V.dataset.state = 'T'; V.classList.toggle('peek', viewPeek === P || wasPeek); V.hidden = !V.classList.contains('peek'); }
    if (vTabOn) vT.hidden = false;   // hidden again below, once the focus is moved off it
    const vShown = () => shown('view') && !vFit;
    let vTop = top0, vRB = 0, vTabLow = false, ctlB = Math.max(padB, cubeB), ctlL = ctlB ? padLeft : 0;   // ctlB, ctlL: the view control's bottom and left edge
    if (anal) {
      ctlB = vcB; ctlL = vcL;
      vTop = vcB ? vcB + 8 : Math.ceil(Math.max(barB, cardB) + 12);
      // never over Inputs on the left edge: its window, or its tab when Inputs is folded (a wide window wraps its rows instead)
      const iTab = !iShown && tabs.inputs && !tabs.inputs.hidden && tabs.inputs.getClientRects().length ? tabs.inputs.getBoundingClientRect() : null;
      const leftKeep = Math.max(M, leftUsed, iTab ? Math.ceil(iTab.right) + 8 : 0);
      Object.assign(V.style, { left: 'auto', right: M + 'px', top: vTop + 'px', width: 'auto', maxWidth: Math.max(0, Math.min(640, Math.floor(vw * 0.4), vw - M - leftKeep)) + 'px', maxHeight: 'none', bottom: 'auto' });   // UI-W15: 640 px, 40 % of the stage
      // #818 (UI-W16, UI-W7): where the open small view shares its column, View options ends 8 px above it and its body scrolls
      // UIE-56 (#1093, UI-W17): its hovered peek is not the open small view: it lies over View options and moves nothing
      if (pipOpen && pipSt !== 'T' && !pipAt && !inPage && !pipAway() && !vFit && !V.classList.contains('peek') && V.getClientRects().length) {
        const pt = vh - pipPB - pipH, vr = V.getBoundingClientRect();
        if (vr.right > vw - pipR - pipWw && vr.left < vw - pipR + 8 && vr.bottom > pt - 8 && vCap(pt - 8 - vTop)) return layout(true, vPeek, vFoc);
      }
      // ...and 8 px above the folded small view's tab
      if (!pipCol && !pipTab.hidden && !vFit && !V.classList.contains('peek') && V.getClientRects().length && V.getBoundingClientRect().bottom > tabTop - 8 && vCap(tabTop - 8 - vTop)) return layout(true, vPeek, vFoc);
      if (vShown() && !(st.view === 'T' && V.classList.contains('peek'))) vRB = Math.ceil(V.getBoundingClientRect().bottom);   // a hovered peek moves nothing: the Chart key and its tab stay (UIE-51, UI-W17)
      if (vT) {
        vT.classList.remove('tab-low'); vT.style.left = '0px';   // measured with the whole page's room, not with what its last place left it: there its words could wrap, and the next layout moved it (RMA-161)
        vT.style.top = vTop + 'px'; vT.style.left = Math.max(M, vw - M - (vT.offsetWidth || 0)) + 'px';
        if (vTabOn && vT.getClientRects().length) {
          // #962: with no room for the tab under the view control (and for the Chart key's tab, 28 px, under it), it stands left of the view
          // control; where the open small view leaves no room there either, it lies beside the Chart key's tab (below)
          let th = vT.offsetHeight; const keyH = wins.drawing.dataset.empty === '1' ? 0 : 36, end = (pipCol && pipOpen ? pipBox.t : pipTab.hidden ? vh : pipUp ? tabTop : vh - 28) - 8;
          if (vTop + th + keyH > end) {
            vT.classList.add('tab-low'); vT.style.left = '0px'; th = vT.offsetHeight;   // a lower tab; its peek is placed by placeFitPeek
            const t = vcL ? Math.ceil(Math.max(vcT, top0 + 4)) : vTop, x = (vcL ? vcL - 8 : vw - M) - vT.offsetWidth;
            if (t + th <= (pipSide ? pipBox.t - 8 : end) && x >= leftKeep) { vT.style.top = t + 'px'; vT.style.left = Math.floor(x) + 'px'; } else vTabLow = true;
          }
          if (!vTabLow) vRB = Math.max(vRB, Math.ceil(vT.getBoundingClientRect().bottom));
        }
      }
    }
    // UI-W19 with BPD-27: the Drawing / Chart key window and its tab open 8 px under the lowest of the 2D pad, the cube (with Look from)
    // and, in Analysis 3D, View options
    const stackB = Math.max(padB, cubeB, vRB); let dTop = stackB ? Math.max(top0, stackB + 8) : top0;
    // WCAG 2.4.11 (QA MUST on #550): with the 2D drawing on screen, the Drawing window also stops 8 px above 'How to use the drawing'
    // (#infoBtn, bottom right of the drawing) when the two share the right edge, so a short stage never hides it; the window scrolls.
    const dBot = Math.min(padB ? infoTop(vw - M - dW) : vh - M, (pipSide && M + dW + 8 <= pipR ? tabTop : pipTop) - 8), dMax = Math.max(0, Math.min(vh - M, dBot) - dTop) + 'px';
    // a peeking Drawing window is placed by the window piece, beside its tab (UI-W17); its home is put back when the peek ends
    if (!D.classList.contains('peek')) Object.assign(D.style, { right: M + 'px', left: 'auto', top: dTop + 'px', width: dW + 'px', maxHeight: dMax, bottom: 'auto' });
    else Object.assign(D.style, { width: dW + 'px', maxHeight: dMax });
    // UIE-28 (UI-W16): with less room than its title row (as icons: its keys) it opens as its tab. #818 hid it there; now it says where it is
    let dFit = false;
    if (!dEmpty && st.drawing !== 'T') {
      const ph = D.querySelector('.s-ph'), k = ph.querySelector('[data-step="shrink"]'), c = getComputedStyle(ph);
      const need = st.drawing === 'W' ? ph.offsetHeight : k.offsetHeight + parseFloat(c.paddingTop) + parseFloat(c.paddingBottom);
      dFit = parseFloat(dMax) < need;
    }
    D.dataset.fit = dFit ? 'T' : '';
    if (!dFit || keyPeek !== P) { if (keyPeek || (dFitWas && !dFit)) D.classList.remove('peek'); keyPeek = ''; }
    if (dFit) { D.dataset.state = 'T'; D.classList.toggle('peek', !!keyPeek || D.classList.contains('peek')); D.hidden = !D.classList.contains('peek'); }
    else if (dFitWas && st.drawing === 'I') paintIcons('drawing');
    if (!dEmpty) dT.hidden = !dFit && st.drawing !== 'T';
    // its tab stands on the right edge, 8 px clear of the small view's tab. Where it is too long for that it lies on its side above the small
    // view, and View options ends higher when the two need it (its body scrolls)
    dT.classList.remove('tab-low');
    if (!dT.hidden) {
      const end = pipCol || pipUp ? tabTop - 8 : infoTop(vw - 28), h = dT.offsetHeight; let t = Math.max(dTop, vh * .35), dR = 0;
      if (t + h > end) {
        if (dTop + h <= end) t = end - h;
        else {
          // the small view's tab: beside its open window it takes the right edge's 28 px, so this one lies 8 px left of it; folded it lies
          // on the bottom edge, so this one ends 8 px above it (#658, UI-W16: nothing covers that tab)
          const pTab = !pipTab.hidden;
          dT.classList.add('tab-low'); const low = dT.offsetHeight, stop = pipCol ? pipTop - 8 : pTab ? Math.min(end, tabTop - 8) : end;
          if (dTop + low > stop && anal && vShown() && !V.classList.contains('peek')) {
            if (vCap(stop - low - 8 - vTop)) return layout(true, vPeek, vFoc);
            dTop = Math.ceil(V.getBoundingClientRect().bottom) + 8;
          }
          t = dTop;
          // ...and never on the open small view's title row, whose keys stay free (UI Designer on #959): 8 px below it
          if (pipCol && pipOpen) { const tl = pipTop + PIP.querySelector('.s-ph').offsetHeight + 8; if (t + low + 8 > pipTop && t < tl) t = tl; }
          if ((pipCol || pipUp) && pTab && t + low + 8 > tabTop && t < vh - PB + 8) dR = 36;
        }
      }
      dT.style.top = t + 'px'; dT.style.right = dR + 'px';
    }
    // RMA-161 (#1109): the small view beside the view control, pushed 8 px left of a tab that would lie on it. False where there is no room for that
    const pipPush = r => {
      if (!pipSide || r.top >= vh - pipPB + 8 || r.bottom <= pipBox.t - 8 || r.left >= vw - pipR + 8 || r.right <= pipBox.l) return true;
      const l = Math.floor(r.left) - 8 - pipWw; if (l < 52 + 2 * M) return false;
      pipBox.l = l; pipR = vw - l - pipWw; pipFree(); return true;
    };
    if (pipSide && !dT.hidden && dT.getClientRects().length) pipPush(dT.getBoundingClientRect());
    // #962: View options' tab with no clear place of its own: left of the Chart key's tab, or in its place where that tab isn't on screen;
    // never on the open small view's title row
    if (vTabLow) {
      const kr = !dT.hidden && dT.getClientRects().length ? dT.getBoundingClientRect() : null, t0 = kr ? kr.top : vTop, x = Math.floor((kr ? kr.left - 8 : vw - 36) - vT.offsetWidth);
      const free = pipSide && pipPush({ left: x, right: x + vT.offsetWidth, top: t0, bottom: t0 + vT.offsetHeight }), t = Math.max(t0, pipBox && pipOpen && !free ? pipBox.t + PIP.querySelector('.s-ph').offsetHeight + 8 : 0);
      vT.style.top = Math.round(t) + 'px'; vT.style.left = Math.max(M, Math.floor((kr ? kr.left - 8 : vw - 36) - vT.offsetWidth)) + 'px';
    }
    else if (pipSide && vTabOn && vT.getClientRects().length) pipPush(vT.getBoundingClientRect());
    // RMA-161 (#1109, UI-W15, UI-W16): where the small view would then meet Inputs in words, Inputs shows as its icons; its saved state stays words
    if (pipSide && iShown && !inFit && iW > 52 && pipBox.l < leftUsed && fitKey()) { inFit = fitKey(); return layout(); }
    // RMA-159 (#1098, UI-W16): the small view's tab stands on its side only because Inputs in words leaves no room on the bottom edge. Where it would then lie over
    // the view control, or push View options' tab over Inputs, Inputs shows as its icons; its saved state stays words
    if (pipUp && iShown && !inFit && lowKey() && ((ctlB && tabTop < ctlB + 8) || (vTabOn && vT.getClientRects().length && vT.getBoundingClientRect().left < leftUsed))) { inFit = fitKey(); return layout(); }
    if (vFit && ((V.hidden && V.contains(vFoc)) || (vFoc === vT && document.activeElement !== vT))) vT.focus({ preventScroll: true });
    else if (vFitWas && !vTabOn && vFoc === vT && !V.hidden) { const f = [...V.querySelectorAll('button, input, select')].find(e => e.offsetWidth > 0); if (f) f.focus({ preventScroll: true }); }
    if (!vFit) viewPeek = '';
    if (vT && !vTabOn) vT.hidden = true;
    // focus follows it to its tab, and back to the window when there is room again: never <body> (UI-K2, WCAG 2.4.3)
    if (dFit && D.hidden && D.contains(dFoc)) dT.focus({ preventScroll: true });
    else if (dFitWas && dT.hidden && dFoc === dT) { const f = [...D.querySelectorAll('button, input, select')].find(e => e.offsetWidth > 0); if (f) f.focus({ preventScroll: true }); }
    // its width still counts as used while it is fitted to its tab: else the sweep bar's own peek (UI-W15), which can push it there, would find
    // that room, close, and give the window back, over and over
    const dShown = shown('drawing') && !dFit, rightUsed = shown('drawing') ? dW + 2 * M : 0;
    // view options under the bar on the left (on every Analysis screen it is on the right, placed above)
    // BPD-22 (UI-W19, QA's 'the view control's + and − on top'): while a 2D pad (or, BPD-27, the cube) is on screen, View options also
    // stops 8 px left of it
    const vMax = Math.max(0, Math.min(vw - 2 * M - rightUsed, (padB || cubeB) && padLeft ? Math.floor(padLeft - 8 - M) : Infinity));
    if (!anal) Object.assign(V.style, { left: M + 'px', top: vTop + 'px', right: 'auto', width: 'auto', maxWidth: vMax + 'px', maxHeight: '', bottom: 'auto' });
    const vB = !anal && vShown() ? V.getBoundingClientRect().bottom + 8 : top0;
    // inputs on the left edge, under the view options
    // UI-W15: up to 400 px and never over 40 % of the stage; the icons state is one 52 px column. A peek is placed by the piece (UI-W17).
    // The piece gives a peek a top but no bottom, so the height the open window may have at most is its cap too: it scrolls inside (#911, UI-A24)
    const iMax = Math.max(40, vh - top0 - M) + 'px';
    if (inFit || !I.classList.contains('peek')) Object.assign(I.style, { left: M + 'px', top: vB + 'px', bottom: M + 'px', width: iW + 'px', right: 'auto', maxHeight: iMax });
    else Object.assign(I.style, { width: iW + 'px', maxHeight: iMax });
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
      W.dataset.two = '';
      W.dataset.state = 'W'; const sh = W.querySelector('.s-ph [data-step="shrink"]'); if (sh) sh.hidden = false;   // measured with its key, as it shows in words (UI-W6)
      need = sweepNeed();
      const room = sweepAsked ? Math.floor(vw - sl - M - Math.max(rightUsed, pipKeep)) : sCap;
      if (sweepPeek && room >= need) { sweepPeek = 0; W.classList.remove('peek'); need = sweepNeed(); }   // a wider stage: the words, no peek
      // #532 (UI-A2, UI-W15): after the stage narrows, a peek whose words no longer fit between the bar's left edge and the stage's right
      // edge closes and the icons come back, the same rule a fresh load applies at that width; the saved state stays 'W'
      if (sweepPeek && vw < sweepPeek && need > vw - sl - M) { sweepPeek = 0; W.classList.remove('peek'); }
      if (sweepPeek && sweepLow && !lowPage) { sweepPeek = 0; W.classList.remove('peek'); }   // BPD-99: a taller page gives back the icons too
      if (room < need && !sweepPeek) fit = 'I';
    } else if (st.sweep === 'T') {
      // #245 (UI-W9, UI-W15, WCAG 2.4.7): the hovered peek of the folded bar shows the words at their whole width where they have the room beside the
      // other windows, else the icons, the state its tab opens there: never words cut off, with a key that Tab stops on but nobody sees
      W.dataset.state = 'T'; const sh = W.querySelector('.s-ph [data-step="shrink"]'); if (sh) sh.hidden = false;
      if (W.classList.contains('peek')) { need = sweepNeed(); if (Math.floor(vw - sl - M - Math.max(rightUsed, pipKeep)) < need) fit = 'I'; }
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
      const pick = fit ? (id === 'runSweep' ? '[data-ic="run"]' : id === 'ckKey' ? '[data-ic="resume"]' : id === 'sweepMore' ? '[data-ic="grow"]' : '') : (ic === 'run' ? '#runSweep' : ic === 'resume' ? '#ckKey' : ic === 'grow' ? '#sweepMore' : '');
      const vis = e => !!e && e.offsetWidth > 0 && !e.closest('[hidden]');
      let t = pick ? W.querySelector(pick) : null;
      if (!vis(t)) t = [...W.querySelectorAll('button, summary, input, select')].find(vis);
      if (t) t.focus({ preventScroll: true });
    }
    const sW = fit || eff('sweep') !== 'W' ? 'auto' : need ? (sweepPeek ? Math.min(need, vw - sl - M) : sweepAsked || st.sweep === 'T' ? Math.max(sCap, need) : sCap) : Math.max(sCap, Math.min(260, vw - sl - M));
    // the ⋯ peek (UI-W15 1.5.14) lies over the picture beside Inputs, at the words' own width; it never covers the top bar, the results
    // card, the view control (all at the top) or the bottom-right PIP reserve (360 x 240, UI-W7, UI-W16): when it would reach into the
    // reserve's column it sits 8 px above the reserve, and its height stops 8 px under the top row.
    let sB = M, sMax = Math.round(vh * .55);
    // BPD-99 (#1081, UI-W15): with less than LOW_PEEK px there, it stays at the bottom, over the small view or its tab, and may be as high as
    // the page leaves it: to 8 px under the top row, or under the view control where the two share a column. Sweep settings scrolls inside
    sweepLow = !!sweepPeek && lowPage && sl + sW > vw - 360;
    if (sweepLow) sMax = Math.max(0, Math.floor(vh - sB - (ctlB && sl + sW > ctlL - 8 ? Math.max(top0, ctlB + 8) : top0)));
    else if (sweepPeek) { if (sl + sW > vw - 360) sB = 240 + 8; sMax = Math.max(0, Math.min(sMax, vh - sB - top0)); }
    // UIE-48 (#245, UI-W9, UI-W17): the hovered peek of the folded bar opens 8 px above its tab, never over it, and ends below the top row
    else if (st.sweep === 'T' && W.classList.contains('peek') && tabs.sweep) { sB = tabs.sweep.offsetHeight + 8; sMax = Math.max(0, Math.min(sMax, vh - sB - top0)); }
    Object.assign(W.style, { left: sl + 'px', bottom: sB + 'px', top: 'auto', width: typeof sW === 'number' ? sW + 'px' : sW, maxHeight: sMax + 'px', right: 'auto' });
    // #245 (UI-W15): the words asked for by ⋯, › or the tab, where even the peek is too narrow for them in one line: two lines (shell.css), so
    // Sweep settings isn't cut off. Asked of the row itself, laid out as one line, so where they fit nothing changes
    W.dataset.two = '';
    if (sweepPeek) { const row = W.querySelector('.s-sum'); if (row.scrollWidth > row.clientWidth) { W.style.setProperty('--te-keysw', W.querySelector('.s-ph').offsetWidth + 'px'); W.dataset.two = '1'; } }
    // BPD-60 (#794, UI-W11, UI-W15): the folded Chart key is one row, its keys then its swatches, wrapping to more lines at 340 px or 40 % of
    // the stage, and 8 px clear of Inputs and of the sweep bar where they share a height. Without room for a row it stays a 52 px column.
    { const n = anal && st.drawing === 'I' && dShown ? D.querySelectorAll('.te-keysw').length : 0; let row = 0;
      if (n) {
        const iR = iShown ? I : tabs.inputs, ir = iR && iR.getClientRects().length ? iR.getBoundingClientRect() : null, sr = !swHov && W.getClientRects().length ? W.getBoundingClientRect() : null;   // RMA-160 (#1130, UI-W17): nor for its hovered peek
        row = Math.floor(Math.min(WIN.drawing.w, vw * 0.4, vw - M - (ir ? ir.right + 8 : M), pipSide ? pipR - 8 - M : Infinity));   // RMA-161: nor does it reach the small view beside the view control
        D.dataset.row = '1'; Object.assign(D.style, { width: 'auto', maxWidth: row + 'px' });
        if (sr && D.getBoundingClientRect().bottom > sr.top - 8) { row = Math.min(row, Math.floor(vw - M - sr.right - 8)); D.style.maxWidth = row + 'px'; }
        if (row < 130) row = 0;
      }
      if (!row) { D.dataset.row = ''; D.style.maxWidth = ''; if (n) D.style.width = dW + 'px'; }
    }
    // BPD-49 update (TE-B-1807, UI-W15, UI-W16): on an Analysis screen View options ends 8 px above the sweep bar's top when the two share
    // a column, at any stage height; it keeps its place and width and its body scrolls (the window piece's .s-bd), never the bar
    if (anal && vShown() && !swHov && !V.classList.contains('peek') && W.getClientRects().length) {   // RMA-160 (#1130, UI-W17): not for the bar's hovered peek, which lies over it
      const sr = W.getBoundingClientRect(), vr = V.getBoundingClientRect();
      if (sr.left < vr.right && vr.left < sr.right && vr.bottom > sr.top - 8 && vCap(sr.top - 8 - vTop)) return layout(true, vPeek, vFoc);
    }
    // BPD-49 update (QA's MUST on #728, WCAG 2.4.11): the Design history page (in #fsFill on an Analysis screen) starts 8 px under View
    // options (or its tab) on the right, so no control on it, the newest row's Load first, is ever under that window, and ends 8 px
    // above the bottom-edge windows (the sweep bar, the PIP and its tab), so a row brought into view never lands under them; it scrolls in
    // its own box. Other tabs keep their own fit (the charts, and the Members table's memFit).
    // UIE-52 (UI-W17): vHov, View options' hovered peek, counts for neither of the list's boxes: it moves nothing, and lies over the list
    { const hp = document.querySelector('#fsFill > [data-panel="hist"]'), vHov = st.view === 'T' && V.classList.contains('peek'), vEnd = anal && vShown() && !vHov ? Math.ceil(V.getBoundingClientRect().bottom) : vRB || (anal && vTabLow ? top0 - 8 : 0);
      const want = hp && anal && S.tab === 'hist' && vEnd ? Math.max(0, vEnd + 8) : 0;
      // UIE-53 (#1080, UI-W17): nor do the hovered peeks of the Sweep bar and the small view. Opened, or asked for by a press, each still counts
      const wHov = st.sweep === 'T' && W.classList.contains('peek') && !sweepPeek, pHov = pipSt === 'T' && PIP.classList.contains('peek') && !pipAway();
      const lows = []; histPip = want && pipOpen && !pipAt && !pipAway() && !pHov ? PIP.getBoundingClientRect().top : null;
      if (want) for (const e of [wHov ? null : W, pipAway() ? pipHold : pHov ? null : PIP, pipTab]) { if (!e || e.hidden || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(); if (r.height > 0 && r.top > vh * 0.4) lows.push({ l: r.left, r: r.right, up: Math.ceil(vh - r.top + 8) }); }
      const low = Math.max(0, ...lows.map(o => o.up));
      // BPD-49 update 2 (TE-B-1816, UI Designer's MUST on #728, UI-A24, UI-W16): and it starts 8 px right of Inputs, its window when
      // open (any state) or its edge tab when folded, so neither ever covers Log current design, Clear history or a row's Compare box
      let lft = 0;
      if (want) {
        if (inFit) lft = M + iW + 8;   // its icons, also under the peek
        else if (iShown && !I.classList.contains('peek') && I.getClientRects().length) lft = Math.max(lft, Math.ceil(I.getBoundingClientRect().right) + 8);
        const it = tabs.inputs;
        if (it && !it.hidden && it.getClientRects().length) { const r = it.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.left < vw / 2) lft = Math.max(lft, Math.ceil(r.right) + 8); }
      }
      // UIE-37 (TE-B-2197, #918, UI-A24): the narrower box beside the right-edge stack, for a short window: from under the top row to 8 px above
      // the bottom windows that reach into its own width, and 8 px left of the stack. histFit() below picks the box
      const boxes = [{ top: want, left: lft, right: 0, bottom: low }];
      inWould = false;
      if (want) {
        let end = padLeft || vw;
        for (const e of [vHov ? null : V, tabs.view, D, dT]) if (e && !e.hidden && e.getClientRects().length) { const r = e.getBoundingClientRect(); if (r.width > 0 && r.left > lft) end = Math.min(end, Math.floor(r.left)); }
        end -= 8;
        // UIE-39 (TE-B-2213, UI-A24 1.5.61, UI-W23): where the small view, open in its corner, leaves the full width no room above it for a row's
        // key and its ring (a phone held sideways), neither box may run under it: the list ends 8 px left of it, however narrow, and scrolls
        // sideways. Only where not even the key fits there (110 px; Inputs open too, on such a phone) does it stay as it was
        const beside = !!pipBox && (pipBox.t <= vh * 0.4 || pipBox.t - 8 - want < 40), pEnd = beside ? Math.min(end, Math.floor(pipBox.l) - 8) : end, only = beside && pEnd - lft >= 110;
        // UIE-42 (TE-B-2229, UI-W15 1.5.63): there Inputs in words shows as its icons. The words are tried twice first: the sweep bar's place, which
        // the small view docks to, is known from the second pass on
        if (beside && pipOpen && !only && iShown && !inFit && fitKey()) { if (inTry !== fitKey()) inTry = fitKey(); else { inFit = inTry; layout(); layout(); } return layout(); }   // again, as the bar moves, then the small view, and the list reads where that stands
        // UIE-46: Inputs is its tab: would its words fit there? The same question, with the sweep bar and the small view where the words put them
        if (st.inputs === 'T' && pipSt === 'W' && pipHome && !pipAway() && I.dataset.empty !== '1') {
          const l2 = iWords + 2 * M, sr = W.getClientRects().length ? W.getBoundingClientRect() : null; let sw = sr && sr.width, sh = sr && vh - sr.top;
          const keep = vw - l2 - M - Math.max(rightUsed, pipKeep), room = sweepAsked ? keep : Math.min(WIN.sweep.w, vw * 0.4, keep);
          if (sr && st.sweep === 'W' && !fit && !sweepPeek && Math.floor(room) < need) {   // the bar would go to its icons: measured as them, then put back
            const w0 = W.style.width; W.dataset.state = 'I'; W.style.width = 'auto'; paintIcons('sweep'); const q = W.getBoundingClientRect(); sw = q.width; sh = vh - q.top; W.dataset.state = 'W'; W.style.width = w0;
          }
          const dock2 = !!sr && (phone || pipSide || (vw < 1100 && l2 + sw > vw - 360 - 8)), pb = dock2 ? Math.round(Math.max(PB, sh + 8)) : PB;
          const t2 = vh - pb - Math.max(0, Math.min(pipWh, vh - pb - (Math.max(barB, cardB) + 8)));
          inWould = (t2 <= vh * 0.4 || t2 - 8 - want < 40) && Math.min(end, Math.floor(pipBox.l) - 8) - (M + iWords + 8) < 110;
        }
        if (only) { end = pEnd; boxes.length = 0; }
        if (only || end - lft >= Math.min(480, vw * 0.85)) boxes.push({ top: Math.max(top0, badgeB_ ? Math.ceil(badgeB_) + 8 : 0), left: lft, right: vw - end, bottom: Math.max(0, ...lows.filter(o => o.l < end && o.r > lft).map(o => o.up)) });
      }
      for (const e of document.querySelectorAll('[data-panel="hist"]')) {
        if (e === hp && want) histFit(e, boxes);
        else if (e.dataset.vfit) { ['vfit', 'help', 'short'].forEach(k => delete e.dataset[k]); ['position', 'top', 'left', 'right', 'bottom', 'width', 'height', 'padding-top', 'padding-bottom'].forEach(k => e.style.removeProperty(k)); $('histTbl').parentElement.removeAttribute('style'); $('histHelpBtn').hidden = true; histUnder(false); }
      }
    }
    hovInputs();
    if (!inFit) inPeek = false;
    // the peek: the words' own width and never over the small view or the sweep bar
    else if (inPeek && pipBox && !pipSide) Object.assign(I.style, { width: Math.floor(Math.min(WIN.inputs.w, vw * 0.4, pipBox.l - 8 - M)) + 'px', bottom: (W.getClientRects().length ? Math.max(M, Math.ceil(vh - W.getBoundingClientRect().top) + 8) : M) + 'px' });
    // RMA-159 (#1098, UI-W17, WCAG 2.4.11): on that low page no edge tab lies over the peek: it ends 8 px above the Sweep tab, starts 8 px under View options'
    // tab where the two share a column, and ends 8 px left of the small view's tab where that lies on its side beside it
    // RMA-161 (#1109): the same beside the small view that stands left of the view control, and above the open Sweep bar. They end 8 px left of the small view;
    // with less than 144 px there nobody could use them, so they lie over it, on their solid ground
    else if (inPeek && (pipSide || lowKey())) {
      const box = t => (t && !t.hidden && t.getClientRects().length ? t.getBoundingClientRect() : null), sT = box(tabs.sweep), vR = anal ? box(vT) : null, pR = box(pipTab), end = sT ? Math.floor(sT.top) - 8 : pipSide && W.getClientRects().length ? Math.floor(W.getBoundingClientRect().top) - 8 : vh - M;
      let w = Math.floor(Math.min(WIN.inputs.w, vw * 0.4, vw - 2 * M)); if (pipSide && pipBox.l - 8 - M >= 144) w = Math.min(w, Math.floor(pipBox.l) - 8 - M); const top = vR && vR.left < M + w + 8 && vR.top < end && vR.bottom + 8 > vB ? Math.ceil(vR.bottom) + 8 : vB;
      if (pR && pR.top < end + 8 && pR.left < M + w + 8) w = Math.floor(pR.left) - 8 - M;
      Object.assign(I.style, { width: w + 'px', top: top + 'px', bottom: vh - end + 'px' });
    }
    if (inWas || inFit) fitFocus();
    fitSeen();
    if (inWas && !inFit) layoutSoon();   // the words are back: the bar and the small view move once more
    pipTabOpen();
    // the PIP window: near the centre (UI-H9), home in the reserve, or (phone) above the sweep bar, or where the grip put it
    // RMA-115 (#659, UI-W16, UI-W20): once moved, it is held below the top bar and lies above the other windows, so its grip can always be
    // reached. It gets the windows' own layer (76) and is above them only because #win-pip comes after them in the page: keep it last. The edge
    // tabs (77 up; its own tab too, UI-W7), peeks, pop-ups and the Inputs page stay above it. Back home it is at rest again
    // UIE-56 (#1093, UI-W17, WCAG 2.4.11): its hovered peek lies above every window it crosses (76), and under the open results list (79, below) and ☰
    const pipHov = pipSt === 'T' && PIP.classList.contains('peek') && !pipAway();
    // #1115: a window's words asked for by a press (UI-W15; a peek too, 79) count as a window: over those it takes their layer, and comes after them in the page
    const overAsked = pipHov && !!(keyPeek || viewPeek || sweepPeek || inPeek);
    PIP.style.zIndex = inPage ? '' : overAsked ? '79' : pipHov ? '78' : pipAt ? '76' : '';
    if (pipAt) { PIP.classList.remove('pip-away'); pipHold.hidden = true;
      const w = PIP.offsetWidth, h = PIP.offsetHeight, y = Math.max(top0, Math.min(vh - h, pipAt.y));
      // folded Inputs' tab on the left edge (its top is set below): beside it, not under it, where it would cover the title row
      const tr = tabs.inputs && tabs.inputs.getClientRects().length ? tabs.inputs.getBoundingClientRect() : null, tt = Math.max(vB, vh * .35);
      const x0 = tr && y < tt + tr.height && y + 36 > tt ? Math.ceil(tr.width) : 0;
      pipAt = { x: Math.max(x0, Math.min(vw - w, pipAt.x)), y };
      Object.assign(PIP.style, { left: Math.round(pipAt.x) + 'px', top: Math.round(pipAt.y) + 'px', right: 'auto', bottom: 'auto' });
    } else {
      const sr = !dock ? null : sweepPeek && lowPage ? sw0 : W.getClientRects().length ? W.getBoundingClientRect() : null;   // BPD-99: a low page's peek moves it nowhere
      // RMA-157 (UI-W17): above its own tab where that lies on its side over the Sweep tab, or the peek would cover the tab and take the press meant for it
      const own = pipUp && pipOpen && pipTab.classList.contains('pip-low'), pb = Math.round(Math.max(PB, sr ? vh - sr.top + 8 : 0, own ? vh - tabTop + 8 : 0));
      Object.assign(PIP.style, { right: pipR + 'px', left: 'auto', top: 'auto', bottom: pb + 'px' });
      if (pipOpen && (sr || own)) PIP.style.height = Math.max(0, Math.min(pipWh, vh - pb - top0)) + 'px';
      // UI-H9: its first times start near the stage's centre; the corner stays kept for it, so no other window moves
      const away = pipAway(); PIP.classList.toggle('pip-away', away); pipHold.hidden = !away || pipSt !== 'W';
      if (!pipHold.hidden) Object.assign(pipHold.style, { right: pipR + 'px', bottom: PIP.style.bottom, width: PIP.style.width, height: PIP.style.height });
      if (pipMid) { const c = pipCentre(top0); if (!c) queueMicrotask(() => { const had = pipIn(); pipToCorner(false); pipTabFocus(had); }); else Object.assign(PIP.style, { right: 'auto', bottom: 'auto', left: Math.round(c.x) + 'px', top: Math.round(c.y) + 'px' }); }
    }
    // UIE-56 (UI-W17): a hovered peek lies over no other window's tab: where it would (a page as low as 360 px), it ends 8 px left of that tab
    if (pipHov && !pipAt) for (const t of [tabs.drawing, tabs.view]) {
      if (!t || t.hidden || !t.getClientRects().length) continue;
      const a = t.getBoundingClientRect(), c = PIP.getBoundingClientRect(), x = Math.floor(a.left - 8);
      if (c.left < a.right && a.left < c.right && c.top < a.bottom && a.top < c.bottom && x - c.width >= M) PIP.style.right = (vw - x) + 'px';
    }
    // UIE-53 (UI-W17, ART-K2): where one of those two peeks lies over the Design history list it has a solid ground, as View options' has (below).
    // UIE-55 (#1084): the Sweep bar's has it over the small view too, open or as icons (they carry words), on every place; a hidden one has no box
    // UIE-56 (#1093): the small view's has it over every other window too
    { const hp = anal && S.tab === 'hist' && document.querySelector('#fsFill > [data-panel="hist"]'), h = hp && hp.getClientRects().length && hp.getBoundingClientRect();
      for (const [e, t] of [[W, st.sweep], [PIP, pipSt]]) {
        const p = t === 'T' && e.classList.contains('peek') && e.getBoundingClientRect(), on = b => !!b && p.left < b.right && b.left < p.right && p.top < b.bottom && b.top < p.bottom;
        const over = p && (on(h) || (e === W && on(PIP.getBoundingClientRect()))
          || (e === PIP && pipHov && Object.values(wins).some(q => q !== PIP && q.getClientRects().length && on(q.getBoundingClientRect()))));
        e.style.backgroundColor = over ? 'rgb(from var(--te-panel) r g b / 1)' : ''; e.style.opacity = over ? '1' : '';
      } }
    // UI-A24: the list was fitted to where the small view stood before this pass. When the sweep bar it docks to has changed since (its words for its
    // icons, on a much smaller stage), the small view has moved: once more, at most twice in a row, so it can't go to and fro
    if (histPip !== null && Math.abs(PIP.getBoundingClientRect().top - histPip) > 1 && histAgain < 2) { histAgain++; layoutSoon(); } else histAgain = 0;
    // the full results under the card
    const RS = wins.results; resZ = overAsked ? '80' : pipHov ? '79' : '';   // UI-W8: an open pop-up stays above the peek (UIE-56)
    Object.assign(RS.style, { left: Math.max(M, Math.min(cl, vw - WIN.results.w - M)) + 'px', top: (Math.max(cardB, badgeB_) + 6) + 'px', width: Math.min(WIN.results.w, vw - 2 * M) + 'px', maxHeight: (vh - Math.max(cardB, badgeB_) - 16) + 'px', bottom: 'auto', right: 'auto' });
    // edge tabs
    if (tabs.inputs) { tabs.inputs.style.top = Math.max(vB, vh * .35) + 'px'; }
    placeKeyPeek(); placeViewPeek();
    // UIE-48 (#245, UI-W9, UI-W17): in Analysis the hovered peek of the folded View options opens 8 px left of its tab, their tops level, never
    // over it. A low tab, or a window with no room (#962), has its place from placeViewPeek()
    if (anal && vT && !vFit && st.view === 'T' && V.classList.contains('peek') && !vT.classList.contains('tab-low')) {
      const r = vT.getBoundingClientRect(), it = tabs.inputs && tabs.inputs.getClientRects().length ? tabs.inputs.getBoundingClientRect().right + 8 : M;
      const wide = parseFloat(V.style.maxWidth), room = Math.floor(r.left - 8 - Math.max(it, leftUsed));
      // UIE-49 (UI-W17): too little room beside the tab, on a very narrow page: the peek keeps placeViewPeek()'s place, at its own width
      if (room >= Math.min(200, wide)) Object.assign(V.style, { right: (vw - r.left + 8) + 'px', top: r.top + 'px', maxWidth: Math.min(wide, room) + 'px', maxHeight: Math.max(0, Math.floor((pipSide ? tabTop - 8 : vh - M) - r.top)) + 'px' });   // RMA-161: and above the small view's own tab, which lies flat there
      // UIE-51 (UI-W17): there it may lie over its own tab, never over the Chart key's, which no longer moves out of its way
      else if (!dT.hidden) { const d = dT.getBoundingClientRect(), p = V.getBoundingClientRect(); if (d.width && p.right > d.left - 8 && p.left < d.right && p.bottom > d.top - 8 && p.top < d.bottom) V.style.right = Math.ceil(vw - d.left + 8) + 'px'; }
      // RMA-148 (#1070; UI-W9, UI-A24): there too it ends inside the page, and what doesn't fit scrolls inside it
      if (room < Math.min(200, wide)) V.style.maxHeight = Math.max(0, Math.floor(vh - M - V.getBoundingClientRect().top)) + 'px';
    }
    // UIE-51, UIE-52 (UI-W17, ART-K2): where it lies over the open Drawing or Chart key window, or the Design history list, it has a solid
    // ground, so their words don't show through
    // RMA-161 (#1109): and over the small view beside the view control or Inputs, pressed open as well: there is little room beside them
    { const on = anal && (pipSide || !!viewPeek || (!vFit && st.view === 'T')) && V.classList.contains('peek'), p = on && V.getBoundingClientRect(), hp = on && S.tab === 'hist' && document.querySelector('#fsFill > [data-panel="hist"]');
      const over = on && [dShown && D, hp, (pipSide || viewPeek) && PIP, (pipSide || viewPeek) && I].some(e => { const d = e && e.getClientRects().length && e.getBoundingClientRect(); return d && p.left < d.right && d.left < p.right && p.top < d.bottom && d.top < p.bottom; });
      V.style.backgroundColor = over ? 'rgb(from var(--te-panel) r g b / 1)' : ''; V.style.opacity = over ? '1' : ''; }
    // BPD-99 (UI-W15, ART-K2): the Sweep bar's words over the small view on a low page have a solid ground
    if (sweepLow || W.dataset.low) { W.dataset.low = sweepLow ? '1' : ''; W.style.backgroundColor = sweepLow ? 'rgb(from var(--te-panel) r g b / 1)' : ''; W.style.opacity = sweepLow ? '1' : ''; }
    layerPeeks();
    if (tabs.view && !anal) { tabs.view.style.left = (S.shell.bar === 'T' ? navR.right + 8 : M + 24) + 'px'; tabs.view.style.top = (cardDown ? top0 : barB) + 'px'; }
    if (tabs.sweep) { tabs.sweep.style.left = (leftUsed || 40) + 'px'; }
    // the picture fills the whole stage (UI-A3): only the page size changes it, never the windows
    const sig = vw + 'x' + vh;
    if (sig !== lastFree) { lastFree = sig; redrawSoon(); }
    // UI-D7 (1.5.15): Home follows Inputs. Opening, folding or restoring it, and opening or closing the Inputs page, re-fit the drawing at
    // once (30-drawing.js keeps a zoomed or panned view as it is). Only Inputs: no other window refits.
    const im = inputsMode();
    if (P === 'truss' && im !== lastIn) { const first = lastIn === null; lastIn = im; if (!first) { clearTimeout(redT); redT = setTimeout(() => A.redraw(), 0); } }
    placeToasts();
    // #242 (WCAG 4.1.2): an edge tab says closed, also while its window is only hovered (a press still opens it); open while its pressed peek is.
    // Here and not in paintWins(): a peek opens and ends with layout() alone. The small view's tab says its own (pipTabOpen)
    tabs.sweep.setAttribute('aria-expanded', 'false');
    FITPEEK.forEach(([id, on]) => tabs[id].setAttribute('aria-expanded', String(!!on())));
  }
  // UI-W10 (#558, UIE-13): a toast never covers a control. Both toast boxes (the app's #toast and TrussSheets' .te-toast, which the Undo
  // toasts use) go to the bottom centre of the free part of the stage: the lowest band clear of every shown window, the results card,
  // the top bar, the edge tabs and every loose control (the 2D pad, How to use the drawing, a chart's note), centred in the widest gap
  // there (between the sweep bar and the right-edge stack, or above the bar when there is no gap). A long toast that fits nowhere at its
  // own width wraps to the widest gap. Placement only: nothing is saved, and the boxes keep their own look (sheets.js, ui.html).
  // a chart canvas takes the keyboard (UI-K3, tabindex 0) but is the picture under everything, not a control to keep clear of (BPD-36, #648)
  // nor are the drawing's ✎ tags, which are part of that picture (#900)
  const TOAST_CTL = 'button, input, select, textarea, summary, a[href], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"]):not(canvas):not(.dimlab), .chartstate';
  function toastObstacles(skip) {   // skip: the boxes that don't count, with what is in them
    const out = [], vw = innerWidth, vh = innerHeight;
    const vis = e => { if (!e || !e.isConnected || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return null;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null;
      return r.right > 0 && r.left < vw && r.bottom > 0 && r.top < vh ? r : null; };
    const boxes = Object.values(wins).concat(Object.values(tabs), [card, S.shell.bar === 'T' ? barTabBox : nav]).filter(Boolean);
    const shownBoxes = [];
    for (const e of boxes) { if (skip.includes(e)) continue; const r = vis(e); if (r) { out.push(r); shownBoxes.push([e, r]); } }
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
    const want = p === 'truss' ? '#sideSheet' : '#trackBody', was = place();
    if (scene) scene.end();   // whatever moves the page, no older scene stays over it (the top bar starts its own after this)
    if (p !== was) { pipToCorner(false); closePage(false); if (!fromBack) { S.shell.hist.push(place()); S.shell.hist = S.shell.hist.slice(-20); } S.shell.place = p; save(); if (PIP.classList.contains('peek')) unpeek('pip'); }   // where the small view is open it is no peek any more, whatever has the focus (#1086)
    if (A.fsEl !== want) H.setFs(want);
    pipFirstTime(p, was === 'analysis' && p !== was);   // UI-H9
    paintNav(); paintWins();
    if (RB && p === 'analysis' && p !== was) RB.analysis();   // UI-M3: only the restless bridge has changed the design: the sweep runs again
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
    if (scene) scene.end();   // its picture is in the old look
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
  function tagAll() { tagIn(stage); }
  function tagIn(root) {   // the stage, or the small Inputs picture's own tree (UIE-26)
    root.querySelectorAll('.btn:not(.s-b)').forEach(b => { b.classList.add('s-b'); if (!b.classList.contains('ghost')) b.classList.add('dark'); });
    root.querySelectorAll('[role="tab"]:not(.tab)').forEach(b => b.classList.add('tab'));
    root.querySelectorAll('table:not(.tt)').forEach(t => t.classList.add('tt'));
    PARTS.forEach(([q, part, slot]) => root.querySelectorAll(q).forEach(e => { if (!e.dataset.part) { e.dataset.part = part; e.dataset.slot = slot; } }));
    root.querySelectorAll(ON_Q).forEach(e => { const on = ['aria-pressed', 'aria-checked', 'aria-selected'].some(a => e.getAttribute(a) === 'true'); if (e.hasAttribute('aria-pressed') || e.hasAttribute('aria-checked') || e.hasAttribute('aria-selected')) e.classList.toggle('on', on); });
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
      winOrTab('sweep'), pipS() !== 'T' && onScreen(PIP) ? PIP : pipTab, $('infoBtn')].filter(onScreen);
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

  // UI-K1 (#218, RMA-139): Tab comes to the picture after Inputs. Once, here, never in layout(): it must stay before #win-pip and the scene layer, which share or follow its z-index
  tabs.inputs.after($('fsLayer'));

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
  go(place(), true);
  setTimeout(() => { paintCard(); paintNav(); lastFree = ''; layout(); }, 60);
  window.__shell = { go, setState, showResume, applyTheme, layout, get themes() { return themes(); }, previewTheme, loadThemeFile, noteUnlock, ogUnlocked, toasts, get unlockState() { return UNL ? unlockState() : null; }, get state() { return S.shell; }, inputsMode, get inputsPage() { return inPage; }, get pipAt() { return pipAt; }, get pipHome() { return pipFreeBox; }, get pipMid() { return pipMid; }, get badgeHome() { return badgeBox; },
    // BPD-41 (UI-D7 1.5.24, Brian D30.1 b): the PIP's DEFAULT home box, the bottom-right 360 x 240 reserve in viewport px, whatever the
    // PIP's state (open, icons or tab) and wherever the grip moved it. Home checks this box; it never reads where the PIP is now.
    get pipDefault() { return { l: innerWidth - WIN.pip.w, t: innerHeight - WIN.pip.h, r: innerWidth, b: innerHeight }; } };
  // the restless bridge starts once the shell is there: a new user's, or for someone who turned the switch on (UI-M1, UI-M6)
  if (RB) {
    let was = null;
    RB.on(now => { const n = rbNow.note; rbNow = now; rbSw.checked = now.running; if (now.running) rbKept = false; if (now.note !== n) paintNote(now.note); if (now.running !== was) { was = now.running; paintBadge(); layoutSoon(); } });
    RB.begin(); if (rbNow.running) { paintCard(); layout(); }   // the badge's room from the first picture, not at the card's first paint (60 ms)
  }
}
})();
