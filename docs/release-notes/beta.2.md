balsaPixel: Truss Explorer 1.0.0-beta.2 (pre-release)

The Inputs page gets its full layout, the small view can show more screens, sweeps say exactly what they ran, and much more works from the keyboard and with a screen reader.

New
- The full-screen Inputs page is laid out as eight cards with one row per input. Ranges and choices open in a pop-up, which says how many values will run and why any are left out (#215, #131).
- The small view is named by what it shows. Its ▾ picks what that is, the Inputs page included, and a click swaps it with the main view (#619, #768).
- The Analysis charts start coloured, grouped by panels, until you pick a grouping yourself (#767). Folded, the Chart key shows one swatch per group (#794).
- The sweep data sheet and 'Re-check the pass rules' open from a ▾ beside the sweep bar's count (#217).
- Two early looks, both off unless you turn them on in ☰: 'Restless bridge' (it wiggles and changes itself while you do nothing) and 'Scene transitions' between Truss and Analysis (#143, #144).

Improved
- The 2D and 3D switches in the top bar are the only ones (#759).
- Home fits the whole bridge into the free part of the picture, in 2D and 3D, tall books included (#758, #774, #693).
- The Members list and Design history use the room they have, also in a short window (#211, #753, #918).
- The ✎ tags on the drawing work from the keyboard, and their editor opens above every window (#900, #776).
- Undo: a change message names its input, Ctrl+Z right after Enter does what its Undo does, and one drag is one change (#509, #974, #980).
- Folded windows open beside their tab when you point at it, Esc closes them, and one click keeps them open (#245).
- Pointing at a folded window no longer moves the open small view or the Design history list, and on a narrow page all of that list can be reached by scrolling (#245, #1080, #1084, #1070).
- Point at the folded small view and its picture opens above the windows it crosses, on a solid ground (#1093).
- Folded to icons, the sweep bar shows the number of designs (#1074).
- After a reload, the offer to resume a stopped large search can be seen and pressed (#1067).

Fixed
- A bridge that nothing loads says 'No result'. A sweep no longer counts such a design as passing (#836).
- A sweep uses the inputs it started with, also when you change one while it runs, and is 'Out of date' only when running it again would differ (#217, #780).
- Values in a file or in saved data that aren't usable numbers or choices get the standard value, and a message says so. Gravity is always 9.81 m/s².
- An emptied number box puts the number in use back (#960).
- The .py export writes your numbers in full, so the course script gives the app's own forces (#76).
- Bridge files no longer hold the theme or the window layout, so the same bridge keeps the same code. A design you save again gets a new code once; older files open as before (#181).
- Saving a bridge file keeps the design's name (#1046).
- Keyboard: focus isn't dropped to the page when windows fold or tables redraw, and many more focus rings can be seen, also in a narrow Inputs (#242, #640, #218, #1077, #1092).
- On a phone, the folded small view's tab no longer covers the Sweep tab, and held sideways the sweep bar's words have room (#1085, #1081).
- View options keeps its scroll, and the key you press there stays in sight when the window opens (#1089).
- Screen readers: sweep ranges, Design history's buttons and the window keys say what they are and whether they are open (#993, #934, #242). The 3D bracing keys say their place and state in words (#1076).

Behind the scenes
- ui-spec 1.5.38 to 1.5.76 and art-spec 1.0.20 to 1.0.41, with their coverage maps.
- The tests run in four parts side by side.

Known
- A number outside a box's limits is still accepted; the limits checks switch on in a later release (#420, #421).
- On a page up to about 580 px wide, the › key can make the top bar wider than the page (#1100).
- On a narrow page, Tab can move to a control that lies under the Sweep bar's opened words (#1107).
- On a phone held sideways, the open small view covers 'Zoom in' (#1109).

The solver was not touched.
