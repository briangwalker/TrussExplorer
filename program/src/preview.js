// ===== The PIP preview channel: one pure unit between the designs people point at and the PIP (RMA-45; #255 part B; board TE-B-1233) =====
// Spec: UI-H1 (hover previews in the PIP: dashed, taped, NOT LOADED; gone on move-off), UI-H2 (click loads, with the Undo toast),
//       UI-A11 (a preview changes nothing and saves nothing), CODE-F1, CODE-F4, CODE-F5, CODE-N3.
// TWO SIDES, ONE CHANNEL. Senders only send: the chart dots (app/70-charts.js) and the History and Winners rows (app/85-sweep-sheets.js), list B.
// Listeners only listen: the PIP in shell.js (list A part 2 / list B) draws previews; the app's existing load path (list B) handles 'load'.
// Nobody else calls on(): if you think you need a second listener, ask the Architecture Lead first.
// The sender 'pip' (UIE-24 part 2, UI-H6; the Architecture Lead on #751): a dot in the PIP's own small chart sends preview(design, 'pip')
// and load(params, 'pip'). The PIP's one listener draws a 'pip' preview into its own overlay <svg> over the MAIN view (dashed, taped,
// NOT LOADED; never #draw, S, tr or res), not into the PIP; a 'pip' load goes through the app's one load listener. Still two listeners.
//   preview(design, from) -> the PIP shows design, dashed and taped, NOT LOADED.
//   load(design, from)    -> a request to put design in the main view through the app's existing load path. The channel itself never
//                            loads, saves or touches S; the listener in the app does, and its Undo toast comes from there.
//   clear(from)           -> no preview.
//   on(fn) / off(fn)      -> fn(msg) hears every message; msg is frozen: { kind: 'preview' | 'load' | 'clear', design, from, version }.
//                            Adding the same fn twice adds it once. A listener that throws is caught and the others still run (SweepState's pattern).
//   current()             -> the live preview message, or null. load and clear both end a preview.
//   version               -> goes up by one on every message, so a listener can drop a stale draw.
// design is OPAQUE here: by convention the snapshot { tr, res, S } that renderDrawing(target, design, { plain: true }) draws
// (app/30-drawing.js), or a params object the loader understands. The channel checks only that it is a non-null object (anything else
// is a programmer error: TypeError, nothing sent, CODE-N3); it never reads, copies or freezes its fields, and keeps no reference
// to it once a load or a clear ends the preview, so a preview can't pin a big result in memory.
// from is optional: a short string naming the sender ('chart', 'history', 'winners', 'pip'), kept for tests; missing reads as null.
// Pure: no page, no timers, no app state, no saving (CODE-F5). The only state is the listener list, the live preview and the counter.
(function (root) {
'use strict';

const KINDS = Object.freeze(['preview', 'load', 'clear']);
const fns = [];
let live = null, version = 0;

function sender(from, who) {
  if (from === undefined || from === null) return null;
  if (typeof from !== 'string') throw new TypeError('TrussPreview.' + who + ': from must be a short string or left out');
  return from;
}
function designOf(design, who) {
  if (design === null || typeof design !== 'object') throw new TypeError('TrussPreview.' + who + ': design must be an object');
  return design;
}
function send(kind, design, from) {
  version++;
  const msg = Object.freeze({ kind, design, from, version });
  live = kind === 'preview' ? msg : null;
  fns.slice().forEach(f => { try { f(msg); } catch (e) { /* one bad listener never stops the others */ } });
  return msg;
}

const api = Object.freeze({
  KINDS,
  preview(design, from) { const d = designOf(design, 'preview'), s = sender(from, 'preview'); return send('preview', d, s); },
  load(design, from) { const d = designOf(design, 'load'), s = sender(from, 'load'); return send('load', d, s); },
  clear(from) { return send('clear', null, sender(from, 'clear')); },
  on(fn) { if (typeof fn !== 'function') throw new TypeError('TrussPreview.on: a listener must be a function'); if (!fns.includes(fn)) fns.push(fn); },
  off(fn) { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); },
  current: () => live,
  get version() { return version; },
});
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussPreview = api;
})(typeof window !== 'undefined' ? window : globalThis);
