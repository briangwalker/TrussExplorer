// Shared bits for the Playwright tests: a tiny server for index.html, a browser, and check().
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');
export const SHOTS = path.join(ROOT, 'tests', 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

// Serve the built page the way GitHub Pages does (UTF-8 declared in the header). Pass {charset:false} to serve it bare.
// The tests written for v61 run the v61 page layout (?layout=classic); pass {shell:true} for the balsaPixel window layout.
export function serve(file = path.join(ROOT, 'index.html'), { charset = true, shell = false } = {}) {
  // index.html is built, not committed (balsaPixel-1.0): run_all.sh builds it first; on its own, run python3 build.py
  if (!fs.existsSync(file)) throw new Error(`${file} is missing: run python3 build.py first (or bash tests/run_all.sh)`);
  return new Promise(res => {
    const srv = http.createServer((q, r) => { r.setHeader('content-type', charset ? 'text/html; charset=utf-8' : 'text/html'); r.end(fs.readFileSync(file)); });
    srv.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}/${shell ? '' : '?layout=classic'}`, close: () => srv.close() }));
  });
}

// The restless bridge (#144, BPD-62) changes a new visitor's bridge once the page has been left alone for 6 s, and every suite is a new visitor.
// So every page of this browser starts with its stop stored, as if the person had stopped it before. {restless:true} leaves the real default.
export const restlessOff = () => { try { if (!localStorage.getItem('se310-truss-restless')) localStorage.setItem('se310-truss-restless', '{"stopped":true}'); } catch (e) {} };
export async function browser({ restless = false } = {}) {
  const b = await chromium.launch(); if (restless) return b;
  const ctx = b.newContext.bind(b), page = b.newPage.bind(b);
  b.newContext = async o => { const c = await ctx(o); await c.addInitScript(restlessOff); return c; };
  b.newPage = async o => { const p = await page(o); await p.addInitScript(restlessOff); return p; };
  return b;
}

// A page with Google Fonts answered empty (no network here) and errors collected
export async function openPage(b, url, viewport = { width: 1440, height: 900 }) {
  const p = await b.newPage({ viewport });
  p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 15000 });
  return p;
}
// the starter sweep builds in the background after load; wait for it instead of sleeping 20-25 s
export const waitRows = (p, ms = 60000) => p.waitForFunction(() => (__dbg.rows || []).length > 0, null, { timeout: ms });

// known: ticket ID of a defect already filed. It's reported but doesn't fail the run.
export function checker(prefix = '') {
  const results = [];
  const check = (name, ok, info = '', known = '') => {
    const k = !ok && known;
    results.push({ name: prefix + name, ok: !!ok || !!k });
    console.log(`${ok ? 'ok   ' : k ? 'KNOWN' : 'FAIL '} ${prefix}${name}${info !== '' ? '  — ' + info : ''}${k ? '  [' + known + ']' : ''}`);
  };
  check.results = results;
  return check;
}

// UIE-14 (TE-B-901): a focus ring measured on the pixels (QA's method, TE-B-887 (2)). Shoot the control and 8 px around it unfocused,
// then focused from the keyboard (:focus-visible): the ring band is every pixel that changed, and its median contrast is each changed
// pixel against the same pixel unfocused (WCAG 1.4.11). A clipped ring changes 0 pixels; a dimmed one gives a low median.
// The control is shot unfocused again after the focused shot: if the two differ, something else changed meanwhile (a theme's wood painted
// late, most likely what failed CI at 9538f76), so those pixels aren't the ring's, and it is measured again, up to 5 times. 'settled' says if it held still.
// n and med count every changed pixel; n24 and med24 only those that change by 24 levels or more over R+G+B, a11y.mjs check G's limit (RMA-146).
export async function ringPx(p, sel) {
  let r; for (let i = 0; i < 5; i++) { r = await ringPxOnce(p, sel); if (r.missing || r.settled) break; await p.waitForTimeout(300); }
  return r;
}
async function ringPxOnce(p, sel) {
  await p.mouse.move(2, 450);
  const box = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
  if (!box || !box.w) return { n: 0, med: 0, missing: true };
  const M = 8, x = Math.max(0, Math.floor(box.x - M)), y = Math.max(0, Math.floor(box.y - M)), clip = { x, y, width: Math.ceil(box.x + box.w + M) - x, height: Math.ceil(box.y + box.h + M) - y };
  await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await p.waitForTimeout(120);
  const off = await p.screenshot({ clip });
  await p.keyboard.press('Shift'); await p.evaluate(s => document.querySelector(s).focus({ preventScroll: true }), sel); await p.waitForTimeout(120);
  const fv = await p.evaluate(s => document.querySelector(s).matches(':focus-visible'), sel);
  const on = await p.screenshot({ clip });
  await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await p.waitForTimeout(120);
  const off2 = await p.screenshot({ clip });
  const r = await p.evaluate(async ([a, b]) => {
    const px = async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
    const A = await px(a), B = await px(b), lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (d, i) => 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]), cs = [], c24 = [];
    for (let i = 0; i < A.length; i += 4) if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) { const l1 = L(A, i), l2 = L(B, i), c = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); cs.push(c);
      if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) >= 24) c24.push(c); }
    const mid = v => { v.sort((m, n) => m - n); return v.length ? +v[v.length >> 1].toFixed(2) : 0; };
    return { n: cs.length, med: mid(cs), n24: c24.length, med24: mid(c24) };
  }, [off.toString('base64'), on.toString('base64')]);
  return { fv, ...r, settled: off.equals(off2) };
}
