// BPD-82 (TE-B-2207, #217): a run judges all its designs by the inputs as they were at its start, so an input changed in mid-run can't mix
// two sets of rules in its rows. Each run here is compared, design by design, with the same run left alone: the normal sweep, the quick look
// and the full search, in 2D and in 3D. The change goes in through the input's own box, as the first designs of the run are done.
//   node tests/ui/runinputs.mjs
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true }), b = await browser();
const check = checker('run inputs: ');
try {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p);
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
  await p.evaluate(() => {
    const $ = id => document.getElementById(id), S = __dbg.S; S.autoRerun = false; window.__S = S;
    window.put = o => Object.entries(o).forEach(([id, v]) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    // 500 designs: 25 heights x 5 panel counts x 4 patterns. All of them are in a quick look (up to 1,000), so its rows can be compared too
    for (const k of ['R', 'A', 'D', 'S', 'O', 'T', 'Q', 'V', 'C', 'B', 'L', 'X', 'M', 'K', 'F']) { const e = $(k === 'O' ? 'swVaryOv' : 'swOn' + k); if (e.checked) e.click(); }
    put({ swH0: 40, swH1: 100, swHs: 2.5 });
    // each look at the clock moves it on 2 ms, so a quick look or a full search works in many small steps on a fast computer too
    const now = performance.now.bind(performance); let on = 0; performance.now = () => now() + (on += 2);
    let act = null; __dbg.onLive(() => { if (act && __dbg.live.done >= 10 && __dbg.live.done < __dbg.live.total) { const f = act; act = null; f(); } });
    window.run = async (kind, change) => {
      const v = __dbg.sweepVersion; act = change ? () => put(change) : null;
      if (kind === 'sweep') $('runSweep').click(); else if (kind === 'pilot') $('bigSearch').click();
      else { $('bigFull').click(); put({ bigHrs: 0 }); $('bigGo').click(); }
      const began = $('runSweep').disabled;
      while ($('runSweep').disabled) await new Promise(r => setTimeout(r, 5));
      const mid = !act; act = null;
      return { ok: began && mid && __dbg.sweepVersion > v, rows: new Map(__dbg.rows.map(r => [r.idx, JSON.stringify(r)])), pass: __dbg.rows.filter(r => r.passes).length,
        rules: [__dbg.ctx.FS, __dbg.ctx.defl, __dbg.ctx.bookKg].join(), why: kind === 'pilot' ? $('bigBox').querySelector('p').textContent : ($('sweepMsg').textContent.match(/Most common.*/) || [''])[0], stale: [...document.querySelectorAll('.staleMsg')].some(e => !e.hidden), same: __dbg.S === window.__S };
    };
    window.differ = (x, y) => { let n = Math.abs(x.rows.size - y.rows.size); x.rows.forEach((r, i) => { if (y.rows.get(i) !== r) n++; }); return n; };
  });
  const FROM = { FS: 2, deflLimit: 2, mBook1: 1.5, E: 3000, tilt3d: 0 };
  const TO = { FS: ['the factor of safety', 5], deflLimit: ['the deflection limit', 0.1], mBook1: ['the load', 4], E: ['the wood\'s E', 1500], tilt3d: ['the 3D tilt', 8] };
  const NAMES = { sweep: 'a sweep', pilot: 'a quick look', full: 'a full search' };
  for (const [ana, ids] of [['2d', ['FS', 'deflLimit', 'mBook1', 'E']], ['3d', ['FS', 'deflLimit', 'mBook1', 'E', 'tilt3d']]]) {
    const alone = await p.evaluate(async ([ana, from]) => {
      if (__dbg.S.anaMode !== ana) document.querySelector(`#anaSwitch [data-ana="${ana}"]`).click();
      put(from); window.ref = {}; for (const k of ['sweep', 'pilot', 'full']) ref[k] = await run(k);
      return [ref.sweep, ref.pilot, ref.full].map(r => [r.rows.size, r.pass]).concat([[differ(ref.sweep, await run('sweep'))]]);
    }, [ana, FROM]);
    check(`${ana}: left alone, all three runs have the 500 designs, some of them fail, and a second sweep gives the same rows`, alone.slice(0, 3).every(([n, k]) => n === 500 && k > 0 && k < n) && alone[3][0] === 0, JSON.stringify(alone));
    // 3D takes about ten times as long, so there the quick look and the full search get all the changes at once
    for (const kind of ['sweep', 'pilot', 'full']) for (const set of ana === '2d' || kind === 'sweep' ? ids.map(i => [i]) : [ids]) {
      const r = await p.evaluate(async ([kind, from, to]) => {
        if (kind === 'full') { put(from); await run('pilot'); }   // a full search starts from a quick look with the same inputs
        const r = await run(kind, to), q = ref[kind], id = Object.keys(to)[0], took = +document.getElementById(id).value === to[id];
        const out = { ok: r.ok, took, differ: differ(q, r), pass: [q.pass, r.pass], rules: r.rules === q.rules, why: r.why === q.why, stale: r.stale, same: r.same };
        put(from); return out;
      }, [kind, FROM, Object.fromEntries(set.map(i => [i, TO[i][1]]))]);
      const what = set.length > 1 ? 'every one of them' : TO[set[0]][0];
      check(`${ana}: ${what} changed during ${NAMES[kind]}: rows, rules and counts are those of a run left alone`, r.ok && r.took && r.differ === 0 && r.rules && r.why, JSON.stringify(r));
      check(`${ana}: ${what} changed during ${NAMES[kind]}: the page keeps the new value and says the results are out of date`, r.ok && r.took && r.stale && r.same, JSON.stringify(r));
    }
  }
  // RMA-127 (TE-B-2215, #217): the overlap warning at the end names the run's own overlap and minimum, not the page's new ones
  const LOW = { overlap: 10, minOverlap: 20 }, WARN = 'every design will have 10 mm on each desk, under the 20 mm minimum, so none can pass.';
  for (const [ana, kinds] of [['2d', ['sweep', 'pilot', 'full']], ['3d', ['sweep']]]) for (const kind of kinds) {
    const out = await p.evaluate(async ([ana, kind, from, low]) => {
      if (__dbg.S.anaMode !== ana) document.querySelector(`#anaSwitch [data-ana="${ana}"]`).click();
      const go = async to => { put({ ...from, ...low }); if (kind === 'full') await run('pilot'); const r = await run(kind, to); return { ok: r.ok, took: !to || Object.entries(to).every(([i, v]) => +document.getElementById(i).value === v), n: r.rows.size, pass: r.pass, why: r.why }; };
      return [await go(), await go({ overlap: 15 }), await go({ minOverlap: 5 })];
    }, [ana, kind, FROM, LOW]);
    const [ref, ov, mn] = out, show = r => JSON.stringify({ ...r, why: (r.why.match(/Warning:.*?pass\./) || ['no warning'])[0] });
    check(`${ana}: overlap 10 under a minimum of 20, ${NAMES[kind]} left alone: none passes and the summary warns of it`, ref.ok && ref.n === 500 && ref.pass === 0 && ref.why.includes(WARN), show(ref));
    check(`${ana}: the overlap changed to 15 during ${NAMES[kind]}: the warning is that of a run left alone`, ov.ok && ov.took && ov.pass === 0 && ov.why === ref.why, show(ov));
    check(`${ana}: the minimum changed to 5 during ${NAMES[kind]}: the warning is that of a run left alone`, mn.ok && mn.took && mn.pass === 0 && mn.why === ref.why, show(mn));
  }
  // BPD-87 (TE-B-2231, #217): a full search starts only with the inputs its quick look had, also when one changes while its dialog is open
  // (BPD-91: the message stands in the pilot box, so Sweep settings, which holds the box and its keys, is open here)
  await p.click('#sweepMore');
  for (const [ana, id, to] of [['2d', 'FS', 5], ['2d', 'swH1', 90], ['3d', 'tilt3d', 8]]) {
    const r = await p.evaluate(async ([ana, id, to, from]) => {
      const $ = i => document.getElementById(i), old = $(id).value;
      if (__dbg.S.anaMode !== ana) document.querySelector(`#anaSwitch [data-ana="${ana}"]`).click();
      put(from); await run('pilot');
      const shown = () => JSON.stringify([__dbg.sweepVersion, __dbg.rows, __dbg.ctx.FS, __dbg.ctx.defl, __dbg.ctx.bookKg]), was = shown();
      $('bigFull').click(); put({ bigHrs: 0 }); const open = !$('bigModal').hidden;
      put({ [id]: to }); $('bigGo').click();
      const out = { open, took: +$(id).value === to, began: $('runSweep').disabled, msg: $('pilotOld')?.textContent, closed: $('bigModal').hidden };
      while ($('runSweep').disabled) await new Promise(q => setTimeout(q, 5));
      await new Promise(q => setTimeout(q, 200)); out.said = $('bigLive').textContent.includes('Inputs changed since the pilot.'); out.seen = $('pilotOld')?.getClientRects().length > 0; out.kept = shown() === was;
      put({ [id]: old });   // set back: the same quick look may start its full search again
      const again = await run('full'); return { ...out, again: again.ok && again.rows.size === 500 };
    }, [ana, id, to, FROM]);
    check(`${ana}: ${id} changed while the full search's dialog is open: Run starts nothing, and the message says why`, r.open && r.took && !r.began && r.closed && r.said && r.seen && r.msg === 'Inputs changed since the pilot. Run a new pilot first.', JSON.stringify(r));
    check(`${ana}: ${id} changed while the full search's dialog is open: the quick look's rows and rules stay`, r.open && r.took && r.kept, JSON.stringify(r));
    check(`${ana}: ${id} set back: the full search starts`, r.again, JSON.stringify(r));
  }
  await p.click('#sweepMore');
  // BPD-90 (#996, UI-K2, UI-K4): after that message the page has read it out, once, and the focus stands on a control that shows. In Analysis the
  // chart's own 'Run the full search…' opens the dialog; an input changed while it is open takes that button away
  {
    const SAY = 'Inputs changed since the pilot. Run a new pilot first.';
    const looks = await p.evaluate(async from => {
      const $ = i => document.getElementById(i);
      if (__dbg.S.anaMode !== '2d') document.querySelector('#anaSwitch [data-ana="2d"]').click();
      put(from); await run('pilot'); await new Promise(q => setTimeout(q, 200));   // the pilot's own last line is out first
      const said = [], o = new MutationObserver(() => { if ($('bigLive').textContent) said.push($('bigLive').textContent); }); o.observe($('bigLive'), { childList: true, characterData: true, subtree: true });
      put({ FS: 5 }); $('bigFull').click(); await new Promise(q => setTimeout(q, 300)); o.disconnect();
      const out = { said, msg: $('pilotOld')?.textContent, shut: $('bigModal').hidden }; put(from); return out;
    }, FROM);
    check("an input changed, then 'Looks right': no dialog, and the message is read out once", looks.shut && looks.msg === SAY && looks.said.length === 1 && looks.said[0] === SAY, JSON.stringify(looks));
    const hours = await p.evaluate(async from => {
      const $ = i => document.getElementById(i); await run('pilot'); $('bigFull').click(); const open = !$('bigModal').hidden; await new Promise(q => setTimeout(q, 200));
      const said = [], o = new MutationObserver(() => { if ($('bigLive').textContent) said.push($('bigLive').textContent); }); o.observe($('bigLive'), { childList: true, characterData: true, subtree: true });
      put({ FS: 5 }); put({ bigHrs: 1 }); $('bigGo').click(); await new Promise(q => setTimeout(q, 300)); o.disconnect(); __dbg.S.bigHours = 0; put(from);
      return { open, said, shut: $('bigModal').hidden };
    }, FROM);
    check('an input changed, then the time limit typed in the open dialog, then Run: the message is read out once', hours.open && hours.shut && hours.said.length === 1 && hours.said[0] === SAY, JSON.stringify(hours));
    await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(400);
    for (const how of ['Esc', 'Run']) {
      await p.evaluate(async from => { put(from); await run('pilot'); }, FROM);
      await p.waitForFunction(() => document.getElementById('tradeCanvas').dataset.chartState === 'quick-look', null, { timeout: 30000 }).catch(() => {});
      const btn = p.locator('button:visible', { hasText: 'Run the full search' }).first(); await btn.focus(); await p.keyboard.press('Enter');
      const before = await p.evaluate(() => { const open = !document.getElementById('bigModal').hidden; put({ FS: 5 }); return { open, search: document.getElementById('bigSearch').getClientRects().length > 0 }; });
      await p.waitForTimeout(400); const gone = await btn.count() === 0;
      if (how === 'Run') await p.focus('#bigGo'); await p.keyboard.press(how === 'Esc' ? 'Escape' : 'Enter'); await p.waitForTimeout(200);
      const at = await p.evaluate(() => { const a = document.activeElement; return { shut: document.getElementById('bigModal').hidden, tag: a.tagName, id: a.id, shows: a !== document.body && a.getClientRects().length > 0, idle: !document.getElementById('runSweep').disabled }; });
      check(`Analysis, the chart's 'Run the full search', an input changed, then ${how}: the focus is on Run sweep, which shows`, before.open && !before.search && gone && at.shut && at.shows && at.id === 'runSweep' && at.idle, JSON.stringify({ ...before, gone, ...at }));
    }
    await p.evaluate(from => { put(from); }, FROM);
  }
  // BPD-91 (TE-B-2239, #996, UI-S9): that message stands whole in the pilot box, under its two keys, until the inputs are back, the pilot is
  // discarded or a new one is run; the sweep bar's row, which cut it off, doesn't hold it. 1024 x 768, Sweep settings open
  {
    const SAY = 'Inputs changed since the pilot. Run a new pilot first.', q = await openPage(b, srv.url, { width: 1024, height: 768 }); await waitRows(q);
    await q.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
    await q.evaluate(() => {
      const $ = i => document.getElementById(i); __dbg.S.autoRerun = false; __shell.setState('sweep', 'W');
      window.put = (i, v) => { const e = $(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      window.pilot = async () => { $('bigSearch').click(); while ($('runSweep').disabled) await new Promise(r => setTimeout(r, 5)); await new Promise(r => setTimeout(r, 200)); };   // its own last line is out
      window.said = []; new MutationObserver(() => { if ($('bigLive').textContent) said.push($('bigLive').textContent); }).observe($('bigLive'), { childList: true, characterData: true, subtree: true });
      // whole: each line of the text is on screen from end to end, with nothing over it; under: it starts below both keys
      window.line = () => {
        const el = $('pilotOld'), out = { msg: '', whole: false, under: false, bar: $('bigMsg').textContent, at: document.activeElement.id }; if (!el || !el.getClientRects().length) return out;
        const g = document.createRange(); g.selectNodeContents(el); const rs = [...g.getClientRects()], hit = (x, y) => document.elementFromPoint(x, y) === el;
        return { ...out, msg: el.textContent, whole: rs.length > 0 && rs.every(r => [r.left + 1, r.right - 1].every(x => [r.top + 1, r.bottom - 1].every(y => hit(x, y)))),
          under: ['bigFull', 'bigDiscard'].every(k => $(k).getBoundingClientRect().bottom <= el.getBoundingClientRect().top), ink: getComputedStyle(el).color === getComputedStyle($('bigBox')).color };
      };
    });
    await q.click('#sweepMore'); await q.evaluate(() => pilot());
    const FS = await q.evaluate(() => document.getElementById('FS').value);
    // a running pilot's Cancel takes the room of the bar's words at this width, so the bar folds to its icons; its own Grow brings the box back
    const words = async () => { if (!await q.isVisible('#bigFull')) { await q.click('#win-sweep [data-ic="grow"]'); await q.waitForSelector('#bigFull', { state: 'visible' }); } };
    const press = async () => { await words(); await q.focus('#bigFull'); await q.evaluate(() => { said.length = 0; }); await q.keyboard.press('Enter'); await q.waitForTimeout(300); return q.evaluate(() => ({ ...line(), said: [...said], shut: document.getElementById('bigModal').hidden })); };
    const good = r => r.msg === SAY && r.whole && r.under && r.ink && r.shut, once = r => r.said.length === 1 && r.said[0] === SAY && r.at === 'bigFull';
    const before = await q.evaluate(() => line()); await q.evaluate(() => put('FS', 5));
    const one = await press(), two = await press();
    check("1024 x 768, an input changed, then 'Looks right': the message is whole and in view under the pilot box's two keys, in the box's own text colour", before.msg === '' && good(one), JSON.stringify([before, one]));
    check("1024 x 768: the sweep bar's row doesn't hold the message", one.msg === SAY && one.bar === '', JSON.stringify(one));
    check("1024 x 768, 'Looks right' pressed twice: the message is read out once each time, stays, and the focus stays on the key", good(two) && once(one) && once(two), JSON.stringify([one, two]));
    const other = await q.evaluate(() => { put('deflLimit', 1); return line(); }), back = await q.evaluate(v => { put('deflLimit', 2); const half = line().msg; put('FS', v); return { half, ...line() }; }, FS);
    check('1024 x 768: the message stays while an input still differs, and goes when the inputs are back', other.msg === SAY && back.half === SAY && back.msg === '', JSON.stringify([other, back]));
    await q.evaluate(() => put('FS', 5)); const again = await press(); await q.evaluate(() => pilot()); await words();
    const fresh = await q.evaluate(() => ({ ...line(), box: document.getElementById('bigBox').getClientRects().length > 0 }));
    await q.evaluate(v => put('FS', v), FS); const last = await press(); await q.click('#bigDiscard'); const gone = await q.evaluate(() => line());
    check('1024 x 768: a new pilot takes the message away, and so does Discard pilot', good(again) && fresh.box && fresh.msg === '' && good(last) && gone.msg === '', JSON.stringify([again, fresh, last, gone]));
    check('1024 x 768: no script errors', q.errs.length === 0, q.errs.slice(0, 2).join(' | ')); await q.close();
  }
  check('no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} run-inputs checks passed`);
process.exit(bad.length ? 1 : 0);
