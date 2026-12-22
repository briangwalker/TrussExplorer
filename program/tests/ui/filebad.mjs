// UI-I10 file case (Physics F1-F5): a bridge file whose values break the limits table opens, nothing is clamped, each bad
// value is marked on its box and listed in one note at the top of the Inputs window; the note goes once all are fixed.
// Behind TE_FLAGS.limitsBoxes (?limits=1) until step 8 (#215). Without the flag nothing changes.
//   node tests/ui/filebad.mjs
import { serve, browser, openPage, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('filebad: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-filebad-'));
const file = (name, bridge) => { const f = path.join(tmp, name); fs.writeFileSync(f, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name, savedAt: new Date().toISOString(), bridge })); return f; };
const BAD = file('bad.bridge.json', { name: 'Bad', height: 500, panels: 4, mat: { E: 99999 } });
const GOOD = file('good.bridge.json', { name: 'Good', height: 60, panels: 4, mat: { E: 3000 } });
const open = async (p, f) => { await p.setInputFiles('#filePick', f); await p.waitForTimeout(900); };
const st = (p, id) => p.evaluate(id => { const el = document.querySelector(`.te-num[data-for="${id}"]`); return { v: el.querySelector('input').value, state: el.dataset.state || '', app: document.getElementById(id).value }; }, id);
const note = p => p.evaluate(() => { const n = document.getElementById('fileBad'); return n ? { text: n.textContent, first: n === document.getElementById('inputsPane').firstElementChild, role: n.getAttribute('role'), btn: n.querySelector('button') && n.querySelector('button').textContent } : null; });

try {
  // without the flag: a bad file opens exactly as before, no note
  {
    const p = await openPage(b, srv.url, { width: 1366, height: 900 });
    await open(p, BAD);
    const r = await p.evaluate(() => ({ note: !!document.getElementById('fileBad'), msg: document.getElementById('fileMsg').textContent }));
    check('flag off: no note, and the open line has no limits text (as today)', !r.note && !/outside the limits/.test(r.msg), JSON.stringify(r));
    await p.close();
  }
  const p = await openPage(b, srv.url + '?limits=1', { width: 1366, height: 900 });
  await p.evaluate(() => document.querySelectorAll('#inputsPane details').forEach(d => { d.open = true; }));
  // F4: a good file gets nothing new
  await open(p, GOOD);
  let n = await note(p);
  let msg = await p.textContent('#fileMsg');
  check('F4: a good file: no note, no limits text', n === null && !/outside the limits/.test(msg), msg);
  // F1-F3: the bad file opens, values kept as the file had them, marked, all listed in one note at the top
  await open(p, BAD);
  const h = await st(p, 'height'), E = await st(p, 'E');
  check('F3: height kept as the file had it (500), never clamped, marked as a file value', h.v === '500' && h.app === '500' && h.state === 'file', JSON.stringify(h));
  check('F3: E kept (99999) and marked', E.v === '99999' && E.app === '99999' && E.state === 'file', JSON.stringify(E));
  await p.click('#inputsPane', { position: { x: 5, y: 5 } }); await p.waitForTimeout(200);
  check('a click anywhere (limitrows rechecks every row) keeps the file marks', (await st(p, 'height')).state === 'file' && (await st(p, 'E')).state === 'file');
  n = await note(p);
  check('F2: one note at the top of the Inputs window lists both values', !!n && n.first && n.role === 'status' && /2 values are outside the limits/.test(n.text) && /Height/.test(n.text) && /\bE\b/.test(n.text), JSON.stringify(n));
  msg = await p.textContent('#fileMsg');
  check('F1: the open line says it too', /2 values are outside the limits/.test(msg), msg);
  check('the note starts with the file glyph and lists each value with its units (UI-I10)', !!n && /^\u27c2 /.test(n.text) && /Height 500 mm/.test(n.text) && /Stiffness \(E\) 99999 MPa/.test(n.text), JSON.stringify(n));
  check('the Fix button sits on its own line', await p.evaluate(() => { const g = document.querySelector('#fileBad button'); return !!g && !!g.previousSibling && g.previousSibling.nodeName === 'BR'; }));
  check('the first fix is one click away (button names it)', !!n && /^Fix Height/.test(n.btn || ''), JSON.stringify(n));
  await p.click('#fileBad button');
  check('the Fix button focuses the height box', await p.evaluate(() => document.activeElement && document.activeElement.id) === 'height-tb');
  // F5: fixing one leaves the note; fixing both clears it
  await p.fill('#height-tb', '60'); await p.press('#height-tb', 'Enter'); await p.waitForTimeout(300);
  check('F5: one fixed, the other still listed: the note stays', (await note(p)) !== null && (await st(p, 'height')).state !== 'file');
  await p.fill('#E-tb', '3000'); await p.press('#E-tb', 'Enter'); await p.waitForTimeout(300);
  check('F5: both fixed: the note goes', (await note(p)) === null, JSON.stringify(await note(p)));
  // text in the file never becomes markup in the note
  const XSS = file('x.bridge.json', { name: '<img src=x onerror="window.__ran=1">', height: 500 });
  await open(p, XSS);
  const r = await p.evaluate(() => ({ ran: !!window.__ran, imgs: document.querySelectorAll('#fileBad img').length, note: !!document.getElementById('fileBad') }));
  check('the note is text only', r.note && !r.ran && r.imgs === 0, JSON.stringify(r));
  // a second open replaces the note, it never stacks
  await open(p, BAD);
  check('a second open: still one note', await p.evaluate(() => document.querySelectorAll('#fileBad').length) === 1);
  await open(p, GOOD);
  check('a good file after a bad one: the note goes', (await note(p)) === null);
  // QA and UI Designer MUST on #517: Fix opens a collapsed group before it focuses the box
  const EONLY = file('e.bridge.json', { name: 'E only', height: 60, panels: 4, mat: { E: 99999 } });
  await p.evaluate(() => { document.getElementById('E').closest('details.grp').open = false; });   // E's group (Sticks and material since step 8a)
  await open(p, EONLY);
  n = await note(p);
  check('E only: the button names E', !!n && /^Fix Stiffness \(E\)/.test(n.btn || ''), JSON.stringify(n));
  await p.click('#fileBad button');
  const fx = await p.evaluate(() => ({ id: document.activeElement && document.activeElement.id, open: document.getElementById('E').closest('details.grp').open }));
  check('E only with its group collapsed: Fix opens the group and focuses the E box', fx.id === 'E-tb' && fx.open === true, JSON.stringify(fx));
  // QA MUST on #517 (TE-B-606): a click's recheck (setTimeout 0) never puts the old value back over typing that isn't committed yet
  await open(p, BAD);
  await p.click('#fileBad button'); await p.keyboard.press('Control+A'); await p.keyboard.type('60');
  await p.evaluate(() => document.body.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForTimeout(50);
  check('Fix, type, a click before Enter: the typed 60 stays in the box', (await st(p, 'height')).v === '60', JSON.stringify(await st(p, 'height')));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const h60 = await st(p, 'height');
  check('...and Enter commits 60 to the app', h60.app === '60' && h60.state !== 'file', JSON.stringify(h60));
  await open(p, GOOD);
  await p.click('#height-tb'); await p.keyboard.press('Control+A'); await p.keyboard.type('45');
  await p.evaluate(() => document.body.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForTimeout(50);
  check('no file open: a click before Enter keeps the typed 45', (await st(p, 'height')).v === '45', JSON.stringify(await st(p, 'height')));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  check('...and Enter commits 45', (await st(p, 'height')).app === '45', JSON.stringify(await st(p, 'height')));
  const fb = await (async () => { await open(p, BAD); return p.evaluate(() => { const b = document.querySelector('#fileBad button'); const cs = getComputedStyle(b); return { top: parseFloat(cs.marginTop), left: parseFloat(cs.marginLeft) }; }); })();
  check('Fix has room for its whole focus ring (8 px above, 7 px left; QA SHOULD TE-B-615)', fb.top >= 8 && fb.left >= 7, JSON.stringify(fb));
  // UI Designer SHOULD (TE-B-611, UI-A18): a file's bad values alone give the plain toast, never the fail-magenta 'err' one
  const tc = await p.evaluate(() => { const t = document.getElementById('toast'); return { cls: t.className, text: t.textContent }; });
  check('bad values alone: the toast is the plain one (no err class) and still says why', !/\berr\b/.test(tc.cls) && /outside the limits/.test(tc.text), JSON.stringify(tc));
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();

  // SEC-017, SEC-019 (TE-B-2029): values of the wrong kind in a file. The card belongs to what is loaded now, also after a reload.
  const shown = q => q.evaluate(() => ({ card: document.getElementById('resCard').textContent, pill: document.getElementById('statusPill').textContent, stats: document.getElementById('stats').textContent,
    wood: __dbg.res.stable ? __dbg.res.wood.toFixed(0) : '', name: __dbg.S.name, nums: [...Object.values(__dbg.S.mat), ...Object.values(__dbg.S.load), __dbg.S.opts.width, __dbg.S.opts.deflLimit, __dbg.S.opts.minOverlap, __dbg.S.d3.tilt].every(v => typeof v === 'number' && isFinite(v)) }));
  const own = r => r.nums && (r.wood ? r.card.includes(r.wood + ' mm') && r.stats.includes(r.wood + ' mm') : /no capacity|No result/.test(r.card));
  const KINDS = { 'other text': 'abc', empty: '', 'a list': [4], 'an object': { a: 1 }, 'a number as text': '2' };
  for (const [kind, v] of Object.entries(KINDS)) {
    const q = await openPage(b, srv.url, { width: 1366, height: 900 });
    await open(q, GOOD);
    await open(q, file('kind.bridge.json', { name: 'Kind', height: 50, panels: 6, anaMode: '3d', mat: { E: v, b: v, FS: v }, load: { mBook1: v, nTruss: v }, opts: { width: v, deflLimit: v, minOverlap: v }, d3: { tilt: v, sec: v } }));
    const r1 = await shown(q);
    check(`a bridge file with ${kind} in its number fields: the results are this bridge's`, r1.name === 'Kind' && own(r1), JSON.stringify(r1));
    await q.reload({ waitUntil: 'load' }); await q.waitForFunction(() => window.__dbg && window.__dbg.res); await q.waitForTimeout(500);
    const r2 = await shown(q);
    check(`...and after a reload (${kind})`, r2.name === 'Kind' && own(r2) && r2.wood === r1.wood, JSON.stringify(r2));
    check(`...with no page error (${kind})`, q.errs.length === 0, q.errs.join(' | '));
    await q.close();
  }
  {
    const q = await openPage(b, srv.url, { width: 1366, height: 900 });
    // no row the app makes holds a list or an object, in a 3D sweep with bracing sets and a focused member, so dropping them loses nothing
    await q.evaluate(() => { const S = __dbg.S; document.querySelector('[data-ana="3d"]').click(); const e = __dbg.tr.elems[0], m = __dbg.tr.elems[e.mirror]; S.focus = [{ key: e.key, mkey: m && m !== e ? m.key : null, label: 'one' }];
      Object.keys(S.swOn).forEach(k => { S.swOn[k] = k === 'F' || k === 'Z' || k === 'P'; }); S.swOn.F = S.swOn.Z = S.swOn.P = true; });
    const v0 = await q.evaluate(() => __dbg.sweepVersion);
    await q.evaluate(() => document.getElementById('runSweep').click());
    await q.waitForFunction(v => __dbg.sweepVersion > v && !document.getElementById('runSweep').disabled && __dbg.rows.length > 0 && 'fc_0' in __dbg.rows[0], v0, { timeout: 60000 });
    const flat = await q.evaluate(() => ({ n: __dbg.rows.length, sets: new Set(__dbg.rows.map(r => r.brace3)).size, bad: __dbg.rows.filter(r => Object.values(r).some(x => x !== null && typeof x === 'object')).length }));
    check('a 3D sweep with bracing sets and a focused member: every row field is a plain value', flat.n > 0 && flat.sets > 1 && flat.bad === 0, JSON.stringify(flat));
    // a sweep file whose rows hold lists and objects opens, charts and re-opens without them
    const SW = path.join(tmp, 'rows.sweep.json'), src = JSON.parse(fs.readFileSync(new URL('../formats/fixtures/v2-v61-height-panels.sweep.json', import.meta.url), 'utf8'));
    src.rows.forEach((r, i) => { r.family = i % 2 ? ['x'] : { a: 1 }; r.curve = [1]; }); fs.writeFileSync(SW, JSON.stringify(src));
    await open(q, SW);
    const sw = await q.evaluate(() => { __dbg.drawTrackers(); return { n: __dbg.rows.length, bad: __dbg.rows.filter(r => Object.values(r).some(x => x !== null && typeof x === 'object')).length }; });
    check('a sweep file with lists and objects in its rows: they are dropped, the rows stay', sw.n === src.rows.length && sw.bad === 0, JSON.stringify(sw));
    await q.reload({ waitUntil: 'load' }); await q.waitForFunction(() => window.__dbg && window.__dbg.res); await q.waitForTimeout(500);
    check('...no page error, also after a reload', q.errs.length === 0, q.errs.join(' | '));
    await q.close();
  }
  // a redraw that stops on an error leaves no earlier result on screen, and the next good one brings the results back
  for (const [where, brk] of [['while solving', () => { const f = TrussCore.analyze; TrussCore.analyze = () => { throw new Error('test stop'); }; window.__mend = () => { TrussCore.analyze = f; }; }],
    ['while drawing', () => { const el = document.getElementById('stats'), d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'); let n = 0; Object.defineProperty(el, 'innerHTML', { configurable: true, get() { return d.get.call(this); }, set(v) { if (!n++) throw new Error('test stop'); d.set.call(this, v); } }); window.__mend = () => { delete el.innerHTML; }; }]]) {
    const q = await openPage(b, srv.url, { width: 1366, height: 900 });
    await open(q, GOOD);
    const r0 = await shown(q);
    await q.evaluate(brk);
    const set = h => q.evaluate(h => { const e = document.getElementById('height'); e.value = h; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, h);
    await set(66); await q.waitForTimeout(300);
    const r1 = await shown(q), left = await q.evaluate(() => [document.getElementById('resCard'), document.getElementById('stats'), document.getElementById('msgs'), document.getElementById('keyStrip'), document.getElementById('pipNum'), document.getElementById('facts')].map(e => e ? e.textContent : '').join(' '));
    check(`an error ${where}: the results say 'No result' and nothing of the last one is left`, /No result/.test(r1.card) && /No result/.test(r1.pill) && !r1.wood && !left.includes(r0.wood) && !/PASSES|FAILS/.test(left), JSON.stringify({ r1, left: left.slice(0, 200) }));
    check(`an error ${where}: it is still reported, not hidden`, q.errs.some(e => /test stop/.test(e)), q.errs.join(' | '));
    await q.evaluate(() => window.__mend()); await set(60); await q.waitForTimeout(300);
    const r2 = await shown(q);
    check(`an error ${where}: the next good update brings the results back`, r2.wood === r0.wood && own(r2) && !/No result/.test(r2.card + r2.pill), JSON.stringify(r2));
    await q.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} file-values checks pass`);
process.exit(bad.length ? 1 : 0);
