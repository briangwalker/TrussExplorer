// The Members tab in Analysis (#416, TE-B-332; UI-S6, UI-W21, UI-H4) on the real built page (balsaPixel layout):
// the last tab of Analysis, every member highest use first, Copy / Download give the app's own CSV, a row lights the
// member in the drawing, and it redraws when the bridge changes.
//   node tests/ui/memberstab.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('members tab: ');
try {
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    const p = await openPage(b, srv.url, vp), tag = ` (${vp.width}x${vp.height})`;
    await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(600);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('#trackTabs [role="tab"]')].map(t => t.dataset.t));
    check('Members is the last tab of Analysis (UI-S6)' + tag, tabs[tabs.length - 1] === 'mem', tabs.join());
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(400);
    const t = await p.evaluate(() => {
      const tbl = document.getElementById('memTbl'), panel = document.getElementById('memPanel'), r = panel.getBoundingClientRect();
      const keys = [...tbl.querySelectorAll('tbody tr[data-key]')].map(x => +x.dataset.key);
      const use = keys.map(k => __dbg.res.members.find(m => m.k === k).util);
      return { shown: !panel.hidden && r.width > 0 && r.height > 0, n: keys.length, want: __dbg.res.members.length, sorted: use.every((u, i) => i === 0 || use[i - 1] >= u),
        onScreen: r.top < innerHeight && r.bottom > 0, clear: (() => { const tb = panel.querySelector('[data-act="members-csv"]').getBoundingClientRect(), x = document.elementFromPoint(tb.left + tb.width / 2, tb.top + tb.height / 2); return !!x && !!x.closest('[data-act="members-csv"]') && tb.bottom <= innerHeight && tb.right <= innerWidth; })(),
        wrapIn: (() => { const w = document.getElementById('memWrap').getBoundingClientRect(); return w.bottom <= innerHeight && w.right <= innerWidth; })(), sel: document.querySelector('#trackTabs [data-t="mem"]').getAttribute('aria-selected'),
        btns: [...panel.querySelectorAll('[data-act]')].map(x => x.dataset.act).join() };
    });
    check('the tab shows the table on screen, every member, highest use first' + tag, t.shown && t.onScreen && t.n === t.want && t.n > 0 && t.sorted && t.sel === 'true', JSON.stringify(t));
    check('Copy table and Download CSV are there, on screen and not under a window (UI-A21)' + tag, /^mem-reset,members-copy,members-csv$/.test(t.btns.split(',').filter(a => !/^mem-(less|more|bundle|focus)$/.test(a)).join()) && t.clear, JSON.stringify({ btns: t.btns, clear: t.clear }));
    check('the table scrolls inside the free part of the screen, nothing off the page' + tag, t.wrapIn);
    if (vp.width === 1280) {
      // Download gives the app's own CSV, byte for byte (the Drawing window's file)
      await p.click('#memPanel [data-act="members-csv"]');
      await p.waitForSelector('#saveModal:not([hidden])', { timeout: 4000 }).catch(() => null);   // the app's usual name pop-up
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.click('#saveGo').catch(() => null)]);
      const txt = dl ? await (await import('fs')).promises.readFile(await dl.path(), 'utf8') : '';
      const want = await p.evaluate(() => window.TrussApp && typeof window.TrussApp.csvText === 'function' ? window.TrussApp.csvText() : null);
      const body = txt.split('\n').filter(l => !l.startsWith('# ')).join('\n');
      const viaView = await p.evaluate(() => TrussMembersView.csvOf(TrussMembersView.csvRows(TrussMembers.rows(__dbg.tr, __dbg.res), TrussExport.TYPE_LABEL)));
      check('Download CSV saves <name>_members.csv with the app\'s own table', !!dl && /_members\.csv$/.test(dl.suggestedFilename()) && body === viaView && (want == null || txt === want) && /^# /.test(txt), dl ? dl.suggestedFilename() : 'no download');
      // hover a row: that member lights in the drawing; leave: it goes out; pick: it stays
      const k = await p.evaluate(() => document.querySelector('#memTbl tbody tr[data-key]').dataset.key);
      await p.hover(`#memTbl tbody tr[data-key="${k}"]`); await p.waitForTimeout(100);
      const lit = await p.evaluate(k => document.querySelector(`#memTbl tbody tr[data-key="${k}"]`).classList.contains('lit') && [...document.querySelectorAll('#draw .mem')].some(l => +l.dataset.k === +k && +l.getAttribute('stroke-width') === 5.5), k);
      check('hovering a row lights the row and that member in the drawing (UI-H4)', lit);
      await p.click(`#memTbl tbody tr[data-key="${k}"]`); await p.mouse.move(2, 2); await p.waitForTimeout(100);
      const kept = await p.evaluate(k => document.querySelector(`#memTbl tbody tr[data-key="${k}"]`).getAttribute('aria-selected') === 'true' && [...document.querySelectorAll('#draw .mem')].some(l => +l.dataset.k === +k && +l.getAttribute('stroke-width') === 5.5), k);
      check('a picked row stays lit, and so does its member, after the pointer leaves', kept);
      // the bridge changes: the table redraws with the new numbers and keeps the pick
      const before = await p.evaluate(() => document.querySelector('#memTbl tbody').textContent);
      await p.evaluate(() => { __dbg.S.height = (+__dbg.S.height || 60) + 15; window.TrussApp.update ? window.TrussApp.update() : null; });
      await p.evaluate(() => { const el = document.getElementById('height'); if (el) { el.value = String(__dbg.S.height); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('input', { bubbles: true })); } }); await p.waitForTimeout(300);
      const after = await p.evaluate(k => ({ txt: document.querySelector('#memTbl tbody').textContent, kept: (document.querySelector(`#memTbl tbody tr[data-key="${k}"]`) || {}).ariaSelected }), k);
      check('it redraws when the bridge changes, and the pick stays', after.txt !== before && after.kept === 'true', JSON.stringify({ kept: after.kept }));
      // keys: one Tab stop, arrows move
      await p.focus('#memTbl tbody [tabindex="0"]'); await p.keyboard.press('ArrowDown');
      const keys = await p.evaluate(() => ({ focus: document.activeElement.closest && !!document.activeElement.closest('#memTbl'), stops: document.querySelectorAll('#memTbl [tabindex="0"]').length }));
      check('one Tab stop, and the arrow keys move inside the table', keys.focus && keys.stops === 1, JSON.stringify(keys));
      // a redraw while a cell has focus keeps focus on the same member and column (Chaos Tester TE-B-462)
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
      const was = await p.evaluate(() => { const c = document.activeElement, tr = c.closest('tr'); return { k: tr.dataset.key, col: [...tr.children].indexOf(c) }; });
      await p.evaluate(() => { const el = document.getElementById('height'); __dbg.S.height = (+__dbg.S.height || 60) - 5; if (el) { el.value = String(__dbg.S.height); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('input', { bubbles: true })); } }); await p.waitForTimeout(300);
      const now = await p.evaluate(() => { const c = document.activeElement, tr = c && c.closest && c.closest('#memTbl tbody tr'); return tr ? { k: tr.dataset.key, col: [...tr.children].indexOf(c), stops: document.querySelectorAll('#memTbl [tabindex="0"]').length } : { lost: c && c.tagName }; });
      check('after a redraw, focus is still on the same member and column, one Tab stop', now.k === was.k && now.col === was.col && now.stops === 1, JSON.stringify({ was, now }));
      // UI-S6 1.5.5 / 1.5.7: the All columns switch and the Use sort (UI Engineer, #438)
      const cols = () => p.evaluate(() => [...document.querySelectorAll('#memTbl thead th')].map(x => x.textContent.trim().replace(/\s*[▼▲]$/, '')));
      check('the short column set by default (Sticks and Focus always shown, UI-S10)', JSON.stringify(await cols()) === JSON.stringify(['Member', 'i–j', 'Sticks', 'L (mm)', 'F (N)', 'T/C', 'P_cr (N)', 'Buckling?', 'Use', 'Focus']), JSON.stringify(await cols()));
      await p.click('#memAll'); await p.waitForTimeout(150);
      check('All columns adds Type and Capacity, and the switch keeps focus', (await cols()).join() === 'Member,i–j,Type,Sticks,L (mm),F (N),T/C,P_cr (N),Buckling?,Capacity (N),Use,Focus' && await p.evaluate(() => document.activeElement.id === 'memAll' && document.activeElement.getAttribute('aria-checked') === 'true'), (await cols()).join());
      const firstUse = () => p.evaluate(() => document.querySelector('#memTbl caption').textContent);
      await p.click('#memTbl .te-sort'); await p.waitForTimeout(150);
      check('the Use header sorts lowest first, and says so', /lowest use first/.test(await firstUse()) && await p.evaluate(() => document.querySelector('#memTbl [aria-sort]').getAttribute('aria-sort') === 'ascending' && document.activeElement.classList.contains('te-sort')), await firstUse());
      const csvSame = await p.evaluate(() => { const V = window.TrussMembersView; return V.csvRows(TrussMembers.rows(__dbg.tr, __dbg.res), window.TrussExport.TYPE_LABEL)[0].length; });
      check('the CSV keeps all 13 columns whatever the screen shows', csvSame === 13, String(csvSame));
      // after a reload, the tab is remembered
      await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res); await p.waitForTimeout(600);
      check('the Members tab is remembered after a reload', await p.evaluate(() => __dbg.S.tab === 'mem' && !document.getElementById('memPanel').hidden && !!document.getElementById('memTbl')));
      check('All columns and the sort are remembered after a reload (per viewer)', await p.evaluate(() => document.getElementById('memAll').getAttribute('aria-checked') === 'true' && /lowest use first/.test(document.querySelector('#memTbl caption').textContent)));
    }
    check('no script errors' + tag, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // RMA-73 (TE-B-1813; #729, QA TE-B-1809, WCAG 2.4.3, UI-K3): a Members panel re-draw (renderMembers, here __dbg.drawTrackers(),
  // as the sweep's end and redrawSoon do it) keeps keyboard focus on the control that had it: the All columns switch, each toolbar
  // button, Side truss / Whole bridge in 3D, and −, +, ◎ in a row; same data-act, same row, :focus-visible, the page not scrolled.
  // It re-draws on purpose, with no wait-out of re-draws. A + that the re-draw disables (4 sticks) falls back to its row's cell.
  for (const theme of ['wireframe', 'notebook-calc']) for (const mode of ['2d', '3d']) {
    const p = await openPage(b, srv.url, { width: 1280, height: 720 }), L = `RMA-73 ${theme} ${mode}`;
    await p.emulateMedia({ colorScheme: 'light' });
    await p.evaluate(t => __shell.applyTheme(t), theme); await p.waitForTimeout(400);
    await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(400);
    await p.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), mode); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(500);
    const k = await p.evaluate(() => document.querySelector('#memTbl tbody tr[data-key]').dataset.key);
    const inRow = a => `#memTbl tbody tr[data-key="${k}"] [data-act="${a}"]`;
    await p.evaluate(s => document.querySelector(s).click(), inRow('mem-more')); await p.waitForTimeout(300);   // 2 sticks: − and + both live
    const ctls = [['All columns switch', '#memAll'], ['All members to 1 stick', '#memPanel [data-act="mem-reset"]'],
      ['Copy table', '#memPanel [data-act="members-copy"]'], ['Download CSV', '#memPanel [data-act="members-csv"]']];
    if (mode === '3d') ctls.push(['Side truss (2D)', '#memPanel [data-act="mem-side"]'], ['Whole bridge (3D)', '#memPanel [data-act="mem-whole"]']);
    ctls.push([`Fewer sticks, member ${k}`, inRow('mem-less')], [`More sticks, member ${k}`, inRow('mem-more')], [`Focus member ${k}`, inRow('mem-focus')]);
    const who = () => p.evaluate(() => { const a = document.activeElement, tr = a && a.closest && a.closest('#memTbl tbody tr[data-key]');
      return { tag: a ? a.tagName : null, act: a ? (a.dataset.act || a.id || '') : '', key: tr ? tr.dataset.key : null, col: tr && a.parentElement === tr ? [...tr.children].indexOf(a) : -1,
        fv: !!a && a.matches(':focus-visible'), page: (document.scrollingElement || document.documentElement).scrollTop }; });
    for (const [name, sel] of ctls) {
      await p.keyboard.press('Shift'); await p.focus(sel);   // a key first, so the focus is a keyboard one (:focus-visible)
      const was = await who();
      await p.evaluate(() => __dbg.drawTrackers()); await p.waitForTimeout(80);
      const now = await who();
      check(`${L}: a re-draw keeps focus on '${name}' (same control, same row, ring on, page not scrolled)`,
        was.act !== '' && now.act === was.act && now.key === was.key && now.tag === 'BUTTON' && now.fv && now.page === was.page, JSON.stringify({ was, now }));
    }
    // the disabled case: + at 3 sticks, pressed, re-draws with + disabled (4 sticks): focus goes to that row's Sticks cell
    await p.evaluate(s => document.querySelector(s).click(), inRow('mem-more')); await p.waitForTimeout(300);
    await p.keyboard.press('Shift'); await p.focus(inRow('mem-more'));
    const col = await p.evaluate(s => { const td = document.querySelector(s).closest('td,th'); return [...td.parentElement.children].indexOf(td); }, inRow('mem-more'));
    await p.evaluate(s => document.querySelector(s).click(), inRow('mem-more')); await p.waitForTimeout(300);
    const dis = await who(), off = await p.evaluate(s => { const x = document.querySelector(s); return !!x && x.disabled; }, inRow('mem-more'));
    check(`${L}: a + the re-draw disables (4 sticks) gives focus to its row's Sticks cell, never <body>`, off && dis.tag !== 'BODY' && dis.key === k && dis.col === col, JSON.stringify({ off, col, dis }));
    check(`${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // RMA-76 (TE-B-1854; QA TE-B-1847, #736 follow-up, WCAG 2.4.3, UI-K3): a re-draw also keeps keyboard focus on the Design facts
  // summary, the table's sort button and the help line's ⓘ (#memHelpBtn, shown in 3D at 1024x560 when the help line folds; at 1024x600 the one-row sweep bar, #766, may leave it room):
  // same control, :focus-visible, the page not scrolled. An ⓘ that the re-draw's fit hides (the line unfolds) falls back to the
  // All columns switch, never <body>. It re-draws on purpose, with no wait-out of re-draws, as the RMA-73 block does.
  for (const theme of ['wireframe', 'notebook-calc']) for (const mode of ['2d', '3d']) for (const vp of [{ width: 1280, height: 720 }, { width: 1024, height: 600 }, { width: 1024, height: 560 }]) {
    const p = await openPage(b, srv.url, vp), L = `RMA-76 ${theme} ${mode} ${vp.width}x${vp.height}`;
    await p.emulateMedia({ colorScheme: 'light' });
    await p.evaluate(t => __shell.applyTheme(t), theme); await p.waitForTimeout(400);
    await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(400);
    await p.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), mode); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(600);
    const who = () => p.evaluate(() => { const a = document.activeElement;
      return { tag: a ? a.tagName : null, id: a ? a.id : '', cls: a ? String(a.className) : '', sort: a && a.dataset ? a.dataset.sort || '' : '', inFacts: !!a && !!a.closest && !!a.closest('.mv-facts'),
        fv: !!a && a.matches(':focus-visible'), page: (document.scrollingElement || document.documentElement).scrollTop }; });
    const ctls = [['Design facts (hand-check)', '#memPanel .mv-facts > summary', n => n.tag === 'SUMMARY' && n.inFacts],
      ['the sort button', '#memTbl .te-sort', (n, w) => n.tag === 'BUTTON' && /\bte-sort\b/.test(n.cls) && n.sort === w.sort]];
    const help = mode === '3d' && vp.height === 560;
    if (help) ctls.push(['More help on sticks (ⓘ)', '#memHelpBtn', n => n.id === 'memHelpBtn']);
    if (help) check(`${L}: the help line is folded, so ⓘ shows (the case under test)`, await p.evaluate(() => { const x = document.getElementById('memHelpBtn'); return !!x && x.getClientRects().length > 0; }));
    for (const [name, sel, same] of ctls) {
      await p.keyboard.press('Shift'); await p.focus(sel);   // a key first, so the focus is a keyboard one (:focus-visible)
      const was = await who();
      await p.evaluate(() => __dbg.drawTrackers()); await p.waitForTimeout(80);
      const now = await who();
      check(`${L}: a re-draw keeps focus on '${name}' (same control, ring on, page not scrolled)`, same(was, was) && same(now, was) && now.fv && now.page === was.page, JSON.stringify({ was, now }));
    }
    if (help) {
      // the ⓘ gone: everything else on the stage out of the way in the same task, so the re-draw's fit has room and unfolds the line
      await p.keyboard.press('Shift'); await p.focus('#memHelpBtn');
      const r = await p.evaluate(() => {
        const st = document.getElementById('stage'), box = document.getElementById('memPanel'), off = [];
        for (const e of st.children) if (getComputedStyle(e).position === 'absolute' && !e.contains(box) && !e.hidden) { e.hidden = true; off.push(e); }
        __dbg.drawTrackers();
        const x = document.getElementById('memHelpBtn'), a = document.activeElement, out = { gone: !x || x.getClientRects().length === 0, id: a ? a.id : '', tag: a ? a.tagName : '' };
        off.forEach(e => { e.hidden = false; });
        return out;
      });
      check(`${L}: an ⓘ the re-draw hides (the line unfolds) gives focus to the All columns switch, never <body>`, r.gone && r.id === 'memAll', JSON.stringify(r));
    }
    check(`${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // BPD-54 (TE-B-1899, UI-A24 1.5.38, Brian D53.2 a): the table uses the WHOLE width, to 8 px from the stage's right edge, under the
  // right-edge windows, whenever that shows at least as many rows as the narrower box beside the stack; else the narrower box (the
  // tall-stack short-window case: the PIP open at the bottom right). Each size in 2D and 3D, with the PIP open and with it folded.
  // BPD-56 (TE-B-1951, #764): a fold moves the window at once and memFit follows 2 or 3 animation frames later. In 3D a software-drawn
  // frame takes 0.25 to 0.75 s here, so a fixed 500 ms could read the list before its fit. settled() counts frames instead: the fit
  // (its row counts, box and css) and every window's box the same over 5 frames in a row, 20 s at most. It never looks at WHICH box won.
  const settled = p => p.evaluate(async () => {
    const box = document.getElementById('memPanel'), w = document.getElementById('memWrap'), t0 = performance.now();
    const sig = () => JSON.stringify([box.dataset.wide, box.dataset.rows, box.dataset.short, box.style.cssText, w.style.cssText,
      [...document.getElementById('stage').children].filter(e => getComputedStyle(e).position === 'absolute').map(e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); })]);
    let last = sig(), same = 0, frames = 0;
    while (same < 5 && performance.now() - t0 < 20000) { await new Promise(r => requestAnimationFrame(r)); frames++; const s = sig(); same = s === last ? same + 1 : 0; last = s; }
    return { ok: same >= 5, frames, ms: Math.round(performance.now() - t0) };
  });
  for (const vp of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1857, height: 960 }, { width: 1024, height: 600 }]) for (const mode of ['2d', '3d']) {
    const p = await openPage(b, srv.url, vp);
    await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(400);
    await p.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), mode); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(600);
    for (const pip of ['W', 'T']) {
      const L = `BPD-54 ${vp.width}x${vp.height} ${mode} PIP ${pip === 'W' ? 'open' : 'folded'}`;
      await p.evaluate(s => __shell.setState('pip', s), pip); await p.waitForTimeout(500);
      const fit = await settled(p); check(`${L}: the list's fit settles`, fit.ok, JSON.stringify(fit));
      const m = await p.evaluate(() => {
        const box = document.getElementById('memPanel'), w = document.getElementById('memWrap'), st = document.getElementById('stage'), q = w.getBoundingClientRect();
        const wins = [...st.children].filter(e => getComputedStyle(e).position === 'absolute' && !e.contains(box)).map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
        const rows = [...w.querySelectorAll('tbody tr')].map(r => r.getBoundingClientRect()).filter(r => r.top < q.bottom && r.bottom > q.top);
        const under = rows.some(r => wins.some(o => o.left < Math.min(r.right, q.right) && o.right > Math.max(r.left, q.left) && o.top < Math.min(r.bottom, q.bottom) && o.bottom > Math.max(r.top, q.top)));
        const tabR = wins.filter(o => o.right >= innerWidth - 1 && o.width <= 40 && o.top < q.bottom && o.bottom > q.top).map(o => o.left);
        const edge = tabR.length ? Math.min(...tabR) : innerWidth;
        // the narrower box's rows, measured: the free box beside the right-edge stack (what the list had before 1.5.38)
        // counts: the two boxes' rows as memFit measured them when it chose (free / wide), read with the box itself (BPD-56), never a call later
        return { counts: box.dataset.rows || '', wide: box.dataset.wide === '1', right: Math.round(q.right), edge, under, sh: document.scrollingElement.scrollHeight, h: innerHeight,
          rowsNow: Math.floor((w.clientHeight - w.querySelector('thead').getBoundingClientRect().height) / (rows[0] ? rows[0].height : 36)), short: !!box.dataset.short };
      });
      if (m.wide) check(`${L}: the full-width box: the table's right edge is within 8 px of the stage's right edge (or a right-edge tab)`, m.edge - m.right >= 0 && m.edge - m.right <= 8.5, JSON.stringify(m));
      check(`${L}: no row under a window, and the document is the window's height`, !m.under && m.sh === m.h, JSON.stringify(m));
      const rows = m.counts.split('/').map(Number);   // against the box in use, measured here
      if (rows.length === 2) check(`${L}: the box in use shows at least as many rows as the other one (free ${rows[0]} / wide ${rows[1]})`, m.wide ? rows[1] >= rows[0] && m.rowsNow >= rows[0] : rows[1] < rows[0], JSON.stringify({ m, rows }));
      if (pip === 'T') check(`${L}: with nothing tall at the right, the full-width box is the one in use`, m.wide || m.short, JSON.stringify(m));
      if (pip === 'W') check(`${L}: the tall-stack case (the PIP open at the bottom right) keeps the narrower box`, !m.wide, JSON.stringify(m));
    }
    // a window folding re-lays it out at once, the scroll and the focused row kept (UI-A24)
    await p.evaluate(() => __shell.setState('pip', 'W')); await p.waitForTimeout(500); await settled(p);
    await p.focus('#memTbl tbody [tabindex="0"]'); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowDown');
    const was = await p.evaluate(() => ({ k: document.activeElement.closest('tr').dataset.key, s: document.getElementById('memWrap').scrollTop }));
    await p.evaluate(() => __shell.setState('pip', 'T')); await p.waitForTimeout(500); await settled(p);
    const now = await p.evaluate(() => { const a = document.activeElement, tr = a && a.closest && a.closest('#memTbl tbody tr'), w = document.getElementById('memWrap'), q = w.getBoundingClientRect(), r = a.getBoundingClientRect();
      return { k: tr ? tr.dataset.key : null, wide: document.getElementById('memPanel').dataset.wide === '1', inView: r.top >= q.top && r.bottom <= q.bottom, page: document.scrollingElement.scrollTop }; });
    check(`BPD-54 ${vp.width}x${vp.height} ${mode}: folding the PIP re-lays the list at once; the focused row is kept and in view, the page not scrolled`, now.k === was.k && now.inView && now.page === 0 && now.wide, JSON.stringify({ was, now }));
    check(`BPD-54 ${vp.width}x${vp.height} ${mode}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // BPD-55 (TE-B-1907; #752, #753; UI-A24): (1) on a short stage with Inputs open the tab scrolls inside #memPanel, so the list's own
  // rectangle can reach past the Sweep bar while #memPanel clips it 8 px above: what is PAINTED is checked (the clipped rectangle and a
  // hit test), never the bare rectangle. (2) The list starts at the Inputs window or its tab, not right of the Sweep bar, unless Sweep
  // settings stand open beside it. (3) The Use bar is wider in the full-width box; the Member column keeps its width.
  {
    const look = p => p.evaluate(() => {
      const box = document.getElementById('memPanel'), w = document.getElementById('memWrap'), st = document.getElementById('stage'), B = box.getBoundingClientRect(), q = w.getBoundingClientRect();
      const sr = e => { const r = e && e.getBoundingClientRect(); return r && r.width > 1 && r.height > 1 ? r : null; };
      const top = Math.max(q.top, B.top), bottom = Math.min(q.bottom, B.top + box.clientHeight), sweep = sr(document.getElementById('win-sweep'));
      const wins = [...st.children].filter(e => getComputedStyle(e).position === 'absolute' && !e.contains(box)).map(sr).filter(Boolean);
      const rows = [...w.querySelectorAll('tbody tr')].map(e => ({ e, r: e.getBoundingClientRect() }));
      const head = w.querySelector('thead').getBoundingClientRect().bottom;
      // whole rows on screen, and any window over a painted part of the list
      const whole = rows.filter(({ e, r }) => r.top >= head - 1 && r.top >= top - 1 && r.bottom <= bottom + 1 && e.contains(document.elementFromPoint(q.left + 20, (r.top + r.bottom) / 2))).length;
      const under = bottom > top && wins.some(o => o.left < q.right && o.right > q.left && o.top < bottom && o.bottom > top);
      const inp = sr(document.getElementById('win-inputs')) || sr(st.querySelector('.tabE[data-tab="inputs"]'));
      const bars = [...new Set([...w.querySelectorAll('.mv-bar')].map(e => Math.round(e.getBoundingClientRect().width)))], use = w.querySelector('.mv-bar').closest('td');
      return { short: !!box.dataset.short, fold: !!document.querySelector('#memHelp[data-fold]'), facts: document.querySelector('#memPanel .mv-facts').open, whole, under, gap: sweep ? Math.round(sweep.top - bottom) : null,
        fromInputs: inp ? Math.round(q.left - inp.right) : null, wide: box.dataset.wide === '1', bars, member: Math.round(w.querySelector('tbody .rh').getBoundingClientRect().width * 10) / 10, spill: use.scrollWidth - use.clientWidth, page: document.scrollingElement.scrollHeight - innerHeight };
    });
    const open = async (vp, mode) => {
      const p = await openPage(b, srv.url, vp);
      await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(300);
      await p.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), mode); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(300);
      return p;
    };
    const put = async (p, inputs, pip) => { await p.evaluate(([i, q]) => { __shell.setState('inputs', i); __shell.setState('pip', q); }, [inputs, pip]); await p.waitForTimeout(400); return settled(p); };
    for (const mode of ['2d', '3d']) {
      const p = await open({ width: 1024, height: 600 }, mode);
      for (const pip of ['T', 'W']) {
        const L = `BPD-55 1024x600 ${mode} Inputs open, PIP ${pip === 'W' ? 'open' : 'folded'}`, fit = await put(p, 'W', pip), a = await look(p);
        // BPD-63: the note folds with the help line, so with the PIP folded 3 rows fit and the tab no longer needs to scroll
        check(`${L}: too short for 3 rows, so the short-height steps ran (help line folded, Design facts closed${pip === 'W' ? ', the tab scrolls' : ', and 3 whole rows show'})`, fit.ok && a.fold && !a.facts && (pip === 'W' ? a.short : !a.short && a.whole >= 3), JSON.stringify({ fit, a }));
        check(`${L}: no painted row under a window, 8 px or more above the Sweep bar, the page doesn't scroll`, !a.under && a.gap >= 8 && a.page === 0, JSON.stringify(a));
        await p.evaluate(() => { const x = document.getElementById('memPanel'); x.scrollTop = x.scrollHeight; }); const z = await look(p);
        check(`${L}: the tab scrolled to its end: rows still clear of every window, the list ends 8 px above the Sweep bar or higher`, !z.under && z.gap >= 8 && (pip === 'W' || (z.gap === 8 && z.whole >= 3)), JSON.stringify(z));
        await p.evaluate(() => { document.getElementById('memPanel').scrollTop = 0; });
      }
      check(`BPD-55 1024x600 ${mode}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
    }
    for (const vp of [{ width: 1857, height: 960 }, { width: 1920, height: 1080 }, { width: 2560, height: 1300 }]) for (const mode of ['2d', '3d']) {
      const p = await open(vp, mode), S = `BPD-55 ${vp.width}x${vp.height} ${mode}`;
      let free = null;
      for (const [inputs, pip] of [['T', 'W'], ['T', 'T'], ['W', 'T']]) {
        const L = `${S} Inputs ${inputs === 'W' ? 'open' : 'as its tab'}, PIP ${pip === 'W' ? 'open' : 'folded'}`, fit = await put(p, inputs, pip), a = await look(p);
        check(`${L}: the list starts 8 px from the Inputs ${inputs === 'W' ? 'window' : 'tab'}`, fit.ok && a.fromInputs === 8 && !a.under && a.gap >= 8, JSON.stringify({ fit, a }));
        if (pip === 'W') free = a;
        else if (inputs === 'T') {
          check(`${S}: the Use bar is wider in the full-width box than in the free box, every bar the same length`, a.wide && !free.wide && a.bars.length === 1 && free.bars.length === 1 && a.bars[0] > free.bars[0] && a.spill <= 0 && free.spill <= 0, JSON.stringify({ free: free.bars, wide: a.bars, spill: [free.spill, a.spill] }));
          check(`${S}: the Member column keeps its width`, a.member === free.member, JSON.stringify([free.member, a.member]));
        }
      }
      check(`${S}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
    }
    {   // Sweep settings open take most of the height at the left: there the taller box beside them still wins
      const p = await open({ width: 1366, height: 768 }, '2d'), L = 'BPD-55 1366x768 2d Sweep settings open'; await put(p, 'T', 'T');
      await p.evaluate(() => [...document.querySelectorAll('#win-sweep button')].find(x => /Sweep settings/.test(x.textContent)).click()); await p.waitForTimeout(400);
      const fit = await settled(p), a = await look(p);
      check(`${L}: the list takes the taller box beside them (8 rows or more, not short)`, fit.ok && !a.short && !a.under && a.whole >= 8, JSON.stringify({ fit, a })); await p.close();
    }
  }
  // BPD-63 (TE-B-2057, #752, UI-A24 1.5.44): on a short window the note above the table ('Forces are under the factored design load') folds
  // with the help line, behind the same ⓘ, before Design facts closes; then 3 whole rows show, or the tab scrolls inside itself. The ⓘ
  // opens and closes both by keyboard and keeps focus; Design facts opened by the person stays open; with room, nothing is folded.
  {
    const see = p => p.evaluate(() => {
      const box = document.getElementById('memPanel'), w = document.getElementById('memWrap'), btn = document.getElementById('memHelpBtn'), more = document.getElementById('memHelpMore');
      const note = [...box.querySelectorAll('p.note')].find(x => /^Forces are under the factored design load/.test(x.textContent)), on = x => !!x && x.getClientRects().length > 0;
      const B = box.getBoundingClientRect(), q = w.getBoundingClientRect(), head = w.querySelector('thead').getBoundingClientRect().bottom, bottom = Math.min(q.bottom, B.top + box.clientHeight);
      const a = document.activeElement, r = a ? a.getBoundingClientRect() : null;
      return { note: on(note), more: on(more), btn: on(btn), exp: btn ? btn.getAttribute('aria-expanded') : null, name: btn ? btn.getAttribute('aria-label') : '',
        ctl: btn ? btn.getAttribute('aria-controls').split(' ').map(i => document.getElementById(i)).map(x => x === more ? 'more' : x === note ? 'note' : '?').join() : '',
        whole: [...w.querySelectorAll('tbody tr')].filter(x => { const t = x.getBoundingClientRect(); return t.top >= head - 1 && t.bottom <= bottom + 1; }).length,
        scrolls: !!box.dataset.short && getComputedStyle(box).overflowY === 'auto' && box.scrollHeight > box.clientHeight, facts: box.querySelector('.mv-facts').open,
        focus: a ? a.id : '', seen: !!r && r.top >= B.top && r.bottom <= B.top + box.clientHeight, page: document.scrollingElement.scrollHeight - innerHeight + document.scrollingElement.scrollTop };
    });
    const go = async (vp, mode) => {
      const p = await openPage(b, srv.url, vp);
      await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(300);
      await p.evaluate(m => document.querySelector(`#anaSwitch [data-ana="${m}"]`).click(), mode); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(300);
      return p;
    };
    const put = async (p, inputs, pip) => { await p.evaluate(([i, q]) => { __shell.setState('inputs', i); __shell.setState('pip', q); }, [inputs, pip]); await p.waitForTimeout(400); return settled(p); };
    for (const mode of ['2d', '3d']) {
      const p = await go({ width: 1024, height: 600 }, mode);
      for (const pip of ['T', 'W']) {
        const L = `BPD-63 1024x600 ${mode} Inputs open, PIP ${pip === 'W' ? 'open' : 'folded'}`, fit = await put(p, 'W', pip), a = await see(p);
        check(`${L}: the note is folded with the help line, and the ⓘ shows`, fit.ok && !a.note && !a.more && a.btn && a.exp === 'false', JSON.stringify({ fit, a }));
        check(`${L}: at least 3 whole rows show, or the tab scrolls inside itself; the page doesn't`, (pip === 'T' ? a.whole >= 3 && !a.scrolls : a.whole >= 3 || a.scrolls) && a.page === 0, JSON.stringify(a));
        check(`${L}: the ⓘ's name says what it opens, and it points at both`, a.name === 'More help on sticks and forces' && a.ctl === 'more,note', JSON.stringify([a.name, a.ctl]));
        await p.keyboard.press('Shift'); await p.focus('#memHelpBtn'); await p.keyboard.press('Enter'); await settled(p); const o = await see(p);
        check(`${L}: Enter on the ⓘ opens both, and focus stays on it, in view`, o.note && o.more && o.exp === 'true' && o.focus === 'memHelpBtn' && o.seen && o.page === 0, JSON.stringify(o));
        await p.evaluate(() => __dbg.drawTrackers()); await settled(p); const d = await see(p);
        check(`${L}: a re-draw keeps both open and focus on the ⓘ`, d.note && d.more && d.exp === 'true' && d.focus === 'memHelpBtn' && d.seen, JSON.stringify(d));
        await p.keyboard.press('Space'); await settled(p); const c = await see(p);
        check(`${L}: Space closes both again, focus still on the ⓘ, the rows back`, !c.note && !c.more && c.exp === 'false' && c.focus === 'memHelpBtn' && c.seen && c.whole === a.whole, JSON.stringify(c));
        // Design facts opened by the person stays open while the ⓘ opens and closes
        await p.focus('#memPanel .mv-facts > summary'); await p.keyboard.press('Enter'); await settled(p);
        const f = [await see(p)]; for (const key of ['Enter', 'Enter']) { await p.focus('#memHelpBtn'); await p.keyboard.press(key); await settled(p); f.push(await see(p)); }
        check(`${L}: Design facts opened by the person stays open, and the note stays folded until the ⓘ opens it`, f.every(x => x.facts) && !f[0].note && f[1].note && !f[2].note, JSON.stringify(f));
        await p.focus('#memPanel .mv-facts > summary'); await p.keyboard.press('Enter'); await settled(p);
      }
      await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(500); await settled(p); const r = await see(p);
      check(`BPD-63 ${mode}: a taller window unfolds both and the ⓘ goes`, r.note && r.more && !r.btn, JSON.stringify(r));
      check(`BPD-63 1024x600 ${mode}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
      const big = await go({ width: 1440, height: 900 }, mode);
      for (const inputs of ['W', 'T']) {
        const fit = await put(big, inputs, 'T'), a = await see(big);
        check(`BPD-63 1440x900 ${mode} Inputs ${inputs === 'W' ? 'open' : 'as its tab'}: nothing folds: the help line and the note show whole, no ⓘ`, fit.ok && a.note && a.more && !a.btn && a.whole >= 3 && !a.scrolls, JSON.stringify({ fit, a }));
      }
      await big.close();
    }
  }
  // BPD-65 (TE-B-2082, #752, UI-A24 1.5.44): the 3D Whole bridge table has an ⓘ of its own, beside Side truss / Whole bridge. On a short window
  // the note above the table and the table's own help line (member and joint names) fold behind it, before Design facts closes; then 3 whole
  // rows show, or the tab scrolls inside itself. It works by keyboard and keeps focus; no switch of table leaves text hidden with no ⓘ.
  {
    const see = p => p.evaluate(() => {
      const box = document.getElementById('memPanel'), w3 = document.getElementById('tbl3Wrap'), three = w3.getClientRects().length > 0, w = three ? w3 : document.getElementById('memWrap');
      const on = x => !!x && x.getClientRects().length > 0, btn = document.getElementById('memHelpBtn'), names = document.getElementById('tbl3Note'), more = document.getElementById('memHelpMore');
      const note = [...box.querySelectorAll('p.note')].find(x => /^Forces are under the factored design load/.test(x.textContent));
      const B = box.getBoundingClientRect(), q = w.getBoundingClientRect(), hd = w.querySelector('thead'), head = hd.getBoundingClientRect().bottom, bottom = Math.min(q.bottom, B.top + box.clientHeight);
      const a = document.activeElement, r = a ? a.getBoundingClientRect() : null, c = on(btn) ? btn.getBoundingClientRect() : null;
      return { three, note: on(note), names: three ? on(names) && /Names: 12f/.test(names.textContent) : null, more: three ? null : on(more), btn: on(btn), exp: btn ? btn.getAttribute('aria-expanded') : null, name: btn ? btn.getAttribute('aria-label') : '',
        ctl: btn ? btn.getAttribute('aria-controls').split(' ').map(i => document.getElementById(i)).map(x => x === names ? 'names' : x === more ? 'more' : x === note ? 'note' : '?').join() : '',
        size: c ? [Math.round(c.width), Math.round(c.height)] : null, clear: !c || btn.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)),
        whole: [...w.querySelectorAll('tbody tr')].filter(x => { const t = x.getBoundingClientRect(); return t.top >= head - 1 && t.bottom <= bottom + 1; }).length,
        scrolls: !!box.dataset.short && getComputedStyle(box).overflowY === 'auto' && box.scrollHeight > box.clientHeight, facts: box.querySelector('.mv-facts').open,
        focus: a ? a.id : '', seen: !!r && r.top >= B.top && r.bottom <= B.top + box.clientHeight, page: document.scrollingElement.scrollHeight - innerHeight + document.scrollingElement.scrollTop };
    });
    const go = async (vp, swept = false) => {
      const p = await openPage(b, srv.url, vp);
      await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(300);
      if (swept) await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 120000 });   // the starter sweep, and its own re-draw, are over
      await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(300);
      await table(p, 'whole'); return p;
    };
    const table = async (p, t) => { await p.evaluate(a => document.querySelector(`#memPanel [data-act="mem-${a}"]`).click(), t); await p.waitForTimeout(300); return settled(p); };
    const put = async (p, inputs, pip) => { await p.evaluate(([i, q]) => { __shell.setState('inputs', i); __shell.setState('pip', q); }, [inputs, pip]); await p.waitForTimeout(400); return settled(p); };
    // the ⓘ on the keyboard: a real key first, so :focus-visible and the app's own key handling are as for a person
    const press = async (p, key) => { await p.evaluate(() => { const x = document.getElementById('memHelpBtn'); if (x) x.focus(); }); await p.keyboard.press(key); await settled(p); return see(p); };
    const rows = a => a.whole >= 3 || a.scrolls;
    const p = await go({ width: 1024, height: 600 });
    for (const pip of ['T', 'W']) {
      const L = `BPD-65 1024x600 3d Whole bridge, Inputs open, PIP ${pip === 'W' ? 'open' : 'folded'}`, fit = await put(p, 'W', pip), a = await see(p);
      check(`${L}: the note and the table's help line are folded, and the ⓘ shows`, fit.ok && a.three && !a.note && !a.names && a.btn && a.clear && a.exp === 'false', JSON.stringify({ fit, a }));
      check(`${L}: at least 3 whole rows show, or the tab scrolls inside itself; the page doesn't`, rows(a) && a.page === 0, JSON.stringify(a));
      check(`${L}: the ⓘ's name says what it opens, it points at both, and it is 24 px or more each way`, a.name === 'More help on forces and member names' && a.ctl === 'note,names' && !!a.size && a.size.every(x => x >= 24), JSON.stringify([a.name, a.ctl, a.size]));
      for (const key of ['Enter', 'Space']) {
        const o = await press(p, key), c = await press(p, key);
        check(`${L}: ${key} on the ⓘ opens both, and focus stays on it, in view`, o.note && o.names && o.exp === 'true' && o.focus === 'memHelpBtn' && o.seen && o.page === 0, JSON.stringify(o));
        check(`${L}: ${key} closes both again, focus still on it, the rows back`, c.btn && !c.note && !c.names && c.exp === 'false' && c.focus === 'memHelpBtn' && c.seen && c.whole === a.whole, JSON.stringify(c));
      }
      await press(p, 'Enter'); await p.evaluate(() => __dbg.drawTrackers()); await settled(p); const d = await see(p);
      check(`${L}: a re-draw keeps both open and focus on the ⓘ`, d.note && d.names && d.exp === 'true' && d.focus === 'memHelpBtn' && d.seen, JSON.stringify(d));
      await table(p, 'side'); const so = await see(p); await table(p, 'whole'); const wo = await see(p);
      check(`${L}: opened, then Side truss and back: every text shows in both`, !so.three && so.note && so.more && wo.three && wo.note && wo.names, JSON.stringify([so, wo]));
      await press(p, 'Enter');
      await table(p, 'side'); const sc = await see(p); await table(p, 'whole'); const wc = await see(p);
      check(`${L}: folded, then Side truss and back: an ⓘ shows wherever text is hidden`, [sc, wc].every(x => x.btn && x.clear && x.exp === 'false' && !x.note && rows(x)) && !sc.three && wc.three && sc.ctl === 'more,note' && wc.ctl === 'note,names', JSON.stringify([sc, wc]));
      await p.focus('#memPanel .mv-facts > summary'); await p.keyboard.press('Enter'); await settled(p);
      const f = [await see(p), await press(p, 'Enter'), await press(p, 'Enter')];
      check(`${L}: Design facts opened by the person stays open while the ⓘ opens and closes`, f.every(x => x.facts) && !f[0].note && !f[0].names && f[1].note && f[1].names && !f[2].note && !f[2].names, JSON.stringify(f));
      await p.focus('#memPanel .mv-facts > summary'); await p.keyboard.press('Enter'); await settled(p);
    }
    await p.evaluate(() => document.getElementById('toggleCompact').click()); await p.waitForTimeout(400); await settled(p); const cv = await see(p);
    check('BPD-65 1024x600 3d Whole bridge, Compact view (hints and the ⓘ hidden): the note shows', cv.note && !cv.btn, JSON.stringify(cv));
    await p.evaluate(() => document.getElementById('toggleCompact').click()); await p.waitForTimeout(300);
    await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(500); await settled(p); const r = await see(p);
    check('BPD-65 3d Whole bridge: a taller window unfolds both and the ⓘ goes', r.three && r.note && r.names && !r.btn, JSON.stringify(r));
    check('BPD-65 1024x600 3d Whole bridge: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
    const big = await go({ width: 1440, height: 900 });
    for (const inputs of ['W', 'T']) {
      const fit = await put(big, inputs, 'T'), a = await see(big);
      check(`BPD-65 1440x900 3d Whole bridge, Inputs ${inputs === 'W' ? 'open' : 'as its tab'}: nothing folds: the note and the help line show whole, no ⓘ`, fit.ok && a.three && a.note && a.names && !a.btn && a.whole >= 3 && !a.scrolls, JSON.stringify({ fit, a }));
    }
    await big.close();
    // BPD-66 (TE-B-2085, WCAG 4.1.2; QA's SHOULD on #828): Chromium gives the Whole bridge table's box a Tab stop because it scrolls, so it is a region
    // with a name. Read from the accessibility tree and by real Tab presses; the ring is read on the pixels, focused against not focused.
    const q = await go({ width: 1024, height: 600 }, true), W = 'BPD-66 1024x600 3d Whole bridge', NAME = 'Whole bridge members';
    const region = () => q.getByRole('region', { name: NAME, exact: true });   // only what a screen reader can find: a hidden box doesn't count
    const named = async () => { const r = region(), n = await r.count(); return { n, id: n === 1 ? await r.evaluate(e => e.id) : '', aria: n === 1 ? (await r.ariaSnapshot()).split('\n')[0] : '' }; };
    const isIt = x => x.n === 1 && x.id === 'tbl3Wrap' && x.aria === `- region "${NAME}":`;
    await put(q, 'W', 'T');
    const n0 = await named(); check(`${W}: the table's scrolling box is a region named '${NAME}'`, isIt(n0), JSON.stringify(n0));
    await q.evaluate(() => __dbg.drawTrackers()); await settled(q);
    const n1 = await named(); check(`${W}: it keeps its role and name after a re-draw`, isIt(n1), JSON.stringify(n1));
    // one stop: Design facts, the box, then out of the panel; and the same way back
    const at = () => q.evaluate(() => { const e = document.activeElement; return !e || e === document.body ? '' : e.id === 'tbl3Wrap' ? 'box' : e.matches('#memPanel .mv-facts > summary') ? 'facts' : e.closest('#memPanel') ? 'panel' : 'out'; });
    await q.focus('#memPanel .mv-facts > summary'); const trip = [];
    for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) { await q.keyboard.press(key); trip.push(await at()); }
    check(`${W}: Tab reaches the box once, after Design facts, and Shift+Tab goes back the same way`, trip.join() === 'box,out,box,facts', trip.join());
    // the ring on the pixels, focused against not focused (BPD-67: one picture is enough, a re-draw keeps the box's focus). Per side, the pixel lines within
    // 6 px of the box's edge that changed: along 90 % of the side or more for a solid ring; a dashed one along half of it, with no gap over 8 px.
    // The picture waits for the toast to go: the '3D analysis' toast lies over part of the box for about 7 s (on CI it covered the left side, #843)
    const ring = async (q, theme) => {
      await q.evaluate(t => __shell.applyTheme(t), theme); await q.waitForTimeout(300);
      await q.waitForFunction(() => !document.getElementById('toast').textContent, null, { timeout: 20000 }); await settled(q);
      const m = 6; await q.focus('#memPanel .mv-facts > summary'); await q.keyboard.press('Tab'); await q.waitForTimeout(150);
      const g = await q.evaluate(() => { const e = document.getElementById('tbl3Wrap'), r = e.getBoundingClientRect(), c = getComputedStyle(e); return { on: document.activeElement === e && e.matches(':focus-visible'), css: [c.outlineStyle, c.outlineWidth, c.outlineOffset].join(' '), x: r.left, y: r.top, r: r.right, b: r.bottom }; });
      const X = Math.floor(g.x) - m, Y = Math.floor(g.y) - m, clip = { x: X, y: Y, width: Math.ceil(g.r) + m - X, height: Math.ceil(g.b) + m - Y };
      const A = await q.screenshot({ clip }); g.on = g.on && await q.evaluate(() => document.activeElement === document.getElementById('tbl3Wrap'));
      await q.evaluate(() => document.activeElement.blur()); await q.waitForTimeout(150); const B = await q.screenshot({ clip });
      g.px = await q.evaluate(async ([a, b, m, dashed]) => {
        const read = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
        const P = await read(a), Q = await read(b), w = P.width, h = P.height, diff = (x, y) => { const k = (y * w + x) * 4; return Math.abs(P.data[k] - Q.data[k]) + Math.abs(P.data[k + 1] - Q.data[k + 1]) + Math.abs(P.data[k + 2] - Q.data[k + 2]) > 60; };
        const side = (len, px) => { let n = 0; for (let d = 0; d < 2 * m; d++) { let c = 0, gap = 0, most = 0; for (let t = 2 * m; t < len - 2 * m; t++) if (diff(...px(d, t))) { c++; gap = 0; } else most = Math.max(most, ++gap); if (dashed ? c >= .5 * (len - 4 * m) && most <= 8 : c >= .9 * (len - 4 * m)) n++; } return n; };
        return { top: side(w, (d, t) => [t, d]), bottom: side(w, (d, t) => [t, h - 1 - d]), left: side(h, (d, t) => [d, t]), right: side(h, (d, t) => [w - 1 - d, t]) };
      }, [A.toString('base64'), B.toString('base64'), m, /^dashed/.test(g.css)]);
      return g;
    };
    const THEMES = [['notebook-calc', 'dashed', '-3px'], ['blueprint', 'solid', '3px']];   // one light ground and one dark; Notebook's ring is inside the box's edge, clear of its window frames
    for (const [theme, line, off] of THEMES) {
      const g = await ring(q, theme);
      check(`${W}, ${theme}: the box's focus ring is 3 px ${line}, whole on all four sides (UI-K4)`, g.on && g.css === `${line} 3px ${off}` && Object.values(g.px).every(n => n >= 3), JSON.stringify(g));
    }
    await table(q, 'side'); const s3 = await region().count(); await table(q, 'whole'); const back = await named();
    await table(q, 'side'); await q.evaluate(() => document.querySelector('#anaSwitch [data-ana="2d"]').click()); await q.waitForTimeout(400); const s2 = await region().count();
    check('BPD-66 1024x600: no such region in Side truss (2D), in 3D or in 2D; back in Whole bridge it is there', s3 === 0 && s2 === 0 && isIt(back), JSON.stringify({ s3, s2, back }));
    check(`${W}: no script errors`, q.errs.length === 0, q.errs.slice(0, 2).join(' | ')); await q.close();
    // BPD-67 (TE-B-2088, WCAG 2.4.3, UI-K2; the two SHOULDs on #830): a re-draw keeps each list where it was scrolled (80 px down, and at its end), and
    // focus on the Whole bridge box. The two tables' boxes don't share their scroll.
    for (const vp of [{ width: 1024, height: 600 }, { width: 1440, height: 900 }]) {
      const p = await go(vp, true), S = `${vp.width}x${vp.height}`;
      const at = id => p.evaluate(id => { const w = document.getElementById(id); return { y: w.scrollTop, max: w.scrollHeight - w.clientHeight, on: w.getClientRects().length > 0, focus: document.activeElement === w, fresh: !w.__bpd67 }; }, id);
      const to = (id, y) => p.evaluate(([id, y]) => { const w = document.getElementById(id); w.scrollTop = y; w.__bpd67 = 1; }, [id, y]);
      const acts = [['a re-draw', () => p.evaluate(() => __dbg.drawTrackers())], ['a 1 px resize', () => p.setViewportSize({ width: vp.width, height: vp.height - 1 })]];
      const keeps = async (L, id, focus) => {
        for (const y of [80, 1e6]) for (const [an, act] of acts) {
          await p.setViewportSize(vp); await p.waitForTimeout(400);
          if (focus) { await p.focus('#memPanel .mv-facts > summary'); await p.keyboard.press('Tab'); }
          await to(id, y); await p.waitForTimeout(100); const was = await at(id); await act(); await p.waitForTimeout(500); const now = await at(id);
          check(`BPD-67 ${S} ${L}, ${y === 80 ? '80 px down' : 'at its end'}: ${an} keeps the scroll${focus ? ' and the focus' : ''}`, was.on && now.on && now.fresh && was.max > 80 && was.y === Math.min(y, was.max) && now.y === Math.min(was.y, now.max) && (!focus || (was.focus && now.focus)), JSON.stringify({ was, now }));
        }
        await p.setViewportSize(vp); await p.waitForTimeout(400);
      };
      await keeps('Whole bridge (3D)', 'tbl3Wrap', false);
      await keeps('Whole bridge (3D), focus on the box', 'tbl3Wrap', true);
      await p.evaluate(() => document.activeElement.blur());
      await to('tbl3Wrap', 80); await table(p, 'side'); const s1 = await at('memWrap');
      await to('memWrap', 120); await table(p, 'whole'); const w1 = await at('tbl3Wrap');
      check(`BPD-67 ${S}: switching between the two tables doesn't carry one's scroll to the other`, s1.on && s1.y === 0 && w1.on && w1.y === 0, JSON.stringify({ s1, w1 }));
      for (const [theme, line, off] of THEMES) {
        const g = await ring(p, theme);
        check(`BPD-67 ${S} Whole bridge (3D), ${theme}: the box's ring is whole on all four sides, 3 px ${line} (UI-K4)`, g.on && g.css === `${line} 3px ${off}` && Object.values(g.px).every(n => n >= 3), JSON.stringify(g));
        await to('tbl3Wrap', 1e6); const was = await at('tbl3Wrap'); await p.evaluate(() => __dbg.drawTrackers()); await p.waitForTimeout(300); const now = await at('tbl3Wrap');
        check(`BPD-67 ${S} Whole bridge (3D), ${theme}: a re-draw keeps the list at its end`, was.max > 80 && now.fresh && now.y === was.y, JSON.stringify({ was, now }));
      }
      await table(p, 'side'); await keeps('Side truss (2D)', 'memWrap', false);
      await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="2d"]').click()); await p.waitForTimeout(400); await settled(p);
      await keeps('Analysis 2D', 'memWrap', false);
      // TE-B-2101 (the UI Designer's and QA's SHOULDs on #843): fitKeep moved the list up a little at each fit while the box itself, or the sort button in
      // its pinned header, had focus: now neither moves it
      await p.evaluate(() => __shell.applyTheme('wireframe')); await p.waitForTimeout(300); await settled(p);
      const sort = () => p.evaluate(() => document.activeElement.matches('#memTbl .te-sort'));
      await p.click('#memTbl .te-sort'); await p.waitForTimeout(300); await to('memWrap', 300); const s0 = await at('memWrap'), ys = [];
      for (let n = 0; n < 4; n++) { await p.evaluate(() => __dbg.drawTrackers()); await p.waitForTimeout(250); ys.push((await at('memWrap')).y); }
      check(`BPD-67 ${S} Analysis 2D, focus on the sort button: four re-draws keep the scroll and the focus`, s0.y === 300 && ys.every(y => y === 300) && await sort(), JSON.stringify({ s0, ys }));
      await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await p.waitForTimeout(400); await table(p, 'whole');
      await p.evaluate(() => __shell.setState('inputs', 'W')); await p.waitForTimeout(400); await settled(p);
      await p.focus('#memPanel .mv-facts > summary'); await p.keyboard.press('Tab'); await to('tbl3Wrap', 400); const b0 = await at('tbl3Wrap'), yb = [];
      for (let n = 1; n <= 6; n++) { await p.setViewportSize({ width: vp.width, height: vp.height - n }); await p.waitForTimeout(350); yb.push((await at('tbl3Wrap')).y); }
      await p.setViewportSize(vp); await p.waitForTimeout(400);
      for (const st of ['T', 'W']) { await p.evaluate(s => __shell.setState('inputs', s), st); await p.waitForTimeout(400); await settled(p); yb.push((await at('tbl3Wrap')).y); }
      check(`BPD-67 ${S} Whole bridge (3D), focus on the box: six small resizes, then Inputs folding and opening, keep the scroll and the focus`, b0.y === 400 && b0.focus && yb.every(y => y === 400) && (await at('tbl3Wrap')).focus, JSON.stringify({ b0, yb }));
      check(`BPD-67 ${S}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
    }
  }
  // RMA-81 (TE-B-1911; #735, Chaos Tester, WCAG 2.4.3, UI-K3): a window resize (1 px; 1366x768 -> 1024x600 -> back; a browser
  // zoom, emulated as device metrics at 110, 125, 150 and 90 %) and a sweep Run re-draw the Members panel; keyboard focus stays on the same control
  // (its new copy): the All columns switch, the sort button, the Design facts summary and 'All members to 1 stick'. Never <body>.
  // Measured on 14b98bf (beta.1, before #736): every cell lost focus to <body>; RMA-73 (#736) and RMA-76 (#744) fixed it.
  {
    const ctls = [['All columns', '#memAll'], ['the sort button', '#memTbl .te-sort'], ['Design facts (hand-check)', '#memPanel .mv-facts > summary'],
      ['All members to 1 stick', '#memPanel [data-act="mem-reset"]']];
    const acts = [
      ['a 1 px resize', async p => { await p.setViewportSize({ width: 1366, height: 767 }); }],
      ['1366x768 -> 1024x600 -> back', async p => { await p.setViewportSize({ width: 1024, height: 600 }); await p.waitForTimeout(400); await p.setViewportSize({ width: 1366, height: 768 }); }],
      ['a browser zoom (110, 125, 150, 90 %)', async (p, i) => { const z = [1.1, 1.25, 1.5, 0.9][i]; p.cdp = p.cdp || await p.context().newCDPSession(p);
        await p.cdp.send('Emulation.setDeviceMetricsOverride', { width: Math.round(1366 / z), height: Math.round(768 / z), deviceScaleFactor: z, mobile: false }); }],
      ['a sweep Run', async p => { await p.evaluate(() => document.getElementById('runSweep').click());
        await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0 && !/Running/.test(document.getElementById('sweepMsg').textContent), null, { timeout: 120000 }); }]];
    const who = p => p.evaluate(() => { const a = document.activeElement;
      return { tag: a ? a.tagName : null, id: a ? a.id : '', act: a && a.dataset ? a.dataset.act || '' : '', sort: !!a && !!a.classList && a.classList.contains('te-sort'),
        facts: !!a && !!a.closest && !!a.closest('#memPanel .mv-facts') && a.tagName === 'SUMMARY', copy: !!a && !a.__rma81, fv: !!a && a.matches(':focus-visible') }; });
    for (const theme of ['notebook-calc', 'wireframe']) for (const [an, act] of acts) {   // each control its own zoom step, so each is a real resize
      const p = await openPage(b, srv.url, { width: 1366, height: 768 }), L = `RMA-81 ${theme}, ${an}`;
      await p.emulateMedia({ colorScheme: 'light' });
      await p.evaluate(t => __shell.applyTheme(t), theme); await p.waitForTimeout(300);
      await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(400);
      await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(600);
      await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 }).catch(() => {});   // the starter sweep done
      const k = await p.evaluate(() => document.querySelector('#memTbl tbody tr[data-key]').dataset.key);
      await p.evaluate(k => document.querySelector(`#memTbl tbody tr[data-key="${k}"] [data-act="mem-more"]`).click(), k); await p.waitForTimeout(300);   // 'All members to 1 stick' live
      for (const [i, [cn, sel]] of ctls.entries()) {
        if (an === '1366x768 -> 1024x600 -> back' || an === 'a 1 px resize') await p.setViewportSize({ width: 1366, height: 768 });
        await p.waitForTimeout(400);
        await p.keyboard.press('Shift'); await p.focus(sel);   // a key first, so the focus is a keyboard one (:focus-visible)
        await p.evaluate(() => { document.activeElement.__rma81 = 1; });
        const was = await who(p); await act(p, i); await p.waitForTimeout(700); const now = await who(p);
        const same = sel === '#memAll' ? now.id === 'memAll' : sel.includes('te-sort') ? now.sort : sel.includes('mv-facts') ? now.facts : now.act === 'mem-reset';
        check(`${L}: focus stays on '${cn}' (its new copy), ring on, never <body>`, now.tag !== 'BODY' && same && now.copy && now.fv, JSON.stringify({ was, now }));
      }
      check(`${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close();
    }
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} Members tab checks passed`);
process.exit(bad.length ? 1 : 0);
