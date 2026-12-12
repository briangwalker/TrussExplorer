balsaPixel: Truss Explorer 1.0.0-alpha.13 (pre-release)

New
- Point at a dot on the Trade-off or 3D chart, or move to it with the arrow keys, and the small corner window shows that design dashed, as a preview, without loading it. Click it (or press Enter) to load it: a message says "Loaded design ..." with an Undo key, so you can go straight back to the bridge you had (#620).
- Only content can be highlighted now: text and number boxes, tables, the results' full view and Report a bug's details. Titles, keys, labels and the words on the drawing no longer get highlighted by accident. Esc, or one click on an empty part of the picture, clears a highlight without doing anything else (#673).
- With the small corner window open, the bridge drawing keeps the size it has without it. The 'fits' note moves to the top right and the wood pile moves along the floor, so nothing important sits under the window.

Fixed
- "Go back to an earlier bridge" always loads the backup it shows, even if a new backup was saved meanwhile.
- A saved page setting of the wrong kind gets its default when the page loads, so the page always starts (#624).
- A file with no usable save date leaves the date out of its message, instead of showing 1970 or "Invalid Date". A sweep file's data sheet does the same, and its CSV still downloads (#660).
- The full search's Time limit keeps to 0 or 0.01 to 72 hours, and shows hours without an exponent (#604).
- A chart's drag mode, drag unit or the full search's time limit no longer changes a design's bridge code.
- Screen readers: the Design name box and the ☰ menu's pick lists are named by their captions, a pick sends focus back to ☰, and Esc from inside the open ☰ menu puts focus back on ☰ (#641, #665).

Behind the scenes
- The gallery page doubles as a test bench: every piece in each of its states, and a 'Not built yet' list from the UI and art coverage maps.
- ui-spec 1.5.22 to 1.5.29 with a first UI coverage map; art-spec 1.0.15.
- The test run is split into parts that run side by side, so it stays inside GitHub's time limit; the deploy's tests are split the same way.

Known
- Some boxes on the Inputs page still have no name a screen reader can read; they are being named in the next releases (#641).

Results are unchanged: the solver was not touched.
