// ===== Truss pictures: the page side of a theme's packed pictures (UI-T4, ART-H1 to H5; step 8b-2, #215, RMA-61) =====
// tools/themepack.py packs each built-in theme's pictures/*.svg and pictures.css into THEME_PACK.pictures[<css path>]
// as text (the themes that share one css share one entry), and REFUSES (never cleans) any SVG that is not on its allow list
// (ART-H6). This module only reads that packed text, and checks it again (markupOk) before handing any of it on:
//   use(themeId, pics)  keep the active theme's pictures ({} for Wireframe, OG, a shared theme file or a theme without
//                       pictures, UI-T3), and set window.TrussDrawPics = { books, woodpile: { viewBox, inner } } from its
//                       books.svg and woodpile.svg (ART-H5), or delete it when the theme has neither. The shell's theme
//                       change repaints the drawing right after (app/30-drawing.js reads TrussDrawPics when it draws).
//   svg(id)             the packed SVG text of ART-H1 picture id, or null (none, or it fails markupOk), so the caller
//                       draws its built-in look.
//   css()               the active theme's packed pictures.css, or ''.
//   light(svgEl, key) / unlight(svgEl)   class 'lit' on every g[data-in~=key] (ART-H2).
//   books(svgEl, n)     show book1 ... bookN; for more books than the picture has, copies of the last book group at
//                       translate(2·k, −9·k), k = 1, 2, ... (ART-H3). Its name follows the count: the theme's own
//                       label (kept in data-label-src) with 'two books' swapped for 'no books', 'one book', ... '6 books';
//                       a label without 'two books' is left as it is (TE-B-1915, WCAG 1.1.1).
//   tilt(svgEl, deg)    ART-H4's shear: right/left trusses by style.transform (transform-box fill-box, origin from
//                       data-lean-origin), the bracing ('in') by the SVG transform attribute. Never a rotation.
// It never inserts a picture (step 8a does), never puts anything but packed text into the DOM, and never changes a place,
// size or word (UI-T2). No app state; Node tests load it directly; build.py inlines it with the other modules.
(function (root) {
'use strict';

// ART-H1: the category pictures and the top-chord note
const IDS = Object.freeze(['shape', 'geo', 'sup', 'load', 'sticks', 'mat', 'rules', 'd3', 'topchord-note']);
// ART-H5: the drawing's pictures
const DRAW = Object.freeze(['books', 'woodpile']);
// the same viewBox test app/30-drawing.js applies before it draws a TrussDrawPics entry
const VIEWBOX_OK = /^[\d. -]{1,40}$/;
const MAX_BOOKS = 40;       // a stack the page can still draw; more is clamped

let active = {};            // { <picture id>: svg text, css: text } of the active theme

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// A second net on the page side (SEC-013 (fix in themepack.py) is the first): the packer's allow list of elements, read again
// from the packed text. markupOk(text) is false for any other tag name, a <!...> or <?...>, a character reference, an event
// or style attribute, or an href that is not a '#id' reference, so such text is never handed on.
const ELEMENTS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc',
  'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'use']);
function markupOk(text) {
  if (typeof text !== 'string' || /<[!?]|&#/.test(text)) return false;
  for (const m of text.matchAll(/<\/?\s*([^\s/>]*)/g)) if (!ELEMENTS.has(m[1])) return false;
  if (/[\s/"']on[a-z]+\s*=/i.test(text) || /[\s/"']style\s*=/i.test(text)) return false;
  for (const m of text.matchAll(/href\s*=\s*["']?([^"'\s>]*)/gi)) if (!/^#[A-Za-z][\w.-]*$/.test(m[1])) return false;
  return scopeOk(text);
}

// SEC-015 (fix in themepack.py and pictures.js): the packer's rule again on the page side. Every id starts 'tp-', every
// class word is on PIC_CLASSES or starts 'tp-', and every '#id' (href, url(#id), an aria id list) names an id defined in
// the same text.
const PIC_ID = /^tp-[A-Za-z0-9_.-]+$/;
const PIC_CLASSES = new Set(['te-catpic', 'te-drawpic', 'te-notepic', 'hl', 'hand', 'lit']);
const attrValues = (text, name) => Array.from(text.matchAll(new RegExp(`(?:^|[\\s"'/:])(?:${name})\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'gi')),
  m => (m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]));
function scopeOk(text) {
  const ids = new Set();
  for (const v of attrValues(text, 'id')) { if (!PIC_ID.test(v)) return false; ids.add(v); }
  for (const v of attrValues(text, 'class')) for (const w of v.split(/\s+/).filter(Boolean)) if (!PIC_CLASSES.has(w) && !PIC_ID.test(w)) return false;
  const refs = [];
  for (const m of text.matchAll(/href\s*=\s*["']?#([^"'\s>]*)/gi)) refs.push(m[1]);
  for (const m of text.matchAll(/url\(\s*["']?\s*([^"')\s]*)/gi)) { if (m[1][0] !== '#') return false; refs.push(m[1].slice(1)); }
  for (const v of attrValues(text, 'aria-(?:labelledby|describedby|controls|owns|flowto|activedescendant|details|errormessage)')) refs.push(...v.split(/\s+/).filter(Boolean));
  return refs.every(r => ids.has(r));
}

// The packed text of one picture as { viewBox, inner }, or null: the root <svg ...> must carry a viewBox that passes
// VIEWBOX_OK, inner is everything between that tag and the closing </svg> at the very end, and inner may hold no <svg
// or </svg of its own (so nothing can close the drawing's te-drawpic early) and must pass markupOk.
function drawPic(text) {
  if (typeof text !== 'string' || !markupOk(text)) return null;
  const open = /^\s*<svg\b([^>]*)>/.exec(text);
  const close = /<\/svg\s*>\s*$/.exec(text);
  if (!open || !close || close.index < open[0].length) return null;
  const inner = text.slice(open[0].length, close.index);
  if (/<\/?\s*svg/i.test(inner)) return null;
  const vb = /\sviewBox\s*=\s*("([^"]*)"|'([^']*)')/.exec(open[1]);
  const viewBox = vb ? (vb[2] !== undefined ? vb[2] : vb[3]).trim() : '';
  if (!VIEWBOX_OK.test(viewBox)) return null;
  return { viewBox, inner };
}

function use(themeId, pics) {
  active = {};
  if (themeId !== 'wireframe' && themeId !== 'og' && themeId !== 'file' && pics && typeof pics === 'object' && !Array.isArray(pics))
    for (const k of Object.keys(pics)) if (typeof pics[k] === 'string') active[k] = pics[k];
  const dp = {};
  for (const name of DRAW) { const p = own(active, name) ? drawPic(active[name]) : null; if (p) dp[name] = p; }
  if (Object.keys(dp).length) root.TrussDrawPics = dp; else delete root.TrussDrawPics;
  return Object.keys(active);
}

const svg = id => (IDS.includes(id) && own(active, id) && markupOk(active[id]) ? active[id] : null);
const css = () => (own(active, 'css') ? active.css : '');

// ---------- helpers for the cards (step 8a puts the picture in; these only change classes and transforms) ----------
const groups = el => (el && typeof el.querySelectorAll === 'function' ? Array.from(el.querySelectorAll('g[data-in]')) : []);
const keysOf = g => String(g.getAttribute('data-in') || '').split(/\s+/).filter(Boolean);

function light(svgEl, key) {
  unlight(svgEl);
  if (typeof key !== 'string' || !key) return 0;
  let n = 0;
  for (const g of groups(svgEl)) if (keysOf(g).includes(key)) { g.classList.add('lit'); n++; }
  return n;
}
function unlight(svgEl) {
  if (!svgEl || typeof svgEl.querySelectorAll !== 'function') return;
  for (const g of Array.from(svgEl.querySelectorAll('g.lit'))) g.classList.remove('lit');
}

// TE-B-1915: the Load picture's name says how many books it shows (the theme's words, only 'two books' swapped).
const BOOK_WORDS = Object.freeze(['no books', 'one book', 'two books', 'three books', 'four books']);
const bookWords = n => (n < BOOK_WORDS.length ? BOOK_WORDS[n] : `${n} books`);
function nameBooks(svgEl, n) {
  const src = svgEl.hasAttribute('data-label-src') ? svgEl.getAttribute('data-label-src') : svgEl.getAttribute('aria-label');
  if (typeof src !== 'string' || !/\btwo books\b/.test(src)) return;
  svgEl.setAttribute('data-label-src', src);
  svgEl.setAttribute('aria-label', src.replace(/\btwo books\b/, bookWords(n)));
}

// ART-H3: the picture's own book groups are book1, book2, ... (by data-in key); copies carry data-book-copy.
function books(svgEl, n) {
  if (!svgEl || typeof svgEl.querySelectorAll !== 'function') return 0;
  n = Math.max(0, Math.min(MAX_BOOKS, Math.floor(Number(n)) || 0));
  for (const c of Array.from(svgEl.querySelectorAll('[data-book-copy]'))) c.parentNode.removeChild(c);
  const mine = [];
  for (const g of groups(svgEl)) { const m = keysOf(g).map(k => /^book(\d+)$/.exec(k)).find(Boolean); if (m) mine.push({ i: Number(m[1]), g }); }
  mine.sort((a, b) => a.i - b.i);
  if (!mine.length) return 0;
  nameBooks(svgEl, n);
  mine.forEach(({ g }, j) => { if (j < n) g.removeAttribute('display'); else g.setAttribute('display', 'none'); });
  const last = mine[mine.length - 1].g;
  let after = last;
  for (let k = 1; k <= n - mine.length; k++) {
    const c = last.cloneNode(true);
    c.setAttribute('data-book-copy', String(k));
    c.setAttribute('transform', `translate(${2 * k}, ${-9 * k})`);
    c.removeAttribute('display');
    last.parentNode.insertBefore(c, after.nextSibling);
    after = c;
  }
  return n;
}

// ART-H4 as numbers: the 6 matrix entries [a, b, c, d, e, f] for one lean group, or null when its data is bad.
//   right: matrix(1, 0, −s·T, 1 + k·T, 0, 0)   left: matrix(1, 0, s·T, 1 − k·T, 0, 0)    with data-lean-shear = "s k"
//   in:    matrix(1, 0, a·T, 1 − b·T, −c·T, d·T)                                         with data-lean-matrix = "a b c d"
const nums = (s, n) => { const v = String(s == null ? '' : s).trim().split(/[\s,]+/).map(Number); return v.length === n && v.every(Number.isFinite) ? v : null; };
const z = x => (x === 0 ? 0 : x);   // no -0 in the strings
function leanMatrix(kind, data, deg) {
  const T = Math.tan((Number(deg) || 0) * Math.PI / 180);
  if (kind === 'right' || kind === 'left') {
    const v = nums(data, 2); if (!v) return null;
    const [s, k] = v, sg = kind === 'right' ? -1 : 1;
    return [1, 0, z(sg * s * T), 1 - sg * k * T, 0, 0];
  }
  if (kind === 'in') {
    const v = nums(data, 4); if (!v) return null;
    const [a, b, c, d] = v;
    return [1, 0, z(a * T), 1 - b * T, z(-c * T), z(d * T)];
  }
  return null;
}
const mstr = m => `matrix(${m.join(', ')})`;
function tilt(svgEl, deg) {
  if (!svgEl || typeof svgEl.querySelectorAll !== 'function') return 0;
  let n = 0;
  for (const g of Array.from(svgEl.querySelectorAll('[data-lean]'))) {
    const kind = g.getAttribute('data-lean');
    if (kind === 'in') {
      const m = leanMatrix('in', g.getAttribute('data-lean-matrix'), deg); if (!m) continue;
      g.setAttribute('transform', mstr(m)); n++;
    } else if (kind === 'right' || kind === 'left') {
      const m = leanMatrix(kind, g.getAttribute('data-lean-shear'), deg); if (!m) continue;
      const origin = g.getAttribute('data-lean-origin');
      g.style.transformBox = 'fill-box';
      g.style.transformOrigin = origin && /^[a-z0-9.% -]{1,40}$/i.test(origin) ? origin : 'center bottom';
      g.style.transform = mstr(m); n++;
    }
  }
  return n;
}

const api = { IDS, DRAW, use, svg, css, drawPic, markupOk, scopeOk, light, unlight, books, leanMatrix, tilt };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussPictures = api;
})(typeof window !== 'undefined' ? window : globalThis);
