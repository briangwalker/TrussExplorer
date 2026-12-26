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
      const a = await p.evaluate(q => { const e = document.querySelector(q), c = document.getElementById('sweepCount').getBoundingClientRect(), r = e.getBoundingClientRect(); return { name: e.getAttribute('aria-label'), x: e.getAttribute('aria-expanded'), next: e.previousElementSibling.id, gap: Math.round(r.left - c.right), w: r.width, h: r.height }; }, BTN);
      check(`${t}: it is a button of its own beside the count line, named, 24 px or more`, /data sheet and re-check/i.test(a.name) && a.x === 'false' && a.next === 'sweepCount' && a.gap >= 0 && a.gap < 14 && a.w >= 24 && a.h >= 24, JSON.stringify(a));

      // by mouse
      await p.click(BTN); await wait(p);
      let L = await look(p);
      check(`${t}: a press opens it, whole on the page, with nothing over it`, await isOpen(p) && L.page && !L.over.length, JSON.stringify(L));
      const bars = L.hit.filter(x => /shellNav|s-line1/.test(x)), wide = w < 700 && L.box[2] - L.box[0] >= w - 24;   // a phone's windows can leave under 300 px: then it is page-wide, above them (UI-W8)
      check(`${t}: it is clear of the bar, the top bar, the windows and the tabs`, !bars.length && (!L.hit.length || wide), JSON.stringify(L));
      check(`${t}: Re-check results is in reach at once (UI-W23)`, L.go, JSON.stringify(L));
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
} catch (e) { check('the suite ran to its end', false, String(e && e.stack || e).slice(0, 400)); }

function check2(name, ok) { check(name, ok); return ok; }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`\nsweepsheet: ${check.results.length - bad}/${check.results.length} passed`);
process.exit(bad ? 1 : 0);
