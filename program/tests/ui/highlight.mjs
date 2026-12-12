// UI-A23 (BPD-42, #673, TE-B-1493; Brian's bug TE-B-1417): only content can be highlighted, and a highlight clears without doing
// anything. TE's own words (window titles, keys, labels) and the picture never start a highlight; a drag in a copyable block (the
// results card's full view, the Members table) highlights there only and never spills out; Esc clears it and leaves focus where it
// was; one click on empty drawing clears it and does nothing else (the picked member stays lit, the zoomed view stays); a
// double-click on the drawing is still Home (UI-V9); screen readers get the same names as without the rule. BPD-43 (TE-B-1509): a
// lost press (pointercancel, the window losing focus) or a key lets the clear-click go, a keyboard or scripted click is never eaten,
// and a table's empty-row message can't be highlighted.
// Run: python3 build.py && node tests/ui/highlight.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const check = checker('highlight: ');
const srv = await serve(undefined, { shell: true });
const b = await browser();
const p = await openPage(b, srv.url, { width: 1366, height: 768 });
await p.waitForTimeout(600);

const sel = () => p.evaluate(() => String(getSelection()));
const clear = () => p.evaluate(() => getSelection().removeAllRanges());
const rectOf = q => p.evaluate(q => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, q);
const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(80); };
// a point on the drawing with nothing under it: inside #drawWrap, not on a member, label or control, and not under a window
// (deep: start a third of the way down, away from the top bar's keys; BPD-45, QA's MUST on #706)
const emptyDrawing = (deep = false) => p.evaluate(deep => {
  const w = document.getElementById('drawWrap').getBoundingClientRect();
  for (let y = deep ? w.top + Math.max(20, w.height / 3) : w.top + 20; y < w.bottom - 20; y += 9) for (let x = w.left + 20; x < w.right - 20; x += 9) {
    const e = document.elementFromPoint(x, y);
    if (e && e.closest('#drawWrap') && !e.closest('.mem, .dimlab, .navpad, .navcube, .infobtn, .infobox, .dimpop, button, a, input, label, text, circle')) return { x, y };
  }
  return null;
}, deep);
// is (x, y) still empty drawing right now? (the same test as emptyDrawing, at one point)
const stillEmpty = q => p.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y);
  return !!(e && e.closest('#drawWrap') && !e.closest('.mem, .dimlab, .navpad, .navcube, .infobtn, .infobox, .dimpop, button, a, input, label, text, circle')); }, q);
const viewBox = () => p.evaluate(() => document.getElementById('draw').getAttribute('viewBox'));

// 1. the app's own words and the picture: a drag selects nothing
await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(300);
const title = await rectOf('#win-inputs .s-ph, #win-inputs h2, #win-inputs [data-part="title"]');
if (title) { await clear(); await drag(title.l + 4, title.t + title.h / 2, title.r - 4, title.t + title.h / 2); }
check('a drag across a window title selects nothing', !!title && (await sel()) === '', JSON.stringify({ title, sel: await sel() }));
const key = await p.evaluate(() => { const k = [...document.querySelectorAll('#stage .btn')].find(e => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10 && e.textContent.trim().length > 3 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; });
  if (!k) return null; const r = k.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height, text: k.textContent.trim() }; });
if (key) { await clear(); await drag(key.l + 2, key.t + key.h / 2, key.r - 2, key.t + key.h / 2); }
check('a drag across a key label selects nothing', !!key && (await sel()) === '', JSON.stringify({ key, sel: await sel() }));
const pt = await emptyDrawing();
const dw = await rectOf('#drawWrap');
if (pt) { await clear(); await p.mouse.move(dw.l + 30, pt.y); await p.mouse.down({ button: 'left' }); await p.mouse.move(dw.r - 30, pt.y + 40, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(80); }
check('a drag across the drawing selects nothing', !!pt && (await sel()) === '', await sel());
// the window layout's own words are user-select:none; text boxes are not
const css = await p.evaluate(() => ({ body: getComputedStyle(document.body).userSelect, tabTitle: getComputedStyle(document.querySelector('#stage .s-pan') || document.body).userSelect,
  name: document.getElementById('name') ? getComputedStyle(document.getElementById('name')).userSelect : 'none' }));
check('the layout starts unselectable; a text box stays selectable', css.body === 'none' && css.tabTitle === 'none' && css.name !== 'none', JSON.stringify(css));

// 2. copyable blocks: the Members table highlights inside itself only
await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(500);
await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await p.waitForTimeout(500);
const cells = await p.evaluate(() => { const td = [...document.querySelectorAll('#memTbl tbody td')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 20 && e.textContent.trim() && !e.querySelector('button') && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('td') === e; });
  return td.slice(0, 3).map(e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, text: e.textContent.trim() }; }); });
let inMem = null, spill = null;
if (cells.length >= 2) {
  await clear(); await drag(cells[0].l + 2, (cells[0].t + cells[0].b) / 2, cells[1].r - 2, (cells[1].t + cells[1].b) / 2);
  inMem = await p.evaluate(() => { const g = getSelection(), t = document.getElementById('memTbl'); return { s: String(g), in: !!t && t.contains(g.anchorNode) && t.contains(g.focusNode) }; });
  // from a cell up to the top bar: the far end stays in the table
  await clear(); await drag(cells[1].r - 2, (cells[1].t + cells[1].b) / 2, 300, 12);
  spill = await p.evaluate(() => { const g = getSelection(), t = document.getElementById('memTbl'); return { s: String(g).slice(0, 80), in: !!t && t.contains(g.anchorNode) && t.contains(g.focusNode) }; });
}
check('a drag in the Members table selects text there', !!inMem && inMem.s.trim().length > 0 && inMem.in, JSON.stringify({ cells, inMem }));
check('a drag that leaves the table stays inside it', !!spill && spill.s.trim().length > 0 && spill.in, JSON.stringify(spill));

// 3. Esc clears it; the Tab focus stays where it was
const focusBefore = await p.evaluate(() => { const t = document.querySelector('#trackTabs [data-t="mem"]'); t.focus(); return document.activeElement === t; });
if (cells.length >= 2) { await clear(); await drag(cells[0].l + 2, (cells[0].t + cells[0].b) / 2, cells[1].r - 2, (cells[1].t + cells[1].b) / 2); }
await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').focus());
const hadSel = (await sel()).length > 0;
await p.keyboard.press('Escape'); await p.waitForTimeout(80);
const after = await p.evaluate(() => ({ s: String(getSelection()), focus: document.activeElement === document.querySelector('#trackTabs [data-t="mem"]') }));
check('Esc clears the highlight and focus stays put', focusBefore && hadSel && after.s === '' && after.focus, JSON.stringify({ focusBefore, hadSel, after }));

// 4. one click on empty drawing: clears the highlight and does nothing else (the picked member stays lit, the zoomed view stays)
const picked = await p.evaluate(() => { const r = document.querySelector('#memTbl tbody tr[data-key]'); if (!r) return null; (r.querySelector('td') || r).click(); return r.dataset.key; });
await p.waitForTimeout(200);
await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(400);
const pt2 = await emptyDrawing();
const lit = () => p.evaluate(k => { const r = document.querySelector(`#memTbl tbody tr[data-key="${k}"]`); return r ? r.getAttribute('aria-selected') : null; }, picked);
let clickRes = null;
if (pt2) {
  await p.mouse.move(pt2.x, pt2.y); await p.mouse.wheel(0, -300); await p.waitForTimeout(250);   // zoom in: a plain click on empty drawing would go Home
  const vb0 = await viewBox(), lit0 = await lit();
  // a highlight in the results card's full view (a copyable block), made by script so the drawing stays where it is
  await p.evaluate(() => __shell.setState('results', 'W')); await p.waitForTimeout(250);
  const made = await p.evaluate(() => { const e = document.getElementById('stats') || document.getElementById('msgs'); if (!e || !e.textContent.trim()) return false; const r = document.createRange(); r.selectNodeContents(e); getSelection().removeAllRanges(); getSelection().addRange(r); return String(getSelection()).length > 0; });
  const pt3 = await emptyDrawing();
  await p.mouse.click(pt3.x, pt3.y); await p.waitForTimeout(300);
  clickRes = { made, vb0, vb1: await viewBox(), lit0, lit1: await lit(), s: await sel() };
}
check('a click on empty drawing clears the highlight', !!clickRes && clickRes.made && clickRes.s === '', JSON.stringify(clickRes));
check('... and does nothing else: the view stays zoomed and the picked member stays lit', !!clickRes && clickRes.vb0 === clickRes.vb1 && clickRes.lit0 === 'true' && clickRes.lit1 === 'true' && picked != null, JSON.stringify({ picked, ...clickRes }));
// the next plain click is a normal click again
if (pt2) { const pt4 = await emptyDrawing(); await p.mouse.dblclick(pt4.x, pt4.y); await p.waitForTimeout(300); }
const vbHome = await viewBox();
check('a double-click on the drawing is still Home (UI-V9), never a word highlight', !!clickRes && vbHome !== clickRes.vb1 && (await sel()) === '', JSON.stringify({ zoomed: clickRes && clickRes.vb1, home: vbHome }));

// 6. BPD-43 (TE-B-1509): the clear-click lets go of a lost press and only eats real pointer events; a table's empty line is off
await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(400);
await p.evaluate(() => {   // a key the test can count, and a counter that sees every click the clear-click didn't eat
  const k = document.createElement('button'); k.type = 'button'; k.id = 't43key'; k.textContent = 'count';
  k.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999'; window.__t43 = 0; window.__t43clicks = 0;
  k.addEventListener('click', () => { window.__t43++; }); document.body.appendChild(k);
  window.addEventListener('click', () => { window.__t43clicks++; }, true);   // added after the app's, so an eaten click never gets here
  window.addEventListener('pointerdown', ev => { const t = ev.target;   // what the last press landed on, so a failed arm says why
    window.__t43on = t ? t.tagName + (t.id ? '#' + t.id : '') + (typeof t.className === 'string' && t.className ? '.' + t.className.trim().split(/\s+/).join('.') : '') : null; }, true);
});
let armOn = null;   // what arm()'s press landed on
const t43 = () => p.evaluate(() => ({ key: window.__t43, clicks: window.__t43clicks }));
const arm = async () => {   // a highlight in the results card, then a press (not yet let go) on empty drawing
  const made = await p.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur();
    const e = document.getElementById('stats') || document.getElementById('msgs'); if (!e || !e.textContent.trim()) return false;
    const r = document.createRange(); r.selectNodeContents(e); getSelection().removeAllRanges(); getSelection().addRange(r); return String(getSelection()).length > 0; });
  if (!made) return false;
  // pick a point well inside the drawing, and check again just before pressing that nothing has been drawn over it since
  // (QA's MUST on #706: under load the press landed on #navLast or a status pill, and UI-A23 rightly never armed)
  let q = null;
  for (let i = 0; i < 5 && !q; i++) { const c = await emptyDrawing(true); if (c) await p.mouse.move(c.x, c.y);
    if (c && await stillEmpty(c)) q = c; else await p.waitForTimeout(100); }
  armOn = null; if (!q) return false;
  await p.evaluate(() => { window.__t43on = null; }); await p.mouse.down();
  // UI-A23 eats an armed press before the recorder sees it, so nothing recorded means the app took it
  armOn = (await p.evaluate(() => window.__t43on)) || 'eaten by UI-A23';
  // the press cleared the highlight: it is armed. Wait for that state instead of reading it after a fixed pause, so a slow
  // runner can't read it too early (BPD-45, TE-B-1603: alpha.13's deploy attempt 1 read armed:false); false only on time-out.
  return p.waitForFunction(() => String(getSelection()) === '', null, { timeout: 4000 }).then(() => true, () => false);
};
// (a) the plain case still works: the release's click is eaten once, and the next click acts
let a0 = await t43(), armed = await arm(); await p.mouse.up(); await p.waitForTimeout(80); let a1 = await t43();
await p.click('#t43key'); await p.waitForTimeout(80); let a2 = await t43();
check('BPD-43: a press on empty drawing still eats only that one click; the next click acts', armed && a1.clicks === a0.clicks && a2.key === a1.key + 1, JSON.stringify({ armed, a0, a1, a2, on: armOn }));
// (b) the press is lost (pointercancel): nothing is eaten afterwards, and a scripted click acts
a0 = await t43(); armed = await arm();
await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, isPrimary: true })));
await p.mouse.up(); await p.waitForTimeout(80); a1 = await t43();
await p.evaluate(() => document.getElementById('t43key').click()); await p.waitForTimeout(80); a2 = await t43();
check('BPD-43: after pointercancel the next click is not eaten, and button.click() still acts', armed && a1.clicks === a0.clicks + 1 && a2.key === a1.key + 1, JSON.stringify({ armed, a0, a1, a2, on: armOn }));
// (c) the window loses focus mid-press (switching apps): disarmed too
a0 = await t43(); armed = await arm();
await p.evaluate(() => window.dispatchEvent(new Event('blur')));
await p.mouse.up(); await p.waitForTimeout(80); a1 = await t43();
check('BPD-43: after the window loses focus the next click is not eaten', armed && a1.clicks === a0.clicks + 1, JSON.stringify({ armed, a0, a1, on: armOn }));
// (d) armed, then Enter on a focused key: the key acts (and the key disarms the press)
a0 = await t43(); armed = await arm();
await p.evaluate(() => document.getElementById('t43key').focus()); await p.keyboard.press('Enter'); await p.waitForTimeout(80); a1 = await t43();
await p.mouse.up(); await p.waitForTimeout(80); a2 = await t43();
check('BPD-43: armed, Enter on a focused key still acts; no later click is eaten', armed && a1.key === a0.key + 1 && a2.clicks === a1.clicks + 1, JSON.stringify({ armed, a0, a1, a2, on: armOn }));
// (e) an empty table's 'nothing here yet' line: a drag over it selects nothing; a filled table's cell stays copyable
await p.evaluate(() => {
  const P = window.TrussPieces, box = document.createElement('div'); box.id = 't43box';
  box.style.cssText = 'position:fixed;left:220px;top:220px;width:420px;z-index:99999;background:#fff;padding:8px';
  box.innerHTML = P.tableHTML({ id: 't43empty', columns: [{ key: 'a', label: 'Member' }, { key: 'b', label: 'Force' }], rows: [] })
    + P.tableHTML({ id: 't43full', columns: [{ key: 'a', label: 'Member' }, { key: 'b', label: 'Force' }], rows: [{ key: 'm1', cells: { a: 'Bottom chord one', b: '12.5 N' } }] });
  (document.getElementById('stage') || document.body).appendChild(box);
});
await p.waitForTimeout(100);
const emptyTd = await rectOf('#t43empty tr.empty td'), fullTd = await rectOf('#t43full tbody td');
if (emptyTd) { await clear(); await drag(emptyTd.l + 2, emptyTd.t + emptyTd.h / 2, emptyTd.r - 2, emptyTd.t + emptyTd.h / 2); }
const emptySel = await sel();
if (fullTd) { await clear(); await drag(fullTd.l + 2, fullTd.t + fullTd.h / 2, fullTd.r - 2, fullTd.t + fullTd.h / 2); }
const fullSel = await sel();
const us = await p.evaluate(() => ({ empty: getComputedStyle(document.querySelector('#t43empty tr.empty td')).userSelect, full: getComputedStyle(document.querySelector('#t43full tbody td')).userSelect }));
check("BPD-43: a drag over an empty table's message selects nothing", !!emptyTd && emptySel === '' && us.empty === 'none', JSON.stringify({ emptySel, us }));
check('BPD-43: ... while a filled table cell still highlights', !!fullTd && fullSel.trim().length > 0 && us.full !== 'none', JSON.stringify({ fullSel, us }));
await clear(); await p.evaluate(() => { document.getElementById('t43box').remove(); document.getElementById('t43key').remove(); });

// 5. screen readers: the same names with and without the rule
const snap = () => p.evaluate(() => { const w = document.getElementById('win-inputs'); const out = []; w.querySelectorAll('*').forEach(e => { const n = e.getAttribute('aria-label') || (e.children.length ? '' : e.textContent.trim()); if (n && e.getClientRects().length && e.closest('[aria-hidden="true"]') === null) out.push(n); }); return out.join('|'); });
const ax = () => p.locator('#win-inputs').ariaSnapshot();
const withRule = [await snap(), await ax()];
await p.addStyleTag({ content: 'body.shell, body.shell * { -webkit-user-select: auto !important; user-select: auto !important }' }); await p.waitForTimeout(100);
const without = [await snap(), await ax()];
check('an accessibility snapshot of a window shows the same names with and without the rule', withRule[0] === without[0] && withRule[1] === without[1] && withRule[1].length > 20, `${withRule[1].length} / ${without[1].length} chars`);

check('no page errors', p.errs.length === 0, p.errs.join(' | '));
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} passed`);
process.exit(bad ? 1 : 0);
