balsaPixel: Truss Explorer 1.0.0-alpha.12 (pre-release)

New
- A small window in the bottom-right corner shows your other screen live: the bridge drawing while you are in Analysis, and the other way round. It shows the drawing with its total wood and weight, the numbers only, or just its tab; on a narrow screen it starts as the tab. Drag its grip to move it, and F6 takes the keyboard from window to window, this one included (#644, #619).
- Action keys come in three levels, main, normal and quiet, so the key that does the main job on each screen stands out. The Wireframe look shows them first (#627, #631, #639).
- The browser tab shows one of four Truss Explorer icons, picked at random each time the page loads (#565).

Fixed
- A bridge file whose number of panels isn't a number is refused with a message that says why, instead of half-opening. A sweep file with such a bridge opens its sweep and leaves that bridge out, with a note (#222).
- A design name longer than 40 characters in a file is cut to 40 when it opens, and the note says so (#450).
- A file whose name, message or other header text isn't plain text opens without that text, and a design name that isn't plain text no longer stops the page.
- The ☰ menu no longer closes by itself a moment after you open it, when the page starts a sweep on its own after a file opens or the page loads.
- Focus rings show whole on Run sweep, Sweep settings and the first sweep setting in the Notebook looks, and the OG look's dark mode has a ring that reads.
- A saved visit's numbers stay inside the limits table when the page reloads, and a number of trusses under 1 becomes 1.

Behind the scenes
- The groundwork for previews: the small window can already draw a design dashed, with a NOT LOADED tape, without changing your bridge. Hovering a chart dot to preview it comes in the next alpha (#620).
- ui-spec 1.5.21 and art-spec 1.0.13 to 1.0.14, with a first map of which art rules are built; the file format notes list every warning and error code.
- Tests: new checks for files with odd values, the small window, key levels, the tab icon and the saved-state limits. The test and deploy runs use the newest GitHub action versions.

Known
- In the full search a tiny Time limit such as 0.0000001 h is accepted, and the run stops after a few designs (#604).

Results are unchanged: the solver was not touched.
