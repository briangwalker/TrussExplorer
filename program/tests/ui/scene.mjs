// UIE-27 (#143, TE-B-2073; UI-M5, UI-M6, ART-M1): the Truss <-> Analysis transition, step 1: the layer, the clock, the skip and the plain fade.
// (1) As it ships nothing plays until the switch in ☰ is on; the switch is reached by keyboard and lasts over a reload.
// (2) Both directions, two sizes, with and without reduced motion: one layer, under the small view, over the picture; it holds until the new
//     place is painted, fades in 150 ms and leaves no trace: the page is the same as with the switch off.
// (3) A click or a key in mid-scene ends it and does its own job. A resize, a theme change, a hidden page and the switch end it.
// (4) No scene from a swap, ←, a tab, 2D / 3D in the same place, or the place you are on. (5) Small view and sweep bar in every state; 3D; the
//     Inputs page; a list. (6) A page that is slow after the press holds the scene still. Never a page error.
// Time is Playwright's clock, stopped, so every step is exact. Run: python3 build.py && node tests/ui/scene.mjs
import { serve, browser, checker, waitRows } from './harness.mjs';
const srv = await serve(undefined, { shell: true }), b = await browser(), check = checker();
const SIZES = [[1440, 900], [1024, 600]];

async function open([width, height] = SIZES[0], { on = true, reduced = false, theme } = {}) {
  const ctx = await b.newContext({ viewport: { width, height }, reducedMotion: reduced ? 'reduce' : 'no-preference' }), p = await ctx.newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install(); await p.goto(srv.url, { waitUntil: 'load' }); await ready(p);
  if (theme) await p.evaluate(t => __shell.applyTheme(t), theme);
  // both first times of the small view are past (UI-H9), so it is at home in both places
  for (const g of ['analysis', 'truss']) { await p.evaluate(g => __shell.go(g), g); await p.clock.runFor(5000); }
  if (on) await p.evaluate(() => { const s = document.getElementById('swScenes'); if (!s.checked) s.click(); });
  await p.clock.runFor(1000);
  return p;
}
async function ready(p) {
  await p.waitForFunction(() => window.__dbg && __dbg.res && window.__shell, null, { timeout: 20000 });
  await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 1000));
}
const close = async (p, tag) => { check(`${tag}: no page errors`, !p.errs.length, p.errs.join(' | ')); await p.context().close(); };
const see = p => p.evaluate(() => {
  const L = [...document.querySelectorAll('.te-scene')], l = L[0], ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  return { n: L.length, op: l ? +l.style.opacity : null, pics: l ? [...l.children].map(e => e.tagName.toLowerCase()).join() : '', place: __shell.state.place, hidden: l ? l.getAttribute('aria-hidden') : null,
    ptr: l ? getComputedStyle(l).pointerEvents : null, stops: l ? l.querySelectorAll('button, a, input, [tabindex]').length : 0, twice: ids.filter((x, i) => ids.indexOf(x) !== i).length, focus: document.activeElement.dataset.go || document.activeElement.dataset.sw || document.activeElement.id || document.activeElement.tagName };
});
const press = (p, q) => p.evaluate(q => { const e = document.querySelector(q); e.focus(); e.click(); }, q);
const GO = { truss: '#shellNav [data-go="truss"], #shellNav [data-sw="t:2"]', analysis: '#shellNav [data-go="analysis"], #shellNav [data-sw="a:2"]' };
// run the clock frame by frame until the scene is gone; the opacities seen
async function play(p, max = 40) { const ops = []; for (let i = 0; i < max; i++) { const s = await see(p); if (!s.n) break; ops.push(s.op); await p.clock.runFor(16); } return ops; }
// what the person sees and what is kept, without the scene's own switch
const page = p => p.evaluate(() => { const st = document.getElementById('stage').cloneNode(true); st.querySelectorAll('.toast, .te-toast, #dockMenu').forEach(e => e.remove());
  const s = JSON.parse(localStorage.getItem('se310-truss-v5')); if (s && s.shell) { delete s.shell.scenes; delete s.shell.unlocks; delete s.shell.hist; } return st.innerHTML + JSON.stringify(s && s.shell); });

function differs(x, y) { let i = 0; while (i < x.length && x[i] === y[i]) i++; return x === y ? '' : `${x.slice(Math.max(0, i - 80), i + 60)} <> ${y.slice(Math.max(0, i - 20), i + 60)}`; }

try {
  { // (1)
    const p = await open(undefined, { on: false });
    const sw = () => p.evaluate(() => { const s = document.getElementById('swScenes'); return { on: s.checked, words: s.closest('label').textContent.trim(), kept: (JSON.parse(localStorage.getItem('se310-truss-v5')).shell || {}).scenes }; });
    let s = await sw(); check('(1) as it ships the switch is there, named, and off, and nothing is stored', !s.on && s.words === 'Scene transitions' && s.kept === undefined, JSON.stringify(s));
    await press(p, GO.analysis); check('(1) ... and no scene plays', (await see(p)).n === 0 && (await see(p)).place === 'analysis'); await p.clock.runFor(1000);
    await p.click('#dockBtn'); await p.clock.runFor(300);
    await p.evaluate(() => { const s = document.getElementById('swScenes'); for (let d = s.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; s.focus(); });
    check('(1) the switch takes focus', (await see(p)).focus === 'swScenes');
    await p.keyboard.press('Space'); s = await sw(); check('(1) Space turns it on, and it is stored', s.on && s.kept === true, JSON.stringify(s));
    await p.clock.resume(); await p.reload({ waitUntil: 'load' }); await ready(p); s = await sw(); check('(1) it is on after a reload', s.on && s.kept === true, JSON.stringify(s));
    await press(p, GO.truss); check('(1) ... and a scene plays', (await see(p)).n === 1);
    await p.evaluate(() => document.getElementById('swScenes').click()); check('(1) turned off in mid-scene, the scene ends', (await see(p)).n === 0); await p.clock.runFor(1000);
    await press(p, GO.analysis); check('(1) ... and none plays', (await see(p)).n === 0); s = await sw(); check('(1) off is stored too', s.kept === false);
    await p.clock.resume(); await p.evaluate(() => { const k = 'se310-truss-v5', s = JSON.parse(localStorage.getItem(k)); s.shell.scenes = 'yes'; window.addEventListener('pagehide', () => localStorage.setItem(k, JSON.stringify(s))); });
    await p.reload({ waitUntil: 'load' }); await ready(p); s = await sw(); check('(1) a stored value that is not yes or no counts as never used', !s.on, JSON.stringify(s));
    await close(p, '(1)');
  }
  for (const size of SIZES) for (const reduced of [false, true]) { // (2)
    const tag = `(2) ${size.join('x')}${reduced ? ' reduced motion' : ''}`, p = await open(size, { reduced, on: false }), off = {};
    // the same trips with the switch off first: the page they end on is what the scene must leave
    for (const to of ['analysis', 'truss', 'analysis', 'truss']) { await press(p, GO[to]); await p.clock.runFor(6000); off[to] = await page(p); }
    await p.evaluate(() => document.getElementById('swScenes').click()); await p.clock.runFor(1000);
    for (const to of ['analysis', 'truss']) {
      await press(p, GO[to]); const s = await see(p);
      check(`${tag} to ${to}: the place changes at once, with one layer on it`, s.place === to && s.n === 1, JSON.stringify(s));
      check(`${tag} to ${to}: the picture left is on it`, s.pics === (to === 'analysis' ? 'svg' : 'canvas'), s.pics);
      check(`${tag} to ${to}: no pointer, no focus, no words, no id twice`, s.ptr === 'none' && s.hidden === 'true' && !s.stops && !s.twice, JSON.stringify(s));
      check(`${tag} to ${to}: focus stays on the switch`, /^(truss|analysis|t:2|a:2)$/.test(s.focus), s.focus);
      const z = await p.evaluate(() => { const L = document.querySelector('.te-scene'), all = [...L.querySelectorAll('*'), L]; all.forEach(e => { e.style.pointerEvents = 'auto'; });
        const at = (x, y) => document.elementFromPoint(x, y), on = e => { const r = e.getBoundingClientRect(); return at(r.left + r.width / 2, r.top + r.height / 2); }, P = document.getElementById('win-pip'), W = document.getElementById('win-sweep');
        let mid = false; for (let x = 20; x < innerWidth && !mid; x += 40) for (let y = 80; y < innerHeight && !mid; y += 40) mid = L.contains(at(x, y));
        const r = { mid, pip: !P.getClientRects().length || P.contains(on(P)), sweep: !W.getClientRects().length || W.contains(on(W)) }; all.forEach(e => { e.style.pointerEvents = ''; }); return r; });
      check(`${tag} to ${to}: over the picture, under the small view and the windows`, z.mid && z.pip && z.sweep, JSON.stringify(z));
      const ops = await play(p), dn = ops.every((o, i) => !i || o <= ops[i - 1]), fade = ops.filter(o => o < 1).length;
      check(`${tag} to ${to}: it holds until the place is painted, then only fades, in about 150 ms`, ops[0] === 1 && dn && fade >= 8 && fade <= 10, ops.map(o => o.toFixed(2)).join(' '));
      await p.clock.runFor(6000); const now = await page(p);
      check(`${tag} to ${to}: nothing is left, and the page is as with the switch off`, (await see(p)).n === 0 && now === off[to], differs(now, off[to]));
    }
    await close(p, tag);
  }
  { // (2b) the picture lies on the one it copies: every member within half a px, also when the person has zoomed and moved the bridge
    const p = await open(), mems = q => p.evaluate(q => [...document.querySelectorAll(q + ' .mem')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), q);
    for (const zoomed of [false, true]) {
      if (zoomed) { await p.mouse.move(700, 400); await p.mouse.wheel(0, -300); await p.clock.runFor(1000); }
      const a = await mems('#draw'); await press(p, GO.analysis); const c = await mems('.te-scene');
      check(`(2b) the bridge doesn't move when the scene starts${zoomed ? ', zoomed in' : ''}`, a.length > 5 && a.length === c.length && a.every((r, i) => r.every((v, k) => Math.abs(v - c[i][k]) <= .5)), JSON.stringify([a[0], c[0]]));
      await p.clock.runFor(2000); await press(p, GO.truss); await p.clock.runFor(2000);
    }
    await close(p, '(2b)');
  }
  { // (3)
    const p = await open(), mid = async to => { await p.evaluate(g => __shell.go(g), to === 'truss' ? 'analysis' : 'truss'); await p.clock.runFor(1500); await press(p, GO[to]); await p.clock.runFor(80); return (await see(p)).n === 1; };
    let ok = await mid('analysis'); await p.click('#trackTabs [data-t="hist"]'); let s = await see(p);
    check('(3) a click in mid-scene ends it and does its own job', ok && !s.n && await p.evaluate(() => __dbg.S.tab) === 'hist', JSON.stringify(s));
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="trade"]').click());
    ok = await mid('truss'); await p.keyboard.press('F6'); s = await see(p);
    check('(3) a key in mid-scene ends it and does its own job', ok && !s.n && !/^(truss|t:2)$/.test(s.focus), JSON.stringify(s));
    ok = await mid('analysis'); await p.click(GO.truss); s = await see(p);
    check('(3) the other switch in mid-scene ends the first scene and starts its own', ok && s.n === 1 && s.op === 1 && s.place === 'truss' && s.pics === 'canvas', JSON.stringify(s));
    ok = await mid('truss'); await p.setViewportSize({ width: 1300, height: 860 }); await p.waitForFunction(() => !document.querySelector('.te-scene'), null, { timeout: 5000 }).catch(() => {});
    check('(3) a resize ends it', ok && !(await see(p)).n);
    ok = await mid('truss'); await p.evaluate(() => __shell.applyTheme('wireframe')); check('(3) a theme change ends it', ok && !(await see(p)).n);
    ok = await mid('truss'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); check('(3) a page that is hidden ends it', ok && !(await see(p)).n);
    ok = await mid('truss'); await p.evaluate(() => __shell.go('analysis')); check('(3) any other move ends it', ok && !(await see(p)).n);
    await close(p, '(3)');
  }
  { // (4)
    const p = await open(), none = async (name, fn) => { await p.evaluate(fn); const s = await see(p); check(`(4) no scene: ${name}`, !s.n, JSON.stringify(s)); await p.clock.runFor(1500); return s.place; };
    check('(4) the swap in Truss did swap', await none('the small view’s picture', () => document.querySelector('#win-pip [role="button"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))) === 'analysis');
    check('(4) the swap in Analysis did swap', await none('the small view’s ⛶', () => document.querySelector('.te-pip-full').click()) === 'truss');
    check('(4) ← did go back', await none('←', () => document.getElementById('navBack').click()) === 'analysis');
    await none('a tab in Analysis', () => document.querySelector('#trackTabs [data-t="curve"]').click());
    await none('3D in the same place', () => document.querySelector('[data-sw="a:3"]').click());
    await none('2D in the same place', () => document.querySelector('[data-sw="a:2"]').click());
    await none('the place you are on', () => document.querySelector('[data-go="analysis"]').click());
    await close(p, '(4)');
  }
  { // (5)
    const p = await open(), both = async name => { for (const to of ['analysis', 'truss']) { await press(p, GO[to]); const s = await see(p), ops = await play(p); check(`(5) ${name}, to ${to}: it plays and ends`, s.n === 1 && s.place === to && ops.length > 3 && !(await see(p)).n, JSON.stringify([s, ops.length])); await p.clock.runFor(1500); } };
    for (const k of ['pip', 'sweep']) for (const st of ['I', 'T', 'W']) { await p.evaluate(([k, st]) => ['analysis', 'truss'].forEach(g => { __shell.go(g); __shell.setState(k, st); }), [k, st]); await p.clock.runFor(1500); await both(`${k} ${st}`); }
    for (const t of ['blueprint', 'wireframe']) { await p.evaluate(t => __shell.applyTheme(t), t); await p.clock.runFor(1000); await both(t); }
    await press(p, '[data-sw="a:3"]'); let s = await see(p); check('(5) straight to Analysis 3D plays', s.n === 1 && s.pics === 'svg', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await press(p, '[data-sw="t:3"]'); s = await see(p); check('(5) straight to Truss 3D plays, with the 3D chart on it', s.n === 1 && s.pics === 'canvas', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await press(p, GO.analysis); s = await see(p); check('(5) from Truss 3D the 3D bridge is on it', s.n === 1 && s.pics === 'canvas', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="hist"]').click()); await p.clock.runFor(1500);
    await press(p, GO.truss); s = await see(p); check('(5) from a list there is no picture, only the page', s.n === 1 && s.pics === '', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await p.evaluate(() => { const k = document.querySelector('.te-pip-pick'); k.value = 'inputs'; k.dispatchEvent(new Event('change', { bubbles: true })); }); await p.clock.runFor(100);
    await p.evaluate(() => document.querySelector('#win-pip [role="button"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await p.clock.runFor(1500);
    const over = await p.evaluate(() => __shell.inputsPage); await press(p, GO.analysis); s = await see(p);
    check('(5) from the Inputs page, which covers the bridge, there is no picture of the bridge', over && s.n === 1 && s.pics === '' && s.place === 'analysis', JSON.stringify([over, s]));
    await close(p, '(5)');
  }
  { // (6) the page busy for 400 ms, three frames after the press: the fade still shows its steps
    const p = await open(); await press(p, GO.analysis);
    await p.clock.runFor(48); const a = await see(p); await p.clock.fastForward(400); const c = await see(p), ops = await play(p);
    check('(6) a long frame holds the scene still, it does not skip it', c.n === 1 && a.op - c.op <= .4 && ops.length >= 4, JSON.stringify([a.op, c.op, ops.length]));
    await press(p, GO.truss); await p.clock.runFor(16); await p.clock.fastForward(4000); await p.clock.runFor(32); check('(6) a scene is never on for more than about 3 s', !(await see(p)).n);
    await close(p, '(6)');
  }
} catch (e) { check('the suite ran to its end', false, e.stack); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} scene checks passed`);
process.exit(bad ? 1 : 0);
