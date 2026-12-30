// BPD-72 (#217; UI-W6, UI-W8, UI-W23, UI-K2): the ▾ at the sweep bar's count line opens the sweep data sheet and 'Re-check the pass rules'
// in one pop-up, by mouse and by keyboard, in Truss and in Analysis, on a laptop, a small stage and a phone.
//   node tests/ui/sweepsheet.mjs
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
import fs from 'fs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('sweepsheet: ');
const BTN = '#sweepSheetBtn', POP = '#sweepSheetPop';
const wait = (p, ms = 250) => p.waitForTimeout(ms);
const num = s => +String(s).replace(/[^0-9]/g, '');
const isOpen = p => p.evaluate(() => { const e = document.getElementById('sheetBox'); return !!e && e.getBoundingClientRect().height > 0; });
const foc = p => p.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'body' : a.id || a.tagName + ':' + a.textContent.trim().slice(0, 30); });
const passing = p => p.evaluate(() => __dbg.rows.filter(r => r.passes).length);
// where the pop-up is: inside the page, nothing over it, which windows and tabs it touches, and whether Re-check results is wholly in it
const look = p => p.evaluate(() => {
  const P = document.getElementById('sweepSheetPop'), r = P.getBoundingClientRect(), over = [], hit = [];
  for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const e = document.elementFromPoint(r.left + r.width * i / 8, r.top + r.height * j / 8); if (!P.contains(e)) over.push(e ? e.id || e.className : 'none'); }
  for (const e of document.querySelectorAll('#stage > .s-pan:not(#win-sweep), #stage > .tabE, #shellNav, #win-sweep .s-line1')) { const q = e.getBoundingClientRect(); if (q.width > 0 && q.height > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hit.push(e.id || e.dataset.tab || e.className); }
  const g = document.getElementById('rcGo').getBoundingClientRect(), top = document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2);
  return { page: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 200 && r.height > 100, over, hit,
    go: g.height > 0 && g.top >= r.top && g.bottom <= r.bottom && g.left >= r.left && g.right <= r.right && top === document.getElementById('rcGo'), box: [r.left, r.top, r.right, r.bottom].map(Math.round) };
});
// the bar may stand as icons (a phone, a small stage): its ⋯ gives the words, and the count line, back
async function words(p) { for (let i = 0; i < 2 && !(await p.isVisible(BTN)) && await p.isVisible('#win-sweep [data-ic="grow"]'); i++) { await p.click('#win-sweep [data-ic="grow"]'); await wait(p, 400); } return p.isVisible(BTN); }

try {
  for (const [w, h] of [[1366, 768], [1024, 600], [390, 844]]) {
    const p = await openPage(b, srv.url, { width: w, height: h });
    if (w === 1366) {
      const t = await p.evaluate(() => { const e = document.getElementById('sweepSheetBtn'); if (e) e.click(); const s = document.getElementById('sheetBody'); return { rows: __dbg.rows.length, shown: s.getBoundingClientRect().height > 0, t: s.textContent }; });
      check('before any sweep: it opens and says to run one', t.rows === 0 && t.shown && /Run a sweep to see its data sheet/.test(t.t), JSON.stringify(t));
      await p.keyboard.press('Escape');
    }
    await waitRows(p); await wait(p, 1200);
    for (const place of ['truss', 'analysis']) {
      const t = `${w}x${h} ${place}`;
      if (place === 'analysis') { await p.evaluate(() => (document.querySelector('#shellNav [data-go="analysis"]') || document.querySelector('#shellNav [data-sw^="a:"]')).click()); await wait(p, 900); }
      if (!check2(`${t}: the count line has a ▾ on screen`, await words(p))) continue;
      const a = await p.evaluate(q => { const e = document.querySelector(q), two = document.getElementById('win-sweep').dataset.two === '1', c = document.getElementById(two ? 'runSweep' : 'sweepCount').getBoundingClientRect(), r = e.getBoundingClientRect(); return { two, level: Math.abs((r.top + r.bottom) / 2 - (c.top + c.bottom) / 2) < 6, name: e.getAttribute('aria-label'), x: e.getAttribute('aria-expanded'), next: e.previousElementSibling.id, gap: Math.round(r.left - c.right), w: r.width, h: r.height }; }, BTN);
      // in the bar's two lines (#245, UI-W15) the count line takes no room, so there ▾ stands beside Run sweep
      check(`${t}: it is a button of its own beside ${a.two ? 'Run sweep (two lines)' : 'the count line'}, named, 24 px or more`, a.level && a.two === (w === 390) && /data sheet and re-check/i.test(a.name) && a.x === 'false' && a.next === 'sweepCount' && a.gap >= 0 && a.gap < 14 && a.w >= 24 && a.h >= 24, JSON.stringify(a));

      // by mouse
      await p.click(BTN); await wait(p);
      let L = await look(p);
      check(`${t}: a press opens it, whole on the page, with nothing over it`, await isOpen(p) && L.page && !L.over.length, JSON.stringify(L));
      const bars = L.hit.filter(x => /shellNav|s-line1/.test(x)), wide = w < 700 && L.box[2] - L.box[0] >= w - 24;   // a phone's windows can leave under 300 px: then it is page-wide, above them (UI-W8)
      check(`${t}: it is clear of the bar, the top bar, the windows and the tabs`, !bars.length && (!L.hit.length || wide), JSON.stringify(L));
      check(`${t}: Re-check results is in reach at once (UI-W23)`, L.go, JSON.stringify(L));
      if (w === 1366) { const at = await p.evaluate(() => { const y = q => document.querySelector(q).getBoundingClientRect(), r = y('#sweepSheetPop'); return { overBar: Math.round(y('#win-sweep').top - r.bottom), underCard: Math.round(r.top - y('#resCard').bottom) }; });
        check(`${t}: it ends 8 px above the bar and stays under the results card (#906 moves it only on a very small page)`, at.overBar === 8 && at.underCard >= 7, JSON.stringify(at)); }
      const s = await p.evaluate(() => ({ sheet: (document.getElementById('sheetBody').textContent.match(/tested ([\d,]+) of/) || [])[1], bar: document.getElementById('sweepCount').textContent }));
      check(`${t}: the sheet names the last sweep's count`, num(s.sheet) > 0 && num(s.sheet) === num(s.bar.split('designs')[0]), JSON.stringify(s));
      // the page asks for the file's name first: the pop-up closes for that dialog, and the ▾ gets the focus back after it
      const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
      await p.click('#sheetCsv'); await wait(p);
      const ask = await p.evaluate(() => { const g = document.getElementById('saveGo'), r = g.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === g; });
      check(`${t}: Download the sheet: the pop-up closes and nothing lies over the file name's dialog`, ask && !(await isOpen(p)));
      if (ask) await p.click('#saveGo');
      const f = await dl, csv = f ? fs.readFileSync(await f.path(), 'utf8') : '';
      check(`${t}: the CSV downloads, with that count, and focus is back on the ▾ (a phone's bar folds for the dialog: ☰)`, /_sweep_sheet\.csv$/.test(f ? f.suggestedFilename() : '') && csv.includes(`"Designs tested","${num(s.sheet)}"`) && (await foc(p) === 'sweepSheetBtn' || (w < 700 && await foc(p) === 'dockBtn')), await foc(p));
      await words(p); if (!(await isOpen(p))) await p.click(BTN); await wait(p);
      const n0 = await passing(p);
      await p.uncheck('#rcInputs'); await p.fill('#rcFS', place === 'truss' ? '6' : '9'); await p.click('#rcGo'); await wait(p);
      const n1 = await passing(p), msg = await p.textContent('#rcMsg');
      check(`${t}: a re-check with another FS changes how many pass, says so, and leaves it open`, n1 < n0 && num((msg.match(/: ([\d,]+) pass/) || [])[1]) === n1 && await isOpen(p), JSON.stringify([n0, n1, msg.slice(0, 90)]));
      L = await look(p);
      check(`${t}: with the note under it, still whole and in reach`, L.page && L.go, JSON.stringify(L));
      await p.keyboard.press('Escape'); await wait(p);
      check(`${t}: Esc closes it and the ▾ has focus`, !(await isOpen(p)) && await foc(p) === 'sweepSheetBtn' && await p.getAttribute(BTN, 'aria-expanded') === 'false', await foc(p));

      // an outside press closes it and does nothing else: on Run sweep, the press that would do the most
      await p.click(BTN); await wait(p);
      const v = await p.evaluate(() => { window.__ran = 0; document.getElementById('runSweep').addEventListener('click', () => { window.__ran++; }); const r = document.getElementById('runSweep').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, st: document.getElementById('win-sweep').dataset.state }; });
      await p.mouse.click(v.x, v.y); await wait(p);
      const o = await p.evaluate(() => ({ ran: window.__ran, busy: document.getElementById('runSweep').disabled, st: document.getElementById('win-sweep').dataset.state }));
      check(`${t}: an outside press, on Run sweep, closes it and does nothing else; focus isn't lost`, !(await isOpen(p)) && !o.ran && !o.busy && o.st === v.st && await foc(p) !== 'body', JSON.stringify([o, await foc(p)]));

      // by keyboard: every control in it gets focus in sight, and Tab past the last one closes it
      await p.focus(BTN); await p.keyboard.press('Enter'); await wait(p);
      check(`${t}: Enter opens it and focus goes in`, await isOpen(p) && await foc(p) === 'sweepSheetPop', await foc(p));
      const seen = [], hid = [];
      for (let i = 0; i < 16 && await isOpen(p); i++) {
        await p.keyboard.press('Tab'); await wait(p, 60);
        const q = await p.evaluate(() => { const a = document.activeElement, P = document.getElementById('sweepSheetPop'); if (!P.contains(a)) return null;
          const r = a.getBoundingClientRect(), box = [P, a.closest('#sheetBox')].filter(Boolean).map(e => e.getBoundingClientRect());
          const sum = document.querySelector('#sheetBox > summary'), s = sum.getBoundingClientRect(), under = a.closest('#sheetBody, .btns') && sum.parentElement.contains(a) && r.top < s.bottom - 1;
          if (a.matches('.tablewrap')) { const c = box[1]; return { id: 'table', ok: Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 40 }; }   // a wide table scrolls by keyboard too
          return { id: a.id || a.tagName, ok: box.every(c => (r.height > c.height || (r.top >= c.top - 1 && r.bottom <= c.bottom + 1)) && r.left < c.right && r.right > c.left) && !under }; });
        if (q) { seen.push(q.id); if (!q.ok) hid.push(q.id); }
      }
      check(`${t}: Tab reaches the CSV, the four rules, the tick box and Re-check results, each in sight`, ['sheetCsv', 'rcFS', 'rcBook', 'rcDefl', 'rcOv', 'rcInputs', 'rcGo'].every(x => seen.includes(x)) && !hid.length, JSON.stringify({ seen, hid }));
      check(`${t}: Tab past the last one closes it and focus goes on, not lost`, !(await isOpen(p)) && await foc(p) !== 'body', await foc(p));

      if (w === 1366 && place === 'truss') {
        // a place switch without a press (a shortcut): it closes, focus stays on the bar, and both parts are there again in Analysis (above)
        await p.focus(BTN); await p.keyboard.press('Space'); await wait(p); const up = await isOpen(p);
        await p.setViewportSize({ width: 1100, height: 640 }); await wait(p, 500);
        const f = await foc(p), op = await isOpen(p), q = op ? await look(p) : null;
        check(`${t}: Space opens it; on a smaller stage it stays whole on the page, or closes with focus on the bar`, up && (op ? q.page && q.go : f !== 'body'), JSON.stringify({ op, f, q }));
        await p.setViewportSize({ width: w, height: h }); await wait(p, 500);
        if (!(await isOpen(p))) await p.click(BTN); await wait(p);
        await p.evaluate(() => (document.querySelector('#shellNav [data-go="analysis"]') || document.querySelector('#shellNav [data-sw^="a:"]')).click()); await wait(p, 700);
        check('a place switch closes it and focus isn\'t lost', !(await isOpen(p)) && await foc(p) !== 'body', await foc(p));
      }
    }
    check(`${w}x${h}: no page errors`, !p.errs.length, p.errs.join(' | '));
    await p.close();
  }
  // BPD-75 (#906, WCAG 1.4.10): a very small page, as 400 % zoom gives, leaves hardly any room between the results card and the bar. The pop-up
  // then takes the page's height, over both of them, and every stop in it is really in sight: asked of the pixels, not only of its box.
  for (const [w, h] of [[320, 256], [320, 400]]) {
    const p = await openPage(b, srv.url, { width: w, height: h }), t = `${w}x${h}`;
    await waitRows(p); await wait(p, 1200);
    if (check2(`${t}: the count line has a ▾ on screen`, await words(p))) {
      await p.focus(BTN); await p.keyboard.press('Enter'); await wait(p);
      const L = await look(p);
      check(`${t}: Enter opens it, wholly on the page, 200 px high or more, with nothing over it`, await isOpen(p) && L.page && L.box[3] - L.box[1] >= 200 && !L.over.length, JSON.stringify(L));
      const seen = [], hid = [];
      for (let i = 0; i < 16; i++) {
        await p.keyboard.press('Tab'); await wait(p, 60);
        const q = await p.evaluate(() => { const a = document.activeElement; if (!document.getElementById('sweepSheetPop').contains(a)) return null;
          const r = a.getBoundingClientRect(); let on = 0; for (let y = 1; y < 10; y++) { const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * y / 10); if (e && a.contains(e)) on++; }
          return { id: a.id || a.tagName, ok: a.matches('.tablewrap') ? on * r.height / 9 > 40 : on === 9 }; });   // the table is higher than the pop-up's room for it
        if (!q) break; seen.push(q.id); if (!q.ok) hid.push(q.id);
        if (q.id === 'rcGo') break;
      }
      check(`${t}: every Tab stop in it is in sight when it has focus`, ['sheetCsv', 'rcFS', 'rcBook', 'rcDefl', 'rcOv', 'rcInputs', 'rcGo'].every(x => seen.includes(x)) && !hid.length, JSON.stringify({ seen, hid }));
      // the answer to Re-check results stands under its explanation, below the pop-up's edge at these sizes: pressed by keyboard, it scrolls into sight
      const note = () => p.evaluate(() => { const on = e => { const r = e.getBoundingClientRect(); let n = 0; for (let y = 1; y < 10; y++) { const q = document.elementFromPoint(r.left + 20, r.top + r.height * y / 10); if (q && e.contains(q)) n++; } return r.height > 0 ? n : 0; };
        return { text: document.getElementById('rcMsg').textContent, note: on(document.getElementById('rcMsg')), key: on(document.getElementById('rcGo')), page: Math.round(scrollY) }; });
      await p.evaluate(() => { document.getElementById('rcFS').value = '6'; document.getElementById('rcInputs').checked = false; });
      const page0 = (await note()).page; await p.keyboard.press('Enter'); await wait(p, 400); const q = await note();
      check(`${t}: after Re-check results its answer is in sight, with the key, which keeps the focus; the page doesn't scroll`, /^Re-checked/.test(q.text) && q.note === 9 && q.key === 9 && q.page === page0 && await foc(p) === 'rcGo', JSON.stringify([q, page0, await foc(p)]));
      // pressed again in mid-run, from the top of the pop-up: why nothing happens is in sight too
      await p.evaluate(() => { document.getElementById('sweepSheetPop').scrollTop = 0; document.getElementById('runSweep').click(); document.getElementById('rcGo').click(); });
      const r = await note(); check(`${t}: in mid-run the words that say so are in sight too`, /^A sweep is running/.test(r.text) && r.note === 9, JSON.stringify(r));
      await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 }); await wait(p, 300);
      await p.keyboard.press('Escape'); await wait(p);
      check(`${t}: Esc closes it and the ▾ has focus`, !(await isOpen(p)) && await foc(p) === 'sweepSheetBtn', await foc(p));
      await p.keyboard.press('Enter'); await wait(p); const top = await p.evaluate(() => document.getElementById('sweepSheetPop').scrollTop);
      check(`${t}: opened again, it starts from its top`, await isOpen(p) && top === 0, String(top));
    }
    check(`${t}: no page errors`, !p.errs.length, p.errs.join(' | '));
    await p.close();
  }
  // BPD-73 (#217): while a run is on, Re-check results changes nothing and says why. The rows on screen are still the last run's then, but the
  // rules kept beside them are already the new run's. Every kind of run, and the full search's last step, with the 'project limits' box off and on.
  const p = await openPage(b, srv.url, { width: 1366, height: 768 });
  await waitRows(p); await wait(p, 1200);
  await p.evaluate(() => {
    __dbg.S.autoRerun = false;
    const $ = id => document.getElementById(id), S = __dbg.S;
    window.__rules = () => { const c = __dbg.ctx; return JSON.stringify([c.FS, c.bookKg, c.defl, c.minOv]); };
    window.__limits = () => JSON.stringify([S.mat.FS, S.opts.deflLimit, S.opts.minOverlap, S.load.mBook1, S.load.mBook2]);
    window.__rows = () => JSON.stringify(__dbg.rows.map(r => [r.passes, r.util, r.D]));
    window.__press = (on, info) => {   // a new FS each time, so that a press that does work always changes the rows
      $('rcFS').value = window.__fs = (window.__fs || 5) + 1; $('rcInputs').checked = on; $('toast').textContent = ''; $('rcMsg').textContent = '';
      const was = [__rows(), __rules(), __limits()], live = __dbg.live.kind, busy = $('runSweep').disabled;
      $('rcGo').click();
      window.__hit = Object.assign({ live, busy, said: $('toast').textContent, note: $('rcMsg').textContent, off: $('rcGo').disabled,
        rows: __rows() === was[0], rules: __rules() === was[1], limits: __limits() === was[2] }, info);
    };
    // each case starts from the same limits, so that one press that did write them can't change the next case
    const L0 = [S.mat.FS, S.opts.deflLimit, S.opts.minOverlap, S.load.mBook1, S.load.mBook2];
    window.__fresh = () => { [S.mat.FS, S.opts.deflLimit, S.opts.minOverlap, S.load.mBook1, S.load.mBook2] = L0; };
    window.__arm = null;   // { on, last }: one press, in a task of its own, at the run's first step, or while it finds the best-trade lines
    __dbg.onLive(() => { const a = window.__arm, l = __dbg.live; if (!a || a.last || !l.done || l.done >= l.total) return; window.__arm = null; setTimeout(() => __press(a.on, { done: l.done, total: l.total }), 0); });
    new MutationObserver(() => { const a = window.__arm; if (!a || !a.last || !/^Finding the best-trade lines/.test($('bigMsg').textContent)) return; window.__arm = null; __press(a.on, {}); }).observe($('bigMsg'), { childList: true, characterData: true, subtree: true });
  });
  const idle = () => p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
  const go = { sweep: () => document.getElementById('runSweep').click(), pilot: () => document.getElementById('bigSearch').click(),
    full: () => { document.getElementById('bigFull').click(); const h = document.getElementById('bigHrs'); h.value = '0'; h.dispatchEvent(new Event('change')); document.getElementById('bigGo').click(); } };
  for (const [kind, last, name] of [['sweep', false, 'a sweep'], ['pilot', false, 'the quick look'], ['full', false, 'the full search'], ['full', true, "the full search's last step"]]) for (const on of [false, true]) {
    const t = `Re-check in ${name}, the limits box ${on ? 'on' : 'off'}`;
    await p.evaluate(() => __fresh());
    if (kind === 'full' && !(await p.$('#bigFull'))) { await p.evaluate(go.pilot); await p.waitForSelector('#bigFull', { state: 'attached', timeout: 120000 }); await idle(); }
    await p.evaluate(a => { window.__hit = null; window.__arm = a; }, { on, last }); await p.evaluate(go[kind]);
    await p.waitForFunction(() => window.__hit, null, { timeout: 120000 }).catch(() => {}); await idle(); await wait(p, 300);
    const h = await p.evaluate(() => window.__hit) || {};
    check(`${t}: it was pressed while the run was on`, h.busy && (last ? h.live === 'none' : h.live === kind && h.done < h.total), JSON.stringify(h));
    check(`${t}: it says a sweep is running, and stays a key you can focus`, h.said === 'A sweep is running. Re-check when it is done.' && h.note === h.said && h.off === false, JSON.stringify([h.said, h.note]));
    check(`${t}: no row, rule or project limit changes`, h.rows && h.rules && h.limits, JSON.stringify([h.rows, h.rules, h.limits]));
    const e = await p.evaluate(() => { const c = __dbg.ctx, n = id => +document.getElementById(id).value, need = c.bookKg * c.sheet.FS;
      return { boxes: [n('rcFS'), n('rcDefl'), n('rcOv')], scored: [c.sheet.FS, c.sheet.defl, c.sheet.minOv], rules: c.FS, note: document.getElementById('rcMsg').textContent, n: __dbg.rows.length, wrong: __dbg.rows.filter(r => r.passes && r.capKg < need - 1e-9).length }; });
    check(`${t}: at its end the boxes show the rules it was scored with, and the words are gone`, e.n > 0 && !e.note && !e.wrong && e.rules === e.scored[0] && JSON.stringify(e.boxes) === JSON.stringify(e.scored), JSON.stringify(e));
  }
  // by mouse, in the open pop-up: the words are on screen, the pop-up and the focus stay; and after the run the same press re-checks
  if (!(await isOpen(p))) await p.click(BTN); await wait(p);
  await p.uncheck('#rcInputs'); await p.fill('#rcFS', '6'); await p.evaluate(go.sweep); await p.click('#rcGo');
  const m = await p.evaluate(() => { const e = document.getElementById('rcMsg'), r = e.getBoundingClientRect(), T = document.getElementById('toast');
    return { busy: document.getElementById('runSweep').disabled, note: e.textContent, seen: r.height > 0 && document.elementFromPoint(r.left + 20, r.top + r.height / 2) === e, spoken: T.textContent, role: T.getAttribute('role') }; });
  check('by mouse in mid-run: the words are on screen in the pop-up and in the status line, and the pop-up and focus stay', m.busy && /^A sweep is running/.test(m.note) && m.seen && m.spoken === m.note && m.role === 'status' && await isOpen(p) && await foc(p) === 'rcGo', JSON.stringify([m, await foc(p)]));
  await idle(); await wait(p, 300); const n1 = await passing(p); await p.fill('#rcFS', '7'); await p.click('#rcGo'); await wait(p);
  const n2 = await passing(p), said = await p.textContent('#rcMsg');
  check('after the run a re-check works as before', n2 > 0 && n2 < n1 && num((said.match(/: ([\d,]+) pass/) || [])[1]) === n2, JSON.stringify([n1, n2, said.slice(0, 80)]));
  check('Re-check in mid-run: no page errors', !p.errs.length, p.errs.join(' | '));
  await p.close();
} catch (e) { check('the suite ran to its end', false, String(e && e.stack || e).slice(0, 400)); }

function check2(name, ok) { check(name, ok); return ok; }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`\nsweepsheet: ${check.results.length - bad}/${check.results.length} passed`);
process.exit(bad ? 1 : 0);
