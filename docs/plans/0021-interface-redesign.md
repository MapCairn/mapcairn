# 0021: A labelled, simpler map interface

Status: all steps are built, step 8 included. Delete the plan and its entry when the tracking issue closes. Tracking issue: [#1348](https://github.com/MapCairn/mapcairn/issues/1348).

## Goal

A person sees named tools, one panel at a time and one drawing tool that also measures, with less floating over the map. A page names tools after what they show, is warned when an option has nowhere to appear, and no longer gives the map a first-visit tour.

## Ground rules

- Tokens only, IBM Plex Sans, Phosphor icons, one accent, WCAG 2.2 AA, no shadow root, the strict policy and every gesture equivalent stay.
- The credits keep their button, place and first showing. Only the hold on that showing for a tour card goes, with the tour.
- Public names are deprecated in one minor release and removed in the next ("Deprecating and removing an export" in `sites/docs/docs/guides/public-api.md`). A changed behaviour or layout is described in the release notes.
- Delete before adding: each step removes the rules and tests that its change makes unnecessary.

## Design

**Bar.** A private element draws a landmark of labelled buttons: Layers, Directions, Draw, Settings. Each shows only when its tool is named, and there is no bar when none is. In the sheet layout it spans the bottom edge and the bottom slots ride above it; in the panel layout it sits under the search pill, above the panel. An open sheet or the drawing toolbar takes its place in the sheet layout. The end stack keeps what moves the map: compass, Locate me, zoom. Focus targets keep their names (`map-options` is the Layers button). The server skeleton draws the bar in the same boxes. `chooseLayout` still picks the layout, so [#966](https://github.com/MapCairn/mapcairn/issues/966) applies unchanged.

**One panel.** The sheet has one heading and one close button. A feature card, a list of features or the pin card replaces the panel's content under its own title, with Back to the list it came from. The brand row shows in the side panel only. The map key hides while a sheet or panel is open.

**Layers panel.** Layers come first in effect: the panel opens at its top, on one short Map style row and then the layers. The row is a disclosure, collapsed, whose summary names the basemap now shown ("Bright") and which opens to the basemap tiles. Map shape, which leaves Settings, is a Flat and Globe switch on a line of its own directly under the row, outside it, always in view. A basemap that is unavailable gets a note and Try again under the row, outside the disclosure, so a closed row never hides them. A layer that is on shows its switch and status line; its controls, key, feature list, downloads and disclaimer sit in one disclosure. A disclaimer or an error is never only inside a closed disclosure: either keeps it open. Save image ends the panel. Shapes move to the Draw tool's own sheet.

**Draw and measure.** The measure tool is deleted. The toolbar offers Line, Area, Circle and Point (Line first, and the mode Draw opens in; "Area" is the one name for the closed shape), the measures, and labelled Add point, Undo, Shapes and Done (Finish while a shape is unfinished); Redo and Delete sit beside them as icons, and the point row always shows while a shape is selected: Previous and Next as arrows, and Add after and Remove as words, disabled, with one line above them giving the reason, until a point is selected or while the shape is at its fewest points (a circle's row is Smaller, Larger and Centre). Finish or Done is a footer that is always in view, the readout and the Shapes button lead the controls above it, which scroll when the screen is short, and the toolbar stays below the map centre. A tap on a drawn shape with Draw closed opens Draw on it. Done keeps every valid shape. Focusing or using search does not leave Draw.

**`showMeasurement`.** It stays the only method that shows points, and `MeasureMode` stays public. `MeasureMode` moves from `tools/MeasureToolbar` to `element` before that folder is deleted. No core action is added: the call drives the draw reducer's `setMode` and `addVertex`, so the points form an unfinished line (`"distance"`) or outline (`"area"`). It throws for what it throws for today and no more.

| Call                                        | What shows                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| An empty list                               | Draw opens in Line or Area with no shape from the call                                            |
| One point                                   | one point, no measure                                                                             |
| An area of two points                       | the unfinished outline and its length, no area                                                    |
| A crossed area outline                      | the outline with the area the core maths gives, as today; Finish refuses it in words and keeps it |
| A map with neither `"draw"` nor `"measure"` | nothing (a map with `"draw"` alone now shows the points)                                          |
| A drawing already full                      | Draw's "drawing is full" refusal; no shape is added                                               |

A later call replaces the unfinished shape an earlier call made. A person's own unfinished shape is finished first if it is valid and dropped, as a change of shape type drops it today, if not. A shape the person finished stays. Closing Draw drops an unfinished one. Positions in the same place as the one before are merged. The WebMCP measuring tools do not change: they take their totals from the core maths, so the area tool still answers for a crossed outline.

**Directions.** Place search, stops, travel mode, Get route, result; then travel time area and the note.

**Public surface.**

| Item                                                                                                                                      | In the next minor release                                             | The one after                                                       | Before, then after                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------- |
| Tool `"map-options"`                                                                                                                      | alias of the new `"layers"`, warns                                    | removed                                                             | `tools="map-options"`, `tools="layers"`               |
| Tool `"measure"`                                                                                                                          | shows Draw, warns                                                     | removed                                                             | `tools="measure"`, `tools="draw"`                     |
| `showMeasurement`, `MeasureMode`                                                                                                          | kept, pointed at Draw                                                 | kept                                                                | no change                                             |
| `SurfaceKind` `"measure"`, `FocusTarget` `"measure"`, `SurfaceState.resumeMeasure`, `startMeasure`, `stopMeasure`, `announceMeasureTotal` | deprecated, unused by the SDK                                         | removed                                                             | no replacement                                        |
| `SheetSection`                                                                                                                            | no member changes; `"basemap"` is Map style, the row above the layers | no change                                                           | a tour step or caller that names it still lands there |
| `FocusTarget` `"map-options"`, `"settings"`, `"draw"`, `"draw-shapes"`                                                                    | names kept; the first is the Layers button                            | kept                                                                | no change                                             |
| `tour` option and property, `MountTour*`, core tour exports, `Settings.tourSeen`                                                          | deprecated, still works, warns                                        | removed                                                             | delete the option                                     |
| Message keys for the tour, the measure tool and the old button and sheet names                                                            | kept                                                                  | removed (an old key in a page's language is ignored with a warning) | delete the entries                                    |

**A deprecated tour over moved actions.** A step with `target: "measure"` rings nothing. A step that advances on the `"measure"` surface no longer completes by itself, and its Next still moves on. A `projection-changed` step still completes, but a `target` of `"settings"` rings a button that no longer leads to Map shape: the page points it at `"map-options"` with `opens: "basemap"`. A step with no `opens` opens the Layers panel at its top. The release notes say each.

**Warnings**, each once for a map: for `tools` naming `"measure"` or `"map-options"`, for giving `tour`, for a non-empty `layers` when neither `"layers"` nor `"map-options"` is named, and for non-empty `languages`, `privacyHref`, `notes.privacy` or `about` without `"settings"`. The aliases are normalised once, in `element/tools.ts`, so nothing else reads an old name; naming both spellings gives one panel. The browser route behaves the same.

**Ruled out.** Tooltips on the icon column: they do nothing on touch. A command palette in place of the bar ([#175](https://github.com/MapCairn/mapcairn/issues/175) stays separate). Host-chosen bar order or slots: no adopter has asked. Merging the three basemap setters: they differ in what is saved.

**Other issues.** The pin note ([#1092](https://github.com/MapCairn/mapcairn/issues/1092)) goes from the panel in step 2, its key in step 8. The Selection panel ([#118](https://github.com/MapCairn/mapcairn/issues/118)) then belongs after the layers in the Layers panel. Pattern fills (#1086), order and opacity (#176), print (#178) and plan 0007 step 8 (#121) are unchanged.

## Tests

Each step starts with a failing behaviour test:

1. The reference host mounts with no `tour`.
2. A tapped feature shows one heading, the feature's, one close button and Back.
3. The first heading in the Layers panel's content is a layer group; the key is hidden while the panel is open.
4. Each bar button has a visible label equal to its name; at 320 px and 200% text every button is reachable and nothing overlaps (the collision and skeleton specs).
5. Each row of the `showMeasurement` table; a second call leaves one shape; Done keeps a valid line; focusing search keeps an unfinished shape.
6. Tab order in Directions follows the order on screen, and the result follows Get route.
7. Each warning is written once and names the fix; `"layers"` shows the layers.
8. The API reports lose exactly the names in the table, and the host's store removes `mapcairn:tourSeen`.

Map and interface steps also run the full `npm run e2e` and `npm run a11y`, `review-ui` and `visual-check`.

## Order of work

Step 1 starts after [#1349](https://github.com/MapCairn/mapcairn/pull/1349) merges, which edits the same catalogues and host tests. Steps 2 onwards also wait for the pull request for [#1346](https://github.com/MapCairn/mapcairn/issues/1346), which changes the same packages. A step marked breaking has `!` in its title and a `BREAKING CHANGE:` footer.

1. **The reference site drops its tour.** `mapElementContent` and its test, `startMapPage` and its test, `hostMapElement`, `scripts/captureReadmePictures.mjs`; the specs `tour`, `tour-a11y` and `tour-host` are deleted, and `fixtures.ts`, `support/states.ts`, `collision`, `bottomCorners` and `help-about` lose their tour states. `packages/map/e2e/fixture` gains one tour card layout state, which keeps a browser check of the SDK's card until step 8. The `app.tour.*` keys and their Afrikaans stay, being public. The stored `mapcairn:tourSeen` key, the store that reads it and the privacy page and `PRIVACY.md` line about it stay, because earlier visitors still hold it.
2. **One panel.** `chrome/Sheet`, `panels/SheetContent`, `panels/PinSection`, the layer card views, `element/sheetProps`, `chrome/MapChrome` (key).
3. **Layers panel (breaking).** `layers`, `panels/BasemapPicker`, `panels/SettingsSection`, the Shapes sheet; new keys for the panel's title, Map style and the disclosure, in English and Afrikaans. A map with `"settings"` and no layers tool loses Map shape.
4. **Bar (breaking).** A new element in `chrome`, `EndStack`, `MapChrome`, `chromeSettle`, `ChromeSkeleton`; new keys for the bar's landmark and its four labels, in English and Afrikaans, with the old end-stack keys kept until step 8.
5. **Draw and measure (breaking).** Move `MeasureMode`, then delete `tools/MeasureToolbar`; `tools/DrawToolbar`, `controller`, `element`, the browser route, the `"measure"` alias and warning, deprecation tags in `core`; new keys for the labelled toolbar buttons and "Area", in English and Afrikaans.
6. **Directions order.** `tools/Directions`.
7. **Tool names, warnings and tour deprecation (breaking: a new `MapTool` member).** `element/tools.ts`, `validate.ts`, TSDoc tags, `examples`.
8. **After the release that carries the tags (breaking).** Remove what the table marks as removed, the tour interface, its layout rules, its fixture state and the intro hold in the credits. The reference host's store deletes `mapcairn:tourSeen` from a visitor's storage when it starts, and the same pull request removes the line about it from the privacy page and `PRIVACY.md`. Delete this plan and its entry.

## Documents to update

Each step updates what it changes:

- `DESIGN.md` in steps 1 to 6 and 8, `ARCHITECTURE.md` in 5 and 8.
- Guides in `sites/docs/docs/guides`: `browser-route`, `embed-a-map`, `extending`, `migrate-to-the-element`, `using-the-reference-site`, `performance`, `capability-matrix`, `translate-the-sdk`, `serving-layers` and `public-api`; the task pages `draw-shapes`, `translate-the-interface` and `host-on-a-server-rendered-page` (steps 3 to 5, 7 and 8).
- `README.md`, the `core`, `map`, `sdk` and `theme` package READMEs, `.github/ACCESSIBILITY.md` and `docs/guides/repository-reference.md`, `product-captures.md` and `releasing.md` where they name a tool, the tour or measuring; plans 0007 and 0017 where they name the Map options sheet.
- `PRIVACY.md` and the privacy page in step 8; API reports in 5, 7 and 8; product captures after 4.

## Risks

- **Short screens.** A bar costs height. It is hidden under a sheet or toolbar in the sheet layout, and step 4 is not merged until 320 by 568 and 844 by 390 pass at 200% text and in Afrikaans.
- **Long labels.** A label that does not fit wraps to two lines; it is never cut or replaced by the icon alone.
- **A measurement is now a shape.** It can be finished, listed, shared and exported like any other, and a crossed outline cannot be finished. The release notes say so.
- **A deprecated tour over the new layout.** It keeps its slot until step 8, with its unit tests, its fixture state and its layout rules.
- **Shared links and saved settings** do not change: measurements were in neither.

## Decided and open

Decided on 2026-12-05:

- The labelled bar, one panel, Measure folded into Draw, Settings in the bar, fewer floating surfaces and no tour. Reason: unlabelled tools, a mixed panel and two overlapping tools were the main faults found at all three screen sizes.
- The reference host's tour specs are deleted in step 1. Reason: the SDK's unit tests and one fixture state cover the deprecated code.
- `"map-options"` is renamed `"layers"`, with the old name an alias for one minor release. Reason: the old name describes nothing on screen.
- No `showShape` method: `showMeasurement` is pointed at Draw. Reason: it is the smaller change, adopters edit nothing, and no question of refusing crossed outlines arises.

Open: none.
