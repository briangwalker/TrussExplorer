// The gallery as a TEST BENCH, part 1 (UIE-21, TE-B-1395; TE-B-1310 (b); UI-G1, UI-G3, UI-G4, UI-K4, UI-K5).
// Every piece in docs/pieces.md, in each state it has, in every built-in theme, light and dark, on the real built page
// (?gallery=1). Each state is set the way the program sets it: the builder's own option, or a real event (the mouse
// pointing at it, the mouse button held down on it, Tab / a click giving it keyboard focus, a click on its opener).
// Nothing is hand-drawn: the cells are made by TrussPieces / TrussInputs / TrussSheets (src/gallery.js benchRows()).
// Part 2 (UIE-22) prints the measurements as text (contrast on real pixels, aria snapshot, 200 % zoom, 360 px) with a baseline.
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

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('bench: ');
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
      const bad = [];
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
        } else if (c.how === 'press') {     // the button held down, then let go somewhere else, so no click (nothing toggles)
          await tgt.hover(); await p.mouse.down();
          if (!(await tgt.evaluate(e => e.matches(':active')))) bad.push(`${c.key}: not active while held`);
          await p.mouse.move(2, 2); await p.mouse.up();
        } else if (c.how === 'key') {       // a click on the cell, outside the piece: keyboard focus, ring shown
          await p.click(`${sel} > .g-lab`);
          const f = await tgt.evaluate(e => e === document.activeElement && e.matches(':focus-visible'));
          if (!f) bad.push(`${c.key}: no keyboard focus`);
          await p.keyboard.press('Escape');
        } else if (c.how === 'click') {     // the piece's own opener, a real click
          if (c.key === 'popup:open') {
            await p.click(`${sel} [data-bench-pop]`);
            if (!(await p.isVisible('#b-pop-o'))) bad.push(`${c.key}: did not open`);
            await p.keyboard.press('Escape');
            if (await p.isVisible('#b-pop-o')) bad.push(`${c.key}: Esc did not close it`);
          } else if (c.key === 'sheet:toast') {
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
        if (k === null) break; if (k) reached.add(k);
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
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} bench checks pass`);
process.exit(bad.length ? 1 : 0);
