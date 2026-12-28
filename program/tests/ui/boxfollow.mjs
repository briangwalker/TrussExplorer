// A number box that has focus follows the bridge while nothing is half typed in it (#950): a bridge file that opens, or an Undo,
// shows its number there too. What a person is typing is kept, and Esc and Enter work on it as before (#947, UI-W9).
//   node tests/ui/boxfollow.mjs
import { readFileSync } from 'fs';
import { serve, browser, openPage, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true }), b = await browser();
const check = checker('box follows: '), file = new URL('../Partner_test.bridge.json', import.meta.url).pathname;   // h 57
try {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await p.waitForTimeout(300);
  const three = () => p.evaluate(() => [document.getElementById('height').value, document.getElementById('heightR').value, __dbg.S.height].join('|'));
  const on = () => p.evaluate(() => document.activeElement.id);
  const start = async v => { await p.evaluate(v => { document.activeElement.blur(); const h = document.getElementById('height'); h.value = v; h.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.waitForTimeout(100); await p.focus('#height'); };
  const open = async () => { await p.evaluate(() => { document.getElementById('filePick').value = ''; }); await p.setInputFiles('#filePick', file); await p.waitForTimeout(800); };
  const type = async s => { await p.keyboard.press('Control+a'); await p.keyboard.type(s); };

  await start('80'); await open();
  const a0 = await three(), f0 = await on(); await p.keyboard.press('Tab'); const a1 = await three();
  check('nothing typed: the box says the opened bridge\'s 57 at once, keeps focus, and Tab changes nothing', a0 === '57|57|57' && f0 === 'height' && a1 === '57|57|57', JSON.stringify([a0, f0, a1]));

  await start('80'); await open(); await p.keyboard.type('66'); await p.keyboard.press('Enter'); const c0 = await three();
  check('typed right after the bridge opened: the new number replaces 57, it isn\'t added to it', c0 === '66|66|66', c0);

  await start('80'); await type('85'); await p.keyboard.press('Enter'); await open(); const d0 = await three();
  check('a number already entered counts as nothing half typed: the box follows', d0 === '57|57|57', d0);

  await start('80'); await type('85'); await open(); const e0 = await three(); await p.keyboard.press('Tab'); const e1 = await three();
  check('85 half typed: it is kept while the bridge opens, and Tab enters it', e0 === '85|57|57' && e1 === '85|85|85', JSON.stringify([e0, e1]));

  await start('80'); await type('80'); await p.keyboard.press('Backspace'); await open(); const g0 = await three();
  check('8 left of a half-typed 80: it is kept too', g0 === '8|57|57', g0);

  await start('80'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); const k0 = await three();
  check('the arrow keys step the number in the box as before', k0 === '82|82|82', k0);

  // #960 (UI-I3): after Enter or Tab a box shows the number the bridge uses, also when what was typed is past a limit or is refused
  const box = id => p.evaluate(id => { const e = document.getElementById(id), S = __dbg.S; return [e.value, String({ E: S.mat.E, FS: S.mat.FS }[id] ?? S[id]), document.activeElement === e].join('|'); }, id);
  const enter = async (id, s, key) => { await p.focus('#' + id); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); if (s) await p.keyboard.type(s); await p.keyboard.press(key); await p.waitForTimeout(100); return box(id); };
  await p.evaluate(() => document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }));
  for (const [id, name, typed, used] of [['height', 'h', '300', '200'], ['panels', 'panels', '40', '12'], ['E', 'E', '20000', '10000']]) {
    await start('70'); const e = await enter(id, typed, 'Enter'), t = await (async () => { await p.keyboard.press('Tab'); return box(id); })();
    check(`${name} ${typed}, past its limit, then Enter: the box says ${used} as the bridge does, keeps focus, and still does after Tab`, e === `${used}|${used}|true` && t === `${used}|${used}|false`, JSON.stringify([e, t]));
    await enter(id, '5', 'Tab'); const u = await enter(id, typed, 'Tab');
    check(`${name} ${typed}, then Tab alone: ${used} too`, u === `${used}|${used}|false`, u);
  }
  await start('70'); await enter('height', '300', 'Enter'); await p.keyboard.type('66'); await p.keyboard.press('Enter'); const l0 = await three();
  check('after 300 and Enter the 200 is selected: 66 typed next replaces it', l0 === '66|66|66', l0);
  await start('70'); await enter('height', '300', 'Enter'); await open(); const l1 = await three();
  check('after 300 and Enter, a bridge that opens replaces the number', l1 === '57|57|57', l1);
  for (const key of ['Enter', 'Tab']) {
    await enter('FS', '2.5', 'Tab'); const r0 = await enter('FS', '-3', key), r1 = await enter('FS', '', key);
    check(`the factor of safety -3, or emptied, then ${key}: not a number it takes, so the box goes back to 2.5`, [r0, r1].every(r => r === `2.5|2.5|${key === 'Enter'}`), JSON.stringify([r0, r1]));
  }
  await enter('FS', '-3', 'Enter'); await p.evaluate(() => { __dbg.S.mat.FS = 2; }); await open(); const l2 = await box('FS'), fs = l2.split('|');
  check('and that box follows the next bridge that opens', fs[0] === fs[1] && fs[2] === 'true', l2);

  // #975: the arrow keys step a box up to the number the bridge takes; a box's own max or min is never tighter than that
  await start('150'); await p.keyboard.press('ArrowUp'); const u0 = await box('height'); await start('150'); await p.keyboard.press('ArrowDown'); const u1 = await box('height');
  await start('200'); await p.keyboard.press('ArrowUp'); const u2 = await box('height');
  check('h 150: ArrowUp gives 151 and ArrowDown 149; at 200 it stays', u0 === '151|151|true' && u1 === '149|149|true' && u2 === '200|200|true', JSON.stringify([u0, u1, u2]));
  const tight = await p.evaluate(() => {
    const out = [], set = (e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); return +e.value; };
    document.querySelector('#topShape [data-v="parabola"]').click(); document.querySelector('#bottom [data-v="parabola"]').click(); set(document.getElementById('height'), 200);
    const els = [...document.querySelectorAll('#inputsPane input[type=number]')].filter(e => e.agreed != null);
    for (const e of els) {
      const was = e.value, hi = set(e, 1e6); set(e, was); const lo = set(e, -1e6); set(e, was);
      if ((e.max !== '' && hi > +e.max) || (e.min !== '' && lo < +e.min)) out.push(`${e.id} ${e.min}..${e.max}, bridge ${lo}..${hi}`);
    }
    return { n: els.length, out };
  });
  check('no number box stops its arrow keys short of what the bridge takes', tight.n > 25 && !tight.out.length, JSON.stringify(tight));
  // BPD-85 (UI-I3): an emptied box means nothing, never 0 or 1: the number in use comes back; a typed 0 still counts
  const emptied = await p.evaluate(() => {
    document.querySelector('#topShape [data-v="parabola"]').click(); document.querySelector('#bottom [data-v="parabola"]').click();
    const els = [...document.querySelectorAll('#inputsPane input[type=number]')].filter(e => e.agreed != null), out = [], S = () => JSON.stringify(__dbg.S);
    for (const e of els) { const was = e.value, s = S(); e.value = ''; e.dispatchEvent(new Event('change', { bubbles: true })); if (was === '' || e.value !== was || S() !== s) out.push(`${e.id} ${was} -> ${e.value}`); }
    return { n: els.length, out };
  });
  check('every number box, emptied, keeps its number, in the box and in the bridge', emptied.n > 25 && !emptied.out.length, JSON.stringify(emptied));
  const book = () => p.evaluate(() => [document.getElementById('mBook2').value, __dbg.S.load.mBook2].join('|')), toastUp = () => p.evaluate(() => { const t = window.__shell.toasts.el; return !!t && !t.hidden; });
  await enter('mBook2', '3', 'Tab'); await p.evaluate(() => { const t = window.__shell.toasts.el; if (t) t.hidden = true; });
  const q0 = [await enter('mBook2', '', 'Enter') && await book(), await toastUp()]; await enter('mBook2', '0', 'Enter'); const q1 = await book();
  check('Book 2 at 3 kg, emptied, then Enter: 3 again and no toast; 0 typed there gives 0', q0[0] === '3|3' && !q0[1] && q1 === '0|0', JSON.stringify([q0, q1]));
  await start('80'); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await open(); await p.keyboard.press('Tab'); const q2 = await three();
  check('emptied while a bridge opens, then Tab: the opened bridge\'s 57, not the 80 from before', q2 === '57|57|57', q2);

  // #974 (UI-I8, UI-W10): Ctrl+Z right after Enter does what the toast's Undo does, and focus stays; with a number half typed it undoes the typing
  const undoUp = () => p.evaluate(() => { const t = window.__shell.toasts.el; return !!t && !t.hidden && !!t.querySelector('[data-undo]'); });
  const keyZ = async k => { await p.keyboard.press(k || 'Control+z'); await p.waitForTimeout(200); };
  for (const [typed, used, key] of [['80', '80', 'Control+z'], ['300', '200', 'Control+z'], ['80', '80', 'Meta+z']]) {
    await start('70'); const e = await enter('height', typed, 'Enter'), up = await undoUp(); await keyZ(key); const z = await box('height'), gone = !(await undoUp());
    check(`h 70, then ${typed} and Enter, then ${key}: the box and the bridge say 70, focus stays, and the toast's Undo is used`, e === `${used}|${used}|true` && up && z === '70|70|true' && gone, JSON.stringify([e, up, z, gone]));
    await keyZ(key); await keyZ('Control+Shift+z'); await keyZ('Control+y'); const n = await box('height');
    check('and with no Undo up, the undo and redo keys change nothing', n === '70|70|true', n);
  }
  await start('70'); await enter('height', '80', 'Enter'); await type('85'); const h = [await box('height')];   // the browser takes the typing back in steps: 85, 8, 80
  for (let i = 0; i < 4 && !h[h.length - 1].startsWith('80|'); i++) { await keyZ(); h.push(await box('height')); }
  check('85 half typed over 80, then Ctrl+Z: only the typing goes, back to 80, and the bridge keeps 80', h[0] === '85|80|true' && h.length > 1 && h[h.length - 1] === '80|80|true' && h.every(x => x.endsWith('|80|true')), JSON.stringify(h));

  // BPD-86 (#974, UI-I8, UI-W10): the same in a sweep range's from, to and step boxes
  await p.evaluate(() => { const c = document.getElementById('swOnH'); if (!c.checked) c.click(); });
  const rng = id => p.evaluate(id => { const e = document.getElementById(id); return [e.value, __dbg.S.swVals[id], document.activeElement === e].join('|'); }, id);
  const put = async (id, s) => { await p.focus('#' + id); await type(s); await p.keyboard.press('Enter'); await p.waitForTimeout(100); };
  for (const [id, name, from, to, key] of [['swH0', 'from', '10', '20', 'Control+z'], ['swH1', 'to', '100', '90', 'Control+z'], ['swHs', 'step', '5', '2.5', 'Meta+z']]) {
    await put(id, from); await p.keyboard.press('Tab'); await put(id, to); const e = await rng(id), up = await undoUp(); await keyZ(key); const z = await rng(id), gone = !(await undoUp());
    check(`h's sweep ${name} ${from}, then ${to} and Enter, then ${key}: the box and the range say ${from}, focus stays, and the toast's Undo is used`, e === `${to}|${to}|true` && up && z === `${from}|${from}|true` && gone, JSON.stringify([e, up, z, gone]));
    await keyZ(key); await keyZ('Control+Shift+z'); await keyZ('Control+y'); const n = await rng(id);
    check('and with no Undo up, the undo and redo keys change nothing there', n === `${from}|${from}|true`, n);
  }
  await put('swH1', '90'); await type('85'); const v = [await rng('swH1')];
  for (let i = 0; i < 4 && !v[v.length - 1].startsWith('90|'); i++) { await keyZ(); v.push(await rng('swH1')); }
  check('85 half typed over a range\'s 90, then Ctrl+Z: only the typing goes, back to 90', v[0].startsWith('85|') && v.length > 1 && v[v.length - 1] === '90|90|true', JSON.stringify(v));
  await put('swH1', '80'); await p.focus('#swHs'); await keyZ(); const w = [await rng('swH1'), await rng('swHs')];
  check('in the next box the key does nothing to the box before', w[0] === '80|80|false' && w[1] === '5|5|true', JSON.stringify(w));

  // BPD-88 (UI-I3): an emptied from, to or step box puts the number in use back; the range and the count are what they were, and no toast
  const clear = async () => { await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); }, count = () => p.evaluate(() => document.getElementById('sweepCount').textContent);
  const quiet = () => p.evaluate(() => { const t = window.__shell.toasts.el; if (t) t.hidden = true; });
  await put('swH0', '10'); await put('swH1', '100'); await put('swHs', '5'); await p.keyboard.press('Tab');
  for (const [id, name, num, key] of [['swH0', 'from', '10', 'Tab'], ['swH1', 'to', '100', 'Enter'], ['swHs', 'step', '5', 'Tab']]) {
    await quiet(); const c0 = await count(); await p.focus('#' + id); await clear(); const c1 = await count(); await p.keyboard.press(key); await p.waitForTimeout(100);
    const e = await rng(id), c2 = await count(), up = await toastUp(); await p.keyboard.press('Tab'); await p.waitForTimeout(100); const e2 = await rng(id), c3 = await count(), up2 = await toastUp();
    check(`h's sweep ${name} ${num}, emptied, then ${key}: ${num} again, the count as before, and no toast`, e === `${num}|${num}|${key === 'Enter'}` && c1 !== c0 && c2 === c0 && !up && e2 === `${num}|${num}|false` && c3 === c0 && !up2, JSON.stringify([e, c0, c1, c2, up, e2, c3, up2]));
  }
  await p.focus('#swH1'); await type('8'); await p.keyboard.press('Backspace'); await p.keyboard.press('Enter'); const x0 = await rng('swH1'); await p.keyboard.type('90'); await p.keyboard.press('Enter'); const x1 = await rng('swH1');
  check('8 typed over its 100 and taken out again, then Enter: 100, not 8, and selected: 90 typed next replaces it', x0 === '100|100|true' && x1 === '90|90|true', JSON.stringify([x0, x1]));
  const ranged = JSON.parse(readFileSync(file, 'utf8')); (ranged.bridge || ranged).swVals = { swH1: '70' };
  await p.focus('#swH1'); await clear(); await p.setInputFiles('#filePick', { name: 'r.bridge.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ranged)) }); await p.waitForTimeout(800); const x3 = await rng('swH1'); await clear(); await p.keyboard.press('Tab'); const x2 = await rng('swH1');
  check('emptied, a bridge with 70 there opens, emptied again, then Tab: its 70, not the number from before', x3 === '70|70|true' && x2 === '70|70|false', JSON.stringify([x3, x2]));

  // #993 (BPD-89, WCAG 1.3.1, 2.4.6): a range's boxes and a sweep's switch say which input they belong to, with the word on screen in the name (2.5.3)
  const names = () => p.evaluate(() => [...document.querySelectorAll('#inputsPane input')].map(e => { const l = e.closest('label'), t = l ? l.textContent.trim() : ''; return { id: e.id, box: /^sw[A-Z][01s]$/.test(e.id), sw: e.type === 'checkbox' && t === 'sweep', t, n: e.getAttribute('aria-label') || t }; }).filter(x => x.box || x.sw));
  const spoken = async id => ((await p.locator('#' + id).ariaSnapshot()).match(/"([^"]*)"/) || [])[1];   // as Chromium gives it to a screen reader
  const own = l => new Set(l.map(x => x.n)).size === l.length && l.every(x => x.n.split(' ').includes(x.t)), few = l => JSON.stringify(l.map(x => `${x.id} ${x.n}`));
  const m0 = await names(), boxes = m0.filter(x => x.box), sws = m0.filter(x => x.sw);
  check('no two of the 42 range boxes share a name, and each holds the word on screen', boxes.length === 42 && own(boxes), few(boxes));
  check('nor do the nine switches that say only "sweep"', sws.length === 9 && own(sws), few(sws));
  const hs = async () => [await spoken('swH0'), await spoken('swH1'), await spoken('swHs'), await spoken('swOnH')].join('|'), h0 = await hs();
  await p.focus('#inputsPageBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); const page = await p.evaluate(() => __shell.inputsPage), inPage = await spoken('swOnH');
  await p.focus('#inputsPageBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); const shut = await p.evaluate(() => !__shell.inputsPage), h1 = await hs(), m1 = await names();
  check('h\'s are "h sweep from", "to", "step" and "h sweep", also after the full-screen Inputs page was opened and closed', h0 === 'h sweep from|h sweep to|h sweep step|h sweep' && page && shut && h1 === h0 && JSON.stringify(m1) === JSON.stringify(m0), JSON.stringify([h0, page, inPage, shut, h1]));

  await p.focus('#name'); await type('Mine'); await p.keyboard.press('Enter'); await p.evaluate(() => { document.activeElement.blur(); }); await start('70'); await p.focus('#name'); await open();
  const n0 = await p.evaluate(() => [document.getElementById('name').value, __dbg.S.name]);
  check('the design\'s name follows the file too, with the cursor in its box', !!n0[0] && n0[0] === n0[1], JSON.stringify(n0));
  check('no page errors', !p.errs.length, p.errs.join(' | '));
} catch (e) { check('boxfollow ran to the end', false, e.stack || String(e)); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} box follow checks passed`);
process.exit(bad ? 1 : 0);
