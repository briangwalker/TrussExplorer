// BPD-62 (board TE-B-2047, #144): the restless bridge, src/app/97-restless.js, with its badge, note and switch in src/shell.js. The one suite
// whose pages keep the real default: every other suite starts with the stop stored (harness.mjs).
// The clock is Playwright's (page.clock): it runs as usual until the start-up sweep is done, then stands still and moves only when a check says so.
// So 10 s of idle take no time, and the page has no test setting.
// A mouse button is held down while the page loads and sweeps, so no moment runs before a check looks (a held pointer blocks them, 6).
// (0) The page as a new visitor gets it, nothing held: it starts by itself. (1) Stopped, or not a new user: it never starts.
// (2) Each of the four inputs: the bridge moves, one input changes once to a legal value at 1760 ms, and the picture ends equal to a fresh redraw.
// (3) Interrupted before and after the change by a key; a pointer move doesn't interrupt; a redraw, a zoom and a theme change in mid-moment.
// (4) A press on the shaking bridge ends the moment, picks no member and isn't one of the person's inputs.
// (5) Whose change it is: a typed value, a segment, the ✎ box; a ✎ drag counts once; theirs is never changed; 3 inputs, 5 menus,
//     Run sweep, Load and an opened bridge stop it for good. An automatic re-run after the bridge's own change doesn't.
// (6) Truss 3D, an open menu and a held pointer block it. In Analysis no input changes. Reduced motion: one step, nothing shakes.
// (7) The badge, the note, the brown tag, the switch in ☰, and what is stored. (7b) The badge covers no result. (8) The small view in Analysis: it wiggles, nothing changes.
// (10) UI-M3: its own changes never make the sweep out of date; opening Analysis runs the sweep again, but never over
// a re-check of the person's. (11) Two windows: the one left alone stops.
// (12) The first picture keeps its size when the starter sweep ends. (13) The note covers no result callout, and the first one says how to stop it.
// (9) No Undo toast and no history entry for the bridge's own changes; the person's own bridge is logged first. No page errors.
import fs from 'fs';
import path from 'path';
import { serve, browser, checker, waitRows, ROOT } from './harness.mjs';
const srv = await serve(undefined, { shell: true });
// Until beta.4 the page never starts the bridge by itself (BY_ITSELF in 97-restless.js). (00) checks the page as it ships; every other check
// runs a copy of the same page with that one constant set to true. Once it is true in the source, the two are the same page and (00) goes.
const SHIPS = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), WAS = 'const BY_ITSELF = false;';
const PAGE = SHIPS.replace(WAS, 'const BY_ITSELF = true;');
const b = await browser({ restless: true });
const check = checker();
const KEYS = ['height', 'panels', 'topShape', 'bottom'];

async function open(opt = {}) {
  const ctx = opt.ctx || await b.newContext({ viewport: opt.size || { width: 1440, height: 900 }, colorScheme: opt.dark ? 'dark' : 'light', reducedMotion: opt.reduce ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  if (!opt.ships) await p.route(u => u.href.startsWith(srv.url.split('?')[0]), r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  const load = async () => {
    await p.goto(srv.url, { waitUntil: 'load' });
    if (!opt.free) { await p.mouse.move(720, 5); await p.mouse.down(); }
    await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
    if (opt.early) await opt.early(p);
    await waitRows(p);
    await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  };
  if (opt.ctx) await p.clock.resume(); else await p.clock.install();
  if (opt.stored) await ctx.addInitScript(v => { if (!localStorage.getItem('se310-truss-restless')) localStorage.setItem('se310-truss-restless', v); }, opt.stored);
  await load(); if (opt.again) { await p.mouse.up(); await load(); }
  await p.clock.pauseAt(await p.evaluate(() => Date.now()) + 20000);   // past the page's own first timers (the history's 15 s)
  if (!opt.free) { await p.mouse.up(); await p.clock.runFor(20); }   // and let that press end: the page's zero timers wait for the clock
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
const badge = p => p.evaluate(() => { const e = document.getElementById('stateBadge'), k = document.getElementById('myBridge'); return { shown: !!e.getClientRects().length, key: !!k.getClientRects().length, text: e.innerText.replace(/\s+/g, ' ').trim() }; });
const note = p => p.evaluate(() => { const e = document.getElementById('restlessNote'); return { on: e.classList.contains('on'), text: e.firstChild.textContent, said: e.lastChild.textContent.trim() }; });
const stained = p => p.evaluate(() => [...document.querySelectorAll('#draw .restless-stain')].map(g => g.dataset.var).join());
const kept = p => p.evaluate(() => localStorage.getItem('se310-truss-restless'));
const toast = p => p.evaluate(() => { const t = document.querySelector('.te-toast'); return t && !t.hidden ? t.textContent : ''; });
const logs = p => p.evaluate(() => { let n = 0; for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage[k]); if (Array.isArray(v) && v[0] && v[0].bridge) n = v.length; } catch (e) {} } return n; });
const tagBox = (p, k) => p.evaluate(k => { const r = document.querySelector(`#draw .dimlab[data-var="${k}"] rect`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k);

try {
  // ---- (00) the page as it ships, until beta.4
  {
    check('the source has the BY_ITSELF constant once, and it is false', SHIPS.split(WAS).length === 2);
    const p = await open({ ships: true, free: true }), a = await ins(p), d = await drawn(p);
    await p.clock.runFor(30000);
    check('as it ships: a first visit left alone for 30 s, nothing changes or moves', !diff(a, await ins(p)).length && d === await drawn(p));
    check('... with no badge, and nothing stored', !(await badge(p)).shown && await kept(p) === null, String(await kept(p)));
    check('... and the switch in ☰ is off', await p.evaluate(() => document.getElementById('swRestless').checked === false));
    await p.evaluate(() => TrussRestless.turn(true));
    check('... turned on by hand it runs', (await badge(p)).shown && await start(p) && await kept(p) === '{"on":true}', String(await kept(p)));
    await close(p, 'as it ships');
    const q = await open({ ships: true, stored: '{"on":true}' });
    check('... and it still runs after a reload for someone who turned it on', !(await st(q)).stopped && await start(q));
    await close(q, 'as it ships, switched on');
  }

  // ---- (0) a new visitor, nothing touched
  {
    const p = await open({ free: true }); let moved = false; const seen = new Set();
    for (let i = 0; i < 200; i++) { await p.clock.runFor(100); moved = moved || (await off(p)).moved; if (moved) seen.add(JSON.stringify(await ins(p))); }
    check('a first visit left alone past 6 s: the bridge moves and changes by itself', moved && seen.size > 1, `${seen.size} shapes`);
    await p.click('#myBridge'); await p.clock.runFor(300); const a = await ins(p), d = await drawn(p);
    await p.clock.runFor(30000);
    check('... and one press on its key stops it', (await st(p)).stopped && !diff(a, await ins(p)).length && d === await drawn(p));
    await close(p, 'first visit');
  }

  // ---- (1) stopped before, and not a new user
  {
    const p = await open({ stored: '{"stopped":true}' }), a = await ins(p), d = await drawn(p);
    await p.clock.runFor(30000);
    check('stopped before: nothing changes or moves in 30 s, and there is no badge', (await st(p)).stopped && !diff(a, await ins(p)).length && d === await drawn(p) && !(await badge(p)).shown);
    await close(p, 'stopped');
    for (const bad of ['{"stopped":"yes","on":"yes"}', '[1', '7']) {
      const r = await open({ stored: bad }); check(`a stored value that makes no sense (${bad}) counts as none`, !(await st(r)).stopped); await close(r, 'bad value');
    }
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
  // a chord never goes flat under the person: that would hide the box they are in, and focus with it (WCAG 2.4.3, QA on #810)
  for (const [key, box, row] of [['topShape', 'topEnd', 'topEndRow'], ['bottom', 'curve', 'curveRow']]) {
    const p = await open(); await dice(p, key); await start(p); await p.clock.runFor(4000);
    const z = await ins(p); check(`${key}: the bridge's own change shows the ${box} box`, z[key] !== 'flat' && await p.evaluate(r => !document.getElementById(r).hidden, row), z[key]);
    const v0 = await p.evaluate(k => +__dbg.S[k], box);
    // the dice still point at this chord whenever it is free, so without the rule it goes flat at the next moment
    for (const [what, sel] of [['number box, half typed', '#' + box], ['slider', `#${row} [role="slider"]`], ['sweep box', `#${row} input[type="checkbox"]`]]) {
      const got = await p.evaluate(sel => { const e = [...document.querySelectorAll(sel)].find(q => q.getClientRects().length); if (!e) return false; e.focus(); if (e.type === 'number') e.select(); return document.activeElement === e; }, sel);
      if (/half/.test(what)) await p.keyboard.type('3');
      const a = await ins(p); let y = a, others = false, stays = true;
      for (let i = 0; i < 26; i++) { await p.clock.runFor(1000); y = await ins(p); others = others || diff(a, y).length > 0; stays = stays && y[key] === z[key]; }
      check(`${key}, focus in its ${what}: it stays, with focus, while other inputs change`, got && stays && others && await p.evaluate(sel => document.activeElement.matches(sel), sel), JSON.stringify(y));
      if (/half/.test(what)) {
        check('... the 3 is still in the box and nothing was stored or counted', await p.evaluate(k => document.getElementById(k).value === '3', box) && await p.evaluate(k => +__dbg.S[k], box) === v0 && (await st(p)).inputs === 0);
        await p.evaluate(([k, v]) => { document.getElementById(k).value = v; }, [box, v0]);
      }
    }
    await p.evaluate(() => document.activeElement.blur()); let flat = false;
    for (let i = 0; i < 30 && !flat; i++) { await p.clock.runFor(1000); flat = (await ins(p))[key] === 'flat'; }
    check(`${key}: focus gone, it may go flat again`, flat);
    await close(p, `${box} box`);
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
    check('... and that is stored', await kept(p) === '{"stopped":true}', await kept(p));
    await p.evaluate(() => { localStorage.removeItem('se310-truss-restless'); TrussRestless.begin(); });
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
  // ---- (7) the badge, the note, the brown tag, the switch
  {
    const p = await open(); await dice(p, 'height');
    let g = await badge(p); check('the badge names it and holds its key', g.shown && g.key && g.text === 'Restless bridge That’s my bridge ✓', JSON.stringify(g));
    check('... under the results card, clear of every window and of the bar', await p.evaluate(() => {
      const r = document.getElementById('stateBadge').getBoundingClientRect(), hit = q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top;
      return r.top >= document.getElementById('resCard').getBoundingClientRect().bottom && ![...document.querySelectorAll('#stage .s-pan, #stage .tabE, #shellNav')].some(e => e.getClientRects().length && hit(e.getBoundingClientRect()));
    }));
    const h0 = (await ins(p)).height; await start(p); await p.clock.runFor(1500);
    check('no note and no brown tag before the change', !(await note(p)).on && await stained(p) === '');
    await p.clock.runFor(600); const h1 = (await ins(p)).height; let n = await note(p);
    check('the change: a note by its tag, in words and for a screen reader', n.on && n.text === (h1 > h0 ? 'ooh, taller!' : 'a bit lower…') && n.said === `The restless bridge changed the height to ${h1} mm. To stop this, press That’s my bridge.`, JSON.stringify(n));
    check('... and its ✎ tag is brown, that one only', await stained(p) === 'height');
    check('... the note is on screen and covers no window, control or tag', await p.evaluate(() => {
      const r = document.getElementById('restlessNote').getBoundingClientRect(), hit = q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top;
      return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && ![...document.querySelectorAll('#stage .s-pan, #stage button, #draw .dimlab')].some(e => e.getClientRects().length && hit(e.getBoundingClientRect()));
    }));
    await p.clock.runFor(4200); n = await note(p);
    check('the note goes 3 s after the moment; the tag stays brown, also after a redraw', !n.on && n.text === '' && n.said === '' && await p.evaluate(() => { TrussApp.redraw(); return true; }) && await stained(p) === 'height');
    await p.evaluate(() => { const e = document.getElementById('panels'); e.focus(); e.select(); }); await p.keyboard.type('5'); await p.keyboard.press('Enter');
    check('... until the person’s first input', await stained(p) === '' && !(await st(p)).stopped);
    const l0 = await logs(p), a = await ins(p);
    await p.focus('#myBridge'); await p.keyboard.press('Enter'); await p.clock.runFor(300); g = await badge(p);
    check('That’s my bridge, by keyboard: stopped, ✓ LOADED, the bridge as it was', (await st(p)).stopped && g.shown && !g.key && g.text === '✓ LOADED' && !diff(a, await ins(p)).length, JSON.stringify(g));
    check('... focus goes to the results card, not the page body', await p.evaluate(() => document.activeElement.id) === 'resCard');
    const top = await p.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage[k]); if (Array.isArray(v) && v[0] && v[0].bridge) return [v[0].why, +v[0].bridge.height, +v[0].bridge.panels]; } catch (e) {} } return null; });
    check('... it is the first entry in the history', await logs(p) === l0 + 1 && top[0] === 'That’s my bridge' && top[1] === a.height && top[2] === a.panels, JSON.stringify(top));
    check('... and the stop is stored', await kept(p) === '{"stopped":true}');
    // the switch in ☰
    const flip = async () => { await p.click('#dockBtn'); await p.focus('#swRestless'); await p.keyboard.press('Space'); await p.keyboard.press('Escape'); await p.clock.runFor(100); };
    check('☰ has the switch, off now', await p.evaluate(() => { const e = document.getElementById('swRestless'); return e.closest('#dockMenu') && !e.checked && e.closest('label').textContent.trim() === 'Restless bridge'; }));
    await flip(); let s = await st(p);
    check('on by keyboard: it runs again, still never on an input of theirs', !s.stopped && s.own.join() === 'panels' && s.inputs === 0 && await kept(p) === '{"on":true}' && (await badge(p)).key, JSON.stringify(s));
    check('... a moment comes', await start(p));
    await flip(); s = await st(p); const c = await ins(p); await p.clock.runFor(20000);
    check('off again: over, stored, no badge, nothing changes', s.stopped && s.key === null && await kept(p) === '{"stopped":true}' && !(await badge(p)).shown && !diff(c, await ins(p)).length && await fresh(p));
    await flip(); await p.mouse.move(720, 5); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.TrussRestless && TrussRestless.state);
    check('switched on by hand, it is still on after a reload', !(await st(p)).stopped);
    await p.evaluate(() => TrussRestless.turn(false)); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.TrussRestless && TrussRestless.state);
    check('... and a stop is still a stop after a reload', (await st(p)).stopped && !(await badge(p)).shown);
    await close(p, 'badge');
  }
  // ---- (7b) the badge never covers a result (UI-D7, UI-A13; the UI Designer's MUST on #810), and the drawing doesn't re-fit when it changes or goes
  // (#701: the results card is under the bar, and the badge lower with it, at 880 px; at 1024 px it keeps the top row)
  for (const [w, h, up] of [[880, 768, false], [880, 680, false], [1024, 768, true], [1024, 900, true], [1280, 720, true]]) {
    const p = await open({ size: { width: w, height: h } }), tag = `${w} x ${h}`; await p.clock.runFor(1000);
    const look = () => p.evaluate(() => {
      const box = e => e.getBoundingClientRect(), e = document.getElementById('stateBadge'), q = box(e), d = document.getElementById('draw');
      const over = [...d.querySelectorAll('[data-callout] rect, [data-keep="legend"], [data-keep="books"]')].map(box).filter(r => q.width && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top).length;
      return { shown: q.width > 0, over, up: !!d.querySelector('[data-callout="fits"][data-moved]'), fit: d.dataset.homeFit, view: d.getAttribute('viewBox') };
    });
    const a = await look();
    check(`${tag}: the badge covers no result callout, legend or book`, a.shown && a.over === 0, JSON.stringify(a));
    check(`${tag}: 'fits' ${up ? 'keeps its place at the top right' : 'stays in the floor row'}`, a.up === up);
    await p.click('#myBridge'); await p.clock.runFor(1000); await p.evaluate(() => TrussApp.redraw()); const z = await look();
    check(`${tag}: nor does '✓ LOADED', and the drawing hasn't re-fitted`, (await badge(p)).text === '✓ LOADED' && z.over === 0 && z.up === a.up && z.fit === a.fit && z.view === a.view, JSON.stringify(z));
    for (const v of [true, false]) { await p.evaluate(v => { const s = document.getElementById('swRestless'); s.checked = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.clock.runFor(500); }   // on again, and off
    await p.evaluate(() => TrussApp.redraw()); const g = await look();
    check(`${tag}: nor when the badge has gone`, !g.shown && g.up === a.up && g.fit === a.fit && g.view === a.view, JSON.stringify(g));
    await close(p, tag);
  }
  {
    const p = await open({ size: { width: 1024, height: 768 }, stored: '{"stopped":true}' }); await p.clock.runFor(1000);
    check('1024 x 768, no badge on this visit: \'fits\' is at the top right, as before', await p.evaluate(() => !!document.querySelector('#draw [data-callout="fits"][data-moved]')));
    await close(p, 'no badge');
  }
  // ---- (7c) BPD-104 (#1120, UI-D7, UI-M4): where the card has its own row, the badge hangs lower, and Home makes way for it: the books and the callouts
  // stay clear of the badge's room, by a slide or a slightly smaller fit, and nothing lands on the small view's default box. Down to 600 px
  const spot = p => p.evaluate(() => {
    const d = document.getElementById('draw'), room = __shell.badgeHome, pip = __shell.pipDefault, bar = document.getElementById('shellNav').getBoundingClientRect(), card = document.getElementById('resCard').getBoundingClientRect();
    const hit = (o, sel, g) => [...d.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); return o && r.left - g < o.r && r.right + g > o.l && r.top - g < o.b && r.bottom + g > o.t; }).map(e => e.dataset.keep);
    const x = [...d.querySelectorAll('circle[data-n]')].map(e => e.getBoundingClientRect().left);
    return { view: d.getAttribute('viewBox'), gap: Math.round(card.top - bar.bottom), room: !!room, onBadge: hit(room, '[data-keep="books"], [data-keep="callout"]', 0), onPip: hit(pip, '[data-keep]', 0), wide: Math.round(Math.max(...x) - Math.min(...x)) };
  });
  for (const [w, h] of [[880, 680], [800, 680], [740, 560], [600, 600]]) {
    const p = await open({ size: { width: w, height: h } }), tag = `#1120 ${w} x ${h}`; await p.clock.runFor(1000); const a = await spot(p);
    check(`${tag}: the card stands 14 px under the bar, and the badge's room is clear of the books and the callouts`, a.gap === 14 && a.room && !a.onBadge.length, JSON.stringify(a));
    check(`${tag}: nothing went onto the small view's default box, and the bridge is 150 px wide or more`, !a.onPip.length && a.wide >= 150, JSON.stringify(a));
    await p.click('#myBridge'); await p.clock.runFor(1000);   // on again and off, as in (7b): then no badge is left
    for (const v of [true, false]) { await p.evaluate(v => { const s = document.getElementById('swRestless'); s.checked = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.clock.runFor(500); }
    await p.evaluate(() => TrussApp.redraw()); const z = await spot(p);
    check(`${tag}: the badge going away moves nothing`, !(await badge(p)).shown && z.view === a.view, `${a.view} → ${z.view}`);
    await close(p, tag);
  }
  {
    const p = await open({ size: { width: 880, height: 680 }, stored: '{"stopped":true}' }), tag = '#1120 turned on by hand'; await p.clock.runFor(1000); const a = await spot(p);
    await p.evaluate(() => { const s = document.getElementById('swRestless'); s.checked = true; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.clock.runFor(500); await p.evaluate(() => TrussApp.redraw()); const z = await spot(p);
    check(`${tag}: the badge coming doesn't move the drawing`, !a.room && z.room && (await badge(p)).shown && z.view === a.view, `${a.view} → ${z.view}`);
    await p.focus('#drawWrap'); await p.keyboard.press('Home'); await p.clock.runFor(100); const k = await spot(p);
    check(`${tag}: ... and the next Home makes way for it`, k.view !== a.view && !k.onBadge.length && !k.onPip.length, JSON.stringify(k));
    await p.keyboard.press('+'); await p.clock.runFor(100); const u = (await spot(p)).view; await p.evaluate(() => TrussApp.redraw());
    check(`${tag}: a zoomed view stays as it is at a redraw`, u !== k.view && (await spot(p)).view === u, u);
    await close(p, tag);
  }

  // ---- (8) the small view in Analysis
  {
    const p = await open(), a = await ins(p);
    const pic = () => p.evaluate(() => { const m = document.querySelectorAll('#pipDraw .mem'), n = __dbg.tr.nodes; if (!m.length) return null; const k = document.getElementById('pipDraw').getScreenCTM().a; let d = 0; m.forEach(l => { const e = __dbg.tr.elems[+l.dataset.k]; d = Math.max(d, Math.abs(+l.getAttribute('x1') - n[e.i][0]), Math.abs(+l.getAttribute('x2') - n[e.j][0])); }); return { px: d * k, k }; });
    await p.evaluate(() => document.querySelector('[data-sw="a:2"]').click()); await p.clock.runFor(6000);
    const v = await p.evaluate(() => __dbg.sweepVersion); check('Analysis: no badge there', !(await badge(p)).shown);
    check('Analysis: a moment starts', await start(p) && (await pic()) !== null);
    let most = 0, k = 1; for (let i = 0; i < 12; i++) { await p.clock.runFor(100); const q = await pic(); most = Math.max(most, q.px); k = q.k; if (i === 6) await p.evaluate(() => __shell.layout()); }
    check('... the small bridge wiggles, less than the big one', most > .05 && most < 14 * Math.min(1, k / 2.7), `${most.toFixed(2)} px at ${k.toFixed(2)} px per mm`);
    await p.evaluate(() => TrussApp.hooks.renderKey()); await p.clock.runFor(60);
    check('... and goes on after it is drawn again', (await pic()).px > .01);
    await p.clock.runFor(1200); const z = await pic();
    check('... it ends exactly at rest; no input, note, brown tag or sweep result changed', z.px < 1e-9 && !diff(a, await ins(p)).length && !(await note(p)).on && await stained(p) === '' && v === await p.evaluate(() => __dbg.sweepVersion), JSON.stringify(z));
    await p.evaluate(() => __shell.setState('pip', 'T')); await p.clock.runFor(15000);
    check('the small view folded: no moment', (await st(p)).key === null);
    await close(p, 'small view');
  }
  {
    const p = await open({ reduce: true }), a = await ins(p); await dice(p, 'height'); let moved = false;
    for (let i = 0; i < 70; i++) { await p.clock.runFor(100); moved = moved || (await off(p)).moved || (await off(p)).sideways > 0; }
    check('reduced motion: the change comes in one step and nothing moves', !moved && diff(a, await ins(p)).join() === 'height' && await fresh(p));
    check('... with its note', (await note(p)).on);
    await close(p, 'reduced');
  }
  // ---- (10) its own changes and the sweep (UI-M3; the top chord isn't swept on a first visit, so its change is one the sweep depends on)
  const sweep = p => p.evaluate(() => ({ out: [...document.querySelectorAll('.staleMsg')].some(e => !e.hidden), stripe: document.getElementById('win-sweep').classList.contains('stale'), run: __dbg.live.kind, v: __dbg.sweepVersion }));
  const view = async (p, sw) => { await p.evaluate(sw => document.querySelector(`[data-sw="${sw}"]`).click(), sw); await p.clock.runFor(50); };
  const ends = async p => { let ok = true; for (let i = 0; i < 900; i++) { const s = await sweep(p); ok = ok && !s.out && !s.stripe; if (s.run === 'none') break; await p.clock.runFor(200); } await p.clock.runFor(500); return ok; };
  const moment = async (p, key) => { await dice(p, key); const a = await ins(p); if (!await start(p)) return false; await p.clock.runFor(4000); return diff(a, await ins(p)).join() === key; };
  const typed = async (p, id, v) => { await p.evaluate(id => { const e = document.getElementById(id); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.focus(); e.select(); }, id); await p.keyboard.type(String(v)); await p.keyboard.press('Enter'); await p.evaluate(() => document.activeElement.blur()); await p.clock.runFor(100); };
  {
    const p = await open();
    for (const n of ['first', 'second']) {
      check(`${n} trip: the bridge changes its top chord by itself`, await moment(p, 'topShape'));
      let s = await sweep(p); const v = s.v;
      check('... on Truss the sweep bar has no stripe and nothing says out of date', !s.out && !s.stripe && s.run === 'none', JSON.stringify(s));
      await view(p, 'a:2'); s = await sweep(p);
      check('... opening Analysis runs the sweep again by itself', s.run === 'sweep' && !s.out && !s.stripe && !(await st(p)).stopped, JSON.stringify(s));
      check('... never out of date while it runs, and then it holds the new bridge', await ends(p) && (s = await sweep(p)).v > v && !s.out, JSON.stringify(s));
      await view(p, 't:2'); await view(p, 'a:2'); const z = await sweep(p);
      check('... with nothing changed since, opening it again runs nothing', z.run === 'none' && z.v === s.v, JSON.stringify(z));
      await view(p, 't:2');
    }
    check('it changes the top chord once more, and is stopped with its key', await moment(p, 'topShape')); await p.click('#myBridge'); await p.clock.runFor(300);
    check('... after the stop too, only its own changes: no stripe', !(await sweep(p)).stripe);
    await typed(p, 'panels', 5); let s = await sweep(p);
    check('... then the person sets the panels, which the sweep covers: out of date, as always', s.out && s.stripe, JSON.stringify(s));
    await view(p, 'a:2'); await p.clock.runFor(2000); s = await sweep(p);
    check('... and Analysis runs nothing by itself', s.run === 'none' && s.out, JSON.stringify(s));
    await close(p, 'own changes');
  }
  {
    const p = await open(); await typed(p, 'panels', 5);
    check('the person has set an input first; the bridge then changes its top chord', !(await sweep(p)).out && await moment(p, 'topShape'));
    const s = await sweep(p); check('... out of date on Truss, as always', s.out && s.stripe, JSON.stringify(s));
    await view(p, 'a:2'); await p.clock.runFor(2000); const z = await sweep(p);
    check('... and in Analysis, where nothing runs by itself', z.out && z.run === 'none' && z.v === s.v, JSON.stringify(z));
    await close(p, 'their input first');
  }
  for (const write of [false, true]) {   // Black Hat on #855: the person's re-check was run over, without a question
    const p = await open(), how = write ? 're-checked with FS 4, written to Inputs' : 're-checked with FS 4, not written to Inputs';
    const fs = () => p.evaluate(() => __dbg.ctx ? __dbg.ctx.FS : null);
    await view(p, 'a:2'); await p.clock.runFor(500);
    await p.evaluate(w => { document.getElementById('rcFS').value = 4; document.getElementById('rcInputs').checked = w; document.getElementById('rcGo').click(); }, write); await p.clock.runFor(100);
    const a = await sweep(p); check(`${how}: not out of date`, !a.out && a.run === 'none' && await fs() === 4, JSON.stringify(a));
    await view(p, 't:2'); check('... the bridge then changes its top chord by itself', await moment(p, 'topShape'));
    await view(p, 'a:2'); await p.clock.runFor(2000);
    if (write) check('... Analysis runs the sweep again, with their FS', await ends(p) && (await sweep(p)).v > a.v && await fs() === 4, JSON.stringify([await sweep(p), await fs()]));
    else { const z = await sweep(p); check('... Analysis runs nothing by itself, keeps their numbers and says out of date', z.out && z.run === 'none' && z.v === a.v && await fs() === 4, JSON.stringify([z, await fs()])); }
    await close(p, how);
  }

  // ---- (11) two windows of one browser, side by side: the one left alone never saves its own bridge over the other's work
  {
    const saved = q => q.evaluate(() => +JSON.parse(localStorage.getItem('se310-truss-v5')).height);
    const p = await open(), q = await open({ ctx: p.context(), free: true });
    await q.evaluate(() => TrussRestless.turn(true)); await p.evaluate(() => TrussRestless.turn(true));
    check('two windows: the bridge is restless in both', !(await st(p)).stopped && !(await st(q)).stopped);
    await typed(q, 'height', 77);
    check('... a height set in one stops the bridge in the other', (await st(p)).stopped && !(await badge(p)).shown && !(await st(q)).stopped);
    check('... in that window only: the switch stays on in this browser', await kept(p) === '{"on":true}', String(await kept(p)));
    await q.evaluate(() => TrussRestless.turn(false)); const a = await ins(p); await p.clock.runFor(30000);
    check('... 30 s later the saved bridge is still theirs, and the other window has changed nothing', await saved(q) === 77 && !diff(a, await ins(p)).length, String(await saved(q)));
    await q.close(); await close(p, 'two windows');
  }

  // ---- (12) the first picture keeps its size when the starter sweep ends: the results card keeps its row, the top one or, at 880 px, the one under the bar (#701)
  for (const [width, height] of [[880, 768], [1024, 768], [1024, 680], [1366, 768]]) {
    const look = p => p.evaluate(() => ({ s: JSON.parse(document.getElementById('draw').dataset.homeFit).s, card: Math.round(document.getElementById('resCard').getBoundingClientRect().top), run: __dbg.live.kind }));
    let a = null; const p = await open({ size: { width, height }, early: async p => { await p.waitForTimeout(400); a = await look(p); a.rows = await p.evaluate(() => __dbg.rows.length); } });
    await p.clock.runFor(100); const z = await look(p);
    check(`${width} x ${height}: the bridge is as big before the starter sweep has ended as after it`, a.rows === 0 && Math.abs(a.s - z.s) < .001 && z.card === a.card && (z.card > 20) === (width < 1000), JSON.stringify([a, z]));
    await close(p, `${width} x ${height}`);
  }

  // ---- (13) the note keeps clear of the result callouts
  for (const [width, height] of [[1024, 600], [390, 844], [1440, 900]]) {
    const p = await open({ size: { width, height } }); let first = '';
    for (const key of KEYS) {
      await dice(p, key); await start(p); await p.clock.runFor(2100); const n = await note(p); first = first || n.said;
      const over = await p.evaluate(() => { const r = document.getElementById('restlessNote').getBoundingClientRect(); return [...document.querySelectorAll('#draw [data-callout] rect')].map(e => e.getBoundingClientRect()).filter(q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top).length; });
      check(`${width} x ${height}, ${key}: the note covers no result callout`, n.on && over === 0, `${n.text}, over ${over}`);
      if (key !== KEYS[0]) check('... only the first note says how to stop it', /To stop this/.test(first) && !/To stop this/.test(n.said), n.said);
      await p.clock.runFor(4000);
    }
    await close(p, `${width} x ${height}, notes`);
  }
} catch (e) { check('the suite ran to its end', false, e.stack); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} checks passed`);
process.exit(bad.length ? 1 : 0);
