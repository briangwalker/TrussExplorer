// TrussRestlessWhen (src/restlesswhen.js; RMA-88, board TE-B-2026): when a restless moment runs, and what stops it, pure.
// Spec: UI-M1, UI-M3, UI-M6, UI-M8 (ui-spec 1.5.42), CODE-F1, CODE-F5, CODE-N2.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'src', 'restlesswhen.js');
const W = require(FILE);
const M = require(path.join(__dirname, '..', 'src', 'restlessmotion.js'));
const KEYS = ['height', 'panels', 'topShape', 'bottom'];
const CHANGE = 1760, END = 2660;   // ms after a moment's start, at the default 1600 ms shake

// a run with a scripted clock: r.tick(at, over) and r.ev(type, at, more) give the acts as short words, e.g. 'start height'
const word = a => [a.type, a.key, a.changes === false ? 'only-wiggle' : null, a.why].filter(Boolean).join(' ');
function run(opts) {
  const r = { s: W.start({ at: 0, newUser: true, on: true, ...opts }), log: [] };
  r.ev = (type, at, more) => { const out = W.step(r.s, { type, at, ...more }); r.s = out.state; for (const a of out.acts) r.log.push({ at, ...a }); return out.acts.map(word).join(', '); };
  r.tick = (at, more) => r.ev('tick', at, { place: 'truss2d', blocked: false, free: KEYS, rnd: 0, ...more });
  return r;
}
const started = opts => { const r = run(opts); assert.strictEqual(r.tick(6000), 'start height'); return r; };   // a moment that began at 6000
const changed = opts => { const r = started(opts); assert.strictEqual(r.tick(6000 + CHANGE), 'change height'); return r; };
// nothing starts 1 ms before at, and a moment does at it
const nextAt = (r, at, why, more) => { assert.strictEqual(r.tick(at - 1, more), '', why + ': 1 ms before'); assert.match(r.tick(at, more), /^start /, why + ': at its limit'); };

test('settings: the start values, whole numbers 1 to 99, and nothing else gets through', () => {
  const D = { maxInputs: 3, maxMenus: 5, analysis: 'wiggle', clickStops: false };
  for (const bad of [undefined, null, 7, 'x', [], {}, { maxInputs: 0, maxMenus: 100, analysis: 'no', clickStops: 'yes' }, { maxInputs: 2.5, maxMenus: '4', analysis: 'toString', clickStops: 1 }, { maxInputs: NaN, maxMenus: -1, analysis: ['stop'] }])
    assert.deepStrictEqual(W.settings(bad), D, JSON.stringify(bad));
  assert.deepStrictEqual(W.settings({ maxInputs: 1, maxMenus: 99, analysis: 'pause', clickStops: true, more: 1 }), { maxInputs: 1, maxMenus: 99, analysis: 'pause', clickStops: true });
  assert.deepStrictEqual(W.settings({ maxInputs: 7, maxMenus: 0 }), { ...D, maxInputs: 7 }, 'one bad field leaves the others');
});

test('start and saved: only a new user, switched on, not stopped before', () => {
  assert.strictEqual(run().s.stopped, false);
  for (const o of [{ newUser: false }, { on: false }, { saved: { stopped: true } }]) {
    const r = run(o); assert.strictEqual(r.s.stopped, true, JSON.stringify(o));
    for (let t = 0; t < 30000; t += 250) assert.strictEqual(r.tick(t), '');
  }
  for (const wrong of [null, undefined, 'stopped', 7, true, [], {}, { stopped: 'true' }, { stopped: 1 }]) assert.strictEqual(run({ saved: wrong }).s.stopped, false, JSON.stringify(wrong));
  const r = run(); assert.strictEqual(W.saved(r.s), null); r.ev('quit', 5, { why: 'mine' }); assert.deepStrictEqual(W.saved(r.s), { stopped: true });
  assert.strictEqual(run({ saved: JSON.parse(JSON.stringify(W.saved(r.s))) }).s.stopped, true, 'remembered through storage');
  for (const bad of [null, undefined, 7, 'x']) assert.strictEqual(W.saved(bad), null);
});

test('one whole moment: start, change, end, note off, each at its instant and not 1 ms before', () => {
  const r = run();
  assert.strictEqual(r.tick(5999), ''); assert.strictEqual(r.tick(6000), 'start height'); assert.strictEqual(r.log[0].changes, true);
  assert.strictEqual(r.tick(6000 + CHANGE - 1), ''); assert.strictEqual(r.tick(6000 + CHANGE), 'change height');
  assert.strictEqual(r.tick(6000 + END - 1), ''); assert.strictEqual(r.tick(6000 + END), 'end');
  assert.strictEqual(r.tick(6000 + END + 2999), ''); assert.strictEqual(r.tick(6000 + END + 3000), 'noteOff');
  nextAt(r, 6000 + END + 10000, 'reading (a): moments are 10 s apart, end to start');
});

test("the instants are the ones restlessmotion.js draws: 'change' when its changed turns true, 'end' when it is done", () => {
  for (const shakeMs of [1600, 700, 3200]) {
    const r = started({ shakeMs }), f = ms => M.frame(ms, 'height', { shakeMs });
    for (let ms = 1; ms <= shakeMs + 1100; ms++) {
      const acts = r.tick(6000 + ms);
      assert.strictEqual(acts === 'change height', f(ms).changed && !f(ms - 1).changed, `${shakeMs}: ${ms}`);
      assert.strictEqual(acts === 'end', f(ms).done && !f(ms - 1).done, `${shakeMs}: ${ms}`);
    }
  }
  for (const bad of [0, -5, NaN, '900', null]) assert.strictEqual(started({ shakeMs: bad }).tick(6000 + CHANGE), 'change height', String(bad));
});

test('6 s after the last act, input or menu', () => {
  for (const [type, more] of [['act'], ['input', { key: null }], ['menu'], ['bridgeClick']]) { const r = run(); assert.strictEqual(r.ev(type, 4000, more), ''); nextAt(r, 10000, type); }
  const r = run(); r.ev('move', 5900); assert.strictEqual(r.tick(6000), 'start height', 'a move is not an act');
});

test('the 4 s of rest: something the person does during it never brings the next moment closer', () => {
  const E = 6000 + END, begin = () => { const r = changed(); r.tick(E); return r; };
  for (const [t, next] of [[E + 100, E + 10000], [E + 4000, E + 10000], [E + 4001, E + 10001], [E + 9000, E + 15000]]) {
    const r = begin(); assert.strictEqual(r.ev('act', t), '', 'after the end there is no moment to settle');
    if (t < E + 3000) assert.strictEqual(r.tick(E + 3000), 'noteOff'); else r.tick(t);
    nextAt(r, next, 'act at end + ' + (t - E));
  }
});

test('blocked, or on Truss 3D: nothing starts; free again, it starts at once if the 6 s are over', () => {
  for (const no of [{ blocked: true }, { place: 'truss3d' }, { place: 'elsewhere' }, { place: undefined }]) {
    const r = run(); for (let t = 6000; t < 20000; t += 250) assert.strictEqual(r.tick(t, no), '', JSON.stringify(no));
    assert.strictEqual(r.tick(20000), 'start height');
  }
});

test('which input: the free ones the person has not set, picked by rnd; none left, no moment', () => {
  const pick = (more, opts) => run(opts).tick(6000, more);
  assert.deepStrictEqual([0, .24, .25, .5, .75, .999, 1].map(rnd => pick({ rnd })), ['height', 'height', 'panels', 'topShape', 'bottom', 'bottom', 'bottom'].map(k => 'start ' + k));
  for (const rnd of [undefined, NaN, 'x', -3]) assert.strictEqual(pick({ rnd }), 'start height'); assert.strictEqual(pick({ rnd: 9 }), 'start bottom');
  assert.strictEqual(pick({ free: ['bottom', 'width'], rnd: .1 }), 'start bottom', 'only the keys it may change');
  for (const free of [[], undefined, null, 'height', { height: 1 }, ['width']]) assert.strictEqual(pick({ free }), '');
  const r = run({ settings: { maxInputs: 99 } }); r.ev('input', 0, { key: 'height' }); r.ev('input', 0, { key: 'topShape' });
  assert.deepStrictEqual(r.s.own, ['height', 'topShape']); assert.strictEqual(r.tick(6000, { rnd: .6 }), 'start bottom');
  const all = run({ settings: { maxInputs: 99 } }); for (const key of KEYS) all.ev('input', 0, { key });
  for (const place of ['truss2d', 'analysis']) for (let t = 6000; t < 9000; t += 500) assert.strictEqual(run({ own: KEYS }).tick(t, { place }) + all.tick(t + (place === 'analysis' ? 3000 : 0), { place }), '');
});

test('act, a click on the bridge, input, menu and every blocker settle a moment before its change, and nothing changes', () => {
  const how = { act: r => r.ev('act', 6900), bridgeClick: r => r.ev('bridgeClick', 6900), input: r => r.ev('input', 6900, { key: null }), menu: r => r.ev('menu', 6900),
    blocked: r => r.tick(6900, { blocked: true }), 'reading (c), Truss 3D': r => r.tick(6900, { place: 'truss3d' }) };
  for (const name of Object.keys(how)) {
    const r = started(); assert.strictEqual(how[name](r), 'settle', name); assert.strictEqual(r.s.stopped, false);
    nextAt(r, 12900, name + ': a pause, 6 s of idle again'); assert.ok(!r.log.some(a => a.type === 'change'));
  }
});

test('after the change they settle it too, with the note, and the change stays', () => {
  for (const [type, more] of [['act'], ['bridgeClick'], ['input', { key: null }], ['menu'], ['tick', { place: 'truss2d', blocked: true }], ['tick', { place: 'truss3d' }]]) {
    const r = changed(); assert.strictEqual(r.ev(type, 8000, more), 'settle, noteOff', type); nextAt(r, 14000, type);
    assert.strictEqual(r.log.filter(a => a.type === 'change').length, 1);
  }
});

test('moving the pointer never interrupts', () => {
  const r = run(); for (let t = 0; t < 6000; t += 50) r.ev('move', t);
  r.tick(6000); for (let t = 6001; t < 6000 + END; t += 7) { assert.strictEqual(r.ev('move', t), ''); r.tick(t); }
  r.tick(6000 + END); assert.deepStrictEqual(r.log.map(word), ['start height', 'change height', 'end']);
});

test('at the instant of the change: blocked, in Analysis, or the key is theirs by then, and it settles instead', () => {
  assert.strictEqual(started().tick(6000 + CHANGE, { blocked: true }), 'settle');
  assert.strictEqual(started().tick(6000 + CHANGE, { place: 'truss3d' }), 'settle');
  const r = started(); assert.strictEqual(r.tick(7000, { place: 'analysis' }), ''); assert.strictEqual(r.tick(6000 + CHANGE, { place: 'analysis' }), 'settle');
  const own = started(); own.s = { ...own.s, own: ['height'] }; assert.strictEqual(own.tick(6000 + CHANGE), 'settle');
  const back = started(); back.tick(7000, { place: 'analysis' }); assert.strictEqual(back.tick(6000 + CHANGE), 'change height');
  assert.strictEqual(started().tick(20000), 'change height, end', 'a page that was slow: both, in order, once');
});

test('3 minutes without the person: no moment until they are back, then 6 s more', () => {
  for (const [type, more] of [['act'], ['input', { key: null }], ['menu'], ['move'], ['bridgeClick']]) {
    const r = run(); assert.strictEqual(r.tick(180000, {}), '', 'exactly 3 minutes: resting');
    assert.strictEqual(r.tick(400000), ''); r.ev(type, 500000, more); nextAt(r, 506000, type);
  }
  assert.strictEqual(run().tick(179999), 'start height', '1 ms before');
  const r = run(); r.ev('move', 200000); for (let t = 200100; t < 206000; t += 100) { r.ev('move', t); assert.strictEqual(r.tick(t), ''); }
  assert.strictEqual(r.tick(206000), 'start height', "reading (b): later moves don't restart the 6 s");
  const m = run(); m.ev('move', 179999); assert.strictEqual(m.tick(300000), 'start height', 'a move counts as the person being there');
});

test('stops for good after N inputs, each counted once; the settings change N', () => {
  for (const n of [undefined, 1, 4]) {
    const r = run({ settings: { maxInputs: n } }), N = n || 3;
    for (let i = 1; i < N; i++) assert.strictEqual(r.ev('input', i, { key: i % 2 ? 'height' : null }), '');
    assert.strictEqual(r.ev('input', N, { key: 'load' }), 'stop inputs'); assert.strictEqual(r.s.stopped, true);
    for (let t = 6000; t < 200000; t += 250) assert.strictEqual(r.tick(t), '');
    assert.strictEqual(r.ev('input', 200000, { key: 'panels' }), '', 'said once');
    assert.ok(r.s.own.includes('panels'), 'still theirs, for a later switch-on');
  }
});

test('stops for good after N menus or windows', () => {
  for (const n of [undefined, 1, 7]) {
    const r = run({ settings: { maxMenus: n } }), N = n || 5;
    for (let i = 1; i < N; i++) assert.strictEqual(r.ev('menu', i), '');
    assert.strictEqual(r.ev('menu', N), 'stop menus'); assert.strictEqual(r.ev('menu', N + 1), '');
  }
  const r = run(); for (let i = 0; i < 4; i++) r.ev('menu', i); r.ev('input', 5, { key: null }); r.ev('input', 6, { key: null }); assert.strictEqual(r.s.stopped, false, 'the two counts are apart');
});

test('quit, each reason, at every point of a moment: it settles, the note goes, it stops', () => {
  for (const why of ['mine', 'load', 'file', 'sweep', 'off']) {
    assert.strictEqual(run().ev('quit', 10, { why }), 'stop ' + why); assert.strictEqual(started().ev('quit', 7000, { why }), 'settle, stop ' + why);
    const r = changed(); assert.strictEqual(r.ev('quit', 8000, { why }), 'settle, noteOff, stop ' + why); assert.strictEqual(r.ev('quit', 8001, { why }), '');
    const e = changed(); e.tick(6000 + END); assert.strictEqual(e.ev('quit', 9000, { why }), 'noteOff, stop ' + why, 'the note after the end');
    assert.strictEqual(e.tick(6000 + END + 3000), '', 'the note goes once');
  }
  const r = run(); for (const why of [undefined, null, 'toString', 'click', 7]) { assert.strictEqual(r.ev('quit', 1, { why }), ''); assert.strictEqual(r.s.stopped, false); }
});

test('a click on the shaking bridge ends that moment only, and is no input; with clickStops it stops for good', () => {
  const r = started(); assert.strictEqual(r.ev('bridgeClick', 7000), 'settle'); assert.deepStrictEqual([r.s.inputs, r.s.menus, r.s.stopped], [0, 0, false]);
  const settings = { clickStops: true };
  assert.strictEqual(started({ settings }).ev('bridgeClick', 7000), 'settle, stop click'); assert.strictEqual(changed({ settings }).ev('bridgeClick', 8000), 'settle, noteOff, stop click');
  const still = run({ settings }); assert.strictEqual(still.ev('bridgeClick', 100), ''); assert.strictEqual(still.s.stopped, false, 'only while it shakes');
});

test("Analysis 'wiggle': the shake only, settled at shakeMs; no change, no note", () => {
  const A = { place: 'analysis' }, r = run();
  assert.strictEqual(r.tick(5999, A), ''); assert.strictEqual(r.tick(6000, A), 'start height only-wiggle');
  assert.strictEqual(r.tick(7599, A), ''); assert.strictEqual(r.tick(7600, A), 'settle');
  nextAt(r, 7600 + 150 + 10000, 'the 150 ms ease, 4 s of rest, 6 s of idle', A);
  assert.strictEqual(r.ev('act', 18000), 'settle', 'interrupted like any other');
  const t = run(); t.tick(6000, A); assert.strictEqual(t.tick(7599), ''); assert.strictEqual(t.tick(7600), 'settle', 'back on Truss midway: still only a wiggle');
});

test("Analysis 'pause' waits until Truss; 'stop' stops for good on the way in", () => {
  const A = { place: 'analysis' }, p = run({ settings: { analysis: 'pause' } });
  for (let t = 0; t < 60000; t += 250) assert.strictEqual(p.tick(t, A), '');
  assert.strictEqual(p.tick(60000), 'start height'); assert.strictEqual(p.tick(61000, A), 'settle'); assert.strictEqual(p.s.stopped, false);
  const settings = { analysis: 'stop' };
  assert.strictEqual(run({ settings }).tick(10, { ...A, blocked: true }), 'stop analysis'); assert.strictEqual(started({ settings }).tick(7000, A), 'settle, stop analysis');
  assert.strictEqual(changed({ settings }).tick(8000, A), 'settle, noteOff, stop analysis');
});

test('reduced motion: start, change and end in one step; the note still goes after 3 s; nothing in Analysis', () => {
  const r = run({ reduced: true }); assert.strictEqual(r.tick(5999), ''); assert.strictEqual(r.tick(6000), 'start height, change height, end');
  assert.strictEqual(r.tick(8999), ''); assert.strictEqual(r.tick(9000), 'noteOff'); nextAt(r, 16000, 'reduced');
  const a = run({ reduced: true }); for (let t = 0; t < 60000; t += 250) assert.strictEqual(a.tick(t, { place: 'analysis' }), '');
});

test('reading (d): the switch on again clears the stop and both counts, and the inputs they set stay theirs', () => {
  const r = run(); r.ev('menu', 1); r.ev('input', 2, { key: 'height' }); r.ev('input', 3, { key: 'panels' }); r.ev('quit', 4, { why: 'off' });
  const again = run({ at: 1000, saved: null, own: r.s.own });
  assert.deepStrictEqual([again.s.stopped, again.s.inputs, again.s.menus, again.s.own], [false, 0, 0, ['height', 'panels']]);
  assert.strictEqual(again.tick(6999), ''); assert.strictEqual(again.tick(7000), 'start topShape');
  for (const own of [undefined, null, 'height', 7, {}, ['width', null]]) assert.deepStrictEqual(run({ own }).s.own, []);
});

// a long scripted run: a person who comes and goes, on every screen, from a fixed list of pseudo-random numbers
function script(seed, n) {
  let x = seed; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, evs = []; let at = 0, place = 'truss2d', blocked = false;
  for (let i = 0; i < n; i++) {
    at += 16 + Math.floor(rnd() * 230); const q = rnd();
    if (q < .002) place = ['truss2d', 'truss2d', 'truss3d', 'analysis'][Math.floor(rnd() * 4)]; else if (q < .004) blocked = rnd() < .3; else if (q < .0045) at += 200000;
    if (q > .9985) evs.push({ type: 'act', at }); else if (q > .998) evs.push({ type: 'bridgeClick', at }); else if (q > .9978) evs.push({ type: 'input', at, key: [null, ...KEYS][Math.floor(rnd() * 5)] });
    else if (q > .9975) evs.push({ type: 'menu', at }); else if (q > .98) evs.push({ type: 'move', at }); else evs.push({ type: 'tick', at, place, blocked, free: KEYS.filter(() => rnd() < .8), rnd: rnd() });
  }
  return evs;
}

test('long runs: every moment closes once, changes at most once, never their key, never in Analysis; same events, same acts; inputs unchanged', () => {
  let moments = 0, changes = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const evs = script(seed * 7919, 12000), go = () => {
      let s = W.start(Object.freeze({ at: 0, newUser: true, on: true, settings: Object.freeze({ maxInputs: 99, maxMenus: 99 }) })), open = null, note = false, lastClose = -1e9;
      const log = [], own = new Set();
      for (const ev of evs) {
        const before = JSON.stringify(s), out = W.step(s, Object.freeze(ev)); assert.strictEqual(JSON.stringify(s), before); assert.ok(Object.isFrozen(s));
        for (const a of out.acts) {
          if (a.type === 'start') { assert.strictEqual(open, null); assert.ok(ev.at - lastClose >= 6000); assert.ok(!own.has(a.key) && ev.free.includes(a.key)); assert.strictEqual(a.changes, ev.place === 'truss2d'); open = { key: a.key, changes: a.changes, n: 0 }; moments++; }
          if (a.type === 'change') { assert.ok(open.changes && ++open.n === 1 && a.key === open.key && !own.has(a.key) && ev.place === 'truss2d' && !ev.blocked); note = true; changes++; }
          if (a.type === 'settle' || a.type === 'end') { assert.ok(open, 'closed once'); if (a.type === 'end') assert.strictEqual(open.n, 1); open = null; lastClose = ev.at; }
          if (a.type === 'noteOff') { assert.ok(note); note = false; }
          assert.notStrictEqual(a.type, 'stop');
        }
        if (ev.type === 'input' && ev.key) own.add(ev.key);
        s = out.state; log.push(out.acts);
      }
      return log;
    };
    const a = go(), m = moments, c = changes; assert.deepStrictEqual(go(), a); moments = m; changes = c;
  }
  assert.ok(moments > 200 && changes > 50, `the script really runs moments: ${moments}, ${changes} changes`);
});

test('an unknown event, a bad time or a time that goes back changes nothing and never throws (CODE-N2)', () => {
  for (const r of [run(), started(), changed()]) {
    const s = r.s, now = s.now, bads = [undefined, null, 7, 'tick', [], {}, { type: 'tick' }];
    for (const type of ['nope', 'toString', '__proto__', 'constructor', null, 7, ['act']]) bads.push({ type, at: now + 5000 });
    for (const type of ['tick', 'input', 'menu', 'act', 'move', 'bridgeClick', 'quit']) for (const at of [NaN, Infinity, -Infinity, '9000', null, undefined, now - 1]) bads.push({ type, at, why: 'mine', place: 'truss2d', free: KEYS });
    for (const b of bads) { const out = W.step(s, b); assert.deepStrictEqual(out.acts, []); assert.deepStrictEqual(out.state, s, JSON.stringify(b)); }
  }
  for (const b of [undefined, null, 7, 'x', {}, []]) { const out = W.step(b, { type: 'tick', at: 9000, place: 'truss2d', free: KEYS }); assert.deepStrictEqual(out.acts, []); assert.strictEqual(out.state.stopped, true); assert.strictEqual(W.start(b).stopped, true); }
  const r = run({ at: NaN }); r.tick(50000); nextAt(r, 56000, 'no start time: the first event starts the clock');
});

test('pure and standalone: no DOM, timer, clock, dice or storage (CODE-F5), one frozen global (CODE-F1)', () => {
  const src = fs.readFileSync(FILE, 'utf8'), code = src.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const w of ['document', 'innerHTML', 'querySelector', 'localStorage', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'performance', 'Date', 'Math.random', 'require(', 'eval(']) assert.ok(!code.includes(w), w);
  assert.ok(Object.isFrozen(W)); assert.deepStrictEqual(Object.keys(W), ['settings', 'start', 'saved', 'step']);
  const vm = require('vm'), ctx = vm.createContext({}); vm.runInContext(src, ctx);
  assert.deepStrictEqual(Object.keys(ctx), ['TrussRestlessWhen']); assert.strictEqual(ctx.TrussRestlessWhen.start({ at: 0, newUser: true, on: true }).stopped, false);
});
