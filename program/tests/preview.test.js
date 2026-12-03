// TrussPreview (src/preview.js; RMA-45, #255 part B, board TE-B-1233): the one channel between the chart dots, History and Winners
// (senders) and the PIP (listener). Spec: UI-H1, UI-H2, UI-A11, CODE-F1, CODE-F4, CODE-F5, CODE-N3.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const FILE = path.join(__dirname, '..', 'src', 'preview.js');
const SRC = fs.readFileSync(FILE, 'utf8');
// each test gets its own channel (the module keeps its listeners and counter), loaded the way the page loads it: a bare context
const fresh = () => { const ctx = vm.createContext({}); vm.runInContext(SRC, ctx); return ctx.TrussPreview; };
// a TypeError from the channel's own context (a vm realm) is not instanceof this realm's TypeError: check the name
const TE = e => !!e && e.name === 'TypeError';
const design = () => ({ tr: { panels: 4 }, res: { F: [1, -2] }, S: { panels: 4 } });

test('each kind reaches every listener, in the order they were added, with the right message', () => {
  const P = fresh(), heard = [], d = design();
  P.on(m => heard.push(['a', m])); P.on(m => heard.push(['b', m]));
  P.preview(d, 'chart'); P.load(d, 'history'); P.clear('winners');
  assert.deepStrictEqual(heard.map(([who, m]) => who + ':' + m.kind + ':' + m.from + ':' + m.version),
    ['a:preview:chart:1', 'b:preview:chart:1', 'a:load:history:2', 'b:load:history:2', 'a:clear:winners:3', 'b:clear:winners:3']);
  assert.strictEqual(heard[0][1], heard[1][1], 'every listener gets the same message object');
  assert.strictEqual(heard[0][1].design, d, 'the design is passed as given, not copied');
  assert.strictEqual(heard[2][1].design, d);
  assert.strictEqual(heard[4][1].design, null, 'clear carries no design');
  assert.deepStrictEqual(Object.keys(heard[0][1]).sort(), ['design', 'from', 'kind', 'version']);
  assert.deepStrictEqual(Array.from(P.KINDS), ['preview', 'load', 'clear']);
});

test('from is optional and reads as null when left out', () => {
  const P = fresh(), heard = [];
  P.on(m => heard.push(m.from));
  P.preview(design()); P.load(design(), null); P.clear();
  assert.deepStrictEqual(heard, [null, null, null]);
  assert.throws(() => P.clear(7), TE); assert.throws(() => P.preview(design(), {}), TE);
});

test('a listener that throws does not stop the next one', () => {
  const P = fresh(), heard = [];
  P.on(() => { throw new Error('bad listener'); }); P.on(m => heard.push(m.kind));
  assert.doesNotThrow(() => P.preview(design()));
  assert.doesNotThrow(() => P.clear());
  assert.deepStrictEqual(heard, ['preview', 'clear']);
});

test('off() stops a listener; on() twice with the same fn adds it once; a listener added while sending hears the next message', () => {
  const P = fresh(), heard = [];
  const a = m => heard.push('a' + m.version), b = m => heard.push('b' + m.version);
  P.on(a); P.on(a); P.on(b);
  P.preview(design());
  P.off(a); P.off(a); P.off(() => {});
  P.preview(design());
  assert.deepStrictEqual(heard, ['a1', 'b1', 'b2']);
  const late = m => heard.push('late' + m.version);
  const P2 = fresh(), h2 = [];
  P2.on(m => { h2.push('x' + m.version); P2.on(late); });
  P2.clear(); P2.clear();
  assert.deepStrictEqual(h2, ['x1', 'x2']);
  assert.deepStrictEqual(heard.slice(3), ['late2'], 'the listener added during message 1 hears from message 2');
  assert.throws(() => P.on('not a function'), TE);
});

test('current(): the live preview after preview(); null after load() or clear() (no reference kept)', () => {
  const P = fresh(), d1 = design(), d2 = design();
  assert.strictEqual(P.current(), null, 'nothing at the start');
  const m = P.preview(d1, 'chart');
  assert.strictEqual(P.current(), m); assert.strictEqual(P.current().design, d1); assert.strictEqual(P.current().kind, 'preview');
  P.preview(d2); assert.strictEqual(P.current().design, d2, 'a newer preview replaces the older one');
  P.load(d2); assert.strictEqual(P.current(), null, 'load ends the preview');
  P.preview(d1); P.clear(); assert.strictEqual(P.current(), null, 'clear ends the preview');
  // listeners see the new state while they run
  const seen = []; P.on(msg => seen.push(P.current() === (msg.kind === 'preview' ? msg : null)));
  P.preview(d1); P.load(d1); P.clear();
  assert.deepStrictEqual(seen, [true, true, true]);
});

test('version goes up by exactly one on every message, starting at 0', () => {
  const P = fresh(), vs = [P.version];
  P.on(m => vs.push(m.version));
  P.preview(design()); P.preview(design()); P.load(design()); P.clear(); P.clear();
  assert.deepStrictEqual(vs, [0, 1, 2, 3, 4, 5]);
  assert.strictEqual(P.version, 5);
  assert.throws(() => { P.version = 99; }, TE, 'version cannot be set from outside'); assert.strictEqual(P.version, 5);
});

test('a design that is not an object is a programmer error: TypeError, and nothing is sent (CODE-N3)', () => {
  const P = fresh(), heard = [];
  P.on(m => heard.push(m));
  const m = P.preview(design());
  for (const bad of [undefined, null, 0, 1, '', 'design', true, Symbol('x')]) {
    assert.throws(() => P.preview(bad), TE, 'preview(' + String(bad) + ')');
    assert.throws(() => P.load(bad), TE, 'load(' + String(bad) + ')');
  }
  assert.strictEqual(heard.length, 1); assert.strictEqual(P.version, 1); assert.strictEqual(P.current(), m, 'a refused call leaves the live preview alone');
  // the channel never looks inside: an array, a frozen object and an object with throwing getters are all just objects
  const trap = {}; Object.defineProperty(trap, 'tr', { get() { throw new Error('read'); }, enumerable: true });
  for (const ok of [[], Object.freeze({}), trap, Object.create(null)]) assert.doesNotThrow(() => P.preview(ok));
  assert.ok(!Object.isFrozen(trap) && !Object.isFrozen(heard[1].design), 'the design is not frozen by the channel');
});

test('frozen: the api and every message (CODE-F1)', () => {
  const P = fresh(), heard = [];
  P.on(m => heard.push(m));
  assert.ok(Object.isFrozen(P)); assert.ok(Object.isFrozen(P.KINDS));
  P.preview(design()); P.load(design()); P.clear();
  for (const m of heard) assert.ok(Object.isFrozen(m), m.kind);
  assert.throws(() => { heard[0].kind = 'load'; }, TE);
  const d = design(); P.preview(d); assert.ok(!Object.isFrozen(d), 'the sender\'s design stays its own');
});

test('pure and standalone: no page, storage, network or timers (CODE-F5); loads bare as TrussPreview and through require', () => {
  const code = SRC.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const w of ['document', 'innerHTML', 'querySelector', 'localStorage', 'sessionStorage', 'indexedDB', 'fetch(', 'XMLHttpRequest',
    'setTimeout', 'setInterval', 'requestAnimationFrame', 'performance', 'Math.random', 'Date.now', 'new Date']) assert.ok(!code.includes(w), w);
  const ctx = vm.createContext({}); vm.runInContext(SRC, ctx);
  const P = ctx.TrussPreview;
  assert.ok(P && ['preview', 'load', 'clear', 'on', 'off', 'current'].every(k => typeof P[k] === 'function'));
  assert.deepStrictEqual(Object.keys(ctx), ['TrussPreview'], 'one global and nothing else');
  const R = require(FILE);
  assert.ok(Object.isFrozen(R) && typeof R.preview === 'function');
});
