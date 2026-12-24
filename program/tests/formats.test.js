// File formats (#149): every saved version opens through src/formats.js and comes out as the current version.
//   node --test tests/formats.test.js
// Fixtures: tests/formats/fixtures/ (one per older version, plus the current version made by make-fixtures.mjs),
// tests/Partner_test.bridge.json and the repo's samples/3024000Sample.sweep.json (both v1), and, when present, Brian's own
// files in tests/private/ (git-ignored, rule 8).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const F = require(path.join(__dirname, '..', 'src', 'formats.js'));

const FIX = path.join(__dirname, 'formats', 'fixtures');
const read = f => fs.readFileSync(f, 'utf8');
const fix = name => read(path.join(FIX, name));
const REPO = path.resolve(__dirname, '..', '..');

test('every fixture file opens, upgrades to the current version, and passes the check', () => {
  const files = fs.readdirSync(FIX).filter(f => f.endsWith('.json'));
  assert.ok(files.length >= 10, 'fixtures present');
  for (const f of files) {
    const o = F.open(fix(f));
    assert.ok(o.ok, `${f}: ${o.errors}`);
    const cur = F.KINDS[o.kind].current;
    assert.strictEqual(o.doc.version, Math.max(cur, o.from), `${f}: version after upgrade`);
    // a second pass changes nothing: upgrading is idempotent
    assert.deepStrictEqual(F.upgrade(o.doc).doc, o.doc, `${f}: second upgrade is a no-op`);
  }
});

test('the current version (v61) files open unchanged apart from cleaning', () => {
  for (const f of ['v2-v61-course-sample-2d.bridge.json', 'v2-v61-course-sample-3d.bridge.json', 'v2-v61-shallow-pratt-sag.bridge.json', 'v2-v61-height-panels.sweep.json']) {
    const raw = JSON.parse(fix(f)), o = F.open(raw);
    assert.ok(o.ok, f); assert.deepStrictEqual(o.steps, [], f + ': no upgrade steps');
    assert.deepStrictEqual(o.warnings, [], f + ': no warnings');
    assert.strictEqual(o.doc.release, 'v61'); assert.match(o.doc.bridgeCode, /^[0-9a-f]{8}$/);
    if (o.kind === 'sweep') assert.strictEqual(o.rowsDropped, 0);
  }
  assert.strictEqual(F.open(fix('v2-v61-course-sample-3d.bridge.json')).doc.model, '3D');
  assert.strictEqual(F.open(fix('v2-v61-course-sample-2d.bridge.json')).doc.model, '2D');
});

test('v1 bridge -> v2: header filled from what the file knows, nothing guessed', () => {
  const o = F.open(read(path.join(__dirname, 'Partner_test.bridge.json')));
  assert.ok(o.ok); assert.strictEqual(o.from, 1); assert.deepStrictEqual(o.steps, ['1->2']);
  assert.strictEqual(o.doc.release, null); assert.strictEqual(o.doc.solver, null); assert.strictEqual(o.doc.bridgeCode, null);
  assert.strictEqual(o.doc.model, null, '2D/3D is not in a v1 file; app.js infers it from the wood');
  assert.ok(!('anaMode' in o.doc.bridge), 'anaMode stays absent so app.js knows to infer it');
  assert.deepStrictEqual(o.doc.rules, { FS: 2, bookKg: 2.5, deflLimit: 2, minOverlap: 20, width: 60 });
  assert.strictEqual(o.doc.summary.wood, 2953.8, 'summary kept');
});

test('v1 bridge saved while unstable, and one with no version field', () => {
  const u = F.open(fix('v1-unstable.bridge.json')); assert.ok(u.ok); assert.deepStrictEqual(u.doc.summary, { stable: false });
  const n = F.open(fix('v1-no-version-field.bridge.json')); assert.ok(n.ok); assert.strictEqual(n.from, 1); assert.strictEqual(n.doc.version, 2);
});

test('early v1 sweep (ctx without the summary sheet) -> v2', () => {
  const o = F.open(fix('v1-early.sweep.json'));
  assert.ok(o.ok); assert.strictEqual(o.from, 1); assert.strictEqual(o.rowsDropped, 0); assert.strictEqual(o.doc.rows.length, 12);
  assert.strictEqual(o.doc.model, null, 'no sheet, so the model is unknown');
  assert.deepStrictEqual(o.doc.rules, { FS: 2, bookKg: 2.5, deflLimit: 2 });
});

test('later v1 sweep (the repo sample, 23,917 rows) -> v2', () => {
  const f = path.join(REPO, 'samples', '3024000Sample.sweep.json');
  if (!fs.existsSync(f)) return;
  const o = F.open(read(f));
  assert.ok(o.ok); assert.strictEqual(o.from, 1); assert.strictEqual(o.doc.model, '3D', 'from the summary sheet');
  assert.deepStrictEqual(o.doc.rules, { FS: 2, bookKg: 2.5, deflLimit: 2, minOverlap: 5 });
  assert.strictEqual(o.doc.rows.length, 23917); assert.strictEqual(o.rowsDropped, 0);
});

test('a file from a newer release opens, with a warning', () => {
  const o = F.open(fix('v3-future.bridge.json'));
  assert.ok(o.ok); assert.ok(o.tooNew); assert.ok(o.warnings.includes('newer-version'));
  assert.strictEqual(o.doc.version, 3, 'not downgraded'); assert.deepStrictEqual(o.doc.futureField, { x: 1 }, 'unknown fields kept');
});

test('both release lines are accepted (v61 and balsaPixel)', () => {
  const d = JSON.parse(fix('v2-v61-course-sample-2d.bridge.json')); d.release = 'balsaPixel 1.0-dev';
  const o = F.open(d); assert.ok(o.ok); assert.deepStrictEqual(o.warnings, []); assert.strictEqual(o.doc.release, 'balsaPixel 1.0-dev');
});

test('what is not a usable file is refused, with a reason', () => {
  assert.deepStrictEqual(F.open('{nope').errors, ['not-json']);
  assert.deepStrictEqual(F.open('[1,2]').errors, ['not-an-object']);
  assert.deepStrictEqual(F.open('42').errors, ['not-an-object']);
  assert.deepStrictEqual(F.open({ hello: 1 }).errors, ['not-truss-explorer']);
  assert.deepStrictEqual(F.open({ format: 'se310-truss-bridge', version: 2 }).errors, ['no-bridge']);
  assert.deepStrictEqual(F.open({ format: 'se310-truss-sweep', version: 2 }).errors, ['no-rows']);
  const bad = F.open({ format: 'se310-truss-sweep', version: 2, rows: [{ wood: 'x' }, null, 5] });
  assert.ok(!bad.ok); assert.ok(bad.errors.includes('no-usable-rows')); assert.strictEqual(bad.rowsDropped, 3);
});

test('the minimal files the browser tests open still open (no header needed)', () => {
  const o = F.open({ format: 'se310-truss-bridge', version: 1, name: 'B', bridge: { name: 'D', panels: 4 } });
  assert.ok(o.ok); assert.strictEqual(o.doc.version, 2);
  const s = F.open({ format: 'se310-truss-sweep', version: 2, name: 'Two', rows: [{ wood: 3000, capKg: 9, util: 0.5, D: 0.1, overall: 300, side: 90, mass: 4, height: 70, panels: 4, members: 21 }] });
  assert.ok(s.ok); assert.ok(s.warnings.includes('missing:release'));
});

test('cleaning: text never becomes markup, prototype keys are dropped, row numbers become numbers', () => {
  const o = F.open('{"format":"se310-truss-sweep","version":2,"name":"<img src=x>","__proto__":{"polluted":1},"rows":[{"wood":"3000","capKg":9,"util":0.5,"D":0.1,"overall":300,"side":90,"mass":4,"height":70,"panels":4,"members":21,"label":"<b>"}]}');
  assert.ok(o.ok); assert.ok(!/[<>]/.test(o.doc.name)); assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(Object.getPrototypeOf(o.doc), Object.prototype);
  assert.strictEqual(o.doc.rows[0].wood, 3000); assert.ok(!/[<>]/.test(o.doc.rows[0].label));
});

test('text from a file is one line of plain text', () => {
  const o = F.open({ format: 'se310-truss-bridge', version: 2, name: 'Line one\nline two\r\nthree\tfour\u2028five\u0085six\u0000', bridge: { name: 'A\nB', panels: 4 } });
  assert.ok(o.ok);
  for (const s of [o.doc.name, o.doc.bridge.name]) assert.ok(!/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/.test(s), JSON.stringify(s));
  assert.strictEqual(o.doc.bridge.name, 'A B', 'a line break becomes a space, so words stay apart');
  assert.strictEqual(F.cleanData('plain name, 3.18 mm'), 'plain name, 3.18 mm', 'ordinary text is unchanged');
});

test('data nested deeper than any real file is dropped, not passed through', () => {
  let deep = { name: '<b>x</b>' }; for (let i = 0; i < 60; i++) deep = { a: deep };
  const c = F.cleanData({ top: deep });
  let n = c.top, d = 0; while (n && typeof n === 'object' && 'a' in n) { n = n.a; d++; }
  assert.strictEqual(n, null, 'the part past the limit is null');
  assert.ok(d < 45, 'cut at about 40 levels');
  assert.strictEqual(F.cleanData({ s: 'ok' }).s, 'ok', 'normal data is unchanged');
});

test('material file (draft v1): checked, and converted to the solver units', () => {
  const o = F.open(fix('v1-balsa-course.material.json'));
  assert.ok(o.ok, String(o.errors)); assert.strictEqual(o.kind, 'material');
  const mat = F.materialToMat(o.doc.material);
  assert.deepStrictEqual(mat, { b: 3.18, h: 3.18, E: 3000, sigT: 7.5, sigC: 4.5, rho: 1.6e-7 }, 'matches C.DEFAULT_MAT (kg/m³ -> kg/mm³)');
  const bad = F.open({ format: 'truss-explorer-material', version: 1, material: { E: -1, sigT: 7.5, sigC: 4.5, rho: 160, behaviour: 'jelly', sizes: [3.18] } });
  assert.ok(!bad.ok); assert.deepStrictEqual(bad.errors, ['bad-number:material.E', 'bad-value:material.behaviour', 'bad-value:material.sizes'], 'sizes are { b, h }, not bare numbers');
});

test('material file: the Physics review fields (#178): rectangular sections, provenance, joints, variability', () => {
  const base = JSON.parse(fix('v1-balsa-course.material.json'));
  const m = o => F.open(Object.assign({}, base, { material: Object.assign({}, base.material, o) }));
  const rect = m({ sizes: [{ b: 3.18, h: 3.18 }, { b: 6.35, h: 1.59 }] });
  assert.ok(rect.ok); assert.deepStrictEqual([F.materialToMat(rect.doc.material, 1).b, F.materialToMat(rect.doc.material, 1).h], [6.35, 1.59]);
  assert.ok(m({ sigCperp: 0.4, sigPL: 2.2, estimated: ['sigC', 'sigCperp'], sources: { sigCperp: 'dent test (#23)' }, condition: '12% moisture' }).ok);
  assert.ok(m({ joints: { 'butt-flush': { 'wood-cement': { tension: 12, shear: 9, slip: 0.1, source: 'test' } } } }).ok);
  assert.ok(m({ variability: { cov: { E: 0.2, sigC: 0.15 } } }).ok && m({ variability: { low: { E: 2000 }, high: { E: 4000 }, note: 'batch' } }).ok);
  assert.deepStrictEqual(m({ estimated: ['colour'] }).errors, ['bad-value:material.estimated']);
  assert.deepStrictEqual(m({ joints: { lap: { epoxy: { tension: -3 } } } }).errors, ['bad-value:material.joints']);
  assert.deepStrictEqual(m({ variability: { cov: { E: 'lots' } } }).errors, ['bad-value:material.variability']);
  assert.deepStrictEqual(m({ sigCperp: 0 }).errors, ['bad-number:material.sigCperp']);
  assert.ok(m({ behaviour: 'polymer' }).warnings.includes('polymer-without-creep'));
});

test('theme file: data only (White Hat, TE-B-014): tokens, font names and image names; CSS, script and links are refused', () => {
  const ok = F.open(fix('v1-test-graph-paper.theme.json')); assert.ok(ok.ok, String(ok.errors)); assert.strictEqual(ok.kind, 'theme');
  const base = JSON.parse(fix('v1-test-graph-paper.theme.json'));
  const t = o => F.open(Object.assign({}, base, o));
  assert.ok(t({ css: 'notebook.css' }).errors.includes('not-allowed:css'));
  assert.ok(t({ js: 'x.js' }).errors.includes('not-allowed:js'));
  assert.ok(t({ script: 'alert(1)' }).errors.includes('not-allowed:script'));
  assert.ok(t({ tokens: { paper: 'url(https://evil.example/x.png)' } }).errors.includes('bad-token:paper'), 'no links out');
  assert.ok(t({ tokens: { ink: 'red; } .res { display:none' } }).errors.includes('bad-token:ink'), 'no CSS injection through a value');
  assert.ok(t({ tokens: { 'Bad Name': '#fff' } }).errors.includes('bad-token:Bad Name'));
  assert.ok(t({ images: { background: 'logo.svg' } }).errors.includes('bad-value:images'), 'no SVG (it can carry script)');
  assert.ok(t({ images: { background: '../../secret.png' } }).errors.includes('bad-value:images'), 'no paths');
  assert.ok(t({ fonts: ['https://fonts.googleapis.com/css?family=Inter'] }).errors.includes('bad-value:fonts'), 'font names, never URLs');
});

test('the compact sweep header has its own name, and is only valid inside its binary file', () => {
  assert.strictEqual(F.detect({ format: 'truss-explorer-tsweep', version: 1 }).kind, 'tsweep');
  assert.strictEqual(F.detect({ format: 'truss-explorer-sweep', version: 2 }).kind, 'sweep', 'no clash with the JSON sweep (Math review)');
  assert.deepStrictEqual(F.open({ format: 'truss-explorer-tsweep', version: 1 }).errors, ['binary-format']);
});

test('every name and version in KINDS has an upgrade path from version 1', () => {
  for (const [kind, k] of Object.entries(F.KINDS)) {
    for (const name of k.names) assert.strictEqual(F.detect({ format: name, version: 1 }).kind, kind);
    for (let v = 1; v < k.current; v++) assert.ok(typeof F.upgrade({ format: k.names[0], version: v }).doc === 'object', `${kind} ${v}`);
  }
});

test("Brian's own files in tests/private/ (if present) all open", () => {
  const dir = path.join(__dirname, 'private');
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter(f => /\.(bridge|sweep|material)\.json$/.test(f));
  for (const f of files) {
    const o = F.open(read(path.join(dir, f)));
    assert.ok(o.ok, `${f}: ${o.errors}`);
    if (o.kind === 'sweep') assert.strictEqual(o.rowsDropped, 0, `${f}: no rows lost`);
    console.log(`# private ${f}: ${o.kind} v${o.from} -> v${o.doc.version}${o.kind === 'sweep' ? `, ${o.doc.rows.length} rows` : ''}${o.warnings.length ? ', warnings ' + o.warnings : ''}`);
  }
});

// ---------- the compact binary sweep (.tsweep, #179): the same sweep saved both ways opens to the same thing
const near = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)) : JSON.stringify(a) === JSON.stringify(b);
const regz = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const ungz = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
// what the app saves: the upgraded sweep document (live-search candidate numbers, idx, are not kept)
function sameSweep(a, b, label) {
  assert.strictEqual(b.rows.length, a.rows.length, `${label}: row count`);
  a.rows.forEach((ra, i) => { const rb = b.rows[i];
    Object.keys(ra).filter(k => k !== 'idx' && ra[k] != null && !Number.isNaN(ra[k])).forEach(k => assert.ok(near(ra[k], rb[k]), `${label}: row ${i} ${k}: ${JSON.stringify(ra[k])} vs ${JSON.stringify(rb[k])}`)); });
  ['name', 'message', 'mode', 'release', 'solver', 'model', 'savedAt', 'bridgeCode'].forEach(k => assert.deepStrictEqual(b[k] ?? null, a[k] ?? null, `${label}: ${k}`));
  ['ctx', 'sheet', 'settings', 'bridge'].forEach(k => assert.deepStrictEqual(b[k] ?? null, a[k] ?? null, `${label}: ${k}`));
}

test('.tsweep: a sweep saved as .tsweep re-opens with the same rows, summary and settings; its .sweep.json still opens', async () => {
  const json = fix('v2-v61-height-panels.sweep.json'), o = F.open(json);
  assert.ok(o.ok && o.kind === 'sweep');
  // the app adds its sweep settings to every file it saves; put some in so the round trip covers them
  const doc = Object.assign({}, o.doc, { message: o.doc.message || 'Tested 48 designs.', mode: 'sweep', settings: { swOn: { H: true, P: true }, swVals: { swHfrom: '40' }, swSel: { panels: { 4: true, 6: true } }, focus: ['height'] } });
  const t = await F.toTsweep(JSON.parse(JSON.stringify(doc)));
  assert.strictEqual(t.dupes, 0);
  assert.ok(F.isTsweepBytes(t.bytes));
  const back = await F.openBytes(t.bytes);
  assert.ok(back.ok, String(back.errors)); assert.deepStrictEqual(back.warnings, []);
  assert.strictEqual(back.kind, 'sweep'); assert.strictEqual(back.binary, 'tsweep'); assert.strictEqual(back.rowsDropped, 0);
  sameSweep(doc, back.doc, 'v2 fixture');
  // and what comes out opens like any sweep document (the app reads both the same way)
  assert.ok(F.check(back.doc).ok);
  // the .sweep.json of the same sweep still opens, unchanged
  const again = F.open(JSON.stringify(doc)); assert.ok(again.ok); assert.strictEqual(again.doc.rows.length, back.doc.rows.length);
  console.log(`# .tsweep: ${doc.rows.length} rows, ${json.length.toLocaleString()} B as .sweep.json -> ${t.bytes.length.toLocaleString()} B as .tsweep`);
});

test('.tsweep: the header follows the spec (shared names, fingerprint, hash) and Math\'s reference reader opens it', async () => {
  const o = F.open(fix('v2-v61-height-panels.sweep.json')), t = await F.toTsweep(o.doc);
  const raw = await ungz(t.bytes), txt = new TextDecoder().decode(raw), nl1 = txt.indexOf('\n'), nl2 = txt.indexOf('\n', nl1 + 1);
  assert.strictEqual(txt.slice(0, nl1 + 1), 'TRUSS-EXPLORER-SWEEP 1\n');
  assert.strictEqual(new TextEncoder().encode(txt.slice(0, nl2 + 1)).length % 8, 0, 'columns start on an 8-byte boundary');
  const h = JSON.parse(txt.slice(nl1 + 1, nl2));
  assert.strictEqual(h.format, 'truss-explorer-tsweep'); assert.strictEqual(h.version, 1);
  ['app', 'release', 'solver', 'model', 'savedAt', 'bridgeCode', 'rules', 'sweep', 'base', 'material', 'fingerprint', 'payloadSha256', 'stats'].forEach(k => assert.ok(k in h, 'header has ' + k));
  assert.ok(/^sha256:[0-9a-f]{64}$/.test(h.fingerprint));
  assert.ok(!('FS' in (h.material || {})), 'FS is a rule, not in the fingerprinted material');
  const ref = path.join(REPO, 'docs', 'math', 'reference', 'tsweep.js');
  if (fs.existsSync(ref)) {
    const T = require(ref), d = await T.decode(t.bytes);
    assert.deepStrictEqual(d.problems, [], 'the reference reader finds no problems');
    assert.strictEqual(d.header.rows, o.doc.rows.length);
  }
});

test('.tsweep: the bytes door refuses or warns as the spec says', async () => {
  const o = F.open(fix('v2-v61-height-panels.sweep.json')), t = await F.toTsweep(o.doc);
  const raw = await ungz(t.bytes), txt = new TextDecoder().decode(raw), nl2 = txt.indexOf('\n', txt.indexOf('\n') + 1), headLen = new TextEncoder().encode(txt.slice(0, nl2 + 1)).length;
  // not gzip, not ours, a newer binary layout, an oversized unzip
  assert.deepStrictEqual((await F.openBytes(new TextEncoder().encode('{"format":"se310-truss-sweep"}'))).errors, ['not-tsweep']);
  assert.deepStrictEqual((await F.openBytes(await regz(new TextEncoder().encode('hello\n{}\n')))).errors, ['not-tsweep']);
  assert.deepStrictEqual((await F.openBytes(await regz(new TextEncoder().encode('TRUSS-EXPLORER-SWEEP 2\n{}\n')))).errors, ['newer-layout']);
  assert.deepStrictEqual((await F.openBytes(await regz(new Uint8Array(8 * 1024 * 1024)), { maxUnzipped: 1024 * 1024 })).errors, ['too-big']);
  // a changed number: still opens (results are read-only), with a warning
  const bad = raw.slice(); bad[headLen + 2] ^= 1;
  const w = await F.openBytes(await regz(bad)); assert.ok(w.ok); assert.ok(w.warnings.includes('changed-data'));
  // a changed setting in the fingerprint: warned. withHeader keeps the binary part and swaps the header line.
  const payload = raw.slice(headLen), hdr = () => JSON.parse(txt.slice(txt.indexOf('\n') + 1, nl2));
  const withHeader = h => { const hb = new TextEncoder().encode('TRUSS-EXPLORER-SWEEP 1\n' + JSON.stringify(h) + '\n'), all = new Uint8Array(hb.length + payload.length); all.set(hb); all.set(payload, hb.length); return regz(all); };
  const hs = hdr(); hs.rules.width += 1;
  const set = await F.openBytes(await withHeader(hs)); assert.ok(set.ok); assert.deepStrictEqual(set.warnings, ['changed-settings']);
  // a newer header version opens with a warning
  const hv = hdr(); hv.version = 2; hv.futureField = 1; const nv = await F.openBytes(await withHeader(hv)); assert.ok(nv.ok); assert.ok(nv.tooNew && nv.warnings.includes('newer-version'));
  // a column that runs past the data, or a row count that doesn't match: refused as damaged
  const h = hdr(); h.rows += 1;
  const lie = await withHeader(h);
  assert.deepStrictEqual((await F.openBytes(lie)).errors, ['damaged']);
});

test('.tsweep: text in the header is cleaned like any file, and keys cannot reach built-in objects', async () => {
  const mark = '<img src=x onerror="window.__ran=1">';
  const doc = { format: 'se310-truss-sweep', version: 2, name: 'S' + mark, message: mark, savedAt: '2026-10-28T00:00:00.000Z', release: 'r', solver: 1, model: '2D', rules: { FS: 2, bookKg: 2.5, deflLimit: 2, minOverlap: 5, width: 60, envelope: 'outer faces' },
    ctx: { FS: 2 }, bridge: { name: 'B' + mark, mat: { E: 3000 } },
    rows: [{ pattern: 'pratt' + mark, label: mark, wood: 3000, overall: 300, side: 90, mass: 4, members: 21, capKg: 9, util: 0.5, D: 0.1, passes: true, envOK: true, edgeOK: true, overlap: 50, height: 70, panels: 4, bottom: 'b' + mark }] };
  const back = await F.openBytes((await F.toTsweep(doc)).bytes);
  assert.ok(back.ok);
  const all = JSON.stringify(back.doc);
  assert.ok(!/[<>]/.test(all), 'no markup survives');
  assert.strictEqual(({}).polluted, undefined);
});

test('.tsweep: a result that was also swept (an end offset, the overlap) becomes a grid input, so no design is lost', async () => {
  const rows = [];
  for (const te of [0, 5, 10]) for (const ov of [40, 60]) for (const h of [40, 50]) rows.push({ height: h, panels: 4, topEnd: te, overlap: ov, swOv: true, wood: 1000 + h + te + ov, util: 0.5, D: 1, capKg: 3, overall: 300, side: 60, mass: 4, members: 21, passes: true });
  const t = await F.toTsweep({ rows, bridge: {} });
  assert.strictEqual(t.rows, rows.length); assert.strictEqual(t.dupes, 0);
  const back = await F.openBytes(t.bytes);
  assert.ok(back.ok);
  assert.deepStrictEqual(back.doc.rows.map(r => [r.height, r.topEnd, r.overlap, r.wood]), rows.map(r => [r.height, r.topEnd, r.overlap, r.wood]));
  // a real repeat (same inputs, same results) is still stored once
  const t2 = await F.toTsweep({ rows: rows.concat([Object.assign({}, rows[0])]), bridge: {} });
  assert.strictEqual(t2.dupes, 1);
});

// ---------- #296: one set of size limits for every door (White Hat's review of #274)
test('size limits: set so no file that opens today is refused, and they do refuse past them', async () => {
  const L = F.LIMITS;
  assert.ok(Object.isFrozen(L));
  // rule 4i (Dev Lead's review): at least the browser's longest string and the old 512 MB .tsweep unzip cap, and more
  // designs than 512 MB of .tsweep can hold (about 6.3 million)
  assert.ok(L.fileBytes >= 512 * 1024 * 1024 && L.unzipped >= 512 * 1024 * 1024 && L.rows >= 6.5e6, JSON.stringify(L));
  // the checks themselves, with small limits passed in as the tests do (the app never passes any)
  assert.deepStrictEqual(F.open('x'.repeat(101), { limits: { fileBytes: 100 } }).errors, ['too-big']);
  const sweep = n => ({ format: 'se310-truss-sweep', version: 2, release: 'r', savedAt: '2026-10-31T00:00:00Z', rows: new Array(n).fill(0) });
  assert.deepStrictEqual(F.open(sweep(4), { limits: { rows: 3 } }).errors, ['too-many-rows']);
  assert.ok(!F.open(sweep(3), { limits: { rows: 3 } }).errors.includes('too-many-rows'));
  // a .tsweep: too big as bytes, and a header claiming more rows than allowed stops before any column is read
  const o = F.open(fix('v2-v61-height-panels.sweep.json')), t = await F.toTsweep(o.doc);
  assert.deepStrictEqual((await F.openBytes(t.bytes, { limits: { fileBytes: 10 } })).errors, ['too-big']);
  assert.deepStrictEqual((await F.openBytes(t.bytes, { limits: { rows: t.rows - 1 } })).errors, ['too-many-rows']);
  assert.ok((await F.openBytes(t.bytes)).ok, 'and it opens with the real limits');
});

// per file kind (#296): a bridge file has its own small cap; sweeps keep the large ones
test('size limits: a bridge over its 2 MB cap is refused, by name before reading and by content after; a big sweep still opens', () => {
  const L = F.LIMITS;
  assert.strictEqual(L.bridgeBytes, 2 * 1024 * 1024);
  assert.ok(F.BRIDGE_NAME.test('a.truss') && F.BRIDGE_NAME.test('A.Bridge.JSON') && !F.BRIDGE_NAME.test('a.sweep.json') && !F.BRIDGE_NAME.test('a.json'));
  // every saved bridge fixture is far under the cap (rule 4i)
  for (const f of fs.readdirSync(FIX).filter(f => f.endsWith('.bridge.json'))) assert.ok(fs.statSync(path.join(FIX, f)).size < L.bridgeBytes / 20, f);
  // a 3 MB bridge, whatever it is called: the content decides, before the deep clean
  const big = JSON.parse(fix('v2-v61-course-sample-2d.bridge.json')); big.notes = 'x'.repeat(3 * 1024 * 1024);
  const r = F.open(JSON.stringify(big));
  assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.errors, ['too-big']); assert.strictEqual(r.kind, 'bridge');
  // a sweep of the same size is within the sweep limits and opens
  const sw = JSON.parse(fix('v2-v61-height-panels.sweep.json')); sw.notes = 'x'.repeat(3 * 1024 * 1024);
  assert.ok(!F.open(JSON.stringify(sw)).errors.includes('too-big'));
});

// theme and material files have their own small caps (WH-I8; Black Hat, TE-B-374 (c)), checked by what the file is
test('size limits: a theme or material file over its 64 KB cap is refused after parsing; the fixtures are far under it', () => {
  const L = F.LIMITS;
  assert.strictEqual(L.themeBytes, 64 * 1024); assert.strictEqual(L.materialBytes, 64 * 1024);
  for (const f of ['v1-test-graph-paper.theme.json', 'v1-balsa-course.material.json']) {
    assert.ok(fs.statSync(path.join(FIX, f)).size < 64 * 1024 / 20, f);   // rule 4i: real ones are tiny
    assert.ok(!F.open(fix(f)).errors.includes('too-big'), f);
    const big = JSON.parse(fix(f)); big.notes = 'x'.repeat(70 * 1024);
    const r = F.open(JSON.stringify(big));
    assert.deepStrictEqual(r.errors, ['too-big'], f); assert.strictEqual(r.ok, false);
    assert.strictEqual(r.kind, f.includes('theme') ? 'theme' : 'material');
  }
  // the same padding on a bridge (under 2 MB) and a sweep is fine: each kind keeps its own cap
  for (const f of ['v2-v61-course-sample-2d.bridge.json', 'v2-v61-height-panels.sweep.json']) { const d = JSON.parse(fix(f)); d.notes = 'x'.repeat(70 * 1024); assert.ok(!F.open(JSON.stringify(d)).errors.includes('too-big'), f); }
  // tests may pass smaller limits; a theme just over a 1 KB test cap is refused
  const t = fix('v1-test-graph-paper.theme.json');
  assert.deepStrictEqual(F.open(t, { limits: { themeBytes: t.length - 1 } }).errors, ['too-big']);
});

// #471 (Chaos Tester s13b): the per-kind caps count UTF-8 bytes, what the file is on disk, not characters
test('size limits: the theme and material caps count bytes, so accents and emoji can\'t stretch them (#471)', () => {
  assert.strictEqual(F.utf8Bytes('abc'), 3); assert.strictEqual(F.utf8Bytes('é'), 2); assert.strictEqual(F.utf8Bytes('€'), 3); assert.strictEqual(F.utf8Bytes('😀'), 4); assert.strictEqual(F.utf8Bytes('\ud800x'), 4);
  for (const t of ['', 'plain', 'é€😀 mixed \u0000', '\udc00\ud800']) assert.strictEqual(F.utf8Bytes(t), Buffer.byteLength(t, 'utf8'), JSON.stringify(t));
  const cap = F.LIMITS.themeBytes;
  for (const f of ['v1-test-graph-paper.theme.json', 'v1-balsa-course.material.json']) {
    const base = JSON.parse(fix(f)); base.notes = '';
    const room = cap - Buffer.byteLength(JSON.stringify(base), 'utf8');
    for (const ch of ['x', 'é', '€', '😀']) {
      const per = Buffer.byteLength(ch, 'utf8'), n = Math.floor(room / per), pad = room - n * per;
      const at = Object.assign({}, base, { notes: ch.repeat(n) + 'x'.repeat(pad) }), s = JSON.stringify(at);
      assert.strictEqual(Buffer.byteLength(s, 'utf8'), cap, f + ' ' + ch);
      assert.ok(!F.open(s).errors.includes('too-big'), f + ' ' + ch + ' at the cap opens');
      const over = JSON.stringify(Object.assign({}, at, { notes: at.notes + 'x' }));
      assert.deepStrictEqual(F.open(over).errors, ['too-big'], f + ' ' + ch + ' one byte over is refused');
    }
    // the issue's own case: 33,000 x 'é' (about 66 KB, 33 K characters)
    assert.deepStrictEqual(F.open(JSON.stringify(Object.assign({}, base, { notes: 'é'.repeat(33000) }))).errors, ['too-big'], f);
  }
  // the bridge cap counts bytes too, and a sweep keeps only the whole-file cap
  const br = JSON.parse(fix('v2-v61-course-sample-2d.bridge.json')); br.notes = '€'.repeat(700 * 1024);
  assert.deepStrictEqual(F.open(JSON.stringify(br)).errors, ['too-big']);
});

// any other name over the bridge cap (TE-B-343, White Hat's left-over on SEC-005): the file's head decides before it's read
test('size limits: a big file with any other name is read only if its head says sweep (or it is gzip); every saved sweep does', async () => {
  const e = s => new TextEncoder().encode(s);
  assert.strictEqual(F.PEEK_BYTES, 64 * 1024);
  // rule 4i: every sweep fixture, as the app writes it, passes the head check
  for (const f of fs.readdirSync(FIX).filter(f => f.endsWith('.sweep.json'))) assert.ok(F.headMayBeBig(fs.readFileSync(path.join(FIX, f)).subarray(0, F.PEEK_BYTES)), f);
  for (const n of F.KINDS.sweep.names) assert.ok(F.headMayBeBig(e('{ "format" : "' + n + '", "version": 2')), n);
  // a .tsweep is gzip: read it, the bytes door has its own caps
  const t = await F.toTsweep(F.open(fix('v2-v61-height-panels.sweep.json')).doc);
  assert.ok(F.headMayBeBig(t.bytes.subarray(0, 16)));
  // a bridge, anything else, or nothing: refused unread
  assert.ok(!F.headMayBeBig(e(fix('v2-v61-course-sample-2d.bridge.json'))));
  assert.ok(!F.headMayBeBig(e('x'.repeat(1000))) && !F.headMayBeBig(e('')) && !F.headMayBeBig(null));
  // the format name only counts as the format field, not as text somewhere else
  assert.ok(!F.headMayBeBig(e('{"format":"se310-truss-bridge","notes":"se310-truss-sweep"')));
});

// ---------- autoName (#256): the generated name a design got when it was made; never free text
test('autoName: a generated name is kept; free text or a wrong pattern is dropped with a warning', () => {
  const base = { format: 'se310-truss-bridge', version: 2, release: 'r', savedAt: '2026-10-30T00:00:00Z', name: 'My bridge', bridge: { name: 'My bridge', panels: 4 } };
  const good = F.open(JSON.stringify(Object.assign({}, base, { autoName: 'Maple Pratt k3f9', bridge: Object.assign({}, base.bridge, { autoName: 'Maple Pratt k3f9' }) })));
  assert.ok(good.ok); assert.strictEqual(good.doc.autoName, 'Maple Pratt k3f9'); assert.strictEqual(good.doc.bridge.autoName, 'Maple Pratt k3f9');
  assert.ok(!good.warnings.includes('bad-value:autoName'));
  for (const bad of ['Brian\'s bridge', 'maple pratt k3f9', 'Maple Pratt kaei', '<b>Maple</b> Pratt k3f9', 'Maple Pratt k3f9 extra', 42]) {
    const o = F.open(JSON.stringify(Object.assign({}, base, { autoName: bad, bridge: Object.assign({}, base.bridge, { autoName: bad }) })));
    assert.ok(o.ok, String(bad)); assert.ok(o.warnings.includes('bad-value:autoName'), String(bad));
    assert.ok(!('autoName' in o.doc) && !('autoName' in o.doc.bridge), `${bad} dropped`);
  }
  // files without it (every v1 and v2 fixture) open as before, with no autoName warning
  for (const f of fs.readdirSync(FIX).filter(f => f.endsWith('.json'))) { const o = F.open(fix(f)); assert.ok(!o.warnings.includes('bad-value:autoName'), f); }
});

// ---------- the saved file type (TE-B-256): .truss, and .bridge.json keeps opening
test('file types: a bridge is saved as .truss; the Open buttons offer .truss, the old .bridge.json, sweeps and plain JSON', () => {
  assert.strictEqual(F.KINDS.bridge.ext, '.truss');
  assert.deepStrictEqual(F.KINDS.bridge.also, ['.bridge.json']);
  const acc = F.ACCEPT.split(',');
  for (const e of ['.truss', '.bridge.json', '.sweep.json', '.tsweep', '.json', 'application/json']) assert.ok(acc.includes(e), e);
  assert.ok(!acc.includes('.material.json') && !acc.includes('.theme.json'), 'drafts are not offered yet');
  // the page's own picker says the same before any script runs
  const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.html'), 'utf8'), m = ui.match(/id="filePick" accept="([^"]+)"/);
  assert.ok(m); assert.deepStrictEqual(m[1].split(',').sort(), acc.slice().sort());
  // the file's name never decides what it is: open() reads only its text (detect() uses the 'format' field)
});

// ---------- #222: a bridge whose panels isn't a number used to half-load (syncArrays: 'Invalid array length').
// Acceptance check: text, negative, fractional, huge or missing panels is refused with the refused-file message, or clamped.
// Refused: anything that isn't a finite number (the app can't clamp it). Kept as it is: a number out of range or fractional
// (the app clamps it to 2..12 whole panels: -3 -> 2, 4.5 -> 5, 1e9 -> 12). Missing: v2 warns, v1 never wrote it so doesn't.
const p222 = (panels, version = 2) => {
  const d = JSON.parse(fix('v2-v61-course-sample-2d.bridge.json'));
  if (version === 1) { delete d.version; delete d.release; delete d.savedAt; }
  if (panels === undefined) delete d.bridge.panels; else d.bridge.panels = panels;
  return F.open(JSON.stringify(d));
};
test('#222: panels as text that is not a number is refused, never half-loaded', () => {
  for (const v of ['4); x', 'abc', '', ' ', '4 panels', 'NaN', 'Infinity']) for (const ver of [1, 2]) {
    const o = p222(v, ver);
    assert.strictEqual(o.ok, false, `${JSON.stringify(v)} v${ver}`); assert.deepStrictEqual(o.errors, ['bad-number:bridge.panels'], `${JSON.stringify(v)} v${ver}`);
  }
});
test('#222: panels as null, an array or an object is refused', () => {
  for (const v of [null, [4], [], ['4'], {}, { n: 4 }, true]) for (const ver of [1, 2]) {
    const o = p222(v, ver);
    assert.strictEqual(o.ok, false, `${JSON.stringify(v)} v${ver}`); assert.deepStrictEqual(o.errors, ['bad-number:bridge.panels'], `${JSON.stringify(v)} v${ver}`);
  }
});
test('#222: negative panels opens with the number kept (the app clamps it to 2)', () => {
  for (const v of [-3, 0, '-3']) { const o = p222(v); assert.ok(o.ok, String(v)); assert.deepStrictEqual(o.errors, []); assert.deepStrictEqual(o.warnings, []); assert.strictEqual(o.doc.bridge.panels, v); }
});
test('#222: fractional panels opens with the number kept (the app rounds it)', () => {
  for (const v of [4.5, 6.2, '4.5']) { const o = p222(v); assert.ok(o.ok, String(v)); assert.deepStrictEqual(o.errors, []); assert.deepStrictEqual(o.warnings, []); assert.strictEqual(o.doc.bridge.panels, v); }
});
test('#222: huge panels opens with the number kept (the app clamps it to 12)', () => {
  for (const v of [1e9, 1e308, '1e9']) { const o = p222(v); assert.ok(o.ok, String(v)); assert.deepStrictEqual(o.errors, []); assert.deepStrictEqual(o.warnings, []); assert.strictEqual(o.doc.bridge.panels, v); }
});
test('#222: missing panels opens; a v2 file warns missing:bridge.panels, a v1 file (which never wrote it) does not', () => {
  const v2 = p222(undefined, 2), v1 = p222(undefined, 1);
  assert.ok(v2.ok); assert.deepStrictEqual(v2.errors, []); assert.deepStrictEqual(v2.warnings, ['missing:bridge.panels']);
  assert.ok(v1.ok); assert.deepStrictEqual(v1.errors, []); assert.ok(!v1.warnings.includes('missing:bridge.panels'), v1.warnings.join());
});
test('#222: height and overall are unchanged (the app clamps any value, so they still only warn)', () => {
  for (const k of ['height', 'overall']) for (const v of ['4); x', '', null, {}]) {
    const d = JSON.parse(fix('v2-v61-course-sample-2d.bridge.json')); d.bridge[k] = v;
    const o = F.open(JSON.stringify(d)); assert.ok(o.ok, `${k} ${JSON.stringify(v)}`); assert.deepStrictEqual(o.warnings, ['bad-number:bridge.' + k]);
  }
});

// ---------- #222 sweep (RMA-39, TE-B-1150): a sweep file's embedded bridge, applied by 'Also load its bridge and sweep settings'.
// Measured on 690abf7: panels '4); x', 'abc' or {} half-loaded the page there ('Invalid array length'). The sweep's results stay
// usable, so the file still opens: the bad panels is a WARNING and open() leaves the key out, so the setup applies with the panels
// already on screen (as when it is missing). A finite number, even out of range or fractional, is kept: the app clamps it.
const s222 = (panels, fixture = 'v2-v61-height-panels.sweep.json') => {
  const d = JSON.parse(fix(fixture));
  if (panels === undefined) delete d.bridge.panels; else d.bridge.panels = panels;
  return { d, o: F.open(JSON.stringify(d)) };
};
test('#222 sweep: a bridge.panels that is not a finite number warns and is left out; the sweep still opens', () => {
  for (const fx of ['v2-v61-height-panels.sweep.json', 'v1-early.sweep.json']) for (const v of ['4); x', 'abc', '', ' ', 'NaN', 'Infinity', null, [4], [], {}, { n: 4 }, true]) {
    const { d, o } = s222(v, fx), at = `${JSON.stringify(v)} ${fx}`;
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.errors, [], at);
    assert.ok(o.warnings.includes('bad-number:bridge.panels'), at);
    assert.ok(!('panels' in o.doc.bridge), at);
    assert.strictEqual(o.doc.rows.length, d.rows.length, at);
    assert.strictEqual(o.doc.bridge.height, d.bridge.height, at);   // only that one key goes
  }
});
test('#222 sweep: a finite bridge.panels (negative, fractional, huge, a number as text) is kept with no warning', () => {
  for (const v of [-3, 0, 4.5, 1e9, '6', 4]) {
    const { o } = s222(v), at = JSON.stringify(v);
    assert.strictEqual(o.ok, true, at); assert.ok(!o.warnings.includes('bad-number:bridge.panels'), at); assert.strictEqual(o.doc.bridge.panels, v, at);
  }
});
test('#222 sweep: a missing bridge.panels opens as before, with no new warning', () => {
  const { o } = s222(undefined), base = F.open(fix('v2-v61-height-panels.sweep.json'));
  assert.strictEqual(o.ok, true); assert.ok(!('panels' in o.doc.bridge)); assert.deepStrictEqual(o.warnings, base.warnings);
});

// ---------- #222 tsweep (RMA-42, TE-B-1180): the same rule through the bytes door. openBytes() builds the sweep's bridge from the
// .tsweep header (explorer.bridge, or base) without check(). Measured on ddf96ee: a header bridge.panels of '4); x', 'abc' or {}
// half-loaded the page at 'Also load its bridge and sweep settings' ('Invalid array length'), as a .sweep.json did before RMA-39.
const t222 = async panels => {
  const d = F.open(fix('v2-v61-height-panels.sweep.json')).doc;
  if (panels === undefined) delete d.bridge.panels; else d.bridge.panels = panels;
  return { d, o: await F.openBytes((await F.toTsweep(d)).bytes) };
};
test('#222 tsweep: a header bridge.panels that is not a finite number warns and is left out; the sweep still opens', async () => {
  for (const v of ['4); x', 'abc', '', ' ', 'NaN', 'Infinity', null, [4], [], {}, { n: 4 }, true]) {
    const { d, o } = await t222(v), at = JSON.stringify(v);
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.errors, [], at);
    assert.deepStrictEqual(o.warnings, ['bad-number:bridge.panels'], at);
    assert.ok(!('panels' in o.doc.bridge), at);
    assert.strictEqual(o.doc.rows.length, d.rows.length, at);
    assert.strictEqual(o.doc.bridge.height, d.bridge.height, at);   // only that one key goes
    assert.deepStrictEqual(o.header.explorer.bridge.panels, v, at);   // the header itself stays as saved
  }
});
test('#222 tsweep: a finite header bridge.panels (negative, fractional, huge, a number as text) is kept with no warning', async () => {
  for (const v of [-3, 0, 4.5, 1e9, '6', 4]) {
    const { o } = await t222(v), at = JSON.stringify(v);
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.warnings, [], at); assert.strictEqual(o.doc.bridge.panels, v, at);
  }
});
test('#222 tsweep: a missing header bridge.panels opens as before, with no new warning', async () => {
  const { o } = await t222(undefined);
  assert.strictEqual(o.ok, true); assert.ok(!('panels' in o.doc.bridge)); assert.deepStrictEqual(o.warnings, []);
});
test('#222 tsweep: a header with no explorer.bridge falls back to base, and a bad base.panels is left out the same way', async () => {
  const t = await F.toTsweep(F.open(fix('v2-v61-height-panels.sweep.json')).doc);
  const raw = await ungz(t.bytes), txt = new TextDecoder().decode(raw), nl1 = txt.indexOf('\n'), nl2 = txt.indexOf('\n', nl1 + 1);
  const payload = raw.slice(new TextEncoder().encode(txt.slice(0, nl2 + 1)).length);
  const h = JSON.parse(txt.slice(nl1 + 1, nl2)); delete h.explorer.bridge; h.base.panels = 'abc';
  const hb = new TextEncoder().encode('TRUSS-EXPLORER-SWEEP 1\n' + JSON.stringify(h) + '\n'), all = new Uint8Array(hb.length + payload.length); all.set(hb); all.set(payload, hb.length);
  const o = await F.openBytes(await regz(all));
  assert.strictEqual(o.ok, true); assert.ok(o.warnings.includes('bad-number:bridge.panels'), String(o.warnings));
  assert.ok(!('panels' in o.doc.bridge)); assert.strictEqual(o.header.base.panels, 'abc');
});

// ---------- SEC-011 (RMA-41, TE-B-1179): a bridge or sweep file's free-text fields that the app shows (the file's name, its
// bridge's name, which becomes the design's name, and a sweep's message). Measured on 112c0bd: a number, true, {}, [] or any
// other object came out of open() as given, with no warning. A value there that is present and not text is
// now a WARNING 'not-text:<key>' (the file still opens) and open() leaves that one key out; text is untouched; null counts as absent.
const NOT_TEXT = [123, 0, true, {}, [], ['a'], { a: 1 }];
const TEXT_FIELDS = [['v2-v61-course-sample-2d.bridge.json', 'name'], ['v2-v61-course-sample-2d.bridge.json', 'bridge.name'], ['v1-no-version-field.bridge.json', 'bridge.name'],
  ['v2-v61-height-panels.sweep.json', 'name'], ['v2-v61-height-panels.sweep.json', 'message'], ['v2-v61-height-panels.sweep.json', 'bridge.name'], ['v1-early.sweep.json', 'bridge.name']];
const setAt = (d, key, v) => { const p = key.split('.'); (p.length === 2 ? d[p[0]] : d)[p[p.length - 1]] = v; };
const getAt = (d, key) => { const p = key.split('.'), o = p.length === 2 ? d[p[0]] : d; return o == null ? { has: false } : { has: p[p.length - 1] in o, v: o[p[p.length - 1]] }; };
test('SEC-011: a name or message that is not text warns not-text and is left out; the file still opens', () => {
  for (const [fx, key] of TEXT_FIELDS) for (const v of NOT_TEXT) {
    const d = JSON.parse(fix(fx)); setAt(d, key, v);
    const o = F.open(JSON.stringify(d)), at = `${fx} ${key} ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.errors, [], at);
    assert.ok(o.warnings.includes('not-text:' + key), at);
    assert.strictEqual(getAt(o.doc, key).has, false, at);
  }
});
test('SEC-011: only that one key goes; every other field of the file is as before', () => {
  for (const [fx, key] of TEXT_FIELDS) {
    const d = JSON.parse(fix(fx)); setAt(d, key, { a: 1 });
    const o = F.open(JSON.stringify(d)), base = F.open(fix(fx));
    const p = key.split('.'); delete (p.length === 2 ? base.doc[p[0]] : base.doc)[p[p.length - 1]];
    assert.deepStrictEqual(o.doc, base.doc, `${fx} ${key}`);
    assert.deepStrictEqual(o.warnings.filter(w => w !== 'not-text:' + key), base.warnings, `${fx} ${key}`);
  }
});
test('SEC-011: text (empty, long, a number as text) and null are kept as they are, with no not-text warning', () => {
  for (const [fx, key] of TEXT_FIELDS) for (const v of ['', ' ', 'My bridge', '123', 'x'.repeat(500), null]) {
    const d = JSON.parse(fix(fx)); setAt(d, key, v);
    const o = F.open(JSON.stringify(d)), at = `${fx} ${key} ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), at);
    assert.deepStrictEqual(getAt(o.doc, key), { has: true, v }, at);
  }
});
test('SEC-011: a bridge or sweep file the app saves today has every text field as text, so none of them warns', () => {
  for (const f of fs.readdirSync(FIX).filter(f => /\.(bridge|sweep)\.json$/.test(f)).concat([path.join('..', '..', 'Partner_test.bridge.json')])) {
    assert.ok(!F.open(fix(f)).warnings.some(w => w.startsWith('not-text:')), f);
  }
});

// ---------- SEC-011 tsweep (RMA-44, TE-B-1218): the same text rule through the bytes door. openBytes() builds the sweep from the
// .tsweep header without check(). Measured on 667989c: a header name, explorer.message or bridge.name (explorer.bridge, or base)
// that is a number, true, {}, [] or a value with no text form came out of openBytes() as given, with no warning.
const tsHead = async () => {
  const t = await F.toTsweep(F.open(fix('v2-v61-height-panels.sweep.json')).doc);
  const raw = await ungz(t.bytes), txt = new TextDecoder().decode(raw), nl1 = txt.indexOf('\n'), nl2 = txt.indexOf('\n', nl1 + 1);
  const payload = raw.slice(new TextEncoder().encode(txt.slice(0, nl2 + 1)).length);
  const build = async h => { const hb = new TextEncoder().encode(txt.slice(0, nl1 + 1) + JSON.stringify(h) + '\n'), a = new Uint8Array(hb.length + payload.length); a.set(hb); a.set(payload, hb.length); return F.openBytes(await regz(a)); };
  return { h: JSON.parse(txt.slice(nl1 + 1, nl2)), build };
};
// where each key lives in the header: [doc key, set it on a header copy, read it back from the header]
const TS_TEXT = [
  ['name', (h, v) => { h.name = v; }, h => h.name],
  ['message', (h, v) => { h.explorer.message = v; }, h => h.explorer.message],
  ['bridge.name', (h, v) => { h.explorer.bridge.name = v; }, h => h.explorer.bridge.name],
  ['bridge.name', (h, v) => { delete h.explorer.bridge; h.base.name = v; }, h => h.base.name],
];
const TS_NOT_TEXT = [123, 0, false, true, {}, [], ['a'], { a: 1 }, { toString: 1, valueOf: 1 }];
test('SEC-011 tsweep: a header name, message or bridge.name that is not text warns not-text and is left out; the sweep still opens', async () => {
  const { h, build } = await tsHead();
  for (const [key, set, get] of TS_TEXT) for (const v of TS_NOT_TEXT) {
    const hh = JSON.parse(JSON.stringify(h)); set(hh, v);
    const o = await build(hh), at = `${key} ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.errors, [], at);
    assert.ok(o.warnings.includes('not-text:' + key), at);
    if (key === 'name') assert.strictEqual(o.doc.name, 'sweep', at);   // the default a missing name already gets
    else assert.strictEqual(getAt(o.doc, key).has, false, at);
    assert.deepStrictEqual(get(o.header), F.cleanData(v), at);   // the header itself stays as saved, cleaned (no key named toString, SEC-021)
  }
});
test('SEC-011 tsweep: only that one key goes; the rows and every other field are as before', async () => {
  const { h, build } = await tsHead(), base = await build(h);
  for (const [key, set] of TS_TEXT.slice(0, 3)) {
    const hh = JSON.parse(JSON.stringify(h)); set(hh, { a: 1 });
    const o = await build(hh), want = JSON.parse(JSON.stringify(base.doc));
    if (key === 'name') want.name = 'sweep'; else { const p = key.split('.'); delete (p.length === 2 ? want[p[0]] : want)[p[p.length - 1]]; }
    assert.deepStrictEqual(JSON.parse(JSON.stringify(o.doc)), want, key);
    assert.deepStrictEqual(o.warnings.filter(w => w !== 'not-text:' + key && w !== 'changed-settings'), base.warnings, key);
  }
});
test('SEC-011 tsweep: text (empty, long, a number as text) and null keep today\'s result, with no not-text warning', async () => {
  const { h, build } = await tsHead();
  for (const [key, set] of TS_TEXT) for (const v of ['', ' ', 'My sweep', '123', 'x'.repeat(500), null]) {
    const hh = JSON.parse(JSON.stringify(h)); set(hh, v);
    const o = await build(hh), at = `${key} ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), at);
    const want = key === 'name' ? (v || 'sweep') : key === 'message' ? (v == null ? '' : v) : v;
    assert.deepStrictEqual(getAt(o.doc, key), { has: true, v: want }, at);
  }
});
test('SEC-011 tsweep: a .tsweep the app saves today has every text field as text, so none of them warns', async () => {
  for (const f of fs.readdirSync(FIX).filter(f => /\.sweep\.json$/.test(f))) {
    const o = await F.openBytes((await F.toTsweep(F.open(fix(f)).doc)).bytes);
    assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), f);
  }
});
test('SEC-011 tsweep: an old sweep whose summary analysis had no text form opens: cleanData leaves toString and valueOf out (SEC-021)', () => {
  const d = JSON.parse(fix('v1-early.sweep.json')), s = isObjT(d.sheet) ? d.sheet : (d.ctx.sheet = isObjT(d.ctx.sheet) ? d.ctx.sheet : {});
  s.analysis = { toString: 1, valueOf: 1 };
  let o; assert.doesNotThrow(() => { o = F.open(JSON.stringify(d)); });
  assert.strictEqual(o.ok, true); assert.deepStrictEqual((o.doc.sheet || o.doc.ctx.sheet).analysis, {});
  s.analysis = ['a']; assert.strictEqual(F.open(JSON.stringify(d)).ok, true);   // any value that has a text form opens as before
});
const isObjT = x => x != null && typeof x === 'object' && !Array.isArray(x);

// ---------- SEC-011 header fields (RMA-47, TE-B-1280, TE-B-1291): release, savedAt, model, bridgeCode (bridge and sweep) and a
// sweep's mode follow the same text rule, at both doors: a value that is present, not null and not text warns 'not-text:<key>'
// and becomes null in the returned doc (the value a file that never recorded it has). solver is a number in our own files, so
// it gets a type rule instead: text or a finite number passes; anything else warns 'bad-value:solver' and becomes null.
const HEAD_KEYS = { 'v2-v61-course-sample-2d.bridge.json': ['release', 'savedAt', 'model', 'bridgeCode'], 'v2-v61-height-panels.sweep.json': ['release', 'savedAt', 'model', 'bridgeCode', 'mode'] };
const HEAD_BAD = [{ a: 1 }, {}, ['a'], [], 123, 0, true, false];
test('RMA-47: a header field that is not text warns not-text only, becomes null, and nothing else changes', () => {
  for (const fx of Object.keys(HEAD_KEYS)) for (const key of HEAD_KEYS[fx]) for (const v of HEAD_BAD) {
    const d = JSON.parse(fix(fx)); d[key] = v;
    const o = F.open(JSON.stringify(d)), base = F.open(fix(fx)), at = `${fx} ${key} ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.errors, [], at);
    assert.ok(o.warnings.includes('not-text:' + key), at);
    assert.ok(!o.warnings.includes('missing:' + key), at + ': a present value is not-text only, not missing too');
    assert.strictEqual(o.doc[key], null, at);
    base.doc[key] = null;
    assert.deepStrictEqual(o.doc, base.doc, at);
    assert.deepStrictEqual(o.warnings.filter(w => w !== 'not-text:' + key), base.warnings, at);
  }
});
test('RMA-47: header text passes unchanged; null and absent give no not-text warning; missing:release/savedAt keep their meaning', () => {
  for (const fx of Object.keys(HEAD_KEYS)) for (const key of HEAD_KEYS[fx]) {
    for (const v of ['x', '35', 'v61 alpha', null]) {
      const d = JSON.parse(fix(fx)); d[key] = v;
      const o = F.open(JSON.stringify(d)), at = `${fx} ${key} ${JSON.stringify(v)}`;
      assert.strictEqual(o.ok, true, at); assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), at);
      assert.strictEqual(o.doc[key], v, at);
      if (key === 'release' || key === 'savedAt') assert.strictEqual(o.warnings.includes('missing:' + key), v == null, at);
    }
    const d = JSON.parse(fix(fx)); delete d[key];
    const o = F.open(JSON.stringify(d));
    assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), `${fx} ${key} absent`);
    if (key === 'release' || key === 'savedAt') assert.ok(o.warnings.includes('missing:' + key), `${fx} ${key} absent`);
    if (key === 'release' || key === 'savedAt') { const e = JSON.parse(fix(fx)); e[key] = ''; assert.ok(F.open(JSON.stringify(e)).warnings.includes('missing:' + key), `${fx} ${key} empty`); }
  }
});
test('RMA-47: a solver that is neither text nor a finite number warns bad-value:solver and becomes null; 35 and "35" pass', () => {
  for (const fx of Object.keys(HEAD_KEYS)) {
    for (const v of [{ a: 1 }, {}, ['a'], [], true, false]) {
      const d = JSON.parse(fix(fx)); d.solver = v;
      const o = F.open(JSON.stringify(d)), base = F.open(fix(fx)), at = `${fx} solver ${JSON.stringify(v)}`;
      assert.strictEqual(o.ok, true, at); assert.ok(o.warnings.includes('bad-value:solver'), at);
      assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), at);
      assert.strictEqual(o.doc.solver, null, at);
      base.doc.solver = null; assert.deepStrictEqual(o.doc, base.doc, at);
      assert.deepStrictEqual(o.warnings.filter(w => w !== 'bad-value:solver'), base.warnings, at);
    }
    for (const v of [35, '35', 0, null]) {
      const d = JSON.parse(fix(fx)); d.solver = v;
      const o = F.open(JSON.stringify(d)), at = `${fx} solver ${JSON.stringify(v)}`;
      assert.ok(!o.warnings.includes('bad-value:solver'), at); assert.strictEqual(o.doc.solver, v, at);
    }
    const d = JSON.parse(fix(fx)); delete d.solver;
    assert.ok(!F.open(JSON.stringify(d)).warnings.includes('bad-value:solver'), `${fx} solver absent`);
  }
});
test('RMA-47: every saved fixture (the five with solver 35 too) opens with no not-text or bad-value:solver warning, and save -> open gives the same doc', () => {
  const files = fs.readdirSync(FIX).filter(f => /\.(bridge|sweep)\.json$/.test(f)).concat([path.join('..', '..', 'Partner_test.bridge.json')]);
  const with35 = files.filter(f => JSON.parse(fix(f)).solver === 35);
  assert.ok(with35.length >= 5, 'the fixtures with solver 35: ' + with35);
  for (const f of files) {
    const o = F.open(fix(f));
    assert.ok(!o.warnings.some(w => w.startsWith('not-text:') || w === 'bad-value:solver'), f + ': ' + o.warnings);
    const again = F.open(JSON.stringify(o.doc));
    assert.deepStrictEqual(again.doc, o.doc, f + ': round trip');
  }
});
// the .tsweep door: where each header key lives in the header, as tsHead() above builds it
const TS_HEAD = ['release', 'savedAt', 'model', 'bridgeCode'].map(k => [k, (h, v) => { h[k] = v; }, h => h[k]]).concat([['mode', (h, v) => { h.explorer.mode = v; }, h => h.explorer.mode]]);
test('RMA-47 tsweep: a header field that is not text warns not-text, becomes null, and the header stays as saved', async () => {
  const { h, build } = await tsHead(), base = await build(h);
  for (const [key, set, get] of TS_HEAD) for (const v of HEAD_BAD) {
    const hh = JSON.parse(JSON.stringify(h)); set(hh, v);
    const o = await build(hh), at = `${key} ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.deepStrictEqual(o.errors, [], at);
    assert.ok(o.warnings.includes('not-text:' + key), at);
    assert.strictEqual(o.doc[key], null, at);
    assert.deepStrictEqual(get(o.header), v, at);
    const want = JSON.parse(JSON.stringify(base.doc)); want[key] = null;
    assert.deepStrictEqual(JSON.parse(JSON.stringify(o.doc)), want, at);
    assert.deepStrictEqual(o.warnings.filter(w => w !== 'not-text:' + key && w !== 'changed-settings'), base.warnings, at);
  }
  for (const [key, set] of TS_HEAD) for (const v of ['x', '35', null]) {
    const hh = JSON.parse(JSON.stringify(h)); set(hh, v);
    const o = await build(hh), at = `${key} ${JSON.stringify(v)}`;
    assert.ok(!o.warnings.some(w => w.startsWith('not-text:')), at); assert.strictEqual(o.doc[key], v, at);
  }
});
test('RMA-47 tsweep: solver gets the type rule; a good .tsweep keeps its fingerprint and opens with no new warning', async () => {
  const { h, build } = await tsHead(), base = await build(h);
  assert.strictEqual(h.solver, 35); assert.ok(!base.warnings.includes('changed-settings'), String(base.warnings));
  for (const v of [{ a: 1 }, {}, ['a'], [], true, false]) {
    const hh = JSON.parse(JSON.stringify(h)); hh.solver = v;
    const o = await build(hh), at = `solver ${JSON.stringify(v)}`;
    assert.strictEqual(o.ok, true, at); assert.ok(o.warnings.includes('bad-value:solver'), at);
    assert.strictEqual(o.doc.solver, null, at); assert.deepStrictEqual(o.header.solver, v, at);
  }
  for (const v of [35, '35']) {
    const hh = JSON.parse(JSON.stringify(h)); hh.solver = v;
    const o = await build(hh);
    assert.ok(!o.warnings.includes('bad-value:solver'), String(v)); assert.strictEqual(o.doc.solver, v);
  }
  for (const f of fs.readdirSync(FIX).filter(f => /\.sweep\.json$/.test(f))) {
    const o = await F.openBytes((await F.toTsweep(F.open(fix(f)).doc)).bytes);
    assert.ok(!o.warnings.some(w => w.startsWith('not-text:') || w === 'bad-value:solver' || w === 'changed-settings'), f + ': ' + o.warnings);
  }
});

// ---------- SEC-017, SEC-019 (TE-B-2029): the number fields inside a bridge are numbers once the file is open, at every door,
// and a sweep row holds plain values only. A normal file opens exactly as before.
const NUM_PATHS = Object.entries(F.BRIDGE_NUM).flatMap(([g, ks]) => ks.map(k => [g].concat(k.split('.'))));
const setIn = (b, p, v) => { let o = b; p.slice(0, -1).forEach(k => { o = o[k] = Object.assign({}, o[k]); }); o[p[p.length - 1]] = v; };
const getIn = (b, p) => p.reduce((o, k) => (o == null ? undefined : o[k]), b);
const numDoors = [
  ['bridge file', 'v2-v61-course-sample-3d.bridge.json', async d => F.open(JSON.stringify(d))],
  ['.sweep.json', 'v2-v61-height-panels.sweep.json', async d => F.open(JSON.stringify(d))],
  ['.tsweep', 'v2-v61-height-panels.sweep.json', async d => F.openBytes((await F.toTsweep(d)).bytes)],
];
test('SEC-017: each number field of mat, load, opts and d3 is a finite number or left out, at every door', async () => {
  for (const [door, fx, open] of numDoors) for (const p of NUM_PATHS) {
    const make = v => { const d = JSON.parse(fix(fx)); setIn(d.bridge, p, v); return d; };
    const code = 'bad-number:bridge.' + p.join('.');
    for (const [v, want] of [[1.5, 1.5], [0, 0], [-2, -2], ['1.5', 1.5], [' 3 ', 3]]) {
      const o = await open(make(v)), at = `${door} ${p.join('.')} ${JSON.stringify(v)}`;
      assert.strictEqual(o.ok, true, at); assert.ok(!o.warnings.includes(code), at); assert.strictEqual(getIn(o.doc.bridge, p), p.join('.') === 'load.g' ? 9.81 : want, at);   // g is always 9.81 (SEC-020)
    }
    for (const v of ['abc', '1.5 kg', '', ' ', 'Infinity', null, true, [], [4], {}, { n: 4 }]) {
      const o = await open(make(v)), at = `${door} ${p.join('.')} ${JSON.stringify(v)}`;
      assert.strictEqual(o.ok, true, at); assert.strictEqual(o.warnings.filter(w => w === code).length, 1, at);
      const want = JSON.parse(JSON.stringify((await open(make(1))).doc.bridge)); let q = want; p.slice(0, -1).forEach(k => { q = q[k]; }); delete q[p[p.length - 1]];
      assert.deepStrictEqual(JSON.parse(JSON.stringify(o.doc.bridge)), want, at + ': only that key goes');
    }
  }
});
test('SEC-017: a .tsweep header stays as saved, and every saved fixture opens with the same bridge and no new warning', async () => {
  const d = JSON.parse(fix('v2-v61-height-panels.sweep.json')); d.bridge.mat.E = 'abc';
  assert.strictEqual((await F.openBytes((await F.toTsweep(d)).bytes)).header.explorer.bridge.mat.E, 'abc');
  for (const f of fs.readdirSync(FIX).filter(f => /\.(bridge|sweep)\.json$/.test(f))) {
    const o = F.open(fix(f)), was = JSON.parse(fix(f)).bridge;
    assert.ok(!o.warnings.some(w => w.startsWith('bad-number:')), f + ': ' + o.warnings);
    ['mat', 'load', 'opts', 'd3'].forEach(g => assert.deepStrictEqual(o.doc.bridge[g], was[g], `${f} ${g}`));
  }
});
test('SEC-019: a list or an object in a sweep row is dropped; one in a field the tables need drops the row', async () => {
  const src = F.open(fix('v2-v61-height-panels.sweep.json')).doc;
  for (const v of [[], [4], ['x'], {}, { a: 1 }]) {
    for (const k of Object.keys(src.rows[0])) {
      const rows = JSON.parse(JSON.stringify(src.rows)); rows[0][k] = v;
      const out = F.cleanRows(rows), at = `${k} ${JSON.stringify(v)}`;
      if (F.ROW_NUM.includes(k)) assert.strictEqual(out.length, src.rows.length - 1, at);
      else { assert.strictEqual(out.length, src.rows.length, at); assert.ok(!(k in out[0]), at); }
    }
    const d = JSON.parse(JSON.stringify(src)); d.rows.forEach(r => { r.extra = v; });
    for (const o of [F.open(JSON.stringify(d)), await F.openBytes((await F.toTsweep(d)).bytes)]) {
      assert.strictEqual(o.ok, true); assert.strictEqual(o.rowsDropped, 0); assert.ok(o.doc.rows.every(r => !('extra' in r)));
    }
  }
  const plain = JSON.parse(JSON.stringify(src.rows)).map(r => Object.assign(r, { t: 'x', b: false, n: null }));
  assert.deepStrictEqual(F.cleanRows(JSON.parse(JSON.stringify(plain))), plain, 'plain values are untouched');
});

// SEC-017, second part (TE-B-2045): the parts of a bridge, and the sweep choices of a bridge or of a sweep's settings, are objects or left out
test('SEC-017: a part that is null, text, a number or a list is left out with its own warning, at every door', async () => {
  const sel = { panels: { 4: true }, patterns: { pratt: true }, verts: { all: true }, claw: { off: true }, brace: { off: true }, loadShape: { current: true }, stickGroups: { top: true }, brace3: { full: true }, choice: { 'a:b': true } };
  assert.deepStrictEqual(Object.keys(sel), [...F.SEL_PARTS]);
  const has = { doc: { kerf: 1 }, swSel: sel };
  for (const [door, fx, open] of numDoors) {
    const paths = F.BRIDGE_PARTS.map(k => ['bridge', k]).concat([['bridge', 'swSel']], F.SEL_PARTS.map(k => ['bridge', 'swSel', k]));
    if (door !== 'bridge file') paths.push(['settings', 'swSel'], ...F.SEL_PARTS.map(k => ['settings', 'swSel', k]));
    for (const p of paths) for (const v of [null, 'abc', 7, true, [], [1]]) {
      const make = put => { const d = JSON.parse(fix(fx)); Object.assign(d.bridge, JSON.parse(JSON.stringify(has))); if (d.settings) d.settings.swSel = JSON.parse(JSON.stringify(sel));
        const o = p.slice(0, -1).reduce((q, k) => q[k], d), k = p[p.length - 1]; if (put) o[k] = v; else delete o[k]; return d; };
      const at = `${door} ${p.join('.')} ${JSON.stringify(v)}`, o = await open(make(true)), want = await open(make(false));
      assert.strictEqual(o.ok, true, at);
      assert.deepStrictEqual(o.warnings.filter(w => !want.warnings.includes(w)), ['not-an-object:' + p.join('.')], at);
      assert.deepStrictEqual([o.doc.bridge, o.doc.settings], [want.doc.bridge, want.doc.settings], at + ': only that part goes');
    }
  }
});
test('SEC-017: a file that never had a part, and every saved fixture, gets no such warning; a .tsweep header stays as saved', async () => {
  for (const f of fs.readdirSync(FIX).filter(f => /\.(bridge|sweep)\.json$/.test(f))) {
    const o = F.open(fix(f)), was = JSON.parse(fix(f));
    assert.ok(!o.warnings.some(w => /^not-an-object:(bridge|settings)\./.test(w)), f + ': ' + o.warnings);
    if (was.settings) assert.deepStrictEqual(o.doc.settings.swSel, was.settings.swSel, f);
  }
  const d = JSON.parse(fix('v2-v61-height-panels.sweep.json')); d.bridge.mat = 'abc'; d.settings.swSel.panels = null;
  const h = (await F.openBytes((await F.toTsweep(d)).bytes)).header.explorer;
  assert.strictEqual(h.bridge.mat, 'abc'); assert.strictEqual(h.settings.swSel.panels, null);
});

// ---------- SEC-020, SEC-021 (TE-B-2046): a bridge's own numbers and pick lists, its loads and its gravity, at every door
const same = (a, b, at) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), at);
const NOT_NUM = ['abc', '1.5 kg', '', ' ', 'Infinity', null, true, [], [4], {}, { n: 4 }, { toString: 1, valueOf: 1 }];
test('SEC-021: each top-level number field of a bridge is a finite number or left out, at every door', async () => {
  for (const [door, fx, open] of numDoors) for (const k of F.BRIDGE_TOP_NUM) {
    const run = async v => { const d = JSON.parse(fix(fx)); d.bridge[k] = v; return open(d); }, code = 'bad-number:bridge.' + k;
    for (const [v, want] of [[1.5, 1.5], [0, 0], [-2, -2], ['1.5', 1.5]]) {
      const o = await run(v), at = `${door} ${k} ${JSON.stringify(v)}`; assert.ok(o.ok && !o.warnings.includes(code), at); assert.strictEqual(o.doc.bridge[k], want, at);
    }
    const want = (await run(1)).doc.bridge; delete want[k];
    for (const v of NOT_NUM) {
      const o = await run(v), at = `${door} ${k} ${JSON.stringify(v)}`; assert.strictEqual(o.ok, true, at);
      assert.strictEqual(o.warnings.filter(w => w === code).length, 1, at); same(o.doc.bridge, want, at + ': only that key goes');
    }
  }
});
test('SEC-021: each pick list of a bridge holds one of its choices or is left out, at every door', async () => {
  for (const [door, fx, open] of numDoors) for (const [k, all] of Object.entries(F.BRIDGE_CHOICE)) {
    const run = async v => { const d = JSON.parse(fix(fx)); d.bridge[k] = v; return open(d); }, code = 'bad-value:bridge.' + k;
    for (const v of all) { const o = await run(v), at = `${door} ${k} ${v}`; assert.ok(o.ok && !o.warnings.includes(code), at); assert.strictEqual(o.doc.bridge[k], v, at); }
    const want = (await run(all[0])).doc.bridge; delete want[k];
    for (const v of ['nope', '', 'toString', 7, null, true, [all[0]], {}, { toString: 1 }]) {
      const o = await run(v), at = `${door} ${k} ${JSON.stringify(v)}`; assert.strictEqual(o.ok, true, at);
      assert.strictEqual(o.warnings.filter(w => w === code).length, 1, at); same(o.doc.bridge, want, at + ': only that key goes');
    }
  }
});
test('SEC-021: the pick lists hold every choice Inputs offers, and every number and choice has a name for the note', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.html'), 'utf8'), files = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', '50-files.js'), 'utf8');
  let n = 0;
  for (const [k, all] of Object.entries(F.BRIDGE_CHOICE)) {
    const m = new RegExp(`<div class="seg" id="${k}">([\\s\\S]*?)</div>`).exec(ui); if (!m) { assert.ok(['approachDiag', 'diagMiddle'].includes(k), k); continue; }
    same([...m[1].matchAll(/data-v="(\w+)"/g)].map(x => x[1]), all.filter(v => v !== 'custom'), k); n++;
  }
  assert.strictEqual(n, 12);
  const words = name => new Function('return ' + new RegExp(`const ${name} = (\\{[\\s\\S]*?\\});`).exec(files)[1])();
  same(Object.keys(words('CHOICE_WORDS')).sort(), Object.keys(F.BRIDGE_CHOICE).sort());
  same(Object.keys(words('NUM_WORDS')).filter(k => !k.includes('.')).sort(), [...F.BRIDGE_TOP_NUM].sort());
});
test('SEC-020: gravity is 9.81 once a file is open; another number is named in the warnings', async () => {
  for (const [door, fx, open] of numDoors) for (const [v, warn, want] of [[9.81, null, 9.81], ['9.81', null, 9.81], [4.905, 'fixed-value:bridge.load.g', 9.81], [0, 'fixed-value:bridge.load.g', 9.81],
    [-9.81, 'fixed-value:bridge.load.g', 9.81], ['5', 'fixed-value:bridge.load.g', 9.81], ['abc', 'bad-number:bridge.load.g', undefined], [undefined, null, undefined]]) {
    const d = JSON.parse(fix(fx)); d.bridge.load.g = v; const o = await open(d), at = `${door} ${v}`;
    assert.strictEqual(o.ok, true, at); assert.strictEqual(o.doc.bridge.load.g, want, at);
    same(o.warnings.filter(w => /load\.g$/.test(w)), warn ? [warn] : [], at);
  }
});
test('SEC-020: a load without its numbers, or of no known type, is left out; a list with none left is null (the books)', async () => {
  const P = { type: 'point', x: 90, w: 1 }, R = { type: 'ramp', a: 60, b: 140, w: 2, dir: 'down' }, U = { a: 10, b: 20, w: 1 };
  const bad = [null, 7, 'x', [], [1], {}, { type: 'point', a: 1, b: 2, w: 1 }, { type: 'nope', a: 1, b: 2, w: 1 }, { type: 'toString', a: 1, b: 2, w: 1 }, { type: ['point'], x: 1, w: 1 }, { type: {}, a: 1, b: 2, w: 1 }]
    .concat(...[P, R, U].map(L => Object.keys(L).filter(k => typeof L[k] === 'number').flatMap(k => NOT_NUM.map(v => Object.assign({}, L, { [k]: v })))));
  const good = [P, R, U]; assert.strictEqual(F.cleanLoads(good), good, 'a good list is the same object');
  for (const [door, fx, open] of numDoors) {
    const run = async v => { const d = JSON.parse(fix(fx)); d.bridge.loads = v; const o = await open(d); assert.strictEqual(o.ok, true); return [o.doc.bridge.loads, o.warnings.includes('bad-value:bridge.loads')]; };
    same(await run(good), [good, false], door); same(await run(null), [null, false], door); same(await run([]), [null, false], door);
    same(await run([{ type: 'point', x: '90', w: '1' }]), [[P], false], door + ': text that is a number');
    for (const b of bad) { const at = `${door} ${JSON.stringify(b)}`; same(await run([P, b, R]), [[P, R], true], at); same(await run([b]), [null, true], at); }
    for (const v of ['abc', 7, true, {}, { length: 1 }]) same(await run(v), [null, true], `${door} ${JSON.stringify(v)}`);
  }
});
test('SEC-021: cleanData leaves out every key that reaches the prototype or that JavaScript calls by itself', () => {
  same(F.cleanData(JSON.parse('{"a":1,"toString":1,"valueOf":2,"toJSON":3,"constructor":4,"prototype":5,"__proto__":{"x":1},"b":{"toString":[1]}}')), { a: 1, b: {} });
});
test('SEC-020, SEC-021: every saved fixture opens with the bridge it had and none of these warnings', () => {
  for (const f of fs.readdirSync(FIX).filter(f => /\.(bridge|sweep)\.json$/.test(f))) {
    const o = F.open(fix(f)), was = JSON.parse(fix(f)).bridge;
    assert.ok(!o.warnings.some(w => /^(bad-number|bad-value|fixed-value):bridge\./.test(w)), f + ': ' + o.warnings);
    for (const k of [...F.BRIDGE_TOP_NUM, ...Object.keys(F.BRIDGE_CHOICE), 'loads', 'load']) if (was && k in was) same(o.doc.bridge[k], was[k], `${f} ${k}`);
  }
});
