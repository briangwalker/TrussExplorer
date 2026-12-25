// TE-B-2121 (Math on #852): what a large search saves to be resumed holds the designs up to the saved position and none after it, however
// long the database takes to open; so after a resume its counts are the same as in one go. The page's clock runs 50 times faster here,
// so that it saves every 0.12 s and not every 6 s, and every opening of the database takes 0.3 s longer.
//   node tests/ui/resumecount.mjs
import { serve, browser, openPage, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const srv = await serve(undefined, { shell: true }), b = await browser();
const check = checker('resumed search: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-resume-'));
// every design has a load of weight 0, so each stable one is counted once, as no result
const f = path.join(tmp, 'Zero.bridge.json'); fs.writeFileSync(f, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name: 'Zero', savedAt: new Date().toISOString(), bridge: { name: 'Zero', height: 60, panels: 4, anaMode: '2d', loads: [{ type: 'point', x: 100, w: 0 }] } }));
const slowDb = () => {
  const now = performance.now.bind(performance); performance.now = () => now() * 50;
  const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) {
    const r = open.apply(this, a); Object.defineProperty(r, 'onsuccess', { set(fn) { r.addEventListener('success', () => setTimeout(() => fn.call(r), 300)); } }); return r; };
  window.__cks = []; const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (v, k) { if (k === 'ckpt' && v) window.__cks.push(structuredClone(v)); return put.apply(this, arguments); };
};
const counts = m => { const g = re => { const x = m.match(re); return x ? +x[1].replace(/,/g, '') : null; }; return { all: g(/Full search: ([\d,]+) designs/), pass: g(/([\d,]+) pass ·/), fail: g(/([\d,]+) fail a check/), no: g(/([\d,]+) no result/), unstable: g(/([\d,]+) unstable/) }; };
const finish = p => p.waitForFunction(() => /^Full search:/.test(document.getElementById('sweepMsg').textContent), null, { timeout: 60000 }).then(() => p.textContent('#sweepMsg')).then(counts);

try {
  const p = await openPage(b, srv.url, { width: 1366, height: 900 });
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled && __dbg.rows.length > 0, null, { timeout: 60000 });
  await p.setInputFiles('#filePick', f); await p.waitForFunction(() => __dbg.S.name === 'Zero', null, { timeout: 10000 });
  await p.evaluate(() => { __dbg.S.autoRerun = false; [['swH0', 40], ['swH1', 100], ['swHs', 5]].forEach(([id, v]) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); }); });
  await p.evaluate(() => document.getElementById('bigSearch').click()); await p.waitForSelector('#bigFull', { state: 'attached', timeout: 90000 });
  await p.evaluate(slowDb);
  await p.evaluate(() => { document.getElementById('bigFull').click(); const h = document.getElementById('bigHrs'); h.value = '0'; h.dispatchEvent(new Event('change')); document.getElementById('bigGo').click(); });
  const one = await finish(p); await p.waitForTimeout(600);
  const cks = await p.evaluate(() => window.__cks.map(c => ({ k: c.k, seen: c.seen, unstable: c.unstable, no: (c.why || {}).noRes || 0, sample: c.sample.length })));
  check('the search saved its place while it ran', cks.length > 0 && cks.every(c => c.k > 0 && c.k < one.all), JSON.stringify(cks.slice(0, 4)));
  check('each saved place counts exactly the designs before it', cks.length > 0 && cks.every(c => c.seen + c.unstable === c.k && c.no === c.seen), JSON.stringify(cks.slice(0, 4)));
  check('...and keeps none after it for the grey cloud', cks.length > 0 && cks.every(c => c.sample === Math.min(c.seen, 15000)), JSON.stringify(cks.slice(0, 4)));
  // put a saved place back, reload and resume: the counts of the run in one go
  await p.evaluate(() => new Promise((res, rej) => { const c = window.__cks[Math.floor(window.__cks.length / 2)], o = indexedDB.open('se310-truss', 1); o.onerror = () => rej(o.error); o.onsuccess = () => { const t = o.result.transaction('big', 'readwrite'); t.objectStore('big').put(c, 'ckpt'); t.oncomplete = () => { o.result.close(); res(); }; t.onerror = () => rej(t.error); }; }));
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#ckResume', { state: 'attached', timeout: 30000 });
  await p.waitForFunction(() => !document.getElementById('runSweep').disabled, null, { timeout: 60000 });
  await p.evaluate(() => { document.getElementById('sweepMsg').textContent = ''; document.getElementById('ckResume').click(); });
  const two = await finish(p);
  check('after a resume the counts are those of the run in one go', one.no > 0 && one.no + one.unstable === one.all && JSON.stringify(one) === JSON.stringify(two), JSON.stringify({ one, two }));
  check('no page error', !p.errs.length, p.errs.join(' | ')); await p.close();
} finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const bad = check.results.filter(r => !r.ok).length;
console.log(`\n${check.results.length - bad}/${check.results.length} resumed-search checks pass`);
process.exit(bad ? 1 : 0);
