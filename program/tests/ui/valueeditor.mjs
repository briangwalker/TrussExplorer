// The ✎ value editor (TrussInputs.editorHTML / mountEditor) on the real built page (UI-I8, UI-W20, UI-W8, UI-I1, UI-I4).
//   node tests/ui/valueeditor.mjs
import path from 'path';
import { serve, browser, openPage, waitRows, checker, ROOT } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('valueeditor: ');

try {
  const p = await openPage(b, srv.url, { width: 1366, height: 900 });
  await p.evaluate(() => {
    const P = window.TrussPieces, I = window.TrussInputs;
    P.install(document); I.install(document);
    const host = document.createElement('div'); host.id = 'veHost'; host.setAttribute('data-pc', '');
    host.style.cssText = 'position:absolute;left:0;top:0;width:900px;height:600px;z-index:500';
    host.innerHTML = '<button id="pen" type="button">✎ h</button> <button id="away" type="button" style="position:absolute;left:800px;top:500px">away</button>'
      + I.editorHTML(P, { id: 'veH', label: 'Height h', unit: 'mm', value: 70, sweep: { on: true, from: 50, to: 90, step: 5 } });
    document.getElementById('stage').appendChild(host);
    window.log = { commits: [], sweeps: [], closes: [], away: 0 };
    document.getElementById('away').addEventListener('click', () => log.away++);
    const chk = v => v < 10 || v > 100 ? { kind: 'limit', msg: 'Height must be 10-100 mm.' } : null;
    const el = document.getElementById('veH'); el.style.left = '100px'; el.style.top = '60px';
    window.ed = I.mountEditor(el, { check: chk, step: 1, value: 70, opener: document.getElementById('pen'),
      onCommit: v => log.commits.push(v), onSweep: r => log.sweeps.push(r), onClose: w => log.closes.push(w) });
    document.getElementById('pen').addEventListener('click', () => ed.show());
  });
  await p.click('#pen');
  const box = await p.evaluate(() => { const r = document.getElementById('veH').getBoundingClientRect(); return { w: Math.round(r.width), open: !document.getElementById('veH').hidden, f: document.activeElement.id }; });
  check('opens from ✎, 320 px wide, focus in the value box (UI-I8)', box.open && box.w === 320 && box.f === 'veH-v', JSON.stringify(box));
  const ttl = await p.evaluate(() => { const t = veH.querySelector('.te-ve-t'); return { txt: t.innerText, tt: getComputedStyle(t).textTransform }; });
  check('the title keeps the symbol\'s case: "✎ Height h", not upper-cased (UI-A17)', ttl.txt === '✎ Height h' && ttl.tt === 'none', JSON.stringify(ttl));
  const cnt = await p.textContent('#veH .te-ve-count');
  check('the sweep line reads from → to · step = N values (UI-I1)', cnt === '50 → 90 mm · step 5 = 9 values', cnt);

  // moves by its title bar, and stays inside its box
  const h = await p.locator('#veH .te-ve-h').boundingBox();
  await p.mouse.move(h.x + 40, h.y + 10); await p.mouse.down(); await p.mouse.move(h.x + 240, h.y + 110, { steps: 5 }); await p.mouse.up();
  let pos = await p.evaluate(() => ({ l: parseFloat(veH.style.left), t: parseFloat(veH.style.top) }));
  check('dragging the title bar moves it (UI-I8, UI-W20)', Math.abs(pos.l - 300) <= 2 && Math.abs(pos.t - 160) <= 2, JSON.stringify(pos));
  await p.mouse.move(h.x + 240, h.y + 110); const h2 = await p.locator('#veH .te-ve-h').boundingBox();
  await p.mouse.move(h2.x + 40, h2.y + 10); await p.mouse.down(); await p.mouse.move(h2.x + 2000, h2.y + 2000, { steps: 4 }); await p.mouse.up();
  pos = await p.evaluate(() => { const r = veH.getBoundingClientRect(), H = veHost.getBoundingClientRect(); return { right: Math.round(r.right), bottom: Math.round(r.bottom), hr: Math.round(H.right), hb: Math.round(H.bottom) }; });
  check('it can\'t be dragged out of its box', pos.right <= pos.hr && pos.bottom <= pos.hb, JSON.stringify(pos));
  await p.evaluate(() => { veH.style.left = '100px'; veH.style.top = '60px'; });

  // the joystick: a small push changes slowly, a full push faster; it springs back; it stops at the wall
  const j = await p.locator('#veH .te-ve-joy').boundingBox(), mid = j.x + j.width / 2, y = j.y + j.height / 2;
  const hold = async (dx, ms) => { const v0 = await p.inputValue('#veH-v'); await p.mouse.move(mid, y); await p.mouse.down(); await p.mouse.move(mid + dx, y); await p.waitForTimeout(ms); await p.mouse.up(); return (+await p.inputValue('#veH-v')) - (+v0); };
  const slow = await hold(j.width * 0.15, 600), fast = await hold(j.width * 0.5, 600);
  check('the farther you push, the faster it changes (UI-I8)', slow >= 0 && fast > slow && fast >= 5, `slow ${slow}, fast ${fast}`);
  await p.waitForTimeout(250);
  const knob = await p.evaluate(() => getComputedStyle(veH.querySelector('.te-ve-knob')).transform);
  check('let go, the joystick springs back to the middle', knob === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(knob) || /translateX\(0/.test(knob), knob);
  const back = await hold(-j.width * 0.5, 600);
  check('pushing left counts down', back < 0, String(back));
  await p.fill('#veH-v', '98'); await p.press('#veH-v', 'Enter');
  await hold(j.width * 0.5, 800);
  check('it stops at the wall like the steppers (UI-I3)', await p.inputValue('#veH-v') === '100', await p.inputValue('#veH-v'));
  // keys on the joystick
  await p.fill('#veH-v', '70'); await p.press('#veH-v', 'Enter');
  await p.focus('#veH .te-ve-joy'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Shift+ArrowLeft');
  check('the joystick takes ← → (and Shift ×10) from the keyboard', await p.inputValue('#veH-v') === '61', await p.inputValue('#veH-v'));
  const commits = await p.evaluate(() => log.commits.length);
  check('the value commits as it changes', commits > 5, String(commits));

  // the sweep range: over the cap, Done is refused and nothing is cut (UI-I4)
  await p.fill('#veH-step', '0.01'); await p.press('#veH-step', 'Enter');
  const over = await p.textContent('#veH .te-ve-count');
  check('over 400 values the line says so (UI-I4)', /= 4001 values · over 400: use a coarser step/.test(over), over);
  await p.click('#veH .te-ve-done');
  let st = await p.evaluate(() => ({ open: !veH.hidden, sweeps: log.sweeps.length, f: document.activeElement.id }));
  check('Done is refused over the cap and focus goes to Step', st.open && st.sweeps === 0 && st.f === 'veH-step', JSON.stringify(st));
  await p.fill('#veH-step', '10'); await p.press('#veH-step', 'Enter');
  await p.click('#veH .te-ve-done');
  st = await p.evaluate(() => ({ open: !veH.hidden, sw: JSON.stringify(log.sweeps), c: log.closes.join(), f: document.activeElement.id }));
  check('Done applies the range, closes, and focus goes back to ✎', !st.open && st.sw === '[{"on":true,"from":50,"to":90,"step":10}]' && st.c === 'done' && st.f === 'pen', JSON.stringify(st));

  // Esc closes; an outside click closes and does nothing else (UI-W8)
  await p.click('#pen'); await p.keyboard.press('Escape');
  st = await p.evaluate(() => ({ open: !veH.hidden, c: log.closes.join(), f: document.activeElement.id }));
  check('Esc closes and focus goes back to ✎', !st.open && st.c === 'done,esc' && st.f === 'pen', JSON.stringify(st));
  await p.click('#pen'); await p.click('#away');
  st = await p.evaluate(() => ({ open: !veH.hidden, c: log.closes.join(), away: log.away }));
  check('an outside click closes it, and that click does nothing else (UI-W8)', !st.open && st.c === 'done,esc,outside' && st.away === 0, JSON.stringify(st));
  await p.click('#away'); st = await p.evaluate(() => log.away);
  check('the next click works as normal', st === 1, String(st));
  const errs = await p.evaluate(() => (window.__errors || []).length);
  check('no page errors', errs === 0, String(errs));
  await p.close();
  await dragBack();
  await closing();
  await textUndo();
  await tags2D();
  await tagsRedraw(); await tagsUnder(); await tagsViews(); await tagsOnTop();
  await tagsPip();
} finally { await b.close(); srv.close(); }

// RMA-109 (#509, UI-I8): the ✎ editor's drag on the app's own drawing and on the 3D bridge. Back at its start it puts back exactly
// what it started from: the value, or the sweep range and whether the sweep was on. A cancelled drag is over. A drag that starts
// with the cursor in one of the editor's boxes enters what was typed first, and the box follows. A real mouse at 1366x900.
async function dragBack() {
  for (const mode of ['2D', '3D']) {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 }, hasTouch: true }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await p.goto(srv.url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res && window.__shell && window.__shell.toasts, null, { timeout: 15000 });
    await waitRows(p); await p.waitForTimeout(1200);
    const say = (what, ok, info) => check(`#509 Truss ${mode}: ${what}`, ok, typeof info === 'string' ? info : JSON.stringify(info));
    if (mode === '3D') { await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await p.waitForTimeout(800); }
    // every change toast is written down
    await p.evaluate(() => { window.__said = []; const T = __shell.toasts, s0 = T.show; T.show = function (m) { if (/^Changed/.test(m.text)) window.__said.push(m.text); return s0.call(this, m); }; });
    const said = () => p.evaluate(() => window.__said.splice(0));
    // two frames: a drag's step is written in the next one
    const frames = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const at = (key = 'height', k = 'H') => p.evaluate(([key, k]) => { const g = id => document.getElementById(id), q = s => document.querySelector('#dimPop ' + s), S = window.__dbg.S, v = e => e ? e.value : null;
      return { v: v(g(key)), on: g(k === 'O' ? 'swVaryOv' : 'swOn' + k).checked, from: v(g('sw' + k + '0')), to: v(g('sw' + k + '1')), S: S[key], son: !!S.swOn[k], box: v(q('#dpVal')), boxOn: q('#dpSw').checked, boxFrom: v(q('[data-t="0"]')), boxTo: v(q('[data-t="1"]')) }; }, [key, k]);
    // set the editor's own boxes, as a person's typing does
    const set = o => p.evaluate(o => { const q = s => document.querySelector('#dimPop ' + s), put = (e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
      if (o.mode) put(q('#dpMode'), o.mode);
      if (o.v != null) put(q('#dpVal'), o.v);
      if (o.on != null && q('#dpSw').checked !== o.on) q('#dpSw').click();
      if (o.from != null) { put(q('[data-t="0"]'), o.from); put(q('[data-t="1"]'), o.to); } }, o);
    const open = async key => {
      const pt = await p.evaluate(key => { const g = [...document.querySelectorAll(`.dimlab[data-var="${key}"], .d3labs [data-var="${key}"]`)].find(e => e.getBoundingClientRect().width > 0); if (!g) return null; const r = g.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, key);
      if (pt) await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(300);
      say(`set-up: the ✎ editor is open on ${key}`, !!pt && await p.evaluate(() => !document.getElementById('dimPop').hidden && !!document.getElementById('dpVal')), '');
    };
    const spot = () => p.evaluate(() => { for (let y = 520; y > 300; y -= 20) for (let x = 683; x > 420; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.closest('#drawWrap, #c3d') && !e.closest('.dimpop, .dimlab, .infobtn, .infobox, .navpad, .navcube, .mem, button')) return [x, y]; } return null; });
    // press, go through the offsets [right, up] one by one, and let go; `mid` is what the page holds at the farthest one
    const drag = async (way, far, key, k) => { const [x, y] = await spot(); let mid = null; await p.mouse.move(x, y); await p.mouse.down();
      for (const [i, [dx, up]] of way.entries()) { await p.mouse.move(x + dx, y - up); await frames(); if (i === far) mid = await at(key, k); }
      await p.mouse.up(); await frames(); await frames(); return mid; };
    // the 3D view draws slowly, so its way has fewer stops
    const FAR = mode === '3D' ? 1 : 2, UP = mode === '3D' ? [[0, 10], [0, 42], [0, 0]] : [[0, 10], [0, 26], [0, 42], [0, 26], [0, 10], [0, 0]], SIDE = UP.map(([, d]) => [d, 0]), LEFT = UP.map(([, d]) => [-d, 0]);
    const range = o => `${o.from} to ${o.to}, ${o.on ? 'on' : 'off'}`, held = o => +o.v === o.S && o.on === o.son && o.box === o.v && o.boxOn === o.on && o.boxFrom === o.from && o.boxTo === o.to;

    await open('height');
    for (const v of ['70', '72.5']) {
      await set({ v, on: true, from: 10, to: 100, mode: 'widen' }); await p.waitForTimeout(1100); await said();
      const mid = await drag(UP, FAR), z = await at(), l = await said();
      say(`up and back to the start leaves h at ${v}`, +mid.v > +v && z.v === v && held(z), { mid: mid.v, z });
      say(`and shows no toast (${v})`, l.length === 0, l);
      say(`and leaves the sweep range alone (${v})`, range(z) === '10 to 100, on', range(z));
    }
    // sideways and back: each drag mode, the sweep on and off, a range on whole steps and one that isn't (3D draws slowly: only that one).
    // With the sweep off, "shift" has a single value to move and never turns the sweep on, so it has nothing to put back
    for (const m of ['widen', 'to', 'shift']) for (const on of [true, false]) for (const [from, to] of [['20', '80'], ['20.5', '80.25']].slice(mode === '3D' ? 1 : 0)) {
      await set({ v: 72.5, on, from, to, mode: m });
      const mid = await drag(SIDE, FAR), z = await at();
      say(`sideways and back, "${m}": the range is ${from} to ${to}, ${on ? 'on' : 'off'}, as before`, (range(mid) !== range({ from, to, on }) || (m === 'shift' && !on)) && range(z) === range({ from, to, on }) && z.v === '72.5' && held(z), { mid: range(mid), z });
    }
    // a range narrowed to nothing turns the sweep off on the way; back at the start it is on again
    await set({ v: 70, on: true, from: 68, to: 72, mode: 'widen' });
    { const mid = await drag(LEFT, FAR), z = await at(); say('narrowed to nothing and back: the sweep is on again, 68 to 72', mid.on === false && range(z) === '68 to 72, on' && held(z), { mid: range(mid), z }); }
    // an ordinary drag, as before
    await set({ v: 70, on: true, from: 10, to: 100, mode: 'widen' }); await p.waitForTimeout(1100); await said();
    await drag(UP.slice(0, FAR + 1), FAR);
    { const z = await at(), l = await said(); say('a drag that ends 5 steps up changes h 70 → 75, with its toast', z.v === '75' && held(z) && l.join() === 'Changed h 70 → 75', { z, l }); }
    await set({ v: 70, on: true, from: 20, to: 80 }); await drag(SIDE.slice(0, FAR + 1), FAR);
    { const z = await at(); say('a drag that ends 5 steps to the right widens 20 to 80 by 5 at each end', range(z) === '15 to 85, on' && z.v === '70', range(z)); }
    // the joystick has no start to go back to: each push only moves its own half
    await set({ v: 72.5, on: true, from: 20.5, to: 80.25 });
    { const j = await p.locator('#dpJoy').boundingBox(), x = j.x + j.width / 2, y = j.y + j.height / 2;
      const push = async (dx, dy) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy); await p.waitForTimeout(700); await p.mouse.up(); await frames(); return at(); };
      const u = await push(0, -9), s = await push(9, 0);
      say('the joystick up changes h and leaves the range alone', +u.v > 72.5 && range(u) === '20.5 to 80.25, on', { v: u.v, r: range(u) });
      say('the joystick sideways changes the range and leaves h alone', s.v === u.v && range(s) !== range(u) && s.on, { v: s.v, r: range(s) }); }

    // a drag that starts with the cursor in one of the editor's boxes (QA, TE-B-2142)
    const undo = async () => { await p.keyboard.press('Control+z'); await p.waitForTimeout(200); return at(); };
    await set({ v: 70, on: true, from: 20, to: 80 }); await p.waitForTimeout(1100); await said();
    await p.click('#dpVal'); await drag(UP.slice(0, FAR + 1), FAR);
    { const z = await at(), u = await undo(); say("the cursor in 'value', then a drag: the box follows and Ctrl+Z goes back to 70", z.v === '75' && held(z) && u.v === '70' && u.S === 70, { z, u: u.v }); }
    await set({ v: 70 }); await p.waitForTimeout(1100); await said();
    await p.fill('#dpVal', '75'); await drag(UP.slice(0, FAR + 1), FAR);
    { const z = await at(), u = await undo(); say("75 typed but not entered, then a drag: it starts from 75, and Ctrl+Z goes back to 70", z.v === '80' && held(z) && u.v === '70' && u.S === 70, { z, u: u.v }); }
    await set({ v: 70, on: true, from: 20, to: 80 }); await p.click('#dimPop [data-t="0"]'); await drag(SIDE.slice(0, FAR + 1), FAR);
    { const z = await at(); say("the cursor in 'from', then a sideways drag: the box follows", range(z) === '15 to 85, on' && held(z), z); }
    // White Hat on #886: an emptied box holds no number, so the drag starts from the value in use, not from 0
    await set({ v: 70, on: true, from: 20, to: 80 }); await p.fill('#dpVal', ''); await drag(UP, FAR);
    { const z = await at(); say("'value' emptied, then a drag up and back: h is still 70", z.v === '70' && held(z), z); }
    await p.fill('#dimPop [data-t="0"]', ''); await drag(SIDE, FAR);
    { const z = await at(); say("'from' emptied, then sideways and back: the range is still 20 to 80", range(z) === '20 to 80, on' && held(z), z); }
    await p.fill('#dpUnit', '2'); await set({ v: 70 }); await drag(UP.slice(0, FAR + 1), FAR);
    { const z = await at(); say("2 typed in 'change by' but not entered, then a drag: it goes in steps of 2", z.v === '80' && held(z), z); }
    await p.fill('#dpUnit', '1'); await p.press('#dpUnit', 'Enter');

    // a touch the system cancels ends the drag: the mouse then moves over the picture with no button down
    await set({ v: 70, on: true, from: 20, to: 80 });
    { await p.evaluate(() => { window.__ends = []; ['pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, ev => window.__ends.push(n), true)); });
      const cdp = await p.context().newCDPSession(p), [x, y] = await spot(), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
      await send('touchStart', [{ x, y }]); for (const d of [10, 26, 50]) { await send('touchMove', [{ x, y: y - d }]); await frames(); }
      await send('touchCancel', []); await frames(); await frames();
      const c = await at(), ends = await p.evaluate(() => window.__ends.join());
      for (const d of [60, 90, 120]) { await p.mouse.move(x, y - d); await frames(); }
      const z = await at();
      say('set-up: the touch moved h and ended in pointercancel only', ends === 'pointercancel' && +c.v > 70, { ends, v: c.v });
      say('after a cancelled touch, moving the mouse with no button down changes nothing', z.v === c.v && range(z) === range(c), { c: c.v, z: z.v }); }

    // RMA-111 (#509): the open editor follows what changes its number from outside: an Undo, by key or by the toast's button, and an opened file
    const undoBtn = async () => { await p.click('.te-toast [data-undo]'); await p.waitForTimeout(200); return at(); };
    for (const [how, back] of [['Ctrl+Z', undo], ["the toast's Undo", undoBtn]]) {
      await set({ v: 70, on: true, from: 10, to: 100, mode: 'widen' }); await p.waitForTimeout(1100); await said();
      await drag(UP.slice(0, FAR + 1), FAR); const d = await at(), u = await back();
      say(`a drag to 75, then ${how}: h and the editor's box both say 70`, d.v === '75' && u.v === '70' && held(u), { d: d.v, u });
      await p.click('#dpVal'); await p.keyboard.press('ArrowUp'); const z = await at();
      say(`and ArrowUp in the box then gives 71 (${how})`, z.v === '71' && held(z), z);
      await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(1100);
      await p.click('#dpSw'); const off = await at(), t = await back();
      say(`'Sweep this' off, then ${how}: the sweep and the editor's tick are both on again`, !off.on && !off.boxOn && t.on && held(t), { off: off.on, t });
    }
    // a number half typed in the editor stays as typed while the bridge and the sweep change around it
    await set({ v: 70, on: true, from: 20, to: 80 });
    for (const [what, sel, half] of [['value', '#dpVal', '6'], ['from', '#dimPop [data-t="0"]', '3']]) {
      await p.click(sel); await p.press(sel, 'Control+a'); await p.keyboard.type(half);
      const mid = await p.evaluate(sel => { for (const id of ['overlap', 'swOnN']) document.getElementById(id).dispatchEvent(new Event('change', { bubbles: true })); return document.querySelector(sel).value; }, sel);
      await p.keyboard.type('5'); await p.keyboard.press('Enter'); const z = await at(), got = what === 'value' ? z.v : z.from;
      say(`'${what}' half typed (${half}) isn't overwritten, and ${half}5 goes in`, mid === half && got === half + '5' && held(z), { mid, z });
    }

    // RMA-112 (#509): a box of the editor always shows the number in use once it is entered, emptied or undone. Real keys
    { const count = () => p.evaluate(() => document.getElementById('sweepCount').textContent), FROM = '#dimPop [data-t="0"]', TO = '#dimPop [data-t="1"]', STEP = '#dimPop [data-t="s"]';
      const step = () => p.evaluate(() => [document.getElementById('swHs').value, document.querySelector('#dimPop [data-t="s"]').value].join());
      const type = async (sel, v, key) => { await p.click(sel); await p.press(sel, 'Control+a'); if (v) await p.keyboard.type(v); else await p.keyboard.press('Delete'); await p.keyboard.press(key); await p.waitForTimeout(200); };
      await set({ v: 70, on: true, from: 10, to: 100 }); await p.waitForTimeout(1100); await said(); const n0 = await count(), s0 = await step();
      const setStep = () => p.evaluate(v => { const e = document.querySelector('#dimPop [data-t="s"]'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, s0.split(',')[0]);
      for (const [what, sel, key] of [['value', '#dpVal', 'Tab'], ['value', '#dpVal', 'Enter'], ['from', FROM, 'Tab'], ['to', TO, 'Tab'], ['step', STEP, 'Tab']]) {
        await type(sel, '', key); const z = await at(), l = await said(), n = await count(), s = await step();
        say(`'${what}' emptied, then ${key}: the old number is back in the box and in Inputs, ${n0}, no toast`, z.v === '70' && range(z) === '10 to 100, on' && held(z) && s === s0 && n === n0 && l.length === 0, { z, s, n, l });
        await set({ v: 70, from: 10, to: 100 }); await setStep(); await p.waitForTimeout(1100); await said();   // so one that fails doesn't fail the next
      }
      await type('#dpVal', '75', 'Tab'); { const z = await at(), l = await said(); say("75 typed in 'value', then Tab: h is 75, with one toast", z.v === '75' && held(z) && l.join() === 'Changed h 70 → 75', { z, l }); }
      // the cursor stays in the box after Enter: the box still follows the Undo, and the next arrow key counts from the real number
      await set({ v: 70 }); await p.waitForTimeout(1100); await type('#dpVal', '80', 'Enter');
      { const u = await undoBtn(); await p.focus('#dpVal'); await p.keyboard.press('ArrowUp'); const z = await at(); say("80, Enter, the toast's Undo: the box says 70, and ArrowUp gives 71", u.v === '70' && held(u) && z.v === '71' && held(z), { u, z }); }
      await set({ v: 70 }); await p.waitForTimeout(1100); await type('#dpVal', '9999', 'Enter');
      { const z = await at(), u = await undoBtn(); say("9999, Enter: the box says 200, the number in use, and 70 after Undo", z.v === '200' && held(z) && u.v === '70' && held(u), { z, u }); }
      // a range typed here gets a toast, as the same change in Inputs does (UI-W10)
      for (const [what, sel, v, was] of [['from', FROM, '20', '10'], ['to', TO, '90', '100'], ['step', STEP, '7', s0.split(',')[0]]]) {
        await p.waitForTimeout(1100); await said(); await type(sel, v, 'Tab'); const l = await said(), n = await count(); if (l.length) await undoBtn(); const z = await at(), s = await step(), n1 = await count();
        say(`'${what}' ${v}: one toast, and its Undo puts back ${was}, in both boxes and in the count`, l.length === 1 && l[0].endsWith(` ${was} → ${v}`) && n !== n0 && range(z) === '10 to 100, on' && held(z) && s === s0 && n1 === n0, { l, n, z, s, n1 });
        await set({ from: 10, to: 100 }); await setStep();
      }
      // closed with the cursor still in a box: a typed number is entered as the editor goes, an emptied box enters nothing, no script error
      const leave = async (sel, v) => { await p.click(sel); await p.press(sel, 'Control+a'); if (v) await p.keyboard.type(v); else await p.keyboard.press('Delete'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
        const shut = await p.evaluate(() => document.getElementById('dimPop').hidden); await open('height'); return { shut, ...await at() }; };
      for (const [what, sel, v] of [['from', FROM, '20'], ['from', FROM, ''], ['value', '#dpVal', '75'], ['value', '#dpVal', '']]) {
        await set({ v: 70, on: true, from: 10, to: 100 }); await p.waitForTimeout(1100); const e0 = p.errs.length, z = await leave(sel, v);
        say(`'${what}' ${v ? v + ' typed' : 'emptied'}, then Esc: ${v ? 'it goes in' : 'the old number stays'}, no script error`, z.shut && held(z) && z.v === (what === 'value' && v || '70') && z.from === (what === 'from' && v || '10') && p.errs.length === e0, { z, e: p.errs.slice(e0) });
      }
      await set({ v: 70, from: 10, to: 100 });
      // the panel counts are buttons: one switched off in Inputs goes dark here too
      const chip3 = () => p.evaluate(() => { const b = document.querySelector('#dpChips [data-pc="3"]'); return b ? b.classList.contains('on') : null; });
      const press3 = () => p.evaluate(() => [...document.querySelectorAll('#swPanels button')].find(x => x.textContent === '3').click());
      if (await p.evaluate(() => [...document.querySelectorAll('.dimlab[data-var="panels"], .d3labs [data-var="panels"]')].some(e => e.getBoundingClientRect().width > 0))) {
        await p.click('#dpClose'); await open('panels'); const c0 = await chip3(); await press3(); const c1 = await chip3(); await press3(); const c2 = await chip3();
        say('panel count 3 switched off and on in Inputs: its button here follows', c0 !== null && c1 === !c0 && c2 === c0, { c0, c1, c2 }); await p.click('#dpClose'); await open('height');
      } else say('set-up: the panels tag is on screen', false, 'none'); }

    // the other ✎ tags this view shows (a length, an angle, a count ...), each from its own value: up and back, then sideways and back
    const tags = { overlap: 'O', supportOffset: 'S', panels: 'N', ratio: 'R', sideAngle: 'A', curve: 'D', topEnd: 'T', botEnd: 'Q', width3d: 'W', tilt3d: 'Y' }, tried = [];
    for (const [key, k] of Object.entries(tags)) {
      if (!await p.evaluate(key => [...document.querySelectorAll(`.dimlab[data-var="${key}"], .d3labs [data-var="${key}"]`)].some(e => e.getBoundingClientRect().width > 0), key)) continue;
      await p.click('#dpClose'); await open(key); tried.push(key);
      const z0 = JSON.stringify(await at(key, k));
      const mid = await drag(UP, FAR, key, k), z1 = JSON.stringify(await at(key, k)); await drag(SIDE, FAR, key, k); const z2 = JSON.stringify(await at(key, k));
      say(`${key}: up and back, then sideways and back, leaves everything as it was`, z1 === z0 && z2 === z0, { z0, mid: mid.v, z1, z2 });
    }
    say('set-up: other ✎ tags were tried too', tried.length >= 2, tried.join(', '));
    // a bridge file opened while the editor is open (h 57 in it)
    await p.click('#dpClose'); await open('height');
    await p.setInputFiles('#filePick', path.join(ROOT, 'tests', 'Partner_test.bridge.json')); await p.waitForFunction(() => document.getElementById('height').value === '57', null, { timeout: 5000 }).catch(() => {}); await frames();
    { const z = await at(); say("a bridge file opened with the editor open: h and the editor's box both say 57", z.v === '57' && held(z), z); }
    say('no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | ')); await p.close();
  }
}

// RMA-116 (#900, #234; UI-W8, UI-I8, WCAG 4.1.2): the ✎ editor closes properly. Real keys and mouse at 1366x768: Esc and Done give focus
// back to the 3D tag, the top bar closes it, the toast's Undo doesn't, a grip held through Esc keeps its place. It is a dialog named by
// its value, and its panel-count keys say which are on, as the same keys in Inputs do
async function closing() {
  for (const mode of ['3D', '2D']) {
    const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(600);
    const say = (what, ok, info) => check(`#900 Truss ${mode}: ${what}`, ok, JSON.stringify(info));
    if (mode === '3D') { await p.click('#shellNav [data-sw="t:3"]'); await p.waitForTimeout(1000); }
    const mid = sel => p.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.getBoundingClientRect().width > 0); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    const open = async key => { const at = await mid(`.dimlab[data-var="${key}"], .d3labs [data-var="${key}"]`); if (at) await p.mouse.click(...at); await p.waitForTimeout(200); };
    const now = () => p.evaluate(() => { const e = document.activeElement; return { shut: document.getElementById('dimPop').hidden, tag: e.matches('.d3lab') ? e.dataset.var : null, on: e.id || e.tagName, h: document.getElementById('height').value }; });
    const esc = async () => { if (!(await now()).shut) await p.keyboard.press('Escape'); await p.waitForTimeout(100); };
    if (mode === '3D') {
      for (const key of ['height', 'panels']) for (const how of ['Esc', 'Done']) {
        await p.focus(`.d3labs [data-var="${key}"]`); await p.keyboard.press('Enter'); await p.waitForTimeout(100); const was = await now();
        if (how === 'Done') await p.focus('#dpClose'); await p.keyboard.press(how === 'Done' ? 'Enter' : 'Escape'); await p.waitForTimeout(300); const z = await now();
        say(`${key}: Enter on its tag, then ${how}: closed, with focus on that tag`, !was.shut && was.on === 'dpVal' && z.shut && z.tag === key, { was, z }); await esc();
      }
      await p.focus('.d3labs [data-var="height"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
      await p.keyboard.press('Control+a'); await p.keyboard.type('66'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      { const z = await now(); say('66 typed, then Esc: it goes in, and focus is on the tag drawn after that', z.shut && z.h === '66' && z.tag === 'height', z); }
    }
    await open('height');
    { const n = await p.getByRole('dialog', { name: 'height', exact: false }).evaluateAll(l => l.map(e => [e.id, e.getAttribute('aria-modal'), document.getElementById(e.getAttribute('aria-labelledby')).textContent].join('|')));
      const title = await p.evaluate(() => document.querySelector('#dimPop b').textContent);
      say('the open editor is a dialog named by its value, not modal', n.length === 1 && n[0] === `dimPop||${title}` && /height/i.test(title), { n, title }); }
    // the toast draws its keys again on the press, as the top bar does
    await p.fill('#dpVal', '75'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); await p.click('.te-toast [data-undo]'); await p.waitForTimeout(200);
    { const z = await now(); say("the toast's Undo leaves it open", !z.shut && z.h !== '75', z); }
    // moved, then the grip held through Esc
    { const box = () => p.evaluate(() => { const r = document.getElementById('dimPop').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; });
      const hold = async (dx, dy) => { const [x, y] = await mid('#dpGrip'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 3 }); };
      await hold(-150, -40); await p.mouse.up(); const a = await box();
      await hold(20, 10); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(100); const shut = (await now()).shut; await open('height'); const z = await box();
      say('Esc with the grip held: it opens again where it was last let go', shut && Math.abs(z[0] - a[0]) <= 1 && Math.abs(z[1] - a[1]) <= 1, { a, z, shut }); }
    // the top bar
    { const was = await now(); await p.mouse.click(...await mid('#shellNav [data-sw^="a:"]')); await p.waitForTimeout(500); const a = await now();
      await p.mouse.click(...await mid(`#shellNav [data-sw="t:${mode[0]}"]`)); await p.waitForTimeout(700); const z = await now();
      say('a click on Analysis closes it, and it is still closed back in Truss', !was.shut && a.shut && z.shut, { a, z }); await esc(); }
    // the panel-count keys
    await open('panels');
    { const keys = () => p.evaluate(() => { const say = l => [...l].map(x => `${x.textContent}:${x.getAttribute('aria-pressed')}`).join(' '); return [say(document.querySelectorAll('#dpChips button')), say(document.querySelectorAll('#swPanels button'))]; });
      const k0 = await keys(); await p.click('#dpChips [data-pc="3"]'); const k1 = await keys(); await p.evaluate(() => [...document.querySelectorAll('#swPanels button')].find(x => x.textContent === '4').click()); const k2 = await keys();
      const same = k => k[0] === k[1] && /:true/.test(k[0]);
      say("each panel-count key's aria-pressed is its key's in Inputs: on opening, after a press here, after a press there", same(k0) && same(k1) && same(k2) && k0[0] !== k1[0] && k1[0] !== k2[0], { k0, k1, k2 });
      const look = await p.evaluate(() => { const at = v => { const e = document.querySelector(`#dpChips [aria-pressed="${v}"]`), c = e && getComputedStyle(e); return c && [c.opacity, c.color].join(); }; return [at('true'), at('false')]; });
      say('a key that is off is at full strength: opacity 1, the same text colour as one that is on', !!look[1] && look[0] === look[1] && look[1].startsWith('1,'), look); }
    say('no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
  }
}
// RMA-118 (#900 point 3, UI-D1, UI-K4, WCAG 2.1.1): the ✎ tags of Truss 2D take the keyboard. Real keys at 1366x768
async function tags2D() {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(600);
  const say = (what, ok, info) => check(`#900 Truss 2D tags: ${what}`, ok, JSON.stringify(info));
  const now = () => p.evaluate(() => { const e = document.activeElement; return { shut: document.getElementById('dimPop').hidden, tag: e.matches('#draw .dimlab') ? e.dataset.var : null, on: e.id || e.tagName, h: document.getElementById('height').value }; });
  const tag = key => p.evaluate(k => { const g = document.querySelector(`#draw .dimlab[data-var="${k}"]`); if (g) g.focus(); }, key);
  // each tag's first words are the ones seen on it, and nothing is said twice
  const names = await p.evaluate(() => [...document.querySelectorAll('#draw .dimlab')].map(g => ({ key: g.dataset.var, seen: g.querySelector('text').textContent.slice(2), name: g.getAttribute('aria-label') || '', ok: g.getAttribute('role') === 'button' && g.tabIndex === 0 })));
  say('every tag shown is a button, a Tab stop, and has a name that starts as the tag does', names.length >= 8 && names.every(t => t.ok && t.name.split(' ')[0] === t.seen.split(' ')[0] && t.name.length > t.seen.length), names);
  const role = await p.getAttribute('#draw', 'role'); say("the drawing that holds them is a group, not an 'img'", role === 'group', role);
  const h = await p.getByRole('button', { name: 'h 70 mm, top chord height at mid-span', exact: true }).count(); say('h is read as "h 70 mm, top chord height at mid-span"', h === 1, h);
  { const seen = []; await tag(names[0].key); for (let i = 1; i < names.length; i++) { await p.keyboard.press('Tab'); seen.push((await now()).tag); } say('Tab goes from tag to tag', seen.join() === names.slice(1).map(t => t.key).join(), seen); }
  for (const [key, press, how] of [['height', 'Enter', 'Esc'], ['panels', 'Space', 'Done']]) {
    await tag(key); await p.keyboard.press(press); await p.waitForTimeout(150); const was = await now();
    if (!was.shut) { if (how === 'Done') await p.focus('#dpClose'); await p.keyboard.press(how === 'Done' ? 'Enter' : 'Escape'); await p.waitForTimeout(200); } const z = await now();
    say(`${key}: ${press} opens the editor in its value box, ${how} gives focus back`, !was.shut && was.on === 'dpVal' && z.shut && z.tag === key, { was, z });
  }
  // a number still being typed is entered on the way out, which draws the tags again
  for (const [n, press] of [['66', 'Escape'], ['77', 'Shift+Tab']]) {
    await tag('height'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); if ((await now()).on === 'dpVal') { await p.keyboard.press('Control+a'); await p.keyboard.type(n); await p.keyboard.press(press); await p.waitForTimeout(200); }
    const z = await now(); say(`${n} typed, then ${press}: it goes in, and focus is on a tag`, z.shut && z.h === n && !!z.tag, z);
  }
  // the ring, on screen, at Home and zoomed in: a zoomed-away tag comes into the picture
  const ring = () => p.evaluate(() => { const g = document.activeElement, q = g.querySelector('.tagring'); if (!q) return null; const c = getComputedStyle(q), r = q.getBoundingClientRect(), t = g.querySelector('rect').getBoundingClientRect(), d = document.getElementById('draw').getBoundingClientRect();
    return { show: c.display !== 'none', w: c.strokeWidth, fixed: c.vectorEffect, dash: c.strokeDasharray !== 'none', gap: +(t.left - r.left).toFixed(1), inside: t.left >= d.left && t.right <= d.right && t.top >= d.top && t.bottom <= d.bottom }; });
  await tag('ratio'); await p.keyboard.press('Shift+Tab'); const r0 = await ring();
  for (let i = 0; i < 5; i++) await p.keyboard.press('+'); await p.keyboard.press('Tab'); const r1 = await ring();
  const good = r => !!r && r.show && r.w === '3px' && r.fixed === 'non-scaling-stroke' && r.inside && r.gap >= 4 && r.gap <= 7;
  say('the focus ring is 3 px on screen, clear of the tag, at Home and zoomed in', good(r0) && good(r1), { r0, r1 }); await p.keyboard.press('Home');
  // a tag that goes away while it has focus
  const shape = flat => p.evaluate(f => [...document.querySelectorAll('#topShape button')].find(x => (x.dataset.v === 'flat') === f).click(), flat);
  await shape(false); await tag('topEnd'); const t0 = await now(); await shape(true); const t1 = await now();
  say('a tag that goes away leaves focus on the picture', t0.tag === 'topEnd' && t1.on === 'drawWrap', { t0, t1 });
  say('no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
}
// RMA-121 (#900, UI-K4): a redraw gives focus back to a tag that was panned away from, and the picture stays; Tab still centres
async function tagsRedraw() {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(600);
  const say = (what, ok, info) => check(`#900 Truss 2D tags: ${what}`, ok, JSON.stringify(info)), key = k => p.keyboard.press(k);
  const now = () => p.evaluate(() => { const e = document.activeElement, t = e.matches('#draw .dimlab'), r = e.getBoundingClientRect(), d = document.getElementById('draw').getBoundingClientRect();
    return { tag: t ? e.dataset.var : null, at: document.getElementById('draw').getAttribute('viewBox').split(' ').map(Number), h: document.getElementById('height').value,
      inside: r.left >= d.left && r.right <= d.right && r.top >= d.top && r.bottom <= d.bottom, off: [(r.left + r.right - d.left - d.right) / 2, (r.top + r.bottom - d.top - d.bottom) / 2].map(Math.round), ring: t && getComputedStyle(e.querySelector('.tagring')).stroke }; });
  await p.evaluate(() => document.querySelector('#draw .dimlab[data-var="height"]').focus());
  await key('Enter'); await p.waitForTimeout(100); await key('Control+a'); await p.keyboard.type('80'); await key('Enter'); await key('Escape'); await p.waitForTimeout(200);
  for (let i = 0; i < 5; i++) await key('+'); for (let i = 0; i < 8; i++) await key('ArrowLeft');
  const a = await now(); await key('Control+z'); await p.waitForTimeout(300); const z = await now();
  // the new height may change the fitted box a little; the jump to the tag is hundreds of pixels
  say('panned away from h, then Ctrl+Z: the value goes back, focus stays on h, the picture stays', a.tag === 'height' && a.h === '80' && !a.inside && z.tag === 'height' && z.h === '70' && !z.inside && Math.abs(z.at[0] - a.at[0]) < a.at[2] * .1, { a, z });
  await key('Tab'); await key('Shift+Tab'); await p.waitForTimeout(100); const t = await now();
  say('Tab, then Shift+Tab, still brings h to the middle', t.tag === 'height' && t.inside && t.off.every(v => Math.abs(v) <= 3), t);
  // zoomed right in, h near the right edge: a new height from Inputs moves its tag out: it is brought back, as before
  for (let i = 0; i < 6; i++) await key('+'); await key('Tab'); await key('Shift+Tab'); await key('ArrowLeft'); await key('ArrowLeft'); const c = await now();
  await p.evaluate(() => { const h = document.getElementById('height'); h.value = '100'; h.dispatchEvent(new Event('input', { bubbles: true })); h.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300); const n = await now();
  say('a tag in the picture that a new value pushes out is brought back', c.inside && n.tag === 'height' && n.h === '100' && n.inside && n.off.every(v => Math.abs(v) <= 3) && c.off[0] > 300, { c, n });
  const ink = [];
  for (const th of ['blueprint', 'wireframe']) {
    await p.evaluate(x => __shell.applyTheme(x), th); await p.waitForTimeout(300);
    await p.evaluate(() => { if (!document.activeElement.matches('#draw .dimlab')) document.querySelector('#draw .dimlab[data-var="height"]').focus(); });
    ink.push(await p.evaluate(() => { const s = document.getElementById('stage'), i = document.createElement('i'), v = n => { i.style.color = `var(${n})`; return getComputedStyle(i).color; }; s.append(i);
      const o = [getComputedStyle(document.activeElement.querySelector('.tagring')).stroke, v('--te-ink'), v('--te-focus')]; i.remove(); return o; }));
  }
  say("the ring is the theme's ink in Blueprint, and its focus colour in Wireframe", ink[0][0] === ink[0][1] && ink[0][1] !== ink[0][2] && ink[1][0] === ink[1][2], ink);
  say('panned and drawn again: no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
}
// #1127 (UI-K4, WCAG 2.4.11): Tab onto a ✎ tag that lies under a window moves the picture just far enough: the tag and its ring stand 8 px clear.
// Real keys; the Drawing window is open. seen(): each tag's box with its ring (6 px), and how much of it something else covers
async function tagsUnder() {
  const seen = p => p.evaluate(() => {
    const o = {}, over = [...document.querySelectorAll('#stage > :is(.s-pan, .tabE, #shellNav, #resCard)')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    document.querySelectorAll('#draw .dimlab, .d3labs .d3lab').forEach(g => { const r = (g.querySelector('rect') || g).getBoundingClientRect(); if (!r.width) return; const l = r.left - 6, t = r.top - 6, R = r.right + 6, B = r.bottom + 6; let n = 0, c = 0;
      for (let x = l + 1; x < R; x += 3) for (let y = t + 1; y < B; y += 3) { n++; const e = document.elementFromPoint(x, y); if (!e || !e.closest('#drawWrap, #c3d, .d3labs') || e.closest('.navpad, .navcube')) c++; }
      o[g.dataset.var] = { hid: c / n, gap: Math.min(...over.map(w => Math.max(w.left - R, l - w.right, w.top - B, t - w.bottom))), at: [r.left, r.top, r.height / 2] }; });
    const a = document.activeElement; return { tag: a.matches('.dimlab, .d3lab') ? a.dataset.var : null, fv: a.matches(':focus-visible'), tags: o, view: document.getElementById('draw').getAttribute('viewBox') + '|' + [__dbg.v3.px, __dbg.v3.py] }; });
  for (const [width, height, look] of [[390, 844, 'wireframe'], [390, 844, 'notebook-calc'], [768, 1024, 'wireframe']]) for (const mode of ['2', '3']) {
    const p = await openPage(b, srv.url, { width, height }); await waitRows(p);
    await p.evaluate(l => __shell.applyTheme(l), look); await p.waitForTimeout(300); if (mode === '3') { await p.click('#shellNav [data-sw="t:3"]'); await p.waitForTimeout(600); }
    await p.evaluate(() => __shell.setState('drawing', 'W')); await p.waitForTimeout(400);
    const say = (what, ok, info) => check(`#1127 Truss ${mode}D, ${width} x ${height}, ${look}: ${what}`, ok, JSON.stringify(info));
    const v0 = (await seen(p)).view, walk = []; let was = await seen(p);
    for (let i = 0; i < 90; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); const n = await seen(p); if (n.tag) walk.push({ k: n.tag, fv: n.fv, was: was.tags[n.tag].hid, now: n.tags[n.tag].hid, gap: Math.round(n.tags[n.tag].gap), moved: n.view !== was.view }); else if (walk.length) break; was = n; }
    const all = Object.keys(was.tags).length, hid = walk.filter(t => t.was > 0);
    say('Tab stops once on every tag, with the ring', all >= 5 && walk.length === all && new Set(walk.map(t => t.k)).size === all && walk.every(t => t.fv), walk.map(t => t.k));
    say('no focused tag or ring is covered at all; one that was stands 8 px clear of every window', hid.length > 0 && walk.every(t => t.now === 0) && hid.every(t => t.gap >= 8), walk);
    say('the picture moves for a covered tag and never for one in sight', walk.some(t => !t.was) && walk.every(t => t.moved === t.was > 0), walk.filter(t => t.moved !== t.was > 0));
    if (mode === '2' && width === 390) {
      // the focus is on the page; a window drawn over the focused tag and a redraw: the picture stays (UI-D1). Then Home, and a press on a half covered tag
      await p.evaluate(() => document.querySelector('#draw .dimlab[data-var="height"]').focus()); await p.evaluate(() => __shell.setState('drawing', 'I')); await p.waitForTimeout(300);
      await p.keyboard.press('Home'); await p.evaluate(() => document.querySelector('#drawWrap .navpad [data-nav="home"], #drawWrap .navpad [aria-label^="Home"]')?.click()); await p.waitForTimeout(300);
      const home = await seen(p); await p.evaluate(() => __shell.setState('drawing', 'W')); await p.waitForTimeout(400);
      const u = await seen(p); await p.evaluate(() => { const h = document.getElementById('height'); h.value = '71'; h.dispatchEvent(new Event('input', { bubbles: true })); h.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300); const z = await seen(p), far = Math.hypot(...['0', '1'].map(i => z.tags.height.at[i] - u.tags.height.at[i]));
      say('⌂ Home gives the first view back', home.view === v0, [v0, home.view]);
      say('a window opened over the focused tag, then a new value: the picture stays', u.tag === 'height' && u.tags.height.hid > 0 && z.tag === 'height' && z.tags.height.hid > 0 && far < 8, { u: u.tags.height, z: z.tags.height, far });
      await p.evaluate(() => document.activeElement.blur()); const m0 = await seen(p), t = m0.tags.height; await p.mouse.click(t.at[0] + 4, t.at[1] + t.at[2]); await p.waitForTimeout(200); const m1 = await seen(p);
      say('a mouse press on a half covered tag moves nothing', t.hid > 0 && m1.view === m0.view && await p.evaluate(() => !document.getElementById('dimPop').hidden), [m0.view, m1.view, t.hid]);
    }
    say('no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
  }
}
// #1144 (UI-K4): on a low page the plan and section views of Truss 3D lie on the picture: Tab brings a tag and its ring (6 px) out from under them too,
// and moves nothing for a tag that is clear. Boxes, not points: a view that lets the pointer through still covers
async function tagsViews() {
  const at = p => p.evaluate(() => { const box = e => e.getBoundingClientRect(), a = document.activeElement, tags = {};
    const W = [...document.querySelectorAll('#stage > :is(.s-pan, .tabE, #shellNav, #resCard), #stage :is(.navpad, .navcube)')], V = [...document.querySelectorAll('#d3Views > div')], shown = L => L.map(box).filter(r => r.width && r.height);
    document.querySelectorAll('.d3labs .d3lab').forEach(g => { const r = box(g), on = L => shown(L).some(w => r.left - 6 < w.right && w.left < r.right + 6 && r.top - 6 < w.bottom && w.top < r.bottom + 6); tags[g.dataset.var] = { view: on(V), other: on(W) }; });
    return { tag: a.matches('.d3lab') ? a.dataset.var : null, tags, views: shown(V).length, pan: [__dbg.v3.px || 0, __dbg.v3.py || 0].join() }; });
  for (const look of ['wireframe', 'notebook-calc']) {
    const p = await openPage(b, srv.url, { width: 844, height: 390 }); await waitRows(p);
    await p.evaluate(l => __shell.applyTheme(l), look); await p.waitForTimeout(300); await p.click('#shellNav [data-sw="t:3"]'); await p.waitForTimeout(600);
    await p.evaluate(() => __shell.setState('drawing', 'W')); await p.waitForTimeout(400);
    const say = (what, ok, info) => check(`#1144 Truss 3D, 844 x 390, ${look}: ${what}`, ok, JSON.stringify(info)), walk = []; let was = await at(p); const first = was;
    for (let i = 0; i < 90; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); const n = await at(p); if (n.tag) walk.push({ k: n.tag, was: was.tags[n.tag], now: n.tags[n.tag], moved: n.pan !== was.pan }); else if (walk.length) break; was = n; }
    say('both views show, and at first they lie on a tag or its ring', first.views === 2 && Object.values(first.tags).some(t => t.view), first);
    say('no focused tag or ring lies under a view or a window', walk.length >= 5 && walk.length === Object.keys(first.tags).length && walk.every(t => !t.now.view && !t.now.other), walk);
    say('a tag that was clear moved nothing', walk.some(t => !t.moved) && walk.every(t => t.was.view || t.was.other || !t.moved), walk);
    say('no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
  }
}
// #1152 (UI-K4): on a small page the tags of Truss 3D lie over each other: the one with the keyboard focus is above the rest, under its ring (6 px) too, and
// afterwards they lie as before. Over the ring a tag has no box of its own, so there the layers say it: no other tag on that spot is as high as the focused one
async function tagsOnTop() {
  const at = p => p.evaluate(() => { const a = document.activeElement, tags = [...document.querySelectorAll('.d3labs .d3lab')], z = e => +getComputedStyle(e).zIndex || 0, box = e => e.getBoundingClientRect();
    const o = { tag: a.matches('.d3lab') ? a.dataset.var : null, order: tags.map(t => t.dataset.var).join(), z: tags.map(z).join(), lie: tags.map(t => [box(t).left, box(t).top].map(Math.round)).join(), pts: 0, under: 0, crossed: [], ring: [] };
    if (!o.tag) return o;
    const r = box(a), hit = r => tags.filter(t => t !== a && box(t).left < r.right && box(t).right > r.left && box(t).top < r.bottom && box(t).bottom > r.top), i = tags.indexOf(a);
    for (let x = r.left + 2; x < r.right - 2; x += 3) for (let y = r.top + 2; y < r.bottom - 2; y += 3) { o.pts++; if (document.elementsFromPoint(x, y).find(e => e.matches('.d3lab')) !== a) o.under++; }
    o.crossed = hit(r).filter(t => tags.indexOf(t) > i).map(t => t.dataset.var); o.ring = hit({ left: r.left - 6, top: r.top - 6, right: r.right + 6, bottom: r.bottom + 6 }).filter(t => z(t) > z(a) || (z(t) === z(a) && tags.indexOf(t) > i)).map(t => t.dataset.var); return o; });
  for (const [width, height] of [[740, 360], [844, 390]]) for (const look of ['wireframe', 'notebook-calc']) {
    const p = await openPage(b, srv.url, { width, height }); await waitRows(p);
    await p.evaluate(l => __shell.applyTheme(l), look); await p.waitForTimeout(300); await p.click('#shellNav [data-sw="t:3"]'); await p.waitForTimeout(600);
    await p.evaluate(() => __shell.setState('drawing', 'W')); await p.waitForTimeout(400);
    const say = (what, ok, info) => check(`#1152 Truss 3D, ${width} x ${height}, ${look}: ${what}`, ok, JSON.stringify(info)), first = await at(p), walk = []; let n = first;
    for (let i = 0; i < 90; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); n = await at(p); if (n.tag) walk.push(n); else if (walk.length) break; }
    say('Tab stops on every tag, in the same order as ever', walk.length >= 5 && walk.map(t => t.tag).join() === first.order, walk.map(t => t.tag));
    say('no other tag covers the focused one or its ring, where a later tag lies on it too', walk.some(t => t.crossed.length) && walk.every(t => t.pts > 20 && !t.under && !t.ring.length), walk.map(t => [t.tag, t.pts, t.under, t.crossed.join('+'), t.ring.join('+')]));
    say('when the focus has left, the tags lie as before', !n.tag && n.order === first.order && n.z === first.z && n.lie === walk.at(-1).lie, [first.z, n.z, walk.at(-1).lie, n.lie]);
    say('no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
  }
}
// the tags are part of the picture, not controls to keep clear of: the small view opens where it does with the tags switched off
async function tagsPip() {
  const at = [];
  for (const on of [true, false]) {
    const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(600);
    if (!on) await p.evaluate(() => { const c = document.getElementById('showDims'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });
    for (const s of ['a:2', 't:2']) { await p.click(`#shellNav [data-sw="${s}"]`); await p.waitForTimeout(900); }
    at.push(await p.evaluate(() => { const r = document.getElementById('win-pip').getBoundingClientRect(); return [document.querySelectorAll('#draw .dimlab').length, [r.left, r.top, r.width, r.height].map(Math.round).join()]; })); await p.close();
  }
  check('#900 Truss 2D tags: Truss, Analysis, Truss: the small view is where it is with no tags', at[0][0] >= 8 && at[1][0] === 0 && at[0][1] === at[1][1] && !at[0][1].endsWith(',0,0'), JSON.stringify(at));
}

// BPD-78 (#739; UI-I8, UI-W10): Ctrl+Z / ⌘Z in a box of the ✎ editor never makes a number nobody typed. While the box shows the number in
// use the key is the toast's Undo and the browser's text undo and redo stay out; a half-typed number keeps the browser's own. Real keys
async function textUndo() {
  for (const mode of ['2D', '3D']) {
    const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(p); await p.waitForTimeout(1200);
    const say = (what, ok, info) => check(`#739 Truss ${mode}: ${what}`, ok, JSON.stringify(info));
    if (mode === '3D') { await p.click('#shellNav [data-sw="t:3"]'); await p.waitForTimeout(1000); }
    const at = await p.evaluate(() => { const e = [...document.querySelectorAll('.dimlab[data-var="height"], .d3labs [data-var="height"]')].find(x => x.getBoundingClientRect().width > 0); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    if (at) await p.mouse.click(...at); await p.waitForTimeout(300);
    const VAL = '#dpVal', FROM = '#dimPop [data-t="0"]', Z = 'Control+z';
    // from h 70 and a sweep from 10, with no toast up: select all in the box, then the keys; after each one, the box and the number in use
    const keys = async (sel, list) => {
      await p.evaluate(() => { const put = (s, v) => { const e = document.querySelector('#dimPop ' + s); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }; put('#dpVal', '70'); put('[data-t="0"]', '10'); });
      await p.waitForTimeout(1100); await p.evaluate(() => window.__shell.toasts.hide()); await p.click(sel); await p.press(sel, 'Control+a');
      const out = [];
      for (const k of list) { if (/^\d+$/.test(k)) await p.keyboard.type(k); else await p.keyboard.press(k); await p.waitForTimeout(150);
        out.push(await p.evaluate(s => { const q = document.querySelector(s); return `${q.value}|${q.inUse.value}${document.activeElement === q ? '' : ' left'}`; }, sel)); }
      return out;
    };
    for (const [what, sel, list, want] of [
      ["'value' emptied, Enter, Ctrl+Z twice, Tab: 70 all the way", VAL, ['Delete', 'Enter', Z, Z, 'Tab'], ['|70', '70|70', '70|70', '70|70', '70|70 left']],
      ['9999, Enter, then Ctrl+Z is the toast\'s Undo: 70, and still 70 after another and Tab', VAL, ['9999', 'Enter', Z, Z, 'Tab'], ['9999|70', '200|200', '70|70', '70|70', '70|70 left']],
      ['the same with ⌘Z', VAL, ['85', 'Enter', 'Meta+z', 'Tab'], ['85|70', '85|85', '70|70', '70|70 left']],
      // one digit: Chromium takes back two typed digits sometimes in one go and sometimes one at a time
      ['8 half typed: Ctrl+Z takes back the typing only', VAL, ['8', Z, 'Tab'], ['8|70', '70|70', '70|70 left']],
      ['85, Enter, 0 half typed: the first Ctrl+Z takes back the 0, the second the 85', VAL, ['85', 'Enter', '0', Z, Z, 'Tab'], ['85|70', '85|85', '850|85', '85|85', '70|70', '70|70 left']],
      ['after an Undo, Ctrl+Y and Ctrl+Shift+Z bring nothing back', VAL, ['85', 'Enter', Z, 'Control+y', 'Control+Shift+z', 'Tab'], ['85|70', '85|85', '70|70', '70|70', '70|70', '70|70 left']],
      ["'from' emptied, Enter, Ctrl+Z, Tab: 10 all the way", FROM, ['Delete', 'Enter', Z, 'Tab'], ['|10', '10|10', '10|10', '10|10 left']],
      ["30 in 'from', Enter, Ctrl+Z: 10 in both boxes, and after Tab", FROM, ['30', 'Enter', Z, 'Tab'], ['30|10', '30|30', '10|10', '10|10 left']],
    ]) { const got = await keys(sel, list); say(what, got.join() === want.join(), got); }
    // the browser's own undo by another way than those keys, as its Edit menu has it: the editing command itself, on a key that does nothing here
    await keys(VAL, ['Delete', 'Enter']); { const cdp = await p.context().newCDPSession(p); await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'F13', code: 'F13', commands: ['undo'] }); await p.waitForTimeout(150); }
    { const v = await p.inputValue(VAL); say("the browser's own Undo command after an emptied box: still 70", v === '70', v); }
    say('no script errors', p.errs.length === 0, p.errs.slice(0, 2)); await p.close();
  }
}
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} value editor checks pass`);
process.exit(bad.length ? 1 : 0);
