// The focus ring round a control in a window that scrolls (.modalcard) isn't cut off by the card's top or bottom edge
// (WCAG 2.4.11, UI-K4; RMA-99, TE-B-2087): 'Sweep between two bridges' (#abModal) and 'Closest stable bridge' (#fixModal),
// on the v61 page and in the window layout, every theme, by real Tab and Shift+Tab from the top of the card.
//  The fault shows only when the content is a little taller than the card (a control scrolled just into view leaves its ring
//  outside), so besides 1366 x 768 and 1024 x 600 each window is measured at a height where its content overflows by 14 to 19 px: the
//  last row of keys (18 px above the end of the content) is then just in view, or just out of it, before any scrolling.
//   node tests/ui/modalring.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const b = await browser();
const check = checker('window ring: ');
const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const WINS = { abModal: 'Sweep between two bridges', fixModal: 'Closest stable bridge' };

const openAb = async p => {
  // the page's own copy of the bridge is B; the bridge on screen (A) gets another height and panel ratio
  await p.evaluate(() => {
    document.getElementById('logDesign').click();
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); };
    set('height', +document.getElementById('height').value - 5); set('ratio', +document.getElementById('ratio').value + 0.1);
    document.getElementById('abOpen').click();
    const s = document.getElementById('abSrcB'); s.value = 'bk0'; s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await p.waitForFunction(() => !document.getElementById('abModal').hidden && document.querySelectorAll('#abTbl [data-abon]').length > 0, null, { timeout: 5000 });
};
const openFix = async p => {
  await p.evaluate(() => document.getElementById('findStableMenu').click());
  await p.waitForFunction(() => !document.getElementById('fixModal').hidden && document.querySelectorAll('#fixTbl [data-fix]').length > 0, null, { timeout: 10000 });
};
const over = (p, id) => p.evaluate(id => { const c = document.querySelector(`#${id} .modalcard`); return c.scrollHeight - c.clientHeight; }, id);
// a page height where the content overflows by 14 to 19 px (the card is at most 92vh), or null
const tight = async (p, id, w) => {
  let h = 768;
  for (let i = 0; i < 12; i++) {
    await p.setViewportSize({ width: w, height: h }); await frames(p);
    const o = await over(p, id); if (o >= 14 && o <= 19) return h;
    const need = await p.evaluate(id => { const c = document.querySelector(`#${id} .modalcard`); return c.scrollHeight + c.offsetHeight - c.clientHeight; }, id);
    const next = Math.round((need - 17) / 0.92); if (next === h) return null; h = next;
  }
  return null;
};
// every control's ring, reached by `key` from the top of the card: the ones cut off, and how many were measured
const walk = async (p, id, key) => {
  await p.evaluate(id => { const m = document.getElementById(id); m.querySelector('h3[tabindex]').focus({ preventScroll: true }); m.querySelector('.modalcard').scrollTop = 0; }, id);
  const cut = [], seen = new Set();
  for (let i = 0; i < 80; i++) {
    await p.keyboard.press(key); await frames(p);
    const r = await p.evaluate(id => {
      const a = document.activeElement, card = document.querySelector(`#${id} .modalcard`);
      if (!card.contains(a)) return { out: true };
      const all = [...card.querySelectorAll('button,input,select')], s = getComputedStyle(a), q = a.getBoundingClientRect(), c = card.getBoundingClientRect(), k = getComputedStyle(card);
      const ring = s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
      return { n: all.indexOf(a), name: a.id || Object.entries(a.dataset).map(e => e.join('=')).join(' '), ring, visible: a.matches(':focus-visible') && s.outlineStyle !== 'none',
        top: q.top - ring - (c.top + parseFloat(k.borderTopWidth)), bottom: c.bottom - parseFloat(k.borderBottomWidth) - (q.bottom + ring) };
    }, id);
    if (r.out) { cut.push('focus left the window'); break; }
    if (seen.has(r.n)) break;
    seen.add(r.n);
    if (!r.visible) cut.push(`${r.name}: no ring`);
    else if (Math.min(r.top, r.bottom) < -0.05) cut.push(`${r.name}: ${Math.min(r.top, r.bottom).toFixed(1)} px`);
  }
  const want = await p.evaluate(id => [...document.querySelectorAll(`#${id} .modalcard :is(button,input,select)`)].filter(e => !e.disabled && e.type !== 'file' && e.getClientRects().length).length, id);
  return { cut, n: seen.size, want };
};

await Promise.all([['v61 page', false], ['window layout', true]].map(async ([lay, shell]) => {
  const srv = await serve(undefined, { shell });
  // the window layout's six themes are shared out over two pages a window, to save time
  const jobs = Object.keys(WINS).flatMap(id => shell ? [[id, 0], [id, 1]] : [[id, 0]]);
  await Promise.all(jobs.map(async ([id, part]) => {
    const p = await openPage(b, srv.url, { width: 1366, height: 768 });
    try {
      const all = shell ? await p.evaluate(() => {
        __shell.state.unlocks = { firstSweepAt: null, usedMs: 21 * 60000, lastTickMs: null };   // OG is locked on a new page
        return __shell.themes.map(t => t.id);
      }) : [null], themes = all.filter((t, i) => i % 2 === part);
      if (shell && !part) check(`${WINS[id]}: every theme is gone through, OG included`, all.length >= 6 && all.includes('og'), all.join());
      await (id === 'abModal' ? openAb : openFix)(p);
      for (const t of themes) {
        if (t) { await p.evaluate(t => __shell.applyTheme(t), t); await p.waitForTimeout(400); }
        const on = t && await p.evaluate(() => document.getElementById('stage').dataset.theme);
        if (t) check(`${WINS[id]}: ${t} is on`, on === t, on);
        await p.setViewportSize({ width: 1366, height: 768 }); await frames(p);
        const h = await tight(p, id, 1366);
        check(`${WINS[id]}, ${t || lay}: a height where the content overflows by less than 20 px`, h !== null, `${h} px high, ${await over(p, id)} px over`);
        for (const [W, H] of [[1366, 768], [1024, 600], [1366, h]].filter(z => z[1])) {
          await p.setViewportSize({ width: W, height: H }); await frames(p);
          for (const key of ['Tab', 'Shift+Tab']) {
            const r = await walk(p, id, key);
            check(`${WINS[id]}, ${t || lay}, ${W} x ${H}, ${key}: every ring is whole, top and bottom`, r.cut.length === 0 && r.n === r.want && r.n > 1, `${r.n} of ${r.want} controls${r.cut.length ? '; ' + r.cut.join('; ') : ''}`);
          }
        }
      }
      check(`${WINS[id]}: no page errors (${lay}${shell ? ', page ' + (part + 1) : ''})`, p.errs.length === 0, p.errs.join(' | '));
    } catch (e) { check(`${WINS[id]}: finished (${lay}${shell ? ', page ' + (part + 1) : ''})`, false, e.message.split('\n')[0]); }
    await p.close();
  }));
  srv.close();
}));
await b.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} checks passed`);
process.exit(bad ? 1 : 0);
