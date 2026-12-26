// UIE-27 (#143, TE-B-2073; UI-M5, UI-M6, ART-M1): the Truss <-> Analysis transition. Step 1: the layer, the clock, the skip and the plain fade.
// Steps 2 and 3: the full scene, both ways, in the three Notebook + Calculator looks.
// (1) As it ships nothing plays until the switch in ☰ is on; the switch is reached by keyboard and lasts over a reload.
// (2) Both directions, two sizes, with and without reduced motion: one layer, under the small view, over the picture; it holds until the new
//     place is painted, fades in 150 ms and leaves no trace: the page is the same as with the switch off.
// (3) A click or a key in mid-scene ends it and does its own job. A resize, a theme change, a hidden page and the switch end it.
// (4) No scene from a swap, ←, a tab, 2D / 3D in the same place, or the place you are on. (5) Small view and sweep bar in every state; 3D; the
//     Inputs page; a list. (6) A page that is slow after the press holds the scene still; with slow frames the full scene still reaches its own end, and with slower
//     ones the 3 s limit ends it. Never a page error.
// (7) The full scene: every part is where TrussSceneMotion.frame() says, the new windows wait unseen and still take a press, and it gives way to
//     the real page. The windows that leave fade as an exact copy over the first 160 ms, both ways. Every other theme and reduced motion get the plain fade.
// (8) The way back: every part is where frame() says, the sheet ends as the real page, the lines ink themselves, 3D arrives whole, a closed small
//     view starts from its home, and a message never lands on the sweep bar. (9) On Truss the charts are left undrawn, and what changed there is
//     drawn before Analysis is painted again (TE-B-2108).
// (10) UIE-29 (TE-B-2144): with only the small view's tab on screen the slip shrinks into the tab, and grows out of it from the very first picture;
//     Truss 3D's value tags and Look from leave and come in with the windows; a fault in the set-up leaves nothing on the page.
// (11) UIE-30 (TE-B-2149): on the way back the view control and the ⓘ come in with the windows, in 2D and 3D, once each.
// (12) UIE-31 (TE-B-2153): on the way back to Truss 2D the bridge on the slip goes to 30 % over the lift and stays there until the pen starts; the paper,
//     its shadow and the ghosts don't, and neither do the way to Analysis and Truss 3D.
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
  await p.clock.runFor(1000); await still(p);
  return p;
}
// CSS transitions (the small view's slide to its corner) run on the browser's own time, not on Playwright's clock: on a slow machine one can
// still be under way when the clock is long past it. End them, so that a picture of the page is a picture of the page at rest.
const still = p => p.evaluate(() => { for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish(); });
async function ready(p) {
  await p.waitForFunction(() => window.__dbg && __dbg.res && window.__shell, null, { timeout: 20000 });
  await waitRows(p); await p.waitForFunction(() => __dbg.live.kind === 'none', null, { timeout: 60000 });
  await p.clock.pauseAt(new Date(await p.evaluate(() => Date.now()) + 1000));
}
const close = async (p, tag) => { check(`${tag}: no page errors`, !p.errs.length, p.errs.join(' | ')); await p.context().close(); };
const see = p => p.evaluate(() => {
  const L = [...document.querySelectorAll('.te-scene')], l = L[0], ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  return { n: L.length, op: l ? +l.style.opacity : null, pics: l ? [...(l.querySelector('.te-scene-back') || l).children].map(e => e.tagName.toLowerCase()).join() : '', place: __shell.state.place, hidden: l ? l.getAttribute('aria-hidden') : null,
    ptr: l ? getComputedStyle(l).pointerEvents : null, stops: l && !l.inert ? l.querySelectorAll('button, a, input, [tabindex]').length : 0, full: !!(l && l.querySelector('.te-scene-screen, .te-scene-sheet')), twice: ids.filter((x, i) => ids.indexOf(x) !== i).length, focus: document.activeElement.dataset.go || document.activeElement.dataset.sw || document.activeElement.id || document.activeElement.tagName };
});
const press = (p, q) => p.evaluate(q => { const e = document.querySelector(q); e.focus(); e.click(); }, q);
const GO = { truss: '#shellNav [data-go="truss"], #shellNav [data-sw="t:2"]', analysis: '#shellNav [data-go="analysis"], #shellNav [data-sw="a:2"]' };
// run the clock frame by frame until the scene is gone; the opacities seen
async function play(p, max = 90) { const ops = []; for (let i = 0; i < max; i++) { const s = await see(p); if (!s.n) break; ops.push(s.op); await p.clock.runFor(16); } return ops; }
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
      check(`${tag} to ${to}: the picture left is on it`, s.pics === (to !== 'analysis' ? 'canvas' : reduced ? 'svg' : 'svg,div,section'), s.pics);
      check(`${tag} to ${to}: no pointer, no focus, no words, no id twice`, s.ptr === 'none' && s.hidden === 'true' && !s.stops && !s.twice, JSON.stringify(s));
      check(`${tag} to ${to}: focus stays on the switch`, /^(truss|analysis|t:2|a:2)$/.test(s.focus), s.focus);
      const z = await p.evaluate(() => { const L = document.querySelector('.te-scene'), all = [...L.querySelectorAll('*'), L]; L.inert = false; all.forEach(e => { e.style.pointerEvents = 'auto'; });
        const at = (x, y) => document.elementFromPoint(x, y), on = e => { const r = e.getBoundingClientRect(); return at(r.left + r.width / 2, r.top + r.height / 2); }, P = document.getElementById('win-pip'), W = document.getElementById('win-sweep');
        let mid = false; for (let x = 20; x < innerWidth && !mid; x += 40) for (let y = 80; y < innerHeight && !mid; y += 40) mid = L.contains(at(x, y));
        const r = { mid, pip: !P.getClientRects().length || P.contains(on(P)), sweep: !W.getClientRects().length || W.contains(on(W)) }; all.forEach(e => { e.style.pointerEvents = ''; }); L.inert = true; return r; });
      check(`${tag} to ${to}: over the picture, under the small view and the windows`, z.mid && z.pip && z.sweep, JSON.stringify(z));
      const ops = await play(p), dn = ops.every((o, i) => !i || o <= ops[i - 1]), fade = ops.filter(o => o < 1).length;
      const [a, z2] = !reduced ? [62, 69] : [10, 13];   // frames of 16 ms on the page: 1000 ms or 150 ms, and the first few
      const [f0, f1] = to === 'truss' && !reduced ? [2, 4] : [8, 10];   // the way back ends on the page's own picture, so only its last 50 ms fade
      check(`${tag} to ${to}: it holds until the place is painted, then plays and fades at its end`, ops[0] === 1 && dn && fade >= f0 && fade <= f1 && ops.length >= a && ops.length <= z2, ops.length + ': ' + ops.map(o => o.toFixed(2)).join(' '));
      await p.clock.runFor(6000); const now = await page(p);
      check(`${tag} to ${to}: nothing is left, and the page is as with the switch off`, (await see(p)).n === 0 && now === off[to], differs(now, off[to]));
    }
    await close(p, tag);
  }
  { // (2b) the picture lies on the one it copies: every member within half a px, also when the person has zoomed and moved the bridge
    for (const size of SIZES) { const p = await open(size), mems = q => p.evaluate(q => [...document.querySelectorAll(q + ' .mem')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), q);
    for (const zoomed of [false, true]) {
      if (zoomed) { await p.mouse.move(700, 400); await p.mouse.wheel(0, -300); await p.clock.runFor(1000); }
      const a = await mems('#draw'); await press(p, GO.analysis); const c = await mems('.te-scene');
      check(`(2b) ${size.join('x')}: the bridge doesn't move when the scene starts${zoomed ? ', zoomed in' : ''}`, a.length > 5 && a.length === c.length && a.every((r, i) => r.every((v, k) => Math.abs(v - c[i][k]) <= .5)), JSON.stringify([a[0], c[0]]));
      await p.clock.runFor(2000); await press(p, GO.truss); await p.clock.runFor(2000);
    }
    await close(p, '(2b)'); }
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
    for (const t of ['blueprint', 'notebook-calc']) { await p.evaluate(t => __shell.applyTheme(t), t); await p.clock.runFor(1000); await both(t); }
    await press(p, '[data-sw="a:3"]'); let s = await see(p); check('(5) straight to Analysis 3D plays', s.n === 1 && s.pics === 'svg,div,section', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await press(p, '[data-sw="t:3"]'); s = await see(p); check('(5) straight to Truss 3D plays, with the 3D chart on it', s.n === 1 && s.pics === 'canvas', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await press(p, GO.analysis); s = await see(p); check('(5) from Truss 3D the 3D bridge is on it', s.n === 1 && s.pics === 'canvas,div,section', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="hist"]').click()); await p.clock.runFor(1500);
    await press(p, GO.truss); s = await see(p); check('(5) from a list there is no picture, only the page', s.n === 1 && s.pics === '', JSON.stringify(s)); await play(p); await p.clock.runFor(1500);
    await p.evaluate(() => { const k = document.querySelector('.te-pip-pick'); k.value = 'inputs'; k.dispatchEvent(new Event('change', { bubbles: true })); }); await p.clock.runFor(100);
    await p.evaluate(() => document.querySelector('#win-pip [role="button"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await p.clock.runFor(1500);
    const over = await p.evaluate(() => __shell.inputsPage); await press(p, GO.analysis); s = await see(p);
    check('(5) from the Inputs page, which covers the bridge, there is no picture of the bridge', over && s.n === 1 && s.pics === '' && s.place === 'analysis', JSON.stringify([over, s]));
    await close(p, '(5)');
  }
  { // (6) the page busy for 400 ms, three frames after the press: the fade still shows its steps
    const p = await open(undefined, { theme: 'blueprint' }), plain = {};
    for (const th of ['blueprint', 'wireframe']) { await p.evaluate(th => { __shell.go('truss'); __shell.applyTheme(th); }, th); await p.clock.runFor(1500); await press(p, GO.analysis); await p.clock.runFor(64); const s = await see(p); plain[th] = s.n === 1 && !s.full && s.op < 1; }
    check('(6) Blueprint and Wireframe get the plain fade', plain.blueprint && plain.wireframe, JSON.stringify(plain));
    await p.evaluate(() => __shell.go('truss')); await p.clock.runFor(1500); await press(p, GO.analysis);
    await p.clock.runFor(48); const a = await see(p); await p.clock.fastForward(400); const c = await see(p), ops = await play(p);
    check('(6) a long frame holds the scene still, it does not skip it', c.n === 1 && a.op - c.op <= .4 && ops.length >= 4, JSON.stringify([a.op, c.op, ops.length]));
    await press(p, GO.truss); await p.clock.runFor(16); await p.clock.fastForward(4000); await p.clock.runFor(32); check('(6) a scene is never on for more than about 3 s', !(await see(p)).n);
    await p.evaluate(() => __shell.applyTheme('notebook-calc')); await p.clock.runFor(1000);
    // the full scene with every frame slow (asked by the Architecture Lead on #848): fastForward runs what is due once, so each step is one frame
    const slow = async ms => {
      await p.evaluate(() => __shell.go('truss')); await p.clock.runFor(1500); await press(p, GO.analysis);
      let n = 0, most = 0, last = null; for (; n < 60; n++) { const s = await see(p); if (!s.n) break; last = s.op; most = Math.max(most, 1 - s.op); await p.clock.fastForward(ms); } return { t: n * ms, last, gone: !(await see(p)).n };
    };
    const s120 = await slow(120), s250 = await slow(250);
    check('(6) 120 ms a frame: the full scene reaches its own end, inside 3 s', s120.gone && s120.last < .5 && s120.t < 3000, JSON.stringify(s120));
    check('(6) 250 ms a frame: the 3 s limit ends it, before it has begun to give way', s250.gone && s250.last === 1 && s250.t > 2900 && s250.t <= 3500, JSON.stringify(s250));
    await close(p, '(6)');
  }
  for (const [size, theme] of [[SIZES[0], 'notebook-calc'], [SIZES[0], 'notebook-calc-gen'], [SIZES[1], 'notebook-calc-calc']]) { // (7)
    const tag = `(7) ${size.join('x')} ${theme}`, p = await open(size, { theme });
    if (size === SIZES[1]) { await p.evaluate(() => { __shell.go('analysis'); __shell.setState('pip', 'W'); __shell.go('truss'); }); await p.clock.runFor(1500); }
    const box = q => p.evaluate(q => { const e = [...document.querySelectorAll(q)].find(e => e.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; }, q);
    const bar = await box('#win-sweep'); await press(p, GO.analysis);
    const copy = await p.evaluate(() => { const c = document.querySelector('.te-scene > section'), r = c.getBoundingClientRect(), k = c.querySelector('button'), z = getComputedStyle(k); return { x: r.left, y: r.top, w: r.width, h: r.height, words: c.textContent.includes('Run sweep'), ink: z.webkitTextFillColor }; });
    const ink = await p.evaluate(() => getComputedStyle(document.getElementById('runSweep')).webkitTextFillColor);
    check(`${tag}: the scene starts with the sweep bar as it was`, ['x', 'y', 'w', 'h'].every(k => Math.abs(copy[k] - bar[k]) <= .6) && copy.words && copy.ink === ink, JSON.stringify([copy, bar, ink]));
    await p.clock.runFor(32); // the second frame: the scene's own time is 0
    const slip = await p.evaluate(() => { const e = document.getElementById('win-pip'); return { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }; });
    const now = () => p.evaluate(() => {
      const st = document.getElementById('stage').getBoundingClientRect(), L = document.querySelector('.te-scene'), one = c => { const e = L.querySelector('.' + c); return e && e.getClientRects().length ? e : null; };
      const b = e => e && { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }, bar = one('te-scene-bar'), r = bar && bar.firstElementChild.getBoundingClientRect(), op = e => +getComputedStyle(e).opacity;
      return { bar: r && { x: r.left - st.left, y: r.top - st.top, w: r.width, h: r.height }, screen: b(one('te-scene-screen')), words: (one('te-scene-words') || {}).textContent || null, plot: !!one('te-scene-plot'), slip: b(one('te-scene-slip')),
        tilt: one('te-scene-slip') ? one('te-scene-slip').style.transform : '', ground: !!one('te-scene-ground'), ghosts: [...L.querySelectorAll('.te-scene-ghost')].filter(e => e.getClientRects().length).length, top: one('te-scene-top') ? one('te-scene-top').style.transform : '',
        op: op(L), nav: op(document.getElementById('shellNav')), wins: [...new Set([...document.querySelectorAll('#stage > .s-pan:not(.res), #stage > .tabE')].filter(e => e.getClientRects().length).map(op))], count: document.getElementById('sweepCount').textContent.trim() };
    });
    const want = ms => p.evaluate(([ms, boxes]) => TrussSceneMotion.frame(ms, 'toAnalysis', boxes), [ms, { stage: { w: size[0], h: size[1] }, bar, slip }]);
    const near = (a, b) => (!a && !b) || !!(a && b) && ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) <= 1.1);
    // what is not where frame() has it at ms
    const wrong = (s, f, ms) => {
      const bad = [], over = Math.max(0, (ms / 1000 - .85) / .15), flip = f.top.scale < 1, sy = s.top ? parseFloat(s.top.slice(7)) : 1;
      if (!near(s.bar, f.bar)) bad.push(['bar', s.bar, f.bar]); if (!near(s.screen, f.screen)) bad.push(['screen', s.screen, f.screen]); if (!near(s.slip, f.sheet)) bad.push(['slip', s.slip, f.sheet]);
      if (f.screen && (f.screen.shows === 'words' ? s.words !== s.count || s.plot : s.words !== null || !s.plot)) bad.push(['shows', f.screen.shows, s.words, s.plot]);
      if (s.ground !== f.landed || s.ghosts !== f.ghosts.length) bad.push(['ground, ghosts', s.ground, s.ghosts]);
      if (f.sheet && Math.abs(parseFloat(s.tilt.slice(7)) - f.sheet.tilt) > .001) bad.push(['tilt', s.tilt, f.sheet.tilt]);
      if (!!s.top !== flip || Math.abs(s.nav - (flip ? 0 : 1)) > .01 || Math.abs(sy - f.top.scale) > .001) bad.push(['top bar', s.top, s.nav, f.top.scale]);
      if (Math.abs(s.op - (1 - over)) > .01 || s.wins.length !== 1 || Math.abs(s.wins[0] - over) > .01) bad.push(['giving way', s.op, s.wins]);
      if (f.landed && (s.screen.x > 0 || s.screen.y > 0 || s.screen.x + s.screen.w < size[0] - 1 || s.screen.y + s.screen.h < size[1] - 1)) bad.push(['an edge shows', s.screen]);
      return bad;
    };
    let t = 0; const bad = [], seen = {};
    for (const ms of [0, 80, 144, 176, 240, 304, 400, 480, 512, 640, 800, 848, 928, 976]) {
      if (ms > t) await p.clock.runFor(ms - t); t = ms; const s = await now();
      // Playwright's clock can run one frame more or less than asked, so the scene may be a frame off; every part must then be at that same moment
      const tries = []; for (const at of [ms, ms + 16, ms - 16]) if (at >= 0) tries.push(wrong(s, await want(at), at));
      if (tries.every(w => w.length)) bad.push([ms, ...tries[0]]);
      if (s.screen) seen[s.plot ? 'chart' : 'words'] = 1; if (s.slip) seen.slip = 1; if (s.top) seen.top = 1; if (s.ghosts) seen.ghosts = 1;
    }
    check(`${tag}: every part is where frame() says, at 14 moments`, !bad.length, JSON.stringify(bad.slice(0, 3)));
    check(`${tag}: words, empty chart, ghosts, slip and the top bar's flip were all seen`, ['words', 'chart', 'ghosts', 'slip', 'top'].every(k => seen[k]), JSON.stringify([seen, slip]));
    await p.clock.runFor(48); const left = await p.evaluate(() => ({ n: document.querySelectorAll('[class*="te-scene"]').length, a: [...document.querySelectorAll('#stage > *')].reduce((n, e) => n + e.getAnimations().filter(a => a.playState === 'paused').length, 0) }));
    check(`${tag}: nothing of it is left`, !left.n && !left.a, JSON.stringify(left));
    await close(p, tag);
  }
  for (const [size, theme] of [[SIZES[0], 'notebook-calc'], [SIZES[1], 'notebook-calc-gen']]) { // (7a) the windows that leave, both ways, asked by the Graphics and UI Designers on #848
    const tag = `(7a) ${size.join('x')} ${theme}`, p = await open(size, { theme }), PIECES = '#stage > .s-pan:not(.res), #stage > .tabE, #drawWrap .navpad, #drawWrap .infobtn';
    // a list scrolled, a value typed and a box ticked: none of these is in a plain clone
    await p.evaluate(() => { __shell.setState('inputs', 'W'); }); await p.clock.runFor(1000);
    const listTop = () => p.evaluate(() => { const h = document.querySelector('.te-scene-gone'), w = (h ? h.shadowRoot : document).getElementById('win-inputs'); return [[w, ...w.querySelectorAll('*')].find(e => e.scrollTop > 0)].map(e => e ? e.scrollTop : 0)[0] + ' ' + w.querySelector('#name').value; });
    await p.evaluate(() => { const w = document.getElementById('win-inputs'), l = [w, ...w.querySelectorAll('*')].find(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 50 && e.getClientRects().length); l.scrollTop = 40; document.getElementById('name').value = 'typed'; });
    await p.clock.runFor(200); await still(p);
    const look = (deep, q, but = 'win-sweep') => p.evaluate(([deep, q, but]) => {
      const h = document.querySelector('.te-scene-gone'), at = deep ? h && h.shadowRoot : document; if (!at) return null;
      const on = [...at.querySelectorAll(q)].filter(e => e.getClientRects().length && e.id !== but), r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(v => Math.round(v * 10) / 10).join(); };
      return on.map(e => [e.id || e.className, r(e), [...e.querySelectorAll('*')].filter(x => x.getClientRects().length).map(r).join(' '), [...e.querySelectorAll('input, select')].map(x => x.value + x.checked).join()]).sort((a, b) => a[0] < b[0] ? -1 : 1);
    }, [deep, q, but]);
    const shot = () => p.screenshot().then(b => b.toString('base64')), was = await look(false, PIECES), pic0 = await shot(), top0 = await listTop();
    await press(p, GO.analysis); await p.clock.runFor(16); const now = await look(true, PIECES), pic1 = await shot();
    check(`${tag}: every window, tab and control of Truss is there as it was, with its values and scrolled as it was`, was.length > 3 && top0 === '40 typed' && await listTop() === top0 && JSON.stringify(was) === JSON.stringify(now), JSON.stringify([top0, was.map(w => w[0]), (now || []).filter((w, i) => JSON.stringify(w) !== JSON.stringify(was[i])).map(w => w.slice(0, 2))]));
    // under the top bar, which shows the new place at once
    const differ = (a, b, box = [0, 0, 0, 0]) => p.evaluate(async ([a, b, box]) => { const px = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 100, c.width, c.height - 100).data; }, [x, y] = [await px(a), await px(b)]; let n = 0; for (let i = 0; i < x.length; i += 4) { const X = i / 4 % innerWidth, Y = Math.floor(i / 4 / innerWidth) + 100; if (X >= box[0] && X <= box[2] && Y >= box[1] && Y <= box[3]) continue; if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 60) n++; } return n / (x.length / 4); }, [a, b, box]);
    const off = await differ(pic0, pic1);
    check(`${tag}: the first picture of the scene is the page as it was`, off < .002, String(off));
    const apart = await p.evaluate(() => { const h = document.querySelector('.te-scene-gone'), e = h.shadowRoot.getElementById('win-inputs'); return document.getElementById('win-inputs') !== e && ![...document.querySelectorAll('input')].some(i => h.shadowRoot.contains(i)) && getComputedStyle(e).pointerEvents === 'none' && !!h.closest('[inert]'); });
    check(`${tag}: nothing on the page finds the copy, and it takes no press`, apart);
    const fades = async name => {
      const ops = []; for (let i = 0; i < 16; i++) { ops.push(await p.evaluate(() => { const h = document.querySelector('.te-scene-gone'), m = +(h.style.opacity || 1); return h.getClientRects().length ? m : 0; })); await p.clock.runFor(16); }
      const mid = ops.filter(o => o > 0 && o < 1), z = ops.indexOf(0);
      check(`${tag}: ${name} they fade evenly over the first 160 ms, and then they are gone`, mid.length >= 8 && mid.length <= 10 && mid.every((o, i) => !i || Math.abs(mid[i - 1] - o - .1) < .011) && z > 0 && ops.slice(z).every(o => !o), ops.map(o => o.toFixed(2)).join(' '));
    };
    await fades('to Analysis');
    // the way back: every window of Analysis but the small view, which is the slip. Its frame goes and its picture stays, so its box is left out of the pictures
    await p.evaluate(() => { __shell.setState('pip', 'W'); }); await p.clock.runFor(6000); await still(p);
    const BACK = '#stage > .s-pan:not(.res), #stage > .tabE, #fsFill .navpad, #fsFill .navcube', was2 = await look(false, BACK, 'win-pip'), pic2 = await shot();
    const small = await p.evaluate(() => { const r = document.getElementById('win-pip').getBoundingClientRect(); return [r.left - 12, r.top - 12, r.right + 12, r.bottom + 12]; });
    await press(p, GO.truss); await p.clock.runFor(16); const now2 = await look(true, BACK, 'win-pip'), pic3 = await shot();
    check(`${tag}: on the way back every window, tab and control of Analysis is there as it was`, was2.length > 3 && was2.some(w => w[0] === 'win-view') && JSON.stringify(was2) === JSON.stringify(now2), JSON.stringify([was2.map(w => w[0]), (now2 || []).map(w => w[0])]));
    const off2 = await differ(pic2, pic3, small); check(`${tag}: ... and the first picture is the page as it was, around the slip`, off2 < .002, String(off2));
    check(`${tag}: ... and they lie under the slip`, await p.evaluate(() => { const h = document.querySelector('.te-scene-gone'), s = document.querySelector('.te-scene-sheet'); return !!(h.compareDocumentPosition(s) & 4) && getComputedStyle(h).isolation === 'isolate' && !!h.closest('[inert]'); }));
    await fades('to Truss'); await play(p); check(`${tag}: nothing of it is left`, !(await p.evaluate(() => document.querySelector('.te-scene-gone')))); await close(p, tag);
  }
  { // (7b) a press on a window that waits unseen ends the scene and does its job; so does one on the top bar at its thinnest
    const p = await open(), mid = async ms => { await p.evaluate(() => __shell.go('truss')); await p.clock.runFor(1500); await press(p, GO.analysis); await p.clock.runFor(32 + ms); return (await see(p)).full; };
    let ok = await mid(304); await p.click('#trackTabs [data-t="hist"]'); check('(7b) a press on a tab that waits unseen does its job', ok && !(await see(p)).n && await p.evaluate(() => __dbg.S.tab === 'hist' && getComputedStyle(document.getElementById('win-view')).opacity === '1'));
    await p.evaluate(() => document.querySelector('#trackTabs [data-t="trade"]').click());
    ok = await mid(496); const n = await p.evaluate(() => { const r = document.querySelector('#shellNav .lab').getBoundingClientRect(); return [r.left + 10, r.top + 4]; });
    await p.mouse.click(...n); const s = await see(p); check('(7b) a press on the top bar while it flips lands on it', ok && s.place === 'truss', JSON.stringify(s)); await p.clock.runFor(1500);
    // to a list there is no empty chart
    await p.evaluate(() => { __shell.go('analysis'); document.querySelector('#trackTabs [data-t="hist"]').click(); }); ok = await mid(400);
    check('(7b) to a list, the screen is empty', ok && !(await p.evaluate(() => document.querySelector('.te-scene-plot')))); await play(p);
    await close(p, '(7b)');
  }
  for (const [size, theme, closed] of [[SIZES[0], 'notebook-calc', false], [SIZES[1], 'notebook-calc-gen', false], [SIZES[0], 'notebook-calc-calc', true]]) { // (8)
    const tag = `(8) ${size.join('x')} ${theme}${closed ? ', small view closed' : ''}`, p = await open(size, { theme });
    await p.evaluate(c => { __shell.go('analysis'); __shell.setState('pip', c ? 'T' : 'W'); }, closed); await p.clock.runFor(1500);
    const slip = await p.evaluate(c => { if (c) return { x: innerWidth - 360, y: innerHeight - 240, w: 324, h: 200 }; const r = document.getElementById('win-pip').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, closed);
    // closed, it grows out of the small view's tab (ART-M1, 1.0.27)
    const tab = closed ? await p.evaluate(() => { const r = document.querySelector('.tabE[data-tab="pip"]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }) : null;
    await press(p, GO.truss); const s0 = await see(p); await p.clock.runFor(48);
    // the scene's own time is read from the pen and the top bar: find the ms at which every part is where frame() has it
    const at = () => p.evaluate(([slip, tab]) => {
      const st = document.getElementById('stage').getBoundingClientRect(), L = document.querySelector('.te-scene'); if (!L) return null;
      const on = q => { const e = L.querySelector(q); return e && e.getClientRects().length ? e : null; }, n = v => parseFloat(v), S = on('.te-scene-sheet'), P = on('.te-scene-page'), B = on('.te-scene-back');
      const real = [document.getElementById('win-sweep')].find(e => e.getClientRects().length), bar = real ? { x: real.offsetLeft, y: real.offsetTop, w: real.offsetWidth, h: real.offsetHeight } : null;
      const got = { x: n(S.style.left), y: n(S.style.top), w: n(S.style.width), h: n(S.style.height), tilt: n((S.style.transform || 'rotate(0').slice(7)), ink: P ? n(P.querySelector('svg').style.getPropertyValue('--ink')) : 0, back: !!B, ghosts: [...L.querySelectorAll('.te-scene-ghost')].filter(e => e.getClientRects().length).length, pop: L.querySelector('.te-scene-bar') && L.querySelector('.te-scene-bar').style.display !== 'none' ? L.querySelector('.te-scene-bar').firstElementChild.getBoundingClientRect().width : 0, op: n(L.style.opacity) };
      const boxes = { stage: { w: st.width, h: st.height }, bar, slip, tab }; let best = null;
      for (let ms = 0; ms <= 1000; ms++) { const f = TrussSceneMotion.frame(ms, 'toTruss', boxes), d = Math.max(...['x', 'y', 'w', 'h'].map(k => Math.abs(f.sheet[k] - got[k])), 1000 * Math.abs(f.sheet.tilt * Math.min(1, ms / 160) - got.tilt), f.ink < 1 ? 500 * Math.abs(f.ink - got.ink) : got.ink ? 99 : 0, !!f.recoil === got.back ? 0 : 99, f.ghosts.length === got.ghosts ? 0 : 99, f.bar && got.pop ? Math.abs(f.bar.w - got.pop) : 0); if (!best || d < best.d) best = { d, ms }; }
      return { ...best, got };
    }, [slip, tab]);
    const seen = { ink: 0, back: 0, ghosts: 0, pop: 0 }, bad = []; let last = -1, end = null;
    for (let i = 0; i < 80; i++) {
      const s = await at(); if (!s) break; end = s;
      if (s.d > 1.6 || s.ms < last) bad.push(s); last = s.ms;
      if (s.got.ink > 0 && s.got.ink < 1) seen.ink++; if (s.got.back) seen.back++; if (s.got.ghosts) seen.ghosts++; if (s.got.pop) seen.pop++;
      if (s.ms > 975) { // the last frames: the sheet's bridge against the real one
        const off = await p.evaluate(() => { const m = q => [...document.querySelectorAll(q)].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), a = m('.te-scene-page .mem'), c = m('#draw .mem'); return a.length && a.length === c.length ? Math.max(...a.map((r, i) => Math.max(...r.map((v, k) => Math.abs(v - c[i][k]))))) : 999; });
        if (off > 4) bad.push({ off });
      }
      await p.clock.runFor(16);
    }
    check(`${tag}: it starts from the slip, with the picture left behind it`, s0.full && s0.pics === 'canvas', JSON.stringify(s0));
    check(`${tag}: every part is where frame() says, all the way, and the sheet ends as the page`, !bad.length && end && end.ms > 960, JSON.stringify([bad.slice(0, 2), end]));
    check(`${tag}: the pen, the calculator behind, the ghosts and the sweep bar's return were all seen`, Object.values(seen).every(n => n > 3), JSON.stringify(seen));
    const left = await p.evaluate(() => ({ n: document.querySelectorAll('[class*="te-scene"]').length, a: [...document.querySelectorAll('#stage > *')].reduce((n, e) => n + e.getAnimations().filter(a => a.playState === 'paused').length, 0) }));
    check(`${tag}: nothing of it is left`, !left.n && !left.a, JSON.stringify(left));
    await close(p, tag);
  }
  { // (8b) to Truss 3D: no pen, the whole picture from the start; the message that comes with 3D stays clear of the sweep bar (UI-W10)
    const p = await open(); await p.evaluate(() => __shell.go('analysis')); await p.clock.runFor(1500); await press(p, '[data-sw="t:3"]'); await p.clock.runFor(100);
    const s = await p.evaluate(() => { const g = document.querySelector('.te-scene-page'), c = g && g.querySelector('canvas'); return { on: !!(g && g.getClientRects().length), svg: !!(g && g.querySelector('svg')), px: c ? [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].some((v, i) => i % 4 === 3 && v) : false }; });
    check('(8b) to Truss 3D the sheet carries the whole picture, not inked', s.on && s.px && !s.svg, JSON.stringify(s)); await play(p); await p.clock.runFor(100);
    const t = await p.evaluate(() => { const a = document.getElementById('toast').getBoundingClientRect(), z = document.getElementById('win-sweep').getBoundingClientRect(); return { there: a.width > 0, over: a.left < z.right && a.right > z.left && a.top < z.bottom && a.bottom > z.top }; });
    check('(8b) the message that came during the scene is not on the sweep bar', t.there && !t.over, JSON.stringify(t));
    await p.clock.runFor(8000); await press(p, GO.analysis); await p.clock.runFor(3000); await press(p, GO.truss); await p.clock.runFor(500); const m = await p.evaluate(() => document.querySelector('#stage').dataset.theme && !!document.querySelector('.te-scene-sheet')); await p.click('#shellNav [data-sw="a:2"], #shellNav [data-go="analysis"]');
    check('(8b) a press in the middle of the way back does its job', m && (await see(p)).place === 'analysis'); await play(p); await close(p, '(8b)');
  }
  { // (9)
    const p = await open(undefined, { on: false }), pix = () => p.evaluate(() => { const c = document.getElementById('tradeCanvas'); return c.width + ':' + c.toDataURL().length + ':' + c.toDataURL().slice(-400); });
    // how often the chart is painted: its first call on every paint is a clearRect of the whole canvas
    await p.evaluate(() => { const g = document.getElementById('tradeCanvas').getContext('2d'), f = g.clearRect; window.paints = 0; g.clearRect = function (...a) { window.paints++; return f.apply(this, a); }; });
    await p.evaluate(() => { __shell.go('analysis'); }); await p.clock.runFor(2000); const a = await pix(), n0 = await p.evaluate(() => window.paints);
    await p.evaluate(() => __shell.go('truss')); await p.clock.runFor(2000); const n1 = await p.evaluate(() => { __dbg.drawTrackers(); return window.paints; });
    check('(9) on Truss the chart is not painted', n0 > 0 && n1 === n0, JSON.stringify([n0, n1]));
    // a change made on Truss; then what the very first painted frame of Analysis shows, before the app's own 30 ms redraw
    await p.evaluate(() => { const h = document.getElementById('height'); h.value = +h.value - 12; h.dispatchEvent(new Event('change', { bubbles: true })); }); await p.clock.runFor(1500);
    await p.evaluate(() => __shell.go('analysis')); await p.evaluate(() => { __shell.layout(); return new Promise(r => { const m = new MessageChannel(); const ro = new ResizeObserver(() => { ro.disconnect(); m.port1.onmessage = r; m.port2.postMessage(0); }); ro.observe(document.getElementById('stage')); }); });
    const first = await pix(); await p.clock.runFor(2000); const later = await pix();
    check('(9) back in Analysis its first frame shows the change', first !== a && first === later, JSON.stringify([first !== a, first === later]));
    // nothing changed: coming back costs the app's own redraw and no second one
    await p.evaluate(() => __shell.go('truss')); await p.clock.runFor(2000); const k0 = await p.evaluate(() => window.paints); await p.evaluate(() => __shell.go('analysis')); await p.clock.runFor(2000);
    const k1 = await p.evaluate(() => window.paints); check('(9) with nothing changed, coming back paints the chart once', k1 - k0 === 1, String(k1 - k0));
    for (const [tab, q] of [['hist', '[data-panel="hist"]'], ['mem', '#memPanel'], ['curve', '#curveCanvas'], ['trade', '#tradeCanvas']]) {
      await p.evaluate(t => document.querySelector(`#trackTabs [data-t="${t}"]`).click(), tab); await p.clock.runFor(500); await p.evaluate(() => __shell.go('truss')); await p.clock.runFor(1000);
      await p.evaluate(() => { const h = document.getElementById('height'); h.value = +h.value + 3; h.dispatchEvent(new Event('change', { bubbles: true })); }); await p.clock.runFor(500); await p.evaluate(() => __shell.go('analysis')); await p.clock.runFor(1500);
      const got = await p.evaluate(q => { const e = document.querySelector(q); return { on: e.getClientRects().length > 0, full: e.tagName === 'CANVAS' ? e.width > 300 : e.textContent.trim().length > 20 }; }, q); check(`(9) ${tab}: shown and filled again after a change on Truss`, got.on && got.full, JSON.stringify(got));
    }
    await close(p, '(9)');
  }
  for (const size of SIZES) for (const theme of size === SIZES[0] ? ['notebook-calc'] : ['notebook-calc-gen']) { // (10a) the slip and the small view's tab
    const tag = `(10a) ${size.join('x')} ${theme}`, p = await open(size, { theme });
    await p.evaluate(() => { __shell.go('analysis'); __shell.setState('pip', 'T'); }); await p.clock.runFor(1500); await still(p);
    const tab = await p.evaluate(() => { const t = document.querySelector('.tabE[data-tab="pip"]'), r = t.getBoundingClientRect(); return { on: t.getClientRects().length > 0 && !document.getElementById('win-pip').getClientRects().length, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
    const HOME = { w: 324, h: 200 }, z = Math.min(tab.w / HOME.w, tab.h / HOME.h);
    // the slip's box before its tilt, the drawing's size as a share of it, how far the windows that leave have gone, and the layer
    const now = () => p.evaluate(() => { const L = document.querySelector('.te-scene'), e = L && [...L.querySelectorAll('.te-scene-slip, .te-scene-sheet')].find(e => e.getClientRects().length); if (!L) return null; const g = L.querySelector('.te-scene-gone'), n = parseFloat, c = e && e.querySelector('svg');
      return { op: +L.style.opacity, gone: g && g.getClientRects().length ? +(g.style.opacity || 1) : 0, slip: e && { x: n(e.style.left) + n(e.style.width) / 2, y: n(e.style.top) + n(e.style.height) / 2, w: n(e.style.width), h: n(e.style.height), pic: c && c.getClientRects().length ? n(getComputedStyle(c).width) / n(e.style.width) : 0 } }; });
    const is = (s, k) => !!s && Math.abs(s.w - HOME.w * k) <= .6 && Math.abs(s.h - HOME.h * k) <= .6, mid = s => !!s && Math.abs(s.x - tab.x) <= .6 && Math.abs(s.y - tab.y) <= .6;
    check(`${tag}: only the small view's tab is on screen`, tab.on && z < .2, JSON.stringify([tab, z]));
    await press(p, GO.truss); const first = await now(); check(`${tag} to Truss: tab-sized on the tab in the very first picture, with the bridge on it`, is(first.slip, z) && mid(first.slip) && first.slip.pic > .8, JSON.stringify([first, z]));
    let s = first, held = 0, off = []; const lift = [];
    for (let i = 0; i < 30 && s && s.gone > 0; i++) { if (s.gone === 1) { held++; if (!is(s.slip, z) || !mid(s.slip)) off.push(s); } else lift.push([Math.round(160 * (1 - s.gone)), s.slip]); await p.clock.runFor(16); s = await now(); }
    check(`${tag} to Truss: ... and while the scene waits for the page`, held >= 2 && !off.length, JSON.stringify([held, off[0]]));
    const lifted = lift.filter(([ms, b]) => { const q = Math.sin(Math.PI * ms / 320); return !is(b, (z + (1 - z) * q) * (1 + .06 * q)) || !mid(b); });
    check(`${tag} to Truss: it grows about the tab's centre as it lifts`, lift.length >= 8 && !lifted.length, JSON.stringify([lift.length, lifted[0]]));
    check(`${tag} to Truss: full size at 160 ms, with the lift's 6 %`, is(s && s.slip, 1.06) && mid(s.slip), JSON.stringify(s)); await play(p); await p.clock.runFor(3000); await still(p);
    await press(p, GO.analysis); const all = []; for (let i = 0; i < 90; i++) { const s = await now(); if (!s) break; all.push(s); await p.clock.runFor(16); }
    const come = all.filter(s => s.slip), full = all.filter(s => s.op === 1).pop(), late = all.filter(s => s.op < 1);
    check(`${tag} to Analysis: it comes in nearly full size, with the bridge on it`, come.length > 25 && come[0].slip.w > HOME.w * .99 && come[0].slip.w <= HOME.w + .1 && come[0].slip.x > size[0] && come[0].slip.pic > .8, JSON.stringify(come[0]));
    check(`${tag} to Analysis: it only shrinks, its shape kept`, come.every((s, i) => (!i || s.slip.w <= come[i - 1].slip.w + .01) && Math.abs(s.slip.w / s.slip.h - HOME.w / HOME.h) < .01));
    check(`${tag} to Analysis: tab-sized at 850 ms, and it stays so`, full && full.slip && full.slip.w < HOME.w * (z + .02) && late.length >= 8 && late.every(s => is(s.slip, z)), JSON.stringify([full, z]));
    check(`${tag} to Analysis: it ends on the tab`, late.length && late[late.length - 1].slip && Math.hypot(late[late.length - 1].slip.x - tab.x, late[late.length - 1].slip.y - tab.y) < 1.5, JSON.stringify([late[late.length - 1], tab]));
    await close(p, tag);
  }
  for (const size of SIZES) { // (10b) Truss 3D's value tags and Look from
    const tag = `(10b) ${size.join('x')}`, p = await open(size); await p.evaluate(() => document.querySelector('[data-sw="t:3"]').click()); await p.clock.runFor(6000); await still(p);
    // each tag and Look from: words and box, on the page or in the scene's copies (which = the copy that leaves, or the one that comes in)
    const tags = which => p.evaluate(which => { const hosts = [...document.querySelectorAll('.te-scene-gone')], sheet = document.querySelector('.te-scene-sheet'), h = which === 'page' ? null : hosts.find(e => which === 'in' ? sheet && (sheet.compareDocumentPosition(e) & 4) : !sheet || !(sheet.compareDocumentPosition(e) & 4)); if (which !== 'page' && !h) return { op: 0, list: [] };
      const at = h ? h.shadowRoot : document, r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(v => Math.round(v * 2) / 2).join(); };
      return { op: h ? (h.getClientRects().length ? +(h.style.opacity || 1) : 0) : +getComputedStyle(document.querySelector('.d3labs')).opacity, look: h ? 0 : +getComputedStyle(document.getElementById('lookFrom')).opacity, list: [...at.querySelectorAll('.d3lab, #lookBtn')].filter(e => e.getClientRects().length).map(e => e.textContent + ' ' + r(e)) }; }, which);
    const was = await tags('page'); await press(p, GO.analysis); const a0 = await tags('out');
    check(`${tag} to Analysis: the tags and Look from are there at the start, as they were`, was.list.length === 6 && was.list.some(t => /^Look from/.test(t)) && a0.op === 1 && JSON.stringify(a0.list) === JSON.stringify(was.list), JSON.stringify([was.list, a0]));
    const out = []; for (let i = 0; i < 16; i++) { out.push((await tags('out')).op); await p.clock.runFor(16); }
    check(`${tag} to Analysis: half gone in the middle of the lift, gone after 160 ms`, out.some(o => Math.abs(o - .5) <= .11) && out[15] === 0, out.join(' ')); await play(p); await p.clock.runFor(3000); await still(p);
    await press(p, '#shellNav [data-sw="t:3"]'); const come = []; let gap = 0, end = null;
    for (let i = 0; i < 90; i++) { const s = await see(p); if (!s.n) break; const c = await tags('in'), r = await tags('page'), win = await p.evaluate(() => +getComputedStyle(document.querySelector('#stage > .s-pan[data-state="W"]:not(.res):not(#win-sweep):not(#win-pip), #stage > .tabE:not([style*="none"])')).opacity);
      come.push([c.op, win]); if (Math.max(Math.abs(c.op - win), c.op ? Math.max(Math.abs(r.op - win), Math.abs(r.look - win)) : 0) > .01) gap++; if (c.op) end = [c.list, r.list]; await p.clock.runFor(16); }
    const on = come.filter(c => c[0] > 0);
    check(`${tag} to Truss: no tag until the last 150 ms, then they come in as the windows do`, come.length > 55 && on.length >= 8 && on.length <= 10 && !gap && come.slice(0, 50).every(c => !c[0]) && on[on.length - 1][0] > .85, JSON.stringify([gap, come.length, on]));
    await p.clock.runFor(100); const now = await tags('page'); check(`${tag} to Truss: they end as the page's own`, !!end && end[0].length === 6 && JSON.stringify(end[0]) === JSON.stringify(end[1]) && now.op === 1 && now.look === 1 && JSON.stringify(now.list) === JSON.stringify(end[1]), JSON.stringify([end, now]));
    check(`${tag}: nothing of it is left`, await p.evaluate(() => !document.querySelector('[class*="te-scene"]') && ![...document.querySelectorAll('.d3labs, #lookFrom')].some(e => e.getAnimations().length))); await close(p, tag);
  }
  { // (10c) a fault in the set-up: the place changes, and no layer, no copy and no window held back is left
    const p = await open();
    for (const [to, n] of [['analysis', 0], ['truss', 0], ['analysis', 2], ['truss', 2]]) { // n = how many windows are held back before it throws
      await p.evaluate(n => { const f = Element.prototype.animate; let k = 0; window.unbreak = () => { Element.prototype.animate = f; }; Element.prototype.animate = function (...a) { if (k++ >= n) throw new Error('a fault put in by the test'); return f.apply(this, a); }; }, n);
      await press(p, GO[to]); const s = await see(p), left = await p.evaluate(() => { window.unbreak(); return [...document.querySelectorAll('#stage > *')].reduce((n, e) => n + e.getAnimations().filter(a => a.playState === 'paused').length, 0); });
      check(`(10c) to ${to}, a fault after ${n} windows: the place changes and nothing is left`, s.place === to && !s.n && !left, JSON.stringify([s, left])); await p.clock.runFor(3000);
    }
    // a fault while the sweep bar is being copied: the copy goes from the page again
    const kids = await p.evaluate(() => { const f = window.getComputedStyle; window.__kids = document.querySelectorAll('#stage > *').length; window.getComputedStyle = (e, ...a) => { if (e.isConnected && e.matches('#stage > section:not([id])')) { window.__hit = 1; throw new Error('a fault put in by the test'); } return f.call(window, e, ...a); }; document.querySelector('#shellNav [data-go="analysis"], #shellNav [data-sw="a:2"]').click(); window.getComputedStyle = f; const L = document.querySelectorAll('#stage > .te-scene').length; return { hit: window.__hit, more: document.querySelectorAll('#stage > *').length - L - window.__kids }; });
    check('(10c) a fault while the sweep bar is copied leaves no copy on the page', kids.hit === 1 && kids.more === 0, JSON.stringify(kids)); await play(p); await close(p, '(10c)');
  }
  for (const size of SIZES) { // (11) the view control and the ⓘ on the way back
    const p = await open(size);
    for (const [to, ctl] of [['2', '.navpad'], ['3', '.navcube']]) {
      const tag = `(11) ${size.join('x')} to Truss ${to}D`;
      await p.evaluate(() => __shell.go('analysis')); await p.clock.runFor(3000); await still(p); await press(p, `#shellNav [data-sw="t:${to}"]`);
      // each piece on the page and in the copy over the sheet: opacity, box and how many; and a window that waits
      const now = () => p.evaluate(ctl => { const sheet = document.querySelector('.te-scene-sheet'); if (!sheet) return null;
        const h = [...document.querySelectorAll('.te-scene-gone')].find(e => sheet.compareDocumentPosition(e) & 4), seen = (at, q) => [...at.querySelectorAll(`:is(#drawWrap, #fsFill) ${q}`)].filter(e => e.getClientRects().length);
        const box = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(v => Math.round(v * 2) / 2).join(); }, all = l => l.map(e => [+getComputedStyle(e).opacity, box(e)]);
        return { copy: h ? +h.style.opacity : 0, win: +getComputedStyle(document.querySelector('#stage > .s-pan[data-state="W"]:not(.res):not(#win-sweep):not(#win-pip), #stage > .tabE:not([style*="none"])')).opacity,
          list: [ctl, '.infobtn'].map(q => ({ q, real: all(seen(document, q)), copy: h ? all(seen(h.shadowRoot, q)) : [] })) }; }, ctl);
      const all = []; await p.clock.runFor(700); for (let i = 0; i < 60; i++) { const s = await now(); if (!s) break; all.push(s); await p.clock.runFor(16); }
      const on = all.filter(s => s.win > .01), half = on.find(s => Math.abs(s.win - .5) <= .06), here = all[0] ? all[0].list.filter(x => x.real.length) : [];
      const same = s => Math.abs(s.copy - s.win) <= .01 && here.every(({ q }) => { const x = s.list.find(x => x.q === q); return x.real.length === 1 && x.copy.length === 1 && Math.abs(x.real[0][0] - s.win) <= .01 && x.copy[0][0] === 1 && x.real[0][1] === x.copy[0][1]; });
      check(`${tag}: the view control is there to look at`, here.some(x => x.q === ctl), JSON.stringify(all[0]));
      check(`${tag}: before the last 150 ms neither shows`, all.length > on.length && all.filter(s => !on.includes(s)).every(s => !s.copy && here.every(({ q }) => s.list.find(x => x.q === q).real[0][0] < .01)), JSON.stringify(all[0]));
      check(`${tag}: in the middle of them they are as far in as the windows, once each`, !!half && same(half), JSON.stringify(half));
      check(`${tag}: ... and at every step`, on.length >= 8 && on.length <= 10 && on.every(same), JSON.stringify(on.find(s => !same(s)))); await p.clock.runFor(100);
      check(`${tag}: nothing of the scene is left`, await p.evaluate(ctl => !document.querySelector('[class*="te-scene"]') && [...document.querySelectorAll(`#stage ${ctl}, #infoBtn`)].every(e => !e.getAnimations().length && getComputedStyle(e).opacity === '1'), ctl)); await p.clock.runFor(3000);
    }
    await close(p, `(11) ${size.join('x')}`);
  }
  { // (12) the bridge on the travelling slip gets paler, to Truss 2D only
    const p = await open();
    // the slip and what lies on it: the bridge's own opacity (null: not on screen), and that of everything that must not change
    const now = () => p.evaluate(() => { const L = document.querySelector('.te-scene'), s = L && [...L.querySelectorAll('.te-scene-slip, .te-scene-sheet')].find(e => e.getClientRects().length); if (!s) return null;
      const n = parseFloat, on = e => !!e && e.getClientRects().length > 0, op = e => +getComputedStyle(e).opacity, c = [...s.children].find(e => /^(svg|canvas)$/i.test(e.tagName)), P = s.querySelector('.te-scene-page'), pl = s.querySelector('.te-scene-plain');
      return { pic: on(c) ? op(c) : null, pen: on(P), page: on(P) ? op(P) * Math.min(...[...P.children].map(op)) : 1, w: n(s.style.width), sheet: op(s), plain: pl ? op(pl) : null, lift: n(s.style.getPropertyValue('--lift')), shadow: getComputedStyle(s).boxShadow !== 'none', layer: op(L), ghosts: [...L.querySelectorAll('.te-scene-ghost')].filter(on).map(op) }; });
    for (const st of ['W', 'T']) {
      const tag = `(12) to Truss 2D, ${st === 'W' ? 'small view open' : 'only its tab'}`; await p.evaluate(st => { __shell.go('analysis'); __shell.setState('pip', st); }, st); await p.clock.runFor(3000); await still(p);
      const b = await p.evaluate(open => { const S = document.getElementById('stage'), s = S.getBoundingClientRect(), box = e => { const r = e.getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; }, W = S.clientWidth, H = S.clientHeight;
        return { stage: { w: W, h: H }, bar: { x: 0, y: H - 1, w: 1, h: 1 }, slip: open ? box(document.getElementById('win-pip')) : { x: W - 360, y: H - 240, w: 324, h: 200 }, tab: open ? null : box(document.querySelector('.tabE[data-tab="pip"]')) }; }, st === 'W');
      // the scene's clock starts when the page is painted: the last picture before the windows start to go is 0 ms, and each step is 16 ms
      const all = []; await press(p, GO.truss); for (let i = 0; i < 60; i++) { const s = await now(); if (!s) break; s.gone = await p.evaluate(() => +(document.querySelector('.te-scene-gone').style.opacity || 1)); all.push(s); if (s.pen) break; await p.clock.runFor(16); }
      const z = all.findIndex(s => s.gone < 1) - 1, at = ms => all[z + ms / 16], want = ms => 1 - .7 * Math.sin(Math.PI * Math.min(ms, 160) / 320), is = ms => !!at(ms) && at(ms).pic !== null && Math.abs(at(ms).pic - want(ms)) < .002;
      check(`${tag}: at full strength in the first picture and while the page is awaited`, z > 0 && all.slice(0, z + 1).every(s => s.pic === 1), JSON.stringify(all.slice(0, z + 1).map(s => s.pic)));
      check(`${tag}: 50.5 % at 80 ms, 30 % at 160 ms and still 30 % just before the pen`, is(80) && is(160) && is(384) && Math.abs(at(80).pic - .505) < .001 && Math.abs(at(384).pic - .3) < .001, JSON.stringify([80, 160, 384].map(ms => at(ms) && at(ms).pic)));
      const steps = []; for (let ms = 0; ms <= 384; ms += 16) if (!is(ms)) steps.push([ms, at(ms) && at(ms).pic]);
      check(`${tag}: ... and on the curve at every step`, !steps.length, JSON.stringify(steps));
      check(`${tag}: it goes when the pen starts`, !!at(400) && at(400).pen && at(400).pic === null, JSON.stringify(at(400)));
      const frames = await p.evaluate(b => { const o = []; for (let ms = 0; ms <= 384; ms += 16) { const f = TrussSceneMotion.frame(ms, 'toTruss', b); o.push({ lift: f.sheet.lift, w: f.sheet.w, ghosts: f.ghosts.map(g => g.opacity) }); } return o; }, b), bad = [];
      frames.forEach((f, i) => { const s = at(i * 16), plain = Math.max(0, Math.min(1, (b.stage.w - f.w) / (b.stage.w - b.slip.w))); if (!s || s.sheet !== 1 || s.layer !== 1 || !s.shadow || Math.abs(s.lift - f.lift) > .002 || Math.abs(s.plain - plain) > .005 || s.ghosts.length !== f.ghosts.length || s.ghosts.some((g, k) => Math.abs(g - f.ghosts[k]) > .005)) bad.push([i * 16, s, f, plain]); });
      check(`${tag}: the paper, its shadow and the ghosts are as before`, !bad.length && frames.some(f => f.ghosts.length === 3), JSON.stringify(bad[0])); await play(p); await p.clock.runFor(3000);
    }
    await p.evaluate(() => { __shell.go('analysis'); __shell.setState('pip', 'W'); __shell.go('truss'); }); await p.clock.runFor(3000); await still(p);
    for (const [name, q, least] of [['to Analysis', GO.analysis, 25], ['to Truss 3D', '#shellNav [data-sw="t:3"]', 50]]) {
      const all = []; await press(p, q); for (let i = 0; i < 90 && (await see(p)).n; i++) { const s = await now(); if (s) all.push(s); await p.clock.runFor(16); }
      const pics = all.filter(s => s.pic !== null).map(s => s.pic);
      check(`(12) ${name}: the bridge on the slip stays at full strength`, all.length > least && pics.length > 0 && pics.every(o => o === 1) && all.every(s => s.page === 1) && (name === 'to Analysis' ? pics.length === all.length : all[all.length - 1].pen), JSON.stringify([all.length, pics])); await p.clock.runFor(3000); await still(p);
    }
    await close(p, '(12)');
  }
} catch (e) { check('the suite ran to its end', false, e.stack); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} scene checks passed`);
process.exit(bad ? 1 : 0);
