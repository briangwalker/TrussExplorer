// ===== Words on screen, in one place (TrussStrings; TE-B-364, the Architecture Lead's pick on TE-B-387) =====
// A frozen object of PLAIN TEXT (never HTML: whatever uses it escapes it or sets it as text), keyed 'step.piece.name'.
// Marketing hands wording as key = text lines; a piece asks for its words with t(key), which throws on a key that isn't here
// (a programmer error, CODE-N3), so a typo can't put a blank on screen. New steps put their words here, not in literals.
(function (root) {
'use strict';

const TEXT = Object.freeze({
  // sheets and dialogs (src/sheets.js; UI-W22, UI-W23)
  'sheets.close.label': 'Close',
  'sheets.close.title': 'Close (Esc)',
  // toasts (UI-W10)
  'toast.button.undo': 'Undo',
  'toast.key.undo': 'Ctrl+Z',        // shown beside Undo, and the key works while the toast is up (QA TE-B-502)
  'toast.key.undoMac': '⌘Z',
  'sweepsheet.pop.name': 'Sweep data sheet and re-check',   // the count line's ▾ and its pop-up (UI-W6)
  'sweepsheet.recheck.running': 'A sweep is running. Re-check when it is done.',   // Re-check results, pressed in mid-run (BPD-73)
  'files.sweep.running': 'A sweep is running, so that sweep file wasn\'t opened. Open it again when the sweep is done.',   // a sweep file picked in mid-run (BPD-77)
  // the sweep bar (src/sweepbar.js; UI-A2, UI-S5, UI-S9): one line per state; {n}, {total}, {eta} are filled in by TrussSweepBar; plain text only
  'sweepbar.state.idle': 'Run a sweep to list the best designs here.',
  'sweepbar.state.pilotRunning': 'Pilot: {n} of {total} designs…',
  'sweepbar.state.fullRunning': 'Full search: {n} of {total} designs · {eta} left · progress saved, so a reload can resume',
  'sweepbar.state.pilotDone': 'Low-fidelity pilot: these charts show only {n} random designs. Check the audit in the Sweep section, then run the full search.',
  'sweepbar.state.done': '{n} designs tested.',
  'sweepbar.state.outOfDate': 'Inputs changed since the last sweep, so the results and charts below are out of date.',
  'sweepbar.state.resumable': 'A full search stopped at {n} of {total} designs. Resume it, or discard it.',
  // the table piece and the Members tab (pieces.js, membersview.js; the Drawing window's old table in app/30-drawing.js
  // still says the unstable line itself until #453 takes that table out)
  'pieces.table.empty': 'Nothing to show.',
  'members.table.unstable': 'No results: the truss is unstable.',
  // callouts (src/callouts.js; UI-A13): the three result words on the drawing. {name} is filled in by TrussCallouts.fill; plain text only.
  'callout.determinacy.ok': '{mr} vs {jn} · m + r vs {dim}j · {det}',
  'callout.determinacy.indet': '{mr} vs {jn} · m + r vs {dim}j · indeterminate: assumes tight joints',
  'callout.determinacy.bad': '{mr} vs {jn} · m + r vs {dim}j · {det}',
  'callout.determinacy.missing': 'Determinacy: not available',
  'callout.delta.ok': 'δ {d} mm ≤ {limit} mm',
  'callout.delta.bad': 'δ {d} mm is over the {limit} mm limit',
  'callout.delta.missing': 'δ: not available',
  'callout.fits.ok': 'Fits the envelope and both desks',
  'callout.fits.envelope': '{reason}',
  'callout.fits.desk': 'Each end reaches only {ov} mm onto the desks; the edge check needs at least {min} mm, or a slightly off-centre bridge could slip into the gap. Add desk panels or lengthen the bridge.',
  'callout.fits.missing': 'Fit: not available',
  'callout.all.unstable': 'No results: the truss is unstable.',
  // the Analysis chart's data states (app/70-charts.js; UI-A14, UI-S5; UIE-11): spec wording for now, Marketing's later (TE-B-481). {what} is filled in by the chart; plain text only.
  'chart.state.noSweep': 'No sweep yet: this dot is your bridge. Press Run sweep in the sweep bar at the bottom left to fill this chart with designs to compare.',
  'chart.state.noSweep3d': 'No sweep yet. Press Run sweep in the sweep bar at the bottom left to fill this 3D chart with designs to compare.',
  'chart.state.yourBridge': 'your bridge',
  'chart.state.quickLook': 'Quick look: this chart shows only {n} random designs from the low-fidelity pilot, not your whole ranges. Check them, then run the full search.',
  'chart.state.goFull': 'Run the full search…',
  'chart.state.sweeping': 'Sweeping: {done} of {total} designs so far…',
  'chart.state.sweepingSay': 'Sweeping: the chart fills in as designs finish.',
  'chart.state.goRun': 'Go to Run sweep',
  'chart.state.stale': 'Out of date: {what} changed since the last sweep, so these faded dots show the old results.',
  'chart.state.and': ' and ',
  'chart.state.whatInputs': 'your inputs',
  'chart.state.whatMore': 'more',
  'chart.state.whatBridge': 'the bridge',
  'chart.state.whatAnalysis': 'the analysis (2D or 3D)',
  'chart.state.whatD3': 'the 3D settings',
  'chart.state.whatPattern': 'the pattern',
  'chart.state.whatVerticals': 'the verticals',
  'chart.state.whatMaterial': 'the material',
  'chart.state.whatLoad': 'the load',
  'chart.state.whatOptions': 'the options',
  'chart.state.whatFs': 'the factor of safety',
  'chart.state.whatDeflLimit': 'the deflection limit',
  'chart.state.whatMinOverlap': 'the minimum overlap',
  'chart.state.whatWidth': 'the bridge width',
  'chart.state.whatCrossTies': 'the deck cross-ties',
  'chart.state.whatSideTrusses': 'the side trusses',
  'chart.state.whatRanges': 'the sweep ranges',
  'chart.state.whatFocus': 'the focus',
  'chart.state.whatHeight': 'the height',
  'chart.state.whatPanels': 'the panels',
  'chart.state.whatLength': 'the length',
  'chart.state.whatTaper': 'the taper',
  'chart.state.whatCurve': 'the bottom curve',
  'chart.state.whatOverlap': 'the overlap',
  'chart.state.whatBookLen': 'the book length',
  'chart.state.whatMembers': 'the members',
  'chart.state.whatTop': 'the top chord',
  'chart.state.whatBotEnd': 'the bottom end height',
  'chart.state.whatSides': 'the sides',
  'chart.state.whatSupports': 'the supports',
  // the full-screen Inputs page's short row labels (app/20-inputs.js; UI-S3, the UI Designer's rule on #748, TE-B-1905): the window
  // label's first words, its letter symbol kept, no unit, no ellipsis. Keyed by the input's id; the full window label stays the
  // tooltip and the accessible name. Only rows whose window label doesn't fit on a card line have one. Plain text only.
  'inputs.page.height': 'h · height',
  'inputs.page.topEnd': 'Δh · top ends',
  'inputs.page.botEnd': 'Δp · bottom ends',
  'inputs.page.supportOffset': 'Support from edge',
  'inputs.page.braceDepth': 'Brace depth',
  'inputs.page.bookContact': 'On a curved top',
  'inputs.page.loadList': 'Deck loads',
  'inputs.page.panels': 'Panels',
  'inputs.page.overlap': 'Overlap',
  'inputs.page.minOverlap': 'Min. overlap',
  // the small view of another screen (src/shell.js; UI-W7's title rule, UI-H7, UI-H8; UIE-25): it is named by what it shows, never 'PIP'.
  // {what} is one of the names, filled in by the shell. Plain text only.
  'pip.name.any': 'The small view',
  'pip.name.truss': 'Your bridge 2D',
  'pip.name.truss3': 'Your bridge 3D',
  'pip.name.trade': 'Trade-off chart',
  'pip.name.curve': 'Required wood',
  'pip.name.inputs': 'Inputs',
  'pip.said.inputs': 'The Inputs page, drawn small',
  'pip.tab.show': 'Show {what}',
  'pip.tab.peek': 'Show {what} (hover to peek)',
  'pip.tab.fold': 'Fold {what} to its tab',
  'pip.picker.label': 'What the small view shows',
  'pip.swap.label': '{what}: swap with the main view',
  'pip.grip.title': 'Drag to move the small view · double-click: back to its corner',
  'pip.picker.inside': 'Not in the small view',
  // the restless bridge (app/97-restless.js, shell.js; UI-M2, UI-M4, UI-M6; BPD-62): the spec's words where it has them, Marketing's later.
  // note = the handwritten note; said = the same news for a screen reader, {v} = the new value. Plain text only.
  'restless.menu.switch': 'Restless bridge',
  'restless.badge.on': 'Restless bridge',
  'restless.badge.mine': 'That’s my bridge ✓',
  'restless.badge.loaded': '✓ LOADED',
  'restless.note.heightUp': 'ooh, taller!',
  'restless.note.heightDown': 'a bit lower…',
  'restless.note.panelsUp': 'one more panel!',
  'restless.note.panelsDown': 'one panel fewer',
  'restless.note.topShapeUp': 'ooh, an arch!',
  'restless.note.topShapeDown': 'flat on top again',
  'restless.note.bottomUp': 'ooh, it sags!',
  'restless.note.bottomDown': 'flat underneath again',
  'restless.said.stop': 'To stop this, press That’s my bridge.',
  'restless.said.height': 'The restless bridge changed the height to {v} mm.',
  'restless.said.panels': 'The restless bridge changed the panels to {v}.',
  'restless.said.topShape': 'The restless bridge changed the top chord to {v}.',
  'restless.said.bottom': 'The restless bridge changed the bottom chord to {v}.',
  // the Truss <-> Analysis transition's switch in ☰ > View and display (shell.js; UI-M6; UIE-27)
  'scene.menu.switch': 'Scene transitions',
  // why a swept range runs other values than it asks for (app/20-inputs.js, the ⓘ beside the range pop-up's asked → run line; UI-I5,
  // #131). {n} = how many values, {at} = the limit with its unit, {to} = the far end asked for. Plain text only.
  'inputs.run.info': 'Why the sweep runs other values than asked',
  'inputs.run.below': '{n} below {at}: not run',
  'inputs.run.above': '{n} past {at}: not run',
  'inputs.run.zero': '{n} at 0 or below: not run',
  'inputs.run.whole': '{n} not whole: rounds to a number already in the sweep',
  'inputs.run.same': '{n} too close together: the same value once rounded',
  'inputs.run.cap': '{n} not run: one range runs at most {at} values',
  'inputs.run.movedBelow': '{n} below {at}: run as {at}',
  'inputs.run.movedAbove': '{n} past {at}: run as {at}',
  'inputs.run.movedWhole': '{n} not whole: run rounded to a whole number',
  'inputs.run.repeats': 'Repeats among the values that run: {n}',
  'inputs.run.short': 'The last step stops at {at}, before {to}',
  'inputs.run.unusedA': '{n} not used: no pattern in this sweep has a side angle',
  'inputs.run.unusedX': '{n} not used: no load in this sweep has a position',
  'inputs.run.unusedK': '{n} not used: no member type is picked',
  'inputs.run.unusedF': '{n} not used: no member is focused',
  'inputs.run.unusedY': '{n} not used: only a 3D sweep tilts the trusses',
  'inputs.run.unusedW': '{n} not used: only a 3D sweep has a width',
});

function t(key) {
  if (!Object.prototype.hasOwnProperty.call(TEXT, key)) throw new Error('TrussStrings: no text for "' + key + '"');
  return TEXT[key];
}

const api = { TEXT, t };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussStrings = api;
})(typeof window !== 'undefined' ? window : globalThis);
