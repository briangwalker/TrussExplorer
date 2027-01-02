// Every save path, in every view and full-screen mode (#105, #97, #98).
// Part A: an ordinary web host (no window.claude), where saves are normal browser downloads.
// Part B: claude.ai, simulated with a fake window.claude.use('downloads'): a failed request must not stick,
// a refusal must say so, and a save that may have failed must offer Copy and Try again.
import { serve, browser, openPage, waitRows, checker, SHOTS } from './harness.mjs';
import path from 'path';

const srv = await serve();
const b = await browser();
const check = checker();

// the save pop-up must be the thing on top in the middle of the screen, not hidden behind full screen
const onTop = (p, id) => p.evaluate(id => { const m = document.getElementById(id); if (!m || m.hidden) return false; const c = m.querySelector('.modalcard').getBoundingClientRect(); const e = document.elementFromPoint(c.left + c.width / 2, c.top + 12); return !!e && m.contains(e); }, id);
const openMenu = async p => { if (await p.isHidden('#dockMenu')) await p.click('#dockBtn'); };
const viewBtn = (p, v) => p.click(`#viewSwitch [data-view="${v}"]`);
const leaveFs = async p => { if (await p.isVisible('#dockEsc')) { await p.click('#dockEsc'); await p.waitForTimeout(200); } };

// press a save control, confirm the name pop-up is on top, press Enter, and catch the download
async function saveVia(p, label, press, ext) {
  await press();
  const shown = await p.waitForSelector('#saveModal:not([hidden])', { timeout: 4000 }).then(() => true).catch(() => false);
  const top = shown && await onTop(p, 'saveModal');
  if (!top) { check(`${label}: name pop-up shows on top`, false, shown ? 'shown but covered' : 'never shown'); if (shown) await p.keyboard.press('Escape'); return null; }
  const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await p.click('#saveGo');
  const d = await dl;
  await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; }));
  const name = d ? d.suggestedFilename() : '';
  check(`${label}: downloads a ${ext} file`, !!d && name.endsWith(ext), name || 'no download');
  return d;
}

try {
  // ---------- Part A: ordinary web host ----------
  const p = await openPage(b, srv.url); await waitRows(p);
  const bridgeBtn = async () => { await openMenu(p); await p.click('#dockMenu [data-click="saveBridge"]'); };
  const sweepBtn = async () => { await openMenu(p); await p.click('#dockMenu [data-click="saveSweepFile"]'); };

  for (const v of ['inputs', 'both', 'bridge', 'analysis']) {
    await leaveFs(p); await viewBtn(p, v); await p.waitForTimeout(300);
    await saveVia(p, `${v} view, ☰ Save bridge file`, bridgeBtn, '.truss');
    await saveVia(p, `${v} view, ☰ Save sweep file`, sweepBtn, '.sweep.json');
  }
  // the Sweep section's own button (#97), with the section folded and open
  await viewBtn(p, 'both'); await p.waitForTimeout(200);
  await p.evaluate(() => { document.getElementById('s-sweep').open = true; });
  await saveVia(p, 'Sweep section, Save sweep file', () => p.click('#saveSweepFile'), '.sweep.json');

  // every full-screen mode
  for (const fs of ['#inputsPane', '#sideSheet', '#trackBody']) {
    await leaveFs(p); await viewBtn(p, 'both'); await p.waitForTimeout(200);
    await p.evaluate(() => { const t = document.getElementById('s-track'); if (t) t.open = true; });
    const btn = p.locator(`.fsbtn[data-fs="${fs}"]`).first();
    if (!(await btn.isVisible())) { check(`full screen ${fs}: button visible`, false); continue; }
    await btn.click(); await p.waitForTimeout(400);
    await saveVia(p, `full screen ${fs}, ☰ Save bridge file`, bridgeBtn, '.truss');
    await saveVia(p, `full screen ${fs}, ☰ Save sweep file`, sweepBtn, '.sweep.json');
    await p.screenshot({ path: path.join(SHOTS, `save-fs-${fs.slice(1)}.png`) });
  }
  await leaveFs(p);

  // one id per element: two elements sharing an id made the save pop-up and "Save sweep to compare" read each other's name box
  const dups = await p.evaluate(() => { const c = {}; document.querySelectorAll('[id]').forEach(e => { c[e.id] = (c[e.id] || 0) + 1; }); return Object.keys(c).filter(k => c[k] > 1); });
  check('no two elements share an id', dups.length === 0, dups.join(', '));
  // the name typed in the pop-up is the name the file gets
  await bridgeBtn(); await p.waitForSelector('#saveModal:not([hidden])');
  // the suggestion is the design's name as a file name; since #27 a new design's name is generated ("Maple Pratt k3f9" -> Maple_Pratt_k3f9)
  const want = await p.evaluate(() => __dbg.S.name.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, ''));
  check('the pop-up shows the suggested name', (await p.inputValue('#saveModal #saveName')) === want && /^[A-Z][a-z]+_[A-Za-z]+_[0-9bcdfghjkmnpqrstvwxyz]{4}$/.test(want), want);
  await p.fill('#saveModal #saveName', 'Typed name'); await p.uncheck('#saveAsDesign');
  { const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null); await p.click('#saveGo'); const d = await dl;
    check('a typed file name is used', !!d && d.suggestedFilename() === 'Typed_name.truss' || (!!d && d.suggestedFilename() === 'Typed name.truss'), d ? d.suggestedFilename() : 'no download'); }

  // BPD-96 (#1046): saving a bridge file never renames the design by itself, and a new name typed there reaches the file
  {
    const fs = await import('fs'); const r = await openPage(b, srv.url);
    const names = () => r.evaluate(() => ({ design: __dbg.S.name, box: document.getElementById('name').value }));
    const both = (n, w) => n.design === w && n.box === w;
    const setName = async n => { await r.fill('#name', n); await r.press('#name', 'Enter'); };
    const popUp = async () => { await openMenu(r); await r.click('#dockMenu [data-click="saveBridge"]'); await r.waitForSelector('#saveModal:not([hidden])'); };
    const save = async () => { const dl = r.waitForEvent('download', { timeout: 8000 }).catch(() => null); await r.click('#saveGo'); const d = await dl;
      if (!d) return { file: 'no download' };
      const j = JSON.parse(fs.readFileSync(await d.path(), 'utf8')); return { file: d.suggestedFilename(), name: j.name, inBridge: j.bridge.name, code: j.bridgeCode }; };
    const says = (f, n) => JSON.stringify({ ...f, ...n });

    await setName('Test A'); await popUp();
    const ticked = await r.isChecked('#saveAsDesign'), f1 = await save(), n1 = await names();
    await r.reload({ waitUntil: 'load' }); await r.waitForFunction(() => window.__dbg && __dbg.res); const n1r = await names();
    check('#1046: a bridge saved with nothing typed keeps its design name, in the app, in the file and after a reload',
      ticked && f1.file === 'Test_A.truss' && f1.name === 'Test A' && f1.inBridge === 'Test A' && both(n1, 'Test A') && both(n1r, 'Test A'), says(f1, n1) + ' reload: ' + n1r.design);

    await setName('Test A'); await popUp(); await r.fill('#saveName', 'New name'); const f2 = await save(), n2 = await names();
    await popUp(); await r.uncheck('#saveAsDesign'); const again = await save();
    check('#1046: a new name typed with the box ticked is the name in the app and in the file, with that design\'s bridge code',
      f2.file === 'New name.truss' && f2.name === 'New name' && f2.inBridge === 'New name' && both(n2, 'New name') && !!f2.code && f2.code === again.code, says(f2, n2) + ' saved again: ' + again.code);

    await setName('Test A'); await popUp(); await r.fill('#saveName', 'New name'); await r.uncheck('#saveAsDesign'); const f3 = await save(), n3 = await names();
    check('#1046: a new name typed with the box unticked names only the file',
      f3.file === 'New name.truss' && f3.name === 'Test A' && f3.inBridge === 'Test A' && both(n3, 'Test A'), says(f3, n3));

    let got = 0; r.on('download', () => { got++; });
    await popUp(); await r.fill('#saveName', 'Other'); await r.click('#saveNo'); await r.waitForTimeout(400); const n4 = await names();
    check('#1046: Cancel saves nothing and changes nothing', got === 0 && both(n4, 'Test A') && /Not saved/.test(await r.textContent('#toast')) && await r.isHidden('#saveFbModal'), `${got} downloads, ${n4.design}`);

    // the other exports as before: the box is unticked, and ticked by hand it renames the design
    await openMenu(r); await r.click('#dockMenu [data-click="dlCsv"]'); await r.waitForSelector('#saveModal:not([hidden])');
    const off = !(await r.isChecked('#saveAsDesign')); await r.check('#saveAsDesign'); await r.fill('#saveName', 'From CSV');
    const dl = r.waitForEvent('download', { timeout: 8000 }).catch(() => null); await r.click('#saveGo'); const d5 = await dl, n5 = await names();
    check('#1046: a CSV still renames the design only when the box is ticked by hand', off && !!d5 && d5.suggestedFilename() === 'From CSV.csv' && both(n5, 'From CSV'), n5.design);
    check('#1046: no script errors', r.errs.length === 0, r.errs.slice(0, 2).join(' | '));
    await r.close();
  }

  // the other exports
  const d1 = await saveVia(p, 'bridge file content', bridgeBtn, '.truss');
  if (d1) { const fs = await import('fs'); const j = JSON.parse(fs.readFileSync(await d1.path(), 'utf8')); check('saved bridge file reopens as a bridge', j.format === 'se310-truss-bridge' && !!j.bridge); }
  await saveVia(p, '☰ FEA script (.py)', async () => { await openMenu(p); await p.click('#dockMenu [data-click="dlPy"]'); }, '.zip');
  await saveVia(p, '☰ member table CSV', async () => { await openMenu(p); await p.click('#dockMenu [data-click="dlCsv"]'); }, '.csv');
  { const q = await openPage(b, srv.url + '&lp=1');   // the LP output shows only with ?lp=1 (UIE-64)
    await saveVia(q, '☰ LP data (?lp=1)', async () => { await openMenu(q); await q.click('#dockMenu [data-click="dlLp"]'); }, '.zip'); await q.close(); }
  await saveVia(p, 'build documents', async () => { await openMenu(p); await p.click('#dockMenu [data-click="openDocs"]'); await p.waitForSelector('#docModal:not([hidden])'); await p.click('#docGo'); }, '.html');
  await p.evaluate(() => { const d = document.getElementById('docModal'); if (d) d.hidden = true; });

  // 3D build documents (#116): in 3D analysis the download carries the 3D sheets, in every view
  await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(500);
  for (const v of ['inputs', 'both', 'bridge', 'analysis']) {
    await leaveFs(p); await viewBtn(p, v); await p.waitForTimeout(250);
    const d = await saveVia(p, `3D, ${v} view, build documents`, async () => { await openMenu(p); await p.click('#dockMenu [data-click="openDocs"]'); await p.waitForSelector('#docModal:not([hidden])');
      if (v === 'inputs') check('3D: the tie-joint choice shows, "on top" by default', await p.isVisible('#docTieBox') && await p.isChecked('input[name="tiejoint"][value="ontop"]'));
      if (v === 'inputs') check('3D: stock length defaults to 240 mm', (await p.inputValue('#docStock')) === '240');
      await p.click('#docGo'); }, '.html');
    if (d) { const fs = await import('fs'); const html = fs.readFileSync(await d.path(), 'utf8');
      check(`3D, ${v} view: document has the 3D assembly, cross-frames and their templates`, /3D assembly/.test(html) && /3D cross-frames/.test(html) && /cross-frame templates/.test(html) && !/NaN|undefined/.test(html)); }
    await p.evaluate(() => { const d = document.getElementById('docModal'); if (d) d.hidden = true; });
  }
  await leaveFs(p); await viewBtn(p, 'both');
  await p.click('#anaSwitch [data-ana="2d"]'); await p.waitForTimeout(400);
  check('Part A: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
  await p.close();

  // ---------- Part B: claude.ai, simulated ----------
  // mode 'flaky': the first request for downloads fails, later ones work. 'declined': the person says no.
  async function claudePage(mode) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(mode => {
      window.__saves = []; let asks = 0;
      window.claude = { use: async name => {
        if (name !== 'downloads') throw new Error('unknown');
        asks++; window.__asks = asks;
        if (mode === 'flaky' && asks === 1) throw Object.assign(new Error('not ready'), { code: 'unavailable' });
        return { save: async ({ filename, data }) => { if (mode === 'declined') throw Object.assign(new Error('no'), { code: 'declined' }); window.__saves.push(filename); } };
      } };
    }, mode);
    const q = await ctx.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message));
    await q.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await q.goto(srv.url); await q.waitForFunction(() => window.__dbg && __dbg.res); await waitRows(q);
    return { q, ctx };
  }
  const nameEnter = async q => { await q.waitForSelector('#saveModal:not([hidden])', { timeout: 4000 }); await q.click('#saveGo'); await q.waitForTimeout(400); };
  const menuSave = async (q, what) => { await q.waitForTimeout(300); if (await q.isHidden('#dockMenu')) await q.click('#dockBtn'); await q.waitForSelector('#dockMenu:not([hidden])'); await q.waitForTimeout(150); await q.click(`#dockMenu [data-click="${what}"]`); };

  {
    const { q, ctx } = await claudePage('flaky');
    await menuSave(q, 'saveBridge'); await nameEnter(q);
    const fb = await q.isVisible('#saveFbModal');
    check('claude.ai, host download fails: says so and offers Copy', fb && await q.isVisible('#saveFbCopy') && await onTop(q, 'saveFbModal'));
    const txt = await q.textContent('#saveFbText');
    check('the message names no button that isn\'t there', !/copy button/i.test(txt), txt.slice(0, 90));
    await q.click('#saveFbRetry'); await q.waitForTimeout(400);
    check('Try again asks the host again and saves', (await q.evaluate(() => window.__saves.length)) === 1 && (await q.evaluate(() => window.__asks)) === 2);
    await menuSave(q, 'saveSweepFile'); await nameEnter(q);
    check('later saves keep working (no stuck failure)', (await q.evaluate(() => window.__saves)).some(f => f.endsWith('.sweep.json')));
    check('no fallback pop-up once saving works', await q.isHidden('#saveFbModal'));
    check('Part B: no script errors', q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
    await q.screenshot({ path: path.join(SHOTS, 'save-claude.png') });
    await ctx.close();
  }
  {
    const { q, ctx } = await claudePage('declined');
    await menuSave(q, 'saveBridge'); await nameEnter(q);
    check('claude.ai, person declines: "Download cancelled", no fallback', /cancelled/i.test(await q.textContent('#toast')) && await q.isHidden('#saveFbModal'));
    await ctx.close();
  }
} finally {
  await b.close(); srv.close();
}
const fails = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} saving checks passed`);
process.exit(fails.length ? 1 : 0);
