// Step 2b (#399): results live on the drawing (UI-A13, UI-D3, UI-D6, UI-T4). Books drawn as books, the wood pile end-on,
// three callouts (determinacy, deflection, fits) with leaders; the results card holds numbers only; text never overlaps text.
import path from 'path';
import { serve, browser, openPage, checker, SHOTS } from './harness.mjs';

const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker();
const probe = () => {
  const svg = document.getElementById('draw');
  const box = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const texts = [...svg.querySelectorAll('text')].filter(t => t.getBoundingClientRect().width > 0).map(t => ({ s: t.textContent.slice(0, 24), ...box(t) }));
  // the ones drawn here (callouts, the books line, the two labels moved off x = 100, 'lifts off' since RMA-119) must clear every other text
  const mine = s => /^(lifts off|determinacy|mid-span|fits|books ·|50 mm max|clear span)|[✓✕]|\bvs\b/.test(s);
  let overlap = [], older = 0;
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], c = texts[j], ix = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x), iy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
    if (ix > 0.8 && iy > 0.8) { if (mine(a.s) || mine(c.s)) overlap.push(a.s + ' | ' + c.s); else older++; }
  }
  const bk = [...svg.querySelectorAll('[data-book]')].map(g => ({ id: g.dataset.book, ...box(g.querySelector('rect')) }));
  const pile = svg.querySelector('[data-pile]');
  const call = {}; svg.querySelectorAll('[data-callout]').forEach(g => { call[g.dataset.callout] = { stroke: g.querySelector('rect').getAttribute('stroke'), text: g.textContent }; });
  const vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const brk = [...svg.querySelectorAll('[data-break]')].map(g => { const l = g.querySelector('line'); return { side: g.dataset.break, x: +l.getAttribute('x1'), lines: g.querySelectorAll('line').length, len: Math.abs(+l.getAttribute('y2') - +l.getAttribute('y1')) }; });
  const card = document.getElementById('stats').textContent;
  const svgBox = svg.getBoundingClientRect();
  const inside = [...svg.querySelectorAll('[data-callout] rect, [data-pile]')].every(e => { const r = e.getBoundingClientRect(); return r.left >= svgBox.left - 1 && r.right <= svgBox.right + 1 && r.top >= svgBox.top - 1 && r.bottom <= svgBox.bottom + 1; });
  return { overlap, older, brk, vb, bk, pile: pile ? { n: +pile.dataset.pile, w: +pile.dataset.pileW } : null, call, card, inside, res: { deflOK: __dbg.res.deflOK, ok: __dbg.res.stable } };
};
try {
  for (const vp of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    const tag = vp.width + 'x' + vp.height;
    const p = await openPage(b, srv.url, vp); await p.waitForTimeout(700);
    // these checks are about the built-in drawing: run them in Wireframe (no theme pictures, RMA-61); Notebook's picture is checked below
    await p.evaluate(() => __shell.applyTheme('wireframe')); await p.waitForTimeout(500);
    const r = await p.evaluate(probe);
    check(`${tag}: two books drawn as books (book1 under book2)`, r.bk.length === 2 && r.bk[0].id === 'book1' && r.bk[1].id === 'book2' && r.bk[1].y < r.bk[0].y - 0.1, JSON.stringify(r.bk));
    check(`${tag}: the wood pile is on the drawing`, !!r.pile && r.pile.n >= 1 && r.pile.w > 0, JSON.stringify(r.pile));
    check(`${tag}: three callouts (determinacy, deflection, fits)`, ['det', 'defl', 'fits'].every(k => r.call[k]), Object.keys(r.call).join());
    check(`${tag}: the deflection callout carries the pass/fail colour`, r.call.defl && r.call.defl.stroke === (r.res.deflOK ? 'var(--ok)' : 'var(--bad)'), r.call.defl && r.call.defl.stroke);
    check(`${tag}: callout words are in the text, not only in colour`, r.call.defl && /✓|✕/.test(r.call.defl.text) && r.call.fits && /✓|✕/.test(r.call.fits.text));
    check(`${tag}: the results card holds numbers only (no determinacy or joint sentence; the deflection limit number stays, TE-B-500)`, !/determinate|supports|joint \d/.test(r.card) && /limit \d+(\.\d+)? mm/.test(r.card), r.card.replace(/\s+/g, ' ').slice(0, 200));
    check(`${tag}: text never overlaps text on the drawing (UI-D6)`, r.overlap.length === 0, r.overlap.slice(0, 4).join(' ; '));
    check(`${tag}: callouts and pile stay inside the drawing`, r.inside);
    check(`${tag}: the tables run to both edges and end in a double-rule break line each (UI-S1, UI-D2)`, r.brk.length === 2 && r.brk.every(k => k.lines === 2 && k.len > 40) && Math.abs(r.brk.find(k => k.side === 'left').x - r.vb[0]) < 6 && Math.abs(r.brk.find(k => k.side === 'right').x - (r.vb[0] + r.vb[2])) < 6, JSON.stringify([r.brk, r.vb]));
    if (vp.width === 1366) {
      await p.screenshot({ path: path.join(SHOTS, 'resdraw-1366.png') });
      // more panels = more wood = a bigger pile
      const before = r.pile.w;
      await p.evaluate(() => { const e = document.getElementById('panels'); e.value = 12; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(500);
      const r2 = await p.evaluate(probe);
      check('1366x900: more panels, more wood, a wider pile', r2.pile && r2.pile.n > r.pile.n && r2.pile.w >= before, `${r.pile.n}/${before} -> ${r2.pile && r2.pile.n}/${r2.pile && r2.pile.w}`);
      check('1366x900: still no text overlap with 12 panels', r2.overlap.length === 0, r2.overlap.slice(0, 4).join(' ; '));
    } else await p.screenshot({ path: path.join(SHOTS, 'resdraw-390.png') });
    if (vp.width >= 700) {
      // White Hat (TE-B-503): a theme picture is used only with a plain viewBox; anything else falls back to the built-in shape
      const pics = bad => p.evaluate(bad => { window.TrussDrawPics = { books: { viewBox: bad ? '0 0 10 10" onload="x' : '0 0 10 10', inner: '<rect width="10" height="10"/>' } }; document.getElementById('height').dispatchEvent(new Event('change', { bubbles: true })); const g = document.querySelector('#draw [data-pic="books"], #draw [data-book]'); return { pic: !!document.querySelector('#draw svg.te-drawpic'), builtin: !!document.querySelector('#draw [data-book]') }; }, bad);
      const ok = await pics(false); await p.waitForTimeout(300); const ok2 = await p.evaluate(() => ({ pic: !!document.querySelector('#draw svg.te-drawpic') }));
      const bad = await pics(true); await p.waitForTimeout(300); const bad2 = await p.evaluate(() => ({ pic: !!document.querySelector('#draw svg.te-drawpic'), builtin: !!document.querySelector('#draw [data-book]') }));
      check(`${tag}: a picture with a plain viewBox is used, one with a hostile viewBox falls back (WH-T4)`, ok2.pic && !bad2.pic && bad2.builtin, JSON.stringify({ ok2, bad2 }));
      await p.evaluate(() => { delete window.TrussDrawPics; });
    }
    if (vp.width === 1366) {
      // RMA-61 (ART-H5): in Notebook + Calculator the books slot holds the theme's picture, and the wood pile is still drawn
      await p.evaluate(() => __shell.applyTheme('notebook-calc')); await p.waitForTimeout(700);
      const nb = await p.evaluate(() => { const s = document.getElementById('draw'), k = s.querySelector('[data-keep="books"]'), pile = s.querySelector('[data-pile]');
        return { pic: !!(k && k.querySelector('svg.te-drawpic')), pile: pile ? +pile.dataset.pile : 0 }; });
      check('1366x900 Notebook + Calculator: the books slot holds the theme picture and the wood pile is drawn (n >= 1)', nb.pic && nb.pile >= 1, JSON.stringify(nb));
      // TE-B-1846 (FVL HOLD on the beta.1 gate; ART-H5, UI-T4): the books picture runs the full book length, as the built-in books do
      const span = [];
      for (const L of [120, 242, 290]) {
        span.push(await p.evaluate(L => { const e = document.getElementById('bookLen'); e.value = L; e.dispatchEvent(new Event('change', { bubbles: true }));
          const k = document.querySelector('#draw [data-keep="books"]'), sv = k && k.querySelector('svg.te-drawpic'); if (!sv) return { L, pic: false };
          const kids = [...sv.children].map(c => c.getBoundingClientRect()).filter(r => r.width > 0), l = Math.min(...kids.map(r => r.left)), r = Math.max(...kids.map(r => r.right));
          return { L, pic: true, slot: +sv.getBoundingClientRect().width.toFixed(1), drawn: +(r - l).toFixed(1) }; }, L));
        await p.waitForTimeout(150);
      }
      check('1366x900 Notebook + Calculator: the drawn books fill their slot (>= 80%) and grow with Book length 120 -> 242 -> 290 mm (TE-B-1846)',
        span.every(q => q.pic && q.drawn >= 0.8 * q.slot) && span[0].drawn < span[1].drawn && span[1].drawn < span[2].drawn, JSON.stringify(span));
    }
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // RMA-119 (#539, UI-D6): 'lifts off' stands beside its dashed circle on the outer side, or lower on that side, and touches no other text, no
  // ✎ tag and no window; on a phone, where the picture ends right there, it is not cut off
  const liftProbe = () => {
    const svg = document.getElementById('draw'), bx = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, sb = bx(svg);
    const hit = (a, c) => Math.min(a.r, c.r) - Math.max(a.l, c.l) > 0.8 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 0.8;
    const texts = [...svg.querySelectorAll('text')].filter(e => e.getBoundingClientRect().width > 0), lifts = texts.filter(e => /^(\d+ )?lifts off$/.test(e.textContent)), bad = [];
    const other = texts.map(e => ({ e, k: e.textContent.slice(0, 20), ...bx(e) })).concat([...svg.querySelectorAll('.dimlab rect')].map(e => ({ e, k: 'tag ' + e.parentNode.dataset.var, ...bx(e) })))
      .concat([...document.querySelectorAll('#stage .s-pan')].filter(e => e.getBoundingClientRect().width > 0).map(e => ({ e, k: 'window ' + e.dataset.win, ...bx(e) })));
    lifts.forEach(e => { const a = bx(e); other.forEach(o => { if (o.e !== e && hit(a, o)) bad.push('on ' + o.k); });
      if (a.l < sb.l || a.r > sb.r) bad.push('cut off at the edge'); });
    return { n: lifts.length, want: (__dbg.res.lifted || []).length, bad };
  };
  for (const vp of [{ width: 1366, height: 768 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
    const p = await openPage(b, srv.url, vp); await p.waitForTimeout(500);
    const put = (id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(k => e.dispatchEvent(new Event(k, { bubbles: true }))); }, [id, v]);
    for (const [what, id, v, back] of [['the default bridge'], ['support distance 20', 'supportOffset', 20, 0], ['overlap 10', 'overlap', 10]]) {
      if (id) { await put(id, v); await p.waitForTimeout(300); }
      const r = await p.evaluate(liftProbe);
      check(`${vp.width}x${vp.height}, ${what}: 'lifts off' is there and touches no text, ✎ tag or window (UI-D6, #539)`, r.n >= 2 && r.n === r.want && r.bad.length === 0, `${r.n} of ${r.want} · ${r.bad.slice(0, 4).join('; ')}`);
      if (back != null) { await put(id, back); await p.waitForTimeout(200); }
    }
    check(`${vp.width}x${vp.height}: no script errors ('lifts off')`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // RMA-122 (TE-B-2201, UI-D6 1.5.58): 'lifts off' more than 3 of its own text heights below its usual place (beside its circle) starts with the
  // number written at that joint; nearer words stay plain, and with the node numbers off all do. Measured on screen, circle by circle.
  const farProbe = () => {
    const svg = document.getElementById('draw'), k = svg.getScreenCTM().a, mid = e => { const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
    const words = [...svg.querySelectorAll('text')].filter(e => /^(\d+ )?lifts off$/.test(e.textContent) && e.getBoundingClientRect().width > 0);
    return (__dbg.res.lifted || []).map(({ node }, i) => {   // one circle and one line of words per lifted joint, drawn in this order
      const c = mid(svg.querySelector(`circle[data-n="${node}"]`)), e = words[i], ring = [...svg.querySelectorAll('circle[stroke="var(--warn)"]')].map(mid).find(q => Math.abs(q.x - c.x) < 1);
      return { node, said: e ? e.textContent : '', drop: e && ring ? +((mid(e).y - ring.y) / (+e.getAttribute('font-size') * k)).toFixed(1) : null };
    });
  };
  for (const vp of [{ width: 1366, height: 768 }, { width: 1024, height: 600 }]) {
    const tag = `${vp.width}x${vp.height}, support distance 20`, p = await openPage(b, srv.url, vp); await p.waitForTimeout(500);
    await p.evaluate(() => { const e = document.getElementById('supportOffset'); e.value = 20; ['input', 'change'].forEach(k => e.dispatchEvent(new Event(k, { bubbles: true }))); }); await p.waitForTimeout(300);
    const r = await p.evaluate(farProbe), l = await p.evaluate(liftProbe), ten = r.find(q => q.node === 10);
    // the words' middle is within 0.3 text heights of the circle's at the usual place, so 2.6 and 3.4 leave the limit itself out
    check(`${tag}: joint 10's words are far below its circle and say '10 lifts off' (UI-D6)`, !!ten && ten.drop > 3.4 && ten.said === '10 lifts off', JSON.stringify(r));
    check(`${tag}: words 3 text heights down or less stay plain, words further down name their own joint (UI-D6)`, r.length >= 3 && r.every(q => q.drop !== null && (q.drop > 3.4 ? q.said === `${q.node} lifts off` : q.drop > 2.6 || q.said === 'lifts off')) && r.some(q => q.said === 'lifts off'), JSON.stringify(r));
    check(`${tag}: the numbered words touch no text, ✎ tag or window (UI-D6)`, l.n === l.want && l.bad.length === 0, `${l.n} of ${l.want} · ${l.bad.slice(0, 4).join('; ')}`);
    await p.evaluate(() => { const e = document.getElementById('showIds'); e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300);
    const off = await p.evaluate(farProbe);
    check(`${tag}, node numbers off: all the words stay plain (UI-D6)`, off.length >= 3 && off.every(q => q.said === 'lifts off') && off.some(q => q.drop > 3.4), JSON.stringify(off));
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // RMA-125 (#860, UI-A13 1.5.60, UI-D6, UI-D7): Σ in Truss 2D adds the wood and the capacity only, side by side 8 px under the callouts, wood first
  // on the determinacy callout's left edge. Each is whole and on top, and covers no drawing text, callout, pile or books; a zoom doesn't move them.
  const sigmaProbe = () => {
    const svg = document.getElementById('draw'), ov = document.getElementById('resOv'), bx = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const hit = (a, c) => Math.min(a.r, c.r) - Math.max(a.l, c.l) > 0.5 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 0.5, bad = [];
    const others = [...svg.querySelectorAll('text, .dimlab rect, [data-callout] rect, [data-keep]')].filter(e => e.getBoundingClientRect().width > 0);
    const boxes = ov && !ov.hidden ? [...ov.children] : [], at = boxes.map(bx), was = [ov, ...ov.querySelectorAll('*')].map(e => [e, e.style.pointerEvents]);
    was.forEach(([e]) => { e.style.pointerEvents = 'auto'; });   // the layer lets clicks through: take them for a moment, so elementFromPoint can see it (3 px in: the corners are round)
    boxes.forEach((e, i) => { const q = at[i], said = e.querySelector('span').textContent.slice(0, 8);
      for (let x = 0; x <= 8; x++) for (let y = 0; y <= 4; y++) { const o = document.elementFromPoint(q.l + 3 + (q.r - q.l - 6) * x / 8, q.t + 3 + (q.b - q.t - 6) * y / 4); if (!o || !e.contains(o)) bad.push(`${said} under ${o ? o.id || o.className.baseVal || o.className || o.tagName : 'nothing'}`); }
      others.forEach(o => { if (hit(q, bx(o))) bad.push(`${said} on ${o.dataset.keep || o.textContent.slice(0, 20) || o.tagName}`); }); });
    was.forEach(([e, v]) => { e.style.pointerEvents = v; });
    const det = bx(svg.querySelector('[data-callout="det"] rect'));
    return { said: boxes.map(e => e.textContent), at, dx: at[0] ? at[0].l - det.l : null, dy: at.map(q => q.t - det.b), gap: at[1] ? at[1].l - at[0].r : null, bad: [...new Set(bad)] };
  };
  for (const vp of [{ width: 1366, height: 768 }, { width: 1024, height: 768 }]) {
    const tag = `${vp.width}x${vp.height}, Σ on`, p = await openPage(b, srv.url, vp); await p.waitForTimeout(500);
    await p.evaluate(() => { const e = document.getElementById('resOnDraw'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForFunction(() => !document.querySelector('.te-toast'), null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(400);
    const r = await p.evaluate(sigmaProbe), near = (a, c) => a !== null && Math.abs(a - c) < 0.6;
    check(`${tag}: the wood, then the capacity, and nothing a callout already says (UI-A13, #860)`, r.said.length === 2 && /^\d+ mmwood/.test(r.said[0]) && /^[\d.]+ kgcapacity/.test(r.said[1]), JSON.stringify(r.said));
    check(`${tag}: each is whole, on top, and covers no text, callout, pile or books (UI-D6, UI-D7)`, r.said.length > 0 && r.bad.length === 0, r.bad.slice(0, 5).join('; '));
    check(`${tag}: 8 px under the callouts, the wood on the determinacy callout's left edge, the capacity beside it (UI-A13)`, near(r.dx, 0) && r.dy.length === 2 && r.dy.every(d => near(d, 8)) && r.gap >= 4, JSON.stringify([r.dx, r.dy, r.gap]));
    await p.evaluate(() => { document.querySelector('#drawWrap .navpad [data-d="in"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); TrussApp.redraw(); }); await p.waitForTimeout(200);
    const z = await p.evaluate(sigmaProbe);
    check(`${tag}: zooming in doesn't move them (UI-A13)`, z.at.length === 2 && z.at.every((q, i) => near(q.l, r.at[i].l) && near(q.t, r.at[i].t)) && !near(z.dx, 0), JSON.stringify([r.at, z.at]));
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // RMA-128 (#860, UI-A13, UI-D7): zoomed in, then Inputs changed: the picture stays, and the two boxes go where Home puts them with Inputs as it is now
  for (const [from, to] of [['I', 'W'], ['W', 'I']]) {
    const tag = `1366x768, Σ on, zoomed in, Inputs ${from} -> ${to}`, p = await openPage(b, srv.url, { width: 1366, height: 768 }); await p.waitForTimeout(500);
    // a toast on the page would lie over the boxes for up to a minute: hidden here, not waited for
    const probe = () => p.evaluate(() => document.querySelectorAll('.te-toast').forEach(e => { e.style.display = 'none'; })).then(() => p.evaluate(sigmaProbe));
    const nav = d => p.evaluate(d => document.querySelector(`#drawWrap .navpad [data-d="${d}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true })), d);
    const view = () => p.evaluate(() => document.getElementById('draw').getAttribute('viewBox')), same = (a, c) => a.length === 2 && c.length === 2 && a.every((q, i) => ['l', 't', 'r', 'b'].every(k => Math.abs(q[k] - c[i][k]) < 0.6));
    await p.evaluate(s => { const e = document.getElementById('resOnDraw'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); __shell.setState('inputs', s); }, from);
    await p.waitForTimeout(500);
    await nav('home'); await nav('in'); await nav('in'); await p.waitForTimeout(200);
    const v0 = await view(), r0 = await probe();
    await p.evaluate(s => __shell.setState('inputs', s), to); await p.waitForTimeout(500);
    const v1 = await view(), r1 = await probe(), under = r1.bad.filter(q => / under /.test(q));   // zoomed in, they may lie on the drawing's own texts
    check(`${tag}: the picture doesn't move, and no copy of it is left behind (UI-D7)`, v1 === v0 && await p.evaluate(() => document.querySelectorAll('#drawWrap > svg').length === 1), `${v0} / ${v1}`);
    check(`${tag}: both boxes have moved, whole and on top (UI-A13)`, r1.at.length === 2 && !same(r0.at, r1.at) && under.length === 0, under.slice(0, 4).join('; '));
    await nav('home'); await p.waitForTimeout(300);
    const r2 = await probe();
    check(`${tag}: pressing Home moves the picture, not the boxes (UI-A13)`, await view() !== v1 && same(r1.at, r2.at), JSON.stringify([r1.at, r2.at]));
    check(`${tag}: no script errors`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  // UI-D7 (#503, BPD-16): Home, the first view and a new bridge fit the drawing, its labels, the sweep legend and the three callouts into the
  // stage area the windows leave free in their default homes (Inputs on the left, the sweep bar at the bottom, the view control and the
  // Drawing icons on the right), 16 px margin; moving or folding a window never refits; nothing sits on the books or the pile; phone fits the stage.
  const fitProbe = () => {
    const svg = document.getElementById('draw'), bx = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const win = id => { const e = document.querySelector(`#stage .s-pan[data-win="${id}"]`); return e && e.getBoundingClientRect().width > 0 ? bx(e) : null; };
    const pad = document.querySelector('#drawWrap .navpad'), dr = win('drawing');
    const ins = win('inputs'), sw = win('sweep');
    const free = { l: ins ? ins.r : 0, r: Math.min(pad ? bx(pad).l : innerWidth, dr ? dr.l : innerWidth), t: bx(svg).t, b: sw ? sw.t : innerHeight };
    const items = [...svg.querySelectorAll('[data-callout] rect')].map(e => ({ k: 'callout ' + e.parentNode.dataset.callout, ...bx(e) }))
      .concat([...svg.querySelectorAll('text[data-legend]')].map(e => ({ k: 'legend ' + e.dataset.legend, ...bx(e) })));
    const books = svg.querySelector('[data-pic="books"]'), pile = svg.querySelector('[data-pile]');
    const hit = (a, c) => a && c && Math.min(a.r, c.r) - Math.max(a.l, c.l) > 0.5 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 0.5;
    const obst = { books: books && bx(books), pile: pile && bx(pile), inputs: ins, sweep: sw };
    const bad = [];
    items.forEach(it => {
      if (it.l < free.l - 0.5 || it.r > free.r + 0.5 || it.t < free.t - 0.5 || it.b > free.b + 0.5) bad.push(`${it.k} outside the free area`);
      Object.entries(obst).forEach(([k, o]) => { if (hit(it, o)) bad.push(`${it.k} on the ${k}`); });
    });
    // UI-D6: the callouts, the legend lines and the ✎ labels never sit on each other
    const words = items.concat([...svg.querySelectorAll('.dimlab rect')].map(e => ({ k: 'label ' + e.parentNode.dataset.var, ...bx(e) })));
    words.forEach((a, i) => words.slice(i + 1).forEach(c => { if (hit(a, c)) bad.push(`${a.k} on ${c.k}`); }));
    return { vb: svg.getAttribute('viewBox'), n: items.length, legend: items.filter(i => /^legend/.test(i.k)).length, bad, free: [free.l, free.t, free.r, free.b].map(Math.round) };
  };
  // UI-D7 text floors (ui-spec 1.5.12): the smallest on-screen size (font-size x the svg's scale) of the callouts' and legend's words, and of the rest
  const textProbe = () => {
    const svg = document.getElementById('draw'), k = svg.getScreenCTM().a, px = e => +e.getAttribute('font-size') * k;
    const all = [...svg.querySelectorAll('text')], res = all.filter(e => e.closest('[data-callout]') || e.hasAttribute('data-legend'));
    const min = a => a.length ? +Math.min(...a.map(px)).toFixed(2) : null;
    return { result: min(res), nRes: res.length, other: min(all.filter(e => !res.includes(e))), nAll: all.length };
  };
  for (const vp of [{ width: 1366, height: 900 }, { width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 1024, height: 768 }]) {
    const tag = vp.width + 'x' + vp.height;
    const p = await openPage(b, srv.url, vp); await p.waitForTimeout(700);
    // UI-W15: under 1100 px the side windows' default home is icons. Home already fits for that (UI-D7, 1.5.12); until the shell opens Inputs
    // that way itself (#470), put it there by hand (folding never refits, so the view is still the first view's)
    if (vp.width < 1100) { await p.evaluate(() => window.__shell.setState('inputs', 'I')); await p.waitForTimeout(400); }
    const r0 = await p.evaluate(fitProbe);
    const tx = await p.evaluate(textProbe);
    check(`${tag}: Home text floors: callouts and sweep legend >= 10 px, every other drawing text >= 8 px (UI-D7, 1.5.12)`, tx.nRes >= 7 && tx.result >= 9.99 && tx.other >= 7.99, JSON.stringify(tx));
    check(`${tag}: first view: the 3 callouts and every sweep legend line sit in the free area, off the books, pile, Inputs and sweep bar (UI-D7)`, r0.n >= 3 && r0.legend >= 1 && r0.bad.length === 0, `${r0.n} items, ${r0.legend} legend · ${r0.bad.slice(0, 3).join('; ')} · free ${r0.free}`);
    // pan and zoom away, then Home: back to the same fitted box
    // the pad's own click handler (the Drawing window's icons sit over the + button at these sizes, a separate issue)
    const pad = d => p.evaluate(d => document.querySelector(`#drawWrap .navpad [data-d="${d}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true })), d);
    await pad('right'); await pad('in'); await p.waitForTimeout(150);
    const moved = await p.evaluate(() => document.getElementById('draw').getAttribute('viewBox'));
    await pad('home'); await p.waitForTimeout(200);
    const r1 = await p.evaluate(fitProbe);
    check(`${tag}: after Home the drawing is fitted again, same box as the first view`, moved !== r0.vb && r1.vb === r0.vb && r1.bad.length === 0, `${r0.vb} -> ${moved} -> ${r1.vb} ${r1.bad.slice(0, 2).join('; ')}`);
    // folding the sweep bar never refits (UI-D7: only Inputs does)
    await p.evaluate(() => window.__shell.setState('sweep', 'I')); await p.waitForTimeout(400);
    const r2s = await p.evaluate(fitProbe);
    check(`${tag}: folding the sweep bar doesn't refit (UI-D7)`, r2s.vb === r0.vb, `${r0.vb} / ${r2s.vb}`);
    // BPD-23 (UI-D7 1.5.15, TE-B-805): Home follows Inputs. Folding it to its tab re-fits at once into the bigger free area, the callouts
    // and legend stay in it and keep their floors; Home keeps that fit; restoring Inputs gives the first view's fit back
    await p.evaluate(() => window.__shell.setState('inputs', 'T')); await p.waitForTimeout(400);
    const r2 = await p.evaluate(fitProbe), tx2 = await p.evaluate(textProbe);
    check(`${tag}: folding Inputs to its tab re-fits at once, everything still in the free area (BPD-23, UI-D7)`, r2.vb !== r0.vb && r2.n >= 3 && r2.bad.length === 0, `${r0.vb} -> ${r2.vb} · ${r2.bad.slice(0, 3).join('; ')} · free ${r2.free}`);
    check(`${tag}: the bigger fit keeps the Home text floors (10 px / 8 px)`, tx2.nRes >= 7 && tx2.result >= 9.99 && tx2.other >= 7.99, JSON.stringify(tx2));
    await pad('home'); await p.waitForTimeout(200);
    const r3 = await p.evaluate(fitProbe);
    await p.evaluate(w => { window.__shell.setState('inputs', w < 1100 ? 'I' : 'W'); window.__shell.setState('sweep', 'W'); }, vp.width); await p.waitForTimeout(400);
    const r4 = await p.evaluate(fitProbe);
    check(`${tag}: Home keeps the bigger fit while Inputs is folded; restoring Inputs gives the first view's fit back`, r3.vb === r2.vb && r4.vb === r0.vb, `${r2.vb} / ${r3.vb} / ${r4.vb} (first ${r0.vb})`);
    if (vp.width === 1366) await p.screenshot({ path: path.join(SHOTS, 'homefit-1366.png') });
    check(`${tag}: no script errors (UI-D7)`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '));
    await p.close();
  }
  {
    const p = await openPage(b, srv.url, { width: 390, height: 844 }); await p.waitForTimeout(700);
    const r = await p.evaluate(() => { const s = document.getElementById('draw'), v = s.getAttribute('viewBox').split(/\s+/).map(Number); return { v, ar: s.getBoundingClientRect().width / s.getBoundingClientRect().height, x0: Math.min(...[...s.querySelectorAll('[data-break]')].map(g => +g.querySelector('line').getAttribute('x1'))) }; });
    // with a free area under 480 px the drawing's own box is the view (the whole stage): its left edge is the left table's break line
    check('390x844: the free area is under 480 px, so the drawing fits the whole stage (UI-D7)', Math.abs(r.v[0] - r.x0 + 1) < 1.5, JSON.stringify(r));
    await p.close();
  }
} finally { await b.close(); srv.close(); }
const fails = check.results.filter(x => !x.ok);
console.log(`\n${check.results.length - fails.length}/${check.results.length} results-on-the-drawing checks passed`);
process.exit(fails.length ? 1 : 0);
