// Suite timer (RMA-30, board TE-B-950): runs each suite that tests/run_all.sh runs, one at a time, each in its own child
// process, and prints the wall-clock seconds for each, so we can see where run-all's minutes go (#591, TE-B-899).
// Measure only: it changes no suite, is never called from run_all.sh or CI, and can't pass or fail on time.
//   node program/tests/bench/suite-times.mjs [--only <glob>] [--repeat N] [--json out.json]
// --only matches the suite names in the table ('ui/sweep*', 'cmp.py'; * and ? only).
// The suite list is read from run_all.sh as text, not copied: each top-level step block there is one suite, run as bash with the
// same variables run_all sets (here, root, slow="", pub="", step, mark; in_part always says yes), except the loop over
// tests/ui/*.mjs, which becomes one suite per file (the files its 'case ... continue' line skips are left out, as run_all leaves them out). A block it can't run
// on its own (the --published compare) is listed as 'not timed: <title>'. Exit code: 0, or 2 for a bad argument; a failing suite
// is reported in the table (exit column), not in this script's exit code. - RedMangoArch
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // program/tests
const root = path.dirname(here);                                                  // program
const runAll = path.join(here, 'run_all.sh');

// ---- arguments
const argv = process.argv.slice(2);
let only = null, repeat = 1, jsonOut = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--only') only = argv[++i];
  else if (a === '--repeat') repeat = Number(argv[++i]);
  else if (a === '--json') jsonOut = argv[++i];
  else if (a === '-h' || a === '--help') { console.log('usage: node tests/bench/suite-times.mjs [--only <glob>] [--repeat N] [--json out.json]'); process.exit(0); }
  else { console.error(`unknown argument: ${a}`); process.exit(2); }
}
if (only === undefined || jsonOut === undefined || !Number.isInteger(repeat) || repeat < 1) {
  console.error('--only needs a glob, --json a path, --repeat a whole number of 1 or more'); process.exit(2);
}
const globRe = g => new RegExp('^' + g.split('').map(c => c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('') + '$');
const onlyRe = only ? globRe(only) : null;

// ---- the suite list, from run_all.sh's text
const text = readFileSync(runAll, 'utf8');
const lines = text.split('\n');
// the body starts after the line that defines mark() (the first top-level step block follows it)
const start = lines.findIndex(l => /^mark\(\)/.test(l)) + 1;
if (start <= 0) { console.error('run_all.sh: could not find where step() and mark() are defined; the timer needs updating'); process.exit(1); }
const segs = []; let cur = null;
for (let i = start; i < lines.length; i++) {
  const l = lines[i];
  // a block starts at a top-level step line, or at the top-level if/for that wraps one (the --published compare, the ui/ loop,
  // and the 'if in_part <suite>; then' that wraps each suite since --part N/M, RMA-49)
  const wrapped = cur && cur.lines.length === 1 && /^if in_part /.test(cur.lines[0]);   // its step line stays inside it
  if (!wrapped && (/^step "/.test(l) || /^(if|for) .*(\$pub|\/ui\/\*\.mjs)/.test(l) || /^if in_part /.test(l))) { cur = { lines: [l] }; segs.push(cur); }
  else if (cur) cur.lines.push(l);
}
const titleOf = s => { const m = s.match(/step "([^"]*)"/); return m ? m[1] : null; };

const suites = [], notTimed = [];
for (const seg of segs) {
  const body = seg.lines.join('\n'), title = titleOf(body);
  if (title === 'RESULT') continue;
  if (/^for t in "\$here"\/ui\/\*\.mjs/.test(seg.lines[0])) {
    const cm = body.match(/case "\$\(basename "\$t"\)" in ([^)]*)\)\s*continue/);
    if (!cm) { notTimed.push('the loop over tests/ui/*.mjs (its skip list could not be read)'); continue; }
    const skip = new Set(cm[1].split('|').map(s => s.trim()));
    for (const f of readdirSync(path.join(here, 'ui')).filter(f => f.endsWith('.mjs')).sort()) {
      if (skip.has(f)) continue;
      suites.push({ name: `ui/${f}`, cmd: process.execPath, args: [path.join(here, 'ui', f)] });
    }
    continue;
  }
  if (/^(if|for) /.test(seg.lines[0]) && !/^if in_part /.test(seg.lines[0])) {
    notTimed.push(`${title || seg.lines[0].trim()} (it runs only with a run_all.sh option)`); continue;
  }
  // name it by what it runs, so the table reads like the files
  const ui = [...body.matchAll(/"\$here\/ui\/([\w.-]+\.mjs)"/g)].map(m => m[1]);
  const name = /node --test/.test(body) ? 'node --test tests/*.test.js'
    : /cmp\.py/.test(body) ? 'cmp.py'
    : /build\.py/.test(body) ? 'build.py (twice)'
    : ui.length === 1 ? `ui/${ui[0]}`
    : (title || 'step').split(':')[0].trim();
  // the prelude gives the block what run_all.sh gives it; output goes nowhere, only the exit code counts
  const prelude = `set -u\nhere=${JSON.stringify(here)}; root=${JSON.stringify(root)}; slow=""; pub=""\n` +
    `fail=0; step() { :; }\nmark() { if [ "$1" -ne 0 ]; then fail=1; fi; }\nin_part() { return 0; }\n`;
  suites.push({ name, cmd: 'bash', args: ['-c', prelude + body + '\nexit $fail\n'], title });
}

const picked = onlyRe ? suites.filter(s => onlyRe.test(s.name)) : suites;
if (!picked.length) { console.error(`no suite matches --only ${only}`); process.exit(2); }
if (!picked.some(s => s.name.startsWith('build.py')) && picked.some(s => s.name.startsWith('ui/')) && !existsSync(path.join(root, 'index.html')))
  console.error('note: index.html is missing and build.py is not in this run; the browser suites will fail. Run python3 program/build.py first.');

// ---- run
const runOne = s => {
  const t0 = process.hrtime.bigint();
  const r = spawnSync(s.cmd, s.args, { cwd: root, env: process.env, stdio: 'ignore', maxBuffer: 1 << 30 });
  const sec = Number(process.hrtime.bigint() - t0) / 1e9;
  return { sec, exit: r.status === null ? (r.signal || 'killed') : r.status };
};
const med = a => { const x = a.slice().sort((p, q) => p - q), m = x.length >> 1; return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; };
const results = picked.map(s => ({ name: s.name, runs: [], exits: [] }));
for (let k = 0; k < repeat; k++) {
  picked.forEach((s, i) => {
    process.stderr.write(`[${k + 1}/${repeat}] ${s.name} ... `);
    const r = runOne(s); results[i].runs.push(r.sec); results[i].exits.push(r.exit);
    process.stderr.write(`${r.sec.toFixed(1)} s, exit ${r.exit}\n`);
  });
}
for (const r of results) {
  r.median = med(r.runs); r.min = Math.min(...r.runs); r.max = Math.max(...r.runs);
  r.exit = r.exits.every(e => e === 0) ? 0 : r.exits.find(e => e !== 0);
}
const total = results.reduce((a, r) => a + r.median, 0);
results.sort((a, b) => b.median - a.median);

// ---- table, slowest first
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const w = Math.max(5, ...results.map(r => r.name.length));
console.log(`\n${pad('suite', w)}  ${lpad('seconds', 8)}${repeat > 1 ? '  ' + pad('spread', 15) : ''}  ${lpad('%', 6)}  exit`);
for (const r of results) {
  const spread = repeat > 1 ? '  ' + pad(`${r.min.toFixed(1)}-${r.max.toFixed(1)}`, 15) : '';
  console.log(`${pad(r.name, w)}  ${lpad(r.median.toFixed(1), 8)}${spread}  ${lpad((100 * r.median / total).toFixed(1), 6)}  ${r.exit}`);
}
console.log(`${pad('TOTAL', w)}  ${lpad(total.toFixed(1), 8)}  (${(total / 60).toFixed(1)} min, ${results.length} suites${repeat > 1 ? `, median of ${repeat} runs each` : ''})`);
for (const n of notTimed) console.log(`not timed: ${n}`);
const failed = results.filter(r => r.exit !== 0);
if (failed.length) console.log(`exit not 0 in: ${failed.map(r => r.name).join(', ')}`);

if (jsonOut) {
  const data = { date: new Date().toISOString(), node: process.version, repeat, only, total_seconds: +total.toFixed(3), not_timed: notTimed,
    suites: results.map(r => ({ suite: r.name, seconds: +r.median.toFixed(3), min: +r.min.toFixed(3), max: +r.max.toFixed(3),
      percent: +(100 * r.median / total).toFixed(2), exit: r.exit, runs: r.runs.map(x => +x.toFixed(3)) })) };
  writeFileSync(jsonOut, JSON.stringify(data, null, 2) + '\n');
  console.log(`JSON written to ${jsonOut}`);
}
