// QA keyboard and screen-reader script (QA and Accessibility, 2026-10-28; added by the Architecture Lead, board TE-B-053).
// Lives in tests/a11y/ while it still fails (6 of 28 on 647631e: #184, #241, #242, #68 points 5-6), so run_all.sh and CI
// don't run it yet; when it passes, move it to tests/ui/ and run_all.sh picks it up by itself. QA owns what it checks.
// The "QA's keyboard script" that the balsaPixel step issues (#211-#221) name in their acceptance checks.
//   node tests/a11y/a11y.mjs [page.html] [--classic]      (default: ../../index.html, the window layout)
// Needs playwright and axe-core: both pinned in package.json (npm ci). Exit 1 if any check fails.
// Checks, for the light and dark colour schemes and every built-in theme:
//   A. axe: no critical or serious findings inside #stage (the whole page with --classic)
//   B. Tab walk: every stop is visible, on screen, has a focus ring, never lands in the hidden classic page
//   C. ☰: Enter opens it with focus inside; Esc closes it and focus returns to ☰
//   D. every window's fold button: after each step focus stays on a control of that window (or its edge tab)
//   E. every open dialog: focus moves in, Tab stays in, Esc closes, focus returns to the opener
//   F. Analysis view (window layout): axe on each of its four tabs (Trade-off, Histogram, Curve, Members)
//   G. focus ring contrast (window layout): every visible control in #stage, ring pixels on against the same pixels off, 3:1 (WCAG 1.4.11)
//      and every focusable visible control takes focus; each control G skips is named with its reason (TE-B-945);
//      an aria-disabled control is measured like any other, only its 3:1 line is information (TE-B-969, WCAG 1.4.11 exemption)
// F and G come from QA's file of 2026-11-26 (TE-B-741, TE-B-744). The file stays in tests/a11y/ (run_all.sh and CI still
// don't run it) because it still fails on KNOWN items (#184, #242).
import { createRequire } from 'module';
import fs from 'fs'; import http from 'http'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), classic = args.includes('--classic');
const file = args.find(a => !a.startsWith('--')) || path.resolve(here, '..', '..', 'index.html');
if (!fs.existsSync(file)) { console.error(`${file} is missing: run python3 build.py first`); process.exit(1); }
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const launch = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] } : {};

const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${info ? '  — ' + info : ''}`); };

const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(file)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/${classic ? '?layout=classic' : ''}`;
const b = await chromium.launch(launch);

async function open(scheme) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme })).newPage();
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('se310-truss-restless', '{"stopped":true}'); } catch (e) {} });   // no restless bridge (#144) changing the page under the checks
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.goto(url); await p.waitForFunction(() => window.__dbg && window.__dbg.res, null, { timeout: 30000 });
  await p.waitForTimeout(1500); await p.addScriptTag({ content: axeSrc });
  return p;
}
const active = p => p.evaluate(() => { const e = document.activeElement; return !e || e === document.body ? '(body)' : (e.id ? '#' + e.id : e.tagName.toLowerCase()) + '«' + (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '»'; });
const root = classic ? 'document' : "document.getElementById('stage')";

try {
  for (const scheme of ['light', 'dark']) {
    const p = await open(scheme);
    const themes = classic ? [''] : await p.evaluate(() => { const s = document.querySelector('#themeSel'); return s ? [...s.options].map(o => o.value) : ['']; });
    for (const t of themes) {
      if (t) { await p.evaluate(t => { const s = document.querySelector('#themeSel'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true })); }, t); await p.waitForTimeout(500); }
      const tag = `${scheme}${t ? ' ' + t : ''}`;
      // A. axe
      const v = await p.evaluate(async r => { const res = await axe.run(eval(r), { resultTypes: ['violations'] }); return res.violations.filter(x => ['critical', 'serious'].includes(x.impact)).map(x => `${x.id} ×${x.nodes.length} (${x.nodes[0].target.join(' ')})`); }, root);
      check(`A ${tag}: axe has no critical or serious findings`, v.length === 0, v.slice(0, 5).join('; '));
      // G. focus ring contrast (QA 2026-11-23; measured on pixels since RMA-27, TE-B-887): for every visible control in #stage,
      // a clip of its box plus the ring margin with focus off, then the same clip with keyboard focus (:focus-visible) on.
      // Ring pixels are the pixels that changed inside the outline band (outside the border box for a positive outline-offset,
      // inside it for a negative one; a box-shadow ring counts any changed pixel in the clip). Contrast is the median WCAG
      // ratio of each ring pixel 'on' against the same pixel 'off'; fail under 3:1 (WCAG 1.4.11) or when no pixel changed.
      if (!classic) {
        const SEL = '#stage button,#stage select,#stage input,#stage [tabindex="0"]';
        await p.evaluate(() => document.activeElement && document.activeElement.blur());
        // TE-B-920 (1)-(2): each control is looked up again on every try (off, on, off again). G takes one list of the controls
        // at the start; a control whose id is unique in that list is found by its id among the controls now in #stage, and one
        // with no unique id is the node in that list (the list stays fixed, so a control added or removed during G can't shift
        // it). The page can rebuild an input while G runs (TE-B-918: swOnN, panelsR in dark notebook-calc-calc); when the node
        // G held is no longer connected and its id now gives a new node, that try's detail says 'rebuilt' and the new node is
        // measured. A rebuilt control with no id can't be found again: it reads 'rebuilt, focus() not taken'. That is
        // information, not a pass: the assert is the same, and a control whose focus really goes to another node still reads
        // 'focus on <other>' and stays red.
        // TE-B-961 (1): G takes its list only once the #stage controls stop changing (a theme switch rebuilds some of them):
        // the same nodes in the same order over two reads at least 300 ms apart, waiting at most 5 s. If the list never
        // settles, one information line says so and G goes on with the list as it is (not a check).
        const settle = await p.evaluate(async S => { const t0 = performance.now(); let a = [...document.querySelectorAll(S)];
          while (performance.now() - t0 < 5000) { await new Promise(r => setTimeout(r, 300)); const b = [...document.querySelectorAll(S)];
            if (a.length === b.length && a.every((e, k) => e === b[k])) return true; a = b; }
          return false; }, SEL);
        if (!settle) console.log(`      G ${tag}: the list of #stage controls was still changing after 5 s; G takes it as it is`);
        const ids = await p.evaluate(S => { const es = window.__gList = [...document.querySelectorAll(S)];
          const k = new Map(); es.forEach(e => e.id && k.set(e.id, (k.get(e.id) || 0) + 1));
          return window.__gIds = es.map(e => e.id && k.get(e.id) === 1 ? e.id : null); }, SEL);
        // TE-B-961 (2): a control with no unique id that is no longer connected is looked for again by its key (tag, aria-label,
        // trimmed text and its data-* attributes) among the controls now in #stage. Exactly one match is that control, rebuilt;
        // with 0 or 2+ matches it stays 'gone (rebuilt, no id)'.
        // TE-B-977 (RMA-32): when the full key matches NO control and the detached control has at least one data-* attribute,
        // a second key (tag and its data-* attributes only) is tried: the app rebuilds the View-switch buttons and its text can
        // change (Analysis gains a count badge) while its data-go stays. Exactly one match is that control, rebuilt; 0 or 2+
        // stay 'gone (rebuilt, no id)'. A 2+ match on the full key never falls through to the second key, and a control with no data-* never
        // gets it.
        // TE-B-988 (RMA-34): the second key's candidates leave out every control G's start list finds by a unique id (each
        // id looked up now, the way __gPick does): #navLast has the same data-go as Wireframe's 'Analysis' but is found by
        // its id, so it can't make that match 2. The full key and its candidates are unchanged.
        await p.evaluate(() => { window.__gHeld = null;
          const dat = x => [...x.attributes].filter(a => a.name.startsWith('data-')).map(a => [a.name, a.value]).sort();
          const key = x => JSON.stringify([x.tagName, x.getAttribute('aria-label') || '', x.textContent.trim(), dat(x)]);
          const key2 = x => JSON.stringify([x.tagName, dat(x)]);
          window.__gPick = (S, i, id) => { let e = window.__gList[i], gone = false;
            if (id) { e = null; for (const x of document.querySelectorAll(S)) if (x.id === id) { e = x; break; } }
            else if (e && !e.isConnected) { const all = [...document.querySelectorAll(S)], k = key(e);
              let m = all.filter(x => key(x) === k);
              if (!m.length && dat(e).length) { const k2 = key2(e), byId = new Set();
                for (const d of window.__gIds) if (d) { const x = all.find(y => y.id === d); if (x) byId.add(x); }
                m = all.filter(x => !byId.has(x) && key2(x) === k2); }
              e = m.length === 1 ? m[0] : null; gone = true; }
            const h = window.__gHeld, rebuilt = gone || !!(e && h && h !== e && !h.isConnected);
            if (e) window.__gHeld = e; return { e, rebuilt }; }; });
        const n = ids.length, byIndex = [], rebuiltAny = new Set();
        await p.keyboard.press('Shift');          // keyboard modality, so a script focus() matches :focus-visible
        const frames = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const shot = async c => (await p.screenshot({ clip: c, animations: 'disabled', caret: 'hide' })).toString('base64');
        // a stable picture (TE-B-899 (1)): shoot again, 100 ms apart, until two shots in a row match, at most 5 shots;
        // null when they never match, so the line reads 'ring unstable'. This waits for the page to settle; it never retries the assert.
        // 'Match' uses the same 24-level threshold as a changed ring pixel below: raster noise of 2-5 levels (Notebook paper,
        // anti-aliasing) is not movement, so two shots match when no pixel differs by 24 or more over R+G+B.
        const same = (a, b) => a === b || p.evaluate(async ([a, b]) => {
          const dec = async s => { const bm = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))], { type: 'image/png' }));
            const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height).data; };
          const A = await dec(a), B = await dec(b); if (A.length !== B.length) return false;
          for (let k = 0; k < A.length; k += 4) if (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]) >= 24) return false;
          return true;
        }, [a, b]);
        const steady = async c => { let a = await shot(c); for (let t = 1; t < 5; t++) { await p.waitForTimeout(100); const b = await shot(c); if (await same(a, b)) return b; a = b; } return null; };
        const bad = new Map();
        // the control's box and ring, measured now; scroll it into view only the first time, so every later focus() keeps it in place
        // TE-B-945 (1): when the control can't be measured, measure() says why instead of returning null. A skip is
        // { skip: reason, name } ('gone', 'not rendered', 'disabled', 'inert'), checked in that order and
        // before focus() is called; a miss is { miss: 'focus() not taken (focus on <who>)', name }: a focusable, rendered
        // control that didn't take focus. TE-B-969: aria-disabled is not a skip (the control stays in the Tab order, so
        // WCAG 2.4.7 still wants a ring); it is marked ad, and only its 3:1 result becomes an information line below.
        const measure = (i, scroll) => p.evaluate(([S, i, id, scroll]) => {
          if (scroll) window.__gHeld = null;   // a new control: nothing held yet
          const { e, rebuilt } = window.__gPick(S, i, id);
          const nm = x => x.id || x.getAttribute('aria-label') || x.textContent.trim().slice(0, 12) || x.tagName, o = window.__gList[i];
          if (!e) return { gone: true, rebuilt, skip: rebuilt ? 'gone (rebuilt, no id)' : 'gone', name: id || (o ? `${nm(o)} #${i}` : `#${i}`) };
          const name = nm(e);
          if (!e.offsetParent || !(e.getBoundingClientRect().width > 0)) return { skip: 'not rendered', rebuilt, name };
          if (e.matches(':disabled')) return { skip: 'disabled', rebuilt, name };   // its own disabled, or a disabled fieldset's
          if (e.closest('[inert]')) return { skip: 'inert', rebuilt, name };
          const ad = !!e.closest('[aria-disabled="true"]');
          if (scroll) e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          e.focus({ preventScroll: true });
          if (document.activeElement !== e) { const a = document.activeElement;
            const who = !a || a === document.body ? 'body' : (a.id || a.getAttribute('aria-label') || a.tagName).slice(0, 16);
            return { miss: `focus() not taken (focus on ${who})`, rebuilt, name, ad }; }
          const cs = getComputedStyle(e), r = e.getBoundingClientRect();
          const ring = { os: cs.outlineStyle, ow: parseFloat(cs.outlineWidth) || 0, oo: parseFloat(cs.outlineOffset) || 0, sh: cs.boxShadow !== 'none' };
          e.blur();
          return { ...ring, rebuilt, r: { l: r.left, t: r.top, rt: r.right, b: r.bottom }, name, ad };
        }, [SEL, i, ids[i], scroll]);
        const clipOf = g => {
          const m = g.os === 'none' ? 8 : g.ow + Math.abs(g.oo) + 2;
          const W = 1440, H = 900;
          const x0 = Math.max(0, Math.floor(g.r.l - m)), y0 = Math.max(0, Math.floor(g.r.t - m));
          const x1 = Math.min(W, Math.ceil(g.r.rt + m)), y1 = Math.min(H, Math.ceil(g.r.b + m));
          return x1 - x0 < 1 || y1 - y0 < 1 ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
        };
        // where the box is now, against where the clip was cut (0.5 px), and whether it still has keyboard focus.
        // TE-B-913 (1): when it doesn't hold, the line says which of the three it was, with the numbers:
        // 'focus on <active element>' (activeElement isn't the control), 'no :focus-visible' (focused, but not keyboard focus),
        // or 'moved dx,dy' (the largest edge shift, in px).
        const where = (i, r) => p.evaluate(([S, i, id, r]) => { const { e, rebuilt } = window.__gPick(S, i, id), a = document.activeElement;
          if (!e) return { active: false, fv: false, who: 'gone', still: false, dx: 0, dy: 0, rebuilt };
          const q = e.getBoundingClientRect();
          const dl = q.left - r.l, dt = q.top - r.t, dr = q.right - r.rt, db = q.bottom - r.b;
          const dx = Math.abs(dl) > Math.abs(dr) ? dl : dr, dy = Math.abs(dt) > Math.abs(db) ? dt : db;
          return { active: a === e, fv: a === e && e.matches(':focus-visible'), who: !a || a === document.body ? 'body' : (a.id || a.getAttribute('aria-label') || a.tagName).slice(0, 16),
            still: Math.max(Math.abs(dl), Math.abs(dt), Math.abs(dr), Math.abs(db)) < .5, dx: +dx.toFixed(1), dy: +dy.toFixed(1), rebuilt }; }, [SEL, i, ids[i], r]);
        const why = (w1, w2) => !w1.active ? `focus on ${w1.who}` : !w1.fv ? 'no :focus-visible' : !w1.still ? `moved ${w1.dx},${w1.dy} px` : `moved ${w2.dx},${w2.dy} px after blur`;
        // TE-B-945 (2)-(3): every control G passes over is named with its reason. Skips are information lines, by reason;
        // a 'focus() not taken' on an enabled, rendered control is its own red check below, never a 'weak' ring.
        const skips = new Map(), misses = [], adInfo = [];
        const skip = (r, name) => { if (!skips.has(r)) skips.set(r, []); skips.get(r).push(name); };
        for (let i = 0; i < n; i++) {
          let g = await measure(i, true);
          if (g.skip) { skip(g.skip, g.name); continue; }
          if (g.miss) { misses.push(`${g.name} ${g.miss}`); continue; }
          if (g.os === 'none' && !g.sh) { skip('no ring claimed', g.name); continue; }   // the Tab walk (B) reports that
          if (!ids[i]) byIndex.push(g.name);
          let clip = clipOf(g);
          if (!clip) { skip('no clip on screen', g.name); continue; }          // off screen even after focus scrolled it in
          // off, on, off again: a pixel that differs between the two 'off' shots is moving (a chart, a toast) and is left out;
          // the 'on' shot counts only if the control still has keyboard focus once it is taken.
          // Each shot is a steady one (two matching shots in a row); focus is checked again after the 'on' shot settles.
          // TE-B-910: when the layout moved the box during a try, the box is measured again and the clip cut again before
          // the next try (at most 5), so a set of three shots is always of one box in one place. This waits for the layout
          // to hold still; the contrast assert below runs once, on the set that held.
          let off, on, off2, held = false; const causes = [];
          for (let t = 0; t < 5 && !held; t++) {
            let rb = false;
            if (t) { const h = await measure(i, false); if (h.skip || h.miss) { causes.push((h.rebuilt ? 'rebuilt, ' : '') + (h.miss || h.skip)); break; }
              rb = h.rebuilt; g = { ...h, name: g.name }; clip = clipOf(g); if (!clip) break; }
            await frames(); off = await steady(clip);
            rb = (await p.evaluate(([S, i, id]) => { const { e, rebuilt } = window.__gPick(S, i, id); e && e.focus({ preventScroll: true }); return rebuilt; }, [SEL, i, ids[i]])) || rb;
            await frames();
            on = await steady(clip);
            const w1 = await where(i, g.r);
            await p.evaluate(() => document.activeElement && document.activeElement.blur()); await frames();
            off2 = await steady(clip);
            const w2 = await where(i, g.r);
            rb = rb || w1.rebuilt || w2.rebuilt; if (rb) rebuiltAny.add(g.name);
            held = w1.fv && w1.still && w2.still; if (!held) causes.push((rb ? 'rebuilt, ' : '') + why(w1, w2));
          }
          if (!held) { bad.set(g.name, `${g.name} not measured, ${causes.length} tries: ${causes.join('; ')}`); continue; }
          const x0 = clip.x, y0 = clip.y;
          if (!off || !on || !off2) { bad.set(g.name, `${g.name} ring unstable (${!on ? 'on' : 'off'} never settled)`); continue; }
          const v = await p.evaluate(async ([a, b, a2, g, x0, y0]) => {
            const dec = async s => { const bm = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))], { type: 'image/png' }));
              const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return { w: bm.width, d: x.getImageData(0, 0, bm.width, bm.height).data }; };
            const A = await dec(a), B = await dec(b), A2 = await dec(a2);
            const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
            const lum = (d, k) => .2126 * f(d[k]) + .7152 * f(d[k + 1]) + .0722 * f(d[k + 2]);
            const lo = g.oo - 1.5, hi = g.oo + g.ow + 1.5, all = g.os === 'none', vs = [];
            for (let k = 0, j = 0; k < A.d.length; k += 4, j++) {
              if (Math.abs(A.d[k] - A2.d[k]) + Math.abs(A.d[k + 1] - A2.d[k + 1]) + Math.abs(A.d[k + 2] - A2.d[k + 2]) >= 24) continue;   // moving
              if (Math.abs(A.d[k] - B.d[k]) + Math.abs(A.d[k + 1] - B.d[k + 1]) + Math.abs(A.d[k + 2] - B.d[k + 2]) < 24) continue;
              const px = x0 + j % A.w + .5, py = y0 + Math.floor(j / A.w) + .5;
              const dx = Math.max(g.r.l - px, px - g.r.rt), dy = Math.max(g.r.t - py, py - g.r.b);
              const d = Math.max(dx, dy);   // signed distance to the border box: + outside, - inside
              if (!all && (d < lo || d > hi)) continue;
              const x = lum(A.d, k), y = lum(B.d, k); vs.push((Math.max(x, y) + .05) / (Math.min(x, y) + .05));
            }
            if (!vs.length) return { n: 0 };
            vs.sort((p, q) => p - q);
            return { n: vs.length, med: vs[vs.length >> 1], under: Math.round(100 * vs.filter(c => c < 3).length / vs.length) };
          }, [off, on, off2, g, x0, y0]);
          if (!v.n) bad.set(g.name, `${g.name} no visible ring`);
          else if (g.ad) adInfo.push(`${g.name} ${v.med.toFixed(2)}:1`);   // TE-B-969 (3): WCAG 1.4.11 exempts inactive components
          else if (v.med < 3) bad.set(g.name, `${g.name} median ${v.med.toFixed(2)}:1, ${v.under}% under 3:1`);
        }
        const weak = [...bad.values()], all = process.env.A11Y_ALL, first = a => all ? a : a.slice(0, 4);
        check(`G ${tag}: focus ring is at least 3:1 against its background`, weak.length === 0, `${weak.length} weak: ` + first(weak).join(', '));   // A11Y_ALL=1 lists every weak control
        check(`G ${tag}: every focusable visible control takes focus`, misses.length === 0, `${misses.length} miss: ` + first(misses).join(', '));
        // information line (not a check): the skips by reason, with the first 4 names (A11Y_ALL=1 lists all)
        const sk = [...skips].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
        console.log(`      G ${tag}: ${sk.reduce((s, [, v]) => s + v.length, 0)} of ${n} skipped${sk.length ? ': ' + sk.map(([w, v]) => `${w} ${v.length} (${first(v).join(', ')}${!all && v.length > 4 ? ', ...' : ''})`).join('; ') : ''}`);
        // information line (not a check): each aria-disabled control's ring contrast, not counted in the 3:1 check or the weak count
        for (const a of adInfo) console.log(`      G ${tag}: aria-disabled, 3:1 not counted: ${a}`);
        // information lines (not checks): which controls have no unique id (found as the node in the start list), and which were rebuilt during G
        console.log(`      G ${tag}: ${byIndex.length} of ${n} with no unique id${byIndex.length ? ': ' + byIndex.join(', ') : ''}; rebuilt: ${rebuiltAny.size ? [...rebuiltAny].join(', ') : 'none'}`);
      }
    }
    if (scheme === 'dark') { await p.close(); continue; }
    // B. Tab walk (light, default theme)
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    const bad = new Set(); const seen = new Set();
    for (let i = 0; i < 300; i++) {
      await p.keyboard.press('Tab');
      const s = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        const vis = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
        const hiddenPage = !!e.closest('.wrap') && document.body.classList.contains('shell');
        return { k: (e.id || e.tagName) + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20), vis, ring, hiddenPage }; });
      if (!s) continue; seen.add(s.k);
      if (!s.vis) bad.add('hidden: ' + s.k); else if (!s.ring) bad.add('no ring: ' + s.k); if (s.hiddenPage) bad.add('classic page: ' + s.k);
    }
    check(`B Tab walk: ${seen.size} stops, all visible with a focus ring`, bad.size === 0, [...bad].slice(0, 6).join(' | '));
    // C. ☰
    await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    const inMenu = await p.evaluate(() => !!document.activeElement.closest('#dockMenu'));
    check('C ☰ opens with focus on its first item', inMenu, 'focus: ' + await active(p));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check('C Esc closes ☰ and focus returns to ☰', await p.evaluate(() => document.getElementById('dockMenu').hidden && document.activeElement.id === 'dockBtn'), 'focus: ' + await active(p));
    // D. window fold buttons
    if (!classic) {
      const wins = await p.evaluate(() => [...document.querySelectorAll('#stage [id^="win-"]')].map(w => w.id));
      for (const w of wins) {
        for (let step = 1; step <= 2; step++) {
          const btn = p.locator(`#${w} [data-step="shrink"]:visible`).first();
          if (!(await btn.count())) break;
          const exp = await btn.getAttribute('aria-expanded');
          await btn.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
          const ok = await p.evaluate(w => { const e = document.activeElement; return !!e && e !== document.body && (!!e.closest('#' + w) || e.dataset.part === 'edge-tab'); }, w);
          check(`D ${w} fold step ${step}: focus stays on the window or its edge tab`, ok, 'focus: ' + await active(p));
          if (step === 1) check(`D ${w} fold button says its state (aria-expanded)`, exp !== null, 'aria-expanded=' + exp);
        }
        await p.evaluate(() => { if (window.TrussApp && TrussApp.hooks && TrussApp.hooks.resetWindows) TrussApp.hooks.resetWindows(); });
      }
    }
    // E. dialogs opened from ☰ (Build documents is the one teams use on build day)
    await p.focus('#dockBtn'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    const opener = p.locator('#dockMenu [data-click="openDocs"]');
    if (await opener.count()) {
      await opener.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
      check('E Build documents: focus moves into the dialog', await p.evaluate(() => !!document.activeElement.closest('#docModal')), 'focus: ' + await active(p));
      let out = 0; for (let i = 0; i < 80; i++) { await p.keyboard.press('Tab'); if (!(await p.evaluate(() => !!document.activeElement.closest('#docModal')))) out++; }
      check('E Build documents: Tab stays inside', out === 0, `${out} of 80 Tabs left the dialog`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      check('E Build documents: Esc closes it', await p.evaluate(() => document.getElementById('docModal').hidden));
      const back = await active(p);
      check('E Build documents: focus returns to what opened it', /openDocs|Build documents|dockBtn|Menu/.test(back), 'focus: ' + back);
    }
    // F. Analysis view: axe on every tab (QA 2026-11-19)
    if (!classic && await p.locator('[data-view="analysis"]').count()) {
      await p.evaluate(() => { const bs = [...document.querySelectorAll('[data-view="analysis"]')]; (bs.find(b => b.offsetParent) || bs[0]).click(); }); await p.waitForTimeout(600);
      for (const t of ['trade', 'hist', 'curve', 'mem']) {
        const tab = p.locator(`[role="tab"][data-t="${t}"]`).first(); if (!(await tab.count())) continue;
        const name = (await tab.textContent()).trim(); await tab.evaluate(e => e.click()); await p.waitForTimeout(500);
        const v = await p.evaluate(async () => { const res = await axe.run(document.getElementById('stage') || document, { resultTypes: ['violations'] }); return res.violations.filter(x => ['critical', 'serious'].includes(x.impact)).map(x => `${x.id} ×${x.nodes.length} (${x.nodes[0].target.join(' ')})`); });
        check(`F Analysis tab "${name}": axe has no critical or serious findings`, v.length === 0, v.slice(0, 4).join('; '));
      }
      await p.evaluate(() => { const b = document.querySelector('[data-view]:not([data-view="analysis"])'); if (b) b.click(); }); await p.waitForTimeout(400);
    }
    check('no script errors', p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const fails = results.filter(x => !x).length;
console.log(`\n${results.length - fails}/${results.length} accessibility checks passed`);
process.exit(fails ? 1 : 0);
