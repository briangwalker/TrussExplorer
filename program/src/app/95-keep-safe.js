// ---------- keeping work safe across reloads and new versions
// 1. the current sweep results are saved in this browser and brought back on load
function queueSweepSave() {
  clearTimeout(queueSweepSave.t);
  queueSweepSave.t = setTimeout(() => {
    try { if (!SweepState.rows().length || sweepBusy) return; } catch (e) { return; }
    if (queueSweepSave.ref === SweepState.rows() && queueSweepSave.len === SweepState.rows().length) return;
    queueSweepSave.ref = SweepState.rows(); queueSweepSave.len = SweepState.rows().length;
    idbPut('cur', { ver: APP_VER, when: new Date().toISOString(), msg: $('sweepMsg').textContent, rows: SweepState.rows(), top: SweepState.top(), ctx: SweepState.ctx(), sig: sigStore(lastSig), mode: SweepState.mode() }).catch(() => {});
  }, 800);
}
(async () => {
  let v = null, ck = null;
  try { v = await idbGet('cur'); } catch (e) { v = null; }
  const kept = v && !SweepState.rows().length ? keptSweep(v) : null;
  if (kept && kept.rows.length) {
    const n = SweepState.set(kept.rows, { top: kept.top, ctx: v.ctx || SweepState.ctx(), mode: v.mode === 'pilot' ? 'sweep' : (v.mode || 'sweep') }); lastSig = sigNow(v.sig);
    queueSweepSave.ref = SweepState.rows(); queueSweepSave.len = SweepState.rows().length;
    const old = v.ver !== APP_VER;
    $('sweepMsg').innerHTML = `<b>Restored</b> the sweep from ${new Date(v.when).toLocaleString()}${old ? ` (made with an older version of the Explorer${v.ver ? ` (v${v.ver})` : ''}; the solver may have changed since, so <button type="button" class="btn ghost sm" id="rerunOld">re-run it</button> to be sure)` : ''}. ` + escH(savedMsg(v.msg, n, v.mode));
    if ($('rerunOld')) $('rerunOld').addEventListener('click', () => $('runSweep').click());
    renderSweep(); drawTrackers(); paintBigMode(); checkStale();
  } else if (!SweepState.rows().length) starterSweep();
  if (kept && kept.left) toast(kept.left, true);   // after the starter sweep's own toast
  // 2. a large search that was interrupted can carry on where it stopped
  try { ck = await idbGet('ckpt'); } catch (e) { ck = null; }
  ckNow = resumable(ck); paintResume();
})();
// The offer to resume a stopped large search (UI-S9, #1067, BPD-97). #ckBox holds the whole sentence, 'Resume it' and 'Discard': in the window layout
// at the top of Sweep settings, in the v61 layout at the top of the sweep section. #ckKey is the Sweep bar's own short key (shell.js puts it there).
// k, n and when come from the browser's storage and may be anything: only numbers make an offer, and every value goes in as text, never as HTML.
const ckKeys = document.createElement('div'); ckKeys.className = 'btns'; ckKeys.style.marginTop = '8px';   // these two are in the page only while the offer is
ckKeys.innerHTML = '<button type="button" class="btn acc sm" data-level="main" id="ckResume">Resume it</button><button type="button" class="btn ghost sm" data-level="quiet" id="ckDrop">Discard</button>';
let ckNow = null, ckHeld = false, ckBig = false;   // the saved search on offer; its run was started by one of its keys; a pilot or a full search is running
function resumable(c) { return c && typeof c === 'object' && Number.isFinite(c.k) && Number.isFinite(c.n) && c.k >= 0 && c.k < c.n ? c : null; }
function paintResume() {
  const on = !!ckNow && !sweepBusy && !big.running;   // while any sweep runs the offer steps aside (UI-S9)
  if (on) {
    const k = ckNow.k, n = ckNow.n, pc = Math.floor(100 * k / n), t = typeof ckNow.when === 'string' || typeof ckNow.when === 'number' ? new Date(ckNow.when) : null;
    const of = `${k.toLocaleString()} of ${n.toLocaleString()} designs`, words = pc >= 1 ? `Resume ${pc} %` : 'Resume', b = $('ckKey');
    $('ckMsg').textContent = `A large search stopped at ${of}${t && !isNaN(t) ? ` (${t.toLocaleString()})` : ''}.`;
    b.textContent = words; b.title = `${words}, ${of} done`; b.setAttribute('aria-label', b.title);
  }
  if (!on) ckKeys.remove(); else if (!ckKeys.isConnected) $('ckBox').append(ckKeys);
  $('ckKey').hidden = $('ckBox').hidden = !on;
}
// it can't carry on: the reason takes the sentence's place, where it can be seen, and is read out; the focus stays on the key that was pressed
function resumeRefused(why) {
  $('ckMsg').textContent = why; bigSay(why);
  if (window.__shell && window.__shell.showResume) window.__shell.showResume(); else $('ckMsg').scrollIntoView({ block: 'nearest' });
}
function resumeSearch() {
  const ck = ckNow; if (!ck || big.running || sweepBusy) return;
  if (sweepSig() !== sigNow(ck.sig) || sweepDims().total !== ck.total) { resumeRefused('The inputs or sweep ranges have changed since that search, so resuming would mix two different searches. Set them back, or start a new search.'); return; }
  // SEC-020: saved before designs in which no stick carries a load had no result, so its counts can't be carried on
  if ([].concat(ck.top || [], ck.sample || []).some(r => r && !r.noResult && !Number.isFinite(r.capKg))) { resumeRefused('That search gave a pass or a fail to designs in which no stick carries a load, so it can\'t carry on. Start a new search.'); return; }
  if (!ck.wv && ck.total > WALK_SPLIT_MAX && typeof ck.m === 'number') toast(`That search started before v59. For spaces past 137 billion designs its sampler favoured some designs and repeated others, so it carries on the same way. For a fair sample, start a new search.`, true);
  else if (ck.ver !== APP_VER) toast('That search was started in an older version; the rest will use the new solver.');
  $('s-sweep') && ($('s-sweep').open = true);
  const had = [$('ckKey'), $('ckResume')].includes(document.activeElement);
  runFull(ck);
  if (had && big.running) { ckHeld = true; holdFocus($('sweepCount')); }   // as Run sweep does: the count line holds the focus until the run ends (UI-K2)
  paintResume();
}
[$('ckKey'), ckKeys.firstChild].forEach(e => e.addEventListener('click', resumeSearch));
ckKeys.lastChild.addEventListener('click', () => {
  idbPut('ckpt', null).catch(() => {}); ckNow = null; paintResume(); bigSay('Discarded.');
  const m = $('sweepMore'); if (m && m.getClientRects().length) m.focus({ preventScroll: true }); else holdFocus($('sweepCount'));
});
// Run sweep is switched off while anything runs. After a pilot or a full search the saved place is read again: that run may have finished it,
// cancelled it or saved another one
new MutationObserver(async () => {
  if (sweepBusy || big.running) { ckBig = ckBig || big.running; paintResume(); return; }
  if (ckHeld) { ckHeld = false; focusBack($('sweepCount'), $('runSweep')); }
  if (ckBig) { ckBig = false; let c = null; try { c = await idbGet('ckpt'); } catch (e) { c = null; } ckNow = resumable(c); }
  paintResume();
}).observe($('runSweep'), { attributes: true, attributeFilter: ['disabled'] });
// a starter sweep, so the charts have something to show before anyone runs one. A first visit gets a ready-made set of ranges (about 51,000 designs).
function starterSweep() {
  if (FIRST_VISIT) {
    const set = (id, v) => { const el = $(id); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
    set('swH0', 10); set('swH1', 100); set('swHs', 1.25);
    set('swD0', -30); set('swD1', 30); set('swDs', 10);
    set('swO0', 5); set('swO1', 45); set('swOs', 10);
    ['swOnD'].forEach(id => { const c = $(id); if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } });
    const vo = $('swVaryOv'); if (vo && !vo.checked) { vo.checked = true; vo.dispatchEvent(new Event('change', { bubbles: true })); }
    S.swOn.H = true; S.swOn.N = true; S.swOn.P = true; save(); paintSwBlocks(); updateSweepCount();
  }
  if (sweepProblems().length) return;
  const n = sweepDims().total;
  if (!n || n > 60000) { $('sweepMsg').textContent = `No sweep has been run yet. Your ranges hold ${n.toLocaleString()} designs: press Run sweep${n > 60000 ? ' (or Large search)' : ''} to fill the charts.`; return; }
  $('sweepMsg').textContent = `Building a starter sweep (${n.toLocaleString()} designs) so the charts have something to show…`;
  toast(`Building a starter sweep of ${n.toLocaleString()} designs in the background…`);
  setTimeout(() => { if (!sweepBusy && !big.running && !SweepState.rows().length) { $('runSweep').click(); ranBySelf(); } }, 1200);
}
// SEC-011 (BPD-34): a design name that isn't plain text no longer stops the page. plainText never throws: a string goes
// through as it is, null/undefined give '', anything else is String()-ed, and '' if even that fails.
function plainText(s) { if (typeof s === 'string') return s; if (s == null) return ''; try { return String(s); } catch (e) { return ''; } }
function escH(s) { return plainText(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
// 3. ask before leaving while something is running
window.addEventListener('beforeunload', ev => { if (sweepBusy || big.running) { ev.preventDefault(); ev.returnValue = ''; } });
// 4. earlier bridges: a copy is kept before every reset, preset or file load, and every few minutes while you work
const BKEY = 'se310-truss-backups';
// an entry the page can't show (its name, reason or time isn't text, or it has no bridge) is skipped, not thrown on, so a
// browser that already holds one works again on its next load; the next backup writes the list back without it (SEC-011)
function showableBackup(q) {
  return !!q && typeof q === 'object' && typeof q.name === 'string' && typeof q.why === 'string' && typeof q.when === 'string'
  && !!q.bridge && typeof q.bridge === 'object' && !Array.isArray(q.bridge) && (q.sum == null || typeof q.sum === 'object');
}
function readBackups() { try { const l = cleanData(JSON.parse(localStorage.getItem(BKEY) || '[]')); return Array.isArray(l) ? l.filter(showableBackup) : []; } catch (e) { return []; } }
function snapBridge() { const b = textNames(bridgeState()); b.swSel = JSON.parse(JSON.stringify(SW)); b.swVals = {}; SW_IDS.forEach(id => { b.swVals[id] = $(id).value; }); return b; }
function backupBridge(why, force) {
  const b = snapBridge(), str = JSON.stringify(b), list = readBackups();
  if (list.length && JSON.stringify(list[0].bridge) === str) { if (force) { list[0].why = why; try { localStorage.setItem(BKEY, JSON.stringify(list)); } catch (e) {} paintBackups(); renderHistory(); } return; }
  let sum = {}; try { sum = bridgeSummary(); } catch (e) {}
  list.unshift({ when: new Date().toISOString(), why: plainText(why), name: plainText(S.name) || 'Design', sum, bridge: b });   // only text is ever written (SEC-011)
  while (list.length > 40) list.pop();
  try { localStorage.setItem(BKEY, JSON.stringify(list)); } catch (e) { list.pop(); try { localStorage.setItem(BKEY, JSON.stringify(list)); } catch (e2) {} }
  paintBackups(); try { renderHistory(); } catch (e) {}
}
// BPD-40 (TE-B-1308): each entry is picked by its backup's time ('when'), not its place in the list, so a backup written
// while the list is open (a file load, the timers, another tab) can't make it load a different bridge from the one shown;
// a repaint keeps the person's choice if that entry is still there
function paintBackups() {
  const sel = $('backupSel'); if (!sel) return;
  const list = readBackups(), keep = sel.value;
  sel.innerHTML = `<option value="">${list.length ? 'choose…' : 'none yet'}</option>` + list.map(q => {
    const t = new Date(q.when), s = q.sum || {};
    return `<option value="${escH(q.when)}">${t.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${escH(q.name)}${s.wood ? ` · ${Math.round(s.wood)} mm${s.passes ? ' · passes' : ''}` : ''} (${escH(q.why)})</option>`;
  }).join('');
  if (keep && list.some(q => q.when === keep)) sel.value = keep;
}
// a bridge's name and generated name that aren't text are left out before it's applied, so S.name is always text (SEC-011)
function textNames(b) {
  if (!b || typeof b !== 'object' || ['name', 'autoName'].every(k => b[k] == null || typeof b[k] === 'string')) return b;
  const o = Object.assign({}, b); ['name', 'autoName'].forEach(k => { if (o[k] != null && typeof o[k] !== 'string') delete o[k]; }); return o;
}
{
  const ab = applyBridge;
  applyBridge = function (b, why) { backupBridge(why || 'before loading another bridge'); return ab(textNames(b)); };
}
$('backupSel').addEventListener('change', () => {
  const w = $('backupSel').value; if (!w) return;
  const q = readBackups().find(x => x.when === w);
  if (!q) { paintBackups(); $('backupSel').value = ''; toast('That earlier bridge is no longer in the list.'); return; }
  applyBridge(q.bridge, 'before going back to an earlier bridge');
  $('backupSel').value = ''; closeDock(); $('dockBtn').focus();   // as after a preset pick (RMA-54, #665)
  toast(`Back to the bridge from ${new Date(q.when).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`);
});
window.addEventListener('storage', ev => { if (ev.key === BKEY || ev.key == null) paintBackups(); });   // another tab wrote the list (BPD-40)
setTimeout(() => backupBridge('when the page opened'), 600);   // after the first solve, so the copy has its results
setInterval(() => { if (!document.hidden) backupBridge('saved automatically'); }, 180000);

update();
drawTrackers();
// ---------- result tables: grey out what does not change, so the differences stand out
// a column with one value in every row is greyed (header marked "="), or hidden with the "Hide same columns" switch;
// in the other columns, a value repeating the row above is faded
S.hideSame = !!S.hideSame;
function markSame(tb) {
  if (!tb || tb._marking) return; tb._marking = true;
  try {
    const rows = [...tb.querySelectorAll('tbody tr')].filter(r => r.cells.length > 1);
    tb.querySelectorAll('.samecol, .dit').forEach(c => c.classList.remove('samecol', 'dit'));
    const head = tb.tHead && tb.tHead.rows.length ? tb.tHead.rows[tb.tHead.rows.length - 1] : null;
    let nSame = 0;
    if (rows.length > 1) {
      const nc = Math.max(...rows.map(r => r.cells.length));
      for (let c = 0; c < nc; c++) {
        const cells = rows.map(r => r.cells[c]);
        if (cells.some(x => !x || x.colSpan > 1 || x.querySelector('button, input, select'))) continue;
        const txt = cells.map(x => x.textContent.trim());
        if (txt.every(t => t === txt[0])) {
          nSame++;
          cells.forEach(x => x.classList.add('samecol'));
          if (head && head.cells[c]) { head.cells[c].classList.add('samecol'); head.cells[c].title = `Same in every row: ${txt[0]}`; }
        } else for (let k = 1; k < txt.length; k++) if (txt[k] === txt[k - 1] && txt[k] !== '') cells[k].classList.add('dit');
      }
    }
    tb.dataset.same = nSame;
  } finally { setTimeout(() => { tb._marking = false; }, 0); }
}
['sweepTbl', 'frontTbl', 'histTbl', 'curveTbl'].forEach(id => {
  const tb = $(id); if (!tb) return;
  new MutationObserver(() => { if (!tb._marking) markSame(tb); }).observe(tb, { childList: true, subtree: true });
  markSame(tb);
});
function paintSame() {
  document.body.classList.toggle('hidesame', S.hideSame);
  document.querySelectorAll('.sametgl').forEach(b => { b.textContent = S.hideSame ? 'Show same columns' : 'Hide same columns'; b.setAttribute('aria-pressed', String(S.hideSame)); b.title = S.hideSame ? 'Show the columns that have the same value in every row (greyed, marked =)' : 'Hide the columns that have the same value in every row, so only what differs is left'; });
}
[['sweepBtns', 'sameTgl2'], [null, 'sameTgl']].forEach(([host, id]) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm sametgl'; b.id = id;
  if (host) $(host).appendChild(b); else $('toggleData').after(b);
  b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); S.hideSame = !S.hideSame; paintSame(); save(); });
});
paintSame();
