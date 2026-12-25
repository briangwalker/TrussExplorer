// UI-I10 (#862): when no stick carries a load, the results card, the key strip and the Results window say why, each case in its own words:
// deck loads of weight 0, both book masses 0, and a load right over a support. A loaded bridge says none of them.
//   node tests/ui/noloadwords.mjs
import { serve, browser, openPage, checker } from './harness.mjs';
import fs from 'fs';
import os from 'os';
import path from 'path';

const WORDS = {   // as written in ui-spec 1.5.48, UI-I10
  weight: 'Nothing loads this bridge, so it has no capacity. Give a deck load a weight above 0, or remove the deck loads to use the books.',
  books: 'Nothing loads this bridge, so it has no capacity. Give a book mass above 0.',
  desk: 'The load goes straight into the desk, so no stick carries it and there is no capacity to give. Move the load toward the middle.',
};
const at = (x, w) => ({ type: 'point', x, w }), none = { mBook1: 0, mBook2: 0, g: 9.81, nTruss: 2 }, books = { mBook1: 1.5, mBook2: 1, g: 9.81, nTruss: 2 };
// the top chord comes down to the support here; a bridge with a post at its end carries such a load, and has a result
const low = { height: 50, topShape: 'parabola', topEnd: 0, topEndR: null };
const CASES = [   // every file states its books and its deck loads: one it leaves out would stay as the bridge before had it
  ['a deck load of weight 0', 'weight', { loads: [at(100, 0)] }],
  ['deck loads of weight 0 and no books', 'weight', { loads: [at(60, 0), at(140, 0)], load: none }],
  ['no books', 'books', { load: none }],
  ['no books, and a deck load with a weight', 'books', { loads: [at(100, 5)], load: none }],
  ['a load over the left support', 'desk', Object.assign({ loads: [at(0, 5)] }, low)],
  ['a load over the right support, and one of weight 0', 'desk', Object.assign({ loads: [at(200, 5), at(100, 0)] }, low)],
  ['that bridge loaded at mid-span', null, Object.assign({ loads: [at(100, 5)] }, low)],
  ['a load over the support of a bridge with an end post', null, { loads: [at(0, 5)] }],
];
const srv = await serve(undefined, { shell: true });
const b = await browser();
const check = checker('no load, the words: ');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'te-noloadwords-'));
const errs = [];
try {
  const p = await openPage(b, srv.url, { width: 1366, height: 768 }); p.on('pageerror', e => errs.push(String(e)));
  let n = 0;
  for (const ana of ['2d', '3d']) for (const [what, why, over] of CASES) {
    const name = `Words-${ana}-${++n}`, f = path.join(tmp, name + '.bridge.json');
    fs.writeFileSync(f, JSON.stringify({ format: 'se310-truss-bridge', version: 1, name, savedAt: new Date().toISOString(), bridge: Object.assign({ name, height: 60, panels: 4, topShape: 'flat', topEnd: 60, topEndR: null, anaMode: ana, load: books, loads: null }, over) }));
    await p.setInputFiles('#filePick', f); await p.waitForFunction(q => __dbg.S.name === q, name, { timeout: 10000 }); await p.waitForTimeout(400);
    const got = await p.evaluate(() => ({ ana: __dbg.S.anaMode, no: !!TrussApp.noResult, card: document.getElementById('resCard').textContent, key: document.getElementById('keyStrip')?.textContent ?? '', stats: document.getElementById('stats').textContent }));
    const say = JSON.stringify(got), all = [got.card, got.key, got.stats], has = (t, w) => t.includes(w);
    if (why) check(`${ana}, ${what}: the card, the key strip and the Results window say its own words and no others`, got.ana === ana && got.no && all.every(t => has(t, WORDS[why]) && Object.keys(WORDS).every(k => k === why || !has(t, WORDS[k]))), say);
    else check(`${ana}, ${what}: a capacity in kg and none of these words`, got.ana === ana && !got.no && /\d kg/.test(got.stats) && all.every(t => !Object.values(WORDS).some(w => has(t, w))), say);
  }
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
const bad = check.results.filter(r => !r.ok);
console.log(`\n${check.results.length - bad.length}/${check.results.length} no-load words checks pass`);
process.exit(bad.length ? 1 : 0);
