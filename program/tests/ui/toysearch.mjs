// RMA-82 (board TE-B-1935; Brian D57, D58.0 a, rule 3i): the toy search, src/toysearch.js (TrussToySearch).
// (1) Without ?toy=search the toy adds no #toySearch element and no event listener. A wrapper on addEventListener installed before
//     load records where each call came from; a call whose stack runs through the toy's own <script> lines in index.html is the toy's.
//     (With the flag the same wrapper does see the toy's listeners, so the count can't pass by being blind.)
// (2) With the flag, in Wireframe and in Notebook + Calculator: each of the 12 targets, found by one of its words and chosen from the
//     results, lands on its place with its control on screen (the top thing at its centre, not under the box) and ringed in a 3 px
//     outline. Esc clears the ring; the ring also goes by itself after 3 s.
// (3) Typing searches and showing results change nothing: S and localStorage are byte-identical before and after.
import fs from 'fs';
import path from 'path';
import { serve, browser, checker, waitRows, ROOT } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();

// the toy's lines in the built page (build.py puts each module in its own <script>)
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').split('\n');
const first = html.findIndex(l => l.includes('===== TOY SEARCH (RMA-82')) + 1;
let last = first; while (last < html.length && !html[last - 1].includes('})(typeof window')) last++;
check('the toy is in the built page as its own lines', first > 0 && last > first, `lines ${first}-${last}`);

// a frame from <anonymous> is Playwright's own injected script: its line numbers can fall inside the toy's range, so it never counts
const WRAP = ([lo, hi]) => {
  window.__toyAdds = 0;
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (...a) {
    const st = String(new Error().stack || '').split('\n').slice(2);
    if (st.some(f => { const m = !f.includes('<anonymous>') && /:(\d+):\d+\)?\s*$/.exec(f); return m && +m[1] >= lo && +m[1] <= hi; })) window.__toyAdds++;
    return add.apply(this, a);
  };
};
async function open(q) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.addInitScript(WRAP, [first, last]);
  await p.goto(srv.url + q, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
  await waitRows(p);
  return p;
}
const snap = p => p.evaluate(() => JSON.stringify(__dbg.S) + '\n' + JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
async function settled(p) {   // the starter sweep and the backups settle after load: wait until two readings 1 s apart agree
  let a = await snap(p);
  for (let i = 0; i < 15; i++) { await p.waitForTimeout(1000); const c = await snap(p); if (c === a) return c; a = c; }
  return a;
}

try {
  // ---- (1) without the flag
  const off = await open('');
  const o = await off.evaluate(() => ({ el: !!document.getElementById('toySearch'), adds: window.__toyAdds, g: typeof TrussToySearch, on: TrussToySearch.on }));
  check('no flag: no #toySearch element', !o.el);
  check('no flag: the toy adds no event listener', o.adds === 0, `toy listeners: ${o.adds}`);
  check('no flag: TrussToySearch is there and says it is off', o.g === 'object' && o.on === false);
  check('no flag: no page errors', off.errs.length === 0, off.errs.join(' | '));
  await off.close();

  // ---- (2) with the flag
  const p = await open('?toy=search');
  const w = await p.evaluate(() => ({ el: !!document.getElementById('toySearch'), adds: window.__toyAdds, n: TrussToySearch.targets.length,
    label: (document.querySelector('label[for="toySearchIn"]') || {}).textContent, type: (document.getElementById('toySearchIn') || {}).type }));
  check('flag: the box is there, with a visible label on a search field', w.el && w.label === 'Search (toy)' && w.type === 'search', JSON.stringify(w));
  check('flag: the wrapper sees the toy\'s listeners (so the no-flag count of 0 is real)', w.adds > 0, `toy listeners: ${w.adds}`);
  check('flag: 12 hand-written targets', w.n === 12);

  // (3) typing changes nothing
  const before = await settled(p);
  for (const q of ['sweep', 'h', 'bridge file', 'zzz', 'THE', '3d']) { await p.fill('#toySearchIn', q); await p.waitForTimeout(60); }
  const shown = await p.evaluate(() => document.querySelectorAll('#toySearchList button').length);
  await p.fill('#toySearchIn', ''); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  const after = await snap(p);
  check('typing searches and showing results: S and localStorage byte-identical', before === after, before === after ? '' : `${before.length} vs ${after.length} bytes`);
  check('a query that matches nothing shows no results, without an error', await p.evaluate(() => TrussToySearch.match('zzz').length === 0) && shown >= 0);

  const targets = await p.evaluate(() => TrussToySearch.targets.map(t => ({ say: t.say, go: t.go, ring: t.ring, word: t.words[0] })));
  const reset = async () => {
    await p.keyboard.press('Escape');
    await p.evaluate(() => { TrussToySearch.clearRing(); const d = document.getElementById('dockBtn'); if (d && d.getAttribute('aria-expanded') === 'true') d.click(); });
    await p.fill('#toySearchIn', ''); await p.waitForTimeout(150);
  };
  for (const theme of ['wireframe', 'notebook-calc']) {
    await p.evaluate(id => __shell.applyTheme(id, { save: false }), theme); await p.waitForTimeout(300);
    for (const t of targets) {
      await reset();
      await p.click('#toySearchIn'); await p.keyboard.type(t.word); await p.waitForTimeout(80);
      const pick = await p.evaluate(say => { const b = [...document.querySelectorAll('#toySearchList button')].find(x => x.textContent === say); if (!b) return false; b.click(); return true; }, t.say);
      await p.waitForTimeout(450);
      const r = await p.evaluate(t => {
        const el = document.querySelector(t.ring); if (!el) return { gone: true };
        const c = el.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2, top = document.elementFromPoint(x, y);
        return { place: __shell.state.place, w: Math.round(c.width), inView: c.width > 0 && c.height > 0 && x > 0 && y > 0 && x < innerWidth && y < innerHeight,
          onTop: !!top && (top === el || el.contains(top)), ring: el.style.outline, ow: getComputedStyle(el).outlineWidth };
      }, t);
      const ok = pick && !r.gone && (!t.go || r.place === t.go) && r.inView && r.onTop && /^3px solid/.test(r.ring) && /var\(--te-focus/.test(r.ring) && r.ow === '3px';
      check(`${theme}: '${t.word}' finds '${t.say}', lands on ${t.go || 'the same place'} with ${t.ring} on screen and ringed`, ok, ok ? '' : JSON.stringify({ pick, ...r }));
    }
  }
  // Esc clears the ring; Enter on the field picks the first result; the ring goes by itself after 3 s
  await reset();
  await p.click('#toySearchIn'); await p.keyboard.type('panels'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const ringOn = await p.evaluate(() => document.getElementById('panels').style.outline);
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  const ringOff = await p.evaluate(() => document.getElementById('panels').style.outline);
  check('Enter picks the first result; Esc clears the ring', /^3px solid/.test(ringOn) && ringOff === '', JSON.stringify([ringOn, ringOff]));
  await p.fill('#toySearchIn', 'height'); await p.keyboard.press('Enter'); await p.waitForTimeout(3300);
  check('the ring goes by itself after 3 s', await p.evaluate(() => document.getElementById('height').style.outline === ''));
  check('flag: no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();
} catch (e) { check('toysearch.mjs ran to the end', false, String(e && e.stack || e)); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} toy search checks pass`);
process.exit(bad.length ? 1 : 0);
