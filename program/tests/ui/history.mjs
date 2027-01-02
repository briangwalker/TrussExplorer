// Design history keeps keyboard focus when its table is drawn again (#640, WCAG 2.4.3; RMA-91, TE-B-2048), on the
// balsaPixel layout at 1366 x 768 and 1024 x 600. renderHistory() replaces the whole table, so without help the control that
// has focus is gone and focus drops to <body>. Every step below waits until the table really was drawn again.
//  (1) ArrowDown twice, ArrowUp and Space on the 'Compare the others with this one' radios
//  (2) Load by Enter, and the same-in-every-row and ditto marks after it, (3) an entry logged while a radio or a Load button has focus, (4) a 1 px window resize
//  (5) focus outside the table stays there, and an entry that is gone leaves focus alone
//  (6) an entry whose saved time holds quotes, < and & is only text
//  (7) giving focus back doesn't scroll to a row that was out of view
//  (8) a control in view stays in view, at the same place, when a new row comes in above it (UI-K4, WCAG 2.4.11; TE-B-2068)
//  (9) Tab to Load where the table is a little wider than its box: the focus ring is whole at the right edge, in every theme,
//      also after Load by Enter; a mouse press doesn't move the table (UI-K4, WCAG 2.4.11; RMA-100, TE-B-2089)
//  (10) the header row stays while the rows scroll, at the four sizes of UI-A24, and a Load reached by Tab or Shift+Tab is wholly below
//      it (UI-A24, UI-S6, WCAG 2.4.11; UIE-36, TE-B-2185, #918)
//  (11) a short window (UI-A24; UIE-37, TE-B-2197, #918): at 1024 x 600 the list takes the box beside View options and shows 3 whole rows,
//      clear of every window; the help text folds behind an ⓘ only where 3 rows wouldn't show, and the ⓘ and Esc work by key
//  (12) the text the ⓘ opens comes after the keys in the page as on screen, and its first line is scrolled into view (WCAG 1.3.2; UIE-38, TE-B-2210)
//  (13) a phone held sideways, the small view open: the list ends beside it, and a Load reached by Tab is whole, its ring included, and on
//      top (UI-A24, UI-W23, WCAG 2.4.11; UIE-39, TE-B-2213)
//  (14) there, with Inputs in words too: it shows as its icons, the Loads are whole, › opens the words as a peek, and folding the small view gives
//      the words back; Esc also closes the peek with the focus outside it, and leaves the focus there (UI-W15, UI-W9, UI-A24; UIE-42, TE-B-2229)
//  (15) pointing at the folded Inputs tab there peeks at the same icons, and the focus is never lost with them (UI-W15, UI-W9, UI-K2; UIE-46, UIE-47)
//  (16) the window changes size: a Load reached by Tab stays whole and on top, one scrolled out of view first isn't pulled back, and the focus that
//      goes between a section of Inputs and its icon is in view (UI-A24, UI-W23, WCAG 2.4.11; UIE-45, TE-B-2241)
//   node tests/ui/history.mjs
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('history: ');
const BKEY = 'se310-truss-backups', ODD = `2026-12-01"'><b id="odd">x</b>&amp;<`;
// what the app holds after reading it: cleanData() swaps quotes and angle brackets for look-alikes and leaves & alone
const ODD_READ = '2026-12-01”’›‹b id=”odd”›x‹/b›&amp;‹';

// where focus is: the entry is known by its own name (in its Design cell), never by its row number
const at = p => p.evaluate(() => {
  const a = document.activeElement, tr = a && a.closest('#histTbl tr'), r = document.querySelector('#histTbl input[name="base"]:checked');
  const name = x => (x.cells[2].textContent.match(/Entry \w+/) || ['another entry'])[0];
  return { on: tr ? `${a.matches('input') ? 'radio' : a.matches('button') ? 'load' : a.tagName} ${name(tr)}` : a === document.body ? 'body' : a.id || a.tagName, base: r ? name(r.closest('tr')) : '', rows: document.querySelectorAll('#histTbl tbody tr').length };
});
// RMA-104 (TE-B-2118): the page also draws this table by itself: 30 ms after Analysis opens (setFsCore() in 90-controls.js), and when
// it keeps its own copy of the bridge 15 s after the last change ('after your changes', updateAll() in 20-inputs.js). One of those
// between a key's down and up loses the press, and redraw() takes it for its own. So every page here makes that copy after 200 ms
// (as pippreview.mjs does, RMA-103; the timer is found by its text, any other 15000 ms timer stays as it is), settle() waits for both,
// and from then on openHist() turns the copy off: made early after every change, it would add the row that a check here waits for
// from Log or Load, and hide that theirs is missing.
const copySoon = () => {
  const real = window.setTimeout; window.__copy = { set: 0, ran: 0, off: false };
  window.setTimeout = function (f, ms, ...a) {
    if (ms !== 15000 || typeof f !== 'function' || !/after your changes/.test(String(f))) return real.call(window, f, ms, ...a);
    const c = window.__copy, n = ++c.set; if (c.off) { c.ran = n; return 0; }
    return real.call(window, () => { try { f(...a); } finally { c.ran = n; } }, 200);
  };
};
const bCopySoon = { newPage: async o => { const p = await b.newPage(o); await p.addInitScript(copySoon); return p; } };
// until the newest change's copy is made and the table hasn't been drawn again for 300 ms. The page counts the 300 ms itself, so on a
// slow computer its 30 ms timer still comes first
const settle = p => p.evaluate(() => new Promise((done, fail) => {
  const tb = document.getElementById('histTbl'), t0 = Date.now(); let t = 0;
  const wait = () => { clearTimeout(t); t = setTimeout(() => {
    const c = window.__copy; if (c.ran === c.set) { ob.disconnect(); done(); }
    else if (Date.now() - t0 > 10000) { ob.disconnect(); fail(new Error('the history table did not settle in 10 s: ' + JSON.stringify(c))); } else wait();
  }, 300); };
  const ob = new MutationObserver(wait); ob.observe(tb, { childList: true }); wait();
}));
const copyFound = async (p, t) => { const c = await p.evaluate(() => window.__copy); check(t + "the page's own timed copy of the bridge was found, and is made before the first step (RMA-104)", c.set > 0 && c.ran === c.set, JSON.stringify(c)); };
// do something, then wait until the table it started with has been replaced
async function redraw(p, act) {
  await p.evaluate(() => { document.querySelector('#histTbl tbody').id = 'histOld'; });
  await act();
  await p.waitForFunction(() => !document.getElementById('histOld'), null, { timeout: 5000 });
  await settle(p);   // a changed bridge draws the table once more a moment later; let that pass, so the next step waits for its own
  return at(p);
}
const focusOn = (p, name, sel) => p.evaluate(([n, s]) => { [...document.querySelectorAll('#histTbl tbody tr')].find(r => r.cells[2].textContent.includes(n)).querySelector(s).focus(); }, [name, sel]);
// change the bridge, then log it: a new first row (the button is pressed by script, so focus stays where it is)
const logNew = (p, h) => p.evaluate(v => {
  const e = document.getElementById('height'); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true })));
  document.getElementById('logDesign').click();
}, h);
// n entries made from the app's own first backup, each with its own name, height and saved time; `odd` replaces one time
async function seed(p, n, odd) {
  await p.evaluate(([k, n, odd]) => {
    const one = JSON.parse(localStorage.getItem(k))[0], L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    localStorage.setItem(k, JSON.stringify(Array.from({ length: n }, (_, i) => {
      const q = JSON.parse(JSON.stringify(one)); q.name = `Entry ${L[i]}`; q.why = 'test'; q.bridge.height = 40 + i; q.sum.wood += 10 * (i + 1);
      q.when = odd && i === 1 ? odd : new Date(Date.UTC(2026, 11, 1, 12, 0, 0) - i * 3600e3).toISOString(); return q;
    })));
  }, [BKEY, n, odd]);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
  await waitRows(p);
  await p.waitForFunction(([k, n]) => JSON.parse(localStorage.getItem(k)).length > n, [BKEY, n], { timeout: 10000 });   // the 'when the page opened' copy
  await openHist(p);
}
async function openHist(p) {
  await p.evaluate(() => __shell.go('analysis'));
  await p.waitForSelector('#trackTabs [data-t="hist"]', { state: 'visible', timeout: 10000 });
  await p.focus('#trackTabs [data-t="hist"]'); await p.keyboard.press('Enter');
  await p.waitForSelector('#histTbl input[name="base"]', { state: 'visible', timeout: 10000 });
  await settle(p); await p.evaluate(() => { window.__copy.off = true; });
}

// ---------- (9) the ring round Load, at the table's right edge ----------
// how far the focused control and its ring (outline width + offset) stay inside the table's box on the right
const ringAt = p => p.evaluate(() => {
  const e = document.activeElement, box = document.getElementById('histTbl').parentElement, s = getComputedStyle(e), r = n => Math.round(n * 10) / 10;
  const ring = s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
  return { load: e.matches('#histTbl button[data-h]'), ring: r(ring), shown: e.matches(':focus-visible') && ring > 0, over: box.scrollWidth - box.clientWidth, left: r(box.scrollLeft),
    room: r(box.getBoundingClientRect().left + box.clientLeft + box.clientWidth - e.getBoundingClientRect().right - ring) };
});
const whole = g => g.load && g.shown && g.room >= -0.05;
async function ringRound(w) {
  const t = `${w}x768: `, p = await openPage(bCopySoon, srv.url, { width: w, height: 768 });
  await waitRows(p); await p.waitForFunction(k => !!localStorage.getItem(k), BKEY, { timeout: 10000 });
  await seed(p, 4); await copyFound(p, t);
  const themes = await p.evaluate(() => {
    __shell.state.unlocks = { firstSweepAt: null, usedMs: 21 * 60000, lastTickMs: null };   // OG is locked on a new page
    return __shell.themes.map(t => t.id);
  });
  check(t + 'every theme is gone through, OG included', themes.length >= 6 && themes.includes('og'), themes.join());
  const start = () => p.evaluate(() => { const r = document.querySelector('#histTbl input[name="base"]:checked'); r.focus(); r.closest('.tablewrap').scrollLeft = 0; });
  let overflowed = 0;
  for (const th of themes) {
    await p.evaluate(th => __shell.applyTheme(th), th); await p.waitForTimeout(400);
    const on = await p.evaluate(() => document.getElementById('stage').dataset.theme);
    await start(); await p.keyboard.press('Tab');
    let g = await ringAt(p); if (g.over > 0) overflowed++;
    check(t + `${th}, Tab from the Base radio to Load: the ring is whole at the right edge`, on === th && whole(g), JSON.stringify({ on, ...g }));
    const was = await at(p), now = await redraw(p, () => p.keyboard.press('Enter')); g = await ringAt(p);
    check(t + `${th}, Load by Enter: focus stays on that row's Load, the ring still whole`, was.on.startsWith('load') && now.on === was.on && whole(g), JSON.stringify({ was, now, ...g }));
    // a mouse press on the part of Load that shows; let go elsewhere, so nothing is loaded. Where a wider font puts Load wholly
    // out of view (OG in CI: 98 px over), the table is first scrolled until 12 px of it show
    await start();
    const m = await p.evaluate(() => {
      const e = document.querySelector('#histTbl input[name="base"]:checked').closest('tr').querySelector('button[data-h]'), box = e.closest('.tablewrap');
      const edge = box.getBoundingClientRect().left + box.clientLeft + box.clientWidth, out = e.getBoundingClientRect().left + 12 - edge;
      if (out > 0) box.scrollLeft = Math.ceil(out);
      const r = e.getBoundingClientRect(); return { x: r.left + 5, y: (r.top + r.bottom) / 2, left: box.scrollLeft };
    });
    await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.waitForTimeout(50); g = await ringAt(p);
    await p.mouse.move(5, 5); await p.mouse.up();
    check(t + `${th}, a mouse press on Load doesn't move the table`, g.load && g.left === Math.round(m.left * 10) / 10, JSON.stringify({ was: m.left, ...g }));
  }
  check(t + 'in at least one theme the table is wider than its box', overflowed > 0, `${overflowed} of ${themes.length}`);
  check(t + 'no page errors (the ring)', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}

// ---------- (10) the header row stays, only the rows scroll ----------
async function pinned() {
  const p = await openPage(bCopySoon, srv.url, { width: 1024, height: 600 });
  await waitRows(p); await p.waitForFunction(k => !!localStorage.getItem(k), BKEY, { timeout: 10000 });
  await seed(p, 24);
  // the header row, the list's own box (whichever one scrolls), and the control that has focus with its ring
  const look = () => p.evaluate(() => {
    const T = document.getElementById('histTbl'), P = T.closest('[data-panel="hist"]'), r = n => Math.round(n * 10) / 10, R = e => e.getBoundingClientRect();
    let box = T.parentElement; while (box !== P && !(box.scrollHeight > box.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    const a = document.activeElement, s = getComputedStyle(a), ring = s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    const head = R(T.tHead.rows[0]), v = R(box), low = Math.min(v.top + box.clientHeight, innerHeight), c = R(a), top = Math.max(head.bottom, v.top);
    return { head: r(head.top), keys: r(R(document.getElementById('logDesign')).top), help: R(P.querySelector('p.note')).height > 5, left: r(box.scrollTop), more: box.scrollHeight - box.clientHeight,
      page: [scrollY, document.scrollingElement.scrollTop, document.scrollingElement.scrollHeight - innerHeight], x: v.left + 200, y: (Math.max(v.top, head.bottom) + low) / 2,
      rows: [...T.tBodies[0].rows].filter(e => R(e).top >= top - 1 && R(e).bottom <= low + 1).length,
      load: a.matches('#histTbl button[data-h]') ? +a.dataset.h : -1, above: r(c.top - ring - top), below: r(low - c.bottom - ring) };
  });
  // walk the Load buttons with one key; the ones not wholly between the header and the box's lower edge, ring included
  const walk = async (key, from, n) => {
    await p.evaluate(i => document.querySelectorAll('#histTbl button[data-h]')[i].focus(), from);
    const seen = [], bad = [];
    for (let i = 0; i < n; i++) { await p.keyboard.press(key); const g = await look(); if (g.load < 0) continue; seen.push(g.load); if (g.above < -0.5 || g.below < -0.5) bad.push([g.load, g.above, g.below]); }
    return { seen: new Set(seen).size, bad };
  };
  for (const [w, h] of [[1024, 600], [1366, 768], [1440, 900], [1857, 960]]) {
    const t = `${w}x${h}: `;
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await settle(p);
    await p.evaluate(() => { document.activeElement.blur(); for (let e = document.getElementById('histTbl'); e; e = e.parentElement) e.scrollTop = 0; });
    const a = await look(); await p.mouse.move(a.x, a.y); await p.mouse.wheel(0, 200); await p.waitForTimeout(300);
    const z = await look();
    check(t + 'the list scrolled: the header row and the keys are where they were, and the page has not moved', z.left > 50 && Math.abs(z.head - a.head) <= 1 && Math.abs(z.keys - a.keys) <= 1 && z.page.every(v => v === 0), JSON.stringify({ a, z }));
    check(t + 'at least 3 whole rows and the help text show when the tab opens', a.rows >= 3 && a.help, JSON.stringify({ rows: a.rows, help: a.help }));
    const n = (await at(p)).rows, up = await walk('Shift+Tab', n - 1, n - 1), down = await walk('Tab', 0, n);
    check(t + 'Load by Shift+Tab, up the whole list: each one and its ring wholly below the header', up.seen >= n - 2 && !up.bad.length, JSON.stringify({ n, ...up }));
    check(t + 'Load by Tab, down the whole list: the same', down.seen >= n - 2 && !down.bad.length, JSON.stringify({ n, ...down }));
  }
  // ---------- (12) the Base radios by the arrow keys ----------
  // each radio reached by ArrowDown or ArrowUp, through 25 rows, shows whole with its ring (UI-K4, WCAG 2.4.11; RMA-123, TE-B-2204, #934)
  // each press draws the table again; the two frames after that are when shell.js gives new buttons their class, which can still move the rows
  await p.setViewportSize({ width: 1857, height: 960 }); await p.evaluate(() => __shell.applyTheme('wireframe')); await p.waitForTimeout(400); await settle(p);
  const nr = (await at(p)).rows, cut = [], reached = new Set(); let presses = 0, moreBelow = 0;
  await p.evaluate(() => { document.querySelector('#histTbl input[data-b="0"]').click(); }); await settle(p);
  await p.evaluate(() => { for (let e = document.getElementById('histTbl'); e; e = e.parentElement) e.scrollTop = 0; document.querySelector('#histTbl input[data-b="0"]').focus({ preventScroll: true }); });
  for (const [key, step] of [['ArrowDown', 1], ['ArrowUp', -1]]) for (let i = 1; i < nr; i++) {
    const want = step > 0 ? i : nr - 1 - i;
    await p.evaluate(() => { document.querySelector('#histTbl tbody').id = 'histOld'; });
    await p.keyboard.press(key); presses++;
    await p.waitForFunction(() => !document.getElementById('histOld'), null, { timeout: 5000 });
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    const g = await look(), on = await p.evaluate(() => { const a = document.activeElement; return a.matches('#histTbl input[data-b]:checked') ? +a.dataset.b : -1; });
    if (on === want) reached.add(on); else cut.push([key, want, 'focus on', on]);
    moreBelow = Math.max(moreBelow, g.more); if (g.above < -0.5 || g.below < -0.5) cut.push([key, on, g.above, g.below]);
  }
  check('1857x960: wireframe, ArrowDown and ArrowUp through 25 rows: each Base radio and its ring show whole, between the header and the lower edge', nr === 25 && reached.size === nr && moreBelow > 50 && !cut.length, JSON.stringify({ nr, presses, reached: reached.size, moreBelow, cut }));
  // ---------- (13) the Base radios' spoken names ----------
  // each one says which bridge it is, and a design name with quotes, < and & stays text (UI-K4, WCAG 2.4.6; RMA-124, TE-B-2208)
  // Entry B gets a name with quotes, < and &; the app reads it as ODD_READ reads a saved time: look-alikes for quotes and brackets, & left alone
  await redraw(p, () => p.evaluate(k => {
    const l = JSON.parse(localStorage.getItem(k)); l.find(q => q.name === 'Entry B').name = `Entry B"'><b id="oddName">x</b>&amp;<`;
    localStorage.setItem(k, JSON.stringify(l)); window.dispatchEvent(new Event('resize'));
  }, BKEY));
  const said = await p.evaluate(() => [...document.querySelectorAll('#histTbl tbody tr')].map(r => ({ says: r.querySelector('input[data-b]').getAttribute('aria-label'), when: r.cells[1].textContent, design: r.cells[2].textContent, cells: r.cells.length })));
  const entry = r => (r.design.match(/^Entry [A-Z](?= · )/) || [''])[0], plain = said.filter(entry);
  check("each Base radio's spoken name holds its own row's design name and time", plain.length === 23 && plain.every(r => r.says === `Compare the others with this one: ${entry(r)}, ${r.when}`) && new Set(said.map(r => r.says)).size === said.length, JSON.stringify([said.length, plain.length, ...said.slice(0, 3)]));
  const oddOne = said.find(r => r.design.startsWith('Entry B”')), tag = await p.evaluate(() => !!document.getElementById('oddName'));
  check('a design name with quotes, < and & is only text in the spoken name too: the whole row, no new element', !!oddOne && oddOne.cells === 12 && !tag && oddOne.says === `Compare the others with this one: Entry B”’›‹b id=”oddName”›x‹/b›&amp;‹, ${oddOne.when}`, JSON.stringify({ tag, ...oddOne }));
  // the Load buttons too: the word on the button first, then the same name and time as the row's radio (WCAG 2.5.3; RMA-126, TE-B-2212)
  const loads = await p.evaluate(() => [...document.querySelectorAll('#histTbl tbody tr')].map(r => { const e = r.querySelector('button[data-h]'); return { says: e.getAttribute('aria-label'), word: e.textContent, tip: e.title }; }));
  check("each Load button's spoken name is 'Load: ' and its own row's design name and time, the odd name as text only; its word and hover text stay", loads.length === said.length && loads.every((l, i) => l.word === 'Load' && l.tip === 'Change your bridge back to this one'
    && l.says === `Load: ${said[i] === oddOne ? 'Entry B”’›‹b id=”oddName”›x‹/b›&amp;‹' : entry(said[i]) || said[i].design.split(' · ')[0]}, ${said[i].when}`) && new Set(loads.map(l => l.says)).size === loads.length, JSON.stringify(loads.slice(0, 3)));
  check('no page errors (the header row)', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}

// ---------- (11) a short window ----------
async function short() {
  const p = await openPage(bCopySoon, srv.url, { width: 1024, height: 600 });
  await waitRows(p); await p.waitForFunction(k => !!localStorage.getItem(k), BKEY, { timeout: 10000 });
  // a fixed name: seed() reloads, and the page's own first copy carries it. With a short random one (Ivy, Oak) its row is 67 px, not 85, and the help text has room
  await p.evaluate(() => { const e = document.getElementById('name'); e.value = 'Maple Pratt k3f9'; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); });
  await seed(p, 24);
  const look = () => p.evaluate(() => {
    const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, on = e => !!e && !e.hidden && e.getClientRects().length > 0;
    const T = document.getElementById('histTbl'), w = T.parentElement, P = w.parentElement, L = R(P), v = R(w), low = Math.min(v.t + w.clientHeight, L.b), i = document.getElementById('histHelpBtn');
    const over = ['win-view', 'win-pip', 'win-sweep', 'win-inputs', ...document.querySelectorAll('.tabE')].map(e => typeof e === 'string' ? document.getElementById(e) : e)
      .filter(e => { if (!on(e)) return false; const q = R(e); return q.l < L.r && q.r > L.l && q.t < L.b && q.b > L.t; }).map(e => e.id || e.dataset.tab);
    return { rows: [...T.tBodies[0].rows].filter(r => R(r).b <= low + 1).length, box: [L.l, L.t, L.r, L.b].map(Math.round), over, pip: on(document.getElementById('win-pip')),
      help: on(document.getElementById('histHelp')), info: on(i), open: i && i.getAttribute('aria-expanded'), focus: document.activeElement.id, page: document.scrollingElement.scrollHeight - innerHeight };
  });
  const set = async (w, h, st, th) => {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate(([st, th]) => { __shell.applyTheme(th); for (const k in st) __shell.setState(k, st[k]); }, [st, th]);
    await p.waitForTimeout(500); await settle(p); return look();
  };
  for (const th of ['notebook-calc', 'wireframe', 'blueprint']) for (const pip of ['W', 'T']) {
    const g = await set(1024, 600, { pip, inputs: 'T', view: 'W' }, th);
    check(`1024x600 ${th}, small view ${pip === 'W' ? 'open' : 'folded'}: 3 whole rows at first, and the list is clear of every window`, g.rows >= 3 && !g.over.length && g.pip === (pip === 'W') && g.page === 0, JSON.stringify(g));
  }
  // (15) one jump to a much smaller window, nothing pressed after it: the sweep bar turns into icons, so the small view above it moves, and the list follows
  for (const th of ['notebook-calc', 'wireframe']) {
    await set(1366, 768, { pip: 'W', inputs: 'T', view: 'T' }, th); await p.setViewportSize({ width: 800, height: 480 }); await p.waitForTimeout(500); await settle(p);
    const a = await look(); await p.evaluate(() => { __shell.layout(); __shell.layout(); }); const c = await look();
    check(`1366x768 straight to 800x480, ${th}, the small view open: the list is clear of every window, and laying out again doesn't change its height`, a.pip && !a.over.length && a.page === 0 && a.box[1] === c.box[1] && a.box[3] === c.box[3], JSON.stringify({ a, again: c.box }));
  }
  // Inputs open: no narrower box is wide enough, and at 750 px high the folded text makes room for the 3rd row
  let g = await set(1280, 750, { pip: 'W', inputs: 'W', view: 'W' }, 'notebook-calc');
  check('1280x750, Inputs open: the help text is folded behind the ⓘ, and 3 whole rows show', g.rows >= 3 && !g.help && g.info && g.open === 'false', JSON.stringify(g));
  await p.focus('#clearLog'); await p.keyboard.press('Tab'); const at0 = await look();
  await p.keyboard.press('Enter'); await p.waitForTimeout(200); g = await look();
  check('Tab from Clear history reaches the ⓘ, and Enter opens the text with focus still on it', at0.focus === 'histHelpBtn' && g.help && g.open === 'true' && g.focus === 'histHelpBtn', JSON.stringify({ at0, g }));
  await p.keyboard.press('Tab'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); g = await look();
  check('Esc in the tab closes it, and focus goes back to the ⓘ', !g.help && g.open === 'false' && g.focus === 'histHelpBtn' && g.rows >= 3, JSON.stringify(g));
  g = await set(1440, 900, { inputs: 'T' }, 'notebook-calc');
  check('a taller window: the text shows, the ⓘ is gone, and focus is on Log current design, not lost', g.help && !g.info && g.focus === 'logDesign', JSON.stringify(g));
  // (12) the opened text in the page's own order, and in view (UIE-38, TE-B-2210): Inputs and the small view open leave the tab 47 px
  const text = () => p.evaluate(() => {
    const h = document.getElementById('histHelp'), P = h.parentElement, g = document.createRange(), v = P.getBoundingClientRect(); g.selectNodeContents(h);
    const l = g.getClientRects()[0], e = l && document.elementFromPoint(l.left + 9, (l.top + l.bottom) / 2);
    return { order: [...P.children].map(c => c.id || c.className).join(' '), line: !!l && l.top >= v.top - 1 && l.bottom <= v.bottom + 1 && e === h, tab: Math.round(v.height), focus: document.activeElement.id, page: scrollY + document.getElementById('stage').scrollTop };
  });
  await set(1024, 600, { pip: 'W', inputs: 'W', view: 'W' }, 'notebook-calc');
  await p.focus('#histHelpBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); let x = await text();
  check('1024x600, Inputs and the small view open: Enter on the ⓘ brings the first line of the text into view, the focus stays on the ⓘ and the page stays put', x.line && x.focus === 'histHelpBtn' && x.page === 0, JSON.stringify(x));
  check('opened, the text comes after the keys and before the table in the page too', x.order === 'btns histHelp tablewrap', x.order);
  await set(1440, 900, { inputs: 'T' }, 'notebook-calc'); x = await text();
  check('a taller window with the text still open: it stands before the keys again', x.order === 'histHelp btns tablewrap' && x.line, JSON.stringify(x));
  // (13) beside the open small view (UIE-39, TE-B-2213): 5 presses of Tab from the first radio, and the key with its ring each time
  const key = () => p.evaluate(() => {
    const a = document.activeElement; if (!a.matches('#histTbl button[data-h]')) return { on: a.id || a.tagName, ok: false };
    const R = e => e.getBoundingClientRect(), T = document.getElementById('histTbl'), w = T.parentElement, s = getComputedStyle(a), ring = s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    const c = R(a), v = R(w), P = R(w.parentElement), pip = R(document.getElementById('win-pip')), o = { l: c.left - ring, t: c.top - ring, r: c.right + ring, b: c.bottom + ring };
    const whole = o.l >= v.left - .5 && o.r <= v.left + w.clientWidth + .5 && o.t >= Math.max(R(T.tHead.rows[0]).bottom, P.top) - .5 && o.b <= Math.min(v.top + w.clientHeight, P.bottom) + .5, clear = o.r <= pip.left || o.l >= pip.right || o.b <= pip.top || o.t >= pip.bottom;
    const free = [[.5, .5], [.05, .1], [.95, .1], [.05, .9], [.95, .9]].filter(([x, y]) => a.contains(document.elementFromPoint(c.left + c.width * x, c.top + c.height * y))).length;
    return { on: a.dataset.h, ring, whole, clear, free, ok: ring > 0 && whole && clear && free === 5 };
  });
  for (const [w, h] of [[844, 390], [700, 360]]) {
    g = await set(w, h, { pip: 'W', inputs: 'T' }, 'notebook-calc'); const pl = await p.evaluate(() => Math.round(document.getElementById('win-pip').getBoundingClientRect().left));
    check(`${w}x${h}, the small view open: the list ends 8 px left of it, clear of every window, and the page doesn't scroll`, g.pip && Math.abs(pl - 8 - g.box[2]) <= 1 && !g.over.length && g.page === 0, JSON.stringify({ g, pl }));
    await p.focus('#histTbl input[name="base"]'); const ks = []; for (let i = 0; i < 5; i++) { await p.keyboard.press('Tab'); ks.push(await key()); }
    check(`${w}x${h}: each Load reached by Tab is whole, its ring included, and on top`, ks.every(k => k.ok) && new Set(ks.map(k => k.on)).size === 5, JSON.stringify(ks));
  }
  // folded, the list is wide; opened again, it narrows, and the Load that has the focus comes along
  await set(844, 390, { pip: 'T' }, 'notebook-calc'); await p.focus('#histTbl button[data-h]'); await set(844, 390, { pip: 'W' }, 'notebook-calc'); const k = await key();
  check('844x390: opening the small view keeps the focused Load whole and on top', k.ok, JSON.stringify(k));
  // (14) Inputs asked for in words there (UIE-42, TE-B-2229): its tab gives the icons, › the words as a peek
  const inp = () => p.evaluate(() => { const I = document.getElementById('win-inputs'), a = document.activeElement, r = I.getBoundingClientRect(), hit = [...document.querySelectorAll('#win-pip,#win-sweep')].some(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; });
    return { shows: I.dataset.state + (I.classList.contains('peek') ? ' peek' : ''), saved: __shell.state.w.analysis.inputs, focus: I.contains(a) ? a.dataset.step || a.dataset.ic || a.tagName : a.tagName, hit }; });
  const press = async k => { await p.keyboard.press(k); await p.waitForTimeout(300); return inp(); };
  for (const [w, h] of [[740, 360], [800, 430]]) {
    const t = `${w}x${h}, the small view open: `; await set(w, h, { pip: 'W', inputs: 'T', view: 'T' }, 'notebook-calc');
    await p.focus('.tabE[data-tab="inputs"]'); let i = await press('Enter'); await settle(p); g = await look();
    check(t + "Enter on Inputs' tab shows its icons, saved as words, the focus on ›, and the list is clear of every window", i.shows === 'I' && i.saved === 'W' && i.focus === 'grow' && !g.over.length && g.page === 0, JSON.stringify({ i, g }));
    i = await press('Enter'); const e = await press('Escape');
    check(t + '› opens the words as a peek clear of the small view and the sweep bar, and Esc gives the icons back with the focus on ›', i.shows === 'W peek' && i.focus === 'shrink' && !i.hit && e.shows === 'I' && e.saved === 'W' && e.focus === 'grow', JSON.stringify({ i, e }));
    // the focus moved out of the peek by Shift+Tab: a key under it is hidden, so Esc closes the peek and leaves the focus there (UI-W9, WCAG 2.4.11; QA on #1004)
    const under = () => p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(), e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return { on: a.id || a.name || a.tagName, hid: !!e && document.getElementById('win-inputs').contains(e) }; });
    await p.evaluate(() => { const i = document.getElementById('histHelpBtn'); if (i.getAttribute('aria-expanded') === 'true') i.click(); });   // left open by (12): its text would take the first Esc
    await press('Enter'); let u = await under(); for (let n = 0; n < 60 && u.on !== 'logDesign'; n++) { await p.keyboard.press('Shift+Tab'); u = await under(); }
    const u1 = (await inp()).shows; i = await press('Escape'); const u2 = await under();
    check(t + 'with the focus on Log current design, under the peek, Esc closes the peek and the focus stays there, in view', u.on === 'logDesign' && u.hid && u1 === 'W peek' && i.shows === 'I' && i.saved === 'W' && u2.on === 'logDesign' && !u2.hid, JSON.stringify({ u, u1, i, u2 }));
    await p.focus('#histTbl input[name="base"]'); const ks = []; for (let n = 0; n < 5; n++) { await p.keyboard.press('Tab'); ks.push(await key()); }
    check(t + 'each Load reached by Tab is whole, its ring included, and on top', ks.every(k => k.ok) && new Set(ks.map(k => k.on)).size === 5, JSON.stringify(ks));
    await p.focus('#win-inputs [data-ic="g2"]'); await set(w, h, { pip: 'T' }, 'notebook-calc'); i = await inp();
    check(t + "folding it gives Inputs' words back, and the focus goes from a section's icon to that section", i.shows === 'W' && i.saved === 'W' && i.focus === 'SUMMARY', JSON.stringify(i));
  }
  // (15) pointing at that tab peeks at the same icons (UIE-46, TE-B-2244); where the words have room it still peeks at them
  const tabAt = async () => { const q = await p.evaluate(() => { const r = document.querySelector('.tabE[data-tab="inputs"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.mouse.move(700, 5); await p.mouse.move(...q); await p.waitForTimeout(400); return wide(); };
  const wide = async () => ({ ...await inp(), w: await p.evaluate(() => Math.round(document.getElementById('win-inputs').getBoundingClientRect().width)), tab: await p.evaluate(() => !document.querySelector('.tabE[data-tab="inputs"]').hidden) });
  const off = async () => { await p.mouse.move(700, 5); await p.waitForTimeout(700); return wide(); };
  const icons = i => i.shows === 'I peek' && i.w === 52 && i.saved === 'T' && i.tab, shut = i => i.shows === 'T' && i.w === 0 && i.saved === 'T' && i.tab;
  await set(740, 360, { pip: 'W', inputs: 'T', view: 'T' }, 'notebook-calc'); await p.focus('#logDesign');
  const h0 = await tabAt(), h1 = await off();
  check("740x360, the small view open: pointing at Inputs' tab peeks at its icons, the saved state stays the tab, and moving away closes it", icons(h0) && shut(h1) && h1.focus === 'BUTTON', JSON.stringify([h0, h1]));
  const h2 = await tabAt(); await press('Escape'); const h3 = await wide(); await tabAt(); await p.evaluate(() => document.querySelector('#win-inputs [data-ic="g1"]')?.focus()); await press('Escape');
  const h4 = await wide(), h5 = await p.evaluate(() => document.activeElement.dataset.tab);
  check('Esc closes it too, and with the focus on an icon the focus goes to the tab', icons(h2) && shut(h3) && h3.focus === 'BUTTON' && shut(h4) && h5 === 'inputs', JSON.stringify([h2, h3, h4, h5]));
  await tabAt(); await off(); const h10 = await p.evaluate(() => document.activeElement.dataset.tab);
  check('with the focus on the tab, pointing at it and away again leaves the focus there', h10 === 'inputs', String(h10));
  await tabAt(); await p.click('#win-inputs [data-ic="g1"]', { timeout: 2000 }).catch(() => {}); const h6 = await off();
  check('a click on an icon keeps the icons, saved as words, with the focus on that icon', h6.shows === 'I' && h6.w === 52 && h6.saved === 'W' && h6.focus === 'g1', JSON.stringify(h6));
  await set(740, 360, { inputs: 'T' }, 'notebook-calc'); await tabAt(); await p.click('#win-inputs [data-step="grow"]'); const h7 = await off();
  check('a click on its › asks for the words: they open as the pressed peek', h7.shows === 'W peek' && h7.saved === 'W' && !h7.hit, JSON.stringify(h7));
  await set(1366, 768, { pip: 'W', inputs: 'T', view: 'W' }, 'notebook-calc'); const h8 = await tabAt(), h9 = await off();
  check("1366x768: pointing at Inputs' tab still peeks at the words", h8.shows === 'T peek' && h8.w > 300 && h8.saved === 'T' && shut(h9), JSON.stringify([h8, h9]));
  // by key into the peek of icons, then a window size that has no icons there: the focus is never dropped to the page (UIE-47, TE-B-2257, UI-K2)
  for (const [w, h] of [[360, 740], [1366, 768]]) {
    await set(740, 360, { pip: 'W', inputs: 'T', view: 'T' }, 'notebook-calc'); await p.focus('.tabE[data-tab="inputs"]'); await tabAt(); await p.keyboard.press('Shift+Tab');
    const i0 = await wide(); await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await settle(p);
    const i1 = await p.evaluate(() => { const a = document.activeElement; return { on: a.dataset.tab || a.dataset.ic || a.tagName, ok: (a.dataset.tab === 'inputs' || document.getElementById('win-inputs').contains(a)) && a.getClientRects().length > 0 }; });
    check(`740x360 to ${w}x${h}, the focus on an icon in the hovered peek: it goes to Inputs' tab or stays in its window`, icons(i0) && /^g\d$/.test(i0.focus) && i1.ok, JSON.stringify([i0, i1])); await off();
  }
  // the pressed peek of the words: narrower than a phone rule let it be, and ☰ over it takes Esc first
  await set(568, 320, { pip: 'W', inputs: 'W', view: 'T' }, 'notebook-calc'); await p.focus('#win-inputs [data-step="grow"]'); let m = await press('Enter');
  check("568x320: the words' peek ends left of the small view", m.shows === 'W peek' && !m.hit, JSON.stringify(m));
  await press('Escape'); await set(740, 360, { pip: 'W', inputs: 'W', view: 'T' }, 'notebook-calc'); await p.focus('#win-inputs [data-step="grow"]'); await press('Enter');
  const menu = () => p.evaluate(() => !document.getElementById('dockMenu').hidden);
  await p.focus('#dockBtn'); await press('Enter'); const m0 = [await menu(), (await inp()).shows], m1 = [(await press('Escape')).shows, await menu()], m2 = [(await press('Escape')).shows, await menu()];
  check('☰ open over that peek: the first Esc closes the menu only, the second the peek', m0.join() === 'true,W peek' && m1.join() === 'W peek,false' && m2.join() === 'I,false', JSON.stringify([m0, m1, m2]));
  // View options' pressed peek shares that rule
  await set(844, 390, { pip: 'W', inputs: 'T', view: 'W' }, 'notebook-calc'); await p.focus('.tabE[data-tab="view"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const vp = () => p.evaluate(() => ({ peek: document.getElementById('win-view').classList.contains('peek'), on: document.activeElement.id })), v0 = await vp();
  await p.focus('#logDesign'); const v1 = await vp(); await press('Escape'); const v2 = await vp();
  check("844x390: View options' peek also closes by Esc with the focus outside it, and the focus stays there", v0.peek && v1.peek && v1.on === 'logDesign' && !v2.peek && v2.on === 'logDesign', JSON.stringify([v0, v1, v2]));
  // (16) a turned phone, or the page zoomed to 200 %, with the focus in the list (UIE-45, TE-B-2241)
  const turn = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await settle(p); };
  for (const [w, h, w2, h2] of [[844, 390, 667, 375], [390, 844, 844, 390], [1366, 768, 683, 384]]) {
    const t = `${w}x${h} to ${w2}x${h2}: `; await set(w, h, { pip: 'W', inputs: 'T', view: 'T' }, 'notebook-calc');
    await p.focus('#histTbl input[name="base"]:checked'); for (let n = 0; n < 5; n++) await p.keyboard.press('Tab'); const k0 = await key();
    await turn(w2, h2); const k1 = await key();
    check(t + 'the Load that has the focus is still whole, its ring included, and on top', k0.ok && k1.ok && k1.on === k0.on, JSON.stringify([k0, k1]));
    if (w === 1366) continue;
    await turn(w, h); await p.evaluate(() => { document.getElementById('histTbl').parentElement.scrollTop = 1000; }); await p.waitForTimeout(200); const a0 = await key();
    await turn(w2, h2); const a1 = await key(), top = await p.evaluate(() => document.getElementById('histTbl').parentElement.scrollTop);
    check(t + "one scrolled out of view first keeps the focus and isn't pulled back", a0.on === k0.on && !a0.whole && a1.on === k0.on && !a1.whole && top > 700, JSON.stringify([a0, a1, top]));
  }
  // the same scroll in the very frame of a layout, before the page has heard of it: not pulled back either
  await set(1366, 768, { pip: 'W', inputs: 'T', view: 'T' }, 'notebook-calc'); await p.evaluate(() => { document.activeElement.blur(); document.getElementById('histTbl').parentElement.scrollTop = 0; }); await p.waitForTimeout(150);
  await p.focus('#histTbl input[data-b="1"]'); await p.waitForTimeout(150); const r0 = await p.evaluate(() => { const w = document.getElementById('histTbl').parentElement; w.scrollTop = 800; w.parentElement.dataset.vfit = 'x'; __shell.layout(); return w.scrollTop; });
  check('1366x768: a row scrolled away just before the list is laid out again is not pulled back', r0 > 700, String(r0));
  // Inputs' words turn into its icons and back: the icon, then the section, that gets the focus is in the visible part of its window
  const sect = () => p.evaluate(() => {
    const a = document.activeElement, I = document.getElementById('win-inputs'), c = a.getBoundingClientRect(); let ok = I.contains(a);
    for (let e = a.parentElement; e && I.contains(e); e = e.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(e).overflowY)) { const v = e.getBoundingClientRect(); ok = ok && c.top >= v.top - 1 && c.bottom <= v.bottom + 1; }
    return { on: a.dataset.ic || a.tagName, ok, y: [c.top, c.bottom].map(Math.round) };
  });
  await set(1366, 768, { pip: 'W', inputs: 'W', view: 'T' }, 'notebook-calc'); await p.evaluate(() => document.querySelectorAll('#win-inputs details.grp')[6].querySelector('summary').focus());
  await turn(740, 360); const s1 = await sect(); await turn(1366, 768); const s2 = await sect();
  check('1366x768 to 740x360 and back, the focus on Pass rules in Inputs: its icon, then the section, is in view', s1.on === 'g6' && s1.ok && s2.on === 'SUMMARY' && s2.ok, JSON.stringify([s1, s2]));
  check('no page errors (a short window)', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();
}

try {
  await Promise.all([ringRound(1366), ringRound(1350), ...[[1366, 768], [1024, 600]].map(async ([w, h]) => {   // side by side: each page has its own storage
    const t = `${w}x${h}: `, p = await openPage(bCopySoon, srv.url, { width: w, height: h });
    const is = (name, got, on, base) => check(t + name, got.on === on && (base == null || got.base === base), JSON.stringify(got));
    await waitRows(p); await p.waitForFunction(k => !!localStorage.getItem(k), BKEY, { timeout: 10000 });
    await seed(p, 4); await copyFound(p, t);

    // ---------- (1) the radios, reached by Tab ----------
    await redraw(p, () => p.evaluate(() => { const r = [...document.querySelectorAll('#histTbl tbody tr')].find(r => r.cells[2].textContent.includes('Entry A')); r.querySelector('input').click(); }));
    await p.focus('#trackTabs [data-t="hist"]');
    let got = await at(p); for (let i = 0; i < 40 && !got.on.startsWith('radio'); i++) { await p.keyboard.press('Tab'); got = await at(p); }
    is('Tab reaches the checked radio', got, 'radio Entry A', 'Entry A');
    is('ArrowDown: the next radio is checked and has focus', await redraw(p, () => p.keyboard.press('ArrowDown')), 'radio Entry B', 'Entry B');
    await focusOn(p, 'Entry B', 'input');   // already there, unless the check above failed: each step is judged on its own
    is('ArrowDown again', await redraw(p, () => p.keyboard.press('ArrowDown')), 'radio Entry C', 'Entry C');
    await focusOn(p, 'Entry C', 'input');
    is('ArrowUp goes back one', await redraw(p, () => p.keyboard.press('ArrowUp')), 'radio Entry B', 'Entry B');
    await focusOn(p, 'Entry D', 'input');
    is('Space checks a radio and keeps focus on it', await redraw(p, () => p.keyboard.press('Space')), 'radio Entry D', 'Entry D');

    // ---------- (3) an entry logged, (4) a resize ----------
    let n = (await at(p)).rows;
    got = await redraw(p, () => logNew(p, 61));
    check(t + 'an entry logged while a radio has focus: one more row, same entry', got.on === 'radio Entry D' && got.base === 'Entry D' && got.rows > n, JSON.stringify({ before: n, ...got }));
    await focusOn(p, 'Entry D', 'input');
    is('a 1 px resize keeps a radio', await redraw(p, () => p.setViewportSize({ width: w - 1, height: h })), 'radio Entry D', 'Entry D');
    await focusOn(p, 'Entry B', 'button'); n = (await at(p)).rows;
    got = await redraw(p, () => logNew(p, 62));
    check(t + 'an entry logged while a Load button has focus: one more row, same button', got.on === 'load Entry B' && got.rows > n, JSON.stringify({ before: n, ...got }));
    await focusOn(p, 'Entry B', 'button');
    is('a 1 px resize keeps a Load button', await redraw(p, () => p.setViewportSize({ width: w, height: h })), 'load Entry B');

    // ---------- (2) Load by Enter ----------
    await p.evaluate(() => { const e = document.getElementById('height'); e.value = 63; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); });
    await p.waitForTimeout(300);
    await focusOn(p, 'Entry B', 'button'); n = (await at(p)).rows;
    got = await redraw(p, () => p.keyboard.press('Enter'));
    check(t + 'Load by Enter: the bridge before it is added as a row, focus stays on the same Load button', got.on === 'load Entry B' && got.rows > n, JSON.stringify({ before: n, ...got }));
    // a load draws the table twice in one go: the second one has its marks too (the Architecture Lead's MUST on #817)
    const marks = await p.evaluate(() => {
      const tb = document.getElementById('histTbl'), rows = [...tb.tBodies[0].rows], cell = (r, c) => r.cells[c].textContent.trim(), want = { same: 0, dit: 0 };
      for (let c = 0; c < rows[0].cells.length; c++) {
        if (rows.some(r => r.cells[c].querySelector('button, input, select'))) continue;
        if (rows.every(r => cell(r, c) === cell(rows[0], c))) want.same++; else want.dit += rows.filter((r, k) => k && cell(r, c) !== '' && cell(r, c) === cell(rows[k - 1], c)).length;
      }
      return { want, got: { same: tb.tHead.querySelectorAll('.samecol').length, dit: tb.querySelectorAll('tbody .dit').length } };
    });
    check(t + 'and the columns that are the same in every row, and the ditto cells, are still marked', marks.want.same > 0 && marks.want.dit > 0 && JSON.stringify(marks.got) === JSON.stringify(marks.want), JSON.stringify(marks));
    check(t + 'and that entry is the bridge now', await p.evaluate(() => __dbg.S.height) === 41, String(await p.evaluate(() => __dbg.S.height)));

    // ---------- (5) focus elsewhere, and an entry that is gone ----------
    await p.focus('#logDesign');
    is('focus on a button outside the table stays there when an entry is logged', await redraw(p, () => logNew(p, 64)), 'logDesign');
    await p.evaluate(() => { const i = document.createElement('input'); i.id = 'boxOutside'; document.querySelector('[data-panel="hist"]').prepend(i); i.focus(); });
    is('focus in a box outside the table stays there too', await redraw(p, () => logNew(p, 65)), 'boxOutside');
    await p.evaluate(() => document.getElementById('boxOutside').remove());
    await focusOn(p, 'Entry C', 'input');
    await p.evaluate(k => localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).filter(q => q.name !== 'Entry C'))), BKEY);
    is('an entry that is gone: focus is not put on another row', await redraw(p, () => p.setViewportSize({ width: w - 1, height: h })), 'body');
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);

    // ---------- (6) a saved time that is not a time ----------
    await seed(p, 4, ODD);
    const odd = await p.evaluate(() => { const r = [...document.querySelectorAll('#histTbl tbody tr')].find(r => r.cells[2].textContent.includes('Entry B')); return { cells: r.cells.length, when: r.dataset.when, tag: !!document.getElementById('odd') }; });
    check(t + 'a saved time with quotes and < is only text: the whole row, no new element', odd.cells === 12 && odd.when === ODD_READ && !odd.tag, JSON.stringify(odd));
    await focusOn(p, 'Entry B', 'input');
    is('and that row keeps focus like any other', await redraw(p, () => p.keyboard.press('Space')), 'radio Entry B', 'Entry B');

    // ---------- (7) no scrolling ----------
    await seed(p, 24);
    await focusOn(p, 'Entry A', 'input');
    const scrolls = () => p.evaluate(() => { const o = []; for (let e = document.getElementById('histTbl'); e; e = e.parentElement) o.push(Math.round(e.scrollTop)); return o; });
    await p.evaluate(() => { for (let e = document.getElementById('histTbl'); e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop = e.scrollHeight; break; } });
    const s0 = await scrolls(); got = await redraw(p, () => p.setViewportSize({ width: w - 1, height: h })); const s1 = await scrolls();
    check(t + 'focus goes back to a row scrolled out of view without scrolling to it', got.on === 'radio Entry A' && s0.some(v => v > 50) && JSON.stringify(s0) === JSON.stringify(s1), JSON.stringify({ ...got, s0, s1 }));

    // ---------- (8) a new row above ----------
    // the last row that shows whole in the list's box, so one more row above would push it out
    // In Wireframe too: there the ' =' that markSame() adds to a header makes the rows taller (QA's MUST on #817)
    let hh = 66;
    for (const [theme, sel] of ['notebook-calc', 'wireframe'].flatMap(th => ['button[data-h]', 'input'].map(s => [th, s]))) {
      await p.evaluate(th => __shell.applyTheme(th), theme); await p.waitForTimeout(400);
      const low = await p.evaluate(sel => {
        let box = document.getElementById('histTbl'); while (box && !(box.scrollHeight > box.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
        box.id = box.id || 'histBox'; box.scrollTop = 0;
        const v = box.getBoundingClientRect(), tr = [...document.querySelectorAll('#histTbl tbody tr')].filter(r => r.querySelector(sel).getBoundingClientRect().bottom <= Math.min(v.bottom, innerHeight)).pop();
        const c = tr.querySelector(sel); c.focus({ preventScroll: true }); return { box: box.id, when: tr.dataset.when, y: Math.round(c.getBoundingClientRect().top), room: Math.round(v.bottom - c.getBoundingClientRect().bottom), row: Math.round(tr.getBoundingClientRect().height) };
      }, sel);
      const was = await at(p), g = await redraw(p, () => logNew(p, hh++));
      const now = await p.evaluate(id => { const c = document.activeElement.getBoundingClientRect(), v = document.getElementById(id).getBoundingClientRect(); return { when: document.activeElement.closest('tr') && document.activeElement.closest('tr').dataset.when, y: Math.round(c.top), inside: c.top >= v.top && c.bottom <= v.bottom }; }, low.box);
      check(t + `${theme}, a new row above: the focused ${sel === 'input' ? 'radio' : 'Load button'} is still in view, where it was`, low.room < low.row && now.when === low.when && g.on === was.on && g.rows === was.rows + 1 && now.inside && Math.abs(now.y - low.y) <= 1, JSON.stringify({ low, was, g, now }));
    }

    check(t + 'no page errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  })]);
  await pinned();   // on its own, after the others: it presses about 200 keys
  await short();
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} history checks passed`);
process.exit(bad.length ? 1 : 0);
