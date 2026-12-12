# Accessibility statement

MapCairn targets WCAG 2.2 AA for the reference site, the documentation site and the SDK's interface components. This is a target, not a claim of conformance.

## What the project aims for

The design rules in [`DESIGN.md`](../DESIGN.md) say that every gesture has a keyboard or single-tap equivalent, focus is always visible, nothing is conveyed by colour alone, and contrast meets AA in both themes. Controls aim at a 44 px target, and the interface follows `prefers-reduced-motion`, `prefers-contrast` and the browser's text size.

## How it is checked today

- Playwright specs tagged `@a11y` run axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules and the best-practice rules, in the light and dark themes, at six viewports from 320 px to 1920 px wide (`pnpm run a11y`). The required `e2e` check in CI runs them.
- The documentation site's audited pages are checked the same way at 320, 390 and 1280 px, in both themes.
- Other specs measure target sizes and text resizing, and check reduced motion and the more-contrast and forced-colours settings.
- `@mapcairn/theme` calculates colour contrast, and `createThemeStylesheet` refuses a host theme that falls below AA.
- A page with two maps can name each one: `<mapcairn-map>` takes an optional `label` attribute, which is added to the name of each landmark, and `e2e/two-maps.spec.ts` runs axe's landmark and duplicate-id rules over two labelled maps.
- The harmony scanner, part of `pnpm run lint`, fails on a positive `tabindex`, an icon-only button with no name, a removed focus outline and a page that blocks pinch zoom.
- The `review-ui` skill reads interface changes against the design rules.

Automated checks cannot prove conformance.

## What is not done

- No screen reader has been used to check the announcements yet ([#146](https://github.com/MapCairn/mapcairn/issues/146)). They are checked through their live-region text only.
- The map is drawn on a canvas, so its contents are not available to a screen reader as text. The interface offers search by name or coordinates, a readout of the cursor's coordinates and zoom, lists of the features of each layer that is on, and announcements.
- On a page with two maps, an announcement made outside a map (the host's own `useAnnounce`) carries no map name, and the maps share one throttle, so a plain message from one map can be replaced by a later one from the other.
- Basemaps and open data layers come from third parties, and the project does not control their accessibility.

## Checking announcements with a screen reader

The announcer is checked in code (`packages/map/src/ui/LiveRegion/announcer.test.ts` and the mounted-map specs) through the text its two live regions hold. What a screen reader does with that text is checked by a person, with the steps below, and the results are recorded on [#146](https://github.com/MapCairn/mapcairn/issues/146). Nothing here says the check has been run.

**Set up.** Use the reference site's playground at `/map`, or any page with `<mapcairn-map>` and all its tools. Pair one screen reader with one browser, for example VoiceOver with Safari or NVDA with Firefox, and note the versions. Leave speech on and the verbosity at its default. Wait about a second between steps, because the announcer speaks at most one message in 600 ms.

**What to listen for on every step.** The words match the text below (a map with a `label` starts each message with its name, "Pine: ..."); nothing is read twice; nothing is missing; an urgent message (a failure) interrupts and a routine one waits for the screen reader to finish.

| Surface    | Steps                                                                           | Expected announcement                                                                                                 |
| ---------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Map        | Focus the map, press P.                                                         | "Pin dropped at" and the position; the pin card opens and its heading takes focus.                                    |
| Pin        | Choose Clear pin on the card.                                                   | "Pin removed"; focus returns to the map.                                                                              |
| Pin        | Drop a pin, choose Copy coordinates.                                            | "Coordinates copied".                                                                                                 |
| Pin        | Drop a pin, choose Look up address.                                             | Focus moves to the address, which is read; "Address found: ..." or "No address found here" otherwise.                 |
| Search     | Type a place name, wait for suggestions.                                        | "N suggestions" after you pause; arrowing through them is read by the list, not the announcer.                        |
| Search     | Press Enter on a name with one result, then on a name with several.             | "Showing ... on the map."; then "N results".                                                                          |
| Search     | Enter "-26.2, 28.0".                                                            | The coordinate result and its label.                                                                                  |
| Layers     | Open Layers, turn a layer on.                                                   | "... is on." then, when it has loaded, "...: N shown on the map." (both are read; the second waits).                  |
| Layers     | Turn on two layers, choose Turn off all layers.                                 | "2 layers turned off. Undo available".                                                                                |
| Layers     | Choose Undo straight away.                                                      | "2 layers turned back on", then each layer's own load message.                                                        |
| Layers     | Open a link to a page whose `layers` value names a layer that no longer exists. | "1 layer in the link is not available."                                                                               |
| Layers     | Turn a layer on, then go offline.                                               | A load failure that says you are offline, once.                                                                       |
| Settings   | Choose Globe in Layers, then Flat.                                              | "Map shape: globe", then "Map shape: flat".                                                                           |
| Settings   | Choose another basemap.                                                         | "Basemap changed to ...".                                                                                             |
| Settings   | Choose another language, where the host offers one.                             | "Language: ...".                                                                                                      |
| Sheet      | On a phone-sized window, drag or key the sheet between its heights.             | "Panel minimised", "Panel half height" or "Panel full height"; none when the sheet first opens.                       |
| Draw       | Start drawing, add three points, finish the line.                               | "Point 1 added." and so on with the length, then "... finished." with its length.                                     |
| Draw       | Delete the shape, then choose Undo.                                             | "Deleted ... Undo brings it back.", then "Undone."                                                                    |
| Draw       | Drag a vertex.                                                                  | One message after you stop moving, not one for each step.                                                             |
| Measure    | Draw an area.                                                                   | Its area and perimeter in the units chosen.                                                                           |
| Directions | Add stop A and stop B, choose Get route.                                        | "Stop A added, 1 stop", "Stop B added, 2 stops", then "Route found, ...". A fast route may replace the second.        |
| Directions | Ask for a route with the network off.                                           | A failure message, assertively.                                                                                       |
| Locate     | Choose Locate, allow, then repeat with permission refused.                      | "Location found, accuracy about ..."; on refusal, the visible alert that says why, read once.                         |
| Export     | Choose Save image in Settings.                                                  | "Map image saved."                                                                                                    |
| Zoom       | Press the zoom buttons several times.                                           | One "Zoom level N" after you stop.                                                                                    |
| Palette    | Open the command palette, type, choose a Map style command.                     | The count of rows after you pause; after it closes, "Basemap changed to ...".                                         |
| Palette    | Open the palette and, while it is open, wait for a layer to finish loading.     | Note whether the layer's message is read once the palette closes. The palette makes the page inert, so it may not be. |
| Offline    | Switch the network off, then on.                                                | "You are offline. Parts of the map may not load." then "You are back online."                                         |
| Two maps   | Put two labelled maps on a page and drop a pin on each.                         | Each message starts with its map's label.                                                                             |

Record, for each row, what was read, anything missing or doubled, and the screen reader, browser and operating system versions. Post the results as a comment on #146, and open an issue for each missing, doubled or garbled message.

## Supported environments

The specs run in Chromium on desktop and in Pixel 7 emulation. Some also run in iPhone 15 emulation in WebKit. Firefox is not tested in CI, and no browser and screen reader pairing has been tested.

## Report a barrier

[Open an issue](https://github.com/MapCairn/mapcairn/issues/new/choose) and say in the title that it is an accessibility barrier. Helpful details are the page or the address, the browser and its version, any assistive technology, what you tried to do and what stopped you. The project has no accessibility response time. Do not report a security problem this way: see [`SECURITY.md`](./SECURITY.md).

## For contributors

[`AGENTS.md`](../AGENTS.md) ("Treat accessibility as part of implementation") and [`DESIGN.md`](../DESIGN.md) set the rules. Run the specs that cover a change with `pnpm --filter @mapcairn/web run test:e2e <spec name>`, and the whole set with `pnpm run a11y`.
