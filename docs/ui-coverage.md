# Truss Explorer UI Coverage Map (UI- rules: built, partly, not built)

**Version 1.0.58 · 2027-01-02 · owner: UI Designer · first pass on balsaPixel-1.0 at da4bf51; beta.1 targets re-checked on 9b62740 · ui-spec 1.5.80**

This map has one line per `UI-` rule in [ui-spec.md](ui-spec.md). Each line says whether the rule is in the app, which issue covers what's left, and when it's due. The ART rules have their own map, [art-coverage.md](art-coverage.md), from Graphics. Why there's a map (TE-B-1247, brought forward by Brian 12-04 3a, TE-B-1310): a rule that's in the spec but was never built fails no check. Gate walks look only at what changed, and the gallery shows only what exists. The PIP was in the spec from October and wasn't built until #644.

- **Status:**
  - **built:** in the app on the tip above.
  - **partly:** some of it is in. The Note says what's missing.
  - **not built:** none of it is in the app yet.
- **Target:** the release it's due in. "to set (PM)" means no release is scheduled for it yet, and the Project Manager sets it (TE-B-1247). The order of work for beta.3 and beta.4 is the PM's, on TE-B-2369; "after beta.4" means the PM has put it behind both (Compare #213 and group select #148). The rows that were due in beta.2 (the PIP lists #619 and #620, the Inputs page #215) say so at the end of their note. "—" means nothing is left to build.
- **How this pass was made:** for each rule I searched `program/src`, `program/themes` and `program/tests/ui` on the tip for its rule number and its hook (an id, a key handler, a string or a token). I added what I saw in my walks of alpha.9 to alpha.11 and of #644, #645, #651 and #652. Rows marked "not re-checked in this pass" (28 of them) are best guesses. The next gate walk confirms them.
- **Gate check (TE-B-1247):** every gate walk re-checks this map at the gate commit. A **not built** rule with no issue, or one whose target has passed, is a gate finding. It's a SHOULD, not a HOLD, unless Brian has scheduled it.
- **The gallery (TE-B-1310):** the gallery's 'Not built yet' section reads the **not built** and **partly** rows: one dashed placeholder per row, labelled 'NOT BUILT · #issue · target', or 'PARTLY BUILT · #issue · target' on a **partly** row, so a card never says both (QA and UI on #669).
- **Changing it:** the UI Designer updates the map on a `ui/` PR whenever a rule is built, changed or added. When there's a ui-spec change, the map changes in the same PR. It needs the FVL's creative A2.

**Count on da4bf51, updated on 9b62740 (1.0.13) and for ui-spec 1.5.39 (1.0.14), 1.5.40 (1.0.15), 1.5.41 (1.0.16), 1.5.42 (1.0.17), 1.5.43 (1.0.18), 1.5.44 (1.0.19), 1.5.45 (1.0.20), 1.5.46 (1.0.21), 1.5.47 (1.0.22), 1.5.48 (1.0.23), 1.5.49 (1.0.24), 1.5.50 (1.0.25), 1.5.51 (1.0.26), 1.5.52 (1.0.27, 1.0.28), 1.5.53 (1.0.29), 1.5.54 (1.0.30), 1.5.55 (1.0.31, 1.0.32), 1.5.56 (1.0.33), 1.5.57 (1.0.34), 1.5.58 (1.0.35), 1.5.59 (1.0.36), 1.5.60 (1.0.37), 1.5.61 (1.0.38), 1.5.62 (1.0.39), 1.5.63 (1.0.40), 1.5.64 (1.0.41), 1.5.65 (1.0.42), 1.5.66 (1.0.43), 1.5.67 (1.0.44), 1.5.68 (1.0.45), 1.5.69 (1.0.46), 1.5.70 (1.0.47), 1.5.71 (1.0.48), 1.5.72 (1.0.49), 1.5.73 (1.0.50), 1.5.74 (1.0.51), 1.5.75 (1.0.52) and 1.5.76 (1.0.53), 1.5.77 (1.0.54), 1.5.78 (1.0.55), 1.5.79 (1.0.56), 1.5.80 (1.0.57, 1.0.58):** 145 rules. 71 built, 63 partly, 11 not built. (1.0.58, at 5aa06b4: targets only, from the PM's order of work (TE-B-2369, TE-B-2395): the tour (UI-F1, UI-F2, UI-K6, UI-M7) is beta.4, Compare (UI-S7, UI-H3) and group select (UI-C2, UI-C3) come after beta.4; UI-D1's note names what has merged. No status changes, so the count stands. 1.0.57, at 68d431c: UI-A2 and UI-D1 go from built to partly, both found on the beta.2 gate walk, TE-B-2373; the notes of UI-A24, UI-S5, UI-S6, UI-W15, UI-W16, UI-W17 and UI-C9 name what is left or in review. 1.0.56, at 74882a4: the notes of UI-W15, UI-W16, UI-W17, UI-D1, UI-D7 and UI-K4 name what is in review or left from #1120, #1133, #1142, #1144, #1147, #1150 and #1151; no status changes, so the count stands. 1.0.55, at 74882a4: the notes of UI-W1, UI-W6, UI-W8, UI-W9, UI-W15, UI-W16, UI-W17, UI-D1 and UI-K4 say what #1104, #1112 and #1113 brought, and name what is in review. 1.0.54, at 90570d5: the notes of UI-W1, UI-W6, UI-W9, UI-W15, UI-W16, UI-W17 and UI-K4 say what is left after #1095, #1102 and #1108, and name what is in review in #1104, #1112 and #1113. 1.0.53, at 775ec4f: the notes of UI-W9, UI-W15, UI-W16, UI-W17 and UI-K4 say what is left after #1083, #1090 and #1091, and name what is in review; no status changes, so the count stands. 1.0.52, at d471e71: the notes of UI-W9, UI-W17 and UI-K4 say what is left after #1079 and #1087; no status changes, so the count stands. 1.0.51, at bd12b75: UI-W6 goes from built to partly, because the icons state shows no count (#1074); the notes of UI-W8, UI-W9, UI-W15, UI-W17 and UI-S9 say what is left after #1065, #1068 and #1069. 1.0.50, at bad9dcd: UI-W2 is built (#1036); UI-S9 is partly built, because the offer to resume can't be seen (#1067); the notes of UI-W8, UI-W15, UI-W17 and UI-K4 name what is in review or merged. 1.0.49, at 794df40: no status changes; the notes of UI-W8, UI-W9, UI-W15, UI-W17 and UI-K4 say what is left after #1061 and #1063. 1.0.48, at 8b9f78a: UI-K1 is built (#1044); the notes of UI-W8, UI-W9, UI-W17 and UI-D7 say what is left after #1045, #1047, #1049, #1056, #1058 and #1059. 1.0.47, at 2b54216: no status changes; the notes of UI-W2, UI-W8, UI-W9, UI-W15, UI-W17, UI-W18, UI-D7 and UI-K1 say what is left after #1031 and #1041. 1.0.46, at 4234760: no status changes; the notes of UI-W2 and UI-S5 say what is left after #1028. 1.0.45, at 7e22e9e: no status changes; the notes of UI-A24, UI-W9, UI-W15 and UI-S5 say what is left after #1019, #1020 and #1023. 1.0.44, at 9538f76: UI-S9 is built (#1012); UI-S5 goes from built to partly, for a banner that keeps naming only the first input that changed (seen on #1018); the notes of UI-W9, UI-W10 and UI-D7 say what is left after #1009 and #1011. 1.0.43, at 4a033b7: UI-W9 goes from built to partly, for Esc with ☰ open over a peek (seen on #1004); the notes of UI-A24, UI-W10, UI-W15 and UI-D7 say what is left after #1001, #1002, #1004 and #1007. 1.0.42, at 73686a4: no status changes; the notes of UI-A24, UI-W10, UI-W15, UI-S9, UI-D7 and UI-I3 say what is left after #985, #995 and #997. 1.0.41, at 744b45b: UI-S9 is partly, for where the pilot's message stands (#996); the notes of UI-D7, UI-W10 and UI-W15 say what is left after #989 and #990. 1.0.40, at fd668b5: UI-A13 is built (#977, #987); the notes of UI-A24, UI-I3, UI-W10 and UI-W15 say what is left after #976, #982 and #986. 1.0.39, at 814eed0: no status changes; the notes of UI-A13, UI-A24, UI-I3, UI-W10 and UI-W16 say what is left after #965, #966, #971, #977 and #979. 1.0.38, checked on c2c872e: UI-I3 and UI-I10 were wrongly 'built', because their ⟂ note is only in the limits rows, which stay off until step 8. 1.0.2 added UI-T8, new in ui-spec 1.5.23. 1.0.3: UI-D7 is partly, for its new PIP part in ui-spec 1.5.24. 1.0.4 adds UI-A23, new in ui-spec 1.5.25. 1.0.5: UI-A23's issue is #673, TE-B-1446. 1.0.6: UI-D7's note adds step (1b), ui-spec 1.5.27. 1.0.7: UI-D7's note adds where 'fits' goes, ui-spec 1.5.28. 1.0.8: UI-A23 is partly, built by #684. 1.0.9, checked on a build of 91a33b4 (= balsaPixel-1.0 7f7ef1d + #681's tests): UI-S3 and UI-I9 were wrongly 'built', since only the page shell is (TE-B-1566, RCA fix F1); UI-W3 is built in the Analysis 3D chart only (TE-B-1574); UI-S6 is partly under ui-spec 1.5.30; new UI-A24 (TE-B-1575); every #215 row targets beta.1 (D39, TE-B-1573). 1.0.10 adds UI-C9, new in ui-spec 1.5.31 (TE-B-1616), and moves UI-W2 to partly for its new top-row part (#701), checked on e3f4dca. 1.0.11 adds UI-I11, not built, ui-spec 1.5.32 (#704's conflict), on top of 1.0.10. 1.0.12 (TE-B-1697, rule 3e): UI-T8 and UI-D7 had the passed target alpha.13 and go to 'to set (PM)'; UI-A24, UI-W3 and UI-S6 cite the bug issues #697 and #698. No status changes, so the count stands. 1.0.13 (TE-B-1883, rule 3e), checked on 9b62740 after beta.1: built: UI-W3, UI-I6, UI-I11; UI-A24 goes from not built to partly (its height part shipped, its width part is new in ui-spec 1.5.38); UI-W24 goes from not built to partly (the Material note); every other beta.1 row has a new target (beta.2, or beta.3 for Compare, from the PM's TE-B-1877). 1.0.14 (ui-spec 1.5.39; the PM's TE-B-1940): new UI-C10, not built; UI-W6 goes from built to partly (its one-row part is new); UI-M6's tuning moves to a special link; targets: UI-F1, UI-F2, UI-K6 and UI-T8 beta.3; UI-M1 to M8 a toy in beta.3 and the full build in beta.4 (UI-M5's transition is beta.4); UI-C2 and UI-C3 beta.4, provisional until sized; UI-A7 and UI-D7 cite the new issues #759 and #758. 1.0.15 (ui-spec 1.5.40; the FVL's TE-B-1946): new UI-H9 and UI-H10, not built; UI-W7 goes from built to partly (its title rule is new); UI-W3 goes from built to partly (Truss 3D still has a View options window, #759); UI-A7 no longer waits on D63.0. 1.0.16 (ui-spec 1.5.41), checked on a8158d5 and 4d4ed3e: UI-A7 and UI-W3 go from partly to built (#772); UI-W8 stays partly, with its new parts; UI-D7's note is brought up to date. 1.0.17 (ui-spec 1.5.42): UI-C1 goes from built to partly, seen on 4d4ed3e (fails are grey, #40, #258); UI-M3's and UI-M8's notes name the new stop settings; UI-W8's note says #777 is merged. 1.0.18 (ui-spec 1.5.43): UI-C10 names its issue (#767) and pull request; no status changes, so the count stands. 1.0.19 (ui-spec 1.5.44): UI-I1 goes from built to partly, for its chip count; UI-A24, UI-H10, UI-I10 and UI-M5 get a note. 1.0.20 (ui-spec 1.5.45), from the walks of #751 and #799, both merged: UI-W7 goes from partly to built; UI-H7 and UI-H9 go from not built to built; UI-H6 and UI-H10 go from not built to partly; UI-H8 stays partly with a new note. 1.0.22 (ui-spec 1.5.47): UI-I10 goes from built to partly, for #836; UI-D7 and UI-I1 get a note; after #810 merged, UI-M2, UI-M4 and UI-M8 go from not built to built, and UI-M1, UI-M3 and UI-M6 from not built to partly. 1.0.23 (ui-spec 1.5.48): UI-D7, UI-I10 and UI-M5 get a note; no status changes, so the count stands. 1.0.25 (ui-spec 1.5.50): UI-W18 goes from built to partly, seen on a build of 0140f15; UI-S5 goes from built to partly, for its note's place; UI-I10 gets a note. 1.0.26 (ui-spec 1.5.51), seen on builds of 0140f15 and 65cc1a9 while comparing the build with the canvas (TE-B-2123): UI-W3 and UI-D4 go from built to partly; UI-W6 and UI-H1 get a note. 1.0.27 (ui-spec 1.5.52): UI-S5 goes from partly to built (#873 merged); UI-S3's note is brought up to date with #748; UI-W8, UI-W10, UI-W11, UI-H1, UI-M3 and UI-M5 get a note. 1.0.28 (ui-spec stays 1.5.52), seen on a build of 3de1039, for pull requests that have merged: UI-W10, UI-H10 and UI-I10 go from partly to built, UI-C10 goes from not built to built, and UI-M5 goes from not built to partly; UI-A7, UI-H8 and UI-M6 get a note. 1.0.29 (ui-spec 1.5.53), seen on a build of b1cdb92: UI-M5's note is brought up to date with #889; no status changes, so the count stands. 1.0.30 (ui-spec 1.5.54), seen on a build of 64575a5: UI-W6 goes from partly to built (#796, #888); UI-I8 goes from built to partly, for its width and for leaving its screen; UI-W16 goes from built to partly, for a moved PIP (#659); UI-W8's and UI-M5's notes are brought up to date. UI-W10 and UI-D1 go from built to partly, for a sweep range's toast (#899) and the 2D tags by keyboard (#900). 1.0.31 (ui-spec 1.5.55), seen on a build of 5cc166e: UI-W9 goes from built to partly (#911); the notes of UI-W8, UI-M5 and UI-S5 after #897, #902 and #905. 1.0.32 (ui-spec stays 1.5.55), seen on a build of e3bf59b for TE-B-2176: the 12 *partly* rows due in beta.2, and UI-W2, are checked again. All 13 stay partly, with what is left in the note; I found no pull request or open board row that builds those parts, so their target is the Project Manager's to set. 1.0.33 (ui-spec 1.5.56), seen on a build of 32e5677: UI-W16 goes from partly to built (#907), UI-K1 goes from built to partly (#218). 1.0.34 (ui-spec 1.5.57), seen on builds of 40d2ead and 168822c: the notes of UI-A24, UI-W9, UI-W10, UI-D6 and UI-K1 say what is left after #923, #927, #931 and #936; UI-I1's note gets the range asked in the Inputs window. 1.0.35 (ui-spec 1.5.58), at 92d51b3: UI-D1 goes from partly back to built (#933); the notes of UI-W9, UI-W10 and UI-I5 say what is left after #941, #944 and #939, and UI-D6's gets the joint's number in "lifts off". 1.0.36 (ui-spec 1.5.59), seen on a build of c37c34f: UI-W9 goes from partly back to built (#952); UI-I1's note says what is left after #953.)

**Biggest gaps:** the rest of the scene transitions (UI-M5, #143) and of the restless bridge (UI-M1, UI-M3, UI-M6, UI-M7, #144). The first-time tour (UI-F1, UI-F2, UI-K6, #220). Compare and pinning (UI-S7, UI-H3, #213). Group select (UI-C2, UI-C3, #148). The rest of the PIP (History, Winners and Members in the ▾ list, UI-H8, #619; the preview's scale, UI-H6, #620). The state badge (UI-A11). The H, T and A keys (UI-N5). Key rebinding (UI-K5). The phone layout (UI-S8). The model-limits line (UI-W24).

## UI-A · Core rules

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-A1 | Like things have like abilities | partly | #211, #214 | to set (PM) | 2D and 3D share the windows; some 3D tools have no 2D twin; not re-checked in this pass |
| UI-A2 | Same thing, same place | partly | #1178 | to set (PM), after beta.4 | the places are right. Left: one window, one state (Brian D63.3 a): a window folded in Truss is still open in Analysis. This map said built by mistake |
| UI-A3 | The picture is the base layer | built | — | — | 11 UI test files check it |
| UI-A4 | Every window has three states | built | — | — | the PIP too since #644 |
| UI-A5 | ☰ is always visible | built | — | — |  |
| UI-A6 | The top bar is where people go | built | — | — |  |
| UI-A7 | One 2D/3D switch per place | built | — | — | #772 (a8158d5, #759): the top bar's two switches are the only ones. A bridge of the other mode opens in its own view, with its key lit (#880) |
| UI-A8 | You can always get where you'd expect | built | — | — | #navLast and #navBack (shell.js) |
| UI-A9 | Each view remembers itself | built | — | — | S.shell.w per place |
| UI-A10 | Hover previews, click loads | partly | #620, #212 | to set (PM) | chart dots preview on hover and load on click (BPD-36, 70-charts.js). Left: Design history rows neither preview nor load on a click, and each still has the *Load* key this rule says isn't there; there is no Winners tab (UI-S6). P to pin is Compare (after beta.4). Was beta.2 |
| UI-A11 | A preview never looks loaded | partly | #620, #212 | to set (PM) | the small view's preview is dashed and taped with NOT LOADED. The state badge under the results card shows only while the bridge is restless (#810). Left: *✓ LOADED #id* and *PREVIEW #id · NOT LOADED*, with their two keys. Was beta.2 |
| UI-A12 | Inputs live on the drawing | built | — | — |  |
| UI-A13 | Results live on the drawing | built | — | — | in Truss 2D the wood and the capacity that Σ adds stand under the row of callouts (#977) and stay at Home's place when Inputs changes while zoomed in (#987) |
| UI-A14 | Never a blank screen | built | — | — |  |
| UI-A15 | Start small | partly | #218 | to set (PM) | windows open small and peek works; H (clear the screen) is not built |
| UI-A16 | Rare things live in ☰ | built | — | — |  |
| UI-A17 | Meaning is never colour alone | built | — | — |  |
| UI-A18 | Meaning colours never change | built | — | — |  |
| UI-A19 | Help text says how to use it, not how it works | partly | #217 | to set (PM) | Show help text exists; the wording of every hint has not been walked |
| UI-A20 | Easy reset | partly | #217 | to set (PM) | Go back to an earlier version is built (BPD-40 fixes which backup loads); no item is named Start from a simple example |
| UI-A21 | The next step is always visible | partly | #411 | to set (PM) | sheets and dialogs pass (tests); the tour does not exist yet |
| UI-A22 | Three key levels: main, normal, quiet | partly | #221 | to set (PM) | levels set on some keys by #639 (merged); not every key yet (Brian 208). It was due in alpha.12, which ships without the rest, so the PM sets the new target |
| UI-A23 | Only content can be highlighted, and a highlight clears without doing anything | partly | #673 (closed) | with each part it waits on | new in ui-spec 1.5.25 (TE-B-1419); built by #684 (BPD-42, merged 7cc4407) for every part that exists today; the notes, About and the Winners list aren't built yet, so they follow it when they are. Nothing is left to build on its own |
| UI-A24 | One screen, one scroll: only the list scrolls | partly | #211 | to set (PM) | Members is done: it takes the height left (#728, #731) and the whole width (#749), and on a short window its note folds with the help line (#824, #828); measured on e3bf59b at the rule's four sizes, in 2D and 3D. The page itself never scrolls. In Design history only the rows scroll and the header row stays (#931). At 1024 × 600 with the small view open it shows 3 rows or more (#945), and its opened help text follows the keys and is scrolled into view (#966). On a phone held sideways the list ends beside the open small view (1.5.61, #985), and Inputs shows as its icons where both would leave the list no room (1.5.63, #1004). A Load key with the focus stays in view when the window changes size (#1020). Left: in Truss 2D, a section of Inputs with the focus can end out of view when the window gets shorter (#1022, TE-B-2256); Winners has no tab yet (UI-S6). Was beta.2. With the small view open, Members leaves the right third of the page empty (#1179, after beta.4) |

## UI-W · Windows and where they sit

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-W1 | Top bar | built | — | — | open bug on narrow pages: the bar runs off the right edge, also with its words at 390 px (#1100; 1.5.77 says what gives way; #1122, in review) |
| UI-W2 | Results card | built | — | — | the card, its numbers against their limits, the pill and ▾. It keeps the top row: the sweep count gives way first, then the limits (1.5.69, #701, built by #1036) |
| UI-W3 | View options | partly | #211 | to set (PM) | not built, seen on 0140f15: the count line, the tool icons in the icons state, and the edge tab named after the open tab. Built: on the right under the view control on every Analysis screen since beta.1; #772 (a8158d5, #759) removed Truss 3D's View options window |
| UI-W4 | Inputs | built | — | — |  |
| UI-W5 | Drawing | built | — | — |  |
| UI-W6 | Sweep bar | partly | #1074 | to set (PM) | as icons it shows the number of designs beside ▶ since #1112 (#1074). In words it is one row, with no 'Sweep' title line, since #796 (#766); the count line's ▾ opens the data sheet and the re-check since #888 |
| UI-W7 | PIP | built | — | — | #644; preview listener in #651; the title rule (1.5.40) in #799; the ▾ picker is UI-H8 |
| UI-W8 | Pop-ups close on an outside click | partly | #217 | to set (PM) | closes on a click, not a pointer-down, and the outside click still reaches the picture (☰ follows the rule since #1068, with the focus back on ☰, except that after a press on the menu's own text Esc closes it and the focus stays on the page); new in 1.5.41: above every window (#776: the ⓘ box and Look from, #777, d15edd9), closes when focus moves on (ⓘ box in #777; the Inputs page in #748; ☰ in #1058). ☰ opens with the focus on its first item (#1049). The sweep bar's ▾ pop-up follows the whole rule (#888). The ✎ value editor opens above every window and whole inside the page (#776, fixed by #897). Open bug: on a low page, pop-ups of the full-screen Inputs page are cut off (#1124; #1129, in review) |
| UI-W9 | Peek | partly | #245 | to set (PM) | left (#245): a click on the fold or Grow key in the hovered peek of Inputs folds it or gives its icons, where a click anywhere on a peek should keep it open. Also left (#1114): in Analysis the folded small view's hovered peek shows no bridge after a reload, and the old one after a change in Inputs (#1126, in review). Done: Esc closes the small view's hovered peek too, and it stays while the focus is inside it (#1090); on a narrow page View options' hovered peek ends inside the page and scrolls (#1087); the peek of the Sweep bar and of View options opens beside its tab (#1045), and Esc closes it (#1056); the Sweep bar's shows its icons where its words don't fit, so no key is cut off (#1061); one click on it opens the window and it stays (#1019); with ☰ open over a peek, the first Esc closes the menu only (#1023); Esc closes a pressed peek also with the focus outside it (#1004); it stays open while keyboard focus is inside it, closes on Esc, and stays inside the page after a resize (#941); Esc on a half-typed number gives the number in use, also when a bridge was opened meanwhile (#952). The peek of folded Inputs ends inside the page and scrolls inside itself (#923). A box that only has focus follows the bridge, its number selected (1.5.60, #950, built by #956) |
| UI-W10 | Toasts | partly | #399 | to set (PM) | left: at 1024 × 600 and 390 × 844 the ✎ editor can hide the Undo button of a longer toast. Done: a Members tab toast closes when a bridge opens (#1011); a sweep's checkbox names the sweep, and the Undos of the Members tab and of *Loaded design* are spoken (#1001); a sweep range's boxes and its switch have the toast's name for a screen reader (#1007); every sweep's boxes and the bow direction list are named in full (#990); Ctrl+Z in a sweep range's boxes (#989); a change toast's Undo is spoken (#986); Ctrl+Z in the other number boxes in Inputs (#979); the wheel's step (#944); one toast for a whole drag of a value (#879) or of a range, whose toast names its input (#927); the starter-sweep toast covers no control (#579) |
| UI-W11 | Chart key / legend | partly | #211 | to set (PM) | groups can be hidden. Seen on 65cc1a9: the key opens at the right with its words, not at the bottom edge folded to swatches. The crossed-out swatch: not re-checked in this pass |
| UI-W12 | Project facts stay visible | partly | #210 | to set (PM) | not re-checked in this pass |
| UI-W13 | Dialogs say what they'll do | built | — | — |  |
| UI-W14 | Report a bug | built | #115 | — | 92-report.js; #115 asks for more (screenshot) |
| UI-W15 | Window sizes | partly | #470, #534 | to set (PM) | under 1100 px the windows still open full width; Inputs shows as its icons beside the open small view, and a click on its folded tab opens them (#1004). Pointing at the tab peeks at the same icons, and the words' peek stays clear of the small view (#1023). Where the Sweep bar's words have no room, the first press on ⋯ opens them (#1031); on a narrow page they take two lines, so no key is cut off (#1065). On a page too low for them they stand at the bottom, over the small view, with height enough to use (1.5.76, #1081, built by #1102). Open bug: on other pages Tab can take the focus to a control wholly under those words (#1107; #1118, in review), and on a narrow page to one under the Chart key's words, which also lie over an edge tab (1.5.79, #1130; #1147, in review). Left: on a short, narrow page the folded Inputs tab still peeks at the words (#1150, after #1142) |
| UI-W16 | Windows that share an edge stack, never overlap | built | — | — | a small view the person has moved stays under the top bar, above the other windows, with its grip in reach (#907; new in 1.5.54); the Drawing tab stays off the small view's title row (#959). View options as its tab on a very short stage (1.5.61) is built by #965. On a phone the folded small view's tab stays off the Sweep tab (#1095). Open bugs on small pages: #1088 (1.5.77 and 1.5.78 say which window steps aside; #1117, #1132 and #1135, in review), #1098 (#1142, in review), #1109 (1.5.78 says where the small view stands, 1.5.80 that it steps aside for the chart's note; #1159, in review) and #1151 (the Chart key opens with almost only its title row in sight; 1.5.79 says when it shows as its tab; #1155, in review), the same for View options (#1163; #1173, in review) |
| UI-W17 | Where a peek sits | partly | #833 | to set (PM) | 1.5.46: #833 opens the Chart key's peek at the nearest clear place; the 1000 ms wait there and a solid ground in every look are left. The Sweep bar's hovered peek no longer moves the open small view or View options (#1084, built by #1104), and the small view's lies above the windows it crosses (1.5.75, #1093, built by #1113). Also left: the small view's lies under the Chart key's words asked for by a press (#1115; #1131, in review), and View options' closes when the pointer only crosses another tab (1.5.78, #1099; #1136, in review). On a narrow page the Chart key tab covers keys of the small view's peek (1.5.79, #1133; #1140, in review; 8 px under it: 1.5.80, #1165; #1169, in review). After a press by key a still pointer can open a peek again (1.5.80, #1149, #1171; #1167 and #1175, in review). View options' moves neither the Drawing tab (#1069) nor the Design history list (#1079), and the Sweep bar's and the small view's no longer move that list (#1083); pointing at another tab closes the first hovered peek of the Sweep bar and of View options (#1063), but not yet that of Inputs, Drawing or the small view, which have no row yet. Done for the Sweep bar and View options: 8 px beside the tab, and the 1000 and 400 ms (#1045); the peek stays while the focus is inside it (#1059) |
| UI-W18 | The results card's full view | partly | #234 | to set (PM) | seen on 0140f15 (1.0.25): it opens under the card, but it has four columns side by side instead of one, no PASSES or FAILS on each number, and no links to the *Pass rules card* or the *Member table*. The load is shown only as a multiple of the books, never with its 5.0 kg limit, which UI-W2 leaves to this view (seen on 9a3899f) (no issue yet: Brian's audit asks which layout he wants, TE-B-2123). Esc and a click outside leave it open (UI-W8, #234) |
| UI-W19 | The view control's home | built | — | — |  |
| UI-W20 | The ⋮⋮ grip shows only on what can be moved | built | — | — |  |
| UI-W21 | What lives on the view control, and what stays in View options | partly | #211 | to set (PM) | pan, zoom and ⌂ are on the control; the Drag: zoom box / move switch on the pad: not re-checked in this pass |
| UI-W22 | Sheets and dialogs on an outside click | built | #410 | — | tests pass; #410 can be closed once checked |
| UI-W23 | A sheet's or dialog's buttons never scroll away | built | #411 | — | tests pass |
| UI-W24 | The model-limits line | partly | #217, #220 | to set (PM) | the Material note is built (MODEL_NOTE, 10-state.js; #725) and shipped in beta.1; the sentence in ☰ › Help › About and on the tour's last card is not in the program |

## UI-S · Screens

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-S1 | Truss · 2D | built | — | — |  |
| UI-S2 | Truss · 3D | partly | #214 | to set (PM) | Look from draws figures under the view; not re-checked in this pass |
| UI-S3 | Inputs screen | partly | #215 | to set (PM) | the canvas layout is in since #748: at 1366 × 768 the eight cards, one row per input, fit on one screen with no scroll (seen again on e3bf59b). Left: the canvas shows the sweep bar beside the page's key line; the rule's own words hide the other windows while the page is open, and so does the build. That is one of the audit's rows (TE-B-2123). Was beta.2 |
| UI-S4 | Analysis · chart | built | — | — |  |
| UI-S5 | Chart data states | partly | #216 | to set (PM) | left: at 390 × 844 a small view left open from a wider window hides the *Out of date* banner (seen on #1024; 1.5.80; #1159, in review). Done: the banner names what differs now, three inputs at most (#1028); it names six more inputs themselves (#1018); the *no design passes* note is whole and clear of the windows (#865), under the top row and readable over the dots (#873, 583b9b4); the *Out of date* note is clear of the open windows (#905), but for the case above |
| UI-S6 | Analysis · tabs | partly | #211 | to set (PM) | the Members table is built: its columns, keys and CSV, the height it has (#698) and the whole width (#749). Left: the Winners tab. The tabs today are Trade-off chart, Design history, Required-wood curve and Members, and this rule has no Trade-off tab; Required wood goes in beta.3 (1.5.80, TE-B-2378). Was beta.2 |
| UI-S7 | Compare | not built | #213 | to set (PM), after beta.4 | the PM moved it from beta.3 (TE-B-2369); ui-spec is checked against canvas boards 6 and 7 first (TE-B-1875) |
| UI-S8 | Phone | partly | #219, #532 | to set (PM) | a phone starts with the picture; options as a bottom sheet and the PIP docked above the sweep bar are not built |
| UI-S9 | Long jobs | partly | #1067 | to set (PM) | left (#1067): after a reload, the offer to resume a stopped large search is in the page but never drawn in the sweep bar; 1.5.73 and 1.5.74 say where it stands (its build is TE-B-2298). The pilot is built; *Inputs changed since the pilot* stands whole under the pilot box's keys, in the normal text colour (1.5.64 to 1.5.66, #996, built by #1012) |
| UI-S10 | What the Members tab also sets | built | — | — |  |

## UI-N · Navigation

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-N1 | The Truss and Analysis switches go to that view in that setting | built | — | — |  |
| UI-N2 | The word Analysis goes back to wherever you last were in Analysis | built | — | — |  |
| UI-N3 | The last-tab icon sits next to the Analysis switch, so Members → Truss | built | — | — |  |
| UI-N4 | ← undoes each trip and is also the browser's Back | partly | #217 | to set (PM) | ← undoes the trip; the browser Back does not |
| UI-N5 | H clears the screen to tabs; T and A switch views | not built | #218 | to set (PM) | no H, T or A keys |

## UI-H · Hover, click, pin, PIP

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-H1 | Hovering a dot, a History row or a Winners row previews it in the PIP | partly | #620 | to set (PM) | chart dots and the preview in the small view are built, and so is the details box's place (#874). Left: Design history rows don't preview (tried on e3bf59b); there is no Winners tab. Was beta.2 |
| UI-H2 | Clicking loads it, with an Undo toast | partly | #620 | to set (PM) | a chart dot loads with the Undo toast (BPD-36). Left: a click on a Design history row does nothing, only its *Load* key loads; there is no Winners tab. Was beta.2 |
| UI-H3 | P | not built | #213 | to set (PM), after beta.4 | with Compare (TE-B-2369) |
| UI-H4 | In Members, hovering a row lights the member on the bridge in the PIP | partly | #620 | to set (PM) | Members row and member lighting exist in the main view; in the PIP: not re-checked in this pass |
| UI-H5 | The PIP and the main view use the same drawing code | built | — | — | drawInto (#644, #651) |
| UI-H6 | Pointing at a dot in a PIP chart previews it in the main view; a click loads it | partly | #620 | to set (PM) | the preview is in (#751). Left: drawing it at the main drawing's own scale and position (1.5.45); on e3bf59b it still has its own. Was beta.2 |
| UI-H7 | No PIP inside a PIP. | built | — | — | with the ▾ picker (#751); its words in #799 |
| UI-H8 | The PIP ▾ picks what it shows | partly | #619 | to set (PM) | constant height (#644), the ▾ picker and swap for the bridge and the two charts (#751), the swap by every route (#799) and Inputs in the list, with its picture (#819), are built. Left: History, Winners and Members in the list. The middle view waits on Brian's walk (TE-B-1730). Was beta.2 |
| UI-H9 | First times, once each per browser | built | — | — | #799; the slide's numbers are Graphics' (ART-M5) |
| UI-H10 | It always matches | built | — | — | the bridge in 2D and 3D and the charts (#799), the Inputs picture (#819) |

## UI-D · The drawing

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-D1 | Every input is a ✎ value tag on its dimension | partly | #1180 | to set (PM), after beta.4 | by keyboard in Truss 2D too since #933; a redraw leaves the picture where it is (#949). Merged: Tab brings a tag out from under an open window (1.5.78, #1127, #1137) and from under the plan and section views of Truss 3D on a low page (1.5.79, #1144, #1148), and in Truss 3D on a small page the focused tag lies above its neighbours (#1152, #1174). Left: the Sweep bar's words give way before the picture moves (1.5.79, #1153); and in Truss 3D the tags' names read the ✎ and have no unit (#1180) |
| UI-D2 | Tables run to both edges and end in break lines | built | — | — |  |
| UI-D3 | Results on the drawing | built | — | — |  |
| UI-D4 | An unstable bridge turns grey | partly | #216 | to set (PM) | seen on 65cc1a9, Wireframe, 2D, one loose joint: the bridge is black, not grey, and the reason and *Find the closest stable bridge* show only in the opened results. The joint's magenta mark and ✕ UNSTABLE are built. Other themes and 3D not looked at |
| UI-D5 | Picked member: | partly | #209 | to set (PM) | the tokens exist in Notebook only; not re-checked in this pass |
| UI-D6 | Text never overlaps text | partly | #209 | to set (PM) | with support distance 20 the ✎ support tag lies on the word DESK (seen on 40d2ead). "lifts off" now stands clear of the node numbers (#936); left: naming its joint when it ends far below its circle (1.5.58, #539) |
| UI-D7 | The Home view frames the drawing in the free part of the stage. | partly | #503, #758 | to set (PM) | alpha.13 has passed (TE-B-1697); built and tested at 1366 and 1024 (#503); the PIP part (1.5.24, TE-B-1415: Home fits as if there were no PIP, important things slide clear of its default box; 1.5.27 (1b): the wood pile moves left along the floor first; 1.5.28: 'fits' moves to the top right, the pile follows the deflection callout) is built for Truss 3D's Home by #773 (e184880, #771), and #769 (9aa76ee, #758) fits Truss 3D's first view and the sweep legend into the free area. Truss 2D's PIP part was not re-checked in this pass. 1.5.47: the badge's room is built by #810 (116cc14). 1.5.79: Home keeps the books and callouts clear of it (#1120; #1146, in review). 1.5.48: a first visit that starts at the size it will keep is left (TE-B-2099, step 3). 1.5.64: in a short window Home clears the small view's box (#995). It also slides clear of the Drawing window's icons, and keeps the bridge 150 px or wider (#1002). Where Home has slid left, both desks run to the picture's edges (UI-D2, #1009). Truss 3D's Home keeps the whole drawing, tall books included, inside the free area (#1041). The sweep legend keeps off the books at the usual sizes (#774, #1047). Left there: it still lies on them with *Results on the drawing* on at most sizes, and in a few other windows with a tall bridge (by #1047's own list) |

## UI-V · 3D view controls

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-V1 | One view system per mode. | built | — | — |  |
| UI-V2 | The cube has 26 click targets | partly | #33 | to set (PM) | 6 faces only; no edges or corners (20 of the 26 targets missing) |
| UI-V3 | Click jumps, drag orbits. | built | — | — | not re-checked in this pass |
| UI-V4 | Rotate ring | partly | #33 | to set (PM) | compass letters are drawn; the ring drag and the Always / On hover / Off setting: not re-checked in this pass |
| UI-V5 | Straight-on views: | built | — | — | not re-checked in this pass |
| UI-V6 | Home ⌂ | partly | #214 | to set (PM) | ⌂ is built; Set this view as Home and Reset Home: not re-checked in this pass |
| UI-V7 | Look from | built | — | — |  |
| UI-V8 | In 2D, the round pad pans | built | — | — |  |
| UI-V9 | The mouse works like Inventor, in every 2D and 3D view | built | — | — | 90-controls.js |

## UI-I · Inputs and limits

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-I1 | The ⇄ sweep chip sits on the input's own line | partly | #131 | to set (PM) | the chip and its pop-up are built, and its count shows what runs (`0→100 · 6 of 11`, 1.5.44) since #826; left: the full name on hover for a cut label (1.5.47), and in the Inputs window (1.5.59, TE-B-2205) a range wholly past a wall reads *one value · not swept* in slider look A, and on a phone the line is cut. Done: the line shows the range asked (#953) |
| UI-I11 | The slider's single value, the ⇄ chip and the keys; two slider looks, A and B | built | — | — | #711 (UIE-22) shipped in beta.1: ☰ › Look and controls › Theme › Slider look, A or B (shell.js sliderLookSel). On the Inputs page the slider moves into the range pop-up (UI-I1 1.5.38), which is part of UI-S3's row |
| UI-I2 | Course rule | built | — | — |  |
| UI-I3 | Model limit | partly | #215 | to set (PM) | The number stops at the wall and the slider shows its grey zone. Left: the ⟂ note that says why (written in `limitrows.js`, off until step 8). Done: a box shows the number in use after Enter or Tab (#971), also when it was emptied (#982), in a sweep range too (#997), and the arrow keys go up to the wall (#976) |
| UI-I4 | Software cap | partly | #131 (inside step 8, #215) | to set (PM) | the ⓘ of the Inputs page's range pop-up says how many values the cap of 400 leaves out (#798). Left: *Run sweep* isn't blocked and the two choices aren't there. On e3bf59b, 901 values asked in the Inputs window run as 400 with no word about it. Was beta.2 |
| UI-I5 | A swept range shows `asked → run` when the two differ, and ⓘ lists the | partly | #131 (inside step 8, #215) | to set (PM) | on the Inputs page the range pop-up shows asked → run, with an ⓘ that lists the reasons and their counts (#798), and the chip says *6 of 11* (#826). In the Inputs window the line says both counts (#939). Left: the sweep bar doesn't say how many were skipped. Was beta.2 |
| UI-I6 | Each category picture lights the input you hover | built | — | — | data-in hooks in themes/notebook-calc/pictures (shape, geo, sup, load, sticks, mat, rules, d3); each input and its range boxes light its own card's parts (#723, #740 BPD-51, walked at d88ef31) |
| UI-I7 | Inputs content | built | — | — | not re-checked in this pass |
| UI-I8 | Value editor | partly | #234 | to set (PM) | seen on 64575a5: a click on *Analysis* in the top bar hides it but doesn't close it, so it is open again back in Truss; and it is 250 px wide, not 320 |
| UI-I9 | An input box is only as wide as it needs: | partly | #215 | to set (PM) | the boxes and the compact rows of the Inputs page are built (#748), and so are the boxes that grow and the newspaper columns in the Inputs window. Left, in the window: the from, to and step boxes are 108 px wide and *Side trusses* is 348 px (on e3bf59b); the rule says about 52 to 96. Was beta.2 |
| UI-I10 | Invalid geometry | partly | #215 | to set (PM) | Left: the ⟂ note while typing (written in `limitrows.js`, off until step 8). 1.5.47: a bridge that nothing loads is No result on the card by #834 (932cbf8); the sweep's count and its words are built by #852 (0b17a95). 1.5.49: *Closest stable bridge* (#861) and the drawing (#859) are merged. 1.5.50: the lines that name the fix that works, and a load right over a support, are built by #867, and the *Best first* line by #870. 1.5.44 adds the case where working out the design stops on an error: built by #802 |

## UI-C · Charts

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-C1 | Fails are magenta ✕ marks; passes are dots | partly | #40, #258 | to set (PM) | seen on 4d4ed3e: passes are dots, but fails are grey dots, or rings with Colour fails on, not magenta ✕ |
| UI-C2 | Group select on the charts | not built | #148 | to set (PM), after beta.4 | the PM moved it from beta.4 (TE-B-2369) |
| UI-C3 | What do these share? | not built | #148 | to set (PM), after beta.4 | the PM moved it from beta.4 (TE-B-2369) |
| UI-C4 | The chart fills the stage | built | — | — |  |
| UI-C5 | Chart axes: edge numbers and titles when zoomed | not built | #230, #231 | to set (PM) |  |
| UI-C6 | 2D zoom: | partly | #211 | to set (PM) | the wheel zoom is built; the switch and Reset zoom on the pad: not re-checked in this pass |
| UI-C7 | New results reset the view: | built | — | — |  |
| UI-C8 | The 3D chart fits its box: | built | — | — | not re-checked in this pass |
| UI-C9 | The + cursor on the Analysis charts | partly | #211 | to set (PM) | new in ui-spec 1.5.31 (TE-B-1616). On e3f4dca only the 2D trade-off chart shows + (Drag: zoom box; open hand under Drag: move, 70-charts.js paintChartDrag). The 3D chart shows the open hand at rest (attachOrbit, 90-controls.js; c3Canvas in ui.html) and the Required-wood curve too, which goes in beta.3 (80-view3d.js, TE-B-2378); no chart goes back to the arrow when it has no dots |
| UI-C10 | The Analysis charts start coloured (Group by Panels) | built | — | — | new in ui-spec 1.5.39 (TE-B-1937 (2)); built by #787 |

## UI-T · Themes

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-T1 | Every part of the screen belongs to one of three slots | built | — | — |  |
| UI-T2 | A theme changes looks, never places, meaning or words. | built | — | — |  |
| UI-T3 | Shared themes are data only | built | — | — |  |
| UI-T4 | Picture hooks | partly | #221 | to set (PM) | step 8's hooks are built in Notebook + Calculator (data-in, and the Tilt shear, pictures.js tilt(), ART-H4); the other themes' pictures are step 14 |
| UI-T5 | Calculator screens: | built | — | — | not re-checked in this pass |
| UI-T6 | OG | built | — | — |  |
| UI-T7 | The default theme is Notebook + Calculator | built | — | — | not re-checked in this pass |
| UI-T8 | Member lines in the Notebook looks: Pencil or Pen + highlighter | not built | #221 | beta.3 | beta.3 (the PM's TE-B-1940; pencil member lines, with ART-D6); new in ui-spec 1.5.23 (TE-B-1306) |

## UI-K · Keyboard and screen readers

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-K1 | The focus order is the same in every view | built | #218 | — | the picture comes after Inputs since #1044; Tab and F6 both follow the order in Truss and Analysis, 2D and 3D (tried on 8b9f78a at 1366 × 768) |
| UI-K2 | F6 jumps window to window, Tab moves inside a window, and Esc returns  | built | — | — |  |
| UI-K3 | Arrow keys move between chart dots | partly | #218, #620 | to set (PM) | dot focus previews in #648 (in review); Enter loads and P pins not built |
| UI-K4 | Each window is a named region, and the drawing has a text twin | partly | #218, #1111 | to set (PM) | named regions and polite toasts built; the drawing has no text twin. The 3 px ring on Inputs' boxes, lists and tick boxes is in (#1062). On a narrow page a key in Inputs reached by Tab is wholly in view, with its ring (#1091). Tab leaves room for the ring at the top and bottom edge of Inputs too (#1108). Also left (#1111; #1119 and #1125, in review): where keys in Inputs are joined, the next key covers one side of the ring. In the top bar on a narrow page a neighbouring key covers a side of it too (#1120; #1128, in review), and in the Notebook looks the results card covers its lower side (#1120; #1146, in review) |
| UI-K5 | Every binding can be changed | partly | #218 | to set (PM) | mouse buttons can be changed; keys cannot |
| UI-K6 | Keys and mouse walkthrough | not built | #220 | beta.4 | the tour's half-day toy for Brian comes first (TE-B-2369 (f)) |
| UI-K7 | Tabs and other groups of choices use one Tab stop | built | — | — |  |

## UI-F · First-time tour

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-F1 | Four steps, one at a time | not built | #220 | beta.4 | the tour's half-day toy for Brian comes first (TE-B-2369 (f)) |
| UI-F2 | The bridge wiggles and changes one setting every 6 s while the tour ru | not built | #220 | beta.4 | the tour's half-day toy for Brian comes first (TE-B-2369 (f)) |

## UI-M · Motion

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-M1 | Restless bridge | partly | #144, #220 | beta.4 | #810 built it for Truss 2D and the small view. #844 keeps it from starting by itself until beta.4: until then only the ☰ switch turns it on |
| UI-M2 | What the restless bridge does, in order | built | — | — | #810 |
| UI-M3 | What stops it, for good | partly | #144, #220 | beta.4 | #810 built the stops at their start values. Left: the settings behind `?tuning=1` (TE-B-2014); its own changes never make the charts out of date, and the sweep bar on Truss doesn't stripe (1.5.46, 1.5.47; TE-B-2099). 1.5.49: a save in another window stops it. Both are built (#855, merged). 1.5.52: a re-check with rules not written to Inputs is built (#877) |
| UI-M4 | "That's my bridge" lives in the state badge | built | — | — | #810; the rest of the state badge is UI-A11 |
| UI-M5 | Scene transitions | partly | #143, #221 | beta.4 | #848 built both directions, the plain fade and the leaving windows' fade. They are off until beta.4 (TE-B-1940): until then only the ☰ switch turns them on (UI-M6). #889 (59219d8) built the slip into and out of the small view's tab, and Truss 3D's value tags and *Look from* leaving and coming in with the windows. #895 built the view control and the ⓘ coming in with the windows on the way back to Truss (1.5.53). #902 built the paler bridge on the slip on the way back (art-spec 1.0.30). Left: turning them on in beta.4 |
| UI-M6 | Reduced motion and off switches | partly | #143, #221 | beta.4 | #810 built the Restless bridge switch and its reduced motion. #848 built the Scene transitions switch, and the 150 ms fade with reduced motion. Left: the tuning, which opens only from a special link, not ☰ (1.5.39, TE-B-1937 (4)) |
| UI-M7 | The tour reuses the restless bridge | not built | #144, #220 | beta.4 | with the tour, whose half-day toy for Brian comes first (TE-B-2369 (f)) |
| UI-M8 | How each restless moment ends | built | — | — | #810 |

## UI-B · Build documents

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-B1 | One action per step | built | — | — | not re-checked in this pass |
| UI-B2 | Same names everywhere | built | — | — | not re-checked in this pass |
| UI-B3 | The picture is next to its step | built | — | — | not re-checked in this pass |
| UI-B4 | Nothing hidden or clipped | partly | #186 | to set (PM) | the v61 title block covers part cards |
| UI-B5 | Every number has its unit, and lengths say what they measure | built | — | — | not re-checked in this pass |

## UI-G · The gallery page

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| UI-G1 | What the gallery shows | partly | #354 | to set (PM) | pieces in some states; every state in every theme is the test bench work |
| UI-G2 | How it's reached | built | — | — |  |
| UI-G3 | Built only from the program's pieces | built | — | — |  |
| UI-G4 | It changes nothing | built | — | — |  |
| UI-G5 | The gallery's words are the Terminology doc's | built | — | — | not re-checked in this pass |
