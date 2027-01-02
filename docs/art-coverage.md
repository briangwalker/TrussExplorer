# Truss Explorer Art Coverage Map (ART- rules: built, partly, not built)

**Version 1.30 · 2027-01-02 · owner: Graphics Designer · first pass on balsaPixel-1.0 at 8bb703f, updated on 5ee24ff, and on 2a04211 and 116cc14 for the rows 1.9 names · art-spec 1.0.45**

One line per `ART-` rule in [art-spec.md](art-spec.md): is it in the app, which issue covers the rest, and when it is due. The UI rules have their own map from the UI Designer. Why there's a map at all (TE-B-1247, Brian 12-03 1a): a rule that was written into the spec but never built fails no check, because gate walks look only at what changed and the gallery shows only what exists.

- **Status:**
  - **built:** in the app on the tip above, in every theme it applies to.
  - **partly:** some of it is in; the Note says what's missing.
  - **not built:** nothing of it is in the app yet.
  - **settled (record):** a decision record, with nothing to build.
- **Target:** one fixed token only, so a parser can read it: `alpha.N` or `beta.N` (the release it is due in), `to set (PM)` (no alpha scheduled yet; the Project Manager sets it, TE-B-1247), `after 1.0`, `blocked`, or `—` (nothing left to build). The reason, if any, goes in the Note (UI Designer, #649).
- **How this pass was made:** I searched `program/src`, `program/themes` and `build.py` on the tip for each rule's hook, token or file. I also used my looks on alpha.9 to alpha.11 and on #616, #636, #639, #644 and #647. Rows that say "not re-checked in this pass" are best guesses, to be confirmed on the next gate walk.
- **Gate check (TE-B-1247):** every gate walk re-checks this map at the gate commit. A **not built** rule with no issue, or one whose target alpha has passed, is a gate finding: a SHOULD, not a HOLD unless Brian has scheduled it.
- **Changing it:** Graphics updates the map on an `art/` PR whenever a rule is built, changed or added, in the same PR as the art-spec change when there is one. It needs the FVL's creative A2.

**Count (1.29):** 100 rules. 58 built, 26 partly, 15 not built, 1 settled, counted from the rows below. Only the rows named in the 1.9, 1.11, 1.13, 1.17 and 1.23 to 1.29 change-log lines were re-checked. (1.27 and 1.28: 99 rules, 58 built, 25 partly.) (1.25 and 1.26: 57 built, 26 partly.) (1.23 and 1.24: 58 built, 25 partly.) (1.17 to 1.22: 60 built, 23 partly.) (1.13 to 1.16: 59 built, 24 partly.) **On 5ee24ff (1.4):** 97 rules. 53 built, 22 partly, 21 not built, 1 settled. Changes: ART-H1 to H4 not built → partly (the picture files are in, #703). (1.1 on 2593152: 97 rules, 53 built, 18 partly, 25 not built, 1 settled; ART-X4 partly → built, new ART-D6 and ART-O7. 1.0 on 8bb703f: 95 rules, 52 built, 19 partly, 23 not built, 1 settled.) ART-K6a was retired in 1.0.2 and isn't counted.

## ART-P · Principles

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-P1 | Materials carry meaning | partly | #209 | to set (PM) | windows are wood; the undo message in Notebook is a brown box, not handwriting (ART-T3) |
| ART-P2 | Heavy never sits on light | built | — | — | checked on every look review |
| ART-P3 | A theme changes looks, never places, meaning or words | built | — | — | themes change tokens and looks only (UI-T2); gallery checks |
| ART-P4 | Meaning is never colour alone | built | — | — | C/T/0, ✕, dashes |
| ART-P5 | Real objects behave like real objects | partly | #221 | to set (PM) | sticks sink and lose the front face; paper tearing and ink wobble not built |
| ART-P6 | Original art only | built | — | — |  |
| ART-P7 | Pixel art sits only on calculator ground | built | — | — | the calculator range pop-up on the Inputs page, and slider B's own bezel and LCD in the Inputs window (#930), seen in the three Notebook looks on 12149e7 |
| ART-P8 | Everything looks real, not like something on a screen | partly | #221 | to set (PM) | photo wood, paper and books.svg are real; the category pictures are still flat (TE-B-1876). Was beta.2; beta.4 suggested (TE-B-2176) |

## ART-K · Tokens

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-K1 | `page`, `grid` | built | — | — | shell.css #stage tokens; themes override |
| ART-K2 | `panel`, `panel-peek` | partly | #221 | to set (PM) | the two tokens are built; the solid ground for a peek over words (1.0.24, UI-W17) isn't: every peek still uses `panel-peek`, and `notebook-calc.css` also sets `opacity:.92` on it (116cc14). Seen on 4b10005 in five looks (OG not tried): at 390 px wide with Inputs in words, View options' peek lies over its own tab and the tab's words show through. View options' peek has a solid ground over the open Drawing window (#1069) and the Design history list (#1079), and so do the Sweep bar's and the small view's over that list (#1083). The Sweep bar's over the small view (#1084) and the small view's over Drawing once it lies on top (#1093) are merged too (#1104, #1113). Not re-checked as a whole since |
| ART-K3 | `surface`, `surface-2` | built | — | — |  |
| ART-K4 | `line`, `line-soft` | built | — | — |  |
| ART-K5 | `ink`, `muted` | built | — | — |  |
| ART-K6 | `strong`, `on-strong` | built | — | — |  |
| ART-K7 | `ctl-bg`, `ctl-line` | built | — | — | Wireframe #7f8893, Notebook #946832 |
| ART-K8 | `tab` | built | — | — |  |
| ART-K9 | `accent`, `accent-ink` | built | — | — |  |
| ART-K10 | `hot` | built | — | — |  |
| ART-K11 | `mem-hi`, `mem-hi-ink`, `mem-dim`, `mem-hi-flag` | built | — | — | halo 4.6 × in 30-drawing.js |
| ART-K12 | `font-ui`, `font-head`, `font-mono`, `font-hand` | partly | #221 | to set (PM) | Notebook ships Barlow Semi Condensed, Kalam, VT323; Wireframe names Barlow and IBM Plex Mono but ships neither (system fallback) |
| ART-K13 | Images (shared themes): `page`, `panel`, `control`, `control-pressed`,… | partly | #221 | to set (PM) | Notebook images are built in; shared-theme image slots not built |
| ART-K14 | Never tokens | built | #258 | — | --bad is magenta #b0177a / #f07cc4 in ui.html; #258 can be checked and closed |
| ART-K15 | OG is frozen | partly | #162 | to set (PM) | OG theme ships; v60 freeze not re-checked against the token sheet in this pass |
| ART-K16 | Course-rule pink (UI-I2, UI-S3, UI-C1) is a meaning colour, like pass … | built | — | — | #c8288c in pieces.js, inputs.js |
| ART-K17 | `focus` | built | #288 | — | --te-focus in shell.css, Blueprint, Notebook; OG dark #d6a764 (#647) |

## ART-C · Colour and contrast

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-C1 | Text is at least 4.5 : 1 against what is directly behind it, measured … | partly | #940 | to set (PM) | gallery contrast table checks every theme; the Members table's C and T since 1.0.31 (#741); Blueprint's Σ results over the drawing since 1.0.34; the results card's verdict and failing numbers since 1.0.36 (#241); the opened Results window's coloured numbers in Blueprint since 1.0.37 (#241). Left in Blueprint (#241): the magenta words in the deflection box on the drawing, the 3D sweep legend. Left on the desk in Truss 2D: "lifts off" (#940, shade named in 1.0.38, not built), and in the Notebook looks the node numbers, `#8c5e22`, about 2.95 : 1 by the colours |
| ART-C2 | Lines, icons, focus rings and control edges are at least 3 : 1. | built | #288 | — |  |
| ART-C3 | Help text on wood uses `--te-ink` (never `--te-muted`) and at least 14… | partly | #221 | to set (PM) | the wood Inputs tray (#215) is not built yet |
| ART-C4 | Dark mode (`prefers-color-scheme: dark`, or the app's dark setting) us… | partly | #221 | to set (PM) | generated wood is its own theme (notebook-calc-gen); dark mode does not switch to it on its own. Keep it visible in the gallery's "Not built yet" placeholders (FVL SHOULD 2, #649; TE-B-1310) |
| ART-C5 | Group colours (isolation tools, #148) avoid the five meaning hues. | not built | #148 | to set (PM) | group isolation not built; after beta.4 (TE-B-2369), like UI-C2 and UI-C3. Was beta.4 |
| ART-C6 | Control edges per theme | built | #288 | — |  |
| ART-C7 | No-result mark (UI-I10): a design the limits refuse is drawn, on an in… | built | — | — | ⟂ in 70-charts.js (RMA-25) |

## ART-T · Type

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-T1 | Fonts are self-hosted, OFL-licensed, `.woff2`, subset to Latin plus th… | partly | #221 | to set (PM) | Notebook fonts self-hosted woff2; Wireframe Barlow / IBM Plex Mono not shipped |
| ART-T2 | Minimum sizes: UI text 13 px, handwriting 15 px, LCD (VT323) 16 px | built | — | — | checked on each look review (PIP 13 px, #644) |
| ART-T3 | Handwriting (Kalam) is for light, temporary things only: toasts, toolt… | partly | #209 | to set (PM) | the undo message in Notebook is a brown box in the UI font: the theme styles `.toast`, the message is `.te-toast` |

## ART-S · Control states (sticks, keys, toggles)

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-S1 | Default: a balsa stick standing on the surface: top face lit, darker f… | partly | #221 | to set (PM) | labels on the lit top face (#616); the sticks have no cut ends |
| ART-S2 | Hover: lifts 1–2 px with a longer shadow. | built | — | — |  |
| ART-S3 | Pressed / on / picked: pushed in: 2–5 px lower, one even colour top to… | built | — | — |  |
| ART-S4 | Disabled: 50 % opacity and desaturated; no hover lift. | built | — | — |  |
| ART-S5 | Focus: a 3 px `--te-focus` outline (ART-K17) with 3 px offset, in ever… | partly | #218 | to set (PM) | 3 px --te-focus, offset 3 px; Notebook dashed; on the folded top bar's tab inside the key, in the tab's text colour (#1008). Boxes, lists and tick boxes in Inputs have it too (#1062). The small 3D bracing keys show it whole (#1073), and so do the folded windows' edge tabs on the Calculator screen (#1082). In Inputs the ring stands off the next key in Blueprint and on the Calculator screen (1.0.42). Left in Inputs (#1111): the key with the focus above its neighbours, and Wireframe's gap. Also left: fields outside Inputs not looked at |
| ART-S6 | Picked differs from unpicked by more than colour: height, shadow and s… | built | — | — |  |
| ART-S7 | Glued groups: sticks in one bar share edges; only the outer corners ar… | built | — | — |  |
| ART-S8 | The 2D/3D switch is an all-wood rocker cut from one stick: the current… | not built | #209 | to set (PM) | the 2D/3D switch is a segmented pair, not the one-stick rocker |
| ART-S9 | Pixel wood keeps its grain when pressed | partly | #221 | to set (PM) | pixel-wood keys in the Calculator look; pressed-grain not re-checked in this pass |
| ART-S10 | Wireframe stick states (Notebook has its own, ART-S1–S3): hover lifts … | built | — | — |  |
| ART-S11 | Key levels: main, normal, quiet (UI-A22, Brian 208 option A with 2a an… | partly | #221 | alpha.12 | hook and Wireframe looks built (#639); Notebook, Calculator and Blueprint looks are my themes/ PR, not opened |

## ART-W · Window looks and their controls

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-W1 | Wood tray (default) | built | — | — | the stick in a tray is slider A, in the Inputs window and the range pop-up (2a04211); with ⇄ on, two ends on one spot stay sawn ends, not the block (#957) |
| ART-W2 | Paper labels | not built | #221 | to set (PM) | after Brian picks; window look only: its slider C left the setting (D48.1 b) |
| ART-W3 | Calculator | partly | #210 | to set (PM) | Calculator screen look in Notebook; calculator window look (ART-O2) not built; slider B's LCD-ink value key (no wood, D48.1 b) not built, goes with UIE-22 |
| ART-W4 | Tape labels | not built | #221 | to set (PM) | after Brian picks; window look only: its slider D left the setting (D48.1 b) |
| ART-W5 | Handles per option: A two sawn ends, B three handle shapes; zones on every option | built | — | — | A's two sawn ends and B's three handles, with the limit zones (2a04211) |
| ART-W6 | The slider look is its own setting, picked by the person and not tied … | built | — | — | two looks, A and B, picked by the person (2a04211) |
| ART-W7 | Sweep window, icons state: a square ▶ key (36 px), the count, and the … | built | — | — | sweep bar icons state is built, and so are the *Resume* key and its ▮▶ sign (#1078), and the count beside ▶ (#1112) |
| ART-W8 | Re-check sheet: a thick paper block; both choices on one torn scrap wi… | not built | #210 | to set (PM) | re-check sheet look exists only in the Motion Lab kit |
| ART-W9 | Value tag editor: the calculator pop-up with a joystick and a move bar… | partly | #215 | to set (PM) | the ✎ value editor has the joystick and the move bar, but it is paper in every Notebook look, not the calculator pop-up; the theme's `.te-editor` look reaches nothing in the app (2a04211). beta.1 has passed |
| ART-W10 | Walkthrough card (UI-K6) | not built | #220 | beta.4 | tour not built; beta.4 with UI-K6 (TE-B-2369) |
| ART-W11 | ⓘ help button (UI-K6 says where it goes): the round end of a balsa dow… | built | — | — | dowel end in notebook-calc.css |
| ART-W12 | Pop-up (value picker lists, the results card's full view, the ⓘ box; U… | built | — | — | paper pop-ups, and the range pop-up as a calculator pop-up (2a04211) |
| ART-W13 | Tabs (UI-S6) | built | — | — | on the Calculator screen they are pixel keys (#854) |
| ART-W14 | Data table (the Members tab, UI-S6 / UI-W21; any later table) | built | — | — |  |
| ART-W15 | Model-values note (UI-W24, beside the Material inputs) | built | — | — | the note beside the Material inputs (2a04211) |
| ART-W16 | Analysis charts on the calculator screen (Notebook looks): the ground, t… | partly | #211 | beta.3 | the ground and the group colours are built in `themes/`; left, in `70-charts.js` (the Dev Lead): the grid, words, *needed* line and dots in calculator ink |

## ART-D · The drawing

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-D1 | Member colours, widths and the C/T/0 labels come from the app; a theme… | built | — | — |  |
| ART-D2 | Picked member: a halo in `--te-mem-hi` 4.6 × the line width, an ink ou… | built | — | — |  |
| ART-D3 | Books are drawn as hardback books (cover colour, page edges, spine ban… | built | — | — | pile.js, 30-drawing.js |
| ART-D4 | No label is drawn twice: when UI's ✎ tag names the load, `books.svg` c… | built | — | — |  |
| ART-D5 | Value tags on the drawing are small balsa tags (current) or, when edit… | built | — | — |  |
| ART-D6 | Pencil member lines (Notebook looks only): D ruled coloured pencil (default) or C pen + highlighter; zero grey `#747f89` on Notebook paper | not built | #221 | beta.3 | pencil member lines, beta.3 (PM, TE-B-1940, 2.5 days); new in art-spec 1.0.15 |

## ART-H · Pictures and hooks

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-H1 | Each category picture is `pictures/<category id>.svg`, viewBox `0 0 30… | built | — | — | the page reads the pictures (#708) and the Inputs cards show them (2a04211) |
| ART-H2 | Every part that belongs to an input is a group `<g data-in="key …">` h… | built | — | — | an input lights its part of the picture (2a04211) |
| ART-H3 | Books in `load.svg` are groups `book1`, `book2`; for more books the pa… | built | — | — | more books are stacked copies (2a04211) |
| ART-H4 | Tilt in `d3.svg` is a shear, not a rotation | built | — | — | the tilt is a shear (2a04211) |
| ART-H5 | Drawing pictures: `pictures/woodpile.svg` and `pictures/books.svg`, cl… | built | — | — | the page reads both (#708); the books stretch to their slot (TE-B-1846) and `books.svg` fills it since art-spec 1.0.22, checked in the three Notebook themes |
| ART-H6 | SVG pictures contain no script, no `on*` attributes, no `foreignObject… | built | — | — | build.py refuses script and outside loads |

## ART-I · Icons

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-I1 | One SVG sprite per theme (`icons.svg`), symbols `i-<name>`, 24 × 24 vi… | not built | #221 | to set (PM) | no icons.svg sprite; icons are inline |
| ART-I2 | An icon is never the only label for a control a screen reader reaches:… | built | #218 | — |  |
| ART-I3 | Icons on pixel wood or an LCD are drawn on the LCD pixel grid (no anti… | partly | #221 | to set (PM) | not re-checked in this pass |

## ART-X · Textures and image assets

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-X1 | Formats: photos and painted textures `.webp` (quality 80, no alpha unl… | built | — | — |  |
| ART-X2 | Sizes: tiles are powers of two or the size they're drawn at (paper 512… | built | — | — |  |
| ART-X3 | Every tile is seamless in the direction it repeats; a stick texture re… | built | — | — |  |
| ART-X4 | Budget: a whole built-in theme (CSS, images, pictures, icons, fonts ex… | built | — | — | measured on 2593152: notebook-calc.css is 409,255 B, of which 171,266 B is inlined @font-face, so 237,989 B counts (under 400 KB); blueprint.css is far under (FVL SHOULD 1, #649) |
| ART-X5 | Names: lower-case, hyphens, what it is then a variant: `photo-balsa.we… | built | — | — |  |
| ART-X6 | Images are referenced only by relative file names inside the theme fol… | built | — | — | no @import or http(s) in themes/ |
| ART-X7 | Photo wood is the default in light mode (Brian's photos of real balsa) | built | — | — | photo wood is the default Notebook |
| ART-X8 | Higher-quality photos of the stick side, top face and the TE cut end r… | not built | #134 | blocked | Brian's photos |

## ART-M · Motion

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-M1 | Scene transition (Truss ↔ Analysis, Notebook + Calculator): the sweep … | partly | #143 | beta.4 | #848 built both directions in the three Notebook + Calculator looks, and the plain fade (3de1039). Off until beta.4 (PM, TE-B-1940) unless the ☰ switch is on. #889 built the slip into and out of the PIP's tab, and Truss 3D's value tags and *Look from* with the windows (59219d8). #895 (72f68dc) brings the view control and the ⓘ in with the windows, and #902 (e1357f3) makes the bridge on the slip to Truss 2D paler. Left: scenes on by themselves (`SCENES_BY_ITSELF` in `shell.js`) |
| ART-M2 | The spring is a damped step response: ζ from the overshoot, `ζ = −ln(o… | partly | #143 | beta.4 | the spring is built and the restless bridge uses it (#810); the scene transition (ART-M1, beta.4) is the other user |
| ART-M3 | Restless bridge (how it moves; this rule holds the numbers, UI-M2 says… | partly | #144 | beta.4 | built by #810 (116cc14). Left: the stained tag keeps the theme's own edge (`shell.css` still sets a dark one); `books.svg` needs its `book2` group, so the top book doesn't bob in the Notebook looks; and it starts by itself only from beta.4 (#844, merged) |
| ART-M4 | Value tags put away (when the view changes): tags fly to the Drawing w… | not built | #143 | to set (PM) |  |
| ART-M5 | Press: 120 ms ease-out | partly | #143 | to set (PM) | press timing in pieces.js; panel open/fold not checked in this pass; the PIP's first-time slide is built (#799) |
| ART-M6 | Chart dots plot right to left like a TI-84, in LCD cells; the dot size… | partly | #211 | beta.3 | Analysis on the calculator, beta.3 (PM, TE-B-1940); LCD cells in Notebook; right-to-left plotting not built. Was alpha.12, which had passed |
| ART-M7 | Undo mark: a hand-drawn red circle, redrawn with a new random wobble o… | not built | #209 | to set (PM) | undo mark not built |
| ART-M8 | Settled: the scene transition lasts 1000 ms in both directions (ART-M1) | settled (record) | — | — | decision record |

## ART-O · Theme options (settings inside one theme)

| Rule | What | Status | Issue | Target | Note |
|---|---|---|---|---|---|
| ART-O1 | Wood | partly | #221 | to set (PM) | photo and generated wood are two themes, not an option inside one |
| ART-O2 | Window look | not built | #221 | to set (PM) | window look setting not built |
| ART-O3 | Favicon | built | — | — | build.py favicon(), four icons at random |
| ART-O4 | LCD pixel size; chart dot size | not built | #211 | to set (PM) | LCD pixel and dot size settings not built |
| ART-O5 | Motion tuning (ART-M1–M4 numbers), with Reset to defaults; hidden behind a special link (1.0.21) | not built | #143 | beta.4 | comes with ART-M1 and the full ART-M3 (TE-B-1940); hidden, not in the menu (TE-B-1937) |
| ART-O6 | Slider look (ART-W6) | built | — | — | the setting for ART-W6 (2a04211) |
| ART-O7 | Member stroke (ART-D6), Notebook looks only | not built | #221 | beta.3 | the choice between the two pencil strokes comes with ART-D6 (TE-B-1306, TE-B-1940); the switch's place is UI's rule |

## Change log

- **1.30 · 2027-01-02** Targets from the Project Manager's order of work (TE-B-2369, TE-B-2395): ART-W10 (the tour's card) beta.4; ART-C5 (group select) `to set (PM)`, after beta.4. ART-K2's note: #1104 and #1113 are merged. No status or count changes. Graphics Designer II.
- **1.29 · 2027-01-02** art-spec 1.0.44: new row ART-W16, partly, beta.3 (TE-B-2369). 100 rules, 26 partly. Graphics Designer II.
- **1.28 · 2027-01-02** art-spec 1.0.43: ART-D6's grey in its row. No status, target or count changes (the build, #1190, isn't merged). Graphics Designer II.
- **1.27 · 2026-12-31** For art-spec 1.0.42. ART-W7: partly → built, the count is in (#1112). The notes of ART-S5 and ART-K2 follow #1083 and #1111, and name what #1104 and #1113 (in review) bring. Count: 58 built, 25 partly. Graphics Designer II.
- **1.26 · 2026-12-30** For art-spec 1.0.41. The notes of ART-S5, ART-W7 and ART-K2 follow #1073, #1078, #1079 and #1082; what is left of ART-W7 is the count (#1074). No status changes, so the count stands. Graphics Designer II.
- **1.25 · 2026-12-30** For art-spec 1.0.40. ART-W7: built → partly, for the *Resume* key's sign; its target is the Project Manager's to set. The notes of ART-S5 and ART-K2 follow #1062 and #1069. Count: 57 built, 26 partly. Graphics Designer II.
- **1.24 · 2026-12-30** For art-spec 1.0.39. ART-S5: #1062, in review, builds the ring for the fields in Inputs. ART-K2: where the missing solid ground shows. No status changes. Graphics Designer II.
- **1.23 · 2026-12-29** For art-spec 1.0.38. ART-C1 and ART-S5: built → partly, each with what is left in its note. Both targets are the Project Manager's to set. Count: 58 built, 25 partly. Graphics Designer II.
- **1.22 · 2026-12-29** ART-C1's note, for art-spec 1.0.37. No status changes, so the count stands. Graphics Designer II.
- **1.21 · 2026-12-29** ART-C1's note, for art-spec 1.0.36. No status changes, so the count stands. Graphics Designer II.
- **1.20 · 2026-12-29** ART-S5's note, for art-spec 1.0.35. No status changes, so the count stands. Graphics Designer II.
- **1.19 · 2026-12-27** ART-C1's note, for art-spec 1.0.34. No status changes, so the count stands. Graphics Designer II.
- **1.18 · 2026-12-27** ART-W1's note names #957, for art-spec 1.0.33. No status changes, so the count stands. Graphics Designer II.
- **1.17 · 2026-12-26** ART-P7 partly → built (#930 is merged): 60 built, 23 partly. For art-spec 1.0.32. No other row changes. Graphics Designer II.
- **1.16 · 2026-12-26** The rows TE-B-2176 names, before the beta.2 gate: ART-P7 stays partly (beta.2); ART-P8 goes to `to set (PM)`; ART-K2 names #221; ART-C5 goes to beta.4, like UI-C2 and UI-C3. ART-C1's note, for art-spec 1.0.31 (#741). No status or count changes. Graphics Designer II.
- **1.15 · 2026-12-26** The notes of ART-M1 (#895 and #902 are merged; only the switch-on at beta.4 is left) and ART-M3 (#844 is merged). Read in the code at 376b1cf. No status, target or count changes; art-spec stays 1.0.30. Graphics Designer II.
- **1.14 · 2026-12-25** art-spec 1.0.30: ART-M1's note, and #889 is merged. No status, target or count changes. Graphics Designer II.
- **1.13 · 2026-12-25** art-spec 1.0.29: ART-M1 not built → partly (#848 is merged), with what is left. Looked at on a build of #889 (c3afe2d). Only this row was re-checked. Graphics Designer II.
- **1.12 · 2026-12-25** art-spec 1.0.27: ART-M1's note. No status, target or count changes. Graphics Designer II.
- **1.11 · 2026-12-24** art-spec 1.0.26: ART-M1's note. Three rows said built and are partly, found while making the Motion Lab audit (TE-B-2123): ART-P1 and ART-T3 (the undo message in Notebook) and ART-S1 (no cut ends). Nothing is to be built for these three until Brian has answered that audit (D44.0 b). Graphics Designer II.
- **1.10 · 2026-12-24** art-spec 1.0.25: the notes of ART-M1 and ART-W13. No status, target or count changes. Graphics Designer II.
- **1.9 · 2026-12-24** The re-check after beta.1 (TE-B-1883, rule 3e), on a build of 2a04211: ART-W1, W5, W6, W12, W15, H1 to H4 and O6 → built; ART-P7 not built → partly; ART-W9 stays partly, and its passed target goes to `to set (PM)`. Read in the code at 116cc14: ART-M2 and ART-M3 not built → partly (#810); ART-K2 built → partly, for its new part in art-spec 1.0.24; ART-M5's note. ART-M2's target follows ART-M1 (beta.4); the PM can change it. Graphics Designer II.
- **1.8 · 2026-12-22** art-spec 1.0.23: the notes of ART-M1 and ART-M5. No status or count changes; the full rule 3e re-check after beta.1 (TE-B-1883) is still owed. Graphics Designer I.
- **1.7 · 2026-12-22** art-spec 1.0.22: ART-H5 partly → built (the books fill their slot, TE-B-1876); ART-P8 stays partly (the category pictures are left); ART-M3's note points to its full numbers. Only these rows were re-checked, so the count line above is not updated; the full rule 3e re-check after beta.1 (TE-B-1883) is still owed. Graphics Designer I.
- **1.6 · 2026-12-20** Targets from the Project Manager's order of work (TE-B-1940): ART-M6 and ART-D6 beta.3; ART-M1 beta.4; ART-M3 toy beta.3, full beta.4. I also set ART-O7 (the D/C pencil choice, part of ART-D6's build) to beta.3 and ART-O5 (the tuning, which needs M1 and M3) to beta.4; the PM can change either on the board. ART-O5's row says it is hidden (art-spec 1.0.21, TE-B-1937). Counts unchanged. The full rule 3e re-check after beta.1 (TE-B-1883) is still owed. Graphics Designer I.
- **1.5 · 2026-12-19** art-spec 1.0.20: new rows ART-P7 (pixel art only on calculator ground, TE-B-1868; not built, beta.2) and ART-P8 (looks real, TE-B-1876; partly, beta.2). ART-W12 goes to partly: the range pop-up with slider B is a calculator pop-up now. The full rule 3e re-check after beta.1 (TE-B-1883) is still owed and comes in the next art/ PR. Graphics Designer I.
- **1.4 · 2026-12-12** Rule 3e check (TE-B-1697, the 12-12 all-hands), on 5ee24ff. (1) ART-D6 and ART-O7 had the passed target alpha.13: now `to set (PM)`, new targets asked of the PM. (2) Every #215 row targets beta.1 (D39.0 b): ART-W1, W5, W6, W9, W15, H1 to H5 and O6; the Target key now allows `beta.N`. (3) ART-H1 to H4: the picture files merged with #703, so they are partly (the page reads them with #708, the cards are step 8a); ART-H5's note says the same and records the books-width finding from #708. (4) ART-W5's conflict with UI-I1 is settled by UI-I11 (ui-spec 1.5.32), and art-spec 1.0.19 points there.
- **1.3 · 2026-12-12** ART-W2, W3, W4, W5, W6 rows follow art-spec 1.0.18: the slider setting is A and B only, B without wood (D48.1 b, TE-B-1640).
- **1.2 · 2026-12-12** ART-W1 and ART-W5 rows follow art-spec 1.0.17 (the stick in a tray, D43.1 b): slider A is not built, and a conflict row with UI-I1 is open for UI.
- **1.0 · 2026-12-04** First pass (TE-B-1247), on balsaPixel-1.0 at 8bb703f. Graphics Designer.
