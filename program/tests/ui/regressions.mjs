// The v51–v58 Playwright tests (t66–t75), turned into checks (TE-002). One server, one browser.
// Usage: node tests/ui/regressions.mjs [--slow]     (--slow adds t71, a pilot + time-limited large search, ~1 min)
import { serve, browser, openPage, waitRows, checker, SHOTS } from './harness.mjs';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));

const slow = process.argv.includes('--slow');
const srv = await serve();
const b = await browser();
const check = checker();
const shot = (p, name, el) => (el ? p.locator(el).screenshot({ path: path.join(SHOTS, name) }) : p.screenshot({ path: path.join(SHOTS, name) })).catch(() => {});

// RMA-105 (#591): settle(p, ms) stands in for a fixed p.waitForTimeout(ms) in the slowest sections. It waits for the page itself: until
// nothing the page has asked for is still to come inside those ms (a setTimeout, an animation frame, a running transition) and three
// frames in a row are calm. It never waits longer than ms, so at worst it is the old fixed wait. A page that is only calm because
// a timer is due later than ms looks the same to both. Needs a page from visitorPage() (below), which keeps the list of what is still to come.
const watchTimers = () => {
  const due = new Map(), frames = new Set(), st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window), raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  window.setTimeout = (fn, ms, ...a) => { const id = st(typeof fn !== 'function' ? fn : (...x) => { due.delete(id); return fn(...x); }, ms, ...a); if (typeof fn === 'function') due.set(id, performance.now() + (+ms || 0)); return id; };
  window.clearTimeout = id => { due.delete(id); ct(id); };
  window.requestAnimationFrame = fn => { const id = raf(t => { frames.delete(id); fn(t); }); frames.add(id); return id; };
  window.cancelAnimationFrame = id => { frames.delete(id); caf(id); };
  window.__settle = ms => new Promise(done => {
    const end = performance.now() + ms; let calm = 0;
    const look = () => {
      if (performance.now() >= end) return done(false);
      const busy = frames.size > 0 || [...due.values()].some(t => t <= end)
        || document.getAnimations().some(a => a.playState === 'running' && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime));
      calm = busy ? 0 : calm + 1;
      if (calm >= 3) done(true); else raf(look);
    };
    raf(look);
  });
};
const settle = (p, ms) => p.evaluate(ms => window.__settle(ms), ms);
// a new window size counts once the page has it: then its own redraws are waited for
const resizeTo = async (p, width, height, ms) => { await p.setViewportSize({ width, height }); await p.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]); await settle(p, ms); };
// visitorPage(w, h): a new page in the window layout, its starter sweep there, without building that sweep (about 51,000 designs, most of these
// sections' time) for every page. One browser context builds it once and the app keeps it there (IndexedDB); every later page gets it back from
// there, as on a reload. Settings and history are put back before each page loads, to what a first visit at that window size stores by itself
// (stored within the first second; the sweep changes nothing in them), so nothing an earlier page did is left. A sweep one of these pages runs
// itself never replaces the kept one (that one write is left out), and every page checks that the sweep it got back is the starter sweep.
// classic: the v61 layout, as srv.url gives it.
let visitor = null; const firstVisits = new Map();
async function makeVisitor() {
  const srv = await serve(undefined, { shell: true }), ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }); await ctx.addInitScript(watchTimers);
  const p = await openPage({ newPage: () => ctx.newPage() }, srv.url); await waitRows(p);
  // when the sweep in IndexedDB was kept, or null (the app keeps it 0.8 s after it ends)
  const keptAt = () => p.evaluate(() => new Promise(done => { const r = indexedDB.open('se310-truss', 1); r.onerror = () => done(null);
    r.onsuccess = () => { const q = r.result.transaction('big').objectStore('big').get('cur'); q.onsuccess = () => { r.result.close(); done(q.result ? q.result.when : null); }; q.onerror = () => done(null); }; }));
  let when = null; for (let i = 0; !(when = await keptAt()); i++) { if (i >= 60) throw new Error('the page never kept its starter sweep'); await p.waitForTimeout(500); }
  const n = await p.evaluate(() => __dbg.rows.length); await p.close();
  return { srv, ctx, n, when };
}
// what a first visit at this size stores: the settings with the starter sweep's ranges, and the copy made 'when the page opened'
async function firstVisit(url, viewport) {
  const p = await openPage(b, url, viewport);
  await p.waitForFunction(() => localStorage.getItem('se310-truss-v5') && localStorage.getItem('se310-truss-backups'), null, { timeout: 15000 }); await p.waitForTimeout(300);
  const kept = await p.evaluate(() => Object.entries(localStorage)); await p.close(); return kept;
}
async function visitorPage(w, h, classic = false) {
  visitor = visitor || await makeVisitor();
  const { srv, ctx, n, when } = visitor, url = srv.url + (classic ? '?layout=classic' : ''), k = `${w}x${h} ${classic}`;
  if (!firstVisits.has(k)) firstVisits.set(k, await firstVisit(url, { width: w, height: h }));
  const p = await openPage({ newPage: async () => { const q = await ctx.newPage(); await q.setViewportSize({ width: w, height: h });
    await q.addInitScript(kept => { try { localStorage.clear(); for (const [k, v] of kept) localStorage.setItem(k, v); } catch (e) {}
      const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, k) { return k === 'cur' ? undefined : put.apply(this, arguments); }; }, firstVisits.get(k)); return q; } }, url);
  await waitRows(p);
  const got = await p.evaluate(at => ({ n: __dbg.rows.length, same: document.getElementById('sweepMsg').textContent.startsWith(`Restored the sweep from ${new Date(at).toLocaleString()}`) }), when);
  if (got.n !== n || !got.same) throw new Error(`the starter sweep didn't come back: ${JSON.stringify(got)}, wanted ${n} designs kept at ${when}`);
  return p;
}

async function section(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;   // ONLY=t66 node tests/ui/regressions.mjs
  console.log(`\n-- ${name}`);
  try { await fn(); } catch (e) { check(`${name} ran to the end`, false, e.message.split('\n')[0]); }
}

try {
  // #185 (v62): the starter bridge and every "Start from a simple bridge" preset pass, 2D and 3D, with the envelope on the outer faces
  await section('#185 starters fit the outer-face envelope', async () => {
    const p = await openPage(b, srv.url);
    const now = () => p.evaluate(() => { const r = __dbg.res; return { passes: !!r.passes, env: r.envelope.length, L: r.size && r.size.outer ? r.size.outer.length : 999, ov: r.overlap }; });
    for (const ana of ['2d', '3d']) {
      await p.evaluate(a => document.querySelector(`#anaSwitch [data-ana="${a}"]`).click(), ana); await p.waitForTimeout(700);
      if (ana === '2d') { const r = await now(); check('#185: the starter bridge passes (299.98 mm outside, 48.4 mm on each desk)', r.passes && r.env === 0 && r.L <= 300 && Math.abs(r.ov - 48.4) < 1e-6, JSON.stringify(r)); }
      const n = await p.evaluate(() => document.querySelectorAll('#presetSel option[value]:not([value=""])').length);
      for (let i = 0; i < n; i++) {
        await p.evaluate(i => { const s = document.getElementById('presetSel'); s.value = String(i); s.dispatchEvent(new Event('change')); }, i); await p.waitForTimeout(700);
        const r = await now(); check(`#185: ${ana.toUpperCase()} preset ${i + 1} of ${n} passes and fits 300 mm outside`, r.passes && r.env === 0 && r.L <= 300 + 1e-9, JSON.stringify(r));
      }
    }
    check('#185: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // #282 (v64): the build-documents dialog offers "one stick bent to the curve" only for a curved top chord, and says what it needs
  await section('#282 bent top chord option', async () => {
    const p = await openPage(b, srv.url);
    const dlg = () => p.evaluate(() => { document.getElementById('openDocs').click(); return { box: !document.getElementById('docBentBox').hidden, note: document.getElementById('docBentNote').textContent }; });
    const flat = await dlg();
    check('#282: a flat top chord has no bent-chord option', !flat.box, JSON.stringify(flat));
    await p.evaluate(() => { document.getElementById('docModal').hidden = true; });
    const src = JSON.parse(fs.readFileSync(path.join(here, '..', 'Partner_test.bridge.json'), 'utf8')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te282-'));
    const f = path.join(tmp, 'curved.bridge.json');
    fs.writeFileSync(f, JSON.stringify(Object.assign({}, src, { name: 'Curved top', bridge: Object.assign({}, src.bridge, { height: 90, topShape: 'parabola', topEnd: 50, panels: 6, diagLeft: ['X', 'X', 'X'], vertLeft: [true, true, true], vertPreset: 'custom', deskMode: 'length', overlap: 48.4, anaMode: '2d' }) })));
    await p.setInputFiles('#filePick', f); await p.waitForFunction(() => /Curved top/.test(document.getElementById('fileMsg').textContent), null, { timeout: 8000 }); await p.waitForTimeout(400);
    fs.rmSync(tmp, { recursive: true, force: true });
    const off = await dlg();
    check('#282: a curved top chord offers it, off by default', off.box && /straight pieces/.test(off.note), JSON.stringify(off));
    await p.click('#docBent'); await p.waitForTimeout(300);
    const on = await p.evaluate(() => ({ note: document.getElementById('docBentNote').textContent, items: document.getElementById('docItems').textContent, saved: __dbg.S.doc.bentTop }));
    check('#282: ticked, it says the radius and that it must be soaked, and the parts table lists the bent stick', on.saved === true && /Top chord \(one bent stick\)/.test(on.items) && /Tightest radius \d+ mm/.test(on.note) && /soak or steam/.test(on.note), JSON.stringify(on).slice(0, 300));
    await p.click('#docBent');
    check('#282: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // #281 (v64): a starter preset gives the same bridge and result whatever 3D setup came before it
  await section('#281 presets reset the 3D setup', async () => {
    const p = await openPage(b, srv.url), q = await openPage(b, srv.url);
    const n = await p.evaluate(() => document.querySelectorAll('#presetSel option[value]:not([value=""])').length);
    const pick = (pg, i) => pg.evaluate(i => { const s = document.getElementById('presetSel'); s.value = String(i); s.dispatchEvent(new Event('change')); }, i);
    const state = pg => pg.evaluate(() => { const r = __dbg.res, d = Object.assign({}, __dbg.S.d3); delete d.showPlan; delete d.showSec;
      return { d3: JSON.stringify(d), stable: !!r.stable, passes: !!r.passes, wood: r.stable ? +r.wood.toFixed(3) : null, cap: r.stable ? +r.capKg.toFixed(3) : null }; });
    for (const pg of [p, q]) { await pg.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await pg.waitForTimeout(600); }
    for (let i = 0; i < n; i++) {
      // p: mess up every 3D setting first (Brian's case: X top bracing, framePat D/N, tilt, ties off, imperfections on); q: a fresh page
      await p.evaluate(() => { Object.assign(__dbg.S.d3, { tilt: 12, botTies: false, topBr: 'x', botBr: 'single', topPat: ['X'], botPat: ['N'], framePat: ['X', 'K'], sec: 2, imperf: { on: true, alpha: 0.05, beta: 0.01, dir: -1 } }); });
      await pick(p, i); await pick(q, i); await p.waitForTimeout(900); await q.waitForTimeout(900);
      const a1 = await state(p), a2 = await state(q);
      check(`#281: preset ${i + 1} of ${n} after other 3D settings = on a fresh page (3D)`, JSON.stringify(a1) === JSON.stringify(a2), JSON.stringify({ after: a1, fresh: a2 }));
      if (i === 0) check('#281: Course sample is stable in 3D', a1.stable, JSON.stringify(a1));
    }
    check('#281: no script errors', p.errs.length + q.errs.length === 0, p.errs.concat(q.errs).slice(0, 2).join(' | '));
    await p.close(); await q.close();
  });

  // #239 (v64): with "ends bear on the table edge", the 2D view, the 3D view and the build documents show the same edge stops,
  // and the 3D model holds those corner joints sideways as the 2D model does
  await section('#239 edge stops agree in 2D, 3D and the build documents', async () => {
    const p = await openPage(b, srv.url);
    const presets = await p.evaluate(() => [...document.querySelectorAll('#presetSel option[value]:not([value=""])')].map(o => [o.value, o.textContent]));
    const cases = [['the starter bridge', null], ...presets.filter(([, n]) => /table edges/i.test(n)).map(([v, n]) => [n, v])];
    for (const [name, preset] of cases) {
      if (preset != null) await p.evaluate(v => { const s = document.getElementById('presetSel'); s.value = v; s.dispatchEvent(new Event('change')); }, preset);
      await p.evaluate(() => { const c = document.getElementById('edgeBear'); if (!c.checked) c.click(); });
      await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="2d"]').click()); await p.waitForTimeout(400);
      const two = await p.evaluate(() => ({ corners: (__dbg.res.activeSupports || []).filter(s => s.corner).map(s => s.node).sort(), doc: BuildDoc.edgeStops(__dbg.tr, +__dbg.S.mat.b || 3.18).map(s => s.node).sort(), svg: document.querySelectorAll('#draw path[fill="var(--warn)"]').length }));
      await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="3d"]').click()); await p.waitForTimeout(900);
      const three = await p.evaluate(() => { const tr = __dbg.tr, m3 = __dbg.m3; const held = []; tr.supports.forEach((s, i) => { if (s.corner) [m3.supports[2 * i], m3.supports[2 * i + 1]].forEach(q => held.push(q.dofs.includes(0))); }); return { drawn: __dbg.v3.edgeStops, held, stable: !!(__dbg.r3 && __dbg.r3.stable) }; });
      check(`#239 ${name}: build documents and 2D agree on the edge stops (${two.doc.length})`, two.doc.length > 0 && JSON.stringify(two.doc) === JSON.stringify(two.corners) && two.svg >= two.doc.length, JSON.stringify(two));
      check(`#239 ${name}: the 3D view draws them on both trusses (${2 * two.doc.length})`, three.drawn === 2 * two.doc.length, JSON.stringify(three));
      check(`#239 ${name}: the 3D model holds those joints sideways`, three.held.length === 2 * two.doc.length && three.held.every(Boolean), JSON.stringify(three));
      await p.evaluate(() => { const c = document.getElementById('edgeBear'); if (c.checked) c.click(); }); await p.waitForTimeout(500);
      const off = await p.evaluate(() => __dbg.v3.edgeStops);
      check(`#239 ${name}: none drawn in 3D with the option off`, off === 0, String(off));
      await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="2d"]').click());
    }
    check('#239: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // #247 (v63): a bridge file from before the outer-face rule opens with the reason it fails and the number to change
  await section('#247 old 300 mm files say why they fail', async () => {
    const p = await openPage(b, srv.url);
    const src = JSON.parse(fs.readFileSync(path.join(here, '..', 'Partner_test.bridge.json'), 'utf8'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te247-'));
    const len = Object.assign({}, src, { name: 'Old length mode', release: 'v60', bridge: Object.assign({}, src.bridge, { deskMode: 'length', overlap: 50, anaMode: '2d' }) });
    const now = Object.assign({}, src, { name: 'Starter now', release: 'v62', bridge: Object.assign({}, src.bridge, { deskMode: 'length', overlap: 48.4, anaMode: '2d' }) });
    const files = { match: path.join(here, '..', 'Partner_test.bridge.json'), length: path.join(tmp, 'old-length.bridge.json'), ok: path.join(tmp, 'starter.bridge.json') };
    fs.writeFileSync(files.length, JSON.stringify(len)); fs.writeFileSync(files.ok, JSON.stringify(now));
    const open = async (f, name) => { await p.setInputFiles('#filePick', f); await p.waitForFunction(n => (document.getElementById('fileMsg') || {}).textContent.includes(n), name, { timeout: 8000 }); await p.waitForTimeout(300); return p.$eval('#fileMsg', e => e.textContent); };
    const m1 = await open(files.match, src.name);
    const w1 = (m1.match(/"Set the overlap", then Overlap onto each desk to (\d+\.\d) mm/) || [])[1];
    check('#247: a v61-era file (300 mm, desk panels as wide as the span panels) says it is too long and how to fix it', /before the outer-face rule/.test(m1) && /too long/.test(m1) && !!w1, m1);
    await p.click('#deskMode [data-v="length"]'); await p.fill('#overlap', String(w1)); await p.press('#overlap', 'Enter'); await p.waitForTimeout(500);
    const r1 = await p.evaluate(() => ({ ov: __dbg.S.overlap, env: __dbg.res.envelope.length, L: __dbg.res.size.outer.length }));
    check('#247: following that advice makes it fit 300 mm', Math.abs(r1.ov - w1) < 1e-9 && r1.env === 0 && r1.L <= 300, JSON.stringify(r1));
    const m2 = await open(files.length, len.name);
    const want = (m2.match(/To fit, set Overlap onto each desk to (\d+\.\d) mm/) || [])[1];
    check('#247: in overlap mode it gives the overlap to set', !!want && +want >= 48 && +want < 50, m2);
    await p.fill('#overlap', '40'); await p.press('#overlap', 'Enter'); await p.fill('#overlap', String(want)); await p.press('#overlap', 'Enter'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({ ov: __dbg.S.overlap, env: __dbg.res.envelope.length, L: __dbg.res.size.outer.length }));
    check('#247: following the advice makes it fit 300 mm', Math.abs(r.ov - want) < 1e-9 && r.env === 0 && r.L <= 300, JSON.stringify(r));
    const m3 = await open(files.ok, now.name);
    check('#247: a file that fits gets no note', !/too long/.test(m3), m3);
    check('#247: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    fs.rmSync(tmp, { recursive: true, force: true }); await p.close();
  });

  // #450 (BPD-31, TE-B-1128; UI-I10, WH-I9): a bridge file's name over 40 characters (spaces count) is cut to 40 or fewer on open
  // and the note says so; 40 or less is untouched with no note. Padded names: QA MUST on #630. Plus TE-B-1136 (a): a bridge file whose panels isn't a number gets its own toast.
  await section('#450 long names cut to 40', async () => {
    const t0 = Date.now();
    const p = await openPage(b, srv.url);
    const src = JSON.parse(fs.readFileSync(path.join(here, '..', 'Partner_test.bridge.json'), 'utf8'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te450-'));
    const nameOf = n => n === 40 ? 'Forty char name ' + 'x'.repeat(24) : ('Long ' + 'abcdefghij'.repeat(Math.ceil(n / 10))).slice(0, n);
    const forty = nameOf(40), names = { 40: forty, 41: nameOf(41), 300: nameOf(300), 100000: nameOf(100000), 'pad1940': 'Padded' + 'z'.repeat(34) + ' '.repeat(1900), 'pad43': forty + '   ', 'lead45': '     ' + forty };
    const open = async (f, want) => { await p.evaluate(() => { document.getElementById('fileMsg').textContent = ''; document.getElementById('toast').textContent = ''; });
      await p.setInputFiles('#filePick', f); await p.waitForFunction(w => (document.getElementById('fileMsg') || {}).textContent.includes(w), want, { timeout: 8000 }); await p.waitForTimeout(300);
      return p.evaluate(() => ({ box: document.getElementById('name').value, S: __dbg.S.name, title: document.getElementById('viewTitle').textContent, msg: document.getElementById('fileMsg').textContent, toast: document.getElementById('toast').textContent, err: /\berr\b/.test(document.getElementById('toast').className) })); };
    for (const n of Object.keys(names)) {
      const nm = names[n], f = path.join(tmp, `n${n}.bridge.json`);
      fs.writeFileSync(f, JSON.stringify(Object.assign({}, src, { name: nm, release: 'v62', bridge: Object.assign({}, src.bridge, { name: nm, deskMode: 'length', overlap: 48.4, anaMode: '2d' }) })));   // #247's 'Starter now': fits, so no other note
      const want = nm.trim().slice(0, 40), r = await open(f, want.slice(0, 20));
      const agree = r.box === r.S && r.title.endsWith('· ' + r.S);
      if (n === '40') check('#450: a 40-character name opens untouched, with no note', r.box === nm && agree && !/shortened to 40/.test(r.msg + r.toast), JSON.stringify({ box: r.box, msg: r.msg.slice(0, 120) }));
      else {
        check(`#450: name ${n}: the box holds 40 at most, cut from the file's name (trimmed)`, r.box.length <= 40 && r.box === want, `${r.box.length}: ${r.box.slice(0, 60)}`);
        check(`#450: name ${n}: S.name and the view title agree with the box`, agree, JSON.stringify({ S: r.S.slice(0, 60), title: r.title.slice(0, 80) }));
        check(`#450: name ${n}: the note and the toast say it was shortened to 40 or fewer (the plain toast, read by the live region)`, /shortened to 40 characters or fewer/.test(r.msg) && /shortened to 40 characters or fewer/.test(r.toast) && !r.err, JSON.stringify({ msg: r.msg.slice(-160), toast: r.toast.slice(-120), err: r.err }));
        // BPD-38 (TE-B-1267): each Save step has its own timeout; a stall is a named failed check with a screenshot, not an unhandled rejection.
        const dl = p.waitForEvent('download', { timeout: 15000 }).catch(e => ({ stall: e }));
        let step = '', stalled = null;
        try {
          step = '#dockBtn click'; await p.click('#dockBtn', { timeout: 8000 });
          step = 'saveBridge click'; await p.click('#dockMenu [data-click="saveBridge"]', { timeout: 8000 });
          step = '#saveModal shown'; await p.waitForSelector('#saveModal:not([hidden])', { timeout: 8000 });
          step = '#saveGo click'; await p.click('#saveGo', { timeout: 8000 });
          step = 'download'; const d = await dl; if (d.stall) throw d.stall;
          const fn = d.suggestedFilename();
          check(`#450: name ${n}: a Save after the open gives a file name under 100 characters`, fn.length < 100 && fn.endsWith('.truss'), `${fn.length}: ${fn.slice(0, 80)}`);
        } catch (e) { stalled = e; }
        if (stalled) {
          const st = await p.evaluate(() => { const top = document.elementFromPoint(...(r => [r.x + r.width / 2, r.y + r.height / 2])((document.getElementById('dockBtn') || document.body).getBoundingClientRect())); const m = document.getElementById('saveModal');
            return { toast: document.getElementById('toast').textContent.slice(0, 160), atDockBtn: top ? (top.id || top.tagName) + '.' + top.className : '', saveModal: m ? (m.hidden ? 'hidden' : 'shown') : 'none', menu: !!document.querySelector('#dockMenu:not([hidden])') }; }).catch(() => ({}));
          await shot(p, `bpd38-450-save-stall-${n}.png`);
          check(`#450: name ${n}: the Save did not stall (stalled at: ${step})`, false, `${stalled.message.split('\n')[0]} ${JSON.stringify(st)}`);
          break;
        }
      }
    }
    // BPD-39 (TE-B-1278): the ☰ menu stayed shut now and then because the app's own $('runSweep').click() (the auto sweep, 700 ms
    // after an open) bubbled to the 'click outside closes the menu' handler. Only a person's click outside closes it now.
    await p.click('#dockBtn'); await p.waitForSelector('#dockMenu:not([hidden])');
    await p.evaluate(() => { document.getElementById('fileMsg').click(); document.body.click(); });
    const kept = await p.evaluate(() => ({ hidden: document.getElementById('dockMenu').hidden, exp: document.getElementById('dockBtn').getAttribute('aria-expanded') }));
    check('BPD-39: a click the app makes itself (not a person\'s) leaves an open ☰ menu open', !kept.hidden && kept.exp === 'true', JSON.stringify(kept));
    await p.click('#viewTitle'); await p.waitForTimeout(50);
    const shut = await p.evaluate(() => ({ hidden: document.getElementById('dockMenu').hidden, exp: document.getElementById('dockBtn').getAttribute('aria-expanded') }));
    check('BPD-39: a person\'s click outside still closes the ☰ menu', shut.hidden && shut.exp === 'false', JSON.stringify(shut));
    const bad = path.join(tmp, 'panels-abc.bridge.json');
    fs.writeFileSync(bad, JSON.stringify(Object.assign({}, src, { name: 'Panels abc', bridge: Object.assign({}, src.bridge, { name: 'Panels abc', panels: 'abc' }) })));
    await p.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await p.setInputFiles('#filePick', bad); await p.waitForFunction(() => document.getElementById('toast').textContent.length > 0, null, { timeout: 8000 });
    const tb = await p.$eval('#toast', e => e.textContent);
    check('TE-B-1136 (a): a bridge file with panels "abc" is refused with a toast that says why', /number of panels/.test(tb) && !/could not be opened/.test(tb), tb);
    check('#450: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    fs.rmSync(tmp, { recursive: true, force: true }); await p.close();
    console.log(`   (#450 block: ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  });

  // BPD-35 (TE-B-1192, #629, UI-I10): a sweep file whose saved bridge's panels isn't a number opens, formats.js leaves that one
  // setting out, and the open note says so in the plain toast; 'Also load its bridge and sweep settings' keeps the panels on
  // screen. A .tsweep gives the same note (RMA-42, #638). A good sweep file gives no such note.
  await section('BPD-35 sweep panels note', async () => {
    const p = await openPage(b, srv.url);
    const src = JSON.parse(fs.readFileSync(path.join(here, '..', 'Partner_test.bridge.json'), 'utf8'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bpd35-'));
    const row = h => ({ wood: 3000 + h, capKg: 9, util: 0.5, D: 0.1, overall: 300, side: 90, mass: 4, height: 70 + h, panels: 4, members: 21, passes: true, envOK: true, edgeOK: true, overlap: 50, pattern: 'pratt', family: 'grid' });
    const sweep = (name, panels) => ({ format: 'se310-truss-sweep', version: 2, name, savedAt: new Date().toISOString(), message: 'Panels test.', bridge: Object.assign({}, src.bridge, { name, panels }), rows: [row(0), row(2)] });
    const RE = /number of panels wasn't a number, so that one setting was left out/;
    const open = async (f, name) => { await p.evaluate(() => { document.getElementById('sweepMsg').textContent = ''; document.getElementById('toast').textContent = ''; });
      await p.setInputFiles('#filePick', f); await p.waitForFunction(w => (document.getElementById('sweepMsg') || {}).textContent.includes(w), name, { timeout: 8000 }); await p.waitForTimeout(300);
      return p.evaluate(() => ({ msg: document.getElementById('sweepMsg').textContent, toast: document.getElementById('toast').textContent, err: /\berr\b/.test(document.getElementById('toast').className) })); };
    const onScreen = await p.evaluate(() => __dbg.S.panels);
    const bad = path.join(tmp, 'bad.sweep.json'); fs.writeFileSync(bad, JSON.stringify(sweep('Panels abc', 'abc')));
    const r1 = await open(bad, 'Panels abc');
    check('BPD-35: a sweep file whose bridge panels is "abc" opens, and the note says that setting was left out', RE.test(r1.msg), r1.msg.slice(-160));
    check('BPD-35: the toast says it too, the plain toast (a problem marked, not a failure)', RE.test(r1.toast) && !r1.err, JSON.stringify(r1.toast) + ' err ' + r1.err);
    await p.click('#useSweepSetup'); await p.waitForTimeout(400);
    const after = await p.evaluate(() => __dbg.S.panels);
    check('BPD-35: Also load its bridge and sweep settings keeps the panels on screen', after === onScreen && typeof after === 'number', `${onScreen} -> ${after}`);
    const tsw = path.join(tmp, 'bad.tsweep');
    const bytes = await p.evaluate(async d => Array.from((await TrussFormats.toTsweep(d)).bytes), sweep('Panels tsw', 'abc'));
    fs.writeFileSync(tsw, Buffer.from(bytes));
    const r2 = await open(tsw, 'Panels tsw');
    check('BPD-35: a .tsweep whose bridge panels is "abc" gives the same note, plain toast', RE.test(r2.msg) && RE.test(r2.toast) && !r2.err, JSON.stringify({ msg: r2.msg.slice(-120), toast: r2.toast, err: r2.err }));
    const good = path.join(tmp, 'good.sweep.json'); fs.writeFileSync(good, JSON.stringify(sweep('Panels good', 5)));
    const r3 = await open(good, 'Panels good');
    check('BPD-35: a good sweep file gives no panels note', !RE.test(r3.msg + r3.toast), r3.msg.slice(-120));
    check('BPD-35: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    fs.rmSync(tmp, { recursive: true, force: true }); await p.close();
  });

  // t66 (v51): the bridge view is still on the page and moves only in full screen
  await section('t66 still bridge view', async () => {
    const p = await openPage(b, srv.url);
    const vb = () => p.$eval('#draw', e => e.getAttribute('viewBox'));
    const v0 = await vb(); const dw = await p.locator('#draw').boundingBox();
    await p.mouse.move(dw.x + 200, dw.y + 100); await p.mouse.wheel(0, -500); await p.waitForTimeout(150);
    check('2D: wheel on the page view does not zoom', v0 === await vb());
    check('2D: no nav pad on the page view', !(await p.isVisible('#drawWrap .navpad')));
    await p.click('.fsbtn[data-fs="#sideSheet"]'); await p.waitForTimeout(400);
    const f = await p.locator('#draw').boundingBox(); await p.mouse.move(f.x + f.width / 2, f.y + f.height / 2); await p.mouse.wheel(0, -500); await p.waitForTimeout(150);
    check('2D: wheel in full screen zooms', v0 !== await vb());
    check('2D: nav pad shown in full screen', await p.isVisible('#fsFill .navpad'));
    await p.click('#dockEsc'); await p.waitForTimeout(300);
    check('2D: leaving full screen restores the view', v0 === await vb());
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(500);
    // compare the camera, not the picture: the drag ends in a click, which highlights the member under it
    const cam = () => p.evaluate(() => JSON.stringify([__v3.yaw, __v3.pitch, __v3.zoom, __v3.px, __v3.py]));
    const img = () => p.$eval('#c3d', e => e.toDataURL().length);
    const k0 = await cam(); const c = await p.locator('#c3d').boundingBox();
    await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2 + 150, c.y + c.height / 2, { steps: 5 }); await p.mouse.up(); await p.mouse.wheel(0, -400); await p.waitForTimeout(150);
    check('3D: drag/wheel on the page view does not move it', k0 === await cam());
    check('3D: no view cube on the locked page view', !(await p.isVisible('#topD3Slot .navcube')));
    await p.click('.fsbtn[data-fs="#sideSheet"]'); await p.waitForTimeout(400);
    const c2 = await p.locator('#c3d').boundingBox(); const j0 = await img();
    await p.mouse.move(c2.x + c2.width / 2, c2.y + c2.height / 2); await p.mouse.down(); await p.mouse.move(c2.x + c2.width / 2 + 150, c2.y + c2.height / 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150);
    check('3D: drag in full screen turns it', j0 !== await img());
    check('3D: view cube shown in full screen', await p.isVisible('#fsFill .navcube'));
    check('t66: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t67 (v52): "All groups are hidden" notice, and the 3D Move/Lock view button
  await section('t67 all-hidden notice, Move/Lock view', async () => {
    const p = await openPage(b, srv.url); await waitRows(p);
    await p.evaluate(() => { document.getElementById('s-track').open = true; });
    await p.selectOption('#groupBy', 'pattern'); await p.waitForTimeout(400);
    for (const tab of ['trade', 'c3', 'curve']) {
      await p.evaluate(t => { __dbg.S.tab = t; __dbg.drawTrackers(); }, tab); await p.waitForTimeout(300);
      const lg = { trade: '#tradeLegend', c3: '#c3Legend', curve: '#curveLegend' }[tab];
      const ha = await p.$(lg + ' [data-hideall]');
      if (ha) await ha.click();
      else { await p.evaluate(l => document.querySelectorAll(l + ' [data-g]').forEach(s => { __dbg.S.hideG[__dbg.S.groupBy + '|' + s.dataset.g] = 1; }), lg); await p.evaluate(() => __dbg.drawTrackers()); }
      await p.waitForTimeout(300);
      const vis = await p.isVisible('.allhid');
      check(`${tab}: notice shows when every group is hidden`, vis);
      if (vis) { await p.click('.allhid button'); await p.waitForTimeout(300); }
      check(`${tab}: notice goes after Show all`, !(await p.isVisible('.allhid')));
    }
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(500);
    const st = () => p.evaluate(() => JSON.stringify([__v3.yaw, __v3.zoom]));
    const drag = async () => { await p.$eval('#c3d', e => e.scrollIntoView({ block: 'center' })); const c = await p.locator('#c3d').boundingBox(); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2 + 150, c.y + c.height / 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150); };
    const s0 = await st(); await drag();
    check('locked 3D view does not move', s0 === await st());
    await p.click('#free3d'); await drag();
    check('after Move view the 3D view turns', s0 !== await st());
    check('view cube shown while unlocked', await p.isVisible('#topD3Slot .navcube'));
    await p.click('#free3d');
    check('Lock view puts it back', s0 === await st());
    check('t67: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t69 (v54): 3D input labels, tilt editor, drag-to-edit on 3D, data switch
  await section('t69 3D labels and editor', async () => {
    const p = await visitorPage(1600, 1000, true);
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(800);
    for (const id of ['showIds', 'showForces', 'showDef', 'showGhosts', 'showDims']) await p.$eval('#' + id, e => { if (!e.checked) e.click(); });
    for (const id of ['showElems', 'resOnDraw']) await p.$eval('#' + id, e => { if (e.checked) e.click(); });
    await p.waitForTimeout(400); await p.$eval('#c3d', e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
    const labs = await p.$$eval('.d3lab', l => l.map(x => x.textContent));
    check('3D input labels drawn', labs.length >= 5, labs.length + ' labels');
    await shot(p, 't69-3d.png', '#c3d');
    await p.click('.d3lab[data-var="tilt3d"]'); await p.waitForTimeout(300);
    check('label editor opens over the 3D view', await p.isVisible('#dimPop') && await p.$eval('#dimPop', e => e.parentElement.contains(document.getElementById('c3d'))));
    await p.fill('#dpVal', '12'); await p.press('#dpVal', 'Enter'); await p.$eval('#dpVal', e => e.dispatchEvent(new Event('change'))); await p.waitForTimeout(500);
    check('tilt set from the editor', await p.$eval('#tilt3d', e => e.value) === '12');
    await p.click('#dpClose');
    const c = await p.locator('#c3d').boundingBox();
    await p.click('.d3lab[data-var="height"]'); await p.waitForTimeout(200);
    const h0 = await p.$eval('#height', e => e.value);
    await p.mouse.move(c.x + 300, c.y + 300); await p.mouse.down(); await p.mouse.move(c.x + 300, c.y + 220, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400);
    const h1 = await p.$eval('#height', e => e.value);
    check('dragging on 3D changes the picked input', h0 !== h1, `${h0} -> ${h1}`);
    await p.$eval('#dpClose', e => e.click());
    await p.click('#toggleData2'); await p.waitForTimeout(200);
    check('data-and-notes switch leaves the sweep open', await p.$eval('#s-sweep', e => e.open));
    check('t69: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t70 (v54): sweep rows load back with the same wood, in 2D and 3D, and a 2D sweep is flagged in 3D
  await section('t70 sweep rows reload exactly', async () => {
    const p = await openPage(b, srv.url, { width: 1600, height: 1000 }); await waitRows(p);
    const pick = () => p.evaluate(() => { const rows = __dbg.rows.filter(r => r.passes).sort((a, b) => a.wood - b.wood); return [rows[0], rows[Math.floor(rows.length / 2)], rows[rows.length - 1]].map(r => { const w = r.wood; __dbg.load(r); return [Math.round(w), Math.round(__dbg.res.wood)]; }); });
    const a = await pick();
    check('2D sweep, 2D mode: row wood = loaded wood', a.every(([x, y]) => x === y), JSON.stringify(a));
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(2500);
    check('2D sweep shown in 3D mode is flagged', await p.isVisible('.staleMsg'));
    await p.$eval('#runSweep', e => e.click());
    await p.waitForFunction(() => /3D/.test(JSON.stringify(window.__dbg.ctx || {})) || !document.querySelector('.staleMsg') || document.querySelector('.staleMsg').hidden, null, { timeout: 240000 }).catch(() => {});
    for (let i = 0; i < 480; i++) { const m = await p.textContent('#sweepMsg'); if (!/running|…|%/.test(m)) break; await p.waitForTimeout(500); }
    const c = await pick();
    check('3D sweep, 3D mode: row wood = loaded wood', c.every(([x, y]) => x === y), JSON.stringify(c));
    check('t70: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t72 (v55): results overlay sits below the full-screen bars
  await section('t72 results below full-screen bars', async () => {
    const p = await openPage(b, srv.url);
    await p.$eval('#resOnDraw', e => { if (!e.checked) e.click(); });
    await p.click('.fsbtn[data-fs="#sideSheet"]'); await p.waitForTimeout(500);
    const bars = await p.evaluate(() => Math.max(...['dock', 'fsBar'].map(id => document.getElementById(id).getBoundingClientRect().bottom)));
    const tc = await p.evaluate(() => document.querySelector('#resOv .tc').getBoundingClientRect().top);
    check('2D full screen: capacity text starts below the bars', tc >= bars - 0.5, `bars end ${bars.toFixed(0)}, text at ${tc.toFixed(0)}`);
    await shot(p, 't72-fs2d.png');
    await p.click('#dockEsc'); await p.waitForTimeout(300);
    check('t72: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t74 (v57): same-value columns grey out and can be hidden
  await section('t74 same-value columns', async () => {
    const p = await openPage(b, srv.url); await waitRows(p); await p.waitForTimeout(500);
    const same = await p.$$eval('#sweepTbl th.samecol', l => l.length);
    check('Best results table marks same-value columns', same > 0, same + ' columns');
    await p.click('#sameTgl2'); await p.waitForTimeout(200);
    check('"Hide same columns" hides them', await p.$$eval('#sweepTbl td.samecol', c => c.filter(x => getComputedStyle(x).display !== 'none').length) === 0);
    check('t74: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t75 (v58): the pilot box folds and never overflows
  await section('t75 pilot box', async () => {
    const p = await openPage(b, srv.url); await waitRows(p);
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(800);
    await p.$eval('#bigSearch', e => e.click());
    await p.waitForSelector('#bigFull', { timeout: 120000 });
    check('pilot finishes and offers the full run', await p.isVisible('#bigFull'));
    const over = () => p.$eval('#bigBox', e => { const r = e.getBoundingClientRect(); return Math.max(e.scrollWidth - e.clientWidth, [...e.querySelectorAll('td')].map(t => t.getBoundingClientRect().right).reduce((a, c) => Math.max(a, c), 0) - r.right); });
    check('pilot box does not overflow (notes hidden)', await over() <= 1, (await over()).toFixed(1) + ' px');
    await p.click('#toggleData2'); await p.waitForTimeout(300);
    check('pilot box does not overflow (notes shown)', await over() <= 1, (await over()).toFixed(1) + ' px');
    await shot(p, 't75-pilot.png', '#bigBox');
    check('t75: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // #500 (Chaos Tester s3, r1; RMA-36, TE-B-1037), the issue's acceptance check: "Typing 1e6 in Number of trusses gives no page
  // error, the page answers within 1 s, and the card never shows a result for a design other than the one in the boxes."
  // In the balsaPixel window layout, where the results card is.
  await section('#500 a huge Number of trusses', async () => {
    const p = await openPage(b, srv.url.replace('?layout=classic', ''), { width: 1366, height: 900 });
    await p.evaluate(() => { const d = document.getElementById('nTruss').closest('details'); if (d) d.open = true; });
    const type = async v => { await p.fill('#nTruss', v); const t0 = Date.now(); await p.press('#nTruss', 'Tab'); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => r()))); return Date.now() - t0; };
    const now = () => p.evaluate(() => ({ box: document.getElementById('nTruss').value, n: __dbg.S.load.nTruss, card: document.getElementById('resCard').textContent.trim() }));
    for (const v of ['1000000', '1e6']) {
      await type('2'); const before = await now();
      p.errs.length = 0;
      const ms = await type(v), r = await now();
      check(`#500: typing ${v} in Number of trusses gives no page error`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      check(`#500: typing ${v}: the page answers within 1 s`, ms < 1000, ms + ' ms');
      await type('2'); await type(r.box); const same = await now();
      check(`#500: typing ${v}: the card shows the result of the design in the boxes, not the one before`, r.card !== before.card && r.card === same.card && +r.box === r.n, JSON.stringify({ before: before.card, after: r, retyped: same.card }));
    }
    await p.close();
  });

  // SEC-011 app side (BPD-34, TE-B-1191): a design name that isn't plain text no longer stops the page. The files are
  // made in the page (page.evaluate), not kept in the repo.
  await section('SEC-011 a design name that is not plain text never stops the page', async () => {
    const good = JSON.parse(fs.readFileSync(path.join(here, '..', 'Partner_test.bridge.json'), 'utf8'));
    const notText = '{"toString":1}';   // JSON text for an object String() can't turn into text
    const ctxOf = async () => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' })); return c; };
    const pageOf = async c => { const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
    const alive = p => p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 }).then(() => true, () => false);
    const openDoc = (p, text, name) => p.evaluate(([t, n]) => { const dt = new DataTransfer(); dt.items.add(new File([t], n, { type: 'application/json' })); const el = document.getElementById('filePick'); el.files = dt.files; el.dispatchEvent(new Event('change')); }, [text, name]).then(() => p.waitForTimeout(1500));
    const withName = (field, raw) => { const d = JSON.parse(JSON.stringify(good)); const s = JSON.stringify(field === 'bridge' ? Object.assign(d, { bridge: Object.assign(d.bridge, { name: '@@' }) }) : Object.assign(d, { name: '@@' })); return s.replace('"@@"', raw); };
    // (a) a history that already holds such an entry: the page starts, and the History view lists the good entries
    {
      const c = await ctxOf(), p = await pageOf(c);
      await p.goto(srv.url, { waitUntil: 'load' }); await alive(p); await p.waitForTimeout(1200);
      const n = await p.evaluate(raw => { const k = 'se310-truss-backups', l = JSON.parse(localStorage.getItem(k) || '[]'); if (!l.length) return 0;
        const g = l[0], g2 = JSON.parse(JSON.stringify(g)); g2.when = new Date(Date.parse(g.when) - 60000).toISOString(); g2.name = 'Second good one';
        const bad = JSON.stringify(Object.assign(JSON.parse(JSON.stringify(g)), { when: new Date(Date.parse(g.when) - 30000).toISOString(), name: '@@' })).replace('"@@"', raw);
        localStorage.setItem(k, '[' + [JSON.stringify(g), bad, JSON.stringify(g2)].join(',') + ']'); return 2; }, notText);
      check('SEC-011: a history entry was seeded next to 2 good ones', n === 2);
      p.errs.length = 0;
      await p.reload({ waitUntil: 'load' });
      const up = await alive(p);
      check('SEC-011: with a history entry whose name is not text, the page still starts (__dbg defined)', up);
      check('SEC-011: ... and no page error at start-up', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      const h = up ? await p.evaluate(() => ({ rows: document.querySelectorAll('#histTbl button[data-h]').length, txt: document.getElementById('histTbl').textContent, opts: document.querySelectorAll('#backupSel option[value]:not([value=""])').length })) : { rows: 0, txt: '', opts: 0 };
      check('SEC-011: the History view lists the 2 good entries, and skips the one it cannot show', h.rows === 2 && h.txt.includes('Second good one') && !h.txt.includes('[object'), JSON.stringify({ rows: h.rows }));
      await c.close();
    }
    // (b) the sequence: a bridge whose name is not text, then a good bridge, then reload, then a new tab
    {
      const c = await ctxOf(), p = await pageOf(c);
      await p.goto(srv.url, { waitUntil: 'load' }); await alive(p);
      await openDoc(p, withName('bridge', notText), 'first.bridge.json');
      const s1 = await p.evaluate(() => ({ name: typeof __dbg.S.name, box: document.getElementById('name').value }));
      check('SEC-011: opening a bridge whose design name is not text gives no page error', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      check('SEC-011: ... the design name stays text, and so does the Name box', s1.name === 'string' && !s1.box.includes('[object'), JSON.stringify(s1));
      await openDoc(p, JSON.stringify(good), 'second.bridge.json');
      const ls = await p.evaluate(() => JSON.parse(localStorage.getItem('se310-truss-backups') || '[]').every(q => typeof q.name === 'string' && (q.bridge.name == null || typeof q.bridge.name === 'string')));
      check('SEC-011: opening a second bridge writes only text names into the history', ls);
      const r = []; for (let i = 0; i < 2; i++) { await p.reload({ waitUntil: 'load' }); r.push(await alive(p)); }
      const p2 = await pageOf(c); await p2.goto(srv.url, { waitUntil: 'load' }); const up2 = await alive(p2);
      check('SEC-011: after that sequence, every reload and a new tab still start', r.every(Boolean) && up2, JSON.stringify({ reloads: r, newTab: up2 }));
      check('SEC-011: ... with no page error', p.errs.length === 0 && p2.errs.length === 0, p.errs.concat(p2.errs).slice(0, 2).join(' | '));
      // (c) a file whose own name is not text: the open message names the file instead (Opened "x", never "undefined")
      await openDoc(p2, withName('file', notText), 'third.bridge.json');
      const m = await p2.evaluate(() => document.getElementById('fileMsg').textContent);
      check('SEC-011: a file whose name is not text opens, and the message names the file ("third.bridge.json"), never "undefined"', m.startsWith('Opened "third.bridge.json"') && !/undefined|\[object/.test(m) && p2.errs.length === 0, m.slice(0, 80) + ' ' + p2.errs.slice(0, 1).join(''));
      await openDoc(p2, JSON.stringify(good), 'fourth.bridge.json');
      const m2 = await p2.evaluate(() => document.getElementById('fileMsg').textContent);
      check('SEC-011: a good file\'s message is unchanged (its own name)', m2.startsWith(`Opened "${good.name}"`), m2.slice(0, 80));
      await c.close();
    }
  });

  // BPD-40 (TE-B-1308, Black Hat's NOTE on #652): 'Go back to an earlier bridge' picks a backup by its time, not its place
  // in the list. A backup written while the ☰ menu is open (here: from code, as another tab would, with no repaint) used to
  // move every index, so the entry showing the older name loaded a different bridge.
  await section('BPD-40 an earlier bridge is picked by its time, not its place', async () => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(srv.url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && __dbg.res, null, { timeout: 15000 }); await p.waitForTimeout(1200);
    const good = JSON.parse(fs.readFileSync(path.join(here, '..', 'Partner_test.bridge.json'), 'utf8'));
    const doc = (name, panels, diag, vert) => JSON.stringify(Object.assign(JSON.parse(JSON.stringify(good)), { name }, { bridge: Object.assign(JSON.parse(JSON.stringify(good.bridge)), { name, panels, diagLeft: diag, vertLeft: vert }) }));
    // each file open keeps a copy of the bridge before it, so after three opens the list holds "Newer one", then "Older one"
    const open = async (t, n) => { await p.evaluate(([t, n]) => { const dt = new DataTransfer(); dt.items.add(new File([t], n, { type: 'application/json' })); const el = document.getElementById('filePick'); el.files = dt.files; el.dispatchEvent(new Event('change')); }, [t, n]); await p.waitForTimeout(1500); return p.evaluate(() => ({ name: __dbg.S.name, members: __dbg.tr.elems.length })); };
    const older = await open(doc('Older one', 4, ['P', 'P'], [true, true]), 'older.bridge.json');
    const newer = await open(doc('Newer one', 6, ['P', 'P', 'P'], [true, true, true]), 'newer.bridge.json');
    await open(doc('Third one', 8, ['P', 'P', 'P', 'P'], [true, true, true, true]), 'third.bridge.json');
    check('BPD-40: the two bridges differ in name and member count', older.name !== newer.name && older.members !== newer.members, JSON.stringify({ older, newer }));
    await p.click('#dockBtn'); await p.waitForSelector('#dockMenu:not([hidden])');
    const label = await p.evaluate(() => [...document.querySelectorAll('#backupSel option')].map(o => o.textContent).find(t => t.includes('Older one')));
    // written from code while the list is open, the way another tab writes it: the newest entry gets a fresh time, no repaint
    await p.evaluate(() => { const k = 'se310-truss-backups', l = JSON.parse(localStorage.getItem(k)); const q = JSON.parse(JSON.stringify(l[0])); q.when = new Date(Date.now() + 1000).toISOString(); q.name = 'Written while open'; l.unshift(q); localStorage.setItem(k, JSON.stringify(l)); });
    await p.selectOption('#backupSel', { label }); await p.waitForTimeout(900);
    const got = await p.evaluate(() => ({ name: __dbg.S.name, members: __dbg.tr.elems.length }));
    check('BPD-40: picking the entry that shows "Older one" loads that bridge (its name and member count)', got.name === older.name && got.members === older.members, JSON.stringify({ label, got, older }));
    // another tab's write: the storage event repaints the list
    await p.evaluate(() => { const k = 'se310-truss-backups', l = JSON.parse(localStorage.getItem(k)); const q = JSON.parse(JSON.stringify(l[0])); q.when = new Date(Date.now() + 2000).toISOString(); q.name = 'From another tab'; l.unshift(q); localStorage.setItem(k, JSON.stringify(l));
      window.dispatchEvent(new StorageEvent('storage', { key: k })); });
    check('BPD-40: another tab\'s write repaints the list', await p.evaluate(() => [...document.querySelectorAll('#backupSel option')].some(o => o.textContent.includes('From another tab'))));
    // an entry gone from the list since it was painted: a toast says so and nothing loads
    await p.click('#dockBtn').catch(() => {}); await p.waitForTimeout(200);
    const gone = await p.evaluate(() => { const k = 'se310-truss-backups', l = JSON.parse(localStorage.getItem(k)); const o = [...document.querySelectorAll('#backupSel option')].find(x => x.textContent.includes('Newer one'));
      const w = l.find(q => q.name === 'Newer one').when; localStorage.setItem(k, JSON.stringify(l.filter(q => q.when !== w))); return o ? o.textContent : ''; });
    const before = await p.evaluate(() => __dbg.S.name);
    await p.selectOption('#backupSel', { label: gone }); await p.waitForTimeout(600);
    const after = await p.evaluate(() => ({ name: __dbg.S.name, toast: document.getElementById('toast').textContent }));
    check('BPD-40: an entry no longer in the list loads nothing and says "That earlier bridge is no longer in the list."', !!gone && after.name === before && after.toast === 'That earlier bridge is no longer in the list.', JSON.stringify({ gone: gone.slice(0, 40), before, after }));
    check('BPD-40: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await c.close();
  });

  // RMA-53 (#604, TE-B-1436): the full search's Time limit is 0 (no limit) or 0.01 to 72 h, rounded to 0.01 h. A typed 0.0000001 becomes
  // 0.01 and the button reads 'Run for 0.01 h' (no exponent); out of range goes back to 0 and 'Run N designs'; a saved 1e-7 reloads as 0.01.
  await section('RMA-53 time limit box', async () => {
    const p = await openPage(b, srv.url, { width: 1400, height: 900 }); await waitRows(p);
    const dialog = async () => {
      await p.evaluate(() => { const bf = document.getElementById('bigFull'); if (bf) bf.remove(); document.getElementById('bigSearch').click(); });
      await p.waitForSelector('#bigFull', { state: 'attached', timeout: 240000 });
      await p.evaluate(() => document.getElementById('bigFull').click()); await p.waitForTimeout(300);
    };
    const type = async v => { await p.evaluate(v => { const h = document.getElementById('bigHrs'); h.value = v; h.dispatchEvent(new Event('change')); }, v); await p.waitForTimeout(150); };
    const read = () => p.evaluate(() => { const t = document.getElementById('bigModalText').textContent.replace(/\s+/g, ' ');
      return { S: __dbg.S.bigHours, box: document.getElementById('bigHrs').value, valid: document.getElementById('bigHrs').validity.valid, go: document.getElementById('bigGo').textContent, text: t }; });
    await dialog();
    await type('0.0000001'); let r = await read();
    check("RMA-53: a typed 0.0000001 h gives S.bigHours 0.01 and the button 'Run for 0.01 h'", r.S === 0.01 && r.go === 'Run for 0.01 h' && r.box === '0.01', JSON.stringify({ S: r.S, go: r.go, box: r.box }));
    check("RMA-53: no 'e-' in the button, the 'Runs for' line or 'Estimated time', and the box is valid", !/\de-?\d/.test(r.go + r.text) && /Runs for 0\.01 h/.test(r.text) && /Estimated time: 0\.01 h/.test(r.text) && r.valid, r.text.slice(0, 160));
    await type('0.333'); r = await read();
    check('RMA-53: 0.333 h rounds to 0.33 h', r.S === 0.33 && r.go === 'Run for 0.33 h', JSON.stringify({ S: r.S, go: r.go }));
    await type('2.5'); r = await read();
    check('RMA-53: 2.5 h stays 2.5 h', r.S === 2.5 && r.go === 'Run for 2.5 h', JSON.stringify({ S: r.S, go: r.go }));
    for (const v of ['-5', '1e9', '72.0001', '']) {
      await type(v); r = await read();
      check(`RMA-53: ${JSON.stringify(v)} goes back to 0 and 'Run N designs'`, r.S === 0 && /^Run [\d,]+ designs$/.test(r.go), JSON.stringify({ S: r.S, go: r.go }));
    }
    await type('72'); r = await read();
    check('RMA-53: 72 h stays 72 h', r.S === 72 && r.go === 'Run for 72 h', JSON.stringify({ S: r.S, go: r.go }));
    await p.evaluate(() => { const k = 'se310-truss-v5'; const s = JSON.parse(localStorage.getItem(k)); s.bigHours = 1e-7; localStorage.setItem(k, JSON.stringify(s)); });
    await p.reload(); await waitRows(p); await dialog(); r = await read();
    check("RMA-53: a saved bigHours of 1e-7 reloads as 0.01 h and 'Run for 0.01 h'", r.S === 0.01 && r.go === 'Run for 0.01 h', JSON.stringify({ S: r.S, go: r.go }));
    check('RMA-53: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // RMA-54 (#665, TE-B-1460): the ☰ dock's two pick lists are named by the captions you can see, and a pick from either one,
  // which closes the dock, sends focus back to ☰ (not to <body>). So does a press outside the dock, which only closes it (RMA-145, UI-W8).
  await section('RMA-54 dock pick lists: names and focus', async () => {
    const p = await openPage(b, srv.url, { width: 1400, height: 900 }); await waitRows(p);
    const open = async () => { await p.click('#dockBtn'); await p.waitForTimeout(200); };
    const where = () => p.evaluate(() => ({ hidden: document.getElementById('dockMenu').hidden, active: document.activeElement.id || document.activeElement.tagName }));
    const nameOf = async id => ((await p.locator('#' + id).ariaSnapshot()).split('\n')[0].match(/combobox "([^"]*)"/) || [])[1];
    await open();
    const names = { preset: await nameOf('presetSel'), backup: await nameOf('backupSel') };
    check("RMA-54: the preset list's name is its caption 'Start from a simple bridge'", names.preset === 'Start from a simple bridge', JSON.stringify(names));
    check("RMA-54: the backup list's name is its caption 'Go back to an earlier bridge'", names.backup === 'Go back to an earlier bridge', JSON.stringify(names));
    await p.focus('#presetSel'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(800);
    let r = await where();
    check('RMA-54: after a preset pick the dock is closed and focus is on ☰ (#dockBtn)', r.hidden && r.active === 'dockBtn', JSON.stringify(r));
    await open();
    await p.focus('#backupSel'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(800);
    r = await where();
    check('RMA-54: after a backup pick the dock is closed and focus is on ☰ (#dockBtn)', r.hidden && r.active === 'dockBtn', JSON.stringify(r));
    await open();
    const tgt = await p.evaluate(() => { for (const e of document.querySelectorAll('input[type=text], input[type=number], input:not([type])')) { const q = e.getBoundingClientRect(); if (!q.width || e.closest('#dock, #dockMenu')) continue; const x = q.left + q.width / 2, y = q.top + q.height / 2; if (document.elementFromPoint(x, y) === e) return { id: e.id, x, y }; } return null; });
    if (tgt) { await p.mouse.click(tgt.x, tgt.y); await p.waitForTimeout(200); }
    r = await where();
    check('RMA-54: a click outside the dock closes it and focus is on ☰ (#dockBtn), not where it was clicked', !!tgt && r.hidden && r.active === 'dockBtn', JSON.stringify({ tgt: tgt && tgt.id, r }));
    check('RMA-54: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // RMA-55 (#641, TE-B-1461): the Design name box is named by the caption you can see, 'Design name' (aria-labelledby, no second copy
  // of the words, no placeholder), in the v61 layout and the window layout; typing in it still renames the design; the row looks the same.
  await section('RMA-55 design name box', async () => {
    for (const shell of [false, true]) {
      const s2 = shell ? await serve(undefined, { shell: true }) : srv, L = shell ? 'window layout' : 'v61 layout';
      const p = await openPage(b, s2.url);
      const box = p.getByRole('textbox', { name: 'Design name', exact: true });
      check(`RMA-55 ${L}: #name's accessible name is 'Design name'`, await box.count() === 1 && await box.evaluate(e => e.id) === 'name', await p.locator('#name').ariaSnapshot());
      const r = await p.evaluate(() => { const e = document.getElementById('name'), c = document.getElementById(e.getAttribute('aria-labelledby') || '-'); return { cap: c ? c.textContent : null, capShown: !!c && c.checkVisibility(), al: e.getAttribute('aria-label'), ph: e.getAttribute('placeholder') }; });
      check(`RMA-55 ${L}: the name comes from the visible caption, no aria-label and no placeholder`, r.cap === 'Design name' && r.capShown && r.al === null && r.ph === null, JSON.stringify(r));
      await p.fill('#name', 'Bridge RMA55'); await p.waitForTimeout(200);
      check(`RMA-55 ${L}: typing in the box still renames the design`, await p.evaluate(() => __dbg.S.name) === 'Bridge RMA55');
      check(`RMA-55 ${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close(); if (shell) s2.close();
    }
  });

  // RMA-56 (#665, TE-B-1497): Esc with the ☰ dock open and focus inside it closes the dock and sends focus back to ☰ (#dockBtn),
  // not to <body>. Esc with focus on ☰ keeps it there; Esc with focus outside the dock closes it and leaves focus where it is.
  await section('RMA-56 Esc from the dock: focus', async () => {
    const p = await openPage(b, srv.url, { width: 1400, height: 900 }); await waitRows(p);
    const where = () => p.evaluate(() => ({ hidden: document.getElementById('dockMenu').hidden, active: document.activeElement.id || document.activeElement.tagName }));
    const open = async () => { if (await p.evaluate(() => document.getElementById('dockMenu').hidden)) { await p.click('#dockBtn'); await p.waitForTimeout(200); } };
    for (const id of ['presetSel', 'backupSel', 'swCompact', 'dockBtn']) {
      await open(); await p.focus('#' + id); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      const r = await where();
      check(`RMA-56: Esc from #${id} closes the dock and focus is on ☰ (#dockBtn)`, r.hidden && r.active === 'dockBtn', JSON.stringify(r));
    }
    await open();
    const tgt = await p.evaluate(() => { for (const e of document.querySelectorAll('input[type=number]')) { const q = e.getBoundingClientRect(); if (q.width && e.id && !e.closest('#dock, #dockMenu')) return e.id; } return null; });
    if (tgt) { await p.focus('#' + tgt); await p.keyboard.press('Escape'); await p.waitForTimeout(150); }
    const r = await where();
    check('RMA-56: Esc with focus outside the open dock closes it and leaves focus where it was', !!tgt && r.hidden && r.active === tgt, JSON.stringify({ tgt, r }));
    check('RMA-56: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // RMA-89 (#755, TE-B-2034): picking a row in the ☰ menu closes it and puts focus on ☰ (#dockBtn), not on <body>, before the row does
  // its own work: so focus is on ☰ while the file picker is open, after a good file, a file that isn't valid, and no file at all.
  // Build documents still takes focus into its dialog. Focus outside the menu stays put. setInputFiles, as filebad.mjs does.
  await section('RMA-89 a row picked in the ☰ menu: focus', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-rma89-'));
    const file = (name, text) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };
    const good = file('good.bridge.json', JSON.stringify({ format: 'se310-truss-bridge', version: 1, name: 'RMA89', savedAt: new Date().toISOString(), bridge: { name: 'RMA89', height: 47, panels: 4 } }));
    const bad = file('bad.bridge.json', 'not a bridge');
    for (const shell of [false, true]) {
      const L = shell ? 'window layout' : 'v61 layout';
      const p = await visitorPage(1400, 900, !shell);
      const where = () => p.evaluate(() => ({ hidden: document.getElementById('dockMenu').hidden, exp: document.getElementById('dockBtn').getAttribute('aria-expanded'), active: document.activeElement.id || document.activeElement.tagName }));
      const onMenu = r => r.hidden && r.exp === 'false' && r.active === 'dockBtn';
      // by keyboard only: Enter on ☰, focus on the row, Enter. Where focus was when the row's own button was clicked is kept too
      const pick = async id => {
        await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
        await p.evaluate(id => { window.__at = null; document.getElementById(id).addEventListener('click', () => { window.__at = document.activeElement.id || document.activeElement.tagName; }, { once: true, capture: true }); }, id);
        await p.focus(`#dockMenu [data-click="${id}"]`); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
        return p.evaluate(() => window.__at);
      };
      // a Save row asks for a file name first: that pop-up takes focus, Enter saves, and focus comes back to ☰ (RMA-66)
      const saveRow = async id => {
        const got = p.waitForEvent('download', { timeout: 10000 }).catch(() => null), at = await pick(id);
        const named = await p.evaluate(() => document.activeElement.id); await p.keyboard.press('Enter');
        const d = await got; await p.waitForTimeout(300); return [named === 'saveName' ? d : null, at];
      };
      // the sweep to open is the page's own, saved from the menu
      const [sw, swAt] = await saveRow('saveSweepFile');
      const goodSweep = path.join(tmp, 'good.sweep.json'); if (sw) await sw.saveAs(goodSweep);
      const r0 = await where();
      check(`RMA-89 ${L}: Save sweep file saves, and focus is on ☰`, !!sw && swAt === 'dockBtn' && onMenu(r0), JSON.stringify({ saved: !!sw, at: swAt, r: r0 }));
      for (const [id, what] of [['loadBridge', 'Open bridge file'], ['loadSweepFile', 'Open sweep file']]) {
        const at = await pick(id); let r = await where();
        check(`RMA-89 ${L}: ${what}, no file picked: the menu is closed and focus is on ☰, before the picker opens and after`, at === 'dockBtn' && onMenu(r), JSON.stringify({ at, r }));
        for (const [f, kind] of [id === 'loadBridge' ? [good, 'a good file'] : [goodSweep, 'a good file'], [bad, "a file that isn't valid"]]) {
          await pick(id); await p.setInputFiles('#filePick', f); await p.waitForTimeout(900);
          r = await where();
          const h = await p.evaluate(() => +__dbg.S.height);
          check(`RMA-89 ${L}: ${what}, ${kind}: focus is on ☰ afterwards`, onMenu(r) && h === 47, JSON.stringify({ r, h }));
        }
      }
      const [dl, at] = await saveRow('saveBridge');
      let r = await where();
      check(`RMA-89 ${L}: Save bridge file saves, and focus is on ☰`, !!dl && at === 'dockBtn' && onMenu(r), JSON.stringify({ saved: !!dl, at, r }));
      await pick('openDocs'); await p.waitForTimeout(400);
      const d = await p.evaluate(() => { const a = document.activeElement, m = a.closest('.modal, dialog, [role="dialog"]'); return { inDialog: !!m && !m.hidden, active: a.id || a.tagName, stable: __dbg.res.stable }; });
      check(`RMA-89 ${L}: Build documents moves focus into its dialog`, d.inDialog, JSON.stringify(d));
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      r = await where();
      check(`RMA-89 ${L}: closing the Build documents dialog brings focus back to ☰`, onMenu(r), JSON.stringify(r));
      // focus outside the open menu (a script or screen reader's click on a row doesn't move it) stays where it is
      await p.click('#dockBtn'); await p.waitForTimeout(150);
      const tgt = await p.evaluate(() => { const e = [...document.querySelectorAll('input[type=number], input[type=text]')].find(q => q.id && q.checkVisibility() && !q.closest('#dock, #dockMenu')); if (!e) return null; e.focus(); document.querySelector('#dockMenu [data-click="loadBridge"]').click(); return e.id; });
      await p.waitForTimeout(150); r = await where();
      check(`RMA-89 ${L}: focus outside the menu stays where it is when a row is picked`, !!tgt && r.hidden && r.active === tgt, JSON.stringify({ tgt, r }));
      // a click outside the menu closes it and does nothing else, so focus goes from the menu back to ☰ (RMA-145, UI-W8; in the window layout the open menu covers the text boxes: a list does)
      if (shell) await p.evaluate(() => __shell.setState('pip', 'W'));   // the small view's ▾ is that list; a first visit starts without it (UI-H9)
      await p.click('#dockBtn'); await p.waitForTimeout(150);
      const out = await p.evaluate(() => { for (const e of document.querySelectorAll('input[type=number], input[type=text], select')) { if (e.closest('#dock, #dockMenu')) continue; const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; if (q.width && document.elementFromPoint(x, y) === e) { return { what: e.id || e.getAttribute('aria-label') || e.tagName, x, y }; } } return null; });
      if (out) { await p.mouse.click(out.x, out.y); await p.waitForTimeout(200); }
      r = await where();
      check(`RMA-89 ${L}: a click outside the menu closes it and focus is on ☰, not where it was clicked`, !!out && onMenu(r), JSON.stringify({ out: out && out.what, r }));
      check(`RMA-89 ${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close();
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  // RMA-57 (#641, TE-B-1513): five Inputs boxes are named by the caption you can see once their row shows (aria-labelledby on the
  // existing span.lbl, no second copy of the words, no placeholder). The number box and its slider share the one caption; their roles
  // differ (spinbutton, slider). #fricK's row is hidden today, so the test un-hides it. A slider still moves its box and the drawing.
  await section('RMA-57 five Inputs boxes named by their captions', async () => {
    // since #711 (UIE-22) the slider is the pieces slider's value handle (#topEndSlider, #curveSlider); the native #topEndR / #curveR
    // stay hidden behind it, so the slider rows and the 'move the slider' steps below drive the new handle (the keys, as a person would)
    const want = [['topEnd', 'spinbutton', 'topEndLab', 'Δh · top chord at the desk edges'], ['topEndSlider', 'slider', 'topEndLab', 'Δh · top chord at the desk edges'],
      ['curve', 'spinbutton', 'curveLab', 'p · bottom chord at mid-span (mm)'], ['curveSlider', 'slider', 'curveLab', 'p · bottom chord at mid-span (mm)'],
      ['fricK', 'spinbutton', 'fricKLab', 'Brace friction stiffness (N/mm)']];
    for (const shell of [false, true]) {
      const s2 = shell ? await serve(undefined, { shell: true }) : srv, L = shell ? 'window layout' : 'v61 layout';
      const p = await openPage(b, s2.url);
      await p.evaluate(() => { document.querySelector('#topShape [data-v="parabola"]').click(); document.querySelector('#bottom [data-v="parabola"]').click(); document.getElementById('fricK').closest('.row').hidden = false; });
      // p's sweep (D) is on by default: on look A a swept row shows the stick's two ends, not the single-value handle, so ⇄ D goes off
      // first and the row shows its one value handle, the same single value the native range moved
      await p.evaluate(() => { const d = document.getElementById('swOnD'); if (d && d.checked) d.click(); });
      await p.waitForTimeout(300);
      for (const [id, role, lab, cap] of want) {
        const box = p.getByRole(role, { name: cap, exact: true });
        const n = await box.count();
        check(`RMA-57 ${L}: #${id} is ${role} '${cap}'`, n === 1 && await box.evaluate(e => e.id) === id, await p.locator('#' + id).ariaSnapshot());
        const r = await p.evaluate(([i, l]) => { const e = document.getElementById(i), c = document.getElementById(l); return { by: e.getAttribute('aria-labelledby'), cap: c ? c.textContent : null, capShown: !!c && c.checkVisibility(), al: e.getAttribute('aria-label'), ph: e.getAttribute('placeholder') }; }, [id, lab]);
        check(`RMA-57 ${L}: #${id}'s name comes from the visible caption #${lab}, no aria-label and no placeholder`, r.by === lab && r.cap === cap && r.capShown && r.al === null && r.ph === null, JSON.stringify(r));
      }
      for (const [sl, nb, v] of [['topEndSlider', 'topEnd', '12'], ['curveSlider', 'curve', '-20']]) {
        const before = await p.evaluate(() => document.getElementById('draw').innerHTML);
        await p.focus('#' + sl);
        for (let i = 0; i < 400; i++) { const n = +await p.getAttribute('#' + sl, 'aria-valuenow'); if (n === +v) break; await p.keyboard.press(n > +v ? 'ArrowLeft' : 'ArrowRight'); }
        await p.waitForTimeout(300);
        const r = await p.evaluate(([i, b0]) => ({ box: document.getElementById(i).value, S: __dbg.S[i], drew: document.getElementById('draw').innerHTML !== b0 }), [nb, before]);
        check(`RMA-57 ${L}: moving #${sl} to ${v} moves #${nb} and the drawing`, +r.box === +v && +r.S === +v && r.drew, JSON.stringify(r));
      }
      check(`RMA-57 ${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close(); if (shell) s2.close();
    }
  });

  // RMA-58 (#665, TE-B-1529): in the v61 layout the dock bar is filled with --accent, the global focus ring's colour, so the ring
  // on ☰ and the view switch vanished. Inside .dockbar the keyboard ring is now --accent-ink (the bar's text colour), same 2px width
  // and offset. A mouse click still shows no ring. In the window layout the bar isn't shown and ☰ lives in the top bar with the
  // shell's own ring, which this doesn't touch.
  await section('RMA-58 dock bar focus ring', async () => {
    for (const scheme of ['light', 'dark']) {
      const p = await openPage(b, srv.url, { width: 1400, height: 900 }); await p.emulateMedia({ colorScheme: scheme }); await waitRows(p);
      const ring = sel => p.evaluate(s => {
        const e = document.querySelector(s), bar = e.closest('.dockbar'), cs = getComputedStyle(e), probe = document.createElement('i');
        const rgb = v => { probe.style.color = ''; probe.style.color = v; document.body.appendChild(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; };
        const bs = getComputedStyle(bar);
        return { fv: e.matches(':focus-visible'), color: cs.outlineColor, style: cs.outlineStyle, width: cs.outlineWidth, offset: cs.outlineOffset,
          ink: rgb(bs.getPropertyValue('--accent-ink').trim()), accent: rgb(bs.getPropertyValue('--accent').trim()) };
      }, sel);
      // ☰ is the bar's rounded left end: its ring sits inside the button (offset -3px) so all of it lands on the bar's fill.
      for (const [sel, what, offset] of [['#dockBtn', '☰ (#dockBtn)', '-3px'], ['#viewSwitch [data-view][aria-checked="false"]', 'an unchecked view-switch button', '2px']]) {
        await p.keyboard.press('Tab'); await p.focus(sel); await p.waitForTimeout(100);
        const r = await ring(sel);
        check(`RMA-58 v61 ${scheme}: keyboard focus on ${what} draws its ring in the bar's --accent-ink, not --accent, offset ${offset}`, r.fv && r.style === 'solid' && r.width === '2px' && r.offset === offset && r.color === r.ink && r.color !== r.accent, JSON.stringify(r));
      }
      for (const sel of ['#viewSwitch [data-view][aria-checked="true"]', '#dockBtn']) {
        await p.click(sel); await p.waitForTimeout(150);
        const r = await ring(sel);
        check(`RMA-58 v61 ${scheme}: no ring after a mouse click on ${sel}`, !r.fv && r.style === 'none', JSON.stringify(r));
      }
      check(`RMA-58 v61 ${scheme}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close();
    }
    const s2 = await serve(undefined, { shell: true }), p = await openPage(b, s2.url);
    await p.keyboard.press('Tab'); await p.focus('#dockBtn'); await p.waitForTimeout(100);
    const r = await p.evaluate(() => { const e = document.getElementById('dockBtn'), cs = getComputedStyle(e); return { fv: e.matches(':focus-visible'), inBar: !!e.closest('.dockbar'), barShown: document.querySelector('.dockbar').checkVisibility(), width: cs.outlineWidth }; });
    check('RMA-58 window layout: the dock bar is not shown, ☰ is in the top bar and keeps the shell\'s 3px ring', r.fv && !r.inBar && !r.barShown && r.width === '3px', JSON.stringify(r));
    check('RMA-58 window layout: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close(); s2.close();
  });

  // RMA-140 (#218, TE-B-2270, WCAG 2.4.3 and 4.1.2): a person's press on ☰, by key or by mouse, opens the menu with focus on its first
  // item, and Esc gives it back to ☰. A click by script leaves focus where it was. The friction box is named by its caption, not its title.
  await section('RMA-140 ☰ opens on its first item; friction box name', async () => {
    const p = await visitorPage(1366, 768);
    const where = () => p.evaluate(() => { const m = document.getElementById('dockMenu'), a = document.activeElement;
      const first = [...m.querySelectorAll('summary, button, select, input, a[href]')].find(e => !e.disabled && e.checkVisibility());
      return { hidden: m.hidden, exp: document.getElementById('dockBtn').getAttribute('aria-expanded'), first: a === first, active: a.id || a.textContent.trim().slice(0, 30) || a.tagName }; });
    for (const [how, press] of [['Enter', () => p.keyboard.press('Enter')], ['Space', () => p.keyboard.press('Space')], ['a mouse press', () => p.click('#dockBtn')]]) {
      if (how !== 'a mouse press') await p.focus('#dockBtn');
      await press(); await p.waitForTimeout(150); let r = await where();
      check(`RMA-140: ${how} on ☰ opens the menu with focus on its first item`, !r.hidden && r.exp === 'true' && r.first, JSON.stringify(r));
      await p.keyboard.press('Escape'); await p.waitForTimeout(150); r = await where();
      check(`RMA-140: Esc after ${how} closes the menu and focus is on ☰`, r.hidden && r.exp === 'false' && r.active === 'dockBtn', JSON.stringify(r));
    }
    await p.focus('#shellNav [data-sw]'); await p.evaluate(() => { window.__was = document.activeElement; document.getElementById('dockBtn').click(); }); await p.waitForTimeout(150);
    const r = await where(), kept = await p.evaluate(() => document.activeElement === window.__was && window.__was !== document.body);
    check('RMA-140: a click on ☰ by script opens the menu and leaves focus where it was', !r.hidden && kept, JSON.stringify(r));
    await p.evaluate(() => document.getElementById('dockBtn').click());
    const box = p.locator('#fricMu'), name = await box.evaluate(e => { for (let q = e; q; q = q.parentElement) { if (q.tagName === 'DETAILS') q.open = true; } return document.getElementById(e.getAttribute('aria-labelledby') || '-')?.textContent; });
    const named = p.getByRole('spinbutton', { name: 'Table–balsa friction μ', exact: true });
    check("RMA-140: #fricMu's name is its caption 'Table–balsa friction μ', and its title stays", name === 'Table–balsa friction μ' && await named.count() === 1 && await named.evaluate(e => e.id) === 'fricMu' && /tilt it/.test(await box.getAttribute('title')), JSON.stringify([name, await box.ariaSnapshot()]));
    // a real <label for>, not only aria-labelledby: axe's label-title-only counts an aria-labelledby caption only while it is scrolled into view
    await p.evaluate(() => document.activeElement.blur()); await p.click('#fricMuLab');
    check('RMA-140: a click on the caption puts focus in the friction box (a <label for>)', await box.evaluate(e => document.activeElement === e && e.labels.length === 1 && e.labels[0].id === 'fricMuLab'));
    check('RMA-140: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // RMA-142 (#217, TE-B-2275, UI-W8): Tab or Shift+Tab out of the open ☰ menu closes it and leaves focus on the control it went to.
  // Tab from one item to the next leaves it open. Real keys, in the window layout.
  await section('RMA-142 Tab out of ☰ closes it', async () => {
    const s2 = await serve(undefined, { shell: true }), p = await openPage(b, s2.url);
    try {
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(300);
      const items = "[...document.querySelectorAll('#dockMenu :is(summary, button, select, input, a[href])')].filter(e => !e.disabled && e.tabIndex >= 0 && e.checkVisibility())";
      const where = () => p.evaluate(q => { const m = document.getElementById('dockMenu'), a = document.activeElement, all = eval(q);
        return { hidden: m.hidden, exp: document.getElementById('dockBtn').getAttribute('aria-expanded'), item: all.indexOf(a), items: all.length,
          outside: a !== document.body && a.id !== 'dockBtn' && !m.contains(a) && a.checkVisibility(), active: a.id || a.textContent.trim().slice(0, 30) || a.tagName }; }, items);
      const open = async () => { await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); return where(); };
      const closed = r => r.hidden && r.exp === 'false' && r.outside;
      let o = await open(); await p.keyboard.press('Tab'); await p.waitForTimeout(150); let r = await where();
      check('RMA-142: Tab from the first item to the second leaves the menu open', o.item === 0 && !r.hidden && r.exp === 'true' && r.item === 1, JSON.stringify([o, r]));
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      o = await open(); await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(150); r = await where();
      check('RMA-142: Shift+Tab from the first item closes the menu; focus is on the control outside', o.item === 0 && !o.hidden && closed(r), JSON.stringify([o, r]));
      if (!r.hidden) await p.evaluate(() => document.getElementById('dockBtn').click());
      await open(); await p.evaluate(q => eval(q).at(-1).focus(), items); o = await where(); await p.keyboard.press('Tab'); await p.waitForTimeout(150); r = await where();
      check('RMA-142: Tab from the last item closes the menu; focus is on the control outside', !o.hidden && o.item === o.items - 1 && closed(r), JSON.stringify([o, r]));
      check('RMA-142: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    } finally { await p.close(); s2.close(); }
  });

  // RMA-145 (#217, #234, TE-B-2289, UI-W8): a press outside the open ☰ menu closes it at the pointer-down and does nothing else: focus goes
  // back to ☰ with no ring, and the next press acts as usual. A press on the menu's own text leaves it open. Real presses, window layout.
  await section('RMA-145 a press outside ☰ only closes it', async () => {
    const s2 = await serve(undefined, { shell: true }), p = await openPage(b, s2.url);
    try {
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(300);
      const where = () => p.evaluate(() => { const a = document.activeElement, on = q => document.querySelector(q).getAttribute('aria-pressed') === 'true';
        return { hidden: document.getElementById('dockMenu').hidden, exp: document.getElementById('dockBtn').getAttribute('aria-expanded'), active: a.id || a.tagName, ring: a.matches(':focus-visible'), truss: on('#shellNav [data-go="truss"]'), ana: on('#shellNav [data-go="analysis"][aria-pressed]') }; });
      const mid = async q => { const r = await p.locator(q).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      const open = async () => { await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); return where(); };
      const o = await open(); await p.mouse.move(...await mid('#shellNav [data-go="analysis"][aria-pressed]')); await p.mouse.down(); const down = await where();
      await p.mouse.up(); await p.waitForTimeout(300); let r = await where();
      check("RMA-145: a press on 'Analysis' closes the open menu at the pointer-down", !o.hidden && o.truss && down.hidden && down.exp === 'false', JSON.stringify([o, down]));
      check('RMA-145: that press does nothing else: Truss stays, and focus is on ☰ with no ring', r.hidden && r.truss && !r.ana && r.active === 'dockBtn' && !r.ring, JSON.stringify(r));
      await p.mouse.click(...await mid('#shellNav [data-go="analysis"][aria-pressed]')); await p.waitForTimeout(300); r = await where();
      check("RMA-145: the next click on 'Analysis' goes there", r.ana && !r.truss, JSON.stringify(r));
      await open(); await p.mouse.click(...await mid('#presetLab')); await p.waitForTimeout(150); r = await where();
      check("RMA-145: a press on the menu's own text leaves it open", !r.hidden && r.exp === 'true', JSON.stringify(r));
      check('RMA-145: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    } finally { await p.close(); s2.close(); }
  });

  // RMA-61 (#215, TE-B-1625, step 8b-2): the page hook for a theme's packed pictures (src/pictures.js, UI-T4, ART-H1 to H5). The
  // Notebook pictures pack under their css path (notebook-calc/notebook-calc.css), so on Notebook + Calculator the drawing's books and
  // wood pile are the theme's (<svg class="te-drawpic">), TrussDrawPics is set, <style id="tePicCss"> holds pictures.css and
  // svg('load') is the packed text; Wireframe -> Notebook -> Wireframe clears them again and draws the built-in ones (data-builtin="1").
  await section('RMA-61 theme pictures hook', async () => {
    const s2 = await serve(undefined, { shell: true }), p = await openPage(b, s2.url);
    try {
      const look = () => p.evaluate(() => {
        const pic = n => { const e = document.querySelector(`#drawWrap [data-pic="${n}"]`); return e ? (e.getAttribute('data-builtin') || e.tagName) : 'none'; };
        const pc = document.getElementById('tePicCss');
        return { theme: document.getElementById('stage').dataset.theme, books: pic('books'), woodpile: pic('woodpile'), drawPics: 'TrussDrawPics' in window,
          api: !!(window.TrussPictures && TrussPictures.use && TrussPictures.svg && TrussPictures.light && TrussPictures.books && TrussPictures.tilt),
          picCss: pc ? pc.textContent : null, picCssCount: document.querySelectorAll('style#tePicCss').length, load: window.TrussPictures ? TrussPictures.svg('load') : 'no api' };
      });
      for (const id of ['wireframe', 'notebook-calc', 'wireframe']) {
        await p.evaluate(t => __shell.applyTheme(t), id); await p.waitForTimeout(700);
        const r = await look(), short = JSON.stringify(Object.assign({}, r, { picCss: r.picCss && r.picCss.length, load: r.load && r.load.length }));
        if (id === 'notebook-calc')
          check(`RMA-61 ${id}: the theme's books and wood pile are drawn, TrussDrawPics set, tePicCss there once and not empty, svg('load') is the packed picture`,
            r.theme === id && r.api && r.books === 'svg' && r.woodpile === 'svg' && r.drawPics && !!r.picCss && r.picCssCount === 1 && typeof r.load === 'string' && /^<svg[\s\S]*<\/svg>$/.test(r.load), short);
        else
          check(`RMA-61 ${id}: the drawing keeps its built-in books and wood pile, TrussDrawPics unset, tePicCss there once and empty, no category picture`,
            r.theme === id && r.api && r.books === '1' && r.woodpile === '1' && !r.drawPics && r.picCss === '' && r.picCssCount === 1 && r.load === null, short);
      }
      // ART-H5, ART-P3 (Graphics Designer's and the Future Vision Lead's MUST on #708 at 9b5e7e0): the PIP draws through the same
      // code, so a theme change repaints it too. With the PIP open and nothing else redrawn, Notebook -> Wireframe leaves no theme
      // picture in #pipDraw, and Wireframe -> Notebook draws the theme's.
      // UIE-24 part 2 (TE-B-1910, TE-B-1913): on Truss the PIP shows the other screen, the chart; the bridge drawing is in the PIP on Analysis
      await p.evaluate(() => __shell.go('analysis'));
      await p.evaluate(() => __shell.setState('pip', 'W')); await p.waitForTimeout(700);
      const pipPics = () => p.evaluate(() => { const s = document.getElementById('pipDraw'), w = document.getElementById('win-pip');
        return { open: !!w && !w.hidden && w.offsetWidth > 0, drawn: s ? s.childElementCount : -1, pics: s ? s.querySelectorAll('svg.te-drawpic').length : -1 }; });
      for (const id of ['notebook-calc', 'wireframe', 'notebook-calc', 'wireframe']) {
        await p.evaluate(t => __shell.applyTheme(t), id); await p.waitForTimeout(700);
        const r = await pipPics();
        check(`RMA-61 PIP after a switch to ${id}: ${id === 'wireframe' ? 'no theme picture left in #pipDraw' : "the theme's pictures in #pipDraw"}`,
          r.open && r.drawn > 0 && (id === 'wireframe' ? r.pics === 0 : r.pics > 0), JSON.stringify(r));
      }
      check('RMA-61: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    } finally { await p.close(); s2.close(); }
  });

  // RMA-59 (#641, TE-B-1549): 37 more Inputs boxes are named by the caption you can see (aria-labelledby on the row's existing span.lbl,
  // no aria-label, no placeholder, no second copy of the words), in the v61 layout and the window layout. A slider and its number box
  // share one caption (roles slider, spinbutton). #width and #width3d both read 'Bridge width (mm)', so that name finds exactly those
  // two boxes. #impDir, the 38th box of the #690 scan, has no visible caption of its own and is left out (PR). A slider still moves its box and the drawing.
  // RMA-65 (TE-B-1753, #696): since #711 (UIE-22) the sliders are on by default. Each native #<key>R stays in its row hidden, aria-hidden and
  // out of the Tab order, and the visible slider is the pieces slider's value handle #<key>Slider, named by reference to the same <key>Lab.
  // height and overlap are swept by default, so on look A their rows show the from/to handles ('<caption> from/to') instead of the value
  // handle: that's checked first, then their ⇄ goes off (as RMA-57 does for p) so each of the 9 rows shows its one value handle. Under
  // ?sliders=0 the checks on the native #<key>R are today's, unchanged.
  await section('RMA-59 37 Inputs boxes named by their captions', async () => {
    const pairs = [['height', 'h · height at mid-span'], ['botEnd', 'Δp · bottom chord at the desk edges'], ['panels', 'Panels across the span'],
      ['ratio', 'Panel width taper'], ['sideAngle', 'Angle of the sides'], ['deskPanels', 'Panels on each desk'], ['overlap', 'Overlap onto each desk'],
      ['supportOffset', 'Support distance from the desk edge'], ['bookLen', 'Book length (mm)']];
    const singles = [['bookWidth', 'Book width (mm)'], ['bookThick', 'Book thickness (mm)'], ['tableThick', 'Table top thickness (mm)'],
      ['braceDepth', 'Brace depth below the top (mm)'], ['mBook1', 'Book 1 (kg)'], ['mBook2', 'Book 2 (kg)'], ['FS', 'Factor of safety'],
      ['nTruss', 'Side trusses'], ['width', 'Bridge width (mm)', 2], ['deflLimit', 'Deflection limit (mm)'], ['minOverlap', 'Min. overlap on desk (mm)'],
      ['E', 'E (MPa)'], ['rho', 'Density (kg/m³)'], ['sigT', 'σ tension (MPa)'], ['sigC', 'σ crushing (MPa)'], ['bS', 'Stick b (mm)'], ['hS', 'Stick h (mm)'],
      ['tilt3d', 'Tilt in y (°, + leans in)'], ['width3d', 'Bridge width (mm)', 2]];
    const want = [...pairs.flatMap(([id, cap]) => [[id + 'R', 'slider', id + 'Lab', cap], [id, 'spinbutton', id + 'Lab', cap]]), ...singles.map(([id, cap, same]) => [id, 'spinbutton', id + 'Lab', cap, same])];
    check('RMA-59: the list holds 37 boxes (the 38 of the scan less #impDir)', want.length === 37, String(want.length));
    // with the sliders on, a pair's visible slider is #<key>Slider (same role, caption and label id); #<key>R is checked as hidden below
    const wantOn = want.map(w => (w[1] === 'slider' ? [w[0].replace(/R$/, 'Slider'), ...w.slice(1)] : w));
    for (const on of [true, false]) for (const shell of [false, true]) {
      const s2 = shell ? await serve(undefined, { shell: true }) : srv, L = (shell ? 'window layout' : 'v61 layout') + (on ? '' : ', ?sliders=0');
      const p = await openPage(b, on ? s2.url : s2.url + (s2.url.includes('?') ? '&' : '?') + 'sliders=0');
      await p.evaluate(() => { document.querySelector('#bottom [data-v="parabola"]').click(); document.querySelector('#deskMode [data-v="length"]').click(); document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); });
      await p.waitForTimeout(300);
      if (on) {
        // the swept rows (height and overlap by default): the shown from/to handles' names start with the row's caption
        const sw = await p.evaluate(ps => ps.map(([k, cap]) => { const el = document.querySelector(`.te-slider[data-for="${k}"]`); if (!el) return [k, 'no slider']; const v = el.querySelector('.th[data-end="val"]'); if (v && v.checkVisibility()) return null;
          const ends = [...el.querySelectorAll('.th[data-end="from"], .th[data-end="to"]')].filter(t => t.checkVisibility()).map(t => t.getAttribute('aria-label') || ''); return [k, ends.length === 2 && ends.every(n => n.startsWith(cap + ' ')), ends]; }).filter(Boolean), pairs);
        check(`RMA-65 ${L}: a swept pair's shown from/to handles are named '<caption> from/to' (${sw.map(x => x[0]).join(', ') || 'none swept'})`, sw.every(x => x[1] === true), JSON.stringify(sw));
        // then ⇄ off for those rows, so every row shows its one value handle
        // (the row's ⇄ is the app's own switch for that dimension, as swBox(DIMVARS[key].sw) in 30-drawing.js: height H, overlap O -> #swVaryOv)
        const swBoxId = { height: 'swOnH', botEnd: 'swOnQ', overlap: 'swVaryOv', supportOffset: 'swOnS', panels: 'swOnN', ratio: 'swOnR', sideAngle: 'swOnA' };
        await p.evaluate(ids => ids.forEach(i => { const cb = document.getElementById(i); if (cb && cb.checked) cb.click(); }), sw.map(x => swBoxId[x[0]]).filter(Boolean));
        await p.waitForTimeout(300);
      }
      for (const [id, role, lab, cap, same] of on ? wantOn : want) {
        const ids = await p.getByRole(role, { name: cap, exact: true }).evaluateAll(es => es.map(e => e.id));
        const ok = same ? ids.length === 2 && ids.includes('width') && ids.includes('width3d') : ids.length === 1 && ids[0] === id;
        check(`RMA-59 ${L}: #${id} is ${role} '${cap}'${same ? ' (with the other Bridge width box)' : ''}`, ok, ids.join(',') + ' ' + await p.locator('#' + id).ariaSnapshot());
        const r = await p.evaluate(([i, l]) => { const e = document.getElementById(i), c = document.getElementById(l); return { by: e.getAttribute('aria-labelledby'), cap: c ? c.textContent : null, capShown: !!c && c.checkVisibility(), boxShown: e.checkVisibility(), al: e.getAttribute('aria-label'), ph: e.getAttribute('placeholder') }; }, [id, lab]);
        check(`RMA-59 ${L}: #${id}'s name comes from the visible caption #${lab}, no aria-label and no placeholder`, r.by === lab && r.cap === cap && r.capShown && r.boxShown && r.al === null && r.ph === null, JSON.stringify(r));
      }
      if (on) for (const [k] of pairs) {
        const r = await p.evaluate(k => { const e = document.getElementById(k + 'R'); return { by: e.getAttribute('aria-labelledby'), hidden: e.hidden, shown: e.checkVisibility(), ah: e.getAttribute('aria-hidden'), ti: e.tabIndex }; }, k);
        check(`RMA-65 ${L}: the native #${k}R keeps aria-labelledby ${k}Lab but is hidden, aria-hidden and out of the Tab order`, r.by === k + 'Lab' && r.hidden && !r.shown && r.ah === 'true' && r.ti === -1, JSON.stringify(r));
      }
      const before = await p.evaluate(() => document.getElementById('draw').innerHTML);
      await p.evaluate(() => { const r = document.getElementById('heightR'); r.value = '60'; r.dispatchEvent(new Event('input', { bubbles: true })); });
      await p.waitForTimeout(300);
      const r = await p.evaluate(b0 => ({ box: document.getElementById('height').value, S: __dbg.S.height, drew: document.getElementById('draw').innerHTML !== b0 }), before);
      check(`RMA-59 ${L}: moving #heightR to 60 moves #height and the drawing`, +r.box === 60 && +r.S === 60 && r.drew, JSON.stringify(r));
      check(`RMA-59 ${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close(); if (shell) s2.close();
    }
  });

  // BPD-44 (#667, UI-K4): F6 to the picture (Truss 2D #drawWrap, Truss 3D #c3d, Analysis 3D #c3Canvas) shows a 3 px ring in --te-focus drawn
  // INSIDE the picture's edge (each fills the whole stage, so a ring outside it sat under the windows); a mouse click shows none; #drawWrap is named;
  // the F6 order is UI-K1's (the picture comes after Inputs and before the view control)
  await section('BPD-44 the picture ring', async () => {
    const VIEWS = { 'Truss 2D': '#drawWrap', 'Truss 3D': '#c3d', 'Analysis 3D': '#c3Canvas' };
    for (const [w, h] of [[1366, 768], [390, 844]]) for (const [view, sel] of Object.entries(VIEWS)) {
      const p = await visitorPage(w, h);   // the balsaPixel window layout (F6 and the stage are the shell's)
      await settle(p, 400);
      if (view === 'Truss 3D') await p.evaluate(() => { const s = document.querySelector('#shellNav [data-sw="t:3"]'); if (s) s.click(); });
      if (view === 'Analysis 3D') { await p.evaluate(() => { const s = document.querySelector('[data-sw="t:2"]'); if (s) s.click(); __shell.go('analysis'); }); await settle(p, 400);
        await p.evaluate(() => { const s = document.querySelector('[data-sw="a:3"]'); if (s) s.click(); }); }
      await settle(p, 1200);
      const tag = `BPD-44 ${w}x${h} ${view}`;
      const where = () => { const a = document.activeElement; if (!a || a === document.body) return 'body';
        if (a.matches('#drawWrap, #c3d, #c3Canvas, #tradeCanvas')) return 'pic'; if (a.closest('#shellNav, #navTabBox')) return 'bar'; if (a.closest('#resCard')) return 'card';
        if (a.closest('.navpad, .navcube')) return 'ctl'; if (a.closest('#win-inputs') || (a.closest('.tabE') && a.closest('.tabE').dataset.tab === 'inputs')) return 'inputs';
        if (a.closest('#win-view') || (a.closest('.tabE') && a.closest('.tabE').dataset.tab === 'view')) return 'view';
        if (a.closest('#win-drawing') || (a.closest('.tabE') && a.closest('.tabE').dataset.tab === 'drawing')) return 'drawing';
        if (a.closest('#win-sweep') || (a.closest('.tabE') && a.closest('.tabE').dataset.tab === 'sweep')) return 'sweep';
        if (a.closest('#win-pip') || (a.dataset && a.dataset.tab === 'pip')) return 'pip'; if (a.id === 'infoBtn') return 'info'; return a.id || a.tagName; };
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      const seen = [];
      for (let k = 0; k < 12; k++) { await p.keyboard.press('F6'); seen.push(await p.evaluate(where)); if (k > 0 && seen[k] === seen[0]) break; }
      const round = seen.slice(0, seen.lastIndexOf(seen[0]) > 0 ? seen.lastIndexOf(seen[0]) : seen.length);
      const iP = round.indexOf('pic'), order = round.join(' > ');
      check(`${tag}: F6 reaches the picture (${sel})`, iP >= 0, order);
      // UI-K1: top bar, results card, Inputs, the picture, the view control, ... (no change to the order)
      check(`${tag}: F6 order is UI-K1's (bar first, the picture after card / Inputs and right before the view control)`,
        round[0] === 'bar' && iP > round.indexOf('card') && iP > round.indexOf('inputs') && (round.indexOf('ctl') < 0 || round.indexOf('ctl') === iP + 1), order);
      while (await p.evaluate(where) !== 'pic' && seen.length < 30) { await p.keyboard.press('F6'); seen.push('x'); }
      const ring = () => p.evaluate(s => { const e = document.querySelector(s), c = getComputedStyle(e);
        const probe = document.createElement('i'); probe.style.color = 'var(--te-focus)'; document.getElementById('stage').appendChild(probe); const focus = getComputedStyle(probe).color; probe.remove();
        return { active: document.activeElement === e, fv: e.matches(':focus-visible'), w: c.outlineWidth, style: c.outlineStyle, off: parseFloat(c.outlineOffset), color: c.outlineColor, focus, shadow: c.boxShadow }; }, sel);
      const k = await ring();
      const inset = /inset/.test(k.shadow) && k.shadow.includes(k.focus);
      check(`${tag}: F6 on the picture: a 3 px ring drawn inside its edge in --te-focus`,
        k.active && k.fv && ((k.style !== 'none' && k.w === '3px' && k.off < 0 && k.color === k.focus) || inset), JSON.stringify(k));
      // a mouse click on a free part of the picture: no ring
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      const pt = await p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect();
        for (let y = r.bottom - 20; y > r.top + 20; y -= 17) for (let x = r.left + 20; x < r.right - 20; x += 23) { const t = document.elementFromPoint(x, y);
          if (t && (t === e || (e.contains(t) && !t.closest('button, input, select, a, .navpad, .navcube, .dimpop, .infobox, [tabindex]:not(#drawWrap)')))) return { x, y }; }
        return null; }, sel);
      if (pt) { await p.mouse.click(pt.x, pt.y); await settle(p, 200); }
      const m = await ring();
      check(`${tag}: a mouse click on the picture shows no ring`, !!pt && !m.fv && (m.style === 'none' || m.w === '0px' || !m.active), JSON.stringify({ pt, ...m }));
      if (view === 'Truss 2D') {
        const nm = await p.evaluate(() => document.getElementById('drawWrap').getAttribute('aria-label'));
        const byRole = await p.getByRole('group', { name: '2D drawing of the bridge', exact: true }).count();
        check(`${tag}: #drawWrap is named '2D drawing of the bridge' (the inner svg keeps its own label)`, nm === '2D drawing of the bridge' && byRole === 1
          && await p.evaluate(() => document.getElementById('draw').getAttribute('aria-label') === 'Truss side view with member forces'), JSON.stringify({ nm, byRole }));
      }
      check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close();
    }
  });

  // RMA-63 (#641, TE-B-1739): #impDir (3D, which way the chords bow) is named by the caption you can see, 'bow direction' (the UI
  // Designer's words), as visible text inside the trio's existing <label>, the way 'bow α' and 'sway β' name theirs: no aria-label, and
  // neither its title nor an option's words is the name. Both layouts, light and dark. Then a scan of every visible input, select and
  // textarea in #inputsPane (every group open, both curved chords, the brace friction row shown) reads each name from Chromium's
  // accessibility tree: none is left with no name (1 on the base, #impDir), so #641 can close.
  await section('RMA-63 #impDir named by its caption', async () => {
    for (const shell of [false, true]) for (const scheme of ['light', 'dark']) {
      const s2 = shell ? await serve(undefined, { shell: true }) : srv, L = `${shell ? 'window layout' : 'v61 layout'} ${scheme}`;
      const p = await openPage(b, s2.url, { width: 1366, height: 768 }); await p.emulateMedia({ colorScheme: scheme });
      await p.evaluate(() => { document.querySelector('#topShape [data-v="parabola"]').click(); document.querySelector('#bottom [data-v="parabola"]').click();
        document.getElementById('fricK').closest('.row').hidden = false; document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }); });
      await p.waitForTimeout(300);
      const ids = await p.getByRole('combobox', { name: 'bow direction', exact: true }).evaluateAll(es => es.map(e => e.id));
      check(`RMA-63 ${L}: #impDir is combobox 'bow direction'`, ids.length === 1 && ids[0] === 'impDir', ids.join(',') + ' ' + await p.locator('#impDir').ariaSnapshot());
      const r = await p.evaluate(() => { const e = document.getElementById('impDir'), l = e.closest('label');
        return { inLabel: !!l && l.parentElement.id === 'imperfVals', cap: l ? [...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : null,
          shown: e.checkVisibility(), al: e.getAttribute('aria-label'), by: e.getAttribute('aria-labelledby'), title: e.title, opts: [...e.options].map(o => o.textContent) }; });
      check(`RMA-63 ${L}: the name is the visible text in the trio's own <label>, no aria-label or aria-labelledby; title and options unchanged`,
        r.inLabel && r.cap === 'bow direction' && r.shown && r.al === null && r.by === null && r.title === 'Which way the chords bow' && r.opts.join('|') === 'bow out|bow in', JSON.stringify(r));
      for (const [id, cap] of [['impAlpha', 'bow α'], ['impBeta', 'sway β']]) {
        const n = await p.getByRole('spinbutton', { name: cap, exact: true }).evaluateAll(es => es.map(e => e.id));
        check(`RMA-63 ${L}: the trio's #${id} is still spinbutton '${cap}'`, n.length === 1 && n[0] === id, n.join(','));
      }
      const cdp = await p.context().newCDPSession(p);
      const boxes = await p.evaluate(() => [...document.querySelectorAll('#inputsPane input, #inputsPane select, #inputsPane textarea')]
        .filter(e => e.type !== 'hidden' && e.checkVisibility()).map((e, i) => { e.dataset.rma63 = i; return { i, id: e.id || e.tagName }; }));
      const unnamed = [];
      for (const x of boxes) {
        const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-rma63="${x.i}"]')` });
        const { node } = await cdp.send('DOM.describeNode', { objectId: result.objectId });
        const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { backendNodeId: node.backendNodeId, fetchRelatives: false });
        const ax = nodes[0];
        if (!ax.ignored && !(ax.name && ax.name.value && ax.name.value.trim())) unnamed.push(`#${x.id} (${ax.role && ax.role.value})`);
      }
      await cdp.detach();
      check(`RMA-63 ${L}: a scan of the ${boxes.length} visible boxes in #inputsPane finds 0 with no name`, boxes.length > 50 && unnamed.length === 0, unnamed.join(', ') || String(boxes.length));
      // 'Bridge width (mm)' still names #width and #width3d (the UI Designer: one value, no separate caption for #width3d)
      const w = await p.getByRole('spinbutton', { name: 'Bridge width (mm)', exact: true }).evaluateAll(es => es.map(e => e.id).sort());
      check(`RMA-63 ${L}: 'Bridge width (mm)' still names #width and #width3d`, w.join(',') === 'width,width3d', w.join(','));
      // the pick list still works: bow in turns the saved direction to -1
      await p.selectOption('#impDir', '-1'); await p.waitForTimeout(200);
      check(`RMA-63 ${L}: picking 'bow in' still sets the bow direction`, await p.evaluate(() => __dbg.S.d3.imperf.dir) === -1);
      check(`RMA-63 ${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close(); if (shell) s2.close();
    }
  });

  // RMA-68 (UI-K4, TE-B-1776, QA TE-B-1772): in the window layout, keyboard focus on the Members tab's Download CSV shows all four
  // edges of its focus ring in every built-in theme. In the two Notebook + Calculator themes the top edge (dashed 3 px, 4 px out) was
  // drawn under the frame of the window above #memPanel. Found on the real pixels by the ring's own paint: the same clip with focus
  // and with focus taken away; a column counts when one of the edge's rows changes (so a shadow on its own isn't the ring).
  await section('RMA-68 Members Download CSV ring shows on all four sides', async () => {
    const s2 = await serve(undefined, { shell: true });
    try {
      const sel = '#memPanel [data-act="members-csv"]';
      const p0 = await openPage(b, s2.url, { width: 1366, height: 768 });
      const themes = await p0.evaluate(() => [...document.querySelectorAll('#themeSel option')].map(o => o.value).filter(v => v && v !== 'og' && v !== 'file'));
      await p0.close();
      check('RMA-68: the five built-in themes are in the list', ['wireframe', 'blueprint', 'notebook-calc', 'notebook-calc-gen', 'notebook-calc-calc'].every(t => themes.includes(t)), themes.join(','));
      for (const scheme of ['light', 'dark']) for (const th of themes) {
        const L = `${th} ${scheme}`;
        const p = await openPage(b, s2.url, { width: 1366, height: 768 }); await p.emulateMedia({ colorScheme: scheme });
        await p.evaluate(th => { const s = document.getElementById('themeSel'); s.value = th; s.dispatchEvent(new Event('change', { bubbles: true })); }, th);
        await p.waitForTimeout(300);
        await p.evaluate(() => __shell.go('analysis'));
        await p.waitForFunction(() => document.querySelector('#trackTabs [data-t="mem"]'));
        await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
        await p.waitForFunction(s => { const x = document.querySelector(s); return x && x.getClientRects().length && !document.getElementById('memPanel').hidden; }, sel);
        await p.focus(sel); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
        const g = await p.evaluate(s => { const e = document.activeElement, cs = getComputedStyle(e), r = e.getBoundingClientRect(), o = parseFloat(cs.outlineOffset) || 0, w = parseFloat(cs.outlineWidth) || 0;
          return { ok: e === document.querySelector(s) && e.matches(':focus-visible') && cs.outlineStyle !== 'none' && w > 0,
            x0: Math.floor(r.left - o - w) - 2, y0: Math.floor(r.top - o - w) - 2, x1: Math.ceil(r.right + o + w) + 2, y1: Math.ceil(r.bottom + o + w) + 2, w: Math.ceil(w) }; }, sel);
        check(`RMA-68 ${L}: Download CSV has keyboard focus with a ring`, g.ok, JSON.stringify(g));
        const clip = { x: g.x0, y: g.y0, width: g.x1 - g.x0, height: g.y1 - g.y0 };
        const on = (await p.screenshot({ clip })).toString('base64');
        await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(200);
        const off = (await p.screenshot({ clip })).toString('base64');
        const e = await p.evaluate(async ([on, off, bw]) => {
          const px = async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
            const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
          const A = await px(on), B = await px(off), W = A.width, H = A.height;
          const d = (x, y) => { const i = (y * W + x) * 4; return Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 60; };
          const band = bw + 3, m = bw + 6, xs = [], ys = []; for (let x = m; x < W - m; x++) xs.push(x); for (let y = m; y < H - m; y++) ys.push(y);
          const any = (f) => { for (let i = 0; i < band; i++) if (f(i)) return true; return false; };
          const share = (list, f) => +(list.filter(f).length / list.length).toFixed(2);
          return { top: share(xs, x => any(i => d(x, i))), bottom: share(xs, x => any(i => d(x, H - 1 - i))), left: share(ys, y => any(i => d(i, y))), right: share(ys, y => any(i => d(W - 1 - i, y))) };
        }, [on, off, g.w]);
        // a dashed ring paints about 2/3 of each edge's columns, a solid one all of them; the old Notebook top edge painted none
        check(`RMA-68 ${L}: the ring's top edge shows (not under the window above #memPanel), as much as its bottom edge does`,
          e.top >= 0.5 && e.top >= e.bottom * 0.75, JSON.stringify(e));
        check(`RMA-68 ${L}: the ring's left, right and bottom edges show`, e.bottom >= 0.5 && e.left >= 0.5 && e.right >= 0.5, JSON.stringify(e));
        check(`RMA-68 ${L}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
        await p.close();
      }
    } finally { s2.close(); }
  });

  // BPD-49 (#697, UI-W3, UI-W16, UI-W19, UI-A24): on EVERY Analysis screen, 2D and 3D, the chart and every tab, View options sits on the
  // right edge, 8 px (±1) under the view control's box (the 2D pad, the cube, or the curve's pad), or 12 px under the top bar's band
  // when no view control shows; it overlaps no other window, edge tab, the view control, the bar or the results card; the Drawing /
  // Chart key window (or its tab) starts at or below View options' bottom + 8; Inputs (open) starts at top0, alone on the left edge.
  // At 1366x768, 1857x960 and 1024x600 (UI-W15: a window that doesn't fit opens smaller on the same edge), Notebook + Calculator and
  // Wireframe, light, with Inputs open and as its tab. Red on the base in 2D (View options at x 12 there), green after.
  await section('BPD-49 View options on the right on every Analysis screen', async () => {
      const screens = [['2', 'trade'], ['2', 'hist'], ['2', 'curve'], ['2', 'mem'], ['3', 'trade'], ['3', 'hist'], ['3', 'curve'], ['3', 'mem']];
      // BPD-49 update (TE-B-1807): also 1024x560 (the sweep bar check), and Notebook + Calculator dark at two sizes (the ring check)
      const runs = [];
      for (const [w, h] of [[1366, 768], [1857, 960], [1024, 600], [1024, 560]]) runs.push(['notebook-calc', 'light', w, h], ['wireframe', 'light', w, h]);
      runs.push(['notebook-calc', 'dark', 1366, 768], ['notebook-calc', 'dark', 1024, 600]);
      // BPD-49 update 2 (TE-B-1816): the Design history check also in Blueprint light and at 1440x900 (Design history screens only)
      for (const [w, h] of [[1366, 768], [1440, 900], [1857, 960], [1024, 600]]) runs.push(['blueprint', 'light', w, h, 'hist']);
      runs.push(['notebook-calc', 'light', 1440, 900, 'hist'], ['wireframe', 'light', 1440, 900, 'hist']);
      for (const [theme, scheme, w, h, only] of runs) {
        const p = await visitorPage(w, h); await p.emulateMedia({ colorScheme: scheme }); await settle(p, 400);
        await p.evaluate(t => __shell.applyTheme(t), theme); await settle(p, 300);
        await p.evaluate(() => { __shell.state.pipFirst = 2; __shell.go('analysis'); }); await settle(p, 500);
        // at least one row in Design history, so its newest Load is on the page
        await p.evaluate(() => document.getElementById('logDesign').click()); await settle(p, 300);
        for (const iSt of ['W', 'T']) {
          await p.evaluate(v => __shell.setState('inputs', v), iSt); await settle(p, 300);
          for (const [dim, tab] of screens) {
            if (only && tab !== only) continue;
            const L = `BPD-49 ${theme}${scheme === 'dark' ? ' dark' : ''} ${w}x${h} Analysis ${dim}D ${tab}, Inputs ${iSt === 'W' ? 'open' : 'as its tab'}`;
            if (tab === 'trade') await p.evaluate(d => document.querySelector(`#chartDimDock [data-cd="${d === '3' ? 'c3' : 'trade'}"]`).click(), dim);
            await p.evaluate(t => document.querySelector(`#trackTabs [data-t="${t}"]`).click(), tab);
            await p.mouse.move(w / 2, h - 2); await settle(p, 400);
            const m = await p.evaluate(() => {
              const box = e => { if (!e || e.hidden || e.closest('[hidden]') || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom, id: e.id || e.dataset.tab || e.className } : null; };
              const V = document.getElementById('win-view'), v = box(V), vt = box(document.querySelector('.tabE[data-tab="view"]'));
              const vcs = [...document.querySelectorAll('#stage .navpad, #stage .navcube')].map(box).filter(Boolean);
              const others = [...document.querySelectorAll('#stage [id^="win-"]')].filter(e => e !== V).map(box).filter(Boolean)
                .concat([...document.querySelectorAll('#stage .tabE')].filter(e => e.dataset.tab !== 'view').map(box).filter(Boolean));
              const bar = box(document.getElementById(__shell.state.bar === 'T' ? 'navTabBox' : 'shellNav')), card = box(document.getElementById('resCard'));
              const top0 = Math.max(bar ? bar.b : 0, 44, card ? card.b : 46) + 8;
              return { vw: innerWidth, tab: __dbg.S.tab, v: v || vt, open: !!v, vcs, others, bar, card, top0,
                d: box(document.getElementById('win-drawing')) || box(document.querySelector('.tabE[data-tab="drawing"]')),
                i: box(document.getElementById('win-inputs')), it: box(document.querySelector('.tabE[data-tab="inputs"]')) };
            });
            const ov = (a, c) => !!a && !!c && a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5;
            const vc = m.vcs.length ? m.vcs.reduce((a, c) => (c.b > a.b ? c : a)) : null;
            check(`${L}: View options (or its tab) is on screen`, !!m.v, JSON.stringify({ tab: m.tab }));
            if (!m.v) continue;
            check(`${L}: UI-W3, UI-A24: View options' left edge is in the right half of the stage, 12 px in from the right edge`, m.v.l >= m.vw / 2 && Math.abs(m.vw - m.v.r - 12) < 1, JSON.stringify({ vw: m.vw, v: m.v }));
            check(`${L}: UI-W19: View options' top is 8 px (±1) under the view control, or 12 px under the band with none`,
              vc ? Math.abs(m.v.t - (vc.b + 8)) <= 1 : Math.abs(m.v.t - (m.top0 - 8 + 12)) <= 1, JSON.stringify({ v: m.v, vc, top0: m.top0 }));
            const hit = m.others.filter(o => ov(m.v, o)).concat(m.vcs.filter(o => ov(m.v, o)), [m.bar, m.card].filter(o => ov(m.v, o)));
            check(`${L}: UI-W16: View options overlaps no window, edge tab, view control, the bar or the results card`, hit.length === 0, JSON.stringify({ v: m.v, hit }));
            check(`${L}: UI-W19: the Drawing / Chart key window (or its tab) starts at or below View options' bottom + 8`, !m.d || m.d.t >= m.v.b + 8 - 0.5, JSON.stringify({ v: m.v, d: m.d }));
            if (iSt === 'W') check(`${L}: UI-W16: Inputs is alone on the left edge, from top0`, !!m.i && Math.abs(m.i.t - m.top0) <= 1 && m.i.r <= m.v.l, JSON.stringify({ i: m.i, top0: m.top0, v: m.v }));
            // BPD-49 update (TE-B-1807, CI run 49491907290): View options ends 8 px above the sweep bar's top when they share a column
            const sw = m.others.find(o => o.id === 'win-sweep');
            check(`${L}: UI-W15, UI-W16: View options' bottom + 8 is at or above the sweep bar's top`, !sw || sw.l >= m.v.r || m.v.l >= sw.r || m.v.b + 8 <= sw.t + 0.5, JSON.stringify({ v: m.v, sw }));
            // QA's MUST on #728 (WCAG 2.4.11): every Design history control, brought into view the way focus does, is itself at its centre,
            // never under View options or its tab; BPD-49 update 2 (TE-B-1816, UI Designer's MUST, UI-A24, UI-W16): nor under Inputs (its
            // window open, or its edge tab), and the page starts 8 px right of it
            if (tab === 'hist') {
              const hid = await p.evaluate(() => {
                const out = [], V = document.getElementById('win-view'), vt = document.querySelector('.tabE[data-tab="view"]');
                const I = document.getElementById('win-inputs'), it = document.querySelector('.tabE[data-tab="inputs"]');
                const cs = [...document.querySelectorAll('#fsFill > [data-panel="hist"] :is(button, input)')].filter(c => c.getClientRects().length && !c.closest('[hidden]'));
                for (const c of cs) {
                  c.focus(); const r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
                  if (e === c || c.contains(e)) continue;
                  out.push({ c: c.id || 'h' + (c.dataset.h || '') + 'b' + (c.dataset.b || ''), x: Math.round(x), y: Math.round(y), hit: e ? (e.closest('[id]') || e).id || e.className : null, underView: !!e && (V.contains(e) || (!!vt && vt.contains(e))), underInputs: !!e && ((!!I && I.contains(e)) || (!!it && it.contains(e))) });
                }
                // Log current design: its four corners (1 px in) and the middle of each of its four ring sides (box + outline offset + width)
                // are clear of Inputs, its tab, View options and its tab
                const win = e => !!e && [I, it, V, vt].some(w => w && w.contains(e)), lg = document.getElementById('logDesign'), bad = [];
                let ring = 0;
                if (lg && lg.getClientRects().length) {
                  lg.focus(); const r = lg.getBoundingClientRect(), st = getComputedStyle(lg);
                  ring = st.outlineStyle === 'none' ? 0 : (parseFloat(st.outlineOffset) || 0) + (parseFloat(st.outlineWidth) || 0);
                  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, o = Math.max(1, ring - 1);
                  const pts = [['tl', r.left + 1, r.top + 1], ['tr', r.right - 1, r.top + 1], ['bl', r.left + 1, r.bottom - 1], ['br', r.right - 1, r.bottom - 1],
                    ['ring-l', r.left - o, cy], ['ring-r', r.right + o, cy], ['ring-t', cx, r.top - o], ['ring-b', cx, r.bottom + o]];
                  for (const [k, x, y] of pts) { const e = document.elementFromPoint(x, y); if (!e || win(e)) bad.push({ k, x: Math.round(x), y: Math.round(y), hit: e ? (e.closest('[id]') || e).id || e.className : null }); }
                }
                const hp = document.querySelector('#fsFill > [data-panel="hist"]'), pl = hp ? hp.getBoundingClientRect().left : null;
                const ir = I && I.getClientRects().length && !I.closest('[hidden]') ? I.getBoundingClientRect().right : 0, tr = it && !it.hidden && it.getClientRects().length ? it.getBoundingClientRect().right : 0;
                if (document.activeElement) document.activeElement.blur();
                return { n: cs.length, out, lg: !!lg, ring, bad, pl, iRight: Math.max(ir, tr) };
              });
              check(`${L}: WCAG 2.4.11, UI-W16 (QA and UI Designer MUSTs on #728): every Design history control's centre hits itself (none under View options, Inputs or their tabs)`, hid.n > 1 && hid.out.length === 0, JSON.stringify({ n: hid.n, out: hid.out.slice(0, 3) }));
              check(`${L}: UI-W16, UI-K4 (TE-B-1816): Log current design's four corners and four ring sides are clear of Inputs, View options and their tabs`, hid.lg && hid.bad.length === 0, JSON.stringify({ ring: hid.ring, bad: hid.bad.slice(0, 4) }));
              check(`${L}: UI-A24 (TE-B-1816): the Design history page starts at or right of Inputs' (window or tab) right edge + 8`, hid.pl !== null && hid.pl >= hid.iRight + 8 - 0.5, JSON.stringify({ pl: hid.pl, iRight: hid.iRight }));
            }
            // QA's MUST on #728 (UI-K4): in Notebook + Calculator every View options control's ring box (its box + outline offset + width)
            // sits inside #win-view .s-bd, so all four sides of the 3 px dashed ring show
            if (theme === 'notebook-calc' && m.open) {
              const rb = await p.evaluate(() => {
                const bd = document.querySelector('#win-view > .s-bd'), B = bd.getBoundingClientRect(), out = []; let n = 0;
                for (const c of bd.querySelectorAll('button, input, select, summary')) {
                  if (!c.getClientRects().length || c.closest('[hidden]') || c.disabled) continue;
                  c.focus(); if (document.activeElement !== c) continue;
                  const r = c.getBoundingClientRect(); if (!(r.width > 0)) continue; n++;
                  const st = getComputedStyle(c); if (st.outlineStyle === 'none') continue;
                  const e = (parseFloat(st.outlineOffset) || 0) + (parseFloat(st.outlineWidth) || 0);
                  if (r.top - e < B.top - 0.5 || r.bottom + e > B.bottom + 0.5 || r.left - e < B.left - 0.5 || r.right + e > B.right + 0.5)
                    out.push({ c: c.id || c.textContent.trim().slice(0, 16), top: Math.round(r.top - e - B.top), bottom: Math.round(B.bottom - r.bottom - e) });
                }
                if (document.activeElement) document.activeElement.blur();
                return { n, out };
              });
              check(`${L}: UI-K4 (QA MUST on #728): every View options control's ring sits inside the window's body`, rb.n > 0 && rb.out.length === 0, JSON.stringify({ n: rb.n, out: rb.out.slice(0, 3) }));
            }
          }
        }
        check(`BPD-49 ${theme}${scheme === 'dark' ? ' dark' : ''} ${w}x${h}: no page errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
        await p.close();
      }
  });

  // BPD-52 (TE-B-1823, #697, UI-K4, WCAG 2.4.11/2.4.7): the Design history page scrolls in its own box (#fsFill > [data-panel="hist"],
  // BPD-49) at 1024x600 and 1024x560. QA (TE-B-1820) found a real Tab walk down, then Shift+Tab back up, cut one side of a focus ring
  // in 10 of 18 layouts: going up, Log current design and Clear history lost the TOP side; going down, the last Load (and the Compare
  // radio) lost the BOTTOM side. With 4 designs logged, on Analysis 2D and 3D > Design history, in Notebook + Calculator, Wireframe and
  // Blueprint light and Notebook + Calculator dark, at 1024x600, 1024x560 and 1366x768, Inputs open and as its tab: Tab from Log
  // current design to the last control on the page, then Shift+Tab back to Log current design; after each press the focused control's
  // ring box (its box + outline-offset + outline-width) lies inside the scroller's client box, top and bottom (the sides QA found cut);
  // a left or right cut is printed as a note (the history table's own .tablewrap, out of this row). Red on f314f1b, green after.
  await section('BPD-52 Design history keeps every focus ring whole', async () => {
      const runs = [];
      for (const [w, h] of [[1024, 600], [1024, 560], [1366, 768]]) runs.push(['notebook-calc', 'light', w, h], ['wireframe', 'light', w, h], ['blueprint', 'light', w, h], ['notebook-calc', 'dark', w, h]);
      let scrolled = 0, walks = 0; const sides = [];
      for (const [theme, scheme, w, h] of runs) {
        const p = await visitorPage(w, h); await p.emulateMedia({ colorScheme: scheme }); await settle(p, 400);
        await p.evaluate(t => __shell.applyTheme(t), theme); await settle(p, 300);
        await p.evaluate(() => __shell.go('analysis')); await settle(p, 500);
        for (const ana of ['2d', '3d']) {
          await p.evaluate(a => document.querySelector(`#anaSwitch [data-ana="${a}"]`).click(), ana); await settle(p, 600);
          await p.evaluate(() => document.querySelector('#trackTabs [data-t="hist"]').click()); await settle(p, 300);
          // 4 designs in the history (logged by hand; the 3D pass adds 4 more, which only makes the page longer)
          for (let k = 0; k < 4; k++) { await p.evaluate(h => { const e = document.getElementById('height'); e.value = String(h); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('logDesign').click(); }, (ana === '2d' ? 60 : 80) + k); await settle(p, 120); }   // each has its own height: a bridge like the newest row isn't added again (RMA-108)
          for (const iSt of ['W', 'T']) {
            await p.evaluate(v => __shell.setState('inputs', v), iSt); await settle(p, 300);
            await p.evaluate(() => document.querySelector('#trackTabs [data-t="hist"]').click());
            await p.mouse.move(w / 2, h - 2); await settle(p, 400);
            const L = `BPD-52 ${theme}${scheme === 'dark' ? ' dark' : ''} ${w}x${h} Analysis ${ana.toUpperCase()} Design history, Inputs ${iSt === 'W' ? 'open' : 'as its tab'}`;
            const info = await p.evaluate(() => {
              const hp = document.querySelector('#fsFill > [data-panel="hist"]'); if (!hp) return null;
              hp.scrollTop = 0;
              const cs = [...hp.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])')].filter(c => c.getClientRects().length && !c.closest('[hidden]') && !c.disabled);
              return { n: cs.length, last: cs.length ? (cs[cs.length - 1].id || cs[cs.length - 1].textContent.trim()) : null, scrolls: [hp, hp.querySelector('.tablewrap')].some(e => e.scrollHeight > e.clientHeight + 1) };   // the page, or its list alone (UIE-36, #918)
            });
            check(`${L}: the Design history page is in #fsFill with its controls`, !!info && info.n >= 6, JSON.stringify(info));
            if (!info || info.n < 6) continue;
            if (info.scrolls) scrolled++;
            // one press, then where the focused control's ring is against the scroller's client box
            const ringAt = () => p.evaluate(() => {
              const hp = document.querySelector('#fsFill > [data-panel="hist"]'), a = document.activeElement;
              if (!hp || !a || !hp.contains(a)) return { inside: false, id: a ? a.id || a.tagName : null };
              const cs = [...hp.querySelectorAll('button, input, select, a[href], [tabindex]:not([tabindex="-1"])')].filter(c => c.getClientRects().length && !c.closest('[hidden]') && !c.disabled);
              const H = hp.getBoundingClientRect(), left = H.left + hp.clientLeft, right = left + hp.clientWidth; let top = H.top + hp.clientTop, bottom = top + hp.clientHeight;
              // where only the list scrolls (UIE-36, #918), a control in it must also show inside the list's box, under its pinned header row
              const tw = a.closest('.tablewrap');
              if (tw && tw.scrollHeight > tw.clientHeight + 1) { const T = tw.getBoundingClientRect(); top = Math.max(top, tw.querySelector('thead').getBoundingClientRect().bottom); bottom = Math.min(bottom, T.top + tw.clientTop + tw.clientHeight); }
              const r = a.getBoundingClientRect(), st = getComputedStyle(a), e = st.outlineStyle === 'none' ? 0 : (parseFloat(st.outlineOffset) || 0) + (parseFloat(st.outlineWidth) || 0);
              const cut = [];
              if (r.top - e < top - 0.5) cut.push('top ' + (r.top - e - top).toFixed(1));
              if (r.bottom + e > bottom + 0.5) cut.push('bottom ' + (bottom - r.bottom - e).toFixed(1));
              // the sides are only noted, not checked: a cut there comes from the table running wider than its own .tablewrap (3D rows
              // at 1366x768, Inputs as its tab, Wireframe / Blueprint, already on f314f1b), not from this scroller, and is reported apart
              const side = [];
              if (r.left - e < left - 0.5) side.push('left ' + (r.left - e - left).toFixed(1));
              if (r.right + e > right + 0.5) side.push('right ' + (right - r.right - e).toFixed(1));
              return { inside: true, id: a.id || (a.type === 'radio' ? 'radio' + a.dataset.b : a.textContent.trim() + (a.dataset.h || a.dataset.b || '')), idx: cs.indexOf(a), last: cs.indexOf(a) === cs.length - 1, ring: e, cut, side, st: hp.scrollTop };
            });
            // the app saves a copy about 15 s after changes settle and re-draws the table, which can drop focus to <body> (a test-timing case, not
            // the ring): a walk cut short that way starts again, at most 3 times; the ring results are from the walk that ran to the end
            let down = [], up = [], ringSeen = false, reachedLast = false, back = false, dropped = 0; const lostAt = [];
            for (let tryN = 0; tryN < 3; tryN++) {
              down = []; up = []; reachedLast = false; back = false; let lost = false;
              await p.focus('#logDesign'); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab'); await settle(p, 80);
              let r = await ringAt(); ringSeen = r.ring > 0;
              if (r.cut.length) down.push(r);
              if (r.side && r.side.length) sides.push(L + ' ' + r.id + ' ' + r.side.join(','));
              for (let k = 0; k < 40; k++) {
                await p.keyboard.press('Tab'); await settle(p, 60); r = await ringAt();
                if (!r.inside) { lost = true; lostAt.push(r.id); break; }
                if (r.ring > 0) ringSeen = true;
                if (r.cut.length) down.push(r);
                if (r.side.length) sides.push(L + ' ' + r.id + ' ' + r.side.join(','));
                if (r.last) { reachedLast = true; break; }
              }
              for (let k = 0; k < 40; k++) {
                await p.keyboard.press('Shift+Tab'); await settle(p, 60); r = await ringAt();
                if (!r.inside) { lost = true; lostAt.push(r.id); break; }
                if (r.cut.length) up.push(r);
                if (r.side.length) sides.push(L + ' ' + r.id + ' ' + r.side.join(','));
                if (r.id === 'logDesign') { back = true; break; }
              }
              if (!lost) break;
              dropped++; await settle(p, 300);
            }
            walks++;
            check(`${L}: the walk is by keyboard with a ring showing, Tab reaches the last control and Shift+Tab comes back to Log current design`, ringSeen && reachedLast && back, JSON.stringify({ ringSeen, reachedLast, back, dropped, lostAt, last: info.last }));
            check(`${L}: UI-K4, WCAG 2.4.11 (TE-B-1820): going DOWN (Tab) every focused control's ring lies inside the scroller`, down.length === 0, JSON.stringify(down.slice(0, 3)));
            check(`${L}: UI-K4, WCAG 2.4.11 (TE-B-1820): going UP (Shift+Tab) every focused control's ring lies inside the scroller`, up.length === 0, JSON.stringify(up.slice(0, 3)));
            await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
          }
        }
        check(`BPD-52 ${theme}${scheme === 'dark' ? ' dark' : ''} ${w}x${h}: no page errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
        await p.close();
      }
      check('BPD-52: the Design history page, or its list, scrolls in its own box in at least 12 walked layouts (the case is tested)', scrolled >= 12, String(scrolled));
      check('BPD-52: all 48 layouts were walked', walks === 48, String(walks));
      if (sides.length) console.log(`note  BPD-52: ${new Set(sides).size} ring side(s) cut on the LEFT or RIGHT (not checked here; the table is wider than its .tablewrap): ${[...new Set(sides)].slice(0, 4).join(' | ')}`);
  });

  // BPD-50 (#698, TE-B-1792, UI-A24, UI-S6): Analysis 2D > Members uses all the height it has and only the table scrolls, never the page.
  // At 1366x768, 1440x900, 1857x960 and 1024x600, Notebook + Calculator and Wireframe, light and dark, Inputs as its tab (each size's
  // default) and, at 1366x768 and 1024x600, open: 2D and 3D (Side truss) each show at least 3 whole rows (UI Designer, TE-B-2033: the
  // help line folds only when fewer than 3 would show, so 2D and 3D may differ; no rule compares them); the document is exactly the
  // window's height; the list's scroller (#memWrap, or #memPanel when a short height makes the whole tab scroll) ends 8 px (±1) above the
  // Sweep bar's top, or above the stage's bottom with the bar as its tab; no part of the list is under a window, edge tab, the bar or the
  // results strip; a wheel over the table scrolls #memWrap and not the page. Red on 17aa790 in 2D, green after.
  await section('BPD-50 Members uses all the height it has', async () => {
      const runs = [];
      for (const [w, h] of [[1366, 768], [1440, 900], [1857, 960], [1024, 600]]) for (const theme of ['notebook-calc', 'wireframe']) for (const scheme of ['light', 'dark']) runs.push([theme, scheme, w, h, 'T']);
      runs.push(['notebook-calc', 'light', 1366, 768, 'W'], ['wireframe', 'light', 1366, 768, 'W'], ['notebook-calc', 'light', 1024, 600, 'W']);
      for (const [theme, scheme, w, h, iSt] of runs) {
        const L = `BPD-50 ${theme}${scheme === 'dark' ? ' dark' : ''} ${w}x${h}${iSt === 'W' ? ', Inputs open' : ''}`;
        const p = await visitorPage(w, h); await p.emulateMedia({ colorScheme: scheme }); await settle(p, 300);
        await p.evaluate(t => __shell.applyTheme(t), theme); await settle(p, 200);
        await p.evaluate(() => __shell.go('analysis')); await settle(p, 400);
        const got = {};
        for (const ana of ['2d', '3d']) {
          await p.evaluate(a => document.querySelector(`#anaSwitch [data-ana="${a}"]`).click(), ana); await settle(p, 300);
          await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
          await p.waitForFunction(() => { const m = document.getElementById('memPanel'); return m && !m.hidden && document.querySelector('#memWrap tbody tr'); });
          await p.evaluate(v => __shell.setState('inputs', v), iSt); await p.mouse.move(w / 2, 2); await settle(p, 500);
          got[ana] = await p.evaluate(() => {
            const box = document.getElementById('memPanel'), w = document.getElementById('memWrap'), short = box.dataset.short === '1';
            const sc = (short ? box : w).getBoundingClientRect(), wr = w.getBoundingClientRect(), H = innerHeight;
            const rect = e => { if (!e || e.hidden || !e.getClientRects().length || getComputedStyle(e).position !== 'absolute') return null; const q = e.getBoundingClientRect(); return q.width >= 2 && q.height >= 2 ? { l: q.left, t: q.top, r: q.right, b: q.bottom, id: e.id || e.className } : null; };
            const obs = [...document.getElementById('stage').children].map(rect).filter(Boolean);
            const sw = obs.find(o => o.id === 'win-sweep') || obs.find(o => o.id === 'tabE b');
            const head = w.querySelector('thead'), top = head ? head.getBoundingClientRect().bottom : wr.top;
            const rows = [...w.querySelectorAll('tbody tr')].filter(r => { const q = r.getBoundingClientRect(); return q.top >= top - 0.5 && q.bottom <= wr.bottom + 0.5; }).length;
            // the list as drawn: the scroller's box, clipped by #memPanel when the whole tab scrolls
            const bx = box.getBoundingClientRect(), vis = { l: Math.max(wr.left, bx.left), t: Math.max(wr.top, bx.top), r: Math.min(wr.right, bx.right), b: Math.min(wr.bottom, bx.bottom) };
            const ov = obs.filter(o => vis.l < o.r - 0.5 && o.l < vis.r - 0.5 && vis.t < o.b - 0.5 && o.t < vis.b - 0.5).map(o => o.id);
            return { rows, short, sh: document.scrollingElement.scrollHeight, H, scB: sc.bottom, swT: sw ? sw.t : null, swId: sw ? sw.id : null, ov, vis };
          });
        }
        const [g2, g3] = [got['2d'], got['3d']];
        check(`${L}: UI-A24: Analysis > Members shows at least 3 whole rows in 2D and in 3D (Side truss)`, g2.rows >= 3 && g3.rows >= 3, JSON.stringify({ d2: g2.rows, d3: g3.rows }));
        for (const [D, g] of [['2D', g2], ['3D', g3]]) {
          check(`${L} ${D}: UI-A24: the page never scrolls (scrollingElement.scrollHeight = innerHeight)`, g.sh === g.H, JSON.stringify({ sh: g.sh, H: g.H }));
          const want = g.swT !== null && g.swT < g.H - 8 ? g.swT - 8 : g.H - 8;
          check(`${L} ${D}: UI-A24: the list's scroller ends 8 px (±1) above the Sweep bar (or its tab)`, Math.abs(g.scB - want) <= 1, JSON.stringify({ scB: g.scB, want, sw: g.swId, short: g.short }));
          check(`${L} ${D}: UI-A24, UI-W16: no part of the list is under a window, edge tab, the bar or the results strip`, g.ov.length === 0, JSON.stringify({ ov: g.ov, vis: g.vis }));
        }
        // a wheel over the table (back in 2D) scrolls the table, not the page
        await p.evaluate(() => document.querySelector('#anaSwitch [data-ana="2d"]').click()); await settle(p, 400);
        await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click()); await settle(p, 400);
        // (on a short height the whole tab scrolls inside #memPanel first, so the table's bottom is in view)
        const c = await p.evaluate(() => { const m = document.getElementById('memWrap'); m.scrollIntoView({ block: 'nearest' }); const r = m.getBoundingClientRect(), bx = document.getElementById('memPanel').getBoundingClientRect();
          window.__wheelOn = null; addEventListener('wheel', e => { const t = e.target; window.__wheelOn = t.tagName.toLowerCase() + (t.id ? '#' + t.id : ''); }, { capture: true, passive: true, once: true });
          return { x: r.left + r.width / 2, y: Math.min(r.bottom, bx.bottom) - 12, s0: m.scrollTop }; });
        // #1039: one wheel only (a second would hide a lost first one), then wait for the scroll itself, up to 5 s, not a fixed time; the
        // settle after it leaves time for a page that scrolls too, or a table that jumps back, before the one reading that counts
        // #1039: the small view opens near the centre once, then slides home (UI-H9); until it is home it can lie over the table and take the
        // wheel, so wait for that first. If it never gets home the wheel is sent anyway and the check fails with its own message
        await p.waitForFunction(() => !document.querySelector('#win-pip.pip-away, #win-pip.pip-slide'), null, { timeout: 10000 }).catch(() => {});
        await p.mouse.move(c.x, c.y); await p.mouse.wheel(0, 240);
        const moved = await p.waitForFunction(s0 => document.getElementById('memWrap').scrollTop > s0, c.s0, { timeout: 5000 }).then(() => true, () => false); await settle(p, 400);
        const wh = await p.evaluate(() => ({ s: document.getElementById('memWrap').scrollTop, page: document.scrollingElement.scrollTop, y: scrollY }));
        const whOk = wh.s > c.s0 && wh.page === 0 && wh.y === 0;
        // on a failure only: did the wheel arrive and on what, what is under the pointer now, and could the table scroll at all
        const why = whOk ? null : await p.evaluate(({ x, y }) => {
          const m = document.getElementById('memWrap'), bx = document.getElementById('memPanel'), r = e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(v => Math.round(v * 10) / 10); };
          const chain = []; for (let e = document.elementFromPoint(x, y); e && e !== document.body; e = e.parentElement) chain.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''));
          return { at: [x, y], under: chain.join(' < ') || null, wheelOn: window.__wheelOn, table: r(m), sh: m.scrollHeight, ch: m.clientHeight, overflow: getComputedStyle(m).overflowY,
            panel: r(bx), short: bx.dataset.short === '1', panelTop: bx.scrollTop, panelSh: bx.scrollHeight, panelCh: bx.clientHeight };
        }, c);
        check(`${L}: UI-A24: a wheel over the table scrolls #memWrap, not the page`, whOk, JSON.stringify({ before: c.s0, after: wh, moved, ...why }));
        check(`${L}: no page errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
        await p.close();
      }
  });

  // BPD-50 update (TE-B-1826, QA MUST #731 7753985322): Design facts (hand-check) stays open when the person opens it. On e39db50 and
  // efb9c24 a click or Enter on its summary closed it again at once at 1366x768 Wireframe, 1366x768 Notebook + Calculator with Inputs
  // open and 1024x600: the click made the shell hide its menus, the body observer ran memFit in the next frame, and memFit's short-height
  // step closed it. 2D and 3D (Side truss), Wireframe, Notebook + Calculator and Blueprint light, 1366x768, 1440x900, 1024x600 and
  // 1024x560, Inputs as its tab and open: opened by click and by Enter, it is open after 2 frames, after a forced re-draw
  // (__dbg.drawTrackers()) and after a window resize; while it is open the list shows 3 rows or the tab scrolls inside #memPanel
  // (data-short) and the page never scrolls; closed again by click, the list gets its room back. Red on efb9c24, green after.
  await section('BPD-50 Design facts stays open when the person opens it', async () => {
    const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
    let shortSeen = 0;
      for (const [w, h] of [[1366, 768], [1440, 900], [1024, 600], [1024, 560]]) {
        // one page per size (the sweep builds once); each theme and Inputs state is set on it in turn
        const p = await visitorPage(w, h); await p.emulateMedia({ colorScheme: 'light' }); await settle(p, 300);
        await p.evaluate(() => __shell.go('analysis')); await settle(p, 400);
        for (const theme of ['wireframe', 'notebook-calc', 'blueprint']) for (const iSt of ['T', 'W']) {
          const L = `BPD-50 facts ${theme} ${w}x${h}${iSt === 'W' ? ', Inputs open' : ', Inputs as its tab'}`;
          await p.evaluate(t => __shell.applyTheme(t), theme); await settle(p, 200);
          for (const ana of ['2d', '3d']) {
            await p.evaluate(a => document.querySelector(`#anaSwitch [data-ana="${a}"]`).click(), ana); await settle(p, 300);
            await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
            await p.waitForFunction(() => { const m = document.getElementById('memPanel'); return m && !m.hidden && document.querySelector('#memWrap tbody tr'); });
            await p.evaluate(v => __shell.setState('inputs', v), iSt); await p.mouse.move(w / 2, 2); await settle(p, 500);
            const st = () => p.evaluate(() => {
              const box = document.getElementById('memPanel'), f = box.querySelector('.mv-facts'), mw = document.getElementById('memWrap');
              const head = mw.querySelector('thead'), top = head ? head.getBoundingClientRect().bottom : mw.getBoundingClientRect().top, wb = mw.getBoundingClientRect().bottom;
              const rows = [...mw.querySelectorAll('tbody tr')].filter(r => { const q = r.getBoundingClientRect(); return q.top >= top - 0.5 && q.bottom <= wb + 0.5; }).length;
              return { open: !!(f && f.open), short: box.dataset.short === '1', rows, hw: mw.clientHeight, sh: document.scrollingElement.scrollHeight, H: innerHeight, y: scrollY };
            });
            const D = `${L} ${ana.toUpperCase()}`, s0 = await st();
            check(`${D}: Design facts starts closed`, !s0.open, JSON.stringify(s0));
            for (const how of ['click', 'Enter']) {
              if (how === 'click') await p.click('#memPanel .mv-facts summary');
              else { await p.focus('#memPanel .mv-facts summary'); await p.keyboard.press('Enter'); }
              await frames(p); const a = await st();
              check(`${D}: opened by ${how}, Design facts is open after 2 frames`, a.open, JSON.stringify(a));
              await p.evaluate(() => __dbg.drawTrackers()); await frames(p); const r = await st();
              check(`${D}: opened by ${how}, it stays open after a re-draw (__dbg.drawTrackers())`, r.open, JSON.stringify(r));
              await resizeTo(p, w, h - 24, 350); await resizeTo(p, w, h, 450);
              const z = await st();
              check(`${D}: opened by ${how}, it stays open after a window resize`, z.open, JSON.stringify(z));
              check(`${D}: opened by ${how}, the list shows 3 rows or the tab scrolls inside #memPanel (data-short), and the page never scrolls`, (z.short || z.rows >= 3) && z.sh === z.H && z.y === 0, JSON.stringify(z));
              if (z.short) shortSeen++;
              await p.click('#memPanel .mv-facts summary'); await frames(p); const c = await st();
              check(`${D}: closed again by click (after ${how}), the list gets its room back`, !c.open && c.short === s0.short && c.hw >= s0.hw - 1 && c.rows >= s0.rows, JSON.stringify({ before: s0, after: c }));
            }
          }
        }
        check(`BPD-50 facts ${w}x${h}: no page errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
        await p.close();
      }
      check('BPD-50 facts: at least one size makes the open Design facts scroll the tab (step 3 is tested)', shortSeen > 0, String(shortSeen));
  });

  // BPD-50 update 2 (TE-B-1833, QA MUST #731 7758828268): in the short state (#memPanel scrolls), a change elsewhere on the page must
  // not move #memPanel's scroll, and the focused grid cell stays in view. On fd750ab memFit put the non-short box back first on every
  // style / hidden / data-state change outside #memPanel, and that reset the scroll (QA: 212 to 50, 105 to 0). 2D and 3D (Side truss)
  // > Members; Wireframe, Notebook + Calculator, Blueprint light and Notebook dark; 1024x600, 1024x560 and 1366x768; Inputs open and
  // as its tab; Design facts open and closed. Keyboard only: Tab into the grid, Down x4, then one style change outside #memPanel
  // (a style on #stage, then a hidden toggle on an element outside it), 2 frames each: the focused cell, ring included, is still inside
  // the visible part of #memWrap (under its pinned header) and of #memPanel, the scroll didn't drop, and the page never scrolls.
  // Once while a sweep runs (5 samples). Red on fd750ab, green after.
  await section('BPD-50 short-state scroll kept', async () => {
    const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
    // where the focused cell is against what can be seen of it: #memWrap's client box under its pinned header, and #memPanel's client box
    const look = p => p.evaluate(() => {
      const box = document.getElementById('memPanel'), mw = document.getElementById('memWrap'), a = document.activeElement;
      const inGrid = !!(a && a.closest && a.closest('#memTbl tbody'));
      const cs = a ? getComputedStyle(a) : null, ring = cs ? Math.max(0, (parseFloat(cs.outlineWidth) || 0) + (parseFloat(cs.outlineOffset) || 0)) : 0;
      const q = a ? a.getBoundingClientRect() : { top: 0, bottom: 0 };
      const cl = e => { const r = e.getBoundingClientRect(); return { t: r.top + e.clientTop, b: r.top + e.clientTop + e.clientHeight }; };
      const head = mw.querySelector('thead'), W = cl(mw), B = cl(box);
      const vt = Math.max(W.t + (head ? head.getBoundingClientRect().height : 0), B.t), vb = Math.min(W.b, B.b);
      return { inGrid, short: box.dataset.short === '1', bTop: Math.round(box.scrollTop), wTop: Math.round(mw.scrollTop), ct: Math.round(q.top - ring), cb: Math.round(q.bottom + ring), vt: Math.round(vt), vb: Math.round(vb),
        seen: inGrid && q.top - ring >= vt - 0.5 && q.bottom + ring <= vb + 0.5, y: scrollY, sh: document.scrollingElement.scrollHeight, H: innerHeight };
    });
    let shortScrolled = 0, sweepDone = false;
      for (const [w, h] of [[1024, 600], [1024, 560], [1366, 768]]) {
        const p = await visitorPage(w, h); await p.emulateMedia({ colorScheme: 'light' }); await settle(p, 300);
        await p.evaluate(() => __shell.go('analysis')); await settle(p, 400);
        await p.evaluate(() => { const d = document.createElement('div'); d.id = 'bpd50Outside'; d.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px'; document.body.appendChild(d); });
        for (const [theme, scheme] of [['wireframe', 'light'], ['notebook-calc', 'light'], ['blueprint', 'light'], ['notebook-calc', 'dark']]) for (const iSt of ['T', 'W']) {
          await p.emulateMedia({ colorScheme: scheme }); await p.evaluate(t => __shell.applyTheme(t), theme); await settle(p, 200);
          for (const ana of ['2d', '3d']) for (const facts of [false, true]) {
            const D = `BPD-50 scroll ${theme}${scheme === 'dark' ? ' dark' : ''} ${w}x${h}${iSt === 'W' ? ', Inputs open' : ', Inputs as its tab'} ${ana.toUpperCase()}, Design facts ${facts ? 'open' : 'closed'}`;
            await p.evaluate(a => document.querySelector(`#anaSwitch [data-ana="${a}"]`).click(), ana); await settle(p, 300);
            await p.evaluate(() => document.querySelector('#trackTabs [data-t="mem"]').click());
            await p.waitForFunction(() => { const m = document.getElementById('memPanel'); return m && !m.hidden && document.querySelector('#memWrap tbody tr'); });
            await p.evaluate(v => __shell.setState('inputs', v), iSt); await p.mouse.move(w / 2, 2); await settle(p, 500);
            // keyboard only: Design facts by Enter on its summary, then Tab into the grid and Down x4
            await p.focus('#memPanel .mv-facts summary');
            if ((await p.evaluate(() => document.querySelector('#memPanel .mv-facts').open)) !== facts) { await p.keyboard.press('Enter'); await frames(p); }
            for (let i = 0; i < 12 && !(await p.evaluate(() => !!document.activeElement.closest('#memTbl tbody'))); i++) await p.keyboard.press('Tab');
            for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowDown');
            await frames(p); const s0 = await look(p);
            check(`${D}: Tab and Down x4 put focus on a grid cell that is in view`, s0.seen, JSON.stringify(s0));
            await p.evaluate(() => { const s = document.getElementById('stage'); s.style.setProperty('--bpd50', String(Math.random())); }); await frames(p); const s1 = await look(p);
            await p.evaluate(() => { const d = document.getElementById('bpd50Outside'); d.hidden = !d.hidden; }); await frames(p); const s2b = await look(p);
            for (const [what, s] of [['a style on #stage', s1], ['a hidden toggle outside #memPanel', s2b]]) {
              check(`${D}: after ${what}, the focused cell (ring included) is still in view`, s.seen, JSON.stringify({ before: s0, after: s }));
              check(`${D}: after ${what}, the scroll didn't drop (#memPanel ${s0.bTop} -> ${s.bTop}, list ${s0.wTop} -> ${s.wTop}) and the page never scrolls`, s.short === s0.short && s.bTop >= s0.bTop - 1 && s.wTop >= s0.wTop - 1 && (!(s0.bTop > 0) || s.bTop > 0) && s.y === 0 && s.sh === s.H, JSON.stringify({ before: s0, after: s }));
            }
            if (s0.short && s0.bTop > 0) shortScrolled++;
            // once, while a sweep runs (the observer fires dozens of times): 5 samples, focus stays in view and the scroll doesn't reset
            if (!sweepDone && s0.short && s0.bTop > 0) {
              sweepDone = true;
              await p.evaluate(() => document.getElementById('runSweep').click());
              for (let i = 0; i < 5; i++) {
                await p.waitForTimeout(250); const s = await look(p);
                check(`${D}: while a sweep runs (sample ${i + 1} of 5), the focused cell is in view and #memPanel's scroll isn't reset`, s.seen && s.short && s.bTop > 0 && s.y === 0, JSON.stringify({ before: s0, now: s }));
              }
              await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 }); await settle(p, 400);
            }
            // leave Design facts closed for the next state
            await p.focus('#memPanel .mv-facts summary'); if (await p.evaluate(() => document.querySelector('#memPanel .mv-facts').open)) { await p.keyboard.press('Enter'); await frames(p); }
          }
        }
        check(`BPD-50 scroll ${w}x${h}: no page errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
        await p.close();
      }
      check('BPD-50 scroll: the short state with #memPanel scrolled is tested (at least 8 states)', shortScrolled >= 8, String(shortScrolled));
      check('BPD-50 scroll: a sweep ran in the short state with #memPanel scrolled', sweepDone, String(sweepDone));
  });

  // TE-063 (v59): a large search on a 2^37..2^53 space is interrupted, the page reloads, and Resume carries on
  // with the exact walk: design numbers stay whole, inside the space and never repeat. Slow, so only with --slow.
  if (slow) await section('TE-063 interrupted large search resumes', async () => {
    const p = await openPage(b, srv.url, { width: 1600, height: 1000 }); await waitRows(p);
    await p.evaluate(() => {
      const set = (k, a, b2, s) => { const on = k === 'O' ? document.getElementById('swVaryOv') : document.getElementById('swOn' + k); if (!on.checked) on.click(); for (const [id, v] of [['sw' + k + '0', a], ['sw' + k + '1', b2], ['sw' + k + 's', s]]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
      set('H', 10, 100, 0.1); set('D', -60, 120, 0.1); set('O', 0, 50, 0.1); set('S', 0, 50, 0.05);
      __dbg.S.bigCap = 150000;
    });
    await p.waitForTimeout(800);
    const total = +(await p.textContent('#sweepCount')).replace(/[^0-9]/g, '');
    check('space is between 2^37 and 2^53', total > 2 ** 37 && total < 2 ** 53, total.toLocaleString());
    await p.$eval('#bigSearch', e => e.click()); await p.waitForSelector('#bigFull', { timeout: 200000 });
    await p.click('#bigFull'); await p.waitForTimeout(300);
    await p.fill('#bigHrs', '0').catch(() => {}); await p.$eval('#bigHrs', e => e.dispatchEvent(new Event('change'))).catch(() => {});
    await p.click('#bigGo');
    const ck = () => p.evaluate(() => new Promise(res => { const r = indexedDB.open('se310-truss', 1); r.onsuccess = () => { const q = r.result.transaction('big').objectStore('big').get('ckpt'); q.onsuccess = () => res(q.result ? { k: q.result.k, n: q.result.n, wv: q.result.wv, total: q.result.total } : null); }; }));
    let c0 = null; for (let i = 0; i < 60 && !(c0 && c0.k > 0); i++) { await p.waitForTimeout(1000); c0 = await ck(); }
    check('a checkpoint is saved during the run', c0 && c0.k > 0, c0 ? `at ${c0.k} of ${c0.n}` : 'none');
    check('the checkpoint records the exact walk (wv 2)', c0 && c0.wv === 2);
    await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && __dbg.res, null, { timeout: 15000 });
    await p.waitForSelector('#ckResume', { timeout: 30000 });
    await p.click('#ckResume');
    for (let i = 0; i < 100; i++) { await p.waitForTimeout(3000); if (/Full search:|Time limit|Cancelled/.test(await p.textContent('#sweepMsg'))) break; }
    const msg = await p.textContent('#sweepMsg');
    check('resumed search finishes', /Full search:/.test(msg), msg.slice(0, 120));
    const r = await p.evaluate(T => { const ids = __dbg.rows.map(r => Number(r.idx)).filter(v => v === v); return { n: ids.length, whole: ids.every(Number.isInteger), inside: ids.every(v => v >= 0 && v < T), distinct: new Set(ids).size === ids.length }; }, total);
    check('kept design numbers are whole, inside the space and distinct', r.n > 0 && r.whole && r.inside && r.distinct, JSON.stringify(r));
    check('TE-063: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });

  // t71 (v54): huge space, pilot, time-limited full run. Slow, so only with --slow.
  if (slow) await section('t71 huge space with a time limit', async () => {
    const p = await openPage(b, srv.url, { width: 1600, height: 1000 }); await waitRows(p);
    await p.evaluate(() => {
      const set = (k, a, b2, s) => { const on = k === 'O' ? document.getElementById('swVaryOv') : document.getElementById('swOn' + k); if (!on.checked) on.click(); for (const [id, v] of [['sw' + k + '0', a], ['sw' + k + '1', b2], ['sw' + k + 's', s]]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
      set('H', 10, 100, 0.01); set('D', -60, 120, 0.01); set('O', 0, 50, 0.01); set('S', 0, 50, 0.01); set('R', 0.5, 2, 0.001); set('A', 20, 90, 0.01);
    });
    await p.waitForTimeout(800);
    const cnt = await p.textContent('#sweepCount');
    check('space is past 2^53 designs', (cnt.replace(/[^0-9]/g, '').length) >= 16, cnt.trim());
    await p.$eval('#bigSearch', e => e.click());
    await p.waitForSelector('#bigFull', { timeout: 200000 });
    await p.click('#bigFull'); await p.waitForTimeout(300);
    await p.fill('#bigHrs', '0.005'); await p.$eval('#bigHrs', e => e.dispatchEvent(new Event('change'))); await p.waitForTimeout(300);
    await p.click('#bigGo');
    for (let i = 0; i < 60; i++) { await p.waitForTimeout(3000); if (/Time limit|Full search:|Cancelled/.test(await p.textContent('#sweepMsg'))) break; }
    const msg = await p.textContent('#sweepMsg');
    check('time-limited run stops on its own', /Time limit|Full search:/.test(msg), msg.slice(0, 120));
    check('rows kept after the run', await p.evaluate(() => __dbg.rows.length) > 0);
    check('t71: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  });
} finally {
  await b.close(); srv.close(); if (visitor) visitor.srv.close();
}
const fails = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} UI regression checks passed`);
process.exit(fails.length ? 1 : 0);
