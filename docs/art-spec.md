# Truss Explorer Art Standard (themes and art assets)

**Version 1.0.14 · 2026-12-04 · owner: Graphics Designer (Art Lead) · creative sign-off: Brian**

This is the one source of truth for how balsaPixel **looks and moves**: themes, tokens, materials, pictures, icons, textures and motion. Every rule has a number (`ART-…`). Build issues, pull requests and reviews cite those numbers.

- **Companion docs:**
  - [art-implementation.md](art-implementation.md): how UI, Dev Lead and Architecture Lead build a theme into the app.
  - [art-review-checklist.md](art-review-checklist.md): how a PR that touches the look is checked.
  - [art-coverage.md](art-coverage.md): every ART- rule marked built, partly or not built, with its issue and target alpha (TE-B-1247). It is re-checked at every alpha gate.
  - [ui-spec.md](ui-spec.md): **where** things are and **when** they happen (`UI-…`). This spec says **what they look like** and **how they move**. Where the two meet, one rule points to the other ([Creative Documentation Standard](ui-creative-doc-standard.md) §1).
- **Reference build:** the Motion Lab, https://claude.ai/artifact/LxaymNQizNMPGy4QaBSDUg (v14): the UI kit page (`kit.html`), motion tuning (`index.html`), pictures (`pictures.html`), and the Click-Through copies of the theme (`clickthrough/themes/`). Where the Motion Lab and this page disagree, **this page wins**. Tell Graphics on the board so the Motion Lab can be fixed.
- **Changing a rule:** Graphics opens an `art/` pull request touching only `docs/art*` (and `themes/` for assets), adds a change-log line, updates the two tables at the end, and posts a board row naming the rule numbers. Dev Lead merges (narrow standing approval for `art/` branches, Brian 2026-10-28). A dated copy goes in Drive **[30] Art Assets / Art Standard**.
- **Words:** *material* = what a surface pretends to be (paper, balsa, calculator). *Light* = paper, pencil, ink, tape, handwriting: things that come and go. *Heavy* = wood, the calculator: things that stay. *Theme* = one look for the whole stage. *Theme option* = a setting inside one theme (wood, window look, favicon).

---

## ART-P · Principles

| # | Rule | On screen | Source | Status |
|---|---|---|---|---|
| ART-P1 | **Materials carry meaning.** Temporary things are light (paper, handwriting, tape, pencil); lasting things are heavy (wood, the calculator). | A toast, tooltip or note is paper and handwriting; a window, control or readout is wood or calculator. | Brian, 2026-10-27 (Decisions row 50–58) | live in the Motion Lab |
| ART-P2 | **Heavy never sits on light.** A wooden or calculator object is never drawn on top of paper or handwriting. Light on heavy is fine. | Paper labels on a wood tray: yes. A wood button on a paper note: no. | Brian, 2026-10-27 | live |
| ART-P3 | **A theme changes looks, never places, meaning or words.** See UI-T2 for the full list. | Switching theme never moves, resizes, hides or renames anything. | UI-T2, #197, TE-B-014 | planned #221 |
| ART-P4 | **Meaning is never colour alone.** Every meaning colour comes with a letter, mark or shape (C/T/0, ✕, dashes, rings). | See UI-A17. | UI-A17 | live |
| ART-P5 | **Real objects behave like real objects.** A stick pressed in sinks and loses its front face; paper tears; ink wobbles; a calculator screen is drawn in pixels. | Pressed = lower and flat (ART-S3). Calculator buttons are pixel art (ART-W3). | Brian's notes 2026-10-26–28 | live |
| ART-P6 | **Original art only.** Every image is drawn by Graphics, generated from the theme's tokens, or photographed by Brian. No stock images, no copied logos or characters. | — | Standing Instructions rule 8 | live |

## ART-K · Tokens

A theme is a set of tokens plus per-part looks (UI-T1). These are the tokens a **shared** theme may set (data only, `formats.js`) and a **built-in** theme must set. In a `.theme.json` file the key is the CSS name without `--te-` (for example `page`, `mem-hi`).

| # | Token (`--te-…`) | Used for | Wireframe | Notebook + Calculator |
|---|---|---|---|---|
| ART-K1 | `page`, `grid` | the page behind everything; grid lines | `#f2f4f6`, faint grey | `#fbf8f1`, transparent (dots come from the texture) |
| ART-K2 | `panel`, `panel-peek` | window surfaces; a peeking window | white 94 %, 86 % | `#efdcb4`, 86 % |
| ART-K3 | `surface`, `surface-2` | cards, table rows, switch tracks | `#fff`, `#eef0f2` | `#fbf8f1`, `#f1e9d6` |
| ART-K4 | `line`, `line-soft` | window borders; dividers | `#b9c0c8`, `#d5dae0` | `#b48b52`, `rgba(110,80,40,.25)` |
| ART-K5 | `ink`, `muted` | text; secondary text | `#1d232a`, `#4f5964` | `#23262b`, `#5b6774` |
| ART-K6 | `strong`, `on-strong` | picked controls, top bar, tabs; text on them | `#7a4f1c`, `#fff` | `#8c5e22`, `#fff8ec` |
| ART-K7 | `ctl-bg`, `ctl-line` | unpicked controls: face and border | `#fff`, `#7f8893` (3.59 : 1, ART-C2) | `#ebd09b`, `#946832` (3.27 : 1 on `ctl-bg`, 3.63 : 1 on `panel`, ART-C2) |
| ART-K8 | `tab` | brown edge tabs | `#8a5a2b` | `#8a5a2b` |
| ART-K9 | `accent`, `accent-ink` | count badge, tour marks (the focus ring has its own token, ART-K17) | `#f0b45a`, `#2a1a04` | `#f0b45a`, `#2a1a04` |
| ART-K10 | `hot` | the highlighted row | `#fdebd6` | `rgba(255,210,60,.38)` |
| ART-K11 | `mem-hi`, `mem-hi-ink`, `mem-dim`, `mem-hi-flag` | the picked member (ART-D2) | `rgba(240,180,90,.6)`, `#1d232a`, `.6`, `#fff` | `#ffe14d`, `#2b1a0a`, `.85`, `#ffe14d` |
| ART-K12 | `font-ui`, `font-head`, `font-mono`, `font-hand` | text; titles; numbers and LCD; handwriting | Barlow, Barlow Semi Condensed, IBM Plex Mono, — | Barlow Semi Condensed, Kalam, VT323, Kalam |
| ART-K13 | **Images** (shared themes): `page`, `panel`, `control`, `control-pressed`, `control-end`, `screen`, `screen-key` | textures behind the parts above; `.png`, `.jpg` or `.webp`, file names only | none | `paper.webp`, `photo-balsa.webp`, `photo-balsa.webp`, `photo-top.webp`, `photo-endgrain.webp`, `lcd.png`, `pixelwood.png` |
| ART-K14 | **Never tokens.** The meaning colours (compression, tension, zero force, pass, fail) and the member-force colours on the drawing are owned by the app code and are the same in every theme except OG (UI-A18, UI-T6). | Reference values in `src/ui.html` today: C `#c23a2b`, T `#2160a8`, 0 `#9aa5af`, pass `#2f7a4b`. Fail must be **magenta + ✕** (decision 2026-10-25), but the app's `--bad` is `#b4232a` (red). That is a bug for Dev Lead: #258. | | |

| ART-K15 | **OG is frozen.** OG (UI-T6, #162) is the v60 look exactly as it shipped (the same look as v61: nothing visual changed in `src/ui.html` from v60 to v63). Its reference is the **archived Axioms, rev 18** and the **v60 token sheet**, both in Drive [30] Art Assets › OG reference (archive). OG keeps the v60 tokens and its known contrast gaps, keeps red for fail, and **gets no updates**: no ART-K6 brown change, no ART-K14 magenta, no ART-C contrast fixes. The one exception is how the fonts load: OG uses the same three families (Barlow, Barlow Semi Condensed, IBM Plex Mono) from self-hosted files instead of Google Fonts (ART-T1, ART-X6), which looks the same. | Archive: https://docs.google.com/document/d/1vvVoXbNG8BQ1RJGZkC89sfncb8SzT4vQkskwu7ptWAU · token sheet: https://drive.google.com/file/d/1Fvl6w2XLI-4FfLjm9lpGpnxvDCiYbT-j | | |
| ART-K16 | **Course-rule pink** (UI-I2, UI-S3, UI-C1) is a **meaning colour**, like pass and fail: owned by the app code, the same in every theme except OG, never a token (ART-K14). Value `#c8288c` (5.07 : 1 on white, 4.44 : 1 on `surface-2`); its dark edge is `#7a0e52`. It is never alone (UI-A17): on a slider the zone is **solid 2 px pink diagonal stripes with a 3 px gap**, not a faint tint, and the value handle turns pink with the dark edge. | `--rule` in the app, not `--te-*` | UI-I2 | UI Engineer gap G1, TE-B-239 | planned #215 |
| ART-K17 | `focus` | the **focus ring** (ART-S5) | `#8a5a2b` (5.04 : 1 on `hot`, 5.14 on `surface-2`, 5.87 on `surface`) | `#5e3d14`, the dark stain (6.51 : 1 on `ctl-bg`, 7.23 on `panel`, 7.45 on `hot` over `surface-2`, 9.19 on `surface`; 1.0.10, QA TE-B-842) |

**Brown is the action colour in every current theme** (Brian, 2026-10-28, TE-B-118): Wireframe's `strong` is brown `#7a4f1c` on `#fff` (7.1:1, passes ART-C1). OG keeps its own v60 brown (ART-K15).

A built-in theme may add private tokens with its own prefix (Notebook + Calculator uses `--nc-*` in the Click-Through and the plain names `--balsa-*`, `--stain*`, `--lcd*` in the kit). Private tokens never appear in a shared theme file.

## ART-C · Colour and contrast

| # | Rule | Values | Source | Status |
|---|---|---|---|---|
| ART-C1 | Text is at least **4.5 : 1** against what is directly behind it, measured on the texture's darkest area; large text (≥ 24 px, or ≥ 19 px bold) at least 3 : 1. | Balsa label `#3d2610` on photo balsa ≥ 7 : 1; label on stained wood `#fff8ec` ≥ 8 : 1; LCD ink `#1d2a1e` on `#c8d2b3` ≥ 9 : 1. | THEMING rules, QA #68 | live |
| ART-C2 | Lines, icons, focus rings and control edges are at least **3 : 1**. | | QA #68 | live |
| ART-C3 | **Help text on wood** uses `--te-ink` (never `--te-muted`) and at least 14 px; on a busy texture it sits on a paper label (ART-W1). | Fixes "light help text on the wood Inputs tray" (TE-B-026). | TE-B-026 | planned #221 |
| ART-C4 | **Dark mode** (`prefers-color-scheme: dark`, or the app's dark setting) uses generated wood, never the photo, and keeps every contrast above. | Notebook + Calculator: `wood = generated` in dark. | Brian, 2026-10-27 | live in kit |
| ART-C6 | **Control edges per theme.** `ctl-line` on `ctl-bg` is at least 3 : 1 in every theme that ships or is shown in the gallery. Values: Wireframe `#7f8893` on `#fff` (3.59 : 1); Notebook + Calculator `#946832` on `#ebd09b` (3.27 : 1); Blueprint (a sample, not shipped) `#8fb0dc` on `#1d4a85` (3.97 : 1); its controls are dark like the rest of the theme, so its light `ink` reads on them (8.18 : 1; #246). `--te-muted` on `--te-panel` is at least 4.5 : 1 (ART-C1). `--te-focus` is at least 3 : 1 on `surface`, `surface-2`, `hot`, `panel` and `ctl-bg`, and `--te-on-strong` is at least 3 : 1 on `strong` and `tab` (the bar's focus rings, ART-S5) (WCAG 1.4.11; ART-K17). These are the pairs `tests/themes.test.js` (#265) computes; a pair added there is added here. | Closes #288's three control-edge lines (#355 for Wireframe). | #288, TE-B-359 | live as a rule; the two theme files still hold the old values (#288) |
| ART-C5 | Group colours (isolation tools, #148) avoid the five meaning hues. | `#7048b8`, `#d0731f`, `#13878f`, `#8a7a1f` | #148 | planned |
| ART-C7 | **No-result mark** (UI-I10): a design the limits refuse is drawn, on an inputs-only chart, as **⟂** in plain `--te-ink`: two strokes in the dot's box (ART-M6), a base and an upright from its middle, stroke `max(1.5 px, dot / 4)`, no fill. On the Notebook + Calculator screen it is drawn in LCD cells. **Never a text glyph** (a ⟂ glyph can't be read at 6 px), never the pass dot, the fail ✕ or ring, or a group colour (ART-P4, ART-K14). Its key entry shows the same mark. | dot 6 px: base 6 px, upright 6 px, stroke 1.5 px | UI-I10 (ui-spec 1.5.16, #572), TE-B-833, TE-B-836 (RMA-25) | planned RMA-25 |

## ART-T · Type

| # | Rule | Values | Source | Status |
|---|---|---|---|---|
| ART-T1 | **Fonts are self-hosted**, OFL-licensed, `.woff2`, subset to Latin plus the symbols the app uses (✓ ✕ → ⇄ ▾ ▴ ‹ › Σ δ Δ σ ρ ≤ ≥ ×). Never loaded from Google or any other site. | Barlow Semi Condensed 500/600/700, Kalam 400/700, VT323 400 (and Barlow, IBM Plex Mono for Wireframe). Each family's `OFL.txt` ships beside it. | White Hat TE-B-014, TE-B-026, #3 | planned #221 |
| ART-T2 | Minimum sizes: UI text 13 px, handwriting 15 px, LCD (VT323) 16 px. Numbers on a calculator screen are VT323 at full size, condensed by tight spacing, never by shrinking. | | Brian, 2026-10-27 | live |
| ART-T3 | Handwriting (Kalam) is for light, temporary things only: toasts, tooltips, notes, labels on paper (ART-P1). Never for numbers that are results. | | ART-P1 | live |

## ART-S · Control states (sticks, keys, toggles)

| # | Rule | On screen | Values | Status |
|---|---|---|---|---|
| ART-S1 | **Default:** a balsa stick standing on the surface: top face lit, darker front face (the bottom third), cut ends in end grain, a cast shadow. **A stick's words sit on its lit top face**, never centred on the whole stick and never running onto the front face (1.0.12, Brian TE-B-1077): the label box is the top face, by padding only, so the stick keeps its size and place. A pushed-in stick (ART-S3) has no front face, so its words stay centred. | | Stick face gradient `--nc-face`; shadow `--nc-stick`; label padding in `themes/notebook-calc.css` (`.s-b` 0 / 12 px, `.s-b.sm` 0 / 11 px, joined `.seg` sticks 2 / 14 px) | live |
| ART-S2 | **Hover:** lifts 1–2 px with a longer shadow. | | `translate(-1px,-2px)`, `--nc-lift` | live |
| ART-S3 | **Pressed / on / picked:** pushed in: 2–5 px lower, **one even colour top to bottom** (no front-face band), stained brown, a soft shadow under the top edge only, no cast shadow. | Uses the top-face texture (`photo-top.webp`, or the top of `balsa.webp` in generated wood). | `--nc-face-in` (shadow `rgba(40,20,4,.26)` → 0 at 16 %), `--nc-stain` (`#7a5120` 82 %), `--nc-wood-in`, `--nc-press` | live (Brian, 2026-10-28) |
| ART-S4 | **Disabled:** 50 % opacity and desaturated; no hover lift. | | `opacity:.5; filter:saturate(.3)` | live |
| ART-S5 | **Focus:** a 3 px `--te-focus` outline (ART-K17) with 3 px offset, in every theme (UI-K4). Amber `accent` alone is under 3 : 1 on the light surfaces (1.58 : 1 on Wireframe `hot`, TE-B-396), so it is never the ring in a light theme; a dark theme may set `focus` to `accent` when the pairs in ART-C6 pass (Blueprint sample: `#f0b45a`, 3.52 : 1 on its `hot`). **The ring takes the colour of the ground it lands on:** on `strong` and `tab` grounds (the top bar, its folded tab, a lit place pill, a **toast**), and wherever a 3 px ring drawn outside a control lands on the bar, the ring is `on-strong` (Wireframe `#fff` on `#7a4f1c`, 7.09 : 1; Notebook + Calculator `#fff8ec` on `#8c5e22`). This holds in every theme, so a theme's own ring style (Notebook's dashed ring) keeps its shape but takes the `on-strong` colour there. A theme may change the ring's line style and offset, **never its width below 3 px** (Notebook: `3px dashed`, offset 4). Where neither fits, the ring is **whichever of `focus`, `on-strong` or `ink` reaches 3 : 1 on the pixels it covers**, in light and dark mode. Example: a ring drawn inside a lit pill (offset 0) in OG dark mode, where `on-strong` is the pill's own ground and `focus` is 2.86 : 1, uses `ink` (13.62 : 1). Contrast is measured against the pixels the ring actually covers, not the control's parent (QA's method, TE-B-471). **Notebook + Calculator, per ground (1.0.10):** paper, wood and sticks: the dark stain `#5e3d14` (`focus`); a dark calculator bezel: `on-strong` `#fff8ec`, drawn inside the bezel (the Results card, 1 px out from its screen); anything on a green calculator screen (the sweep bar, its peek, the Calculator screen's windows): the screen's own ink `#1d2a1e` (7.9 : 1 on `rgb(184,192,160)`), and a key a few px from the bezel takes the ring 1 px out so it stays on the screen (on the Calculator screen this includes a window's small Hide and Grow keys, 1.0.11). **The lit place pill (1.0.11):** it is only 2 px taller than its keys, so a ring outside a key lands half on the stain and half on the page; each key's ring sits inside the key, on one ground: the word (Truss, Analysis) on the stain, cream `on-strong`, 1 px in; the 2D / 3D switch half that is on, on its stained knob, cream, 8 px in; the half that is off, on the light track, the dark stain `#5e3d14`, 6 px in. Never removed, never only a colour change. | | | planned #218 |
| ART-S6 | **Picked differs from unpicked by more than colour:** height, shadow and stain all change together. | | | live |
| ART-S7 | **Glued groups:** sticks in one bar share edges; only the outer corners are rounded (4 px top, 1 px bottom). | Top bar, segmented pickers, the 2D/3D rocker. | | live |
| ART-S8 | **The 2D/3D switch is an all-wood rocker** cut from one stick: the current half is pushed in and stained, the other half stands up. Icons are burned into the wood. | | | live |
| ART-S9 | **Pixel wood keeps its grain when pressed.** A pressed pixel key is the stained pixel-wood texture (multiply), never a flat fill. | | `--pixelwood-3` × `pixelwood.png` | live (Brian, 2026-10-28) |
| ART-S10 | **Wireframe stick states** (Notebook has its own, ART-S1–S3): hover lifts `translate(-1px,-2px)` with a 3 px `ctl-line` under-edge; pressed sinks `translateY(2px)`, fills `strong` with `on-strong` words and an inset shadow. Both stay inside ART-S2's 1–2 px and ART-S3's 2–5 px. | | | UI Engineer gap G2, TE-B-239 (the values the pieces already use) | planned |
| ART-S11 | **Key levels: main, normal, quiet** (UI-A22, Brian 208 option A with 2a and 3a; TE-B-1141, TE-B-1158). Themes style the hook only: `.btn[data-level="main"]` and `.btn[data-level="quiet"]`; a key with no `data-level` is **normal** and keeps today's look in every theme. `acc`, `ghost` and `sm` are not levels and no level rule reads them. **Main stands out by more than colour** (UI-A17): darker face, bold words **and** it stands (front face or under-edge and shadow), so it still reads in greyscale. **Quiet is flat:** no stick, no texture, no front face, no shadow, no hover lift; a 1 px `ctl-line` outline and `ink` words on the ground it sits on, so the outline meets ART-C6 and the words ART-C1 there. **A level never changes a key's box** (UI-T2): main's edge and shadow are `box-shadow`, quiet's outline is drawn inside the key's existing border width (or as an inset `box-shadow`), padding, font size and line height stay; bold words must still fit (the words never wrap or cut: a key too tight for bold keeps weight 600). **Every level keeps** the ART-S5 ring exactly as its ground gives it, the ART-S2 hover (quiet: fill only, no lift), the ART-S3 pressed look (a main key still sinks 2–5 px and loses its front face and cast shadow, so pressed and standing main differ by height and shadow, not only colour; Brian 3a: if the standing stained key reads as pressed, it stays, and that goes to the board with a Sweep-window shot) and the ART-S4 disabled look. Meaning colours are never a level (UI-A18). Contrast pairs for `tests/themes.test.js` (#265) come with the looks PR. | Main, per theme. **Notebook + Calculator (photo and generated):** an ART-S1 stick stained with the dark stain: top face the wood texture × `#5e3d14` (multiply, grain still shows), front face `#3d2709`, end grain and cast shadow as ART-S1; words `on-strong` `#fff8ec`, weight 700 (9.24 : 1 on `#5e3d14`). Pressed: ART-S3's even stain, `#5e3d14`. **Calculator screen:** the stained pixel-wood key (ART-S9, `pixelwood.png` × `#5e3d14`) standing on its 2 px pixel step; words `#fff8ec`, 700. **Wireframe:** `strong` `#7a4f1c` face, a 3 px `#4e3210` under-edge, words `#fff` 700 (7.09 : 1); pressed as ART-S10 (sinks 2 px, inset shadow, under-edge gone). **Blueprint (sample):** `strong` `#f0b45a` face, a 3 px `rgba(0,0,0,.35)` under-edge, words `on-strong` `#1b1206` 700 (10.02 : 1). Quiet, per theme: transparent face, 1 px `ctl-line`, `ink` words at the theme's normal weight; hover fills `hot`; pressed fills `ctl-bg` and sinks 2 px. Notebook `#946832` (3.63 : 1 on `panel`, 4.62 on `surface`), words `#23262b` (11.25 : 1 on `panel`); Calculator screen, on the green screen, line and words the screen ink `#1d2a1e` (7.9 : 1); Wireframe `#7f8893` (3.59 : 1 on `surface`, 3.14 on `surface-2`), words `#1d232a`; Blueprint `#8fb0dc` (4.72 : 1 on `surface`), words `#f2f6ff` (9.73 : 1). | `[data-level="main"]`, `[data-level="quiet"]` per theme in `themes/`; Wireframe's tokens live in `src/shell.css`, which is not Graphics' file, so its two rules go in the build PR (the Dev Lead places them, Graphics gives the values above) | planned (alpha.12; hook: the Dev Lead's code row after this line) |

## ART-W · Window looks and their controls

A theme option chooses one window look; the controls inside a window are made of the same material as the window (ART-P2).

| # | Window look | Window | Toggles / buttons | Sliders (options, Brian to pick) | Status |
|---|---|---|---|---|---|
| ART-W1 | **Wood tray** (default) | a shallow balsa tray with a fixed-height header | push sticks (ART-S) | **A · stick in a tray** (current): balsa groove, the swept range pencilled in blue, end-grain ends, a stained value block | live |
| ART-W2 | **Paper labels** | a wooden block with paper labels | paper labels; on = an ink bar on the left edge | **C · paper ruler**: ruled paper tape, blue highlighter range, inked [ ] ends, ink pointer | option |
| ART-W3 | **Calculator** | the window is a small calculator; its rows are on the screen | **pixel art only** (UI-T5): pixel-wood keys, 2 px ink border, hard 2 px shadow; pressed = stained and sunk 2 px, with pale ink (`#fff3dc`). This covers **every key on the Calculator screen, the windows' icon strips included** (Drawing, Inputs, View options, Results): each strip glyph is a 9 × 9 pixel drawing or a VT323 character, never a smooth glyph (TE-B-806) | **B · calculator**: dotted pixel track, checker range, [ ] keys, pixel-wood value key | live in the Click-Through |
| ART-W4 | **Tape labels** | wood tray with masking-tape labels | tape labels | **D · tape**: masking tape strip, blue felt-tip range, folded tape flags, push-pin value | option |
| ART-W5 | Every slider option keeps **three different handle shapes** (two range ends, one value), shows the swept band, and shows UI's limit zones (pink hatch for course rules, grey wall for model limits, UI-I2/I3). | | | | live |
| ART-W6 | The slider look is **its own setting**, picked by the person and **not tied to the window look**: **A** stick in a tray (ART-W1), **B** calculator (ART-W3), **C** paper ruler (ART-W2). Default A. Option D (tape, ART-W4) stays an option until Brian picks it. UI lists the setting under ☰ › Look and controls. In a Calculator window, slider B is still pixel art only (UI-T5); A and C never draw on an LCD. | | | Brian, TE-B-147 item 2 (replaces Graphics' 2026-10-28 call and the A2 on TE-B-142) | planned |
| ART-W7 | **Sweep window, icons state:** a square ▶ key (36 px), the count, and the fold keys; no words. | | | Brian, 2026-10-28 | live |
| ART-W8 | **Re-check sheet:** a thick paper block; both choices on one torn scrap with an inked "or", circled in black ink on hover. | | | Brian, 2026-10-27 | live in kit |
| ART-W9 | **Value tag editor:** the calculator pop-up with a joystick and a move bar (UI-I8 sets its size and behaviour). | | | Brian, 2026-10-27 | live in kit |
| ART-W10 | **Walkthrough card** (UI-K6) | a small paper note, taped at one corner, beside what it is about; the sentence in Kalam, the step count ("3 of 9") in the UI font | key cap = an inked key outline drawn on the paper, never a balsa stick on paper (ART-P1); on a Calculator window the target's own pixel key lights | highlight = a pencil ring around the target with the ART-M7 wobble, over a `hot` highlighter wash; reduced motion: drawn once, no pulse | planned #220 |
| ART-W11 | **ⓘ help button** (UI-K6 says where it goes): the round **end of a balsa dowel**, seen end-on: matte, visible end-grain rings, one soft top-left highlight no brighter than the wood (never glossy or glowing), the “i” inked in `--te-ink`. 28 px minimum (UI-A touch target 44 px with the hit area). **Pressed:** it sinks halfway into the page and reads as a half-sphere: it moves 3 px down, its shadow shrinks to a thin line on the top edge, and the highlight goes out (ART-S3). Hover: the ring darkens a little; no glow. Replaces the bright, shiny button. | `data-part="help-button"` | | Graphics' pick (a, dowel end) shipped as a two-way door, All-hands 2026-10-30 item 5a; Brian can swap it | planned |
| ART-W12 | **Pop-up** (value picker lists, the results card's full view, the ⓘ box; UI-W8) | light and temporary, so **paper** (ART-P1): Notebook uses the paper texture with a soft shadow and a 1 px `ctl-line` edge; Wireframe uses `surface` with the same shadow and edge. Never wood, never an LCD (the value tag editor, ART-W9, is the one calculator pop-up). | text in `ink`, 13 px minimum (ART-T2) | | UI Engineer gap G3, TE-B-239 | planned |
| ART-W14 | **Data table** (the Members tab, UI-S6 / UI-W21; any later table) | Rows alternate `surface` and `surface-2` (ART-K3) in every theme; Notebook adds no ruled lines. The header row is `surface-2`, bold, sticky, with a 1 px `line` rule under it (ART-K4); no lines between rows. When the table scrolls sideways the first (Member) column is sticky too, on its row's own zebra colour, with a 1 px `line` edge on its right while scrolled (UI-S6). The sorted column's header shows ▼ (or ▲) after its text in the header's text colour, on that column only; `aria-sort` carries it for screen readers (UI-S6). Text 13 px minimum (ART-T2); numbers right-aligned in the mono font. The table is a grid (UI-S6): the focus ring is 3 px `focus` (ART-K17), drawn inside the focused **cell**, and the row that holds it is lit with `--te-hot`, as is a hovered or picked row (UI-H4). T and C are a letter plus the word, in the tension and compression meaning colours (ART-K6), never colour alone. A **use bar** is 48 px wide: its track has a 1 px `line-soft` edge (never plain `surface-2`, which vanishes on a striped row), its fill uses only the pass, fail and zero meaning colours (never the course-rule pink, ART-K16), and the number always sits beside it. | `data-part="table"` | UI Engineer gap G11, TE-B-339, TE-B-347 | planned |
| ART-W15 | **Model-values note** (UI-W24, beside the Material inputs) | A printed caption, not a paper note: UI text in `muted`, 13 px minimum, no handwriting, tape, icon or colour. It is always shown, in every theme, so it follows ART-C1 (4.5 : 1 on its panel). The words are Physics' and one string in the program serves every place (UI-W24). | | TE-B-342, UI-W24 | planned |
| ART-W13 | **Tabs** (UI-S6) | Notebook: a **glued stick group** (ART-S7), the picked tab pressed (ART-S3). Wireframe: flat segments that each keep a 1 px `ctl-line` edge on `ctl-bg` (an unpicked tab must still read as a control, ART-C2); the picked tab is `strong` on `on-strong` and sunk 2 px. Words 13 px minimum (ART-T2). | `data-part="tab"` | | UI Engineer gap G4, TE-B-239 | planned |

## ART-D · The drawing

| # | Rule | Values | Source | Status |
|---|---|---|---|---|
| ART-D1 | Member colours, widths and the C/T/0 labels come from the app; a theme may change the page, grid, joint symbols, supports, dimension lines and value tags only. | | ART-K14, UI-T2 | live |
| ART-D2 | **Picked member:** a halo in `--te-mem-hi` 4.6 × the line width, an ink outline 2.1 ×, the member colour 1.3 ×, ink rings (r = 2.2 × width) on both joints and its number in an ink flag; other members fade to `--te-mem-dim`. | Notebook + Calculator: yellow highlighter `#ffe14d`, ink `#2b1a0a`, others at 85 %. Comparison: Motion Lab `pip-art.html`. | Click-Through notes 2026-10-27; UI-D5 | live in the Click-Through |
| ART-D3 | **Books** are drawn as hardback books (cover colour, page edges, spine band). **The wood pile** is a bundle of square sticks seen end-on with end-grain rings and two twine loops. They never look alike. | `books.svg`, `woodpile.svg` | UI-D3 | live in the Click-Through |
| ART-D4 | No label is drawn twice: when UI's ✎ tag names the load, `books.svg` carries no text. | | UI-D6 | live |
| ART-D5 | **Value tags** on the drawing are small balsa tags (current) or, when edited, the calculator pop-up (ART-W9). | `data-part="value-tag"` | | live |

## ART-H · Pictures and hooks

Pictures are SVG and ship only in **built-in** themes for 1.0 (UI-T3). Every picture uses the hooks below; UI-T4 states the same hooks from the UI side.

| # | Rule | Hook | Source | Status |
|---|---|---|---|---|
| ART-H1 | Each category picture is `pictures/<category id>.svg`, viewBox `0 0 300 120`, class `te-catpic`, with `role="img"` and an `aria-label`. Ids: `shape`, `geo`, `sup`, `load`, `sticks`, `mat`, `rules`, `d3`, plus `topchord-note.svg`. | | #129 | live in the Click-Through |
| ART-H2 | Every part that belongs to an input is a group `<g data-in="key …">` holding the part twice: first a `.hl` copy (the highlighter underlay), then the drawn copy. The page adds class `lit` to the hot input's groups. | `pictures.css`: `.hl` stroke 10, lit = `rgba(255,153,51,.55)` | #129 | live |
| ART-H3 | Books in `load.svg` are groups `book1`, `book2`; for more books the page stacks copies of the last group, offset `translate(2·n, −9·n)`. The mass label sits outside the book groups and reads "2.5 kg in all". | `g[data-in~="book1"]` | UI-I6, UI-I7 | live |
| ART-H4 | **Tilt in `d3.svg` is a shear, not a rotation.** Near truss: `data-lean="right"`; far truss: `data-lean="left"`; both `data-lean-origin="center bottom"`, `data-lean-shear="1.34 0.82"`. With T = tan(tilt): right = `matrix(1,0,−1.34·T,1+0.82·T,0,0)`, left = `matrix(1,0,1.34·T,1−0.82·T,0,0)`, `transform-box: fill-box`. Top bracing: `data-lean="in"`, `data-lean-matrix="3.84 2.34 145.8 88.8"` → SVG attribute `matrix(1,0,3.84·T,1−2.34·T,−145.8·T,88.8·T)`. | | UI-T4, UI-I6 (ui-spec 1.2, #266, point here) | planned #215 |
| ART-H5 | Drawing pictures: `pictures/woodpile.svg` and `pictures/books.svg`, class `te-drawpic`, `data-pic="woodpile"` / `"books"`; drawn at the size the drawing sets, viewBox kept and centred. Missing = the built-in shapes. | | UI-T4 | live in the Click-Through |
| ART-H6 | SVG pictures contain no script, no `on*` attributes, no `foreignObject`, no external `href`, no embedded raster images, and only these fonts: the theme's hand font via class `hand`. | | White Hat TE-B-014 | live |

## ART-I · Icons

| # | Rule | Values | Status |
|---|---|---|---|
| ART-I1 | One SVG sprite per theme (`icons.svg`), symbols `i-<name>`, 24 × 24 viewBox, hand-drawn strokes 1.8–2 px, round caps and joins, `currentColor`, filled dots only via class `fill`. Each symbol has a `<title>`. | 25 icons today: menu, back, help, info, shrink-l, shrink-r, expand, full, grip, close, pip, sweep, edit, run, export, files, home, truss2d, truss3d, chart2d, chart3d, dims, forces, deformed, nodes | live in kit |
| ART-I2 | An icon is never the only label for a control a screen reader reaches: the button keeps `aria-label` (UI-T2). | | live |
| ART-I3 | Icons on pixel wood or an LCD are drawn on the LCD pixel grid (no anti-aliased curves at < 24 px). | | live |

## ART-X · Textures and image assets

| # | Rule | Values | Status |
|---|---|---|---|
| ART-X1 | **Formats:** photos and painted textures `.webp` (quality 80, no alpha unless needed); pixel art `.png` (indexed, `image-rendering: pixelated`); pictures and icons `.svg` (built-in only, ART-H6). No GIF, no JPEG in shipped themes. | | live |
| ART-X2 | **Sizes:** tiles are powers of two or the size they're drawn at (paper 512 × 512; balsa side 827 × 144; top face 400 × 79; end grain 256 × 256; pixel wood 96 × 24). Photos ≤ 1600 px on the long side. | | live |
| ART-X3 | Every tile is **seamless** in the direction it repeats; a stick texture repeats only along the grain. | | live |
| ART-X4 | **Budget:** a whole built-in theme (CSS, images, pictures, icons, fonts excluded) is **under 400 KB**; Notebook + Calculator is about 154 KB today. Fonts are shared between themes and counted once. | | live |
| ART-X5 | **Names:** lower-case, hyphens, what it is then a variant: `photo-balsa.webp`, `photo-top.webp`, `endgrain-2.webp`, `calc-te.svg`. No spaces, no version numbers in file names (the spec's change log carries versions). | | live |
| ART-X6 | Images are referenced only by relative file names inside the theme folder. No `http(s)` URLs, no `@import`, no data from another site. | | planned #221 (the Click-Through copy still `@import`s Google Fonts; ART-T1 removes it) |
| ART-X7 | **Photo wood** is the default in light mode (Brian's photos of real balsa). Generated wood (made from the colour tokens) is the dark-mode wood and the fallback when a photo is missing. | | live |
| ART-X8 | **Higher-quality photos** of the stick side, top face and the TE cut end replace the current ones when Brian supplies them (#134). The file names stay the same. | | blocked #134 |

## ART-M · Motion

UI owns **when** something moves (UI-M); this section owns **how**. Every motion has an off switch and a reduced-motion version (UI-M6). The numbers below are Brian's picks in the Motion Lab and are the defaults.

| # | Rule | Values (defaults) | Reduced motion | Source | Status |
|---|---|---|---|---|---|
| ART-M1 | **Scene transition** (Truss ↔ Analysis, Notebook + Calculator): the sweep line grows into the calculator and the paper slip zooms back, as **one damped spring** (no stop-then-bounce), with no flashes or black frames; the screen never shows what's behind it. | length **1000 ms, both directions**; anticipation 16 %; overshoot 8 %; stiffness 7; smear 1; ghosts 3; gap 0.06; dot delay 150 ms; dot time 1800 ms | 150 ms cross-fade | Brian, Motion Lab 2026-10-26; length both ways confirmed by Brian 2026-10-28 (TE-B-102) | planned #143 |
| ART-M2 | The spring is a damped step response: ζ from the overshoot, `ζ = −ln(os) / √(π² + ln² os)`, ω = stiffness, with a smoothstep tail over the last 8 % so it lands exactly. After landing the screen is clamped so it never pulls back past the edge. | | | Motion Lab `springX` | planned #143 |
| ART-M3 | **Restless bridge** (how it moves; this rule holds the numbers, UI-M2 says when it runs and points here): the whole bridge wiggles; the part about to change shakes more; the ✎ tag pops and stains brown; a handwritten note appears. | mode **warn**; wiggle 50 %; changing part 120 %; shake 1.6 s | no wiggle; the change just happens | Brian, 2026-10-27 | planned #144 |
| ART-M4 | **Value tags put away** (when the view changes): tags fly to the Drawing window along an arc and shrink. | 650 ms each, 70 ms stagger, arc 70 px, lift 6 px, overshoot 6 %, stiffness 8, size 30 %, spin 14°, fade 70 %, nearest first, reverse on return | instant | Motion Lab | planned #143 |
| ART-M5 | **Press:** 120 ms ease-out. **Panel open/fold:** 280 ms. | `--t-press`, `--t-panel` | instant | | live |
| ART-M6 | **Chart dots** plot right to left like a TI-84, in LCD cells; the dot size and the LCD pixel size are separate settings. | dot 6 px; LCD pixel 3 px (choices 2, 3, 4, 6, 8) | dots appear at once | Brian, 2026-10-26 | planned #211 |
| ART-M7 | **Undo mark:** a hand-drawn red circle, redrawn with a new random wobble on every hover. | | static circle | Brian, 2026-10-27 | live in kit |
| ART-M8 | **Settled:** the scene transition lasts 1000 ms in both directions (ART-M1). UI-M5 points to ART-M1 for the length. The 100–6000 ms tuning ships to users (ART-O5). | | | Brian 2026-10-28 (TE-B-102) | settled |

## ART-O · Theme options (settings inside one theme)

All live under ☰ › Look and controls › Theme (UI-A16). They change looks only.

| # | Option | Values | Default | Status |
|---|---|---|---|---|
| ART-O1 | Wood | photo · generated | photo (dark mode: generated) | live in kit |
| ART-O2 | Window look | tray · calculator · paper labels · tape labels | tray | live in kit; calculator in the Click-Through |
| ART-O3 | Favicon. **The tab icon is one of four, picked at random on each page load** (Brian, decision 72a, FVL TE-B-757): A pixel b · B cream b · C truss b · D TE mark. It stays the same for the whole visit and never changes while the page is open. It is not a setting the person picks. Large icons (180 px home-screen, About) may keep A. Files: `docs/art-website-pack/favicon/four/` (SVG, and PNG at 16, 32, 48 and 180). | A · B · C · D, at random | random per page load | planned (Dev Lead wires it as data: icon links, as in TE-B-317) |
| ART-O4 | LCD pixel size; chart dot size | 2–8 px; 2–12 px | 3 px; 6 px | live in kit |
| ART-O5 | Motion tuning (ART-M1–M4 numbers), with Reset to defaults. Values are clamped to 100–6000 ms, and anything missing or not a number falls back to 1000 ms (White Hat; UI review of #272). Ships to users under ☰ > Look and controls > Theme; 1000 ms is the default, and a click or key during a transition jumps to its end (UI-M5). (Future Vision Lead A2, TE-B-102; Brian can overrule at sign-off.) | | Brian's picks | live in the Motion Lab |
| ART-O6 | Slider look (ART-W6) | A stick in a tray · B calculator · C paper ruler | A | planned #215 |

## ART-A · Asset register

Every shipped file of the built-in Notebook + Calculator theme, and the rules that use it. Paths are relative to `themes/notebook-calc/`.

| File | Size | Rules |
|---|---|---|
| `notebook-calc.css` (Click-Through build) / `theme.css` (kit build) | 25 KB / 92 KB | all |
| `paper.webp` | 3.7 KB | ART-K13, ART-W2 |
| `photo-balsa.webp` | 6.7 KB | ART-S1, ART-X7 |
| `photo-top.webp` | 1.5 KB | ART-S3 |
| `photo-endgrain.webp` | 7.1 KB | ART-S1, ART-W1 |
| `balsa.webp`, `endgrain.webp` | 2.9 KB, 3.4 KB | generated wood, ART-C4 |
| `lcd.png` | 11.3 KB | ART-W3 |
| `pixelwood.png` | 0.2 KB | ART-W3, ART-S9 |
| `plastic.webp` | 4.7 KB | calculator bezel |
| `pictures/shape.svg`, `geo.svg`, `sup.svg`, `load.svg`, `sticks.svg`, `mat.svg`, `rules.svg`, `d3.svg`, `topchord-note.svg`, `pictures.css` | 1–14 KB each | ART-H1–H4, ART-H6 |
| `pictures/woodpile.svg`, `books.svg` | 6.9 KB, 0.9 KB | ART-D3, ART-H5 |
| `icons.svg` | 4.9 KB | ART-I1 |
| `favicons/calc-te.svg`, `calc-ok.svg`, `calc-smile.svg`, `end-hand.svg`, `end-calc.svg` (kit only; replaced by the four below) | 1–13 KB | ART-O3 (old) |
| `docs/art-website-pack/favicon/four/{a-pixel-b,b-cream-b,c-truss-b,d-te-mark}.svg` and `-16`, `-32`, `-48`, `-180.png` | 0.3–35 KB | ART-O3 |
| `textures/balsa-*.webp`, `endgrain-1..3.webp` (kit build) | 1–11 KB | ART-S1, ART-S3 |
| `preview.webp` | 20 KB | theme picker thumbnail |
| `textures.js`, `settings.js`, `hand.js` (kit build only) | 9 / 12 / 3 KB | prototype code; replaced in the app (see art-implementation.md §4) |

---

## Build steps and the rules they must meet

| Step | Issue | Must meet |
|---|---|---|
| 2 · Truss 2D full screen | #209 | ART-D1–D5, ART-S1–S10, ART-W1, ART-C1–C3, ART-I1–I3, ART-M7 |
| 3 · Sweep bar, results card, PIP | #210 | ART-D2, ART-W7, ART-W3 (results strip) |
| 4 · Analysis full screen | #211 | ART-M6, ART-C5, ART-W14 |
| 8 · Inputs screen | #215 | ART-H1–H4, ART-H6, ART-W5, ART-W6, ART-O6, ART-K16, ART-W15 |
| 11 · Keyboard and screen readers | #218 | ART-S5, ART-I2 |
| 13 · First-time tour | #220 | ART-M3, ART-W10 |
| 14 · Themes and OG | #221 | ART-P1–P6, ART-K1–K17, ART-C1–C4, ART-C6, ART-S11, ART-T1–T3, ART-W1–W9, ART-W11–W15, ART-X1–X7, ART-O1–O6, ART-H5 |
| Transitions | #143 | ART-M1, ART-M2, ART-M4, ART-M5 |
| Restless bridge | #144 | ART-M3 |

## Coverage: rules not yet cited by a build issue

| Rules | Issue that should cover them | Note |
|---|---|---|
| ART-K14 (fail colour) | #258 | `--bad` in `src/ui.html` is red `#b4232a`; the decision is magenta + ✕ |
| ART-K17, ART-S5 (focus ring) | #288, TE-B-396 | `--te-focus` is not in `src/shell.css` or the theme files yet; the ring still uses `--te-accent` (1.58 : 1 on Wireframe `hot`) |
| ART-T1, ART-X6 | #221 (and TE-B-026) | self-hosted fonts; drop the Google Fonts `@import` |
| ART-H4 | #215 | conflict with UI-T4 closes when #266 (ui-spec 1.2) merges |
| ART-M8 | none (decision record) | settled 2026-10-28; ART-M1 carries the 1000 ms |
| ART-C7 | RMA-25 (TE-B-836) | the no-result mark ⟂ on inputs-only charts; Graphics reviews the mark on that PR |
| ART-X8 | #134 | waiting on Brian's photos |
| ART-S11 | none yet: the build PR that sets `data-level` from ui-spec's Key levels table (BluePeachDev or the UI Engineer, alpha.12), then the looks PR in `themes/` (Graphics, `security: boundary`) | then step 14 (#221) |
| ART-W2, ART-W4, slider options C and D | #221, after Brian picks | options only |

## Change log

- **1.0.14 · 2026-12-04** New companion doc [art-coverage.md](art-coverage.md): the coverage map for every ART- rule, first pass on balsaPixel-1.0 at 8bb703f (TE-B-1247, Brian 12-03 1a). No rule changed.
- **1.0.13 · 2026-12-03** New ART-S11: the looks for ui-spec's UI-A22 key levels (Brian 208, option A with 2a and 3a; TE-B-1141, TE-B-1158; the hook TE-B-1157). Themes style `.btn[data-level="main"]` and `[data-level="quiet"]` only; no `data-level` is normal and unchanged. Main: dark-stained standing stick with bold cream words in the Notebook looks (`#5e3d14`, `#fff8ec`, 9.24 : 1), the stained pixel-wood key on the Calculator screen, `strong` with an under-edge and bold words in Wireframe (7.09 : 1) and Blueprint (10.02 : 1). Quiet: flat, a 1 px `ctl-line` outline and `ink` words, no texture, shadow or lift. A level never changes a key's box (UI-T2) and keeps the ring (ART-S5), hover, pressed (ART-S3) and disabled (ART-S4) looks. Build step 14 and Coverage add ART-S11. No rule removed.
- **1.0.12 · 2026-12-02** ART-S1: a stick's words sit on its lit top face (Brian's look bug TE-B-1077: in the ☰ menu the words were centred on the whole stick and ran onto the dark front face). Notebook + Calculator (photo, generated and Calculator screen): text sticks `.s-b` get padding 0 / 12 px (32 px stick) and `.s-b.sm` 0 / 11 px (28 px stick); the joined option sticks (`.seg`) go from 7 / 9 to 2 / 14 px. Measured at 1366x900 on the real pixels: the menu's 28 px sticks had the label's middle 5.6 px below the top face's middle and its bottom 5.2 px into the front face; now 8.5-9.5 px from the top, ending 16.5-17.5 px (the front face starts at 16.8). Pushed-in sticks (`.dark`, `aria-pressed`, `.seg .on`) and the pixel keys (the sweep bar's screen, the Calculator screen's windows) are left as they are. Every button's box is the same size and in the same place in all three themes, light and dark (UI-T2), so the focus ring (ART-S5) and the pressed state are unchanged. Not changed: the 40 px top-bar icon keys (☰ ← ‹), whose glyphs sit 3.5 px low; that is a smaller follow-up. Spec rules met: ART-S1, ART-S3, ART-S5, ART-P4.
- **1.0.11 · 2026-11-28** ART-S5: Notebook + Calculator's lit place pill (Truss or Analysis, and its 2D / 3D switch) gets a ring on one ground per key, inside the key (UI Designer TE-B-866 SHOULD 1, QA TE-B-867 (1), alpha.9 gate item 16). The word: cream `on-strong` on the stain, 1 px in. The switch half that is on: cream on its knob, 8 px in. The half that is off: the dark stain `#5e3d14` on the light track, 6 px in. Before, the theme's offset-4 stain ring landed on the stain and the page, about 1.95 : 1 median. Calculator screen: a window's small Hide and Grow keys take the screen-ink ring 1 px out, like the strip and sweep keys, so its top side stays off the bezel (QA TE-B-867 (1)). Still the same 3 px dashed ring; nothing moves (UI-T2). Spec rules met: ART-S5, ART-K17, ART-C6.
- **1.0.10 · 2026-11-28** ART-S5, ART-K17: Notebook + Calculator's focus ring takes the colour of each ground it lands on (QA TE-B-842, the MUST on #566; Dev Lead TE-B-841). Paper, wood and sticks: the dark stain `#5e3d14` (ART-K17's Notebook value, was `#8a5a2b`). The Results card's bezel: cream `on-strong`, drawn inside the bezel. The green screen (the sweep bar, its peek, the Calculator screen's windows): the screen ink `#1d2a1e`, with the sweep keys' ring 1 px out. Measured at 1366x900 on the real pixels (medians, before → after): ☰ 2.63 → 4.35, Drawing's fold 2.69 → 4.42, the Results card 2.87 → 13.07, the sweep keys 2.67-2.90 → 8.7-8.8, Sweep settings in #566's peek 2.90 → 7.25. Still the same 3 px dashed ring; nothing moves (UI-T2). New ART-C7: the no-result mark ⟂ for UI-I10 (two ink strokes in the dot's box, never a glyph; TE-B-841). Spec rules met: ART-S5, ART-C6, ART-K17, ART-P4.
- **1.0.9 · 2026-11-27** ART-W3: on the Calculator screen the windows' icon strips are pixel keys too (Brian 12:04, 2a, TE-B-806). The Drawing strip (✎ Σ F ◌ # № ∿ and the 3D ⊞ ⊡), the Inputs strip (1–4), View options' strip in Analysis (⋰ ☰ ⌒ ▤) and the Results and Chart key keys get pixel wood, a 2 px ink border and a hard 2 px shadow. Pressed means stained, sunk 2 px and pale ink, as #549's keys are. Their glyphs are 9 × 9 pixel drawings; F, # and the digits are VT323's own. The focus ring stays Notebook's 3 px dashed ring, 1 px out. Generated wood: the sweep boxes' focus ring is the dark stain `#5e3d14`. Under the unticked swOnN and swVaryOv, the brown ring measured 2.79 : 1 on the grain; the stain measures 4.85 : 1 (QA TE-B-808, ART-S5, WCAG 1.4.11). `themes/index.json`: Notebook + Calculator is noted as the default for a new visitor (Brian 75a, #562). Spec rules met: ART-W3, ART-P5, ART-S5, ART-C1.
- **1.0.8 · 2026-11-27** ART-O3: the tab icon is one of four (A pixel b, B cream b, C truss b, D TE mark), picked at random on each page load. It stays the same during a visit and is not a person's setting (Brian, decision 72a, via the FVL, TE-B-757). The four are in `docs/art-website-pack/favicon/four/` as SVG and PNG at 16, 32, 48 and 180 px. They are drawn exactly as in the decision-72 try-out, and D is byte-identical to today's `favicon.svg`. The asset register lists them. Still to build: the Dev Lead's random pick among data: icon links. Spec rules met: ART-O3, ART-P6.
- **1.0.7 · 2026-11-24** ART-S5: the focus ring takes the colour of the ground it lands on. It is `on-strong` on the bar, its folded tab, a lit place pill and a toast (every theme, Notebook's dashed ring included), including where a ring drawn outside a control lands on the bar. Otherwise it is whichever of `focus`, `on-strong` or `ink` reaches 3 : 1 (OG dark's lit pill: `ink`, 13.62 : 1; FVL TE-B-509; QA TE-B-510b). It is measured against the pixels it covers (QA HOLD TE-B-471, UI SHOULD TE-B-468, FVL TE-B-475). ART-C6 adds `on-strong` on `strong`/`tab` at 3 : 1. This matches the Dev Lead's #474 rule and the lit-pill offset-0 rule now in `shell.css`. A theme may change the ring's line style and offset but never its width below 3 px (UI Designer SHOULD on #485); Notebook's 2 px dashed ring moves to 3 px. Still to build: OG dark's lit pill (`ink`) and Notebook's 3 px width (the toast's Undo ring is built, #497). Spec rules met: ART-S5, ART-C2, ART-C6.
- **1.0.6 · 2026-11-19** Blueprint (sample) controls turn dark: `ctl-bg` `#1d4a85`, `ctl-line` `#8fb0dc` (3.97 : 1), so its light `ink` reads on unpicked choices (8.18 : 1; was 1.08 : 1, #246). 1.0.5's `#6a7ea3` fixed the edge but kept the light face. Theme file changed: `themes/blueprint.css` line 8. Spec rules met: ART-C1, ART-C2, ART-C6.
- **1.0.5 · 2026-11-13** Closes #288's control-edge lines as values: new ART-C6 (Wireframe `#7f8893`, Notebook + Calculator `#946832`, Blueprint sample `#6a7ea3`, all at least 3 : 1) and ART-K7's Notebook value changes from `#a9804a` (2.39 : 1) to `#946832`. New ART-W14 (data table, answers gap G11, TE-B-339, TE-B-347) and ART-W15 (the model-values note's look, UI-W24, TE-B-342). Steps #211, #215 and #221 cite them. No look changes for users until the two theme files take the new values (#288). Spec rules met: ART-C2, ART-K7. **Amended 2026-11-19** (still 1.0.5, before merge): new ART-K17 `focus` token, `#8a5a2b` in Wireframe and Notebook + Calculator, because the amber ring was 1.58 : 1 on `hot` (TE-B-396); ART-S5 uses it; ART-K9 no longer names the ring; ART-C6 adds the focus pairs. ART-W14 takes the UI Designer's two MUSTs and the SHOULD on #430 (focus on the cell, sticky Member column, sort mark) for the FVL's A2 (TE-B-389).
- **1.0.4 · 2026-10-31** Answers the UI Engineer's four art gaps (TE-B-239, TE-B-224 item 3): new ART-K16 (course-rule pink is a meaning colour, `#c8288c`, solid stripes), ART-S10 (Wireframe stick hover and pressed), ART-W12 (pop-up is paper), ART-W13 (tabs are a glued stick group; Wireframe segments keep an edge). ART-K7 Wireframe `ctl-line` is `#7f8893`, 3.59 : 1, which clears ART-C2 (#355, TE-B-232). Build steps #209, #215, #221 cite the new rules.

- **1.0.3 · 2026-10-30** ART-W6: the slider look is its own setting with A, B and C, no longer tied to the window look (Brian, TE-B-147 item 2). New ART-O6 (the setting). ART-O2 no longer picks the slider. A and the Motion Lab's “stick in a tray” are the same slider (ART-W1), so there is nothing to merge. New ART-W11: the ⓘ button is a dowel end with a half-sunk pressed look (two-way door, All-hands 2026-10-30 item 5a, TE-B-203). Build steps 8 (#215) and 14 (#221) now cite ART-O6 and ART-W11.
- **1.0.2 · 2026-10-28** Wireframe `strong` is brown `#7a4f1c` (Brian, TE-B-118, option a); the conflict row is closed and ART-K6a is not needed. New ART-K15: OG is frozen at the v60 look, with its reference (archived Axioms rev 18 and the v60 token sheet) in Drive [30] Art Assets › OG reference (archive). ART-O5 says the 100–6000 ms clamp with a 1000 ms fallback (UI's review of #272). New ART-W10: the walkthrough card's look, which UI-K6 points to (TE-B-138). Step 2 (#209) now cites ART-I3 and ART-M7, and ART-M8 has a coverage row, so the spec report shows 0 uncited rules.
- **1.0.1 · 2026-10-28** ART-M8 settled: 1000 ms both ways (Brian, TE-B-102); ART-M1 says both directions. ART-M3 holds the restless-bridge numbers, UI-M2 points here (TE-B-099). ART-O5 tuning ships to users (Future Vision Lead A2, TE-B-102). ART-H4 notes ui-spec 1.2 (#266) now points to the shear. Added the Wireframe `strong` choice (TE-B-096 X3) as a conflict row in the coverage table (rule 3 SPEC FIRST f).
- **1.0 · 2026-10-28** First numbered art standard. Gathers theme 1.0–1.2 (Motion Lab v1–v14), Brian's notes 2026-10-25 to 2026-10-28, the light/heavy rule and the photo/generated wood decision (Decisions rows 50–58), White Hat's limits (TE-B-014), UI's theme boundary (#109, UI-T1–T6), and the Click-Through notes (PIP member colour, books vs wood pile). Follows the Creative Documentation Standard 1.0.
