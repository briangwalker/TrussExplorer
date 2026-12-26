// The gallery page on the real built page (#384; UI-G1-G5), with the Architecture Lead's guards (TE-B-230):
//  (a) nothing without exactly ?gallery=1, (b) it starts after the page loads, (c) <section id="gallery" data-slot="bg">
//  inside #stage, the app's windows hidden only while it's open, (d) storage byte-identical after a visit,
//  (e) no network, no page errors. Plus UI-G1: every piece and state, labelled, and the coverage list.
//   node tests/ui/gallery.mjs
import { serve, browser, openPage, waitRows, checker, SHOTS } from './harness.mjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// UIE-20 (TE-B-1394): the two coverage maps as they are in the repo, counted here by a separate reading of the tables
const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs');
const MAP_TEXT = { ui: fs.readFileSync(path.join(DOCS, 'ui-coverage.md'), 'utf-8'), art: fs.readFileSync(path.join(DOCS, 'art-coverage.md'), 'utf-8') };
const mapRows = (md, pre) => md.split('\n').filter(l => new RegExp('^\\|\\s*' + pre + '-[A-Z]+\\d[^|]*\\|[^|]*\\|\\s*(not built|partly)\\s*\\|', 'i').test(l)).map(l => l.split('|')[1].trim());
const WANT = { ui: mapRows(MAP_TEXT.ui, 'UI'), art: mapRows(MAP_TEXT.art, 'ART') };

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('gallery: ');
const base = srv.url.replace(/\?.*$/, '');

// localStorage plus every record of the IndexedDB store 'big' (cur, last, ckpt), as one string
const snapshot = p => p.evaluate(async () => {
  // Every byte is compared, openMap (which sections are open) too: since #405 a plain reload no longer changes it.
  const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
  const idb = await new Promise(res => { try {
    const r = indexedDB.open('se310-truss', 1); r.onupgradeneeded = () => r.result.createObjectStore('big');
    r.onerror = () => res('no idb'); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('big')) { db.close(); return res({}); }
      const out = {}, tx = db.transaction('big', 'readonly'), st = tx.objectStore('big'), c = st.openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out[String(cur.key)] = JSON.stringify(cur.value); cur.continue(); } };
      tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = () => { db.close(); res('idb error'); }; };
  } catch (e) { res('no idb'); } });
  return JSON.stringify({ ls: Object.keys(ls).sort().map(k => [k, ls[k]]), idb });
});
// the program keeps writing for a moment after a load (the starter sweep saves its rows): wait until two snapshots 700 ms apart agree
async function settled(p, ms = 20000) {
  let prev = await snapshot(p); const t0 = Date.now();
  while (Date.now() - t0 < ms) { await p.waitForTimeout(700); const cur = await snapshot(p); if (cur === prev) return cur; prev = cur; }
  return prev;
}
const load = async (p, url) => { await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__dbg && window.__dbg.res); await waitRows(p); };
// what changed between two snapshots, in a few words (for the check's message)
const what = (x, y) => { if (x === y) return ''; const A = JSON.parse(x), B = JSON.parse(y), la = Object.fromEntries(A.ls), lb = Object.fromEntries(B.ls), out = [];
  for (const k of new Set([...Object.keys(la), ...Object.keys(lb)])) if (la[k] !== lb[k]) { const u = la[k] || '', v = lb[k] || ''; let i = 0; while (u[i] === v[i]) i++; out.push(`${k} @${i}: ${JSON.stringify(u.slice(Math.max(0, i - 30), i + 30))} -> ${JSON.stringify(v.slice(Math.max(0, i - 30), i + 30))}`); }
  if (JSON.stringify(A.idb) !== JSON.stringify(B.idb)) out.push('idb ' + [...new Set([...Object.keys(A.idb || {}), ...Object.keys(B.idb || {})])].filter(k => (A.idb || {})[k] !== (B.idb || {})[k]).join(','));
  return out.join(' | '); };
const visible = (p, q) => p.evaluate(q => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }, q);

try {
  // ---------- (a) without exactly ?gallery=1 it does nothing ----------
  // (#te-pieces isn't checked: since #390 the shell itself installs the pieces' CSS on every load; TE-B-307)
  for (const q of ['', '?gallery=0', '?gallery', '?gallery=true', '?gallery=1&gallery=1']) {
    const p = await openPage(b, base + q); await p.waitForTimeout(200);
    const none = await p.evaluate(() => !document.getElementById('gallery') && !document.getElementById('te-gallery') && window.TrussGallery && !TrussGallery.active);
    check(`'${q || '(no parameter)'}' builds nothing (UI-G2, guard a)`, none);
    await p.close();
  }

  // ---------- (d) storage: a saved bridge first, then a normal load twice (the baseline), then the gallery ----------
  const p0 = await openPage(b, base); await waitRows(p0); await p0.waitForTimeout(800);
  await p0.evaluate(() => { const h = document.getElementById('h') || document.querySelector('input[type=number]'); if (h) { h.value = String(+h.value + 1); h.dispatchEvent(new Event('input', { bubbles: true })); h.dispatchEvent(new Event('change', { bubbles: true })); } });
  await p0.waitForTimeout(800);
  const ctx = p0.context();
  await load(p0, base);
  const normalReqs = new Set(); const onReq = r => { if (!/^data:|^blob:/.test(r.url())) normalReqs.add(r.url().replace(/\?gallery=1$/, '')); };
  p0.on('request', onReq);
  // The program itself fills in some saved state over its first loads (which sections are open, openMap), so load it
  // until two settled loads in a row agree; that is the baseline the gallery visit must leave unchanged (TE-B-307).
  let before = await settled(p0), baseline = null;
  for (let i = 0; i < 5 && baseline === null; i++) { await load(p0, base); const cur = await settled(p0); if (cur === before) baseline = cur; else before = cur; }
  p0.off('request', onReq);
  check('baseline: normal loads of the program settle to the same storage (so the gallery check below means something)', baseline !== null);
  if (baseline === null) baseline = before;

  // ---------- open the gallery in the same browser context, so it sees the same storage ----------
  const reqs = [], errs = [];
  const p = p0; p.on('request', r => { if (!/^data:|^blob:/.test(r.url())) reqs.push(r.url()); }); p.on('pageerror', e => errs.push(e.message));
  await load(p, base + '?gallery=1'); await settled(p);
  // (e) the gallery adds no request of its own: everything it loads, a normal load of the program loads too
  const gReqs = reqs.map(u => u.replace(/\?gallery=1$/, '')).filter(u => !normalReqs.has(u));

  // ---------- (b), (c) ----------
  check('?gallery=1 opens it after the page loads (UI-G2, guard b)', await p.evaluate(() => TrussGallery.active && !!document.getElementById('gallery')));
  check('it is <section id="gallery" data-slot="bg"> inside #stage (guard c)', await p.evaluate(() => { const g = document.getElementById('gallery'); return g.tagName === 'SECTION' && g.dataset.slot === 'bg' && g.parentElement.id === 'stage'; }));
  check('the app\'s windows are hidden while it is open (guard c)', !(await visible(p, '#win-inputs')) && !(await visible(p, '#shellNav')) && await visible(p, '#gallery'));
  check('the program underneath still ran (its results exist) and kept its own theme', await p.evaluate(() => !!(window.__dbg && __dbg.res) && !!document.getElementById('stage').dataset.theme));

  // ---------- UI-G1: every piece, every state, labelled; coverage ----------
  const parts = await p.evaluate(() => ['window', 'window-title', 'edge-tab', 'stepper', 'button', 'icon-button', 'chip', 'toggle', 'tabs', 'tab', 'slider', 'slider-band', 'results', 'badge']
    .filter(x => !document.querySelector(`#gallery [data-part="${x}"]`)));
  check('every shared piece is on the page (UI-G1)', parts.length === 0, parts.join(', '));
  check('windows in words, icons and tab, over a picture (UI-G1, UI-A3)', await p.evaluate(() => ['W', 'I', 'T'].every(s => document.querySelector(`#gallery .s-pan[data-state="${s}"]`)) && document.querySelectorAll('#gallery .g-frame .te-picture').length >= 4));
  check('the peek is shown open by the window\'s own code (UI-W9, UI-W17)', await p.evaluate(() => document.getElementById('win-g-peek').classList.contains('peek')) && await visible(p, '#win-g-peek'));
  check('controls default, pressed and disabled; toggles on and off; sliders past a rule and at a wall', await p.evaluate(() => {
    const q = s => document.querySelector('#gallery ' + s);
    return q('.s-b[aria-pressed="true"]') && q('.s-b:disabled') && q('.te-chip[aria-pressed="false"]') && q('[role="switch"][aria-checked="true"]') && q('[role="switch"][aria-checked="false"]')
      && q('.te-slider[data-over="rule"]') && q('.te-slider[data-wall="lo"]') && q('.te-slider[data-swept]');
  }));
  check('the results card passing, failing and unstable; its pop-up closed until clicked (UI-G1, UI-W8)', await p.evaluate(() => { const t = document.getElementById('gallery').textContent; return /✓ PASSES/.test(t) && /✕ FAILS/.test(t) && /✕ UNSTABLE/.test(t); }) && !(await visible(p, '#g-pop')));
  check('every item names its rules (UI-G1)', await p.evaluate(() => [...document.querySelectorAll('#gallery .g-item')].every(f => /(UI|ART)-[A-Z]+\d/.test(f.querySelector('figcaption').textContent))));
  check('pieces not built yet show as cards naming their rules (UI-G3)', await p.evaluate(() => document.querySelectorAll('#gallery [data-g-notbuilt]').length >= 6 && [...document.querySelectorAll('#gallery [data-g-notbuilt]')].every(c => /(UI|ART)-[A-Z]+\d/.test(c.textContent))));
  check('the page ends with the coverage list (UI-G1)', await p.evaluate(() => /UI-A3/.test(document.querySelector('[data-g-shown]').textContent) && /UI-I8/.test(document.querySelector('[data-g-missing]').textContent)));
  // ---------- UIE-20: the 'Not built yet' section from the two coverage maps (UI-G1, UI-G3; TE-B-1394) ----------
  const nb = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('#gallery .g-nbs [data-g-nb-rule]')], g = document.getElementById('gallery');
    const last = [...g.children].pop();
    return { rules: cards.map(c => c.dataset.gNbRule), ui: [...document.querySelectorAll('#gallery [data-g-nb-map="ui"] [data-g-nb-rule]')].map(c => c.dataset.gNbRule),
      art: [...document.querySelectorAll('#gallery [data-g-nb-map="art"] [data-g-nb-rule]')].map(c => c.dataset.gNbRule),
      atEnd: !!last && last.classList.contains('g-nbs'), maps: TrussGallery.maps(),
      cards: cards.map(c => ({ rule: c.dataset.gNbRule, status: c.dataset.gNbStatus, tag: (c.querySelector('.g-nbm-tag') || {}).textContent || '', text: c.textContent,
        border: getComputedStyle(c).borderTopStyle, cls: c.className, tape: !!c.querySelector('.pip-tape, [class*="tape"]') })) };
  });
  check(`the section has one card per 'not built' or 'partly' row of the two maps (${WANT.ui.length} UI + ${WANT.art.length} ART)`, nb.rules.length === WANT.ui.length + WANT.art.length && JSON.stringify(nb.ui) === JSON.stringify(WANT.ui) && JSON.stringify(nb.art) === JSON.stringify(WANT.art), `${nb.ui.length} + ${nb.art.length}`);
  check('the maps in the page are the repo\'s files as built (read at build time, never hand-copied)', nb.maps && nb.maps.ui === MAP_TEXT.ui && nb.maps.art === MAP_TEXT.art);
  check('grouped by map, UI first then ART, and the section ends the gallery', nb.atEnd && nb.rules.join() === nb.ui.concat(nb.art).join());
  const tagRe = { partly: /^PARTLY BUILT · (#\d+.*|no issue) · .+$/, 'not-built': /^NOT BUILT · (#\d+.*|no issue) · .+$/ };
  check("the maps give at least one 'not built' card and one 'partly' card, so both headings are checked (#912)", Object.keys(tagRe).every(s => nb.cards.some(c => c.status === s)));
  const badTag = nb.cards.filter(c => !tagRe[c.status].test(c.tag) || !c.text.includes(c.rule));
  check("each card names its rule and says 'NOT BUILT · #issue · target', or 'PARTLY BUILT · ...' on a 'partly' row (#912)", badTag.length === 0, badTag.slice(0, 3).map(c => c.rule + ': ' + c.tag).join(' | '));
  const rowOf = (md, rule) => md.split('\n').find(l => l.split('|')[1] && l.split('|')[1].trim() === rule).split('|').map(x => x.trim());
  const badCell = nb.cards.filter(c => { const r = rowOf(c.rule.startsWith('UI') ? MAP_TEXT.ui : MAP_TEXT.art, c.rule); const iss = /^[—-]$/.test(r[4]) ? 'no issue' : r[4];
    return !c.tag.includes(iss) || !c.tag.endsWith(/^[—-]$/.test(r[5]) ? 'no target' : r[5]) || (r[3].toLowerCase() === 'partly') !== (c.status === 'partly'); });
  check('each card\'s issue and target are its map row\'s', badCell.length === 0, badCell.slice(0, 3).map(c => c.rule).join(', '));
  check('a partly-built card says what part is missing', nb.cards.filter(c => c.status === 'partly').every(c => /Partly built\. Missing: \S/.test(c.text)));
  check("the box is a plain dashed box, not the PIP's NOT LOADED tape (FVL, TE-B-1314)", nb.cards.every(c => c.border === 'dashed' && !c.tape && !/pip/.test(c.cls) && !/NOT LOADED/.test(c.tag)));   // the tag, not the note: a map note may quote the PIP's words (UI-A11)
  // a map row that becomes 'built' takes its card away (a copied map, changed in the page only; nothing is saved)
  const moved = await p.evaluate(() => {
    const m = TrussGallery.maps(), first = TrussGallery.notBuilt(m).find(r => r.map === 'ui' && r.status === 'not built');
    const copy = { ui: m.ui.split('\n').map(l => l.startsWith('| ' + first.rule + ' |') ? l.replace(/\|\s*not built\s*\|/, '| built |') : l).join('\n'), art: m.art };
    const box = document.createElement('div'); box.innerHTML = TrussGallery.notBuiltHTML(copy);
    const before = document.querySelectorAll('#gallery .g-nbs [data-g-nb-rule]').length, after = box.querySelectorAll('[data-g-nb-rule]').length;
    return { rule: first.rule, before, after, gone: !box.querySelector(`[data-g-nb-rule="${first.rule}"]`) };
  });
  check('a map row changed to built makes its card disappear (copied map)', moved.after === moved.before - 1 && moved.gone, JSON.stringify(moved));
  check('the section is a named region, its groups headed (screen reader)', await p.evaluate(() => { const s = document.querySelector('#gallery section.g-nbs'); return !!s && s.getAttribute('aria-label') === 'Not built yet, from the coverage maps' && s.querySelectorAll('h4').length === 2 && !s.querySelector('[tabindex]'); }));
  check('the contrast table is filled from this theme\'s tokens, focus pairs included (ART-C6)', await p.evaluate(() => document.querySelectorAll('[data-g-pairs] tbody tr').length >= 15 && /focus on hot/.test(document.querySelector('[data-g-pairs]').textContent)));
  await p.screenshot({ path: path.join(SHOTS, 'gallery-top.png') });

  // ---------- use everything: clicks and keys must stay inside the gallery ----------
  await p.click('#g-res');
  check('the card opens its pop-up (UI-W8)', await visible(p, '#g-pop'));
  await p.keyboard.press('Escape');
  check('Esc closes the open pop-up and returns focus to the results card (UI-W8)', !(await visible(p, '#g-pop')) && await p.evaluate(() => document.activeElement.id === 'g-res'));
  // sheets, dialogs and toasts work on the gallery page (UI-A16, UI-W10, UI-W22)
  await p.click('[data-act="g-open:g-dialog"]');   // the pop-up is closed by now, so this click is not eaten (UI-W8)
  check('the gallery dialog opens with focus on its field (UI-W22)', await p.evaluate(() => document.getElementById('g-dialog').open && document.activeElement.id === 'g-dlg-n'));
  await p.keyboard.press('Escape');
  check('...and Esc closes it, focus back on its button', await p.evaluate(() => !document.getElementById('g-dialog').open && document.activeElement.dataset.act === 'g-open:g-dialog'));
  await p.click('[data-act="g-toast"]');
  check('the gallery toast shows, bottom centre, with Undo', await p.evaluate(() => { const t = document.querySelector('.te-toast'); return !!t && !t.hidden && /Undo/.test(t.textContent); }));
  await p.click('#win-g-left [data-step="shrink"]');
  await p.click('#gallery .te-chip[aria-pressed="false"]');
  await p.click('#gallery [role="switch"][aria-checked="false"]');
  await p.click('#g-tabs-hist'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('End');
  await p.focus('#gallery [data-key="h"] .th.val'); await p.keyboard.press('End'); await p.keyboard.press('Home');
  for (const k of ['h', 't', 'a', 'F6', 'Escape']) await p.keyboard.press(k);   // the app's own keys must not act from inside the gallery
  await p.click('#g-res'); const reopened = await visible(p, '#g-pop'); await p.click('#gallery .g-h1');
  check('the card reopens its pop-up; an outside click closes it and does nothing else (UI-W8)', reopened && !(await visible(p, '#g-pop')));
  await p.mouse.wheel(0, 600); await p.waitForTimeout(300);
  check('the controls worked inside the gallery', await p.evaluate(() => document.getElementById('win-g-left').dataset.state === 'I' && document.getElementById('g-tabs-mem').getAttribute('aria-selected') === 'true'));
  check('the app didn\'t react: still in the same place, gallery still open', await p.evaluate(() => __shell.state.place === 'truss' && TrussGallery.active && !!document.getElementById('gallery')));

  // ---------- UIE-23 (TE-B-1628, UI-W20, UI-G3): the movable window sample really moves by its grip ----------
  {
    await p.evaluate(() => document.getElementById('win-g-move').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150);
    const box = () => p.evaluate(() => { const w = document.getElementById('win-g-move').getBoundingClientRect(), f = document.getElementById('win-g-move').closest('.g-frame'), r = f.getBoundingClientRect();
      return { x: w.left, y: w.top, w: w.width, h: w.height, inside: w.left >= r.left + f.clientLeft - 0.5 && w.top >= r.top + f.clientTop - 0.5 && w.right <= r.left + f.clientLeft + f.clientWidth + 0.5 && w.bottom <= r.top + f.clientTop + f.clientHeight + 0.5 }; });
    const gripAt = () => p.evaluate(() => { const g = document.querySelector('#win-g-move .s-ph .grip').getBoundingClientRect(); return { x: g.left + g.width / 2, y: g.top + g.height / 2 }; });
    const drag = async (dx, dy) => { const g = await gripAt(); await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x + dx / 2, g.y + dy / 2, { steps: 4 }); await p.mouse.move(g.x + dx, g.y + dy, { steps: 4 }); await p.mouse.up(); };
    const b0 = await box();
    // the sample sits at its right-hand home, 12 px from the frame's edge, so the 80 px sideways step goes left (80 px right would meet the wall, tested next)
    await drag(-80, 40); const b1 = await box();
    check('the movable window moves by its ⋮⋮ grip: 80 px across and 40 px down, box moved by that (±1 px) (UI-W20, UIE-23)', Math.abs(b1.x - b0.x + 80) <= 1 && Math.abs(b1.y - b0.y - 40) <= 1 && b1.w === b0.w && b1.h === b0.h, JSON.stringify({ b0, b1 }));
    await drag(80, 40); const b1b = await box();
    check('...and 80 px right and 40 px down from there, same (±1 px)', Math.abs(b1b.x - b1.x - 80) <= 1 && Math.abs(b1b.y - b1.y - 40) <= 1, JSON.stringify({ b1, b1b }));
    await drag(900, 600); const b2 = await box();
    check('dragged far past the frame\'s edge it stays whole inside the frame', b2.inside && b2.w === b0.w && b2.h === b0.h, JSON.stringify(b2));
    await drag(-2000, -2000); const b2b = await box();
    check('...past the other corner too', b2b.inside, JSON.stringify(b2b));
    await p.dblclick('#win-g-move .s-ph .grip'); const b3 = await box();
    check('a double-click on the grip sends it home', Math.abs(b3.x - b0.x) <= 1 && Math.abs(b3.y - b0.y) <= 1, JSON.stringify({ b0, b3 }));
    const fixed = await p.evaluate(() => { const w = document.getElementById('win-g-fixed'), r = w.getBoundingClientRect(); return { grip: !!w.querySelector('.grip'), movable: w.hasAttribute('data-movable'), x: r.left, y: r.top }; });
    const ph = await p.evaluate(() => { const r = document.querySelector('#win-g-fixed .s-ph .wt').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.mouse.move(ph.x, ph.y); await p.mouse.down(); await p.mouse.move(ph.x + 80, ph.y + 40, { steps: 6 }); await p.mouse.up();
    const fixed2 = await p.evaluate(() => { const r = document.getElementById('win-g-fixed').getBoundingClientRect(); return { x: r.left, y: r.top }; });
    check('\'Inputs (fixed)\' has no grip and does not move when its title row is dragged (UI-W20, UI-W16)', !fixed.grip && !fixed.movable && fixed2.x === fixed.x && fixed2.y === fixed.y, JSON.stringify({ fixed, fixed2 }));
    check('the app\'s own fixed windows carry no grip and no move (Inputs, Drawing)', await p.evaluate(() => ['win-inputs', 'win-drawing'].every(id => { const w = document.getElementById(id); return !w || (!w.hasAttribute('data-movable') && !w.querySelector('.s-ph .grip')); })));
  }

  // ---------- themes, through the shell's no-save door when it exists (UI-G3, UI-G4) ----------
  const door = await p.evaluate(() => TrussGallery.door);
  if (door) {
    const ids = await p.evaluate(() => __shell.themes.map(t => t.id));
    const seen = [], nbLook = [];
    for (const id of ids) { await p.click(`#gallery [data-act="theme:${id}"]`); await p.waitForTimeout(250); seen.push(await p.evaluate(() => document.getElementById('stage').dataset.theme));
      nbLook.push(await p.evaluate(id => { const c = document.querySelector('#gallery .g-nbs [data-g-nb-rule]'); const cs = c && getComputedStyle(c); return { id, ok: !!c && cs.borderTopStyle === 'dashed' && parseFloat(cs.borderTopWidth) >= 1 && c.getBoundingClientRect().height > 0 }; }, id)); await p.screenshot({ path: path.join(SHOTS, `gallery-${id}.png`), fullPage: false }); }
    check('every built-in theme, OG included, through previewTheme (UI-G1, UI-G3)', ids.includes('og') && ids.every((id, i) => seen[i] === id), JSON.stringify(seen));
    check("the 'Not built yet' boxes show dashed in every built-in theme (Graphics, TE-B-1316)", nbLook.length === ids.length && nbLook.every(x => x.ok), JSON.stringify(nbLook.filter(x => !x.ok)));
  } else {
    check('without the shell\'s no-save door, theme switching is a "not built yet" card (UI-G3; BPD-4 pending)', await p.evaluate(() => /Switching themes in the gallery/.test(document.getElementById('gallery').textContent) && !document.querySelector('#gallery [data-act^="theme:"]')));
  }

  // ---------- (d) and (e) ----------
  const after = await settled(p);
  check('storage is byte-identical after the visit (UI-G4, guard d)', after === baseline, what(baseline, after));
  check('the gallery adds no network request of its own (guard e)', gReqs.length === 0, gReqs.slice(0, 3).join(' '));
  check('no page errors (guard e)', errs.length === 0, errs.join(' | '));

  // the first click on a theme chip, straight after load, switches the theme (Graphics, TE-B-432: it used to be eaten)
  {
    const q = await openPage(b, base + '?gallery=1'); await q.waitForTimeout(400);
    if (await q.evaluate(() => TrussGallery.door)) {
      const to = await q.evaluate(() => __shell.themes.map(t => t.id).find(id => id !== document.getElementById('stage').dataset.theme));
      await q.click(`#gallery [data-act="theme:${to}"]`); await q.waitForTimeout(250);
      check('the first theme-chip click after load switches the theme (TE-B-432)', await q.evaluate(t => document.getElementById('stage').dataset.theme === t, to), to);
    }
    await q.close();
  }

  // ---------- landmarks: no two share a name (QA's landmark-unique, TE-B-281) ----------
  check('every region in the gallery has its own name', await p.evaluate(() => { const n = [...document.querySelectorAll('#gallery [role="region"], #gallery section[aria-label]')].map(e => e.getAttribute('aria-label')); return n.length > 4 && new Set(n).size === n.length; }));

  // ---------- one top heading (QA, TE-B-281) ----------
  check('the gallery adds no h1 of its own (the page keeps one)', await p.evaluate(() => !document.querySelector('#gallery h1')));

  // ---------- leaving: the program is exactly as it was (UI-G4) ----------
  await load(p, base); const left = await settled(p);
  check('leaving the gallery shows the program as it was (UI-G4)', await p.evaluate(() => !document.getElementById('gallery')) && await visible(p, '#win-inputs') && left === baseline, what(baseline, left));
  await ctx.close();
  // ---------- dark mode: every line of gallery text readable on what's behind it (ART-C1; QA, TE-B-281) ----------
  for (const scheme of ['dark', 'light']) {
    const d = await b.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
    await d.goto(base + '?gallery=1', { waitUntil: 'load' }); await d.waitForFunction(() => window.TrussGallery && TrussGallery.active); await d.waitForTimeout(600);
    // The check reads computed colours, which fits Wireframe (tokens only). Since 75a the default theme is Notebook + Calculator, whose
    // keys and tabs are pictures and pressed keys, so computed colours read 1.00 there; QA measures those on the pixels (checklist 16).
    // So: the default theme's readings are a NOTE, and the check itself runs in Wireframe, as it was written.
    const measure = () => d.evaluate(() => {
      const P = window.TrussPieces, bad = [];
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); if (v.length < 4 || v[3] > 0.5) return c; } } return 'rgb(255,255,255)'; };
      const toHex = c => { const v = c.match(/[\d.]+/g).map(Number); return 'rgb(' + v.slice(0, 3).join(',') + ')'; };
      document.querySelectorAll('#gallery *').forEach(el => {
        if (el.closest(':disabled,[aria-hidden="true"],svg')) return;
        const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!own) return;
        const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden') return;
        const ratio = P.contrast(toHex(getComputedStyle(el).color), toHex(bgOf(el)));
        if (ratio < 4.5) bad.push({ known: !!el.closest('.res'), t: `${el.tagName.toLowerCase()}.${el.className} ${ratio.toFixed(2)}` });
      });
      return bad;
    });
    const inDefault = await measure();
    const defTheme = await d.evaluate(() => document.getElementById('stage').dataset.theme);
    if (defTheme !== 'wireframe') { const o = inDefault.filter(x => !x.known); console.log(`NOTE ${scheme} mode, default theme ${defTheme}: ${o.length} computed-colour readings under 4.5:1 (pictures and pressed keys read 1.00 here; QA measures them on the pixels)${o.length ? ': ' + o.slice(0, 4).map(x => x.t).join(' | ') : ''}`); }
    await d.evaluate(() => window.__shell && __shell.previewTheme('wireframe')); await d.waitForTimeout(400);
    const low = await measure();
    // the results card's pass/fail colours are the app's (ART-K14), so they get their own line; #393's fix keeps them light on a light stage
    const other = low.filter(x => !x.known), known = low.filter(x => x.known);
    check(`${scheme} mode (Wireframe): every line of gallery text is at least 4.5 : 1 on what's behind it (ART-C1)`, other.length === 0, other.slice(0, 4).map(x => x.t).join(' | ') + (other.length > 4 ? ` (+${other.length - 4})` : ''));
    check(`${scheme} mode: the results card's pass/fail colours (the app's)`, known.length === 0, known.map(x => x.t).join(' | '));
    await d.close();
  }

  // ---------- UIE-22 (TE-B-1690; ART-W1, ART-W3, ART-W5, ART-W6, UI-I1-I3, UI-I11): the slider piece shows looks A and B ----------
  for (const scheme of ['light', 'dark']) {
    const g = await b.newPage({ viewport: { width: 1366, height: 768 }, colorScheme: scheme }); g.errs = []; g.on('pageerror', e => g.errs.push(e.message));
    await g.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
    await g.goto(base + '?gallery=1', { waitUntil: 'load' }); await g.waitForSelector('#gallery [data-look-row="b"]', { timeout: 20000 });
    const L = `slider looks (${scheme}): `;
    for (const theme of ['notebook-calc', 'wireframe']) {
      await g.evaluate(t => window.__shell && __shell.previewTheme(t), theme); await g.waitForTimeout(250);
      const look = await g.evaluate(() => {
        const q = k => document.querySelector(`#gallery .te-slider[data-key="${k}"]`);
        const vis = (k, e) => { const t = q(k).querySelector(`.th[data-end="${e}"]`); const r = t.getBoundingClientRect(); return !t.hidden && r.height >= 24 && r.width > 0; };
        const shape = (k, e) => { const s = getComputedStyle(q(k).querySelector(`.th[data-end="${e}"]`)); return [s.width, s.borderLeftWidth, s.borderRightWidth, s.borderTopLeftRadius, s.backgroundColor, s.backgroundImage.slice(0, 40)].join(' '); };
        const shown = sel => { const n = document.querySelector(sel); return !!n && !n.hidden && n.getBoundingClientRect().width > 0; };
        return {
          aEnds: vis('ga-s', 'from') && vis('ga-s', 'to') && !vis('ga-s', 'val'), aStick: shown('#gallery [data-key="ga-s"] .stick') && shown('#gallery [data-key="ga-s"] .band'),
          aRo: q('ga-s').querySelector('.ro').textContent, aBlock: vis('ga-n', 'val') && !vis('ga-n', 'from') && q('ga-n').querySelector('.ro').textContent,
          bShapes: new Set(['from', 'to', 'val'].map(e => shape('h', e))).size, bAll: ['from', 'to', 'val'].every(e => vis('h', e)) && shown('#gallery [data-key="h"] .band'),
          zones: ['a', 'b'].every(l => !!document.querySelector(`#gallery [data-key="g${l}-r"] .zone.rule`) && !!document.querySelector(`#gallery [data-key="g${l}-w"] .zone.wall`)
            && q('g' + l + '-r').dataset.over === 'rule' && q('g' + l + '-w').dataset.wall === 'lo'),
        };
      });
      check(L + `${theme}: A shows the stick between its two sawn ends (24 px), no value handle while swept, the readout '40 → 100 · step 10 = 7 values' (ART-W1, ART-W5)`, look.aEnds && look.aStick && look.aRo === '40 → 100 · step 10 = 7 values', JSON.stringify(look));
      check(L + `${theme}: A not swept is one block, 'one value · not swept'`, look.aBlock === 'one value · not swept', JSON.stringify(look));
      check(L + `${theme}: B shows three different handle shapes, 24 px tall, and the swept band (ART-W3, ART-W5)`, look.bShapes === 3 && look.bAll, JSON.stringify(look));
      check(L + `${theme}: both looks show the pink course-rule zone (past it, marked) and the grey wall (at it, marked) (UI-I2, UI-I3)`, look.zones, JSON.stringify(look));
      await g.evaluate(() => document.querySelector('#gallery [data-look-row="a"]').scrollIntoView({ block: 'center' }));
      await g.screenshot({ path: path.join(SHOTS, `slider-looks-${theme}-${scheme}.png`) });
    }
    if (scheme === 'light') {
      // the keys (UI-I11) on the gallery's A: Shift + → on the from end moves the to end; the from end can't pass the to end: they meet, A closes
      const a = () => g.evaluate(() => { const el = document.querySelector('#gallery [data-key="ga-s"]'), v = e => +el.querySelector(`.th[data-end="${e}"]`).getAttribute('aria-valuenow');
        return { swept: el.dataset.swept != null, from: v('from'), to: v('to'), val: v('val'), ro: el.querySelector('.ro').textContent, focus: document.activeElement.dataset.end || '' }; });
      await g.focus('#gallery [data-key="ga-s"] .th[data-end="from"]'); await g.keyboard.press('Shift+ArrowLeft'); let s = await a();
      check(L + 'A: Shift + ← on the from end moves the to end one step (100 → 99)', s.from === 40 && s.to === 99 && s.swept, JSON.stringify(s));
      for (let i = 0; i < 6; i++) await g.keyboard.press('PageUp'); s = await a();
      check(L + 'A: PageUp × 6 on the from end stops at the to end: they meet, the stick closes to one block at 99, focus on it', !s.swept && s.val === 99 && s.focus === 'val' && s.ro === 'one value · not swept', JSON.stringify(s));
      await g.keyboard.press('Shift+ArrowLeft'); s = await a();
      check(L + 'A: Shift + ← on the block pulls the from end out (98 → 99), focus on that end', s.swept && s.from === 98 && s.to === 99 && s.focus === 'from', JSON.stringify(s));
      // Math (TE-B-1676): the count is floor((to - from) / step + 1e-9) + 1, and on 0.1 steps the ends snap, never cross and never drift
      const m = await g.evaluate(() => {
        const P = window.TrussPieces, host = document.createElement('div'); host.style.cssText = 'position:fixed;left:20px;top:20px;width:300px'; host.setAttribute('data-pc', '');
        host.innerHTML = P.sliderHTML({ key: 'm01', label: 'Taper', look: 'a', min: 0.5, max: 2, step: 0.05, sstep: 0.1, value: 1, from: 0.7, to: 1.3 });
        document.getElementById('gallery').appendChild(host); const el = host.firstElementChild, api = P.mountSlider(el);
        const out = { counts: [P.sliderCount(40, 100, 10), P.sliderCount(0.1, 0.7, 0.1), P.sliderCount(0.3, 0.9, 0.3), P.sliderCount(100, 40, 10), P.sliderCount(1, 1, 0.1)], ro: el.querySelector('.ro').textContent, seen: [] };
        const f = el.querySelector('.th[data-end="from"]'); f.focus();
        for (let i = 0; i < 20; i++) { f.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); out.seen.push(api.get('from') == null ? 'closed' : api.get('from')); }
        out.closedAt = api.get('val'); host.remove(); return out;
      });
      const clean = m.seen.filter(v => v !== 'closed').every(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9 && v <= 1.3);
      check(L + 'Math: the count is floor((to − from) / step + 1e-9) + 1: 40 → 100 by 10 = 7, 0.1 → 0.7 by 0.1 = 7, 0.3 → 0.9 by 0.3 = 3, reversed the same, one value = 1 (TE-B-1676)', JSON.stringify(m.counts) === '[7,7,3,7,1]' && m.ro === '0.7 → 1.3 · step 0.1 = 7 values', JSON.stringify(m));
      check(L + 'Math: on a 0.05 step the from end moves in clean steps (no float dust), never passes the to end, and closes there at exactly 1.3', clean && m.seen.includes('closed') && m.closedAt === 1.3, JSON.stringify(m.seen));
    }
    check(L + 'no page errors', g.errs.length === 0, g.errs.slice(0, 3).join(' | '));
    await g.close();
  }
} finally { await b.close(); srv.close(); }
const bad = check.results.filter(r => !r.ok);
console.log(`${check.results.length - bad.length}/${check.results.length} gallery checks pass`);
process.exit(bad.length ? 1 : 0);
