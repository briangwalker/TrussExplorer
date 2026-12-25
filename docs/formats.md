# Truss Explorer file and storage formats

*Architecture Lead, 2026-10-27 (#149). Status: version 1.1 of this spec (folds in the Math, Physics and White Hat reviews on #178 and board TE-B-014). Code: [`src/formats.js`](../program/src/formats.js). Tests: [`tests/formats.test.js`](../program/tests/formats.test.js) with fixtures in `tests/formats/fixtures/`.*

Everything the Explorer saves, to a file or in the browser, is listed here with its name, its versions and what changed between them. These layouts become the public database's layout later (#16), so change them only through this page.

## Rules for every format

1. **Every file says what it is.** A JSON file has `format` (a name from the table below) and `version` (a whole number). A file with a known `format` and no `version` is version 1.
2. **Old files always open.** Each version change gets an upgrade step in `formats.js` (`UP[kind][n]` turns version n into n + 1). Steps are never deleted, so a file from any version opens in every later release. Each older version has a fixture file and a test.
3. **Upgrades don't guess.** A value an old file never recorded is set to `null`, not invented. (Example: a v1 bridge doesn't say 2D or 3D; the upgrade leaves it unknown and the app works it out from the saved wood, as it did before.)
4. **Newer files open with a warning.** A file whose version is higher than the app knows opens as far as possible, says "made by a newer release", and keeps fields it doesn't understand. (The binary `.tsweep` is the exception; see below.)
5. **Unknown fields are kept.** Upgrading copies everything and only adds or renames what the step names.
6. **Everything from outside goes through one door:** `TrussFormats.open(text)`: parse, clean (text can't become markup, every string is one line with control characters turned into spaces, prototype keys dropped, string length capped), detect, upgrade, check. Nothing in `app.js` parses a file itself. White Hat reviews this door (#125). Every code the door gives back is in [What the door says](#what-the-door-says-warnings-and-errors).
7. **Stored keys are never renamed.** Browser storage keys and IndexedDB stores (table at the end) keep their names forever; old contents are converted on load instead.
8. **No personal details in any file** (Standing Instructions rule 8): no user names, emails or grades. `name` is the design's or sweep's own name.
9. **Bumping a version:** add the upgrade step and a fixture of the old version, raise `KINDS[kind].current` in `formats.js` (app.js reads `FILE_VER` from it), run `node tests/formats/make-fixtures.mjs` to make the new current-version fixtures, update this page, and bump `APP_VER` too if saved results change meaning.

## The formats

| Kind | Extension | `format` name(s) | Current version | Status |
|---|---|---|---|---|
| Bridge ("truss file") | `.truss` since 1.0.0-alpha (TE-B-256); `.bridge.json` still opens, forever | `se310-truss-bridge` (also accepted: `truss-explorer-bridge`) | 2 (v61) | in the app |
| Sweep | `.sweep.json` | `se310-truss-sweep` (also accepted: `truss-explorer-sweep`) | 2 (v61) | in the app |
| Compact sweep | `.tsweep` (gzip, binary) | header `truss-explorer-tsweep`; magic line `TRUSS-EXPLORER-SWEEP 1` | header 1, layout 1 | in the app (#179): ☰ › Save compact sweep; opens through either Open button. Layout spec: [docs/math/sweep-file-format.md](math/sweep-file-format.md) |
| Material | `.material.json` | `truss-explorer-material` | 1 (draft) | checked by `formats.js`; nothing writes it yet (#150) |
| Theme | `.theme.json` | `truss-explorer-theme` | 1 (draft) | balsaPixel themes (#108); a theme from outside the app is data only (see below) |

**Names.** Files written today keep the `se310-truss-*` names so older releases can still open them. New kinds use `truss-explorer-*`, because the app is growing past SE 310 (any material, any bridge). The bridge and sweep files switch to their `truss-explorer-*` names at their next version bump; every name a kind has ever used stays readable forever. *(Brian approved the `truss-explorer-*` naming, 2026-10-27.)*

## Shared header (bridge and sweep, version 2)

Written by `fileInfo()` in app.js.

| Field | Type | Meaning |
|---|---|---|
| `format`, `version` | string, integer | See above. |
| `app` | string | `"SE 310 Truss Explorer"`. |
| `release` | string | The release that saved it, for people: `"v61"` on main, `"1.0.0-alpha.1"` on the balsaPixel line (older alpha files say `"balsaPixel 1.0-dev"` or `"balsaPixel 1.0.0-alpha.1"`). **Free text**: never parse it or compare it as a number. `null` after upgrading a v1 file. |
| `solver` | integer | `APP_VER`: the solver and saved-data version. This is the number to compare: a different `solver` means results may differ, so offer a re-run. `null` after upgrading a v1 file. |
| `savedAt` | string | ISO 8601 time, UTC. |
| `model` | `"2D"` / `"3D"` / null | The analysis model the numbers came from. `null` when an upgraded v1 file didn't say. |
| `bridgeCode` | string | 8 hex digits: FNV-1a of the bridge settings. The same code is printed on the CSVs, the .py and the build documents, so a printout can be matched to its file. `null` after upgrading a v1 file (it isn't recomputed, because the app's own settings list has changed since). |
| `rules` | object | The pass/fail rules the numbers were judged by: `FS`, `bookKg`, `deflLimit` (mm), `minOverlap` (mm), `width` (mm), `envelope` (`"outer faces"`). An upgraded v1 file gets whatever its bridge or sweep context recorded. **Only `FS`, `bookKg`, `deflLimit` and `minOverlap` can be rescaled** (results scale exactly with them); `width` and `envelope` change which designs pass, so two sweeps that differ in them must never be merged or compared as if they matched (Math review). |
| `name` | string | Design or sweep name, as the person typed it. Never uploaded to the public database (#16). |
| `autoName` | string | *Live (#256):* the generated name (`<Word> <Type> <code>`, e.g. `Maple Pratt k3f9`, from `src/names.js`) the design got when it was made. Kept if the person renames the design; the only title the public database shows (#16). Because of that, the server **never accepts free text here**: it rebuilds the name or checks it against the exact pattern (a listed word, a known bridge type, a 4-character base-36 code), and a file whose `autoName` doesn't match opens without it (White Hat, TE-B-014). |

## Bridge file

Version 2 (v61, #154):

```json
{ "format": "se310-truss-bridge", "version": 2, "app": "SE 310 Truss Explorer", "release": "v61", "solver": 35,
  "savedAt": "2026-10-27T17:07:12.000Z", "model": "2D", "bridgeCode": "3a899a02",
  "rules": { "FS": 2, "bookKg": 2.5, "deflLimit": 2, "minOverlap": 5, "width": 60, "envelope": "outer faces" },
  "name": "Design A",
  "summary": { "model": "2D", "wood": 3632.3, "capKg": 18.55, "deflection": 0.1307, "passes": false, "members": 25, "joints": 14 },
  "bridge": { "family": "grid", "panels": 4, "height": 70, "...": "every design input; see below" } }
```

- **`summary`**: what the app showed when the file was saved. `{ "model", "stable": false }` if the design was unstable. It's informational: the app always re-solves.
- **`bridge`**: the app state `S` minus the screen-only settings (`UI_ONLY` in app.js), in the app's units (mm, N, MPa; **density in kg/mm³**). It holds the shape inputs (`family`, `panels`, `height`, `pattern`, `diagLeft`, `vertLeft`, chord shapes and ends, desks and supports, `sticks`, `loads`), `mat` (`b`, `h`, `E`, `sigT`, `sigC`, `rho`, `FS`, `K`), `load` (`mBook1`, `mBook2`, `g`, `nTruss`), `opts` (`deflLimit`, `width`, `crossTies`, `minOverlap`, `tieJoint`), `d3` (the 3D setup: tilt, ties, bracing patterns, sway, imperfections, sections), `doc` (build-document settings), `swOn` / `swVals` (the sweep setup), and **`anaMode`** (`"2d"` / `"3d"`). Unknown keys are ignored when applied (`applyBridge`).
- **Screen settings stay out (RMA-48):** `bigHours`, `c3Drag`, `dragMode`, `dragUnit` and `tradeDrag` are in `UI_ONLY` too, so a chart drag mode, a drag unit or the big run's time limit no longer changes a design's `bridgeCode`, and opening someone else's bridge no longer changes yours. Files saved before this still carry them in `bridge`; they are ignored on open, and the `bridgeCode` written in a file is read, never recomputed, so it stays as saved. A design saved again gets its new code once. **The window layout stays out too (RMA-108, #181):** `shell` (the place you are in, the theme, the windows' states and the OG unlock's use time) is in `UI_ONLY`, so the same bridge has the same `bridgeCode` whether it is saved in Truss or in Analysis, and with any theme. It is left out of the `bridge` in a sweep file and in the browser's kept copies as well. The same rules hold for older files: a `shell` in one is ignored on open, its written code stays, and a design saved again gets its new code once.

| Version | Release | Change | Upgrade step |
|---|---|---|---|
| 1 | before v61 | `format`, `version`, `app`, `savedAt`, `name`, `summary`, `bridge`. No 2D/3D (`anaMode`), no release or rules. Some files also carry `swSel`, `showData`, `histBase`, `free3d` or `topView` in `bridge`, which are ignored. | – |
| 2 | v61 | Shared header added; `bridge.anaMode` added; 3D setup and document settings guaranteed to travel. | `UP.bridge[1]`: header added with `release`, `solver` and `bridgeCode` = null; `model` from `bridge.anaMode` if present, else null; `rules` from `bridge.mat` / `load` / `opts`. `bridge.anaMode` is left out when the file didn't have it, so app.js still infers 2D/3D from `summary.wood`. |

## Sweep file

Version 2 (v61):

```json
{ "format": "se310-truss-sweep", "version": 2, "...": "shared header",
  "name": "Design A sweep", "message": "204 of 365 pass · …",
  "ctx": { "FS": 2, "bookKg": 2.5, "defl": 2, "minOv": 5, "sheet": { "kind": "Sweep", "analysis": "2D", "tested": 365, "total": 365, "rows": ["…"] } },
  "sheet": { "...": "same object as ctx.sheet" },
  "mode": "sweep",
  "settings": { "swOn": {}, "swVals": {}, "swSel": {}, "focus": [] },
  "bridge": { "...": "as in a bridge file" },
  "rows": [ { "idx": 0, "height": 40, "panels": 4, "wood": 3012.5, "capKg": 12.1, "util": 0.41, "D": 0.21, "passes": true, "...": "…" } ] }
```

- **`ctx`**: the rules the sweep was judged by (`FS`, `bookKg`, `defl`, `minOv`) and `sheet`, the data-sheet summary (what was swept, how many tested, 2D or 3D).
- **`mode`**: `"sweep"`, `"pilot"` (a quick first pass), `"full"` (Large search) or `"file"`.
- **`rows`**: one object per stored design. **Required numbers** (a row missing any is dropped on opening, and the app says how many): `wood`, `capKg`, `util`, `D`, `overall`, `side`, `mass`, `height`, `panels`, `members`. Optional numbers: `curve`, `supportOffset`, `ratio`, `overlap`, `topEnd`, `botEnd`, `tilt3`, `width3`. Flags: `passes`, `envOK`, `edgeOK`, `slipOK`. Choices: `family`, `pattern`, `vert`, `bottom`, `topShape`, `claw`, `brace`, `brace3`, `ties3`, `loadShape`, `loadX`, `bookKg`, `swOv`. `idx` is the design's number in the sweep grid.

| Version | Release | Change | Upgrade step |
|---|---|---|---|
| 1 (earlier files) | before v61 | `ctx` = `{ bookKg, FS, defl }` only, no `sheet`. Rows have no 3D columns (`brace3`, `ties3`, `tilt3`, `width3`) or `slipOK`; some have `refined`, or `st_*` / `c_*` columns. | – |
| 1 (later files) | before v61 | `ctx` adds `minOv` and `sheet`; top-level `sheet`. | – |
| 2 | v61 | Shared header added. | `UP.sweep[1]`: header added; `model` from `sheet.analysis` (null if there is no sheet); `rules` from `ctx` (`defl` → `deflLimit`, `minOv` → `minOverlap`); an early file's sheet, if only in `ctx`, is also copied to top level. Rows are unchanged: missing optional columns stay missing. |

## Compact sweep (`.tsweep`)

Specified by the Math Consultant in [docs/math/sweep-file-format.md](math/sweep-file-format.md) (PR #164, updated in PR #196 after the review on #178): gzip, a magic line, one line of JSON header, then 8-byte-aligned binary columns; mergeable through a fingerprint. It reaches the app with #179. Settled in the review:

1. **Name and version field.** Header `format` is `truss-explorer-tsweep` (not `truss-explorer-sweep`, which is a name the JSON sweep may use), with `version` like every other format. `formats.js` knows the kind; a `.tsweep` header outside its binary file is refused (`binary-format`).
2. **Two version numbers.** The **magic line** (`TRUSS-EXPLORER-SWEEP 1`) is the binary layout: an unknown one is **refused**, the one deliberate exception to rule 4. The header **`version`** is the header schema: a newer one opens with a warning, and columns the reader doesn't know are skipped (the header lists every column with its offset and length).
3. **Units.** Its `material` block is in solver units (`rho` in kg/mm³), like a bridge file; a material file is SI (kg/m³).
4. **Fingerprint** = `{ solver, model, base, material, width, envelope }`. Only the four rescalable rules stay outside it (see the shared header).
5. **The bytes door** (#179, for White Hat #125): `openBytes(buf)` checks the magic line, gunzips with a **cap on the unzipped size**, checks `rows` against every column length, and passes the header JSON through the same `cleanData` as every other file, since `sweep.dims` holds strings that reach the screen.

### How the app writes and reads it (#179)

`formats.js` holds the codec (ported from Math's reference) with two entry points:

- **`toTsweep(sweepDoc)`** takes the same document a `.sweep.json` holds and returns `{ bytes, rows, dupes }`. *Save sweep file* still writes `.sweep.json` (older releases and main can read only that); *Save compact sweep (.tsweep)* writes this. On the course sample sweep (23,917 designs) it's 18.1 MB → 0.67 MB.
- **`openBytes(bytes)`** is the bytes door. It returns what `open()` returns for a sweep (`kind: 'sweep'`, a version-2 sweep document, rows through `cleanRows`), plus `binary: 'tsweep'`, so the app opens both kinds the same way. The file picker sends any file starting with the gzip bytes (`1f 8b`) here; no JSON file starts with them.

What the app puts in the file:

| Spec part | What the app writes |
|---|---|
| `sweep.dims` | Every input key the rows carry (anything that isn't a result), with the values the rows use, numbers ascending. `sampling` is `{ "method": "rows", "tested": n }`: the stored rows are exactly the designs tried. A design that appears twice is stored once (`dupes`). |
| `base`, `material` | The bridge without its material, name, sweep settings or swept inputs; the material without `FS` (a rule, so outside the fingerprint). |
| `rules` | The rules the results were judged by: the sweep's own `ctx` wins over the screen's. |
| Spec columns | `wood`, `use` (= `util`), `defl` (= `D`), `overlap`, `flags`, `gov` (0, not recorded yet), `idx`. |
| The app's own columns | Named `x.<row key>`, so other readers skip them (spec: unknown columns are skipped). Numbers are `f32`; true/false are `u8` with `"coded": "bool"` (0 not set, 1 false, 2 true); text is `u8` with `"coded": "list"` and its `values` (0 not set). `x.order` keeps the rows' order. They carry `capKg`, `mass`, `overall`, `members`, `side`, `passes` and the shape names, so a reopened sweep shows exactly what was saved. A reader using **other** rules still works pass/fail out from the spec columns, as the spec says. |
| `explorer` | The app's own sweep fields: `message`, `ctx`, `sheet`, `mode`, `settings` and the full `bridge`, so *Also load its bridge and sweep settings* works as it does for `.sweep.json`. |

Numbers come back from 32-bit storage rounded to 7 significant digits (whole numbers exactly). The live Large search's candidate number (`idx` on a row) isn't kept.

**Size limits (#296), one set for every door, in `TrussFormats.LIMITS`:** the file itself at most 512 MB, checked before it's read (`too-big`); a `.tsweep` at most 512 MB unzipped; at most 8 million sweep designs in either kind (`too-many-rows`). A **bridge** file has its own cap, `bridgeBytes` = 2 MB: a real bridge is a few KB, so a name ending `.truss` or `.bridge.json` is refused before it's read, and any file whose content is a bridge is refused after parsing. A file with **any other name** over 2 MB is read only if its first 64 KB (`PEEK_BYTES`) hold a sweep's `format` field, or it is gzip (a `.tsweep`); every sweep the app saves starts that way. Otherwise it is refused unread (`headMayBeBig`, TE-B-343), so a big bridge renamed `.txt` never gets parsed. A **theme** or **material** file has its own cap, `themeBytes` = `materialBytes` = 64 KB (tokens and numbers only; images and fonts are named, never inside), refused after parsing by what the file is (WH-I8). They are set so that no file that opens today is refused (rule 4i): 512 MB is the longest text a browser holds as one string, and 8 million is more than 512 MB of `.tsweep` can hold. They stop a crafted file, not a real one.

Opening: the magic line (an unknown layout is refused: `newer-layout`), gunzip capped at 512 MB (`too-big`), the row count and every column's bounds (`damaged`), the data hash and the fingerprint checked on the header exactly as saved (`changed-data` / `changed-settings` are **warnings**: the sweep still opens, since sweep results are read-only, and the app says so), then `cleanData` on the header before anything from it is used; keys `__proto__`, `constructor` and `prototype` are never set. A newer header `version` opens with `newer-version`. SHA-256 uses the browser's own when the page has it, else a small plain version in `formats.js` (tested against Node's).


## Material file (draft, #150)

One file per material. **SI on disk** (mm, N, MPa, kg/m³). Fields follow the Physics spec on #150 and the Physics review on #178. These were settled before anything writes the format, so it needs no new version.

```json
{ "format": "truss-explorer-material", "version": 1, "savedAt": "2026-10-27T12:00:00.000Z",
  "material": { "name": "Balsa (SE 310 course values)", "source": "SE 310 Project I challenge PDF", "asOf": "2026-10-27",
    "condition": "as supplied in the course kit", "behaviour": "brittle-wood",
    "E": 3000, "sigT": 7.5, "sigC": 4.5, "rho": 160, "sigCperp": null, "sigPL": null, "sigTult": null, "creep": null,
    "sizes": [ { "b": 3.18, "h": 3.18 } ],
    "estimated": [], "sources": {},
    "anisotropy": "grain along the stick", "variability": { "note": "varies by batch" }, "joints": {}, "notes": "" } }
```

| Field | Required | Meaning |
|---|---|---|
| `name`, `source`, `asOf`, `notes` | `name`; `source` warned if missing | Where the values came from. |
| `condition` | – | What the values depend on: `"12% moisture"`, `"printed XY, 90% infill"`. |
| `behaviour` | yes | `brittle-wood`, `ductile-metal` or `polymer`: picks the column curve and the tension check. |
| `E`, `sigT`, `sigC` | yes, > 0 | MPa. `sigT` is yield for metals and plastics, ultimate for wood; `sigC` is crushing or yield. |
| `rho` | yes, > 0 | kg/m³. `materialToMat()` converts it to the app's kg/mm³ (× 10⁻⁹). |
| `sizes` | yes, non-empty | Sections available, `{ b, h }` in mm. Square sticks today; rectangular sticks and strips later without a new version. |
| `sigCperp` | – (> 0 if given) | Bearing strength across the grain, MPa: shoes (#152) and side-bearing joints. Empty until the dent test (#23). |
| `sigPL` | – (> 0 if given) | Proportional limit, MPa: where Euler stops for metals (start of the Johnson curve). If missing, σc/2 for ductile metals. |
| `sigTult` | ductile only | Ultimate tension, MPa (reports the margin past yield). |
| `creep` | polymer only (warned if missing) | `{ factor, duration }`: long-term reduction of E and strength. |
| `estimated` | – | Names of the value fields that are assumptions, not data (e.g. PLA's `sigC`). The app marks them. |
| `sources` | – | `{ field: "source" }`, overriding `source` for one value. |
| `joints` | – | `{ "<joint type>": { "<method>": { tension, shear, slip, source } } }`: tension and shear in N, slip in mm, all optional and ≥ 0. Joint types from #141 (`butt-flush`, `butt-mitre`, `splinted`, `lap`, `double-lap`, `splice`); methods like `wood-cement`, `epoxy`, `weld`, `pin`. |
| `variability` | – | `{ cov: { E: 0.2, … } }` or `{ low: {…}, high: {…} }`, plus a free-text `note` (#53). |

`TrussFormats.materialToMat(material, i)` gives the solver's `mat` object for section `i` (default the first); for the course balsa it equals `C.DEFAULT_MAT`. Library files (balsa, basswood, aluminium 6061-T6, printed PLA) are Dev Lead's follow-up on #150. The fixture `v1-balsa-course.material.json` holds the course values only.

## Theme file (draft, balsaPixel)

Two kinds of theme, with different rules (White Hat, board TE-B-014):

- **Built-in themes** live in `themes/` on the balsaPixel-1.0 branch, listed in `themes/index.json` (`"format": "truss-explorer-theme-index"`, version 1). Each entry has `"format": "truss-explorer-theme"`, `"version": 1`, an `id`, and may point at a `.css` file. They're trusted because they arrive through a reviewed pull request (White Hat checklist). `build.py` packs them into the page and refuses an unknown format or version. Since PR #199, only built-in themes load.
- **A theme from outside the app** (opened, shared, or later from the database) is **data only**, checked by `formats.js`. That is the shared format once Graphics and UI settle the token list (#108, board TE-B-010):

```json
{ "format": "truss-explorer-theme", "version": 1, "id": "graph-paper", "name": "Graph paper",
  "tokens": { "paper": "#fbfaf5", "grid": "#cfe0ee", "ink": "#1d2a3a", "radius": "4px" },
  "fonts": [ "Inter" ], "images": { "background": "paper-grain.png" }, "notes": "" }
```

| Rule | Enforced by `check()` |
|---|---|
| Only `format`, `version`, `id`, `name`, `savedAt`, `tokens`, `images`, `fonts`, `notes` | any other key (`css`, `js`, `script`, `html`, …) is an error |
| Token names are lower-case words with hyphens; values are a colour (`#rgb` to `#rrggbbaa`), a number with an optional unit (`px`, `rem`, `em`, `%`, `deg`) or a short plain word list | `url(…)`, `;`, braces and quotes are refused, so a value can't add CSS or reach out |
| Images are file names in the theme's own folder: `.png`, `.jpg`, `.webp` | no paths, no SVG (it can carry script) |
| Fonts are names of fonts the site hosts | never URLs (the website's CSP stays `'self'`) |

**Opening a theme file (#265, balsaPixel only):** the Open button takes a `.theme.json` like any other file. After `check()`, the shell's door `__shell.loadThemeFile(doc)` runs two more checks in `src/themefile.js`: (a) every text-on-ground pair the file touches keeps its contrast (ART-C1 4.5:1 for text, 3:1 for control edges and the focus ring), using the file's value where it has one and the Wireframe default otherwise, so `transparent`, `#00000000` or ink = surface can't hide text, and every ground the file sets (page, surface, surface-2, panel, panel-peek, ctl-bg, hot) must keep the page's meaning colours visible (the verdict's pass and fail at 4.5:1, the member colours at 3:1), so a theme can't hide what a result says (#197); (b) its display name may not copy a built-in theme's. A file that passes is applied as CSS variables on the Wireframe base, listed in the picker as "<name> (from a file)", and kept **in memory only**: nothing from a file reaches storage, so a reload comes back on the built-in theme (WH-S1). A file whose every value was dropped applies nothing.

**A theme can never change what a result says:** the verdict, the member-force colours and the numbers in the results card are drawn where theme styles can't reach them, and build documents always print with a built-in theme (#197).

## Browser storage (never renamed)

| Where | Key / store | Holds | Versioning today |
|---|---|---|---|
| localStorage | `se310-truss-v5` | The current design and screen settings (`S`). | Converted on load in app.js (`migOv5`, `opts.tieJoint`, `envMeasure` removed). No version number yet. |
| localStorage | `se310-truss-saved` | Saved sweeps for comparing (name, FS, book mass, rows). | None. |
| localStorage | `se310-truss-backups` | Up to 40 earlier bridges `{ when, why, name, sum, bridge }`. | None (`bridge` has the same layout as a bridge file's `bridge`). |
| IndexedDB `se310-truss` (v1), store `big` | key `cur` | The last sweep on screen `{ ver: APP_VER, when, msg, rows, top, ctx, sig, mode }`. | `ver` = APP_VER. An older one offers a re-run. |
| | key `last` | The last Large search result `{ when, msg, rows, top, ctx, sig }`. | None. |
| | key `ckpt` | Large-search checkpoint (typed arrays, BigInts) `{ ver, wv, sig, total, n, k, … }`. | `ver` = APP_VER; `wv` = 2 since v59 (the fair sampler; a checkpoint without `wv` continues the old way and says so). |

**Follow-up (not in this change):** move those load-time conversions into `formats.js` as a `state` kind with its own version, so every stored record has a version and one upgrade path. Nothing is renamed; the record gains a `version` field the first time it's saved.

## What the door says (warnings and errors)

*RMA-46 (TE-B-1271). Taken from `program/src/formats.js` at `8bb703f`; a PR that adds, removes or renames a code in `formats.js` changes this table in the same PR.*

`TrussFormats.open()` (text, the JSON kinds) and `TrussFormats.openBytes()` (a gzip `.tsweep`) return `{ ok, errors, warnings, … }`. An **error** means the file isn't used (`ok` is false); a **warning** means it opens, with a gap. `open()` gets its kind's errors and warnings from `check()`. Codes with `<key>` carry the key after the colon; the keys are listed in the row. The page's sentences for errors are `FILE_ERR` in `src/app/50-files.js`; an error not in `FILE_ERR` gets "That file could not be opened." A theme the door accepts is then checked again by the shell (colour pairs, its name); those codes are the shell's, not the door's, and aren't listed here.

| Code | Error or warning | Kind, door | What it means | What the page does |
|---|---|---|---|---|
| `too-big` | error | any, both | The file is over its size cap: 2 MB for a bridge, 64 KB for a theme or material, 512 MB for anything, or a `.tsweep` that unzips past 512 MB (`LIMITS`). | Refuses it, saying which cap. |
| `not-json` | error | any, open | The text isn't JSON. | Refuses it ("not valid JSON"). |
| `not-an-object` | error | any, open | The JSON is a list, number, text or null, not an object. | Refuses it. |
| `not-truss-explorer` | error | any, open | The object has no `format` the app knows (table above). | Refuses it. |
| `cannot-upgrade` | error | bridge, sweep, open | An older file holds a value its upgrade step can't read, so it can't be brought to the current version (RMA-44). | Refuses it ("could not be opened"). |
| `newer-version` | warning | any, both | The file's version is higher than this release knows (rule 4). | Opens it; a bridge or sweep gets "made by a newer release, so some settings may be ignored". |
| `binary-format` | error | `.tsweep` header, open | A compact-sweep header arrived as plain JSON; it is only valid inside its gzip, through `openBytes()`. | Refuses it. |
| `no-bridge` | error | bridge, open | A bridge file with no `bridge` object. | Refuses it ("has no bridge in it"). |
| `bad-number:bridge.panels` | error for a bridge; warning for a sweep | bridge: open; sweep: both | The bridge's `panels` isn't a finite number, so the app can't clamp it (#222). | Bridge: refuses it ("the number of panels in it isn't a number"). Sweep: opens it and leaves `panels` out of the bridge that "Also load its bridge and sweep settings" applies, which then keeps the panels on screen (RMA-39, RMA-42). |
| `missing:bridge.panels`, `missing:<key>` | warning | bridge, sweep, open | A version 2 file lacks a field a version 2 file always has. Keys: `bridge.panels` (bridge), `release` and `savedAt` (bridge and sweep). | Opens it; no note. |
| `bad-number:bridge.<key>` | warning | bridge: open; sweep: both | One of the bridge's own numbers isn't a finite number, or text that is one. Keys: `BRIDGE_TOP_NUM` in formats.js. | Leaves it out, uses the app's standard value and names it in the note. |
| `bad-value:bridge.<key>` | warning | bridge: open; sweep: both | A pick list holds something that isn't one of its choices. Keys and choices: `BRIDGE_CHOICE` in formats.js. | Leaves it out, uses the app's standard choice and names it in the note. |
| `bad-value:bridge.loads` | warning | bridge: open; sweep: both | `loads` isn't a list, or a load in it lacks a finite number it needs (`x` and `w` for a point; `a`, `b` and `w` for the others) or has a type the app doesn't know. | Leaves that load out, and the note says so. With none left, `loads` is null: the books are used. |
| `fixed-value:bridge.load.g` | warning | bridge: open; sweep: both | The file's gravity is a number other than 9.81. | Always uses 9.81 m/s², and the note says the results can differ from the file's. |
| `bad-number:bridge.<part>.<key>` | warning | bridge: open; sweep: both | A number inside a part of the bridge isn't a finite number, or text that is one. Parts and keys: `BRIDGE_NUM` in formats.js. | Leaves it out and names it in the note. In `mat`, `load`, `opts` and `d3.imperf` the app's standard value is used; `d3.tilt` and `d3.sec` stay as they are on screen. |
| `not-an-object:bridge.<part>` | warning | bridge: open; sweep: both | A part of the bridge is there but isn't an object. Parts: `mat`, `load`, `opts`, `d3`, `doc`. | Leaves it out and names it in the note. `mat`, `load`, `opts` and `d3` get the app's standard values; the `doc` settings on screen stay. A part the file never had gives no warning. |
| `not-an-object:bridge.swSel`, `not-an-object:bridge.swSel.<group>`, `not-an-object:settings.swSel`, `not-an-object:settings.swSel.<group>` | warning | bridge: open (`bridge.` only); sweep: both | The sweep choices, or one group of them, aren't an object. Groups: `SEL_PARTS` in formats.js. | Leaves them out, keeps the choices on screen, and the note says so. |
| `not-an-object:bridge`, `not-an-object:ctx` | warning | sweep, open | The sweep's saved bridge, or its sweep context, isn't an object. | Opens the results; the door adds no note. |
| `not-text:<key>` | warning | bridge: open; sweep: both | A name, message or header field that must be text is some other value (SEC-011). Keys: `name`, `bridge.name`, `release`, `savedAt`, `model`, `bridgeCode` (bridge); `name`, `message`, `bridge.name`, `release`, `savedAt`, `model`, `bridgeCode`, `mode` (sweep). | Opens it and leaves a name or message out, so nothing that can't be shown reaches the page; a `.tsweep` with no usable name is called "sweep" (RMA-41, RMA-44). A header field becomes null, as in a file that never recorded it (RMA-47). A present `release` or `savedAt` that isn't text gets this warning, not `missing:`. |
| `bad-value:solver` | warning | bridge: open; sweep: both | The file's `solver` is neither a number nor text (the app writes a number). | Opens it with `solver` set to null. A `.tsweep`'s fingerprint is still checked on the header as saved (RMA-47). |
| `bad-value:autoName` | warning | bridge, sweep, open | The generated name the file carries isn't one the app could have made (#256). | Opens it and drops `autoName`; it is never shown as a title. |
| `no-rows` | error | sweep, open | A sweep file with no `rows` list. | Refuses it ("has no results in it"). |
| `no-usable-rows` | error | sweep, both | Every row lacked a number the app needs, so none was kept. | Refuses it ("has no usable results"). When only some rows are left out, the file opens and the page says how many (`rowsDropped`). |
| `too-many-rows` | error | sweep, both | More rows than the 8 million the app opens (`LIMITS.rows`). | Refuses it, giving the cap. |
| `not-tsweep` | error | `.tsweep`, openBytes | The bytes aren't a compact sweep: not gzip, no magic line, or a header that isn't ours. | Refuses it ("not a bridge or sweep file"). |
| `no-gzip` | error | `.tsweep`, openBytes | This browser has no gzip reader. | Refuses it and asks for the `.sweep.json` instead. |
| `newer-layout` | error | `.tsweep`, openBytes | The magic line names a layout newer than this release reads. | Refuses it ("a layout this one can't read"). |
| `damaged` | error | `.tsweep`, openBytes | The header or the columns don't hold together (a column outside the data, the wrong length, a missing column, a bad index). | Refuses it ("damaged"). |
| `changed-data` | warning | `.tsweep`, openBytes | The results don't match the hash saved with them. | Opens it, with "changed or damaged after it was saved (its results), so treat its numbers with care". |
| `changed-settings` | warning | `.tsweep`, openBytes | The settings don't match the fingerprint saved with them. | Opens it, with the same note ending "(its settings)". |
| `no-material` | error | material, open | A material file with no `material` object. | Material files don't open in the page yet (#150); an Open button refuses any material file. |
| `bad-number:material.<key>` | error | material, open | A material number that must be above zero isn't. Keys: `E`, `sigT`, `sigC`, `rho` (always); `sigTult`, `sigCperp`, `sigPL` (when given). | As `no-material`. |
| `bad-value:material.behaviour`, `bad-value:material.sizes`, `bad-value:material.estimated`, `bad-value:material.sources`, `bad-value:material.creep`, `bad-value:material.joints`, `bad-value:material.variability` | error | material, open | That part of the material record isn't in the form the spec above gives it. | As `no-material`. |
| `no-source` | warning | material, open | The material doesn't say where its numbers came from. | As `no-material`. |
| `polymer-without-creep` | warning | material, open | A polymer material gives no creep factor. | As `no-material`. |
| `bad-value:id`, `bad-value:tokens`, `bad-value:images`, `bad-value:fonts` | error | theme, open | The theme's `id` isn't a short lower-case id or is a built-in theme's; or its `tokens`, `images` or `fonts` aren't in the form the theme spec above allows. | Refuses it ("could not be opened"); nothing is applied. |
| `not-allowed:<key>` | error | theme, open | The theme has a top-level key outside the theme file's own list (`THEME_KEYS`). Key: the key found. | Refuses it; nothing is applied. |
| `bad-token:<key>` | error | theme, open | A token name the theme spec doesn't have, or a token value with characters a token never uses. Key: the token. | Refuses it; nothing is applied. |
| `dropped:<key>` | warning | theme, open | A known token whose value isn't text, or doesn't fit its kind (colour, size, font). Key: the token. | Applies the theme without that token and says some values were left out. |
| `empty-theme` | warning | theme, open | The theme named tokens, and none was kept. | Applies nothing and says the file sets nothing the Explorer understands. |

## What is tested

`tests/formats.test.js`, in `run_all.sh` and CI:

- Every fixture opens, upgrades to the current version, passes the check, and upgrading twice changes nothing.
- v1 bridge (`Partner_test.bridge.json`), a v1 bridge saved while unstable, and a bridge with no `version` field → v2, with nothing guessed.
- Early v1 sweep (no sheet) and later v1 sweep (the repo's 23,917-row sample) → v2, with no rows lost.
- v61 files open with no upgrade steps and no warnings; a v61 file marked `balsaPixel 1.0-dev` opens the same way.
- A version 3 file opens with a warning, keeps its unknown fields and isn't downgraded.
- Not-JSON, not-an-object, not ours, no bridge, no rows and no usable rows are each refused with their own reason (the app turns each into a sentence).
- Cleaning: markup characters are neutralised, `__proto__` is dropped, row numbers become numbers.
- The draft material file passes the check, bad values are reported, and `materialToMat` gives the course `DEFAULT_MAT`.
- Files in `tests/private/` (git-ignored, Brian's own) all open, with no rows lost. On 2026-10-27, all eight of Brian's saved v1 files did (3 bridges and 5 sweeps, 913 to 36,570 rows).
