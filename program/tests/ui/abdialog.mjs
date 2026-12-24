// 'Sweep between two bridges' (#abModal) by keyboard (UI-W13, UI-K2, WCAG 2.4.3; RMA-94, TE-B-2066), on the v61 page and in
// the balsaPixel window layout at 1366 x 768 (there it is in Analysis, under 'Sweep settings ▾'). Every step is a real key press
// unless it says otherwise.
//  (1) focus goes into the window, and Esc, Cancel, 'Set up this sweep' and 'Set up and run' each give it back to the opener,
//      or to ☰ if the opener isn't shown by then, never to <body>; Esc closes nothing behind the window
//  (2) Tab and Shift+Tab go round inside the window, through every control that is shown and enabled
//  (3) with two bridges that differ, the table is drawn again on every change: focus stays on the box or tick box in use,
//      Tab still reaches the next one, and typing there replaces its number
//  (4) after a click on the window's text, Esc still closes it
//  (5) an 'Earlier' bridge picked as A or B stays the bridge you picked when the page keeps a new copy while the window is open,
//      also when that copy pushes the picked one out of the list of 40; opened again, the window lists the new copy (RMA-96, TE-B-2080)
//  (6) every control shown in the window has a name in the browser's accessibility tree, made of the words you can see, and no two
//      have the same one; still so after a row is unticked and after it is ticked again (WCAG 4.1.2, 1.3.1; RMA-97, TE-B-2081)
//   node tests/ui/abdialog.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const b = await browser();
const check = checker('sweep between two bridges: ');
const at = p => p.evaluate(() => {
  const a = document.activeElement, d = a.dataset;
  return a === document.body ? 'body' : d.abon ? 'tick ' + d.abon : d.abk ? `${d.abk} ${d.abq}` : a.id || a.tagName;
});
const shown = p => p.evaluate(() => !document.getElementById('abModal').hidden);
const settle = p => p.evaluate(() => new Promise(r => setTimeout(() => requestAnimationFrame(() => setTimeout(r, 0)), 0)));
const box = (k, q) => `#abTbl [data-abk="${k}"][data-abq="${q}"]`, tick = k => `#abTbl [data-abon="${k}"]`;
const value = (p, sel) => p.evaluate(s => document.querySelector(s)?.value, sel);
// change two inputs, so that A (on screen) and B (a file of the bridge the page opened with) differ in two rows
const change = p => p.evaluate(() => {
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); };
  set('height', +document.getElementById('height').value - 5); set('ratio', +document.getElementById('ratio').value + 0.1);
});
const open = async p => {
  if (!(await p.isVisible('#abOpen'))) { await p.focus('#sweepMore'); await p.keyboard.press('Enter'); await p.waitForSelector('#abOpen', { state: 'visible', timeout: 5000 }); }
  await p.focus('#abOpen'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => !document.getElementById('abModal').hidden, null, { timeout: 5000 });
};
// Bridge B is a file, not an 'Earlier' one, so (1) to (4) don't depend on the copies the page keeps by itself; (5) is about those
const fileB = async p => {
  const text = await p.evaluate(() => { document.getElementById('logDesign').click();
    const k = Object.keys(localStorage).find(q => { try { const l = JSON.parse(localStorage.getItem(q)); return Array.isArray(l) && l[0] && l[0].bridge; } catch (e) { return false; } });
    return JSON.stringify({ format: 'se310-truss-bridge', version: 2, bridge: Object.assign(JSON.parse(localStorage.getItem(k))[0].bridge, { name: 'Bridge B of the test' }) }); });
  await change(p); await open(p);
  const pick = p.waitForEvent('filechooser', { timeout: 5000 });
  await p.selectOption('#abSrcB', 'file');
  await (await pick).setFiles({ name: 'b.truss', mimeType: 'application/json', buffer: Buffer.from(text) });
  await p.waitForFunction(() => document.getElementById('abSumB').textContent.startsWith('Bridge B of the test') && document.querySelector('#abTbl [data-abon]'), null, { timeout: 5000 });
  await p.keyboard.press('Escape'); if (await shown(p)) await forceShut(p);
};
// the page still has that file: choose it again by script, without the file picker ('input' on abBase only draws the window again)
const pickB = p => p.evaluate(() => {
  document.getElementById('abSrcB').value = 'file'; document.getElementById('abBase').dispatchEvent(new Event('input', { bubbles: true }));
  return document.querySelectorAll('#abTbl [data-abon]').length;
});
// (5) the page keeps a copy of the bridge on screen, at height h: what its timers do, without waiting for them
const keepCopy = (p, h) => p.evaluate(v => {
  const e = document.getElementById('height'); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true })));
  document.getElementById('logDesign').click();
  return JSON.parse(localStorage.getItem('se310-truss-backups')).map(q => q.bridge.height);
}, h);
// what the window says A and B are: the line under each list, and the table's height row
const says = p => p.evaluate(() => {
  const sum = s => +(document.getElementById('abSum' + s).textContent.match(/ h ([\d.]+)$/) || [])[1], t = document.querySelector('#abTbl [data-abon="H"]');
  return [sum('A'), sum('B'), ...(t ? [...t.closest('tr').cells].slice(2, 4).map(c => +c.textContent) : ['no height row'])].join();
});
// (6) what the accessibility tree calls each control shown in the window, by the same short id as at()
const names = async p => {
  const cdp = await p.context().newCDPSession(p), out = {};
  const ids = await p.evaluate(() => [...document.querySelectorAll('#abModal :is(input, select, button, textarea, a[href])')].filter(e => e.checkVisibility()).map((e, i) => {
    e.dataset.rma97 = i; const d = e.dataset; return d.abon ? 'tick ' + d.abon : d.abk ? `${d.abk} ${d.abq}` : e.id || e.tagName; }));
  for (const [i, id] of ids.entries()) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-rma97="${i}"]')` });
    const { nodes: [ax] } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
    out[id] = ax.ignored ? '' : (ax.name?.value || '').trim();
  }
  await p.evaluate(() => document.querySelectorAll('[data-rma97]').forEach(e => delete e.dataset.rma97));
  await cdp.detach(); return out;
};
const forceShut = p => p.evaluate(() => { document.getElementById('abModal').hidden = true; });
const press = id => async p => { await p.focus(id); await p.keyboard.press('Enter'); };
const OUT = { Esc: p => p.keyboard.press('Escape'), Cancel: press('#abNo'), 'Set up this sweep': press('#abGo'), 'Set up and run': press('#abRun') };

await Promise.all([['v61 page', false], ['window layout', true]].map(async ([lay, shell]) => {
  const srv = await serve(undefined, { shell }), p = await openPage(b, srv.url, { width: 1366, height: 768 }), tag = ` (${lay})`;
  try {
    if (shell) { await p.evaluate(() => { __shell.state.pipFirst = 2; __shell.go('analysis'); }); await p.waitForSelector('#sweepMore', { state: 'visible', timeout: 5000 }); }   // past the small view's first times
    // (3) first, while the two bridges differ in exactly two rows
    await fileB(p); await open(p);
    check(`focus is on the window's title when it opens${tag}`, await at(p) === 'abH', await at(p));
    const rows = await pickB(p), keys = await p.evaluate(() => [...document.querySelectorAll('#abTbl [data-abon]')].map(e => e.dataset.abon));
    check(`the two bridges differ in two rows${tag}`, rows === 2, keys.join());
    const [k1, k2] = keys;
    await p.focus(box(k1, 'to')); await p.keyboard.press('ArrowUp'); await settle(p);
    check(`an arrow key in a number box keeps focus in it${tag}`, await at(p) === `${k1} to`, await at(p));
    await p.focus(box(k1, 'from')); await p.keyboard.press('Control+A'); await p.keyboard.type('21'); await p.keyboard.press('Enter'); await settle(p);
    check(`a number and Enter keeps focus in the box${tag}`, await at(p) === `${k1} from` && await value(p, box(k1, 'from')) === '21', await at(p));
    await p.focus(box(k1, 'from')); await p.keyboard.press('Control+A'); await p.keyboard.type('22'); await p.keyboard.press('Tab'); await settle(p);
    check(`a number and Tab goes to the next box, and the number counts${tag}`, await at(p) === `${k1} to` && await value(p, box(k1, 'from')) === '22', await at(p));
    await p.keyboard.type('48'); await p.keyboard.press('Shift+Tab'); await settle(p);
    check(`typing there replaces its number, and Shift+Tab goes back one box${tag}`, await at(p) === `${k1} from` && await value(p, box(k1, 'to')) === '48', `${await at(p)}, to = ${await value(p, box(k1, 'to'))}`);
    await p.focus(box(k1, 'step')); await p.keyboard.press('Control+A'); await p.keyboard.type('2'); await p.click(box(k2, 'from')); await settle(p);
    check(`a number, then a mouse click in another box: focus is in that box${tag}`, await at(p) === `${k2} from`, await at(p));
    await p.focus(tick(k1)); await p.keyboard.press('Space'); await settle(p);
    const off = await p.evaluate(s => document.querySelector(s).checked, tick(k1));
    check(`unticking a row keeps focus on its tick box${tag}`, !off && await at(p) === `tick ${k1}`, await at(p));
    await p.focus(tick(k1)); await p.keyboard.press('Space'); await settle(p);
    check(`and ticking it again${tag}`, await at(p) === `tick ${k1}` && await p.isVisible(box(k1, 'from')), await at(p));
    // (4)
    await p.click('#abTotal'); const c = await at(p); await p.keyboard.press('Escape');
    check(`after a click on the window's text, Esc still closes it${tag}`, !(await shown(p)), 'focus was on ' + c);
    if (await shown(p)) await forceShut(p);

    // (2) the whole ring, both ways
    await open(p); await pickB(p);
    const want = ['abSrcA', 'abSrcB', 'abSteps', 'abExt', 'abBase', ...[k1, k2].flatMap(k => [`tick ${k}`, `${k} from`, `${k} to`, `${k} step`]), 'abGo', 'abRun', 'abNo'];
    const go = async (key, n) => { const out = []; for (let i = 0; i < n; i++) { await p.keyboard.press(key); out.push(await at(p)); } return out; };
    const fwd = await go('Tab', want.length + 1);
    check(`Tab goes through every control and round again${tag}`, fwd.join() === want.concat(want[0]).join(), fwd.join(' > '));
    await (await shown(p) ? OUT.Cancel(p) : null); await open(p); await pickB(p);
    const back = await go('Shift+Tab', want.length + 1);
    check(`Shift+Tab goes the other way round${tag}`, back.join() === want.slice().reverse().concat('abNo').join(), back.join(' > '));
    // with nothing to sweep the two 'Set up' buttons are disabled: Tab leaves them out
    for (const k of [k1, k2]) { await p.focus(tick(k)); await p.keyboard.press('Space'); await settle(p); }
    const last = [await at(p), ...await go('Tab', 1)];
    check(`with every row unticked, Tab goes from the last tick box to Cancel${tag}`, last.join() === `tick ${k2},abNo`, last.join(' > '));
    for (const k of [k1, k2]) { await p.focus(tick(k)); await p.keyboard.press('Space'); await settle(p); }
    await OUT.Cancel(p); if (await shown(p)) await forceShut(p);

    // (1) every way out
    for (const how of Object.keys(OUT)) {
      if (how === 'Set up and run') await change(p);   // 'Set up this sweep' has put one of the two on screen
      await open(p); await pickB(p); const t0 = await at(p);
      const more = shell && await p.evaluate(() => document.getElementById('win-sweep').dataset.more);
      await p.evaluate(() => document.getElementById('abH').focus());   // from the title, where the window put it
      await OUT[how](p); await p.waitForTimeout(how === 'Set up and run' ? 400 : 50);   // the run starts 50 ms after the window closes
      const r = [await shown(p), await at(p), await p.isVisible('#abOpen')];
      check(`${how} closes it and focus is back on ${r[2] ? 'its opener' : '☰, the opener not being shown'}${tag}`, !r[0] && r[1] === (r[2] ? 'abOpen' : 'dockBtn'), JSON.stringify([t0, ...r]));
      if (how === 'Esc' && shell) check(`Esc leaves 'Sweep settings' behind it open${tag}`, more === '1' && await p.evaluate(() => document.getElementById('win-sweep').dataset.more) === '1');
      if (r[0]) await forceShut(p);
    }

    // (5) heights 70, 65 and 60 are kept, newest first: 60, 65, 70
    for (const h of [70, 65, 60]) await keepCopy(p, h);
    for (const [side, a, bb] of [['B', 60, 70], ['A', 70, 65]]) {
      const had = await keepCopy(p, 60); await open(p);
      const n0 = await p.locator('#abSrcA option[value^="bk"]').count();
      await p.selectOption('#abSrcA', 'bk' + had.indexOf(a)); await p.selectOption('#abSrcB', 'bk' + had.indexOf(bb));
      const before = await says(p), want = [a, bb, a, bb].join();
      const now = await keepCopy(p, side === 'B' ? 55 : 54);
      await p.focus('#abSteps'); await p.keyboard.press('ArrowUp'); await settle(p);
      const after = await says(p);
      check(`a copy kept while the window is open leaves both picked bridges as they were, Bridge ${side} being the older${tag}`, now.length === had.length + 1 && before === want && after === want, `A, B, then the table's A, B: ${before} > ${after}, want ${want}`);
      await p.selectOption('#abBase', side); await OUT['Set up this sweep'](p);
      const set = await p.evaluate(() => ['height', 'swH0', 'swH1'].map(i => +document.getElementById(i).value).join()), wantSet = [side === 'A' ? a : bb, Math.min(a, bb), Math.max(a, bb)].join();
      check(`'Set up this sweep' then sets the picked bridges, from Bridge ${side}${tag}`, !(await shown(p)) && set === wantSet, `height, from, to: ${set}, want ${wantSet}`);
      if (await shown(p)) await forceShut(p);
      await open(p);
      const n1 = await p.locator('#abSrcA option[value^="bk"]').count(), list = await p.evaluate(() => JSON.parse(localStorage.getItem('se310-truss-backups')).map(q => q.bridge.height));
      await p.selectOption('#abSrcA', 'bk' + list.indexOf(now[0]));
      const top = (await says(p)).split(',')[0];
      check(`opened again, the window lists the new copy${tag}`, n1 > n0 && n1 === list.length && +top === now[0], `${n0} > ${n1} of ${list.length} copies, h ${top}, want ${now[0]}`);
      await OUT.Cancel(p); if (await shown(p)) await forceShut(p);
    }
    // the list is full, and the picked bridge is the one the next copy pushes out
    await p.evaluate(() => {
      const k = 'se310-truss-backups', l = JSON.parse(localStorage.getItem(k)), old = l.find(q => q.bridge.height === 70);
      while (l.length < 40) l.push(Object.assign({}, old, { when: new Date(Date.parse(old.when) - l.length * 1000).toISOString(), bridge: Object.assign({}, old.bridge, { height: l.length === 39 ? 50 : 52 }) }));   // the last one is h 50, the rest h 52
      localStorage.setItem(k, JSON.stringify(l));
    });
    await open(p); await p.selectOption('#abSrcA', 'cur'); await p.selectOption('#abSrcB', 'bk39');
    const b0 = (await says(p)).split(',')[1], full = await keepCopy(p, 57);
    await p.focus('#abSteps'); await p.keyboard.press('ArrowUp'); await settle(p);
    const b1 = (await says(p)).split(',')[1];
    check(`so does a picked bridge the page has since dropped from its list of 40${tag}`, full.length === 40 && b0 === '50' && b1 === '50', `h ${b0} > ${b1}, ${full.length} copies`);
    await OUT.Cancel(p); if (await shown(p)) await forceShut(p);

    // (6) a third difference, the number of panels: a row with a tick box and no number boxes
    await p.evaluate(() => { const e = document.getElementById('panels'); e.value = +e.value + 1; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); });
    await open(p); await pickB(p);
    const scan = async (when, want) => {
      const n = await names(p), ids = Object.keys(n), none = ids.filter(i => !n[i]), twice = ids.filter(i => n[i] && ids.some(j => j !== i && n[j] === n[i]));
      check(`${when}, every control in the window has a name${tag}`, ids.includes('abSrcA') && ids.includes('abNo') && none.length === 0, none.join(', ') || `${ids.length} controls`);
      check(`${when}, no two have the same name${tag}`, twice.length === 0, twice.map(i => `${i}: ${n[i]}`).join(', '));
      const off = Object.keys(want).filter(i => n[i] !== want[i]);
      check(`${when}, the names are the words you can see${tag}`, off.length === 0, off.map(i => `${i}: '${n[i]}', want '${want[i]}'`).join('; '));
      return ids;
    };
    // the row's own words come from the screen, not from the code's list
    const rowWords = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#abTbl [data-abon]')].map(e => [e.dataset.abon, e.closest('tr').cells[1].textContent])));
    const wantNames = { abSrcA: 'Bridge A', abSrcB: 'Bridge B' };
    for (const k in rowWords) { wantNames['tick ' + k] = rowWords[k] + ', sweep'; if (await p.locator(box(k, 'from')).count()) for (const q of ['from', 'to', 'step']) wantNames[`${k} ${q}`] = `${rowWords[k]}, ${q}`; }
    check(`the panels row and a number row are both there${tag}`, 'N' in rowWords && !('N from' in wantNames) && 'H from' in wantNames, Object.keys(rowWords).join());
    const all = await scan('with the bridges picked', wantNames);
    await p.focus(tick('H')); await p.keyboard.press('Space'); await settle(p);
    const less = await scan('with a row unticked', Object.fromEntries(Object.entries(wantNames).filter(([i]) => !/^H /.test(i))));
    check(`unticking took that row's three boxes away and kept its tick box${tag}`, less.length === all.length - 3 && less.includes('tick H'), `${all.length} > ${less.length} controls`);
    await p.focus(tick('H')); await p.keyboard.press('Space'); await settle(p);
    await scan('with it ticked again', wantNames);
    await OUT.Cancel(p); if (await shown(p)) await forceShut(p);
    check(`no page errors${tag}`, p.errs.length === 0, p.errs.join(' | '));
  } catch (e) { check(`finished${tag}`, false, e.message.split('\n')[0]); }
  await p.close(); srv.close();
}));
await b.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} checks passed`);
process.exit(bad ? 1 : 0);
