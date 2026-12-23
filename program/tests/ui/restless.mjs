// BPD-62 (board TE-B-2047, #144): the restless bridge painted in Truss 2D, src/app/97-restless.js. Steps 1 and 2 of 5: the paint, the clock and
// the person's events. The PIP, the switch, the stored stop, the badge and the note come with steps 3 to 5, and their checks with them.
// The clock is Playwright's (page.clock): it runs as usual until the start-up sweep is done, then stands still and moves only when a check says so.
// So 10 s of idle take no time, and the page has no test setting.
// (1) Off, as the page ships it: no listener, no timer, nothing moves. Not a new user: it never starts.
// (2) Each of the four inputs: the bridge moves, one input changes once to a legal value at 1760 ms, and the picture ends equal to a fresh redraw.
// (3) Interrupted before and after the change by a key; a pointer move doesn't interrupt; a redraw, a zoom and a theme change in mid-moment.
// (4) A press on the shaking bridge ends the moment, picks no member and isn't one of the person's inputs.
// (5) Whose change it is: a typed value, a segment, the ✎ box; a ✎ drag counts once; theirs is never changed; 3 inputs, 5 menus,
//     Run sweep, Load and an opened bridge stop it for good. An automatic re-run after the bridge's own change doesn't.
// (6) Truss 3D, an open menu and a held pointer block it. In Analysis no input changes. Reduced motion: one step, nothing shakes.
// (7) No Undo toast and no history entry for the bridge's own changes; the person's own bridge is logged first. No page errors.
import { serve, browser, checker, waitRows } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const KEYS = ['height', 'panels', 'topShape', 'bottom'];

async function open(opt = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: opt.dark ? 'dark' : 'light', reducedMotion: opt.reduce ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  const load = async () => {
    await p.goto(srv.url, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
    await waitRows(p);
    await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  };
  await p.clock.install();
  await load(); if (opt.again) await load();
  await p.mouse.move(720, 5);
  await p.clock.pauseAt(await p.evaluate(() => Date.now()) + 20000);   // past the page's own first timers (the history's 15 s)
  if (opt.on !== false) await p.evaluate(() => TrussRestless.turn(true));
  return p;
}
const close = async (p, name) => { check(`${name}: no page errors`, p.errs.length === 0, p.errs.join(' | ')); await p.context().close(); };
const st = p => p.evaluate(() => { const s = TrussRestless.state; return s && { stopped: s.stopped, inputs: s.inputs, menus: s.menus, own: [...s.own], key: s.m && s.m.key }; });
const ins = p => p.evaluate(() => ({ height: +__dbg.S.height, panels: +__dbg.S.panels, topShape: __dbg.S.topShape, bottom: __dbg.S.bottom }));
const diff = (a, z) => KEYS.filter(k => a[k] !== z[k]);
// the dice: pick key k while all four are free (the same number then picks the value)
const dice = (p, k) => p.evaluate(v => { Math.random = () => v; }, (KEYS.indexOf(k) + .5) / 4);
// run the page's clock in small steps until a moment is on
async function start(p, max = 14000) { for (let t = 0; t < max; t += 100) { await p.clock.runFor(100); if ((await st(p)).key) return true; } return false; }
// (the shell names the ✎ tags' parts a moment after a redraw, in data-part and data-slot: not the picture)
const drawn = p => p.evaluate(() => document.getElementById('draw').innerHTML.replace(/ data-(part|slot)="[^"]*"/g, ''));
// how far the joints and members are from where a fresh redraw puts them (screen px), and whether the picture is exactly the fresh one
const off = p => p.evaluate(() => {
  const d = document.getElementById('draw'), Y = +d.querySelector('circle[data-n="0"]').getAttribute('cy'), k = d.getScreenCTM().a, n = __dbg.tr.nodes;
  let m = 0; d.querySelectorAll('circle[data-n]').forEach(c => { m = Math.max(m, Math.abs(+c.getAttribute('cx') - n[+c.dataset.n][0])); });
  return { sideways: m * k, moved: !!d.querySelector('[data-keep="books"][transform]'), Y };
});
const fresh = async p => { const a = await drawn(p); await p.evaluate(() => TrussApp.redraw()); return a === await drawn(p); };
// every member's ends sit on its two joints, and every halo on its member
const joined = p => p.evaluate(() => {
  const d = document.getElementById('draw'), at = {}; d.querySelectorAll('circle[data-n]').forEach(c => { at[c.dataset.n] = [+c.getAttribute('cx'), +c.getAttribute('cy')]; });
  return [...d.querySelectorAll('line.mem, line[data-halo]')].every(l => { const e = __dbg.tr.elems[+(l.dataset.k ?? l.dataset.halo)], v = n => +l.getAttribute(n);
    return [[v('x1') - at[e.i][0]], [v('y1') - at[e.i][1]], [v('x2') - at[e.j][0]], [v('y2') - at[e.j][1]]].every(q => Math.abs(q[0]) < 1e-9); });
});
const toast = p => p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden ? t.textContent : ''; });
const logs = p => p.evaluate(() => { let n = 0; for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage[k]); if (Array.isArray(v) && v[0] && v[0].bridge) n = v.length; } catch (e) {} } return n; });
const tagBox = (p, k) => p.evaluate(k => { const r = document.querySelector(`#draw .dimlab[data-var="${k}"] rect`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k);

try {
  // ---- (1) off, and not a new user
  {
    const p = await open({ on: false }), a = await ins(p), d = await drawn(p);
    await p.clock.runFor(30000);
    check('off as shipped: no state, no input changes, nothing moves in 30 s', await st(p) === null && !diff(a, await ins(p)).length && d === await drawn(p));
    await close(p, 'off');
    const q = await open({ again: true }), a2 = await ins(q);
    await q.clock.runFor(30000);
    check('a saved bridge (not a new user): stopped, nothing changes', (await st(q)).stopped && !diff(a2, await ins(q)).length);
    await close(q, 'not new');
  }

  // ---- (2) one moment for each input
  for (const [n, key] of KEYS.entries()) {
    const p = await open({ dark: n % 2 === 1 }), a = await ins(p), l0 = await logs(p); await dice(p, key);
    await p.clock.runFor(5500);
    check(`${key}: still at 5.5 s of idle`, (await st(p)).key === null && !(await off(p)).moved);
    check(`${key}: a moment starts`, await start(p, 2000) && (await st(p)).key === key, JSON.stringify(await st(p)));
    let most = 0, ok = true;
    for (let i = 0; i < 14; i++) { await p.clock.runFor(100); most = Math.max(most, (await off(p)).sideways); ok = ok && await joined(p); }
    check(`${key}: the bridge shakes, joints and members together, and nothing has changed yet`, most > .3 && most < 14 && ok && !diff(a, await ins(p)).length, `${most.toFixed(2)} px sideways at most`);
    await p.clock.runFor(500);
    const z = await ins(p), mid = await off(p);
    check(`${key}: one input has changed, that one, and it still moves`, diff(a, z).join() === key && mid.moved && await joined(p), JSON.stringify(z));
    check(`${key}: no Undo toast`, !/Changed/.test(await toast(p)), await toast(p));
    await p.clock.runFor(900);
    check(`${key}: at rest the picture is exactly a fresh redraw`, (await st(p)).key === null && await fresh(p));
    check(`${key}: the results are the new bridge's`, await p.evaluate(() => __dbg.res.stable && __dbg.res.members.length === __dbg.tr.elems.length));
    await p.clock.runFor(5000);
    check(`${key}: it rests, and the bridge's own change isn't counted as the person's`, !diff(z, await ins(p)).length && (await st(p)).inputs === 0 && !(await st(p)).own.length);
    // on for half a minute: more moments, still nothing in the history
    await p.clock.runFor(30000);
    check(`${key}: the history has no entry for them`, await logs(p) === l0, `${l0} before, ${await logs(p)} after`);
    await close(p, key);
  }

  // ---- the spring: the new height starts from the old one
  {
    const p = await open(); await dice(p, 'height'); await start(p);
    const h0 = (await ins(p)).height; let first = null;
    const top = () => p.evaluate(() => { const c = [...document.querySelectorAll('#draw circle[data-n]')], y = c.map(q => +q.getAttribute('cy')); return Math.max(...y) - Math.min(...y); });
    for (let i = 0; i < 160 && first === null; i++) { await p.clock.runFor(16); if ((await ins(p)).height !== h0) first = await top(); }
    const h1 = (await ins(p)).height;
    check('height springs from the old shape, not at once', first !== null && Math.abs(first - h0) < Math.abs(first - h1), `${h0} to ${h1}: drawn ${first && first.toFixed(1)} mm on the first frame`);
    await close(p, 'spring');
  }

  // ---- (3) interrupted, and things that happen in mid-moment
  {
    const p = await open(), a = await ins(p); await dice(p, 'height'); await start(p); await p.clock.runFor(800);
    await p.mouse.move(400, 6); await p.clock.runFor(50);
    check('a pointer move does not interrupt', (await st(p)).key === 'height');
    await p.keyboard.press('Shift'); await p.clock.runFor(48);
    check('a key before the change: the moment is over and it eases', (await st(p)).key === null && (await off(p)).moved);
    await p.clock.runFor(200);
    check('... and 150 ms later it is exactly at rest, with nothing changed', !diff(a, await ins(p)).length && await fresh(p));
    await p.clock.runFor(5500); check('... and the next one needs 6 s of idle again', (await st(p)).key === null);
    check('... then it comes', await start(p, 2000));
    await p.clock.runFor(2000); const z = await ins(p);
    await p.keyboard.press('Shift'); await p.clock.runFor(250);
    check('a key after the change: the change stays, exactly at rest', diff(a, z).join() === 'height' && !diff(z, await ins(p)).length && await fresh(p));
    await p.clock.runFor(4000);

    await start(p); await p.clock.runFor(700);
    await p.evaluate(() => TrussApp.redraw());
    check('a redraw in mid-moment: the new lines move at once', (await off(p)).moved && await joined(p));
    await p.evaluate(() => { const d = document.getElementById('draw'), v = d.getAttribute('viewBox').split(' ').map(Number); d.setAttribute('viewBox', [v[0] + v[2] / 4, v[1] + v[3] / 4, v[2] / 2, v[3] / 2].join(' ')); });
    let most = 0; for (let i = 0; i < 8; i++) { await p.clock.runFor(60); most = Math.max(most, (await off(p)).sideways); }
    check('zoomed in 2x in mid-moment: the shake keeps its size in screen px', most > .3 && most < 14, `${most.toFixed(2)} px`);
    await p.evaluate(() => { const t = Object.keys(__shell.themes.files || {}).concat((__shell.themes.list || []).map(x => x.id)); __shell.applyTheme(t.find(x => /wire/i.test(x)) || t[0]); });
    await p.clock.runFor(3000);
    check('a theme change in mid-moment: at rest it is exactly a fresh redraw', (await st(p)).key === null && await fresh(p));
    await p.evaluate(() => TrussRestless.turn(false)); const c = await ins(p), d = await drawn(p);
    await p.clock.runFor(20000);
    check('turned off: nothing more happens', !diff(c, await ins(p)).length && d === await drawn(p));
    await close(p, 'interrupted');
  }

  // ---- (4) a press on the shaking bridge
  {
    const p = await open(), a = await ins(p); await dice(p, 'height'); await start(p); await p.clock.runFor(300);
    await p.evaluate(() => { window.__hits = 0; document.querySelectorAll('#draw .mem').forEach(l => l.addEventListener('click', () => { window.__hits++; })); });
    // aim at a member that is on top at its middle
    const aim = () => p.evaluate(() => { for (const l of document.querySelectorAll('#draw .mem')) { const r = l.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (document.elementFromPoint(x, y) === l) return [x, y]; } return null; });
    const at = await aim(); await p.mouse.click(...at);
    await p.clock.runFor(250);
    const s = await st(p);
    check('a press on the shaking bridge ends the moment and does nothing else', s.key === null && !s.stopped && s.inputs === 0 && s.menus === 0 && !diff(a, await ins(p)).length && await p.evaluate(() => window.__hits) === 0, JSON.stringify(s));
    check('... at rest again', await p.evaluate(() => !document.querySelector('#draw [data-keep="books"][transform]')));
    await p.mouse.click(...(await aim()));
    check('the next click picks the member as always', await p.evaluate(() => window.__hits) === 1);
    await close(p, 'press');
  }

  // ---- (5) whose change it is, and what stops it
  {
    const p = await open(); await dice(p, 'height');
    const type = async (id, v) => { await p.evaluate(id => { const e = document.getElementById(id); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); e.select && e.select(); }, id); await p.keyboard.type(String(v)); await p.keyboard.press('Enter'); await p.evaluate(() => document.activeElement.blur()); };
    await type('height', 64);
    let s = await st(p); check('a typed height counts once and is theirs', s.inputs === 1 && s.own.join() === 'height', JSON.stringify(s));
    const l0 = await logs(p);
    let hs = new Set(), n = 0; for (let i = 0; i < 40; i++) { await p.clock.runFor(1000); hs.add((await ins(p)).height); } n = (await st(p)).inputs;
    check('their height is never changed while the others are', [...hs].join() === '64' && n === 1, [...hs].join());
    check('their own bridge is in the history once', await logs(p) === l0 + 1, `${l0} before, ${await logs(p)} after`);
    await p.evaluate(() => { const e = document.querySelector('#bottom button[aria-pressed="false"]'); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); });
    await p.keyboard.press('Enter'); s = await st(p);
    check('a picked segment counts once and is theirs', s.inputs === 2 && s.own.includes('bottom'), JSON.stringify(s));
    await type('ratio', 1.2); s = await st(p);
    check('the third input stops it for good', s.inputs === 3 && s.stopped, JSON.stringify(s));
    const a = await ins(p); await p.clock.runFor(30000); check('... and nothing changes again', !diff(a, await ins(p)).length);
    await close(p, 'inputs');
  }
  {
    const p = await open();
    // the ✎ editor: a drag on the drawing sends one change per step and is one input
    await p.mouse.click(...await tagBox(p, 'height')); await p.clock.runFor(50);
    check('the ✎ editor opens', await p.evaluate(() => !document.getElementById('dimPop').hidden));
    await p.clock.runFor(12000); check('no moment while the ✎ editor is open', (await st(p)).key === null);
    const at = await p.evaluate(() => { const w = document.getElementById('drawWrap'); for (let y = 200; y < 700; y += 20) for (let x = 500; x < 1100; x += 20) { const e = document.elementFromPoint(x, y); if (e && w.contains(e) && !e.closest('.dimpop, .dimlab, .infobtn, .infobox, .navpad, .mem')) return [x, y]; } return null; });
    const h0 = (await ins(p)).height;
    await p.mouse.move(...at); await p.mouse.down(); const seen = new Set();
    for (let i = 1; i <= 6; i++) { await p.mouse.move(at[0], at[1] + 12 * i); await p.clock.runFor(40); seen.add((await ins(p)).height); }
    const during = (await st(p)).inputs; await p.mouse.up(); let s = await st(p);
    check('a ✎ drag of several steps counts once, at its end, and is theirs', seen.size > 2 && (await ins(p)).height !== h0 && during === 0 && s.inputs === 1 && s.own.join() === 'height', `${seen.size} steps, ${JSON.stringify(s)}`);
    await p.evaluate(() => { const e = document.getElementById('dpVal'); e.focus(); e.select(); }); await p.keyboard.type('66'); await p.keyboard.press('Enter'); s = await st(p);
    check('the ✎ box counts too', s.inputs === 2 && (await ins(p)).height === 66, JSON.stringify(s));
    await close(p, '✎');
  }
  {
    const p = await open(), a = await ins(p);
    await p.mouse.down(); await p.clock.runFor(15000);
    check('no moment while a pointer is held down', (await st(p)).key === null && !diff(a, await ins(p)).length);
    await p.mouse.up(); await p.clock.runFor(5500);
    check('... and the 6 s count from its release', (await st(p)).key === null && await start(p, 2000));
    await close(p, 'held');
  }
  {
    const p = await open(), a = await ins(p);
    await p.click('#dockBtn'); await p.clock.runFor(50); check('☰ is a menu', (await st(p)).menus === 1);
    await p.clock.runFor(12000); check('no moment while ☰ is open', (await st(p)).key === null && !diff(a, await ins(p)).length);
    for (let i = 0; i < 4; i++) { await p.click('#dockBtn'); await p.clock.runFor(50); }
    const s = await st(p); check('five menus stop it for good', s.menus === 5 && s.stopped && s.inputs === 0, JSON.stringify(s));
    await close(p, 'menus');
  }
  for (const [name, act] of [
    ['Load', p => p.evaluate(() => __dbg.load(__dbg.rows.find(r => r.passes)))],
    ['a preset', p => p.evaluate(() => { const e = document.getElementById('presetSel'); e.value = '1'; e.dispatchEvent(new Event('change', { bubbles: true })); })],
  ]) {
    const p = await open(); await act(p);
    check(`${name} stops it for good`, (await st(p)).stopped);
    await p.evaluate(() => { TrussRestless.turn(false); TrussRestless.turn(true); });
    check(`... and after it this isn't a new user any more`, (await st(p)).stopped);
    await close(p, name);
  }
  {
    // a run by the app itself (the automatic re-run after a change) isn't the person's; their own click is
    const p = await open();
    await p.evaluate(() => document.getElementById('runSweep').click()); await p.clock.runFor(100);
    check('a run the app starts by itself does not stop it', !(await st(p)).stopped);
    for (let i = 0; i < 600 && await p.evaluate(() => __dbg.live.kind !== 'none' || document.getElementById('runSweep').disabled); i++) await p.clock.runFor(200);
    check('that run ends', await p.evaluate(() => !document.getElementById('runSweep').disabled));
    await p.locator('#runSweep, #win-sweep [data-ic="run"]').filter({ visible: true }).first().click();
    check('their own Run sweep stops it for good', (await st(p)).stopped);
    await close(p, 'sweep');
  }

  // ---- (6) where it may run
  {
    const p = await open(), a = await ins(p);
    const go = async sw => { await p.evaluate(sw => document.querySelector(`[data-sw="${sw}"]`).click(), sw); await p.clock.runFor(1000); };
    await go('t:3'); await p.clock.runFor(15000);
    check('Truss 3D: no moment', (await st(p)).key === null && !diff(a, await ins(p)).length);
    await go('a:2'); const s0 = await p.evaluate(() => __dbg.sweepVersion); await p.clock.runFor(40000);
    check('Analysis: no input ever changes', !diff(a, await ins(p)).length && !(await st(p)).stopped && s0 === await p.evaluate(() => __dbg.sweepVersion));
    await go('t:2'); check('back in Truss 2D it goes on', await start(p));
    await go('t:3'); check('Truss 3D in mid-moment: over, and nothing changed', (await st(p)).key === null && !diff(a, await ins(p)).length);
    await go('t:2'); check('... and #draw is exactly at rest', await fresh(p));
    await close(p, 'places');
  }
  {
    const p = await open({ reduce: true }), a = await ins(p); await dice(p, 'height'); let moved = false;
    for (let i = 0; i < 70; i++) { await p.clock.runFor(100); moved = moved || (await off(p)).moved || (await off(p)).sideways > 0; }
    check('reduced motion: the change comes in one step and nothing moves', !moved && diff(a, await ins(p)).join() === 'height' && await fresh(p));
    await close(p, 'reduced');
  }
} catch (e) { check('the suite ran to its end', false, e.stack); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} checks passed`);
process.exit(bad.length ? 1 : 0);
