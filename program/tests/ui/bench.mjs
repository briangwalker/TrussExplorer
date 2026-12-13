// The gallery as a TEST BENCH, part 1 (UIE-21, TE-B-1395; TE-B-1310 (b); UI-G1, UI-G3, UI-G4, UI-K4, UI-K5).
// Every piece in docs/pieces.md, in each state it has, in every built-in theme, light and dark, on the real built page
// (?gallery=1). Each state is set the way the program sets it: the builder's own option, or a real event (the mouse
// pointing at it, the mouse button held down on it, Tab / a click giving it keyboard focus, a click on its opener).
// Nothing is hand-drawn: the cells are made by TrussPieces / TrussInputs / TrussSheets (src/gallery.js benchRows()).
// Part 1b (QA TE-B-1317): every piece x state x theme, light and dark, MEASURED AS TEXT, one file per theme in
// tests/bench/out/ (git-ignored; the bench writes its own .gitignore there), compared with the committed baseline in
// tests/bench/baseline/. A line per cell: the aria snapshot (role, name, state), the text's worst contrast on real pixels
// (the text made see-through, the background screenshotted, the worst pixel under the text box), the focus ring on real
// pixels (focused minus unfocused: shown or not, and its best contrast against what it covers), a greyscale flag (does the
// state still differ from the row's first state with the colour taken away), the Tab-order number of a focus cell, and
// whether the piece is shown and fits the width at 200 % zoom (683 x 450) and at 360 px wide.
// Part 1c (TE-B-1459): the same file on every machine. WHY it differed (Black Hat, 25/28): the Notebook themes move a
// stick or chip on hover and press with 120 ms transitions, and the bench read the text's box while one was still running,
// so a slower or busier machine measured a box 1-2 px off and got other pixels under it (4.1 or 6.7:1 for the same hover).
// Now every running animation and transition is finished before anything is read or shot (settle()), so the bench reads
// the state's resting look. On top of that each contrast carries its band at the rule's limit (text: 4.5:1 and 3:1; ring:
// 3:1), and the compare allows a number to move by up to ±0.2 inside the same band; any band change, and every other
// column, must match exactly, so a text that drops under its limit still fails.
// FIXED: viewport 1366 x 900 (and 683 x 450, 360 x 800), device scale 1, light then dark colour scheme, the six built-in
// themes from the built page, their own fonts and pictures (data URIs inside the theme CSS), Google Fonts answered empty,
// no random input anywhere (the 'generated' Notebook pictures are committed files). NOT FIXED: the machine's own fallback
// fonts and its text smoothing (only text in a font the theme doesn't carry), and Chromium's version (the one installed
// here); those move a number by a few hundredths, which the ±0.2 allows.
// The greyscale flag (TE-B-1459, second step): one cut at 0.5 % flipped on CI for a state a few pixels from it, so it has
// three bands (SAME AS under 0.25 %, NEAR, differs from 0.75 %) and NEAR matches either side. The baseline is the CI
// machine's (the pinned Playwright's Chromium, npm ci): a mismatch keeps the run's files in tests/shots/bench/, which the
// bench job uploads when it fails, and those are what the baseline is taken from when only the machine differs.
// When a change is meant to move the numbers: BENCH_UPDATE=1 node tests/ui/bench.mjs writes the baseline; commit it with
// the change, so the PR's diff shows exactly what moved. The results pieces from a real solve are part 2 (UIE-22).
//   node tests/ui/bench.mjs        (run_all.sh: --part bench; it is never inside the parts that always run, TE-B-1313)
import { serve, browser, checker } from './harness.mjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs');
// The pieces docs/pieces.md lists (first column of its piece tables), and the bench row that shows each one.
// A piece added to pieces.md and not to the bench fails the first check below, so the bench can't fall behind the list.
const BENCH_OF = {
  'Theme tokens': null,             // not a control: the gallery's tokens item shows every token and its contrast
  'Picture layer': null,            // not a control: every window cell sits over it (UI-A3)
  'Window': 'window', 'Edge tab': 'window', 'Stick button, icon button, chip': ['stick', 'icon', 'chip'], 'Toggle': 'toggle', 'Tabs': 'tabs',
  'Slider': 'slider', 'Results card': 'results', 'Pop-up': 'popup', 'Table (0.2.1, an APG grid)': 'table',
  'Sheet / dialog': 'sheet', 'Toast': 'sheet', 'Number box + stepper': 'number',
  '✎ value editor': null,           // a movable dialog over the Inputs: part 2 (UIE-22), with the Inputs page it belongs to
};
const md = fs.readFileSync(path.join(DOCS, 'pieces.md'), 'utf-8');
const listed = md.split('\n').filter(l => /^\| [^|-][^|]*\| `?[a-zA-Z—(]/.test(l) && !/^\| (Piece|Rule|#) /.test(l) && !/^\| (\*\*)?(UI|ART|CODE|G\d)/.test(l)).map(l => l.split('|')[1].trim());

const BENCH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bench');
const OUT = path.join(BENCH, 'out'), BASE = path.join(BENCH, 'baseline');
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, '.gitignore'), '*\n');
const lines = {};      // theme -> scheme -> [{ key, cols }]
const tabNo = {};      // cell key -> its place in the Tab walk
const fit = {};        // theme|scheme|key -> { z200, w360 }

const srv = await serve(undefined, { shell: true });
const b = await browser();
// the pixel reader: a blank page that decodes the PNG screenshots with a canvas and measures them (WCAG luminance)
const dp = await b.newPage();
await dp.evaluate(() => {
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => { const [h, l] = [a, b].sort((x, y) => y - x); return (h + 0.05) / (l + 0.05); };
  const load = async b64 => { const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0); return { w: img.width, h: img.height, d: x.getImageData(0, 0, img.width, img.height).data }; };
  const box = (im, r) => { const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y)); return { x0, y0, x1: Math.min(im.w, Math.ceil(r.x + r.w)), y1: Math.min(im.h, Math.ceil(r.y + r.h)) }; };
  const grey = (im, r) => { const k = box(im, r), g = []; for (let y = k.y0; y < k.y1; y++) for (let x = k.x0; x < k.x1; x++) { const i = (y * im.w + x) * 4; g.push(Math.round(255 * L(im.d[i], im.d[i + 1], im.d[i + 2]))); } return { w: k.x1 - k.x0, h: k.y1 - k.y0, g }; };
  window.__refs = {};
  window.__measure = async ({ A, B, C, tRect, txt, color, ref, isRef, noGrey }) => {
    const a = await load(A), out = {};
    if (B && txt) {          // the text's worst contrast: text colour (laid over each pixel if see-through) on the real background
      const bb = await load(B), k = box(bb, txt), m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/.exec(color) || [0, 0, 0, 0, 1];
      const [r, g, bl, al] = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]; let worst = Infinity;
      for (let y = k.y0; y < k.y1; y++) for (let x = k.x0; x < k.x1; x++) { const i = (y * bb.w + x) * 4, p = [bb.d[i], bb.d[i + 1], bb.d[i + 2]];
        worst = Math.min(worst, ratio(L(al * r + (1 - al) * p[0], al * g + (1 - al) * p[1], al * bl + (1 - al) * p[2]), L(...p))); }
      out.text = isFinite(worst) ? worst.toFixed(1) + ':1 ' + (worst >= 4.5 ? '(4.5+)' : worst >= 3 ? '(3-4.5)' : '(UNDER 3)') : '–';
    } else out.text = '–';
    if (C) {                 // the focus ring: the pixels focus changed, around the piece; its best contrast against what was there
      const c = await load(C), pad = { x: tRect.x - 6, y: tRect.y - 6, w: tRect.w + 12, h: tRect.h + 12 }, k = box(a, pad); let n = 0, best = 0;
      for (let y = k.y0; y < k.y1; y++) for (let x = k.x0; x < k.x1; x++) { const i = (y * a.w + x) * 4;
        if (Math.abs(a.d[i] - c.d[i]) + Math.abs(a.d[i + 1] - c.d[i + 1]) + Math.abs(a.d[i + 2] - c.d[i + 2]) < 30) continue;
        n++; best = Math.max(best, ratio(L(a.d[i], a.d[i + 1], a.d[i + 2]), L(c.d[i], c.d[i + 1], c.d[i + 2]))); }
      out.ring = n >= 8 ? `shown, ${best.toFixed(1)}:1 ${best >= 3 ? '(3+)' : '(UNDER 3)'}` : 'NOT SHOWN';
    } else out.ring = '–';
    const gr = grey(a, { x: tRect.x - 6, y: tRect.y - 6, w: tRect.w + 12, h: tRect.h + 12 });   // with room for a ring drawn outside
    if (noGrey) out.grey = '–';
    else if (isRef) { window.__refs[ref.key] = gr; out.grey = 'reference'; }
    else { const r0 = window.__refs[ref.key];
      if (!r0) out.grey = '–';
      else { const w = Math.min(r0.w, gr.w), h = Math.min(r0.h, gr.h); let n = 0;   // over the box both have, from the top left
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(gr.g[y * gr.w + x] - r0.g[y * r0.w + x]) > 24) n++;
        // three bands, not one cut at 0.5 %: a state a few pixels from the line reads either way on another Chromium or
        // another machine's text smoothing (blueprint's switch hover: 0.43 % here, over 0.5 % in CI), so 0.25-0.75 % is NEAR
        const fr = n / Math.max(1, w * h);
        out.grey = fr >= 0.0075 ? `differs from ${ref.st}` : fr < 0.0025 ? `SAME AS ${ref.st}` : `NEAR ${ref.st}`; } }
    return out;
  };
});
// what to measure on a cell: the piece's box and its first visible text's box (both relative to the cell), the text colour
const where = (p, sel, target) => p.evaluate(({ sel, target }) => {
  const cell = document.querySelector(sel), t = cell.querySelector(target), cr = cell.getBoundingClientRect();
  const rel = r => ({ x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height }), tr = t.getBoundingClientRect();
  let txt = null, el = null;
  if (t.matches('input')) { const cs = getComputedStyle(t), pl = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), pt = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
    if (t.value) { el = t; txt = { x: tr.left - cr.left + pl, y: tr.top - cr.top + pt, w: tr.width - 2 * pl, h: tr.height - 2 * pt }; } }
  else { const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() && n.parentElement.getClientRects().length && getComputedStyle(n.parentElement).visibility !== 'hidden' ? 1 : 3 });
    // the text's box, cut to its own element's box and the piece's (a cut-off title's text runs on under its neighbours)
    const n = w.nextNode(); if (n) { const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(), pr = n.parentElement.getBoundingClientRect();
      const x0 = Math.max(r.left, pr.left, tr.left), y0 = Math.max(r.top, pr.top, tr.top), x1 = Math.min(r.right, pr.right, tr.right), y1 = Math.min(r.bottom, pr.bottom, tr.bottom);
      if (x1 > x0 && y1 > y0) { el = n.parentElement; txt = { x: x0 - cr.left, y: y0 - cr.top, w: x1 - x0, h: y1 - y0 }; } } }
  if (el) el.setAttribute('data-bench-text', '');
  return { tRect: rel(tr), txt, color: el ? getComputedStyle(el).color : '' };
}, { sel, target });
const hideText = (p, on) => p.evaluate(on => document.querySelectorAll('[data-bench-text]').forEach(e => {
  if (on) { e.style.setProperty('color', 'transparent', 'important'); e.style.setProperty('-webkit-text-fill-color', 'transparent', 'important'); e.style.setProperty('text-shadow', 'none', 'important'); }
  else { e.style.removeProperty('color'); e.style.removeProperty('-webkit-text-fill-color'); e.style.removeProperty('text-shadow'); e.removeAttribute('data-bench-text'); } }), on);
// finish every running animation and transition (hover lift, press, a pop-up opening), so what is read is the state's
// resting look, not a frame that depends on how fast this machine is (TE-B-1459). Endless ones can't finish: left alone.
const settle = p => p.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch (e) { /* infinite */ } }));
const shot = async (p, sel) => (await p.locator(sel).screenshot({ animations: 'disabled' })).toString('base64');
const check = checker('bench: ');
// a line matches the baseline when it is the same with every contrast number taken out (so its band, and every other
// column, are exactly the same) and each number is within TOL of the baseline's (TE-B-1459)
const TOL = 0.2, NUM = /(\d+\.\d):1/g;
// The greyscale column: 'NEAR x' (0.25-0.75 % of the box differs, see grey above) matches 'SAME AS x' and 'differs from x'
// on the other side; SAME AS against differs never matches.
const GREY = /grey (?:SAME AS|differs from|NEAR) /;
const greyOk = (a, c) => { const g = s => (s.match(/grey (SAME AS|differs from|NEAR) /) || [])[1];
  const x = g(a), y = g(c); return x === y || x === 'NEAR' || y === 'NEAR'; };
const sameLine = (a, c) => { if (!greyOk(a, c)) return false;
  if (a.replace(NUM, '#:1').replace(GREY, 'grey ~ ') !== c.replace(NUM, '#:1').replace(GREY, 'grey ~ ')) return false;
  const x = [...a.matchAll(NUM)].map(m => +m[1]), y = [...c.matchAll(NUM)].map(m => +m[1]);
  return x.every((v, i) => Math.abs(v - y[i]) <= TOL + 1e-9); };
const base = srv.url.replace(/\?.*$/, '');

try {
  check('docs/pieces.md lists the pieces (the table was read)', listed.length >= 12, listed.join(' | '));
  const unknown = listed.filter(n => !(n in BENCH_OF));
  check('every piece in docs/pieces.md has a bench row, or a stated reason it has none', unknown.length === 0, unknown.join(' | '));

  for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await p.goto(base + '?gallery=1', { waitUntil: 'load' });
    await p.waitForFunction(() => window.TrussGallery && TrussGallery.active && document.querySelector('#gallery .g-bench'));
    await p.waitForTimeout(800);
    const rows = await p.evaluate(() => [...document.querySelectorAll('#gallery .g-bench [data-bench-piece]')].map(r => r.dataset.benchPiece));
    if (scheme === 'light') {
      const want = [...new Set(Object.values(BENCH_OF).flat().filter(Boolean))];
      check('the bench has a row for every listed piece', want.every(w => rows.includes(w)), want.filter(w => !rows.includes(w)).join(', '));
    }
    const lsBefore = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
    const themes = await p.evaluate(() => (window.__shell ? __shell.themes : []).filter(t => !t.file).map(t => t.id));
    check(`${scheme}: the theme chips are there (the shell's no-save door)`, themes.length >= 2 && themes.includes('wireframe') && themes.includes('og'), themes.join(','));
    const cells = await p.evaluate(() => [...document.querySelectorAll('#gallery .g-bc')].map(c => ({ key: c.dataset.bench, how: c.dataset.benchHow, target: c.dataset.benchTarget })));
    const keyCells = cells.filter(c => c.how === 'key').map(c => c.key);

    for (const theme of themes) {
      await p.click(`#gallery [data-act="theme:${theme}"]`); await p.waitForTimeout(250);
      const bad = [], rec = ((lines[theme] = lines[theme] || {})[scheme] = []);
      let refRow = null, refSt = null;
      const measure = async (c, sel, C, noGrey) => {   // the cell as it is now (its state applied), measured as text
        const row = c.key.slice(0, c.key.indexOf(':')), st = c.key.slice(c.key.indexOf(':') + 1), isRef = row !== refRow;
        if (isRef) { refRow = row; refSt = st; }
        await settle(p);
        const w = await where(p, sel, c.target), A = await shot(p, sel);
        const color = w.txt ? await p.evaluate(() => { const e = document.querySelector('[data-bench-text]'); return e ? getComputedStyle(e).color : ''; }) : '';
        let B = null; if (w.txt) { await hideText(p, true); await settle(p); B = await shot(p, sel); }
        await hideText(p, false);
        const aria = (await p.locator(`${sel} ${c.target}`).first().ariaSnapshot().catch(() => '')).split('\n').map(l => l.trim().replace(/^- /, '')).filter(Boolean).join(' / ');
        const m = await dp.evaluate(a => window.__measure(a), { A, B, C, tRect: w.tRect, txt: w.txt, color: color || w.color, ref: { key: theme + scheme + row, st: refSt }, isRef, noGrey });
        rec.push({ key: c.key, cols: [aria.length > 200 ? aria.slice(0, 199) + '…' : aria || '(no aria)', 'text ' + m.text, 'ring ' + m.ring, 'grey ' + m.grey] });
      };
      for (const c of cells) {
        const sel = `#gallery .g-bc[data-bench="${c.key}"]`;
        await p.locator(sel).scrollIntoViewIfNeeded();
        const tgt = p.locator(`${sel} ${c.target}`).first();
        const st = c.key.slice(c.key.indexOf(':') + 1);
        // the state the builder set, read off the element the program would read it from
        const built = await p.evaluate(({ sel, target, st }) => {
          const cell = document.querySelector(sel), t = cell.querySelector(target); if (!t) return 'no target';
          const r = t.getBoundingClientRect(), cs = getComputedStyle(t), shown = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
          if (st === 'closed') return t.hidden && !shown ? '' : 'pop-up not closed';
          if (!shown) return 'not visible';
          const a = t.getAttribute('aria-pressed') || t.getAttribute('aria-checked');
          if (st === 'on' && a !== 'true') return 'not on';
          if (/^(off|normal|hover|focus|pressed)$/.test(st) && a === 'true') return 'already on';
          if (st === 'disabled' && !t.disabled) return 'not disabled';
          if (st !== 'disabled' && t.disabled) return 'disabled';
          if (st === 'lit row' && !cell.querySelector('tr[aria-selected="true"]')) return 'no lit row';
          if (st === 'swept' && !cell.querySelector('.te-slider[data-swept]')) return 'not swept';
          if (st === 'past a course rule' && !cell.querySelector('.te-slider[data-over="rule"]')) return 'not marked past the rule';
          if (st === 'at the wall' && !cell.querySelector('.te-slider[data-wall="lo"]')) return 'not at the wall';
          if (/\((W|I)\)$/.test(st) && t.dataset.state !== st.slice(-2, -1)) return 'window state ' + t.dataset.state;
          if (/\(T\)$/.test(st) && !cell.querySelector('.s-pan[hidden]')) return 'window not closed to its tab';
          if (st === 'sheet closed' && cell.querySelector('dialog[open]')) return 'sheet open';
          if (st === 'passes' && !/PASSES/.test(t.textContent)) return 'no PASSES';
          if (st === 'fails' && !/FAILS/.test(t.textContent)) return 'no FAILS';
          if (st === 'unstable' && !/UNSTABLE/.test(t.textContent)) return 'no UNSTABLE';
          return '';
        }, { sel, target: c.target, st });
        if (built) { bad.push(`${c.key}: ${built}`); continue; }
        if (c.how === 'pointer') {          // a real pointer over it
          await tgt.hover();
          if (!(await tgt.evaluate(e => e.matches(':hover')))) bad.push(`${c.key}: not hovered`);
          await measure(c, sel);
        } else if (c.how === 'press') {     // the button held down, then let go somewhere else, so no click (nothing toggles)
          await tgt.hover(); await p.mouse.down();
          if (!(await tgt.evaluate(e => e.matches(':active')))) bad.push(`${c.key}: not active while held`);
          await measure(c, sel);
          await p.mouse.move(2, 2); await p.mouse.up();
        } else if (c.how === 'key') {       // a click on the cell, outside the piece: keyboard focus, ring shown
          await p.mouse.move(2, 2);
          await settle(p); const C = await shot(p, sel);     // the same cell unfocused, for the ring
          await p.click(`${sel} > .g-lab`);
          const f = await tgt.evaluate(e => e === document.activeElement && e.matches(':focus-visible'));
          if (!f) bad.push(`${c.key}: no keyboard focus`);
          await measure(c, sel, C);
          await p.keyboard.press('Escape');
        } else if (c.how === 'built') await measure(c, sel);
        else if (c.how === 'click') {       // the piece's own opener, a real click (no greyscale flag: the state is elsewhere)
          if (c.key === 'popup:open') {
            await p.click(`${sel} [data-bench-pop]`);
            if (!(await p.isVisible('#b-pop-o'))) bad.push(`${c.key}: did not open`);
            await measure(c, sel, null, true);
            await p.keyboard.press('Escape');
            if (await p.isVisible('#b-pop-o')) bad.push(`${c.key}: Esc did not close it`);
          } else if (c.key === 'sheet:toast') {
            await measure(c, sel, null, true);
            await tgt.click();
            if (!(await p.evaluate(() => { const t = document.querySelector('.te-toast'); return !!t && !t.hidden; }))) bad.push(`${c.key}: no toast`);
          }
        }
        await p.mouse.move(2, 2);
      }
      // the sheet opens with its own opener and Esc closes it (once per theme)
      await p.click('#b-sheet-open');
      const opened = await p.evaluate(() => document.getElementById('b-sheet').open);
      await p.keyboard.press('Escape');
      if (!opened || await p.evaluate(() => document.getElementById('b-sheet').open)) bad.push('sheet: open / Esc');
      check(`${scheme}, ${theme}: every piece shows in each of its ${cells.length} states, each set the program's way`, bad.length === 0, bad.slice(0, 5).join(' | ') + (bad.length > 5 ? ` (+${bad.length - 5})` : ''));
    }

    // the keyboard: Tab from the bench's first stop reaches every focus cell's piece (UI-K4, UI-K5)
    if (scheme === 'light') {
      const reached = new Set();
      await p.evaluate(() => { const f = document.querySelector('#gallery .g-bench button:not([disabled]), #gallery .g-bench [tabindex="0"]'); f.focus(); });
      for (let i = 0; i < 400; i++) {
        const k = await p.evaluate(() => { const a = document.activeElement, c = a && a.closest('.g-bc'); if (!a || !a.closest('.g-bench')) return null;
          return c && c.dataset.benchHow === 'key' && a.matches(c.dataset.benchTarget) && a.matches(':focus-visible') ? c.dataset.bench : ''; });
        if (k === null) break; if (k && !reached.has(k)) tabNo[k] = reached.size + 1; if (k) reached.add(k);
        await p.keyboard.press('Tab');
      }
      const missed = keyCells.filter(k => !reached.has(k));
      check('Tab alone reaches every focus cell\'s piece, its ring showing (UI-K4, UI-K5)', missed.length === 0, missed.join(', '));
    }
    const lsAfter = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
    check(`${scheme}: the bench saved nothing (UI-G4)`, lsAfter === lsBefore);
    check(`${scheme}: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
    console.log(`bench ${scheme}: ${themes.length} themes x ${cells.length} piece states (${rows.length} pieces)`);
    await p.close();
    // 200 % zoom (the 1366 px screen at 200 %: 683 x 450) and a 360 px phone: is each piece shown, and inside the width?
    for (const [tag, vp] of [['200%', { width: 683, height: 450 }], ['360px', { width: 360, height: 800 }]]) {
      const q = await b.newPage({ viewport: vp, colorScheme: scheme });
      await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
      await q.goto(base + '?gallery=1', { waitUntil: 'load' });
      await q.waitForFunction(() => window.TrussGallery && TrussGallery.active && document.querySelector('#gallery .g-bench'));
      for (const theme of themes) {
        await q.click(`#gallery [data-act="theme:${theme}"]`); await q.waitForTimeout(150);
        const g = await q.evaluate(() => { const W = document.documentElement.clientWidth, side = document.documentElement.scrollWidth > W ? ', page scrolls sideways' : '';
          return [...document.querySelectorAll('#gallery .g-bc')].map(c => { const t = c.querySelector(c.dataset.benchTarget), r = t && t.getBoundingClientRect();
            const shown = !!r && r.width > 0 && r.height > 0 && getComputedStyle(t).visibility !== 'hidden';
            return [c.dataset.bench, !t ? 'no piece' : t.hidden ? 'hidden (closed)' : !shown ? 'NOT SHOWN' : (r.left >= -0.5 && r.right <= W + 0.5 ? 'shown, fits' : 'shown, CUT OFF') + side]; }); });
        for (const [k, v] of g) (fit[`${theme}|${scheme}|${k}`] = fit[`${theme}|${scheme}|${k}`] || {})[tag] = v;
      }
      await q.close();
    }
  }
  // the text files: one per theme, light then dark; compared with the committed baseline (BENCH_UPDATE=1 writes it)
  const update = process.env.BENCH_UPDATE === '1';
  if (update) fs.mkdirSync(BASE, { recursive: true });
  for (const theme of Object.keys(lines)) {
    const txt = [`# Test bench measurements, theme ${theme} (UIE-21, TE-B-1395; QA TE-B-1317). Made by tests/ui/bench.mjs; don't edit by hand. Every running transition is finished before a cell is read; a contrast may move ±0.2 inside its band (TE-B-1459); greyscale NEAR (0.25-0.75 %) matches either side.`,
      '# scheme | piece:state | aria (role "name" [state]) | text: worst contrast on real pixels (its band: 4.5+, 3-4.5, UNDER 3) | focus ring on real pixels (3+ or UNDER 3) | greyscale vs the row\'s first state (SAME AS under 0.25 %, NEAR, differs from 0.75 %) | Tab no. | 200 % zoom | 360 px']
      .concat(...['light', 'dark'].filter(sc => lines[theme][sc]).map(sc => lines[theme][sc].map(r => {
        const f = fit[`${theme}|${sc}|${r.key}`] || {};
        return [sc, r.key, ...r.cols, 'tab ' + (tabNo[r.key] || '–'), '200% ' + (f['200%'] || '?'), '360px ' + (f['360px'] || '?')].join(' | ');
      }))).join('\n') + '\n';
    fs.writeFileSync(path.join(OUT, theme + '.txt'), txt);
    const bf = path.join(BASE, theme + '.txt');
    if (update) { fs.writeFileSync(bf, txt); check(`${theme}: measurements written as the new baseline (BENCH_UPDATE=1)`, true); continue; }
    const was = fs.existsSync(bf) ? fs.readFileSync(bf, 'utf-8') : null;
    const wl = was === null ? [] : was.split('\n'), nl = txt.split('\n');
    const diff = was === null ? ['no baseline: run BENCH_UPDATE=1 node tests/ui/bench.mjs'] : (wl.length !== nl.length ? [`${wl.length} lines in the baseline, ${nl.length} now`] : [])
      .concat(wl.map((l, i) => [l, nl[i]]).filter(([a, c]) => c !== undefined && !sameLine(a, c)).map(([a, c]) => `was: ${a} / now: ${c}`));
    // a mismatch keeps this machine's file in tests/shots/bench/, which CI uploads when the job fails, so the baseline
    // can be compared with (or taken from) the CI machine's own run
    if (diff.length) { const kept = path.join(BENCH, '..', 'shots', 'bench'); fs.mkdirSync(kept, { recursive: true }); fs.writeFileSync(path.join(kept, theme + '.txt'), txt); }
    check(`${theme}: the measurements as text match the baseline (tests/bench/baseline/${theme}.txt; contrasts ±${TOL} inside their band)`, diff.length === 0, diff.slice(0, 3).join(' || ') + (diff.length > 3 ? ` (+${diff.length - 3} lines)` : ''));
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} bench checks pass`);
process.exit(bad.length ? 1 : 0);
