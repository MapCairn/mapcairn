# 0021: A labelled, simpler map interface

Status: proposed. Tracking issue: [#1348](https://github.com/MapCairn/mapcairn/issues/1348).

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

**Layers panel.** Layers come first. A layer that is on shows its switch and status line; its controls, key, feature list, downloads and disclaimer sit in one disclosure. A disclaimer or an error is never only inside a closed disclosure: either keeps it open. Map style follows the layers: the basemaps and Map shape, which leaves Settings. Save image ends the panel. Shapes move to the Draw tool's own sheet.

**Draw and measure.** The measure tool is deleted. The toolbar offers Line, Area, Circle and Point (Line first), the measures, and labelled Add point, Undo, Shapes and Done; Redo and Delete sit beside them as icons, and the point row shows only while a point is selected. Done keeps every valid shape. Focusing or using search does not leave Draw. `showShape("line" | "polygon", points)` is added to the handle and replaces the shape the same call made before; the reference site's WebMCP tool uses it.

**Directions.** Place search, stops, travel mode, Get route, result; then travel time area and the note.

**Public surface.**

| Item                                                                                                                  | In the next minor release             | The one after                                                       | Before, then after                                                 |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Tool `"map-options"`                                                                                                  | alias of the new `"layers"`           | removed                                                             | `tools="map-options"`, `tools="layers"`                            |
| Tool `"measure"`                                                                                                      | shows Draw                            | removed                                                             | `tools="measure"`, `tools="draw"`                                  |
| `MapHandle.showMeasurement`, `MeasureMode`                                                                            | deprecated, draws through `showShape` | removed                                                             | `showMeasurement("distance", points)`, `showShape("line", points)` |
| Core `startMeasure`, `stopMeasure`, `announceMeasureTotal`, the `"measure"` surface and focus target, `resumeMeasure` | deprecated, unused by the SDK         | removed                                                             | no replacement                                                     |
| `tour` option and property, `MountTour*`, core tour exports, `Settings.tourSeen`                                      | deprecated, still works               | removed                                                             | delete the option                                                  |
| Message keys for the tour and the measure tool                                                                        | kept                                  | removed (an old key in a page's language is ignored with a warning) | delete the entries                                                 |

New: a console warning, once, for `layers` without `"layers"`, and for `languages`, `privacyHref`, `notes.privacy` or `about` without `"settings"`. Layout, Map shape's place and the end stack's contents change at once; they are behaviour, not exports, and go in the release notes.

**Ruled out.** Tooltips on the icon column: they do nothing on touch. A command palette in place of the bar ([#175](https://github.com/MapCairn/mapcairn/issues/175) stays separate). Host-chosen bar order or slots: no adopter has asked. Merging the three basemap setters: they differ in what is saved.

**Other issues.** The pin note ([#1092](https://github.com/MapCairn/mapcairn/issues/1092)) goes from the panel in step 2, its key in step 8. The Selection panel ([#118](https://github.com/MapCairn/mapcairn/issues/118)) then belongs after the layers in the Layers panel. Pattern fills (#1086), order and opacity (#176), print (#178) and plan 0007 step 8 (#121) are unchanged.

## Tests

Each step starts with a failing behaviour test:

1. The reference host mounts with no `tour`.
2. A tapped feature shows one heading, the feature's, one close button and Back.
3. The first heading in the Layers panel's content is a layer group; the key is hidden while the panel is open.
4. Each bar button has a visible label equal to its name; at 320 px and 200% text every button is reachable and nothing overlaps (the collision and skeleton specs).
5. Done keeps a valid line; focusing search keeps an unfinished shape; `showShape` twice leaves one shape.
6. Tab order in Directions follows the order on screen, and the result follows Get route.
7. Each option with no surface warns once and names the tool.
8. The API reports lose exactly the names in the table.

Map and interface steps also run the full `npm run e2e` and `npm run a11y`, `review-ui` and `visual-check`.

## Order of work

Steps 2 onwards start after [#1346](https://github.com/MapCairn/mapcairn/issues/1346) merges, which changes the same package.

1. **The reference site drops its tour.** `packages/web` (`mapElementContent`, `startMapPage`, `hostMapElement`, the tour browser specs, tour states in the collision specs), the privacy page and `PRIVACY.md`. The SDK's tour keeps its unit tests.
2. **One panel.** `chrome/Sheet`, `panels/SheetContent`, `panels/PinSection`, the layer card views, `element/sheetProps`, `chrome/MapChrome` (key).
3. **Layers panel.** `layers`, `panels/BasemapPicker`, `panels/SettingsSection`, the Shapes sheet; message keys in English and Afrikaans.
4. **Bar.** A new element in `chrome`, `EndStack`, `MapChrome`, `chromeSettle`, `ChromeSkeleton`, `DESIGN.md` slots.
5. **Draw and measure.** Delete `tools/MeasureToolbar`; `tools/DrawToolbar`, `controller`, `element`, the new handle method (also on the browser route), `packages/web/src/webmcp`, deprecation tags in `core`.
6. **Directions order.** `tools/Directions`.
7. **Tool names and warnings, tour deprecation.** `element/tools.ts`, `validate.ts`, TSDoc tags, `examples`, guides.
8. **After the release that carries the tags.** Remove everything in the table, the tour interface and its layout rules, and the intro hold in the credits. Delete this plan and its entry.

## Documents to update

`DESIGN.md` in steps 2 to 6 and 8; `ARCHITECTURE.md` in 5 and 8; `PRIVACY.md` in 1; the guides that name tools, the tour or measuring (browser route, embed a map, extending, migrate, using the reference site, performance, the task pages) in 5, 7 and 8; the package READMEs where they name a tool; API reports in 5, 7 and 8; product captures after 4.

## Risks

- **Short screens.** A bar costs height. It is hidden under a sheet or toolbar in the sheet layout, and step 4 is not merged until 320 by 568 and 844 by 390 pass at 200% text and in Afrikaans.
- **Long labels.** A label that does not fit wraps to two lines; it is never cut or replaced by the icon alone.
- **Measuring a crossed outline.** Draw refuses a polygon that crosses itself, where the measure tool accepted the points. `showShape` throws a `MountMapError` that says so, and the release notes list it.
- **A deprecated tour over the new layout.** It keeps its slot and its three targets until step 8; its unit tests and the collision rules stay until then.
- **Shared links and saved settings** do not change: measurements were in neither.

## Decided and open

Decided on 2026-12-05: the labelled bar, one panel, Measure folded into Draw, Settings in the bar, fewer floating surfaces and no tour. Reason: unlabelled tools, a mixed panel and two overlapping tools were the main faults found at all three screen sizes.

Open, with a recommendation:

1. **Remove the tour browser specs in step 1, before the SDK's tour is removed?** Yes: the unit tests cover the deprecated code, and keeping the specs means a tour fixture built to be thrown away.
2. **Is Draw's refusal of crossed outlines acceptable for `showShape`?** Yes: one rule for shapes is simpler than a second kind of outline.
3. **Keep `"map-options"` and skip the rename?** No: the name no longer describes anything on screen, and the alias is a few lines for one release.
