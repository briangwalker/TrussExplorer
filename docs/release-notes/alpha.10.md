balsaPixel: Truss Explorer 1.0.0-alpha.10 (pre-release)

New
- Inputs can open as a full-screen page: ⤢ in the Inputs window's title row lays every input out on one page under the top bar, and closing it brings the window back. The drawing's Home view fits the room Inputs leaves, and re-fits when Inputs is folded or restored (#586, #215).

Improved
- In Analysis 3D the View options window and its edge tab never sit under the top bar, open or folded (#495).
- The results card never runs off the screen: when it doesn't fit beside the top bar it moves to the row under the bar, its numbers wrap on a phone, and in 3D it stays clear of the view cube (#568).
- Undo follows what you did: after you open a file or pick a preset, the "Changed" message from before closes on its own and Undo starts from the opened bridge, so it can never put an older bridge's value back; Undo during a sweep works the same way; and a click or key while the page is still loading no longer shows a "Changed" message for the start-up bridge (#501, #510).

Behind the scenes
- Tests: the sweep bar and sweep limits suites run in under half their time with the same checks; the focus-ring check measures the Wireframe 'Analysis' pill too; new layout checks cover the Inputs page, View options, the results card and the Undo message.

Known
- In 3D the view cube can still sit under the top bar's band, with the Drawing / Chart key window over it on a narrow screen (#449; the fix is in review and comes in the next alpha). In the full search a tiny Time limit such as 0.0000001 h is accepted and the run stops after a few designs (#604). The random tab icon (#565) and the saved-state clamp (#560) wait for their reviews.

Results are unchanged: the solver was not touched.
