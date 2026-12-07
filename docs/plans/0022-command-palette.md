# 0022: A command palette

Status: done: steps 1 to 5 are built, step 5 being drawn shapes ([#1375](https://github.com/MapCairn/mapcairn/issues/1375)). Tracking issue: [#175](https://github.com/MapCairn/mapcairn/issues/175).

## Goal

A person types what they want and goes there: turn a layer on, open a tool, change the theme, units or map shape, pick a basemap or hand a search to the search box, from one dialog opened by Ctrl+K (Command+K on Apple platforms) or by a labelled button. A host adds its own commands. The first version is small enough to ship with the interface redesign ([plan 0021](0021-interface-redesign.md)). Drawn shapes are an optional last step, and place suggestions inside the palette are a later plan.

## Ground rules

- No library and no new runtime dependency. The dialog is a native `<dialog>` with the ARIA combobox and listbox pattern; matching is a pure function in `@mapcairn/core`.
- Commands are data, registered through a registry. Nothing switches on a command id, a layer id, a tool or a provider. The SDK registers the commands for what it owns, and the reference site adds its own.
- Tokens only, IBM Plex Sans, Phosphor icons, one accent, no shadow root, the strict policy, WCAG 2.2 AA in both themes, every gesture with a keyboard or single-tap equivalent. Interface text goes through the message catalogue, in English and Afrikaans.
- Privacy: layers, tools, settings and basemaps are matched on the device and send nothing. The palette sends nothing while a person types: its one search row hands the text to the search box only when chosen, and the box then follows its own rules. `PRIVACY.md` and the privacy page do not change, because no request, origin or stored value is added.
- The palette fits plan 0021: its button is a labelled bar button, its commands mirror what the single Layers panel and the Draw tool hold after that plan, and it adds nothing to the surface machine.
- Delete before adding: the palette reuses existing message keys, the pill's announcements and the pill's search path wherever they say the right thing.

## Design

### Why a dialog and a registry

Two smaller shapes were weighed.

- **Commands inside the search box's own combobox (no dialog, no extra bar button).** Rejected. The box exists only when the page names `"search"` and gives a provider, so a page without search would have nowhere for commands. Its Enter means "search" and its label says so, and mixing commands into it changes what a person expects of it. It would still need a shortcut and a button to find it. Its list is small on a phone, where the palette can use the whole height. The saving is the dialog element and its focus rules, which are about two hundred lines; the cost is a field with two meanings.
- **The SDK's own commands only, with no public registry in the first version.** Rejected, because a host need exists on day one: the reference site registers its own commands in step 4 (the privacy policy, About and the source code, none of which the SDK owns). Without a public registry the site would need a private path that is thrown away later. The public part is kept to three types and two methods (below), and everything else stays internal.

### Core: `packages/core/src/commands`

A new folder, so step 1 touches none of the interface code.

```ts
interface PaletteGroup {
  readonly id: string;
  readonly title: DefinitionText; // a key, a plain string or a HostText
  readonly order: number;
}

interface PaletteCommand {
  readonly id: string;
  readonly title: DefinitionText;
  readonly keywords?: readonly DefinitionText[];
  readonly group: PaletteGroup;
  readonly detail?: DefinitionText; // for example "On", "Off" or "Current"
  readonly run: () => void | Promise<void>;
  readonly enabledWhen?: () => boolean;
  readonly unavailableReason?: () => DefinitionText | undefined;
}

type PaletteSource = () => readonly PaletteCommand[];
```

- **Absent or disabled.** `enabledWhen` false means the command is absent: the page did not opt in, or the control it mirrors is not there. `unavailableReason` returning text means the command is there but cannot run for now (Locate me with no geolocation or after a refusal, a layer that failed to load): the row is `aria-disabled` and its reason is its description, so a screen reader reads it with the option. Enter on such a row runs nothing and says the reason once, politely.
- **Registry (internal).** `createPaletteRegistry()` keeps two tiers of sources: the SDK's and the host's. A host source always wins over an SDK source, whatever the order of registration; within a tier the later registration wins. Commands are deduplicated by id first and filtered by `enabledWhen` after, so a host hides an SDK command by registering the same id with `enabledWhen` returning false. A source is a function, because layers load later and basemaps differ by map: the dialog reads the registry each time it opens and again just before it runs a command. It is a plain factory, not a port: no engine or browser stands behind it and it has one implementation.
- **Groups.** A command names its group by object, but the id is what counts. For an id the SDK defines (tools, layers, map style, theme, units, map shape), the SDK's title and order win, so a host command may join "Tools" and appear in it. A group only a host defines takes its title and order from the first command that names it, and host groups follow every SDK group, ordered by `order` and then first use. Group order is fixed; matching ranks within a group only.
- **`matchPalette(query, candidates)`** is pure and internal. A candidate is `{ id, title, group, keywords }` as strings already resolved in the language in use, so the matcher knows no message keys. The query splits on anything that is not a letter, mark or number (`[^\p{L}\p{M}\p{N}]`); every word must match. Text is folded before comparing: lower-cased, with combining marks removed only after Latin and Greek letters (so `e` finds `ê` and `ë`, and Hebrew, Arabic or Indic marks stay), `ß` as `ss`, `ı` and a dotted `İ` as `i`. A single-word query that holds a Han, Kana, Hangul or Thai character may match anywhere in a title or keyword, because those scripts have no spaces. Otherwise a word matches a word start. Order within a group: an exact title, a title that starts with the whole query, the lowest total of word tiers (a title word starts with it, a keyword word, the group's title), a shorter title, registration order. An empty query returns every candidate in order. The result carries each candidate's tier so the dialog can tell "title-start or better" from the rest. No fuzzy matching, no highlight ranges.
- **`isPaletteKey(event, platform)`** is a pure predicate over `MapKeyEvent` and `"apple" | "other"`: Meta with `k` on Apple platforms, Ctrl with `k` elsewhere, with neither Shift nor Alt, and not during IME composition. Core reads no `navigator`; the element passes the platform. `mapKeyAction` and its rule that ctrl, meta and alt give `null` stay as they are, so no map shortcut changes. `mapKeyHelp` and `MapKeyOptions` are not changed: the map appends the palette's help line itself.

### Map: `packages/map/src/palette`

- A private Lit element in the light DOM. It is defined with the repo's `createLazyDefinition` (`lit/lazyDefinition`) if the bundle ceilings (#1094) ask for it; step 2 measures this.
- **Placement.** One `<dialog>` opened with `showModal()`, a direct child of the map element and outside every chrome slot. A full sheet makes the slots inert, and an inert ancestor cannot take focus, so a dialog in a slot could not be used from there. The dialog is a transparent box that fills the viewport; inside it are a backdrop element, which carries the scrim from a token (no colour literal; no `::backdrop`, which does not reliably inherit custom properties), and the panel. Clicking the backdrop closes. The positioned parts are listed in `POSITIONED_COMPONENTS` if the harmony scanner asks. Logical properties only. The query and every title are wrapped in `<bdi>` or `dir="auto"`, because a host's layer names may be in another script. The page does not lock scrolling, so pinch zoom works.
- **Structure.** A title, a labelled text field (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`), a `listbox` of options in `role="group"` groups named by their titles, a visible Close button (44 px) for touch, and a footer line showing the shortcut for the platform. Panel: centred near the top, 28 rem at most, full width less the safe-area insets below 480 px, height from `dvh` so the on-screen keyboard leaves the list visible, the list scrolling. No animation beyond what `prefers-reduced-motion` allows.
- **Keyboard.** Opening focuses the text field on every device, so the on-screen keyboard opens on a phone; step 2 includes a manual check with iOS VoiceOver and Android TalkBack. Arrow Up and Down move the active option (focus stays in the field), PageUp and PageDown move by a page, and the active option scrolls into view. Home and End move the caret, as in the pill. Enter runs the active option, and does nothing while an IME is composing. Escape: the dialog's `keydown` handler calls `stopPropagation()` and then `close()` itself (preventDefault alone would block the native close), so `closeOnEscape` and the controller's `escape` do not also close a sheet beneath. Tab stays inside the dialog.
- **The active option.** The active row is the best-ranked command across all groups when every word of the query is in its title (match tier `title` or better), the first shown among equals, so Enter after typing a tool's own name opens it. Otherwise the Search row is active, when there is one, and otherwise the first row. For coordinates the Search row is first and active. Enter on text that matches no command therefore searches, and the row says so. Rows that arrive later (a layer that loads while the palette is open) never move the active option.
- The palette is outside the surface machine: no `SurfaceKind`, `FocusTarget` or controller surface action. A sheet, panel or toolbar beneath stays and is inert while it is open.

**Opening and closing.** `openPalette()` works whenever the element is drawn and does nothing before that; the `"commands"` tool only controls the button and the shortcut. It stores the element that had focus and shows the dialog. Closing puts focus back there when it is still in the document, otherwise on the map region. A command that opens a surface closes the dialog first and runs after the `close` event, so focus goes to that surface and not back to the opener.

**The shortcut.** Handled by a listener on the map element only, so it fires when focus is inside the map and never takes the key from the host page; two maps on one page do not both open. `preventDefault()` is called only when it opens the palette. It is ignored during IME composition and while the palette is open. A host that wants a page-wide key calls `element.openPalette()` itself.

Pages bind Ctrl+K widely and it is not among the keys a page cannot override, but this is checked by hand in Chrome, Firefox and Safari in step 4 and recorded in that pull request. A Playwright key event never reaches the browser's own interface, so no spec can prove it. If a browser keeps the key, the button and `openPalette()` remain and the change is to the predicate only.

**The button.** A labelled button, "Commands", in the bar plan 0021 step 4 adds, after Settings, shown when the page names the `"commands"` tool. It carries `aria-keyshortcuts` (`Meta+K` or `Control+K`), and Help and the dialog footer show the shortcut. The end stack holds what moves the map, and an icon alone does not say what this opens; the bar exists with no search tool, which a button in the search box would not. A page that names only `"commands"` gets a bar with one button. The skeleton draws it in the same box, inert until the element upgrades. At 320 px the bar wraps to two rows with every label kept: no icon-only fallback and no shortened label. Step 4 does not merge until 320 by 568 and 844 by 390 pass at 200% text and in Afrikaans.

**The tool.** `MapTool` gains `"commands"`: a page that does not name it sees no button, no shortcut and no listener. It is added to `element/tools.ts`, `validate.ts` and the framework typings.

**The SDK's own commands.** Each exists only when the control it mirrors is reachable, and uses the tools the page named and the services it gave.

| Group        | Commands                                                                            | Text                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Tools        | Open Layers, Open Directions, Open Drawing, Open Settings; Show my location         | `palette.open.*` verbs; `palette.locate`. Show my location is disabled with a reason without geolocation or after a refusal |
| Layers       | One per layer: turns it on or off. `detail` says "On" or "Off" as the current state | the layer's own name, from the layer definitions in the data-layers session (`layersState` carries no names)                |
| Map style    | One per basemap: chooses it. The current one has `detail` "Current"                 | the basemap's own name                                                                                                      |
| Theme, Units | Light, Dark, System; Metric, Imperial. The current choice has `detail` "Current"    | `settings.theme.*`, `settings.units.*`, with the group titles `settings.theme.label` and `settings.units.label`             |
| Map shape    | Flat, Globe, with the current one marked                                            | `settings.mapShape.*`. It follows the `"layers"` tool, where plan 0021 moves Map shape, not `"settings"`                    |
| Shapes       | One per finished drawn shape: selects it, opens Draw on it and shows it on the map  | the shape's own label; the group title is `tools.draw.shapesLabel`. It follows the `"draw"` tool                            |

The group title is matched too, so "theme" finds all three theme commands. A layer that failed to load is disabled with `palette.unavailable.layer`. Keywords are written in the language in use by the registrant. Save image is not in the first version: its action is private to the panel binding, and the Layers panel keeps it. If Locate me's action is private to the end stack too, it joins Save image as a later addition; step 3 names the handle it needs.

**The Search row.** When the page names `"search"` and gives a search provider, and the trimmed query is at least as long as the pill's minimum, one row, "Search for {query}", sits in a Places group after the command groups. It is first, and its group first, when the query reads as coordinates (`isCoordinateText`). Nothing is sent while typing. Choosing it closes the palette and asks the controller to run `searchFor(text)`, a new controller action. The controller holds the request in its state; the search box's element reads it, takes focus, sets its text and submits exactly as Enter in the box would, then reports the request taken. The box's private fields are not reached from outside. The order matters: the palette closes first, then the box takes focus, then the search runs, because the box goes straight to the place for a single result only while it has focus (`#takeIfFocused`); a coordinate pair is answered at once, and a result list is shown when there are several. Without `"search"` or a provider there is no row and no Places group. Place suggestions inside the palette are a later step, and would reuse the pill's suggestions session and its rules.

**States.** Each answer is short:

- Empty query: every enabled command grouped, in order. Typing: filtered at once. No command matches and there is no Search row: "No results" (the existing `announce.noResults`, shown and announced).
- A command that is no longer enabled when Enter is pressed: the registry is read again, the command is not run, and its reason (or "No results" if it is gone) is said once.
- A command that throws or rejects: no new error kind. The palette opens again with the query kept and `palette.runFailed` in a paragraph under the field, also said in the dialog's own live region (a `StatusMessage` draws a live region of its own, which a modal makes inert), and the cause goes to `console.error`.
- The element is removed, or goes full screen, while the palette is open: the palette closes.
- A command whose effect is delayed or cannot be seen: the palette announces no outcome. A layer turned on or off says what the layer's own path says; a map shape or basemap change says what its control says (a basemap already shown says nothing); a command that finds its surface already open says "{section} is open"; a theme or units change is silent and shows as "Current" the next time the palette opens.
- Offline or slow: nothing in the palette depends on the network. The Search row's outcome is the box's, with its own words. There is no loading state in the palette because it shows no place results.

**Announcements.** One polite message per settled query, where settled means the query has been unchanged for the announcement delay (a named constant). It counts every row, the Search row included, so a query that only the Search row answers says "1 result", with the existing `announce.searchResults` plural, or `announce.noResults` when the list is empty. It is plain (it does not keep), never per keystroke, and the active option is exposed by `aria-activedescendant`, not by moving focus.

**Message keys** (English, then Afrikaans; the catalogue writes no curly quotes). Reused as they are: `chrome.sheet.close`, `layers.title` for the Layers group, `settings.theme.*`, `settings.units.*`, `settings.mapShape.*` and their labels, `announce.searchResults` and `announce.noResults`.

| Key                            | English                         | Afrikaans                                  |
| ------------------------------ | ------------------------------- | ------------------------------------------ |
| `palette.title`                | Commands                        | Opdragte                                   |
| `palette.input.label`          | Find a place or a command       | Soek 'n plek of opdrag                     |
| `palette.group.tools`          | Tools                           | Gereedskap                                 |
| `palette.group.mapStyle`       | Map style                       | Kaartstyl                                  |
| `palette.group.places`         | Places                          | Plekke                                     |
| `palette.open.layers`          | Open Layers                     | Maak Lae oop                               |
| `palette.open.directions`      | Open Directions                 | Maak Aanwysings oop                        |
| `palette.open.draw`            | Open Drawing                    | Maak Teken oop                             |
| `palette.open.settings`        | Open Settings                   | Maak Instellings oop                       |
| `palette.layer.on`             | On                              | Aan                                        |
| `palette.layer.off`            | Off                             | Af                                         |
| `palette.detail.current`       | Current                         | Huidig                                     |
| `palette.unavailable.location` | Location is not available here. | Ligging is nie hier beskikbaar nie.        |
| `palette.unavailable.layer`    | This layer could not be loaded. | Hierdie laag kon nie gelaai word nie.      |
| `palette.search`               | Search for {query}              | Soek na {query}                            |
| `palette.locate`               | Show my location                | Wys my ligging                             |
| `palette.footer`               | Shortcut: {keys}                | Kortpad: {keys}                            |
| `palette.runFailed`            | That command could not run.     | Daardie opdrag kon nie uitgevoer word nie. |
| `keyHelp.keys.paletteCtrl`     | Ctrl + K                        | Ctrl + K                                   |
| `keyHelp.keys.paletteMeta`     | Command + K                     | Command + K                                |
| `keyHelp.map.palette`          | Open the commands               | Maak die opdragte oop                      |

"Gereedskap", "Lae" (the existing `layers.title`) and the verbs are checked against the labels plan 0021 step 4 chooses when step 3 is written; only the values change then, not the keys.

**Public API and what each surface means for semver.**

| Surface                                                                                                                                                                                                          | Addition                                                                                                                                                                                                                    | Release effect                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mapcairn/core` entry                                                                                                                                                                                           | `PaletteCommand`, `PaletteGroup`, `PaletteSource`                                                                                                                                                                           | Minor: new types                                                                                                                                                                                                                                   |
| `matchPalette`, `PaletteCandidate`, `createPaletteRegistry`, `PaletteRegistry`, `isPaletteKey`, and the types `PaletteMatch`, `PaletteMatchTier`, `PaletteRegistryTier`, `PaletteKeyEvent`, `PaletteKeyPlatform` | Exported from core's entry for `map`, tagged `@internal`, listed in the API report with that tag                                                                                                                            | No promise: tagged as unsupported, may change in any release. The umbrella re-exports them through `export *`, and core's API report lists them with `// @internal`, as for every other `@internal` export                                         |
| `MapCairnMapElement` in `@mapcairn/map`                                                                                                                                                                          | `registerCommands(source): () => void`, `openPalette()`                                                                                                                                                                     | Breaking: the required `openPalette()` is a new member of an interface a host could implement, which the API check marks, so step 2 is `feat(map)!` with a `BREAKING CHANGE:` footer. Step 4 adds no member to it, so it does not repeat the break |
| The bundle's own `MapCairnMapElement` (`packages/sdk/src/browser/element/types.ts`)                                                                                                                              | The same two methods                                                                                                                                                                                                        | Breaking, the same change                                                                                                                                                                                                                          |
| `MapHandle` (`element.map`, and what `mountMap` returns)                                                                                                                                                         | The same two methods, delegating to the element. Registrations live on the element, so they persist when the map redraws and end only when unregistered or the element is removed. After `destroy()` the methods do nothing | Breaking, the same change                                                                                                                                                                                                                          |
| `MapTool`                                                                                                                                                                                                        | `"commands"`                                                                                                                                                                                                                | Breaking for a host that switches exhaustively over it: `feat(map)!` with a `BREAKING CHANGE:` footer                                                                                                                                              |
| The skeleton copy (`ChromeSkeletonCopy` today, the bar's copy after plan 0021 step 4) and `ChromeSkeletonOptions`                                                                                                | An optional `commands` field and an optional flag                                                                                                                                                                           | Minor: optional, a caller that passes neither is unchanged                                                                                                                                                                                         |

There is no `closePalette()`: closing is Escape, the Close button or a command. The element holds the registry from construction, as it holds `layersState` and `brand`, so a host can register before the map is drawn. Message keys join the `MessageKey` union and so every catalogue.

### Ruled out

- `cmdk` or any library: a dependency in `@mapcairn/map` for behaviour the combobox pattern and about two hundred lines cover.
- Fuzzy matching, highlighted match ranges, recent commands, per-command shortcuts and commands that take arguments. A first version does not need them.
- A command port. A registry is not a boundary to an engine or a browser.
- A new `SurfaceKind`, `FocusTarget` or controller surface action: the palette is a modal over the surfaces, and its own focus return is a few lines.
- As-you-type place suggestions in the first version. They would add a second suggestions session with its own back-off, a second set of announcements and a privacy question; the Search row gives the same reach with none of them.
- The palette in place of the bar ([#175](https://github.com/MapCairn/mapcairn/issues/175) is separate from plan 0021), and a page-wide default shortcut: an embedded map must not take a key from its host page.
- Commands for the reference site's WebMCP tools: they serve agents in the browser, not people at a keyboard.
- Shapes in the first four steps. The Draw tool's own Shapes sheet already lists, selects and zooms to them, and the draw store is what plan 0021 changes most.

## Tests

Each step starts with a failing behaviour test (`design-tests`). Timing is pinned with fake timers, as `suggestionsSession.test.ts` does, and providers are `FakeSearchProvider` and the other fakes in `packages/core/src/fakes`.

1. **Matcher, registry and key predicate** (unit and property, no browser). First failing test: `matchPalette("lay", ...)` ranks "Layers" before "Base layer" because the title starts with the query. Then each tier, a keyword hit, a group-title hit, a two-word query where one word fails, a query word that is a letter followed by a mark, the folds (`e` finds `ê` and `ë`; `ß` finds `ss`; `İ` and `ı` find `i`; a Hebrew or Devanagari mark is not stripped), a single CJK word matching mid-title while a Latin one does not, an empty query keeping order, no match returning nothing, ranking inside each group with groups in fixed order, ties in registration order. Properties with `fast-check` (`propertyTesting/textArbitraries.ts`): every returned id is in the input once and the output is a subset; an empty query is the identity; for queries and titles drawn only from Latin and Greek letters with combining marks, the result is the same for a query in upper case and for the same query with its marks removed (the property is restricted to those scripts, because case and mark folding is not an identity elsewhere); equal-ranked candidates keep their order. Registry: a host source beats an SDK source whichever registered first; within a tier the later wins; deduplication happens before `enabledWhen`, so a host's disabled command hides the SDK's; a source added later shows; unregistering removes it; a host command joins an SDK group and takes its title and order; a host-only group sorts after SDK groups. `isPaletteKey`: Meta+K passes on `"apple"` and Ctrl+K does not, the reverse on `"other"`; Shift, Alt, another key and composing events do not; `mapKeyAction` still gives `null` for Ctrl+K.
2. **The dialog** (component, plus a Playwright fixture state in `packages/map/e2e` with axe in both themes at 320, 768 and 1280 px). First failing test: `openPalette()` while a full sheet is open shows a modal dialog with focus in the labelled field and a registered command listed. Then: arrow keys, PageUp and PageDown move `aria-activedescendant` and not focus, and scroll the active option into view; Home and End move the caret; Enter runs the active command and closes it, and does nothing during composition; the first row is active only at title-start or better and rows that arrive later never move the active option; Escape alone closes and returns focus to the opener, or to the map region when the opener is gone; Escape over an open sheet closes only the palette; a disabled row does not run and says its reason; a command that fails reopens the palette with the message; a command that opens a surface leaves focus on that surface; one count announcement per settled query and none per keystroke, `announce.noResults` for an empty list; a layer name in another script does not break the layout; removing the element or entering full screen closes it. Manual: iOS VoiceOver and Android TalkBack, recorded in the pull request.
3. **The SDK's commands and the Search row** (unit and mount tests). First failing test: with the layer definitions loaded and the Layers tool named, typing a layer's name lists a command whose Enter turns it on and whose `detail` then reads "On". Then: each table row exists only when its control is reachable (no `"draw"`, no Start drawing; Map shape follows `"layers"`); a layer that fails to load is disabled with its reason; the current theme, units, shape and basemap are marked; Locate me is disabled with a reason and absent without the tool; Afrikaans titles match with and without marks. The Search row: shown with `"search"` and a provider and a long enough query, absent otherwise; first when the text is a coordinate pair; choosing it closes the palette and puts the text in the box and submits it; with a provider that returns one result the map goes straight to the place and no list shows, and with focus held elsewhere the list shows (the `#takeIfFocused` case); a test that records every request made while the palette is open and typed in and holds it to none until the row is chosen, then to the box's own.
4. **Tool, button, shortcut, Help and the reference site** (mount, Playwright). First failing test: a map naming `"commands"` has a labelled Commands button with `aria-keyshortcuts` that opens the dialog and returns focus to it; a map not naming it has no button, and Ctrl+K does nothing. Then: Meta+K opens it on an Apple platform and Ctrl+K elsewhere, with focus on the map, the search field and the Layers panel; `preventDefault` is called only when it opens; a second map on the page does not open; the bar with five buttons wraps to two rows at 320 by 568 and 844 by 390 at 200% text, in English and Afrikaans, with every label kept and nothing overlapping (the collision and skeleton specs); Help and the dialog footer show the shortcut for the platform; the reference site's own commands; the browser route and the bundle's element have the same methods; the validation and framework typings list the tool; the API reports gain exactly the names the table lists.
5. **Shapes**: a source that lists the drawn shapes, each command selecting its shape and showing it on the map; first failing test: a drawn shape's name finds it and Enter selects it. It is one row for each finished shape, named by its label, in a "Shapes" group that reuses the Draw tool's own heading, so it adds no message key. Running it does what a tap on the shape does (select, then open Draw), then fits the map to the shape clear of the chrome. A shape still being drawn has no row, and a shape removed since the list was read runs nothing.

Interface steps (2 to 5) also run the full `npm run e2e` and `npm run a11y`, `review-ui` and `visual-check` (phone, tablet, desktop, both themes, more than one basemap). `review-security` reads step 3, which moves typed text between components.

## Order of work

[#1361](https://github.com/MapCairn/mapcairn/pull/1361) has merged (the Measure and Directions changes are on `main`); [#1366](https://github.com/MapCairn/mapcairn/pull/1366), the Layers panel and the bar, is still open. Each step is one pull request with a green build.

1. **Matcher, registry and key predicate** (`feat(core)`). New `packages/core/src/commands/` with its tests, the export line in `packages/core/src/index.ts`, the regenerated core API report, and `ARCHITECTURE.md` (core's pure logic). No message key and no change to `surface`, `announce`, `ports` or `keyboard`. `ARCHITECTURE.md` and the generated API reports are files #1366 also changes: regenerate the reports after a rebase, never merge them by hand, and expect a small conflict in `ARCHITECTURE.md`. It can merge before #1366.
2. **The dialog and the element's methods** (`feat(map)`). `packages/map/src/palette/` (the element, its content, the rows, `mountedPalette.ts` and the styles), `registerCommands` and `openPalette` on the element, the bundle's element and `MapHandle`, the dialog's message keys in `en-GB.ts`, `ports/messages.ts` and `languages/af.ts`, one component-states fixture in `packages/map/e2e`, `lit/elements.ts` and `lit/privateElements.ts` (the element's registration; #1366 changes both). No button or shortcut yet, so a page opens it with the method. Starts after #1366 merges and rebases on `main`.
3. **The SDK's commands and the Search row** (`feat(map)`). `palette/sdkCommands` with its sources, the controller's `searchFor` action and the search box's reading of it, the group, verb, state and reason keys.
4. **The tool, the button, the shortcut and the reference site** (`feat(map)!`). `"commands"` in `element/tools.ts`, `validate.ts` and `examples/typings`; the bar button, its two-row wrap and the skeleton (`chrome`); the element's key listener and platform; Help's palette line appended in `mountedShortcuts`; the reference site's `MAP_TOOLS` and its own commands (Privacy policy, About, Source code, reusing `settings.privacy.link`, `host.about.link` and `host.about.product`) in `packages/web`; the Playwright spec `command-palette`; the manual browser check of the shortcut recorded in the pull request. Step 5 is built, so this plan stays until the tracking issue is closed: whoever closes [#175](https://github.com/MapCairn/mapcairn/issues/175) deletes the plan and its entry in `docs/plans/README.md`.
5. **Drawn shapes (`feat(map)`)**: `palette/sdkCommands/shapeCommands`, the mounted map's `fitTo` (sharing `fitClearOfChrome` with the Shapes section), the group and the tests. Built after steps 1 to 4 merged and plan 0021 step 5 settled the draw store.

## Documents to update

- `ARCHITECTURE.md` in step 1 (core's pure logic: the matcher and registry) and step 2 (the map package: the palette, its focus and Escape rules, that it sits outside the surface machine); step 3 for the controller's `searchFor`. `DESIGN.md` in step 2 (the component and its accessibility contract: modal dialog, combobox, announcement, 44 px, reduced motion, the backdrop element) and step 4 (the bar button, the shortcut). `.github/ACCESSIBILITY.md` in step 4 for the shortcut.
- Guides in `sites/docs/docs/guides`: `extending` (registering commands, steps 2 and 3), `embed-a-map` and `browser-route` (the tool and the methods, step 4), `capability-matrix`, `translate-the-sdk` and `using-the-reference-site` (the shortcut and the button, step 4), and `public-api` through the regenerated reports. Task pages in `sites/docs/docs/tasks`: `translate-the-interface` (the keys) and `host-on-a-server-rendered-page` (the skeleton's optional field, step 4).
- `README.md` of `core` (step 1) and `map` (steps 2 and 4), the repository `README.md` if it lists what the map offers, `docs/guides/product-captures.md` after step 4.
- `PRIVACY.md` and the privacy page: unchanged, said in the pull request of step 3. Release notes in step 4 name the new `MapTool` member as breaking for an exhaustive switch.

## Risks

- **The bar at 320 px.** Five labelled buttons in two rows cost height on a short screen. The bar is hidden under a sheet or toolbar in the sheet layout, and step 4 does not merge until 320 by 568 and 844 by 390 pass at 200% text in both languages.
- **The shortcut.** A browser or a host page may keep Ctrl+K. The listener is on the element and the key is a predicate, so a change is small, and the button and `openPalette()` never depend on it. A Playwright spec cannot show the browser's own handling, so the manual check is part of step 4.
- **The first `<dialog>` in the repository.** Top layer, inertness and focus differ a little between engines, and Safari on iOS resizes with the keyboard. Step 2 checks all three engines and a phone viewport, and uses the `web-platform-guidance` skill. The dialog stays outside the slots, so an inert ancestor cannot take its focus.
- **Escape reaching the surface beneath.** Covered by a test in step 2, because a failure closes a sheet the person did not mean to close.
- **Typed text.** Nothing is sent from the palette. The request-recording test in step 3 holds it to that, and `review-security` reads the `searchFor` path.
- **Internal exports are listed.** A name tagged `@internal` still shows in the umbrella and in the API report, marked unsupported, as `public-api` describes. Step 1 chose to follow that rule and not to add a subpath for the three internal functions and their types.
- **Grouping by title in the matcher.** `matchPalette` groups candidates by the resolved group title string, so two groups with the same title merge. Step 2 passes a unique string for each group or keys the grouping by id.
- **Composition in Safari.** Safari fires the `keydown` that ends a composition with `isComposing` false, so `isPaletteKey` alone does not cover it. Step 2 also handles `keyCode` 229 and `compositionend` before Enter runs a command.
- **Bundle size and first paint.** The palette is private and defined on first use if the ceilings ask for it. Step 2 reports the size change.
- **Conflicts with open work.** Steps 1 to 4 touch shared catalogues, `ARCHITECTURE.md`, API reports and the private element lists that #1366 changes. A step that finds a conflict rebases and regenerates, never hand-edits a report.
- **A long layer list.** A long empty-query list scrolls and typing narrows it. A limit is added only if a real catalogue shows the need.

## Decided and open

Decided, with the reason:

- No library: a native dialog and a pure matcher are smaller to keep than a dependency the SDK would carry to every adopter.
- Commands are data in a registry and nothing switches on an id, so a host and the SDK add commands the same way. The registry is public because the reference site needs it in the first version; its internals are not.
- A host's command beats an SDK command of the same id, and can hide it, so a host never has to fork the SDK's list.
- Ctrl+K, or Command+K on Apple platforms, on the element only, with a visible button always: the key is common in web apps, and the button is the single-tap path.
- The button is a labelled bar button, opted into with a `"commands"` tool, and the bar wraps to two rows at 320 px: icon-only fallbacks are the fault plan 0021 removes.
- No place suggestions in the first version: a Search row hands the text to the search box on Enter. This keeps the privacy question, a second back-off and double announcements out of the first release, and `PRIVACY.md` unchanged.
- Save image is left out of the first version because its action is private to the panel binding.
- Privacy and accessibility rules are #175's.

Open, each with a recommendation:

- **Shapes in the first release.** Cost: a source over the draw store and two tests, but the store is the code plan 0021 changes most. Recommended: ship steps 1 to 4 and build step 5 only if there is time after plan 0021 step 5 merges.
- **Translated keywords.** Recommended: none in the first version. A command's title and its group carry the words a person types; add keywords when real searches miss.
- **Place suggestions in the palette.** Recommended: a later plan, if the Search row proves too slow a path.
