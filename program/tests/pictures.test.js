// The page side of a theme's packed pictures (UI-T4, ART-H1 to H5; RMA-61, #215): src/pictures.js with a small fixture pack.
//   node --test tests/pictures.test.js
// No DOM in Node, so the card helpers run on a tiny fake element tree (only what pictures.js calls).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const P = require(path.join(__dirname, '..', 'src', 'pictures.js'));

// ---------- a tiny element tree: attributes, classList, style, children, querySelectorAll for the selectors pictures.js uses ----------
class El {
  constructor(tag, attrs = {}, kids = []) {
    this.tag = tag; this.attrs = Object.assign({}, attrs); this.style = {}; this.children = []; this.parentNode = null;
    const self = this;
    this.classList = {
      add: c => { const s = self.cls(); if (!s.includes(c)) s.push(c); self.attrs.class = s.join(' '); },
      remove: c => { self.attrs.class = self.cls().filter(x => x !== c).join(' '); },
      contains: c => self.cls().includes(c),
    };
    kids.forEach(k => this.appendChild(k));
  }
  cls() { return String(this.attrs.class || '').split(/\s+/).filter(Boolean); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { this.children.splice(this.children.indexOf(c), 1); c.parentNode = null; return c; }
  insertBefore(c, ref) { c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; }
  get nextSibling() { if (!this.parentNode) return null; const s = this.parentNode.children; return s[s.indexOf(this) + 1] || null; }
  cloneNode(deep) { const c = new El(this.tag, this.attrs); c.style = Object.assign({}, this.style); if (deep) this.children.forEach(k => c.appendChild(k.cloneNode(true))); return c; }
  all() { return this.children.flatMap(k => [k, ...k.all()]); }
  querySelectorAll(sel) {
    const test = {
      'g[data-in]': e => e.tag === 'g' && e.hasAttribute('data-in'),
      'g.lit': e => e.tag === 'g' && e.classList.contains('lit'),
      '[data-book-copy]': e => e.hasAttribute('data-book-copy'),
      '[data-lean]': e => e.hasAttribute('data-lean'),
    }[sel];
    if (!test) throw new Error('fake DOM: no selector ' + sel);
    return this.all().filter(test);
  }
}
const g = (attrs, kids = []) => new El('g', attrs, kids);
const rect = () => new El('rect');

// ---------- the fixture pack ----------
const BOOKS_SVG = '<svg xmlns="http://www.w3.org/2000/svg" class="te-drawpic" data-pic="books" viewBox="0 0 200 56" role="img" aria-label="Two books"><path d="M14 52L184 52"/><rect x="17" y="34.5" width="164" height="13"/></svg>';
const PACK = {
  load: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120" class="te-catpic" role="img" aria-label="Load"><g data-in="book1 mBook1"><rect/></g><g data-in="book2 mBook2"><rect/></g><g data-in="bookLen"><rect/></g></svg>',
  d3: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120" class="te-catpic" role="img" aria-label="3D"><g data-lean="left"/></svg>',
  books: BOOKS_SVG,
  css: '.te-catpic g.lit > .hl { stroke: rgba(255, 153, 51, .55); }',
};
// a category picture with two data-in groups and book1/book2, as the page would have it after step 8a inserts it
const loadPic = () => new El('svg', { viewBox: '0 0 300 120' }, [
  g({ 'data-in': 'book1 mBook1' }, [rect(), rect()]),
  g({ 'data-in': 'book2 mBook2' }, [rect(), rect()]),
  g({ 'data-in': 'bookLen height' }, [rect()]),
  g({}, [new El('text')]),   // the mass label: no data-in (ART-H3)
]);
// a d3 picture with all three data-lean groups (ART-H4's numbers)
const d3Pic = () => new El('svg', { viewBox: '0 0 300 120' }, [
  g({ 'data-lean': 'left', 'data-lean-origin': 'center bottom', 'data-lean-shear': '1.34 0.82' }),
  g({ 'data-lean': 'in', 'data-lean-matrix': '3.84 2.34 145.8 88.8' }),
  g({ 'data-lean': 'right', 'data-lean-origin': 'center bottom', 'data-lean-shear': '1.34 0.82' }),
]);
const mat = s => { const m = /^matrix\((.*)\)$/.exec(s); assert.ok(m, 'a matrix(): ' + s); return m[1].split(',').map(Number); };
const near = (a, b) => { assert.strictEqual(a.length, b.length); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `entry ${i}: ${x} vs ${b[i]}`)); };

test('the ART-H1 ids and the ART-H5 drawing pictures', () => {
  assert.deepStrictEqual(P.IDS, ['shape', 'geo', 'sup', 'load', 'sticks', 'mat', 'rules', 'd3', 'topchord-note']);
  assert.deepStrictEqual(P.DRAW, ['books', 'woodpile']);
});

test('svg(): the packed text of a picture the theme has, null otherwise (the caller draws its built-in look)', () => {
  P.use('notebook-calc', PACK);
  assert.strictEqual(P.svg('load'), PACK.load);
  assert.strictEqual(P.svg('d3'), PACK.d3);
  assert.strictEqual(P.svg('shape'), null);           // not in the pack
  assert.strictEqual(P.svg('css'), null);             // not a picture id
  assert.strictEqual(P.svg('books'), null);           // a drawing picture, not a category picture
  assert.strictEqual(P.svg('__proto__'), null);
  assert.strictEqual(P.css(), PACK.css);
  for (const id of ['wireframe', 'og', 'file']) {     // UI-T3: these never have pictures, whatever is passed
    P.use(id, PACK);
    assert.strictEqual(P.svg('load'), null, id); assert.strictEqual(P.css(), '', id);
  }
  P.use('blueprint', null); assert.strictEqual(P.svg('load'), null); assert.strictEqual(P.css(), '');
  P.use('x', { load: 42, css: {} }); assert.strictEqual(P.svg('load'), null); assert.strictEqual(P.css(), '');   // only text is kept
});

test('TrussDrawPics is set from the theme\'s books.svg and cleared on a theme change', () => {
  P.use('notebook-calc', PACK);
  assert.deepStrictEqual(Object.keys(globalThis.TrussDrawPics), ['books']);
  assert.strictEqual(globalThis.TrussDrawPics.books.viewBox, '0 0 200 56');
  assert.strictEqual(globalThis.TrussDrawPics.books.inner, '<path d="M14 52L184 52"/><rect x="17" y="34.5" width="164" height="13"/>');
  assert.ok(/^[\d. -]{1,40}$/.test(globalThis.TrussDrawPics.books.viewBox));   // the test app/30-drawing.js applies
  P.use('wireframe', PACK);
  assert.strictEqual('TrussDrawPics' in globalThis, false);
  P.use('notebook-calc', Object.assign({}, PACK, { woodpile: BOOKS_SVG.replace('books', 'woodpile').replace('0 0 200 56', '0 0 185 80') }));
  assert.deepStrictEqual(Object.keys(globalThis.TrussDrawPics).sort(), ['books', 'woodpile']);
  assert.strictEqual(globalThis.TrussDrawPics.woodpile.viewBox, '0 0 185 80');
  P.use('blueprint', {});
  assert.strictEqual('TrussDrawPics' in globalThis, false);
});

test('drawPic(): a bad viewBox or a broken SVG gives null, so the drawing keeps its built-in shape', () => {
  assert.strictEqual(P.drawPic('<svg viewBox="0 0 10 10"><rect/></svg>').inner, '<rect/>');
  assert.strictEqual(P.drawPic("<svg viewBox='0 0 10 10'><rect/></svg>").viewBox, '0 0 10 10');
  assert.strictEqual(P.drawPic('<svg><rect/></svg>'), null);                                  // no viewBox
  assert.strictEqual(P.drawPic('<svg viewBox="0 0 10 10&quot;><x"><rect/></svg>'), null);    // not numbers
  assert.strictEqual(P.drawPic('<svg viewBox="0 0 10 10"><rect/>'), null);                    // no </svg>
  assert.strictEqual(P.drawPic('<rect/><svg viewBox="0 0 10 10"></svg>'), null);              // not an <svg> at the start
  assert.strictEqual(P.drawPic(null), null);
  P.use('t', { books: '<svg><rect/></svg>' });
  assert.strictEqual('TrussDrawPics' in globalThis, false);
});

// the page side's second net (SEC-013 (fix in themepack.py) is the first): text the packer would refuse is not handed on
test('markupOk / drawPic / svg(): text outside the allow list is never handed on', () => {
  assert.strictEqual(P.markupOk(BOOKS_SVG), true);
  assert.strictEqual(P.markupOk(PACK.load), true);
  for (const bad of [
    '<svg viewBox="0 0 10 10"><rect/onload="x()"/></svg>',
    '<svg viewBox="0 0 10 10"><img src="x"/></svg>',
    '<svg viewBox="0 0 10 10"><rect style="fill:red"/></svg>',
    '<svg viewBox="0 0 10 10"><use href="x.svg#a"/></svg>',
    '<svg viewBox="0 0 10 10"><a href=https://example.com><rect/></a></svg>',
    '<svg viewBox="0 0 10 10"><rect fill="&#114;ed"/></svg>',
    '<!DOCTYPE svg><svg viewBox="0 0 10 10"><rect/></svg>',
    // SEC-015 (fix in themepack.py and pictures.js): ids, classes and #references stay inside the picture
    '<svg viewBox="0 0 10 10"><g id="facts"><title>x</title></g></svg>',
    '<svg viewBox="0 0 10 10"><g ID="facts"/></svg>',
    '<svg viewBox="0 0 10 10"><g xml:id="facts"/></svg>',
    '<svg viewBox="0 0 10 10"><use href="#draw"/></svg>',
    '<svg viewBox="0 0 10 10"><rect fill="url(#notInFile)"/></svg>',
    '<svg viewBox="0 0 10 10"><rect class="hl dimPop"/></svg>',
    '<svg viewBox="0 0 10 10"><g aria-labelledby="facts"/></svg>',
  ]) { assert.strictEqual(P.markupOk(bad), false, bad); assert.strictEqual(P.drawPic(bad), null, bad); }
  // SEC-015: a picture's own tp- ids and references to them are fine
  assert.strictEqual(P.markupOk('<svg viewBox="0 0 10 10"><defs><linearGradient id="tp-g"/></defs><rect class="hl tp-x" fill="url(#tp-g)"/><use href="#tp-g"/></svg>'), true);
  // nothing may close the drawing's own <svg> early: an inner </svg> or <svg> refuses the picture
  assert.strictEqual(P.drawPic('<svg viewBox="0 0 10 10"><rect/></svg><g/></svg>'), null);
  assert.strictEqual(P.drawPic('<svg viewBox="0 0 10 10"><svg><rect/></svg></svg>'), null);
  assert.strictEqual(P.drawPic('<svg viewBox="0 0 10 10"><rect/></svg>  ').inner, '<rect/>');
  P.use('t', { load: '<svg viewBox="0 0 300 120"><text>x</text><img src="x"/></svg>' });
  assert.strictEqual(P.svg('load'), null);
  P.use('t', PACK);
  assert.strictEqual(P.svg('load'), PACK.load);
  P.use('wireframe', null);
});

test('light / unlight: class lit on every g[data-in~=key] (ART-H2)', () => {
  const s = loadPic();
  const [b1, b2, len] = s.children;
  assert.strictEqual(P.light(s, 'mBook1'), 1);
  assert.ok(b1.classList.contains('lit')); assert.ok(!b2.classList.contains('lit'));
  assert.strictEqual(P.light(s, 'height'), 1);                    // a part for two inputs lights for either
  assert.ok(len.classList.contains('lit')); assert.ok(!b1.classList.contains('lit'));   // the last key only
  assert.strictEqual(P.light(s, 'book'), 0);                      // whole keys, not prefixes
  assert.strictEqual(s.querySelectorAll('g.lit').length, 0);
  P.light(s, 'bookLen'); P.unlight(s);
  assert.strictEqual(s.querySelectorAll('g.lit').length, 0);
  assert.strictEqual(P.light(null, 'x'), 0); P.unlight(null);     // nothing to light, no throw
});

test('books: 1, 2 and 4 books (ART-H3: copies of the last group at translate(2·n, −9·n))', () => {
  const s = loadPic();
  const [b1, b2] = s.children;
  P.books(s, 1);
  assert.strictEqual(b1.getAttribute('display'), null); assert.strictEqual(b2.getAttribute('display'), 'none');
  assert.strictEqual(s.querySelectorAll('[data-book-copy]').length, 0);
  P.books(s, 2);
  assert.strictEqual(b1.getAttribute('display'), null); assert.strictEqual(b2.getAttribute('display'), null);
  assert.strictEqual(s.querySelectorAll('[data-book-copy]').length, 0);
  P.books(s, 4);
  const copies = s.querySelectorAll('[data-book-copy]');
  assert.deepStrictEqual(copies.map(c => c.getAttribute('transform')), ['translate(2, -9)', 'translate(4, -18)']);
  assert.deepStrictEqual(copies.map(c => c.getAttribute('data-in')), ['book2 mBook2', 'book2 mBook2']);
  assert.strictEqual(copies[0].children.length, 2);                                   // a deep copy of the book
  assert.deepStrictEqual(s.children.slice(1, 4), [b2, copies[0], copies[1]]);         // right after the last book, in order
  assert.strictEqual(s.children[5].children[0].tag, 'text');                          // the label is never copied
  P.books(s, 2);                                                                      // back down: the copies go
  assert.strictEqual(s.querySelectorAll('[data-book-copy]').length, 0);
  assert.strictEqual(s.children.length, 4);
  P.books(s, 1e9); assert.strictEqual(s.querySelectorAll('[data-book-copy]').length, 38);   // clamped
  assert.strictEqual(P.books(new El('svg'), 3), 0);                                   // a picture with no books
});

test('books: the picture\'s name follows the count, the theme\'s other words kept (TE-B-1915, WCAG 1.1.1)', () => {
  const s = loadPic();
  const LBL = 'Load: two books on the deck and the safety factor; the input you point at lights up';
  s.setAttribute('aria-label', LBL);
  const want = { 0: 'no books', 1: 'one book', 2: 'two books', 3: 'three books', 4: 'four books', 6: '6 books' };
  for (const n of [0, 1, 2, 3, 4, 6, 2]) {
    P.books(s, n);
    assert.strictEqual(s.getAttribute('aria-label'), LBL.replace('two books', want[n]), String(n));
  }
  assert.strictEqual(s.getAttribute('data-label-src'), LBL);                          // the theme's words, never rewritten
  const other = loadPic(); other.setAttribute('aria-label', 'Load: a stack on the deck');
  P.books(other, 1);
  assert.strictEqual(other.getAttribute('aria-label'), 'Load: a stack on the deck');   // no 'two books': left alone
  assert.strictEqual(other.hasAttribute('data-label-src'), false);
  const bare = new El('svg', { 'aria-label': 'two books' });
  assert.strictEqual(P.books(bare, 1), 0); assert.strictEqual(bare.getAttribute('aria-label'), 'two books');   // no book groups: unchanged
});

test('tilt 0 is the identity on all three groups', () => {
  const s = d3Pic();
  assert.strictEqual(P.tilt(s, 0), 3);
  const [left, inn, right] = s.children;
  assert.strictEqual(left.style.transform, 'matrix(1, 0, 0, 1, 0, 0)');
  assert.strictEqual(right.style.transform, 'matrix(1, 0, 0, 1, 0, 0)');
  assert.strictEqual(inn.getAttribute('transform'), 'matrix(1, 0, 0, 1, 0, 0)');
  for (const t of [left, right]) { assert.strictEqual(t.style.transformBox, 'fill-box'); assert.strictEqual(t.style.transformOrigin, 'center bottom'); }
  assert.strictEqual(inn.style.transform, undefined);                    // the bracing uses the attribute, no CSS transform
});

test('tilt 10°: ART-H4\'s matrices to 1e-9 (a shear, not a rotation)', () => {
  const T = Math.tan(10 * Math.PI / 180);
  const s = d3Pic();
  P.tilt(s, 10);
  const [left, inn, right] = s.children;
  near(mat(right.style.transform), [1, 0, -1.34 * T, 1 + 0.82 * T, 0, 0]);
  near(mat(left.style.transform), [1, 0, 1.34 * T, 1 - 0.82 * T, 0, 0]);
  near(mat(inn.getAttribute('transform')), [1, 0, 3.84 * T, 1 - 2.34 * T, -145.8 * T, 88.8 * T]);
  // a shear: the first column stays (1, 0), unlike a rotation
  for (const m of [mat(right.style.transform), mat(left.style.transform), mat(inn.getAttribute('transform'))]) { assert.strictEqual(m[0], 1); assert.strictEqual(m[1], 0); }
  near(P.leanMatrix('right', '1.34 0.82', 10), [1, 0, -1.34 * T, 1 + 0.82 * T, 0, 0]);
});

test('tilt: bad lean data is skipped, the origin defaults to center bottom', () => {
  const s = new El('svg', {}, [
    g({ 'data-lean': 'right', 'data-lean-shear': '1.34' }),
    g({ 'data-lean': 'in', 'data-lean-matrix': '1 2 x 4' }),
    g({ 'data-lean': 'spin', 'data-lean-shear': '1 1' }),
    g({ 'data-lean': 'left', 'data-lean-shear': '1 1', 'data-lean-origin': 'url(x)' }),
  ]);
  assert.strictEqual(P.tilt(s, 10), 1);
  assert.strictEqual(s.children[0].style.transform, undefined);
  assert.strictEqual(s.children[1].getAttribute('transform'), null);
  assert.strictEqual(s.children[3].style.transformOrigin, 'center bottom');
  assert.strictEqual(P.leanMatrix('right', null, 10), null);
});
