balsaPixel: Truss Explorer 1.0.0-beta.1 (pre-release)

The first beta: the Inputs page gets its designed layout, and the Analysis screens fit on one screen.

New
- Inputs come in seven groups: Shape, Geometry, Supports, Load, Sticks and material, Pass rules and 3D. The Inputs window lists them in columns. The full-screen Inputs page lays them out as cards (#215).
- In the Notebook + Calculator look, each card on the Inputs page has a picture of its part of the bridge. Point at an input or move to it with the keyboard, and its part lights up in the picture (#215).
- A slider look setting (☰ › Look and controls › Theme): A, a stick in a tray (the default), or B, calculator handles. It changes only the look of the Inputs sliders, never your bridge (#215).
- A short note under the Material inputs: "Balsa model values. Changing them doesn't make the results a real design."

Improved
- Analysis: View options sits on the right on every Analysis screen (#697).
- Analysis > Members uses all the height it has: only the table scrolls, and the page itself never does. Design facts sits above the table. Once you open it, it stays open. On a short screen the tab scrolls as a whole, and the row you are on stays in view (#698).

Fixed
- Screen readers: 43 more boxes on the Inputs page are named by the words shown next to them (#641).
- Saving: the file-name pop-up gives focus back to the key that opened it. Esc closes "No download?" wherever focus is, and Tab stays inside "Save as" (#699).
- Focus rings show whole: in the ☰ dock bar, around the drawing when F6 reaches it, on the Members tab's Download CSV key in the Notebook looks, and on the Inputs group headers (#665, #667, #715).

Behind the scenes
- Each look can carry its own pictures, packed into the page when it is built and checked like the rest of the theme.
- The test bench writes its measurements as text and compares them with a saved baseline.
- ui-spec 1.5.29 to 1.5.37 and art-spec 1.0.15 to 1.0.19, with coverage maps for both.

Known
- A number typed or opened from a file outside a box's limits is still accepted; the limits checks switch on in a later release (#420, #421).
- The "C" mark in the Members table is a little too light to read easily (#393).
- The Inputs cards' pictures are drawn for the Notebook + Calculator look only so far.
- Some number boxes on the Inputs page and window are wider than their numbers need, among them Side trusses and the book size boxes.
- After you open a bridge file, the Load picture can show the old number of books until you change a book box (#734).
- A window resize can move keyboard focus off the Members table to the page (#735).

Results are unchanged: the solver was not touched.
