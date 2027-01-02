// ===== Truss pieces: the shared screen pieces balsaPixel is built from (#354; TE-B-224, TE-B-227) =====
// One global, TrussPieces (CODE-F1). The pieces are: theme tokens, the window and its edge tab, the stick button,
// icon button, chip, toggle, tabs, slider, pop-up, and the results card. Every screen of balsaPixel (#209-#221) and
// the gallery page are built from these, so a UI- or ART- rule is met once, here, and tested once.
//   Rules: docs/ui-spec.md (UI-...) and docs/art-spec.md (ART-...). The map of rule -> piece -> test is docs/pieces.md.
//   Two halves:
//    - builders (windowHTML, buttonHTML, sliderHTML ...) are pure: options in, an HTML string out. No DOM, no app
//      state (CODE-F5), so tests/pieces.test.js runs them under Node.
//    - mount* functions add the behaviour to elements already on the page (states, peek, keys, dragging).
//   Never: read or write the app's state (S, tr, res), touch storage, or set a meaning colour (ART-K14, UI-A18):
//   pass and fail come from the app's --ok / --bad, never from a --te-* token.
//   Every piece carries data-part and data-slot (UI-T1) and the class names the built-in themes already style
//   (.s-pan, .s-ph, .tabE, .s-b, .s-ic, .te-chip, .te-tog, .te-slider), so a theme applies with no new CSS.
(function (root) {
'use strict';

// words from TrussStrings (src/strings.js), looked up when used, so load order doesn't matter
function words(key) { const T = root.TrussStrings || (typeof require === 'function' ? require('./strings.js') : null); if (!T) throw new Error('TrussStrings is missing'); return T.t(key); }
const VERSION = '0.2.4';

// ---------- text ----------
// Everything a caller passes is text, never markup (CODE-S1).
const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const attr = (name, v) => (v == null || v === false ? '' : v === true ? ` ${name}` : ` ${name}="${escH(v)}"`);
const fail = msg => { throw new TypeError('TrussPieces: ' + msg); };   // programmer errors only (CODE-N3)

// ---------- tokens (ART-K) ----------
// The tokens a theme sets, with the rule that names each. A shared theme file uses the name without --te- (ART-K).
const TOKENS = [
  ['page', 'ART-K1'], ['grid', 'ART-K1'], ['panel', 'ART-K2'], ['panel-peek', 'ART-K2'], ['surface', 'ART-K3'], ['surface-2', 'ART-K3'],
  ['line', 'ART-K4'], ['line-soft', 'ART-K4'], ['ink', 'ART-K5'], ['muted', 'ART-K5'], ['strong', 'ART-K6'], ['on-strong', 'ART-K6'],
  ['ctl-bg', 'ART-K7'], ['ctl-line', 'ART-K7'], ['tab', 'ART-K8'], ['accent', 'ART-K9'], ['accent-ink', 'ART-K9'], ['hot', 'ART-K10'],
  ['mem-hi', 'ART-K11'], ['mem-hi-ink', 'ART-K11'], ['mem-dim', 'ART-K11'], ['mem-hi-flag', 'ART-K11'],
  ['font-ui', 'ART-K12'], ['font-head', 'ART-K12'], ['font-mono', 'ART-K12'], ['font-hand', 'ART-K12'],
].map(([name, rule]) => ({ name, css: '--te-' + name, rule }));

// Wireframe, the default theme: the values in the ART-K table (art-spec 1.0.4, PR #357). Brown is the action colour (ART-K6, TE-B-118);
// ctl-line #7f8893 clears ART-C2 (#355).
const WIREFRAME = {
  page: '#f2f4f6', grid: 'rgba(60,70,80,.05)', panel: 'rgba(255,255,255,.94)', 'panel-peek': 'rgba(255,255,255,.86)',
  surface: '#ffffff', 'surface-2': '#eef0f2', line: '#b9c0c8', 'line-soft': '#d5dae0', ink: '#1d232a', muted: '#4f5964',
  strong: '#7a4f1c', 'on-strong': '#ffffff', 'ctl-bg': '#ffffff', 'ctl-line': '#7f8893', tab: '#8a5a2b',
  accent: '#f0b45a', 'accent-ink': '#2a1a04', hot: '#fdebd6',
  'mem-hi': 'rgba(240,180,90,.6)', 'mem-hi-ink': '#1d232a', 'mem-dim': '.6', 'mem-hi-flag': '#ffffff',
  'font-ui': 'Barlow,"Segoe UI",system-ui,sans-serif', 'font-head': '"Barlow Semi Condensed","Arial Narrow",sans-serif',
  'font-mono': '"IBM Plex Mono",ui-monospace,Menlo,monospace', 'font-hand': '"Segoe Print","Comic Sans MS",cursive',
};

// The token block for one theme, scoped the way UI-T1 says: #stage[data-theme="<id>"].
function tokenCSS(id, values) {
  if (!/^[a-z0-9-]+$/.test(String(id))) fail('theme id must be lower-case letters, digits and hyphens');
  const v = values || WIREFRAME;
  const body = TOKENS.filter(t => v[t.name] != null).map(t => `${t.css}:${String(v[t.name]).replace(/[;{}<]/g, '')}`).join(';');
  return `#stage[data-theme="${id}"]{${body}}`;
}

// ---------- contrast (ART-C1, ART-C2) ----------
// A colour as '#rgb', '#rrggbb' or 'rgb(a)(r,g,b[,a])' -> {r,g,b,a} with r,g,b 0-255 and a 0-1; null if it isn't one.
function parseColour(c) {
  const s = String(c).trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
  m = s.match(/^#([0-9a-f]{6})$/);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: 1 };
  m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
  return null;
}
// A see-through colour laid over an opaque one.
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
// WCAG contrast ratio (1 to 21) of text colour fg on background bg. A see-through bg is laid over `under` (default white).
function contrast(fg, bg, under) {
  const F = parseColour(fg), B0 = parseColour(bg), U = parseColour(under || '#ffffff');
  if (!F || !B0 || !U) return NaN;
  const B = B0.a < 1 ? over(B0, U) : B0, Fo = F.a < 1 ? over(F, B) : F;
  const [hi, lo] = [lum(Fo), lum(B)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
// The pairs ART-C1 (text, 4.5) and ART-C2 (lines and focus, 3) check, for one theme's token values.
function contrastPairs(v) {
  return [
    { fg: 'ink', bg: 'page', min: 4.5, rule: 'ART-C1' }, { fg: 'ink', bg: 'surface', min: 4.5, rule: 'ART-C1' },
    { fg: 'ink', bg: 'panel', under: 'page', min: 4.5, rule: 'ART-C1' }, { fg: 'muted', bg: 'surface', min: 4.5, rule: 'ART-C1' },
    { fg: 'ink', bg: 'ctl-bg', min: 4.5, rule: 'ART-C1' }, { fg: 'on-strong', bg: 'strong', min: 4.5, rule: 'ART-C1' },
    { fg: 'on-strong', bg: 'tab', min: 4.5, rule: 'ART-C1' }, { fg: 'accent-ink', bg: 'accent', min: 4.5, rule: 'ART-C1' },
    { fg: 'ink', bg: 'hot', min: 4.5, rule: 'ART-C1' }, { fg: 'ink', bg: 'surface-2', min: 4.5, rule: 'ART-C1' },
    { fg: 'muted', bg: 'page', min: 4.5, rule: 'ART-C1' },
    { fg: 'ctl-line', bg: 'ctl-bg', min: 3, rule: 'ART-C2' }, { fg: 'strong', bg: 'surface', min: 3, rule: 'ART-C2' },
  ].map(p => Object.assign(p, { ratio: contrast(v[p.fg], v[p.bg], p.under ? v[p.under] : undefined) }))
    .map(p => Object.assign(p, { ok: p.ratio >= p.min }));
}

// ---------- the stick button, icon button and chip (ART-S1-S9, UI-A17, ART-I2) ----------
// opts: { label, icon, kind: 'stick' | 'icon' | 'chip', pressed (true/false = a toggle; omit = a plain button),
//         disabled, title, id, act (data-act value), sm }
// An icon-only button always keeps its words for screen readers (ART-I2): label is required.
const KIND = { stick: ['s-b', 'button'], icon: ['s-ic', 'icon-button'], chip: ['te-chip', 'chip'] };
function buttonHTML(o) {
  o = Object.assign({ kind: 'stick' }, o);
  const k = KIND[o.kind] || fail('button kind must be stick, icon or chip');
  if (!o.label) fail('a button needs a label (ART-I2: words for screen readers even when only an icon shows)');
  const cls = k[0] + (o.sm ? ' sm' : '') + (o.pressed ? ' on' : '');
  const face = o.kind === 'icon' ? escH(o.icon || o.label.slice(0, 1)) : (o.icon ? `<span class="te-bi" aria-hidden="true">${escH(o.icon)}</span>` : '') + escH(o.label);
  return `<button type="button" class="${cls}" data-part="${k[1]}" data-slot="ctl" data-pc${attr('id', o.id)}${attr('data-act', o.act)}`
    + `${o.kind === 'icon' ? attr('aria-label', o.label) : ''}${attr('title', o.title || (o.kind === 'icon' ? o.label : null))}`
    + `${o.pressed != null ? ` aria-pressed="${!!o.pressed}"` : ''}${attr('disabled', !!o.disabled)}>${face}</button>`;
}

// ---------- the toggle (ART-S3, ART-S6, UI-A17) ----------
// A switch: the stick is pushed in when on, and the words say what it switches. opts: { label, checked, id, disabled }
function toggleHTML(o) {
  if (!o || !o.label) fail('a toggle needs a label');
  return `<label class="te-togrow" data-part="toggle-row" data-slot="ctl" data-pc><button type="button" role="switch" class="te-tog${o.checked ? ' on' : ''}" data-part="toggle" data-slot="ctl" data-pc`
    + `${attr('id', o.id)} aria-checked="${!!o.checked}"${attr('disabled', !!o.disabled)}><i aria-hidden="true"></i></button><span>${escH(o.label)}</span></label>`;
}

// ---------- tabs (UI-S6, UI-K7) ----------
// opts: { label (for the tab list), tabs: [{ id, label }], selected (id), idPrefix }
// Roving focus: only the picked tab is in the Tab order; arrows, Home and End move between tabs (mountTabs).
function tabsHTML(o) {
  if (!o || !Array.isArray(o.tabs) || !o.tabs.length) fail('tabs need a list of { id, label }');
  const sel = o.tabs.some(t => t.id === o.selected) ? o.selected : o.tabs[0].id, pre = o.idPrefix || 'tab';
  return `<div class="te-tabs" role="tablist" data-part="tabs" data-slot="ctl" data-pc${attr('aria-label', o.label)}>`
    + o.tabs.map(t => `<button type="button" role="tab" class="tab${t.id === sel ? ' on' : ''}" data-part="tab" data-slot="ctl" data-tab-id="${escH(t.id)}"`
      + ` id="${escH(pre + '-' + t.id)}" aria-selected="${t.id === sel}" tabindex="${t.id === sel ? 0 : -1}">${escH(t.label)}</button>`).join('') + '</div>';
}

// ---------- the window and its edge tab (UI-A3, UI-A4, UI-W1-W9) ----------
// A window floats over the picture and never moves it (UI-A3). Three states: W words and icons, I icons only, T an edge tab.
const STATES = ['T', 'I', 'W'];
const HOMES = { left: 'l', right: 'r', top: 't', bottom: 'b' };
// The next state when ‹ (dir -1) or › (dir +1) is pressed: W -> I -> T and back, never past either end (UI-A4).
function nextState(state, dir) {
  const i = STATES.indexOf(state); if (i < 0) fail('window state must be W, I or T');
  return STATES[Math.max(0, Math.min(2, i + (dir > 0 ? 1 : -1)))];
}
// opts: { id, title, home: 'left'|'right'|'top'|'bottom', state: 'W'|'I'|'T', body (HTML the caller built), icons: [{ ic, label, icon, on }], movable }
// The ⋮⋮ grip is drawn only when movable is true (UI-W20, Brian 55a): today only the ✎ value editor and the PIP move;
// every other window keeps its fixed home (UI-W16) and shows no grip.
function windowHTML(o) {
  if (!o || !/^[a-z][a-z0-9-]*$/.test(String(o.id))) fail('a window needs an id of lower-case letters, digits and hyphens');
  if (!HOMES[o.home]) fail('a window home is left, right, top or bottom');
  const st = STATES.includes(o.state) ? o.state : 'W', right = o.home === 'right', title = o.title || o.id;
  const shrink = right ? '›' : '‹', grow = right ? '‹' : '›';
  const icons = (o.icons || []).map(x => buttonHTML({ kind: 'icon', label: x.label, icon: x.icon, pressed: x.on, act: x.ic })).join('');
  return `<section class="s-pan" id="win-${o.id}" data-win="${o.id}" data-home="${o.home}" data-state="${st}"${o.movable === true ? ' data-movable' : ''} data-part="window" data-slot="bg" data-pc role="region" aria-label="${escH(title)}"${st === 'T' ? ' hidden' : ''}>`
    + `<div class="s-ph" data-part="window-title" data-slot="bg">${o.movable === true ? '<span class="grip" aria-hidden="true">⋮⋮</span>' : ''}<span class="wt">${escH(title)}</span>`
    + `<span class="stp" data-part="stepper" data-slot="ctl"><button type="button" class="s-ic sm" data-part="icon-button" data-slot="ctl" data-pc data-step="shrink" aria-label="${escH((st === 'W' ? 'Shrink ' : 'Hide ') + title + (st === 'W' ? ' to icons' : ''))}">${shrink}</button>`
    + `<button type="button" class="s-ic sm" data-part="icon-button" data-slot="ctl" data-pc data-step="grow" aria-label="${escH('Grow ' + title + ' to words and icons')}"${st === 'W' ? ' hidden' : ''}>${grow}</button></span></div>`
    + `<div class="s-bd">${o.body || ''}</div><div class="s-icons" role="toolbar" aria-label="${escH(title + ' (icons)')}">${icons}</div></section>`;
}
function edgeTabHTML(o) {
  if (!o || !HOMES[o.home]) fail('an edge tab needs the window home');
  const title = o.title || o.id;
  return `<button type="button" class="tabE ${HOMES[o.home]}" data-part="edge-tab" data-slot="ctl" data-pc data-tab="${escH(o.id)}" aria-controls="win-${escH(o.id)}" aria-label="${escH('Show ' + title)}" title="${escH('Show ' + title + ' (hover to peek)')}"${o.state === 'T' ? '' : ' hidden'}>${escH(title)}</button>`;
}

// ---------- the slider (ART-W1, ART-W5, UI-I1-I3) ----------
// The value can't go past a model limit (the wall, UI-I3); past a course rule it goes on and turns pink (UI-I2, never clamped).
// spec: { min, max, step, wall: { lo, hi }, rule: { lo, hi } } (all in the input's own unit; wall and rule optional)
function sliderValue(raw, spec) {
  let v = Number(raw); if (!isFinite(v)) return { value: NaN, ok: false, reason: 'not-a-number' };
  const st = spec.step > 0 ? spec.step : 0, w = spec.wall || {}, r = spec.rule || {};
  if (st) v = Math.round((v - spec.min) / st) * st + spec.min;
  v = Math.max(spec.min, Math.min(spec.max, v));
  let atWall = '';
  if (w.lo != null && v < w.lo) { v = w.lo; atWall = 'lo'; }
  if (w.hi != null && v > w.hi) { v = w.hi; atWall = 'hi'; }
  v = +v.toFixed(10);
  const overRule = (r.lo != null && v < r.lo) || (r.hi != null && v > r.hi);
  return { value: v, ok: true, atWall, overRule };
}
const pct = (v, o) => (o.max > o.min ? Math.max(0, Math.min(100, (v - o.min) / (o.max - o.min) * 100)) : 0);
const num = v => +(+v).toFixed(6);
// opts: { key, label, unit, min, max, step, value, from, to (the swept range; both or neither), wall, rule, wallNote, ruleNote }
function sliderHTML(o) {
  if (!o || !o.key || !o.label) fail('a slider needs a key and a label');
  if (!(o.max > o.min)) fail('a slider needs max > min');
  if (o.look != null) { if (!LOOKS.includes(o.look)) fail('a slider look is a or b'); return lookHTML(o); }
  const sv = sliderValue(o.value, o), swept = o.from != null && o.to != null, u = o.unit ? ' ' + o.unit : '';
  const zones = [];
  const zone = (cls, lo, hi, note) => { const a = pct(lo, o), b = pct(hi, o); if (b > a) zones.push(`<span class="zone ${cls}" style="left:${num(a)}%;width:${num(b - a)}%"${attr('title', note)} aria-hidden="true"></span>`); };
  if (o.rule && o.rule.lo != null) zone('rule', o.min, o.rule.lo, o.ruleNote); if (o.rule && o.rule.hi != null) zone('rule', o.rule.hi, o.max, o.ruleNote);
  if (o.wall && o.wall.lo != null) zone('wall', o.min, o.wall.lo, o.wallNote); if (o.wall && o.wall.hi != null) zone('wall', o.wall.hi, o.max, o.wallNote);
  const th = (end, v, name) => `<span class="th${end === 'val' ? ' val' : ''}" data-end="${end}" role="slider" tabindex="0" style="left:${num(pct(v, o))}%"`
    + ` aria-label="${escH(name)}" aria-valuemin="${num(o.min)}" aria-valuemax="${num(o.max)}" aria-valuenow="${num(v)}" aria-valuetext="${escH(num(v) + u)}"></span>`;
  const lo = swept ? Math.min(o.from, o.to) : null, hi = swept ? Math.max(o.from, o.to) : null;
  return `<div class="te-slider" data-part="slider" data-slot="ctl" data-pc data-key="${escH(o.key)}"${swept ? ' data-swept' : ''}${sv.overRule ? ' data-over="rule"' : ''}${sv.atWall ? ` data-wall="${sv.atWall}"` : ''}`
    + ` data-min="${num(o.min)}" data-max="${num(o.max)}" data-step="${num(o.step || 0)}"`
    + `${o.wall && o.wall.lo != null ? ` data-wall-lo="${num(o.wall.lo)}"` : ''}${o.wall && o.wall.hi != null ? ` data-wall-hi="${num(o.wall.hi)}"` : ''}`
    + `${o.rule && o.rule.lo != null ? ` data-rule-lo="${num(o.rule.lo)}"` : ''}${o.rule && o.rule.hi != null ? ` data-rule-hi="${num(o.rule.hi)}"` : ''}>`
    + `<span class="trk" aria-hidden="true"></span>${zones.join('')}`
    + (swept ? `<span class="band" data-part="slider-band" style="left:${num(pct(lo, o))}%;width:${num(pct(hi, o) - pct(lo, o))}%" aria-hidden="true"></span>`
      + th('from', lo, o.label + ': sweep from') + th('to', hi, o.label + ': sweep to') : '')
    + th('val', sv.value, o.label) + '</div>';
}

// ---------- the slider looks A and B (UIE-22, #215 step 8c-1; ART-W1, ART-W3, ART-W5, ART-W6, ART-O6, UI-I1-I3, UI-I11) ----------
// The slider look is its own setting (ART-W6): 'a' stick in a tray (the default) or 'b' calculator. sliderHTML({ look }) builds one;
// with no look it builds the three-handle groove above, unchanged (today's gallery bench and tests keep it).
//   A: the stick IS the swept range; its two sawn ends are the handles; ends together = one block = a single value, not swept.
//   B: three different handle shapes (two range ends and the value key); the ends show only while swept.
//   Both: the swept band and the readout 'from → to · step s = N values', the pink-hatch and grey-wall zones (on A on the tray floor).
// Extra opts: look ('a' | 'b'), sstep (the sweep step the readout counts by; else step), noSweep (the input can't be swept: A's block
// then moves the value with the mouse, and Shift + ← → doesn't pull it apart).
const LOOKS = ['a', 'b'];
// the number of designs a swept range makes (Math, TE-B-1676): floor((to - from) / step + 1e-9) + 1, never below 1
function sliderCount(from, to, step) {
  const a = Math.min(+from, +to), b = Math.max(+from, +to), s = Math.abs(+step);
  if (!isFinite(a) || !isFinite(b)) return 0;
  return s > 0 ? Math.floor((b - a) / s + 1e-9) + 1 : 1;
}
// count: { run, asked, from, to }, the app's own count of the sweep (UI-I5): 'K of N values' when fewer run than were asked, as the range
// chip says it. from and to (optional) are the range asked: the words give it, also where the slider's own end stops at a wall (UI-I1)
const countText = c => (c.run === c.asked ? String(c.run) : `${c.run} of ${c.asked}`);
const rangeText = (lo, hi, c) => (c && c.from != null && c.to != null ? `${num(Math.min(c.from, c.to))} → ${num(Math.max(c.from, c.to))}` : `${num(lo)} → ${num(hi)}`);
const countWords = n => `${n} ${n === '1' ? 'value' : 'values'}`;   // '1 value', but '1 of 5 values' (UI-I1)
const readoutText = (lo, hi, ss, swept, count) => (swept ? `${rangeText(lo, hi, count)} · step ${num(ss)} = ${countWords(count ? countText(count) : String(sliderCount(lo, hi, ss)))}` : 'one value · not swept');
function lookHTML(o) {
  const look = o.look, sv = sliderValue(o.value, o), u = o.unit ? ' ' + o.unit : '';
  const swept = o.from != null && o.to != null;
  let lo = sv.value, hi = sv.value;
  if (swept) { lo = sliderValue(Math.min(o.from, o.to), o).value; hi = sliderValue(Math.max(o.from, o.to), o).value; }
  const open = swept && !(look === 'a' && lo === hi);
  const ss = o.sstep > 0 ? o.sstep : (o.step > 0 ? o.step : 1), ro = readoutText(lo, hi, ss, open);
  const zones = [];
  const zone = (cls, side, lo2, hi2, note) => { const a = pct(lo2, o), b = pct(hi2, o); if (b > a) zones.push(`<span class="zone ${cls}" data-side="${side}" style="left:${num(a)}%;width:${num(b - a)}%"${attr('title', note)} aria-hidden="true"></span>`); };
  if (o.rule && o.rule.lo != null) zone('rule', 'lo', o.min, o.rule.lo, o.ruleNote); if (o.rule && o.rule.hi != null) zone('rule', 'hi', o.rule.hi, o.max, o.ruleNote);
  if (o.wall && o.wall.lo != null) zone('wall', 'lo', o.min, o.wall.lo, o.wallNote); if (o.wall && o.wall.hi != null) zone('wall', 'hi', o.wall.hi, o.max, o.wallNote);
  const th = (end, v, name, hide, text) => `<span class="th${end === 'val' ? (look === 'a' ? ' val blk' : ' val') : ''}" data-end="${end}" role="slider" tabindex="0" style="left:${num(pct(v, o))}%"`
    + ` aria-label="${escH(name)}" aria-valuemin="${num(o.min)}" aria-valuemax="${num(o.max)}" aria-valuenow="${num(v)}" aria-valuetext="${escH(text)}"${hide ? ' hidden' : ''}></span>`;
  const endText = v => `${num(v)}${u}, ${ro}`;
  const ev = (end, v, hide) => `<span class="ev" data-for="${end}" style="left:${num(pct(v, o))}%" aria-hidden="true"${hide ? ' hidden' : ''}>${escH(num(v))}</span>`;
  const step = o.step > 0 ? o.step : 0, tick = step && (o.max - o.min) / step <= 60 ? num(step / (o.max - o.min) * 100) : 0;
  return `<div class="te-slider" data-part="slider" data-slot="ctl" data-pc data-look="${look}" data-key="${escH(o.key)}"${open ? ' data-swept' : ''}${sv.overRule ? ' data-over="rule"' : ''}${sv.atWall ? ` data-wall="${sv.atWall}"` : ''}${o.noSweep ? ' data-nosweep' : ''}`
    + ` data-min="${num(o.min)}" data-max="${num(o.max)}" data-inc="${num(step)}" data-sstep="${num(ss)}" data-label="${escH(o.label)}"${o.unit ? ` data-unit="${escH(o.unit)}"` : ''}`
    + `${o.wall && o.wall.lo != null ? ` data-wall-lo="${num(o.wall.lo)}"` : ''}${o.wall && o.wall.hi != null ? ` data-wall-hi="${num(o.wall.hi)}"` : ''}`
    + `${o.rule && o.rule.lo != null ? ` data-rule-lo="${num(o.rule.lo)}"` : ''}${o.rule && o.rule.hi != null ? ` data-rule-hi="${num(o.rule.hi)}"` : ''}>`
    + `<span class="ro" data-part="slider-readout" aria-hidden="true">${escH(ro)}</span>`
    + `<span class="trk" aria-hidden="true"></span>${zones.join('')}`
    + (look === 'a' && tick ? `<span class="tick" style="--tick:${tick}%" aria-hidden="true"></span>` : '')
    + `<span class="band" data-part="slider-band" style="left:${num(pct(lo, o))}%;width:${num(pct(hi, o) - pct(lo, o))}%" aria-hidden="true"${open ? '' : ' hidden'}></span>`
    + (look === 'a' ? `<span class="stick" style="left:${num(pct(lo, o))}%;width:${num(pct(hi, o) - pct(lo, o))}%" aria-hidden="true"${open ? '' : ' hidden'}></span>` : '')
    + th('from', lo, o.label + ' from', !open, endText(lo)) + th('to', hi, o.label + ' to', !open, endText(hi))
    + th('val', sv.value, o.label, look === 'a' && open, look === 'a' ? `${num(sv.value)}${u}, one value, not swept` : `${num(sv.value)}${u}`)
    + (look === 'a' ? ev('from', lo, !open) + ev('to', hi, !open) + ev('val', sv.value, open) : '') + '</div>';
}

// ---------- the results card (UI-W2, UI-W12, UI-A17, ART-W3) ----------
// Numbers only, each next to the limit it's checked by, then the verdict in words and a mark (✓ / ✕), never colour alone.
// opts: { checks: [{ label, value, limit, op: '>=' | '<=' | '=', unit, ok }], verdict: 'pass' | 'fail' | 'unstable', note, expanded, id }
const OPS = { '>=': ['≥', '<'], '<=': ['≤', '>'], '=': ['=', '≠'] };
function resultsHTML(o) {
  o = o || {};
  const V = { pass: ['ok', '✓ PASSES'], fail: ['bad', '✕ FAILS'], unstable: ['bad', '✕ UNSTABLE'] }[o.verdict] || fail('verdict must be pass, fail or unstable');
  const items = o.verdict === 'unstable' ? [`<span class="chk">${escH(o.note || 'no capacity: the truss is a mechanism')}</span>`]
    : (o.checks || []).map(c => {
      const op = OPS[c.op] || fail('a check op is >=, <= or ='), u = c.unit ? ' ' + c.unit : '';
      return `<span class="chk${c.ok ? '' : ' bad'}" data-ok="${!!c.ok}"${attr('title', c.label)}>${c.label ? `<span class="lbl">${escH(c.label)}</span> ` : ''}`
        + `${escH(c.value)} ${escH(c.ok ? op[0] : op[1])} ${escH(c.limit)}${escH(u)}${c.ok ? '' : ' <span class="x" aria-hidden="true">✕</span>'}</span>`;
    });
  return `<button type="button" class="res" data-part="results" data-slot="disp" data-pc${attr('id', o.id)} aria-expanded="${!!o.expanded}" aria-haspopup="dialog">`
    + `<span class="chks">${items.join('<span class="sep" aria-hidden="true"> · </span>')}</span>`
    + `<span class="pill ${V[0]}" data-part="badge" data-slot="disp">${V[1]}</span><span aria-hidden="true">▾</span></button>`;
}

// ---------- the table: an APG grid (UI-S6, UI-H4, UI-K7, UI-A17; TE-B-346, ui-spec 1.5.7) ----------
// A data grid you read and pick from: role="grid", ONE Tab stop, arrow keys move cell by cell. A row can be lit (hovered or
// focused) and one row picked (aria-selected). One column may be the sort column: its header holds a real button and the
// only aria-sort (APG sortable table). The row-header column (rowHeader) stays in place when the table scrolls sideways.
// Look: rows alternate ART-K3 surface / surface-2, header line ART-K4 `line` (Graphics, TE-B-347).
// Cells that hold controls (UI-S10, APG grid 'editing' cells; TE-B-500): a column with edit: 'cell' holds several widgets
// (the Sticks − / + and row / 2×2): the cell is the Tab stop; Enter or F2 enters it (focus on its first widget, Tab and
// Shift+Tab stay inside it, keys go to opts.onCellKey), Esc, Enter or F2 leaves it. A column with edit: 'widget' holds ONE
// widget (the Focus toggle): the widget itself takes the grid's focus, and Enter / Space press it as normal.
// opts: { id, caption, columns: [{ key, label, num, sort: 'descending'|'ascending' (the sort column), sortLabel, edit }],
//         rows: [{ key, cells: { colKey: text }, html: { colKey: markup the caller built and escaped }, cls }],
//         rowHeader (column key), lit (row key), empty (text when there are no rows) }
function tableHTML(o) {
  if (!o || !Array.isArray(o.columns) || !o.columns.length) fail('a table needs columns');
  const cols = o.columns, rows = Array.isArray(o.rows) ? o.rows : [];
  if (cols.filter(c => c.sort).length > 1) fail('only one column can be the sort column');
  for (const c of cols) if (c.sort && c.sort !== 'descending' && c.sort !== 'ascending') fail('sort is descending or ascending');
  for (const c of cols) if (c.edit && c.edit !== 'cell' && c.edit !== 'widget') fail('edit is cell or widget');
  const cls = c => [c.num ? 'num' : '', c.key === o.rowHeader ? 'rh' : ''].filter(Boolean).join(' ');
  const ca = c => cls(c) ? ` class="${cls(c)}"` : '';
  const th = c => c.sort
    ? `<th scope="col"${ca(c)} aria-sort="${c.sort}"><button type="button" class="te-sort" data-sort="${escH(c.key)}" tabindex="-1"${attr('aria-label', c.sortLabel)}>${escH(c.label)} <span aria-hidden="true">${c.sort === 'descending' ? '▼' : '▲'}</span></button></th>`
    : `<th scope="col"${ca(c)}>${escH(c.label)}</th>`;
  const head = '<thead><tr>' + cols.map(th).join('') + '</tr></thead>';
  const litN = Math.max(0, rows.findIndex(r => String(r.key) === String(o.lit)));
  const cell = (r, c, n, ci) => {
    const tag = c.key === o.rowHeader ? 'th' : 'td', inner = r.html && r.html[c.key] != null ? r.html[c.key] : escH(r.cells ? r.cells[c.key] : '');
    return `<${tag}${tag === 'th' ? ' scope="row"' : ''}${ca(c)}${c.edit ? ` data-edit="${c.edit}"` : ''} tabindex="${n === litN && ci === 0 ? 0 : -1}">${inner}</${tag}>`;
  };
  const body = rows.length ? rows.map((r, n) => `<tr data-key="${escH(r.key)}"${r.cls ? ` class="${escH(r.cls)}"` : ''}${String(r.key) === String(o.lit) ? ' aria-selected="true"' : ''}>`
    + cols.map((c, ci) => cell(r, c, n, ci)).join('') + '</tr>').join('')
    : `<tr class="empty"><td colspan="${cols.length}" tabindex="0">${escH(o.empty || words('pieces.table.empty'))}</td></tr>`;
  return `<table class="te-tbl" role="grid" data-part="table" data-slot="disp" data-pc${attr('id', o.id)}>${o.caption ? `<caption>${escH(o.caption)}</caption>` : ''}${head}<tbody>${body}</tbody></table>`;
}

// ---------- CSS ----------
// The look of the pieces in Wireframe, using only --te-* tokens and the app's meaning colours (--ok, --bad).
// Scoped to #stage like everything themed (UI-T1); a theme's own rules are more specific and win.
// Rules on class names the shell also uses (.s-pan, .tabE, .s-b, .s-ic, .res, .s-ph, .stp) reach only elements the pieces
// built (data-pc), so install() changes nothing the shell drew (BluePeachDev's BPD-3 check, TE-B-235). The marker sits in
// :where(), which adds no specificity, so a theme's own rules still win over these (UI-T1).
// UI-A3: .te-picture is the base layer, inset 0 always; windows are absolute on top and never change its box.
// Course-rule pink is a meaning colour like pass and fail (ART-K16): read from the app's --rule, never a --te-* token.
const CSS = `
#stage .te-picture{position:absolute;inset:0;z-index:0}
#stage .s-pan:where([data-pc]){position:absolute;box-sizing:border-box;background:var(--te-panel);color:var(--te-ink);border:1px solid var(--te-line);border-radius:10px;box-shadow:0 4px 16px rgba(20,30,40,.12);z-index:76;display:flex;flex-direction:column;min-width:0;max-height:calc(100% - 24px);max-width:40%}
#stage .s-pan:where([data-pc])[hidden]:not(.peek){display:none}
#stage .s-pan:where([data-pc]).peek{display:flex;border:2px dashed var(--te-strong);background:var(--te-panel-peek);z-index:79}
#stage .s-pan:where([data-pc])[data-home="left"]{left:var(--te-gap,12px);top:var(--te-home-top,60px)}
#stage .s-pan:where([data-pc])[data-home="right"]{right:var(--te-gap,12px);top:var(--te-home-top,60px)}
#stage .s-pan:where([data-pc])[data-home="top"]{left:var(--te-gap,12px);top:var(--te-home-top,60px)}
#stage .s-pan:where([data-pc])[data-home="bottom"]{left:var(--te-gap,12px);bottom:var(--te-gap,12px)}
#stage .s-pan:where([data-pc])[data-state="W"]{width:var(--te-win-w,320px)}
#stage .s-pan:where([data-pc])[data-state="I"]{width:auto}
#stage .s-pan:where([data-pc]):is([data-home="left"],[data-home="right"])[data-state="I"]{width:var(--te-win-i,52px)}
#stage .s-pan:where([data-pc]):is([data-home="left"],[data-home="right"])[data-state="I"] .stp{flex-direction:column}
#stage :where(.s-pan[data-pc]) .s-ph{display:flex;align-items:center;gap:8px;padding:5px 6px 5px 10px;border-bottom:1px solid var(--te-line-soft);font:700 13px var(--te-font-head);letter-spacing:.05em;text-transform:uppercase;flex:none;min-height:38px;box-sizing:border-box}
#stage :where(.s-pan[data-pc]) .s-ph .wt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#stage :where(.s-pan[data-pc]) .s-ph .grip{font:500 13px var(--te-font-mono);color:var(--te-muted)}
#stage :where(.s-pan[data-pc][data-movable]) .s-ph .grip{cursor:grab;touch-action:none;user-select:none}
#stage .s-pan:where([data-pc])>.s-bd{overflow:auto;min-height:0;flex:1 1 auto;padding:8px 10px;overscroll-behavior:contain}
#stage .s-pan:where([data-pc])>.s-icons{display:none;gap:6px;padding:6px;flex-wrap:wrap}
#stage .s-pan:where([data-pc])[data-state="I"]>.s-bd{display:none}
#stage .s-pan:where([data-pc])[data-state="I"]>.s-icons{display:flex}
#stage .s-pan:where([data-pc])[data-state="I"] .s-ph .wt,#stage .s-pan:where([data-pc])[data-state="I"] .s-ph .grip{display:none}
#stage .s-pan:where([data-pc])[data-state="I"] .s-ph{justify-content:center;padding:5px}
#stage .s-pan:where([data-pc])[data-home="left"][data-state="I"]>.s-icons,#stage .s-pan:where([data-pc])[data-home="right"][data-state="I"]>.s-icons{flex-direction:column;align-items:center}
#stage :where(.s-pan[data-pc]) .stp{display:inline-flex;gap:4px;flex:none}
#stage :is(.s-pan:where([data-pc]),.te-tabs,.te-slider,.res:where([data-pc])) [hidden]{display:none}
#stage .tabE:where([data-pc]){position:absolute;border:0;background:var(--te-tab);color:var(--te-on-strong);font:700 13px var(--te-font-head);letter-spacing:.06em;text-transform:uppercase;padding:14px 8px;writing-mode:vertical-rl;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.2);z-index:80}
#stage .tabE:where([data-pc])[hidden]{display:none}
#stage .tabE:where([data-pc]).l,#stage .tabE:where([data-pc]).r{width:28px;padding:14px 0;box-sizing:border-box}
#stage .tabE:where([data-pc]).l{left:0;top:35%;border-radius:0 10px 10px 0}
#stage .tabE:where([data-pc]).r{right:0;top:35%;border-radius:10px 0 0 10px}
#stage .tabE:where([data-pc]).t,#stage .tabE:where([data-pc]).b{writing-mode:horizontal-tb;height:28px;padding:0 14px;box-sizing:border-box;left:40px}
#stage .tabE:where([data-pc]).t{top:var(--te-home-top,52px);border-radius:0 0 10px 10px}
#stage .tabE:where([data-pc]).b{bottom:0;border-radius:10px 10px 0 0}
#stage .s-b:where([data-pc]),#stage .s-ic:where([data-pc]),#stage .te-chip,#stage .te-tog{box-sizing:border-box;font:600 14px var(--te-font-ui);color:var(--te-ink);background:var(--te-ctl-bg);border:1px solid var(--te-ctl-line);border-radius:6px;cursor:pointer;
  box-shadow:0 2px 0 var(--te-ctl-line),0 3px 6px rgba(20,30,40,.12);transition:transform var(--t-press,120ms) ease-out,box-shadow var(--t-press,120ms) ease-out}
#stage .s-b:where([data-pc]){min-height:32px;padding:0 12px;display:inline-flex;align-items:center;gap:6px}
#stage .s-b:where([data-pc]).sm{min-height:28px;font-size:13px;padding:0 10px}
#stage .s-ic:where([data-pc]){width:36px;height:36px;padding:0;display:inline-flex;align-items:center;justify-content:center;flex:none;font-size:15px}
#stage .s-ic:where([data-pc]).sm{width:28px;height:28px;font-size:13px}
#stage .te-chip{min-height:28px;padding:0 10px;font-size:13px;display:inline-flex;align-items:center}
#stage :is(.s-b:where([data-pc]),.s-ic:where([data-pc]),.te-chip,.te-tog):hover:not(:disabled):not(.on){transform:translate(-1px,-2px);box-shadow:0 3px 0 var(--te-ctl-line),2px 6px 10px rgba(20,30,40,.18)}
#stage :is(.s-b:where([data-pc]),.s-ic:where([data-pc]),.te-chip,.te-tog).on,#stage :is(.s-b:where([data-pc]),.s-ic:where([data-pc]),.te-chip)[aria-pressed="true"],#stage .te-tog[aria-checked="true"]{background:var(--te-strong);border-color:var(--te-strong);color:var(--te-on-strong);transform:translateY(2px);box-shadow:inset 0 3px 4px rgba(0,0,0,.28)}
#stage :is(.s-b:where([data-pc]),.s-ic:where([data-pc]),.te-chip,.te-tog):disabled{opacity:.5;filter:saturate(.3);cursor:default;transform:none}
#stage :where([data-pc],[data-pc] *):is(button,[role="slider"],[tabindex]):focus-visible{outline:3px solid var(--te-focus, var(--te-accent));outline-offset:3px}
#stage .te-togrow{display:inline-flex;align-items:center;gap:8px;font:500 14px var(--te-font-ui);cursor:pointer}
#stage .te-tog{position:relative;width:34px;height:30px;padding:0;flex:none}
#stage .te-tog i{position:absolute;top:6px;left:10px;width:12px;height:10px;border-radius:2px;background:var(--te-ctl-line)}
#stage .te-tog[aria-checked="true"] i{top:9px;background:var(--te-on-strong)}
#stage .te-tabs{display:flex;flex-wrap:wrap}
#stage .te-tabs .tab{border:1px solid var(--te-ctl-line);border-radius:0;margin-left:-1px;background:var(--te-ctl-bg);color:var(--te-ink);font:600 13px var(--te-font-ui);padding:4px 10px;cursor:pointer;transition:transform var(--t-press,120ms) ease-out}
#stage .te-tabs .tab:first-child{margin-left:0;border-radius:4px 0 0 1px}#stage .te-tabs .tab:last-child{border-radius:0 4px 1px 0}
#stage .te-tabs .tab[aria-selected="true"]{background:var(--te-strong);border-color:var(--te-strong);color:var(--te-on-strong);transform:translateY(2px);box-shadow:inset 0 3px 4px rgba(0,0,0,.28)}
#stage .te-slider{position:relative;height:26px;min-width:120px;touch-action:none}
#stage .te-slider .trk{position:absolute;left:0;right:0;top:11px;height:4px;border-radius:2px;background:var(--te-line)}
#stage .te-slider .zone{position:absolute;top:6px;height:14px;pointer-events:auto}
#stage .te-slider .zone.rule{background:repeating-linear-gradient(-45deg,transparent 0 3px,var(--rule,#c8288c) 3px 5px)}
#stage .te-slider .zone.wall{background:var(--te-line-soft);border-left:2px solid var(--te-muted);border-right:2px solid var(--te-muted)}
#stage .te-slider .band{position:absolute;top:8px;height:10px;background:var(--te-hot);border:1px solid var(--te-strong);border-radius:2px;box-sizing:border-box}
#stage .te-slider .th{position:absolute;top:3px;width:10px;height:20px;margin-left:-5px;box-sizing:border-box;background:var(--te-ctl-bg);border:2px solid var(--te-strong);cursor:grab}
#stage .te-slider .th[data-end="from"]{border-right:0;border-radius:3px 0 0 3px}
#stage .te-slider .th[data-end="to"]{border-left:0;border-radius:0 3px 3px 0}
#stage .te-slider .th.val{width:16px;margin-left:-8px;border-radius:3px;background:var(--te-strong)}
#stage .te-slider[data-over="rule"] .th.val{background:var(--rule,#c8288c);border-color:#7a0e52}
/* the slider looks (ART-W6): A stick in a tray, B calculator; a readout line above, the tray or track under it; handles 24 px (ART-W5) */
#stage .te-slider[data-look]{height:58px}
#stage .te-slider[data-look] .ro{position:absolute;right:0;top:0;font:600 13px/16px var(--te-font-mono);color:var(--te-ink);white-space:nowrap;pointer-events:none}
#stage .te-slider[data-look] .zone{top:20px;height:22px}
#stage .te-slider[data-look] .th{top:19px;height:24px;cursor:grab}
#stage .te-slider[data-look="a"] .trk{top:20px;height:22px;border-radius:3px;background:var(--te-line-soft);box-shadow:inset 0 2px 3px rgba(0,0,0,.25)}
#stage .te-slider[data-look="a"] .tick{position:absolute;left:0;right:0;top:36px;height:6px;pointer-events:none;background:repeating-linear-gradient(90deg,var(--te-muted) 0 1px,transparent 1px var(--tick,10%))}
#stage .te-slider[data-look="a"] .band{top:23px;height:16px;border:0;border-radius:0;background:repeating-linear-gradient(-45deg,transparent 0 3px,var(--te-accent,#1f3c78) 3px 4.5px)}
#stage .te-slider[data-look="a"] .stick{position:absolute;top:24px;height:14px;box-sizing:border-box;background:var(--te-ctl-bg);border:2px solid var(--te-strong);border-radius:1px;pointer-events:none}
#stage .te-slider[data-look="a"] .th{width:12px;margin-left:-6px;border:2px solid var(--te-strong);border-radius:2px;background:radial-gradient(circle at 50% 50%,var(--te-ctl-bg) 0 2px,var(--te-strong) 2px 3px,var(--te-ctl-bg) 3px)}
#stage .te-slider[data-look="a"] .th.blk{width:22px;margin-left:-11px;background:radial-gradient(circle at 50% 50%,var(--te-strong) 0 2px,var(--te-ctl-bg) 2px 4px,var(--te-strong) 4px 5px,var(--te-ctl-bg) 5px)}
#stage .te-slider[data-look="a"][data-over="rule"] .th.blk{border-color:var(--rule,#c8288c);box-shadow:0 0 0 2px var(--rule,#c8288c)}
#stage .te-slider[data-look="a"] .ev{position:absolute;top:43px;transform:translateX(-50%);font:600 13px/15px var(--te-font-mono);color:var(--te-ink,#1f3c78);pointer-events:none;white-space:nowrap}
#stage .te-slider[data-look="b"] .trk{top:29px;height:4px}
#stage .te-slider[data-look="b"] .band{top:25px;height:12px}
#stage .te-slider[data-look="b"] .th{width:12px;margin-left:-6px;background:var(--te-ctl-bg);border:2px solid var(--te-strong)}
#stage .te-slider[data-look="b"] .th[data-end="from"]{border-right:0;border-radius:3px 0 0 3px}#stage .te-slider[data-look="b"] .th[data-end="to"]{border-left:0;border-radius:0 3px 3px 0}
#stage .te-slider[data-look="b"] .th.val{width:18px;margin-left:-9px;border-radius:0;background:#1d2a1e;border:2px solid #1d2a1e;box-shadow:2px 2px 0 #1d2a1e,inset 0 0 0 0 transparent;background-image:linear-gradient(90deg,transparent calc(50% - 1px),#c8d2b3 calc(50% - 1px) calc(50% + 1px),transparent calc(50% + 1px))}
#stage .te-slider[data-look="b"] .th.val:active{transform:translate(2px,2px);box-shadow:none}
#stage .te-slider[data-look="b"][data-ground="dark"] .th.val{border-color:var(--te-strong);box-shadow:2px 2px 0 var(--te-strong)}
#stage .te-slider[data-look="b"][data-over="rule"] .th.val{border-color:var(--rule,#c8288c)}
#stage .res:where([data-pc]){display:inline-flex;align-items:center;gap:8px;min-height:36px;border:1px solid var(--te-line);border-radius:18px;background:var(--te-surface);color:var(--te-ink);padding:0 8px 0 14px;font:500 13px var(--te-font-mono);cursor:pointer;white-space:nowrap}
#stage .res:where([data-pc]) .lbl{font-family:var(--te-font-ui);color:var(--te-muted)}
#stage .res:where([data-pc]) .chk.bad{color:var(--bad,#b0177a)}
#stage .res:where([data-pc]) .pill{font:700 13px var(--te-font-head);letter-spacing:.08em;border:1.5px solid currentColor;border-radius:10px;padding:1px 7px}
#stage .res:where([data-pc]) .pill.ok{color:var(--ok,#2f7a4b)}#stage .res:where([data-pc]) .pill.bad{color:var(--bad,#b0177a)}
#stage .te-pop{position:absolute;z-index:90;background:var(--te-surface);color:var(--te-ink);font:400 13px var(--te-font-ui);border:1px solid var(--te-ctl-line);border-radius:10px;box-shadow:0 12px 40px rgba(20,30,40,.25);padding:10px 12px}
#stage .te-pop[hidden]{display:none}
#stage .te-tbl{border-collapse:separate;border-spacing:0;font:400 13px var(--te-font-ui);color:var(--te-ink);background:var(--te-surface)}
#stage .te-tbl caption{text-align:left;font:600 13px var(--te-font-ui);padding:0 0 6px;color:var(--te-ink)}
#stage .te-tbl :is(th,td){font-size:13px;padding:4px 8px;text-align:left;white-space:nowrap;color:var(--te-ink);background:inherit;outline:none}
#stage .te-tbl thead th{position:sticky;top:0;background:var(--te-surface-2);font-weight:700;border-bottom:1px solid var(--te-line);z-index:2}
#stage .te-tbl .rh{position:sticky;left:0;z-index:1;font-weight:700;box-shadow:inset -1px 0 0 var(--te-line)}
#stage .te-tbl thead th.rh{z-index:3}
#stage .te-tbl .num{text-align:right;font-family:var(--te-font-mono);font-variant-numeric:tabular-nums}
#stage .te-tbl tbody tr{background:var(--te-surface);cursor:default}
#stage .te-tbl tbody tr:nth-child(even){background:var(--te-surface-2)}
#stage .te-tbl tbody tr[aria-selected="true"],#stage .te-tbl tbody tr.lit{background:var(--te-hot)}
#stage .te-tbl :is(td,th):focus-visible{outline:3px solid var(--te-focus, var(--te-accent));outline-offset:-3px}
#stage .te-tbl .te-sort{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline dotted}
#stage .te-tbl tr.empty td{color:var(--te-muted);white-space:normal}
@media (prefers-reduced-motion:reduce){#stage :is(.s-b:where([data-pc]),.s-ic:where([data-pc]),.te-chip,.te-tog){transition:none}}
`;
// Put the CSS on the page once (one <style id="te-pieces">), the way shell.js adds #themeCss. Returns the element.
function install(doc) {
  doc = doc || (typeof document !== 'undefined' ? document : null); if (!doc) fail('install needs a document');
  let s = doc.getElementById('te-pieces');
  if (!s) { s = doc.createElement('style'); s.id = 'te-pieces'; s.textContent = CSS; doc.head.appendChild(s); }
  return s;
}

// ---------- behaviour (DOM) ----------
const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); return () => el.removeEventListener(ev, fn, o); };

// A window and its edge tab. opts.onState(newState, id) is called after every change (the caller saves it).
// opts.popOpen(): true while a pop-up that Esc closes is open somewhere else; Esc then closes that, and not a peek.
// opts.held(): true while the caller keeps the peek open itself (shell.js's pressed peek); its closing and place are then the caller's.
// opts.still(): true while a tab that comes up under a pointer that hasn't moved is no arrival, so it opens no peek (after a press by key).
// Returns { get state, setState(st), closePeek(), destroy() }. closePeek() closes the hovered peek at once, and one about to open stays shut; a peek
// the caller holds (opts.held) or with the focus inside it stays.
function mountWindow(win, tab, opts) {
  opts = opts || {};
  const id = win.dataset.win, title = win.getAttribute('aria-label') || id;
  let peekT = 0, closePeek = () => {};
  const off = [];
  // UI-W17: a peek sits 8 px from its own tab, lined up with the tab's top (left/right) or left edge (top/bottom),
  // kept inside the stage. The window's own inline position is put back when the peek ends.
  let saved = null;
  function placePeek() {
    if (!tab) return;
    const home = win.dataset.home, P = win.offsetParent || win.parentElement, pw = P.clientWidth, ph = P.clientHeight, GAP = 8;
    if (!saved) saved = { left: win.style.left, right: win.style.right, top: win.style.top, bottom: win.style.bottom };
    if (home === 'left' || home === 'right') win.style.bottom = 'auto';   // measure its own height, not the one its home's top and bottom stretch it to
    const t = { l: tab.offsetLeft, t: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight }, w = win.offsetWidth, h = win.offsetHeight;
    const clampX = x => Math.max(0, Math.min(pw - w, x)), clampY = y => Math.max(0, Math.min(ph - (opts.peekPad || 0) - h, y));   // peekPad: px kept free under a peek
    const pos = { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' };
    if (home === 'left') { pos.left = (t.l + t.w + GAP) + 'px'; pos.top = clampY(t.t) + 'px'; }
    else if (home === 'right') { pos.right = (pw - t.l + GAP) + 'px'; pos.top = clampY(t.t) + 'px'; }
    else if (home === 'top') { pos.top = (t.t + t.h + GAP) + 'px'; pos.left = clampX(t.l) + 'px'; }
    else { pos.bottom = (ph - t.t + GAP) + 'px'; pos.left = clampX(t.l) + 'px'; }
    Object.assign(win.style, pos);
  }
  function unplacePeek() { if (saved) { Object.assign(win.style, saved); saved = null; } }
  function paint() {
    if (!win.classList.contains('peek')) unplacePeek();
    const st = win.dataset.state;
    win.hidden = st === 'T' && !win.classList.contains('peek');
    if (tab) tab.hidden = st !== 'T';
    const sh = win.querySelector('[data-step="shrink"]'), gr = win.querySelector('[data-step="grow"]');
    if (sh) sh.setAttribute('aria-label', st === 'W' ? `Shrink ${title} to icons` : `Hide ${title}`);
    if (gr) gr.hidden = st === 'W';
  }
  function setState(st) {
    if (!STATES.includes(st)) fail('window state must be W, I or T');
    win.classList.remove('peek'); win.dataset.state = st; paint();
    if (opts.onState) opts.onState(st, id);
  }
  off.push(on(win, 'click', ev => {
    const b = ev.target.closest('[data-step]');
    if (b && win.contains(b)) { setState(nextState(win.dataset.state, b.dataset.step === 'grow' ? 1 : -1)); if (win.dataset.state === 'T' && tab) tab.focus(); return; }
    if (win.classList.contains('peek')) setState('W');   // a click on a peek keeps it open (UI-W9)
  }));
  if (tab) {
    const peeking = () => win.classList.contains('peek') && !(opts.held && opts.held()), focusIn = () => win.contains(document.activeElement);
    // a peek stays while focus is in it (WCAG 2.4.3): else focus would fall to the page when the pointer moves off
    const unpeek = () => { clearTimeout(peekT); peekT = setTimeout(() => { if (!win.matches(':hover') && !tab.matches(':hover') && !focusIn()) { win.classList.remove('peek'); paint(); } }, opts.unpeekMs == null ? 400 : opts.unpeekMs); };
    off.push(on(tab, 'click', () => { setState('W'); const f = win.querySelector('.s-bd :is(button,input,select,[tabindex="0"])'); if (f) f.focus({ preventScroll: true }); }));
    off.push(on(tab, 'mouseenter', () => { if (opts.still && opts.still()) return; clearTimeout(peekT); peekT = setTimeout(() => { if (win.dataset.state === 'T') { win.classList.add('peek'); paint(); placePeek(); } }, opts.peekMs == null ? 220 : opts.peekMs); }));
    off.push(on(tab, 'mouseleave', unpeek));
    off.push(on(win, 'mouseleave', () => { if (win.classList.contains('peek')) unpeek(); }));
    off.push(on(win, 'mouseenter', () => clearTimeout(peekT)));
    off.push(on(win, 'focusout', ev => { if (peeking() && !win.contains(ev.relatedTarget)) unpeek(); }));
    // Esc closes a peek without moving the pointer (WCAG 1.4.13). With focus in it or on its tab the key is the peek's alone, and focus goes
    // to the tab; with focus anywhere else, whatever has focus hears Esc first, and a pop-up that is open (opts.popOpen) keeps the key.
    // A number typed but not applied yet is never applied by Esc (QA on #941): the first Esc gives the old one back, by the box's own rule
    // if it has one, and the next Esc closes the peek. If another number came into use while the box had focus (a bridge was
    // opened), Esc gives that one (#947): box.inUse, the text the page would have put in the box; it is cleared when a number is entered.
    let typed = null;   // { box, was }: the box being typed in, and the value Esc gives back
    off.push(on(win, 'beforeinput', ev => { const b = ev.target; if (b.matches('input,textarea') && (!typed || typed.box !== b)) typed = { box: b, was: b.value }; }));
    ['change', 'focusout'].forEach(e => off.push(on(win, e, ev => { typed = null; if (e === 'change') ev.target.inUse = null; })));
    let back = null, kept = false;
    const shut = () => { const had = focusIn(); clearTimeout(peekT); win.classList.remove('peek'); paint(); if (had) tab.focus({ preventScroll: true }); };
    closePeek = () => { if ((opts.held && opts.held()) || focusIn()) return; if (peeking()) shut(); else clearTimeout(peekT); };
    off.push(on(document, 'keydown', ev => {
      back = null; kept = false; if (ev.key !== 'Escape' || ev.isComposing || ev.defaultPrevented || !peeking()) return;
      const a = document.activeElement;
      if (typed && typed.box === a) { if (a.inUse != null) typed.was = a.inUse; if (a.value !== typed.was) { back = typed; typed = null; return; } }
      if (focusIn() || a === tab) { ev.preventDefault(); ev.stopPropagation(); shut(); return; }
      kept = !!(opts.popOpen && opts.popOpen());   // asked now: the pop-up may close before the key comes back up
    }, true));
    off.push(on(document, 'keydown', ev => {
      if (ev.key !== 'Escape' || ev.isComposing || ev.defaultPrevented || !peeking() || kept) return;
      ev.preventDefault();
      if (back) { back.box.value = back.was; back.box.dispatchEvent(new Event('input', { bubbles: true })); back = null; } else shut();
    }));
    // the page or the window changes size under an open peek: place it again, so it still ends inside the stage (UI-W9, UI-W17)
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => { if (peeking()) placePeek(); }); ro.observe(win); if (win.parentElement) ro.observe(win.parentElement); off.push(() => ro.disconnect()); }
  }
  // UI-W20: a window drawn with data-movable moves by its ⋮⋮ grip (UIE-23, TE-B-1628); windows without it never move
  const grip = win.hasAttribute('data-movable') ? win.querySelector('.s-ph .grip') : null;
  if (grip) { const mv = movable(win, grip, opts.move); off.push(mv.destroy); }
  paint();
  return { get state() { return win.dataset.state; }, setState, closePeek: () => closePeek(), destroy() { clearTimeout(peekT); off.forEach(f => f()); } };
}

// The one move behaviour for a window that moves (UI-W20), the PIP's (shell.js) made shared: a pointer drag on the grip moves
// the window, kept whole inside its frame (its offset parent: the stage in the app, a gallery frame in the gallery); a
// double-click on the grip sends it home (its own inline position from before the first move). In memory only: nothing is
// saved. Pointer only: ui-spec has no keyboard move today, so none is made up here.
// opts: { frame() -> the element it stays inside, onMove(pos|null) after each move or the trip home }.
// Returns { home(), destroy() }.
function movable(win, grip, opts) {
  opts = opts || {};
  const off = [], KEYS = ['left', 'top', 'right', 'bottom'];
  let homeAt = null;   // the inline position before the first move
  const frameOf = () => (opts.frame && opts.frame()) || win.offsetParent || win.parentElement;
  function moveTo(x, y) {
    const F = frameOf(), fr = F.getBoundingClientRect();
    const fx = fr.left + F.clientLeft, fy = fr.top + F.clientTop;
    const left = Math.round(Math.max(0, Math.min(F.clientWidth - win.offsetWidth, x - fx)));
    const top = Math.round(Math.max(0, Math.min(F.clientHeight - win.offsetHeight, y - fy)));
    if (!homeAt) homeAt = Object.fromEntries(KEYS.map(k => [k, win.style[k]]));
    Object.assign(win.style, { left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto' });
    if (opts.onMove) opts.onMove({ left, top });
  }
  function home() {
    if (!homeAt) return;
    Object.assign(win.style, homeAt); homeAt = null;
    if (opts.onMove) opts.onMove(null);
  }
  if (!grip.title) grip.title = 'Drag to move the window · double-click: back home';
  off.push(on(grip, 'pointerdown', ev => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const r = win.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    try { grip.setPointerCapture(ev.pointerId); } catch (e) {}
    const mv = e => moveTo(e.clientX - dx, e.clientY - dy);
    const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  }));
  off.push(on(grip, 'dblclick', home));
  return { home, destroy() { off.forEach(f => f()); } };
}

// Toggle and pressed-button behaviour: click flips aria-pressed / aria-checked and .on (ART-S6), then onChange(value, el).
function mountToggle(el, opts) {
  opts = opts || {};
  const a = el.getAttribute('role') === 'switch' ? 'aria-checked' : 'aria-pressed';
  if (!el.hasAttribute(a)) fail('mountToggle needs a toggle or a button with aria-pressed');
  return on(el, 'click', () => { if (el.disabled) return; const v = el.getAttribute(a) !== 'true'; el.setAttribute(a, String(v)); el.classList.toggle('on', v); if (opts.onChange) opts.onChange(v, el); });
}

// Tabs: click or arrows pick a tab (roving tabindex; UI-K7). opts.onSelect(id, tabEl).
function mountTabs(list, opts) {
  opts = opts || {};
  const tabs = () => [...list.querySelectorAll('[role="tab"]')];
  function select(t, focus) {
    tabs().forEach(x => { const s = x === t; x.setAttribute('aria-selected', String(s)); x.classList.toggle('on', s); x.tabIndex = s ? 0 : -1; });
    if (focus) t.focus(); if (opts.onSelect) opts.onSelect(t.dataset.tabId, t);
  }
  const offs = [on(list, 'click', ev => { const t = ev.target.closest('[role="tab"]'); if (t && list.contains(t)) select(t, false); }),
    on(list, 'keydown', ev => {
      const all = tabs(), i = all.indexOf(document.activeElement); if (i < 0) return;
      const j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[ev.key];
      if (j == null) return; ev.preventDefault(); select(all[(j + all.length) % all.length], true);
    })];
  return { select: id => { const t = tabs().find(x => x.dataset.tabId === id); if (t) select(t, false); }, destroy() { offs.forEach(f => f()); } };
}

// Slider: drag a handle or use the keys (arrows = one step, PageUp/PageDown = ten, Home/End = the ends).
// The value stops at a wall (UI-I3) and goes past a course rule, marked (UI-I2). opts.onInput({ end, value, from, to, overRule, atWall }).
function mountSlider(el, opts) {
  opts = opts || {};
  if (el.dataset.look) return mountLook(el, opts);
  const d = el.dataset, spec = { min: +d.min, max: +d.max, step: +d.step || 0,
    wall: { lo: d.wallLo != null ? +d.wallLo : null, hi: d.wallHi != null ? +d.wallHi : null }, rule: { lo: d.ruleLo != null ? +d.ruleLo : null, hi: d.ruleHi != null ? +d.ruleHi : null } };
  const th = e => el.querySelector(`.th[data-end="${e}"]`), band = el.querySelector('.band');
  const get = e => (th(e) ? +th(e).getAttribute('aria-valuenow') : null);
  function set(end, raw) {
    let r = sliderValue(raw, spec); if (!r.ok) return;
    if (end === 'from' && th('to')) r = sliderValue(Math.min(r.value, get('to')), spec);
    if (end === 'to' && th('from')) r = sliderValue(Math.max(r.value, get('from')), spec);
    const t = th(end); t.setAttribute('aria-valuenow', String(r.value)); t.setAttribute('aria-valuetext', String(r.value) + (opts.unit ? ' ' + opts.unit : '')); t.style.left = num(pct(r.value, spec)) + '%';
    if (end === 'val') { if (r.overRule) el.dataset.over = 'rule'; else delete el.dataset.over; if (r.atWall) el.dataset.wall = r.atWall; else delete el.dataset.wall; }
    if (band) { const a = pct(get('from'), spec), b = pct(get('to'), spec); band.style.left = num(a) + '%'; band.style.width = num(b - a) + '%'; }
    if (opts.onInput) opts.onInput({ end, value: r.value, from: get('from'), to: get('to'), overRule: r.overRule, atWall: r.atWall });
  }
  const step = spec.step || (spec.max - spec.min) / 100;
  const offs = [on(el, 'keydown', ev => {
    const t = ev.target.closest('.th'); if (!t) return;
    const v = +t.getAttribute('aria-valuenow'), k = { ArrowRight: v + step, ArrowUp: v + step, ArrowLeft: v - step, ArrowDown: v - step, PageUp: v + 10 * step, PageDown: v - 10 * step, Home: spec.min, End: spec.max }[ev.key];
    if (k == null) return; ev.preventDefault(); set(t.dataset.end, k);
  }), on(el, 'pointerdown', ev => {
    const t = ev.target.closest('.th'); if (!t || ev.button !== 0) return;
    ev.preventDefault(); t.focus(); t.setPointerCapture && t.setPointerCapture(ev.pointerId);
    const box = el.getBoundingClientRect();
    const move = e => set(t.dataset.end, spec.min + (e.clientX - box.left) / box.width * (spec.max - spec.min));
    const up = () => { t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up); };
    t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
  })];
  return { set, get, destroy() { offs.forEach(f => f()); } };
}

// Slider looks A and B (UI-I11): each handle is its own Tab stop. On a range end ← → (↑ ↓) move THAT end one step, PageUp / PageDown
// ten, Home / End to the limits; Shift + ← → move the OTHER end one step. An end never passes the other; on A, when they meet the
// stick closes to its block and the sweep is off. On A's block ← → move the single value; Shift + → pulls the 'to' end out one step,
// Shift + ← the 'from' end (the sweep is on). With the mouse: drag an end; drag A's block apart (the end you drag goes where you drop
// it, the other stays at the single value). A handle stops at a wall either way (UI-I3); past a course rule it goes on, marked (UI-I2).
// opts.onInput({ end: 'val' | 'from' | 'to' | 'open' | 'close', value, from, to, swept, overRule, atWall }).
// Returns { set(end, v), get(end), paint({ value, from, to, swept, wall: { lo, hi }, sstep, count }) (no onInput: the app's own writes), destroy }.
// count ({ run, asked, from, to } or null) is how many values the app's sweep runs of the range, and the range asked; the readout and the
// ends' spoken text say them (UI-I5, UI-I1). The slider's own moves drop it, so an old count never stands beside a new range; without one the readout counts by itself.
const KEY_INK = '#1d2a1e';   // B's value key face (ART-W3)
// the opaque colour under an element: every background stacked under it, see-through ones laid over the next, on white
function groundOf(el) {
  const st = [], win = el.ownerDocument.defaultView;
  for (let e = el.parentElement; e && win; e = e.parentElement) { const c = parseColour(win.getComputedStyle(e).backgroundColor); if (c && c.a > 0) st.push(c); if (c && c.a >= 1) break; }
  const g = st.reverse().reduce((acc, c) => over(c, acc), { r: 255, g: 255, b: 255, a: 1 });
  return `rgb(${Math.round(g.r)},${Math.round(g.g)},${Math.round(g.b)})`;
}
function mountLook(el, opts) {
  // the step is data-inc, not data-step: a window's click handlers read [data-step] as its Shrink / Grow key (shell.js, mountWindow)
  const d = el.dataset, look = d.look, unit = d.unit ? ' ' + d.unit : '';
  const spec = { min: +d.min, max: +d.max, step: +d.inc || 0,
    wall: { lo: d.wallLo != null ? +d.wallLo : null, hi: d.wallHi != null ? +d.wallHi : null }, rule: { lo: d.ruleLo != null ? +d.ruleLo : null, hi: d.ruleHi != null ? +d.ruleHi : null } };
  const q = s => el.querySelector(s), th = e => q(`.th[data-end="${e}"]`);
  const st = { value: +th('val').getAttribute('aria-valuenow'), from: +th('from').getAttribute('aria-valuenow'), to: +th('to').getAttribute('aria-valuenow'), swept: d.swept != null, sstep: +d.sstep || spec.step || 1 };
  const step = spec.step || (spec.max - spec.min) / 100, noSweep = d.nosweep != null;
  const snap = v => sliderValue(v, spec);
  function paintDom() {
    const open = st.swept, ro = readoutText(st.from, st.to, st.sstep, open, st.count);
    const place = (n, v) => { if (n) n.style.left = num(pct(v, spec)) + '%'; };
    const span = n => { if (!n) return; const a = pct(st.from, spec), b = pct(st.to, spec); n.style.left = num(a) + '%'; n.style.width = num(b - a) + '%'; n.hidden = !open; };
    for (const e of ['from', 'to']) { const t = th(e); t.hidden = !open; t.setAttribute('aria-valuenow', String(st[e])); t.setAttribute('aria-valuetext', `${num(st[e])}${unit}, ${ro}`); place(t, st[e]); }
    const v = th('val'); v.hidden = look === 'a' && open; v.setAttribute('aria-valuenow', String(st.value)); place(v, st.value);
    v.setAttribute('aria-valuetext', look === 'a' ? `${num(st.value)}${unit}, one value, not swept` : `${num(st.value)}${unit}`);
    span(q('.band')); span(q('.stick'));
    q('.ro').textContent = ro; fitReadout();
    for (const e of ['from', 'to', 'val']) { const n = q(`.ev[data-for="${e}"]`); if (!n) continue; n.textContent = String(num(st[e === 'val' ? 'value' : e])); place(n, st[e === 'val' ? 'value' : e]); n.hidden = e === 'val' ? open : !open; }
    if (open) d.swept = ''; else delete d.swept;
    // marked at a wall when the value sits on it (UI-I3), and pink past a course rule (UI-I2)
    const r = snap(st.value), w = spec.wall, at = r.atWall || (w.lo != null && st.value <= w.lo ? 'lo' : w.hi != null && st.value >= w.hi ? 'hi' : '');
    if (r.overRule) d.over = 'rule'; else delete d.over; if (at) d.wall = at; else delete d.wall;
    // B's value key keeps its LCD-ink face; on a ground it can't stand out on (under 3:1, as on Blueprint) it gets a 2 px
    // var(--te-strong) rim (ART-C2, WCAG 1.4.11; Graphics + QA MUST on #711). --te-strong is checked at 3:1 on every theme's surface.
    if (look === 'b') { if (contrast(KEY_INK, groundOf(el)) < 3) d.ground = 'dark'; else delete d.ground; }
  }
  // The swept line is never cut (UI-I1). Where a 'K of N values' line is wider than the slider its spaces close up, by 60 % at most, so the
  // words stay apart, and its letters by a hair. A plain count isn't squeezed: near the limit the font's rounding would decide its form.
  // If the line still doesn't fit it takes the range chip's short form, '0→130 · 14' or '0→100 · 6 of 11', and last the count alone; these
  // may close up their letters more. The ends' spoken text keeps the full words.
  function fitReadout() {
    const n = q('.ro'); n.style.wordSpacing = n.style.letterSpacing = '';
    if (!st.swept) return;
    const full = readoutText(st.from, st.to, st.sstep, true, st.count), c = st.count ? countText(st.count) : String(sliderCount(st.from, st.to, st.sstep));
    n.textContent = full; if (!el.clientWidth) return;
    const px = parseFloat(el.ownerDocument.defaultView.getComputedStyle(n).fontSize);
    for (const words of [full, `${rangeText(st.from, st.to, st.count).replace(' → ', '→')} · ${c}`, c]) {
      n.textContent = words; n.style.wordSpacing = n.style.letterSpacing = '';
      const wide = n.scrollWidth, over = wide - el.clientWidth; if (over <= 0) return;
      if (words === full && (!st.count || st.count.run === st.count.asked)) continue;
      const gaps = words.split(' ').length - 1, word = gaps ? Math.min(over / gaps, 0.35 * px, 0.6 * wide / words.length) : 0;
      const rest = over - word * gaps, letter = Math.min(rest / words.length, (words === full ? 0.01 : 0.06) * px);
      if (word > 0) n.style.wordSpacing = `${-word}px`; if (letter > 0) n.style.letterSpacing = `${-letter}px`;
      if (rest - letter * words.length < 0.5) return;
    }
  }
  function emit(end) {
    const r = snap(st.value);
    if (opts.onInput) opts.onInput({ end, value: st.value, from: st.swept ? st.from : null, to: st.swept ? st.to : null, swept: st.swept, overRule: r.overRule, atWall: r.atWall });
  }
  const focusOn = e => { const t = th(e); if (t && !t.hidden && el.ownerDocument.activeElement !== t) t.focus(); };
  function close(v) { st.swept = false; st.value = v; st.from = st.to = v; paintDom(); emit('close'); }
  function open(a, b, focusEnd) { st.count = null; st.swept = true; st.from = a; st.to = b; paintDom(); emit('open'); if (focusEnd) focusOn(focusEnd); }
  // returns true when A closed to its block
  function setEnd(end, raw) {
    const r = snap(raw); if (!r.ok) return false;
    let v = r.value;
    if (end === 'from') v = Math.min(v, st.to); else v = Math.max(v, st.from);
    if (v === st[end]) return false;
    st[end] = v; st.count = null;
    if (look === 'a' && st.from === st.to) { const had = el.contains(el.ownerDocument.activeElement); close(v); if (had) focusOn('val'); return true; }
    paintDom(); emit(end); return false;
  }
  function setVal(raw) { const r = snap(raw); if (!r.ok || r.value === st.value) return; st.value = r.value; if (!st.swept) st.from = st.to = r.value; paintDom(); emit('val'); }
  function pull(dir) {   // A's block: Shift + → pulls 'to' out one step, Shift + ← pulls 'from'
    const v = st.value, w = snap(v + dir * step).value; if (w === v) return;
    if (dir > 0) open(v, w, 'to'); else open(w, v, 'from');
  }
  const offs = [on(el, 'keydown', ev => {
    const t = ev.target.closest && ev.target.closest('.th'); if (!t || !el.contains(t)) return;
    const end = t.dataset.end, arrow = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
    if (ev.shiftKey && arrow) {
      ev.preventDefault();
      if (end === 'from' || end === 'to') { const other = end === 'from' ? 'to' : 'from'; setEnd(other, st[other] + arrow * step); return; }
      if (look === 'a' && !noSweep) { pull(arrow); return; }
      setVal(st.value + arrow * step); return;
    }
    const cur = end === 'val' ? st.value : st[end];
    const k = arrow ? cur + arrow * step : { PageUp: cur + 10 * step, PageDown: cur - 10 * step, Home: spec.min, End: spec.max }[ev.key];
    if (k == null) return; ev.preventDefault();
    if (end === 'val') setVal(k); else setEnd(end, k);
  }), on(el, 'pointerdown', ev => {
    const t = ev.target.closest && ev.target.closest('.th'); if (!t || !el.contains(t) || ev.button !== 0) return;
    ev.preventDefault(); t.focus(); el.setPointerCapture && el.setPointerCapture(ev.pointerId);
    const box = el.getBoundingClientRect(); let cur = t.dataset.end;
    const at = e => spec.min + (e.clientX - box.left) / box.width * (spec.max - spec.min);
    const move = e => {
      const v = snap(at(e)); if (!v.ok) return;
      if (cur === 'val') {
        if (look === 'a' && !noSweep) { if (v.value > st.value) { open(st.value, v.value, 'to'); cur = 'to'; } else if (v.value < st.value) { open(v.value, st.value, 'from'); cur = 'from'; } }
        else setVal(v.value);
        return;
      }
      if (setEnd(cur, v.value)) cur = 'val';
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  })];
  function wallZones(w) {
    el.querySelectorAll('.zone.wall').forEach(n => n.remove());
    spec.wall = { lo: w && w.lo != null && w.lo > spec.min ? +w.lo : null, hi: w && w.hi != null && w.hi < spec.max ? +w.hi : null };
    const trk = q('.trk'); let at = trk;
    for (const [side, a, b] of [['lo', spec.min, spec.wall.lo], ['hi', spec.wall.hi, spec.max]]) {
      if (side === 'lo' ? spec.wall.lo == null : spec.wall.hi == null) continue;
      const z = el.ownerDocument.createElement('span'); z.className = 'zone wall'; z.dataset.side = side; z.setAttribute('aria-hidden', 'true');
      z.style.left = num(pct(a, spec)) + '%'; z.style.width = num(pct(b, spec) - pct(a, spec)) + '%'; at.after(z); at = z;
    }
    if (spec.wall.lo != null) d.wallLo = spec.wall.lo; else delete d.wallLo; if (spec.wall.hi != null) d.wallHi = spec.wall.hi; else delete d.wallHi;
  }
  function paint(o) {
    o = o || {};
    if ('wall' in o) wallZones(o.wall);
    if (o.sstep > 0) { st.sstep = +o.sstep; d.sstep = String(num(o.sstep)); }
    if (o.value != null && isFinite(+o.value)) st.value = snap(o.value).value;
    if (o.swept != null) st.swept = !!o.swept;
    if ('count' in o) st.count = o.count || null;
    if (st.swept && o.from != null && o.to != null) { st.from = snap(Math.min(o.from, o.to)).value; st.to = snap(Math.max(o.from, o.to)).value; }
    if (!st.swept) st.from = st.to = st.value;
    // while the app sweeps, the look stays open, also when both ends land on one spot (the whole range past a wall): 'not swept' is for ⇄ off (UI-I1)
    // two ends on one spot at the slider's upper limit: only 'from' can move from there, so it lies on top for the mouse
    th('from').style.zIndex = st.swept && st.from === st.to && st.to >= snap(spec.max).value ? '1' : '';
    paintDom();
  }
  paintDom();
  // a slider painted while its group is closed has no width to fit to: fit it when it gets one
  const sized = new el.ownerDocument.defaultView.ResizeObserver(fitReadout); sized.observe(el); offs.push(() => sized.disconnect());
  return { set: (end, v) => (end === 'val' ? setVal(v) : setEnd(end, v)), get: e => (e === 'val' ? st.value : e === 'swept' ? st.swept : st.swept ? st[e] : null), paint, destroy() { offs.forEach(f => f()); } };
}

// A table's grid keys and pointer (APG Grid; ui-spec 1.5.7 UI-S6, UI-H4, UI-K7). ONE Tab stop: the last focused cell.
//   ↑ ↓ rows, ← → cells, Home / End first / last cell of the row, Ctrl+Home / Ctrl+End first / last row, PageUp / PageDown 10 rows.
//   The row holding focus, or under the pointer, is lit and reported: onHover(key); leaving the table reports onHover(null).
//   Enter, Space or a click picks the row (aria-selected) and reports onPick(key); it stays picked (UI-H4).
//   The sort header's button reports onSort(key) (the caller draws the table again). Sideways scrolling follows focus.
// Returns { light(key), picked, focusKey(key, { col, focus }), destroy() }: light(key) picks a row from outside (a member clicked on the bridge).
function mountTable(tbl, opts) {
  opts = opts || {};
  const doc = tbl.ownerDocument;
  const rows = () => [...tbl.querySelectorAll('tbody tr[data-key]')];
  const cellsOf = tr => [...tr.children];
  let picked = (tbl.querySelector('tbody tr[aria-selected="true"]') || {}).dataset;
  picked = picked ? picked.key : null;
  const mark = key => rows().forEach(r => r.classList.toggle('lit', r.dataset.key === key));
  const pick = key => { picked = key; rows().forEach(r => { if (r.dataset.key === key) r.setAttribute('aria-selected', 'true'); else r.removeAttribute('aria-selected'); }); if (opts.onPick) opts.onPick(key); };
  const hover = key => { mark(key); if (opts.onHover) opts.onHover(key); };
  // a body cell (it lights and picks) or a header cell (it only takes focus; the sort header's button takes it instead)
  const cellOf = el => { const c = el && el.closest && el.closest('tbody td, tbody th'); return c && tbl.contains(c) && c.parentElement.dataset.key != null ? c : null; };
  const navOf = el => { const c = el && el.closest && el.closest('td, th'); return c && tbl.contains(c) && (c.parentElement.dataset.key != null || c.closest('thead')) ? c : null; };
  const navRows = () => [tbl.querySelector('thead tr'), ...rows()].filter(Boolean);
  const stop = () => tbl.querySelectorAll('[tabindex="0"]');
  // the controls inside an editing cell: out of the Tab order until the cell is entered
  const FOC = 'button,input,select,textarea,a[href],[tabindex]';
  const widgets = c => [...c.querySelectorAll(FOC)].filter(x => x !== c && !x.disabled && !x.hidden);
  const calm = () => tbl.querySelectorAll('tbody td[data-edit], tbody th[data-edit]').forEach(c => widgets(c).forEach(x => { x.tabIndex = -1; }));
  let editing = null;   // the 'cell' being edited, or null
  // i counts every control in the cell, live or not, so after a redraw focus goes back to the same control; if that one is
  // now disabled (+ at 4 sticks), the nearest live one before it, else after it
  const allW = c => [...c.querySelectorAll(FOC)].filter(x => x !== c);
  const live = x => !x.disabled && !x.hidden;
  const enter = (c, i) => {
    const ws = widgets(c), all = allW(c); if (!ws.length) return false;
    editing = c; c.dataset.editing = ''; ws.forEach(x => { x.tabIndex = 0; });
    let k = Math.max(0, Math.min(all.length - 1, i | 0)), t = null;
    for (let d = 0; d < all.length && !t; d++) t = [all[k - d], all[k + d]].find(x => x && live(x)) || null;
    (t || ws[0]).focus(); return true;
  };
  const leave = (focusCell) => {
    const c = editing; if (!c) return; editing = null; delete c.dataset.editing;
    widgets(c).forEach(x => { x.tabIndex = -1; });
    if (focusCell && c.isConnected) { stop().forEach(x => { if (x !== c) x.tabIndex = -1; }); c.tabIndex = 0; c.focus(); }
  };
  const go = c => {
    if (!c) return;
    if (editing && editing !== c) leave(false);
    const w = c.dataset.edit === 'widget' ? widgets(c)[0] : null;
    const t = c.querySelector('button.te-sort') || w || c;
    stop().forEach(x => { if (x !== t) x.tabIndex = -1; });
    t.tabIndex = 0; t.focus(); if (c.scrollIntoView) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  tbl.querySelectorAll('thead th').forEach(th => { if (!th.querySelector('button.te-sort')) th.tabIndex = -1; });
  calm();
  const offs = [
    on(tbl, 'mouseover', ev => { const c = cellOf(ev.target); if (c) hover(c.parentElement.dataset.key); }),
    on(tbl, 'mouseleave', () => { if (!tbl.contains(doc.activeElement)) hover(null); }),
    on(tbl, 'click', ev => {
      const s = ev.target.closest && ev.target.closest('button.te-sort');
      if (s && tbl.contains(s)) { if (opts.onSort) opts.onSort(s.dataset.sort); return; }
      const c = cellOf(ev.target); if (!c || ev.target.closest('a,input')) return;
      const w = c.dataset.edit && ev.target.closest(FOC);
      if (w && w !== c) {   // a click on − / + (or the toggle) works directly; the Tab stop moves to its cell
        stop().forEach(x => { x.tabIndex = -1; }); if (c.dataset.edit === 'widget') w.tabIndex = 0; else c.tabIndex = 0;
        pick(c.parentElement.dataset.key); return;
      }
      go(c); pick(c.parentElement.dataset.key);
    }),
    on(tbl, 'focusin', ev => { const c = cellOf(ev.target); hover(c ? c.parentElement.dataset.key : null); }),
    on(tbl, 'focusout', ev => {
      if (editing && !editing.contains(ev.relatedTarget)) leave(false);   // focus left the cell being edited: it stops editing
      if (!tbl.contains(ev.relatedTarget)) hover(null);
    }),
    on(tbl, 'keydown', ev => {
      const c = navOf(doc.activeElement); if (!c) return;
      const body = cellOf(c);
      // inside a cell being edited: Esc, Enter or F2 leave it; Tab stays inside; every other key is the caller's
      if (editing && editing === c && doc.activeElement !== c) {
        if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === 'F2') { ev.preventDefault(); ev.stopPropagation(); leave(true); return; }
        if (ev.key === 'Tab') {
          ev.preventDefault(); const ws = widgets(c), i = ws.indexOf(doc.activeElement);
          ws[(i + (ev.shiftKey ? -1 : 1) + ws.length) % ws.length].focus(); return;
        }
        if (opts.onCellKey && opts.onCellKey({ key: ev.key, shift: ev.shiftKey, row: c.parentElement.dataset.key, col: cellsOf(c.parentElement).indexOf(c), target: doc.activeElement }) === true) ev.preventDefault();
        return;
      }
      // a cell that holds controls: Enter or F2 enters it (APG grid editing)
      if (body && c.dataset.edit === 'cell' && doc.activeElement === c && (ev.key === 'Enter' || ev.key === 'F2')) { ev.preventDefault(); enter(c, 0); return; }
      // a single widget in the grid: Enter and Space are its own (a button presses); the arrows still move the grid
      if (body && c.dataset.edit === 'widget' && doc.activeElement !== c && (ev.key === 'Enter' || ev.key === ' ')) return;
      if (body && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); pick(c.parentElement.dataset.key); return; }
      const all = navRows(), r = all.indexOf(c.parentElement), ci = cellsOf(c.parentElement).indexOf(c);
      const ctl = ev.ctrlKey || ev.metaKey, last = all.length - 1, cl = cellsOf(c.parentElement).length - 1;
      const first = all.length > 1 ? 1 : 0;   // Ctrl+Home goes to the first data row (APG), ↑ from it reaches the header row
      const to = {
        ArrowDown: [r + 1, ci], ArrowUp: [r - 1, ci], ArrowRight: [r, ci + 1], ArrowLeft: [r, ci - 1],
        Home: ctl ? [first, 0] : [r, 0], End: ctl ? [last, cl] : [r, cl], PageDown: [r + 10, ci], PageUp: [Math.max(first, r - 10), ci],
      }[ev.key];
      if (!to) return; ev.preventDefault();
      const tr = all[Math.max(0, Math.min(last, to[0]))], cs = cellsOf(tr);
      go(cs[Math.max(0, Math.min(cs.length - 1, to[1]))]);
    }),
  ];
  return {
    light(key) { pick(key == null ? null : String(key)); },
    // moves the Tab stop (and focus, if the table has it) to a row's first cell, e.g. after the caller draws the table again
    // focusKey(key, { col, focus }): put the Tab stop on that row's cell col (default 0). With focus: true it also moves focus
    // there, for a caller that has just drawn the table again while a cell had focus (the old cell is gone, so focus would
    // fall to the page; Chaos Tester TE-B-462). A row that no longer exists falls back to the first row, so focus stays here.
    focusKey(key, o) {
      o = o || {};
      const all = rows(), tr = all.find(x => x.dataset.key === String(key)) || (o.focus ? all[0] : null); if (!tr) return;
      const cs = cellsOf(tr), c = cs[Math.max(0, Math.min(cs.length - 1, o.col | 0))];
      if (o.focus || tbl.contains(doc.activeElement)) { go(c); if (o.edit != null && c.dataset.edit === 'cell') enter(c, o.edit); }
      else { stop().forEach(x => { x.tabIndex = -1; }); c.tabIndex = 0; }
    },
    // the cell being edited, so a caller that draws the table again can put the person back: focusKey(key, { col, focus: true, edit })
    get editing() { if (!editing || !editing.isConnected) return null; const tr = editing.parentElement; return { key: tr.dataset.key, col: cellsOf(tr).indexOf(editing), edit: Math.max(0, allW(editing).indexOf(doc.activeElement)) }; },
    get picked() { return picked; },
    destroy() { offs.forEach(f => f()); },
  };
}

// Pop-ups (UI-W8): a pointer-down outside the open pop-up closes it and does nothing else; Esc closes the top-most
// one and returns focus to its opener. One manager per document; open(pop, opener) / close(pop).
function popups(doc) {
  doc = doc || document;
  const stack = [];
  function close(pop) { const i = stack.findIndex(x => x.pop === pop); if (i < 0) return; const [x] = stack.splice(i, 1); pop.hidden = true; if (x.opener) x.opener.setAttribute('aria-expanded', 'false'); return x; }
  function open(pop, opener) { if (stack.some(x => x.pop === pop)) return; pop.hidden = false; stack.push({ pop, opener }); if (opener) opener.setAttribute('aria-expanded', 'true'); }
  const down = ev => {
    if (!stack.length) return; const top = stack[stack.length - 1];
    if (top.pop.contains(ev.target) || (top.opener && top.opener.contains(ev.target))) return;
    ev.preventDefault(); ev.stopPropagation(); close(top.pop);
    // the click that follows this pointer-down must do nothing either (UI-W8)
    const eat = e => { e.preventDefault(); e.stopPropagation(); }; doc.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => doc.removeEventListener('click', eat, { capture: true }), 400);
  };
  const key = ev => { if (ev.key !== 'Escape' || !stack.length) return; ev.preventDefault(); ev.stopPropagation(); const x = close(stack[stack.length - 1].pop); if (x && x.opener) x.opener.focus(); };
  doc.addEventListener('pointerdown', down, true); doc.addEventListener('keydown', key, true);
  return { open, close, get open_count() { return stack.length; }, destroy() { doc.removeEventListener('pointerdown', down, true); doc.removeEventListener('keydown', key, true); } };
}

const api = { VERSION, TOKENS, WIREFRAME, STATES, tokenCSS, parseColour, contrast, contrastPairs, escH, tableHTML, mountTable,
  buttonHTML, toggleHTML, tabsHTML, windowHTML, edgeTabHTML, nextState, sliderValue, sliderHTML, sliderCount, SLIDER_LOOKS: LOOKS, resultsHTML,
  CSS, install, mountWindow, movable, mountToggle, mountTabs, mountSlider, popups };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussPieces = api;
})(typeof window !== 'undefined' ? window : globalThis);
