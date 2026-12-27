// A chip pressed by key keeps the focus and its ring, and a second press works without Tab (#943, WCAG 2.4.3 and 2.4.7, UI-K2).
// Its press draws the whole group again, which dropped the focus to the page. Every chip group of the Inputs window, by real keys.
//   node tests/ui/chipfocus.mjs
import { serve, browser, openPage, checker } from './harness.mjs';

const srv = await serve(undefined, { shell: true }), b = await browser();
const check = checker('chip focus: ');
const GROUPS = { swPanels: 'N', swPatterns: 'P', swVerts: 'V', swClaw: 'C', swBrace: 'B', swLoad: 'L', swStick: 'K', swBrace3: 'Z', diagChips: '', vertChips: '' };
try {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); await p.waitForTimeout(300);
  await p.evaluate(ks => ks.forEach(k => { const c = document.getElementById('swOn' + k); if (!c.checked) c.click(); }), Object.values(GROUPS).filter(Boolean));
  const at = (id, i) => p.evaluate(([id, i]) => { const c = document.getElementById(id).children[i], a = document.activeElement;
    return { on: a === c, ring: c.matches(':focus-visible'), look: c.className + '|' + c.textContent, act: a.id || a.tagName }; }, [id, i]);
  for (const id of Object.keys(GROUPS)) {
    const n = await p.evaluate(id => { const el = document.getElementById(id); for (let e = el; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; return el.children.length; }, id);
    const last = n - 1, bad = [];
    for (const key of ['Space', 'Enter']) {
      await p.evaluate(([id, i]) => document.getElementById(id).children[i].focus(), [id, last]);
      const s = [await at(id, last)];
      for (let k = 0; k < 2; k++) { await p.keyboard.press(key); await p.waitForTimeout(100); s.push(await at(id, last)); }
      if (!s.every(x => x.on && x.ring) || s[1].look === s[0].look || s[2].look === s[1].look) bad.push([key, s]);
    }
    check(`${id}: Space and Enter change the chip twice in a row, focus and ring stay on it`, n > 1 && !bad.length, JSON.stringify(bad.length ? bad : n));
  }
  // the mouse: the focus stays there too, without a ring
  await p.locator('#swPatterns .chip').first().click(); await p.waitForTimeout(100);
  const m = await at('swPatterns', 0);
  check('a chip pressed by mouse has the focus and no ring', m.on && !m.ring, JSON.stringify(m));
  // a group drawn again by something else takes no focus
  await p.focus('#height'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150);
  const h = await p.evaluate(() => document.activeElement.id);
  check('a new height draws the chips again and the focus stays on the height box', h === 'height', h);
  // in the peek of the folded window, which stays only while focus is in it (#941)
  await p.evaluate(() => { document.activeElement.blur(); __shell.setState('inputs', 'T'); }); await p.mouse.move(900, 400); await p.waitForTimeout(400);
  await p.hover('.tabE[data-tab="inputs"]'); await p.waitForTimeout(500); await p.focus('#swPatterns .chip'); await p.mouse.move(900, 400); await p.keyboard.press('Space'); await p.waitForTimeout(700);
  const k = await at('swPatterns', 0), peek = await p.evaluate(() => document.getElementById('win-inputs').classList.contains('peek'));
  check('a chip pressed by key in the peek of the folded window: the peek stays, with the focus on the chip', k.on && k.ring && peek, JSON.stringify({ k, peek }));
  check('no page errors', !p.errs.length, p.errs.join(' | '));
} catch (e) { check('chipfocus ran to the end', false, e.stack || String(e)); }
await b.close(); srv.close();
const bad = check.results.filter(r => !r.ok).length;
console.log(`${check.results.length - bad}/${check.results.length} chip focus checks passed`);
process.exit(bad ? 1 : 0);
