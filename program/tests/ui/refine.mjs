// 'Adding designs on click' (refineAround) with the bottom shape swept (Math's SHOULD on #808): a click adds only new bridges near
// the dot, a second click on the same dot adds nothing, and refining one shape doesn't hide another. By keyboard: the arrows go to
// a dot, its words say which one it is, and Enter adds designs around it (UI-K3).
//   node tests/ui/refine.mjs
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';

const b = await browser(), srv = await serve(undefined, { shell: true });
const check = checker('refine: ');

// one page for all: the starter sweep is the slow part, so it runs once
const p = await openPage(b, srv.url); await waitRows(p);
await p.click('#shellNav [data-go="analysis"]');
// a new finished sweep: on = what is swept, box = the range boxes to set first
const start = async (on, box = {}) => {
  await p.evaluate(([on, box]) => {
    Object.entries(box).forEach(([id, v]) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); });
    const S = __dbg.S; Object.assign(S, { bottom: 'flat', curve: -30, topShape: 'flat', clickMode: 'refine', refStep: 1 });
    Object.keys(S.swOn).forEach(k => { S.swOn[k] = false; }); Object.assign(S.swOn, on);
    document.getElementById('runSweep').click();
  }, [on, box]);
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0 && __dbg.rows.every(r => r.c_bottom && !r.refined), null, { timeout: 60000 });
  await p.waitForTimeout(300);
};
// Enter on the first dot whose words match, among the sweep's own dots; what it added, and the line under the button
const refine = async re => {
  await p.evaluate(() => { document.getElementById('tradeCanvas').blur(); document.getElementById('zoomReset').click(); });   // all the dots in view again
  await p.focus('#tradeCanvas'); await p.keyboard.press('Home');
  const words = () => p.evaluate(() => document.getElementById('tradeCanvas').getAttribute('aria-label'));
  let w = await words();
  for (let i = 0; i < 150 && !(re.test(w) && /Enter adds designs/.test(w)); i++) { await p.keyboard.press('ArrowRight'); w = await words(); }
  if (!(re.test(w) && /Enter adds designs/.test(w))) return { found: false, add: [], msg: w };
  const n = await p.evaluate(() => __dbg.rows.length);
  await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  return Object.assign({ found: true }, await p.evaluate(n => ({ add: __dbg.rows.slice(n).map(r => ({ s: r.c_bottom, p: r.curve, h: r.height })), msg: document.getElementById('refMsg').textContent }), n));
};
const say = (...r) => JSON.stringify(r.map(x => ({ found: x.found, add: x.add, msg: x.msg.slice(0, 90) })));
const FLAT = / h [\d.]+ · L/, ARC = d => new RegExp(` arc (arch|sag) ${d} `);
const runs = {
  'shape and p swept': async () => {
    await start({ c_bottom: true, D: true });
    const f = await refine(FLAT);
    check('a Flat dot has no p to vary: nothing is added, and the line says why', f.found && f.add.length === 0 && /bottom is flat/.test(f.msg), say(f));
    const a = await refine(ARC(30)), a2 = await refine(ARC(30));
    check('an Arc dot adds the four depths around it', a.found && a.add.map(r => Math.abs(r.p)).sort().join() === '28,29,31,32' && a.add.every(r => r.s === 'arc'), say(a));
    check('...and a second time adds nothing', a2.found && a2.add.length === 0, say(a2));
  },
  'shape and height swept': async () => {
    await start({ c_bottom: true, H: true }, { swH0: 50, swH1: 70, swHs: 10 });
    const at70 = / h 70 · L/, sag70 = / h 70 · \w+ sag 30 /;
    const f = await refine(at70), f2 = await refine(at70), a = await refine(sag70), a2 = await refine(sag70);   // the three curved dots lie almost on each other: whichever is seen first
    const four = r => r.add.map(x => x.h).sort().join() === '68,69,71,72';
    check('a Flat dot adds the four heights around it, all flat', f.found && four(f) && f.add.every(r => r.s === 'flat' && r.p === 0), say(f));
    check('...and a second time adds nothing', f2.found && f2.add.length === 0, say(f2));
    check('a curved dot at the same height still gets its own four', a.found && four(a) && a.add.every(r => r.s !== 'flat' && r.s === a.add[0].s && r.p === -30), say(a));
    check('...and a second time adds nothing (curved)', a2.found && a2.add.length === 0, say(a2));
  },
  'p next to 0': async () => {
    await start({ c_bottom: true, D: true }, { swD0: 0, swD1: 1, swDs: 1 });
    const a = await refine(ARC(1)), a2 = await refine(ARC(1));
    check('an Arc dot at p = 1 adds only depths near it: no p = 0, which would take the p in Inputs', a.found && a.add.map(r => r.p).sort((x, y) => x - y).join() === '-1,2,3', say(a));
    check('...and a second time adds nothing (p = 1)', a2.found && a2.add.length === 0, say(a2));
  },
};
for (const [name, run] of Object.entries(runs)) {
  try { await run(); } catch (e) { check(`finished (${name})`, false, e.message.split('\n')[0]); }
  check(`no page errors (${name})`, p.errs.length === 0, p.errs.join(' | '));
}
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} checks passed`);
process.exit(bad ? 1 : 0);
