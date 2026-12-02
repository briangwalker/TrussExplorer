// The saved state doesn't change by itself on a plain reload (#405, RMA-35, TE-B-1036/TE-B-1044), on the balsaPixel layout.
// A section's open state (openMap) is saved only when the person opens or closes it: a 'toggle' that changes nothing,
// like the parser's own for the HTML's open sections landing after the handler is attached on a slow page, isn't saved.
//  (1) ten plain reloads leave se310-truss-v5 byte-identical
//  (2) a 'toggle' that changes nothing, sent to every section, writes nothing (the race, made deterministic)
//  (3) mouse, Enter and Space are each saved and come back on reload
//  (4) a first load saves openMap {} and still opens g-shape, g-desk and g-loads; closing one is saved as false and stays closed
//  (5) an older saved openMap (with the three mk() keys and others) still opens and closes what it names
//   node tests/ui/reloadstate.mjs
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('reload state: ');
const KEY = 'se310-truss-v5';
const SECS = 'details.grp[id], details.sheet[id]';

const raw = p => p.evaluate(k => localStorage.getItem(k), KEY);
const openMap = async p => { try { return JSON.parse(await raw(p)).openMap; } catch (e) { return null; } };
// the 'toggle' event comes a moment after the click or key, so give it that moment before reading what was saved
const press = async (p, id, how) => { if (how === 'click') await p.click(`#${id} > summary`); else { await p.focus(`#${id} > summary`); await p.keyboard.press(how); } await p.waitForTimeout(150); };
const isOpen = (p, id) => p.evaluate(id => document.getElementById(id).open, id);
// the program keeps writing for a moment after a load (the starter sweep saves its rows): wait until two reads 500 ms apart agree
async function settled(p, ms = 20000) {
  let prev = await raw(p); const t0 = Date.now();
  while (Date.now() - t0 < ms) { await p.waitForTimeout(500); const cur = await raw(p); if (cur === prev) return cur; prev = cur; }
  return prev;
}
// a reload for the open-state checks: only the program has to be up (no need to wait for the starter sweep)
async function quick(p) { await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 }); await p.waitForTimeout(300); }
async function reload(p) { await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 }); await waitRows(p); return settled(p); }
// which openMap keys differ between two saved states, in a few words
const moved = (x, y) => { try { const a = JSON.parse(x).openMap || {}, c = JSON.parse(y).openMap || {};
  const k = [...new Set([...Object.keys(a), ...Object.keys(c)])].filter(k => a[k] !== c[k]); return k.length ? 'openMap ' + k.map(k => `${k}:${a[k]}->${c[k]}`).join(',') : 'not openMap'; } catch (e) { return 'unreadable'; } };

try {
  // ---------- (4) a first load, (1) ten reloads ----------
  const p = await openPage(b, srv.url); await waitRows(p);
  const first = await settled(p);
  check('a first load saves openMap {} (no section was opened or closed by the person)', JSON.stringify(await openMap(p)) === '{}', JSON.stringify(await openMap(p)));
  let same = 0, diff = '';
  for (let i = 0; i < 10; i++) { const cur = await reload(p); if (cur === first) same++; else if (!diff) diff = `reload ${i + 1}: ${moved(first, cur)}`; }
  check('ten plain reloads leave the saved state byte-identical (#405)', same === 10, `${same}/10 identical${diff ? '; ' + diff : ''}`);
  check('with openMap {} a reload still opens g-shape, g-desk and g-loads', (await Promise.all(['g-shape', 'g-desk', 'g-loads'].map(id => isOpen(p, id)))).every(Boolean));

  // ---------- (2) a toggle that changes nothing writes nothing ----------
  const beforeT = await raw(p);
  const n = await p.evaluate(q => { const ds = [...document.querySelectorAll(q)]; ds.forEach(d => d.dispatchEvent(new Event('toggle'))); return ds.length; }, SECS);
  await p.waitForTimeout(300);
  const afterT = await raw(p);
  check(`a 'toggle' that changes nothing, sent to all ${n} sections, writes nothing (the late parser toggle of #405)`, n >= 4 && afterT === beforeT, afterT === beforeT ? '' : moved(beforeT, afterT));

  // ---------- (3) mouse, Enter, Space ----------
  await press(p, 'g-desk', 'click');
  check('a click that closes g-desk is saved as false', !(await isOpen(p, 'g-desk')) && (await openMap(p))['g-desk'] === false, JSON.stringify(await openMap(p)));
  await press(p, 'g-3d', 'Enter');
  check('Enter on g-3d closes it and is saved as false', !(await isOpen(p, 'g-3d')) && (await openMap(p))['g-3d'] === false, JSON.stringify(await openMap(p)));
  await press(p, 'g-loads', 'Space');
  check('Space on g-loads closes it and is saved as false', !(await isOpen(p, 'g-loads')) && (await openMap(p))['g-loads'] === false, JSON.stringify(await openMap(p)));
  await quick(p);
  check('after a reload g-desk, g-3d and g-loads come back closed (mouse, Enter, Space)', !(await isOpen(p, 'g-desk')) && !(await isOpen(p, 'g-3d')) && !(await isOpen(p, 'g-loads')));
  await press(p, 'g-3d', 'Space');
  await press(p, 'g-desk', 'click');
  check('Space and a click open them again, saved as true', (await isOpen(p, 'g-3d')) && (await isOpen(p, 'g-desk')) && (await openMap(p))['g-3d'] === true && (await openMap(p))['g-desk'] === true, JSON.stringify(await openMap(p)));
  await quick(p);
  check('after a reload they come back open, and g-loads still closed', (await isOpen(p, 'g-3d')) && (await isOpen(p, 'g-desk')) && !(await isOpen(p, 'g-loads')));
  check('no page errors', p.errs.length === 0, p.errs.join(' | '));
  await p.close();

  // ---------- (5) an older saved openMap ----------
  const q = await openPage(b, srv.url);
  const old = { 'g-shape': true, 'g-desk': false, 'g-loads': true, 'g-3d': false, 's-sweep': true, 's-track': true, 's-members': true };
  await q.evaluate(([k, om]) => { const o = JSON.parse(localStorage.getItem(k)); o.openMap = om; localStorage.setItem(k, JSON.stringify(o)); }, [KEY, old]);
  await quick(q);
  check('an older saved openMap closes g-desk and g-3d and opens g-shape and g-loads', !(await isOpen(q, 'g-desk')) && !(await isOpen(q, 'g-3d')) && (await isOpen(q, 'g-shape')) && (await isOpen(q, 'g-loads')));
  check('it is kept as it was (no key added or dropped by the load)', JSON.stringify(await openMap(q)) === JSON.stringify(old), JSON.stringify(await openMap(q)));
  await quick(q);
  check('and a reload of it keeps it as it was', JSON.stringify(await openMap(q)) === JSON.stringify(old), JSON.stringify(await openMap(q)));
  check('no page errors (older state)', q.errs.length === 0, q.errs.join(' | '));
  await q.close();
} catch (e) {
  check('ran without throwing', false, e.message.split('\n')[0]);
} finally {
  await b.close(); srv.close();
}
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} reload-state checks pass`);
process.exit(bad.length ? 1 : 0);
