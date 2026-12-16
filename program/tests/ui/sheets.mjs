// Sheets, dialogs and toasts (TrussSheets) on the real built page (UI-A16, UI-W8, UI-W10, UI-W13, UI-W22, UI-W23).
// The pieces are mounted on #stage the way the shell will mount them (#217, #410, #411, #399).
//   node tests/ui/sheets.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('sheets: ');

// a long dialog: 30 fields in the middle, a main button, Cancel; and a short sheet with no fields
async function mount(p) {
  await p.evaluate(() => {
    const P = window.TrussPieces, S = window.TrussSheets;
    P.install(document); S.install(document);
    let rows = '';
    for (let n = 1; n <= 30; n++) rows += `<p><label>Field ${n} <input id="f${n}" value="${n}"></label></p>`;
    const host = document.createElement('div'); host.id = 'shTest';
    host.innerHTML = S.sheetHTML(P, { id: 'dlgT', kind: 'dialog', title: 'Build documents', body: rows,
      buttons: [{ label: 'Cancel', cancel: true }, { label: 'Make the build documents', act: 'bd-make', main: true }] })
      + S.sheetHTML(P, { id: 'shT', kind: 'sheet', title: 'Keys and help', body: '<p>Esc closes this sheet.</p>' })
      + '<button id="opener" type="button" style="position:absolute;left:30px;top:120px;z-index:400">Open</button>'
      + '<button id="behind" type="button" style="position:absolute;left:30px;top:20px;z-index:400">Behind</button>';
    document.getElementById('stage').appendChild(host);
    window.shLog = []; window.behindClicks = 0;
    document.getElementById('behind').addEventListener('click', () => { window.behindClicks++; });
    window.M = S.modals(document, { onClose: (el, why) => shLog.push(el.id + ':' + why) });
    window.T = S.toasts(document);
  });
}
const open = (p, id) => p.evaluate(id => { const o = document.getElementById('opener'); o.focus(); M.open(document.getElementById(id), o); }, id);
const active = p => p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.textContent.trim().slice(0, 30)));

try {
  // ---------- at three window sizes and 125 % zoom: the button row is on screen as soon as it opens (UI-W23) ----------
  for (const [w, h, z] of [[1366, 768, 1], [1440, 900, 1], [1440, 900, 1.25], [1366, 600, 1], [1024, 480, 1]]) {
    const p = await openPage(b, srv.url, { width: Math.round(w / z), height: Math.round(h / z) });
    await mount(p); await open(p, 'dlgT');
    const r = await p.evaluate(() => {
      const d = document.getElementById('dlgT'), btn = d.querySelector('[data-main]'), hd = d.querySelector('.te-sh-h');
      const in_ = el => { const q = el.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight + 0.5 && q.left >= 0 && q.right <= innerWidth + 0.5; };
      return { main: in_(btn), head: in_(hd), mid: d.querySelector('.te-sh-m').scrollHeight > d.querySelector('.te-sh-m').clientHeight || d.scrollHeight > d.clientHeight };
    });
    check(`${w}x${h}${z !== 1 ? ' at 125%' : ''}: the main button and the header are on screen when it opens, the middle scrolls (UI-W23)`, r.main && r.head && r.mid, JSON.stringify(r));
    // focus is never hidden: Tab through every field; each is fully inside the visible middle, clear of header and buttons
    const hidden = await p.evaluate(async () => {
      const d = document.getElementById('dlgT'), m = d.querySelector('.te-sh-m'), bad = [];
      for (let n = 1; n <= 30; n++) {
        const f = document.getElementById('f' + n); f.focus();
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const q = f.getBoundingClientRect(), hb = d.querySelector('.te-sh-h').getBoundingClientRect(), bb = d.querySelector('.te-sh-b').getBoundingClientRect();
        if (q.top < hb.bottom - 0.5 || q.bottom > bb.top + 0.5 || q.top < 0 || q.bottom > innerHeight) bad.push(n);
      }
      return bad;
    });
    check(`${w}x${h}${z !== 1 ? ' at 125%' : ''}: focus is never hidden under the header or the button row (UI-W23, WCAG 2.4.11)`, hidden.length === 0, 'hidden: ' + hidden.join(','));
    if (w === 1440 && z === 1) {
      // ---------- behaviour, once ----------
      await p.evaluate(() => M.close(document.getElementById('dlgT'))); await open(p, 'dlgT');
      check('on open, focus goes to the first field (APG dialog)', await active(p) === 'f1', await active(p));
      await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Shift+Tab');
      await p.evaluate(() => document.getElementById('f30').focus()); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
      check('Tab stays inside the dialog: after the last button it comes back to the top', await p.evaluate(() => document.getElementById('dlgT').contains(document.activeElement)), await active(p));
      await p.keyboard.press('Escape');
      check('Esc closes it and focus goes back to its opener (UI-A16, UI-W8)', await p.evaluate(() => !document.getElementById('dlgT').open && document.activeElement.id === 'opener' && shLog.at(-1) === 'dlgT:esc'), await p.evaluate(() => shLog.join(' ')));
      // backdrop: closes a clean dialog and does nothing else on the page behind
      await open(p, 'dlgT');
      const bh = await p.evaluate(() => { const r = document.getElementById('behind').getBoundingClientRect(); return [r.left + 5, r.top + 5]; });
      await p.mouse.click(bh[0], bh[1]);
      check('a click on the backdrop closes a dialog with nothing typed, and does nothing else (UI-W22)', await p.evaluate(() => !document.getElementById('dlgT').open && behindClicks === 0 && shLog.at(-1) === 'dlgT:backdrop' && document.activeElement.id === 'opener'), await p.evaluate(() => [behindClicks, shLog.join(' ')].join(' | ')));
      // typed values not applied yet: the click is ignored and Cancel flashes once
      await open(p, 'dlgT'); await p.keyboard.type('7');
      await p.evaluate(() => { document.getElementById('dlgT').dataset.dirty = ''; });
      await p.mouse.click(bh[0], bh[1]);
      const kept = await p.evaluate(() => ({ open: document.getElementById('dlgT').open, flash: document.querySelector('#dlgT [data-cancel]').classList.contains('te-flash'), v: document.getElementById('f1').value, behind: behindClicks }));
      check('with typed values, the backdrop click is ignored and Cancel flashes once, nothing lost (UI-W22)', kept.open && kept.flash && /^(17|71)$/.test(kept.v) && kept.behind === 0, JSON.stringify(kept));
      await p.click('#dlgT [data-cancel]');
      check('Cancel closes it', await p.evaluate(() => !document.getElementById('dlgT').open && shLog.at(-1) === 'dlgT:cancel'));
      // a sheet: ✕ closes; opening a second closes the first (one at a time, UI-A16)
      await open(p, 'shT');
      check('a sheet with no field takes focus on its ✕', await p.evaluate(() => document.activeElement.classList.contains('te-sh-x')));
      await open(p, 'dlgT');
      check('one at a time: opening a dialog closes the open sheet (UI-A16)', await p.evaluate(() => !document.getElementById('shT').open && document.getElementById('dlgT').open && shLog.includes('shT:replaced')));
      await p.evaluate(() => { delete document.getElementById('dlgT').dataset.dirty; });
      await p.click('#dlgT .te-sh-x');
      check('✕ closes it', await p.evaluate(() => !document.getElementById('dlgT').open && shLog.at(-1) === 'dlgT:close'));
      // ---------- toasts (UI-W10) ----------
      const tz = await p.evaluate(() => {
        window.undone = 0; T.show({ text: 'Changed h 70 → 80', undo: () => { undone++; }, ms: 600 }); window.fadeT0 = performance.now(); window.fadeAt = null;
        new MutationObserver((ms, o) => { if (T.el.hidden) { fadeAt = performance.now(); o.disconnect(); } }).observe(T.el, { attributes: true, attributeFilter: ['hidden'] });
        const el = T.el, r = el.getBoundingClientRect();
        return { role: el.getAttribute('role'), live: el.getAttribute('aria-live'), text: el.textContent, mid: Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2, low: r.bottom > innerHeight * 0.7, focus: document.activeElement.id };
      });
      check('a toast is bottom centre, role=status, says what changed and offers Undo, without taking focus (UI-W10)', tz.role === 'status' && tz.live === 'polite' && /Changed h 70 → 80\s*Undo/.test(tz.text) && tz.mid && tz.low && tz.focus === 'opener', JSON.stringify(tz));
      // it fades by itself, and not before its 600 ms: wait for the fade (bounded) instead of a fixed 900 ms sleep, which a loaded
      // machine's late timer missed by a few ms (RMA-28: 1 run in 24 at 6 in parallel; the box was hidden by the time the detail was read)
      await p.waitForFunction(() => T.el.hidden, null, { timeout: 5000 }).catch(() => {});
      const fd = await p.evaluate(() => ({ hidden: T.el.hidden, fadedAfterMs: fadeAt === null ? null : Math.round(fadeAt - fadeT0), hover: T.el.matches(':hover'), focusIn: T.el.contains(document.activeElement) }));
      check('it fades by itself, not before its time', fd.hidden && fd.fadedAfterMs !== null && fd.fadedAfterMs >= 600, JSON.stringify(fd));
      // The hold under the pointer (RMA-28, TE-B-935). Two test-side races made this step die 'Element is not attached to the
      // DOM' on loaded machines: (a) the 500 ms toast faded while Playwright's hover still waited for the element to be stable;
      // (b) T is this test's own TrussSheets instance, so the shell does not place its box when it shows (only the shell's own
      // toasts.show is wrapped, shell.js ~611). The box sat at its CSS spot until the shell's next layout - here when the app's
      // start-up toast (#toast) clears, about 4 s after load - and then jumped to its placed spot, out from under the still
      // pointer: pointerleave, the timer re-armed, the box emptied, and the Undo handle was detached at the click.
      // So: wait for #toast to be clear; show a long-lived stand-in with the same words, have the shell place the box (a resize
      // runs its layout) and wait until it stands still; then the measured toast replaces it in that spot and the hover goes at
      // once. The toast lives HOLD_MS, longer than any hover takes, and the check waits past HOLD_MS after the hover lands, so
      // it still proves the pointer holds the timer. A test-only probe on T's box counts pointerenter/pointerleave,
      // stamps when it hides and keeps its spot; it goes into the detail of each check.
      const HOLD_MS = 3000;
      const clear = await p.waitForFunction(() => { const a = document.getElementById('toast'); return !a || a.hidden || !a.textContent.trim() || !a.getBoundingClientRect().width; }, null, { timeout: 15000 }).then(() => true, () => false);
      check('the app\'s start-up toast has cleared before the hold is measured', clear, await p.evaluate(() => { const a = document.getElementById('toast'); return a ? JSON.stringify({ hidden: a.hidden, text: a.textContent.trim().slice(0, 60) }) : 'no #toast'; }));
      await p.evaluate(HOLD_MS => {
        const pr = window.tProbe = { enter: 0, leave: 0, shownAt: 0, hiddenAt: null };
        T.el.addEventListener('pointerenter', () => { pr.enter++; }); T.el.addEventListener('pointerleave', () => { pr.leave++; });
        new MutationObserver(() => { if (T.el.hidden && pr.hiddenAt === null) pr.hiddenAt = performance.now(); }).observe(T.el, { attributes: true, attributeFilter: ['hidden'] });
        T.show({ text: 'Changed w 60 → 50', undo: () => {}, ms: 60000 });   // a stand-in with the same words, only to place the box
        dispatchEvent(new Event('resize'));   // the shell's layout() places every shown toast (UI-W10, #558)
      }, HOLD_MS);
      const spot = () => p.evaluate(() => { const r = T.el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); });
      let at0 = await spot();
      for (let i = 0; i < 20; i++) { await p.waitForTimeout(250); const at1 = await spot(); if (at1 === at0) break; at0 = at1; }   // bounded: the box stands still
      // the measured toast replaces the stand-in in the same placed box (same words, same size), so its own timer covers only the hover
      await p.evaluate(HOLD_MS => { tProbe.enter = 0; tProbe.leave = 0; tProbe.hiddenAt = null; T.show({ text: 'Changed w 60 → 50', undo: () => { undone++; }, ms: HOLD_MS }); tProbe.shownAt = performance.now(); }, HOLD_MS);
      const probe = () => p.evaluate(() => { const pr = window.tProbe, now = performance.now(); return { hidden: T.el.hidden, undo: !!T.el.querySelector('.te-toast-u'), msSinceShow: Math.round(now - pr.shownAt), hiddenAfterMs: pr.hiddenAt === null ? null : Math.round(pr.hiddenAt - pr.shownAt), enter: pr.enter, leave: pr.leave, spot: [T.el.getBoundingClientRect()].map(r => [r.left, r.top].map(Math.round).join(','))[0] }; });
      let hoverErr = '';
      try { await (await p.evaluateHandle(() => T.el.querySelector('.te-toast-u'))).hover(); } catch (e) { hoverErr = String(e.message || e).split('\n')[0]; }   // T's own box: the shell keeps one too (#481)
      const landed = await probe();
      check('the pointer reaches the toast\'s Undo while it is up', !hoverErr && !landed.hidden && landed.enter >= 1, JSON.stringify({ ...landed, hoverErr }));
      await p.waitForTimeout(HOLD_MS + 500);
      const held = await probe();
      check('it waits while the pointer is on it (WCAG 2.2.1)', !held.hidden && held.undo && held.msSinceShow - landed.msSinceShow > HOLD_MS && held.enter >= 1 && held.leave === 0 && held.spot === landed.spot, JSON.stringify(held));
      if (held.undo) await (await p.evaluateHandle(() => T.el.querySelector('.te-toast-u'))).click();
      check('Undo runs the undo and closes the toast', await p.evaluate(() => undone === 1 && T.el.hidden), JSON.stringify(await probe()));
      // A toast that REPLACES one under a resting pointer keeps waiting (UIE-15, TE-B-955; QA TE-B-949, UI-W10, WCAG 2.2.1): no new
      // pointerenter comes for it. A is long-lived (only the pointer has to land, as in the hold block above); B lives 1000 ms.
      await p.mouse.move(5, 5);
      await p.evaluate(() => { T.el.addEventListener('pointerleave', () => { tProbe.leftAt = performance.now(); }); });   // when the pointer left, stamped by the event itself
      await p.evaluate(() => { tProbe.enter = 0; tProbe.leave = 0; tProbe.hiddenAt = null; T.show({ text: 'Changed w 50 → 55', undo: () => {}, ms: 60000 }); tProbe.shownAt = performance.now(); });
      let hoverErrA = '';
      try { await (await p.evaluateHandle(() => T.el.querySelector('.te-toast-u'))).hover(); } catch (e) { hoverErrA = String(e.message || e).split('\n')[0]; }
      await p.waitForFunction(() => tProbe.enter >= 1, null, { timeout: 5000 }).catch(() => {});
      const onA = await probe();
      check('replace: the pointer rests on toast A\'s Undo', !hoverErrA && !onA.hidden && onA.enter >= 1, JSON.stringify({ ...onA, hoverErrA }));
      await p.evaluate(() => { tProbe.enter = 0; tProbe.leave = 0; tProbe.hiddenAt = null; T.show({ text: 'Changed w 55 → 58', undo: () => {}, ms: 1000 }); tProbe.shownAt = performance.now(); });
      await p.waitForTimeout(1700);
      const onB = await probe();
      check('replace: toast B, shown under the resting pointer, still waits past its 1000 ms (WCAG 2.2.1)', !onB.hidden && onB.undo && onB.msSinceShow >= 1600 && onB.leave === 0 && /58/.test(await p.evaluate(() => T.el.textContent)), JSON.stringify(onB));
      await p.mouse.move(5, 5);
      await p.waitForFunction(() => T.el.hidden, null, { timeout: 5000 }).catch(() => {});
      const offB = await probe();
      const fadeAfterLeave = await p.evaluate(() => tProbe.hiddenAt === null || !tProbe.leftAt ? null : Math.round(tProbe.hiddenAt - tProbe.leftAt));
      check('replace: once the pointer leaves, B fades after about its 1000 ms', offB.hidden && offB.leave >= 1 && fadeAfterLeave !== null && fadeAfterLeave >= 950 && fadeAfterLeave <= 3000, JSON.stringify({ ...offB, fadeAfterLeave }));
      // …and one that replaces a focused toast: focus goes back where it was (unchanged), and B fades on its own
      await p.evaluate(() => { tProbe.hiddenAt = null; document.getElementById('opener').focus(); T.show({ text: 'Changed w 58 → 59', undo: () => {}, ms: 60000 }); T.el.querySelector('.te-toast-u').focus(); T.show({ text: 'Changed w 59 → 61', undo: () => {}, ms: 1000 }); tProbe.shownAt = performance.now(); });
      const fb = await p.evaluate(() => ({ f: document.activeElement.id, hidden: T.el.hidden }));
      await p.waitForFunction(() => T.el.hidden, null, { timeout: 5000 }).catch(() => {});
      const fbOff = await probe();
      check('replace: a toast replacing a focused one gives focus back and fades on its own after about its 1000 ms', fb.f === 'opener' && !fb.hidden && fbOff.hidden && fbOff.hiddenAfterMs !== null && fbOff.hiddenAfterMs >= 900 && fbOff.hiddenAfterMs <= 3000, JSON.stringify({ ...fb, ...fbOff }));
      // Undo by keyboard: focus goes back where it was, not to the page (WCAG 2.4.3; UI Engineer's look at #482)
      await p.evaluate(() => { document.getElementById('opener').focus(); T.show({ text: 'Changed h 80 → 75', undo: () => { undone++; }, ms: 5000 }); });
      await p.evaluate(() => T.el.querySelector('.te-toast-u').focus()); await p.keyboard.press('Enter');
      const kf = await p.evaluate(() => ({ undone, hidden: T.el.hidden, f: document.activeElement.id }));
      check('Undo with the keyboard: it runs, the toast closes, and focus goes back to where it was', kf.undone === 2 && kf.hidden && kf.f === 'opener', JSON.stringify(kf));
      await p.evaluate(() => { document.getElementById('opener').focus(); T.show({ text: 'a', undo: () => {}, ms: 5000 }); T.el.querySelector('.te-toast-u').focus(); T.show({ text: 'b', ms: 5000 }); });
      check('a new toast replacing a focused one gives focus back too', await p.evaluate(() => document.activeElement.id === 'opener'));
      // Ctrl+Z / ⌘Z runs Undo while the toast is up, but not inside a text field (QA TE-B-502 MUST A)
      await p.evaluate(() => { document.getElementById('opener').focus(); T.show({ text: 'Changed h 75 → 70', undo: () => { undone++; }, ms: 5000 }); });
      const kb = await p.evaluate(() => { const u = T.el.querySelector('.te-toast-u'); return { ks: u.getAttribute('aria-keyshortcuts'), key: u.querySelector('kbd') && u.querySelector('kbd').textContent }; });
      check('the Undo button shows its key and names it for screen readers', kb.ks === 'Control+Z Meta+Z' && /^(Ctrl\+Z|⌘Z)$/.test(kb.key), JSON.stringify(kb));
      await p.keyboard.press('Control+z');
      let ku = await p.evaluate(() => ({ undone, hidden: T.el.hidden }));
      check('Ctrl+Z runs the Undo and closes the toast', ku.undone === 3 && ku.hidden, JSON.stringify(ku));
      await p.evaluate(() => { const i = document.createElement('input'); i.id = 'tx'; i.type = 'text'; document.getElementById('stage').appendChild(i); i.focus(); T.show({ text: 'Changed w 50 → 60', undo: () => { undone++; }, ms: 5000 }); });
      await p.keyboard.press('Control+z');
      ku = await p.evaluate(() => ({ undone, hidden: T.el.hidden }));
      check('…but not while a text field has focus (the browser\'s own undo stays)', ku.undone === 3 && !ku.hidden, JSON.stringify(ku));
      await p.evaluate(() => { document.getElementById('tx').remove(); T.hide(); });
      // the Undo ring on the toast's strong ground: 3 : 1 or better (QA TE-B-502 MUST B, ART-S5 1.0.7)
      await p.evaluate(() => { document.getElementById('opener').focus(); T.show({ text: 'ring', undo: () => {}, ms: 8000 }); });
      await p.evaluate(() => T.el.querySelector('.te-toast-u').focus({ focusVisible: true }));
      const ring = await p.evaluate(() => { const u = T.el.querySelector('.te-toast-u'), cs = getComputedStyle(u), bg = getComputedStyle(T.el).backgroundColor; const P = window.TrussPieces; return { oc: cs.outlineColor, bg, style: cs.outlineStyle, ratio: P.contrast(cs.outlineColor, bg) }; });
      check('the Undo focus ring is 3 : 1 or better on the toast', ring.style !== 'none' && ring.ratio >= 3, JSON.stringify(ring));
      await p.evaluate(() => T.hide());
      // …in every built-in theme, a theme's catch-all button ring included (QA TE-B-510b: Notebook's was 1.00 : 1)
      const themes = await p.evaluate(() => [...document.querySelectorAll('#themeSel option')].map(o => o.value).filter(v => v && v !== 'og' && v !== 'file'));
      const per = [];
      for (const th of themes) {
        per.push(await p.evaluate(th => {
          const sel = document.getElementById('themeSel'); sel.value = th; sel.dispatchEvent(new Event('change', { bubbles: true }));
          document.getElementById('opener').focus(); T.show({ text: 'ring ' + th, undo: () => {}, ms: 8000 });
          const u = T.el.querySelector('.te-toast-u'); u.focus({ focusVisible: true });
          const cs = getComputedStyle(u), r = TrussPieces.contrast(cs.outlineColor, getComputedStyle(T.el).backgroundColor);
          const o = { th, r: +r.toFixed(2), style: cs.getPropertyValue('outline-style'), conn: u.isConnected, fv: u.matches(':focus-visible') }; T.hide(); return o;
        }, th));
      }
      check('the Undo ring is 3 : 1 or better on the toast in every built-in theme', themes.length >= 3 && per.every(x => x.r >= 3 && x.style !== 'none'), JSON.stringify(per));
      await p.evaluate(() => { const sel = document.getElementById('themeSel'); sel.value = 'wireframe'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.evaluate(() => { T.show({ text: 'one', ms: 5000 }); T.show({ text: 'two', ms: 5000 }); });
      check('one toast at a time: a new one replaces the old', await p.evaluate(() => document.querySelectorAll('.te-toast').length <= 2 && !T.el.hidden && T.el.textContent === 'two'));
      // contrast of the toast and the dialog text (ART-C1)
      const low = await p.evaluate(() => {
        const P = window.TrussPieces, bad = [], rgb = c => 'rgb(' + c.match(/[\d.]+/g).slice(0, 3).join(',') + ')';
        const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); if (v.length < 4 || v[3] > 0.5) return c; } } return 'rgb(255,255,255)'; };
        M.open(document.getElementById('shT'));
        for (const el of [T.el.querySelector('.te-toast-t'), document.querySelector('#shT .te-sh-t'), document.querySelector('#shT .te-sh-m p')]) {
          const cs = getComputedStyle(el), r = P.contrast(rgb(cs.color), rgb(bgOf(el)));
          if (r < 4.5 || parseFloat(cs.fontSize) < 13) bad.push(el.className + ' ' + r.toFixed(2) + ' ' + cs.fontSize);
        }
        return bad;
      });
      check('toast and sheet text: 4.5 : 1 or better, 13 px or more (ART-C1, UI-T1)', low.length === 0, low.join(' | '));
      check('no page errors', p.errs.length === 0, p.errs.join(' | '));
    }
    await p.close();
  }
  // ---------- RMA-66 (#699, UI-K1, UI-K3, WCAG 2.4.3): the Save file-name pop-up gives focus back to what opened it ----------
  // Opened by keyboard from real openers: the Members tab's Download CSV (stays on screen) and the ☰ menu's Save bridge file (the
  // menu closes under it, so focus goes to ☰). Enter saves, Esc cancels; after either, focus is never left on <body>.
  {
    const p = await openPage(b, srv.url, { width: 1280, height: 720 });
    const nameUp = () => p.waitForFunction(() => !document.getElementById('saveModal').hidden && document.activeElement && document.activeElement.id === 'saveName');
    const settled = () => p.waitForFunction(() => document.getElementById('saveModal').hidden && document.activeElement && document.activeElement !== document.body && document.activeElement.id !== 'saveName', null, { timeout: 5000 }).catch(() => null);
    const where = () => p.evaluate(() => { const a = document.activeElement; return { id: a.id, act: a.dataset && a.dataset.act || '', click: a.dataset && a.dataset.click || '', fv: a.matches(':focus-visible'), modal: document.getElementById('saveModal').hidden }; });
    await p.evaluate(() => __shell.go('analysis'));
    await p.waitForFunction(() => document.querySelector('#trackTabs [data-t="mem"]'));
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
    await p.waitForFunction(() => { const x = document.querySelector('#memPanel [data-act="members-csv"]'); return x && x.getClientRects().length && !document.getElementById('memPanel').hidden; });
    const csvBtn = '#memPanel [data-act="members-csv"]';
    // RMA-71 (TE-B-1798): #memPanel is re-drawn after it first shows (the tab click, setFs's 30 ms timer, the shell's 200 ms
    // redrawSoon) and when the starter sweep ends (drawTrackers -> renderMembers). One landing between p.focus() and Enter
    // replaced the focused Download CSV, focus fell to <body>, Enter opened nothing and nameUp() timed out at 30 s (CI, cfc1648).
    // So before each open: the sweep is over, the panel has been still for 250 ms with the same Download CSV over two frames,
    // and focus is on that node. The checks after it are unchanged.
    await p.evaluate(() => { window.__memT = performance.now(); new MutationObserver(() => { window.__memT = performance.now(); }).observe(document.getElementById('memPanel'), { childList: true, subtree: true }); });
    const memSettled = async () => {
      await p.waitForFunction(() => __dbg.live.kind === 'none' && (__dbg.rows || []).length > 0, null, { timeout: 60000 });
      await p.waitForFunction(() => {
        const x = document.querySelector('#memPanel [data-act="members-csv"]'), same = !!x && x === window.__memX; window.__memX = x;
        return same && x.isConnected && x.getClientRects().length > 0 && performance.now() - window.__memT >= 250;
      }, null, { polling: 'raf' });
    };
    const focusCsv = async () => { await memSettled(); await p.focus(csvBtn); await p.waitForFunction(() => document.activeElement === window.__memX && window.__memX.isConnected); };
    // (a) Enter saves: focus is back on Download CSV, its ring shown
    await focusCsv(); await p.keyboard.press('Enter'); await nameUp();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.keyboard.press('Enter')]);
    await settled(); let f = await where();
    check('RMA-66 (a): Enter in the name pop-up saves, and focus goes back to Download CSV with its ring shown', !!dl && f.modal && f.act === 'members-csv' && f.fv, JSON.stringify(f));
    // (b) Esc cancels: the same
    await focusCsv(); await p.keyboard.press('Enter'); await nameUp();
    await p.keyboard.press('Escape'); await settled(); f = await where();
    check('RMA-66 (b): Esc closes the name pop-up, and focus goes back to Download CSV with its ring shown', f.modal && f.act === 'members-csv' && f.fv, JSON.stringify(f));
    // (d) QA MUST on #717: 'Also use this as the design name' ticked and a new name: the rename's update() re-draws #memPanel,
    // so the Download CSV that opened the pop-up is replaced; focus goes to the new Download CSV, not <body>
    await focusCsv(); await p.keyboard.press('Enter'); await nameUp();
    await p.evaluate(() => { document.getElementById('saveAsDesign').checked = true; });
    await p.fill('#saveName', 'RMA66 renamed'); await p.focus('#saveName');
    const [dl3] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.keyboard.press('Enter')]);
    await settled(); f = await where();
    const nm3 = await p.evaluate(() => document.getElementById('name').value);
    check('RMA-66 (d): with the design-name box ticked and a new name, Enter renames and saves, and focus is on the (re-drawn) Download CSV with its ring shown', !!dl3 && nm3 === 'RMA66 renamed' && f.modal && f.act === 'members-csv' && f.fv, JSON.stringify({ ...f, nm3 }));
    // (c) the ☰ menu's Save bridge file: the menu is gone after the pop-up closes, so focus is on ☰ (Enter and Esc)
    for (const key of ['Enter', 'Escape']) {
      await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForSelector('#dockMenu:not([hidden])');
      await p.focus('#dockMenu [data-click="saveBridge"]'); await p.keyboard.press('Enter'); await nameUp();
      const gone = await p.evaluate(() => document.getElementById('dockMenu').hidden);
      const [d2] = await Promise.all([key === 'Enter' ? p.waitForEvent('download', { timeout: 8000 }).catch(() => null) : Promise.resolve(true), p.keyboard.press(key)]);
      await settled(); f = await where();
      check(`RMA-66 (c): ☰ > Save bridge file, ${key === 'Enter' ? 'Enter saves' : 'Esc cancels'}: the menu closed under it, so focus is on ☰, ring shown`, gone && !!d2 && f.modal && f.id === 'dockBtn' && f.fv, JSON.stringify(f));
    }
    // the mouse's Save and Cancel take the same way back (done(true) and done(false))
    await memSettled(); await p.click(csvBtn); await p.waitForSelector('#saveModal:not([hidden])');
    await p.click('#saveNo'); await settled(); f = await where();
    check('RMA-66: Cancel by mouse also gives focus back to the opener, not <body>', f.modal && f.act === 'members-csv', JSON.stringify(f));
    check('RMA-66: no page errors', p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
  // ---------- RMA-67 (TE-B-1770, #699 follow-up, UI-K1, UI-K3, WCAG 2.1.2/2.4.3): the two save pop-ups' keys ----------
  // (a) 'No download?' (the download forced to fail): Esc closes it as Close does, also when focus isn't on one of its buttons
  // (after a click on its text), and focus goes back to the opener with its ring shown. (b) 'Save as' is aria-modal: Tab and
  // Shift+Tab stay inside it (3 presses each way), never reaching the page behind it.
  {
    const p = await openPage(b, srv.url, { width: 1280, height: 720 });
    const where = () => p.evaluate(() => { const a = document.activeElement; return { id: a.id, act: a.dataset && a.dataset.act || '', fv: a.matches(':focus-visible'), fb: document.getElementById('saveFbModal').hidden, sm: document.getElementById('saveModal').hidden, inSave: document.getElementById('saveModal').contains(a) }; });
    await p.evaluate(() => __shell.go('analysis'));
    await p.waitForFunction(() => document.querySelector('#trackTabs [data-t="mem"]'));
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
    await p.waitForFunction(() => { const x = document.querySelector('#memPanel [data-act="members-csv"]'); return x && x.getClientRects().length && !document.getElementById('memPanel').hidden; });
    const csvBtn = '#memPanel [data-act="members-csv"]';
    const nameUp = () => p.waitForFunction(() => !document.getElementById('saveModal').hidden && document.activeElement && document.activeElement.id === 'saveName');
    // (b) first, while downloads work: the Save as pop-up keeps Tab and Shift+Tab inside
    await p.focus(csvBtn); await p.keyboard.press('Enter'); await nameUp();
    const back = [];
    for (let i = 0; i < 3; i++) { await p.keyboard.press('Shift+Tab'); back.push(await where()); }
    check('RMA-67 (b): Shift+Tab from the file name box stays inside the Save as pop-up (3 presses)', back.every(f => f.inSave && !f.sm), JSON.stringify(back.map(f => f.id || f.act || '?')));
    await p.focus('#saveNo');
    const fwd = [];
    for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); fwd.push(await where()); }
    check('RMA-67 (b): Tab from its last control (Cancel) stays inside the Save as pop-up (3 presses)', fwd.every(f => f.inSave && !f.sm), JSON.stringify(fwd.map(f => f.id || f.act || '?')));
    await p.focus('#saveName'); await p.keyboard.press('Escape');
    await p.waitForFunction(() => document.getElementById('saveModal').hidden);
    // (a) the download fails: 'No download?' opens after Save; Esc closes it
    await p.evaluate(() => { URL.createObjectURL = () => { throw new Error('download blocked (test)'); }; });
    const fbUp = async () => {
      await p.focus(csvBtn); await p.keyboard.press('Enter'); await nameUp(); await p.keyboard.press('Enter');
      await p.waitForFunction(() => !document.getElementById('saveFbModal').hidden && document.activeElement && document.activeElement.id === 'saveFbCopy');
    };
    const settled = () => p.waitForFunction(() => document.getElementById('saveFbModal').hidden && document.activeElement && document.activeElement !== document.body, null, { timeout: 5000 }).catch(() => null);
    await fbUp(); await p.keyboard.press('Escape'); await settled(); let f = await where();
    check('RMA-67 (a): Esc on its Copy contents button closes the No download? pop-up, focus back on Download CSV with its ring shown', f.fb && f.act === 'members-csv' && f.fv, JSON.stringify(f));
    await fbUp(); await p.click('#saveFbText');
    const mid = await where(); await p.keyboard.press('Escape'); await settled(); f = await where();
    check('RMA-67 (a): after a click on its text (focus on none of its buttons), Esc still closes it, focus back on Download CSV with its ring shown', !mid.fb && f.fb && f.act === 'members-csv' && f.fv, JSON.stringify({ ...f, before: mid.id || mid.act || 'body' }));
    check('RMA-67: no page errors', p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
  // ---------- RMA-69 (TE-B-1784, #699 follow-up, UI-K1, UI-K3, WCAG 2.1.2/2.4.3): the three save pop-ups' keys agree ----------
  // (a) 'Save as' says 'Esc cancels': Esc on the checkbox, Save or Cancel closes it with nothing saved, focus back on Download CSV.
  // (b) 'No download?' is aria-modal: Tab from Close and Shift+Tab from its first control stay inside (3 presses each way).
  // (c) over the documents dialog, one Esc closes only 'No download?' (the dialog stays open, focus inside it); a second Esc closes the dialog.
  {
    const p = await openPage(b, srv.url, { width: 1280, height: 720 });
    const where = () => p.evaluate(() => { const a = document.activeElement; return { id: a.id, act: a.dataset && a.dataset.act || '', fv: a.matches(':focus-visible'), fb: document.getElementById('saveFbModal').hidden, sm: document.getElementById('saveModal').hidden, inFb: document.getElementById('saveFbModal').contains(a), dm: document.getElementById('docModal').hidden, inDoc: document.getElementById('docModal').contains(a) }; });
    await p.evaluate(() => __shell.go('analysis'));
    await p.waitForFunction(() => document.querySelector('#trackTabs [data-t="mem"]'));
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
    await p.waitForFunction(() => { const x = document.querySelector('#memPanel [data-act="members-csv"]'); return x && x.getClientRects().length && !document.getElementById('memPanel').hidden; });
    const csvBtn = '#memPanel [data-act="members-csv"]';
    const nameUp = () => p.waitForFunction(() => !document.getElementById('saveModal').hidden && document.activeElement && document.activeElement.id === 'saveName');
    let downloads = 0; p.on('download', () => { downloads++; });
    // RMA-72 (TE-B-1804): the same cause as RMA-71. The starter sweep's end re-draws #memPanel (drawTrackers -> renderMembers);
    // landing after Esc gave focus back to Download CSV, it replaced that button and focus fell to <body> (CI, ac6a801). So each
    // (a) loop starts as RMA-66's does: the sweep is over, the panel still for 250 ms with the same Download CSV over two
    // frames, and focus on that node (RMA-71's helper, repeated here because it lives in RMA-66's block). Checks unchanged.
    await p.evaluate(() => { window.__memT = performance.now(); new MutationObserver(() => { window.__memT = performance.now(); }).observe(document.getElementById('memPanel'), { childList: true, subtree: true }); });
    const memSettled = async () => {
      await p.waitForFunction(() => __dbg.live.kind === 'none' && (__dbg.rows || []).length > 0, null, { timeout: 60000 });
      await p.waitForFunction(() => {
        const x = document.querySelector('#memPanel [data-act="members-csv"]'), same = !!x && x === window.__memX; window.__memX = x;
        return same && x.isConnected && x.getClientRects().length > 0 && performance.now() - window.__memT >= 250;
      }, null, { polling: 'raf' });
    };
    const focusCsv = async () => { await memSettled(); await p.focus(csvBtn); await p.waitForFunction(() => document.activeElement === window.__memX && window.__memX.isConnected); };
    // (a) Esc from each of the Save as pop-up's other controls cancels it
    for (const sel of ['#saveAsDesign', '#saveGo', '#saveNo']) {
      await focusCsv(); await p.keyboard.press('Enter'); await nameUp();
      await p.focus(sel); const n0 = downloads; await p.keyboard.press('Escape');
      await p.waitForFunction(() => document.getElementById('saveModal').hidden && document.activeElement && document.activeElement !== document.body, null, { timeout: 3000 }).catch(() => null);
      await p.waitForTimeout(300);   // a download, if one wrongly started, would have fired by now
      const f = await where();
      check(`RMA-69 (a): Esc with focus on ${sel} closes the Save as pop-up, nothing saved, focus back on Download CSV with its ring shown`, f.sm && downloads === n0 && f.act === 'members-csv' && f.fv, JSON.stringify({ ...f, saved: downloads - n0 }));
    }
    // (b) the download fails: 'No download?' keeps Tab and Shift+Tab inside
    await p.evaluate(() => { window.__rma69url = URL.createObjectURL; URL.createObjectURL = () => { throw new Error('download blocked (test)'); }; });
    const fbIn = () => p.waitForFunction(() => !document.getElementById('saveFbModal').hidden && document.activeElement && document.activeElement.id === 'saveFbCopy');
    await p.focus(csvBtn); await p.keyboard.press('Enter'); await nameUp(); await p.keyboard.press('Enter'); await fbIn();
    const back = [];
    for (let i = 0; i < 3; i++) { await p.keyboard.press('Shift+Tab'); back.push(await where()); }
    check('RMA-69 (b): Shift+Tab from its first control (Copy contents) stays inside the No download? pop-up (3 presses)', back.every(f => f.inFb && !f.fb), JSON.stringify(back.map(f => f.id || f.act || 'body')));
    await p.focus('#saveFbClose');
    const fwd = [];
    for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); fwd.push(await where()); }
    check('RMA-69 (b): Tab from Close stays inside the No download? pop-up (3 presses)', fwd.every(f => f.inFb && !f.fb), JSON.stringify(fwd.map(f => f.id || f.act || 'body')));
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => document.getElementById('saveFbModal').hidden);
    // (c) over the documents dialog: Esc closes only the top pop-up
    await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForSelector('#dockMenu:not([hidden])');
    await p.focus('#dockMenu [data-click="openDocs"]'); await p.keyboard.press('Enter');
    await p.waitForFunction(() => !document.getElementById('docModal').hidden && document.getElementById('docModal').contains(document.activeElement));
    await p.focus('#docGo'); await p.keyboard.press('Enter'); await nameUp(); await p.keyboard.press('Enter'); await fbIn();
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => document.getElementById('saveFbModal').hidden && document.activeElement && document.activeElement !== document.body, null, { timeout: 3000 }).catch(() => null);
    let f = await where();
    check('RMA-69 (c): over the documents dialog, one Esc closes only No download?: the dialog stays open and focus is inside it', f.fb && !f.dm && f.inDoc, JSON.stringify(f));
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => document.getElementById('docModal').hidden, null, { timeout: 3000 }).catch(() => null);
    f = await where();
    check('RMA-69 (c): a second Esc closes the documents dialog', f.dm && f.fb, JSON.stringify(f));
    check('RMA-69: no page errors', p.errs.length === 0, p.errs.join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} sheets checks pass`);
process.exit(bad.length ? 1 : 0);
