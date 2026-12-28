// step 2b (#399, UI-W10): after an input change a toast says what changed and offers Undo; Undo puts the value back;
// the toast covers no control, at 1366x900 and at 390x844. Only a PERSON's change makes a toast: a fresh load's own
// start-up set shows and announces nothing, and Ctrl+Z then changes nothing (#502); the app's own set only moves the baseline.
// BPD-25: after Open the next toast reads from the opened bridge, and a toast from before it can't undo onto it (#501);
// a click or key while the page loads doesn't make the start-up set the person's (#510). UI Designer's MUST on #609: the
// toast from before an Open closes as the opened bridge lands, with no key or click (UI-W10); #501 C (Undo during a sweep).
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const toast = p => p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden ? { text: t.textContent, undo: !!t.querySelector('[data-undo]') } : null; });
const covers = p => p.evaluate(() => {
  const t = document.querySelector('.te-toast'); if (!t || t.hidden) return 'no toast';
  const r = t.getBoundingClientRect(), hit = [];
  for (const e of document.querySelectorAll('#stage button, #stage input, #stage select, #stage [role="tab"], #stage [role="switch"]')) {
    if (t.contains(e)) continue; const q = e.getBoundingClientRect(); if (!q.width || !q.height) continue;
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hit.push(e.id || e.className || e.tagName);
  }
  return hit.length ? hit.slice(0, 4).join(',') : '';
});
// FVL MUST on #579: a placed toast keeps its one-line height when its gap is wide enough for its one-line width
// (only step 2 of placeToast, the deliberate wrap to a narrow gap, may make it taller)
const oneLine = p => p.evaluate(() => {
  const t = document.querySelector('.te-toast'); if (!t || t.hidden) return { err: 'no toast' };
  const h = t.getBoundingClientRect().height, s0 = t.getAttribute('style') || '';
  t.style.left = '0px'; t.style.width = 'max-content'; t.style.maxWidth = 'none'; t.style.whiteSpace = 'nowrap';
  const h1 = t.getBoundingClientRect().height, w1 = t.getBoundingClientRect().width; t.setAttribute('style', s0);
  const cap = Math.min(560, innerWidth - 32);
  return { h: Math.round(h), h1: Math.round(h1), w1: Math.round(w1), cap, placed: t.dataset.placed || '', wide: w1 <= cap && t.dataset.placed === 'free' && parseFloat(t.style.maxWidth) >= cap };
});
// a synthetic change (dispatchEvent) counts as the person's only right after their own key or click, as a screen piece's
// write does; so each one here follows a real key press
const person = p => p.keyboard.press('Shift');
// #502: on a fresh load (the first visit's start-up sets sweep boxes and fires their change events) no change toast may show
// or be announced, and Ctrl+Z pressed in those first seconds must change nothing
async function freshLoad(p) {
  const t0 = Date.now(); let seen = null;
  while (Date.now() - t0 < 3000 && !seen) { seen = await p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden && /Changed/.test(t.textContent) ? t.textContent : null; }); if (!seen) await p.waitForTimeout(100); }
  check('fresh load: no "Changed …" toast in the first 3 s, nothing touched (#502, UI-W10)', seen === null, JSON.stringify(seen));
  const before = await p.evaluate(() => document.getElementById('swVaryOv').checked);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(150);
  check('fresh load: Ctrl+Z in the first seconds changes nothing (#502)', await p.evaluate(() => document.getElementById('swVaryOv').checked) === before && await p.evaluate(() => __dbg.S.height) === await p.evaluate(() => __dbg.S.height));
}
async function run(p, tag) {
  await waitRows(p);
  // the app's own set (no key or click by the person): no toast, but the baseline moves to the new value
  await p.waitForTimeout(1100);
  const own = await p.evaluate(() => { const c = document.getElementById('crossTies'); c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); return c.checked; }); await p.waitForTimeout(150);
  check(`${tag}: the app's own set shows no toast (UI-W10)`, (await toast(p)) === null, JSON.stringify(await toast(p)));
  await person(p);
  await p.evaluate(() => { const c = document.getElementById('crossTies'); c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(150);
  const tOwn = await toast(p);
  check(`${tag}: the person's next change reads from the app's value, not an older one`, !!tOwn && tOwn.text.includes(`${own ? 'on' : 'off'} → ${own ? 'off' : 'on'}`), JSON.stringify(tOwn));
  await p.click('.te-toast [data-undo]'); await p.waitForTimeout(150);
  const h0 = await p.evaluate(() => __dbg.S.height);
  await person(p);
  await p.evaluate(h => { const e = document.getElementById('height'); e.value = h + 10; e.dispatchEvent(new Event('change', { bubbles: true })); }, h0); await p.waitForTimeout(150);
  const t1 = await toast(p);
  check(`${tag}: a number change shows "Changed h ${h0} → ${h0 + 10}" with Undo`, !!t1 && t1.text.includes(`Changed h ${h0} → ${h0 + 10}`) && t1.undo, JSON.stringify(t1));
  check(`${tag}: the value really changed`, await p.evaluate(() => __dbg.S.height) === h0 + 10);
  const cov = await covers(p);
  check(`${tag}: the toast covers no control (UI-W10)`, cov === '', cov);
  const ol = await oneLine(p);
  check(`${tag}: the placed toast is one line tall when its gap is wide enough (FVL MUST #579)`, !ol.err && (!ol.wide || Math.abs(ol.h - ol.h1) <= 1), JSON.stringify(ol));
  await p.click('.te-toast [data-undo]'); await p.waitForTimeout(150);
  check(`${tag}: Undo puts the value back, in the box and the state`, await p.evaluate(h => __dbg.S.height === h && +document.getElementById('height').value === h, h0));
  check(`${tag}: Undo's own change shows no new toast`, (await toast(p)) === null);
  // a checkbox and a segmented picker
  await person(p);
  const cb = await p.evaluate(() => { const c = document.getElementById('crossTies'); c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); return c.checked; }); await p.waitForTimeout(150);
  const t2 = await toast(p);
  check(`${tag}: a checkbox change shows a toast with on/off`, !!t2 && /Changed .* (on|off) → (on|off)/.test(t2.text) && t2.undo, JSON.stringify(t2));
  await p.click('.te-toast [data-undo]'); await p.waitForTimeout(100);
  check(`${tag}: Undo restores the checkbox`, await p.evaluate(c => document.getElementById('crossTies').checked === !c, cb));
  await person(p);
  const segd = await p.evaluate(() => { const seg = document.getElementById('bottom'); const on = seg.querySelector('button[aria-pressed="true"]'); const other = [...seg.querySelectorAll('button[data-v]')].find(x => x !== on); if (!other) return null; other.click(); return { from: on.textContent.trim(), to: other.textContent.trim() }; });
  await p.waitForTimeout(150);
  const t3 = await toast(p);
  check(`${tag}: a segmented pick shows a toast from → to`, !!segd && !!t3 && t3.text.includes(`${segd.from} → ${segd.to}`), JSON.stringify({ segd, t3 }));
  await p.click('.te-toast [data-undo]'); await p.waitForTimeout(150);
  check(`${tag}: Undo re-presses the old choice`, await p.evaluate(f => document.querySelector('#bottom button[aria-pressed="true"]').textContent.trim() === f, segd && segd.from));
  check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
}
// #501 (BPD-25): the app's own sets with no change event (Open) move the baseline too, and a toast from before the Open
// can't put an older bridge's value onto the one now on screen. A bridge file with h 70 goes through the real Open door.
async function openH(p, h) {
  const doc = await p.evaluate(h => { const b = JSON.parse(JSON.stringify(__dbg.S)); b.height = h; return JSON.stringify({ format: 'se310-truss-bridge', version: TrussFormats.KINDS.bridge.current, name: 'h' + h, bridge: b }); }, h);
  const fc = p.waitForEvent('filechooser'); await p.evaluate(() => document.getElementById('loadBridge').click());
  await (await fc).setFiles({ name: `h${h}.truss`, mimeType: 'application/json', buffer: Buffer.from(doc) }); await p.waitForTimeout(700);
  return p.evaluate(() => +document.getElementById('height').value);
}
const typeH = async (p, v) => { await p.focus('#height'); await p.keyboard.press('Control+a'); await p.keyboard.type(String(v)); await p.keyboard.press('Tab'); await p.waitForTimeout(200); };
const hNow = p => p.evaluate(() => ({ box: +document.getElementById('height').value, S: __dbg.S.height }));
async function afterOpen(p, tag) {
  await waitRows(p); await p.waitForTimeout(1100);
  // (A) the Chaos steps on #501, typed: h 91 + Tab, open a bridge with h 70, h 72 + Tab
  await typeH(p, 91);
  const o1 = await openH(p, 70);
  check(`${tag}: #501 the opened bridge's h is 70`, o1 === 70, String(o1));
  await typeH(p, 72);
  const tA = await toast(p);
  check(`${tag}: #501 typed after Open: the toast says "Changed h 70 → 72"`, !!tA && tA.text.includes('Changed h 70 → 72'), JSON.stringify(tA));
  if (tA && tA.undo) { await p.click('.te-toast [data-undo]'); await p.waitForTimeout(200); }
  const uA = await hNow(p);
  check(`${tag}: #501 Undo puts back 70, in the box and the state`, uA.box === 70 && uA.S === 70, JSON.stringify(uA));
  // (A2) the same, with a screen piece writing h for the person (no focus in the box, as the ✎ editor does)
  await typeH(p, 91); await openH(p, 70); await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await person(p);
  await p.evaluate(() => { const e = document.getElementById('height'); e.value = 72; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(150);
  const tA2 = await toast(p);
  check(`${tag}: #501 a screen piece's write after Open: the toast says "Changed h 70 → 72", not 91`, !!tA2 && tA2.text.includes('Changed h 70 → 72'), JSON.stringify(tA2));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  const uA2 = await hNow(p);
  check(`${tag}: #501 Ctrl+Z then puts back 70`, uA2.box === 70 && uA2.S === 70, JSON.stringify(uA2));
  // (B) a toast from before the Open: it is gone, or its Undo changes nothing on the opened bridge
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await person(p);
  await p.evaluate(() => { const e = document.getElementById('height'); e.value = 91; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(150);
  const tB0 = await toast(p);
  check(`${tag}: #501 (B) the toast before Open is up`, !!tB0 && tB0.text.includes('→ 91'), JSON.stringify(tB0));
  await openH(p, 70); await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  const uB = await hNow(p), tB = await toast(p);
  check(`${tag}: #501 (B) Ctrl+Z after Open leaves the opened bridge's h at 70`, uB.box === 70 && uB.S === 70, JSON.stringify(uB));
  check(`${tag}: #501 (B) the toast from before the Open is gone`, tB === null || !/→ 91/.test(tB.text), JSON.stringify(tB));
  // (D) UI Designer's MUST on #609 (UI-W10 'an open change toast closes'): the toast from before an Open is gone within
  // 300 ms of the opened bridge landing, with NO key or click in between (the Open door is clicked by script, not by a person)
  await typeH(p, 91);
  const tD0 = await toast(p);
  check(`${tag}: #501 (D) the toast before Open is up ("→ 91")`, !!tD0 && tD0.text.includes('→ 91'), JSON.stringify(tD0));
  {
    const doc = await p.evaluate(() => { const b = JSON.parse(JSON.stringify(__dbg.S)); b.height = 70; return JSON.stringify({ format: 'se310-truss-bridge', version: TrussFormats.KINDS.bridge.current, name: 'h70', bridge: b }); });
    const fc = p.waitForEvent('filechooser'); await p.evaluate(() => document.getElementById('loadBridge').click());
    await (await fc).setFiles({ name: 'h70.truss', mimeType: 'application/json', buffer: Buffer.from(doc) });
    await p.waitForFunction(() => +document.getElementById('height').value === 70, null, { timeout: 5000 });
    await p.waitForTimeout(300);
  }
  const tD = await toast(p);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());   // Ctrl+Z below is the app's, not a box's own
  check(`${tag}: #501 (D) 300 ms after the Open lands, with no key or click, the toast from before it is gone (UI-W10)`, tD === null || !/→ 91/.test(tD.text), JSON.stringify(tD));
  // the Ctrl+Z path itself is unchanged: a person's change, then Ctrl+Z, still undoes it
  await person(p);
  await p.evaluate(() => { const e = document.getElementById('height'); e.value = 75; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(150);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  const uC = await hNow(p);
  check(`${tag}: Ctrl+Z still undoes the person's own change (70 → 75 → 70)`, uC.box === 70 && uC.S === 70, JSON.stringify(uC));
  // (C) the Chaos steps on #501 C: h 77, h 66, Run sweep, at once Ctrl+Z (h shows 77); after the sweep, h 70 + Tab
  // reads "Changed h 77 → 70", and Undo puts back 77, not 66
  await typeH(p, 77); await typeH(p, 66);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.click('#runSweep'); await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  const uC0 = await hNow(p);
  check(`${tag}: #501 (C) Ctrl+Z during the sweep puts back 77`, uC0.box === 77, JSON.stringify(uC0));
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(300);
  await typeH(p, 70);
  const tC = await toast(p);
  check(`${tag}: #501 (C) after the sweep the toast says "Changed h 77 → 70", not 66`, !!tC && tC.text.includes('Changed h 77 → 70'), JSON.stringify(tC));
  if (tC && tC.undo) { await p.click('.te-toast [data-undo]'); await p.waitForTimeout(200); }
  const uC1 = await hNow(p);
  check(`${tag}: #501 (C) Undo then puts back 77`, uC1.box === 77 && uC1.S === 77, JSON.stringify(uC1));
  check(`${tag}: #501 no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
}
// #510 (BPD-25): on a fresh profile, a click or key while the page loads never makes the start-up set the person's:
// no "Changed" toast once start-up has finished, and Ctrl+Z then changes no box
async function loadGesture(url, kind, ms) {
  const p = await b.newPage({ viewport: { width: 1366, height: 900 } }), tag = `#510 ${kind} at ${ms} ms`;
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  const t0 = Date.now(); await p.goto(url, { waitUntil: 'commit' });
  const wait = ms - (Date.now() - t0); if (wait > 0) await p.waitForTimeout(wait);
  if (kind === 'click') await p.mouse.click(683, 600).catch(() => {}); else await p.keyboard.press('Shift').catch(() => {});
  await p.waitForFunction(() => window.__dbg && window.__dbg.res && /starter sweep|Building/.test((document.getElementById('sweepMsg') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  let seen = null; const t1 = Date.now();
  while (Date.now() - t1 < 2500 && !seen) { seen = await p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden && /Changed/.test(t.textContent) ? t.textContent : null; }); if (!seen) await p.waitForTimeout(100); }
  check(`${tag}: no "Changed …" toast once start-up has finished (UI-W10)`, seen === null, JSON.stringify(seen));
  const boxes = () => p.evaluate(() => [...document.querySelectorAll('#inputsPane input, #inputsPane select')].filter(e => e.id && e.type !== 'file').map(e => e.id + '=' + (e.type === 'checkbox' ? e.checked : e.value)).join('|'));
  const before = await boxes();
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  check(`${tag}: Ctrl+Z then changes no box (swVaryOv included)`, (await boxes()) === before);
  check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}
// the Undo button's focus ring must show on the toast in every theme (QA TE-B-510b MUST B; ART-S5, ART-C2: 3:1)
async function ringCheck(p, theme) {
  await p.evaluate(t => __shell.applyTheme(t), theme); await p.waitForTimeout(150);
  await person(p);
  await p.evaluate(() => { const e = document.getElementById('height'); e.value = +e.value + 1; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(150);
  const ol = await oneLine(p);
  check(`${theme}: the placed toast is one line tall at 1366x900, its gap is wide enough (FVL MUST #579)`, !ol.err && ol.wide && Math.abs(ol.h - ol.h1) <= 1, JSON.stringify(ol));
  // reach Undo by keyboard, so :focus-visible applies as it does for a keyboard user
  for (let i = 0; i < 60 && !(await p.evaluate(() => document.activeElement && document.activeElement.matches('.te-toast [data-undo]'))); i++) await p.keyboard.press('Tab');
  const r = await p.evaluate(() => {
    const u = document.querySelector('.te-toast [data-undo]'); if (!u || document.activeElement !== u) return { err: 'undo not reached by Tab' };
    const cs = getComputedStyle(u), bg = getComputedStyle(u.closest('.te-toast')).backgroundColor;
    const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b] = m.slice(0, 3).map(v => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const l1 = lum(cs.outlineColor), l2 = lum(bg); const ratio = l1 === null || l2 === null ? 0 : (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), ratio: Math.round(ratio * 100) / 100, bg, ring: cs.outlineColor };
  });
  check(`${theme}: a focused Undo has a visible ring, 3:1 or better on the toast`, r.style && r.style !== 'none' && r.width >= 2 && r.ratio >= 3, JSON.stringify(r));
  await p.click('.te-toast [data-undo]'); await p.waitForTimeout(100);
}
// #558 (UIE-13, UI-W10): on a first visit the starter-sweep toast ('Building a starter sweep of 51,100 designs…', app/95-keep-safe.js)
// sits clear of the sweep bar: at the centre of Run sweep (or the bar's ▶) and of Sweep settings (or its ⋯) the page hit is the control,
// not the toast (the app's toast lets clicks through, so the test makes it catch them while it looks), it covers no control at all, and
// it is fully on screen. Five sizes, Wireframe and Notebook + Calculator (the default for a new visitor).
async function starterToast(size, theme) {
  const p = await openPage(b, srv.url, size), tag = `starter toast ${size.width}x${size.height} ${theme}`;
  await p.waitForFunction(() => window.__shell && window.__shell.applyTheme, null, { timeout: 15000 });
  await p.evaluate(t => __shell.applyTheme(t), theme);
  const up = await p.waitForFunction(() => { const t = document.getElementById('toast'); return t && /starter sweep/.test(t.textContent); }, null, { timeout: 15000 }).then(() => true, () => false);
  check(`${tag}: the starter-sweep toast shows`, up);
  if (!up) { await p.close(); return; }
  await p.waitForTimeout(250);
  const r = await p.evaluate(() => {
    const t = document.getElementById('toast'), tr = t.getBoundingClientRect(), was = t.style.pointerEvents; t.style.pointerEvents = 'auto';
    const vis = e => !!e && e.getClientRects().length > 0 && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0;
    const pick = sel => [...document.querySelectorAll(sel)].find(vis) || null;
    const hit = e => { if (!e) return 'missing'; const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return h && (h === e || e.contains(h)) ? 'ok' : (h ? (h.id || h.className || h.tagName) : 'nothing'); };
    const run = pick('#runSweep, #win-sweep [data-ic="run"]'), more = pick('#sweepMore, #win-sweep [data-ic="grow"]');
    const out = { run: hit(run), more: hit(more), runId: run && (run.id || run.dataset.ic), moreId: more && (more.id || more.dataset.ic),
      on: tr.left >= 0 && tr.top >= 0 && tr.right <= innerWidth && tr.bottom <= innerHeight, box: [tr.left, tr.top, tr.right, tr.bottom].map(Math.round), placed: t.dataset.placed || '' };
    const cov = [];
    for (const e of document.querySelectorAll('#stage button, #stage input, #stage select, #stage summary, #stage [role="tab"], #stage [role="switch"]')) {
      if (t.contains(e) || !vis(e)) continue; const q = e.getBoundingClientRect(), cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
      if (!(q.left < tr.right && q.right > tr.left && q.top < tr.bottom && q.bottom > tr.top)) continue;
      // only a control the person can see there counts (one scrolled out of its window is not on screen)
      const c = document.elementFromPoint(Math.max(q.left, tr.left) + 1, Math.max(q.top, tr.top) + 1); t.style.pointerEvents = 'none';
      const under = document.elementFromPoint(Math.max(q.left, tr.left) + 1, Math.max(q.top, tr.top) + 1); t.style.pointerEvents = 'auto';
      if (c === t || t.contains(c)) { if (under && (under === e || e.contains(under))) cov.push(e.id || e.dataset.ic || e.className || e.tagName); }
    }
    t.style.pointerEvents = was; out.covers = cov.slice(0, 4).join(','); return out;
  });
  check(`${tag}: the bar's Run sweep is the control at its centre, not the toast (UI-W10)`, r.run === 'ok', JSON.stringify(r));
  check(`${tag}: Sweep settings is the control at its centre, not the toast (UI-W10)`, r.more === 'ok', JSON.stringify(r));
  check(`${tag}: the toast covers no control (UI-W10)`, r.covers === '', JSON.stringify(r));
  check(`${tag}: the toast is fully on screen`, r.on, JSON.stringify(r));
  check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}
// RMA-78 (#739, TE-B-1871): outside a text box Ctrl+Z / ⌘Z never reaches the browser's own text undo. #739's steps 1-6:
// Book length 150, then 350, a click on the drawing, Ctrl+Z three times, Tab. Only #1 (the toast's Undo) changes anything;
// focus stays out of the box and the box and S stay 150. The redo keys do nothing there either. Inside a text box the
// browser's own undo still works (QA's rule, TE-B-502 MUST A).
async function rma78(url) {
  const p = await openPage(b, url, { width: 1366, height: 900 }), tag = 'RMA-78 #739';
  await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { const e = document.getElementById('bookLen'); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.scrollIntoView({ block: 'center' }); });
  const st = () => p.evaluate(() => ({ box: document.getElementById('bookLen').value, S: __dbg.S.bookLen, inBox: document.activeElement === document.getElementById('bookLen') }));
  const L = p.locator('#bookLen');
  await L.click(); await L.fill(''); await L.type('150'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  await L.click(); await L.fill(''); await L.type('350'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  const c = await p.evaluate(() => { const r = document.getElementById('c3d').getBoundingClientRect(); return [r.left + 8, r.top + 8]; });
  await p.mouse.click(c[0], c[1]); await p.waitForTimeout(150);
  check(`${tag}: set-up: Book length 350, focus on the drawing`, (s => s.box === '350' && s.S === 350 && !s.inBox)(await st()), JSON.stringify(await st()));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
  check(`${tag}: Ctrl+Z #1 runs the toast's Undo: Book length 150`, (s => s.box === '150' && s.S === 150 && !s.inBox)(await st()), JSON.stringify(await st()));
  for (const n of [2, 3]) {
    await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
    check(`${tag}: Ctrl+Z #${n} with no toast changes nothing: box and S 150, focus not in the box`, (s => s.box === '150' && s.S === 150 && !s.inBox)(await st()), JSON.stringify(await st()));
  }
  for (const k of ['Control+Shift+z', 'Control+y']) {
    await p.keyboard.press(k); await p.waitForTimeout(300);
    check(`${tag}: ${k} outside a text box changes nothing`, (s => s.box === '150' && s.S === 150 && !s.inBox)(await st()), JSON.stringify(await st()));
  }
  await p.keyboard.press('Tab'); await p.waitForTimeout(400);
  check(`${tag}: after Tab, Book length and S still 150 (no silent 400 mm clamp)`, (s => s.box === '150' && s.S === 150)(await st()), JSON.stringify(await st()));
  // inside a text box Ctrl+Z is still the browser's own undo (not prevented, the typing comes back out)
  await L.click(); await L.press('End'); await L.type('7');
  const typed = await L.inputValue();
  await p.evaluate(() => { window.__rma78 = null; document.addEventListener('keydown', ev => { window.__rma78 = ev.defaultPrevented; }, { once: true }); });
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  const back = await L.inputValue(), prevented = await p.evaluate(() => window.__rma78);
  check(`${tag}: Ctrl+Z inside the Book length box is the browser's own undo (typed '${typed}', now '${back}', not prevented)`, typed === '1507' && back === '150' && prevented === false, JSON.stringify({ typed, back, prevented }));
  check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}
// RMA-79 (#739's variant, TE-B-1895): Ctrl+Z in a text box with no typing of its own to undo never runs the browser's
// page-wide undo into another box. Book length 150, then 350, Tab to Book width, Ctrl+Z three times, Tab: Book length and
// S stay 350 and focus stays in Book width. Typing in Book width and Ctrl+Z still gives back its own value (not prevented).
async function rma79(url) {
  const p = await openPage(b, url, { width: 1366, height: 900 }), tag = 'RMA-79 #739 variant';
  await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { const e = document.getElementById('bookLen'); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.scrollIntoView({ block: 'center' }); });
  const st = () => p.evaluate(() => ({ box: document.getElementById('bookLen').value, S: __dbg.S.bookLen, focus: document.activeElement && document.activeElement.id }));
  const L = p.locator('#bookLen'), W = p.locator('#bookWidth');
  await L.click(); await L.fill(''); await L.type('150'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  await L.click(); await L.fill(''); await L.type('350'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  const w0 = await W.inputValue();
  check(`${tag}: set-up: Book length 350, focus in Book width`, (s => s.box === '350' && s.S === 350 && s.focus === 'bookWidth')(await st()), JSON.stringify(await st()));
  for (const n of [1, 2, 3]) {
    await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
    const s = await st(), w = await W.inputValue();
    check(`${tag}: Ctrl+Z #${n} in Book width: Book length box and S 350, focus stays in Book width, Book width unchanged`, s.box === '350' && s.S === 350 && s.focus === 'bookWidth' && w === w0, JSON.stringify({ ...s, w, w0 }));
  }
  for (const k of ['Control+Shift+z', 'Control+y']) {
    await p.keyboard.press(k); await p.waitForTimeout(300);
    const s = await st();
    check(`${tag}: ${k} in Book width changes no other box`, s.box === '350' && s.S === 350 && s.focus === 'bookWidth', JSON.stringify(s));
  }
  await p.keyboard.press('Tab'); await p.waitForTimeout(400);
  check(`${tag}: after Tab, Book length and S still 350 (no 242)`, (s => s.box === '350' && s.S === 350)(await st()), JSON.stringify(await st()));
  // a box's own typing: Ctrl+Z is the browser's own undo, not prevented, and gives back its own value
  await W.click(); await W.press('End'); await W.type('7');
  const typed = await W.inputValue();
  await p.evaluate(() => { window.__rma79 = null; document.addEventListener('keydown', ev => { window.__rma79 = ev.defaultPrevented; }, { once: true }); });
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  const back = await W.inputValue(), prevented = await p.evaluate(() => window.__rma79), s = await st();
  check(`${tag}: Ctrl+Z after typing '7' in Book width gives back its own value (typed '${typed}', now '${back}', not prevented)`, typed === w0 + '7' && back === w0 && prevented === false && s.focus === 'bookWidth' && s.box === '350', JSON.stringify({ typed, back, w0, prevented, ...s }));
  check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}
// RMA-106 (#509, UI-W10, UI-I8): a drag with the ✎ value editor writes h at every step. It gives ONE toast when the pointer
// is up, from where the drag started to where it ended, however long it takes, and Undo goes back to the start. A real mouse
// at 1366x900: on the drawing, on the editor's joystick and in Truss 3D; and a touch the system cancels.
async function drags(url) {
  const page = async (tag, opt = {}) => {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 }, ...opt }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res && window.__shell && window.__shell.toasts, null, { timeout: 15000 });
    await waitRows(p); await p.waitForTimeout(1200);
    // every change toast the page shows is written down, so a toast replaced by the next one counts too
    await p.evaluate(() => { window.__said = []; const T = __shell.toasts, s0 = T.show; T.show = function (m) { if (/^Changed/.test(m.text)) window.__said.push(m.text); return s0.call(this, m); }; });
    p.tag = `#509 ${tag}`; return p;
  };
  const said = p => p.evaluate(() => window.__said.splice(0));
  // press the ✎ h tag (in 3D the tag over the 3D view), then let the second after that click pass
  const pen = async p => {
    const at = await p.evaluate(() => { const g = [...document.querySelectorAll('.dimlab[data-var="height"], .d3labs [data-var="height"]')].find(e => e.getBoundingClientRect().width > 0); if (!g) return null; const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    if (at) await p.mouse.click(at[0], at[1]); await p.waitForTimeout(1200);
    check(`${p.tag}: set-up: the ✎ editor is open on h`, !!at && await p.evaluate(() => !document.getElementById('dimPop').hidden && !!document.getElementById('dpJoy')));
  };
  // a free place on the picture to press, as low as the drag up needs
  const spot = p => p.evaluate(() => { for (let y = 520; y > 300; y -= 20) for (let x = 683; x > 420; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.closest('#drawWrap, #c3d') && !e.closest('.dimpop, .dimlab, .infobtn, .infobox, .navpad, .navcube, .mem, button')) return [x, y]; } return null; });
  const steps = async (p, x, y, to, ms = 60) => { for (const d of to) { await p.mouse.move(x, y - d); await p.waitForTimeout(ms); } };
  const upTo = (n, k) => Array.from({ length: n }, (_, i) => (i + 1) * k);
  // the one toast, both ways to Undo it
  const oneToast = async (p, what, h0, undo) => {
    const l = await said(p), h1 = await hNow(p), t = await toast(p);
    check(`${p.tag}: ${what}: h really moved`, h1.box !== h0 && h1.S === h1.box, JSON.stringify({ h0, h1 }));
    check(`${p.tag}: ${what}: one toast, "Changed h ${h0} → ${h1.box}"`, l.length === 1 && l[0] === `Changed h ${h0} → ${h1.box}` && !!t && t.text.includes(l[0]) && t.undo, JSON.stringify({ l, t }));
    if (undo === 'button') { if (t && t.undo) await p.click('.te-toast [data-undo]'); } else await p.keyboard.press('Control+z');
    await p.waitForTimeout(200);
    const u = await hNow(p);
    check(`${p.tag}: ${what}: Undo (${undo}) goes back to where the drag started`, u.box === h0 && u.S === h0, JSON.stringify({ h0, u }));
    check(`${p.tag}: ${what}: Undo shows no new toast`, (await said(p)).length === 0 && (await toast(p)) === null);
  };
  const drawDrag = async (p, to) => { const [x, y] = await spot(p); await p.mouse.move(x, y); await p.mouse.down(); await steps(p, x, y, to); return [x, y]; };
  const LONG = upTo(24, 5);   // 24 steps of 60 ms: well over the second a click counts for

  let p = await page('drawing'); await pen(p); let h0 = (await hNow(p)).box;
  for (const undo of ['Ctrl+Z', 'button']) {
    await drawDrag(p, LONG);
    check(`${p.tag}: no toast while the pointer is still down (${undo})`, (await p.evaluate(() => window.__said.length)) === 0);
    await p.mouse.up(); await p.waitForTimeout(200);
    await oneToast(p, 'a drag over 1 s', h0, undo);
  }
  // a second drag starts from where the first ended; the first toast, not true any more, closes at its first step
  await drawDrag(p, LONG.slice(0, 8)); await p.mouse.up(); await p.waitForTimeout(200);
  const h1 = (await hNow(p)).box; await said(p);
  await drawDrag(p, LONG.slice(0, 8));
  check(`${p.tag}: the first drag's toast is gone while a second drag moves h on`, (await toast(p)) === null, JSON.stringify(await toast(p)));
  await p.mouse.up(); await p.waitForTimeout(200);
  await oneToast(p, 'a second drag', h1, 'Ctrl+Z');
  // the editor closed with Esc in mid-drag: what was changed until then still gets its toast
  const h2 = (await hNow(p)).box; await drawDrag(p, LONG.slice(0, 10)); await p.keyboard.press('Escape'); await p.waitForTimeout(100); await p.mouse.up(); await p.waitForTimeout(200);
  await oneToast(p, 'Esc closes the editor in mid-drag', h2, 'Ctrl+Z');
  check(`${p.tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();

  p = await page('joystick'); await pen(p); h0 = (await hNow(p)).box;
  for (const undo of ['Ctrl+Z', 'button']) {
    const j = await p.locator('#dpJoy').boundingBox(), x = j.x + j.width / 2, y = j.y + j.height / 2;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y - 9); await p.waitForTimeout(1600); await p.mouse.up(); await p.waitForTimeout(200);
    await oneToast(p, 'the knob held over 1 s', h0, undo);
  }
  // up, then back down to where it began, all in one press
  {
    const j = await p.locator('#dpJoy').boundingBox(), x = j.x + j.width / 2, y = j.y + j.height / 2; let top = h0, now = h0;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y - 9); await p.waitForTimeout(700); top = (await hNow(p)).box;
    // the page itself puts the knob back in the middle at the step that lands on h0: a step can take longer than a test's own move
    await p.evaluate(h => { const e = document.getElementById('height'), J = document.getElementById('dpJoy'), r = J.getBoundingClientRect();
      e.addEventListener('change', function at() { if (+e.value !== h) return; e.removeEventListener('change', at); J.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); }); }, h0);
    await p.mouse.move(x, y + 9);
    await p.waitForFunction(h => +document.getElementById('height').value === h, h0, { timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(400); now = (await hNow(p)).box;
    await p.mouse.up(); await p.waitForTimeout(200);
    const l = await said(p), t = await toast(p);
    check(`${p.tag}: a drag that ends where it began shows no toast`, top > h0 && now === h0 && l.length === 0 && t === null, JSON.stringify({ h0, top, now, l, t }));
  }
  check(`${p.tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();

  p = await page('Truss 3D'); await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await p.waitForTimeout(800); await pen(p); h0 = (await hNow(p)).box;
  await drawDrag(p, LONG); await p.mouse.up(); await p.waitForTimeout(300);
  await oneToast(p, 'a drag over 1 s', h0, 'Ctrl+Z');
  check(`${p.tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();

  // #501 with a drag: a bridge that opens closes the drag's toast; one that opens in mid-drag is not what the drag changed
  p = await page('and Open'); await pen(p);
  await drawDrag(p, LONG); await p.mouse.up(); await p.waitForTimeout(200);
  const tO = await toast(p);
  check(`${p.tag}: the drag's toast is up before the Open`, !!tO && /Changed h/.test(tO.text), JSON.stringify(tO));
  await openH(p, 60); await said(p);
  check(`${p.tag}: a bridge opened after a drag closes its toast`, (await toast(p)) === null || !/Changed/.test((await toast(p)).text), JSON.stringify(await toast(p)));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  check(`${p.tag}: Ctrl+Z then leaves the opened bridge's h at 60`, (s => s.box === 60 && s.S === 60)(await hNow(p)), JSON.stringify(await hNow(p)));
  if (await p.evaluate(() => document.getElementById('dimPop').hidden)) await pen(p);
  await drawDrag(p, LONG.slice(0, 8)); await openH(p, 50); await p.mouse.up(); await p.waitForTimeout(200);
  const lM = await said(p);
  check(`${p.tag}: a bridge opened in mid-drag: no toast speaks about the older bridge`, lM.length === 0, JSON.stringify(lM));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  check(`${p.tag}: and Ctrl+Z leaves its h at 50`, (s => s.box === 50 && s.S === 50)(await hNow(p)), JSON.stringify(await hNow(p)));
  check(`${p.tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();

  // a touch the system takes over ends in pointercancel, with no pointerup
  p = await page('pointercancel', { hasTouch: true }); await pen(p); h0 = (await hNow(p)).box;
  await p.evaluate(() => { window.__ends = []; ['pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, ev => window.__ends.push(n), true)); });
  const cdp = await p.context().newCDPSession(p), [x, y] = await spot(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const d of LONG) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - d }] }); await p.waitForTimeout(60); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await p.waitForTimeout(200);
  check(`${p.tag}: set-up: the touch ended in pointercancel only`, (await p.evaluate(() => window.__ends.join())) === 'pointercancel', await p.evaluate(() => window.__ends.join()));
  await oneToast(p, 'a cancelled touch drag', h0, 'Ctrl+Z');
  check(`${p.tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// RMA-112 (TE-B-2160, UI-W10): a sweep range box in Inputs saves and counts on 'input', so its Undo has to send that too, not only 'change'
async function rangeUndo(url) {
  const p = await openPage(b, url, { width: 1366, height: 900 }); await waitRows(p); await p.waitForTimeout(1100);
  const at = () => p.evaluate(() => ({ box: document.getElementById('swH1').value, saved: String(__dbg.S.swVals.swH1), n: document.getElementById('sweepCount').textContent }));
  const type = async v => { await p.evaluate(() => { const e = document.getElementById('swH1'); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); }); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Tab'); await p.waitForTimeout(200); };
  await type('100'); await p.waitForTimeout(200); const a = await at(); await type('95'); const c = await at(), t = await toast(p);
  check("range: h's 'to' from 100 to 95: a new count, and a toast with Undo (UI-W10)", c.box === '95' && c.saved === '95' && c.n !== a.n && !!t && t.undo && t.text.includes('100 → 95'), JSON.stringify({ a, c, t }));
  await p.click('.te-toast [data-undo]'); await p.waitForTimeout(200); const u = await at();
  check('range: its Undo puts back the box, the saved range and the count', a.box === '100' && JSON.stringify(u) === JSON.stringify(a), JSON.stringify({ a, u }));
  await p.waitForTimeout(600); await p.reload({ waitUntil: 'load' }); await waitRows(p); const r = await at();
  check("range: after a reload h's 'to' is still 100, with the same count", JSON.stringify(r) === JSON.stringify(a), JSON.stringify({ a, r }));
  check('range: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// RMA-117 (TE-B-2182, #509, UI-W10): a sweep range is one input. A typed end names the input; one drag of the range gives one toast on release,
// with both ends, and Undo puts back both ends, the switch, the saved range and the count. A real mouse at 1366x768
async function rangeDrags(url) {
  const p = await openPage(b, url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__said = []; const T = __shell.toasts, s0 = T.show; T.show = function (m) { window.__said.push(m.text); return s0.call(this, m); }; });
  const said = () => p.evaluate(() => window.__said.splice(0));
  const at = () => p.evaluate(() => { const v = i => document.getElementById(i).value, sw = document.getElementById('swOnH').checked; return { h: v('height'), from: v('swH0'), to: v('swH1'), on: sw, saved: [__dbg.S.swVals.swH0, __dbg.S.swVals.swH1, __dbg.S.swOn.H].join(), n: document.getElementById('sweepCount').textContent }; });
  const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const undone = async (what, a, words) => {   // one toast with these words, and Ctrl+Z puts everything back
    const c = await at(), l = await said(), want = words(c);
    check(`${what}: one toast, "${want}"`, !eq(a, c) && l.length === 1 && l[0] === want, JSON.stringify({ a, c, l }));
    await p.keyboard.press('Control+z'); await p.waitForTimeout(250); const u = await at();
    check(`${what}: Ctrl+Z puts back both ends, the switch, the saved range and the count, with no new toast`, eq(u, a) && (await said()).length === 0, JSON.stringify({ a, u }));
  };
  const both = a => c => `Changed h sweep ${a.from} to ${a.to} → ${c.from} to ${c.to}`;
  const typeIn = async (id, v) => { await p.evaluate(i => { const e = document.getElementById(i); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); }, id); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Tab'); await p.waitForTimeout(200); return said(); };
  await typeIn('swH0', '12'); await typeIn('swH1', '95');   // both ends and the step hold a saved number from here on
  for (const [id, word, v] of [['swH0', 'from', '10'], ['swH1', 'to', '100'], ['swHs', 'step', '2.5']]) {
    const was = await p.evaluate(i => document.getElementById(i).value, id), l = await typeIn(id, v);
    check(`range typed in Inputs: "Changed h sweep ${word} ${was} → ${v}"`, l.length === 1 && l[0] === `Changed h sweep ${word} ${was} → ${v}`, JSON.stringify(l));
  }
  const pen = async () => { const q = await p.evaluate(() => { const g = [...document.querySelectorAll('.dimlab[data-var="height"], .d3labs [data-var="height"]')].find(e => e.getBoundingClientRect().width > 0), r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.mouse.click(q[0], q[1]); await p.waitForTimeout(1200); };
  const spot = () => p.evaluate(() => { for (let y = 520; y > 300; y -= 20) for (let x = 683; x > 480; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.closest('#drawWrap, #c3d') && !e.closest('.dimpop, .dimlab, .infobtn, .infobox, .navpad, .navcube, .mem, button')) return [x, y]; } return null; });
  const side = async to => { const [x, y] = await spot(); await p.mouse.move(x, y); await p.mouse.down(); for (const d of to) { await p.mouse.move(x + d, y); await p.waitForTimeout(60); } };
  const OUT = [10, 20, 30, 40, 50, 58];

  await pen(); await said(); let a = await at();
  await side(OUT); check('range drag on the drawing: no toast while the pointer is down', eq(await said(), []) && !eq(await at(), a));
  await p.mouse.up(); await p.waitForTimeout(200); await undone('range drag on the drawing', a, both(a));
  await side([...OUT, 40, 20, 0]); await p.mouse.up(); await p.waitForTimeout(200);
  check('range drag there and back: no toast, the range as it was', eq(await at(), a) && eq(await said(), []), JSON.stringify(await at()));
  // let go in the same frame as the last move: the drag's last step comes after the pointer is up
  { const [x, y] = await spot(), c = await p.context().newCDPSession(p), m = (type, d, buttons) => c.send('Input.dispatchMouseEvent', { type, x: x + d, y, button: 'left', buttons, clickCount: 1 });
    await m('mousePressed', 0, 1); await m('mouseMoved', 30, 1); await p.waitForTimeout(100); await Promise.all([m('mouseMoved', 60, 1), m('mouseReleased', 60, 0)]); await p.waitForTimeout(250);
    await undone('range drag let go at once', a, both(a)); }
  // from a sweep that is off (the UI Designer's words on TE-B-2182)
  await p.click('#dpSw'); await p.waitForTimeout(200); check('the sweep switched off by its checkbox keeps its words', eq(await said(), ['Changed h sweep on → off'])); const off = await at();
  await side(OUT); await p.mouse.up(); await p.waitForTimeout(200); await undone('range drag from a sweep that is off', off, c => `Changed h sweep off → ${c.from} to ${c.to}`);
  await p.click('#dpSw'); await p.waitForTimeout(200); await said();
  // a bridge that opens in mid-drag drops what was kept
  await side(OUT); await openH(p, 60); await p.mouse.up(); await p.waitForTimeout(200); const o = await at(), lo = await said();
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  check('range drag with a bridge opened in mid-drag: no change toast, and Ctrl+Z changes nothing', !lo.some(t => /^Changed/.test(t)) && o.h === '60' && eq(await at(), o), JSON.stringify({ lo, o }));

  // Truss 3D, the joystick: sideways, then up and sideways in one press
  await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await p.waitForTimeout(800);
  if (await p.evaluate(() => document.getElementById('dimPop').hidden)) await pen(); await said(); a = await at();
  const knob = async moves => { const j = await p.locator('#dpJoy').boundingBox(), x = j.x + j.width / 2, y = j.y + j.height / 2; await p.mouse.move(x, y); await p.mouse.down(); for (const [dx, dy] of moves) { await p.mouse.move(x + dx, y + dy); await p.waitForTimeout(500); } await p.mouse.up(); await p.waitForTimeout(250); };
  await knob([[9, 0]]); await undone('range by the joystick in Truss 3D', a, both(a));
  await knob([[0, -9], [9, 0]]); await undone('value and range in one press of the joystick', a, c => `Changed h ${a.h} → ${c.h} and its sweep ${a.from} to ${a.to} → ${c.from} to ${c.to}`);
  check('range drags: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// RMA-120 (TE-B-2192, #509, UI-W10): the wheel over the drawing walks the sweep's step. One roll gives one toast when it rests, and Undo puts back
// the step, the saved step and the count; turned in mid-drag, one toast and one Undo hold the step and what the drag moved. A real mouse at 1366x768
async function wheelStep(url) {
  const p = await openPage(b, url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__said = []; const T = __shell.toasts, s0 = T.show; T.show = function (m) { window.__said.push(m.text); return s0.call(this, m); }; });
  const said = () => p.evaluate(() => window.__said.splice(0)), eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const at = () => p.evaluate(() => { const v = i => document.getElementById(i).value; return { h: v('height'), from: v('swH0'), to: v('swH1'), step: v('swHs'), saved: ['swH0', 'swH1', 'swHs'].map(i => __dbg.S.swVals[i]).join(), n: document.getElementById('sweepCount').textContent }; });
  const undone = async (what, a, words) => {
    const c = await at(), l = await said(), want = words(c);
    check(`${what}: one toast, "${want}"`, c.step !== a.step && l.length === 1 && l[0] === want, JSON.stringify({ a, c, l }));
    await p.keyboard.press('Control+z'); await p.waitForTimeout(250); const u = await at(), l2 = await said();
    check(`${what}: one Ctrl+Z puts everything back, with no new toast`, eq(u, a) && l2.length === 0, JSON.stringify({ a, u, l2 }));
  };
  // both ends and the step hold a saved number from here on
  for (const [id, v] of [['swH0', '10'], ['swH1', '100'], ['swHs', '1'], ['swHs', '2']]) { await p.evaluate(i => { const e = document.getElementById(i); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); }, id); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Tab'); await p.waitForTimeout(150); }
  const tag = await p.evaluate(() => { const g = document.querySelector('.dimlab[data-var="height"]').getBoundingClientRect(); return [g.left + g.width / 2, g.top + g.height / 2]; });
  await p.mouse.click(tag[0], tag[1]); await p.waitForTimeout(1200); await said();
  const [x, y] = await p.evaluate(() => { for (let y = 520; y > 300; y -= 20) for (let x = 683; x > 480; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.closest('#drawWrap') && !e.closest('.dimpop, .dimlab, .infobtn, .infobox, .navpad, .mem, button')) return [x, y]; } return null; });
  await p.mouse.move(x, y); const a = await at(), REST = 1200, stepOnly = c => `Changed h sweep step ${a.step} → ${c.step}`;
  const notch = async (d, ms = 100) => { await p.mouse.wheel(0, d); await p.waitForTimeout(ms); };

  await notch(-100, REST); await undone('one notch of the wheel', a, stepOnly);
  await notch(-100); await notch(-100); await notch(-100, REST); await undone('three notches, one roll', a, stepOnly);
  await notch(-100, 60); const m = await at(), before = await said(); await p.keyboard.press('Control+z'); await p.waitForTimeout(REST); const k = await said();
  check('Ctrl+Z before the wheel rests: the toast comes at the key, and the step is put back', m.step !== a.step && before.length === 0 && eq(k, [stepOnly(m)]) && eq(await at(), a), JSON.stringify({ m, before, k }));
  await notch(-100, 150); const mid = await at(); await notch(100, REST); const back = await said();
  check('the wheel there and back: no toast, the step as it was', mid.step !== a.step && eq(await at(), a) && back.length === 0, JSON.stringify({ mid, back }));
  // in mid-drag: sideways (the range), up (the value), and sideways there and back
  const drag = async (moves, end = 0) => { await p.mouse.move(x, y); await p.mouse.down(); for (const [dx, dy] of moves) { await p.mouse.move(x + dx, y + dy); await p.waitForTimeout(80); } await notch(-100, end || 700); };
  await drag([[20, 0], [40, 0]]); const early = await said(); await p.mouse.up(); await p.waitForTimeout(300);
  check('the wheel in mid-drag: no toast while the pointer is down', early.length === 0, JSON.stringify(early));
  await undone('the wheel in mid-drag, the range', a, c => `Changed h sweep ${a.from} to ${a.to} → ${c.from} to ${c.to}, step ${a.step} → ${c.step}`);
  await drag([[20, 0], [40, 0]], 50); await p.mouse.up(); await p.waitForTimeout(REST);
  await undone('let go before the wheel rests', a, c => `Changed h sweep ${a.from} to ${a.to} → ${c.from} to ${c.to}, step ${a.step} → ${c.step}`);
  await drag([[0, -20], [0, -40]]); await p.mouse.up(); await p.waitForTimeout(300);
  await undone('the wheel in mid-drag, the value', a, c => `Changed h ${a.h} → ${c.h} and its sweep step ${a.step} → ${c.step}`);
  await drag([[20, 0], [40, 0], [20, 0], [0, 0]]); await p.mouse.up(); await p.waitForTimeout(300); await undone('the wheel in a drag there and back', a, stepOnly);
  // a bridge that opens in mid-roll drops what was kept
  await notch(-100, 50); await openH(p, 60); await p.waitForTimeout(REST); const o = await at(), lo = await said();
  await p.keyboard.press('Control+z'); await p.waitForTimeout(250);
  check('a bridge opened in mid-roll: no change toast, and Ctrl+Z changes nothing', !lo.some(t => /^Changed/.test(t)) && o.h === '60' && eq(await at(), o), JSON.stringify({ lo, o }));
  check('the wheel: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// #908 (UIE-33, WCAG 4.1.3): with no words #toast stays rendered, so a screen reader knows the status line before its first words come, and
// nothing of it shows: a 0 x 0 box, no shadow. With words it is seen. Every built-in theme, light and dark, and the classic page
async function emptyToast() {
  const look = p => p.evaluate(() => { const t = document.getElementById('toast'), was = t.textContent;
    const at = w => { t.textContent = w; const r = t.getBoundingClientRect(), c = getComputedStyle(t); return { display: c.display, vis: c.visibility, op: +c.opacity, shadow: c.boxShadow, w: Math.round(r.width), h: Math.round(r.height), pad: c.paddingLeft }; };
    const out = { none: at(''), words: at('Copied the table as CSV.') }; t.textContent = was; return out; });
  const both = async (p, tag) => { for (const colorScheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme }); const { none: n, words: w } = await look(p);
    check(`${tag}, ${colorScheme}: with no words #toast is rendered and nothing of it shows (#908)`, n.display !== 'none' && n.vis === 'visible' && n.w === 0 && n.h === 0 && n.shadow === 'none', JSON.stringify(n));
    check(`${tag}, ${colorScheme}: with words #toast is seen`, w.display !== 'none' && w.vis === 'visible' && w.op === 1 && w.w > 100 && w.h > 20 && w.pad === '16px', JSON.stringify(w)); } };
  const p = await openPage(b, srv.url, { width: 1366, height: 900 }); await p.waitForFunction(() => window.__shell && window.__shell.applyTheme, null, { timeout: 15000 });
  await p.evaluate(() => { __shell.state.unlocks = { firstSweepAt: null, usedMs: 21 * 60000, lastTickMs: null }; });   // OG is locked on a new page
  const ids = await p.evaluate(() => __shell.themes.map(t => t.id)); check('#908: OG and the other built-in themes are there', ids.includes('og') && ids.length > 4, ids.join());
  for (const id of ids) { const on = await p.evaluate(t => { __shell.applyTheme(t); return document.getElementById('stage').dataset.theme; }, id); check(`#908: ${id} is applied`, id === on, on); await both(p, id); }
  check('#908: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
  const c = await openPage(b, srv.url + '?layout=classic', { width: 1366, height: 900 }); check('#908: the classic page has no window layout', await c.evaluate(() => !document.querySelector('#shellNav'))); await both(c, 'classic page'); await c.close();
}
// #914 (UIE-34, WCAG 4.1.3): the Undo message's box is in the page from the start and stays between messages: a status in the accessibility tree
// with no words, 0 x 0, no key in the Tab order, no bigger page, and Ctrl+Z does nothing new. With a message it is seen
async function emptyUndo(size, colorScheme) {
  const tag = `#914, ${size.width}, ${colorScheme}`, p = await openPage(b, srv.url, size); await p.emulateMedia({ colorScheme }); await p.waitForFunction(() => window.__shell && window.__shell.toasts, null, { timeout: 15000 });
  const cdp = await p.context().newCDPSession(p); await cdp.send('Accessibility.enable'); await cdp.send('DOM.enable');
  const ax = async () => { const { root } = await cdp.send('DOM.getDocument'), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#stage > .te-toast' }); if (!nodeId) return 'no box';
    const n = (await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false })).nodes[0]; return !n || n.ignored ? 'not in the tree' : n.role.value; };
  const look = () => p.evaluate(() => { const t = document.querySelector('#stage > .te-toast'); if (!t) return null; const r = t.getBoundingClientRect(), c = getComputedStyle(t), d = document.documentElement;
    return { n: document.querySelectorAll('.te-toast').length, hidden: t.hidden, text: t.textContent, keys: t.querySelectorAll('button, a, input, [tabindex]').length, w: r.width, h: r.height, op: +c.opacity, shadow: c.boxShadow, press: c.pointerEvents, pad: c.paddingLeft, wide: d.scrollWidth > innerWidth }; });
  const quiet = async when => { const role = await ax(), l = await look();
    check(`${tag}: ${when} the box is a status in the accessibility tree, with no words`, role === 'status' && !!l && l.n === 1 && l.hidden && l.text === '' && l.keys === 0, JSON.stringify({ role, l }));
    check(`${tag}: ${when} nothing of it shows or takes a press`, !!l && l.w === 0 && l.h === 0 && l.op === 0 && l.shadow === 'none' && l.press === 'none' && !l.wide, JSON.stringify(l)); };
  await quiet('from page load'); await waitRows(p);
  const start = await p.evaluate(() => __dbg.S.height); await person(p);
  await p.evaluate(h => { const e = document.getElementById('height'); e.value = h; e.dispatchEvent(new Event('change', { bubbles: true })); }, start + 5); await p.waitForTimeout(150); const l = await look(), role = await ax();
  check(`${tag}: with a message it is seen, with its Undo`, role === 'status' && l && !l.hidden && /^Changed /.test(l.text) && l.keys === 1 && l.op === 1 && l.press === 'auto' && l.pad === '12px' && l.w > 100 && l.h > 20, JSON.stringify({ role, l }));
  await p.evaluate(() => __shell.toasts.hide()); await quiet('after a message');
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Control+z'); await p.waitForTimeout(150);
  const h = await p.evaluate(() => __dbg.S.height); check(`${tag}: with no message Ctrl+Z changes nothing`, h === start + 5 && (await look()).hidden, String(h));
  check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// #980 (UIE-40, UI-W10, WCAG 4.1.3): an Undo is spoken once, in a live region nobody sees, with the input's whole name and its old value; when it puts
// back more than one thing it says them all. Every live region but the toast's own box is watched
async function undoSaid(url) {
  const p = await openPage(b, url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__heard = []; const note = e => { const l = e && e.closest('[role="status"], [role="alert"], [aria-live]'); if (l && !l.closest('.te-toast') && l.textContent.trim()) window.__heard.push(l.textContent.trim()); };
    new MutationObserver(ms => ms.forEach(m => note(m.target.nodeType === 1 ? m.target : m.target.parentElement))).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  const heard = () => p.evaluate(() => window.__heard.splice(0).filter(t => /Undone/.test(t))), eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const val = id => p.evaluate(i => document.getElementById(i).value, id), region = () => p.evaluate(() => { const l = document.getElementById('undoLive'); return l ? l.textContent : 'no region'; });
  const focus = id => p.evaluate(i => { const e = document.getElementById(i); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); }, id);
  const type = async (id, v, key = 'Tab') => { await focus(id); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press(key); await p.waitForTimeout(200); };
  const click = () => p.click('.te-toast [data-undo]', { timeout: 3000 }), ctrlZ = () => p.keyboard.press('Control+z');
  const undo = async (what, how, want) => { const before = await heard(); await how(); await p.waitForTimeout(250); const l = await heard(); check(`#980, ${what}: said once, "${want}"`, before.length === 0 && eq(l, [want]), JSON.stringify({ before, l })); };

  const r = await p.evaluate(() => { const l = document.getElementById('undoLive'); if (!l) return null; const q = l.getBoundingClientRect(), c = getComputedStyle(l); return { role: l.getAttribute('role'), text: l.textContent, w: q.width, h: q.height, shown: c.display !== 'none' && c.visibility === 'visible', clip: c.clipPath }; });
  check('#980: the region is there before any Undo, a status with no words that nobody sees', !!r && r.role === 'status' && r.text === '' && r.w <= 1 && r.h <= 1 && r.shown && r.clip === 'inset(50%)', JSON.stringify(r));
  const h = await val('height');
  await type('height', String(+h + 10)); await undo('h by a click on Undo', click, `Undone: h is ${h} again`);
  await type('height', String(+h + 10), 'Enter'); await undo('h by Ctrl+Z in its box', ctrlZ, `Undone: h is ${h} again`);
  check('#980: focus stays in the box', await p.evaluate(() => document.activeElement.id) === 'height');
  await type('height', String(+h + 5)); check('#980: the next change clears the words at once', await region() === '', await region());
  await click(); await p.waitForTimeout(100); const on = await region(); await openH(p, 60); const off = await region();
  check('#980: a bridge that opens clears them at once', /^Undone: h /.test(on) && off === '', JSON.stringify({ on, off }));
  await type('braceDepth', '20'); await type('braceDepth', '25'); await heard(); await undo('a name the toast cuts is said whole', click, 'Undone: Brace depth below the top is 20 again');
  await p.waitForTimeout(4200); check('#980: the words are gone after about 4 s', await region() === '', await region());

  const fam = await p.evaluate(() => { const g = [...document.querySelectorAll('#bottom button[data-v]')], on = g.find(x => x.getAttribute('aria-pressed') === 'true'); for (let d = on.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; g.find(x => x !== on).dataset.pick = '1'; return on.textContent.trim(); });
  await p.click('#bottom [data-pick]'); await p.waitForTimeout(300); await undo('a picker', click, `Undone: Bottom chord is ${fam} again`);
  await focus('crossTies'); const tie = await p.evaluate(() => document.getElementById('crossTies').checked ? 'on' : 'off'); await p.keyboard.press('Space'); await p.waitForTimeout(200); await undo('a switch', click, `Undone: Count deck cross-ties in wood and mass is ${tie} again`);
  for (const [id, v] of [['swH0', '10'], ['swH1', '100'], ['swHs', '1'], ['swHs', '2']]) await type(id, v);
  await undo("a range's step", click, 'Undone: h sweep step is 1 again'); await type('swHs', '2');
  await type('swH1', '95'); await undo("a range's end", click, 'Undone: h sweep to is 100 again');
  const tag = await p.evaluate(() => { const g = document.querySelector('.dimlab[data-var="height"]').getBoundingClientRect(); return [g.left + g.width / 2, g.top + g.height / 2]; });
  await p.mouse.click(tag[0], tag[1]); await p.waitForTimeout(1200); await heard();
  const [x, y] = await p.evaluate(() => { for (let y = 520; y > 300; y -= 20) for (let x = 683; x > 480; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.closest('#drawWrap') && !e.closest('.dimpop, .dimlab, .infobtn, .infobox, .navpad, .mem, button')) return [x, y]; } return null; });
  const drag = async (moves, wheel) => { await p.mouse.move(x, y); await p.mouse.down(); for (const [dx, dy] of moves) { await p.mouse.move(x + dx, y + dy); await p.waitForTimeout(80); } if (wheel) { await p.mouse.wheel(0, -100); await p.waitForTimeout(700); } await p.mouse.up(); await p.waitForTimeout(300); };
  await drag([[20, 0], [40, 0]]); await undo('a dragged range', ctrlZ, 'Undone: h sweep is 10 to 100 again');
  await drag([[20, 0], [40, 0]], true); await undo('a range and its step', ctrlZ, 'Undone: h sweep is 10 to 100 again, and its step 2');
  await drag([[0, -20], [0, -40]], true); await undo('a value and its sweep step', ctrlZ, 'Undone: h is 60 again, and its sweep step 2');
  const j = await p.locator('#dpJoy').boundingBox(), jx = j.x + j.width / 2, jy = j.y + j.height / 2;
  await p.mouse.move(jx, jy); await p.mouse.down(); for (const [dx, dy] of [[0, -9], [9, 0]]) { await p.mouse.move(jx + dx, jy + dy); await p.waitForTimeout(500); } await p.mouse.up(); await p.waitForTimeout(250);
  await undo('a value and its range', ctrlZ, 'Undone: h is 60 again, and its sweep 10 to 100');
  await p.click('#dpSw'); await p.waitForTimeout(200); await drag([[20, 0], [40, 0]]); await undo('a range that was off', ctrlZ, 'Undone: h sweep is off again');
  check('#980: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// UIE-41 (#980, UI-W10): the toast and the spoken Undo name the input they mean: a box of a sweep that has no input of its own is named by its sweep, and
// a drop-down list by its label and its choices
async function undoNames(url) {
  const p = await openPage(b, url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
  const focus = id => p.evaluate(i => { const e = document.getElementById(i); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); return document.activeElement === e; }, id);
  const told = async (what, id, toastWords, undoWords, back) => { const t = await toast(p), at = () => p.evaluate(i => document.getElementById(i).value, id);
    check(`UIE-41, ${what}: "${toastWords}"`, !!t && t.undo && t.text.startsWith(toastWords + 'Undo'), JSON.stringify(t));
    await p.click('.te-toast [data-undo]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(200);
    const said = await p.evaluate(() => document.getElementById('undoLive').textContent), v = await at(); check(`UIE-41, ${what}: "${undoWords}"`, said === undoWords && v === back, JSON.stringify({ said, v })); };
  for (const [sw, id, was, now, name, cut = name] of [['swOnM', 'swM0', '1.5', '1.6', 'total book mass sweep from'], ['swOnX', 'swX1', '160', '150', 'load position sweep to'],
    ['swOnK', 'swKs', '1', '2', 'sticks per member type sweep step'], ['swOnF', 'swF0', '1', '2', 'sticks in each focused member sweep from', 'sticks in each focused memb… sweep from']]) {
    await focus(sw); if (!await p.evaluate(i => document.getElementById(i).checked, sw)) await p.keyboard.press('Space'); await p.waitForTimeout(200);
    const there = await focus(id); await p.keyboard.press('Control+a'); await p.keyboard.type(now); await p.keyboard.press('Tab'); await p.waitForTimeout(200);
    check(`UIE-41, ${id}: typed in its own box`, there, String(there)); await told(id, id, `Changed ${cut} ${was} → ${now}`, `Undone: ${name} is ${was} again`, was);
  }
  const there = await focus('impDir'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200); check('UIE-41, the bow direction list: chosen by key', there, String(there));
  await told('the bow direction list', 'impDir', 'Changed bow direction bow out → bow in', 'Undone: bow direction is bow out again', '1');
  check('UIE-41: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// UIE-43 (#980, UI-W10): a sweep's own switch names the sweep, and the Undos of the Members tab and of 'Loaded design' are spoken too, each once
async function undoWords(url) {
  const p = await openPage(b, url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__said = []; const l = document.getElementById('undoLive'); new MutationObserver(() => { if (l.textContent) window.__said.push(l.textContent); }).observe(l, { childList: true, characterData: true, subtree: true }); });
  const at = () => p.evaluate(() => JSON.stringify([__dbg.S.sticks || {}, __dbg.S.focus || [], +__dbg.S.height, +__dbg.S.panels, document.getElementById('swOnH').checked]));
  const step = async (what, act, toastWords, undoWords) => { const was = await at(); await act(); await p.waitForTimeout(400); const t = await toast(p), mid = await at(); await p.evaluate(() => { window.__said = []; });
    await p.click('.te-toast [data-undo]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); const said = await p.evaluate(() => window.__said), now = await at();
    check(`UIE-43, ${what}: "${undoWords}", said once`, !!t && t.text.startsWith(toastWords) && mid !== was && now === was && said.length === 1 && said[0] === undoWords, JSON.stringify({ t: t && t.text, said, back: now === was })); };
  await step("h's sweep switch", async () => { await p.evaluate(() => { const e = document.getElementById('swOnH'); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); }); await p.keyboard.press('Space'); }, 'Changed h sweep on → offUndo', 'Undone: h sweep is on again');
  await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(500); await p.click('#trackTabs [data-t="mem"]'); await p.waitForTimeout(500);
  const k = await p.evaluate(() => document.querySelector('#memTbl tbody tr[data-key]').dataset.key), press = act => p.click(`#memTbl tbody tr[data-key="${k}"] [data-act="${act}"]`);
  await step('one stick more', () => press('mem-more'), `Member ${k}: 1 → 2 sticksUndo`, `Undone: member ${k} has 1 stick again`);
  await step('into the focus list', () => press('mem-focus'), `Member ${k}: in the sweep's focus list`, `Undone: member ${k} is out of the sweep's focus list again`);
  await press('mem-focus'); await p.waitForTimeout(300);
  await step('out of the focus list', () => press('mem-focus'), `Member ${k}: out of the sweep's focus list`, `Undone: member ${k} is in the sweep's focus list again`);
  for (let i = 0; i < 3; i++) { await press('mem-more'); await p.waitForTimeout(300); }
  await step('a bundle', () => press('mem-bundle'), `Member ${k}: 4 sticks, 2×2`, `Undone: member ${k} has 4 sticks, row again`);
  await step('all members to 1 stick', () => p.click('#memPanel [data-act="mem-reset"]'), 'All members set to 1 stick', 'Undone: every member has its earlier sticks again');
  await step('a loaded design', () => p.evaluate(() => TrussPreview.load(__dbg.rows.find(r => Math.abs(r.height - __dbg.S.height) > 1), 'chart')), 'Loaded design', 'Undone: your bridge from before is back');
  check('UIE-43: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
// UIE-44 (#501, UI-W10): the Members tab's toast closes as a preset lands, so its Undo can't put the older bridge's sticks and focus list on the new one
async function memLanded(url) {
  const p = await openPage(b, url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
  await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(500); await p.click('#trackTabs [data-t="mem"]'); await p.waitForTimeout(500);
  const lists = () => p.evaluate(() => JSON.stringify([__dbg.S.sticks || {}, __dbg.S.focus || []]));
  const preset = async () => { await p.evaluate(() => { const e = document.getElementById('presetSel'); e.value = e.options[1].value; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400); };
  const change = async second => { const k = await p.evaluate(() => document.querySelector('#memTbl tbody tr[data-key]').dataset.key);
    for (const act of ['mem-more', second]) { await p.click(`#memTbl tbody tr[data-key="${k}"] [data-act="${act}"]`); await p.waitForTimeout(300); } return toast(p); };
  for (const [how, second, undo] of [['a click', 'mem-more', () => p.click('.te-toast [data-undo]', { timeout: 1000 }).catch(() => {})], ['Ctrl+Z', 'mem-focus', () => p.keyboard.press('Control+z')]]) {
    const before = await change(second), mid = await lists(); await preset(); const after = await toast(p), own = await lists(); await undo(); await p.waitForTimeout(300); const now = await lists();
    check(`UIE-44, ${how}: the Members tab's toast is gone once a preset opens`, !!before && before.undo && before.text.startsWith('Member ') && after === null, JSON.stringify({ before, after }));
    check(`UIE-44, ${how}: the preset keeps its own sticks and focus list`, own !== mid && now === own, JSON.stringify({ mid, own, now }));
  }
  const was = await change('mem-more'); await p.evaluate(t => __shell.toasts.show({ text: t }), was ? was.text.replace(/Undo.*/, '') : 'none'); await preset(); const kept = await toast(p);
  check('UIE-44: a toast shown since, even with the same words, stays', !!was && !!kept && was.text.startsWith(kept.text), JSON.stringify({ was, kept }));
  check('UIE-44: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
}
try {
  for (const size of [{ width: 1366, height: 900 }, { width: 1024, height: 768 }, { width: 683, height: 450 }, { width: 512, height: 384 }, { width: 390, height: 844 }])
    for (const theme of ['wireframe', 'notebook-calc']) await starterToast(size, theme);
  const p = await openPage(b, srv.url, { width: 1366, height: 900 }); await freshLoad(p); await run(p, '1366');
  for (const t of ['wireframe', 'notebook-calc', 'notebook-calc-calc', 'blueprint']) await ringCheck(p, t);
  await p.close();
  const q = await openPage(b, srv.url, { width: 390, height: 844 }); await run(q, '390'); await q.close();
  const q2 = await openPage(b, srv.url, { width: 512, height: 384 }); await run(q2, '512'); await q2.close();
  const o = await openPage(b, srv.url, { width: 1366, height: 900 }); await afterOpen(o, '1366'); await o.close();
  for (const kind of ['click', 'key']) for (const ms of [150, 300]) await loadGesture(srv.url, kind, ms);
  await rma78(srv.url);
  await rma79(srv.url);
  await drags(srv.url);
  await rangeUndo(srv.url);
  await rangeDrags(srv.url);
  await wheelStep(srv.url);
  await undoSaid(srv.url);
  await undoNames(srv.url);
  await undoWords(srv.url);
  await memLanded(srv.url);
  await emptyToast();
  await emptyUndo({ width: 1366, height: 768 }, 'light'); await emptyUndo({ width: 390, height: 844 }, 'dark');
} finally { await b.close(); srv.close(); }
const fails = check.results.filter(x => !x.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} Undo-toast checks passed`);
process.exit(fails.length ? 1 : 0);
