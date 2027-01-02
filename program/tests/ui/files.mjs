// Opening files (bridge and sweep): what comes out of a file is data only, and opening it gives the same bridge.
import { serve, browser, openPage, waitRows, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve();
const b = await browser();
const check = checker();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-files-'));
const write = (name, obj) => { const f = path.join(tmp, name); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; };
const open = async (p, which, file) => { await p.evaluate(w => { window.__pick = w; }, which); await p.click('#dockBtn'); await p.waitForSelector('#dockMenu:not([hidden])');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(`#dockMenu [data-click="${which === 'bridge' ? 'loadBridge' : 'loadSweepFile'}"]`)]); await fc.setFiles(file); await p.waitForTimeout(600); };

try {
  // ---------- text in a file is shown as text, never as markup, wherever it lands
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    p.on('dialog', d => { check('no dialog opened by a file', false, d.message()); d.dismiss(); });
    const mark = '<img src=x onerror="window.__ran=1">';
    const sweep = { format: 'se310-truss-sweep', version: 1, name: 'S' + mark, savedAt: new Date().toISOString(), message: mark, mode: 'sweep',
      ctx: { FS: 2, bookKg: 2.5, defl: 2, minOv: 5, sheet: { kind: 'Sweep' + mark, when: new Date().toISOString(), tested: 1, total: '1' + mark, analysis: '2D' + mark, FS: 2, bookKg: 2.5, defl: 2, minOv: 5, fixed: mark, rows: [{ name: 'h' + mark, from: '10' + mark, to: 20, step: 5, count: 3 }] } },
      rows: [{ wood: 'x' }, { wood: 3000, overall: 300, side: 90, mass: 4, members: 21, capKg: 9, util: 0.5, D: 0.1, passes: true, envOK: true, edgeOK: true, overlap: 50, height: 70, panels: 4, pattern: 'pratt' + mark, family: 'grid', label: mark }],
      bridge: { name: 'B' + mark }, '__proto__': { polluted: 1 } };
    await open(p, 'sweep', write('evil.sweep.json', JSON.stringify(sweep).replace('"__proto__"', '"__proto__"')));
    await p.evaluate(() => { const d = document.getElementById('s-sweep'); if (d) d.open = true; const t = document.getElementById('s-track'); if (t) t.open = true; });
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ ran: !!window.__ran, imgs: [...document.querySelectorAll('img')].filter(i => /^x$|\/x$/.test(i.getAttribute('src') || '')).length, polluted: ({}).polluted }));
    check('opening a crafted sweep file runs nothing', !r.ran && r.imgs === 0, JSON.stringify(r));
    check('a file cannot change built-in objects', r.polluted === undefined);
    // save it to compare (the saved-sweeps list) and show the data sheet
    await p.evaluate(() => { window.__ran = 0; });
    await p.fill('#cmpName', 'n' + mark).catch(() => {}); await p.click('#saveSweep').catch(() => {}); await p.waitForTimeout(400);
    const r2 = await p.evaluate(() => ({ ran: !!window.__ran, imgs: [...document.querySelectorAll('img')].filter(i => /^x$|\/x$/.test(i.getAttribute('src') || '')).length }));
    check('saved-sweep list and data sheet show the text as text', !r2.ran && r2.imgs === 0, JSON.stringify(r2));
    // a crafted bridge file
    await p.evaluate(() => { window.__ran = 0; });
    await open(p, 'bridge', write('evil.bridge.json', { format: 'se310-truss-bridge', version: 1, name: 'B' + mark, savedAt: new Date().toISOString(), bridge: { name: 'D' + mark, panels: 4 } }));
    const r3 = await p.evaluate(() => ({ ran: !!window.__ran, name: document.getElementById('name').value }));
    check('a crafted bridge file name is plain text', !r3.ran && !/</.test(r3.name), JSON.stringify(r3));
    check('crafted files: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // ---------- #154: a bridge file carries the 3D setup and the build-document settings to a partner
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(400);
    // tilt 10, bottom ties off, X on top (a non-default bracing), imperfection loads on
    await p.evaluate(() => { const S = __dbg.S; S.d3.topPat = ['X']; S.d3.botPat = ['S']; S.d3.framePat = ['X']; });
    await p.fill('#tilt3d', '10'); await p.dispatchEvent('#tilt3d', 'change');
    await p.uncheck('#botTies3d').catch(() => {}); await p.check('#imperf3d'); await p.waitForTimeout(400);
    // build-document settings: stock 200, square joints, kerf 2, one joint override
    await p.click('#dockBtn'); await p.click('#dockMenu [data-click="openDocs"]'); await p.waitForSelector('#docModal:not([hidden])');
    await p.fill('#docStock', '200'); await p.dispatchEvent('#docStock', 'change');
    await p.fill('#docKerf', '2'); await p.dispatchEvent('#docKerf', 'change');
    await p.check('input[name="jstyle"][value="square"]');
    await p.selectOption('#docJoints select[data-f="end"] >> nth=0', 'flush');
    const mine = await p.evaluate(() => ({ ana: __dbg.S.anaMode, wood: +__dbg.res.wood.toFixed(1), sum: document.getElementById('docSum').textContent, stock: document.getElementById('docStock').value, kerf: document.getElementById('docKerf').value, style: document.querySelector('input[name="jstyle"]:checked').value, over: Object.keys(__dbg.S.doc.over).length, tilt: __dbg.S.d3.tilt, ties: __dbg.S.d3.botTies, imp: __dbg.S.d3.imperf.on }));
    await p.click('#docNo');
    const dl = p.waitForEvent('download'); await p.click('#dockBtn'); await p.click('#dockMenu [data-click="saveBridge"]'); await p.waitForSelector('#saveModal:not([hidden])'); await p.click('#saveGo');
    const dlv = await dl;
    check('TE-B-256: a bridge file is saved as .truss', dlv.suggestedFilename().endsWith('.truss'), dlv.suggestedFilename());
    const file = path.join(tmp, 'shared.truss'); await dlv.saveAs(file);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    check('#154: the file says which release, model and rules made it', saved.release && saved.model === '3D' && saved.rules && saved.rules.FS > 0 && saved.version >= 2, JSON.stringify({ r: saved.release, m: saved.model, v: saved.version }));
    await p.close();
    // a partner with a fresh browser opens it
    const q = await openPage(b, srv.url); await waitRows(q);
    await open(q, 'bridge', file); await q.waitForTimeout(600);
    await q.click('#dockBtn'); await q.click('#dockMenu [data-click="openDocs"]'); await q.waitForSelector('#docModal:not([hidden])');
    const theirs = await q.evaluate(() => ({ ana: __dbg.S.anaMode, wood: +__dbg.res.wood.toFixed(1), sum: document.getElementById('docSum').textContent, stock: document.getElementById('docStock').value, kerf: document.getElementById('docKerf').value, style: document.querySelector('input[name="jstyle"]:checked').value, over: Object.keys(__dbg.S.doc.over).length, tilt: __dbg.S.d3.tilt, ties: __dbg.S.d3.botTies, imp: __dbg.S.d3.imperf.on }));
    check('#154: opens in 3D with the same wood as the file', theirs.ana === '3d' && Math.abs(theirs.wood - saved.summary.wood) < 0.15, JSON.stringify({ ana: theirs.ana, wood: theirs.wood, file: saved.summary.wood }));
    check('#154: same 3D setup (tilt, bottom ties, imperfection loads)', theirs.tilt == mine.tilt && theirs.ties === mine.ties && theirs.imp === mine.imp, JSON.stringify([mine, theirs].map(x => [x.tilt, x.ties, x.imp])));
    check('#154: same build-document settings and summary', ['stock', 'kerf', 'style', 'over', 'sum'].every(k => theirs[k] === mine[k]), JSON.stringify({ mine: [mine.stock, mine.kerf, mine.style, mine.over], theirs: [theirs.stock, theirs.kerf, theirs.style, theirs.over] }));
    // a file saved before v61 (no anaMode) opens in the model its wood matches
    const old = JSON.parse(JSON.stringify(saved)); delete old.bridge.anaMode; old.version = 1; delete old.release;
    const q2 = await openPage(b, srv.url); await waitRows(q2);
    await open(q2, 'bridge', write('old.bridge.json', old)); await q2.waitForTimeout(600);
    const o2 = await q2.evaluate(() => ({ ana: __dbg.S.anaMode, wood: +__dbg.res.wood.toFixed(1), msg: document.getElementById('toast').textContent }));
    // #296 per file kind: a 3 MB .truss is refused before it's read, and the open bridge stays as it was
    const tooBig = path.join(tmp, 'huge.truss'); fs.writeFileSync(tooBig, '{"format":"se310-truss-bridge","version":2,"x":"' + 'x'.repeat(3 * 1024 * 1024) + '"}');
    const nameBefore = await q2.evaluate(() => __dbg.S.name);
    await q2.click('#dockBtn'); await q2.waitForSelector('#dockMenu:not([hidden])');
    const [fcBig] = await Promise.all([q2.waitForEvent('filechooser'), q2.click('#dockMenu [data-click="loadBridge"]')]); await fcBig.setFiles(tooBig); await q2.waitForTimeout(500);
    check('#296: a 3 MB .truss is refused before reading, with a message, and nothing changes', await q2.evaluate(n => __dbg.S.name === n && /bridge file is never more than 2 MB/.test(document.body.textContent), nameBefore));
    // TE-B-343: the same bridge renamed .txt is refused before reading too (its head isn't a sweep's)
    const renamed = path.join(tmp, 'huge.txt'); fs.copyFileSync(tooBig, renamed);
    await q2.click('#dockBtn'); await q2.waitForSelector('#dockMenu:not([hidden])');
    const [fcRen] = await Promise.all([q2.waitForEvent('filechooser'), q2.click('#dockMenu [data-click="loadBridge"]')]); await fcRen.setFiles(renamed); await q2.waitForTimeout(500);
    check('TE-B-343: a 3 MB bridge renamed .txt is refused before reading, with a message, and nothing changes', await q2.evaluate(n => __dbg.S.name === n && /isn't a sweep file; any other file over 2 MB isn't opened/.test(document.body.textContent), nameBefore));
    // #265: a theme FILE opens through the same door, as data: tokens on the Wireframe base, in memory only, never saved.
    // The classic layout has no shell, so it says so; the shell page applies it.
    const theme = (extra, name) => write((name || 'mine') + '.theme.json', JSON.stringify(Object.assign({ format: 'truss-explorer-theme', version: 1, id: 'mine', name: 'My paper', tokens: { page: '#f6f1e4', ink: '#2a2118', accent: '#c0392b', 'accent-ink': '#ffffff' } }, extra)));
    await q2.click('#dockBtn'); await q2.waitForSelector('#dockMenu:not([hidden])');
    const [fcT0] = await Promise.all([q2.waitForEvent('filechooser'), q2.click('#dockMenu [data-click="loadBridge"]')]); await fcT0.setFiles(theme()); await q2.waitForTimeout(600);
    check('#265: in the classic layout a theme file is not applied, and the message says so', await q2.evaluate(() => /only in the balsaPixel layout/.test(document.getElementById('toast').textContent)));
    const srvS = await serve(undefined, { shell: true }); const q3 = await openPage(b, srvS.url); await waitRows(q3);
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    const [fcT] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT.setFiles(theme()); await q3.waitForTimeout(600);
    const t1 = await q3.evaluate(() => ({ th: document.getElementById('stage').dataset.theme, ink: document.getElementById('stage').style.getPropertyValue('--te-ink'), opt: [...document.querySelectorAll('#themeSel option')].map(o => o.textContent), list: __shell.themes.map(t => t.id), msg: document.getElementById('toast').textContent, saved: JSON.stringify(localStorage).includes('#2a2118') }));
    check('#265: a theme file applies (data-theme=file, --te-ink set as a variable), is listed as "(from a file)", and the toast says it is not saved', t1.th === 'file' && t1.ink === '#2a2118' && t1.opt.includes('My paper (from a file)') && t1.list.includes('file') && /applied from the file/.test(t1.msg) && /isn't saved/.test(t1.msg));
    check('#265: nothing from the file reaches storage', !t1.saved);
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    const [fcT2] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT2.setFiles(theme({ id: 'hide', tokens: { ink: '#00000000' } }, 'hide')); await q3.waitForTimeout(600);
    const t2 = await q3.evaluate(() => ({ ink: document.getElementById('stage').style.getPropertyValue('--te-ink'), msg: document.getElementById('toast').textContent }));
    check('#265: a theme file that hides text (transparent ink) is refused with a message, and the last good theme stays', t2.ink === '#2a2118' && /don't have enough contrast/.test(t2.msg));
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    const [fcT4] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT4.setFiles(theme({ id: 'empty', tokens: { ink: 'red' } }, 'empty')); await q3.waitForTimeout(600);
    check('#265: a theme file whose every value was dropped (a colour name) applies nothing, and says so', await q3.evaluate(() => document.getElementById('stage').style.getPropertyValue('--te-ink') === '#2a2118' && /sets nothing the Explorer understands/.test(document.getElementById('toast').textContent)));
    // SEC-007: every ground set to the pass green, every text pair white or black: the listed pairs pass, the verdict word would vanish
    const green = '#2f7a4b', hideV = { page: green, surface: green, 'surface-2': green, panel: green, 'panel-peek': green, 'ctl-bg': green, hot: green, ink: '#ffffff', muted: '#ffffff', 'ctl-line': '#ffffff', focus: '#ffffff', strong: '#ffffff', tab: '#ffffff', 'on-strong': '#000000', accent: '#ffffff', 'accent-ink': '#000000', 'line-soft': '#000000' };
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    const [fcT5] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT5.setFiles(theme({ id: 'verdict', tokens: hideV }, 'verdict')); await q3.waitForTimeout(600);
    const t5 = await q3.evaluate(() => ({ ink: document.getElementById('stage').style.getPropertyValue('--te-ink'), page: document.getElementById('stage').style.getPropertyValue('--te-page'), msg: document.getElementById('toast').textContent }));
    check('SEC-007: a theme file whose grounds would hide the pass/fail colour is refused, with a message, and the last good theme stays', t5.ink === '#2a2118' && t5.page === '#f6f1e4' && /would hide a result colour/.test(t5.msg));
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    const [fcT6] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT6.setFiles(theme({ id: 'peek', tokens: { 'panel-peek': '#1d232a' } }, 'peek')); await q3.waitForTimeout(600);
    check('SEC-007: a theme file that darkens only the peek panel is refused', await q3.evaluate(() => !document.getElementById('stage').style.getPropertyValue('--te-panel-peek') && /don't have enough contrast/.test(document.getElementById('toast').textContent)));
    const t7 = await q3.evaluate(() => { const st = document.getElementById('stage'), th = st.dataset.theme, r = window.__shell.loadThemeFile({ id: 'blank', name: 'Blank', tokens: {} }), r2 = window.__shell.loadThemeFile({ id: 'blank2', name: 'Blank 2' }); return { r, r2, same: st.dataset.theme === th && st.style.getPropertyValue('--te-ink') === '#2a2118' && !Array.from(document.getElementById('themeSel').options).some(o => /Blank/.test(o.textContent)) }; });
    check('SEC-007 NOTE 3: the theme door itself refuses a file with no tokens (empty or missing), and nothing changes', !t7.r.ok && t7.r.errors[0] === 'empty' && !t7.r2.ok && t7.r2.errors[0] === 'empty' && t7.same, JSON.stringify(t7));
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    // Black Hat NOTE 2: a number box's refused value is ink on line-soft, so line-soft = ink is refused
    const [fcT7] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT7.setFiles(theme({ id: 'soft', tokens: { 'line-soft': '#2a2118' } }, 'soft')); await q3.waitForTimeout(600);
    check('Black Hat NOTE 2: a theme file whose line-soft hides ink (a refused number box value) is refused', await q3.evaluate(() => !document.getElementById('stage').style.getPropertyValue('--te-line-soft') && /ink on line-soft colours don't have enough contrast/.test(document.getElementById('toast').textContent)));
    await q3.click('#dockBtn'); await q3.waitForSelector('#dockMenu:not([hidden])');
    const [fcT3] = await Promise.all([q3.waitForEvent('filechooser'), q3.click('#dockMenu [data-click="loadBridge"]')]); await fcT3.setFiles(theme({ id: 'fake', name: 'Wireframe' }, 'fake')); await q3.waitForTimeout(600);
    check('#265: a theme file named after a built-in theme is refused', await q3.waitForFunction(() => /built-in theme's name/.test(document.getElementById('toast').textContent), null, { timeout: 5000 }).then(() => true, () => false));
    await q3.reload(); await waitRows(q3);
    check('#265: after a reload the page is back on a built-in theme (the file theme was never saved)', await q3.evaluate(() => document.getElementById('stage').dataset.theme !== 'file' && !document.getElementById('stage').style.getPropertyValue('--te-ink')));
    srvS.close();
    check('TE-B-256: the Open button offers .truss and still .bridge.json', await q2.evaluate(() => { const a = document.getElementById('filePick').accept.split(','); return a.includes('.truss') && a.includes('.bridge.json') && a.includes('.tsweep'); }));
    check('#154: an older file opens in the model its wood matches, and says so', o2.ana === '3d' && Math.abs(o2.wood - saved.summary.wood) < 0.15 && /before v61/.test(o2.msg), JSON.stringify(o2));
    check('#154: no script errors', p.errs.length + q.errs.length + q2.errs.length === 0, q.errs.concat(q2.errs).slice(0, 2).join(' | '));
    await q.close(); await q2.close();
  }
  // ---------- #158: either Open button takes either kind of file
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    const sw = write('two.sweep.json', { format: 'se310-truss-sweep', version: 2, name: 'Two', savedAt: new Date().toISOString(), rows: [{ wood: 3000, capKg: 9, util: 0.5, D: 0.1, overall: 300, side: 90, mass: 4, height: 70, panels: 4, members: 21, passes: true, envOK: true, edgeOK: true, overlap: 50, pattern: 'pratt', family: 'grid' }, { wood: 3100, capKg: 10, util: 0.4, D: 0.1, overall: 300, side: 90, mass: 4, height: 72, panels: 4, members: 21, passes: true, envOK: true, edgeOK: true, overlap: 50, pattern: 'pratt', family: 'grid' }] });
    await open(p, 'bridge', sw);
    const r = await p.evaluate(() => ({ rows: __dbg.rows.length, msg: document.getElementById('toast').textContent }));
    check('#158: a sweep file through Open bridge file opens as a sweep, and says so', r.rows === 2 && /sweep file, so it opened as a sweep/.test(r.msg), JSON.stringify(r));
    await open(p, 'sweep', write('x.json', { hello: 1 }));
    check('#158: anything else is named plainly', /not a bridge or sweep file/.test(await p.textContent('#toast')));
    await p.close();
  }
  // ---------- #156: a number box never shows one value while the app uses another
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    await p.click('#anaSwitch [data-ana="3d"]'); await p.waitForTimeout(400);
    await p.evaluate(() => { const g = document.getElementById('g-3d'); if (g) g.open = true; });
    const tryBox = async (id, v) => { await p.fill(id, String(v)); await p.dispatchEvent(id, 'change'); await p.waitForTimeout(150); return { box: await p.inputValue(id), msg: await p.textContent('#toast') }; };
    const used = () => p.evaluate(() => ({ tilt: +__dbg.S.d3.tilt, width: +__dbg.S.opts.width, stock: +__dbg.S.doc.stock, kerf: +__dbg.S.doc.kerf }));
    const u0 = await used();
    for (const [id, v, key] of [['#tilt3d', 89, 'tilt'], ['#width3d', 0, 'width'], ['#width3d', -10, 'width'], ['#width3d', 500, 'width'], ['#width', 500, 'width']]) {
      const r = await tryBox(id, v), u = await used();
      check(`#156: ${id} = ${v} is refused, the box shows the value in use`, +r.box === u[key] && u[key] === u0[key] && /must be/.test(r.msg), JSON.stringify({ box: r.box, used: u[key], msg: r.msg }));
    }
    await p.click('#dockBtn'); await p.click('#dockMenu [data-click="openDocs"]'); await p.waitForSelector('#docModal:not([hidden])');
    for (const [id, v, key] of [['#docStock', 0, 'stock'], ['#docStock', '', 'stock'], ['#docStock', -5, 'stock'], ['#docKerf', -1, 'kerf'], ['#docKerf', 1000, 'kerf']]) {
      const r = await tryBox(id, v), u = await used();
      check(`#156: ${id} = "${v}" is refused, the box shows the value in use`, +r.box === u[key] && u[key] === u0[key], JSON.stringify({ box: r.box, used: u[key], msg: r.msg }));
    }
    await tryBox('#docStock', 50);
    check('#156: stock shorter than a piece that can\'t be spliced is warned about', /can't be spliced/.test(await p.textContent('#docSum')), (await p.textContent('#docSum')).slice(0, 160));
    check('#156: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // ---------- every export says which release, model and rules made it, with the same bridge code (?lp=1: the LP output shows only then, UIE-64)
  {
    const p = await openPage(b, srv.url + '&lp=1'); await waitRows(p);
    const grab = async (what, sel) => { const dl = p.waitForEvent('download'); await p.click('#dockBtn'); await p.click(`#dockMenu [data-click="${what}"]`);
      if (sel) { await p.waitForSelector(sel); await p.click(sel === '#docModal:not([hidden])' ? '#docGo' : sel); }
      await p.waitForSelector('#saveModal:not([hidden])'); await p.uncheck('#saveAsDesign'); await p.click('#saveGo'); const f = path.join(tmp, 'x-' + what); await (await dl).saveAs(f);
      await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; })); await p.waitForTimeout(300); return fs.readFileSync(f, 'latin1'); };
    const bridge = JSON.parse(await grab('saveBridge')), code = bridge.bridgeCode;
    const outs = { csv: await grab('dlCsv'), py: await grab('dlPy'), lp: await grab('dlLp'), docs: await grab('openDocs', '#docModal:not([hidden])'), sweep: await grab('saveSweepFile') };
    check('exports: the bridge file has a release, model and bridge code', /^(v\d+|\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?)$/.test(bridge.release) && bridge.model && /^[0-9a-f]{8}$/.test(code), JSON.stringify({ r: bridge.release, m: bridge.model, code }));
    for (const [k, txt] of Object.entries(outs)) check(`exports: ${k} carries the release and the same bridge code`, txt.includes(bridge.release) && txt.includes(code), txt.slice(0, 120).replace(/\s+/g, ' '));
    check('exports: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // ---------- RMA-48 (CODE-F4, #154): the five screen settings stay out of the bridge file and its bridge code
  {
    const FIVE = ['bigHours', 'c3Drag', 'dragMode', 'dragUnit', 'tradeDrag'];
    const p = await openPage(b, srv.url); await waitRows(p);
    const saveB = async tag => { const dl = p.waitForEvent('download'); await p.click('#dockBtn'); await p.click('#dockMenu [data-click="saveBridge"]');
      await p.waitForSelector('#saveModal:not([hidden])'); await p.uncheck('#saveAsDesign'); await p.click('#saveGo'); const f = path.join(tmp, 'rma48-' + tag + '.bridge.json'); await (await dl).saveAs(f);
      await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; })); await p.waitForTimeout(300); return JSON.parse(fs.readFileSync(f, 'utf8')); };
    const first = await saveB('a');
    check('RMA-48: a saved bridge file carries none of the five screen settings', FIVE.every(k => !(k in first.bridge)), FIVE.filter(k => k in first.bridge).join(', '));
    const mine = { bigHours: 2.5, c3Drag: 'pan', dragMode: 'shift', dragUnit: { mm: 5, ratio: 0.1, deg: 2, count: 2 }, tradeDrag: 'pan' };
    for (const k of FIVE) {
      await p.evaluate(([k, v]) => { __dbg.S[k] = JSON.parse(JSON.stringify(v)); }, [k, mine[k]]);
      const again = await saveB(k);
      check(`RMA-48: changing only ${k} keeps the same bridge code`, again.bridgeCode === first.bridgeCode && !(k in again.bridge), `${first.bridgeCode} -> ${again.bridgeCode}`);
    }
    const theirs = Object.assign(JSON.parse(JSON.stringify(first)), { name: 'Theirs' });
    Object.assign(theirs.bridge, { bigHours: 9, c3Drag: 'rot', dragMode: 'to', dragUnit: { mm: 9, ratio: 0.5, deg: 9, count: 9 }, tradeDrag: 'box' });
    await open(p, 'bridge', write('rma48-theirs.bridge.json', theirs)); await p.waitForTimeout(400);
    const after = await p.evaluate(F => { const o = {}; F.forEach(k => { o[k] = __dbg.S[k]; }); return JSON.parse(JSON.stringify(o)); }, FIVE);
    check('RMA-48: opening a bridge file that has the five leaves this page\'s settings as they were', JSON.stringify(after) === JSON.stringify(mine), JSON.stringify(after));
    // they are still this browser's settings: a reload keeps them (save() writes all of S)
    await p.evaluate(() => { __dbg.S.tradeDrag = 'pan'; }); await p.click('#tradeDrag [data-v="pan"]').catch(() => {});
    await p.reload(); await waitRows(p);
    const kept = await p.evaluate(() => ({ tradeDrag: __dbg.S.tradeDrag, dragMode: __dbg.S.dragMode, mm: __dbg.S.dragUnit.mm }));
    check('RMA-48: the five still come back on a reload', kept.tradeDrag === 'pan' && kept.dragMode === 'shift' && kept.mm === 5, JSON.stringify(kept));
    check('RMA-48: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // ---------- RMA-108 (#181): the window layout's own state (S.shell: place, theme, windows, unlocks) stays out of bridge files,
  // sweep files and kept copies, so the same bridge keeps the same bridge code wherever it is saved from
  {
    const srvS = await serve(undefined, { shell: true });
    const p = await openPage(b, srvS.url); await waitRows(p); await p.waitForTimeout(700);   // the page's own first kept copy is written 600 ms after the start
    const grab = async (which, tag, ext) => { const dl = p.waitForEvent('download'); await p.click('#dockBtn'); await p.click(`#dockMenu [data-click="${which}"]`);
      await p.waitForSelector('#saveModal:not([hidden])'); if (await p.isVisible('#saveAsDesign')) await p.uncheck('#saveAsDesign'); await p.click('#saveGo'); const f = path.join(tmp, `rma108-${tag}${ext}`); await (await dl).saveAs(f);
      await p.evaluate(() => document.querySelectorAll('.modal').forEach(m => { m.hidden = true; })); await p.waitForTimeout(300); return JSON.parse(fs.readFileSync(f, 'utf8')); };
    const mine = () => p.evaluate(() => { const s = __shell.state; return { place: s.place, theme: s.theme, bar: s.bar, w: JSON.parse(JSON.stringify(s.w)), lit: document.documentElement.dataset.theme || document.body.dataset.theme || '' }; });
    const kept = () => p.evaluate(() => JSON.parse(localStorage.getItem('se310-truss-backups') || '[]').map(q => ({ why: q.why, shell: 'shell' in q.bridge })));
    const start = await mine(), first = await grab('saveBridge', 'truss', '.truss');
    check('RMA-108: a .truss saved from the window layout has no \'shell\'', start.place === 'truss' && !('shell' in first.bridge), start.place + ' | ' + JSON.stringify(first.bridge.shell || null).slice(0, 120));
    await p.evaluate(() => __shell.go('analysis')); await p.waitForTimeout(400);
    const inAna = await grab('saveBridge', 'analysis', '.truss'), at1 = await mine();
    check('RMA-108: the same bridge saved in Analysis has the same bridge code', at1.place === 'analysis' && inAna.bridgeCode === first.bridgeCode, `${first.bridgeCode} -> ${inAna.bridgeCode}`);
    await p.evaluate(() => __shell.go('truss')); await p.waitForTimeout(400);
    const other = start.theme === 'notebook-calc-gen' ? 'notebook-calc' : 'notebook-calc-gen';
    await p.evaluate(t => __shell.applyTheme(t), other); await p.waitForTimeout(300);
    const inTheme = await grab('saveBridge', 'theme', '.truss'), at2 = await mine();
    check('RMA-108: the same bridge saved with another theme has the same bridge code', at2.theme === other && at2.theme !== start.theme && inTheme.bridgeCode === first.bridgeCode, `${start.theme} -> ${at2.theme}, ${first.bridgeCode} -> ${inTheme.bridgeCode}`);
    const to = start.w.truss.inputs === 'T' ? 'W' : 'T';
    await p.evaluate(v => __shell.setState('inputs', v), to); await p.waitForTimeout(300);
    const inFold = await grab('saveBridge', 'fold', '.truss'), at3 = await mine();
    check('RMA-108: the same bridge saved with a window folded has the same bridge code', at3.w.truss.inputs === to && inFold.bridgeCode === first.bridgeCode, `inputs ${start.w.truss.inputs} -> ${at3.w.truss.inputs}, ${first.bridgeCode} -> ${inFold.bridgeCode}`);
    const sw = await grab('saveSweepFile', 'sweep', '.sweep.json');
    check('RMA-108: a .sweep.json\'s bridge has no \'shell\', and the same bridge code', !!sw.bridge && !('shell' in sw.bridge) && sw.bridgeCode === first.bridgeCode, `${sw.bridgeCode}, ${JSON.stringify(sw.bridge.shell || null).slice(0, 80)}`);
    // the bridge itself still counts: another height is another code
    const setH = v => p.evaluate(v => { const e = document.getElementById('height'); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    const h0 = first.bridge.height; await setH(h0 + 5); await p.waitForTimeout(300);
    const taller = await grab('saveBridge', 'taller', '.truss');
    check('RMA-108: another height still gives another bridge code', taller.bridge.height === h0 + 5 && taller.bridgeCode !== first.bridgeCode, `h ${h0} -> ${taller.bridge.height}, ${first.bridgeCode} -> ${taller.bridgeCode}`);
    // a file saved before this carries the writer's 'shell': the reader's own place, theme and windows stay
    const theirs = JSON.parse(JSON.stringify(first)); theirs.name = theirs.bridge.name = 'Theirs';
    theirs.bridge.shell = { place: 'analysis', theme: start.theme, bar: 'T', hist: ['truss'], pipFirst: 2, w: { truss: { inputs: 'I', view: 'T', drawing: 'T', sweep: 'T', results: 'T', pip: 'T' }, analysis: {} } };
    const before = await mine(); await open(p, 'bridge', write('rma108-theirs.truss', theirs)); await p.waitForTimeout(300); const after = await mine();
    const name = await p.evaluate(() => __dbg.S.name);
    check('RMA-108: a file that carries a \'shell\' opens, and leaves this page\'s place, theme and windows as they were', name === 'Theirs' && JSON.stringify(after) === JSON.stringify(before), name + ' | ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after));
    const k1 = await kept();
    check('RMA-108: no kept copy has a \'shell\'', k1.length > 0 && k1.every(q => !q.shell), JSON.stringify(k1));
    // a browser whose newest kept copy is from before this: the first load adds one copy of the same bridge, the next load adds none,
    // and going back to the old copy leaves the place, theme and windows alone
    await p.evaluate(sh => { const K = 'se310-truss-backups', l = JSON.parse(localStorage.getItem(K)); const q = JSON.parse(JSON.stringify(l[0])); q.when = '2026-12-20T10:00:00.000Z'; q.bridge.name = q.name = 'Old copy'; q.bridge.shell = sh; localStorage.setItem(K, JSON.stringify([q])); }, theirs.bridge.shell);
    await p.reload(); await waitRows(p); await p.waitForTimeout(900); const k2 = await kept();
    await p.reload(); await waitRows(p); await p.waitForTimeout(900); const k3 = await kept();
    check('RMA-108: after an older kept copy, the first load adds one copy without \'shell\', and the next load adds none', k2.length === 2 && !k2[0].shell && k2[1].shell && k3.length === 2, JSON.stringify([k2, k3]));
    const b4 = await mine();
    await p.click('#dockBtn'); await p.waitForSelector('#dockMenu:not([hidden])');   // ☰ fills its list of kept copies as it opens
    await p.evaluate(() => { const s = document.getElementById('backupSel'); s.value = '2026-12-20T10:00:00.000Z'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400);
    const af = await mine(), nm = await p.evaluate(() => __dbg.S.name);
    check('RMA-108: going back to an older kept copy leaves the place, theme and windows as they were', nm === 'Old copy' && b4.theme === other && JSON.stringify(af) === JSON.stringify(b4), nm + ' | ' + JSON.stringify(b4) + ' -> ' + JSON.stringify(af));
    check('RMA-108: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close(); srvS.close();
  }
  // ---------- #179: a sweep saved from ☰ as .tsweep opens again with the same rows and message, through the same Open button
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    await p.evaluate(() => { const d = document.getElementById('s-sweep'); if (d) d.open = true; });
    await p.click('#runSweep'); await p.waitForFunction(() => (__dbg.rows || []).length > 0 && !document.getElementById('runSweep').disabled && !/Running/.test(document.getElementById('sweepMsg').textContent), null, { timeout: 120000 });
    const before = await p.evaluate(() => ({ n: __dbg.rows.length, rows: __dbg.rows.map(r => [r.height, r.panels, r.pattern, r.wood, r.capKg, r.util, r.D, r.passes]), msg: document.getElementById('sweepMsg').textContent }));
    const dl = p.waitForEvent('download'); await p.click('#dockBtn'); await p.click('#dockMenu [data-click="saveSweepTsweep"]');
    await p.waitForSelector('#saveModal:not([hidden])'); const ext = await p.textContent('#saveExt'); await p.click('#saveGo');
    const file = path.join(tmp, 'mine.tsweep'); await (await dl).saveAs(file);
    const bytes = fs.readFileSync(file);
    check('#179: ☰ Save compact sweep writes a gzip .tsweep', ext === '.tsweep' && bytes[0] === 0x1f && bytes[1] === 0x8b, `${ext}, ${bytes.length} B`);
    await p.reload(); await waitRows(p);
    await open(p, 'sweep', file); await p.waitForTimeout(600);
    const after = await p.evaluate(() => ({ n: __dbg.rows.length, rows: __dbg.rows.map(r => [r.height, r.panels, r.pattern, r.wood, r.capKg, r.util, r.D, r.passes]), msg: document.getElementById('sweepMsg').textContent }));
    // numbers come back from 32-bit storage to 7 significant digits (docs/formats.md), so compare them to 1 part in a million
    const same = (x, y) => typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x)) : x === y;
    const bad = before.rows.findIndex((r, i) => !after.rows[i] || r.some((v, k) => !same(v, after.rows[i][k])));
    check('#179: the .tsweep opens with the same rows', after.n === before.n && bad < 0, `${before.n} -> ${after.n}${bad >= 0 ? `; row ${bad}: ${JSON.stringify(before.rows[bad])} vs ${JSON.stringify(after.rows[bad])}` : ''}`);
    check('#179: and the same summary', after.msg.includes(before.msg.slice(0, 40)), after.msg.slice(0, 120));
    check('#179: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // ---------- RMA-50 (#660): a file with no usable savedAt opens without 'saved 1/1/1970' or 'saved Invalid Date'
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    const fx = n => JSON.parse(fs.readFileSync(new URL('../formats/fixtures/' + n, import.meta.url), 'utf8'));
    const kinds = { bridge: ['v2-v61-course-sample-2d.bridge.json', '#fileMsg', /^Opened "Design A"/], sweep: ['v2-v61-height-panels.sweep.json', '#sweepMsg', /^Opened the sweep "Design A sweep"( \(saved [^)]*\))?: \d/] };
    const cases = [['null', null], ['missing', undefined], ['[1, 2]', [1, 2]], ['7', 7], ["'9999-99-99T99:99'", '9999-99-99T99:99'], ['good', '2026-10-27T17:07:56.828Z']];
    let k = 0;
    for (const [kind, [fixture, sel, opened]] of Object.entries(kinds)) for (const [label, v] of cases) {
      const doc = fx(fixture); if (v === undefined) delete doc.savedAt; else doc.savedAt = v;
      await p.evaluate(s => { document.querySelector(s).textContent = ''; }, sel);
      await open(p, kind, write(`rma50-${k++}.${kind}.json`, doc));
      const msg = await p.evaluate(s => document.querySelector(s).textContent, sel);
      if (label === 'good') check(`RMA-50: a ${kind} with a good savedAt still says when it was saved`, opened.test(msg) && /\(saved \S/.test(msg) && !/1970|Invalid/.test(msg) && (kind === 'sweep' || / with v61\)\./.test(msg)), msg.slice(0, 120));
      else check(`RMA-50: a ${kind} with savedAt ${label} opens, and its message leaves the date out`, opened.test(msg) && !/1970|Invalid|saved \(|\(saved\)|\(\)/.test(msg) && !/saved/.test(msg.slice(0, 60)) && (kind === 'sweep' || /^Opened "Design A" \(with v61\)\./.test(msg)), msg.slice(0, 120));
    }
    check('RMA-50: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // ---------- RMA-52 (#660): a sweep file's data sheet with a bad 'when' or bad rows shows no 'Invalid Date' or 1970, and its CSV still downloads
  {
    const p = await openPage(b, srv.url); await waitRows(p);
    const fx = JSON.parse(fs.readFileSync(new URL('../formats/fixtures/v2-v61-height-panels.sweep.json', import.meta.url), 'utf8'));
    const cases = [['when null', s => { s.when = null; }], ['when 7', s => { s.when = 7; }], ['when [1, 2]', s => { s.when = [1, 2]; }], ["when '9999-99-99'", s => { s.when = '9999-99-99'; }], ['when missing', s => { delete s.when; }],
      ['rows missing', s => { delete s.rows; }], ["rows 'x'", s => { s.rows = 'x'; }], ['rows 7', s => { s.rows = 7; }], ['a row whose list is a string', s => { s.rows = [{ name: 'p', list: 'abc', count: 3 }]; }], ['a null row', s => { s.rows = [null, 7]; }], ['good', () => {}]];
    const bad = /Invalid|1970|2001/;
    let k = 0;
    for (const [label, f] of cases) {
      const doc = JSON.parse(JSON.stringify(fx)); f(doc.sheet); doc.ctx.sheet = doc.sheet;
      p.errs.length = 0; await p.evaluate(() => { document.getElementById('sheetBody').textContent = 'STALE'; });
      await open(p, 'sweep', write(`rma52-${k++}.sweep.json`, doc));
      const box = await p.evaluate(() => document.getElementById('sheetBody').textContent);
      let csv = '';
      const dl = p.waitForEvent('download', { timeout: 5000 }); dl.catch(() => {});
      await p.evaluate(() => document.getElementById('sheetCsv').click()); await p.waitForTimeout(300);
      if (!(await p.evaluate(() => document.getElementById('saveModal').hidden))) { await p.click('#saveGo'); const f2 = path.join(tmp, `rma52-${k}.csv`); await (await dl).saveAs(f2); csv = fs.readFileSync(f2, 'utf8'); }
      const whenLine = csv.split('\n').find(l => /^"When"/.test(l)) || '';
      if (label === 'good') {
        check('RMA-52: a good sheet still shows its time, and the CSV keeps it', /^Sweep · \S.* · 2D analysis/.test(box) && !bad.test(box) && whenLine === '"When","2026-10-27T17:07:57.454Z"' && /"panels","3","8"/.test(csv) && p.errs.length === 0, box.slice(0, 80) + ' | ' + whenLine);
      } else {
        check(`RMA-52: a sheet with ${label} shows without 'Invalid Date' or 1970, and its CSV downloads`, box !== 'STALE' && /^Sweep · 2D analysis|^Sweep · \S/.test(box) && !bad.test(box) && csv.length > 0 && !bad.test(csv) && p.errs.length === 0,
          box.slice(0, 80) + ' | ' + whenLine + ' | ' + p.errs.slice(0, 1).join(''));
        if (/^when/.test(label)) check(`RMA-52: a sheet with ${label} leaves the time out (sheet and CSV)`, /^Sweep · 2D analysis/.test(box) && whenLine === '"When",""', box.slice(0, 60) + ' | ' + whenLine);
      }
    }
    await p.close();
  }
  // ---------- RMA-80 (#734): the Load card's picture shows the loaded bridge's books, and the 3D card's its tilt, right after each load
  // (no typing): a bridge file, a Design history 'load', an earlier backup, a preset, a .tsweep's 'Also load its bridge'. The shell layout
  // at 1366x768, Notebook + Calculator and its generated-wood sibling, with the Inputs page open and closed.
  {
    const srvS = await serve(undefined, { shell: true });
    const fx = JSON.parse(fs.readFileSync(new URL('../formats/fixtures/v2-v61-course-sample-3d.bridge.json', import.meta.url), 'utf8'));
    const bridgeFile = (n, m1, m2, tilt) => { const d = JSON.parse(JSON.stringify(fx)); d.name = d.bridge.name = 'RMA80 ' + n; d.bridge.load = Object.assign({}, d.bridge.load, { mBook1: m1, mBook2: m2 }); d.bridge.d3 = Object.assign({}, d.bridge.d3, { tilt }); return write(`rma80-${n}.bridge.json`, d); };
    // what the two pictures show now: visible books, and the tilt whose ART-H4 matrix the right-hand truss carries (null: no match)
    const pics = q => q.evaluate(() => {
      const L = document.querySelector('#g-loads svg.te-catpic[data-cat="load"]'), D = document.querySelector('#g-3d svg.te-catpic[data-cat="d3"]');
      const books = L ? [...L.querySelectorAll('g[data-in], g[data-book-copy]')].filter(g => (g.hasAttribute('data-book-copy') || /(^|\s)book\d+(\s|$)/.test(g.getAttribute('data-in'))) && g.getAttribute('display') !== 'none').length : -1;
      const r = D && D.querySelector('[data-lean="right"]');
      let tilt = r ? null : -99;
      const got = r ? (String(r.style.transform).match(/-?[\d.]+(e-?\d+)?/g) || []).map(Number) : [];   // the CSSOM rounds the numbers it gives back
      if (r) for (let t = -30; t <= 30; t++) { const m = TrussPictures.leanMatrix('right', r.getAttribute('data-lean-shear'), t); if (m && got.length === 6 && m.every((v, i) => Math.abs(v - got[i]) < 1e-4)) { tilt = t; break; } }
      if (r && !r.style.transform) tilt = 0;
      return { books, tilt, label: L ? L.getAttribute('aria-label') : '', s: [__dbg.S.load.mBook1, __dbg.S.load.mBook2, __dbg.S.d3.tilt] };
    });
    const setBox = (q, id, v) => q.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
    for (const theme of ['notebook-calc', 'notebook-calc-gen']) for (const page of [true, false]) {
      const L = `RMA-80 ${theme}, Inputs page ${page ? 'open' : 'closed'}: `;
      const q = await openPage(b, srvS.url, { width: 1366, height: 768 }); await waitRows(q);
      await q.evaluate(t => __shell.applyTheme(t), theme); await q.waitForTimeout(300);
      if (page !== (await q.evaluate(() => __shell.inputsPage))) { await q.click('#inputsPageBtn'); await q.waitForTimeout(300); }
      const p0 = await pics(q);
      check(L + 'both pictures are there (2 books, tilt 0 at the start)', p0.books === 2 && p0.tilt === 0, JSON.stringify(p0));
      // (a) ☰ Open a bridge file: #734's steps, books 0/0, then 2/0, and a file with tilt 12
      await open(q, 'bridge', bridgeFile('00', 0, 0, 0)); const a0 = await pics(q);
      await open(q, 'bridge', bridgeFile('20', 2, 0, 12)); const a1 = await pics(q);
      check(L + '(a) a bridge file with books 0/0 shows 0 books right after the open', a0.books === 0 && a0.s[0] === 0 && a0.s[1] === 0, JSON.stringify(a0));
      check(L + '(a) a bridge file with books 2/0 and tilt 12 shows 1 book and the 12° shear, with no typing', a1.books === 1 && a1.tilt === 12 && a1.s[2] === 12, JSON.stringify(a1));
      check(L + '(a) the Load picture\'s name is still its own (role=img, named)', !!a1.label, JSON.stringify(a1.label));
      // (b) Design history 'load': opening another file saves the 2/0, tilt 12 bridge ('RMA80 20') to the history first; type elsewhere, load it back
      await open(q, 'bridge', bridgeFile('11', 1, 1, 0));
      await setBox(q, 'mBook2', 0); await setBox(q, 'tilt3d', 5); await q.waitForTimeout(200);
      const bTyped = await pics(q);
      check(L + 'typing a book mass and the tilt still updates both pictures at once', bTyped.books === 1 && bTyped.tilt === 5, JSON.stringify(bTyped));
      await setBox(q, 'mBook2', 1); await setBox(q, 'tilt3d', 0); await q.waitForTimeout(200);
      const hit = await q.evaluate(() => { const btn = [...document.querySelectorAll('#histTbl button[data-h]')].find(x => /RMA80 20(?!e)/.test(x.closest('tr').textContent)); if (btn) btn.click(); return !!btn; }); await q.waitForTimeout(300);
      const b1 = await pics(q);
      check(L + '(b) a Design history load shows its 1 book and tilt 12 at once', hit && b1.books === 1 && b1.tilt === 12, hit + ' ' + JSON.stringify(b1));
      // (c) ☰ an earlier backup: the same bridge through the dock's pick list
      await setBox(q, 'mBook2', 1); await setBox(q, 'tilt3d', 0); await q.waitForTimeout(200);
      await q.click('#dockBtn'); await q.waitForSelector('#dockMenu:not([hidden])');
      const hitC = await q.evaluate(() => { const s = document.getElementById('backupSel'), o = [...s.options].find(o => o.value && /RMA80 20(?!e)/.test(o.textContent)); if (!o) return false; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; }); await q.waitForTimeout(300);
      const c1 = await pics(q);
      check(L + '(c) an earlier backup from ☰ shows its 1 book and tilt 12 at once', hitC && c1.books === 1 && c1.tilt === 12, hitC + ' ' + JSON.stringify(c1));
      // (d) a preset: from 1 book / tilt 12 to the preset's own books and tilt
      await q.click('#dockBtn'); await q.waitForSelector('#dockMenu:not([hidden])');
      await q.evaluate(() => { const s = document.getElementById('presetSel'), o = [...s.options].find(o => o.value); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); }); await q.waitForTimeout(500);
      const d1 = await pics(q);
      check(L + '(d) a preset shows its own books and tilt at once (the same as the state)', d1.books === [d1.s[0], d1.s[1]].filter(v => v > 0).length && d1.tilt === Math.round(+d1.s[2] || 0), JSON.stringify(d1));
      // (e) a .tsweep's 'Also load its bridge and sweep settings': saved from ☰ with books 2/0 and tilt 12, opened from 2 books and tilt 0
      await open(q, 'bridge', bridgeFile('20e', 2, 0, 12));
      const dl = q.waitForEvent('download'); await q.click('#dockBtn'); await q.click('#dockMenu [data-click="saveSweepTsweep"]');
      await q.waitForSelector('#saveModal:not([hidden])'); await q.click('#saveGo');
      const tsw = path.join(tmp, `rma80-${theme}-${page}.tsweep`); await (await dl).saveAs(tsw);
      await setBox(q, 'mBook2', 1); await setBox(q, 'tilt3d', 0); await q.waitForTimeout(200);
      const e0 = await pics(q);
      await open(q, 'sweep', tsw); await q.evaluate(() => document.getElementById('useSweepSetup').click()); await q.waitForTimeout(300);
      const e1 = await pics(q);
      check(L + '(e) a .tsweep\'s \'Also load its bridge\' shows its 1 book and tilt 12 at once', e0.books === 2 && e0.tilt === 0 && e1.books === 1 && e1.tilt === 12 && e1.s[1] === 0, JSON.stringify([e0, e1]));
      check(L + 'no script errors', q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
      await q.close();
    }
    srvS.close();
  }
  // ---------- RMA-107 (#835, UI-A7): a bridge of the other mode (2D or 3D) opens in its own view, with its key lit and the results
  // agreeing, with no other click: a file, a kept copy, a file saved before v61. The same mode, and Analysis, move nothing.
  {
    const srvS = await serve(undefined, { shell: true });
    const fx = JSON.parse(fs.readFileSync(new URL('../formats/fixtures/v2-v61-course-sample-3d.bridge.json', import.meta.url), 'utf8'));
    const file = (n, mode, more = {}) => { const d = JSON.parse(JSON.stringify(fx)); d.name = d.bridge.name = 'RMA107 ' + n; if (mode) d.bridge.anaMode = mode; else { delete d.bridge.anaMode; delete d.release; delete d.model; d.version = 1; } return write(`rma107-${n}.bridge.json`, Object.assign(d, more)); };
    const f3 = file('3d', '3d'), f2 = file('2d', '2d');
    // what is on screen: how much of each view can be seen, whether it has a picture in it, the lit key, the results card, the analysis
    const view = q => q.evaluate(() => {
      const area = e => { const r = e.getBoundingClientRect(); return e.checkVisibility() ? Math.round(Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) : 0; };
      const cv = document.getElementById('c3d'), dw = document.getElementById('drawWrap');
      let ink = 0; try { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 404) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2] | (d[i + 3] << 24)); ink = seen.size; } catch (e) {}
      const key = document.querySelector('[data-sw^="t:"][aria-pressed="true"]'), card = document.getElementById('resCard');
      return { ana: __dbg.S.anaMode, wood: +__dbg.res.wood.toFixed(1), d2: area(dw) > 50000 && dw.querySelectorAll('svg line, svg path, svg polygon, svg rect').length > 10, d3: area(cv) > 50000 && ink > 5,
        key: key ? key.dataset.sw.slice(2) : '', card3: !!card && /3D/.test(card.textContent), sw: document.getElementById('anaSwitch').dataset.v, place: window.__shell && __dbg.S.shell ? __dbg.S.shell.place : '', focus: document.activeElement.id, msg: document.getElementById('toast').textContent };
    });
    const shows = (v, m) => v.ana === m + 'd' && v.sw === m + 'd' && v.d2 === (m === 2) && v.d3 === (m === 3) && v.key === String(m) && v.card3 === (m === 3);
    const J = v => JSON.stringify(v), key = (q, m) => q.click(`[data-sw="t:${m}"]`).then(() => q.waitForTimeout(400));
    const from = async m => { await key(q, 5 - m); await key(q, m); return shows(await view(q), m); };   // a sound start in Truss 2D or 3D, whatever was opened before
    const copy = async (q, re) => { await q.click('#dockBtn'); await q.waitForSelector('#dockMenu:not([hidden])');
      const v = await q.evaluate(s => { const o = [...document.getElementById('backupSel').options].find(o => o.value && o.textContent.includes(s)); return o ? o.value : ''; }, re);
      if (v) await q.selectOption('#backupSel', v); await q.waitForTimeout(500); return !!v; };
    const q = await openPage(b, srvS.url, { width: 1366, height: 768 }); await waitRows(q);
    const start = await view(q);
    check('RMA-107: starts in Truss 2D with the drawing', shows(start, 2), J(start));
    await open(q, 'bridge', f3); const a = await view(q);
    check('RMA-107: a 3D file opened in Truss 2D shows the 3D view, lights 3D, and the results card says 3D', shows(a, 3), J(a));
    check('RMA-107: focus after the open is on ☰, as before (#755)', a.focus === 'dockBtn', a.focus);
    const c0 = await from(3); await open(q, 'bridge', f2); const c = await view(q);
    check('RMA-107: a 2D file opened in Truss 3D shows the drawing, lights 2D, and the results card doesn\'t say 3D', c0 && shows(c, 2) && c.focus === 'dockBtn', J(c));
    const d0 = await from(2), k3 = await copy(q, 'RMA107 3d'), d = await view(q);
    check('RMA-107: a kept copy of a 3D bridge, picked in ☰ from Truss 2D, shows the 3D view', d0 && k3 && shows(d, 3) && d.focus === 'dockBtn', J(d));
    const e0 = await from(3), k2 = await copy(q, 'RMA107 2d'), e = await view(q);
    check('RMA-107: a kept copy of a 2D bridge, picked in ☰ from Truss 3D, shows the drawing', e0 && k2 && shows(e, 2) && e.focus === 'dockBtn', J(e));
    // the ✎ value editor open on the drawing: the 3D file closes it, as the 2D/3D switch does (#408)
    await from(2); await q.evaluate(() => document.querySelector('#draw .dimlab[data-var="height"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await q.waitForTimeout(200);
    const ed = await q.evaluate(() => !document.getElementById('dimPop').hidden);
    await open(q, 'bridge', f3); const ed2 = await q.evaluate(() => ({ hidden: document.getElementById('dimPop').hidden, act: document.querySelectorAll('.dimlab.act').length })), g = await view(q);
    check('RMA-107: a 3D file closes an open ✎ value editor and shows the 3D view', ed && ed2.hidden && ed2.act === 0 && shows(g, 3), J([ed, ed2, g]));
    // the same mode moves nothing: the view's own node is never taken out of its place
    const watch = id => q.evaluate(id => { const n = document.getElementById(id); window.__moves = 0; window.__mo && window.__mo.disconnect(); window.__mo = new MutationObserver(l => l.forEach(r => [...r.addedNodes, ...r.removedNodes].forEach(x => { if (x.contains && x.contains(n)) window.__moves++; }))); window.__mo.observe(document.body, { childList: true, subtree: true }); }, id);
    await watch('c3d'); await open(q, 'bridge', f3); const s3 = await view(q), m3 = await q.evaluate(() => __moves);
    check('RMA-107: a 3D file opened in Truss 3D moves nothing', m3 === 0 && shows(s3, 3), m3 + ' ' + J(s3));
    // a file saved before v61 doesn't say 2D or 3D: it opens in the mode its wood matches, with that view; one that matches neither moves nothing
    const old2 = file('old2', null, { summary: Object.assign({}, fx.summary, { wood: c.wood }) }), old3 = file('old3', null, { summary: Object.assign({}, fx.summary, { wood: a.wood }) }), oldN = file('oldN', null, { summary: Object.assign({}, fx.summary, { wood: 12345 }) });
    const p0 = await from(3); await open(q, 'bridge', old2); const o2 = await view(q);
    check('RMA-107: a file from before v61 whose wood is the 2D one, opened in Truss 3D, shows the drawing and says so', p0 && Math.abs(a.wood - c.wood) > 1 && shows(o2, 2) && /matches the 2D analysis, so it opened in 2D/.test(o2.msg), J(o2));
    const p1 = await from(2); await open(q, 'bridge', old3); const o3 = await view(q);
    check('RMA-107: a file from before v61 whose wood is the 3D one, opened in Truss 2D, shows the 3D view and says so', p1 && shows(o3, 3) && /matches the 3D analysis, so it opened in 3D/.test(o3.msg), J(o3));
    await watch('c3d'); await open(q, 'bridge', oldN); const oN = await view(q), mN = await q.evaluate(() => __moves);
    check('RMA-107: a file from before v61 that matches neither stays in the mode it was, moves nothing, and says so', mN === 0 && shows(oN, 3) && oN.wood === a.wood && /check the switch/.test(oN.msg), mN + ' ' + J(oN));
    // the switch itself still works both ways after all that
    await key(q, 2); const z2 = await view(q); await key(q, 3); const z3 = await view(q);
    check('RMA-107: the 2D/3D switch still changes the view both ways', shows(z2, 2) && shows(z3, 3), J([z2, z3]));
    // opened in Analysis: stays in Analysis; Truss then has the file's own view
    await q.click('[data-go="analysis"]'); await q.waitForTimeout(500); await watch('tradeCanvas');
    await open(q, 'bridge', f2); const an = await view(q), mA = await q.evaluate(() => __moves);
    check('RMA-107: a file opened in Analysis stays in Analysis and moves nothing', an.place === 'analysis' && an.ana === '2d' && mA === 0 && !an.d2 && !an.d3, mA + ' ' + J(an));
    await q.click('[data-go="truss"]'); await q.waitForTimeout(500); const back = await view(q);
    check('RMA-107: back in Truss, the view is the opened file\'s', shows(back, 2), J(back));
    check('RMA-107: no script errors', q.errs.length === 0, q.errs.slice(0, 2).join(' | '));
    await q.close();
    // Architecture Lead's MUST on #880: in Analysis the lit Truss key follows a file of the other mode at once, and nothing else in the top
    // bar changes: its last button keeps its name in Members, and the results card and the table stay where they are (1024 x 600)
    {
      const m = await openPage(b, srvS.url, { width: 1024, height: 600 }); await waitRows(m);
      const bar = () => m.evaluate(() => { const top = id => Math.round(document.getElementById(id).getBoundingClientRect().top), keys = [...document.querySelectorAll('[data-sw^="t:"]')];
        return { tab: __dbg.S.tab, ana: __dbg.S.anaMode, key: keys.filter(k => k.getAttribute('aria-pressed') === 'true').map(k => k.dataset.sw.slice(2)).join(), pic: document.querySelector('[data-sw="t:2"]').parentElement.querySelector('svg').innerHTML,
          last: document.getElementById('navLast').textContent, w: Math.round(document.getElementById('shellNav').getBoundingClientRect().width), card: top('resCard'), place: __dbg.S.shell.place }; });
      const tab = async t => { await m.evaluate(t => document.querySelector(`#trackTabs [data-t="${t}"]`).click(), t); await m.waitForTimeout(500); };
      const B = v => JSON.stringify(Object.assign({}, v, { pic: v.pic.length })), same = (x, y) => x.last === y.last && x.last !== '' && x.w === y.w && x.card === y.card && x.place === 'analysis';
      await m.click('[data-sw="t:3"]'); await m.waitForTimeout(400); const pic3 = (await bar()).pic;
      await m.click('[data-sw="t:2"]'); await m.waitForTimeout(400); const pic2 = (await bar()).pic;
      await m.click('[data-go="analysis"]'); await m.evaluate(() => __shell.setState('inputs', 'W')); await m.waitForTimeout(500);
      const m0 = await bar(); await tab('mem'); const m1 = await bar();
      check('RMA-107: pressing the Members tab leaves the top bar as it was: its last button isn\'t blank and nothing under it moves', m1.tab === 'mem' && same(m1, m0), B(m0) + ' ' + B(m1));
      for (const [f, k, pic] of [[f3, '3', pic3], [f2, '2', pic2]]) {
        await open(m, 'bridge', f); const v = await bar();
        check(`RMA-107: a ${k}D file opened in Analysis > Members lights the Truss ${k}D key at once, picture too`, pic2 !== pic3 && v.ana === k + 'd' && v.key === k && v.pic === pic, B(v));
        check(`RMA-107: a ${k}D file opened in Analysis > Members leaves the rest of the top bar and the page as they were`, v.tab === 'mem' && same(v, m0), B(v));
      }
      await tab('trade'); await open(m, 'bridge', f3); const t3 = await bar();
      check('RMA-107: the same on the Trade-off tab', t3.tab === 'trade' && t3.key === '3' && t3.pic === pic3 && same(t3, m0), B(t3));
      check('RMA-107: the top bar in Analysis, no script errors', m.errs.length === 0, m.errs.slice(0, 2).join(' | '));
      await m.close();
    }
    srvS.close();
    // the v61 layout: both ways, with its own switch
    const v = await openPage(b, srv.url, { width: 1366, height: 768 }); await waitRows(v);
    const one = async m => { const s = await v.evaluate(() => ({ ana: __dbg.S.anaMode, sw: document.getElementById('anaSwitch').dataset.v, on: document.querySelector('#anaSwitch [aria-checked="true"]').dataset.ana, d2: document.getElementById('drawWrap').checkVisibility(), d3: document.getElementById('topD3Slot').contains(document.getElementById('c3d')) && document.getElementById('c3d').checkVisibility(), fs: __dbg.fsEl || null }));
      return [s.ana === m + 'd' && s.sw === s.ana && s.on === s.ana && s.d2 === (m === 2) && s.d3 === (m === 3) && !s.fs, J(s)]; };
    await open(v, 'bridge', f3); const v3 = await one(3); await open(v, 'bridge', f2); const v2 = await one(2);
    check('RMA-107: the v61 layout shows the file\'s own view both ways', v3[0] && v2[0], v3[1] + ' ' + v2[1]);
    check('RMA-107: the v61 layout, no script errors', v.errs.length === 0, v.errs.slice(0, 2).join(' | '));
    await v.close();
  }
  // ---------- BPD-77 (SEC-024): a sweep file picked while a run is on isn't opened, and a message says why; after the run it opens
  {
    const srvR = await serve(undefined, { shell: true }), p = await openPage(b, srvR.url, { width: 1366, height: 768 }); await waitRows(p);
    const SAID = 'A sweep is running, so that sweep file wasn\'t opened. Open it again when the sweep is done.';
    const idle = () => p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 120000 });
    await idle();
    // the file: 12 designs of this page judged at FS 7, and one row with no numbers, so that its 'left out' note would show if it were opened
    const doc = await p.evaluate(async () => {
      __dbg.S.autoRerun = false;
      const c = JSON.parse(JSON.stringify(__dbg.ctx)); c.FS = 7; if (c.sheet) c.sheet.FS = 7; delete c.base;
      const d = { format: 'se310-truss-sweep', version: 1, name: 'Mid-run', savedAt: new Date().toISOString(), message: '', mode: 'sweep', ctx: c, sheet: c.sheet, rows: JSON.parse(JSON.stringify(__dbg.rows.slice(0, 12))) };
      const t = await TrussFormats.toTsweep(JSON.parse(JSON.stringify(d))); d.rows.push({ wood: 'x' });
      window.__files = { json: new File([JSON.stringify(d)], 'mid.sweep.json'), tsweep: new File([t.bytes], 'mid.tsweep') };
      // start a run and pick the file in the same task; look in the moment the page answers the pick (a quick look can be over a few ms later),
      // or, with no answer, as soon as anything has changed or the run is over
      window.__midRun = async (go, kind, again) => {
        const $ = id => document.getElementById(id), T = $('toast');
        document.activeElement && document.activeElement.blur(); $('sweepFileBox').hidden = true; const rows = __dbg.rows;
        // the run waits at its first step until the pick is answered: on a slow machine a quick look was over before the file had been read (TE-B-2223).
        // Only the timers of 0 ms that starting the run sets are held, for 20 s at most; the page's own busy state and its answer are what is checked
        const timer = window.setTimeout, held = []; let free = false; const letGo = () => { free = true; held.splice(0).forEach(f => f()); };
        const hold = (f, ms, ...a) => ms ? timer(f, ms, ...a) : timer(() => { free ? f(...a) : held.push(() => f(...a)); }, 0);
        T.textContent = ''; await 0; window.setTimeout = hold; try { go(); } finally { window.setTimeout = timer; } timer(letGo, 20000);
        const rules = JSON.stringify(__dbg.ctx), busy0 = $('runSweep').disabled;
        const same = () => __dbg.rows === rows && JSON.stringify(__dbg.ctx) === rules && $('sweepFileBox').hidden;
        const pick = async kind => {
          const dt = new DataTransfer(); dt.items.add(window.__files[kind]); $('filePick').files = dt.files; $('filePick').dispatchEvent(new Event('change'));
          let hit = null; const look = () => { hit = hit || { busy: busy0 && $('runSweep').disabled, said: T.textContent, role: T.getAttribute('role'), same: same(), rows: __dbg.rows.length }; };
          const eye = new MutationObserver(look); eye.observe(T, { childList: true, characterData: true, subtree: true });
          while (!hit) { if (!same() || !$('runSweep').disabled) look(); await new Promise(r => setTimeout(r, 2)); }
          eye.disconnect(); return hit;
        };
        const hits = [await pick(kind)];
        // again: in the same run, one step is let go and the next is held, so that this pick meets a run with designs already tested (Black Hat, #984)
        if (again) {
          T.textContent = ''; await 0; window.setTimeout = hold;
          try { while (!free && !__dbg.live.done) { held.splice(0).forEach(f => f()); await new Promise(q => timer(q, 2)); } } finally { window.setTimeout = timer; }
          const l = __dbg.live; hits.push(Object.assign({ done: l.done, total: l.total }, await pick(again)));
        }
        letGo(); return hits;
      };
      return d;
    });
    const tell = () => p.evaluate(() => ({ n: __dbg.rows.length, FS: __dbg.ctx.FS, own: __dbg.S.mat.FS, pass: __dbg.rows.filter(r => r.passes).length, box: document.getElementById('sweepFileBox').hidden }));
    for (const [run, kind, name, again] of [['sweep', 'json', 'a sweep', 'tsweep'], ['pilot', 'tsweep', 'a quick look'], ['full', 'json', 'a full search']]) {
      const [h, h2] = await p.evaluate(([run, kind, again]) => { const $ = id => document.getElementById(id); return __midRun({ sweep: () => $('runSweep').click(), pilot: () => $('bigSearch').click(),
        full: () => { $('bigFull').click(); const e = $('bigHrs'); e.value = '0'; e.dispatchEvent(new Event('change')); $('bigGo').click(); } }[run], kind, again); }, [run, kind, again]);
      check(`BPD-77: a sweep file picked during ${name} isn't opened: the designs and rules stay, and no box says it came from a file`, h.busy && h.same, JSON.stringify(h));
      check(`BPD-77: during ${name} the message says why and what to do, and nothing else`, h.busy && h.said === SAID && h.role === 'status', JSON.stringify(h));
      if (again) check(`BPD-77: a sweep file picked when ${name} is already some way in isn't opened either, and the same message says why`, h2.done > 0 && h2.done < h2.total && h2.busy && h2.same && h2.said === SAID && h2.role === 'status', JSON.stringify(h2));
      await idle(); await p.waitForTimeout(200);
      const e = await tell();
      check(`BPD-77: after ${name} its designs and rules are its own`, e.n > 12 && e.FS === e.own && e.FS !== 7 && e.box, JSON.stringify(e));
      if (run === 'pilot') await p.waitForSelector('#bigFull', { state: 'attached', timeout: 120000 });
      await p.evaluate(() => { document.getElementById('rcInputs').checked = false; document.getElementById('rcGo').click(); }); const r = await tell();
      check(`BPD-77: after ${name} a re-check with the same rules leaves the pass count as it was`, r.pass === e.pass && r.n === e.n && r.FS === e.FS, JSON.stringify([e, r]));
    }
    // the file's own box says that it is open: waited for, 20 s at most, because a slow machine can need longer than open()'s 600 ms (#984)
    await open(p, 'sweep', write('mid.sweep.json', doc)); await p.waitForFunction(() => !document.getElementById('sweepFileBox').hidden, null, { timeout: 20000 }).catch(() => {}); const o = await tell();
    check('BPD-77: picked again after the run, the file opens with its own designs and rules', o.n === 12 && o.FS === 7 && !o.box, JSON.stringify(o));
    check('BPD-77: no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close(); srvR.close();
  }
  // ---------- UIE-64 (TE-B-2379): the LP output is hidden; its tab and its menu row show only with exactly ?lp=1
  {
    const srvS = await serve(undefined, { shell: true });
    const TAB = '#expTabs [data-x="lp"]', ROW = '#dockMenu [data-click="dlLp"]';
    const look = async p => { await p.click('#dockBtn'); await p.waitForSelector('#dockMenu:not([hidden])');
      const r = await p.evaluate(([t, r]) => ({ tab: !document.querySelector(t).hidden, row: document.querySelector(r).getClientRects().length > 0, picked: document.querySelector('#expTabs [aria-selected="true"]').dataset.x,
        pages: [...document.querySelectorAll('[data-xp]')].filter(e => !e.hidden).map(e => e.dataset.xp).join(), saved: JSON.parse(localStorage.getItem('se310-truss-v5') || '{}').expTab }), [TAB, ROW]);
      r.named = await p.getByRole('button', { name: /\bLP\b/ }).count() + await p.getByRole('tab', { name: /\bLP\b/ }).count(); return r; };
    for (const [where, url] of [['window layout', srvS.url + '?'], ['classic layout', srv.url + '&']]) {
      for (const q of ['', 'lp', 'lp=0', 'lp=true', 'lp=01', 'lp=1&lp=1']) {
        const p = await openPage(b, url + q), r = await look(p);
        check(`UIE-64: ${where}, link with '${q}': no LP tab, no LP row, and no key with that name`, !r.tab && !r.row && r.named === 0, JSON.stringify(r));
        if (q === '') {   // Tab through the open menu's import and export rows, from the first to past the last
          await p.focus('#dockMenu [data-click="saveBridge"]'); const seen = [];
          for (let i = 0; i < 12; i++) { const c = await p.evaluate(() => (document.activeElement.dataset || {}).click || ''); if (c) seen.push(c); await p.keyboard.press('Tab'); }
          check(`UIE-64: ${where}: Tab goes from Copy .py text to Member forces, never to the LP row`, !seen.includes('dlLp') && seen.indexOf('dlCsv') === seen.indexOf('copyPy') + 1 && seen.includes('copyPy') && seen.includes('openDocs'), seen.join(' '));
        }
        await p.close();
      }
      // a page that was left on the LP tab
      const p = await openPage(b, url + 'lp=1'); await p.evaluate(t => document.querySelector(t).click(), TAB); await p.waitForTimeout(600);
      await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && __dbg.res); const on = await look(p);
      check(`UIE-64: ${where}, ?lp=1: the LP tab and the LP row are there, and a saved LP tab comes back`, on.tab && on.row && on.picked === 'lp' && on.pages === 'lp' && on.saved === 'lp', JSON.stringify(on));
      await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && __dbg.res); const off = await look(p);
      check(`UIE-64: ${where}, without the flag: a page left on the LP tab opens on Bridge file`, !off.tab && !off.row && off.picked === 'bridge' && off.pages === 'bridge', JSON.stringify(off));
      check(`UIE-64: ${where}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
      await p.close();
    }
    srvS.close();
  }
} finally {
  await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
}
const fails = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} file checks passed`);
process.exit(fails.length ? 1 : 0);
