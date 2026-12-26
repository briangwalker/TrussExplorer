// #255 part B in the page: every change to the sweep's results moves SweepState.version (charts key their caches on it).
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const srv = await serve();
const b = await browser();
const check = checker();
// A focus ring measured on the pixels (QA's method, TE-B-887 (2); the same helper as tests/ui/shell.mjs, UIE-14): shoot the control and 8 px around it
// unfocused, then focused from the keyboard (:focus-visible); the ring band is every pixel that changed, and its median contrast is each changed pixel
// against the same pixel unfocused (WCAG 1.4.11). A missing ring changes 0 pixels; a thin or faint one gives a low median.
async function ringPx(p, sel) {
  await p.mouse.move(2, 450);
  const box = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
  if (!box || !box.w) return { n: 0, med: 0, missing: true };
  const M = 8, x = Math.max(0, Math.floor(box.x - M)), y = Math.max(0, Math.floor(box.y - M)), clip = { x, y, width: Math.ceil(box.x + box.w + M) - x, height: Math.ceil(box.y + box.h + M) - y };
  await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await p.waitForTimeout(120);
  const off = await p.screenshot({ clip });
  await p.keyboard.press('Shift'); await p.evaluate(s => document.querySelector(s).focus({ preventScroll: true }), sel); await p.waitForTimeout(120);
  const fv = await p.evaluate(s => document.querySelector(s).matches(':focus-visible'), sel);
  const on = await p.screenshot({ clip });
  await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  const r = await p.evaluate(async ([a, b]) => {
    const px = async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
    const A = await px(a), B = await px(b), lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (d, i) => 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]), cs = [];
    for (let i = 0; i < A.length; i += 4) if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) { const l1 = L(A, i), l2 = L(B, i); cs.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)); }
    cs.sort((m, n) => m - n); return { n: cs.length, med: cs.length ? +cs[cs.length >> 1].toFixed(2) : 0 };
  }, [off.toString('base64'), on.toString('base64')]);
  return { fv, ...r };
}
try {
  const p = await openPage(b, srv.url);
  await waitRows(p);
  const v0 = await p.evaluate(() => __dbg.sweepVersion);
  check('the first sweep sets a version', v0 > 0, String(v0));
  await p.evaluate(() => { const d = document.getElementById('s-sweep'); if (d) d.open = true; });
  await p.click('#runSweep');
  await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled, v0, { timeout: 120000 });
  const r = await p.evaluate(() => ({ v: __dbg.sweepVersion, rows: __dbg.rows.length, same: TrussApp.rows === __dbg.rows }));
  check('running a sweep moves the version and replaces the rows', r.v > v0 && r.rows > 0 && r.same, JSON.stringify(r));
  // Re-check edits the rows in place (D, util, passes): the version must still move, so caches keyed on it rebuild (Dev Lead, #331)
  const before = await p.evaluate(() => __dbg.sweepVersion);
  await p.evaluate(() => { const d = document.getElementById('rcGo'); let e = d; while (e) { if (e.tagName === 'DETAILS') e.open = true; e = e.parentElement; } document.getElementById('rcFS').value = '3'; d.click(); });
  await p.waitForTimeout(300);
  check('Re-check moves the version (rows edited in place)', await p.evaluate(v => __dbg.sweepVersion > v, before));

  // SweepState.live() (the UIE-12b seam, TE-B-838 a): while a sweep runs, the rows so far, done and total under kind 'sweep'; at rest, kind 'none'
  const idle = await p.evaluate(() => __dbg.live);
  check('nothing running: live() is kind none with no rows', idle.kind === 'none' && idle.rows.length === 0 && idle.done === 0 && idle.total === 0, JSON.stringify(idle));
  await p.evaluate(() => { window.__liveLog = []; __dbg.onLive(() => { const l = __dbg.live; window.__liveLog.push({ kind: l.kind, done: l.done, total: l.total, rows: l.rows.length }); }); });
  const v1 = await p.evaluate(() => __dbg.sweepVersion);
  await p.click('#runSweep');
  await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled, v1, { timeout: 120000 });
  const log = await p.evaluate(() => window.__liveLog), after = await p.evaluate(() => ({ live: __dbg.live, rows: __dbg.rows.length }));
  const mid = log.filter(x => x.done > 0 && x.done < x.total), last = log[log.length - 1] || {};
  check('while the sweep runs, live() is kind sweep and done only grows', log.length > 1 && log.every(x => x.kind === 'sweep' && x.total > 0) && log.every((x, i) => i === 0 || x.done >= log[i - 1].done), JSON.stringify(log.slice(0, 3)));
  check('the rows so far are readable before the end, never more than done', mid.length > 0 && mid.some(x => x.rows > 0) && mid.every(x => x.rows <= x.done), JSON.stringify(mid.slice(0, 3)));
  check('the last step is the whole run; then live() is kind none again and rows() holds the results', last.done === last.total && after.live.kind === 'none' && after.live.rows.length === 0 && after.rows > 0, JSON.stringify({ last, after }));

  // Run sweep from the keyboard (QA TE-B-895 (2), UI-K2 / WCAG 2.4.3): the button is switched off while it runs, so focus is held on the
  // bar's count line (sweepCount, tabindex -1) and never falls to <body>; when the run ends it is back on Run sweep
  await p.evaluate(() => { document.getElementById('runSweep').focus(); window.__focLog = []; window.__focIn = []; document.addEventListener('focusin', e => window.__focIn.push(e.target === document.body ? 'body' : (e.target.id || e.target.tagName)));
    const t = setInterval(() => { const a = document.activeElement; window.__focLog.push(!a || a === document.body ? 'body' : (a.id || a.tagName)); if (!document.getElementById('runSweep').disabled && window.__focLog.length > 5) clearInterval(t); }, 10); });
  const vK = await p.evaluate(() => __dbg.sweepVersion);
  await p.keyboard.press('Enter');
  await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled, vK, { timeout: 120000 });
  await p.waitForTimeout(250);
  const fk = await p.evaluate(() => ({ seen: [...new Set(window.__focLog)], moves: window.__focIn, now: document.activeElement && document.activeElement.id, tab: document.getElementById('sweepCount').getAttribute('tabindex') }));
  check('Enter on Run sweep runs the sweep and focus never falls to <body> while it runs', fk.moves.length > 0 && !fk.seen.includes('body') && !fk.moves.includes('body'), JSON.stringify(fk));
  check('while it runs focus is held on the bar\'s count line (tabindex -1, not a Tab stop)', fk.moves[0] === 'sweepCount' && fk.tab === '-1', JSON.stringify(fk));
  check('when the sweep ends focus is back on Run sweep', fk.now === 'runSweep' && fk.moves[fk.moves.length - 1] === 'runSweep', JSON.stringify(fk));
  // the full-search dialog gives focus back to the control that opened it (QA TE-B-850; UI-K2 / UI-W13): a pilot, then Esc and Cancel from 'Looks right'
  await p.evaluate(() => document.getElementById('bigSearch').click());
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden && document.getElementById('bigFull'), null, { timeout: 240000 });
  await p.waitForTimeout(300);
  const pilotLive = await p.evaluate(() => (window.__liveLog || []).filter(x => x.kind === 'pilot').length);
  check('a pilot reports as kind pilot while it runs', pilotLive > 0, String(pilotLive));
  const focusNow = () => p.evaluate(() => ({ open: !document.getElementById('bigModal').hidden, focus: document.activeElement && document.activeElement.id, go: document.getElementById('bigGo').textContent }));
  await p.evaluate(() => document.getElementById('bigFull').focus()); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  const opened = await focusNow();
  check("'Looks right' opens the full-search dialog with focus on Go", opened.open && opened.focus === 'bigGo', JSON.stringify(opened));
  check("UI-W13: the dialog's main button names the action and its size ('Run n designs', or 'Run for n h' with a time limit), never 'OK'", /^Run [\d,]+ designs$|^Run for [\d.]+ h$/.test(opened.go), opened.go);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  const esc = await focusNow();
  check('Esc closes it and focus is back on the button that opened it', !esc.open && esc.focus === 'bigFull', JSON.stringify(esc));
  await p.evaluate(() => { const b = document.getElementById('bigFull'); b.focus(); b.click(); }); await p.waitForTimeout(200);
  await p.evaluate(() => document.getElementById('bigNo').click()); await p.waitForTimeout(150);
  const no = await focusNow();
  check('Cancel closes it and focus is back on the opener', !no.open && no.focus === 'bigFull', JSON.stringify(no));
  // Tab stays inside the dialog (QA SHOULD 1 on #578; aria-modal, UI-K2): from Cancel, Tab wraps to the first control; from the first, Shift+Tab wraps to Cancel
  await p.evaluate(() => { const b = document.getElementById('bigFull'); b.focus(); b.click(); }); await p.waitForTimeout(200);
  const inDlg = () => p.evaluate(() => { const a = document.activeElement, m = document.getElementById('bigModal'); return { inside: m.contains(a), id: a && (a.id || a.name || a.tagName), first: (() => { const f = [...m.querySelectorAll('input, button, select')].filter(e => !e.disabled && e.offsetParent); return f.find(e => e.type !== 'radio' || e.checked) || f[0]; })().id || 'radio' }; });
  await p.evaluate(() => document.getElementById('bigNo').focus()); await p.keyboard.press('Tab'); await p.waitForTimeout(100);
  const wrapF = await inDlg();
  check('Tab from Cancel wraps to the first control of the dialog, never out of it', wrapF.inside && wrapF.id === wrapF.first, JSON.stringify(wrapF));
  await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(100);
  const wrapB = await inDlg();
  check('Shift+Tab from the first control wraps back to Cancel', wrapB.inside && wrapB.id === 'bigNo', JSON.stringify(wrapB));
  let stayed = true; for (let k = 0; k < 8; k++) { await p.keyboard.press('Tab'); if (!(await inDlg()).inside) stayed = false; }
  check('eight Tabs never leave the dialog', stayed);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  check('Esc still closes it with focus on the opener', (await focusNow()).focus === 'bigFull');
  // Cancel search (QA SHOULD 2 on #578): when the button hides itself at the end of a cancelled run, focus goes to Large search, not <body>
  await p.evaluate(() => { const b = document.getElementById('bigFull'); b.focus(); b.click(); }); await p.waitForTimeout(200);
  await p.evaluate(() => document.getElementById('bigGo').click()); await p.waitForTimeout(300);
  const running = await p.evaluate(() => ({ cancelShown: !document.getElementById('bigCancel').hidden, focus: document.activeElement && document.activeElement.id }));
  check('Go starts the run and Cancel search shows (focus on the opener while it is on screen)', running.cancelShown && running.focus === 'bigFull', JSON.stringify(running));
  await p.evaluate(() => { const c = document.getElementById('bigCancel'); c.focus(); c.click(); });
  await p.waitForFunction(() => document.getElementById('bigCancel').hidden && !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
  await p.waitForTimeout(200);
  const afterCancel = await p.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, body: document.activeElement === document.body }));
  check('after Cancel search hides itself, focus is on Large search, not <body>', !afterCancel.body && afterCancel.focus === 'bigSearch', JSON.stringify(afterCancel));
  // the UI Designer's nit on #584: when Large search isn't shown, Cancel search hands focus to Run sweep instead (a new pilot first: the box went with the run)
  const pilot = async () => { await p.evaluate(() => document.getElementById('bigSearch').click()); await p.waitForFunction(() => !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden && document.getElementById('bigFull') && !document.getElementById('bigBox').hidden, null, { timeout: 240000 }); await p.waitForTimeout(300); };
  await pilot();
  await p.evaluate(() => { const b = document.getElementById('bigFull'); b.focus(); b.click(); }); await p.waitForTimeout(200);
  await p.evaluate(() => document.getElementById('bigGo').click());
  await p.waitForFunction(() => !document.getElementById('bigCancel').hidden, null, { timeout: 20000 }); await p.waitForTimeout(150);
  await p.evaluate(() => { document.getElementById('bigSearch').hidden = true; const c = document.getElementById('bigCancel'); c.focus(); c.click(); });
  await p.waitForFunction(() => document.getElementById('bigCancel').hidden && !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
  await p.waitForTimeout(200);
  const fallback = await p.evaluate(() => { const r = { focus: document.activeElement && document.activeElement.id, body: document.activeElement === document.body }; document.getElementById('bigSearch').hidden = false; return r; });
  check('with Large search not shown, Cancel search hands focus to Run sweep, not <body>', !fallback.body && fallback.focus === 'runSweep', JSON.stringify(fallback));
  // the pilot box goes with 'Discard pilot' (and when a full search ends): focus on a control of it moves to Run sweep, never <body>
  await pilot();
  await p.evaluate(() => document.getElementById('bigDiscard').focus()); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  const disc = await p.evaluate(() => ({ boxHidden: document.getElementById('bigBox').hidden, focus: document.activeElement && document.activeElement.id, body: document.activeElement === document.body }));
  check("Enter on 'Discard pilot' closes the pilot box and focus lands on Run sweep, not <body>", disc.boxHidden && !disc.body && disc.focus === 'runSweep', JSON.stringify(disc));
  // QA SHOULD B on #590 (UI-K2 / WCAG 2.4.3): Enter on Large search switches the button off for the pilot, which would drop focus to <body>;
  // a pilot started from the keyboard holds focus on the bar's count line, as Run sweep does, and Large search gets it back when the pilot ends
  await p.evaluate(() => { document.getElementById('bigSearch').focus(); window.__focLog2 = []; window.__sawOff = false;
    const t = setInterval(() => { const a = document.activeElement, off = document.getElementById('bigSearch').disabled; window.__focLog2.push(!a || a === document.body ? 'body' : (a.id || a.tagName)); if (off) window.__sawOff = true; if (window.__sawOff && !off) clearInterval(t); }, 10); });
  const vP = await p.evaluate(() => __dbg.sweepVersion);
  await p.keyboard.press('Enter');
  await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('bigSearch').disabled && document.getElementById('bigCancel').hidden, vP, { timeout: 240000 });
  await p.waitForTimeout(250);
  const fk2 = await p.evaluate(() => ({ seen: [...new Set(window.__focLog2)], sawOff: window.__sawOff, now: document.activeElement && document.activeElement.id }));
  check('Enter on Large search: focus is held on the count line through the pilot, never on <body>, and is back on Large search at the end', fk2.sawOff && !fk2.seen.includes('body') && fk2.seen.includes('sweepCount') && fk2.now === 'bigSearch', JSON.stringify(fk2));
  // UIE-16 (WCAG 4.1.3, QA's SHOULD TE-B-959): a pilot's start and end are announced through #bigLive (role status, polite), a visually hidden
  // region beside #bigMsg; the per-step 'N of M designs' text stays in #bigMsg only. Sampled every 10 ms and on every change of #bigLive.
  await p.evaluate(() => { const L = document.getElementById('bigLive'), M = document.getElementById('bigMsg'); window.__say = { live: [], msg: [], seen: [], el: L ? { role: L.getAttribute('role'), aria: L.getAttribute('aria-live'), w: L.getBoundingClientRect().width, shown: getComputedStyle(L).display !== 'none' && !L.hidden } : null };
    if (L) new MutationObserver(() => window.__say.live.push(L.textContent)).observe(L, { childList: true, characterData: true, subtree: true });
    document.getElementById('bigSearch').focus(); window.__sawOff3 = false;
    const t = setInterval(() => { const off = document.getElementById('bigSearch').disabled; if (off) window.__sawOff3 = true; window.__say.seen.push(L ? L.textContent : null); window.__say.msg.push(M.textContent); if (window.__sawOff3 && !off && window.__say.seen.length > 30) clearInterval(t); }, 10); });
  const vL = await p.evaluate(() => __dbg.sweepVersion);
  await p.keyboard.press('Enter');
  await p.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('bigSearch').disabled && document.getElementById('bigCancel').hidden, vL, { timeout: 240000 });
  await p.waitForTimeout(400);
  const say = await p.evaluate(() => window.__say), prog = /\d of [\d,]+ designs/;
  const said = say.live.filter(Boolean), uniq = [...new Set(say.seen.filter(Boolean))];
  console.log(`  #bigLive through the pilot: ${JSON.stringify(said)}; #bigMsg progress samples: ${say.msg.filter(t => prog.test(t)).length}`);
  check('UIE-16: #bigLive is a polite status region, visually hidden but not display:none or hidden (so it is read)', !!say.el && say.el.role === 'status' && say.el.aria === 'polite' && say.el.shown && say.el.w <= 1, JSON.stringify(say.el));
  // UIE-17 (TE-B-1091): count announcements, not writes. bigSay() joins a line that comes within 60 ms of the last with '; ' (UI-K4: none is
  // dropped), so on a fast runner the start and the end of a short pilot can arrive in one write; split every write on '; ' before counting.
  const anns = said.flatMap(t => t.split('; ')).filter(Boolean);
  check('UIE-16: through a keyboard pilot #bigLive announces two lines, the start and the end (joined or not), and never carries the per-step progress', anns.length === 2 && /^Pilot started: [\d,]+ designs$/.test(anns[0]) && /^Pilot done: [\d,]+ designs, [\d,]+ pass$/.test(anns[1]) && !anns.some(t => prog.test(t)) && !uniq.some(t => prog.test(t)), JSON.stringify({ said, anns, uniq }));
  check('UIE-16: #bigMsg still shows the per-step progress (unchanged)', say.msg.some(t => prog.test(t)), JSON.stringify(say.msg.filter(Boolean).slice(0, 3)));
  // a second pilot, cancelled with Cancel search: #bigLive reads 'Pilot cancelled.'
  await p.evaluate(() => { document.getElementById('bigSearch').click(); const c = document.getElementById('bigCancel'); c.click(); });
  await p.waitForFunction(() => !document.getElementById('bigSearch').disabled && document.getElementById('bigCancel').hidden, null, { timeout: 240000 });
  await p.waitForTimeout(300);
  const canc = await p.evaluate(() => ({ live: document.getElementById('bigLive') && document.getElementById('bigLive').textContent, msg: document.getElementById('bigMsg').textContent }));
  // (a start that is still waiting its 60 ms when the cancel comes is joined to it, 'Pilot started: n designs; Pilot cancelled.', never dropped)
  check("UIE-16: a pilot cancelled with Cancel search: #bigLive ends 'Pilot cancelled.'", /(^|; )Pilot cancelled\.$/.test(canc.live || '') && canc.msg === 'Pilot cancelled.', JSON.stringify(canc));
  // QA's MUST on #600 at 316d1eb / UI-K4 (ui-spec 1.5.20): #bigLive is a child of <body>, so it stays rendered with the classic sweep section folded
  const foldC = await p.evaluate(() => { const d = document.getElementById('s-sweep'), L = document.getElementById('bigLive'), was = d ? d.open : null; if (d) d.open = false;
    const r = { parent: L.parentElement.tagName, folded: d ? !d.open : null, rendered: L.getClientRects().length > 0 && L.checkVisibility() }; if (d) d.open = was; return r; });
  check('UIE-16: with the classic sweep section folded, #bigLive is a child of <body> and still rendered (so it is read)', foldC.parent === 'BODY' && foldC.folded === true && foldC.rendered, JSON.stringify(foldC));
  // BPD-76 (TE-B-2172, Math's finding on #904): a run puts its rules beside the old rows at its start, and its own rows come only at its end. One that ends
  // without new rows (a cancel, an error) gives the old rules back, so 'Re-check results' scores the old rows by the rules they were made with.
  // Each case: a sweep of its own, then twice the FS in Inputs, the run, then a re-check with the rules from before the run, which must leave every deflection as it was.
  const rulesOf = () => p.evaluate(() => { const c = __dbg.ctx; return { FS: c.FS, bookKg: c.bookKg, defl: c.defl, minOv: c.minOv }; });
  const twiceFS = () => p.evaluate(() => { __dbg.S.mat.FS = __dbg.ctx.FS * 2; });
  const idleAgain = () => p.waitForFunction(() => !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden, null, { timeout: 240000 });
  const recheckSame = r => p.evaluate(r => { const D = __dbg.rows.map(q => q.D), v = { rcFS: r.FS, rcBook: r.bookKg, rcDefl: r.defl, rcOv: r.minOv };
    document.getElementById('rcInputs').checked = false; for (const k in v) document.getElementById(k).value = String(v[k]);
    document.getElementById('rcGo').click(); return { n: D.length, moved: __dbg.rows.filter((q, i) => q.D !== D[i]).length }; }, r);
  for (const [name, start] of [
    // the charts and the data sheet are painted once in mid-run, as an open window does, so the sheet has shown the run's own rules
    ['a cancelled quick look', () => { document.getElementById('bigSearch').click(); __dbg.drawTrackers(); document.getElementById('bigCancel').click(); }],
    // the sweep's progress bar goes missing once the run has started, so its first step throws
    ['a sweep that stops on an error', () => { const e = document.getElementById('sweepBar'); document.getElementById('runSweep').click(); __dbg.drawTrackers(); e.id = 'sweepBarGone'; setTimeout(() => { e.id = 'sweepBar'; }, 400); }],
  ]) {
    await p.evaluate(() => document.getElementById('runSweep').click()); await idleAgain();
    const was = await rulesOf(); await twiceFS();
    await p.evaluate(start); await idleAgain(); await p.waitForTimeout(500);
    const now = await rulesOf(), sheet = await p.evaluate(() => (/rules: FS ([\d.]+)/.exec(document.getElementById('sheetBody').textContent) || [])[1]);
    check(`BPD-76: after ${name} the rules beside the old rows are the ones from before, on the data sheet too`, JSON.stringify(now) === JSON.stringify(was) && +sheet === was.FS, JSON.stringify({ was, now, sheet }));
    const rc = await recheckSame(was);
    check(`BPD-76: after ${name} a re-check with those same rules leaves every deflection as it was`, rc.n > 0 && rc.moved === 0, JSON.stringify(rc));
    await p.evaluate(FS => { __dbg.S.mat.FS = FS; }, was.FS);
  }
  const FS0 = (await rulesOf()).FS; await twiceFS(); await pilot();
  const FS1 = (await rulesOf()).FS;
  check('BPD-76: after a finished quick look the rules are the new ones', FS1 === FS0 * 2, JSON.stringify({ FS0, FS1 }));
  check('no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();

  // UI-K4 (the UI Designer's and QA's MUST on #590 at e856959): in the window layout the held count line wears the page's 3 px ring the whole
  // run, never the browser's 1 px 'auto' ring, and on the pixels (QA's method) its ring band is more than 0 pixels with a median of at least 3:1.
  // Blueprint is where the 'auto' ring read 1.71:1; Notebook + Calculator draws the theme's dashed ring.
  const srv2 = await serve(undefined, { shell: true });
  const setTheme = (q, t) => q.evaluate(t => { const s = document.getElementById('themeSel'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true })); }, t);
  try {
    for (const th of ['blueprint', 'notebook-calc']) {
      const q = await openPage(b, srv2.url, { width: 1366, height: 900 }); await waitRows(q); await q.waitForTimeout(300);
      await setTheme(q, th); await q.waitForTimeout(300); await q.reload(); await waitRows(q); await q.waitForTimeout(300);
      await q.evaluate(() => { document.getElementById('runSweep').focus(); window.__out = []; window.__held = 0;
        const t = setInterval(() => { const e = document.getElementById('sweepCount'); if (document.activeElement === e) { window.__held++; const cs = getComputedStyle(e); window.__out.push(`${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineOffset} fv=${e.matches(':focus-visible')}`); } if (!document.getElementById('runSweep').disabled && window.__held) clearInterval(t); }, 10); });
      const vS = await q.evaluate(() => __dbg.sweepVersion);
      await q.keyboard.press('Enter');
      await q.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled, vS, { timeout: 120000 });
      await q.waitForTimeout(250);
      const out = await q.evaluate(() => ({ held: window.__held, seen: [...new Set(window.__out)], now: document.activeElement && document.activeElement.id }));
      check(`${th}: while the keyboard-started sweep runs the held count line wears the page's 3 px ring, never the browser's 'auto' ring`, out.held > 0 && out.seen.length > 0 && out.seen.every(s => /^(solid|dashed) 3px (3|4)px fv=true$/.test(s)) && out.now === 'runSweep', JSON.stringify(out));
      const r = await ringPx(q, '#sweepCount');
      check(`${th}: the held line's ring on the pixels: more than 0 ring pixels and a median of at least 3:1`, r.fv && r.n > 0 && r.med >= 3, JSON.stringify(r));
      // QA SHOULD A on #590 (WCAG 2.4.7 / 2.4.11): Cancel search hands focus to Large search; when that button has been scrolled out of sight
      // (QA saw it above the sweep body's visible area in Notebook), it is scrolled into view, so the focused control is never hidden.
      // In the window layout Large search lives in the bar's ⋯ panel (BPD-20 peek), whose body scrolls at 1366x900
      await q.evaluate(() => { const m = document.getElementById('sweepMore'); m.focus(); m.click(); });
      await q.waitForFunction(() => document.getElementById('bigSearch').getClientRects().length > 0, null, { timeout: 10000 }); await q.waitForTimeout(250);
      await q.evaluate(() => { window.__inView = e => { const r = e.getBoundingClientRect(); if (!r.width || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) return false;
        for (let a = e.parentElement; a; a = a.parentElement) { const cs = getComputedStyle(a); if (/(auto|scroll|hidden)/.test(cs.overflowY) && a.clientHeight) { const b = a.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) return false; } } return true; };
        window.__scroller = e => { for (let a = e.parentElement; a; a = a.parentElement) { const cs = getComputedStyle(a); if (/(auto|scroll)/.test(cs.overflowY) && a.scrollHeight > a.clientHeight + 10) return a; } return null; }; });
      // a pilot, then the full search from its 'Looks right' button: the full run is long enough to be cancelled (a warm pilot is over in under a second)
      await q.evaluate(() => document.getElementById('bigSearch').click());
      await q.waitForFunction(() => !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden && document.getElementById('bigFull') && !document.getElementById('bigBox').hidden, null, { timeout: 240000 }); await q.waitForTimeout(300);
      await q.evaluate(() => document.getElementById('bigFull').click());
      await q.waitForFunction(() => !document.getElementById('bigModal').hidden, null, { timeout: 10000 });
      await q.evaluate(() => document.getElementById('bigGo').click());
      await q.waitForFunction(() => !document.getElementById('bigCancel').hidden, null, { timeout: 20000 }); await q.waitForTimeout(150);
      const wasOut = await q.evaluate(() => { const e = document.getElementById('bigSearch'), sc = window.__scroller(e); if (sc) sc.scrollTop = sc.scrollHeight; else window.scrollTo(0, document.documentElement.scrollHeight); const c = document.getElementById('bigCancel'), on = !c.hidden; c.focus({ preventScroll: true }); c.click(); return { out: !window.__inView(e), cancelShown: on, sc: sc ? (sc.id || sc.className) : 'window', top: sc ? sc.scrollTop : scrollY }; });
      await q.waitForFunction(() => document.getElementById('bigCancel').hidden && !document.getElementById('runSweep').disabled, null, { timeout: 120000 }); await q.waitForTimeout(250);
      const vis = await q.evaluate(() => { const e = document.getElementById('bigSearch'), sc = window.__scroller(e), r = e.getBoundingClientRect(), b = sc ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight };
        return { focus: document.activeElement && document.activeElement.id, inView: window.__inView(e), top: sc ? sc.scrollTop : scrollY, roomTop: Math.round(r.top - b.top), roomBottom: Math.round(b.bottom - r.bottom), ring: getComputedStyle(e).outlineWidth + ' ' + getComputedStyle(e).outlineOffset }; });
      check(`${th}: after Cancel search, Large search has focus and is scrolled into view (it was scrolled out of sight before)`, wasOut.out && wasOut.cancelShown && vis.focus === 'bigSearch' && vis.inView, JSON.stringify({ before: wasOut, after: vis }));
      // the UI Designer's MUST on #593 (UI-K4, the ring on every side): the scroll stops short of the box's edge by the ring's outset plus its width (3 + 3 px;
      // Notebook 4 + 3 px), so the edge can't clip the ring. At scrollTop 0 the box can give no more than its own padding (Notebook + Calculator: 4 px, the
      // UI Designer's SHOULD for the UI Engineer on #593), so the room asked for is 7 px or the room at rest, whichever is less
      const atRest = vis.roomTop + vis.top;
      check(`${th}: Large search scrolled back into view keeps room for its whole ring to the scroll box's edges: 7 px, or the box's own room at rest if that is less (UI-K4)`, vis.roomTop >= Math.min(7, atRest) && vis.roomBottom >= 7, JSON.stringify({ ...vis, atRest }));
      // QA's MUST on #600 at 316d1eb (UI-K4, ui-spec 1.5.20): with Sweep settings folded (the default), a full search cancelled from the bar
      // is still read: #bigLive sits next to #toast (the shell keeps them together on the stage), outside every window, rendered, and reads the cancel line. Blueprint only (the place is the same in every theme).
      if (th === 'blueprint') {
        await q.evaluate(() => document.getElementById('bigSearch').click());
        await q.waitForFunction(() => !document.getElementById('runSweep').disabled && document.getElementById('bigCancel').hidden && document.getElementById('bigFull') && !document.getElementById('bigBox').hidden, null, { timeout: 240000 }); await q.waitForTimeout(300);
        await q.evaluate(() => document.getElementById('bigFull').click());
        await q.waitForFunction(() => !document.getElementById('bigModal').hidden, null, { timeout: 10000 });
        await q.evaluate(() => document.getElementById('bigGo').click());
        await q.waitForFunction(() => !document.getElementById('bigCancel').hidden, null, { timeout: 20000 }); await q.waitForTimeout(150);
        const fold = await q.evaluate(() => { const W = document.querySelector('.s-pan[data-win="sweep"]'), m = document.getElementById('sweepMore'); if (W && W.dataset.more === '1') m.click();
          const bd = W && W.querySelector('.s-bd'); return { folded: !!W && W.dataset.more !== '1' && getComputedStyle(bd).display === 'none', cancelInBar: !!document.getElementById('bigCancel').closest('.s-sum') }; });
        await q.focus('#bigCancel'); await q.keyboard.press('Enter');
        await q.waitForFunction(() => document.getElementById('bigCancel').hidden && !document.getElementById('runSweep').disabled, null, { timeout: 120000 }); await q.waitForTimeout(300);
        const fl = await q.evaluate(() => { const L = document.getElementById('bigLive'), W = document.querySelector('.s-pan[data-win="sweep"]');
          return { parent: L.parentElement.id || L.parentElement.tagName, inWindow: !!L.closest('.s-pan'), nextToToast: L.previousElementSibling && L.previousElementSibling.id === 'toast', rendered: L.getClientRects().length > 0 && L.checkVisibility(), role: L.getAttribute('role'), live: L.textContent.slice(0, 40), stillFolded: W.dataset.more !== '1' }; });
        check(`${th}: Sweep settings folded, a full search cancelled from the bar with Enter: #bigLive sits next to #toast, outside every window, is rendered and reads 'Cancelled after n designs' (QA's MUST on #600)`, fold.folded && fold.cancelInBar && fl.stillFolded && !fl.inWindow && fl.nextToToast && fl.rendered && fl.role === 'status' && /(^|; )Cancelled after [\d,]+ designs/.test(fl.live), JSON.stringify({ fold, fl }));
      }
      check(`${th}: no script errors`, q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
      await q.close();
    }
  } finally { srv2.close(); }
} finally { await b.close(); srv.close(); }
const fails = check.results.filter(x => !x.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} sweep-state checks passed`);
process.exit(fails.length ? 1 : 0);
