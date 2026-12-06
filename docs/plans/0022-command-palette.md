# 0022: A command palette

Status: proposed. Tracking issue: [#175](https://github.com/MapCairn/mapcairn/issues/175).

## Goal

A person types what they want and goes there: turn a layer on, open a tool, change the theme, pick a basemap or find a place, from one dialog opened by Ctrl+K (Command+K on a Mac) or by a labelled button. A host adds its own commands. The first version is small enough to ship with the interface redesign ([plan 0021](0021-interface-redesign.md)) and covers layers, tools, settings, basemaps and places. Drawn shapes are the last, optional step.

## Ground rules

- No library and no new runtime dependency. The dialog is a native `<dialog>` with the ARIA combobox and listbox pattern; matching is a pure function in `@mapcairn/core`.
- Commands are data, registered through a public registry. Nothing switches on a command id, a layer id, a tool or a provider. The SDK registers the commands for what it owns, and the reference site adds its own.
- Tokens only, IBM Plex Sans, Phosphor icons, one accent, no shadow root, the strict policy, WCAG 2.2 AA in both themes, every gesture with a keyboard or single-tap equivalent. Interface text goes through the message catalogue, in English and Afrikaans.
- Privacy as in #175: layers, tools, settings and basemaps are matched on the device and send nothing. Typed text reaches the search provider only under the rules the suggestions already follow (minimum length, delay, failure back-off, the provider note). `PRIVACY.md` and the privacy page do not change, because no request, origin or stored value is added; step 3 proves it with a test.
- The palette fits plan 0021: its button is a labelled bar button, its commands mirror what the single Layers panel and the Draw tool hold after that plan, and it adds nothing to the surface machine.
- Delete before adding: the palette reuses existing message keys and the pill's search path wherever they say the right thing.

## Design

### Core: `packages/core/src/commands`

A new folder, so the first step touches none of the files the interface redesign changes.

```ts
interface PaletteGroup {
  readonly id: string;
  readonly title: DefinitionText; // a key, a plain string or a HostText
  readonly order: number; // groups sort by this, then by first use
}

interface PaletteCommand {
  readonly id: string;
  readonly title: DefinitionText;
  readonly keywords?: readonly DefinitionText[];
  readonly group: PaletteGroup;
  readonly detail?: DefinitionText; // for example "On" or "Off"
  readonly run: () => void | Promise<void>;
  readonly enabledWhen?: () => boolean;
}

type PaletteSource = () => readonly PaletteCommand[];
```

- `createPaletteRegistry()` returns a registry with `register(source): () => void` (the function unregisters) and `commands(): readonly PaletteCommand[]`, which calls every source, drops a command whose `enabledWhen` is false and, for a repeated id, keeps the later one, so a host can replace an SDK command. A source is a function, because layers load later and basemaps differ by map: the dialog reads the registry each time it opens and again before it runs a command. It is a plain factory, not a port: it has one implementation and no engine or browser behind it.
- `matchPalette(query, candidates)` is pure. A candidate is `{ id, title, group, keywords }` as strings already resolved in the language in use, so the matcher knows nothing of message keys. Text is folded before comparing (NFD, combining marks removed, lower-cased), so `e` finds `ê` and `ë`, which Afrikaans needs. The query splits into words on anything that is not a letter or digit; every word must match. Order: an exact title; a title that starts with the whole query; the lowest total of word tiers (a title word starts with it, a keyword word, the group's title, then a substring of the title); a shorter title; registration order. An empty query returns every candidate in registration order. It returns ids. There is no fuzzy matching and no highlight ranges (see "Ruled out").
- `isPaletteKey(event)` is a pure predicate over `MapKeyEvent`: Ctrl or Command with `k`, with neither Shift nor Alt. `mapKeyAction` and its rule that ctrl, meta and alt give `null` stay as they are, so no map shortcut changes.

### Map: `packages/map/src/palette`

- A private Lit element, drawn in the light DOM inside the map element, so the host's theme scope and tokens apply. It is defined on first use with `lit/lazyDefinition` if the bundle ceilings (#1094) ask for it; step 2 measures this.
- One `<dialog>` opened with `showModal()`: the rest of the interface is inert, `Escape` fires `cancel`, and the dialog sits in the top layer. It has a title, a labelled text field (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`), a `listbox` of options in `role="group"` groups named by their titles, and a visible Close button (44 px) for touch. Arrow keys move the active option, Home and End jump, Enter runs it, Escape closes. The first option is active when there is one.
- Layout: a panel centred near the top at 28 rem wide at most, full width less the safe-area insets below 480 px, height from `dvh` so the on-screen keyboard leaves the list visible, the list scrolling. Targets are 44 px. No animation beyond what `prefers-reduced-motion` allows. The backdrop uses a token value written into the rule, not a custom property, because `::backdrop` does not always inherit one; step 2 checks it in the three engines and falls back to a backdrop element inside the dialog if not.
- The palette is outside the surface machine: it adds no `SurfaceKind`, `FocusTarget` or controller action. A sheet, panel or toolbar open beneath stays as it is and is inert until the palette closes.

**Opening and closing.** `openPalette()` stores the element that had focus and shows the dialog. Closing puts focus back on it when it is still in the document, otherwise on the map region (`focusTargets.restore(null)`). A command that opens a surface closes the dialog first and runs after the `close` event, so focus goes to that surface and not back to the opener. The dialog's own `keydown` for Escape stops there, so `closeOnEscape` and the controller's `escape` do not also close the sheet beneath.

**The shortcut.** A listener on the map element, so it fires only when focus is inside the map (the region, its controls or the search field) and never takes Ctrl+K from the host page; two maps on one page do not both open. Pressing it again with the palette open closes it. A host that wants a page-wide key calls `element.openPalette()` itself.

Browsers: Chrome, Edge and Firefox use Ctrl+K for their own search field, and Safari has no Command+K. Pages bind this key widely (a page can cancel it; it is not among the shortcuts a page cannot override), so it is the choice, but the claim is checked by hand in Chrome, Firefox and Safari in step 4 and the result recorded in that pull request. A Playwright key event never reaches the browser's own interface, so no spec can prove it. If a browser keeps the key, the visible button and `openPalette()` remain, and the change is to the predicate only.

**The button.** A labelled button, "Commands", in the bar plan 0021 step 4 adds, after Settings, shown when the page names the `"commands"` tool. The end stack holds what moves the map, and an icon alone does not say what this opens (the reason 0021 labels the bar). The bar already exists with no search tool, which a button in the search pill would not. A page that names only `"commands"` gets a bar with one button. The skeleton draws it in the same box, inert until the element upgrades. Step 4's gate is the bar's: 320 by 568 and 844 by 390 at 200% text and in Afrikaans, a label wrapping to two lines and never cut. If five buttons do not fit, the open question below applies.

**The tool.** `MapTool` gains `"commands"`: the page opts in, as for every other tool, and a page that does not name it sees no button, no shortcut and no listener. It is added to `element/tools.ts`, `validate.ts` and the framework typings, and is breaking for a host that switches exhaustively over `MapTool`, as plan 0021 step 7 is.

**The SDK's own commands.** A command exists only when the control it mirrors is reachable, so `enabledWhen` follows the tools the page named and the services it gave.

| Group                            | Commands                                                          | Title and group text                                                                                          |
| -------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Tools                            | Open Layers, Directions, Draw and Settings; Locate me; Save image | the bar's four labels (plan 0021 step 4), `chrome.endStack.locate`, `panels.export.save`                      |
| Layers                           | One per layer: toggles it. `detail` is "On" or "Off"              | the layer's own name; a source over `layersState`, read when the palette opens                                |
| Map style                        | One per basemap: chooses it                                       | the basemap's own name                                                                                        |
| Theme, Units, Map shape          | Light, Dark, System; Metric, Imperial; Flat, Globe                | `settings.theme.*`, `settings.units.*`, `settings.mapShape.*`, the groups `settings.theme.label` and the like |
| Places (not commands, see below) | Suggestions for the typed text, then "Search for ..."             |                                                                                                               |

The group title is matched too, so "theme" finds all three theme commands and "dark" finds one. Keywords are written in the language in use by the registrant; a host or catalogue that wants English synonyms supplies them. A command that throws or rejects is caught: the dialog is already closed, the failure goes to `mapcairn-error` as any other mistake in what the page gave, and one polite message says it could not run.

**Places.** The palette makes its own session with `createSuggestionsSession`, so the minimum length, the 275 ms delay, cancellation and the failure back-off are the pill's, with no copy of them. Place rows follow the command results in a Places group and arrive when ready; commands show at once. Choosing a suggestion does what choosing one in the pill does (`showResult`). The text sent while typing is the same text the pill would send.

- No suggestion provider but a search provider: nothing is sent while typing. One row, "Search for “text”", puts the text in the search pill and submits it exactly as pressing Enter there would, so coordinates, errors and the result list stay the pill's. Pressing Enter sends it, nothing earlier.
- Neither provider, or no `"search"` tool: no Places group and no row.
- A failed, offline, rate-limited or paused request shows the pill's existing words in the Places group; commands stay usable.

**States and copy.** Empty query: every enabled command grouped, in order. Typing: filtered at once. No local match and no place yet: "Nothing matches “text”." with the Places status beneath while a request runs. The result count is announced once through `LiveRegion` when typing settles (after the same delay), as a plural message, never per keystroke; focus stays in the field, and the active option is exposed by `aria-activedescendant`, not by moving focus. At 320 px wide and at 200% text nothing is cut or overlaps, in Afrikaans too.

**Message keys** (English, then Afrikaans; the existing keys named in the table above are reused):

| Key                      | English                         | Afrikaans                            |
| ------------------------ | ------------------------------- | ------------------------------------ |
| `palette.title`          | Commands                        | Opdragte                             |
| `palette.input.label`    | Find a place, layer or tool     | Soek 'n plek, laag of gereedskapstuk |
| `palette.empty`          | Nothing matches “{query}”.      | Niks pas by “{query}” nie.           |
| `palette.results`        | {count} result\|{count} results | {count} resultaat\|{count} resultate |
| `palette.group.tools`    | Tools                           | Gereedskap                           |
| `palette.group.layers`   | Layers                          | Lae                                  |
| `palette.group.mapStyle` | Map style                       | Kaartstyl                            |
| `palette.group.places`   | Places                          | Plekke                               |
| `palette.layer.on`       | On                              | Aan                                  |
| `palette.layer.off`      | Off                             | Af                                   |
| `palette.place.search`   | Search for “{query}”            | Soek na “{query}”                    |
| `palette.runFailed`      | That command could not run.     | Daardie opdrag kon nie loop nie.     |
| `keyHelp.keys.palette`   | Ctrl + K or ⌘ K                 | Ctrl + K of ⌘ K                      |
| `keyHelp.map.palette`    | Open the commands               | Maak die opdragte oop                |

The Close button reuses `chrome.sheet.close`. The Map style group has its own key, so neither this plan nor plan 0021 depends on the other's catalogue edit.

**Public API.**

| Package                                     | Addition                                                                                                                                                                                                                   |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mapcairn/core`                            | `PaletteGroup`, `PaletteCommand`, `PaletteSource`, `PaletteCandidate`, `createPaletteRegistry`, `PaletteRegistry`, `matchPalette`, `isPaletteKey`                                                                          |
| `@mapcairn/map`                             | On `MapCairnMapElement`: `registerCommands(source): () => void`, `openPalette()`, `closePalette()`. `MapTool` gains `"commands"`. `mapKeyHelp` takes a `palette` option, true by default only when the page names the tool |
| `@mapcairn/sdk` and `@mapcairn/sdk/browser` | The umbrella re-exports core and map. `mountMap`'s handle gets the same three methods, so a page with no React registers commands the same way                                                                             |

The element holds the registry from construction, as it holds `layersState` and `brand`, so a host can register before the map is drawn. Message keys are added to the `MessageKey` union and so to every catalogue.

### Ruled out

- `cmdk` or any library: it brings a dependency to `@mapcairn/map` for behaviour the combobox pattern and about two hundred lines cover, and this palette needs asynchronous place rows and ordered groups that a library would not give for free.
- Fuzzy matching, highlighted match ranges, recent commands, per-command shortcuts and commands that take arguments. Each adds code and tests for a first version that does not need them; the tiers above rank what a person is likely to type.
- A command port. A registry is not a boundary to an engine or a browser, and has no second implementation.
- A new `SurfaceKind`, `FocusTarget` or controller action: the palette is a modal on top of the surfaces, and its own focus return is two lines.
- The palette in place of the bar ([#175](https://github.com/MapCairn/mapcairn/issues/175) is separate from plan 0021, as that plan says), and a page-wide default shortcut: an embedded map must not take a key from its host page.
- Commands for the reference site's WebMCP tools: they serve agents in the browser, not people at a keyboard, and share nothing but a few actions.
- Shapes in the first four steps. The Draw tool's own Shapes sheet already lists, selects and zooms to them, and the draw store is what plan 0021 changes most.

## Tests

Each step starts with a failing behaviour test (`design-tests`). Timing is pinned with fake timers, as `suggestionsSession.test.ts` does, and providers are `FakeSuggestionProvider` and `FakeSearchProvider`.

1. **Matcher and registry** (unit and property, no browser). The first failing test: `matchPalette("lay", ...)` ranks "Layers" before "Base layer" because the title starts with the query. Then each tier, a keyword hit, a group-title hit, a two-word query where one word fails, folding (`e` finds `ê` and `ë`, and `ê` finds `e`), an empty query keeping registration order, no match returning nothing, ties keeping registration order. Properties with `fast-check` (the arbitraries in `propertyTesting/textArbitraries.ts`): every returned id is in the input once; the result for a query is the same when the query's case or accents change; an empty query is the identity; the order of equal-ranked candidates is stable. Registry: a repeated id keeps the later; a false `enabledWhen` is dropped each time; unregistering removes a source; a source added later shows. `isPaletteKey`: Ctrl and Command with `k` or `K` pass; with Shift or Alt, or another key, not; `mapKeyAction` still gives `null` for Ctrl+K.
2. **The dialog** (component, and one Playwright fixture state in `packages/map/e2e` with axe in both themes at 320, 768 and 1280 px). Failing first: `openPalette()` shows a modal dialog with focus in the labelled field and a registered command listed. Then: arrow keys move `aria-activedescendant` and not focus, Enter runs the active command and closes, Escape closes and returns focus to the opener (and to the map region when the opener is gone), Escape does not close a sheet open beneath, a disabled command is absent, one count announcement per settled query, no announcement per keystroke, the empty message, a command that throws shows the failure message and the dialog is closed.
3. **SDK commands and places** (unit and mount tests). Failing first: with layers loaded and the Layers tool named, typing a layer's name lists a command whose Enter turns it on, then lists "Off" as "On". Then: each row of the table exists only when its control is reachable (no `"draw"`, no Draw command); a layer that loads after the palette opened appears at the next open; Afrikaans titles match with and without diacritics; places: nothing sent below the minimum length or before the delay, one request after a pause, the earlier request cancelled by later typing, a failed request leaves commands usable, a provider with no suggestions sends nothing until Enter and the row submits through the pill; a test that records every request made while the palette is used and holds it to the pill's.
4. **Tool, button, shortcut, Help and the reference site** (mount, Playwright). Failing first: a map naming `"commands"` has a labelled Commands button that opens the dialog and returns focus to it; one not naming it has no button and Ctrl+K does nothing. Then: Ctrl+K and Command+K open it with focus on the map, the search field and the Layers panel, and close it when pressed again; a second map does not open; the button at 320 by 568 and 844 by 390 at 200% text, in English and Afrikaans, nothing overlapping or cut (the collision and skeleton specs); the shortcut listed in Help; the reference site's own commands; the browser route gets the same methods; the validation and the framework typing list the new tool; the API reports gain exactly the names above.
5. **Shapes (optional)**: a source that lists the drawn shapes with select and zoom commands; failing first, a drawn shape's name finds it and Enter selects it.

Interface steps (2 to 5) also run the full `npm run e2e` and `npm run a11y`, `review-ui` and `visual-check` (phone, tablet, desktop, both themes, more than one basemap). `review-security` reads step 3, because it sends typed text.

## Order of work

The steps run in this order; each is one pull request with a green build. Step 1 touches no file that [#1361](https://github.com/MapCairn/mapcairn/pull/1361) or [#1366](https://github.com/MapCairn/mapcairn/pull/1366) changes except `packages/core/api/index.api.md`, which both change and `npm run api:update` writes: regenerate it after rebasing, never merge it by hand. Steps 2 to 4 add message keys and a `MapTool` member, and so conflict with those pull requests and plan 0021 in `en-GB.ts`, `af.ts`, `ports/messages.ts`, `element/tools.ts` and the API reports: they start after the two pull requests merge and rebase on `main`; step 4 also waits for plan 0021 step 4 (the bar).

1. **Matcher, registry and key predicate** (`feat(core)`). New `packages/core/src/commands/` with its tests, the export line in `packages/core/src/index.ts`, the regenerated core API report. No message key, no change to `surface`, `announce`, `ports` or `keyboard`.
2. **The dialog and the element's methods** (`feat(map)`). `packages/map/src/palette/` (element, content, session, styles), `registerCommands`, `openPalette` and `closePalette` on the element and the browser route, the dialog's message keys in `en-GB.ts`, `ports/messages.ts` and `af.ts`, one component-states fixture in `packages/map/e2e`. No button or shortcut yet, so a page opens it with the method.
3. **The SDK's commands and places** (`feat(map)`). `palette/sdkCommands` with its sources, places through `createSuggestionsSession`, the group and layer keys.
4. **The tool, the button, the shortcut and the reference site** (`feat(map)!`). `"commands"` in `element/tools.ts`, `validate.ts` and `examples/typings`; the bar button and its skeleton (`chrome`); the element's key listener; `mapKeyHelp`, Help and the two help keys; the reference site's `MAP_TOOLS` and its own commands (Read the privacy policy, About, Source code, reusing the keys `settings.privacy.link`, `host.about.link` and `host.about.product`) in `packages/web`; the Playwright spec `command-palette`; the manual browser check of the shortcut recorded in the pull request. This pull request deletes this plan and its entry in `docs/plans/README.md` when step 5 is not built; step 5 does it when it is.
5. **Drawn shapes (optional, `feat(map)`)**: only when steps 1 to 4 are merged and plan 0021 step 5 has settled the draw store.

## Documents to update

- `ARCHITECTURE.md` in step 1 (core's pure logic: the matcher and registry) and step 2 (the map package: the palette, its focus and Escape rules, that it sits outside the surface machine). `DESIGN.md` in step 2 (the component and its accessibility contract: modal dialog, combobox, announcement, 44 px, reduced motion) and step 4 (the bar button, the shortcut). `.github/ACCESSIBILITY.md` in step 4 for the shortcut.
- Guides in `sites/docs/docs/guides`: `extending` (registering commands, step 2 and 3), `embed-a-map` and `browser-route` (the tool and the methods, step 4), `capability-matrix`, `translate-the-interface` (the keys), `using-the-reference-site` (the shortcut and the button, step 4) and `public-api` through the regenerated reports.
- `README.md` of `core` (step 1) and `map` (steps 2 and 4), the repository `README.md` if it lists what the map offers, `docs/guides/product-captures.md` after step 4.
- `PRIVACY.md` and the privacy page: unchanged, said in the pull request of step 3. Release notes in step 4 name the new `MapTool` member as breaking for an exhaustive switch.

## Risks

- **The bar at 320 px.** A fifth button costs width. The gate is plan 0021's own, and step 4 does not merge until it passes in both languages.
- **The shortcut.** A browser or a host page may keep Ctrl+K. The listener is on the element and the key is a predicate, so a change is small, and the button and `openPalette()` never depend on it. A Playwright spec cannot show the browser's own handling, so the manual check is part of step 4.
- **The first `<dialog>` in the repository.** Top layer, inertness and focus return differ a little between engines, and Safari on iOS resizes with the keyboard. Step 2 checks all three engines and a phone viewport, and uses the guidance in the `web-platform-guidance` skill. The `::backdrop` colour is the known weak point (see Design).
- **Escape reaching the surface beneath.** Covered by a test in step 2, because a failure closes a sheet the person did not mean to close.
- **Typed text.** Only the suggestion rules send it, through the code the pill uses; the request-recording test in step 3 holds the palette to the pill's requests, and `review-security` reads it.
- **Bundle size and first paint.** The palette is private and defined on first use if the ceilings ask for it. Step 2 reports the size change.
- **Conflicts with open work.** Steps 2 to 4 touch shared catalogues and API reports, so they start after the open pull requests merge. A step that finds a conflict rebases and regenerates, never hand-edits a report.
- **A long layer list.** Many layers means a long empty-query list. It scrolls, and typing narrows it; a limit is added only if a real catalogue shows the need.

## Decided and open

Decided before this plan, with the reason:

- No library: a native dialog and a pure matcher are smaller to keep than a dependency the SDK would carry to every adopter.
- Commands are data in a public registry and nothing switches on an id, so a host and the SDK add commands the same way.
- The SDK registers what it owns and the reference site adds its own, so the SDK stays free of site content.
- Ctrl+K and Command+K, on the element only, with a visible button always: the key is common in web apps, and the button is the single-tap path.
- The button is a labelled bar button, opted into with a `"commands"` tool.
- Privacy and accessibility rules are #175's.

Open, each with a recommendation:

- **The button's name.** "Commands" says what it holds and translates plainly ("Opdragte"). "Search" would clash with the search pill. Recommended: "Commands".
- **If five bar buttons do not fit at 320 px.** Options: shorten the labels, or drop the label of this one button to an icon with an accessible name. Recommended: shorten the labels first, because an icon alone is the fault plan 0021 removes; do not decide until step 4 shows the real widths.
- **Shapes in the first release.** Cost: a source over the draw store and two tests, but the store is the code plan 0021 changes most. Recommended: ship steps 1 to 4 and build step 5 only if there is time after plan 0021 step 5 merges.
- **Translated keywords.** Recommended: none in the first version. A command's title and its group already carry the words a person types; add keywords when real searches miss.
