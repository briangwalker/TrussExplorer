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
