// ===== The restless bridge's rules: when a moment runs, and what stops it (RMA-88, board TE-B-2026; #144, UI-M1, UI-M3, UI-M8) =====
// How a moment moves is restlessmotion.js. The caller owns the clock, the dice, the painting, the storage and the note's words, and
//   hands the time (ms, any clock that only goes forward) and one random number in. Nothing calls this yet (part 2b wires it in).
// One moment: 'start', then 'change' (shakeMs + 160 ms later: set the input), then 'end' (900 ms after that) and 'noteOff' (3 s after the end).
//   Every moment closes with exactly one 'end' or one 'settle' (start restlessmotion's 150 ms ease now).
//
// settings(raw) -> { maxInputs 3, maxMenus 5 (whole, 1 to 99), analysis 'wiggle' | 'pause' | 'stop', clickStops false }; a bad field gets its start value.
// start({ at, newUser, on, saved, settings, shakeMs 1600, reduced, own }) -> state. It runs only when newUser and on are true and saved doesn't say
//   stopped. own (optional) = the keys the person has set already. To turn the switch on again: start() with saved null and own: state.own,
//   which clears the stop and both counts but still never touches an input of theirs.
// saved(state) -> { stopped: true } to store, or null.
// step(state, ev) -> { state, acts }. ev = { type, at, ... }:
//   tick { place: 'truss2d' | 'truss3d' | 'analysis', blocked, free: [keys with a legal new value], rnd: 0 to 1 }: every frame during a moment, else ~4 a second
//   input { key or null }: one change the PERSON finished (never the bridge's own). menu: one menu or window opened or changed
//   act: a click, key, scroll or wheel. move: the pointer moved. bridgeClick: a click on the shaking bridge
//   quit { why: 'mine' | 'load' | 'file' | 'sweep' | 'off' }
//   acts, in order: { type: 'start', key, changes } | { type: 'change', key } | { type: 'settle' } | { type: 'end' } | { type: 'noteOff' }
//   | { type: 'stop', why }; why is quit's, or 'inputs', 'menus', 'click', 'analysis'.
// An unknown event, a bad time or a time that goes back changes nothing and never throws (CODE-N2); an unknown place counts as blocked.
// Pure: no DOM, no app state, no timer, no storage (CODE-F5). A state is a plain frozen object; read it, don't build one by hand.
(function (root) {
'use strict';

const KEYS = ['height', 'panels', 'topShape', 'bottom'], ANALYSIS = ['wiggle', 'pause', 'stop'], WHY = ['mine', 'load', 'file', 'sweep', 'off'];
const IDLE = 6000, REST = 4000, AWAY = 180000, SQUASH = 160, CHANGE = 900, EASE = 150, NOTE = 3000;   // ms: UI-M1, UI-M8, ART-M3
const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' ? v : {};
const keysIn = v => KEYS.filter(k => Array.isArray(v) && v.includes(k));

function settings(raw) {
  const r = obj(raw), count = (v, d) => Number.isInteger(v) && v >= 1 && v <= 99 ? v : d;
  return { maxInputs: count(r.maxInputs, 3), maxMenus: count(r.maxMenus, 5), analysis: ANALYSIS.includes(r.analysis) ? r.analysis : 'wiggle', clickStops: r.clickStops === true };
}

// from: the 6 s of idle count from here. seen: the last sign of the person (the 3 minutes). m: the moment now, or null. note: when the note goes, or null
function start(opts) {
  const o = obj(opts), at = num(o.at) ? o.at : null;   // no good time: the first event's time starts the clock
  return Object.freeze({ now: at, from: at, seen: at, stopped: o.newUser !== true || o.on !== true || obj(o.saved).stopped === true,
    inputs: 0, menus: 0, own: Object.freeze(keysIn(o.own)), m: null, note: null,
    settings: Object.freeze(settings(o.settings)), shakeMs: num(o.shakeMs) && o.shakeMs > 0 ? o.shakeMs : 1600, reduced: o.reduced === true });
}
const saved = state => obj(state).stopped === true ? { stopped: true } : null;

function step(state, ev) {
  if (!state || !Array.isArray(state.own) || !state.settings) return { state: start(), acts: [] };   // not a state: stopped
  const e = obj(ev), at = e.at, s = Object.assign({}, state), acts = [], set = s.settings;
  const done = () => ({ state: Object.freeze(s), acts });
  const handler = typeof e.type === 'string' && Object.prototype.hasOwnProperty.call(on, e.type) ? on[e.type] : null;
  if (!handler || !num(at) || (s.now !== null && at < s.now) || (e.type === 'quit' && !WHY.includes(e.why))) return done();
  if (s.now === null) s.from = s.seen = at;
  s.now = at;
  const say = (type, more) => acts.push(Object.assign({ type }, more));
  const noteOff = () => { if (s.note !== null) { s.note = null; say('noteOff'); } };
  const settle = () => { if (s.m) { s.m = null; s.from = Math.max(s.from, at); say('settle'); noteOff(); } };   // interrupted: 6 s of idle again
  const stop = why => { if (!s.stopped) { settle(); noteOff(); s.stopped = true; say('stop', { why }); } };
  const person = () => { s.seen = at; s.from = Math.max(s.from, at); };   // never cuts the rest after a moment short
  handler({ s, e, at, set, say, noteOff, settle, stop, person });
  return done();
}

const on = {
  tick({ s, e, at, set, say, noteOff, settle, stop }) {
    if (s.stopped) return;
    const analysis = e.place === 'analysis';
    if (analysis && set.analysis === 'stop') return stop('analysis');
    const blocked = !!e.blocked || !(e.place === 'truss2d' || (analysis && set.analysis === 'wiggle'));
    if (s.m) {
      if (blocked) return settle();
      const ms = at - s.m.at, changeAt = s.shakeMs + SQUASH;
      if (!s.m.changes) {   // Analysis: the shake, then the ease, which is the end of this moment
        if (ms >= s.shakeMs) { settle(); s.from = at + EASE + REST; }
        return;
      }
      if (!s.m.changed && ms >= changeAt) {
        if (analysis || s.own.includes(s.m.key)) return settle();
        change(s, at, say);
      }
      if (s.m.changed && ms >= changeAt + CHANGE) end(s, at, say);
      return;
    }
    if (s.note !== null && at >= s.note) noteOff();
    if (blocked || at - s.from < IDLE || at - s.seen >= AWAY || (s.reduced && analysis)) return;   // reduced, Analysis: nothing to show
    const keys = keysIn(e.free).filter(k => !s.own.includes(k));
    if (!keys.length) return;
    const key = keys[Math.max(0, Math.min(keys.length - 1, Math.floor((num(e.rnd) ? e.rnd : 0) * keys.length)))];
    s.m = Object.freeze({ key, at, changes: !analysis, changed: false });
    say('start', { key, changes: !analysis });
    if (s.reduced) { change(s, at, say); end(s, at, say); }
  },
  input({ s, e, set, settle, stop, person }) {
    if (KEYS.includes(e.key) && !s.own.includes(e.key)) s.own = Object.freeze(s.own.concat(e.key));   // theirs, also after a stop
    if (s.stopped) return;
    person(); settle();
    if (++s.inputs >= set.maxInputs) stop('inputs');
  },
  menu({ s, set, settle, stop, person }) {
    if (s.stopped) return;
    person(); settle();
    if (++s.menus >= set.maxMenus) stop('menus');
  },
  act({ settle, person }) { person(); settle(); },
  bridgeClick({ s, set, settle, stop, person }) {
    const shaking = !!s.m;
    person(); settle();
    if (shaking && set.clickStops) stop('click');
  },
  move({ s, at }) {
    if (at - s.seen >= AWAY) s.from = Math.max(s.from, at);   // back after the 3 minutes: 6 s from here; later moves don't restart them
    s.seen = at;
  },
  quit({ e, stop }) { stop(e.why); },
};
function change(s, at, say) {
  s.m = Object.freeze(Object.assign({}, s.m, { changed: true }));
  s.note = Infinity;   // the note shows; end() says until when
  say('change', { key: s.m.key });
}
function end(s, at, say) { s.m = null; s.from = at + REST; s.note = at + NOTE; say('end'); }

const api = Object.freeze({ settings, start, saved, step });
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussRestlessWhen = api;
})(typeof window !== 'undefined' ? window : globalThis);
