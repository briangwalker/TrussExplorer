// Number boxes and steppers (TrussInputs) on the real built page (UI-I2, UI-I3, UI-I9, UI-I10).
// A stand-in check plays the limits table: height 10-100 (a limit: refused), above 95 a course rule (allowed, pink),
// below 20 a warning. When src/limits.js is in the build (RMA-4, #462), one more check runs against the real table.
//   node tests/ui/inputs.mjs
import { serve, browser, openPage, checker, SHOTS } from './harness.mjs';
import path from 'path';
import fs from 'fs';
import os from 'os';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('inputs: ');

try {
  const p = await openPage(b, srv.url, { width: 1366, height: 900 });
  await p.evaluate(() => {
    const P = window.TrussPieces, I = window.TrussInputs;
    P.install(document); I.install(document);
    const host = document.createElement('div'); host.id = 'inTest'; host.setAttribute('data-pc', '');
    host.style.cssText = 'position:absolute;left:24px;top:24px;z-index:500;padding:12px;background:var(--te-surface)';
    host.innerHTML = I.numberHTML(P, { id: 'tH', label: 'Height h', unit: 'mm', value: 70 }) + ' <button id="away" type="button">away</button>';
    document.getElementById('stage').appendChild(host);
    window.commits = [];
    const chk = v => v < 10 || v > 100 ? { kind: 'limit', msg: 'Height must be 10-100 mm.' } : v > 95 ? { kind: 'rule', msg: 'Over the course rule h ≤ 95 mm.' } : v < 20 ? { kind: 'warn', msg: 'Low height: members get short.' } : null;
    window.box = I.mountNumber(host.querySelector('.te-num'), { check: chk, step: 5, value: 70, onCommit: v => commits.push(v) });
  });
  const st = () => p.evaluate(() => { const el = document.querySelector('#inTest .te-num'), n = el.querySelector('.te-num-n'); return { v: el.querySelector('input').value, state: el.dataset.state || '', note: n.hidden ? '' : n.textContent, inv: el.querySelector('input').getAttribute('aria-invalid'), good: box.value, commits: commits.join(',') }; });
  // typing a value past the limit: said at once, refused on Enter, back to the last good value (UI-I3, UI-I10)
  await p.fill('#tH', '120');
  let s = await st();
  check('typing past a limit: the ⟂ note says why at once, the box is marked invalid', s.state === 'limit' && /^⟂ Height must be 10-100 mm\.$/.test(s.note) && s.inv === 'true', JSON.stringify(s));
  await p.press('#tH', 'Enter'); s = await st();
  check('Enter refuses it: back to the last good value, nothing committed, the note stays', s.v === '70' && s.good === 70 && s.commits === '' && s.state === 'limit', JSON.stringify(s));
  // a good value commits
  await p.fill('#tH', '80'); await p.press('#tH', 'Enter'); s = await st();
  check('a good value commits and the note clears', s.v === '80' && s.commits === '80' && s.state === '' && s.note === '', JSON.stringify(s));
  // past a course rule: allowed, pink, the note names the rule (UI-I2, never clamped)
  await p.fill('#tH', '98'); await p.click('#away'); s = await st();
  check('past a course rule: committed on leaving the box, pink, the rule named (UI-I2)', s.commits === '80,98' && s.state === 'rule' && /course rule/.test(s.note), JSON.stringify(s));
  const pink = await p.evaluate(() => { const i = document.getElementById('tH'), cs = getComputedStyle(i), t = document.createElement('span'); t.style.color = 'var(--te-ink)'; document.getElementById('inTest').appendChild(t); const ink = getComputedStyle(t).color; t.remove(); return { edge: cs.borderTopColor === 'rgb(200, 40, 140)' && cs.borderTopWidth === '2px', text: cs.color === ink, got: cs.borderTopColor + ' ' + cs.borderTopWidth }; });
  check('the box\'s edge is 2 px course-rule pink rgb(200, 40, 140) (--rule or its ART-K16 fallback, #519) and the number stays ink (UI-A18, ART-C1, Graphics TE-B-443)', pink.edge && pink.text, JSON.stringify(pink));
  // steppers and arrows: by the step, and they STOP at the wall
  await p.fill('#tH', '90'); await p.press('#tH', 'Enter');
  await p.click('#inTest .te-step[data-dir="1"]'); await p.click('#inTest .te-step[data-dir="1"]'); await p.click('#inTest .te-step[data-dir="1"]');
  s = await st();
  check('+ steps by 5 and stops at the wall: 90 -> 95 -> 100, then refused with the note (UI-I3)', s.v === '100' && s.good === 100 && s.state === 'limit' && /10-100/.test(s.note), JSON.stringify(s));
  await p.focus('#tH'); await p.keyboard.press('Shift+ArrowDown'); s = await st();
  check('Shift+↓ goes 10 steps down: 100 -> 50', s.v === '50' && s.good === 50 && s.state === '', JSON.stringify(s));
  await p.keyboard.press('Shift+ArrowDown'); s = await st();
  check('…and stops at the lower wall (10), saying why', s.v === '10' && s.good === 10 && s.state === 'limit' && /10-100/.test(s.note), JSON.stringify(s));
  // typing nonsense: no commit, Enter puts the good value back
  await p.fill('#tH', 'abc'); s = await st();
  check('not a number: "Type a number.", marked invalid', s.state === 'nan' && /Type a number/.test(s.note) && s.inv === 'true', JSON.stringify(s));
  await p.press('#tH', 'Escape'); s = await st();
  check('Esc puts the last good value back', s.v === '10' && s.state !== 'nan', JSON.stringify(s));
  // a file's bad value: kept EXACTLY, marked, never clamped, not committed (UI-I10)
  await p.evaluate(() => { document.getElementById('tH').value = '-300'; box.markFile('This file has a value no bridge can have: Height h -300 mm.'); });
  await p.click('#away'); s = await st();
  check('a bad value from a file stays as the file had it, marked and listed, nothing clamped (UI-I10)', s.v === '-300' && s.state === 'file' && /^⟂ This file has/.test(s.note) && s.inv === 'true', JSON.stringify(s));
  // UI Designer's MUST (TE-B-454): a second impossible value, or Esc, goes back to the FILE's value, not an older one
  await p.fill('#tH', '500'); await p.press('#tH', 'Enter'); s = await st();
  check('another impossible value + Enter goes back to the file\'s -300, still marked (UI-I10)', s.v === '-300' && s.state === 'file' && /^⟂ This file has/.test(s.note) && s.commits.indexOf('-300') < 0, JSON.stringify(s));
  await p.fill('#tH', '75'); await p.press('#tH', 'Escape'); s = await st();
  check('Esc goes back to the file\'s -300 too', s.v === '-300' && s.state === 'file', JSON.stringify(s));
  await p.evaluate(() => box.markFile(-7, 'This file has a value no bridge can have: Height h -7 mm.')); s = await st();
  check('markFile(value, msg) puts the file\'s value in the box and marks it', s.v === '-7' && s.state === 'file', JSON.stringify(s));
  await p.fill('#tH', '60'); await p.press('#tH', 'Enter'); s = await st();
  check('typing a good value fixes it', s.v === '60' && s.good === 60 && s.state === '', JSON.stringify(s));
  // the note is quiet while typing and speaks on Enter (UI Designer's SHOULD, TE-B-454)
  await p.fill('#tH', '130');
  const quiet = await p.evaluate(() => document.querySelector('#inTest .te-num-n').getAttribute('aria-live'));
  await p.press('#tH', 'Enter');
  const loud = await p.evaluate(() => document.querySelector('#inTest .te-num-n').getAttribute('aria-live'));
  check('the note is silent while typing (aria-live off) and polite on Enter', quiet === 'off' && loud === 'polite', quiet + ' / ' + loud);
  // width grows with the value: 52-96 px (UI-I9)
  const w = await p.evaluate(async () => { const i = document.getElementById('tH'), out = []; for (const t of ['5', '60', '123456789012']) { i.value = t; i.dispatchEvent(new Event('input')); out.push(Math.round(i.getBoundingClientRect().width)); } return out; });
  check('the box is as wide as its value, 52-96 px (UI-I9)', w[0] >= 52 && w[2] <= 96 && w[1] <= w[2], w.join(','));
  // sizes and contrast (ART-T2, ART-C1)
  const low = await p.evaluate(() => {
    const P = window.TrussPieces, rgb = c => 'rgb(' + c.match(/[\d.]+/g).slice(0, 3).join(',') + ')', bad = [];
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); if (v.length < 4 || v[3] > 0.5) return c; } } return 'rgb(255,255,255)'; };
    box.set(70);
    for (const el of document.querySelectorAll('#inTest .te-num-l, #inTest .te-num-i, #inTest .te-step')) { const cs = getComputedStyle(el), r = P.contrast(rgb(cs.color), rgb(bgOf(el))); if (r < 4.5 || parseFloat(cs.fontSize) < 13) bad.push(el.className + ' ' + r.toFixed(2)); }
    return bad;
  });
  check('text 13 px or more and 4.5 : 1 or better', low.length === 0, low.join(' | '));
  // with the real limits table, when it's in the build
  const real = await p.evaluate(() => {
    if (!window.TrussLimits) return null;
    const c = TrussInputs.fromLimits(TrussLimits, 'height', () => ({ height: 70 }));
    return { lo: c(5), ok: c(70), hi: c(250) };
  });
  if (real) check('with TrussLimits: 5 and 250 are refused with the table\'s message, 70 passes', real.lo && real.lo.kind === 'limit' && real.hi && real.hi.kind === 'limit' && real.ok === null, JSON.stringify(real));
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();

  // ---------- step 8a (#215): the UI-S3 categories, and the full-screen Inputs page as category cards (UI-S3, UI-A24) ----------
  // BPD-53 (ui-spec 1.5.38, TE-B-1868): eight categories now, Sticks and Material are two cards, as on the canvas's InputsFull board
  const CARDS = [['g-shape', 'Shape'], ['g-geo', 'Geometry'], ['g-desk', 'Supports'], ['g-loads', 'Load'], ['g-sticks', 'Sticks'], ['g-mat', 'Material'], ['g-rules', 'Pass rules'], ['g-3d', '3D']];
  // each card holds its category's inputs (the ids the category pictures' data-in groups use, ART-H2)
  const HOLDS = { 'g-shape': ['name', 'family', 'topShape', 'bottom', 'nTruss', 'pattern', 'vertPreset'], 'g-geo': ['height', 'topEnd', 'curve', 'botEnd', 'panels', 'ratio', 'sideAngle', 'deskMode', 'deskPanels'],
    'g-desk': ['deskEnds', 'overlap', 'supportMode', 'claw', 'brace', 'tableThick', 'braceDepth', 'fricMu', 'supportOffset'], 'g-loads': ['mBook1', 'mBook2', 'bookLen', 'bookWidth', 'bookThick', 'bookContact', 'addLoad'],
    'g-sticks': ['focusChips'], 'g-mat': ['E', 'rho', 'sigT', 'sigC', 'bS', 'hS', 'crossTies', 'resetMat', 'matNote'], 'g-rules': ['FS', 'deflLimit', 'minOverlap', 'width'], 'g-3d': ['tilt3d', 'width3d', 'botTies3d'] };
  for (const [w, h] of [[1366, 768], [1920, 1080]]) {
    const q = await openPage(b, srv.url, { width: w, height: h }); await q.waitForTimeout(600);
    const win = await q.evaluate(([CARDS, HOLDS]) => {
      const g = [...document.querySelectorAll('#inputsPane > details.grp')];
      return { ids: g.map(d => d.id).join(','), titles: g.map(d => d.querySelector('summary h3').textContent.trim()).join(','),
        misplaced: Object.entries(HOLDS).flatMap(([gid, ids]) => ids.filter(id => { const e = document.getElementById(id); return !e || !e.closest('#' + gid); }).map(id => gid + ':' + id)),
        rows: ['bottom', 'deskEnds', 'mBook1', 'E', 'FS'].filter(id => !document.getElementById(id).closest('.row')),
        chip: (() => { const c = document.querySelector('#g-rules > summary .rulechip'); return c ? c.textContent.trim() + ' ' + getComputedStyle(c).color : ''; })(),
        glyphs: g.map(d => d.dataset.glyph || '').join(' '), icons: [...document.querySelectorAll('#win-inputs .s-icons [data-ic]')].map(x => x.textContent).join(' ') };
    }, [CARDS, HOLDS]);
    check(`8a ${w}x${h}: the Inputs are eight groups, in UI-S3's order (1.5.38), titled without "1 ·" numbering`, win.ids === CARDS.map(c => c[0]).join(',') && win.titles === CARDS.map(c => c[1]).join(','), JSON.stringify(win));
    check(`8a ${w}x${h}: every input sits in its category (the pictures' data-in ids)`, win.misplaced.length === 0, win.misplaced.join(' '));
    check(`8a ${w}x${h}: moved inputs keep a .row, so toasts and sweeps still find their caption`, win.rows.length === 0, win.rows.join(' '));
    check(`8a ${w}x${h}: Pass rules carries its words, 'can stop a pass', in course-rule pink (UI-A18, ART-K16)`, /^can stop a pass rgb\(200, 40, 140\)$/.test(win.chip), win.chip);
    check(`8a ${w}x${h}: each group has its own icon glyph, and they all differ`, new Set(win.glyphs.split(' ')).size === 8 && !win.glyphs.split(' ').includes(''), win.glyphs);
    await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
    const pg = await q.evaluate(() => {
      const R = id => { const r = document.getElementById(id).getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
      const c = {}; for (const id of ['g-shape', 'g-geo', 'g-desk', 'g-loads', 'g-sticks', 'g-mat', 'g-rules', 'g-3d']) c[id] = R(id);
      const bd = document.querySelector('#win-inputs .s-bd'), stripe = getComputedStyle(document.getElementById('g-rules'), '::before').backgroundImage;
      return { page: __shell.inputsPage, c, scroll: document.scrollingElement.scrollHeight, ih: innerHeight, bdScrolls: bd.scrollHeight > bd.clientHeight && /auto|scroll/.test(getComputedStyle(bd).overflowY), stripe };
    });
    const c = pg.c;
    check(`8a ${w}x${h}: ⤢ opens the page`, pg.page === true);
    check(`8a ${w}x${h}: the cards sit in a grid, Shape · Geometry · Supports · Load across the first row`, c['g-shape'].t === c['g-geo'].t && c['g-geo'].t === c['g-desk'].t && c['g-desk'].t === c['g-loads'].t && c['g-shape'].r < c['g-geo'].l && c['g-geo'].r < c['g-desk'].l && c['g-desk'].r < c['g-loads'].l, JSON.stringify(c));
    // UI-S3 1.5.38 (BPD-53): two rows of four, every card in a row the same height, 12 px apart: Sticks · Material · Pass rules · 3D under them
    const row2 = ['g-sticks', 'g-mat', 'g-rules', 'g-3d'], row1 = ['g-shape', 'g-geo', 'g-desk', 'g-loads'];
    check(`8a ${w}x${h}: two rows of four: Sticks · Material · Pass rules · 3D under Shape · Geometry · Supports · Load, each row one height, 12 px gaps (UI-S3 1.5.38)`,
      row2.every((k, i) => c[k].l === c[row1[i]].l && Math.abs(c[k].t - c[row1[i]].b - 12) <= 2 && c[k].b - c[k].t === c[row2[0]].b - c[row2[0]].t) && row1.every(k => c[k].b - c[k].t === c[row1[0]].b - c[row1[0]].t), JSON.stringify(c));
    check(`8a ${w}x${h}: one screen: the page itself never scrolls, and at this size the cards fit with no scroll in their area either (UI-A24, UI-S3 1.5.38)`, pg.scroll === pg.ih && !pg.bdScrolls, JSON.stringify({ scroll: pg.scroll, ih: pg.ih, bd: pg.bdScrolls }));
    check(`8a ${w}x${h}: the Pass rules card's edge is the pink stripes, not a flat tint (ART-K16)`, /repeating-linear-gradient/.test(pg.stripe) && /200, 40, 140/.test(pg.stripe), pg.stripe);
    // UI-K4 (QA's MUST on #713 at f7fe2ec): a card header's focus ring shows on every side, inside the cards' scrolling area
    const ring = await q.evaluate(() => {
      // the box that clips: the nearest scrolling ancestor of the cards (#inputsPane on the page)
      let bd = document.querySelector('#inputsPane > details.grp').parentElement; while (bd && !/auto|scroll|hidden/.test(getComputedStyle(bd).overflowY)) bd = bd.parentElement;
      const B = bd.getBoundingClientRect(), out = [];
      for (const d of document.querySelectorAll('#inputsPane > details.grp')) {
        const s = d.querySelector(':scope > summary'); s.focus(); const cs = getComputedStyle(s), o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth), r = s.getBoundingClientRect();
        const x0 = r.left - o - B.left - bd.clientLeft, x1 = r.right + o - B.left - bd.clientLeft, y0 = r.top - o - B.top - bd.clientTop + bd.scrollTop;
        if (x0 < 0 || x1 > bd.clientWidth || y0 < 0) out.push(d.id + ' ' + [x0, x1, y0].map(Math.round).join('/'));
        // and nothing paints over the ring: the point just left of the header, inside the ring, is the header or a child of it (not the stripes)
        if (d.id === 'g-rules') { const hit = document.elementFromPoint(r.left - o + 1, (r.top + r.bottom) / 2); if (hit && hit !== s && !s.contains(hit) && hit !== d) out.push('g-rules: ' + hit.tagName); }
        s.blur();
      }
      return out;
    });
    check(`8a ${w}x${h}: every card header's focus ring shows on all four sides, inside the cards' area (UI-K4)`, ring.length === 0, ring.join(' | '));
    // UI-K4 (QA's MUST on #713 at 5863f2e): arriving at a first-row header BY TAB once the cards' area has scrolled (QA: scrollTop 12-15 at
    // 1920 x 1080 after Shape's controls), the browser scrolls the header only just into view; its scroll margin keeps the ring's top edge inside the area
    const theme0 = await q.evaluate(() => document.getElementById('stage').dataset.theme || '');
    for (const th of ['wireframe', 'blueprint']) {
      await q.evaluate(t => __shell.applyTheme(t), th); await q.waitForTimeout(250);
      const seen = {};
      for (const [from, to] of [['g-shape', 'g-geo'], ['g-geo', 'g-desk'], ['g-desk', 'g-loads']]) {
        await q.evaluate(([from]) => { let bd = document.querySelector('#inputsPane > details.grp').parentElement; while (bd && !/auto|scroll|hidden/.test(getComputedStyle(bd).overflowY)) bd = bd.parentElement;
          const fo = [...document.querySelectorAll('#' + from + ' :is(input,select,button,textarea,summary,[tabindex]):not([tabindex="-1"]):not([disabled])')].filter(e => e.offsetParent && !e.hidden);
          fo.at(-1).focus({ preventScroll: true }); bd.scrollTop = 15; }, [from]);
        await q.keyboard.press('Tab'); await q.waitForTimeout(50);
        seen[to] = await q.evaluate(() => { const s = document.activeElement; if (!s || s.tagName !== 'SUMMARY') return { at: s ? (s.id || s.tagName) : '' };
          let bd = s.parentElement.parentElement; while (bd && !/auto|scroll|hidden/.test(getComputedStyle(bd).overflowY)) bd = bd.parentElement;
          const cs = getComputedStyle(s), o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth), r = s.getBoundingClientRect(), B = bd.getBoundingClientRect();
          return { at: s.parentElement.id, top: Math.round((r.top - o - B.top - bd.clientTop) * 10) / 10, st: bd.scrollTop }; });
      }
      // the guard itself: every card header's scroll margin is at least its ring's offset + width (this headless Chromium scrolls a
      // header fully into view on focus, so the Tab path alone can't show QA's flush scroll; the margin is what keeps it in any browser)
      const sm = await q.evaluate(() => [...document.querySelectorAll('#inputsPane > details.grp > summary')].filter(s => { const cs = getComputedStyle(s);
        return parseFloat(cs.scrollMarginTop) < parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth) || cs.outlineWidth === '0px' && parseFloat(cs.scrollMarginTop) < 4; }).map(s => s.parentElement.id));
      check(`8a ${w}x${h} ${th}: every card header's scroll margin is at least its focus ring's offset + width (UI-K4)`, sm.length === 0, sm.join(','));
      const bad = Object.entries(seen).filter(([k, m]) => m.at !== k || !(m.top >= 0));
      check(`8a ${w}x${h} ${th}: by Tab into Geometry's, Supports' and Load's headers with the cards' area scrolled, each ring keeps its top edge inside the area (UI-K4)`, bad.length === 0, JSON.stringify(seen));
      await q.evaluate(() => document.activeElement && document.activeElement.blur());
    }
    if (theme0) { await q.evaluate(t => __shell.applyTheme(t), theme0); await q.waitForTimeout(250); }
    // Pass rules' pink on a dark card (Graphics' and QA's MUST on #713): Blueprint, light and dark, the chip's words are 4.5:1 or more on their ground
    for (const scheme of ['light', 'dark']) {
      await q.emulateMedia({ colorScheme: scheme }); await q.evaluate(() => __shell.applyTheme('blueprint')); await q.waitForTimeout(250);
      const gr = await q.evaluate(() => {
        const rgb = x => x.match(/[\d.]+/g).map(Number), L = c => c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
        const g = document.getElementById('g-rules'), chip = g.querySelector('summary .rulechip'), cs = getComputedStyle(chip), bg = rgb(cs.backgroundColor);
        const ground = bg.length > 3 && bg[3] === 0 ? rgb(getComputedStyle(g).backgroundColor) : bg, a = L(rgb(cs.color)), b2 = L(ground);
        return { dark: g.dataset.ground || '', ratio: +((Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05)).toFixed(2), stripe: getComputedStyle(g, '::before').backgroundImage };
      });
      check(`8a ${w}x${h} Blueprint ${scheme}: 'can stop a pass' is 4.5:1 or more on its ground, and the stripes sit on white (data-ground dark)`, gr.dark === 'dark' && gr.ratio >= 4.5 && /255, 255, 255/.test(gr.stripe), JSON.stringify(gr));
    }
    await q.emulateMedia({ colorScheme: 'light' }); await q.evaluate(() => __shell.applyTheme('wireframe')); await q.waitForTimeout(250);
    const wf = await q.evaluate(() => document.getElementById('g-rules').dataset.ground || '');
    check(`8a ${w}x${h}: Wireframe's light card needs no white ground (the pink is 5.07:1 there)`, wf === '', wf);
    check(`8a ${w}x${h}: no page errors`, q.errs.length === 0, q.errs.join(' | '));
    await q.close();
  }
  { // UI-K4 by keyboard, the real scroller (BPD-46, TE-B-1774; from the Dev Lead's commit 160143d, written for QA's MUST on #713 at 5863f2e). The check above walks
    // up to #inputsPane, which never scrolls; this one measures the window body (.s-bd). At 1920 x 1080, when Tab scrolls the cards' area to bring a header in from
    // above (QA saw scrollTop 12 and 15 on the way from ⤢ into Geometry and Supports), the header's whole ring stays inside that area.
    // The state is set up directly: the area scrolled so the header sits 2 px above its top edge, focus on the last control of the card before it, then a real Tab
    for (const theme of ['wireframe', 'blueprint']) for (const scheme of ['light', 'dark']) {
      const q = await openPage(b, srv.url, { width: 1024, height: 600 }); await q.emulateMedia({ colorScheme: scheme }); await q.waitForTimeout(600);
      await q.evaluate(([t]) => __shell.applyTheme(t), [theme]); await q.waitForTimeout(200);
      await q.evaluate(() => __shell.setState('inputs', 'W')); await q.waitForTimeout(200);   // under 1100 px Inputs starts as icons (UI-W15); ⤢ is in the words state
      await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
      const res = [];
      for (const [prev, id] of [['g-shape', 'g-geo'], ['g-geo', 'g-desk']]) {
        const set = await q.evaluate(([prev, id]) => { const s = document.querySelector('#' + id + ' > summary'); let bd = s.parentElement.parentElement; while (bd && !(/auto|scroll/.test(getComputedStyle(bd).overflowY) && bd.scrollHeight > bd.clientHeight)) bd = bd.parentElement; // the window body (.s-bd) scrolls
          const f = [...document.querySelectorAll('#' + prev + ' :is(input,select,button,textarea,summary,[tabindex]):not([tabindex="-1"]):not([disabled])')].filter(e => e.offsetParent && !e.hidden).pop();
          bd.scrollTop = s.getBoundingClientRect().top - bd.getBoundingClientRect().top - bd.clientTop + bd.scrollTop + 2; f.focus({ preventScroll: true });
          return { from: f.id || f.tagName, st: bd.scrollTop, can: bd.scrollHeight > bd.clientHeight }; }, [prev, id]);
        await q.keyboard.press('Tab'); await q.waitForTimeout(100);
        const r = await q.evaluate(() => { const s = document.activeElement; let bd = s.parentElement.parentElement; while (bd && !(/auto|scroll/.test(getComputedStyle(bd).overflowY) && bd.scrollHeight > bd.clientHeight)) bd = bd.parentElement; const cs = getComputedStyle(s), o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
          return { on: s.parentElement.id, top: Math.round(s.getBoundingClientRect().top - o - (bd.getBoundingClientRect().top + bd.clientTop)), st: bd.scrollTop }; });
        res.push({ id, ...set, ...r });
      }
      check(`8a 1024x600 ${theme} ${scheme}: Tab into Geometry's and Supports' headers from the card before, scrolling the cards' area: each ring keeps its top edge (UI-K4)`,
        res.every(r => r.can && r.st > 0 && r.on === r.id && r.top >= 0), JSON.stringify(res));
      check(`8a 1024x600 ${theme} ${scheme} (Tab path): no page errors`, q.errs.length === 0, q.errs.join(' | '));
      await q.close();
    }
  }
  // ---------- BPD-53 (TE-B-1897; #215, ui-spec 1.5.38 UI-S3, UI-I1, UI-W8, UI-A24; the canvas's InputsFull board): the full-screen Inputs
  // page as eight cards in two rows of four, ONE ROW PER INPUT (label · value · range chip · ⇄), the range pop-up and a choice's pop-up.
  // The rows borrow the app's own controls and give them back on close, so the Inputs window keeps its sliders and from / to / step lines.
  const ORDER = ['g-shape', 'g-geo', 'g-desk', 'g-loads', 'g-sticks', 'g-mat', 'g-rules', 'g-3d'];
  for (const [w, h, theme] of [[1366, 768, 'notebook-calc'], [1440, 900, 'notebook-calc'], [1024, 600, 'notebook-calc'], [1366, 768, 'wireframe'], [1440, 900, 'blueprint'], [1024, 600, 'wireframe'], [1366, 768, 'notebook-calc-calc'], [1440, 900, 'notebook-calc-calc']]) {
    const L = `BPD-53 ${w}x${h} ${theme}: `;
    const q = await openPage(b, srv.url, { width: w, height: h }); await q.waitForTimeout(400);
    await q.evaluate(t => __shell.applyTheme(t), theme); await q.waitForTimeout(250);
    if (w < 1100) { await q.evaluate(() => __shell.setState('inputs', 'W')); await q.waitForTimeout(200); }   // Inputs starts as icons under 1100 px (UI-W15)
    const home = await q.evaluate(() => ['height', 'swOnH', 'swH0', 'topShape', 'E', 'edgeBear', 'matNote', 'loadList'].map(id => { const e = document.getElementById(id); return id + '<' + (e.parentElement.id || e.parentElement.className); }).join(' '));
    await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
    const pg = await q.evaluate(() => {
      const cards = [...document.querySelectorAll('#inputsPane > details.grp')], bd = document.querySelector('#win-inputs .s-bd');
      const box = e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
      const rows = [...document.querySelectorAll('#inputsPane .pgrow')].filter(r => !r.hidden);
      // one line: the row is one line high and nothing in it sits under the row's line
      const tall = rows.filter(r => r.getBoundingClientRect().height > 30).map(r => r.dataset.for);
      const under = rows.filter(r => { const R = r.getBoundingClientRect(); return [...r.querySelectorAll('*')].some(e => { const x = e.getBoundingClientRect(); return x.height > 0 && (x.top < R.top - 1 || x.bottom > R.bottom + 1); }); }).map(r => r.dataset.for);
      const vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      return { ids: cards.map(d => d.id).join(','), c: Object.fromEntries(cards.map(d => [d.id, box(d)])), n: rows.length, tall, under,
        ranges: [...document.querySelectorAll('#inputsPane input[type=range], #inputsPane .te-slider, #inputsPane .trio, #inputsPane .swnote')].filter(vis).length,
        boxes: ['height', 'panels', 'mBook1', 'E', 'FS', 'tilt3d'].filter(id => !document.getElementById(id).closest('.pgrow')),
        name: vis(document.getElementById('name')), help: (document.querySelector('#inputsPane > .pghelp') || {}).textContent || '', key: (document.querySelector('#inputsPane > .pgkey') || {}).textContent || '',
        scroll: document.scrollingElement.scrollHeight, ih: innerHeight, bdScrolls: bd.scrollHeight > bd.clientHeight + 1 };
    });
    const c = pg.c, cols = new Set(Object.values(c).map(x => x.l)).size;
    check(L + 'eight cards in the board\'s order', pg.ids === ORDER.join(','), pg.ids);
    if (w >= 1366) {
      check(L + 'two rows of four: Shape · Geometry · Supports · Load, then Sticks · Material · Pass rules · 3D, each row one height',
        cols === 4 && ORDER.slice(0, 4).every(k => c[k].t === c['g-shape'].t && c[k].b === c['g-shape'].b) && ORDER.slice(4).every((k, i) => c[k].t === c['g-sticks'].t && c[k].b === c['g-sticks'].b && c[k].l === c[ORDER[i]].l) && c['g-sticks'].t > c['g-shape'].b, JSON.stringify(c));
      check(L + 'the page fits: no scroll in the cards\' area and the document is the window\'s height (UI-A24)', !pg.bdScrolls && pg.scroll === pg.ih, JSON.stringify({ bd: pg.bdScrolls, s: pg.scroll, ih: pg.ih }));
    } else {
      check(L + 'two columns on a narrower stage, in the same reading order', cols === 2 && ORDER.every((k, i) => i < 2 || c[k].t >= c[ORDER[i - 2]].b), JSON.stringify(c));
      check(L + 'the page itself never scrolls; the cards\' area does (UI-A24)', pg.scroll === pg.ih && pg.bdScrolls, JSON.stringify({ bd: pg.bdScrolls, s: pg.scroll, ih: pg.ih }));
    }
    check(L + 'every input row is one line, nothing under its line', pg.n >= 50 && !pg.tall.length && !pg.under.length, JSON.stringify({ n: pg.n, tall: pg.tall, under: pg.under }));
    check(L + 'no slider, no from / to / step block and no sweep note on a card; the value boxes are in their rows', pg.ranges === 0 && !pg.boxes.length, JSON.stringify(pg));
    // part 2 (the UI Designer's (a) on #748): Total book mass (M) is its own row, last on the Load card: the total as text, its chip and
    // ⇄; Book 1 and Book 2 are plain rows. Short page labels (UI-S3, TE-B-1905): no label is cut off; the full words are the tooltip and
    // stay the box's accessible name.
    const p2 = await q.evaluate(() => {
      const rows = [...document.querySelectorAll('#g-loads .pgrow')], tot = document.querySelector('#g-loads .pgrow[data-for="mTotal"]');
      const kg = (+document.getElementById('mBook1').value || 0) + (+document.getElementById('mBook2').value || 0);
      const lab = id => { const l = document.querySelector(`.pgrow[data-for="${id}"] .lbl`); return l && { t: l.textContent, tip: l.title }; };
      const cut = [...document.querySelectorAll('#inputsPane .pgrow:not([hidden]) .lbl')].filter(l => l.scrollWidth > l.clientWidth + 1).map(l => l.closest('.pgrow').dataset.for);
      const nm = document.getElementById(document.getElementById('height').getAttribute('aria-labelledby') || 'x');
      return { last: rows.filter(r => !r.hidden).pop() === tot, lab: tot && tot.querySelector('.lbl').textContent, val: tot && tot.querySelector('.pgpick').textContent, kg: +kg.toFixed(3) + ' kg',
        sw: !!(tot && tot.querySelector('#swOnM')), chip: !!(tot && tot.querySelector('.pgchip')), books: ['mBook1', 'mBook2'].map(id => !!document.querySelector(`.pgrow[data-for="${id}"] .pg-sw, .pgrow[data-for="${id}"] .pgchip`)),
        h: lab('height'), bot: lab('botEnd'), sup: lab('supportOffset'), ld: lab('loadList'), cut, name: nm && nm.textContent.trim() };
    });
    check(L + 'Total book mass (M) is its own row, last on the Load card: the total as text, the chip and ⇄; Book 1 and Book 2 have no ⇄ (UI Designer (a))',
      p2.last && p2.lab === 'Total book mass (M)' && p2.val === p2.kg && p2.sw && p2.chip && !p2.books.some(Boolean), JSON.stringify(p2));
    check(L + 'short page labels with the full window words as their tooltip; the height box keeps its window label as its name (UI-S3, TE-B-1905)',
      p2.h.t === 'h · height' && /^h · height at mid-span/.test(p2.h.tip) && p2.bot.t === 'Δp · bottom ends' && p2.sup.t === 'Support from edge' && p2.ld.t === 'Deck loads' && p2.ld.tip === 'Loads on the deck' && /^h · height at mid-span/.test(p2.name || ''), JSON.stringify(p2));
    if (w >= 1366) check(L + 'no row\'s label is cut off (the FVL\'s SHOULD 1, TE-B-1905)', !p2.cut.length, JSON.stringify(p2.cut));
    // part 2b: the short labels are strings.js's inputs.page.<id> keys (the Dev Lead's YES on TE-B-1914); every short row shows its key's words
    const p3 = await q.evaluate(() => {
      const keys = Object.keys(TrussStrings.TEXT).filter(k => k.startsWith('inputs.page.'));
      const bad = keys.map(k => [k.slice(12), TrussStrings.t(k)]).filter(([id, t]) => { const l = document.querySelector(`.pgrow[data-for="${id}"] .lbl`); return l && (l.textContent !== t || !l.title || l.title === t); });
      return { n: keys.length, bad };
    });
    check(L + 'the short page labels come from strings.js inputs.page.<id> (10 keys; Min. overlap since part 2c), each with its full window words as tooltip (TE-B-1914)', p3.n === 10 && !p3.bad.length, JSON.stringify(p3));
    // part 2c: a rule's check result sits at its row's right in place of a chip (UI-S3, Pass rules: ✓ 0.131, ✓ 50, ✓ fits), read from
    // the app's own result: capacity in kg, mid-span deflection in mm, overlap on each desk in mm, the envelope; ✓ passes, ✗ fails
    const rr = () => q.evaluate(() => {
      const r = __dbg.res, row = id => document.querySelector(`#g-rules .pgrow[data-for="${id}"]`);
      const one = id => { const e = row(id), c = e && e.querySelector('.pgres'), v = e && e.querySelector('.pgval'), sw = e && e.querySelector('.pg-swgap');
        if (!c) return null; const C = c.getBoundingClientRect(), V = v.getBoundingClientRect(), G = sw.getBoundingClientRect();
        return { t: c.textContent, name: c.getAttribute('aria-label'), role: c.getAttribute('role'), shown: C.width > 0, right: C.left >= V.right - 0.5 && C.right <= G.left + 0.5 }; };
      const n = (r.envelope || []).length;
      const d = row('det'), rows = [...document.querySelectorAll('#g-rules .pgrow')], need = ((+r.load.mBook1) + (+r.load.mBook2)) * +r.mat.FS;
      return { FS: one('FS'), deflLimit: one('deflLimit'), minOverlap: one('minOverlap'), width: one('width'), det: one('det'), others: document.querySelectorAll('#inputsPane .pgres').length,
        detRow: d && { last: rows[rows.length - 1] === d, lbl: d.querySelector('.lbl').textContent, tabs: d.querySelectorAll('input, button, select, a[href], [tabindex]').length, sw: d.querySelectorAll('.pg-sw, .pgchip').length,
          font: getComputedStyle(d.querySelector('.pgres')).fontFamily === getComputedStyle(document.querySelector('#g-rules .pgrow[data-for="FS"] .pgres')).fontFamily },
        fsName: 'capacity ' + (+r.capKg).toFixed(1) + ' kg for ' + need.toFixed(1) + ' kg needed',
        want: { FS: (r.maxUtil <= 1 + 1e-9 ? '✓ ' : '✗ ') + (+r.capFactor).toFixed(2), det: 'm + r = 2j ' + (r.m + r.r === 2 * r.j ? '✓ ' + 2 * r.j : `✗ ${r.m + r.r} vs ${2 * r.j}`), deflLimit: (r.deflOK ? '✓ ' : '✗ ') + (+r.midDefl).toFixed(3),
          minOverlap: (r.edgeOK ? '✓ ' : '✗ ') + Math.max(0, +r.overlap).toFixed(0), width: n ? '✗ outside' : '✓ fits' }, stable: r.stable };
    });
    const k0 = await rr(), RK = ['FS', 'deflLimit', 'minOverlap', 'width'];
    check(L + 'Pass rules: each rule\'s row shows its check result for this design (✓ 0.131 style: safety factor reached, deflection mm, overlap mm, fits), right of its box in the chip\'s place, named for screen readers (UI-S3)',
      k0.stable && k0.others === 5 && RK.every(id => k0[id] && k0[id].t === k0.want[id] && k0[id].shown && k0[id].right && k0[id].role === 'img' && / (passes|fails)/.test(k0[id].name)) && k0.deflLimit.t.startsWith('✓') && k0.width.t === '✓ fits', JSON.stringify(k0));
    check(L + 'Safety factor\'s result is the factor this design reaches (res.capFactor, a plain number beside the typed factor), with the capacity and the kg needed in its name and tooltip (UI Designer (e), TE-B-1948)',
      /^[✓✗] \d+\.\d\d$/.test(k0.FS.t) && k0.FS.name.startsWith('Safety factor reached ' + k0.FS.t.slice(2) + ', ') && k0.FS.name.endsWith(k0.fsName), JSON.stringify({ FS: k0.FS, fsName: k0.fsName }));
    check(L + 'a read-only Determinacy row, last on Pass rules: "m + r = 2j ✓ 28" in the results\' code font, no box, chip or ⇄, so no Tab stop, named as text (UI Designer (f), TE-B-1948)',
      !!k0.det && !!k0.detRow && k0.detRow.last && k0.detRow.lbl === 'Determinacy' && k0.detRow.tabs === 0 && k0.detRow.sw === 0 && k0.detRow.font && k0.det.t === k0.want.det && k0.det.shown && k0.det.right
      && /^m \+ r = 2j ✓ \d+$/.test(k0.det.t) && /^Determinacy: m plus r equals 2 j, passes, \d+ each side$/.test(k0.det.name), JSON.stringify({ det: k0.det, row: k0.detRow, want: k0.want.det }));
    // typed with real keys: the app offers Undo only for a person's own change, within 1 s of a key or a click (96-undo-toasts.js), so a change
    // sent by script got its toast only when an earlier click was recent enough, and not on a slow run (TE-B-2053)
    const box = '#g-rules .pgrow[data-for="deflLimit"] .pgval input:visible';
    await q.click(box, { timeout: 5000 }); await q.keyboard.press('Control+A'); await q.keyboard.type('0.1'); await q.keyboard.press('Enter');
    await q.waitForSelector('.te-toast [data-undo]', { state: 'visible', timeout: 5000 }).catch(() => {});
    const k1 = await rr();
    check(L + 'a rule change re-checks at once: a 0.1 mm deflection limit turns that row to ✗ with the same deflection, the others unchanged',
      k1.deflLimit.t === k1.want.deflLimit && k1.deflLimit.t === '✗ ' + k0.deflLimit.t.slice(2) && / fails$/.test(k1.deflLimit.name) && k1.width.t === k0.width.t && k1.FS.t === k0.FS.t, JSON.stringify({ k0: k0.deflLimit, k1: k1.deflLimit }));
    await q.click('.te-toast [data-undo]', { timeout: 5000 }).catch(() => {}); await q.waitForTimeout(200);
    const k2 = await rr();
    check(L + 'Undo puts the rule back and its result follows (✓ again)', k2.deflLimit.t === k0.deflLimit.t && RK.every(id => k2[id].t === k2.want[id]), JSON.stringify({ k0: k0.deflLimit, k2: k2.deflLimit }));
    check(L + 'Design name is off the page; one help line on top and the key line under the cards', !pg.name && /^Hover or change an input/.test(pg.help) && /⇄ dark = swept/.test(pg.key), JSON.stringify({ name: pg.name, help: pg.help, key: pg.key }));
    if (theme === 'notebook-calc' || w === 1024) {
      // the range chip opens the range pop-up with the input's from / to / step and its slider; a change is live and on the chip; Esc closes, focus on the chip
      await q.waitForFunction(() => typeof SweepState !== 'undefined' && SweepState.rows().length > 0, null, { timeout: 60000 }).catch(() => {});
      const chip = '.pgrow[data-for="height"] .pgchip';
      const c0 = await q.evaluate(s => ({ chip: document.querySelector(s).textContent, n: document.getElementById('sweepCount').textContent, to: document.getElementById('swH1').value }), chip);
      await q.click(chip); await q.waitForTimeout(150);
      const op = await q.evaluate(() => { const p = TrussInputsPage.pop; return p && { name: p.getAttribute('aria-label'), trio: !!p.querySelector('#swH0') && !!p.querySelector('#swH1') && !!p.querySelector('#swHs'), slider: !!p.querySelector('.te-slider'), focus: p.contains(document.activeElement), exp: document.querySelector('.pgrow[data-for="height"] .pgchip').getAttribute('aria-expanded') }; });
      check(L + 'the range chip opens the range pop-up: from / to / step and the slider, focus inside (UI-I1)', !!op && op.trio && op.slider && op.focus && op.exp === 'true', JSON.stringify({ c0, op }));
      const to2 = String(+c0.to - 10);
      await q.fill('#swH1', to2); await q.press('#swH1', 'Tab'); await q.waitForTimeout(200);
      const c1 = await q.evaluate(s => ({ chip: document.querySelector(s).textContent, n: document.getElementById('sweepCount').textContent }), chip);
      check(L + 'a to change in the pop-up is live: the chip and the sweep count follow', c1.chip !== c0.chip && c1.chip.includes('→' + to2 + ' ·') && c1.n !== c0.n, JSON.stringify({ c0, c1 }));
      const t = await q.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden ? t.textContent : ''; });
      if (t) { await q.click('.te-toast [data-undo]'); await q.waitForTimeout(200); }
      const c2 = await q.evaluate(s => ({ chip: document.querySelector(s).textContent, to: document.getElementById('swH1').value }), chip);
      check(L + 'its Undo toast puts the range back, on the chip too (UI-W10)', !!t && c2.to === c0.to && c2.chip === c0.chip, JSON.stringify({ t, c2, c0 }));
      // UI-I5 in the range pop-up (UI-I1 1.5.38): when the step doesn't land on to, 'asked f→t · runs f→end · N values'; hidden when they match
      if (await q.evaluate(() => !TrussInputsPage.pop)) { await q.click(chip); await q.waitForTimeout(100); }
      const fs = await q.evaluate(() => ({ f: +document.getElementById('swH0').value, s: +document.getElementById('swHs').value, line: (() => { const l = TrussInputsPage.pop && TrussInputsPage.pop.querySelector('.pgrun'); return l && { hid: l.hidden, t: l.textContent, role: l.getAttribute('role') }; })() }));
      const odd = +(fs.f + 2 * fs.s + fs.s / 2).toFixed(6), end = +(fs.f + 2 * fs.s).toFixed(6);
      await q.fill('#swH1', String(odd)); await q.press('#swH1', 'Tab'); await q.waitForTimeout(200);
      const r1 = await q.evaluate(() => { const l = TrussInputsPage.pop && TrussInputsPage.pop.querySelector('.pgrun'); return l && { hid: l.hidden, shown: !!l.offsetHeight, t: l.textContent, chip: document.querySelector('.pgrow[data-for="height"] .pgchip').textContent }; });
      check(L + 'the pop-up\'s asked → run line: hidden when the step lands on to, then "asked f→t · runs f→end · 3 values" when it doesn\'t, a status line (UI-I5)',
        !!fs.line && fs.line.role === 'status' && (fs.line.hid || /^asked /.test(fs.line.t)) && !!r1 && !r1.hid && r1.shown && r1.t === `asked ${fs.f}→${odd} · runs ${fs.f}→${end} · 3 values` && r1.chip === `${fs.f}→${odd} · 3`, JSON.stringify({ fs, odd, end, r1 }));
      await q.fill('#swH1', String(end)); await q.press('#swH1', 'Tab'); await q.waitForTimeout(200);
      const r2 = await q.evaluate(() => { const l = TrussInputsPage.pop && TrussInputsPage.pop.querySelector('.pgrun'); return l && { hid: l.hidden, t: l.textContent }; });
      check(L + 'the asked → run line hides again once to is on a step', !!r2 && r2.hid, JSON.stringify(r2));
      await q.fill('#swH1', c0.to); await q.press('#swH1', 'Tab'); await q.waitForTimeout(200);
      if (await q.evaluate(() => !TrussInputsPage.pop)) { await q.click(chip); await q.waitForTimeout(100); }
      await q.focus('#swH0'); await q.keyboard.press('Escape'); await q.waitForTimeout(100);
      const es = await q.evaluate(() => ({ pop: !!TrussInputsPage.pop, page: __shell.inputsPage, focus: document.activeElement.classList.contains('pgchip') && !!document.activeElement.closest('.pgrow[data-for="height"]'), home: !!document.getElementById('swH0').closest('.swblock') }));
      check(L + 'Esc closes the pop-up (not the page), focus back on the chip, from / to / step back in their block', !es.pop && es.page && es.focus && es.home, JSON.stringify(es));
      // QA MUST on #748 (WCAG 2.4.3, 2.4.11): Shift+Tab and Tab out of an open range pop-up land on Height's own row and the row after
      // it, in Geometry (never a row under the pop-up, never the next card), and the pop-up closes, so the focused control is on show
      const FOC = `(() => { const a = document.activeElement, r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
        const row = a.closest('.pgrow'), geo = Array.from(document.querySelectorAll('#g-geo .pgrow:not([hidden])'));
        return { pop: !!TrussInputsPage.pop, inPop: !!a.closest('.pgpop'), card: (a.closest('details.grp') || {}).id || '', row: row ? row.dataset.for : '', ri: geo.indexOf(row), hi: geo.indexOf(document.querySelector('.pgrow[data-for="height"]')),
          seen: r.width > 0 && !!hit && (hit === a || a.contains(hit) || (a.labels && Array.from(a.labels).some(l => l.contains(hit)))), id: a.id || a.className }; })()`;
      const popEnds = () => q.evaluate(() => { const f = Array.from(TrussInputsPage.pop.querySelectorAll('input:not([type=hidden]):not([disabled]), button:not([disabled]), select, [tabindex]:not([tabindex="-1"])')).filter(e => e.offsetParent); f[0].dataset.qaEnd = 'first'; f[f.length - 1].dataset.qaEnd = 'last'; return f.length; });
      if (await q.evaluate(() => !TrussInputsPage.pop)) { await q.click(chip); await q.waitForTimeout(100); } await popEnds();
      await q.focus('#inputsPane .pgpop [data-qa-end="first"]'); await q.keyboard.press('Shift+Tab'); await q.waitForTimeout(150);
      const st = await q.evaluate(FOC);
      check(L + 'Shift+Tab out of the range pop-up lands on Height\'s own row, the pop-up closes and the focused control is on show (QA MUST, WCAG 2.4.3, 2.4.11)',
        !st.pop && !st.inPop && st.card === 'g-geo' && st.row === 'height' && st.seen, JSON.stringify(st));
      if (await q.evaluate(() => !TrussInputsPage.pop)) { await q.click(chip); await q.waitForTimeout(100); } await popEnds();
      await q.focus('#inputsPane .pgpop [data-qa-end="last"]'); await q.keyboard.press('Tab'); await q.waitForTimeout(150);
      const tt = await q.evaluate(FOC);
      check(L + 'Tab out of the range pop-up lands on the row after Height in Geometry (not the next card), the pop-up closes and the focused control is on show (QA MUST)',
        !tt.pop && !tt.inPop && tt.card === 'g-geo' && tt.hi >= 0 && tt.ri === tt.hi + 1 && tt.seen, JSON.stringify(tt));
      await q.evaluate(() => document.querySelectorAll('[data-qa-end]').forEach(e => delete e.dataset.qaEnd));
      // a choice: its value as text; the picker opens as a pop-up from it; a pick is live, closes it and names the input in its toast
      await q.click('.pgrow[data-for="topShape"] .pgpick'); await q.waitForTimeout(100);
      await q.click('#topShape button[data-v="arc"]'); await q.waitForTimeout(250);
      const ch = await q.evaluate(() => ({ pop: !!TrussInputsPage.pop, val: document.querySelector('.pgrow[data-for="topShape"] .pgpick').textContent, s: __dbg.S.topShape, dh: !document.querySelector('.pgrow[data-for="topEnd"]').hidden, t: (document.querySelector('.te-toast') || {}).textContent || '' }));
      check(L + 'a choice\'s pop-up: the pick is live and shown on the row, Δh\'s row appears with the arch, the toast names Top chord', !ch.pop && ch.val === 'Arc' && ch.s === 'arc' && ch.dh && /Changed Top chord Flat → Arc/.test(ch.t), JSON.stringify(ch));
      // UI-W8: a pointer-down outside closes a pop-up and does nothing else (the page stays open, nothing under it is clicked)
      await q.click('.pgrow[data-for="claw"] .pgpick'); await q.waitForTimeout(100);
      const box = await q.evaluate(() => { const r = document.querySelector('#g-mat .pgrow[data-for="E"] .lbl').getBoundingClientRect(); return { x: r.left + 4, y: r.top + r.height / 2 }; });
      await q.mouse.click(box.x, box.y); await q.waitForTimeout(100);
      const oc = await q.evaluate(() => ({ pop: !!TrussInputsPage.pop, page: __shell.inputsPage, claw: __dbg.S.claw }));
      check(L + 'a click outside closes the pop-up and does nothing else (UI-W8)', !oc.pop && oc.page && oc.claw === 'off', JSON.stringify(oc));
      // ⇄ turning on opens the range pop-up (UI-I1)
      await q.click('.pgrow[data-for="ratio"] .pg-sw'); await q.waitForTimeout(150);
      const sw = await q.evaluate(() => ({ on: document.getElementById('swOnR').checked, pop: TrussInputsPage.pop && !!TrussInputsPage.pop.querySelector('#swR0'), dark: document.querySelector('.pgrow[data-for="ratio"]').classList.contains('swept') }));
      check(L + '⇄ turning on darkens and opens the range pop-up', sw.on && sw.pop && sw.dark, JSON.stringify(sw));
      await q.keyboard.press('Escape'); await q.waitForTimeout(100);
      // part 2c (UI-I1 1.5.38): a choice input's sweep pop-up lists its choices as checkboxes, ticked = in the sweep; the chip reads
      // 'all N' or 'K of N'; a tick is live (the window's own chip follows, so the sweep uses it) and Undo-free, as the window's chips are
      for (const [row, chips] of [['topShape', '#chsw_topShape .chips'], ['pattern', '#swPatterns']]) {
        const cb = await q.evaluate(([r, cs]) => {
          const e = document.querySelector(`.pgrow[data-for="${r}"] .pg-sw input, .pgrow[data-for="${r}"] input.pg-sw`); if (e && !e.checked) e.click();
          else document.querySelector(`.pgrow[data-for="${r}"] .pgchip`).click();
          const p = TrussInputsPage.pop, win = [...document.querySelectorAll(cs + ' > button')];
          const boxes = p ? [...p.querySelectorAll('.pgchecks input[type=checkbox]')] : [];
          return { pop: !!p, n: boxes.length, win: win.length, words: boxes.map(b => b.closest('label').textContent.trim()).join('|'), want: win.map(c => c.textContent.trim()).join('|'),
            same: boxes.every((b, i) => b.checked === (win[i].classList.contains('on') || win[i].getAttribute('aria-pressed') === 'true')),
            chips: p ? p.querySelectorAll('button.chip, .chips').length : -1, focus: !!p && p.contains(document.activeElement) && document.activeElement.type === 'checkbox',
            name: p && p.querySelector('.pgchecks').getAttribute('aria-label'), chip: document.querySelector(`.pgrow[data-for="${r}"] .pgchip`).textContent };
        }, [row, chips]);
        await q.waitForTimeout(100);
        check(L + `${row}: its sweep pop-up lists its ${cb.win} choices as checkboxes in the window's order and words, ticked as the sweep has them, no toggle chips, focus on the first (UI-I1)`,
          cb.pop && cb.n === cb.win && cb.n >= 2 && cb.words === cb.want && cb.same && cb.chips === 0 && cb.focus && /: choices in the sweep$/.test(cb.name || '') && /^(all \d+|\d+ of \d+)$/.test(cb.chip), JSON.stringify(cb));
        const t0 = await q.evaluate(([r, cs]) => {
          const p = TrussInputsPage.pop, boxes = [...p.querySelectorAll('.pgchecks input[type=checkbox]')], i = boxes.findIndex(b => b.checked), was = boxes.filter(b => b.checked).length;
          boxes[i].click(); const win = [...document.querySelectorAll(cs + ' > button')];
          return { i, was, n: boxes.length, now: p.querySelectorAll('.pgchecks input:checked').length, winOn: win.filter(c => c.classList.contains('on')).length, chip: document.querySelector(`.pgrow[data-for="${r}"] .pgchip`).textContent, open: !!TrussInputsPage.pop };
        }, [row, chips]);
        await q.waitForTimeout(100);
        check(L + `${row}: un-ticking a choice is live: the window's chip turns off, the row's chip reads ${t0.was - 1} of ${t0.n}, the pop-up stays open`,
          t0.now === t0.was - 1 && t0.winOn === t0.now && t0.chip === `${t0.now} of ${t0.n}` && t0.open, JSON.stringify(t0));
        const t1 = await q.evaluate(([r, cs, i]) => {
          const p = TrussInputsPage.pop, box = p.querySelectorAll('.pgchecks input[type=checkbox]')[i]; box.click();
          return { on: box.checked, winOn: [...document.querySelectorAll(cs + ' > button')][i].classList.contains('on'), chip: document.querySelector(`.pgrow[data-for="${r}"] .pgchip`).textContent };
        }, [row, chips, t0.i]);
        check(L + `${row}: ticking it again puts it back in the sweep (the row's chip as before)`, t1.on && t1.winOn && t1.chip === cb.chip, JSON.stringify(t1));
        await q.keyboard.press('Escape'); await q.waitForTimeout(100);
        const es2 = await q.evaluate(r => ({ pop: !!TrussInputsPage.pop, focus: document.activeElement.classList.contains('pgchip') && !!document.activeElement.closest(`.pgrow[data-for="${r}"]`) }), row);
        check(L + `${row}: Esc closes the checkbox pop-up, focus back on its chip`, !es2.pop && es2.focus, JSON.stringify(es2));
      }
      if (w === 1366 && theme === 'notebook-calc') await q.screenshot({ path: path.join(SHOTS, 'bpd53-inputs-page-1366x768-notebook-calc.png') });
    }
    if (w === 1440 && theme === 'blueprint') await q.screenshot({ path: path.join(SHOTS, 'bpd53-inputs-page-1440x900-blueprint.png') });
    // closing the page gives every control back where it was; the Inputs window keeps its sliders and from / to / step lines
    await q.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await q.keyboard.press('Escape'); await q.waitForTimeout(300);
    const back = await q.evaluate(() => {
      const it = document.createNodeIterator(document.getElementById('inputsPane'), NodeFilter.SHOW_COMMENT); let n = 0, x; while ((x = it.nextNode())) if (x.data === 'bpd53') n++;
      return { page: __shell.inputsPage, rows: document.querySelectorAll('.pgrow, .pgpop, .pghelp, .pgkey').length, marks: n, sliders: document.querySelectorAll('#inputsPane .slide .te-slider').length,
        home: ['height', 'swOnH', 'swH0', 'topShape', 'E', 'edgeBear', 'matNote', 'loadList'].map(id => { const e = document.getElementById(id); return id + '<' + (e.parentElement.id || e.parentElement.className); }).join(' ') };
    });
    check(L + 'closing the page gives every control back where it was; the window keeps its 11 sliders', !back.page && back.rows === 0 && back.marks === 0 && back.home === home && back.sliders === 11, JSON.stringify({ back, home }));
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- BPD-53 fixes (TE-B-1968; the Graphics Designer's MUSTs 1-3 and the UI Designer's MUST on #748 at 429314b), at the two sizes
  // where the whole page fits on one screen (UI-S3): every pop-up opens inside #inputsPane's area on screen and nothing scrolls; one plain
  // ⇄ key on every row; text at least 13 px, VT323 16 px (ART-T2); with slider look B the range pop-up is a calculator (ART-P7, ART-W12)
  for (const [theme, look] of [['notebook-calc-calc', 'a'], ['notebook-calc', 'a'], ['notebook-calc', 'b'], ['wireframe', 'b']]) for (const [w, h] of [[1366, 768], [1440, 900]]) {
    const L = `BPD-53 fixes ${w}x${h} ${theme} (slider ${look}): `, nb = theme.startsWith('notebook-calc'), calc = nb && (look === 'b' || theme === 'notebook-calc-calc');
    const q = await openPage(b, srv.url, { width: w, height: h }); await q.waitForTimeout(300);
    await q.evaluate(([t, l]) => { __shell.applyTheme(t); const e = document.getElementById('sliderLookSel'); e.value = l; e.dispatchEvent(new Event('change', { bubbles: true })); }, [theme, look]); await q.waitForTimeout(250);
    await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
    // every range chip and picker, one by one (a ⇄ that is off is turned on, which opens its pop-up)
    const pops = await q.evaluate(async () => {
      const P = document.getElementById('inputsPane'), bd = P.parentElement, out = [], wait = ms => new Promise(r => setTimeout(r, ms));
      for (const row of document.querySelectorAll('#inputsPane .pgrow:not([hidden])')) for (const kind of ['pick', 'range']) {
        const opener = row.querySelector(kind === 'pick' ? '.pgpick:not(:disabled)' : '.pgchip'); if (!opener) continue;
        const cb = row.querySelector('input.pg-sw, .pg-sw input');
        if (kind === 'range' && !cb.checked) cb.click(); else opener.click();
        await wait(20);
        const p = TrussInputsPage.pop, o = { row: row.dataset.for, kind, open: !!p };
        if (p) {
          const r = p.getBoundingClientRect(), v = bd.getBoundingClientRect(), c = getComputedStyle(p), R = row.getBoundingClientRect();
          o.in = r.top >= v.top && r.bottom <= v.bottom && r.left >= v.left && r.right <= v.right; o.y = [Math.round(r.top), Math.round(r.bottom), Math.round(v.top), Math.round(v.bottom)];
          o.scroll = bd.scrollHeight > bd.clientHeight + 1; o.clear = r.top >= R.bottom - 1 || r.bottom <= R.top + 1;
          o.bezel = parseFloat(c.borderTopWidth) >= 5 && c.borderTopColor === 'rgb(42, 45, 51)' && /data:image/.test(c.backgroundImage);
          const words = [...p.querySelectorAll('p, span.lbl, legend, .trio input, .trio span, .trio label')].filter(e => e.getClientRects().length).map(e => getComputedStyle(e));
          o.vt = words.every(s => s.fontFamily.startsWith('VT323') || s.fontFamily.startsWith('"VT323"')); o.min = Math.min(99, ...words.map(s => parseFloat(s.fontSize)));
        }
        out.push(o);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(5);
      }
      return out;
    });
    const ranges = pops.filter(o => o.kind === 'range'), brace = pops.find(o => o.row === 'd3Top' && o.kind === 'pick');
    check(L + `all ${pops.length} chips' and pickers' pop-ups open inside the cards' area, off their own row, and nothing scrolls (UI Designer MUST, UI-S3)`,
      pops.length >= 40 && pops.every(o => o.open && o.in && o.clear && !o.scroll), JSON.stringify(pops.filter(o => !(o.open && o.in && o.clear && !o.scroll))));
    check(L + 'Lateral bracing\'s pop-up opens over its row, whole', !!brace && brace.in && brace.clear, JSON.stringify(brace));
    if (calc) check(L + 'every range pop-up is a calculator: bezel frame, LCD ground, words and numbers in VT323 at 16 px or more (Graphics MUST 1, ART-P7, ART-W12)', ranges.length >= 20 && ranges.every(o => o.bezel && o.vt && o.min >= 16), JSON.stringify(ranges.filter(o => !(o.bezel && o.vt && o.min >= 16))));
    else check(L + 'no range pop-up is a calculator with slider A or outside the Notebook looks, and its text is 13 px or more (ART-W12, ART-T2)', ranges.length >= 20 && ranges.every(o => !o.bezel && o.min >= 13), JSON.stringify(ranges.filter(o => o.bezel || o.min < 13)));
    check(L + 'a choice\'s pop-up is never a calculator (ART-W12)', pops.filter(o => o.kind === 'pick').every(o => !o.bezel));
    // now with every ⇄ on, so every chip shows: the keys, the text sizes, and no label or row cut off
    const m = await q.evaluate(() => {
      const P = document.getElementById('inputsPane'), bd = P.parentElement, vis = e => e.getClientRects().length > 0, all = s => [...P.querySelectorAll(s)].filter(vis);
      const keys = [...new Set(all('.pg-sw').map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return [Math.round(r.width), Math.round(r.height), c.boxShadow, c.borderTopWidth, /url/.test(c.backgroundImage), getComputedStyle(e, '::before').fontWeight].join(' '); }))];
      const sz = s => Math.min(...all(s).map(e => parseFloat(getComputedStyle(e).fontSize)));
      return { keys, n: all('.pg-sw').length, chip: sz('.pgchip'), res: sz('.pgres'), sub: sz('.pgsub'), help: sz('.pghelp'), key: sz('.pgkey'), chips: all('.pgchip').length,
        rows: [...new Set(all('.pgrow').map(r => Math.round(r.getBoundingClientRect().height)))], out: all('.pgrow').filter(r => r.scrollWidth > r.clientWidth + 1).map(r => r.dataset.for),
        band: all('svg.te-catpic').map(e => Math.round(e.getBoundingClientRect().height)), over: bd.scrollHeight - bd.clientHeight };
    });
    check(L + 'one plain ⇄ key on every row: one size, no shadow, no picture ground, one weight (Graphics MUST 2)', m.n >= 25 && m.keys.length === 1 && / none 1px false 600$/.test(m.keys[0]), JSON.stringify(m.keys));
    check(L + 'chips and rule results 13 px or more, VT323 16 px; subtitles, help and key lines 13 px (Graphics MUST 3, ART-T2)', m.chips >= 20 && m.chip >= (nb ? 16 : 13) && m.res >= (nb ? 16 : 13) && m.sub >= 13 && m.help >= 13 && m.key >= 13, JSON.stringify(m));
    check(L + 'with every range chip showing the cards\' area still doesn\'t scroll, no row runs past its card, the band is 72 px or more (UI-S3)', m.over <= 1 && !m.out.length && m.band.every(x => x >= 72), JSON.stringify(m));
    // a pop-up with nothing to focus (Focused members at 'none') closes when Tab takes the focus off its opener (UI Designer's and QA's SHOULD)
    await q.focus('.pgrow[data-for="focusChips"] .pgpick'); await q.keyboard.press('Enter'); await q.waitForTimeout(80);
    const f0 = await q.evaluate(() => !!TrussInputsPage.pop && document.activeElement === document.querySelector('.pgrow[data-for="focusChips"] .pgpick'));
    await q.keyboard.press('Tab'); await q.waitForTimeout(80);
    const f1 = await q.evaluate(() => ({ pop: !!TrussInputsPage.pop, row: (document.activeElement.closest('.pgrow') || { dataset: {} }).dataset.for }));
    check(L + 'Tab off Focused members closes its empty pop-up, focus on the same row\'s next control', f0 && !f1.pop && f1.row === 'focusChips', JSON.stringify({ f0, f1 }));
    // Lateral bracing's pop-up holds the page's last Tab stop: Tab past it leaves the document (no relatedTarget), and the next control
    // on the page to take focus (past the last change's toast, if it still shows: UI-W10) closes the pop-up, so it is never left open over focused controls (QA's MUST at 6ef4305, WCAG 2.4.11)
    await q.focus('.pgrow[data-for="d3Top"] .pgpick'); await q.keyboard.press('Enter'); await q.waitForTimeout(80);
    const at = () => q.evaluate(() => { const p = TrussInputsPage.pop, a = document.activeElement; return { pop: !!p, in: !!p && p.contains(a), toast: !!a.closest('.te-toast, #toast'), at: a === document.body ? 'body' : a.id || a.className || a.tagName,
      covered: !!p && !p.contains(a) && ((r, s) => r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top)(a.getBoundingClientRect(), p.getBoundingClientRect()) }; });
    const g0 = await at(), walk = []; let g = g0;
    for (let i = 0; i < 40 && (g.in || g.toast || g.at === 'body'); i++) { await q.keyboard.press('Tab'); await q.waitForTimeout(30); g = await at(); walk.push(g.at); }
    check(L + 'Tab past Lateral bracing\'s last button and on to the next control on the page closes its pop-up, which covers nothing focused (QA MUST, WCAG 2.4.11)', g0.in && !g.in && !g.toast && g.at !== 'body' && !g.pop && !g.covered, JSON.stringify({ g0, g, walk }));
    if (w === 1366 && theme === 'notebook-calc-calc') { await q.click('.pgrow[data-for="height"] .pgchip'); await q.waitForTimeout(100); await q.screenshot({ path: path.join(SHOTS, 'bpd53-inputs-page-1366x768-calculator-range.png') }); }
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- UIE-22 (TE-B-1690; #215 step 8c-1): the Inputs sliders as TrussPieces sliders, look A or B (ART-W1, ART-W3, ART-W5,
  // ART-W6, ART-O6, UI-I1-I3, UI-I11); on by default since the Dev Lead's ruling on #711, ?sliders=0 turns them off ----------
  for (const scheme of ['light', 'dark']) {
    const q = await openPage(b, srv.url + '?sliders=1', { width: 1366, height: 768 }); await q.emulateMedia({ colorScheme: scheme });
    const L = `sliders (${scheme}): `;
    await q.waitForFunction(() => document.querySelectorAll('.te-slider[data-for]').length === 11, null, { timeout: 15000 });
    // no auto re-run: a sweep starting 700 ms after a range change grows the Sweep window, and at 1366 x 768 the fit rule folds Inputs
    await q.evaluate(() => { __dbg.S.autoRerun = false; document.querySelector('#topShape [data-v="parabola"]').click(); }); await q.waitForTimeout(200);
    const sl = (key, sel = '') => `.te-slider[data-for="${key}"]${sel}`;
    const one = (key) => q.evaluate(([k]) => { const el = document.querySelector(`.te-slider[data-for="${k}"]`), th = e => el.querySelector(`.th[data-end="${e}"]`);
      const vis = e => !th(e).hidden && th(e).getBoundingClientRect().height >= 24;
      return { look: el.dataset.look, swept: el.dataset.swept != null, over: el.dataset.over || '', wall: el.dataset.wall || '', ro: el.querySelector('.ro').textContent,
        val: +th('val').getAttribute('aria-valuenow'), from: +th('from').getAttribute('aria-valuenow'), to: +th('to').getAttribute('aria-valuenow'),
        vis: ['from', 'to', 'val'].filter(vis).join(','), S: __dbg.S[k], box: document.getElementById(k).value, focus: document.activeElement && document.activeElement.dataset.end || '' }; }, [key]);
    const ss = await q.evaluate(() => ({ n: document.querySelectorAll('.te-slider[data-for]').length, native: ['heightR', 'topEndR', 'curveR', 'botEndR', 'panelsR', 'ratioR', 'sideAngleR', 'deskPanelsR', 'overlapR', 'bookLenR', 'supportOffsetR'].every(id => { const r = document.getElementById(id); return r.hidden && r.tabIndex === -1; }), look: [...document.querySelectorAll('.te-slider[data-for]')].every(s => s.dataset.look === 'a') }));
    check(L + 'every Inputs slider (11) is a pieces slider, look A by default; the native ranges stay, hidden and out of the Tab order', ss.n === 11 && ss.native && ss.look, JSON.stringify(ss));
    // A, one value: the block moves the single value with the keys; the number box and the app follow
    await q.evaluate(() => { const c = document.getElementById('swOnH'); if (c.checked) c.click(); });
    let h = await one('height');
    const h0 = h.S;
    check(L + 'not swept: A shows one block (24 px tall), its readout says one value', !h.swept && h.vis === 'val' && h.ro === 'one value · not swept' && h.val === h0, JSON.stringify(h));
    await q.focus(sl('height', ' .th[data-end="val"]')); await q.keyboard.press('ArrowRight'); await q.waitForTimeout(150); h = await one('height');
    check(L + '→ on the block moves the single value one step; the box and the design follow', h.S === h0 + 1 && +h.box === h0 + 1 && h.val === h0 + 1, JSON.stringify(h));
    // a course rule is never clamped: End runs on to 120, past h ≤ 100, and the slider is marked (UI-I2)
    await q.keyboard.press('End'); await q.waitForTimeout(150); h = await one('height');
    check(L + 'End runs the height past the 100 mm course rule to 120, marked, never clamped (UI-I2)', h.S === 120 && h.val === 120 && h.over === 'rule', JSON.stringify(h));
    await q.keyboard.press('Home'); await q.waitForTimeout(150); const lo = (await one('height')).S;
    await q.keyboard.press('PageUp'); await q.keyboard.press('PageUp'); await q.keyboard.press('PageUp'); await q.keyboard.press('PageUp'); await q.waitForTimeout(150);
    h = await one('height');
    check(L + `Home goes to the lowest height the app takes (${lo}), then PageUp × 4 = 40 more (ten steps each)`, lo >= 0 && lo <= 20 && h.S === lo + 40 && h.val === lo + 40 && h.over === '', JSON.stringify(h));
    await q.fill('#height', '50'); await q.press('#height', 'Enter'); await q.waitForTimeout(150); h = await one('height');
    check(L + 'a value typed in the number box is painted on the slider (the app writes its own range)', h.S === 50 && h.val === 50, JSON.stringify(h));
    await q.focus(sl('height', ' .th[data-end="val"]'));
    await q.evaluate(() => { document.getElementById('swHs').value = '10'; document.getElementById('swHs').dispatchEvent(new Event('input', { bubbles: true })); });
    // Shift + → on A's block pulls the 'to' end out one step: the sweep is on, the other end stays at the single value
    await q.keyboard.press('Shift+ArrowRight'); await q.waitForTimeout(150); h = await one('height');
    let sw = await q.evaluate(() => ({ on: document.getElementById('swOnH').checked, f: document.getElementById('swH0').value, t: document.getElementById('swH1').value }));
    check(L + 'Shift + → on the block pulls the to end out: ⇄ on, from 50 → to 51, focus on the to end (UI-I11)', sw.on && sw.f === '50' && sw.t === '51' && h.swept && h.vis === 'from,to' && h.focus === 'to' && h.S === 50, JSON.stringify([h, sw]));
    await q.keyboard.press('PageUp'); await q.keyboard.press('PageUp'); await q.keyboard.press('PageUp'); await q.waitForTimeout(150); h = await one('height');
    sw = await q.evaluate(() => ({ f: document.getElementById('swH0').value, t: document.getElementById('swH1').value, s: document.getElementById('swHs').value }));
    check(L + 'PageUp on the to end moves only that end (to 81); the readout counts by the sweep step: 50 → 81 · step 10 = 4 values (Math, TE-B-1676)', sw.f === '50' && sw.t === '81' && h.ro === '50 → 81 · step 10 = 4 values', JSON.stringify([h, sw]));
    await q.keyboard.press('Shift+ArrowLeft'); await q.waitForTimeout(150);
    sw = await q.evaluate(() => ({ f: document.getElementById('swH0').value, t: document.getElementById('swH1').value }));
    check(L + 'Shift + ← on the to end moves the OTHER end (from 49)', sw.f === '49' && sw.t === '81', JSON.stringify(sw));
    // ⇄ and the block are one truth: ⇄ off closes A to its block at the single value, the range is remembered; ⇄ on opens it again
    await q.evaluate(() => document.getElementById('swOnH').click()); await q.waitForTimeout(150); h = await one('height');
    check(L + '⇄ off closes the stick to one block at the single value', !h.swept && h.vis === 'val' && h.val === 50, JSON.stringify(h));
    await q.evaluate(() => document.getElementById('swOnH').click()); await q.waitForTimeout(150); h = await one('height');
    check(L + '⇄ on opens the remembered range (49 → 81)', h.swept && h.from === 49 && h.to === 81 && h.vis === 'from,to', JSON.stringify(h));
    // pushing the ends together closes the block and turns ⇄ off; the single value becomes that value
    await q.focus(sl('height', ' .th[data-end="from"]')); await q.keyboard.press('End'); await q.waitForTimeout(150); h = await one('height');
    sw = await q.evaluate(() => document.getElementById('swOnH').checked);
    check(L + 'End on the from end meets the to end: the stick closes to one block at 81, ⇄ off, focus on the block', !h.swept && !sw && h.S === 81 && h.val === 81 && h.focus === 'val' && h.ro === 'one value · not swept', JSON.stringify([h, sw]));
    // the mouse: drag the block apart to the left; the from end goes where it's dropped, the to end stays at the single value
    { const r = await q.evaluate(k => { const s = document.querySelector(`.te-slider[data-for="${k}"]`).getBoundingClientRect(), t = document.querySelector(`.te-slider[data-for="${k}"] .th[data-end="val"]`).getBoundingClientRect(); return { x: t.left + t.width / 2, y: t.top + t.height / 2, w: s.width }; }, 'height');
      await q.mouse.move(r.x, r.y); await q.mouse.down(); await q.mouse.move(r.x - r.w / 6, r.y, { steps: 6 }); await q.mouse.up(); await q.waitForTimeout(150); }
    h = await one('height'); sw = await q.evaluate(() => ({ on: document.getElementById('swOnH').checked, f: +document.getElementById('swH0').value, t: +document.getElementById('swH1').value }));
    check(L + 'dragging the block left pulls the from end out: ⇄ on, to stays at 81, from about 20 lower', sw.on && sw.t === 81 && sw.f >= 55 && sw.f <= 66 && h.swept && h.S === 81, JSON.stringify([h, sw]));
    // a model limit is a wall: Δh stops at h (UI-I3), with the keys
    await q.evaluate(() => { const n = document.getElementById('height'); n.value = '40'; n.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(200);
    await q.focus(sl('topEnd', ' .th[data-end="val"]')); await q.keyboard.press('End'); await q.waitForTimeout(150);
    let t = await one('topEnd');
    check(L + 'Δh stops at the grey wall at h = 40 (UI-I3), the wall drawn as a zone', t.S === 40 && t.val === 40 && t.wall === 'hi' && await q.evaluate(() => !!document.querySelector('.te-slider[data-for="topEnd"] .zone.wall[data-side="hi"]')), JSON.stringify(t));
    // UI-I11 default range (ui-spec 1.5.33; UI Designer MUST on #711): ⇄ on from a single-point range opens one sweep step above the
    // value, or below it at the slider's end, so ⇄ on never leaves A closed. Red on 9128afe: the block stayed closed, 'not swept'.
    for (const [key, k, v, f, t, ro] of [['ratio', 'R', 1, 1, 1.1, '1 → 1.1 · step 0.1 = 2 values'], ['sideAngle', 'A', 90, 80, 90, '80 → 90 · step 10 = 2 values'], ['supportOffset', 'S', 0, 0, 10, '0 → 10 · step 10 = 2 values']]) {
      await q.evaluate(([key, k, v]) => { const c = document.getElementById('swOn' + k); if (c.checked) c.click();
        const n = document.getElementById(key); n.value = String(v); n.dispatchEvent(new Event('change', { bubbles: true }));
        for (const id of ['sw' + k + '0', 'sw' + k + '1']) { const b2 = document.getElementById(id); b2.value = String(v); b2.dispatchEvent(new Event('input', { bubbles: true })); } }, [key, k, v]);
      await q.waitForTimeout(100);
      await q.evaluate(k => document.getElementById('swOn' + k).click(), k); await q.waitForTimeout(150);
      const r = await one(key), b2 = await q.evaluate(k => ({ on: document.getElementById('swOn' + k).checked, f: +document.getElementById('sw' + k + '0').value, t: +document.getElementById('sw' + k + '1').value }), k);
      check(L + `${key} ${v} → ${v}: ⇄ on opens the default range ${f} → ${t} (2 values), the stick open, never 'not swept' (UI-I11)`, b2.on && b2.f === f && b2.t === t && r.swept && r.vis === 'from,to' && r.ro === ro && r.S === v, JSON.stringify([r, b2]));
      await q.evaluate(k => document.getElementById('swOn' + k).click(), k); await q.waitForTimeout(100);
    }
    // UI Designer and QA MUST on #711 at fbeca2b: ⇄ turned by a REAL click or Space (dispatched by the browser, so microtasks run between
    // listeners) must leave the slider, its handles and their aria-valuetext in the same state as ⇄. Red on fbeca2b: the opposite state.
    for (const [key, k, how] of [['ratio', 'R', 'click'], ['ratio', 'R', 'Space'], ['height', 'H', 'click'], ['height', 'H', 'Space']]) {
      await q.evaluate(k => { const c = document.getElementById('swOn' + k); if (c.checked) c.click(); }, k); await q.waitForTimeout(100);
      const turn = async () => { if (how === 'click') await q.click('#swOn' + k, { force: true }); else { await q.focus('#swOn' + k); await q.keyboard.press('Space'); } await q.waitForTimeout(150); };
      const at = () => q.evaluate(([key, k]) => { const el = document.querySelector(`.te-slider[data-for="${key}"]`), th = e => el.querySelector(`.th[data-end="${e}"]`);
        return { on: document.getElementById('swOn' + k).checked, swept: el.dataset.swept != null, ro: el.querySelector('.ro').textContent, vis: ['from', 'to', 'val'].filter(e => !th(e).hidden).join(','),
          vt: (th('val').hidden ? '' : th('val').getAttribute('aria-valuetext') || '') + '|' + (th('from').hidden ? '' : th('from').getAttribute('aria-valuetext') || '') }; }, [key, k]);
      await turn(); let a = await at();
      check(L + `${key}: ⇄ on by a real ${how}: the slider opens with ⇄ (from and to handles, a range readout, nothing says 'not swept')`, a.on && a.swept && a.vis === 'from,to' && !/not swept/.test(a.ro + a.vt), JSON.stringify(a));
      await turn(); a = await at();
      check(L + `${key}: ⇄ off by a real ${how}: the slider closes with ⇄ (one block, 'one value · not swept', its valuetext says so)`, !a.on && !a.swept && a.vis === 'val' && a.ro === 'one value · not swept' && /not swept/.test(a.vt), JSON.stringify(a));
    }
    // Physics on #711: Δh steps as its number box does (0.5 mm), so 12.5 reads 12.5 on the slider
    await q.evaluate(() => { const n = document.getElementById('topEnd'); n.value = '12.5'; n.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(150);
    t = await one('topEnd');
    check(L + 'Δh 12.5 mm reads 12.5 on the slider (it steps by the box\'s 0.5 mm)', t.val === 12.5 && t.S === 12.5, JSON.stringify(t));
    await q.focus(sl('topEnd', ' .th[data-end="val"]')); await q.keyboard.press('ArrowRight'); await q.waitForTimeout(150); t = await one('topEnd');
    check(L + '→ on Δh moves it one 0.5 mm step (13)', t.val === 13 && t.S === 13, JSON.stringify(t));
    // panels can't be swept by a range (chips): its block moves the value with the mouse and Shift + → doesn't pull it apart
    await q.focus(sl('panels', ' .th[data-end="val"]')); const p0 = (await one('panels')).S; await q.keyboard.press('Shift+ArrowRight'); await q.waitForTimeout(150);
    t = await one('panels');
    check(L + 'panels (swept by chips, not a range): Shift + → moves the value, never opens a stick', !t.swept && t.S === Math.min(12, p0 + 1), JSON.stringify(t));
    // the setting: B, the calculator look, from ☰ › Look and controls; three handle shapes; it survives a reload and is never in the bridge
    await q.evaluate(() => { const s = document.getElementById('sliderLookSel'); s.value = 'b'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(200);
    await q.evaluate(() => { const c = document.getElementById('swOnH'); if (!c.checked) c.click(); }); await q.waitForTimeout(150);
    h = await one('height');
    const shapes = await q.evaluate(() => ['from', 'to', 'val'].map(e => { const s = getComputedStyle(document.querySelector(`.te-slider[data-for="height"] .th[data-end="${e}"]`)); return [s.width, s.borderLeftWidth, s.borderRightWidth, s.backgroundColor].join(' '); }));
    check(L + 'B: the setting rebuilds every slider as B; swept it shows three different handle shapes, each 24 px tall (ART-W5)', h.look === 'b' && h.swept && h.vis === 'from,to,val' && new Set(shapes).size === 3, JSON.stringify([h, shapes]));
    await q.focus(sl('height', ' .th[data-end="from"]')); const f0 = h.from, t0 = h.to; await q.keyboard.press('Shift+ArrowLeft'); await q.waitForTimeout(150); h = await one('height');
    check(L + 'B: the same keys: Shift + ← on the from end moves the to end', h.from === f0 && h.to === t0 - 1, JSON.stringify(h));
    if (scheme === 'light') {   // the bridge file and its code, as RMA-48 does it (files.mjs)
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uie22-'));
      const saveB = async tag => { const dl = q.waitForEvent('download'); await q.click('#dockBtn'); await q.click('#dockMenu [data-click="saveBridge"]');
        await q.waitForSelector('#saveModal:not([hidden])'); await q.uncheck('#saveAsDesign'); await q.click('#saveGo'); const f = path.join(tmp, tag + '.bridge.json'); await (await dl).saveAs(f);
        await q.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; })); await q.waitForTimeout(300); return JSON.parse(fs.readFileSync(f, 'utf8')); };
      const withB = await saveB('b');
      await q.evaluate(() => { const s = document.getElementById('sliderLookSel'); s.value = 'a'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(150);
      const withA = await saveB('a');
      await q.evaluate(() => { const s = document.getElementById('sliderLookSel'); s.value = 'b'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(150);
      check(L + 'the setting is never in a saved bridge file, and flipping it keeps the same bridge code', !('sliderLook' in withB.bridge) && !('sliderLook' in withA.bridge) && withA.bridgeCode === withB.bridgeCode, `${withB.bridgeCode} ${withA.bridgeCode}`);
    }
    check(L + 'the setting is a screen setting, S.sliderLook = b', await q.evaluate(() => __dbg.S.sliderLook === 'b'));
    await q.reload({ waitUntil: 'load' }); await q.waitForFunction(() => document.querySelectorAll('.te-slider[data-for]').length === 11, null, { timeout: 15000 });
    check(L + 'the setting survives a reload: every slider comes back as B', await q.evaluate(() => [...document.querySelectorAll('.te-slider[data-for]')].every(s => s.dataset.look === 'b') && document.getElementById('sliderLookSel').value === 'b'));
    // the Calculator window: A never draws on an LCD, so with A picked the sliders there are B (ART-W6, UI-T5)
    await q.evaluate(() => { const s = document.getElementById('sliderLookSel'); s.value = 'a'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(150);
    const calc = await q.evaluate(async () => { const was = document.getElementById('stage').dataset.theme; __shell.previewTheme('notebook-calc-calc'); await new Promise(r => setTimeout(r, 200));
      const inCalc = [...document.querySelectorAll('.te-slider[data-for]')].map(s => s.dataset.look); __shell.previewTheme(was); await new Promise(r => setTimeout(r, 200));
      return { inCalc: [...new Set(inCalc)].join(), back: [...new Set([...document.querySelectorAll('.te-slider[data-for]')].map(s => s.dataset.look))].join() }; });
    check(L + 'on the Calculator screen the sliders are B with A picked; back on the wood they are A again', calc.inCalc === 'b' && calc.back === 'a', JSON.stringify(calc));
    await q.screenshot({ path: path.join(SHOTS, `sliders-inputs-${scheme}.png`) });
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // the flag (Dev Lead ruling on #711): on by default; ?sliders=0 leaves the app's own native ranges, shown and in the Tab order
  {
    const d = await openPage(b, srv.url, { width: 1366, height: 768 });
    await d.waitForFunction(() => document.querySelectorAll('.te-slider[data-for]').length === 11, null, { timeout: 15000 }).catch(() => {});
    const on = await d.evaluate(() => ({ flag: window.TE_FLAGS.sliders, n: document.querySelectorAll('.te-slider[data-for]').length, hid: document.getElementById('heightR').hidden,
      lab: (h => h && [h.id, h.getAttribute('aria-labelledby'), h.getAttribute('aria-label')])(document.querySelector('.te-slider[data-for="topEnd"] .th[data-end="val"]')) }));
    check('sliders: on with no flag in the address: 11 pieces sliders, the native ranges hidden', on.flag === true && on.n === 11 && on.hid, JSON.stringify(on));
    check('sliders: a value handle whose range had a caption id takes it by reference (#topEndSlider, aria-labelledby topEndLab, no aria-label; RMA-57)', JSON.stringify(on.lab) === JSON.stringify(['topEndSlider', 'topEndLab', null]), JSON.stringify(on.lab));
    // QA MUST on #711 (ART-C1, WCAG 1.4.3): A's end-value numbers (.ev) and the readout (.ro) read at 4.5:1 or better in every theme.
    // The text colour is laid over the backgrounds stacked under the slider (each one composited, see-through ones included) on white.
    await d.evaluate(() => { const c = document.getElementById('swOnH'); if (!c.checked) c.click(); }); await d.waitForTimeout(150);
    const themes = await d.evaluate(() => __shell.themes.map(t => t.id));
    for (const th of themes) {
      await d.evaluate(t => __shell.applyTheme(t), th); await d.waitForTimeout(250);
      const r = await d.evaluate(() => {
        const rgba = c => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] == null ? 1 : +m[3] }; };
        const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
        const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
        const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c.a > 0) st.push(c); if (c.a >= 1) break; }
          return st.reverse().reduce((acc, c) => over(c, acc), { r: 255, g: 255, b: 255, a: 1 }); };
        const ratio = el => { const bg = bgOf(el.parentElement), fg = over(rgba(getComputedStyle(el).color), bg), a = lum(fg), b2 = lum(bg); return (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05); };
        const s = document.querySelector('.te-slider[data-for="height"]');
        if (!s) return null;
        const evs = [...s.querySelectorAll('.ev')].filter(e => !e.hidden);
        return { look: s.dataset.look, ev: evs.length ? Math.min(...evs.map(ratio)) : null, ro: ratio(s.querySelector('.ro')) };
      });
      const okEv = !r || r.look !== 'a' || (r.ev != null && r.ev >= 4.5);
      check(`sliders: ${th}: A's end-value numbers (.ev) and the readout (.ro) read at 4.5:1 or better (ART-C1)`, !!r && okEv && r.ro >= 4.5, JSON.stringify(r));
    }
    // Graphics ART-C2 + QA WCAG 1.4.11 MUST on #711: B's value key's outer edge is 3:1 or better against the ground under the slider,
    // in every theme, light and dark (red on 9128afe: Blueprint 1.36:1). The edge is the key's border colour.
    await d.evaluate(() => { const s = document.getElementById('sliderLookSel'); s.value = 'b'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await d.waitForTimeout(200);
    for (const scheme of ['light', 'dark']) {
      await d.emulateMedia({ colorScheme: scheme });
      for (const th of themes) {
        await d.evaluate(t => __shell.applyTheme(t), th); await d.waitForTimeout(250);
        const r = await d.evaluate(() => {
          const P = window.TrussPieces, rgba = c => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] == null ? 1 : +m[3] }; };
          const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
          const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c.a > 0) st.push(c); if (c.a >= 1) break; }
            return st.reverse().reduce((acc, c) => over(c, acc), { r: 255, g: 255, b: 255, a: 1 }); };
          const out = [];
          for (const s of document.querySelectorAll('.te-slider[data-for]')) {
            const k = s.querySelector('.th[data-end="val"]'), g = bgOf(s.parentElement), cs = getComputedStyle(k);
            out.push({ key: s.dataset.for, look: s.dataset.look, edge: P.contrast(cs.borderTopColor, `rgb(${g.r},${g.g},${g.b})`), w: parseFloat(cs.borderTopWidth) });
          }
          return out.sort((a, b) => a.edge - b.edge)[0];
        });
        check(`sliders: ${th} (${scheme}): B's value key's 2 px edge is 3:1 or better against its ground (ART-C2, WCAG 1.4.11)`, !!r && r.look === 'b' && r.w >= 2 && r.edge >= 3, JSON.stringify(r));
      }
    }
    await d.emulateMedia({ colorScheme: 'light' });
    await d.evaluate(() => { const s = document.getElementById('sliderLookSel'); s.value = 'a'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await d.waitForTimeout(150);
    check('sliders: no page errors (flag on by default)', d.errs.length === 0, d.errs.slice(0, 3).join(' | '));
    await d.close();
    const o = await openPage(b, srv.url + '?sliders=0', { width: 1366, height: 768 }); await o.waitForTimeout(500);
    const off = await o.evaluate(() => ({ flag: window.TE_FLAGS.sliders, n: document.querySelectorAll('.te-slider[data-for]').length, hid: document.getElementById('heightR').hidden, ti: document.getElementById('heightR').tabIndex }));
    check('sliders: ?sliders=0 turns them off: no pieces sliders, the native ranges shown and in the Tab order', off.flag === false && off.n === 0 && !off.hid && off.ti === 0, JSON.stringify(off));
    await o.close();
  }

  // ---------- BPD-79 (TE-B-2188, #131; UI-I1, UI-I5): in the Inputs WINDOW a swept range says how many of its values run, in the readout
  // under the slider and in what its handles say; the numbers are sweepAsked()'s, as on the Inputs page's range chip ----------
  {
    const q = await openPage(b, srv.url, { width: 1366, height: 768 }), L = 'asked and run in the window: ';
    await q.waitForFunction(() => document.querySelectorAll('.te-slider[data-for]').length === 11, null, { timeout: 15000 });
    await q.evaluate(() => { __dbg.S.autoRerun = false; for (const k of ['H', 'S', 'A', 'P']) { const c = document.getElementById('swOn' + k); if (c.checked) c.click(); } });
    const range = (k, f, t, s) => q.evaluate(([k, ...v]) => ['0', '1', 's'].forEach((e, i) => { const x = document.getElementById('sw' + k + e); x.value = String(v[i]); x.dispatchEvent(new Event('input', { bubbles: true })); }), [k, f, t, s]);
    const press = async id => { await q.focus('#' + id); await q.keyboard.press('Space'); await q.waitForTimeout(120); };   // a real key press, as a person turns ⇄ on
    const says = key => q.evaluate(k => { const el = document.querySelector(`.te-slider[data-for="${k}"]`), ro = el.querySelector('.ro'), v = e => el.querySelector(`.th[data-end="${e}"]`).getAttribute('aria-valuetext');
      const g = document.createRange(); g.selectNodeContents(ro); const w = g.getBoundingClientRect(), box = el.getBoundingClientRect();   // shown: the words stay between the slider's ends, so the window never cuts them
      return { ro: ro.textContent, from: v('from'), to: v('to'), seen: box.width > 0, cut: ro.scrollWidth > ro.clientWidth || w.left < box.left - 1 || w.right > box.right + 1 }; }, key);
    const is = (s, words, from, to) => s.ro === words && s.from === `${from}, ${words}` && s.to === `${to}, ${words}` && !s.cut;
    await range('H', 10, 100, 0.1); await press('swOnH'); let s = await says('height');
    check(L + "h 10 to 100 by 0.1, ⇄ on by Space: '= 400 of 901 values' in the readout and on both handles, not cut", is(s, '10 → 100 · step 0.1 = 400 of 901 values', 10, 100), JSON.stringify(s));
    await range('H', 10, 100, 10); await q.waitForTimeout(120); s = await says('height');
    check(L + "h 10 to 100 by 10: all of them run, so '= 10 values' as before", is(s, '10 → 100 · step 10 = 10 values', 10, 100), JSON.stringify(s));
    await range('S', 0, 100, 10); await press('swOnS'); s = await says('supportOffset');
    // BPD-80 (TE-B-2198, #131; UI-I1 1.5.57): the words give the range asked, also where the slider's own end stops at a wall (50, and 120 for h)
    check(L + "support distance 0 to 100 by 10: '0 → 100 · step 10 = 6 of 11 values' in the readout and on both handles, the 'to' handle at its wall, 50", is(s, '0 → 100 · step 10 = 6 of 11 values', 0, 50), JSON.stringify(s));
    for (const [f, t] of [[0, 130], [130, 0]]) {
      await range('H', f, t, 10); await q.waitForTimeout(120); s = await says('height');
      check(L + `h ${f} to ${t} by 10: '0 → 130 · step 10 = 14 values' in the readout and on both handles, the 'to' handle at the slider's end, 120`, is(s, '0 → 130 · step 10 = 14 values', 0, 120), JSON.stringify(s));
    }
    await range('H', 0, 130, 10); await q.waitForTimeout(120); await q.focus('.te-slider[data-for="height"] .th[data-end="to"]'); await q.keyboard.press('ArrowLeft'); await q.waitForTimeout(120); s = await says('height');
    check(L + "then ← on the to end: the line follows the handle, '0 → 119 · step 10 = 12 values'", is(s, '0 → 119 · step 10 = 12 values', 0, 119), JSON.stringify(s));
    // BPD-81 (TE-B-2206, #131; UI-I1 1.5.59): a range wholly past the wall is still a range, both ends together at the wall; 'not swept' is for ⇄ off
    const shut = key => q.evaluate(k => { const el = document.querySelector(`.te-slider[data-for="${k}"]`), v = el.querySelector('.th[data-end="val"]'); return { ro: el.querySelector('.ro').textContent, val: !v.hidden && v.getAttribute('aria-valuetext'), ends: [...el.querySelectorAll('.th[data-end="from"], .th[data-end="to"]')].filter(n => !n.hidden).length }; }, key);
    for (const [k, key, name, r, words, at] of [['S', 'supportOffset', 'support distance', [60, 100, 10], '60 → 100 · step 10 = 1 of 5 values', 50], ['H', 'height', 'h', [125, 140, 5], '125 → 140 · step 5 = 4 values', 120]]) {
      await range(k, ...r); await q.waitForTimeout(120); s = await says(key); const on = await shut(key);
      check(L + `${name} ${r[0]} to ${r[1]}, all past the slider's end: '${words}' in the readout and on both handles, both at ${at}, no block (UI-I1)`, is(s, words, at, at) && on.ends === 2 && !on.val, JSON.stringify([s, on]));
      await press('swOn' + k); const off = await shut(key);
      check(L + `${name}: ⇄ off, the block says 'one value · not swept' as before`, off.ro === 'one value · not swept' && /, one value, not swept$/.test(off.val) && off.ends === 0, JSON.stringify(off));
      await press('swOn' + k);
    }
    for (const look of ['b', 'a']) {   // BPD-83 (UI-I1): a range of one value says '1 value', on both looks; '1 of 5 values' above stays
      await q.evaluate(l => { __dbg.S.sliderLook = l; document.dispatchEvent(new CustomEvent('te-slider-look')); }, look); await range('H', 60, 60, 10); await q.waitForTimeout(150); s = await says('height');
      check(L + `slider ${look.toUpperCase()}: h 60 to 60 reads '60 → 60 · step 10 = 1 value', on the line and in both handles' words`, is(s, '60 → 60 · step 10 = 1 value', 60, 60), JSON.stringify(s));
    }
    {   // the two ends lie on one spot there; the mouse gets the one that can move
      const el = q.locator('.te-slider[data-for="supportOffset"]'); await el.scrollIntoViewIfNeeded(); await q.waitForTimeout(100);
      const x = await el.locator('.th[data-end="from"]').boundingBox(); if (x) { await q.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await q.mouse.down(); await q.mouse.move(x.x - 60, x.y + 12, { steps: 4 }); await q.mouse.up(); } await q.waitForTimeout(120);
      const r = await q.evaluate(() => ({ on: document.getElementById('swOnS').checked, f: +document.getElementById('swS0').value, t: document.getElementById('swS1').value }));
      check(L + "both ends at the wall: a drag to the left moves the from end, 'to' stays 100 and ⇄ on", !!x && r.on && r.f < 50 && r.t === '100', JSON.stringify(r));
    }
    // the mono themes: the longer words are wider than the slider, and their first number was cut off at the window's left edge
    for (const [f, t, st] of [[10, 100, 0.1], [12, 87, 0.125]]) {
      await range('H', f, t, st); await q.evaluate(() => __shell.previewTheme('wireframe')); await q.waitForTimeout(200); s = await says('height');
      check(L + `Wireframe: '${s.ro}' isn't cut`, s.seen && !s.cut && / = 400 of \d+ values$/.test(s.ro), JSON.stringify(s));
    }
    await q.evaluate(() => { const d = document.getElementById('g-geo'); d.open = false; }); await range('H', 10, 100, 0.1); await q.waitForTimeout(150);
    await q.evaluate(() => { const d = document.getElementById('g-geo'); d.open = true; }); await q.waitForTimeout(150); s = await says('height');
    check(L + "Wireframe: nor when it was painted while its group was closed", s.seen && !s.cut && is(s, '10 → 100 · step 0.1 = 400 of 901 values', 10, 100), JSON.stringify(s));
    await q.evaluate(() => __shell.previewTheme('notebook-calc')); await q.waitForTimeout(150);
    // moving an end by key counts the new range at once: 10 → 99 by 0.1 asks for 891
    await range('H', 10, 100, 0.1); await q.focus('.te-slider[data-for="height"] .th[data-end="to"]'); await q.keyboard.press('ArrowLeft'); await q.waitForTimeout(120); s = await says('height');
    check(L + "← on the to end: '10 → 99 · step 0.1 = 400 of 891 values'", is(s, '10 → 99 · step 0.1 = 400 of 891 values', 10, 99), JSON.stringify(s));
    // the count follows what else decides it: with Warren the only pattern in the sweep, no design reads the side angle
    await range('A', 50, 90, 10); await press('swOnA'); await press('swOnP');
    const chips = q.locator('.swblock[data-k="P"] button');
    for (let i = 0; i < await chips.count(); i++) { const c = await chips.nth(i).evaluate(e => ({ warren: /warren/i.test(e.textContent), on: e.classList.contains('on') })); if (c.warren !== c.on) { await chips.nth(i).focus(); await q.keyboard.press('Enter'); } }
    await q.waitForTimeout(120); s = await says('sideAngle');
    check(L + "a pattern chip changes the side angle's count: '= 0 of 5 values' with Warren alone", is(s, '50 → 90 · step 10 = 0 of 5 values', 50, 90), JSON.stringify(s));
    await press('swOnP'); s = await says('sideAngle');
    check(L + "and '= 5 values' again once the patterns aren't swept", is(s, '50 → 90 · step 10 = 5 values', 50, 90), JSON.stringify(s));
    // BPD-81, on a phone: a line wider than the slider takes the range chip's short form, never cut; the handles keep the full words
    await range('H', 0, 130, 10); await range('S', 0, 100, 10); await q.setViewportSize({ width: 390, height: 844 }); await q.evaluate(() => __shell.setState('inputs', 'W'));
    for (const th of ['notebook-calc', 'wireframe']) {
      await q.evaluate(t => __shell.previewTheme(t), th); await q.waitForTimeout(300); const h = await says('height');
      check(L + `390 x 844, ${th}: h 0 to 130 reads '0→130 · 14', whole; the handles say all of it`, h.seen && !h.cut && h.ro === '0→130 · 14' && h.to === '120, 0 → 130 · step 10 = 14 values', JSON.stringify(h));
    }
    s = await says('supportOffset');
    check(L + "390 x 844, wireframe: support distance 0 to 100 reads '0→100 · 6 of 11', inside its slider", s.seen && !s.cut && s.ro === '0→100 · 6 of 11' && s.to === '50, 0 → 100 · step 10 = 6 of 11 values', JSON.stringify(s));
    // in a 90 px slider, so that the short form is too wide in any mono font (CI's fonts differ from a person's)
    await range('H', 12.5, 130.25, 0.125); await q.evaluate(() => { document.querySelector('.te-slider[data-for="height"]').style.maxWidth = '90px'; }); await q.waitForTimeout(200); s = await says('height');
    check(L + "390 x 844, wireframe, a 90 px slider: where the short form is too wide as well, only the count, '400 of 943'", s.seen && !s.cut && s.ro === '400 of 943' && / = 400 of 943 values$/.test(s.to), JSON.stringify(s));
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- BPD-47 (#215 step 8b-3; UI-S3, UI-I6, ART-H1 to H4, TE-B-1787): each card on the full-screen Inputs page shows its theme's
  // category picture, and touching an input lights its parts. Notebook + Calculator, light and dark, at 1440 x 900 with the page open.
  {
    const PIC = { 'g-shape': 1, 'g-geo': 1, 'g-desk': 1, 'g-loads': 1, 'g-sticks': 1, 'g-mat': 1, 'g-rules': 1, 'g-3d': 1 };   // BPD-53: Sticks and Material are two cards, one picture each
    const lit = q => q.evaluate(() => [...document.querySelectorAll('#inputsPane svg.te-catpic g.lit')].map(g => g.closest('details.grp').id + ':' + g.getAttribute('data-in')));
    const books = q => q.evaluate(() => { const s = document.querySelector('#g-loads svg.te-catpic[data-cat="load"]'); if (!s) return -1;
      return [...s.querySelectorAll('g[data-in], g[data-book-copy]')].filter(g => (g.hasAttribute('data-book-copy') || /(^|\s)book\d+(\s|$)/.test(g.getAttribute('data-in'))) && g.getAttribute('display') !== 'none').length; });
    const setBox = (q, id, v) => q.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
    for (const scheme of ['light', 'dark']) {
      const L = `BPD-47 Notebook + Calculator ${scheme}: `;
      const q = await openPage(b, srv.url, { width: 1440, height: 900 }); await q.emulateMedia({ colorScheme: scheme }); await q.waitForTimeout(600);
      await q.evaluate(() => __shell.applyTheme('notebook-calc')); await q.waitForTimeout(300);
      const inWin = await q.evaluate(() => [...document.querySelectorAll('#inputsPane svg.te-catpic')].filter(s => s.getBoundingClientRect().width > 0).length);
      check(L + 'in the Inputs window no picture shows (the window stays as it is)', inWin === 0, String(inWin));
      await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
      const cards = await q.evaluate(PIC => Object.keys(PIC).map(id => { const d = document.getElementById(id), s = [...d.querySelectorAll('svg.te-catpic')];
        const sum = d.querySelector(':scope > summary'), first = s[0];
        return { id, n: s.length, want: PIC[id], ok: s.every(x => x.getAttribute('role') === 'img' && String(x.getAttribute('aria-label') || '').trim() !== '' && x.getBoundingClientRect().width > 0 && !x.hasAttribute('tabindex')),
          under: !!first && first.getBoundingClientRect().top >= sum.getBoundingClientRect().bottom - 1 && first.closest('.catpics').previousElementSibling === sum }; }), PIC);
      check(L + 'every card has exactly one picture (Sticks and Material one each since BPD-53), role=img with its own aria-label, shown, under the title, not a Tab stop (ART-H1)',
        cards.every(c => c.n === c.want && c.ok && c.under), JSON.stringify(cards.filter(c => !(c.n === c.want && c.ok && c.under))));
      // the Future Vision Lead's MUST on #748 at 6044c40: each picture fills its band, the card's width less the band's 8 px sides, never
      // a thumbnail centred in an empty band; every band in a row of cards is the same height. The band is the picture's own 300 x 120
      // shape unless four columns would then be taller than the stage (UI-S3: one screen at 1366 x 768 and up), when fitPics makes it
      // shorter by just what is over: at 1440 x 900 and 1857 x 960 it is still most of the full height. The FVL's MUST on #748 at
      // cef86fd ((b), TE-B-1909): at 1366 x 768 the band is never under 72 px; the rows give way first (pg-tight, an 18 px pitch), and
      // the bands in a row are level (their tops line up: the title rows are one height, Pass rules' chip at the band's top right).
      for (const [w, h, minR] of [[1857, 960, 0.3], [1440, 900, 0.3], [1366, 768, 0]]) {
        await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(500);
        const band = await q.evaluate(() => [...document.querySelectorAll('#inputsPane > details.grp')].map(d => { const c = d.getBoundingClientRect(), s = d.querySelector('svg.te-catpic'), r = s && s.getBoundingClientRect();
          return { id: d.id, top: Math.round(c.top), cw: Math.round(c.width), pw: r ? Math.round(r.width) : 0, ph: r ? Math.round(r.height) : 0, pt: r ? Math.round(r.top) : 0 }; }));
        const fit = await q.evaluate(() => { const bd = document.getElementById('inputsPane').parentElement; return { over: bd.scrollHeight - bd.clientHeight, doc: document.scrollingElement.scrollHeight, ih: innerHeight }; });
        const rowsH = {}, rowsT = {}; band.forEach(c => { (rowsH[c.top] = rowsH[c.top] || []).push(c.ph); (rowsT[c.top] = rowsT[c.top] || []).push(c.pt); });
        const spread = o => Object.values(o).every(a => Math.max(...a) - Math.min(...a) <= 1);
        check(L + `${w}x${h}: every picture fills its card's band (width ≥ card − 24 px, height ≤ its 300 x 120 shape, ≥ 72 px${minR ? ' and ≥ 0.3 of the width' : ''}), the same height and level across each row, and the page still fits (FVL MUSTs on #748, UI-S3)`,
          band.every(c => c.pw >= c.cw - 24 && c.ph <= c.pw * 0.4 + 1 && c.ph >= Math.max(72, c.pw * minR)) && spread(rowsH) && spread(rowsT) && fit.over <= 0 && fit.doc === fit.ih,
          JSON.stringify({ fit, band: band.map(c => `${c.id} ${c.cw}:${c.pw}x${c.ph}@${c.pt}`) }));
        if (w === 1366) {
          // the rows gave way first: an 18 px pitch (never under), the card's words still whole; Pass rules' chip sits in the band's top
          // right, clear of the centred picture and inside its card, on its words (UI-A18), and the subtitle still shows whole
          const tight = await q.evaluate(() => { const p = document.getElementById('inputsPane'), g = document.getElementById('g-rules'), c = g.querySelector('summary .rulechip'),
            s = g.querySelector('svg.te-catpic'), sub = g.querySelector('summary .pgsub'), k = c.getBoundingClientRect(), r = s.getBoundingClientRect(), d = g.getBoundingClientRect(), pw = Math.min(r.width, r.height * 2.5);
            const rows = [...p.querySelectorAll('.pgrow')].filter(x => x.offsetHeight).map(x => x.getBoundingClientRect().height);
            return { cls: p.className, minRow: Math.min(...rows), maxRow: Math.max(...rows), clear: k.left >= r.left + (r.width + pw) / 2 && k.top >= r.top - 1 && k.bottom <= r.bottom && k.right <= d.right,
              txt: c.textContent.trim(), sub: sub.scrollWidth <= sub.clientWidth + 1, cut: [...p.querySelectorAll('.pgrow>.lbl')].filter(l => l.offsetWidth && l.scrollWidth > l.clientWidth + 1).map(l => l.textContent) }; });
          check(L + '1366x768: the rows gave way first (pitch 18 px, no label cut), and Pass rules\' chip sits at its band\'s top right, clear of the picture, its subtitle whole (FVL MUST and SHOULD on #748 at cef86fd)',
            /pg-tight/.test(tight.cls) && tight.minRow >= 17.5 && tight.maxRow <= 18.5 && tight.clear && tight.txt === 'can stop a pass' && tight.sub && !tight.cut.length, JSON.stringify(tight));
        }
      }
      await q.setViewportSize({ width: 1440, height: 900 }); await q.waitForTimeout(300);
      await q.focus('#height'); await q.waitForTimeout(100);
      let l = await lit(q);
      check(L + 'focus on Height lights its parts in the Geometry picture, and nothing in another card (UI-I6, ART-H2)', l.some(x => /^g-geo:(.*\s)?height(\s|$)/.test(x)) && l.every(x => x.startsWith('g-geo:')), JSON.stringify(l));
      // UI-I6 1.5.35 (BPD-51): Height's own sweep controls light Height too, so Tab on past all of them (⇄ stays on, the default). On the
      // page since BPD-53 (UI-S3 1.5.38) they are Height's row: its box, its range chip and its ⇄
      const inHeightSweep = () => q.evaluate(() => { const r = document.getElementById('height').closest('.pgrow'), a = document.activeElement;
        return !!r && !!a && a.id !== 'height' && r.contains(a); });
      let tabs = 0; do { await q.keyboard.press('Tab'); tabs++; } while (tabs < 20 && await inHeightSweep());
      await q.waitForTimeout(100); l = await lit(q);
      check(L + 'Tab away from Height (past its own sweep block) clears its parts', tabs < 20 && !l.some(x => /(^|\s|:)height(\s|$)/.test(x)), JSON.stringify({ tabs, l }));
      await q.evaluate(() => document.activeElement && document.activeElement.blur()); await q.waitForTimeout(50);
      await q.hover('#height'); await q.waitForTimeout(100); l = await lit(q);
      check(L + 'hover on Height lights the same parts, only in Geometry', l.some(x => /^g-geo:(.*\s)?height(\s|$)/.test(x)) && l.every(x => x.startsWith('g-geo:')), JSON.stringify(l));
      await q.hover('#g-shape > summary h3'); await q.waitForTimeout(100); l = await lit(q);
      check(L + 'moving off to a card title (no input) clears it', l.length === 0, JSON.stringify(l));
      await q.click('#g-geo svg.te-catpic', { force: true }); await q.waitForTimeout(100);
      const clk = await q.evaluate(() => ({ page: __shell.inputsPage, open: document.getElementById('g-geo').open, pe: getComputedStyle(document.querySelector('#g-geo .catpics')).pointerEvents }));
      check(L + 'a click on a picture does nothing (the page and its card stay open)', clk.page === true && clk.open === true && clk.pe === 'none', JSON.stringify(clk));
      // ART-H3: one book per book with a mass; the stack follows the Book boxes, and TrussPictures.books stacks copies for more
      const b0 = await books(q);
      await setBox(q, 'mBook2', 0); await q.waitForTimeout(100); const b1 = await books(q);
      await setBox(q, 'mBook2', 1); await q.waitForTimeout(100); const b2 = await books(q);
      const b4 = await q.evaluate(() => { const s = document.querySelector('#g-loads svg.te-catpic[data-cat="load"]'); TrussPictures.books(s, 4);
        return [...s.querySelectorAll('g[data-in], g[data-book-copy]')].filter(g => (g.hasAttribute('data-book-copy') || /(^|\s)book\d+(\s|$)/.test(g.getAttribute('data-in'))) && g.getAttribute('display') !== 'none').length; });
      check(L + 'the Load picture shows one book per book with a mass (2, Book 2 at 0 -> 1, back -> 2), and 4 books stack as 4 groups (ART-H3)', b0 === 2 && b1 === 1 && b2 === 2 && b4 === 4, JSON.stringify([b0, b1, b2, b4]));
      // TE-B-1915 (WCAG 1.1.1): the Load picture's accessible name follows the books it shows, the theme's other words kept
      const nm = () => q.evaluate(() => { const s = document.querySelector('#g-loads svg.te-catpic[data-cat="load"]'); return s ? s.getAttribute('aria-label') : null; });
      const m1 = await q.evaluate(() => document.getElementById('mBook1').value), m2 = await q.evaluate(() => document.getElementById('mBook2').value);
      await setBox(q, 'mBook2', 0); await q.waitForTimeout(100); const n1 = await nm();
      await setBox(q, 'mBook1', 0); await q.waitForTimeout(100); const n0 = await nm();
      await setBox(q, 'mBook1', m1); await setBox(q, 'mBook2', m2); await q.waitForTimeout(100); const n2 = await nm();
      const rest = ' on the deck and the safety factor; the input you point at lights up';
      check(L + "the Load picture's name says how many books it shows: 'one book', 'no books', 'two books' (TE-B-1915, WCAG 1.1.1)",
        n1 === 'Load: one book' + rest && n0 === 'Load: no books' + rest && n2 === 'Load: two books' + rest, JSON.stringify([n1, n0, n2]));
      // ART-H4: Tilt 10 shears the 3D picture's trusses, never a rotation
      await setBox(q, 'tilt3d', 10); await q.waitForTimeout(100);
      const tl = await q.evaluate(() => { const s = document.querySelector('#g-3d svg.te-catpic[data-cat="d3"]');
        return [...s.querySelectorAll('[data-lean]')].map(g => ({ k: g.getAttribute('data-lean'), t: g.getAttribute('data-lean') === 'in' ? g.getAttribute('transform') : g.style.transform })); });
      check(L + 'Tilt 10 sets a shear matrix (no rotate) on the 3D picture\'s trusses and bracing (ART-H4)', tl.length >= 3 && tl.every(x => /^matrix\(1, 0, -?[\d.]+/.test(x.t || '') && !/rotate/.test(x.t)) && tl.some(x => x.k === 'right') && tl.some(x => x.k === 'left'), JSON.stringify(tl));
      await setBox(q, 'tilt3d', 0); await q.waitForTimeout(100);
      const sc = await q.evaluate(() => ({ s: document.scrollingElement.scrollHeight, ih: innerHeight }));
      check(L + 'the page itself never scrolls (UI-A24)', sc.s === sc.ih, JSON.stringify(sc));
      if (scheme === 'light') {
        await q.screenshot({ path: path.join(SHOTS, 'bpd47-inputs-page-1440x900.png') });
        await q.setViewportSize({ width: 1152, height: 1062 }); await q.waitForTimeout(500);
        await q.screenshot({ path: path.join(SHOTS, 'bpd47-inputs-page-1152x1062.png') });
        await q.setViewportSize({ width: 1440, height: 900 }); await q.waitForTimeout(300);
      }
      // the FVL's SHOULDs 2 and 3 on #748: no value box on the page is cut off (Overlap showed '48.' for 48.4 in Wireframe and Blueprint,
      // UI-I9), and the Pass rules subtitle shows whole with the 'can stop a pass' chip after it, in every theme, at 1366 x 768
      if (scheme === 'light') {
        await q.setViewportSize({ width: 1366, height: 768 }); await q.waitForTimeout(300);
        for (const th of ['notebook-calc', 'wireframe', 'blueprint']) {
          await q.evaluate(t => __shell.applyTheme(t), th); await q.waitForTimeout(300);
          const cut = await q.evaluate(() => {
            const g = document.getElementById('g-rules'), sub = g.querySelector('summary .pgsub'), chip = g.querySelector('summary .rulechip');
            return { boxes: [...document.querySelectorAll('#inputsPane .pgrow input[type=number]')].filter(i => i.offsetWidth > 0 && i.scrollWidth > i.clientWidth + 1).map(i => i.id + '=' + i.value),
              out: [...document.querySelectorAll('#inputsPane .pgrow')].filter(r => r.offsetWidth > 0 && [...r.children].some(c => c.offsetWidth > 0 && c.getBoundingClientRect().right > r.getBoundingClientRect().right + 1)).map(r => r.dataset.for || r.textContent.slice(0, 20)),
              sub: !!sub && sub.scrollWidth <= sub.clientWidth + 1, after: !!sub && !!chip && (chip.getBoundingClientRect().top >= sub.getBoundingClientRect().bottom - 1 || chip.getBoundingClientRect().left >= sub.getBoundingClientRect().right) };
          });
          check(L + `${th} 1366x768: no value box is cut off, nothing in a row runs past the card, and Pass rules' subtitle shows whole with its chip after it (FVL SHOULDs 2, 3 on #748)`, cut.boxes.length === 0 && cut.out.length === 0 && cut.sub && cut.after, JSON.stringify(cut));
        }
        await q.evaluate(() => __shell.applyTheme('notebook-calc')); await q.setViewportSize({ width: 1440, height: 900 }); await q.waitForTimeout(300);
      }
      // Wireframe: no picture in any card, and back on Notebook they come again
      await q.evaluate(() => __shell.applyTheme('wireframe')); await q.waitForTimeout(300);
      const wf = await q.evaluate(() => document.querySelectorAll('#inputsPane svg.te-catpic, #inputsPane .catpics').length);
      await q.evaluate(() => __shell.applyTheme('notebook-calc')); await q.waitForTimeout(300);
      const nb = await q.evaluate(() => document.querySelectorAll('#inputsPane svg.te-catpic').length);
      check(L + 'in Wireframe no card has a picture (null from svg()); back on Notebook + Calculator the eight come again', wf === 0 && nb === 8, JSON.stringify({ wf, nb }));
      check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
      await q.close();
    }
  }
  // ---------- BPD-48 (TE-B-1788; #215 step 8c-2; UI-W24 place 3, ART-W15): the model-values note under the Material boxes in
  // Sticks and material: exactly UI-W24's words, once, plain text (not a hint, so help text off keeps it), 13 px or more, UI font,
  // --te-muted at 4.5:1 or better on its panel, in the Inputs window and on the full-screen page, in every built-in theme, light and dark ----------
  {
    const NOTE = "Balsa model values. Changing them doesn't make the results a real design.";
    const L = 'BPD-48: ';
    for (const scheme of ['light', 'dark']) {
      const q = await openPage(b, srv.url, { width: 1440, height: 900 }); await q.emulateMedia({ colorScheme: scheme }); await q.waitForTimeout(600);
      const themes = await q.evaluate(() => __shell.themes.map(t => t.id));
      check(L + `(${scheme}) five built-in themes to walk`, themes.length >= 5, themes.join(','));
      const probe = () => q.evaluate(NOTE => {
        const rgba = c => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] == null ? 1 : +m[3] }; };
        const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
        const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
        const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c.a > 0) st.push(c); if (c.a >= 1) break; }
          return st.reverse().reduce((acc, c) => over(c, acc), { r: 255, g: 255, b: 255, a: 1 }); };
        // every text node outside script/style that carries the words (the built page holds its own source in <script>)
        const hits = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode());) if (!n.parentElement.closest('script,style') && n.nodeValue.includes(NOTE)) hits.push(n.parentElement);
        const els = [...document.querySelectorAll('#matNote')], el = els[0];
        if (!el) return { n: 0, hits: hits.length };
        const cs = getComputedStyle(el), r = el.getBoundingClientRect(), card = document.getElementById('g-mat'), cr = card.getBoundingClientRect();   // the Material card since BPD-53
        const bg = bgOf(el.parentElement), fg = over(rgba(cs.color), bg), a = lum(fg), b2 = lum(bg);
        const muted = getComputedStyle(document.getElementById('stage')).getPropertyValue('--te-muted').trim();
        const probeC = document.createElement('span'); probeC.style.color = 'var(--te-muted)'; el.parentElement.appendChild(probeC); const mutedRgb = getComputedStyle(probeC).color; probeC.remove();
        const mat = document.getElementById('matTwo');
        // on the page (BPD-53) the Material card's rows are the boxes, and the note is the card's one help line right under its last box row
        const pgAfter = el.parentElement.classList.contains('pgrows') && !!el.previousElementSibling && el.previousElementSibling.matches('.pgrow') && !!el.parentElement.querySelector('.pgrow[data-for="hS"]');
        return { n: els.length, hits: hits.length, inSticks: !!el.closest('#g-mat'), text: el.textContent, afterMat: mat.nextElementSibling === el || pgAfter,
          shown: cs.display !== 'none' && cs.visibility === 'visible' && r.width > 0 && r.height > 0 && !el.closest('[hidden]'),
          inCol: r.left >= cr.left - 0.5 && r.right <= cr.right + 0.5, fs: parseFloat(cs.fontSize), font: cs.fontFamily, ui: getComputedStyle(document.getElementById('stage')).getPropertyValue('--te-font-ui').trim(),
          colour: cs.color, mutedRgb, muted, ratio: +((Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05)).toFixed(2),
          tab: el.tabIndex, hint: el.classList.contains('hint'), icon: !!el.querySelector('svg,img,i,[data-ic]') };
      }, NOTE);
      const okNote = (r, where) => r.n === 1 && r.hits === 1 && r.inSticks && r.text === NOTE && r.afterMat && r.shown && r.inCol && r.fs >= 13 && r.colour === r.mutedRgb && r.ratio >= 4.5 && r.tab < 0 && !r.hint && !r.icon;
      for (const th of themes) {
        await q.evaluate(t => __shell.applyTheme(t), th); await q.waitForTimeout(250);
        if (await q.evaluate(() => __shell.inputsPage)) { await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(300); }
        const win = await probe();
        check(L + `${th} (${scheme}) Inputs window: the note once in Material (BPD-53), right after the Material boxes, the exact words, shown, inside the card, ${'>'}= 13 px, --te-muted at 4.5:1 or better, not focusable, no icon`, okNote(win), JSON.stringify(win));
        await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(400);
        const pg = await probe();
        check(L + `${th} (${scheme}) full-screen page: the same on the Material card`, (await q.evaluate(() => __shell.inputsPage)) === true && okNote(pg), JSON.stringify(pg));
        await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(300);
      }
      // ☰ › Show help text off: the hints go, the note stays (it isn't help text)
      await q.evaluate(t => __shell.applyTheme(t), themes[0]); await q.waitForTimeout(200);
      await q.evaluate(() => { if (!__dbg.S.hideHelp) document.getElementById('toggleHelp').click(); }); await q.waitForTimeout(200);
      const off = await probe();
      const hintsGone = await q.evaluate(() => document.body.classList.contains('nohelp') && [...document.querySelectorAll('#g-rules .hint')].every(h => getComputedStyle(h).display === 'none'));
      check(L + `(${scheme}) help text off: the hints are hidden and the note still shows`, hintsGone && okNote(off), JSON.stringify({ hintsGone, off }));
      await q.evaluate(() => { if (__dbg.S.hideHelp) document.getElementById('toggleHelp').click(); }); await q.waitForTimeout(150);
      if (scheme === 'light') { await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(400); await q.screenshot({ path: path.join(SHOTS, 'bpd48-inputs-page-light.png') }); }
      check(L + `(${scheme}) no page errors`, q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
      await q.close();
    }
  }

  // ---------- RMA-70 (#715, TE-B-1793; UI-K4): every Inputs group header's keyboard ring is 3 px and shows all four sides, in the Inputs
  // WINDOW and on the full-screen PAGE, in all six built-in themes, light and dark, at 1366 x 768. Each header is reached by a real Tab from
  // the control before it, twice: once with the header scrolled 2 px past its scroller's bottom edge and once 2 px past its top edge, so the
  // browser's own focus scroll brings it in. Once that scroll has settled (the same scrollTop over two frames; the test scrolls nothing
  // itself) its ring box (the header inflated by outline offset + width) must sit inside the client box of every ancestor that clips
  // (overflow not visible) up to the Inputs window: #inputsPane (overflow:auto) in both places, and the window body .s-bd. Red on 619ece7:
  // 2 px everywhere, and in the window the ring box ran 4 px past #inputsPane on the left and right. Red on ac6a801 (CI run 49462603198 hit
  // it once, by timing): in the window the focus scroll left each header flush with .s-bd's edge, its ring cut 6 px at the top or bottom.
  // A third Tab comes with every scroller at the top (Architecture Lead's MUST 2 on #727), and a window-only pass at 1366 x 600 adds
  // g-3d closed, the last header at the very end of .s-bd's scroll (MUST 1 (b): the room below it is .s-bd's 8 px padding).
  {
    const THEMES = ['wireframe', 'og', 'blueprint', 'notebook-calc', 'notebook-calc-gen', 'notebook-calc-calc'];
    const groups = q => q.evaluate(() => [...document.querySelectorAll('#inputsPane > details.grp')].map(d => d.id));
    for (const [H, SCHEMES, WHERES] of [[768, ['light', 'dark'], ['window', 'page']], [600, ['light'], ['window', 'window, g-3d closed']]])
    for (const theme of THEMES) for (const scheme of SCHEMES) {
      const q = await openPage(b, srv.url, { width: 1366, height: H }); await q.emulateMedia({ colorScheme: scheme }); await q.waitForTimeout(500);
      const on = await q.evaluate(t => { if (t === 'og') __shell.state.unlocks = { firstSweepAt: null, usedMs: 21 * 60000, lastTickMs: null };
        __shell.applyTheme(t); return document.getElementById('stage').dataset.theme; }, theme); await q.waitForTimeout(250);
      for (const where of WHERES) {
        const L = `RMA-70 ${theme} ${scheme} ${where}${H === 768 ? '' : ' 1366x' + H}: `;
        if (where === 'window, g-3d closed') await q.evaluate(() => { document.getElementById('g-3d').open = false; });
        if (where === 'page') { await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500); }
        const seen = [];
        for (const id of await groups(q)) for (const edge of ['start', 'bottom', 'top']) {
          await q.evaluate(([id, edge]) => { const s = document.querySelector('#' + id + ' > summary');
            const all = [...document.querySelectorAll('#stage :is(input,select,button,textarea,summary,a[href],[tabindex]):not([tabindex="-1"]):not([disabled])')].filter(e => e.getClientRects().length && !e.closest('[hidden],[inert]'));
            all[all.indexOf(s) - 1].focus({ preventScroll: true });
            if (edge === 'start') { document.querySelectorAll('#stage .s-bd, #inputsPane').forEach(e => { e.scrollTop = 0; }); return; }
            let sc = s.parentElement; while (sc && !(/auto|scroll/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
            if (!sc) return; const B = sc.getBoundingClientRect(), y = B.top + sc.clientTop, r = s.getBoundingClientRect();
            sc.scrollTop += edge === 'bottom' ? r.top - (y + sc.clientHeight) + 2 : r.bottom - y - 2; }, [id, edge]);
          await q.keyboard.press('Tab');
          await q.waitForFunction(() => new Promise(res => { const sc = [...document.querySelectorAll('#stage .s-bd, #inputsPane')]; const a = sc.map(e => e.scrollTop);
            requestAnimationFrame(() => requestAnimationFrame(() => res(sc.every((e, i) => e.scrollTop === a[i])))); }), null, { timeout: 5000 });
          seen.push(await q.evaluate(([id, edge]) => { const s = document.activeElement; if (!s || s.tagName !== 'SUMMARY' || s.parentElement.id !== id) return { id, edge, at: s ? s.id || s.tagName : '' };
            const cs = getComputedStyle(s), o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth), r = s.getBoundingClientRect(), cut = [];
            for (let a = s.parentElement; a && a.id !== 'stage'; a = a.parentElement) {
              const ac = getComputedStyle(a); if (ac.overflowX === 'visible' && ac.overflowY === 'visible') continue;
              const B = a.getBoundingClientRect(), x = B.left + a.clientLeft, y = B.top + a.clientTop;
              const d = [r.left - o - x, x + a.clientWidth - r.right - o, r.top - o - y, y + a.clientHeight - r.bottom - o].map(v => Math.round(v * 10) / 10);
              if (d.some(v => v < 0)) cut.push((a.id || a.className) + ' ' + d.join('/'));
              if (a.classList.contains('s-pan')) break;
            }
            return { id, edge, at: id, w: cs.outlineWidth, st: cs.outlineStyle, cut }; }, [id, edge]));
        }
        check(L + `the theme is on, and Tab reaches all ${seen.length / 3} group headers, with the scroll at the top, from past the bottom and from past the top`, on === theme && seen.length === 24 && seen.every(x => x.at === x.id), JSON.stringify({ on, seen: seen.filter(x => x.at !== x.id) }));
        check(L + 'every header\'s ring is 3 px (UI-K4)' + (theme.startsWith('notebook-calc') ? ', dashed as the theme\'s buttons' : ''),
          seen.every(x => x.w === '3px' && x.st === (theme.startsWith('notebook-calc') ? 'dashed' : 'solid')), JSON.stringify(seen.map(x => x.id + ' ' + x.w + ' ' + x.st)));
        check(L + 'every header\'s ring box sits inside each clipping ancestor: all four sides show (UI-K4)', seen.every(x => x.cut && !x.cut.length), JSON.stringify(seen.filter(x => !x.cut || x.cut.length)));
      }
      check(`RMA-70 ${theme} ${scheme}: no page errors`, q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
      await q.close();
    }
    { // the window's rows stay lined up: each header's title starts where the rows' captions do, 16 px in from #inputsPane, as before
      const q = await openPage(b, srv.url, { width: 1366, height: 768 }); await q.waitForTimeout(500);
      const al = await q.evaluate(() => { const P = document.getElementById('inputsPane').getBoundingClientRect().left;
        return [...document.querySelectorAll('#inputsPane > details.grp')].map(d => ({ id: d.id, h3: Math.round(d.querySelector(':scope > summary h3').getBoundingClientRect().left - P),
          inn: Math.round(d.querySelector(':scope > .in').getBoundingClientRect().left - P), pad: getComputedStyle(d.querySelector(':scope > .in')).paddingLeft })); });
      check('RMA-70 window: every header title is still 16 px in from #inputsPane, and the rows (.in) are not moved', al.every(x => x.h3 === 16 && x.inn === 0 && x.pad === '16px'), JSON.stringify(al));
      await q.close();
    }
  }
  // ---------- BPD-51 (TE-B-1797; #215 step 8b-3 follow-up, UI-I6 1.5.35, ART-H2): an input's ⇄ switch and its sweep range boxes
  // (from / to / step) light the same picture parts as the input's own box, in its own card only. Notebook + Calculator, light and
  // dark, 1440 x 900, the full-screen Inputs page open; Height (Geometry, its ⇄ chip in its label line) and Book mass (Load, its
  // "Sweep total book mass" switch in its block). Wireframe has no pictures: nothing breaks there. ----------
  {
    const lit = q => q.evaluate(() => [...document.querySelectorAll('#inputsPane svg.te-catpic g.lit')].map(g => g.closest('details.grp').id + ':' + g.getAttribute('data-in')).sort());
    const INS = [{ name: 'Height', box: 'height', row: 'height', k: 'H', card: 'g-geo' }, { name: 'Book mass', box: 'mBook1', row: 'mTotal', k: 'M', card: 'g-loads' }];   // M's chip is on its own row since BPD-53 part 2
    for (const scheme of ['light', 'dark']) {
      const L0 = `BPD-51 Notebook + Calculator ${scheme}: `;
      const q = await openPage(b, srv.url, { width: 1440, height: 900 }); await q.emulateMedia({ colorScheme: scheme }); await q.waitForTimeout(600);
      await q.evaluate(() => __shell.applyTheme('notebook-calc')); await q.waitForTimeout(300);
      await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
      const clear = async () => { await q.evaluate(() => document.activeElement && document.activeElement.blur()); await q.mouse.move(2, 2); await q.waitForTimeout(60); };
      // the range pop-up closes as soon as focus lands outside it (QA MUST on #748), so it is opened again before each of its own boxes
      const reopen = async (k, row) => { await q.evaluate(([k, row]) => { const p = TrussInputsPage.pop; if (!p || !p.querySelector('#sw' + k + '0')) document.querySelector(`.pgrow[data-for="${row}"] .pgchip`).click(); }, [k, row]); await q.waitForTimeout(80); };
      for (const it of INS) {
        const L = L0 + it.name + ': ';
        const on = await q.evaluate(k => { const c = document.getElementById('swOn' + k); if (!c) return null; if (!c.checked) c.click(); return c.checked; }, it.k);
        await q.waitForTimeout(200);
        // BPD-53 (UI-I1 1.5.38): on the page the from / to / step boxes live in the input's range pop-up, opened from its chip (or by ⇄ turning on)
        await q.evaluate(([k, box]) => { const p = TrussInputsPage.pop; if (!p || !p.querySelector('#sw' + k + '0')) document.querySelector(`.pgrow[data-for="${box}"] .pgchip`).click(); }, [it.k, it.row]);
        await q.waitForTimeout(150);
        const ctl = ['swOn' + it.k, 'sw' + it.k + '0', 'sw' + it.k + '1', 'sw' + it.k + 's'];
        const shown = await q.evaluate(ids => ids.map(id => { const e = document.getElementById(id), r = e && (e.closest('label') || e).getBoundingClientRect(); return { id, ok: !!r && r.width > 0 && r.height > 0 }; }), ctl);
        check(L + '⇄ is on and its switch and from / to / step boxes show on the page', on === true && shown.every(x => x.ok), JSON.stringify({ on, shown }));
        await clear(); await q.focus('#' + it.box); await q.waitForTimeout(100);
        const want = await lit(q);
        check(L + 'focus on its own box lights its parts, only in its card (the set the others must match)', want.length > 0 && want.every(x => x.startsWith(it.card + ':')), JSON.stringify(want));
        const byFocus = [], byHover = [];
        for (const id of ctl) {
          if (!id.startsWith('swOn')) await reopen(it.k, it.row);
          await clear(); await q.focus('#' + id); await q.waitForTimeout(100); byFocus.push({ id, at: await q.evaluate(() => document.activeElement && document.activeElement.id), l: await lit(q) });
          await clear(); await q.hover(id.startsWith('swOn') ? `label:has(> #${id})` : '#' + id); await q.waitForTimeout(100); byHover.push({ id, l: await lit(q) });
        }
        const same = x => JSON.stringify(x.l) === JSON.stringify(want);
        check(L + 'focus on ⇄, from, to and step each lights the same parts as its own box, and nothing in another card (UI-I6)', byFocus.every(x => x.at === x.id && same(x)), JSON.stringify(byFocus.filter(x => !(x.at === x.id && same(x)))));
        check(L + 'hover on ⇄, from, to and step does the same', byHover.every(same), JSON.stringify(byHover.filter(x => !same(x))));
        await clear(); await q.focus('#sw' + it.k + 's'); await q.waitForTimeout(80); await q.keyboard.press('Tab'); await q.waitForTimeout(100);
        const away = await q.evaluate(() => document.activeElement && document.activeElement.id), after = await lit(q);
        check(L + 'Tab away from step clears its parts', away !== 'sw' + it.k + 's' && !after.some(x => want.includes(x)), JSON.stringify({ away, after }));
      }
      // Wireframe: no pictures, so focus and hover on the range boxes light nothing and throw nothing
      await clear(); await q.evaluate(() => __shell.applyTheme('wireframe')); await q.waitForTimeout(300);
      await q.evaluate(() => { const p = TrussInputsPage.pop; if (!p || !p.querySelector('#swM0')) document.querySelector('.pgrow[data-for="mTotal"] .pgchip').click(); }); await q.waitForTimeout(150);
      // each focus starts from none: focus moving from a range box to ⇄ (outside the pop-up) closes it (QA MUST on #748)
      for (const id of ['swM0', 'swOnM', 'swM1']) { if (id !== 'swOnM') await reopen('M', 'mTotal'); await clear(); await q.focus('#' + id); await q.waitForTimeout(60); await q.hover(id.startsWith('swOn') ? `label:has(> #${id})` : '#' + id); await q.waitForTimeout(60); }
      const wf = await q.evaluate(() => ({ pics: document.querySelectorAll('#inputsPane svg.te-catpic').length, lit: document.querySelectorAll('#inputsPane g.lit').length }));
      check(L0 + 'in Wireframe (no pictures) focus and hover on ⇄ and the range boxes light nothing', wf.pics === 0 && wf.lit === 0, JSON.stringify(wf));
      check(L0 + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
      await q.close();
    }
  }
  // ---------- BPD-58 (#131, UI-I5; TE-B-1969): the asked → run line says how many values run, and its ⓘ lists why, each with its count ----------
  // One key is swept at a time, so the page's own 'N designs to test' (sweepDims().total) is that key's list length: the line's run
  // count is checked against it, and asked against a count made here from the boxes alone.
  {
    const L = 'BPD-58: ', q = await openPage(b, srv.url, { width: 1440, height: 900 }); await q.waitForTimeout(400);
    await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(400);
    // from outside the pop-up: every sweep off, the boxes set, then this key's ⇄ on (which counts the sweep again and opens the pop-up)
    const ask = async (k, f, t, s) => {
      await q.evaluate(([k, f, t, s]) => {
        const $ = id => document.getElementById(id), fire = (e, n) => e.dispatchEvent(new Event(n, { bubbles: true }));
        const o = document.querySelector('.pgchip[aria-expanded="true"]'); if (o) o.click();
        document.querySelectorAll('.pg-sw input:checked').forEach(c => { c.checked = false; fire(c, 'change'); });
        if (k === 'X') { $('swOnL').checked = true; fire($('swOnL'), 'change'); }
        [['0', f], ['1', t], ['s', s]].forEach(([x, v]) => { const e = $('sw' + k + x); e.value = v; fire(e, 'input'); });
        const cb = $(k === 'O' ? 'swVaryOv' : 'swOn' + k); cb.checked = true; fire(cb, 'change');
      }, [k, f, t, s]);
      await q.waitForTimeout(80);
      return q.evaluate(() => { const P = TrussInputsPage.pop, l = P && P.querySelector('.pgrun'), i = P && P.querySelector('.pginfo'); return P && { line: l.hidden ? '' : l.textContent, info: !i.hidden, why: [...P.querySelectorAll('.pgwhy li')].map(x => x.textContent), n: parseInt(document.getElementById('sweepCount').textContent.replace(/,/g, ''), 10) }; });
    };
    // the load position needs a point load, the sticks one member type, the focused sticks one member, tilt and width a 3D sweep
    await q.evaluate(() => {
      const chips = (id, want) => { for (let i = 0; i < document.querySelectorAll(`#${id} button`).length; i++) { const c = document.querySelectorAll(`#${id} button`)[i]; if ((c.getAttribute('aria-pressed') === 'true') !== want(c.textContent)) c.click(); } };
      chips('swLoad', t => t === 'Point'); chips('swStick', t => t === 'Top chord');
    });
    const CASES = [
      // key, from, to, step, the count that runs, the reasons
      ['H', -15, 25, 10, 3, ['2 below 0 mm: not run']], ['H', 0, 100, 0.1, 400, ['601 not run: one range runs at most 400 values']],
      ['D', -80, 130, 10, 19, ['2 below -60 mm: not run', '1 past 120 mm: not run']],
      ['T', -20, 120, 20, 8, ['1 below 0 mm: run as 0 mm', '1 past 100 mm: run as 100 mm', 'Repeats among the values that run: 2']],
      ['Q', -70, 120, 10, 20, ['2 below -50 mm: run as -50 mm', '2 past 100 mm: run as 100 mm', 'Repeats among the values that run: 4']],
      ['R', -1, 1, 0.5, 2, ['3 at 0 or below: not run']], ['M', -1, 1, 0.5, 2, ['3 at 0 or below: not run']],
      ['A', 0, 100, 10, 8, ['2 below 20°: not run', '1 past 90°: not run']], ['O', -10, 60, 10, 6, ['1 below 0 mm: not run', '1 past 50 mm: not run']],
      ['S', 0, 100, 10, 6, ['5 past 50 mm: not run']], ['S', 45, 65, 10, 2, ['1 past 50 mm: not run', '1 past 50 mm: run as 50 mm']],
      ['S', 0, 0.0005, 0.00005, 6, ['5 too close together: the same value once rounded']],
      ['X', -100, 300, 50, 9, ['1 below -50 mm: run as -50 mm', '1 past 250 mm: run as 250 mm', 'Repeats among the values that run: 2']],
      ['K', 1, 4, 0.5, 4, ['3 not whole: rounds to a number already in the sweep']], ['K', 0, 6, 1, 4, ['1 below 1: not run', '2 past 4: not run']], ['K', 1.5, 3.5, 1, 3, ['3 not whole: run rounded to a whole number']],
      ['Y', -40, 40, 10, 7, ['1 below -30°: not run', '1 past 30°: not run'], '3d'], ['W', 10, 130, 10, 11, ['1 below 20 mm: not run', '1 past 120 mm: not run'], '3d'],
      ['F', 0, 6, 1, 4, ['1 below 1: not run', '2 past 4: not run'], 'focus'],
      ['H', 60, 10, 20, 3, ['The last step stops at 50 mm, before 60 mm']],
    ];
    const lost = w => w.filter(x => /not run|already in|too close|not used/.test(x)).reduce((n, x) => n + parseInt(x, 10), 0);
    for (const [k, f, t, s, run, why, setup] of CASES) {
      await q.evaluate(u => { const S = __dbg.S; S.anaMode = u === '3d' ? '3d' : '2d'; S.focus = u === 'focus' ? [Object.keys(S.focus)[0] || '0'] : []; }, setup || '');
      const r = await ask(k, f, t, s), asked = Math.floor(Math.abs(t - f) / s + 1e-6) + 1, m = r && /· (?:(\d+) of )?(\d+) values?$/.exec(r.line);
      check(L + `${k} ${f} to ${t} by ${s}: ${run} of ${asked} run, as the sweep's own count says; the ⓘ's counts add up to the rest`,
        !!m && +(m[1] || m[2]) === run && +m[2] === asked && r.n === run && r.info && lost(r.why) === asked - run && JSON.stringify(r.why) === JSON.stringify(why), JSON.stringify(r));
    }
    await q.evaluate(() => { __dbg.S.anaMode = '2d'; __dbg.S.focus = []; });
    // a range no design reads says so instead of a count that isn't run
    for (const [k, words] of [['Y', '9 not used: only a 3D sweep tilts the trusses'], ['F', '9 not used: no member is focused']]) {
      const r = await ask(k, 0, 8, 1); check(L + `${k} swept where no design reads it: 'runs none', and why`, !!r && / · runs none · 0 of 9 values$/.test(r.line) && r.why.join() === words, JSON.stringify(r));
    }
    // where the limits table has the same limit, the words show the table's number (limits.js, no second copy)
    const tab = await q.evaluate(() => Object.fromEntries([['A', 'sideAngle'], ['O', 'overlap'], ['S', 'supportOffset'], ['Y', 'tilt3d'], ['W', 'width3d']].map(([k, id]) => { const r = TrussLimits.rowFor(id); return [k, [r.min, r.max]]; })));
    check(L + 'side angle, overlap, support, tilt and width: the reasons\' limits are the limits table\'s', Object.entries(tab).every(([k, [lo, hi]]) => CASES.filter(c => c[0] === k && c[4] > 3).some(c => c[5].some(w => new RegExp(`past ${hi}\\b`).test(w))) && CASES.filter(c => c[0] === k).every(c => c[5].every(w => !/below/.test(w) || new RegExp(`below ${lo}\\b`).test(w)))), JSON.stringify(tab));
    let r = await ask('S', 0, 50, 10);
    check(L + 'asked and run the same: no line, no ⓘ', !!r && r.line === '' && !r.info && !r.why.length && r.n === 6, JSON.stringify(r));
    // the ⓘ by keyboard: named, Tab from step reaches it, Enter opens the reasons in place, Esc closes them first (focus on the ⓘ), then the pop-up
    r = await ask('S', 0, 100, 10);
    const st58 = () => q.evaluate(() => { const P = TrussInputsPage.pop, i = P && P.querySelector('.pginfo'), u = P && P.querySelector('.pgwhy'), a = document.activeElement; if (!P) return { pop: false, chip: a.classList.contains('pgchip') && a.closest('.pgrow').dataset.for }; const x = i.getBoundingClientRect(), v = document.querySelector('#win-inputs .s-bd').getBoundingClientRect(), p = P.getBoundingClientRect();
      return { pop: true, on: a === i, name: i.getAttribute('aria-label'), exp: i.getAttribute('aria-expanded'), ctl: i.getAttribute('aria-controls') === u.id, list: u.getClientRects().length > 0, w: x.width, h: x.height, inside: p.top >= v.top - 1 && p.bottom <= v.bottom + 1 }; });
    await q.focus('#swSs'); await q.keyboard.press('Tab'); await q.waitForTimeout(60); const k0 = await st58();
    check(L + 'Tab from step lands on the ⓘ: a named button of 24 px, closed', k0.on && k0.name === 'Why the sweep runs other values than asked' && k0.exp === 'false' && k0.ctl && !k0.list && k0.w >= 24 && k0.h >= 24, JSON.stringify(k0));
    await q.keyboard.press('Enter'); await q.waitForTimeout(60); const k1 = await st58();
    check(L + 'Enter opens the reasons in place, focus stays, the pop-up is still whole in the page', k1.on && k1.exp === 'true' && k1.list && k1.inside, JSON.stringify(k1));
    await q.focus('#swS1'); await q.keyboard.press('Escape'); await q.waitForTimeout(60); const k2 = await st58();
    check(L + 'Esc closes the reasons first and puts focus on the ⓘ; the pop-up stays (UI-W8)', k2.pop && k2.on && k2.exp === 'false' && !k2.list, JSON.stringify(k2));
    await q.keyboard.press('Escape'); await q.waitForTimeout(60); const k3 = await st58();
    check(L + 'Esc again closes the pop-up, focus on its chip', !k3.pop && k3.chip === 'supportOffset', JSON.stringify(k3));
    // the reasons follow a live change; when nothing is lost any more, the ⓘ goes and focus stays in the pop-up
    r = await ask('S', 0, 100, 10); await q.click('.pginfo');
    const live = await q.evaluate(async () => { const e = document.getElementById('swS1'), P = TrussInputsPage.pop, put = async v => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 80)); return { why: [...P.querySelectorAll('.pgwhy li')].map(x => x.textContent).join(), info: !P.querySelector('.pginfo').hidden, list: !P.querySelector('.pgwhy').hidden }; };
      const a = await put('70'), b = await put('50'); return { a, b, focus: P.contains(document.activeElement) }; });
    check(L + 'the open reasons follow a live change (5, then 2 past 50 mm); none left: the ⓘ goes and focus stays in the pop-up', live.a.why === '2 past 50 mm: not run' && live.a.list && !live.b.info && !live.b.list && live.focus, JSON.stringify(live));
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- BPD-64 (#131, UI-I1 1.5.44; TE-B-2058): the range chip says how many values run, '0→100 · 6 of 11' when fewer run than
  // were asked, in the pop-up line's own numbers, on the chip and in its name; as before when all run ----------
  {
    const L = 'BPD-64: ', q = await openPage(b, srv.url, { width: 1366, height: 768 }); await q.waitForTimeout(400);
    await q.evaluate(() => { for (const id of ['topShape', 'bottom']) document.querySelector(`#${id} button[data-v="arc"]`).click(); });   // so Δh, p and Δp have their rows
    await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(400);
    // key: its row, its words in the chip's name, a range that all runs [from, to, step, how many], one that crosses a limit […, run, asked]
    const ROWS64 = {
      H: ['height', 'h', [10, 60, 10, 6], [-20, 80, 10, 9, 11]], T: ['topEnd', 'Δh', [0, 40, 10, 5], null], D: ['curve', 'p', [-20, 20, 10, 5], [-80, 20, 10, 9, 11]],
      Q: ['botEnd', 'Δp', [-20, 20, 10, 5], null], R: ['ratio', 'Panel width taper', [1, 2, 0.5, 3], [-1, 1, 0.5, 2, 5]], A: ['sideAngle', 'Angle of the sides', [50, 90, 10, 5], [0, 100, 10, 8, 11]],
      O: ['overlap', 'Overlap onto each desk', [10, 50, 10, 5], [0, 100, 10, 6, 11]], S: ['supportOffset', 'Support distance from the desk edge', [0, 50, 10, 6], [0, 100, 10, 6, 11]],
      X: ['Load position', 'Load position', [50, 150, 50, 3], [0, 100, 0.1, 400, 1001]], M: ['mTotal', 'Total book mass (M)', [1, 3, 1, 3], [-1, 1, 0.5, 2, 5]],
      F: ['focusChips', 'Focused members', [1, 4, 1, 4], [0, 6, 1, 4, 7]], Y: ['tilt3d', 'Tilt in y (°, + leans in)', [-20, 20, 10, 5], [-40, 40, 10, 7, 9]], W: ['width3d', 'Bridge width (mm)', [50, 75, 5, 6], [10, 130, 10, 11, 13]],
    };
    // T and Q move a value past a limit onto it, so as many run as were asked (UI-I5's 'run as'): their chip only shows fewer at the 400 cap
    ROWS64.T[3] = [0, 100, 0.2, 400, 501]; ROWS64.Q[3] = [0, 100, 0.2, 400, 501];
    const ask = async (k, [f, t, s], row) => {
      await q.evaluate(([k, f, t, s]) => {
        const $ = id => document.getElementById(id), fire = (e, n) => e.dispatchEvent(new Event(n, { bubbles: true }));
        const o = document.querySelector('.pgchip[aria-expanded="true"]'); if (o) o.click();
        document.querySelectorAll('.pg-sw input:checked').forEach(c => { c.checked = false; fire(c, 'change'); });
        __dbg.S.anaMode = 'YW'.includes(k) ? '3d' : '2d'; __dbg.S.focus = k === 'F' ? ['0'] : [];
        if (k === 'X') { $('swOnL').checked = true; fire($('swOnL'), 'change'); }
        [['0', f], ['1', t], ['s', s]].forEach(([x, v]) => { const e = $('sw' + k + x); e.value = v; fire(e, 'input'); });
        const cb = $(k === 'O' ? 'swVaryOv' : 'swOn' + k); cb.checked = true; fire(cb, 'change');
      }, [k, f, t, s]);
      await q.waitForTimeout(60);
      return q.evaluate(row => { const c = document.querySelector(`.pgrow[data-for="${row}"] .pgchip`), l = TrussInputsPage.pop && TrussInputsPage.pop.querySelector('.pgrun'); return { chip: c.textContent, name: c.getAttribute('aria-label'), line: !l || l.hidden ? '' : l.textContent, n: parseInt(document.getElementById('sweepCount').textContent.replace(/,/g, ''), 10) }; }, row);
    };
    // the load position needs a point load and nothing else, so the page's 'N designs to test' is its own count
    await q.evaluate(() => { for (let i = 0; i < document.querySelectorAll('#swLoad button').length; i++) { const c = document.querySelectorAll('#swLoad button')[i]; if ((c.getAttribute('aria-pressed') === 'true') !== (c.textContent === 'Point')) c.click(); } });
    for (const [k, [row, name, all, some]] of Object.entries(ROWS64)) {
      const a = await ask(k, all, row), wa = `${all[0]}→${all[1]} · ${all[3]}`;
      check(L + `${k} ${all.slice(0, 3)}: all run, the chip and its name say '${wa}', no 'of', no asked → run line`, a.chip === wa && a.name === `${name} sweep range ${wa}. Change` && a.line === '' && a.n === all[3], JSON.stringify(a));
      const c = await ask(k, some, row), wc = `${some[0]}→${some[1]} · ${some[3]} of ${some[4]}`, m = /^asked (\S+) · .* · (\d+ of \d+) values$/.exec(c.line);
      check(L + `${k} ${some.slice(0, 3)}: fewer run, the chip and its name say '${wc}', the pop-up line's own numbers and the sweep's count`, c.chip === wc && c.name === `${name} sweep range ${wc}. Change` && !!m && `${m[1]} · ${m[2]}` === c.chip && c.n === some[3], JSON.stringify(c));
    }
    // a range no design reads, and a step of 0 (the sweep can't start)
    await q.evaluate(() => { __dbg.S.anaMode = '2d'; });
    const chipOf = row => q.evaluate(row => document.querySelector(`.pgrow[data-for="${row}"] .pgchip`).textContent, row);
    await ask('S', [0, 50, 10], 'supportOffset');
    const none = await q.evaluate(() => { const cb = document.getElementById('swOnY'); ['0', '1', 's'].forEach((x, i) => { document.getElementById('swY' + x).value = [-20, 20, 10][i]; }); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); return [document.querySelector('.pgrow[data-for="tilt3d"] .pgchip').textContent, TrussInputsPage.pop.querySelector('.pgrun').textContent]; });
    check(L + 'tilt swept in 2D, where no design reads it: \'-20→20 · 0 of 5\', as the line says', none[0] === '-20→20 · 0 of 5' && / · runs none · 0 of 5 values$/.test(none[1]), JSON.stringify(none));
    const z = await ask('H', [10, 60, 0], 'height'); check(L + 'a step of 0: the chip keeps its ends and 1, as before', z.chip === '10→60 · 1' && z.line === '', JSON.stringify(z));
    // what else decides how many run: taking Point out of the swept load shapes leaves the load position unread
    const x0 = (await ask('X', [50, 150, 50], 'Load position')).chip;
    const x1 = await q.evaluate(async () => { const row = document.querySelector('.pgrow[data-for="loadList"]'), wait = () => new Promise(r => setTimeout(r, 60)), chip = () => document.querySelector('.pgrow[data-for="Load position"] .pgchip').textContent;
      document.querySelector('.pgrow[data-for="Load position"] .pgchip').click(); row.querySelector('.pgchip').click(); await wait();
      const box = w => [...TrussInputsPage.pop.querySelectorAll('.pgcheck')].find(l => l.textContent.trim() === w).querySelector('input');
      box('Book (uniform)').click(); box('Point').click(); await wait(); const off = chip(); box('Point').click(); box('Book (uniform)').click(); await wait(); return [off, chip()]; });
    check(L + 'the chip follows another input\'s change: Point taken out of the load shapes, the load position reads \'0 of 3\'; put back, 3', x0 === '50→150 · 3' && x1[0] === '50→150 · 0 of 3' && x1[1] === x0, JSON.stringify([x0, x1]));
    // an edit in the pop-up and its Undo, with real keys
    await ask('S', [0, 50, 10], 'supportOffset');
    await q.evaluate(() => { document.querySelectorAll('.te-toast').forEach(t => { t.hidden = true; }); });
    await q.focus('#swS1'); await q.fill('#swS1', '100'); const e1 = await chipOf('supportOffset'); await q.press('#swS1', 'Tab'); await q.waitForTimeout(200); const e2 = await chipOf('supportOffset');
    await q.click('.te-toast [data-undo]', { timeout: 5000 }).catch(() => {}); await q.waitForTimeout(200);
    const e3 = await q.evaluate(() => { const c = document.querySelector('.pgrow[data-for="supportOffset"] .pgchip'); return [c.textContent, c.getAttribute('aria-label'), document.getElementById('swS1').value]; });
    check(L + 'it follows an edit as it is typed (0→100 · 6 of 11) and its Undo (0→50 · 6), name too', e1 === '0→100 · 6 of 11' && e2 === e1 && e3[0] === '0→50 · 6' && / 0→50 · 6\. Change$/.test(e3[1]) && e3[2] === '50', JSON.stringify([e1, e2, e3]));
    // a choice's chip, and By member type's (which member types are swept), read as before
    const ch = await q.evaluate(() => { document.querySelectorAll('.pg-sw input').forEach(c => { if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } });
      return [...document.querySelectorAll('#inputsPane .pgrow .pgchip')].map(c => c.textContent).filter(t => !t.includes('→')); });
    check(L + 'the choices\' chips are unchanged: \'all N\' or \'K of N\', no range', ch.length >= 12 && ch.every(t => /^(all \d+|\d+ of \d+( types)?)$/.test(t)), JSON.stringify(ch));
    // 'K of N types' on By member type only (the UI Designer's SHOULD on #826), so it can't be read as how many values run
    const ty = await q.evaluate(() => { const row = document.querySelector('.pgrow[data-for="By member type"]'), bs = [...document.querySelectorAll('#swStick button')], on = x => x.classList.contains('on') || x.getAttribute('aria-pressed') === 'true';
      const was = bs.map(on); bs.forEach((x, i) => { if (on(x) !== (i < 2)) x.click(); }); TrussInputsPage.paint(); const c = row.querySelector('.pgchip'), o = { t: c.textContent, name: c.getAttribute('aria-label'), n: bs.length, others: [...document.querySelectorAll('#inputsPane .pgchip')].filter(x => x !== c && / types/.test(x.textContent)).length };
      [...document.querySelectorAll('#swStick button')].forEach((x, i) => { if (on(x) !== was[i]) x.click(); }); TrussInputsPage.paint(); return o; });
    check(L + 'By member type\'s chip says what it counts, \'2 of N types\', in its name too, and no other chip does', ty.n > 2 && ty.t === `2 of ${ty.n} types` && ty.name.includes(ty.t) && ty.others === 0, JSON.stringify(ty));
    // every ⇄ on and every range past a limit, at 1366 x 768: no chip is cut off, and every chip and ⇄ is inside its card
    await q.evaluate(R => { const P = document.querySelector('.pgchip[aria-expanded="true"]'); if (P) P.click(); __dbg.S.anaMode = '3d'; __dbg.S.focus = ['0'];
      for (const [k, r] of Object.entries(R)) r[3].slice(0, 3).forEach((v, i) => { const e = document.getElementById('sw' + k + ['0', '1', 's'][i]); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }); TrussInputsPage.paint(); }, ROWS64);
    for (const th of ['notebook-calc', 'notebook-calc-calc', 'wireframe', 'blueprint']) {
      await q.evaluate(t => __shell.applyTheme(t), th); await q.waitForTimeout(350);
      const o = await q.evaluate(() => { const bd = document.querySelector('#win-inputs .s-bd'), rows = [...document.querySelectorAll('#inputsPane .pgrow')].filter(r => r.getClientRects().length && r.querySelector('.pgchip')), bad = [];
        for (const r of rows) { const c = r.querySelector('.pgchip'), w = r.querySelector('.pg-sw').getBoundingClientRect(), x = c.getBoundingClientRect(), k = r.closest('details.grp').getBoundingClientRect(), l = r.querySelector('.lbl').getBoundingClientRect();
          if (c.scrollWidth > c.clientWidth + 1 || x.left < l.right - 1 || x.right > w.left + 1 || w.right > k.right || r.scrollWidth > r.clientWidth + 1) bad.push([r.dataset.for, c.textContent]); }
        return { theme: document.getElementById('stage').dataset.theme, of: rows.filter(r => /→.* of /.test(r.querySelector('.pgchip').textContent)).length, bad, over: bd.scrollHeight - bd.clientHeight }; });
      check(L + `1366x768 ${th}: with every range past a limit no chip is cut off, each is between its label and its ⇄ inside the card, and nothing scrolls`, o.theme === th && o.of === 13 && !o.bad.length && o.over <= 1, JSON.stringify(o));
    }
    // the UI Designer's MUST on #826 (UI-S3: a row shows label, value and chip): beside a long chip the value stays whole, the label
    // gives way, and ⇄ stays inside its card with room for its focus ring (outline offset + width, 6 px)
    const valueRow = row => q.evaluate(row => { const e = document.querySelector(`.pgrow[data-for="${row}"]`), R = x => x.getBoundingClientRect(), v = e.querySelector('.pgpick'), val = R(e.querySelector('.pgval')), b = R(v), l = R(e.querySelector('.lbl')), ch = e.querySelector('.pgchip');
          return { v: v.textContent, need: v.scrollWidth, has: v.clientWidth, box: Math.round(val.width - b.width), gap: Math.round(R(e.closest('details.grp')).right - R(e.querySelector('.pg-sw')).right), order: l.right <= val.left + 1 && val.right <= R(ch).left + 1, chipCut: ch.scrollWidth > ch.clientWidth + 1, theme: document.getElementById('stage').dataset.theme }; }, row);
    for (const th of ['notebook-calc', 'notebook-calc-calc', 'wireframe', 'blueprint']) {
      await q.evaluate(t => __shell.applyTheme(t), th); await q.waitForTimeout(350);
      for (const [k, row, r, words] of [['M', 'mTotal', [0, 10, 1], '0→10 · 10 of 11'], ['X', 'Load position', [-100, 300, 0.5], '-100→300 · 400 of 801']]) {
        const c = await ask(k, r, row);
        const o = await valueRow(row);
        check(L + `1366x768 ${th}: ${row} at '${words}' shows its whole value, and its ⇄ and ring stay inside the card`, c.chip === words && o.theme === th && !!o.v && o.has > 20 && o.has >= o.need && o.box >= -1 && o.gap >= 6 && o.order && !o.chipCut, JSON.stringify({ chip: c.chip, ...o }));
      }
      // By member type (his SHOULD at b11ef63): 'as set' is whole beside '2 of 5 types', two types picked
      await q.evaluate(() => { const o = document.querySelector('.pgchip[aria-expanded="true"]'); if (o) o.click(); const cb = document.getElementById('swOnK'); if (!cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); }
        [...document.querySelectorAll('#swStick button')].forEach((x, i) => { if ((x.classList.contains('on') || x.getAttribute('aria-pressed') === 'true') !== (i < 2)) x.click(); }); TrussInputsPage.paint(); });
      await q.waitForTimeout(60);
      const y = await valueRow('By member type'), yc = await chipOf('By member type');
      check(L + `1366x768 ${th}: By member type at '2 of N types' shows its whole value, and its ⇄ and ring stay inside the card`, /^2 of \d+ types$/.test(yc) && y.theme === th && y.v === 'as set' && y.has > 20 && y.has >= y.need && y.box >= -1 && y.gap >= 6 && y.order && !y.chipCut, JSON.stringify({ chip: yc, ...y }));
    }
    // the small view's copy of the page (picture(), #819) carries the same row names, which the rule above goes by, and the same chips
    const names = () => q.evaluate(() => { const root = TrussInputsPage.on ? document.getElementById('inputsPane') : TrussInputsPage.picture(); return [...root.querySelectorAll('.pgrow')].filter(r => !r.hidden).map(r => { const c = r.querySelector('.pgchip'); return r.dataset.for + ': ' + (c && !c.hidden ? c.textContent : '-'); }); });
    const n1 = await names(); await q.evaluate(() => { const o = document.querySelector('.pgchip[aria-expanded="true"]'); if (o) o.click(); }); await q.click('#inputsPageClose'); await q.waitForTimeout(300); const n2 = await names();
    check(L + 'the small view\'s copy has the page\'s row names and chips', n1.length > 40 && n1.includes('By member type: 2 of 5 types') && n1.join() === n2.join(), JSON.stringify(n1.map((x, i) => [x, n2[i]]).filter(([x, y]) => x !== y).slice(0, 4)));
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- UIE-57 (#1124, UI-W8, WCAG 2.4.11): on a low page a pop-up of the full-screen Inputs page with no room under or over its
  // row still opens wholly inside the page, and the control it gives the focus to is in sight. Its row stands at the bottom edge ----------
  for (const [w, h, theme] of [[844, 390, 'notebook-calc'], [700, 360, 'notebook-calc'], [700, 360, 'notebook-calc-calc']]) {
    const L = `UIE-57 ${w}x${h} ${theme}: `, q = await openPage(b, srv.url, { width: w, height: h }); await q.waitForTimeout(300);
    await q.evaluate(t => { __shell.applyTheme(t); __shell.setState('inputs', 'W'); document.getElementById('inputsPageBtn').click(); }, theme); await q.waitForTimeout(400);
    for (const id of ['swOnP', 'swOnQ']) { await q.evaluate(id => { const c = document.getElementById(id); if (!c.checked) c.click(); }, id); await q.waitForTimeout(60); if (await q.$('.pgpop')) await q.keyboard.press('Escape'); await q.waitForTimeout(60); }   // ticking ⇄ opens its range
    for (const [name, row, key] of [["Diagonals' sweep range", 'pattern', '.pgchip'], ["Δp's sweep range", 'botEnd', '.pgchip'], ['Lateral bracing', 'd3Top', '.pgpick']]) for (const how of ['mouse', 'keyboard']) {
      const sel = `#inputsPane .pgrow[data-for="${row}"] ${key}`;
      const at = await q.evaluate(s => { const o = document.querySelector(s), box = document.getElementById('inputsPane').parentElement; box.scrollTop += o.closest('.pgrow').getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + 1; const r = o.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
      if (how === 'mouse') await q.mouse.click(...at); else { await q.evaluate(s => document.querySelector(s).focus({ preventScroll: true }), sel); await q.keyboard.press('Enter'); }
      await q.waitForTimeout(80);
      const o = await q.evaluate(() => {
        const p = document.querySelector('.pgpop'); if (!p) return null;
        const v = document.getElementById('inputsPane').parentElement.getBoundingClientRect(), r = p.getBoundingClientRect(), a = document.activeElement, f = a.getBoundingClientRect(), end = Math.min(v.bottom, innerHeight);
        return { above: Math.round(v.top - r.top), below: Math.round(r.bottom - end), all: p.scrollHeight <= p.clientHeight || getComputedStyle(p).overflowY === 'auto', inside: p.contains(a), focus: f.top >= Math.max(v.top, r.top) && f.bottom <= Math.min(end, r.bottom) };
      });
      check(L + `${name}, opened by ${how} at the bottom edge, is wholly inside the page, and so is its focused control`, !!o && o.above <= 0 && o.below <= 0 && o.all && o.inside && o.focus, JSON.stringify(o));
      await q.keyboard.press('Escape'); await q.waitForTimeout(60);
    }
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- BPD-59 (#792, #793, UI-S3; TE-B-2031): a card opened full size keeps every row on the page: its picture gives way first,
  // never under 72 px, and nothing scrolls. By mouse and by keyboard; closing gives back the eight cards as they were, focus on the
  // card's title. 'Book length (mm)' says its unit, as Book width and Book thickness do ----------
  for (const [w, h] of [[1440, 900], [1366, 768]]) for (const theme of ['notebook-calc', 'notebook-calc-calc', 'wireframe']) {
    const L = `BPD-59 ${w}x${h} ${theme}: `, q = await openPage(b, srv.url, { width: w, height: h }); await q.waitForTimeout(300);
    await q.evaluate(t => __shell.applyTheme(t), theme); await q.waitForTimeout(250);
    await q.focus('#inputsPageBtn'); await q.keyboard.press('Enter'); await q.waitForTimeout(500);
    const cardsNow = () => q.evaluate(() => JSON.stringify([...document.querySelectorAll('#inputsPane > details.grp')].map(d => [d.id, d.open, ...['', 'svg.te-catpic'].map(s => { const e = s ? d.querySelector(s) : d, r = e && e.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height].map(Math.round); })])));
    const alone = id => q.evaluate(id => {
      const bd = document.querySelector('#win-inputs .s-bd'), v = bd.getBoundingClientRect(), c = document.getElementById(id), s = c.querySelector('svg.te-catpic'), rows = [...c.querySelectorAll('.pgrow')].filter(r => !r.hidden);
      const b = rows.map(r => r.getBoundingClientRect()), shown = [...document.querySelectorAll('#inputsPane > details.grp')].filter(d => d.getClientRects().length).map(d => d.id).join();
      return { shown, n: rows.length, last: Math.round(b[b.length - 1].bottom), page: Math.round(Math.min(v.bottom, innerHeight)), top: Math.round(b[0].top) >= Math.round(v.top), over: bd.scrollHeight - bd.clientHeight, at: bd.scrollTop, doc: document.scrollingElement.scrollHeight - innerHeight,
        pic: s ? Math.round(s.getBoundingClientRect().height) : null, focus: document.activeElement === c.querySelector('summary') };
    }, id);
    const good = (o, id) => o.shown === id && o.n >= 2 && o.top && o.last <= o.page && o.over <= 0 && o.at === 0 && o.doc === 0 && (theme === 'wireframe' ? o.pic === null : o.pic >= 72) && o.focus;
    const before = await cardsNow();
    for (const how of ['mouse', 'keyboard']) {
      const bad = [], back = [];
      for (const id of ORDER) {
        const act = async () => { if (how === 'mouse') await q.click(`#${id} > summary h3`); else { await q.focus(`#${id} > summary`); await q.keyboard.press('Enter'); } await q.waitForTimeout(120); };
        await act(); const o = await alone(id); if (!good(o, id)) bad.push([id, o]);
        if (how === 'mouse') await act(); else { await q.keyboard.press('Escape'); await q.waitForTimeout(120); }
        const f = await q.evaluate(id => document.activeElement === document.querySelector(`#${id} > summary`) && __shell.inputsPage, id), now = await cardsNow();
        if (!f || now !== before) back.push([id, f, now === before ? 'same' : now]);
      }
      check(L + `each of the eight cards opened by ${how} has every row on the page, nothing scrolls, its picture 72 px or more (UI-S3, #792)`, !bad.length, JSON.stringify(bad));
      check(L + `closed again by ${how === 'mouse' ? 'its title' : 'Esc'}: the eight cards as they were, focus on the card's title`, !back.length, JSON.stringify(back));
    }
    // a row that appears while the card is open (an arch adds Δh) still fits
    await q.click('#g-geo > summary h3'); await q.waitForTimeout(120);
    const n0 = (await alone('g-geo')).n; await q.evaluate(() => document.querySelector('#topShape button[data-v="arc"]').click());
    // the fit follows the new row by two frames, which a busy machine can draw slowly: wait for it, up to 10 s
    await q.waitForFunction(n => { const bd = document.querySelector('#win-inputs .s-bd'); return [...document.querySelectorAll('#g-geo .pgrow')].filter(r => !r.hidden).length > n && bd.scrollHeight <= bd.clientHeight; }, n0, { timeout: 10000 }).catch(() => {});
    const arc = await alone('g-geo');
    check(L + 'a row added while Geometry is open (Δh, with an arch) is on the page too', arc.n === n0 + 1 && good(arc, 'g-geo'), JSON.stringify({ n0, arc }));
    await q.keyboard.press('Escape'); await q.waitForTimeout(120);
    const bk = await q.evaluate(() => { const l = document.querySelector('.pgrow[data-for="bookLen"] .lbl'); return { t: l.textContent, cut: l.scrollWidth > l.clientWidth + 1 }; });
    const nm = await q.getByRole('spinbutton', { name: 'Book length (mm)', exact: true }).evaluateAll(es => es.map(e => e.id).join());
    check(L + '\'Book length (mm)\' on its row, not cut off, and as the box\'s accessible name (#793)', bk.t === 'Book length (mm)' && !bk.cut && nm === 'bookLen', JSON.stringify({ bk, nm }));
    check(L + 'no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }

  // ---------- RMA-155 (#1110, WCAG 4.1.2, 1.3.1; TE-B-2317): in Sweep settings the 'at most ... designs' box has its own name, and the
  // switch before it keeps the whole sentence as its name ----------
  {
    const q = await openPage(b, srv.url, { width: 1366, height: 900 }); await q.waitForTimeout(300);
    const cdp = await q.context().newCDPSession(q); await cdp.send('Accessibility.enable');
    const said = async id => { const { result } = await cdp.send('Runtime.evaluate', { expression: `document.getElementById('${id}')` }); const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false }); const n = nodes[0]; return `${n.role && n.role.value}: ${n.name ? n.name.value : ''}`; };
    await q.evaluate(() => { __shell.setState('sweep', 'W'); const m = document.getElementById('sweepMore'); if (m.getAttribute('aria-expanded') !== 'true') m.click(); }); await q.waitForTimeout(300);
    const box = await said('autoLimit'), sw = await said('autoRerun'), cap = await said('bigCap');
    check("#1110: the 'at most ... designs' box is named 'Re-run automatically: at most this many designs'", box === 'spinbutton: Re-run automatically: at most this many designs', box);
    check("#1110: the switch before it keeps the whole sentence as its name, and 'Max designs per run' its own", /^(checkbox|switch): Re-run automatically when the sweep has at most .*designs$/.test(sw) && cap === 'spinbutton: Max designs per run', JSON.stringify([sw, cap]));
    check('#1110: no page errors', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
    await q.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} inputs checks pass`);
process.exit(bad.length ? 1 : 0);
