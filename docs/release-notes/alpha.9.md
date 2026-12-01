balsaPixel: Truss Explorer 1.0.0-alpha.9 (pre-release)

New
- A first visit opens in the Notebook + Calculator look; a theme you chose before still wins, and the OG look still has to be earned (#562).
- A screen reader hears when a pilot or a full search starts, ends, is cancelled or stops on an error; the step-by-step progress stays silent (#600, #601).
- The Analysis charts say where they stand: "no sweep yet", "out of date", a quick look after a pilot, and dots that appear as designs finish while a sweep runs (#551, #573, #585).
- A design the limits table refuses is left off the result charts, with a count line, a ⟂ mark and a dash in its 3D tooltip; the large search and the pilots give it no result. All of this stays behind ?limits=1 until the limits switch on (#553, #561, #577, #581).

Improved
- Keyboard: Run sweep, a pilot and Cancel search never drop focus to the page, the control that gets focus back scrolls into view with room for its ring, and the full-search dialog keeps Tab inside it and hands focus back (#578, #584, #590, #595).
- Focus rings are never clipped or dimmed, and an edge tab lands focus on the window's Shrink key (#589). In Notebook + Calculator the ring takes the colour of what it sits on, the lit place pill's ring sits on one ground per key, and the Calculator's small window keys take the ring 1 px out (#576, #582).
- Short messages sit in the free part of the screen, clear of the sweep bar and every control (#558), and a message under a resting pointer, or one holding focus, waits (#579, #597).
- Under 1100 px wide the Analysis side windows open as icons and the 2D zoom buttons are never under a window (#550); the sweep bar's ⋯ opens its words as a peek when there is no room (#566).
- The Calculator screen's icon strips are pixel keys, and the sweep box's ring reads on generated wood (#569).
- In Analysis the trade-off chart's view control sits in the pad's home, 12 px in from the edge, with + and − on top of the Chart key (#574).

Fixed
- The sweep bar stays inside the screen after the window narrows, and one Esc closes the Look from list (#571, #532, #533).
- A double-click on the Build documents ✕ or Close no longer opens the Results card behind it (#574, #557).

Behind the scenes
- ui-spec 1.5.14 to 1.5.20 and art-spec 1.0.8 to 1.0.11 (#547, #554, #567, #572, #580, #583, #588, #601; #569, #576, #582).
- Tests: the accessibility suite measures each theme's focus-ring contrast on real pixels and runs axe on the Analysis tabs; a suite timer shows where run-all's minutes go; the ?limits=1 sweep timing check; steadier shell and message tests (#575, #587, #596, #599, #602, #598, #570, #592, #594).

Known
- The top bar can cover the Graph options in Analysis 3D (#495); Undo after opening a file can offer the older bridge's value (#501); the load message can linger after a click or key during loading (#510). The full-screen Inputs page with Home following Inputs (#586), the random tab icon (#565) and the saved-state clamp (#560) wait for alpha.10.

Results are unchanged: the solver was not touched.
