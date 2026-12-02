balsaPixel: Truss Explorer 1.0.0-alpha.11 (pre-release)

Fixed
- In 3D the view cube keeps its place: it no longer sits under the top bar's band or under the Drawing / Chart key window on a narrow screen. Its Home, turn-left and turn-right keys sit inside the cube's box, a screen reader reads them by name ("Home view", "Turn 90° left", "Turn 90° right"), and pressing one with Enter or Space keeps the keyboard on it (#449).
- With Sweep settings open, the Run sweep and Sweep settings keys are no longer cut off at the top and bottom.
- In the Notebook + Calculator look, the words on a key that isn't pressed sit on its lit top face instead of running onto the dark front face.
- A section of the page you opened or closed stays that way after a reload; the page no longer records a section it opened by itself as your choice (#405).

Behind the scenes
- Tests: new checks for the view cube at four screen sizes, the sweep bar with its settings open, very long text and very large truss counts in a file (#471, #500), and reloading the page.
- The website's deploy now allows its tests 60 minutes, the same as the regular test run, so a slow run is no longer cancelled halfway.

Known
- A bridge file whose number of panels isn't a number can still half-open (#222; the fix is in review and comes in the next alpha). A design name longer than 40 characters in a file still fills the Name box past its limit (#450). In the full search a tiny Time limit such as 0.0000001 h is accepted (#604). The random tab icon (#565) and the saved-state clamp (#560) wait for their reviews.

Results are unchanged: the solver was not touched.
