// ===== TOY SEARCH (RMA-82, board TE-B-1935; Brian D57, D58.0 a, rule 3i): the smallest in-app search Brian can try =====
// A THROWAWAY TOY, not the feature. It lets Brian judge whether the full search (5 to 8 builder days, TE-B-1889) is worth building.
// It does nothing at all unless the page URL has ?toy=search: no element, no listener, no state. With the flag, after load, a small
// fixed box at the bottom left ('Search (toy)') with a search field and a list of results. Typing matches case-insensitive word
// starts against the hand-written TARGETS table below. Choosing a result (click, or Enter on the field or a result) goes to the
// target's place (__shell.go), clicks its open selector if that isn't open yet (a tab or ☰), opens any closed <details> around the
// control by its own summary, scrolls the control into view, focuses it if it can take focus, and rings it: a 3 px outline in
// var(--te-focus) for 3 s, as an inline style it removes again (no CSS file). Esc clears the ring. A target whose ring or open
// selector isn't on the page is left out of the results, never an error.
// NOT IN THE TOY: no search engine, no build-time index, no synonyms file, no strings.js words, no animation, no saved state,
// nothing in ☰. It reads no file, makes no request and writes no storage. Typing and showing results change nothing in the app;
// choosing a result does only what the user's own clicks would (go to a place, click a tab or ☰, open a section).
(function (root) {
'use strict';

// { words, say, go, open, ring }: words are matched by word starts; say is what the result reads; go is 'truss', 'analysis' or
// null (stay where you are, for ☰ items); open is a selector clicked first unless it's already open/selected; ring is the control.
const TARGETS = Object.freeze([
  { words: ['run a sweep', 'sweep', 'search designs', 'start'], say: 'Run a sweep', go: 'truss', open: null, ring: '#runSweep' },
  { words: ['height', 'change the height', 'taller', 'shorter', 'h'], say: 'Change the height', go: 'truss', open: null, ring: '#height' },
  { words: ['panels', 'number of panels', 'bays'], say: 'Panels across the span', go: 'truss', open: null, ring: '#panels' },
  { words: ['arch the top', 'arch', 'curve', 'top chord', 'parabola', 'shape'], say: 'Arch the top chord', go: 'truss', open: null, ring: '#topShape' },
  { words: ['book mass', 'books', 'load', 'weight', 'kg'], say: 'Book mass (the load)', go: 'truss', open: null, ring: '#mBook1' },
  { words: ['factor of safety', 'safety', 'fos', 'fs'], say: 'Factor of safety', go: 'truss', open: null, ring: '#FS' },
  { words: ['members table', 'members', 'forces', 'table'], say: 'Members table', go: 'analysis', open: '#trackTabs [data-t="mem"]', ring: '#trackTabs [data-t="mem"]' },
  { words: ['trade-off chart', 'trade off', 'chart', 'scatter', 'wood vs capacity', 'graph'], say: 'Trade-off chart', go: 'analysis', open: '#trackTabs [data-t="trade"]', ring: '#trackTabs [data-t="trade"]' },
  { words: ['3d view', '3d', 'three d', 'both trusses'], say: 'See the bridge in 3D', go: 'truss', open: null, ring: '#shellNav [data-sw="t:3"]' },
  { words: ['save a bridge', 'open a bridge', 'save', 'open', 'file', 'load a bridge'], say: 'Save or open a bridge file', go: null, open: '#dockBtn', ring: '#dockMenu [data-click="saveBridge"]' },
  { words: ['theme', 'look', 'colours', 'colors', 'dark'], say: 'Change the theme', go: null, open: '#dockBtn', ring: '#themeSel' },
  { words: ['report a bug', 'bug', 'problem', 'broken'], say: 'Report a bug', go: null, open: '#dockBtn', ring: '#reportBugBtn' },
]);

const RING_MS = 3000;
const flagged = () => { try { return new URLSearchParams(root.location.search).get('toy') === 'search'; } catch (e) { return false; } };
const toks = s => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// the targets whose every query word starts a word of the target; only targets whose selectors are on the page
function match(q, doc) {
  const qs = toks(q); if (!qs.length) return [];
  return TARGETS.filter(t => {
    if (doc && (!doc.querySelector(t.ring) || (t.open && !doc.querySelector(t.open)))) return false;
    const ws = toks(t.words.join(' ') + ' ' + t.say);
    return qs.every(w => ws.some(x => x.startsWith(w)));
  });
}

let ringed = null, ringTimer = 0;
function clearRing() {
  clearTimeout(ringTimer); ringTimer = 0;
  if (!ringed) return;
  const { el, outline, offset } = ringed; ringed = null;
  el.style.outline = outline; el.style.outlineOffset = offset;
  const box = root.document.getElementById('toySearch'); if (box) box.style.left = '12px';
}
// the box sits at the bottom left; when the control it rings is under it (the bottom of ☰), the box steps right of it until the ring goes
function stepAside(el) {
  const box = root.document.getElementById('toySearch'); if (!box) return;
  const a = box.getBoundingClientRect(), c = el.getBoundingClientRect();
  if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) box.style.left = Math.round(c.right + 12) + 'px';
}
function ring(el) {
  clearRing();
  ringed = { el, outline: el.style.outline, offset: el.style.outlineOffset };
  el.style.outline = '3px solid var(--te-focus, #8a5a2b)'; el.style.outlineOffset = '2px';
  ringTimer = setTimeout(clearRing, RING_MS);
}
function choose(t) {
  const doc = root.document;
  if (t.go && root.__shell && root.__shell.state && root.__shell.state.place !== t.go) root.__shell.go(t.go);
  if (t.open) {
    const o = doc.querySelector(t.open);
    if (o && o.getAttribute('aria-expanded') !== 'true' && o.getAttribute('aria-selected') !== 'true') o.click();
  }
  const el = doc.querySelector(t.ring); if (!el) return null;
  // a closed section around the control: open it by its own summary, the way a click would
  for (let d = el.parentElement && el.parentElement.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) {
    const s = d.querySelector(':scope > summary'); if (s) s.click(); else d.open = true;
  }
  el.scrollIntoView({ block: 'center', inline: 'nearest' });
  if (typeof el.focus === 'function') el.focus({ preventScroll: true });
  ring(el); stepAside(el);
  return el;
}

function mount() {
  const doc = root.document;
  if (doc.getElementById('toySearch')) return;
  const box = doc.createElement('div'); box.id = 'toySearch';
  box.setAttribute('style', 'position:fixed;left:12px;bottom:12px;z-index:2147483000;width:250px;padding:8px;background:#fff;color:#1d232a;'
    + 'border:1px solid #7f8893;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.2);font:14px/1.3 system-ui,sans-serif;display:flex;flex-direction:column;gap:6px');
  box.innerHTML = '<label for="toySearchIn" style="font-weight:600">Search (toy)</label>';
  const inp = doc.createElement('input'); inp.type = 'search'; inp.id = 'toySearchIn'; inp.autocomplete = 'off';
  inp.setAttribute('style', 'width:100%;box-sizing:border-box;padding:4px 6px;font:inherit');
  const list = doc.createElement('ul'); list.id = 'toySearchList'; list.setAttribute('style', 'list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px');
  // the label, the field, the results under it (the box keeps to the bottom edge, so it grows upward as results come)
  box.appendChild(inp); box.appendChild(list);
  let hits = [];
  const paint = () => {
    hits = match(inp.value, doc);
    list.innerHTML = '';
    hits.forEach((t, i) => {
      const li = doc.createElement('li'), b = doc.createElement('button'); b.type = 'button'; b.textContent = t.say; b.dataset.i = i;
      b.setAttribute('style', 'width:100%;text-align:left;padding:3px 6px;font:inherit;background:#f2f4f6;color:inherit;border:1px solid #d5dae0;border-radius:4px;cursor:pointer');
      li.appendChild(b); list.appendChild(li);
    });
  };
  inp.addEventListener('input', paint);
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter' && hits.length) { ev.preventDefault(); choose(hits[0]); } });
  // after the click has finished its way through the page, so a click outside ☰ (which closes it) can't close what choose() opens
  list.addEventListener('click', ev => { const b = ev.target.closest('button[data-i]'), t = b && hits[+b.dataset.i]; if (t) setTimeout(() => choose(t), 0); });
  doc.addEventListener('keydown', ev => { if (ev.key === 'Escape') clearRing(); });
  doc.body.appendChild(box);
}

root.TrussToySearch = Object.freeze({
  get on() { return flagged(); },
  targets: TARGETS,
  match: q => match(q, null),
  choose: say => { const t = TARGETS.find(x => x.say === say); return t ? choose(t) : null; },
  clearRing,
});
if (flagged()) {
  if (root.document.readyState === 'complete') mount(); else root.addEventListener('load', mount, { once: true });
}
})(typeof window !== 'undefined' ? window : globalThis);
