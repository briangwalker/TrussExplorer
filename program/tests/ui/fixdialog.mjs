// 'Closest stable bridge' (#fixModal) by keyboard (UI-W13, UI-K2, WCAG 2.4.3; RMA-92, TE-B-2052), on the v61 page and in
// the balsaPixel window layout at 1366 x 768. Every step is a real key press.
//  (1) from ☰: focus goes into the window, and Esc, Close and 'Use this' each give it back to ☰
//  (2) from the message list's button, on a bridge that is unstable in 3D: Esc and Close go back to that button;
//      'Use this' fixes the bridge, so the button is gone and focus goes to ☰, never to <body>
//  (3) Tab and Shift+Tab go round inside the window, also when pressed before the search has filled the list
//  (4) after a click on the window's text, Esc still closes it
//   node tests/ui/fixdialog.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const b = await browser();
const check = checker('closest stable bridge: ');
const at = p => p.evaluate(() => {
  const a = document.activeElement;
  return a === document.body ? 'body' : a.dataset.fix !== undefined ? 'use ' + a.dataset.fix : a.dataset.findstable ? 'message button' : a.id || a.tagName;
});
const shown = p => p.evaluate(() => !document.getElementById('fixModal').hidden);
const uses = p => p.evaluate(() => document.querySelectorAll('#fixTbl [data-fix]').length);
const filled = p => p.waitForFunction(() => !document.getElementById('fixModal').hidden && document.querySelectorAll('#fixTbl [data-fix]').length > 0, null, { timeout: 10000 });
const fromMenu = async p => {
  await p.focus('#dockBtn'); await p.keyboard.press('Enter');
  await p.waitForSelector('#findStableMenu', { state: 'visible', timeout: 5000 });
  await p.focus('#findStableMenu'); await p.keyboard.press('Enter');
};
const fromMsg = async p => {
  // in the window layout the messages are in the full results, which the results card opens
  if (!(await p.isVisible('#msgs [data-findstable]'))) { await p.focus('#resCard'); await p.keyboard.press('Enter'); await p.waitForSelector('#msgs [data-findstable]', { state: 'visible', timeout: 5000 }); }
  await p.focus('#msgs [data-findstable]'); await p.keyboard.press('Enter');
};
// the 3D model without any bracing: stable as a flat truss, unstable in 3D
const unstable3D = async p => {
  await p.evaluate(() => {
    const s = __dbg.S; s.anaMode = '3d'; Object.assign(s.d3, { topPat: ['N'], botPat: ['N'], framePat: ['N'] });
    const h = document.getElementById('height'); ['input', 'change'].forEach(t => h.dispatchEvent(new Event(t, { bubbles: true })));   // solve again
  });
  await p.waitForFunction(() => __dbg.res.unstable3D && document.querySelector('#msgs [data-findstable]'), null, { timeout: 10000 });
};
// the three ways out, each by keyboard from wherever focus is; Close and 'Use this' are reached by focus(), so (3) tests Tab on its own
const OUT = {
  Esc: p => p.keyboard.press('Escape'),
  Close: async p => { await p.focus('#fixNo'); await p.keyboard.press('Enter'); },
  'Use this': async p => { await p.focus('#fixTbl [data-fix="0"]'); await p.keyboard.press('Enter'); },
};

await Promise.all([['v61 page', false], ['window layout', true]].map(async ([lay, shell]) => {
  const srv = await serve(undefined, { shell }), p = await openPage(b, srv.url, { width: 1366, height: 768 }), tag = ` (${lay})`;
  try {
    for (const how of Object.keys(OUT)) {
      await fromMenu(p); await filled(p);
      check(`from ☰, focus is on the window's title${tag}, before ${how}`, await at(p) === 'fixH', await at(p));
      await OUT[how](p);
      const r = [await shown(p), await at(p)];
      check(`from ☰, ${how} closes it and focus is on ☰${tag}`, !r[0] && r[1] === 'dockBtn', JSON.stringify(r));
      if (r[0]) await p.evaluate(() => { document.getElementById('fixModal').hidden = true; });   // so the next step still says something
    }
    for (const how of Object.keys(OUT)) {
      await unstable3D(p); await fromMsg(p); await filled(p);
      check(`from the message, focus is on the window's title${tag}, before ${how}`, await at(p) === 'fixH', await at(p));
      await OUT[how](p);
      const r = [await shown(p), await at(p), await p.evaluate(() => !!document.querySelector('#msgs [data-findstable]'))];
      if (how === 'Use this') check(`from the message, Use this fixes the bridge, its button is gone and focus is on ☰${tag}`, !r[0] && !r[2] && r[1] === 'dockBtn', JSON.stringify(r));
      else check(`from the message, ${how} closes it and focus is back on the message's button${tag}`, !r[0] && r[2] && r[1] === 'message button', JSON.stringify(r));
      if (r[0]) await p.evaluate(() => { document.getElementById('fixModal').hidden = true; });
    }
    // (3) the whole ring, both ways
    await unstable3D(p); await fromMsg(p); await filled(p);
    const n = await uses(p), want = [...Array(n).keys()].map(i => 'use ' + i).concat('fixNo');
    const go = async (key, k) => { const out = []; for (let i = 0; i < k; i++) { await p.keyboard.press(key); out.push(await at(p)); } return out; };
    const fwd = await go('Tab', n + 2), exp = want.concat(want[0]);
    check(`Tab goes through every 'Use this', Close, and round again${tag}`, n > 1 && fwd.join() === exp.join(), fwd.join(' > '));
    await p.keyboard.press('Escape'); await fromMsg(p); await filled(p);
    const back = await go('Shift+Tab', n + 2), exb = want.slice().reverse().concat('fixNo');
    check(`Shift+Tab goes the other way round${tag}`, back.join() === exb.join(), back.join(' > '));
    await p.keyboard.press('Escape');
    // Tab in the 30 ms before the list is there: pressed by script, in the same task as the opening click
    const early = await p.evaluate(() => {
      document.querySelector('#msgs [data-findstable]').click();
      const k = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      const none = document.querySelectorAll('#fixTbl [data-fix]').length; k(); return [none, document.activeElement.id];
    });
    await filled(p); await p.keyboard.press('Tab');
    check(`Tab before the list is there goes to Close, and the next Tab to the first 'Use this'${tag}`, early[0] === 0 && early[1] === 'fixNo' && await at(p) === 'use 0', JSON.stringify([early, await at(p)]));
    // (4) a click on the text
    await p.click('#fixMsg'); const c = await at(p); await p.keyboard.press('Escape');
    check(`after a click on the window's text, Esc still closes it${tag}`, !(await shown(p)), 'focus was on ' + c);
    check(`no page errors${tag}`, p.errs.length === 0, p.errs.join(' | '));
  } catch (e) { check(`finished${tag}`, false, e.message.split('\n')[0]); }
  await p.close(); srv.close();
}));
await b.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} checks passed`);
process.exit(bad ? 1 : 0);
