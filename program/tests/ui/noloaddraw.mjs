// UI-I10 (#836): while there is no result, the results written over the drawing have no kg, no 'Infinity' and no pass or fail colour, in
// Truss 2D and in Truss 3D. Nothing loads the bridge here (a deck load of weight 0, or no books), so no
// value is marked and no words ask to fix one; a file with a marked value still says so. A loaded bridge keeps its kg, colours and ✓.
//   node tests/ui/noloaddraw.mjs
import { serve, browser, openPage, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('no load, on the drawing: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-noloaddraw-'));
const file = (name, bridge) => { const f = path.join(tmp, name + '.bridge.json'); fs.writeFileSync(f, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name, savedAt: new Date().toISOString(), bridge: Object.assign({ name, height: 60, panels: 4, load: { mBook1: 1.5, mBook2: 1, g: 9.81, nTruss: 2 } }, bridge) })); return f; };
const FILES = ana => [
  ['weight 0', file('Zero-' + ana, { anaMode: ana, loads: [{ type: 'point', x: 100, w: 0 }] })],
  ['no books', file('Books-' + ana, { anaMode: ana, load: { mBook1: 0, mBook2: 0, g: 9.81, nTruss: 2 } })],
  ['loaded', file('Loaded-' + ana, { anaMode: ana, loads: [{ type: 'point', x: 100, w: 5 }] })],
];
const open = async (p, f) => { await p.setInputFiles('#filePick', f); await p.waitForFunction(n => __dbg.S.name === n, path.basename(f, '.bridge.json'), { timeout: 10000 }); await p.waitForTimeout(700); };
// what is written on the 3D stage with its colour, on the 2D drawing (the HTML layer and the deflection callout), and the theme's colours
const look = p => p.evaluate(() => {
  const P = CanvasRenderingContext2D.prototype, f = P.fillText, d3 = [];
  P.fillText = function (t) { if (this.canvas.id === 'c3d') d3.push([String(t), this.fillStyle]); return f.apply(this, arguments); };
  try { TrussApp.redraw(); } finally { P.fillText = f; }
  const css = v => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.getElementById('c3d')).getPropertyValue(v).trim(); return c.fillStyle; };
  const ov = document.getElementById('resOv'), co = document.querySelector('#draw [data-callout="defl"]');
  return { d3, ink: css('--ink'), ok: css('--ok'), bad: css('--bad'), card: document.getElementById('resCard').textContent,
    ov: ov && !ov.hidden ? [...ov.children].map(e => [e.querySelector('b').textContent, e.querySelector('b').style.color, e.querySelector('span').textContent]) : null,
    call: co ? { text: co.textContent, stroke: co.querySelector('rect').getAttribute('stroke') } : null };
});
const pair = (l, small) => { const i = l.d3.findIndex(e => small.test(e[0])); return i > 0 ? [l.d3[i - 1][0], l.d3[i - 1][1], l.d3[i][0]] : null; };   // [big words, their colour, small words]
const errs = [];
const start = async q => { const p = await openPage(b, srv.url + (q || ''), { width: 1366, height: 768 }); p.on('pageerror', e => errs.push(String(e))); await p.evaluate(() => { __dbg.S.resOnDraw = true; }); return p; };

try {
  const p = await start();
  for (const [ana, view, cap, defl] of [['3d', 't:3', /^3D capacity/, /^3D deck deflection/], ['2d', 't:2', null, null]]) {
    for (const [what, f] of FILES(ana)) {
      await open(p, f); await p.evaluate(v => { const e = document.querySelector(`[data-sw="${v}"]`); if (e) e.click(); }, view); await p.waitForTimeout(500);
      const l = await look(p), tag = `${view === 't:2' ? 'Truss 2D' : 'Truss 3D'}, ${what}`;
      if (cap) {
        const c = pair(l, cap), d = pair(l, defl), say = JSON.stringify([c, d, l.ink]);
        if (what === 'loaded') check(`${tag}: kg and the pass or fail colour, as before`, !!c && /^[\d.]+ kg$/.test(c[0]) && /needs [\d.]+$/.test(c[2]) && [l.ok, l.bad].includes(c[1]) && !!d && [l.ok, l.bad].includes(d[1]), say);
        else {
          check(`${tag}: a dash and 'no result' in ink, no kg, no Infinity`, !!c && c[0] === '—' && /capacity · no result$/.test(c[2]) && c[1] === l.ink && !l.d3.some(e => /Infinity|NaN|\d kg/.test(e[0])), say);
          check(`${tag}: the deflection is in ink`, !!d && /^D 0\.000 mm$/.test(d[0]) && d[1] === l.ink, say);
        }
      } else {
        const say = JSON.stringify([l.ov, l.call]), box = r => (l.ov || []).find(e => r.test(e[2]));
        const c = box(/^capacity/), once = !box(/^deflection/);   // the deflection is in its callout only (UI-A13 1.5.60, #860)
        if (what === 'loaded') check(`${tag}: kg, colours and the callout's ✓ or ✕, as before`, !!c && /^[\d.]+ kg$/.test(c[0]) && /var\(--(ok|bad)\)/.test(c[1]) && once && /✓|✕/.test(l.call.text) && /--(ok|bad)/.test(l.call.stroke), say);
        else {
          check(`${tag}: a dash and 'no result' in ink; nothing to fix is marked, so nothing says so`, !!c && c[0] === '—' && c[2] === 'capacity · no result' && c[1] === 'var(--ink)' && once, say);
          check(`${tag}: the deflection callout has no ✓, ✕, pass or fail colour`, !!l.call && !/✓|✕/.test(l.call.text) && l.call.stroke === 'var(--ink)', say);
        }
      }
    }
  }
  await p.close();
  // a value outside its limits (behind ?limits=1): there is one to fix, and the words still say so, in 2D and in 3D
  const q = await start('?limits=1');
  await open(q, file('Marked', { anaMode: '3d', mat: { E: 99999 } })); await q.evaluate(() => document.querySelector('[data-sw="t:3"]').click()); await q.waitForTimeout(500);
  const m = await look(q), c = pair(m, /^3D capacity/), o = (m.ov || []).find(e => /^capacity/.test(e[2]));
  check('a marked value, Truss 3D: a dash in ink, and the words say to fix it', !!c && c[0] === '—' && c[1] === m.ink && /no result \(fix the marked values\)$/.test(c[2]), JSON.stringify([c, m.card]));
  check('a marked value, 2D: the same words', !!o && o[0] === '—' && /no result \(fix the marked values\)$/.test(o[2]), JSON.stringify(o));
  await q.close();
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} no-load drawing checks pass`);
process.exit(bad.length ? 1 : 0);
